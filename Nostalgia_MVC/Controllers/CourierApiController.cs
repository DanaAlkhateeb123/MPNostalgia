using System.Security.Claims;
using System.Security.Cryptography;
using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;
using Nostalgia_MVC.Models.Validation;
using Nostalgia_MVC.Services;

namespace Nostalgia_MVC.Controllers;

[ApiController, Authorize(Roles = AdminBootstrapper.CourierRole), Route("api/courier")]
public sealed class CourierApiController(ApplicationDbContext db, DeliveryAssignmentService assignments, PickupCodeService pickupCodes) : ControllerBase
{
    private int UserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
    private Task<bool> ActiveCourier() => db.CourierProfiles.AnyAsync(x => x.UserId == UserId && x.IsActive);

    public sealed record AvailabilityInput([Required, RegularExpression("^Available$")] string Availability);
    public sealed record ProfileInput([Required, MaxLength(80)] string FirstName, [Required, MaxLength(80)] string LastName,
        [Required, JordanianMobile, MaxLength(30)] string Phone, [MaxLength(40)] string? TransportMethod,
        [Range(-90, 90)] decimal? HomeLatitude, [Range(-180, 180)] decimal? HomeLongitude);
    public sealed record PickupCodeInput([Required, RegularExpression("^\\d{6}$")] string Code);
    public sealed record DeliveredInput(bool CashCollected = false);

    [HttpGet("dashboard")]
    public async Task<IActionResult> Dashboard()
    {
        if (!await ActiveCourier()) return Forbid();
        var id = UserId; var now = DateTime.UtcNow;
        var profile = await db.CourierProfiles.AsNoTracking().SingleAsync(x => x.UserId == id);
        var assigned = db.Deliveries.AsNoTracking().Where(x => x.CourierId == id);
        var active = await assigned.Where(x => x.Status != "Completed" && x.Status != "Cancelled" && x.Order.Status != "Completed" && x.Order.Status != "Cancelled" && x.Status != "Delivered Awaiting Buyer" && x.Order.Status != "Delivered Awaiting Buyer")
            .OrderByDescending(x => x.AssignedAt).Select(x => new { id = x.DeliveryId, orderId = x.OrderId, x.Order.OrderNumber, title = x.Order.Listing.Title, image = x.Order.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault(), status = x.Status, pickupArea = x.PickupDetails == null ? "Pickup details pending" : x.PickupDetails.City + ", " + x.PickupDetails.Governorate, deliveryArea = x.City + ", " + x.Governorate, assignedAt = x.AssignedAt, paymentMethod = x.Order.Payment == null ? null : x.Order.Payment.PaymentMethod, totalAmount = x.Order.TotalAmount }).ToListAsync();
        var awaitingBuyer = await assigned.Where(x => x.Status == "Delivered Awaiting Buyer" || x.Order.Status == "Delivered Awaiting Buyer")
            .OrderByDescending(x => x.DeliveredAt).Select(x => new { id = x.DeliveryId, orderId = x.OrderId, x.Order.OrderNumber, title = x.Order.Listing.Title, image = x.Order.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault(), status = x.Status, pickupArea = x.PickupDetails == null ? "Pickup details pending" : x.PickupDetails.City + ", " + x.PickupDetails.Governorate, deliveryArea = x.City + ", " + x.Governorate, deliveredAt = x.DeliveredAt }).ToListAsync();
        var offers = await db.DeliveryAssignmentOffers.AsNoTracking().Where(x => x.CourierId == id && x.Status == "Pending" && x.ExpiresAt > now)
            .OrderBy(x => x.ExpiresAt).Select(x => new { offerId = x.OfferId, deliveryId = x.DeliveryId, orderId = x.Delivery.OrderId, x.Delivery.Order.OrderNumber, title = x.Delivery.Order.Listing.Title, image = x.Delivery.Order.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault(), pickupArea = x.Delivery.PickupDetails!.City + ", " + x.Delivery.PickupDetails.Governorate, deliveryArea = x.Delivery.City + ", " + x.Delivery.Governorate, offeredAt = x.OfferedAt, expiresAt = x.ExpiresAt }).ToListAsync();
        var recentActivity = await db.OrderTrackingEvents.AsNoTracking().Where(x => x.RecordedByUserId == id)
            .OrderByDescending(x => x.EventAt).Take(8).Select(x => new { status = x.Status, description = x.Description, eventAt = x.EventAt, location = x.Location, orderNumber = x.Order.OrderNumber }).ToListAsync();
        var openSlots = active.Count + awaitingBuyer.Count + offers.Count;
        var stats = await StatsAsync(id, active.Where(x => x.paymentMethod == "Cash on Delivery").Sum(x => x.totalAmount));
        return Ok(new { stats, availability = DeliveryAssignmentService.EffectiveAvailability(profile.Availability, openSlots), capacityUsed = openSlots, capacityLimit = DeliveryAssignmentService.MaxOpenDeliveriesPerCourier, profile.TransportMethod, totalAssigned = await assigned.CountAsync(), activeCount = active.Count, awaitingBuyerCount = awaitingBuyer.Count, completedCount = await assigned.CountAsync(x => x.Status == "Completed" || x.Order.Status == "Completed"), pendingOfferCount = offers.Count, activeDeliveries = active, awaitingBuyerConfirmations = awaitingBuyer, offers, recentActivity });
    }

