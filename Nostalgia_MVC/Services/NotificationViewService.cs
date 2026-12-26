using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Services;

/// <summary>
/// Turns stored notifications into something a person understands at a glance: which item it is about, whether it came
/// from an auction, its price, plain words for what happened and the one step that is still waiting, if any.
/// It works from the current state of the order or auction, so older notifications read just as clearly.
/// </summary>
public sealed class NotificationViewService(ApplicationDbContext db, IConfiguration config)
{
    public sealed record PickupView(string Name, string Phone, string Governorate, string City, string Address, string Building, string? Unit, string? Notes, decimal? Latitude, decimal? Longitude);
    public sealed record ItemView(string Title, string? Image, decimal? Price, bool FromAuction);
    public sealed record View(int Id, string Category, string? Type, string Title, string Body, string? ActionText, string? Href, bool IsRead,
        int? OrderId, int? ListingId, int? AuctionId, DateTime CreatedAt, string? OrderSide, string? OrderNumber, string? OrderStatus,
        string Group, string? StackKey, ItemView? Item, string? Needs, string? Link, PickupView? Pickup, string? PickupStatus);

    private static readonly string[] SmallSteps = ["pickup_verified", "delivered_awaiting_buyer", "item_picked_up", "order_preparing", "order_picked_up", "delivery_assignment_confirmed", "delivery_completed"];

    /// <summary>
    /// Only news that matters: something to do, or something that changed without this person. Small delivery steps, their own
    /// actions and tasks that are already finished stay in the database but are neither listed nor counted.
    /// </summary>
    public Expression<Func<Notification, bool>> WorthShowing(int userId) => n =>
        n.NotificationType == null || !(
            SmallSteps.Contains(n.NotificationType)
            || (n.NotificationType == "courier_assigned" && n.Order!.BuyerId == userId)
            || (n.NotificationType == "out_for_delivery" && n.Order!.SellerId == userId)
            || (n.NotificationType == "order_completed" && n.Order!.BuyerId == userId)
            || (n.NotificationType == "order_confirmed" && n.Order!.Status != "Awaiting Payment")
            || (n.NotificationType == "order_cancelled" && n.Body.Contains("was cancelled successfully"))
            // Bids are old news once the auction is over; the person who was outbid still learns that they did not win.
            || (n.NotificationType == "AuctionNewBid" && db.Auctions.Any(a => a.AuctionId == n.AuctionId && a.Status == "ended"))
            || (n.NotificationType == "AuctionOutbid" && db.Auctions.Any(a => a.AuctionId == n.AuctionId && a.Status == "ended" && a.WinnerUserId == userId))
            || ((n.NotificationType == "ListingSubmittedForReview" || n.NotificationType == "ListingResubmittedForReview") && n.Listing!.Status != "pending"));

