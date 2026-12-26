using System.Globalization;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;

namespace Nostalgia_MVC.Services;

// Read-only, bounded projections. Identity always comes from the authenticated API.
public sealed class AssistantSiteContext(ApplicationDbContext db, SiteRules rules)
{
    // Arabic stays readable for the model instead of being written as \u escapes.
    private static readonly JsonSerializerOptions Json = new() { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
    private static readonly HashSet<string> StopWords = new(StringComparer.OrdinalIgnoreCase)
    {
        "what", "which", "where", "when", "have", "does", "this", "that", "with", "from", "your", "about", "there", "show", "find", "can", "the", "for", "how", "buy", "sell", "please", "price", "items", "item", "listing", "listings", "order", "orders", "auction", "auctions", "my", "في", "من", "على", "كيف", "شو", "عندي", "طلب", "طلباتي", "بدي", "عندكم", "كم", "الموقع", "المزاد", "مزاد", "الطلبات", "وين", "البائع", "التقييم", "تقييم", "seller", "rating", "today", "اليوم", "users"
    };
    private static readonly (string Arabic, string[] English)[] Categories =
    [
        ("اثاث", ["furniture"]), ("أثاث", ["furniture"]), ("الكترونيات", ["electronics"]), ("إلكترونيات", ["electronics"]),
        ("كتب", ["books"]), ("ملابس", ["clothes", "fashion"]), ("أنتيكات", ["antiques"]), ("انتيكات", ["antiques"]),
        ("اكسسوارات", ["accessories"]), ("حقائب", ["bags"]), ("ألعاب", ["games"]), ("تحف", ["antiques", "collectibles"])
    ];

    public async Task<string> GetAsync(int userId, string question, string? previousQuestion, CancellationToken ct)
    {
        var q = question.ToLowerInvariant();
        var arabic = IsArabic(question);
        bool Has(params string[] terms) => terms.Any(t => q.Contains(t, StringComparison.OrdinalIgnoreCase));
        // A follow-up such as "how is its seller rated?" is about the item in the question before it.
        var searchText = $"{q} {previousQuestion?.ToLowerInvariant()}";
        var terms = Regex.Matches(searchText, @"[\p{L}\p{N}]{3,}").Select(m => m.Value)
            .Where(t => !StopWords.Contains(t)).Take(8).ToList();
        foreach (var category in Categories.Where(c => searchText.Contains(c.Arabic))) terms.AddRange(category.English);
        var catalog = new Dictionary<int, object>();
        foreach (var term in terms.Distinct().Take(8))
        {
            var rows = await db.Listings.AsNoTracking()
                .Where(l => (l.Status == "approved" || l.Status == "active" || l.Status == "published")
                    && !db.Orders.Any(o => o.ListingId == l.ListingId && o.Status != "Cancelled")
                    && (l.Title.Contains(term) || l.Category.CategoryName.Contains(term) || l.Category.CategoryKey.Contains(term) || (l.Description != null && l.Description.Contains(term))))
                .OrderByDescending(l => l.Title.Contains(term)).ThenByDescending(l => l.CreatedAt).Take(8)
                .Select(l => new { id = l.ListingId, l.Title, category = l.Category.CategoryName, l.Price, l.CurrencyCode, l.ItemCondition, l.Material, l.ListingType,
                    description = l.Description == null ? null : l.Description.Length > 300 ? l.Description.Substring(0, 300) : l.Description,
                    sellerRatingOutOf5 = db.Reviews.Where(r => r.Order.SellerId == l.SellerId && r.Order.Status == "Completed").Select(r => (double?)r.SellerRating).Average(),
                    sellerRatingCount = db.Reviews.Count(r => r.Order.SellerId == l.SellerId && r.Order.Status == "Completed") }).ToListAsync(ct);
            foreach (var row in rows) catalog.TryAdd(row.id, row);
            if (catalog.Count >= 12) break;
        }
        var categories = await db.Categories.AsNoTracking().Where(c => c.IsActive)
            .OrderBy(c => c.CategoryName).Select(c => c.CategoryName).ToListAsync(ct);
        var orderNumber = Regex.Match(question, @"\bNOS-\d{8}-[a-zA-Z0-9]+\b", RegexOptions.IgnoreCase).Value;
        // Always included, so "where is my stuff?" works without a word such as "order".
        var orders = (await db.Orders.AsNoTracking().Where(o => o.BuyerId == userId || o.SellerId == userId)
                .Where(o => orderNumber == "" || o.OrderNumber == orderNumber)
                .OrderByDescending(o => o.CreatedAt).Take(8)
                .Select(o => new { o.OrderNumber, title = o.Listing.Title, o.Status, o.TotalAmount, o.CurrencyCode, o.DeliveryFee,
                    role = o.BuyerId == userId ? "buyer" : "seller",
                    paymentStatus = o.Payment == null ? null : o.Payment.PaymentMethod == "Cash on Delivery" && o.Delivery != null && o.Delivery.CashCollectedAt != null ? "Paid" : o.Payment.PaymentStatus,
                    refundAmount = o.BuyerId == userId && o.Payment != null ? o.Payment.RefundAmount : 0m,
                    paymentMethod = o.Payment == null ? null : o.Payment.PaymentMethod, o.CreatedAt }).ToListAsync(ct))
            .OrderBy(o => o.Status == "Cancelled" ? 2 : o.Status == "Completed" ? 1 : 0)
            .Select(o => new { o.OrderNumber, o.title, whereIsItNow = WhereIsItNow(o.Status, o.role == "seller", arabic), o.TotalAmount, o.CurrencyCode, o.DeliveryFee, o.role, o.paymentStatus, o.refundAmount, o.paymentMethod, orderedAt = JordanText(o.CreatedAt) });
        var listings = Has("my listing", "my item", "my sell", "إعلاناتي", "اعلاناتي", "قطعي", "معروضي", "بضاعتي")
            ? await db.Listings.AsNoTracking().Where(l => l.SellerId == userId).OrderByDescending(l => l.CreatedAt).Take(10)
                .Select(l => new { id = l.ListingId, l.Title, l.Status, l.Price }).ToListAsync(ct) : null;
        var auctions = Has("auction", "bid", "مزاد", "مزاود", "زايد")
            ? (await db.Auctions.AsNoTracking().Where(a => ((a.Status == "active" || a.Status == "live") && a.EndsAt > DateTime.UtcNow) || a.WinnerUserId == userId || a.Listing.SellerId == userId || a.Bids.Any(b => b.BidderId == userId))
                .OrderBy(a => a.EndsAt).Take(10).Select(a => new { title = a.Listing.Title, a.Status, a.CurrentBid, a.EndsAt,
                    myWinning = a.WinnerUserId == userId, myBid = a.Bids.Where(b => b.BidderId == userId).Select(b => (decimal?)b.BidAmount).Max() }).ToListAsync(ct))
                .Select(a => new { a.title, a.Status, a.CurrentBid, endsAt = JordanText(a.EndsAt), a.myWinning, a.myBid }) : null;
        var favorites = Has("favorite", "saved", "wishlist", "مفضلة", "المفضلة", "حفظتها", "المحفوظة")
            ? await db.Favorites.AsNoTracking().Where(f => f.UserId == userId).OrderByDescending(f => f.CreatedAt).Take(15)
                .Select(f => new { id = f.ListingId, title = f.Listing.Title, f.Listing.Price, f.Listing.Status }).ToListAsync(ct) : null;
        var settings = Has("notification", "setting", "email alert", "إشعار", "اشعار", "إعدادات", "اعدادات")
            ? await db.UserSettings.AsNoTracking().Where(s => s.UserId == userId)
                .Select(s => new { s.OrderUpdates, s.ListingUpdates, s.AuctionUpdates, s.NewsUpdates }).FirstOrDefaultAsync(ct) : null;
        // Roles come from the database, never from what the message claims.
        var roles = await (from ur in db.UserRoles join r in db.Roles on ur.RoleId equals r.Id where ur.UserId == userId select r.NormalizedName).ToListAsync(ct);
        var role = roles.Contains("ADMIN") ? "administrator" : roles.Contains("COURIER") ? "courier" : "member";
        var statistics = role == "administrator" ? await StatisticsAsync(ct) : null;
        var courierWork = role == "courier" ? await CourierWorkAsync(userId, ct) : null;
        var site = await rules.CurrentAsync(ct);
        return JsonSerializer.Serialize(new { signedInRole = role, categories, matchingPublicListings = catalog.Values.Take(12), ownOrders = role == "administrator" ? null : orders, ownListings = listings, relevantAuctions = auctions, ownFavorites = favorites, ownNotificationSettings = settings,
            siteStatisticsForAdministrator = statistics, ownCourierWork = courierWork, timeNowInJordan = JordanText(DateTime.UtcNow),
            deliveryFeeRangeJod = new { minimum = site.MinimumDeliveryFee, maximum = site.MaximumDeliveryFee }, siteAnnouncement = site.AnnouncementOn ? site.Announcement ?? site.AnnouncementArabic : null,
            minimumBidIncrementJod = "1 below 20 JOD, 2 below 50, 5 below 200, 10 below 500, otherwise 25" }, Json);
    }

    // Ready wording for each stage, so the model does not have to interpret a status code.
    internal static string WhereIsItNow(string status, bool seller, bool arabic) => status switch
    {
        "Awaiting Payment" => arabic ? "بانتظار الدفع" : "waiting for payment",
        "Order Confirmed" => seller ? (arabic ? "عندك، بانتظار تجهيزك له" : "with you, waiting for you to prepare it") : (arabic ? "عند البائع، تم تأكيد الطلب ولم يبدأ التجهيز بعد" : "with the seller, confirmed, not prepared yet"),
        "Preparing" => seller ? (arabic ? "عندك وقيد التجهيز" : "with you, being prepared") : (arabic ? "عند البائع وقيد التجهيز" : "with the seller, being prepared"),
        "Courier Assigned" => arabic ? "ما زال عند البائع، وتم تعيين مندوب لاستلامه" : "still with the seller, a courier is assigned to collect it",
        "Pickup In Progress" => arabic ? "المندوب يستلمه الآن من البائع" : "the courier is collecting it from the seller now",
        "Picked Up" => arabic ? "مع المندوب، استلمه من البائع" : "with the courier, collected from the seller",
        "Out for Delivery" => arabic ? "مع المندوب وفي الطريق إلى المشتري" : "with the courier, on the way to the buyer",
        "Delivered Awaiting Buyer" => arabic ? "تم توصيله، بانتظار تأكيد المشتري للاستلام" : "delivered, waiting for the buyer to confirm receipt",
        "Completed" => arabic ? "وصل للمشتري والطلب مكتمل" : "received by the buyer, completed",
        "Cancelled" => arabic ? "الطلب ملغى" : "order cancelled",
        _ => status
    };

    public static bool IsArabic(string text) => Regex.IsMatch(text, @"\p{IsArabic}");

    private static string JordanText(DateTime utc) => JordanTime.ToJordan(utc).ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture);