    /// <summary>The courier's own numbers. Days follow the Jordan calendar.</summary>
    private async Task<object> StatsAsync(int courierId, decimal cashToCollect)
    {
        var delivered = (await db.Deliveries.AsNoTracking()
            .Where(x => x.CourierId == courierId && x.DeliveredAt != null && x.Status != "Cancelled" && x.Order.Status != "Cancelled")
            .Select(x => new { x.AcceptedAt, x.AssignedAt, x.DeliveredAt, x.CashCollectedAt, x.CashCollectedAmount, x.City }).ToListAsync())
            .Select(x => new
            {
                Day = JordanTime.ToJordan(x.DeliveredAt!.Value).Date,
                Minutes = (x.DeliveredAt.Value - (x.AcceptedAt ?? x.AssignedAt ?? x.DeliveredAt.Value)).TotalMinutes,
                CashDay = x.CashCollectedAt is null ? (DateTime?)null : JordanTime.ToJordan(x.CashCollectedAt.Value).Date,
                Cash = x.CashCollectedAt is null ? 0 : x.CashCollectedAmount ?? 0,
                City = x.City.Trim()
            }).ToList();
        var answers = await db.DeliveryAssignmentOffers.AsNoTracking().Where(x => x.CourierId == courierId && x.Status != "Pending")
            .GroupBy(x => x.Status).Select(x => new { Status = x.Key, Count = x.Count() }).ToDictionaryAsync(x => x.Status, x => x.Count);
        var accepted = answers.GetValueOrDefault("Accepted"); var declined = answers.GetValueOrDefault("Declined"); var expired = answers.GetValueOrDefault("Expired");
        var answered = accepted + declined + expired;
        var today = JordanTime.Now.Date; var weekStart = today.AddDays(-6); var monthStart = new DateTime(today.Year, today.Month, 1);
        var timed = delivered.Where(x => x.Minutes > 0).Select(x => x.Minutes).ToList();
        return new
        {
            deliveredTotal = delivered.Count,
            deliveredToday = delivered.Count(x => x.Day == today),
            deliveredThisWeek = delivered.Count(x => x.Day >= weekStart),
            deliveredLastWeek = delivered.Count(x => x.Day >= weekStart.AddDays(-7) && x.Day < weekStart),
            averageMinutes = timed.Count == 0 ? (int?)null : (int)Math.Round(timed.Average()),
            fastestMinutes = timed.Count == 0 ? (int?)null : (int)Math.Round(timed.Min()),
            offersAccepted = accepted, offersDeclined = declined, offersExpired = expired,
            acceptanceRate = answered == 0 ? (int?)null : (int)Math.Round(100m * accepted / answered),
            cashToCollect,
            cashToday = delivered.Where(x => x.CashDay == today).Sum(x => x.Cash),
            cashThisMonth = delivered.Where(x => x.CashDay >= monthStart).Sum(x => x.Cash),
            cashTotal = delivered.Sum(x => x.Cash),
            days = Enumerable.Range(-13, 14).Select(offset => today.AddDays(offset)).Select(day => new
            {
                date = day.ToString("yyyy-MM-dd"), count = delivered.Count(x => x.Day == day), cash = delivered.Where(x => x.CashDay == day).Sum(x => x.Cash)
            }).ToList(),
            areas = delivered.Where(x => x.City != "").GroupBy(x => x.City, StringComparer.OrdinalIgnoreCase)
                .Select(x => new { name = x.Key, count = x.Count() }).OrderByDescending(x => x.count).ThenBy(x => x.name).Take(5).ToList()
        };
    }