    public async Task<List<View>> GetAsync(int userId, bool isCourier, Expression<Func<Notification, bool>> filter, int? take = null)
    {
        var query = db.Notifications.AsNoTracking().Where(n => n.UserId == userId).Where(WorthShowing(userId)).Where(filter)
            .OrderByDescending(n => n.CreatedAt).ThenByDescending(n => n.NotificationId).AsQueryable();
        if (take.HasValue) query = query.Take(take.Value);
        var notices = await query.ToListAsync();

        var orderIds = notices.Where(n => n.OrderId != null).Select(n => n.OrderId!.Value).Distinct().ToList();
        var orders = await db.Orders.AsNoTracking().Where(o => orderIds.Contains(o.OrderId)).Select(o => new
        {
            o.OrderId, o.OrderNumber, o.BuyerId, o.SellerId, o.ListingId, o.Status, o.ItemPrice,
            Method = o.Payment == null ? null : o.Payment.PaymentMethod,
            FromAuction = db.Auctions.Any(a => a.ListingId == o.ListingId && a.Status == "ended" && a.WinnerUserId == o.BuyerId),
            Pickup = o.Delivery == null ? null : o.Delivery.PickupDetails
        }).ToDictionaryAsync(o => o.OrderId);

        var auctionIds = notices.Where(n => n.AuctionId != null).Select(n => n.AuctionId!.Value).Distinct().ToList();
        var auctions = await db.Auctions.AsNoTracking().Where(a => auctionIds.Contains(a.AuctionId)).Select(a => new
        {
            a.AuctionId, a.ListingId, a.Status, a.CurrentBid, a.WinnerUserId, a.EndsAt,
            Ordered = db.Orders.Any(o => o.ListingId == a.ListingId && o.Status != "Cancelled")
        }).ToDictionaryAsync(a => a.AuctionId);

        var listingIds = notices.Where(n => n.ListingId != null).Select(n => n.ListingId!.Value)
            .Concat(orders.Values.Select(o => o.ListingId)).Concat(auctions.Values.Select(a => a.ListingId)).Distinct().ToList();
        var listings = await db.Listings.AsNoTracking().Where(l => listingIds.Contains(l.ListingId)).Select(l => new
        {
            l.ListingId, l.Title, l.Status,
            Image = l.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/notifications/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault()
        }).ToDictionaryAsync(l => l.ListingId);

        return notices.Select(n =>
        {
            var order = n.OrderId is int orderId ? orders.GetValueOrDefault(orderId) : null;
            var auction = n.AuctionId is int auctionId ? auctions.GetValueOrDefault(auctionId) : null;
            var listing = listings.GetValueOrDefault(n.ListingId ?? order?.ListingId ?? auction?.ListingId ?? 0);
            var side = order is null ? null : order.SellerId == userId ? "selling" : order.BuyerId == userId ? "buying" : null;
            var open = auction is { Status: "active" or "live" } && auction.EndsAt > DateTime.UtcNow;
            var pickup = side == "selling" ? order!.Pickup : null;
            var type = n.NotificationType ?? "";

            string? needs = type switch
            {
                "seller_order_received" when side == "selling" && order!.Status is "Order Confirmed" or "Preparing" && pickup?.Status != "scheduled" => "pickup",
                "delivered_confirm_receipt" or "order_delivered" when side == "buying" && order!.Status == "Delivered" => "confirm",
                "order_confirmed" when side == "buying" && order!.Status == "Awaiting Payment" => "pay",
                "AuctionWon" when auction is { Status: "ended", Ordered: false } && auction.WinnerUserId == userId => "pay",
                "AuctionOutbid" when open => "bid",
                "ListingSubmittedForReview" or "ListingResubmittedForReview" when listing?.Status == "pending" => "review",
                _ => null
            };
            var (title, body) = Words(n, side, order?.Status, order?.Method, needs, open, auction?.CurrentBid, auction?.WinnerUserId != null, auction?.Ordered == true);
            var group = side ?? (n.Category is "auctions" or "listings" ? n.Category : "orders");
            var price = order?.ItemPrice ?? auction?.CurrentBid;
            // Many bids on one auction are one piece of news.
            var stack = type is "AuctionNewBid" or "AuctionOutbid" && n.AuctionId is not null ? type + n.AuctionId : null;

            return new View(n.NotificationId, n.Category, n.NotificationType, title, body, n.ActionText, n.Href, n.IsRead, n.OrderId, n.ListingId, n.AuctionId, n.CreatedAt,
                side, order?.OrderNumber, order?.Status, group, stack,
                listing is null ? null : new ItemView(listing.Title, ImageUrl(listing.Image), price, order?.FromAuction ?? auction is not null),
                needs, Link(n, type, side, isCourier, needs),
                pickup is null ? null : new PickupView(pickup.ContactName, pickup.PhoneNumber, pickup.Governorate, pickup.City, pickup.Street, pickup.Building, pickup.Unit, pickup.PickupNotes, pickup.Latitude, pickup.Longitude),
                pickup?.Status);
        }).ToList();
    }

