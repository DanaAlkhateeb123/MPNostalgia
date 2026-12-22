using System.ComponentModel.DataAnnotations;
using System.Data;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;
using Nostalgia_MVC.Services;

namespace Nostalgia_MVC.Controllers;

[ApiController, Route("api/auctions")]
public sealed class AuctionsApiController(ApplicationDbContext db) : ControllerBase
{
    public sealed record BidInput([Range(0.01, 999999999)] decimal Amount);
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
            minimumIncrement = AuctionLifecycleService.MinimumIncrement, id = a.AuctionId, a.AuctionId, a.ListingId, listing = a.Listing.Title, title = a.Listing.Title,
            a.Listing.Category.CategoryKey, category = a.Listing.Category.CategoryName, a.Listing.ItemCondition,
            sellerName = a.Listing.Seller.FirstName + " " + a.Listing.Seller.LastName,
            a.StartingPrice, a.CurrentBid, a.CurrencyCode, a.StartsAt, a.EndsAt, a.Status,
            bidCount = a.Bids.Count, participantCount = a.Bids.Select(b => b.BidderId).Distinct().Count(),
            currentUserBid = userId == null ? null : a.Bids.Where(b => b.BidderId == userId).OrderByDescending(b => b.BidAmount).Select(b => (decimal?)b.BidAmount).FirstOrDefault(),
            currentUserWon = a.Status == "ended" && userId != null && a.WinnerUserId == userId,
            userWinning = (a.Status == "active" || a.Status == "live") && userId != null && a.Bids.OrderByDescending(b => b.BidAmount).ThenBy(b => b.BidTime).ThenBy(b => b.BidId).Select(b => (int?)b.BidderId).FirstOrDefault() == userId,
            currentUserReminder = userId != null && db.AuctionReminders.Any(r => r.AuctionId == a.AuctionId && r.UserId == userId),
            reminderSet = userId != null && db.AuctionReminders.Any(r => r.AuctionId == a.AuctionId && r.UserId == userId),
            image = a.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault(),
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
                a.AuctionId, a.ListingId, a.Listing.Title, a.Listing.Description, a.Listing.ItemCondition,
                a.Listing.Material, location = a.Listing.ItemLocation, category = a.Listing.Category.CategoryName,
                a.StartingPrice, a.CurrentBid, a.CurrencyCode, a.StartsAt, a.EndsAt, a.Status, a.WinnerUserId,
                bidCount = a.Bids.Count, participantCount = a.Bids.Select(b => b.BidderId).Distinct().Count(),
                image = a.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault(),
                sellerId = a.Listing.SellerId, sellerName = a.Listing.Seller.FirstName + " " + a.Listing.Seller.LastName,
                bids = a.Bids.OrderByDescending(b => b.BidTime).Take(20).Select(b => new { b.BidAmount, b.BidTime, bidder = b.Bidder.FirstName }),
                currentUserBid = userId == null ? null : a.Bids.Where(b => b.BidderId == userId).OrderByDescending(b => b.BidAmount).Select(b => (decimal?)b.BidAmount).FirstOrDefault(),
                leaderId = a.Bids.OrderByDescending(b => b.BidAmount).ThenBy(b => b.BidTime).ThenBy(b => b.BidId).Select(b => (int?)b.BidderId).FirstOrDefault(),
                isWatching = userId != null && db.AuctionReminders.Any(r => r.AuctionId == a.AuctionId && r.UserId == userId)
            }).SingleOrDefaultAsync();
        if (row is null) return NotFound();
        var won = row.Status == "ended" && userId.HasValue && row.WinnerUserId == userId;
        return Ok(new {
            minimumIncrement = AuctionLifecycleService.MinimumIncrement, row.AuctionId, row.ListingId, id = row.AuctionId, listing = row.Title, row.Title, row.Description,
            row.ItemCondition, condition = row.ItemCondition, row.Material, row.location, row.category,
            row.StartingPrice, row.CurrentBid, price = row.CurrentBid, row.CurrencyCode, row.StartsAt, row.EndsAt,
            row.Status, row.bidCount, row.participantCount, row.image, row.sellerId, row.sellerName, row.bids,
            row.currentUserBid, row.isWatching, currentUserWon = won, isCurrentUserWinner = won, canCheckout = won,
            userWinning = (row.Status == "active" || row.Status == "live") && userId.HasValue && row.leaderId == userId,
            isLive = (row.Status == "active" || row.Status == "live") && row.StartsAt <= now && row.EndsAt > now
        });
    }

    [Authorize(Roles = AdminBootstrapper.UserRole), HttpPost("{id:int}/bids")]
    public async Task<IActionResult> Bid(int id, BidInput input)
    {
        var bidderId = CurrentUserId!.Value;
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var auction = await db.Auctions.Include(a => a.Listing).SingleOrDefaultAsync(a => a.AuctionId == id);
        if (auction is null) return NotFound();
        var now = DateTime.UtcNow;
        if (auction.Listing.SellerId == bidderId) return BadRequest(new { message = "Sellers cannot bid on their own listing." });
        if (auction.Status is not ("active" or "live") || auction.StartsAt > now || auction.EndsAt <= now)
            return Conflict(new { message = "This auction is not accepting bids." });
        if (input.Amount < auction.CurrentBid + AuctionLifecycleService.MinimumIncrement)
            return BadRequest(new { message = $"The minimum next bid is {auction.CurrentBid + AuctionLifecycleService.MinimumIncrement:0.00} JOD." });
        var previousLeaderId = await db.Bids.Where(b => b.AuctionId == id).OrderByDescending(b => b.BidAmount)
            .ThenBy(b => b.BidTime).ThenBy(b => b.BidId).Select(b => (int?)b.BidderId).FirstOrDefaultAsync();
        auction.CurrentBid = input.Amount;
        db.Bids.Add(new Bid { AuctionId = id, BidderId = bidderId, BidAmount = input.Amount, BidTime = now });
        db.Notifications.Add(new Notification { UserId = auction.Listing.SellerId, Category = "auctions", NotificationType = "AuctionNewBid", Title = "New bid on your auction", Body = $"A new bid of {input.Amount:0.00} JOD was placed on ‘{auction.Listing.Title}’.", ActionText = "View auctions", Href = "/legacy/auctions/auctions.html", AuctionId = id, ListingId = auction.ListingId });
        if (previousLeaderId.HasValue && previousLeaderId.Value != bidderId)
            db.Notifications.Add(new Notification { UserId = previousLeaderId.Value, Category = "auctions", NotificationType = "AuctionOutbid", Title = "You have been outbid", Body = $"A higher bid was placed on ‘{auction.Listing.Title}’. Place another bid before the auction ends.", ActionText = "View auctions", Href = "/legacy/auctions/auctions.html", AuctionId = id, ListingId = auction.ListingId });
        await db.SaveChangesAsync(); await tx.CommitAsync();
        return Created($"/api/auctions/{id}", new { auction.AuctionId, auction.CurrentBid, auction.CurrencyCode, bidTime = now, currentUserBid = input.Amount, userWinning = true });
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