    [HttpPut("availability")]
    public async Task<IActionResult> SetAvailability(AvailabilityInput input)
    {
        if (!await ActiveCourier()) return Forbid();
        // Availability is derived from workload. Keep the endpoint for older clients,
        // but never accept a manual Busy/Offline state.
        return input.Availability == "Available" ? NoContent() : BadRequest(new { message = "Courier availability is automatic and cannot be changed manually." });
    }

    [HttpGet("offers")]
    public async Task<IActionResult> Offers()
    {
        if (!await ActiveCourier()) return Forbid();
        var now = DateTime.UtcNow;
        return Ok(await db.DeliveryAssignmentOffers.AsNoTracking().Where(x => x.CourierId == UserId && x.Status == "Pending" && x.ExpiresAt > now)
            .OrderBy(x => x.ExpiresAt).Select(x => new { offerId = x.OfferId, deliveryId = x.DeliveryId, orderId = x.Delivery.OrderId, x.Delivery.Order.OrderNumber, title = x.Delivery.Order.Listing.Title, image = x.Delivery.Order.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault(), sellerName = x.Delivery.Order.Seller.FirstName + " " + x.Delivery.Order.Seller.LastName, pickupArea = x.Delivery.PickupDetails!.City + ", " + x.Delivery.PickupDetails.Governorate, deliveryArea = x.Delivery.City + ", " + x.Delivery.Governorate, offeredAt = x.OfferedAt, expiresAt = x.ExpiresAt }).ToListAsync());
    }

    [HttpGet("deliveries")]
    public async Task<IActionResult> Deliveries([FromQuery] string? status = null)
    {
        if (!await ActiveCourier()) return Forbid();
        var query = db.Deliveries.AsNoTracking().Where(x => x.CourierId == UserId);
        if (string.Equals(status, "history", StringComparison.OrdinalIgnoreCase)) query = query.Where(x => x.Status == "Completed" || x.Order.Status == "Completed");
        else if (!string.IsNullOrWhiteSpace(status) && !string.Equals(status, "all", StringComparison.OrdinalIgnoreCase)) query = query.Where(x => x.Status == status);
        return Ok(await query.OrderByDescending(x => x.AssignedAt).Select(x => new { id = x.DeliveryId, orderId = x.OrderId, x.Order.OrderNumber, title = x.Order.Listing.Title, image = x.Order.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault(), sellerName = x.Order.Seller.FirstName + " " + x.Order.Seller.LastName, buyerName = x.Order.Buyer.FirstName + " " + x.Order.Buyer.LastName, pickupArea = x.PickupDetails == null ? "Pickup details pending" : x.PickupDetails.City + ", " + x.PickupDetails.Governorate, deliveryArea = x.City + ", " + x.Governorate, status = x.Order.Status == "Completed" ? "Completed" : x.Status, assignedAt = x.AssignedAt, deliveredAt = x.DeliveredAt }).ToListAsync());
    }

