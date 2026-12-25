using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;
using Nostalgia_MVC.Models.Validation;
using Nostalgia_MVC.Services;

namespace Nostalgia_MVC.Controllers;

[ApiController, Authorize(Roles = AdminBootstrapper.AdminRole), Route("api/admin/couriers")]
public sealed class AdminCourierApiController(ApplicationDbContext db, UserManager<NostalgiaUser> users, PickupCodeService pickupCodes, DeliveryAssignmentService assignments, AuditTrail audit) : ControllerBase
{
    public sealed record CreateCourierInput([Required, EmailAddress, MaxLength(255)] string Email, [Required, MinLength(10)] string Password,
        [Required, MaxLength(80)] string FirstName, [Required, MaxLength(80)] string LastName, [Required, JordanianMobile, MaxLength(30)] string Phone);
    public sealed record UpdateCourierInput([Required, MaxLength(80)] string FirstName, [Required, MaxLength(80)] string LastName,
        [Required, JordanianMobile, MaxLength(30)] string Phone, bool IsActive);
    public sealed record ResetCourierPasswordInput([Required, MinLength(10)] string NewPassword);
    public sealed record AssignInput([Range(1, int.MaxValue)] int CourierId);

    [HttpGet]
    public async Task<IActionResult> Couriers()
    {
        var roleUsers = await users.GetUsersInRoleAsync(AdminBootstrapper.CourierRole);
        var ids = roleUsers.Select(x => x.Id).ToArray();
        var activeCounts = await db.Deliveries.AsNoTracking().Where(x => x.CourierId != null && x.Status != "Completed" && x.Status != "Cancelled" && x.Order.Status != "Completed" && x.Order.Status != "Cancelled")
            .GroupBy(x => x.CourierId!.Value).Select(x => new { UserId = x.Key, Count = x.Count() }).ToDictionaryAsync(x => x.UserId, x => x.Count);
        var now = DateTime.UtcNow;
        var pendingCounts = await db.DeliveryAssignmentOffers.AsNoTracking().Where(x => x.Status == "Pending" && x.ExpiresAt > now)
            .GroupBy(x => x.CourierId).Select(x => new { UserId = x.Key, Count = x.Count() }).ToDictionaryAsync(x => x.UserId, x => x.Count);
        var completedCounts = await db.Deliveries.AsNoTracking().Where(x => x.CourierId != null && (x.Status == "Completed" || x.Order.Status == "Completed"))
            .GroupBy(x => x.CourierId!.Value).Select(x => new { UserId = x.Key, Count = x.Count() }).ToDictionaryAsync(x => x.UserId, x => x.Count);
        var profiles = await db.CourierProfiles.AsNoTracking().Where(x => ids.Contains(x.UserId)).Include(x => x.User).OrderByDescending(x => x.User.CreatedAt).ThenByDescending(x => x.UserId).ToListAsync();
        return Ok(profiles.Select(x => { var active = activeCounts.GetValueOrDefault(x.UserId); var pending = pendingCounts.GetValueOrDefault(x.UserId); var slots = active + pending; return new { id = x.UserId, createdAt = x.User.CreatedAt, x.User.FirstName, x.User.LastName, email = x.User.Email, phone = x.User.PhoneNumber, availability = DeliveryAssignmentService.EffectiveAvailability(x.Availability, slots), isActive = x.IsActive, activeDeliveries = active, pendingOffers = pending, slotsUsed = slots, capacityLimit = DeliveryAssignmentService.MaxOpenDeliveriesPerCourier, completedDeliveries = completedCounts.GetValueOrDefault(x.UserId), updatedAt = x.UpdatedAt }; }));
    }

