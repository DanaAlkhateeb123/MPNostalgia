using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Controllers;

[ApiController, Route("api/reviews")]
public sealed class ReviewsApiController(ApplicationDbContext db) : ControllerBase
{
    public sealed record ReviewInput([Range(1, 5)] int SatisfactionRating, [Range(1, 5)] int SellerRating, [Required, MaxLength(5000)] string ReviewText, [EmailAddress, MaxLength(255)] string? Email);
    [HttpGet]
    public async Task<IActionResult> Featured([FromQuery] bool featured = true, [FromQuery] int limit = 8)
    {
        limit = Math.Clamp(limit, 1, 50);
        var rows = await db.Reviews.AsNoTracking().Where(r => r.Order.Status == "Completed")
            .OrderByDescending(r => r.CreatedAt).Take(limit)
            .Select(r => new { id = r.ReviewId, rating = r.SellerRating, satisfactionRating = r.SatisfactionRating,
                quote = r.ReviewText, text = r.ReviewText, author = r.Order.Buyer.FirstName + " " + r.Order.Buyer.LastName,
                name = r.Order.Buyer.FirstName + " " + r.Order.Buyer.LastName, createdAt = r.CreatedAt })
            .ToListAsync();
        return Ok(rows);
    }

    [Authorize(Roles = AdminBootstrapper.UserRole), HttpPost]
    public async Task<IActionResult> CreateFromFeedback(ReviewInput input, [FromQuery] int? orderId = null)
    {
        var buyerId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        if (orderId is null) orderId = await db.Orders.Where(o => o.BuyerId == buyerId && o.Status == "Completed" && !db.Reviews.Any(r => r.OrderId == o.OrderId)).OrderByDescending(o => o.CreatedAt).Select(o => (int?)o.OrderId).FirstOrDefaultAsync();
        if (orderId is null) return Conflict(new { message = "A completed, not-yet-reviewed order is required." });
        return await CreateForOrder(orderId.Value, input, buyerId);
    }

    [Authorize(Roles = AdminBootstrapper.UserRole), HttpPost("orders/{orderId:int}")]
    public async Task<IActionResult> Create(int orderId, ReviewInput input)
    {
        var buyerId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        return await CreateForOrder(orderId, input, buyerId);
    }

    private async Task<IActionResult> CreateForOrder(int orderId, ReviewInput input, int buyerId)
    {
        var order = await db.Orders.SingleOrDefaultAsync(o => o.OrderId == orderId && o.BuyerId == buyerId);
        if (order is null) return NotFound(); if (order.Status != "Completed") return Conflict(new { message = "Reviews are available after order completion." });
        if (await db.Reviews.AnyAsync(r => r.OrderId == orderId)) return Conflict(new { message = "This order already has a review." });
        var review = new Review { OrderId = orderId, SatisfactionRating = input.SatisfactionRating, SellerRating = input.SellerRating, ReviewText = input.ReviewText.Trim(), FollowUpEmail = input.Email?.Trim(), CreatedAt = DateTime.UtcNow };
        db.Reviews.Add(review); await db.SaveChangesAsync(); return Created($"/api/reviews/{review.ReviewId}", new { review.ReviewId });
    }
}