    [HttpGet("deliveries/{deliveryId:int}")]
    public async Task<IActionResult> Details(int deliveryId)
    {
        if (!await ActiveCourier()) return Forbid();
        var id = UserId;
        var delivery = await db.Deliveries.AsNoTracking().Where(x => x.DeliveryId == deliveryId && x.CourierId == id).Select(x => new
        {
            id = x.DeliveryId, orderId = x.OrderId, x.Order.OrderNumber, orderStatus = x.Order.Status, paymentMethod = x.Order.Payment == null ? null : x.Order.Payment.PaymentMethod,
            orderDate = x.Order.CreatedAt, itemTitle = x.Order.Listing.Title, itemDescription = x.Order.Listing.Description, totalAmount = x.Order.TotalAmount,
            image = x.Order.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault(), status = x.Status,
            seller = new { name = x.Order.Seller.FirstName + " " + x.Order.Seller.LastName, phone = x.PickupDetails == null ? null : x.PickupDetails.PhoneNumber,
                address = x.PickupDetails == null ? null : x.PickupDetails.Building + ", " + x.PickupDetails.Street + ", " + x.PickupDetails.City + ", " + x.PickupDetails.Governorate,
                notes = x.PickupDetails == null ? null : x.PickupDetails.PickupNotes, latitude = x.PickupDetails == null ? (decimal?)null : x.PickupDetails.Latitude, longitude = x.PickupDetails == null ? (decimal?)null : x.PickupDetails.Longitude },
            buyer = new { name = x.RecipientName, phone = x.PhoneNumber, address = x.Building + ", " + x.Street + ", " + x.City + ", " + x.Governorate,
                notes = x.DeliveryNotes, latitude = x.Latitude, longitude = x.Longitude },
            pickupVerified = x.PickupDetails != null && x.PickupDetails.VerifiedAt != null, cashCollectedAt = x.CashCollectedAt, cashCollectedAmount = x.CashCollectedAmount,
            pickupCodeExpiresAt = x.PickupDetails == null ? null : x.PickupDetails.VerificationCodeExpiresAt,
            events = x.Order.TrackingEvents.OrderBy(e => e.EventAt).Select(e => new { e.Status, e.Description, eventAt = e.EventAt, e.Location })
        }).SingleOrDefaultAsync();
        return delivery is null ? NotFound() : Ok(delivery);
    }

    [HttpPost("offers/{offerId:int}/accept")]
    public async Task<IActionResult> Accept(int offerId)
    {
        if (!await ActiveCourier()) return Forbid();
        var courierId = UserId; var now = DateTime.UtcNow;
        await using var tx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        var offer = await db.DeliveryAssignmentOffers.Include(x => x.Delivery).ThenInclude(x => x.Order).Include(x => x.Delivery).ThenInclude(x => x.PickupDetails)
            .SingleOrDefaultAsync(x => x.OfferId == offerId && x.CourierId == courierId);
        if (offer is null) return NotFound();
        if (offer.Status != "Pending" || offer.ExpiresAt <= now) return Conflict(new { message = "This delivery offer has expired or was already answered." });
        var profile = await db.CourierProfiles.SingleAsync(x => x.UserId == courierId);
        var delivery = offer.Delivery;
        if (delivery.CourierId is not null || delivery.Order.Status != "Preparing" || delivery.PickupDetails is null) return Conflict(new { message = "This order is no longer available for assignment." });
        var activeCount = await db.Deliveries.CountAsync(x => x.CourierId == courierId && x.Status != "Completed" && x.Status != "Cancelled" && x.Order.Status != "Completed" && x.Order.Status != "Cancelled");
        var reservedOfferCount = await db.DeliveryAssignmentOffers.CountAsync(x => x.CourierId == courierId && x.Status == "Pending" && x.ExpiresAt > now);
        if (activeCount >= DeliveryAssignmentService.MaxOpenDeliveriesPerCourier || activeCount + reservedOfferCount > DeliveryAssignmentService.MaxOpenDeliveriesPerCourier)
            return Conflict(new { message = "You already have the maximum of 3 active deliveries or offers." });
        offer.Status = "Accepted"; offer.RespondedAt = now;
        delivery.CourierId = courierId; delivery.AssignedAt = now; delivery.AcceptedAt = now; delivery.Status = "Courier Assigned"; delivery.Order.Status = "Courier Assigned";
        var pickupCode = pickupCodes.Issue(delivery.PickupDetails, now);
        delivery.Order.TrackingEvents.Add(new OrderTrackingEvent { Status = "Courier Assigned", Description = "A Courier accepted the delivery assignment.", EventAt = now, Location = delivery.PickupDetails.City + ", " + delivery.PickupDetails.Governorate, RecordedByUserId = courierId });
        db.Notifications.AddRange(
            new Notification { UserId = delivery.Order.SellerId, Category = "orders", NotificationType = "courier_assigned", Title = "Courier assigned", Body = $"A Courier accepted pickup for order #{delivery.Order.OrderNumber}. Use the pickup verification code in Selling.", OrderId = delivery.OrderId });
        await db.SaveChangesAsync(); await tx.CommitAsync();
        return Ok(new { deliveryId = delivery.DeliveryId, status = delivery.Status, pickupCodeExpiresAt = delivery.PickupDetails.VerificationCodeExpiresAt });
    }

