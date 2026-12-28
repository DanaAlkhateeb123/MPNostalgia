using System.ComponentModel.DataAnnotations;
using System.Data;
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

[ApiController, Authorize(Roles = AdminBootstrapper.UserRole), Route("api/orders"), Route("api/users/me/orders")]
public sealed class OrdersApiController(ApplicationDbContext db, IConfiguration configuration, DeliveryAssignmentService assignments, PickupCodeService pickupCodes, SiteRules rules, PaymentService payments) : ControllerBase
{
    private int UserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
    private const string Currency = "JOD";
    private const double IrbidLatitude = 32.5556;
    private const double IrbidLongitude = 35.8469;
    private const double AqabaLatitude = 29.5267;
    private const double AqabaLongitude = 35.0078;

    private static double DistanceInKilometers(double latitudeA, double longitudeA, double latitudeB, double longitudeB)
    {
        const double earthRadiusKm = 6371;
        var latitudeDelta = (latitudeB - latitudeA) * Math.PI / 180;
        var longitudeDelta = (longitudeB - longitudeA) * Math.PI / 180;
        var haversine = Math.Pow(Math.Sin(latitudeDelta / 2), 2)
            + Math.Cos(latitudeA * Math.PI / 180) * Math.Cos(latitudeB * Math.PI / 180)
            * Math.Pow(Math.Sin(longitudeDelta / 2), 2);
        return earthRadiusKm * 2 * Math.Asin(Math.Sqrt(Math.Clamp(haversine, 0, 1)));
    }

    private async Task<decimal> CalculateDeliveryFee(decimal latitude, decimal longitude)
    {
        var destinationDistance = DistanceInKilometers(IrbidLatitude, IrbidLongitude, (double)latitude, (double)longitude);
        var aqabaDistance = DistanceInKilometers(IrbidLatitude, IrbidLongitude, AqabaLatitude, AqabaLongitude);
        var distanceRatio = Math.Clamp(destinationDistance / aqabaDistance, 0, 1);
        var set = await rules.CurrentAsync();
        var fee = set.MinimumDeliveryFee + (set.MaximumDeliveryFee - set.MinimumDeliveryFee) * (decimal)distanceRatio;
        return decimal.Round(fee, 2, MidpointRounding.AwayFromZero);
    }

    /// <summary>Steps that happen at the seller's address. Later steps carry the buyer's city, which the seller must not see.</summary>
    private static readonly string[] PickupStatuses = ["Pickup Scheduled", "Pickup details updated", "Courier Assigned", "Pickup In Progress", "Picked Up"];

    private static string DisplayStatus(Order order) => order.Status switch
    {
        "Completed" => "Delivered", "Cancelled" => "Cancelled", "Shipped" => "Shipped", "Out for delivery" => "Shipped",
        "Delivered Awaiting Buyer" => "Delivered", "Courier Assigned" => "Courier Assigned", "Pickup In Progress" => "Pickup In Progress",
        "Order Confirmed" => "Order Confirmed", "Preparing" => "Preparing", _ when order.Payment?.PaymentStatus == "Paid" => "Paid", _ => "Pending"
    };

    [HttpGet]
    public async Task<IActionResult> Mine([FromQuery] string? direction = null)
    {
        var userId = UserId;
        if (direction is not null && direction is not ("buying" or "selling")) return BadRequest(new { message = "Direction must be buying or selling." });
        var query = db.Orders.AsNoTracking().Where(o => direction == "buying" ? o.BuyerId == userId : direction == "selling" ? o.SellerId == userId : o.BuyerId == userId || o.SellerId == userId);
        var rows = await query.OrderByDescending(o => o.CreatedAt).Select(o => new { o.OrderId, o.OrderNumber, o.BuyerId, o.SellerId, o.ListingId, listingTitle = o.Listing.Title, title = o.Listing.Title, status = o.Status, pickupScheduled = o.SellerId == userId && o.Delivery != null && o.Delivery.PickupDetails != null && o.Delivery.PickupDetails.Status == "scheduled", pickupNotificationId = o.SellerId == userId ? db.Notifications.Where(n => n.OrderId == o.OrderId && n.UserId == userId && n.NotificationType == "seller_order_received").Select(n => (int?)n.NotificationId).FirstOrDefault() : null, buyerCanCancel = o.BuyerId == userId && (o.Status == "Order Confirmed" || o.Status == "Awaiting Payment") && (o.Delivery == null || o.Delivery.PickupDetails == null), deliveryStatus = o.SellerId == userId && o.Delivery != null ? o.Delivery.Status : null, assignedCourierName = o.SellerId == userId && o.Delivery != null && o.Delivery.Courier != null ? o.Delivery.Courier.FirstName + " " + o.Delivery.Courier.LastName : null, buyerConfirmedDelivery = o.Status == "Completed", hasReview = o.BuyerId == userId && o.Review != null, o.ItemPrice, o.DeliveryFee, o.TotalAmount, commissionAmount = o.SellerId == userId ? (decimal?)o.CommissionAmount : null, keptOnCancel = o.BuyerId == userId && o.Payment != null && o.Payment.PaymentStatus == "Paid" ? (decimal?)o.CommissionAmount : null, o.CurrencyCode, o.CreatedAt, imageUrl = o.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/orders/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault(), sellerNetAmount = o.SellerAmount, payoutStatus = o.Payment == null ? "Pending" : o.Payment.SellerPayoutStatus, sellerName = o.Seller.FirstName + " " + o.Seller.LastName, buyerName = o.SellerId == userId ? "Nostalgia buyer" : o.Buyer.FirstName + " " + o.Buyer.LastName, city = o.BuyerId == userId && o.Delivery != null ? o.Delivery.City : "", auctionId = o.Listing.Auction == null ? (int?)null : o.Listing.Auction.AuctionId, paymentStatus = o.BuyerId == userId ? o.Payment == null ? "Pending" : o.Payment.PaymentMethod == "Cash on Delivery" && o.Delivery != null && o.Delivery.CashCollectedAt != null ? "Paid" : o.Payment.PaymentStatus : null, refundAmount = o.BuyerId == userId && o.Payment != null ? o.Payment.RefundAmount : (decimal?)null, refundStatus = o.BuyerId == userId && o.Payment != null ? o.Payment.RefundStatus : null, closedAt = o.Status == "Completed" ? (o.Delivery != null ? o.Delivery.BuyerConfirmedAt : null) ?? o.CreatedAt : o.Status == "Cancelled" ? o.CancelledAt ?? o.CreatedAt : (DateTime?)null, paymentMethod = o.BuyerId == userId && o.Payment != null ? o.Payment.PaymentMethod : "" }).ToListAsync();
        return Ok(rows.Select(o => new { id = o.OrderId, orderId = o.OrderId, o.OrderNumber, o.BuyerId, o.SellerId, o.ListingId, o.listingTitle, o.title, o.status, o.pickupScheduled, o.pickupNotificationId, o.buyerCanCancel, o.deliveryStatus, o.assignedCourierName, o.buyerConfirmedDelivery, o.hasReview, itemAmount = o.ItemPrice, o.ItemPrice, o.DeliveryFee, o.TotalAmount, o.commissionAmount, o.keptOnCancel, o.CurrencyCode, o.CreatedAt, o.imageUrl, o.sellerNetAmount, o.payoutStatus, o.sellerName, o.buyerName, o.city, o.auctionId, o.paymentStatus, o.refundAmount, o.refundStatus, o.closedAt, o.paymentMethod }));
    }