    [HttpPost]
    public async Task<IActionResult> CreateCourier(CreateCourierInput input)
    {
        var email = input.Email.Trim();
        if (string.Equals(email, AdminBootstrapper.AdminEmail, StringComparison.OrdinalIgnoreCase)) return Conflict(new { message = "The administrator account cannot be used as a Courier." });
        var user = new NostalgiaUser { UserName = email, Email = email, FirstName = input.FirstName.Trim(), LastName = input.LastName.Trim(), PhoneNumber = input.Phone.Trim(), CreatedAt = DateTime.UtcNow };
        var created = await users.CreateAsync(user, input.Password);
        if (!created.Succeeded) return BadRequest(new { message = string.Join(" ", created.Errors.Select(x => x.Description)), errors = created.Errors.Select(x => x.Description) });
        var roleResult = await users.AddToRoleAsync(user, AdminBootstrapper.CourierRole);
        if (!roleResult.Succeeded) { await users.DeleteAsync(user); return StatusCode(500, new { message = string.Join(" ", roleResult.Errors.Select(x => x.Description)), errors = roleResult.Errors.Select(x => x.Description) }); }
        db.CourierProfiles.Add(new CourierProfile { UserId = user.Id, IsActive = true, Availability = "Available" });
        await audit.AddAsync("Couriers", "Courier added", user.Id, user.FirstName + " " + user.LastName);
        try { await db.SaveChangesAsync(); }
        catch { await users.DeleteAsync(user); throw; }
        return CreatedAtAction(nameof(Couriers), new { id = user.Id }, new { id = user.Id, user.Email, user.FirstName, user.LastName, availability = "Available", active = true });
    }

    [HttpPut("{courierId:int}")]
    public async Task<IActionResult> UpdateCourier(int courierId, UpdateCourierInput input)
    {
        var courier = await users.FindByIdAsync(courierId.ToString());
        if (courier is null || !await users.IsInRoleAsync(courier, AdminBootstrapper.CourierRole)) return NotFound();
        var profile = await db.CourierProfiles.SingleOrDefaultAsync(x => x.UserId == courierId);
        if (profile is null) return NotFound();
        if (!input.IsActive && profile.IsActive && await db.Deliveries.AnyAsync(x => x.CourierId == courierId && x.Status != "Completed" && x.Status != "Cancelled" && x.Status != "Delivered Awaiting Buyer" && x.Order.Status != "Completed" && x.Order.Status != "Cancelled" && x.Order.Status != "Delivered Awaiting Buyer"))
            return Conflict(new { message = "Reassign or complete this Courier’s active delivery before deactivating the account." });
        var edited = courier.FirstName != input.FirstName.Trim() || courier.LastName != input.LastName.Trim() || courier.PhoneNumber != input.Phone.Trim();
        courier.FirstName = input.FirstName.Trim(); courier.LastName = input.LastName.Trim(); courier.PhoneNumber = input.Phone.Trim();
        var update = await users.UpdateAsync(courier);
        if (!update.Succeeded) return BadRequest(new { message = string.Join(" ", update.Errors.Select(x => x.Description)), errors = update.Errors.Select(x => x.Description) });
        var courierName = courier.FirstName + " " + courier.LastName;
        if (edited) await audit.AddAsync("Couriers", "Courier details changed", courierId, courierName);
        if (profile.IsActive != input.IsActive) await audit.AddAsync("Couriers", input.IsActive ? "Courier activated" : "Courier deactivated", courierId, courierName, input.IsActive ? "Inactive" : "Active", input.IsActive ? "Active" : "Inactive");
        profile.IsActive = input.IsActive; profile.UpdatedAt = DateTime.UtcNow;
        var expiredOfferDeliveryIds = new List<int>();
        if (!input.IsActive)
        {
            var now = DateTime.UtcNow;
            var pendingOffers = await db.DeliveryAssignmentOffers.Where(x => x.CourierId == courierId && x.Status == "Pending").ToListAsync();
            foreach (var offer in pendingOffers) { offer.Status = "Expired"; offer.ExpiredAt = now; offer.RespondedAt = now; expiredOfferDeliveryIds.Add(offer.DeliveryId); }
        }
        await db.SaveChangesAsync();
        await users.UpdateSecurityStampAsync(courier);
        foreach (var deliveryId in expiredOfferDeliveryIds) await assignments.OfferNextAsync(deliveryId);
        if (expiredOfferDeliveryIds.Count > 0) await assignments.OfferWaitingAsync();
        return NoContent();
    }

    [HttpPost("{courierId:int}/reset-password")]
    public async Task<IActionResult> ResetCourierPassword(int courierId, ResetCourierPasswordInput input)
    {
        var courier = await users.FindByIdAsync(courierId.ToString());
        if (courier is null || !await users.IsInRoleAsync(courier, AdminBootstrapper.CourierRole)) return NotFound();
        if (!await db.CourierProfiles.AnyAsync(x => x.UserId == courierId)) return NotFound();

        var token = await users.GeneratePasswordResetTokenAsync(courier);
        await audit.AddAsync("Couriers", "Courier password reset", courierId, courier.FirstName + " " + courier.LastName);
        var result = await users.ResetPasswordAsync(courier, token, input.NewPassword);
        if (!result.Succeeded)
            return BadRequest(new { message = string.Join(" ", result.Errors.Select(x => x.Description)), errors = result.Errors.Select(x => x.Description) });

        return NoContent();
    }