    [HttpPost("offers/{offerId:int}/decline")]
    public async Task<IActionResult> Decline(int offerId)
    {
        if (!await ActiveCourier()) return Forbid();
        var offer = await db.DeliveryAssignmentOffers.SingleOrDefaultAsync(x => x.OfferId == offerId && x.CourierId == UserId);
        if (offer is null) return NotFound();
        if (offer.Status != "Pending") return Conflict(new { message = "This delivery offer has already been answered." });
        var now = DateTime.UtcNow;
        offer.Status = offer.ExpiresAt <= now ? "Expired" : "Declined";
        offer.RespondedAt = now;
        if (offer.Status == "Expired") offer.ExpiredAt = now;
        await db.SaveChangesAsync();
        await assignments.OfferNextAsync(offer.DeliveryId);
        await assignments.OfferWaitingAsync();
        return NoContent();
    }

    [HttpPost("deliveries/{deliveryId:int}/arrived-at-pickup")]
    public async Task<IActionResult> ArrivedAtPickup(int deliveryId)
    {
        if (!await ActiveCourier()) return Forbid();
        var delivery = await db.Deliveries.Include(x => x.PickupDetails).Include(x => x.Order).ThenInclude(x => x.TrackingEvents).SingleOrDefaultAsync(x => x.DeliveryId == deliveryId && x.CourierId == UserId);
        if (delivery is null) return NotFound();
        if (delivery.Status != "Courier Assigned" || delivery.PickupDetails is null) return Conflict(new { message = "This delivery is not ready for pickup verification." });
        var now = DateTime.UtcNow; delivery.Status = "Pickup In Progress"; delivery.Order.Status = "Pickup In Progress"; delivery.PickupDetails.CourierArrivedAt = now; delivery.PickupDetails.Status = "courier-arrived";
        delivery.Order.TrackingEvents.Add(new OrderTrackingEvent { Status = "Pickup In Progress", Description = "The Courier arrived at the seller pickup location.", EventAt = now, Location = delivery.PickupDetails.City + ", " + delivery.PickupDetails.Governorate, RecordedByUserId = UserId });
        await db.SaveChangesAsync(); return NoContent();
    }

