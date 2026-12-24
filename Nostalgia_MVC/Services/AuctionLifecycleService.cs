using System.Data;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Services;

public sealed class AuctionLifecycleService(ApplicationDbContext db, IConfiguration config, AuctionLiveFeed feed)
{
    public async Task<bool> CloseAsync(int id, bool administrator = false, CancellationToken cancellationToken = default)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, cancellationToken);
        await AuctionBiddingService.LockAsync(db, id, cancellationToken);
        var auction = await db.Auctions.Include(a => a.Listing)
            .SingleOrDefaultAsync(a => a.AuctionId == id, cancellationToken);
        if (auction is null || (auction.Status != "active" && auction.Status != "live" &&
            !(administrator && auction.Status == "paused")) ||
            (!administrator && auction.EndsAt > DateTime.UtcNow)) return false;

        var winningBid = await db.Bids.Where(b => b.AuctionId == id)
            .OrderByDescending(b => b.BidAmount).ThenBy(b => b.BidTime).ThenBy(b => b.BidId)
            .FirstOrDefaultAsync(cancellationToken);
        auction.Status = "ended";
        auction.ClosedAt = DateTime.UtcNow;
        auction.WinnerUserId = winningBid?.BidderId;
        if (winningBid is not null)
        {
            auction.CurrentBid = winningBid.BidAmount;
            db.Notifications.Add(new Notification {
                UserId = winningBid.BidderId, Category = "auctions", NotificationType = "AuctionWon",
                Title = "You won the auction", Body = $"You won ‘{auction.Listing.Title}’ for {winningBid.BidAmount:0.00} JOD. Complete checkout within {PaymentDeadlineService.AuctionWinnerHours(config)} hours.",
                ActionText = "Continue to checkout", Href = $"/legacy/checkout-order-summary/checkout-order-summary.html?auction={id}",
                AuctionId = id, ListingId = auction.ListingId
            });
        }
        db.Notifications.Add(new Notification {
            UserId = auction.Listing.SellerId, Category = "auctions", NotificationType = "AuctionEnded",
            Title = "Your auction has ended", Body = winningBid is null
                ? $"‘{auction.Listing.Title}’ ended without bids."
                : $"‘{auction.Listing.Title}’ ended at {winningBid.BidAmount:0.00} JOD.",
            ActionText = "View auction", Href = $"/legacy/auction-room/auction-room.html?auction={id}", AuctionId = id, ListingId = auction.ListingId
        });
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        feed.AuctionChanged(id);
        return true;
    }
}

public sealed class AuctionClosingWorker(IServiceScopeFactory scopes, ILogger<AuctionClosingWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = scopes.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                var ids = await db.Auctions.AsNoTracking()
                    .Where(a => (a.Status == "active" || a.Status == "live") && a.EndsAt <= DateTime.UtcNow)
                    .Select(a => a.AuctionId).ToListAsync(stoppingToken);
                foreach (var id in ids)
                {
                    try
                    {
                        using var itemScope = scopes.CreateScope();
                        await itemScope.ServiceProvider.GetRequiredService<AuctionLifecycleService>().CloseAsync(id, cancellationToken: stoppingToken);
                    }
                    catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
                    { logger.LogWarning(ex, "Could not close auction {AuctionId}; retrying on the next pass", id); }
                }
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            { logger.LogWarning(ex, "Could not scan for expired auctions"); }
            await Task.Delay(TimeSpan.FromSeconds(2), stoppingToken);
        }
    }
}


