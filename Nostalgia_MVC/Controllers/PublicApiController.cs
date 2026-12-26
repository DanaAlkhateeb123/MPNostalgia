using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Controllers;

[ApiController]
public sealed class PublicApiController(ApplicationDbContext db, Services.SiteRules rules) : ControllerBase
{
    [HttpGet("/api/public/stats")]
    public async Task<IActionResult> Stats()
    {
        var completed = await db.Orders.CountAsync(o => o.Status == "Completed");
        var average = await db.Reviews.Where(r => r.Order.Status == "Completed").Select(r => (double?)r.SellerRating).AverageAsync();
        var cities = await db.Users.Where(u => u.City != null && u.City != "").Select(u => u.City!).Distinct().CountAsync();
        // The same pieces a visitor can open now, and the people who buy and sell (not admins or couriers).
        var pieces = await db.Listings.CountAsync(x => (x.Status == "approved" || x.Status == "active" || x.Status == "published")
            && !db.Orders.Any(o => o.ListingId == x.ListingId && o.Status != "Cancelled")
            && (x.Auction == null ? x.ListingType == null || !x.ListingType.ToLower().Contains("auction") : x.Auction.Status == "active" || x.Auction.Status == "live"));
        var members = await db.Users.CountAsync(u => !db.UserRoles.Any(ur => ur.UserId == u.Id && db.Roles.Any(r => r.Id == ur.RoleId && (r.Name == "ADMIN" || r.Name == "COURIER"))));
        var categories = await db.Categories.CountAsync();
        return Ok(new { piecesRehomed = completed, averageRating = average, citiesCount = cities, piecesAvailable = pieces, membersCount = members, categoriesCount = categories });
    }

    /// <summary>The line on top of the site, in the languages the administrator wrote it in. Empty when it is switched off.</summary>
    [HttpGet("/api/public/announcement")]
    public async Task<IActionResult> Announcement(CancellationToken cancellationToken)
    {
        var site = await rules.CurrentAsync(cancellationToken);
        return Ok(new { english = site.AnnouncementOn ? site.Announcement ?? site.AnnouncementArabic : null, arabic = site.AnnouncementOn ? site.AnnouncementArabic ?? site.Announcement : null });
    }

    public sealed record ContactInput([Required, MinLength(2), MaxLength(160)] string Name,
        [Required, EmailAddress, MaxLength(255)] string Email, [Required, MaxLength(80)] string Topic,
        [Required, MinLength(10), MaxLength(10000)] string Message);

    [HttpPost("/api/contact-messages")]
    public async Task<IActionResult> Contact(ContactInput input)
    {
        int? userId = int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;
        var record = new Feedback { UserId = userId, Name = input.Name.Trim(), Email = input.Email.Trim(), Topic = input.Topic.Trim(), MessageText = input.Message.Trim(), Status = "New", SubmittedAt = DateTime.UtcNow };
        db.Feedback.Add(record); await db.SaveChangesAsync();
        return Created($"/api/contact-messages/{record.FeedbackId}", new { id = record.FeedbackId, record.Status, record.SubmittedAt });
    }
}