    [HttpPost("deliveries/{deliveryId:int}/verify-pickup")]
    public async Task<IActionResult> VerifyPickup(int deliveryId, PickupCodeInput input)
    {
        if (!await ActiveCourier()) return Forbid();
        var delivery = await db.Deliveries.Include(x => x.PickupDetails).Include(x => x.Order).ThenInclude(x => x.TrackingEvents).SingleOrDefaultAsync(x => x.DeliveryId == deliveryId && x.CourierId == UserId);
        if (delivery is null) return NotFound();
        if (delivery.Status != "Pickup In Progress" || delivery.PickupDetails is null || delivery.PickupDetails.CourierArrivedAt is null) return Conflict(new { message = "Arrive at the pickup location before verifying the item." });
        var now = DateTime.UtcNow;
        if (!pickupCodes.Verify(delivery.PickupDetails, input.Code, now))
        {
            await db.SaveChangesAsync();
            return BadRequest(new { message = delivery.PickupDetails.VerificationCodeLockedUntil > now ? "Too many incorrect codes. Try again in 15 minutes." : "That pickup code is incorrect or expired. The seller can get a new code from Selling if it expired." });
        }
        delivery.PickedUpAt = now; delivery.Status = "Picked Up"; delivery.Order.Status = "Picked Up";
        delivery.Order.TrackingEvents.Add(new OrderTrackingEvent { Status = "Picked Up", Description = "The item was handed to the Courier after pickup code verification.", EventAt = now, Location = delivery.PickupDetails.City + ", " + delivery.PickupDetails.Governorate, RecordedByUserId = UserId });
        await db.SaveChangesAsync(); return NoContent();
    }

    [HttpPost("deliveries/{deliveryId:int}/start-delivery")]
    public async Task<IActionResult> StartDelivery(int deliveryId)
    {
        if (!await ActiveCourier()) return Forbid();
        var delivery = await db.Deliveries.Include(x => x.PickupDetails).Include(x => x.Order).ThenInclude(x => x.TrackingEvents).SingleOrDefaultAsync(x => x.DeliveryId == deliveryId && x.CourierId == UserId);
        if (delivery is null) return NotFound();
        if (delivery.Status != "Picked Up" || delivery.PickupDetails?.VerifiedAt is null) return Conflict(new { message = "The pickup must be verified before starting delivery." });
        var now = DateTime.UtcNow; delivery.Status = "Out for Delivery"; delivery.OutForDeliveryAt = now; delivery.Order.Status = "Out for Delivery";
        delivery.Order.TrackingEvents.Add(new OrderTrackingEvent { Status = "Out for Delivery", Description = "Your item is on its way to you! ❤️", EventAt = now, Location = delivery.City + ", " + delivery.Governorate, RecordedByUserId = UserId });
        db.Notifications.Add(new Notification { UserId = delivery.Order.BuyerId, Category = "orders", NotificationType = "out_for_delivery", Title = "Your item is on its way", Body = $"Order #{delivery.Order.OrderNumber} is out for delivery.", OrderId = delivery.OrderId });
        await db.SaveChangesAsync(); return NoContent();
    }

    [HttpPost("deliveries/{deliveryId:int}/confirm-delivered")]
    public async Task<IActionResult> ConfirmDelivered(int deliveryId, [FromBody] DeliveredInput? input)
    {
        if (!await ActiveCourier()) return Forbid();
        var delivery = await db.Deliveries.Include(x => x.Order).ThenInclude(x => x.TrackingEvents).Include(x => x.Order).ThenInclude(x => x.Payment).SingleOrDefaultAsync(x => x.DeliveryId == deliveryId && x.CourierId == UserId);
        if (delivery is null) return NotFound();
        if (delivery.Status != "Out for Delivery") return Conflict(new { message = "Only an order out for delivery can be marked delivered." });
        if (delivery.Order.Payment?.PaymentMethod == "Cash on Delivery")
        {
            if (input?.CashCollected != true) return BadRequest(new { message = "Confirm that you collected the Cash on Delivery amount before marking this order delivered." });
            delivery.CashCollectedAt = DateTime.UtcNow;
            delivery.CashCollectedAmount = delivery.Order.TotalAmount;
            delivery.Order.Payment.PaymentStatus = "Paid";
            delivery.Order.Payment.PaidAt = delivery.CashCollectedAt;
        }
        var now = DateTime.UtcNow; delivery.Status = "Delivered Awaiting Buyer"; delivery.DeliveredAt = now; delivery.Order.Status = "Delivered Awaiting Buyer";
        delivery.Order.TrackingEvents.Add(new OrderTrackingEvent { Status = "Delivered Awaiting Buyer", Description = "Your item has been delivered! Please confirm that you received it. ❤️", EventAt = now, Location = delivery.City + ", " + delivery.Governorate, RecordedByUserId = UserId });
        db.Notifications.Add(new Notification { UserId = delivery.Order.BuyerId, Category = "orders", NotificationType = "delivered_confirm_receipt", Title = "Confirm your delivery", Body = $"Order #{delivery.Order.OrderNumber} was delivered. Confirm receipt in Buying to complete the order.", ActionText = "Confirm received", Href = "/legacy/user-buying/user-buying.html", OrderId = delivery.OrderId });
        await db.SaveChangesAsync(); return NoContent();
    }