    // Totals only: no names, emails, phones or addresses.
    private async Task<object> StatisticsAsync(CancellationToken ct)
    {
        var now = DateTime.UtcNow; var today = JordanTime.Now.Date;
        var dayStart = JordanTime.ToUtc(today); var weekStart = JordanTime.ToUtc(today.AddDays(-6)); var monthStart = JordanTime.ToUtc(today.AddDays(-29));
        var completed = db.Orders.AsNoTracking().Where(o => o.Status == "Completed");
        return new
        {
            accountsTotal = await db.Users.CountAsync(ct),
            verifiedMembers = await db.VerifiedMemberIds().CountAsync(ct),
            accountsWithConfirmedEmail = await db.Users.CountAsync(u => u.EmailConfirmed, ct),
            suspendedAccounts = await db.Users.CountAsync(u => u.LockoutEnabled && u.LockoutEnd > DateTimeOffset.UtcNow, ct),
            accountsByRole = await (from ur in db.UserRoles join r in db.Roles on ur.RoleId equals r.Id group r by r.Name into g select new { role = g.Key, count = g.Count() }).ToListAsync(ct),
            accountsCreatedToday = await db.Users.CountAsync(u => u.CreatedAt >= dayStart, ct),
            accountsCreatedLast7Days = await db.Users.CountAsync(u => u.CreatedAt >= weekStart, ct),
            ordersTotal = await db.Orders.CountAsync(ct),
            ordersToday = await db.Orders.CountAsync(o => o.CreatedAt >= dayStart, ct),
            ordersLast7Days = await db.Orders.CountAsync(o => o.CreatedAt >= weekStart, ct),
            ordersLast30Days = await db.Orders.CountAsync(o => o.CreatedAt >= monthStart, ct),
            ordersByStatus = await db.Orders.GroupBy(o => o.Status).Select(g => new { status = g.Key, count = g.Count() }).ToListAsync(ct),
            completedSalesTotalJod = await completed.SumAsync(o => o.TotalAmount, ct),
            completedSalesTodayJod = await completed.Where(o => o.CreatedAt >= dayStart).SumAsync(o => o.TotalAmount, ct),
            completedSalesLast7DaysJod = await completed.Where(o => o.CreatedAt >= weekStart).SumAsync(o => o.TotalAmount, ct),
            completedSalesLast30DaysJod = await completed.Where(o => o.CreatedAt >= monthStart).SumAsync(o => o.TotalAmount, ct),
            averageCompletedOrderJod = Math.Round(await completed.AverageAsync(o => (decimal?)o.TotalAmount, ct) ?? 0, 2),
            completedSalesByCategoryBestFirst = (await completed.GroupBy(o => o.Listing.Category.CategoryName).Select(g => new { category = g.Key, completedOrders = g.Count(), salesJod = g.Sum(o => o.TotalAmount) }).ToListAsync(ct)).OrderByDescending(x => x.salesJod),
            publishedListingsByCategory = await db.Listings.Where(l => l.Status == "approved" || l.Status == "active" || l.Status == "published").GroupBy(l => l.Category.CategoryName).Select(g => new { category = g.Key, count = g.Count() }).ToListAsync(ct),
            averageSatisfactionOutOf5 = Math.Round(await db.Reviews.AverageAsync(r => (double?)r.SatisfactionRating, ct) ?? 0, 1),
            notRecordedAnywhere = "visitors and page views; no page of the site shows them",
            siteCommissionTotalJod = await completed.SumAsync(o => o.CommissionAmount, ct),
            listingsByStatus = await db.Listings.GroupBy(l => l.Status).Select(g => new { status = g.Key, count = g.Count() }).ToListAsync(ct),
            listingsWaitingForReview = await db.Listings.CountAsync(l => l.Status == "pending", ct),
            liveAuctions = await db.Auctions.CountAsync(a => (a.Status == "active" || a.Status == "live") && a.StartsAt <= now && a.EndsAt > now, ct),
            newContactMessages = await db.Feedback.CountAsync(f => f.Status == "New", ct),
            activeCouriers = await db.CourierProfiles.CountAsync(c => c.IsActive, ct),
        };
    }

