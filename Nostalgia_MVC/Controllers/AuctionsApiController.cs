 using System.ComponentModel.DataAnnotations;
using System.Data;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Controllers;

[ApiController, Route("api/auctions")]
public sealed class AuctionsApiController(ApplicationDbContext db) : ControllerBase
{
    public sealed record BidInput([Range(0.01, 999999999)] decimal Amount);

    [HttpGet]
    public async Task<IActionResult> Get([FromQuery] string? status, [FromQuery] string? categoryKey)
    {
        var now = DateTime.UtcNow;
        var userId = int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var parsedUserId) ? parsedUserId : (int?)null;
        var query = db.Auctions.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(status))
        {
            var normalizedStatus = status.Trim().ToLowerInvariant();
            query = normalizedStatus is "live" or "active"
                ? query.Where(a => a.Status == "active" || a.Status == "live")
                : normalizedStatus == "upcoming" ? query.Where(a => (a.Status == "active" || a.Status == "live") && a.StartsAt > now)
                : query.Where(a => a.Status.ToLower() == normalizedStatus);
        }
        else query = query.Where(a => a.Status == "active" || a.Status == "live");
        if (!string.IsNullOrWhiteSpace(categoryKey)) query = query.Where(a => a.Listing.Category.CategoryKey == categoryKey.Trim().ToLower());
        return Ok(await query.OrderBy(a => a.EndsAt).Select(a => new { id = a.AuctionId, a.AuctionId, a.ListingId, Listing = a.Listing.Title, title = a.Listing.Title, a.Listing.Category.CategoryKey, category = a.Listing.Category.CategoryName, a.StartingPrice, a.CurrentBid, a.CurrencyCode, a.StartsAt, a.EndsAt, a.Status, bidCount = a.Bids.Count, currentUserReminder = userId != null && db.AuctionReminders.Any(r => r.AuctionId == a.AuctionId && r.UserId == userId), reminderSet = userId != null && db.AuctionReminders.Any(r => r.AuctionId == a.AuctionId && r.UserId == userId), image = a.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault(), IsLive = a.StartsAt <= now && a.EndsAt > now }).ToListAsync());
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Detail(int id)
    {
        var now = DateTime.UtcNow;
        var userId = int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var parsed) ? parsed : (int?)null;
        var row = await db.Auctions.AsNoTracking().Where(a => a.AuctionId == id && (a.Status == "active" || a.Status == "live"))
            .Select(a => new { a.AuctionId, a.ListingId, a.Listing.Title, a.Listing.Description, a.Listing.ItemCondition,
                a.Listing.Material, location = a.Listing.ItemLocation, category = a.Listing.Category.CategoryName,
                a.StartingPrice, a.CurrentBid, a.CurrencyCode, a.StartsAt, a.EndsAt, a.Status,
                bidCount = a.Bids.Count(), image = a.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault(),
                sellerId = a.Listing.SellerId, sellerName = a.Listing.Seller.FirstName + " " + a.Listing.Seller.LastName,
                bids = a.Bids.OrderByDescending(b => b.BidTime).Take(20).Select(b => new { b.BidAmount, b.BidTime, bidder = b.Bidder.FirstName }),
                currentUserBid = userId == null ? null : a.Bids.Where(b => b.BidderId == userId).OrderByDescending(b => b.BidTime).Select(b => (decimal?)b.BidAmount).FirstOrDefault(),
                isWatching = userId != null && db.AuctionReminders.Any(r => r.AuctionId == a.AuctionId && r.UserId == userId),
                winnerId = a.Bids.OrderByDescending(b => b.BidAmount).ThenBy(b => b.BidTime).Select(b => (int?)b.BidderId).FirstOrDefault() })
            .SingleOrDefaultAsync();
        var isWinner = userId.HasValue && row?.winnerId == userId;
        return row is null ? NotFound() : Ok(new { row.AuctionId, row.ListingId, id = row.AuctionId, listing = row.Title, row.Title, row.Description, row.ItemCondition, row.Material, row.location, row.category, row.StartingPrice, row.CurrentBid, row.CurrencyCode, row.StartsAt, row.EndsAt, row.Status, row.bidCount, row.image, row.sellerId, row.sellerName, row.bids, row.currentUserBid, row.isWatching, currentUserWon = isWinner, isCurrentUserWinner = isWinner, isLive = row.StartsAt <= now && row.EndsAt > now });
    }

    [Authorize(Roles = AdminBootstrapper.UserRole), HttpPost("{id:int}/bids")]
    public async Task<IActionResult> Bid(int id, BidInput input)
    {
        var bidderId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var auction = await db.Auctions.Include(a => a.Listing).SingleOrDefaultAsync(a => a.AuctionId == id);
        if (auction is null) return NotFound();
        var now = DateTime.UtcNow;
        if (auction.Listing.SellerId == bidderId) return BadRequest(new { message = "Sellers cannot bid on their own listing." });
        if (auction.Status is not ("active" or "live") || auction.StartsAt > now || auction.EndsAt <= now) return Conflict(new { message = "This auction is not accepting bids." });
        if (input.Amount <= auction.CurrentBid) return BadRequest(new { message = "Your bid must exceed the current bid." });
        var previousLeaderId = await db.Bids.Where(b => b.AuctionId == id).OrderByDescending(b => b.BidAmount).ThenBy(b => b.BidTime).Select(b => (int?)b.BidderId).FirstOrDefaultAsync();
        auction.CurrentBid = input.Amount;
        db.Bids.Add(new Bid { AuctionId = id, BidderId = bidderId, BidAmount = input.Amount, BidTime = now });
        db.Notifications.Add(new Notification { UserId = auction.Listing.SellerId, Category = "auctions", NotificationType = "AuctionNewBid", Title = "New bid on your auction", Body = $"A new bid of {input.Amount:0.00} JOD was placed on ‘{auction.Listing.Title}’.", ActionText = "View auctions", Href = "/legacy/auctions/auctions.html", AuctionId = id, ListingId = auction.ListingId });
        if (previousLeaderId.HasValue && previousLeaderId.Value != bidderId)
            db.Notifications.Add(new Notification { UserId = previousLeaderId.Value, Category = "auctions", NotificationType = "AuctionOutbid", Title = "You have been outbid", Body = $"A higher bid was placed on ‘{auction.Listing.Title}’. Place another bid before the auction ends.", ActionText = "View auctions", Href = "/legacy/auctions/auctions.html", AuctionId = id, ListingId = auction.ListingId });
        await db.SaveChangesAsync(); await tx.CommitAsync();
        return Created($"/api/auctions/{id}", new { auction.AuctionId, auction.CurrentBid, auction.CurrencyCode, bidTime = now });
    }

    [Authorize(Roles = AdminBootstrapper.UserRole), HttpPost("{id:int}/reminder"), HttpPut("{id:int}/reminder")]
    public async Task<IActionResult> Reminder(int id)
    {
        var auction = await db.Auctions.AsNoTracking().SingleOrDefaultAsync(a => a.AuctionId == id);
        if (auction is null) return NotFound();
        if (auction.Status is not ("active" or "live") || auction.EndsAt <= DateTime.UtcNow) return Conflict(new { message = "Reminders are available only for open auctions." });
        var userId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        if (!await db.AuctionReminders.AnyAsync(r => r.AuctionId == id && r.UserId == userId))
        { db.AuctionReminders.Add(new AuctionReminder { UserId = userId, AuctionId = id, CreatedAt = DateTime.UtcNow }); await db.SaveChangesAsync(); }
        return NoContent();
    }

    [Authorize(Roles = AdminBootstrapper.UserRole), HttpDelete("{id:int}/reminder")]
    public async Task<IActionResult> RemoveReminder(int id)
    {
        var userId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        await db.AuctionReminders.Where(r => r.AuctionId == id && r.UserId == userId).ExecuteDeleteAsync();
        return NoContent();
    }
}
