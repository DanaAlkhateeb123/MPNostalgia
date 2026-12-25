using System.Data;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Services;

/// <summary>Accepts bids, answers them with automatic bids and adds extra time at the end.</summary>
public sealed class AuctionBiddingService(ApplicationDbContext db, AuctionLiveFeed feed)
{
    /// <summary>A bid in the last two minutes gives everyone two more minutes to answer.</summary>
    public static readonly TimeSpan ExtraTime = TimeSpan.FromMinutes(2);

    public sealed record Result(int StatusCode, string? Error = null, decimal CurrentBid = 0, bool Winning = false, bool Extended = false, DateTime? EndsAt = null);

    /// <summary>The smallest raise grows with the price.</summary>
    public static decimal IncrementFor(decimal price) => price switch { < 20 => 1, < 50 => 2, < 200 => 5, < 500 => 10, _ => 25 };

    public Task<Result> PlaceBidAsync(int auctionId, int userId, decimal amount) => RunAsync(auctionId, userId, amount, automatic: false);

    public Task<Result> SetAutoBidAsync(int auctionId, int userId, decimal maximum) => RunAsync(auctionId, userId, maximum, automatic: true);

    public Task StopAutoBidAsync(int auctionId, int userId) =>
        db.AuctionAutoBids.Where(a => a.AuctionId == auctionId && a.UserId == userId).ExecuteDeleteAsync();

    /// <summary>One change at a time per auction, so two bids at the same moment queue instead of failing.</summary>
    public static Task LockAsync(ApplicationDbContext db, int auctionId, CancellationToken token = default)
    {
        var resource = $"nostalgia-auction-{auctionId}";
        return db.Database.ExecuteSqlAsync(
            $"DECLARE @r int; EXEC @r = sp_getapplock @Resource = {resource}, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000; IF @r < 0 THROW 50000, 'The auction is busy.', 1;", token);
    }

    private async Task<Result> RunAsync(int auctionId, int userId, decimal amount, bool automatic)
    {
        if (decimal.Round(amount, 2) != amount) return new Result(400, "Enter an amount with no more than two decimal places.");
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted);
        await LockAsync(db, auctionId);
        var auction = await db.Auctions.Include(a => a.Listing).SingleOrDefaultAsync(a => a.AuctionId == auctionId);
        if (auction is null) return new Result(404, "This auction was not found.");
        var now = DateTime.UtcNow;
        if (auction.Listing.SellerId == userId) return new Result(400, "Sellers cannot bid on their own listing.");
        if (auction.Status is not ("active" or "live") || auction.StartsAt > now || auction.EndsAt <= now)
            return new Result(409, "This auction is not accepting bids.");

        var previousLeader = await db.Bids.Where(b => b.AuctionId == auctionId).OrderByDescending(b => b.BidAmount)
            .ThenBy(b => b.BidTime).ThenBy(b => b.BidId).Select(b => (int?)b.BidderId).FirstOrDefaultAsync();
        var leader = previousLeader;
        var price = auction.CurrentBid;
        var minimum = price + IncrementFor(price);
        var autoBids = await db.AuctionAutoBids.Where(a => a.AuctionId == auctionId && a.UserId != auction.Listing.SellerId).ToListAsync();
        var own = autoBids.SingleOrDefault(a => a.UserId == userId);

        void Record(int bidder, decimal value)
        {
            db.Bids.Add(new Bid { AuctionId = auctionId, BidderId = bidder, BidAmount = value, BidTime = now });
            price = value; leader = bidder;
        }

        if (automatic)
        {
            // The current leader may raise or lower a private maximum without changing the public price.
            if (leader == userId ? amount <= price : amount < minimum)
                return new Result(400, $"Your maximum must be at least {(leader == userId ? price + 1 : minimum):0.00} JOD.");
            if (own is null)
            {
                own = new AuctionAutoBid { AuctionId = auctionId, UserId = userId };
                db.AuctionAutoBids.Add(own); autoBids.Add(own);
            }
            own.MaxAmount = amount; own.UpdatedAt = now;
        }
        else
        {
            if (amount < minimum) return new Result(400, $"The minimum next bid is {minimum:0.00} JOD.");
            Record(userId, amount);
            if (own is not null && own.MaxAmount <= amount) { db.AuctionAutoBids.Remove(own); autoBids.Remove(own); }
        }

        // The highest maximum wins and pays one step above the next one. Equal maximums go to the earlier one.
        while (true)
        {
            var challenger = autoBids.Where(a => a.UserId != leader && a.MaxAmount >= price + IncrementFor(price))
                .OrderByDescending(a => a.MaxAmount).ThenBy(a => a.UpdatedAt).FirstOrDefault();
            if (challenger is null) break;
            var defender = autoBids.SingleOrDefault(a => a.UserId == leader && a.MaxAmount > price);
            if (defender is null) { Record(challenger.UserId, price + IncrementFor(price)); continue; }
            var challengerWins = challenger.MaxAmount > defender.MaxAmount
                || (challenger.MaxAmount == defender.MaxAmount && challenger.UpdatedAt < defender.UpdatedAt);
            var (winner, loser) = challengerWins ? (challenger, defender) : (defender, challenger);
            if (winner.MaxAmount > loser.MaxAmount) Record(loser.UserId, loser.MaxAmount);
            Record(winner.UserId, Math.Min(winner.MaxAmount, loser.MaxAmount + (winner.MaxAmount > loser.MaxAmount ? IncrementFor(loser.MaxAmount) : 0)));
        }

        var changed = price != auction.CurrentBid || leader != previousLeader;
        var extended = false;
        if (changed)
        {
            auction.CurrentBid = price;
            if (auction.EndsAt - now < ExtraTime) { auction.EndsAt = now + ExtraTime; extended = true; }
            var room = $"/legacy/auction-room/auction-room.html?auction={auctionId}";
            // The seller hears about the first bid; the rest can be watched in the auction room.
            if (previousLeader is null)
                db.Notifications.Add(new Notification { UserId = auction.Listing.SellerId, Category = "auctions", NotificationType = "AuctionNewBid", Title = "New bid on your auction", Body = $"A new bid of {price:0.00} JOD was placed on ‘{auction.Listing.Title}’.", ActionText = "View auction", Href = room, AuctionId = auctionId, ListingId = auction.ListingId });
            if (previousLeader.HasValue && previousLeader != leader)
            {
                // One unread reminder per auction is enough, however many times the lead changes.
                var earlier = await db.Notifications.FirstOrDefaultAsync(n => n.UserId == previousLeader && n.AuctionId == auctionId && n.NotificationType == "AuctionOutbid" && !n.IsRead);
                if (earlier is not null) earlier.CreatedAt = now;
                else db.Notifications.Add(new Notification { UserId = previousLeader.Value, Category = "auctions", NotificationType = "AuctionOutbid", Title = "You have been outbid", Body = $"A higher bid was placed on ‘{auction.Listing.Title}’.", ActionText = "Bid again", Href = room, AuctionId = auctionId, ListingId = auction.ListingId });
            }
        }
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        if (changed) feed.AuctionChanged(auctionId);
        return new Result(200, null, price, leader == userId, extended, auction.EndsAt);
    }
}
