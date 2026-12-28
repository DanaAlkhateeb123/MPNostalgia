using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;
using Nostalgia_MVC.Services;

namespace Nostalgia_MVC.Controllers;

[ApiController, Route("api/auctions")]
public sealed class AuctionsApiController(ApplicationDbContext db, AuctionBiddingService bidding, AuctionLiveFeed feed, IHostApplicationLifetime lifetime) : ControllerBase
{
    public sealed record BidInput([Range(0.01, 1000000, ErrorMessage = "Enter an amount between 0.01 and 1,000,000 JOD.")] decimal Amount);
    private int? CurrentUserId => int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;

    [HttpGet]
    public async Task<IActionResult> Get([FromQuery] string? status, [FromQuery] string? categoryKey)
    {
        var now = DateTime.UtcNow;
        var userId = CurrentUserId;
        var query = db.Auctions.AsNoTracking();
        var normalized = status?.Trim().ToLowerInvariant();
        query = normalized switch {
            null or "" => query.Where(a => a.Status == "active" || a.Status == "live" || a.Status == "ended"),
            "active" or "live" => query.Where(a => a.Status == "active" || a.Status == "live"),
            "upcoming" => query.Where(a => (a.Status == "active" || a.Status == "live") && a.StartsAt > now),
            _ => query.Where(a => a.Status == normalized && (a.Status == "ended" || a.Status == "cancelled"))
        };
        if (!string.IsNullOrWhiteSpace(categoryKey)) query = query.Where(a => a.Listing.Category.CategoryKey == categoryKey.Trim().ToLower());
        var rows = await query.OrderBy(a => a.EndsAt).Select(a => new {
            minimumIncrement = AuctionBiddingService.IncrementFor(a.CurrentBid), id = a.AuctionId, a.AuctionId, a.ListingId, listing = a.Listing.Title, title = a.Listing.Title,
            a.Listing.Category.CategoryKey, category = a.Listing.Category.CategoryName, a.Listing.ItemCondition,
            sellerName = a.Listing.Seller.FirstName + " " + a.Listing.Seller.LastName,
            a.StartingPrice, a.CurrentBid, a.CurrencyCode, a.StartsAt, a.EndsAt, a.Status,
            bidCount = a.Bids.Count, participantCount = a.Bids.Select(b => b.BidderId).Distinct().Count(),
            currentUserBid = userId == null ? null : a.Bids.Where(b => b.BidderId == userId).OrderByDescending(b => b.BidAmount).Select(b => (decimal?)b.BidAmount).FirstOrDefault(),
            currentUserWon = a.Status == "ended" && userId != null && a.WinnerUserId == userId,
            userWinning = (a.Status == "active" || a.Status == "live") && userId != null && a.Bids.OrderByDescending(b => b.BidAmount).ThenBy(b => b.BidTime).ThenBy(b => b.BidId).Select(b => (int?)b.BidderId).FirstOrDefault() == userId,
            currentUserReminder = userId != null && db.AuctionReminders.Any(r => r.AuctionId == a.AuctionId && r.UserId == userId),
            reminderSet = userId != null && db.AuctionReminders.Any(r => r.AuctionId == a.AuctionId && r.UserId == userId),
            image = a.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/auctions/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault(),
            isLive = (a.Status == "active" || a.Status == "live") && a.StartsAt <= now && a.EndsAt > now
        }).ToListAsync();
        return Ok(rows);
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Detail(int id)
    {
        var now = DateTime.UtcNow;
        var userId = CurrentUserId;
        var row = await db.Auctions.AsNoTracking().Where(a => a.AuctionId == id && (a.Status == "active" || a.Status == "live" || a.Status == "ended"))
            .Select(a => new {
                                winnerName = a.Winner == null ? null : a.Winner.FirstName, a.ClosedAt,
                a.AuctionId, a.ListingId, a.Listing.Title, a.Listing.Description, a.Listing.ItemCondition,
                a.Listing.Material, location = a.Listing.ItemLocation, category = a.Listing.Category.CategoryName,
                a.StartingPrice, a.CurrentBid, a.CurrencyCode, a.StartsAt, a.EndsAt, a.Status, a.WinnerUserId,
                bidCount = a.Bids.Count, participantCount = a.Bids.Select(b => b.BidderId).Distinct().Count(),
                sellerId = a.Listing.SellerId, sellerName = a.Listing.Seller.FirstName + " " + a.Listing.Seller.LastName,
                bids = a.Bids.OrderByDescending(b => b.BidAmount).ThenByDescending(b => b.BidId).Take(20).Select(b => new { b.BidId, b.BidderId, b.BidAmount, b.BidTime, bidder = b.Bidder.FirstName, mine = userId != null && b.BidderId == userId }),
                currentUserBid = userId == null ? null : a.Bids.Where(b => b.BidderId == userId).OrderByDescending(b => b.BidAmount).Select(b => (decimal?)b.BidAmount).FirstOrDefault(),
                leaderId = a.Bids.OrderByDescending(b => b.BidAmount).ThenBy(b => b.BidTime).ThenBy(b => b.BidId).Select(b => (int?)b.BidderId).FirstOrDefault(),
                isWatching = userId != null && db.AuctionReminders.Any(r => r.AuctionId == a.AuctionId && r.UserId == userId)
            }).SingleOrDefaultAsync();
        if (row is null) return NotFound();
        // Asked for on its own: joined to the bids, every picture would be repeated once per bid.
        var images = await db.ListingImages.AsNoTracking().Where(i => i.ListingId == row.ListingId).OrderBy(i => i.SortOrder)
            .Select(i => i.ImageSource.StartsWith("data:") ? "/api/auctions/images/" + i.ListingImageId : i.ImageSource).ToListAsync();
        // Every bidder has a paddle number, in the order they joined. The numbers say nothing about who they are.
        var history = await db.Bids.AsNoTracking().Where(b => b.AuctionId == id).OrderBy(b => b.BidId).Select(b => new { b.BidId, b.BidderId, b.BidAmount }).ToListAsync();
        var paddles = history.Select(b => b.BidderId).Distinct().Select((bidder, index) => (bidder, number: index + 1)).ToDictionary(x => x.bidder, x => x.number);
        decimal? autoBidMaximum = userId is null ? null : await db.AuctionAutoBids.Where(x => x.AuctionId == id && x.UserId == userId).Select(x => (decimal?)x.MaxAmount).SingleOrDefaultAsync();
        var ordered = row.Status == "ended" && await db.Orders.AnyAsync(o => o.ListingId == row.ListingId && o.Status != "Cancelled");
        var won = row.Status == "ended" && userId.HasValue && row.WinnerUserId == userId;
        return Ok(new {
            minimumIncrement = AuctionBiddingService.IncrementFor(row.CurrentBid), row.AuctionId, row.ListingId, id = row.AuctionId, listing = row.Title, row.Title, row.Description,
            row.ItemCondition, condition = row.ItemCondition, row.Material, row.location, row.category,
            row.StartingPrice, row.CurrentBid, price = row.CurrentBid, row.CurrencyCode, row.StartsAt, row.EndsAt,
            row.Status, row.bidCount, row.participantCount, image = images.FirstOrDefault(), row.sellerId, row.sellerName,
            bids = row.bids.Select(b => new { b.BidId, b.BidAmount, b.BidTime, b.bidder, b.mine, paddle = paddles.GetValueOrDefault(b.BidderId) }),
            seats = paddles.Select(p => new { number = p.Value, mine = userId == p.Key, leads = row.leaderId == p.Key }).OrderBy(p => p.number),
            climb = history.TakeLast(60).Select(b => new { b.BidId, amount = b.BidAmount, paddle = paddles[b.BidderId], mine = userId == b.BidderId }),
            row.currentUserBid, row.isWatching, currentUserWon = won, isCurrentUserWinner = won, canCheckout = won && !ordered, isOwner = userId.HasValue && row.sellerId == userId,
            autoBidMaximum, images, row.winnerName, row.ClosedAt, serverTime = now, extraTimeSeconds = (int)AuctionBiddingService.ExtraTime.TotalSeconds,
            userWinning = (row.Status == "active" || row.Status == "live") && userId.HasValue && row.leaderId == userId,
            isLive = (row.Status == "active" || row.Status == "live") && row.StartsAt <= now && row.EndsAt > now
        });
    }

    /// <summary>An uploaded picture as a file the browser keeps, so it is downloaded once and not with every bid.</summary>
    [AllowAnonymous, HttpGet("images/{imageId:int}")]
    public async Task<IActionResult> Image(int imageId)
    {
        var source = await db.ListingImages.AsNoTracking()
            .Where(i => i.ListingImageId == imageId && db.Auctions.Any(a => a.ListingId == i.ListingId && (a.Status == "active" || a.Status == "live" || a.Status == "ended")))
            .Select(i => i.ImageSource).SingleOrDefaultAsync();
        if (!StoredPicture.TryRead(source, out var bytes, out var type)) return NotFound();
        // A changed picture gets a new number, so the saved copy never goes stale.
        Response.Headers.CacheControl = "private, max-age=604800, immutable";
        Response.Headers.XContentTypeOptions = "nosniff";
        return File(bytes, type);
    }

    [Authorize(Roles = AdminBootstrapper.UserRole), HttpPost("{id:int}/bids")]
    public async Task<IActionResult> Bid(int id, BidInput input) => Answer(await bidding.PlaceBidAsync(id, CurrentUserId!.Value, input.Amount));

    [Authorize(Roles = AdminBootstrapper.UserRole), HttpPut("{id:int}/auto-bid")]
    public async Task<IActionResult> SetAutoBid(int id, BidInput input) => Answer(await bidding.SetAutoBidAsync(id, CurrentUserId!.Value, input.Amount));

    [Authorize(Roles = AdminBootstrapper.UserRole), HttpDelete("{id:int}/auto-bid")]
    public async Task<IActionResult> StopAutoBid(int id) { await bidding.StopAutoBidAsync(id, CurrentUserId!.Value); return NoContent(); }

    private IActionResult Answer(AuctionBiddingService.Result result) => result.Error is not null
        ? StatusCode(result.StatusCode, new { message = result.Error })
        : Ok(new { result.CurrentBid, minimumIncrement = AuctionBiddingService.IncrementFor(result.CurrentBid), userWinning = result.Winning, result.Extended, result.EndsAt });

    /// <summary>A long-lived stream of short messages; pages reload the auction when one arrives.</summary>
    [AllowAnonymous, HttpGet("live")]
    public async Task Live([FromQuery] int auction = AuctionLiveFeed.AllAuctions)
    {
        Response.ContentType = "text/event-stream";
        Response.Headers.CacheControl = "no-store";
        using var stop = CancellationTokenSource.CreateLinkedTokenSource(HttpContext.RequestAborted, lifetime.ApplicationStopping);
        var (listener, reader) = feed.Subscribe(auction);
        try
        {
            await Response.WriteAsync("retry: 3000\n\n", stop.Token);
            await Response.Body.FlushAsync(stop.Token);
            while (!stop.IsCancellationRequested)
            {
                using var quiet = CancellationTokenSource.CreateLinkedTokenSource(stop.Token);
                quiet.CancelAfter(TimeSpan.FromSeconds(20));
                try
                {
                    var message = await reader.ReadAsync(quiet.Token);
                    await Response.WriteAsync($"event: {message.Kind}\ndata: {{\"auctionId\":{message.AuctionId},\"viewers\":{message.Viewers}}}\n\n", stop.Token);
                }
                catch (OperationCanceledException) when (!stop.IsCancellationRequested)
                {
                    await Response.WriteAsync(": still here\n\n", stop.Token);
                }
                await Response.Body.FlushAsync(stop.Token);
            }
        }
        catch (OperationCanceledException) { }
        finally { feed.Unsubscribe(listener); }
    }

    [Authorize(Roles = AdminBootstrapper.UserRole), HttpPost("{id:int}/reminder"), HttpPut("{id:int}/reminder")]
    public async Task<IActionResult> Reminder(int id)
    {
        var auction = await db.Auctions.AsNoTracking().SingleOrDefaultAsync(a => a.AuctionId == id);
        if (auction is null) return NotFound();
        if (auction.Status is not ("active" or "live") || auction.EndsAt <= DateTime.UtcNow) return Conflict(new { message = "Reminders are available only for open auctions." });
        var userId = CurrentUserId!.Value;
        if (!await db.AuctionReminders.AnyAsync(r => r.AuctionId == id && r.UserId == userId))
        { db.AuctionReminders.Add(new AuctionReminder { UserId = userId, AuctionId = id, CreatedAt = DateTime.UtcNow }); await db.SaveChangesAsync(); }
        return NoContent();
    }

    [Authorize(Roles = AdminBootstrapper.UserRole), HttpDelete("{id:int}/reminder")]
    public async Task<IActionResult> RemoveReminder(int id)
    {
        var userId = CurrentUserId!.Value;
        await db.AuctionReminders.Where(r => r.AuctionId == id && r.UserId == userId).ExecuteDeleteAsync();
        return NoContent();
    }
}