    [HttpGet("deliveries")]
    public async Task<IActionResult> Deliveries([FromQuery] string? status = null)
    {
        var query = db.Deliveries.AsNoTracking().AsQueryable();
        if (string.Equals(status, "Completed", StringComparison.OrdinalIgnoreCase))
            query = query.Where(x => x.Status == "Completed" || x.Order.Status == "Completed");
        else if (string.Equals(status, "Cancelled", StringComparison.OrdinalIgnoreCase))
            query = query.Where(x => x.Status == "Cancelled" || x.Order.Status == "Cancelled");
        else if (!string.IsNullOrWhiteSpace(status) && !string.Equals(status, "all", StringComparison.OrdinalIgnoreCase))
            query = query.Where(x => x.Status == status);
        var rows = await query.OrderByDescending(x => x.Order.CreatedAt).Select(x => new
        {
            id = x.DeliveryId, orderId = x.OrderId, x.Order.OrderNumber, title = x.Order.Listing.Title,
            image = x.Order.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault(),
            sellerName = x.Order.Seller.FirstName + " " + x.Order.Seller.LastName, sellerPhone = x.PickupDetails == null ? null : x.PickupDetails.PhoneNumber,
            pickupAddress = x.PickupDetails == null ? null : x.PickupDetails.Building + ", " + x.PickupDetails.Street + ", " + x.PickupDetails.City + ", " + x.PickupDetails.Governorate,
            buyerName = x.RecipientName, buyerPhone = x.PhoneNumber, deliveryAddress = x.Building + ", " + x.Street + ", " + x.City + ", " + x.Governorate,
            status = (x.Order.Status == "Completed" || x.Order.Status == "Cancelled") ? x.Order.Status : x.Status, orderStatus = x.Order.Status, courierId = x.CourierId, courierName = x.Courier == null ? null : x.Courier.FirstName + " " + x.Courier.LastName,
            assignedAt = x.AssignedAt, createdAt = x.Order.CreatedAt, offers = x.Offers.OrderByDescending(o => o.OfferedAt).Select(o => new { o.OfferId, o.CourierId, courierName = o.Courier.FirstName + " " + o.Courier.LastName, o.Status, isCurrentAssignment = x.CourierId == o.CourierId, o.OfferedAt, o.RespondedAt, o.ExpiresAt })
        }).ToListAsync();
        return Ok(rows);
    }

    [HttpPost("deliveries/{deliveryId:int}/assign")]
    public async Task<IActionResult> Assign(int deliveryId, AssignInput input)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        var delivery = await db.Deliveries.Include(x => x.Order).ThenInclude(x => x.TrackingEvents).Include(x => x.PickupDetails)
            .Include(x => x.Offers).SingleOrDefaultAsync(x => x.DeliveryId == deliveryId);
        if (delivery is null) return NotFound();
        var courier = await users.FindByIdAsync(input.CourierId.ToString());
        var profile = await db.CourierProfiles.SingleOrDefaultAsync(x => x.UserId == input.CourierId && x.IsActive);
        if (courier is null || profile is null || !await users.IsInRoleAsync(courier, AdminBootstrapper.CourierRole)) return BadRequest(new { message = "Choose an active Courier account." });
        if (delivery.Order.Status is not ("Preparing" or "Courier Assigned") || delivery.PickupDetails is null || delivery.PickedUpAt is not null || delivery.Status is "Pickup In Progress" or "Picked Up" or "Out for Delivery" or "Delivered Awaiting Buyer" or "Completed") return Conflict(new { message = "The seller must confirm preparation and pickup details before assignment. Deliveries already in pickup or transit cannot be reassigned here." });
        if (delivery.CourierId == input.CourierId) return Conflict(new { message = "This Courier is already assigned to the delivery." });
        var now = DateTime.UtcNow;
        var workload = await db.Deliveries.CountAsync(x => x.CourierId == input.CourierId && x.Status != "Completed" && x.Status != "Cancelled" && x.Order.Status != "Completed" && x.Order.Status != "Cancelled");
        var reservations = await db.DeliveryAssignmentOffers.CountAsync(x => x.CourierId == input.CourierId && x.DeliveryId != deliveryId && x.Status == "Pending" && x.ExpiresAt > now);
        if (workload + reservations >= DeliveryAssignmentService.MaxOpenDeliveriesPerCourier) return Conflict(new { message = "This Courier already has 3 active deliveries or pending offers." });

