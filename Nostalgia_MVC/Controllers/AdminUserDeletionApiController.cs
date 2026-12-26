using System.Data;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Services;

namespace Nostalgia_MVC.Controllers;

/// <summary>
/// Removes an account and everything that is only its own. An order or a bid also belongs to the other person in it,
/// so an account that has them is suspended instead.
/// </summary>
[ApiController, Authorize(Roles = AdminBootstrapper.AdminRole), Route("api/admin/users/{id:int}")]
public sealed class AdminUserDeletionApiController(ApplicationDbContext db, AuditTrail audit) : ControllerBase
{
    /// <summary>What would be deleted, or why the account has to stay. Nothing changes.</summary>
    [HttpGet("deletion")]
    public async Task<IActionResult> Look(int id)
    {
        if (!await db.Users.AnyAsync(u => u.Id == id)) return NotFound(new { message = "This account is no longer there." });
        return Ok(new { problem = await Problem(id), listings = await db.Listings.CountAsync(l => l.SellerId == id), messages = await db.Feedback.CountAsync(f => f.UserId == id) });
    }

    [HttpDelete]
    public async Task<IActionResult> Delete(int id)
    {
        try
        {
            // Nobody can order or bid on this account's items between the check and the deletion.
            await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
            var name = await db.Users.Where(u => u.Id == id).Select(u => u.FirstName + " " + u.LastName).SingleOrDefaultAsync();
            if (name is null) return NotFound(new { message = "This account is no longer there." });
            if (await Problem(id) is { } problem) return Conflict(new { message = problem });

            var listings = db.Listings.Where(l => l.SellerId == id).Select(l => l.ListingId);
            var auctions = db.Auctions.Where(a => listings.Contains(a.ListingId)).Select(a => a.AuctionId);
            var listingCount = await listings.CountAsync();
            await db.Notifications.Where(n => n.UserId == id || listings.Contains(n.ListingId!.Value) || auctions.Contains(n.AuctionId!.Value)).ExecuteDeleteAsync();
            await db.Auctions.Where(a => listings.Contains(a.ListingId)).ExecuteDeleteAsync();
            await db.Listings.Where(l => l.SellerId == id).ExecuteDeleteAsync();
            await db.Feedback.Where(f => f.UserId == id).ExecuteDeleteAsync();
            await db.EmailJobs.Where(j => j.UserId == id).ExecuteDeleteAsync();
            await db.DeliveryAssignmentOffers.Where(o => o.CourierId == id).ExecuteDeleteAsync();
            await db.CourierProfiles.Where(p => p.UserId == id).ExecuteDeleteAsync();
            await db.UserDeliveryAddresses.Where(a => a.UserId == id).ExecuteDeleteAsync();
            await db.UserPickupAddresses.Where(a => a.UserId == id).ExecuteDeleteAsync();
            await db.UserSettings.Where(s => s.UserId == id).ExecuteDeleteAsync();
            // The database removes the rest with the account: sign-in methods, favourites, reminders and automatic bids.
            await db.Users.Where(u => u.Id == id).ExecuteDeleteAsync();
            await audit.AddAsync("Users", "Account deleted", id, name, details: listingCount == 0 ? null : $"Listings deleted: {listingCount}");
            await db.SaveChangesAsync();
            await tx.CommitAsync();
            return NoContent();
        }
        catch (Exception exception) when (exception.GetBaseException() is SqlException { Number: 547 or 1205 })
        {
            return Conflict(new { message = "This account is being used right now, so nothing was deleted. Please try again." });
        }
    }

    private async Task<string?> Problem(int id)
    {
        if (User.FindFirstValue(ClaimTypes.NameIdentifier) == id.ToString()) return "You cannot delete your own account.";
        if (await db.UserRoles.AnyAsync(r => r.UserId == id && db.Roles.Any(x => x.Id == r.RoleId && x.Name == AdminBootstrapper.AdminRole))) return "Administrator accounts cannot be deleted.";
        if (await db.Orders.AnyAsync(o => o.BuyerId == id || o.SellerId == id)) return "This account has orders, and they are also the record of the other buyer or seller. Suspend the account instead.";
        if (await db.Bids.AnyAsync(b => b.BidderId == id)) return "This account has bids in auctions, and deleting them would change the results. Suspend the account instead.";
        if (await db.Bids.AnyAsync(b => b.Auction.Listing.SellerId == id)) return "People have bid on this account’s auctions. Suspend the account instead.";
        if (await db.Deliveries.AnyAsync(d => d.CourierId == id) || await db.DeliveryAssignmentOffers.AnyAsync(o => o.CourierId == id && o.Status == "Pending")) return "This courier has deliveries, and they are part of customers’ orders. Suspend the account instead.";
        return null;
    }
}