    private (string Title, string Body) Words(Notification n, string? side, string? status, string? method, string? needs, bool open, decimal? bid, bool hasWinner, bool ordered)
    {
        var seller = side == "selling";
        var buyer = side == "buying";
        return n.NotificationType switch
        {
            "seller_order_received" when seller => ("You sold an item!", status switch
            {
                "Cancelled" => "This order was cancelled later.",
                "Order Confirmed" or "Preparing" when needs == "pickup" => (method == "Cash on Delivery" ? "The buyer will pay in cash on delivery." : "The buyer has paid.") + " Add your pickup address so a courier can collect it.",
                "Order Confirmed" => "Your pickup address is saved. Start preparing the item from Selling.",
                "Preparing" => "You are preparing it. A courier will collect it soon.",
                "Completed" => "This sale is complete.",
                _ => "The item is with the courier."
            }),
            "order_confirmed" when buyer => ("Your order is waiting for payment", "Complete the payment to confirm it."),
            "courier_assigned" when seller => ("A courier is coming to collect your item", "Give the courier your pickup code. You will find it in Selling."),
            "out_for_delivery" or "order_out_for_delivery" when buyer => ("Your item is on its way to you", "Keep your phone close, the courier may call."),
            "delivered_confirm_receipt" or "order_delivered" when buyer => ("Your item has arrived", needs == "confirm" ? "Did you receive it? Confirm to complete the order." : "You confirmed that you received it."),
            "order_completed" when seller => ("Your sale is complete", "The buyer received the item. Your payout is due."),
            "seller_paid" when seller => ("Your money was sent", n.Body),
            "order_cancelled" when seller => ("An order for your item was cancelled", "It was cancelled before pickup."),
            "order_cancelled" when buyer => ("Your order was cancelled", n.Body.Contains("not paid in time") ? "It was not paid in time." : "You will not receive this item."),
            "AuctionNewBid" => ("People are bidding on your auction", open ? "The auction is still open." : "The auction has ended."),
            "AuctionOutbid" when !open => ("You did not win this auction", "Someone else had the highest bid."),
            "AuctionOutbid" => ("Someone outbid you", "Bid again before the auction ends."),
            "AuctionWon" => ("You won the auction!", needs == "pay" ? $"Complete your payment within {PaymentDeadlineService.AuctionWinnerHours(config)} hours of winning." : ordered ? "You ordered this item." : "This win has expired."),
            "AuctionEnded" when n.Body.Contains("without bids") => ("Your auction ended without bids", "You can list the item again anytime."),
            "AuctionEnded" => ("Your auction ended with a winner", ordered ? "The winner placed the order." : "We will tell you when the winner orders it."),
            "AuctionWinExpired" => ("Your auction win has expired", "The payment was not completed in time."),
            "AuctionWinnerUnpaid" => ("The auction winner did not pay", "You can create a new listing for this item."),
            "ListingApproved" => ("Your listing is live", "It was approved and buyers can see it now."),
            "ListingSubmittedForReview" => ("New listing to review", "It is waiting for your decision."),
            "ListingResubmittedForReview" => ("A seller updated a listing", "It is waiting for your decision."),
            _ => (n.Title, n.Body)
        };
    }

    private static string? Link(Notification n, string type, string? side, bool isCourier, string? needs)
    {
        if (type == "AuctionWon" && needs == "pay") return "/legacy/checkout-order-summary/checkout-order-summary.html?auction=" + n.AuctionId;
        if (type == "AuctionWinnerUnpaid") return "/legacy/selling/selling.html";
        if (n.AuctionId != null) return "/legacy/auction-room/auction-room.html?auction=" + n.AuctionId;
        if (n.OrderId != null)
        {
            if (isCourier) return "/legacy/courier/deliveries";
            if (side is null) return n.Href is { } admin && admin.StartsWith("/legacy/admin-") ? admin : "/legacy/admin-orders/admin-orders.html";
            // The pickup code and the "Confirm received" button live on these pages.
            if (type == "courier_assigned" && side == "selling") return "/legacy/user-selling/user-selling.html";
            if (needs is "confirm" || type == "order_confirmed") return "/legacy/user-buying/user-buying.html";
            return "/legacy/order-tracking/order-tracking.html?order=" + n.OrderId;
        }
        if (type is "ListingSubmittedForReview" or "ListingResubmittedForReview") return "/legacy/admin-listings/admin-listings.html";
        return n.Category == "listings" ? "/legacy/user-listings/user-listings.html" : null;
    }

    private static string? ImageUrl(string? source) => string.IsNullOrWhiteSpace(source) ? null
        : source.StartsWith('/') || source.StartsWith("https://", StringComparison.OrdinalIgnoreCase) ? source : "/legacy/assets/images/" + source;
}

/// <summary>Uploaded pictures are stored as text in the database; this gives them back as a file.</summary>
public static class StoredPicture
{
    public static bool TryRead(string? source, out byte[] bytes, out string type)
    {
        bytes = []; type = "";
        var comma = source?.IndexOf(";base64,", StringComparison.Ordinal) ?? -1;
        if (comma < 0 || !source!.StartsWith("data:", StringComparison.Ordinal)) return false;
        type = source[5..comma].ToLowerInvariant();
        if (type is not ("image/jpeg" or "image/png" or "image/webp" or "image/gif")) return false;
        bytes = Convert.FromBase64String(source[(comma + 8)..]);
        return true;
    }
}