        var previousCourierId = delivery.CourierId;
        if (previousCourierId.HasValue)
        {
            var previousProfile = await db.CourierProfiles.SingleOrDefaultAsync(x => x.UserId == previousCourierId.Value);
            if (previousProfile?.Availability == "Busy") { previousProfile.Availability = "Available"; previousProfile.UpdatedAt = now; }
            var previous = await users.FindByIdAsync(previousCourierId.Value.ToString());
            if (previous is not null) db.Notifications.Add(new Notification { UserId = previousCourierId.Value, Category = "orders", NotificationType = "delivery_reassigned", Title = "Delivery reassigned", Body = $"Order #{delivery.Order.OrderNumber} was reassigned by Nostalgia Admin.", OrderId = delivery.OrderId });
        }
        var previousName = previousCourierId is null ? null : await db.Users.Where(u => u.Id == previousCourierId).Select(u => u.FirstName + " " + u.LastName).SingleOrDefaultAsync();
        await audit.AddAsync("Deliveries", previousCourierId is null ? "Courier assigned" : "Courier changed", deliveryId, "#" + delivery.Order.OrderNumber, previousName, courier.FirstName + " " + courier.LastName);
        foreach (var pending in delivery.Offers.Where(x => x.Status == "Pending")) { pending.Status = "Expired"; pending.ExpiredAt = now; pending.RespondedAt = now; }
        delivery.Offers.Add(new DeliveryAssignmentOffer { CourierId = courier.Id, Status = "Accepted", OfferedAt = now, RespondedAt = now, ExpiresAt = now });
        delivery.CourierId = courier.Id; delivery.AssignedAt = now; delivery.AcceptedAt = now; delivery.Status = "Courier Assigned"; delivery.Order.Status = "Courier Assigned";
        profile.UpdatedAt = now;
        pickupCodes.Issue(delivery.PickupDetails, now);
        delivery.Order.TrackingEvents.Add(new OrderTrackingEvent { Status = "Courier Assigned", Description = "An administrator assigned a Courier to the delivery.", EventAt = now, RecordedByUserId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!) });
        db.Notifications.AddRange(
            new Notification { UserId = courier.Id, Category = "orders", NotificationType = "delivery_assigned", Title = "Delivery assigned to you", Body = $"You were assigned order #{delivery.Order.OrderNumber}. Review the pickup and drop-off details.", OrderId = delivery.OrderId, Href = "/legacy/courier/deliveries" },
            new Notification { UserId = delivery.Order.SellerId, Category = "orders", NotificationType = "courier_assigned", Title = "Courier assigned", Body = $"A Courier accepted pickup for order #{delivery.Order.OrderNumber}. Your pickup code is available in Selling.", OrderId = delivery.OrderId });
        await db.SaveChangesAsync(); await transaction.CommitAsync();
        await assignments.OfferWaitingAsync();
        return Ok(new { deliveryId, courierId = courier.Id, status = delivery.Status, pickupCodeExpiresAt = delivery.PickupDetails.VerificationCodeExpiresAt });
    }

    [HttpGet("deliveries/summary")]
    public async Task<IActionResult> Summary()
    {
        var all = db.Deliveries.AsNoTracking();
        return Ok(new { total = await all.CountAsync(), unassigned = await all.CountAsync(x => x.CourierId == null && x.Status == "Unassigned" && x.Order.Status == "Preparing"), offered = await all.CountAsync(x => x.Status == "Offer Pending" && x.Order.Status == "Preparing"), active = await all.CountAsync(x => x.CourierId != null && x.Status != "Completed" && x.Status != "Cancelled" && x.Order.Status != "Completed" && x.Order.Status != "Cancelled" && x.Status != "Delivered Awaiting Buyer" && x.Order.Status != "Delivered Awaiting Buyer"), awaitingBuyerConfirmation = await all.CountAsync(x => x.Status == "Delivered Awaiting Buyer" || x.Order.Status == "Delivered Awaiting Buyer"), completed = await all.CountAsync(x => x.Status == "Completed" || x.Order.Status == "Completed") });
    }
}