    // The courier's own tasks by area. Phones, streets and pickup codes stay on the delivery page.
    private async Task<object> CourierWorkAsync(int userId, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var mine = db.Deliveries.AsNoTracking().Where(d => d.CourierId == userId);
        var open = await mine.Where(d => d.Status != "Completed" && d.Status != "Cancelled" && d.Order.Status != "Completed" && d.Order.Status != "Cancelled")
            .OrderBy(d => d.AssignedAt).Take(10)
            .Select(d => new { d.Order.OrderNumber, title = d.Order.Listing.Title, d.Status,
                pickupArea = d.PickupDetails == null ? null : d.PickupDetails.City + ", " + d.PickupDetails.Governorate, deliveryArea = d.City + ", " + d.Governorate,
                cashToCollectJod = d.Order.Payment != null && d.Order.Payment.PaymentMethod == "Cash on Delivery" && d.CashCollectedAt == null ? (decimal?)d.Order.TotalAmount : null }).ToListAsync(ct);
        var offers = (await db.DeliveryAssignmentOffers.AsNoTracking().Where(o => o.CourierId == userId && o.Status == "Pending" && o.ExpiresAt > now)
            .OrderBy(o => o.ExpiresAt).Take(5).Select(o => new { title = o.Delivery.Order.Listing.Title,
                pickupArea = o.Delivery.PickupDetails == null ? null : o.Delivery.PickupDetails.City + ", " + o.Delivery.PickupDetails.Governorate, deliveryArea = o.Delivery.City + ", " + o.Delivery.Governorate, o.ExpiresAt }).ToListAsync(ct))
            .Select(o => new { o.title, o.pickupArea, o.deliveryArea, answerBefore = JordanText(o.ExpiresAt) });
        return new
        {
            availability = await db.CourierProfiles.Where(c => c.UserId == userId).Select(c => c.Availability).FirstOrDefaultAsync(ct),
            openDeliveries = open, newOffers = offers,
            completedDeliveries = await mine.CountAsync(d => d.Status == "Completed" || d.Order.Status == "Completed", ct),
        };
    }
}