    [HttpGet("history")]
    public async Task<IActionResult> History()
    {
        if (!await ActiveCourier()) return Forbid();
        return Ok(await db.Deliveries.AsNoTracking().Where(x => x.CourierId == UserId && (x.Status == "Completed" || x.Order.Status == "Completed")).OrderByDescending(x => x.BuyerConfirmedAt)
            .Select(x => new { id = x.DeliveryId, orderId = x.OrderId, x.Order.OrderNumber, title = x.Order.Listing.Title, image = x.Order.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault(), pickupArea = x.PickupDetails!.City + ", " + x.PickupDetails.Governorate, deliveryArea = x.City + ", " + x.Governorate, completedAt = x.BuyerConfirmedAt, status = "Completed" }).ToListAsync());
    }

    [HttpGet("profile")]
    public async Task<IActionResult> Profile()
    {
        if (!await ActiveCourier()) return Forbid();
        var profile = await db.CourierProfiles.Include(x => x.User).SingleAsync(x => x.UserId == UserId);
        var now = DateTime.UtcNow;
        var activeCount = await db.Deliveries.CountAsync(x => x.CourierId == UserId && x.Status != "Completed" && x.Status != "Cancelled" && x.Order.Status != "Completed" && x.Order.Status != "Cancelled");
        var pendingCount = await db.DeliveryAssignmentOffers.CountAsync(x => x.CourierId == UserId && x.Status == "Pending" && x.ExpiresAt > now);
        var openSlots = activeCount + pendingCount;
        return Ok(new { profile.User.FirstName, profile.User.LastName, email = profile.User.Email, phone = profile.User.PhoneNumber, profile.User.Gender, profile.User.City, profile.User.ProfilePhoto, availability = DeliveryAssignmentService.EffectiveAvailability(profile.Availability, openSlots), capacityUsed = openSlots, capacityLimit = DeliveryAssignmentService.MaxOpenDeliveriesPerCourier, profile.TransportMethod, profile.HomeLatitude, profile.HomeLongitude });
    }

    [HttpPut("profile")]
    public async Task<IActionResult> UpdateProfile(ProfileInput input)
    {
        if (!await ActiveCourier()) return Forbid();
        if (input.HomeLatitude.HasValue != input.HomeLongitude.HasValue) return BadRequest(new { message = "Set both home coordinates together, or leave both empty." });
        var profile = await db.CourierProfiles.Include(x => x.User).SingleAsync(x => x.UserId == UserId);
        profile.User.FirstName = input.FirstName.Trim(); profile.User.LastName = input.LastName.Trim(); profile.User.PhoneNumber = input.Phone.Trim();
        profile.TransportMethod = input.TransportMethod?.Trim(); profile.HomeLatitude = input.HomeLatitude; profile.HomeLongitude = input.HomeLongitude; profile.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(); return NoContent();
    }
}