    [HttpGet("~/api/users/me/orders/analytics")]
    public async Task<IActionResult> Analytics([FromQuery] string direction = "buying")
    {
        if (direction is not ("buying" or "selling")) return BadRequest(new { message = "Direction must be buying or selling." });
        var userId = UserId; var jordanNow = JordanTime.Now; var start = new DateTime(jordanNow.Year, jordanNow.Month, 1).AddMonths(-5);
        var startUtc = JordanTime.ToUtc(start);
        var orders = await db.Orders.AsNoTracking().Where(o => (direction == "buying" ? o.BuyerId == userId : o.SellerId == userId) && o.CreatedAt >= startUtc && o.Status != "Cancelled").Select(o => new { o.CreatedAt, Amount = direction == "buying" ? o.TotalAmount : o.SellerAmount, o.CurrencyCode }).ToListAsync();
        if (orders.Any(o => o.CurrencyCode != Currency)) return Conflict(new { message = "All marketplace prices must use JOD." });
        var months = Enumerable.Range(0, 6).Select(i => start.AddMonths(i)).ToArray();
        var values = months.Select(m => { var monthUtc = JordanTime.ToUtc(m); var nextUtc = JordanTime.ToUtc(m.AddMonths(1)); return orders.Where(o => o.CreatedAt >= monthUtc && o.CreatedAt < nextUtc).Sum(o => o.Amount); }).ToArray();
        return Ok(new { labels = months.Select(m => m.ToString("MMM yyyy")), values, totalAmount = values.Sum(), currencyCode = Currency });
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Get(int id)
    {
        var userId = UserId;
        var order = await db.Orders.AsNoTracking().Where(o => o.OrderId == id && (o.BuyerId == userId || o.SellerId == userId)).Select(o => new
        {
            id = o.OrderId, orderId = o.OrderId, o.OrderNumber, o.BuyerId, o.SellerId, o.ListingId,
            isBuyer = o.BuyerId == userId,
            hasReview = o.BuyerId == userId && o.Review != null,
            listing = new { id = o.ListingId, title = o.Listing.Title, imageUrl = o.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/orders/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault(), itemCondition = o.Listing.ItemCondition, location = o.Listing.ItemLocation, listingType = o.Listing.ListingType },
            listingTitle = o.Listing.Title, title = o.Listing.Title, sellerName = o.Seller.FirstName + " " + o.Seller.LastName,
            buyerName = o.SellerId == userId ? "Nostalgia buyer" : o.Buyer.FirstName + " " + o.Buyer.LastName,
            sellerEmail = o.SellerId == userId ? o.Seller.Email : null, buyerEmail = o.BuyerId == userId ? o.Buyer.Email : null,
            o.Status, itemAmount = o.ItemPrice, itemPrice = o.ItemPrice, o.DiscountAmount, o.CouponCode, o.DeliveryFee, o.TotalAmount, o.CurrencyCode, o.CreatedAt,
            paymentStatus = o.BuyerId == userId ? o.Payment == null ? "Pending"
                : o.Payment.PaymentMethod == "Cash on Delivery" && o.Delivery != null && o.Delivery.CashCollectedAt != null
                    ? "Paid" : o.Payment.PaymentStatus : null,
            paymentMethod = o.BuyerId == userId && o.Payment != null ? o.Payment.PaymentMethod : null,
            cashCollected = o.BuyerId == userId && o.Delivery != null && o.Delivery.CashCollectedAt != null,
            payoutStatus = o.SellerId == userId && o.Payment != null ? o.Payment.SellerPayoutStatus : null,
            // What the seller needs to follow a sale. The buyer's name, address and payment method stay private.
            sale = o.SellerId == userId ? new
            {
                netAmount = o.SellerAmount, commissionAmount = o.CommissionAmount,
                buyerPaid = o.Payment != null && (o.Payment.PaymentStatus == "Paid" || o.Delivery != null && o.Delivery.CashCollectedAt != null),
                pickupNotificationId = db.Notifications.Where(n => n.OrderId == o.OrderId && n.UserId == userId && n.NotificationType == "seller_order_received").Select(n => (int?)n.NotificationId).FirstOrDefault(),
                courierName = o.Delivery != null && o.Delivery.Courier != null ? o.Delivery.Courier.FirstName + " " + o.Delivery.Courier.LastName : null,
                pickup = o.Delivery != null && o.Delivery.PickupDetails != null ? new { o.Delivery.PickupDetails.ContactName, o.Delivery.PickupDetails.Governorate, o.Delivery.PickupDetails.City, o.Delivery.PickupDetails.Street, o.Delivery.PickupDetails.Building, o.Delivery.PickupDetails.Unit } : null
            } : null,
            delivery = o.BuyerId == userId && o.Delivery != null ? new { name = o.Delivery.RecipientName, recipientName = o.Delivery.RecipientName, phone = o.Delivery.PhoneNumber, o.Delivery.Governorate, o.Delivery.City, o.Delivery.Street, o.Delivery.Building, o.Delivery.Unit, notes = o.Delivery.DeliveryNotes, latitude = o.Delivery.Latitude, longitude = o.Delivery.Longitude, status = o.Delivery.Status } : null,
            trackingEvents = o.TrackingEvents.OrderBy(e => e.EventAt).Select(e => new { e.Status, e.Description, eventAt = e.EventAt, Location = o.BuyerId == userId || PickupStatuses.Contains(e.Status) ? e.Location : null }),
            auctionId = o.Listing.Auction == null ? (int?)null : o.Listing.Auction.AuctionId,
            estimatedFrom = o.Status == "Cancelled" ? null : o.TrackingEvents.Where(e => e.Status == "Order Confirmed").Min(e => (DateTime?)e.EventAt.AddDays(DeliveryEstimate.FirstDay)),
            estimatedTo = o.Status == "Cancelled" ? null : o.TrackingEvents.Where(e => e.Status == "Order Confirmed").Min(e => (DateTime?)e.EventAt.AddDays(DeliveryEstimate.LastDay)),
            deliveredAt = o.Delivery != null && o.Delivery.DeliveredAt != null ? o.Delivery.DeliveredAt
                : o.TrackingEvents.Where(e => e.Status == "Delivered" || e.Status == "Delivered Awaiting Buyer" || e.Status == "Delivery Confirmed").Min(e => (DateTime?)e.EventAt),
            sellerVerified = db.VerifiedMemberIds().Contains(o.SellerId), sellerAvatarUrl = o.Seller.ProfilePhoto,
            buyerConfirmedDelivery = o.Status == "Completed",
            buyerCanConfirmDelivery = o.BuyerId == userId && o.Delivery != null
                && ((o.Delivery.CourierId != null && o.Status == "Delivered Awaiting Buyer"
                    && o.Delivery.Status == "Delivered Awaiting Buyer" && o.Delivery.DeliveredAt != null)
                    || (o.Delivery.CourierId == null && o.Status == "Delivered"))
        }).SingleOrDefaultAsync();
        return order is null ? NotFound() : Ok(order);
    }

    /// <summary>When the seller's money was sent, and the reference of the transfer. Only the seller can ask.</summary>
    [HttpGet("{id:int}/transfer")]
    public async Task<IActionResult> Transfer(int id)
    {
        var sellerId = UserId;
        if (!await db.Orders.AnyAsync(o => o.OrderId == id && o.SellerId == sellerId && o.Payment!.SellerPayoutStatus == "Paid")) return NotFound();
        var (sentAt, reference) = await SellerTransfer.ForOrderAsync(db, id);
        return Ok(new { sentAt, reference });
    }

    /// <summary>The picture of an item this person bought or sold. Sent on its own, because a large one made the whole order slow to open.</summary>
    [HttpGet("images/{imageId:int}")]
    public async Task<IActionResult> Image(int imageId)
    {
        var userId = UserId;
        var source = await db.ListingImages.AsNoTracking()
            .Where(i => i.ListingImageId == imageId && db.Orders.Any(o => o.ListingId == i.ListingId && (o.BuyerId == userId || o.SellerId == userId)))
            .Select(i => i.ImageSource).SingleOrDefaultAsync();
        if (!StoredPicture.TryRead(source, out var bytes, out var type)) return NotFound();
        Response.Headers.CacheControl = "private, max-age=604800, immutable";
        Response.Headers.XContentTypeOptions = "nosniff";
        return File(bytes, type);
    }

    [HttpGet("{id:int}/tracking")]
    public async Task<IActionResult> Tracking(int id)
    {
        var userId = UserId;
        var data = await db.Orders.AsNoTracking().Where(o => o.OrderId == id && (o.BuyerId == userId || o.SellerId == userId)).Select(o => new { o.OrderId, o.OrderNumber, events = o.TrackingEvents.OrderBy(e => e.EventAt).Select(e => new { e.Status, e.Description, eventAt = e.EventAt, Location = o.BuyerId == userId || PickupStatuses.Contains(e.Status) ? e.Location : null }) }).SingleOrDefaultAsync();
        return data is null ? NotFound() : Ok(new { id = data.OrderId, orderId = data.OrderId, data.OrderNumber, trackingEvents = data.events });
    }

    public sealed record AddressInput([Required, MaxLength(160)] string Name, [Required, JordanianMobile, MaxLength(30)] string Phone,
        [Required, MaxLength(80)] string Governorate, [Required, MaxLength(100)] string City, [Required, MaxLength(200)] string Street,
        [Required, MaxLength(80)] string Building, [MaxLength(80)] string? Unit, [MaxLength(500)] string? Notes,
        [Range(-90, 90)] decimal Latitude, [Range(-180, 180)] decimal Longitude);
    public sealed record CreateOrderInput(int? ListingId, int? AuctionId, [Required] AddressInput Delivery, [Required] string PaymentMethod, string? CouponCode = null, decimal? ExpectedTotal = null);
    public sealed record QuoteInput(int? ListingId, int? AuctionId, [Range(-90, 90)] decimal? Latitude, [Range(-180, 180)] decimal? Longitude, string? CouponCode = null);

    private Task<int?> ExistingBuyerOrder(int? listingId, int? auctionId, int buyerId)
    {
        if (buyerId <= 0 || listingId.HasValue == auctionId.HasValue) return Task.FromResult<int?>(null);
        return db.Orders.Where(o => o.BuyerId == buyerId && o.Status != "Cancelled"
            && (listingId.HasValue ? o.ListingId == listingId.Value :
                o.Listing.Auction != null && o.Listing.Auction.AuctionId == auctionId!.Value))
            .Select(o => (int?)o.OrderId).FirstOrDefaultAsync();
    }

    private async Task<(Listing? Listing, Auction? Auction, decimal Amount, string? Error)> ResolveProduct(int? listingId, int? auctionId, int userId)
    {
        if ((listingId.HasValue ? 1 : 0) + (auctionId.HasValue ? 1 : 0) != 1) return (null, null, 0, "Choose exactly one listing or auction.");
        if (auctionId.HasValue)
        {
            var auction = await db.Auctions.Include(a => a.Listing).Include(a => a.Bids).SingleOrDefaultAsync(a => a.AuctionId == auctionId.Value);
            if (auction is null) return (null, null, 0, "Auction not found.");
            if (auction.CurrencyCode != Currency || auction.Listing.CurrencyCode != Currency) return (null, auction, 0, "All marketplace prices must use JOD.");
            if (auction.Status != "ended" || auction.ClosedAt is null || auction.WinnerUserId is null)
                return (null, auction, 0, "This auction has not been closed with a winner.");
            if (auction.WinnerUserId != userId || auction.Listing.SellerId == userId)
                return (null, auction, 0, "Only the winning bidder can check out this auction.");
            var winner = auction.Bids.Where(b => b.BidderId == userId).OrderByDescending(b => b.BidAmount).FirstOrDefault();
            if (winner is null) return (null, auction, 0, "The winning bid could not be found.");
            if (await db.Orders.AnyAsync(o => o.ListingId == auction.ListingId && o.Status != "Cancelled"))
                return (null, auction, 0, "This auction already has an active order.");
            return (auction.Listing, auction, winner.BidAmount, null);
        }
        var listing = await db.Listings.SingleOrDefaultAsync(l => l.ListingId == listingId);
        if (listing is null) return (null, null, 0, "Listing not found.");
        if (listing.Status != "approved" || listing.ListingType != "fixed" || listing.Price is null) return (null, null, 0, "This listing is not available for direct purchase.");
        if (listing.SellerId == userId) return (null, null, 0, "You cannot buy your own listing.");
        if (await db.Orders.AnyAsync(o => o.ListingId == listing.ListingId && o.Status != "Cancelled")) return (null, null, 0, "This listing already has an active order.");
        if (listing.CurrencyCode != Currency) return (null, null, 0, "All marketplace prices must use JOD.");
        return (listing, null, listing.Price.Value, null);
    }

    private async Task<(string? Code, decimal Discount, string? Error)> CalculateCoupon(string? code, decimal amount, bool isAuction, int buyerId)
    {
        if (string.IsNullOrWhiteSpace(code)) return (null, 0, null);
        var normalized = code.Trim().ToUpperInvariant();
        if (normalized.Length > 40 || normalized.Any(c => !char.IsAsciiLetterOrDigit(c)))
            return (null, 0, "Enter a valid coupon code.");
        if (isAuction) return (null, 0, "Coupons do not apply to auction bids.");
        var coupon = await rules.CouponAsync(normalized);
        if (coupon is null || coupon.Percent <= 0 || coupon.Percent > 100)
            return (null, 0, "This coupon is invalid or unavailable.");
        // Nostalgia pays the discount, so a coupon works once for each customer. A cancelled order gives it back.
        if (await db.Orders.AnyAsync(o => o.BuyerId == buyerId && o.CouponCode == normalized && o.Status != "Cancelled"))
            return (null, 0, "You have already used this coupon. It works once for each customer.");
        var discount = decimal.Round(amount * coupon.Percent / 100m, 2, MidpointRounding.AwayFromZero);
        return (normalized, coupon.MaxDiscount is { } most && most < discount ? most : discount, null);
    }
    [AllowAnonymous, HttpPost("~/api/checkout/quote")]
    public async Task<IActionResult> Quote(QuoteInput input)
    {
        if (input.Latitude.HasValue != input.Longitude.HasValue) return BadRequest(new { message = "Choose a complete delivery location to calculate the delivery fee." });
        var userId = int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : 0;
        var existing = await ExistingBuyerOrder(input.ListingId, input.AuctionId, userId);
        if (existing.HasValue) return Conflict(new { message = "You already have an order for this item.", existingOrderId = existing.Value });
        var resolved = await ResolveProduct(input.ListingId, input.AuctionId, userId);
        if (resolved.Error is not null) return Conflict(new { message = resolved.Error });
        decimal? fee = input.Latitude.HasValue ? await CalculateDeliveryFee(input.Latitude.Value, input.Longitude!.Value) : null;
        var coupon = await CalculateCoupon(input.CouponCode, resolved.Amount, input.AuctionId.HasValue, userId);
        if (coupon.Error is not null) return BadRequest(new { message = coupon.Error });
        decimal? total = fee.HasValue ? resolved.Amount - coupon.Discount + fee.Value : null;
        return Ok(new { itemAmount = resolved.Amount, discountAmount = coupon.Discount, couponCode = coupon.Code, deliveryFee = fee, totalAmount = total, currencyCode = Currency });
    }

    [HttpPost]
    public async Task<IActionResult> Checkout(CreateOrderInput input)
    {
        // When two orders arrive at the same moment the database lets one through and stops the other, which then simply starts again.
        for (var attempt = 1; ; attempt++)
        {
            try { return await CheckoutOnce(input); }
            catch (Exception ex) when (attempt < 4 && ex.GetBaseException() is Microsoft.Data.SqlClient.SqlException { Number: 1205 })
            {
                db.ChangeTracker.Clear();
                await Task.Delay(Random.Shared.Next(30, 120));
            }
        }
    }

    private async Task<IActionResult> CheckoutOnce(CreateOrderInput input)
    {
        var buyerId = UserId; var address = input.Delivery;
        if (address.Latitude is < -90 or > 90 || address.Longitude is < -180 or > 180) return BadRequest(new { message = "Choose a valid delivery location." });
        var paymentMethod = input.PaymentMethod switch { "CashOnDelivery" or "Cash on Delivery" => "Cash on Delivery", "JoPaccCliQ" => PaymentService.CliQ, "PayPal" => PaymentService.PayPal, _ => null };
        if (paymentMethod is null) return BadRequest(new { message = "Choose a supported payment method." });
        if (paymentMethod == PaymentService.CliQ && !JoPaccGateway.IsEnabled(configuration) || paymentMethod == PaymentService.PayPal && !PayPalGateway.IsEnabled(configuration))
            return Conflict(new { message = "Online payments are turned off." });
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var existing = await ExistingBuyerOrder(input.ListingId, input.AuctionId, buyerId);
        if (existing.HasValue) return Ok(new { id = existing.Value, orderId = existing.Value });
        var resolved = await ResolveProduct(input.ListingId, input.AuctionId, buyerId);
        if (resolved.Error is not null || resolved.Listing is null) return Conflict(new { message = resolved.Error ?? "The item could not be loaded." });
        var coupon = await CalculateCoupon(input.CouponCode, resolved.Amount, input.AuctionId.HasValue, buyerId);
        if (coupon.Error is not null) return BadRequest(new { message = coupon.Error });
        var listing = resolved.Listing; var now = DateTime.UtcNow; var fee = await CalculateDeliveryFee(address.Latitude, address.Longitude); var amount = resolved.Amount; var commission = await rules.CommissionAsync(amount);
        // The administrator can change the fees while someone is paying, so nobody is charged a total they did not see.
        if (input.ExpectedTotal is { } seen && seen != amount - coupon.Discount + fee) return Conflict(new { message = "The total has changed. Check the new amount before you confirm.", priceChanged = true });
        if (paymentMethod == PaymentService.CliQ && amount - coupon.Discount + fee > 10000m)
            return BadRequest(new { message = "CliQ payments cannot exceed 10,000 JOD per transaction." });
        var order = new Order { OrderNumber = $"NOS-{now:yyyyMMdd}-{Guid.NewGuid():N}"[..24], BuyerId = buyerId, SellerId = listing.SellerId, ListingId = listing.ListingId, Status = paymentMethod == "Cash on Delivery" ? "Order Confirmed" : "Awaiting Payment", ItemPrice = amount, DiscountAmount = coupon.Discount, CouponCode = coupon.Code, DeliveryFee = fee, CommissionAmount = commission, SellerAmount = amount - commission, TotalAmount = amount - coupon.Discount + fee, CurrencyCode = Currency, CreatedAt = now };
        order.Payment = new Payment { PaymentMethod = paymentMethod, PaymentStatus = "Pending", Amount = order.TotalAmount, CurrencyCode = Currency, SellerPayoutStatus = "Pending" };
        order.Delivery = new Delivery { RecipientName = address.Name.Trim(), PhoneNumber = address.Phone.Trim(), Governorate = address.Governorate.Trim(), City = address.City.Trim(), Street = address.Street.Trim(), Building = address.Building.Trim(), Unit = address.Unit?.Trim(), DeliveryNotes = address.Notes?.Trim(), Latitude = address.Latitude, Longitude = address.Longitude, Status = "Pending" };
        order.TrackingEvents.Add(new OrderTrackingEvent { Status = order.Status, Description = paymentMethod == "Cash on Delivery" ? "The order was placed." : "Awaiting payment confirmation.", EventAt = now, RecordedByUserId = buyerId });
        db.Orders.Add(order);
        await db.SaveChangesAsync();
        if (paymentMethod == "Cash on Delivery")
            db.Notifications.Add(new Notification { UserId = order.SellerId, Category = "selling", NotificationType = "seller_order_received", Title = "New Order Received", Body = $"Your listing ‘{listing.Title}’ has been ordered. Please prepare it for pickup.", OrderId = order.OrderId });
        else
            db.Notifications.Add(new Notification { UserId = buyerId, Category = "orders", NotificationType = "order_confirmed", Title = "Payment pending", Body = $"Your order #{order.OrderNumber} has been placed.", OrderId = order.OrderId });
        await db.SaveChangesAsync(); await tx.CommitAsync();
        return CreatedAtAction(nameof(Get), new { id = order.OrderId }, new { id = order.OrderId, orderId = order.OrderId, order.OrderNumber, itemAmount = order.ItemPrice, order.DiscountAmount, order.CouponCode, order.DeliveryFee, order.TotalAmount, order.CurrencyCode, order.Status, paymentStatus = order.Payment.PaymentStatus });
    }

    [HttpPost("{id:int}/cancellation"), HttpPost("{id:int}/cancel")]
    public async Task<IActionResult> Cancel(int id)
    {
        var buyerId = UserId;
        var order = await db.Orders.Include(o => o.Payment).Include(o => o.Delivery).ThenInclude(d => d!.PickupDetails).Include(o => o.TrackingEvents).SingleOrDefaultAsync(o => o.OrderId == id && o.BuyerId == buyerId);
        if (order is null) return NotFound();
        if (order.Status is not ("Order Confirmed" or "Awaiting Payment") || order.Delivery?.PickupDetails is not null)
            return Conflict(new { message = "An order can only be cancelled before the seller schedules pickup or starts preparing it." });

        var now = DateTime.UtcNow;
        // Of two requests at once only the first cancels, so nothing is written or paid back twice.
        await using var work = await db.Database.BeginTransactionAsync();
        var first = await db.Orders.Where(o => o.OrderId == id && (o.Status == "Order Confirmed" || o.Status == "Awaiting Payment")).ExecuteUpdateAsync(s => s.SetProperty(o => o.Status, "Cancelled"));
        if (first == 0) return Conflict(new { message = "This order is already cancelled or being prepared." });
        var refundAmount = 0m;
        var refundPending = order.Payment?.PaymentStatus == "Paid";
        if (refundPending && order.Payment is not null)
        {
            // Nostalgia keeps the commission this order was placed with; the buyer's delivery fee is refunded.
            var commission = order.CommissionAmount;
            order.CancellationFee = commission;
            order.Payment.RefundAmount = Math.Max(0m, order.Payment.Amount - commission);
            order.Payment.RefundStatus = "Pending";
            order.Payment.PaymentStatus = "Refund Pending";
            order.Payment.SellerPayoutStatus = "Cancelled";
            order.SellerAmount = 0m;
            refundAmount = order.Payment.RefundAmount;
        }
        else if (order.Payment is not null)
        {
            order.Payment.PaymentStatus = "Cancelled";
            order.Payment.SellerPayoutStatus = "Cancelled";
        }
        if (order.Delivery?.CourierId is int courierId)
        {
            var courierProfile = await db.CourierProfiles.SingleOrDefaultAsync(x => x.UserId == courierId);
            if (courierProfile?.Availability == "Busy") { courierProfile.Availability = "Available"; courierProfile.UpdatedAt = DateTime.UtcNow; }
            db.Notifications.Add(new Notification { UserId = courierId, Category = "orders", NotificationType = "delivery_cancelled", Title = "Delivery cancelled", Body = $"Order #{order.OrderNumber} was cancelled before pickup.", OrderId = order.OrderId });
        }
        if (order.Delivery is not null)
        {
            order.Delivery.Status = "Cancelled";
            var pendingOffers = await db.DeliveryAssignmentOffers.Where(x => x.DeliveryId == order.Delivery.DeliveryId && x.Status == "Pending").ToListAsync();
            foreach (var pendingOffer in pendingOffers) { pendingOffer.Status = "Expired"; pendingOffer.ExpiredAt = DateTime.UtcNow; pendingOffer.RespondedAt = pendingOffer.ExpiredAt; }
        }
        order.Status = "Cancelled"; order.CancelledAt = now;
        if (order.Delivery is not null) { order.Delivery.Status = "Cancelled"; if (order.Delivery.PickupDetails is not null) order.Delivery.PickupDetails.Status = "cancelled"; }
        order.TrackingEvents.Add(new OrderTrackingEvent { Status = "Cancelled", Description = refundPending ? $"Buyer cancelled before seller preparation. A refund of {refundAmount:0.00} JOD is pending; the commission of {order.CancellationFee:0.00} JOD is retained." : "Buyer cancelled before seller preparation.", EventAt = now, RecordedByUserId = buyerId });
        db.Notifications.Add(new Notification { UserId = order.SellerId, Category = "orders", NotificationType = "order_cancelled", Title = "Order cancelled", Body = $"Order #{order.OrderNumber} was cancelled before you started preparing it.", OrderId = order.OrderId });
        await db.SaveChangesAsync();
        await work.CommitAsync();
        // PayPal sends the money back at once. If it does not answer, the refund stays pending and is tried again later.
        var refunded = refundPending && await payments.RefundAsync(order.Payment!.PaymentId);
        if (refundPending && !refunded)
            db.Notifications.Add(new Notification { UserId = buyerId, Category = "orders", NotificationType = "refund_pending", Title = "Refund being arranged", Body = $"Your order was cancelled. {refundAmount:0.00} JOD is marked for refund; the commission of {order.CancellationFee:0.00} JOD is retained. The payment provider must complete the transfer.", OrderId = order.OrderId });
        await db.SaveChangesAsync();
        await assignments.OfferWaitingAsync();
        return Ok(new { order.Status, refundPending = refundPending && !refunded, refunded, refundAmount, commissionRetained = refundPending ? order.CancellationFee : 0m, currencyCode = order.CurrencyCode, message = refunded ? "Order cancelled. The refund was sent to your PayPal account." : refundPending ? "Order cancelled. The refund amount is recorded as pending; the payment provider must complete it." : "Order cancelled successfully." });
    }

    [HttpPost("{id:int}/preparation")]
    public async Task<IActionResult> StartPreparing(int id)
    {
        var sellerId = UserId;
        var order = await db.Orders.Include(o => o.Payment).Include(o => o.Delivery).ThenInclude(d => d!.PickupDetails).Include(o => o.TrackingEvents)
            .SingleOrDefaultAsync(o => o.OrderId == id && o.SellerId == sellerId);
        if (order is null) return NotFound();
        if (order.Status != "Order Confirmed" || (order.Payment?.PaymentMethod != "Cash on Delivery" && order.Payment?.PaymentStatus != "Paid"))
            return Conflict(new { message = "This order is not ready to be prepared." });

        if (order.Delivery?.PickupDetails?.Status != "scheduled")
            return Conflict(new { message = "Arrange and save the pickup location before starting preparation." });

        var now = DateTime.UtcNow;
        order.Status = "Preparing";
        if (order.Delivery is not null) order.Delivery.Status = "Preparing";
        order.TrackingEvents.Add(new OrderTrackingEvent { Status = "Preparing", Description = "The seller started preparing the order.", EventAt = now, Location = order.Delivery?.City, RecordedByUserId = sellerId });
        await db.SaveChangesAsync();
        if (order.Delivery?.PickupDetails is not null) await assignments.OfferNextAsync(order.Delivery.DeliveryId);
        return NoContent();
    }

    [HttpGet("{id:int}/pickup-code")]
    public async Task<IActionResult> SellerPickupCode(int id)
    {
        var delivery = await db.Deliveries.Include(x => x.PickupDetails).SingleOrDefaultAsync(x => x.OrderId == id && x.Order.SellerId == UserId);
        if (delivery is null) return NotFound();
        if (delivery.CourierId is null || delivery.PickupDetails is null) return Conflict(new { message = "A Courier must accept the delivery before a pickup code is issued." });
        if (delivery.Status is not ("Courier Assigned" or "Pickup In Progress")) return Conflict(new { message = "The pickup code is available only while the Courier is preparing to collect the item." });
        if (delivery.PickupDetails.VerificationCodeExpiresAt <= DateTime.UtcNow) return Conflict(new { message = "The pickup code has expired. Request a new code.", canRenew = true });
        var code = pickupCodes.Reveal(delivery.PickupDetails);
        return code is null ? Conflict(new { message = "The pickup code is no longer available. Request a new code.", canRenew = true }) : Ok(new { code, expiresAt = delivery.PickupDetails.VerificationCodeExpiresAt });
    }

    [HttpPost("{id:int}/pickup-code/renew")]
    public async Task<IActionResult> RenewPickupCode(int id)
    {
        var delivery = await db.Deliveries.Include(x => x.PickupDetails).SingleOrDefaultAsync(x => x.OrderId == id && x.Order.SellerId == UserId);
        if (delivery is null) return NotFound();
        var pickup = delivery.PickupDetails;
        if (delivery.CourierId is null || pickup is null || pickup.VerifiedAt is not null || delivery.Status is not ("Courier Assigned" or "Pickup In Progress"))
            return Conflict(new { message = "The pickup code is available only while the Courier is preparing to collect the item." });
        var now = DateTime.UtcNow;
        // Replacing a working code would also reset the wrong-attempt lock, so only a dead code can be renewed.
        if (pickup.VerificationCodeExpiresAt > now && pickupCodes.Reveal(pickup) is not null)
            return Conflict(new { message = "The current pickup code is still valid." });
        var status = pickup.Status;
        var code = pickupCodes.Issue(pickup, now);
        pickup.Status = status;
        await db.SaveChangesAsync();
        return Ok(new { code, expiresAt = pickup.VerificationCodeExpiresAt });
    }

    [HttpPost("{id:int}/delivery-confirmation"), HttpPost("{id:int}/received")]
    public async Task<IActionResult> ConfirmReceived(int id)
    {
        var buyerId = UserId; var order = await db.Orders.Include(o => o.Payment).Include(o => o.Delivery).Include(o => o.TrackingEvents).SingleOrDefaultAsync(o => o.OrderId == id && o.BuyerId == buyerId);
        if (order is null) return NotFound();
        if (order.Delivery?.CourierId is not null)
        {
            if (order.Status != "Delivered Awaiting Buyer" || order.Delivery.Status != "Delivered Awaiting Buyer" || order.Delivery.DeliveredAt is null)
                return Conflict(new { message = "The Courier must confirm delivery before you can confirm receipt." });
        }
        else if (order.Status != "Delivered") return Conflict(new { message = "Only delivered orders can be confirmed as received." });
        order.Status = "Completed";
        if (order.Delivery is not null) { order.Delivery.Status = "Completed"; order.Delivery.BuyerConfirmedAt = DateTime.UtcNow; }
        if (order.Payment?.PaymentMethod == "Cash on Delivery" && order.Delivery?.CourierId is not null)
        {
            if (order.Delivery?.CashCollectedAt is null || order.Delivery.CashCollectedAmount != order.TotalAmount)
                return Conflict(new { message = "The Courier has not recorded the Cash on Delivery collection for this order." });
        }
        if (order.Payment?.PaymentMethod == "Cash on Delivery" && order.Payment.PaymentStatus == "Pending")
        {
            order.Payment.PaymentStatus = "Paid"; order.Payment.PaidAt = DateTime.UtcNow;
        }
        order.TrackingEvents.Add(new OrderTrackingEvent { Status = "Delivery Confirmed", Description = "Buyer confirmed receipt of the order.", EventAt = DateTime.UtcNow, Location = order.Delivery?.City, RecordedByUserId = buyerId });
        if (order.Payment is not null) order.Payment.SellerPayoutStatus = "Due";
        db.Notifications.Add(new Notification { UserId = order.SellerId, Category = "orders", NotificationType = "order_completed", Title = "Order Completed", Body = $"Order #{order.OrderNumber} is complete. Seller payout status: Due.", OrderId = order.OrderId });
        await db.SaveChangesAsync();
        await assignments.OfferWaitingAsync();
        return NoContent();
    }

    [HttpPost("{id:int}/payment-intent")]
    public async Task<IActionResult> CreatePaymentIntent(int id, [FromBody] JsonElement payload)
    {
        var buyerId = UserId;
        var order = await db.Orders.Include(o => o.Payment).SingleOrDefaultAsync(o => o.OrderId == id && o.BuyerId == buyerId);
        if (order is null) return NotFound();
        return StatusCode(StatusCodes.Status501NotImplemented, new { message = "Online payment provider is not configured yet. No payment was started." });
    }

    public sealed record PickupInput([Required, MaxLength(160)] string ContactName, [Required, JordanianMobile, MaxLength(30)] string PhoneNumber,
        [Required, MaxLength(80)] string Governorate, [Required, MaxLength(100)] string City, [Required, MaxLength(200)] string Street,
        [Required, MaxLength(80)] string Building, [MaxLength(80)] string? Unit, [MaxLength(500)] string? PickupNotes,
        [Range(-90, 90)] decimal Latitude, [Range(-180, 180)] decimal Longitude);

    /// <summary>The buyer's invoice or the seller's sale statement for a completed order.</summary>
    [HttpGet("{id:int}/invoice")]
    public async Task<IActionResult> Invoice(int id, [FromServices] PaperPdf papers, [FromServices] InvoicePdf invoices, string? lang = null)
    {
        var (data, photo, problem) = await ReadInvoiceAsync(id);
        if (data is null) return problem!;
        // The browser on this computer prints the same paper the page shows. The serializer escapes < and >, so the facts are safe inside the page.
        var paper = JsonSerializer.Serialize(InvoiceFacts(data, photo?.ImageSource), JsonSerializerOptions.Web);
        var pdf = await papers.CreateAsync(paper, lang == "ar", $"{Request.Scheme}://localhost:{HttpContext.Connection.LocalPort}", HttpContext.RequestAborted)
            ?? invoices.Create(data with { ItemPhoto = PhotoBytes(photo?.ImageSource) }, lang == "ar");
        Response.Headers.CacheControl = "no-store";
        return File(pdf, "application/pdf", $"Nostalgia-{(data.ForSeller ? "sale" : "invoice")}-{data.OrderNumber}.pdf");
    }

    /// <summary>The same paper as facts, for the invoice and sale contract drawn on the page.</summary>
    [HttpGet("{id:int}/invoice/details")]
    public async Task<IActionResult> InvoiceDetails(int id)
    {
        var (data, photo, problem) = await ReadInvoiceAsync(id);
        if (data is null) return problem!;
        Response.Headers.CacheControl = "no-store";
        return Ok(InvoiceFacts(data, photo is null ? null : photo.ImageSource.StartsWith("data:", StringComparison.OrdinalIgnoreCase) ? "/api/orders/images/" + photo.ListingImageId : photo.ImageSource));
    }

    private static object InvoiceFacts(InvoiceData data, string? image) => new
        {
            data.ForSeller, data.OrderNumber, data.ItemTitle, data.FromAuction, data.SellerName, data.PickupPlace, data.BuyerName, data.BuyerAddress, data.BuyerPhone, data.CourierName,
            data.ItemPrice, data.Discount, data.CouponCode, data.DeliveryFee, data.Total, data.Commission, data.NetAmount, data.PaymentMethod, data.Paid, data.PaidAt,
            data.PayoutStatus, data.PayoutSentAt, data.PayoutReference, data.OrderedAt, data.PickedUpAt, data.DeliveredAt, data.CompletedAt,
            category = new { en = data.CategoryName, ar = InvoicePdf.Categories.GetValueOrDefault(data.CategoryKey ?? "", data.CategoryName ?? "") },
            condition = new { en = InvoicePdf.Condition(data.ItemCondition, false), ar = InvoicePdf.Condition(data.ItemCondition, true) },
            image
        };

    private async Task<(InvoiceData? Data, ListingImage? Photo, IActionResult? Problem)> ReadInvoiceAsync(int id)
    {
        var userId = UserId;
        var order = await db.Orders.AsNoTracking().Include(o => o.Buyer).Include(o => o.Seller).Include(o => o.Listing).ThenInclude(l => l.Auction).Include(o => o.Listing).ThenInclude(l => l.Category).Include(o => o.Payment)
            .Include(o => o.Delivery).ThenInclude(d => d!.Courier).Include(o => o.Delivery).ThenInclude(d => d!.PickupDetails)
            .SingleOrDefaultAsync(o => o.OrderId == id && (o.BuyerId == userId || o.SellerId == userId));
        if (order is null) return (null, null, NotFound());
        if (order.Status != "Completed") return (null, null, Conflict(new { message = "The invoice is ready once the order is completed." }));
        var selling = order.SellerId == userId;
        var completedAt = order.Delivery?.BuyerConfirmedAt
            ?? await db.OrderTrackingEvents.Where(e => e.OrderId == id).MaxAsync(e => (DateTime?)e.EventAt) ?? order.CreatedAt;
        static string Place(params string?[] parts) => string.Join(", ", parts.Where(part => !string.IsNullOrWhiteSpace(part)).Select(part => char.ToUpperInvariant(part!.Trim()[0]) + part.Trim()[1..]).Distinct(StringComparer.OrdinalIgnoreCase));
        var photo = await db.ListingImages.AsNoTracking().Where(i => i.ListingId == order.ListingId).OrderBy(i => i.SortOrder).FirstOrDefaultAsync();
        var delivery = order.Delivery; var pickup = delivery?.PickupDetails;
        (DateTime? SentAt, string? Reference) transfer = selling && order.Payment?.SellerPayoutStatus == "Paid" ? await SellerTransfer.ForOrderAsync(db, id) : default;
        // The seller never receives the buyer's name, address, phone or payment details.
        return (new InvoiceData
        {
            ForSeller = selling, OrderNumber = order.OrderNumber, ItemTitle = order.Listing.Title, ItemCondition = order.Listing.ItemCondition,
            CategoryKey = order.Listing.Category.CategoryKey, CategoryName = order.Listing.Category.CategoryName, FromAuction = order.Listing.Auction is not null,
            SellerName = (order.Seller.FirstName + " " + order.Seller.LastName).Trim(), PickupPlace = selling && pickup is not null ? Place(pickup.City, pickup.Governorate) : null,
            BuyerName = selling ? null : delivery?.RecipientName ?? (order.Buyer.FirstName + " " + order.Buyer.LastName).Trim(),
            BuyerAddress = selling || delivery is null ? null : Place(delivery.Street, delivery.Building, delivery.Unit, delivery.City, delivery.Governorate),
            BuyerPhone = selling || string.IsNullOrWhiteSpace(delivery?.PhoneNumber) ? null : delivery.PhoneNumber,
            CourierName = delivery?.Courier is { } courier ? (courier.FirstName + " " + courier.LastName).Trim() : null,
            ItemPrice = order.ItemPrice, Discount = selling ? 0 : order.DiscountAmount, CouponCode = selling ? null : order.CouponCode, DeliveryFee = selling ? 0 : order.DeliveryFee, Total = selling ? 0 : order.TotalAmount,
            Commission = selling ? order.CommissionAmount : 0, NetAmount = selling ? order.SellerAmount : 0,
            PaymentMethod = selling ? null : order.Payment?.PaymentMethod, Paid = !selling && order.Payment?.PaymentStatus == "Paid", PaidAt = selling ? null : order.Payment?.PaidAt, PayoutStatus = selling ? order.Payment?.SellerPayoutStatus : null, PayoutSentAt = transfer.SentAt, PayoutReference = transfer.Reference,
            OrderedAt = order.CreatedAt, PickedUpAt = delivery?.PickedUpAt, DeliveredAt = delivery?.DeliveredAt, CompletedAt = completedAt
        }, photo, null);
    }

    /// <summary>Uploaded photos are stored inside the database as data addresses, and a few come with the site. Anything else, or a damaged photo, is left out of the PDF.</summary>
    private byte[]? PhotoBytes(string? source)
    {
        const string own = "/legacy/assets/images/";
        if (source?.StartsWith(own, StringComparison.Ordinal) == true)
        {
            var file = Path.Combine(HttpContext.RequestServices.GetRequiredService<IWebHostEnvironment>().WebRootPath, "legacy", "assets", "images", Path.GetFileName(source));
            return System.IO.File.Exists(file) ? System.IO.File.ReadAllBytes(file) : null;
        }
        var comma = source?.IndexOf(";base64,", StringComparison.Ordinal) ?? -1;
        if (comma < 0 || !source!.StartsWith("data:image/", StringComparison.OrdinalIgnoreCase)) return null;
        try
        {
            var bytes = Convert.FromBase64String(source[(comma + 8)..]);
            _ = QuestPDF.Infrastructure.Image.FromBinaryData(bytes);
            return bytes;
        }
        catch (Exception) { return null; }
    }

    [HttpPut("{id:int}/pickup")]
    public async Task<IActionResult> SavePickup(int id, PickupInput input)
    {
        var sellerId = UserId;
        var delivery = await db.Deliveries.Include(d => d.PickupDetails).Include(d => d.Order).ThenInclude(o => o.TrackingEvents).SingleOrDefaultAsync(d => d.OrderId == id && d.Order.SellerId == sellerId);
        if (delivery is null) return NotFound(); if (delivery.Order.Status is not ("Order Confirmed" or "Preparing")) return Conflict(new { message = "Pickup details can only be changed before the order ships." });
        var pickup = delivery.PickupDetails;
        var isNewSchedule = pickup is null || pickup.Status != "scheduled";
        var pickupChanged = pickup is null
            || pickup.ContactName != input.ContactName.Trim() || pickup.PhoneNumber != input.PhoneNumber.Trim()
            || pickup.Governorate != input.Governorate.Trim() || pickup.City != input.City.Trim()
            || pickup.Street != input.Street.Trim() || pickup.Building != input.Building.Trim()
            || pickup.Unit != input.Unit?.Trim() || pickup.PickupNotes != input.PickupNotes?.Trim()
            || pickup.Latitude != input.Latitude || pickup.Longitude != input.Longitude
            || pickup.Status != "scheduled";
        if (pickup is null) { pickup = new PickupDetails { DeliveryId = delivery.DeliveryId }; db.PickupDetails.Add(pickup); }
        pickup.ContactName = input.ContactName.Trim(); pickup.PhoneNumber = input.PhoneNumber.Trim(); pickup.Governorate = input.Governorate.Trim(); pickup.City = input.City.Trim(); pickup.Street = input.Street.Trim(); pickup.Building = input.Building.Trim(); pickup.Unit = input.Unit?.Trim(); pickup.PickupNotes = input.PickupNotes?.Trim(); pickup.PreferredPickupAt = null; pickup.Latitude = input.Latitude; pickup.Longitude = input.Longitude; pickup.Status = "scheduled"; pickup.UpdatedAt = DateTime.UtcNow; delivery.Status = "Pickup Scheduled";
        if (pickupChanged)
        {
            delivery.Order.TrackingEvents.Add(new OrderTrackingEvent
            {
                Status = isNewSchedule ? "Pickup Scheduled" : "Pickup details updated",
                Description = isNewSchedule ? "Pickup details were saved and pickup coordination is underway." : "The seller updated the pickup location or contact details.",
                EventAt = DateTime.UtcNow, Location = pickup.City + ", " + pickup.Governorate, RecordedByUserId = sellerId
            });
        }
        await db.SaveChangesAsync();
        if (delivery.Order.Status == "Preparing") await assignments.OfferNextAsync(delivery.DeliveryId);
        return NoContent();
    }
}


