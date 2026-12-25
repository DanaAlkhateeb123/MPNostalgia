using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;
using Nostalgia_MVC.Models.Validation;
using Nostalgia_MVC.Services;

namespace Nostalgia_MVC.Controllers;

[ApiController, Authorize, Route("api/notifications"), Route("api/users/me/notifications")]
public sealed class NotificationsApiController(ApplicationDbContext db, DeliveryAssignmentService assignments, NotificationViewService views) : ControllerBase
{
    private int UserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpGet("unread-count")]
    public async Task<IActionResult> UnreadCount()
    {
        var unread = db.Notifications.Where(views.WorthShowing(UserId))
            .Where(n => n.UserId == UserId && !n.IsRead && n.Category != "messages");
        // Many bids on one auction are shown as one notice, so they are counted as one.
        var bids = unread.Where(n => n.AuctionId != null && (n.NotificationType == "AuctionNewBid" || n.NotificationType == "AuctionOutbid"));
        var count = await unread.CountAsync() - await bids.CountAsync()
            + await bids.Select(n => new { n.AuctionId, n.NotificationType }).Distinct().CountAsync();
        return Ok(new { count });
    }

    [HttpGet("preview")]
    public async Task<IActionResult> Preview() =>
        Ok(await views.GetAsync(UserId, User.IsInRole(AdminBootstrapper.CourierRole), n => n.Category != "messages", 40));

    [HttpGet]
    public async Task<IActionResult> Get([FromQuery] bool unreadOnly = false) =>
        Ok(await views.GetAsync(UserId, User.IsInRole(AdminBootstrapper.CourierRole), n => !unreadOnly || !n.IsRead));

    /// <summary>The picture of an item this person was notified about, kept by the browser after the first download.</summary>
    [HttpGet("images/{imageId:int}")]
    public async Task<IActionResult> Image(int imageId)
    {
        var source = await db.ListingImages.AsNoTracking()
            .Where(i => i.ListingImageId == imageId && db.Notifications.Any(n => n.UserId == UserId
                && (n.ListingId == i.ListingId || (n.Order != null && n.Order.ListingId == i.ListingId)
                    || db.Auctions.Any(a => a.AuctionId == n.AuctionId && a.ListingId == i.ListingId))))
            .Select(i => i.ImageSource).SingleOrDefaultAsync();
        if (!StoredPicture.TryRead(source, out var bytes, out var type)) return NotFound();
        Response.Headers.CacheControl = "private, max-age=604800, immutable";
        Response.Headers.XContentTypeOptions = "nosniff";
        return File(bytes, type);
    }

    [HttpPatch("{id:int}/read")]
    public async Task<IActionResult> MarkRead(int id)
    {
        var notification = await db.Notifications.SingleOrDefaultAsync(n => n.NotificationId == id && n.UserId == UserId);
        if (notification is null) return NotFound(); notification.IsRead = true; await db.SaveChangesAsync(); return NoContent();
    }

    [HttpPost("read-all"), HttpPatch("read-all")]
    public async Task<IActionResult> MarkAllRead()
    {
        await db.Notifications.Where(n => n.UserId == UserId && !n.IsRead).ExecuteUpdateAsync(s => s.SetProperty(n => n.IsRead, true));
        return NoContent();
    }

    public sealed record PickupUpdate([Required] PickupInput Pickup, [Required] string PickupStatus, bool IsRead = true);
    public sealed record PickupInput([Required, MaxLength(160)] string Name, [Required, JordanianMobile, MaxLength(30)] string Phone,
        [Required, MaxLength(80)] string Governorate, [Required, MaxLength(100)] string City, [Required, MaxLength(200)] string Address,
        [Required, MaxLength(80)] string Building, [MaxLength(80)] string? Unit, [MaxLength(500)] string? Notes,
        [Range(-90,90)] decimal Latitude, [Range(-180,180)] decimal Longitude);

    [HttpPatch("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] JsonElement input)
    {
        int? readyDeliveryId = null;
        var notification = await db.Notifications.SingleOrDefaultAsync(n => n.NotificationId == id && n.UserId == UserId);
        if (notification is null) return NotFound();
        if (input.TryGetProperty("isRead", out var read) && read.ValueKind is JsonValueKind.True or JsonValueKind.False) notification.IsRead = read.GetBoolean();
        if (input.TryGetProperty("pickup", out var pickupElement) && pickupElement.ValueKind == JsonValueKind.Object)
        {
            if (notification.OrderId is null) return Conflict(new { message = "This notification is not linked to an order." });
            var pickup = pickupElement.Deserialize<PickupInput>(new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web));
            if (pickup is null) return BadRequest(new { message = "Pickup details are required." });
            var validationResults = new List<ValidationResult>();
            if (!Validator.TryValidateObject(pickup, new ValidationContext(pickup), validationResults, validateAllProperties: true))
                return BadRequest(new { errors = validationResults.Select(result => result.ErrorMessage) });
            var delivery = await db.Deliveries.Include(d => d.PickupDetails).Include(d => d.Order).ThenInclude(o => o.TrackingEvents)
                .SingleOrDefaultAsync(d => d.OrderId == notification.OrderId && d.Order.SellerId == UserId);
            if (delivery is null) return Forbid();
            if (delivery.Order.Status is not ("Order Confirmed" or "Preparing")) return Conflict(new { message = "Pickup details can only be changed before the order ships." });
            var details = delivery.PickupDetails;
            var isNewSchedule = details is null || details.Status != "scheduled";
            var pickupChanged = details is null
                || details.ContactName != pickup.Name.Trim() || details.PhoneNumber != pickup.Phone.Trim()
                || details.Governorate != pickup.Governorate.Trim() || details.City != pickup.City.Trim()
                || details.Street != pickup.Address.Trim() || details.Building != pickup.Building.Trim()
                || details.Unit != pickup.Unit?.Trim() || details.PickupNotes != pickup.Notes?.Trim()
                || details.Latitude != pickup.Latitude || details.Longitude != pickup.Longitude
                || details.Status != "scheduled";
            if (details is null) { details = new PickupDetails { DeliveryId = delivery.DeliveryId }; db.PickupDetails.Add(details); }
            details.ContactName = pickup.Name.Trim(); details.PhoneNumber = pickup.Phone.Trim(); details.Governorate = pickup.Governorate.Trim(); details.City = pickup.City.Trim(); details.Street = pickup.Address.Trim(); details.Building = pickup.Building.Trim(); details.Unit = pickup.Unit?.Trim(); details.PreferredPickupAt = null; details.PickupNotes = pickup.Notes?.Trim(); details.Latitude = pickup.Latitude; details.Longitude = pickup.Longitude; details.Status = "scheduled"; details.UpdatedAt = DateTime.UtcNow;
            delivery.Status = "Pickup Scheduled";
            if (pickupChanged)
            {
                var eventAt = DateTime.UtcNow;
                delivery.Order.TrackingEvents.Add(new OrderTrackingEvent
                {
                    Status = isNewSchedule ? "Pickup Scheduled" : "Pickup details updated",
                    Description = isNewSchedule ? "The seller saved pickup details. Pickup coordination is underway." : "The seller updated the pickup location or contact details.",
                    EventAt = eventAt, Location = pickup.City.Trim() + ", " + pickup.Governorate.Trim(), RecordedByUserId = UserId
                });
            }
            if (delivery.Order.Status == "Preparing") readyDeliveryId = delivery.DeliveryId;
        }
        notification.IsRead = notification.IsRead || (input.TryGetProperty("isRead", out var isRead) && isRead.ValueKind == JsonValueKind.True);
        await db.SaveChangesAsync();
        if (readyDeliveryId.HasValue) await assignments.OfferNextAsync(readyDeliveryId.Value);
        return NoContent();
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var notification = await db.Notifications.SingleOrDefaultAsync(n => n.NotificationId == id && n.UserId == UserId);
        if (notification is null) return NoContent(); db.Notifications.Remove(notification); await db.SaveChangesAsync(); return NoContent();
    }
}
