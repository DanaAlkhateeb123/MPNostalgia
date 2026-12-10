using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Controllers;

[ApiController, Authorize(Roles = AdminBootstrapper.UserRole), Route("api/favorites"), Route("api/users/me/favorites")]
public sealed class FavoritesApiController(ApplicationDbContext db) : ControllerBase
{
    private int UserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpGet]
    public async Task<IActionResult> Get() => Ok(await db.Favorites.AsNoTracking().Where(f => f.UserId == UserId).OrderByDescending(f => f.CreatedAt).Select(f => new { f.ListingId, f.CreatedAt, f.Listing.Title, f.Listing.Price, f.Listing.CurrencyCode, f.Listing.Status, Seller = f.Listing.Seller.FirstName + " " + f.Listing.Seller.LastName, f.Listing.ItemLocation, f.Listing.ItemCondition, image = f.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault() }).ToListAsync());

    [HttpPut("{listingId:int}")]
    public async Task<IActionResult> Add(int listingId)
    {
        if (!await db.Listings.AnyAsync(l => l.ListingId == listingId)) return NotFound();
        if (!await db.Favorites.AnyAsync(f => f.UserId == UserId && f.ListingId == listingId))
        { db.Favorites.Add(new Favorite { UserId = UserId, ListingId = listingId, CreatedAt = DateTime.UtcNow }); await db.SaveChangesAsync(); }
        return NoContent();
    }

    [HttpDelete("{listingId:int}")]
    public async Task<IActionResult> Remove(int listingId)
    {
        var favorite = await db.Favorites.FindAsync(UserId, listingId);
        if (favorite is null) return NoContent();
        db.Favorites.Remove(favorite); await db.SaveChangesAsync(); return NoContent();
    }
}
