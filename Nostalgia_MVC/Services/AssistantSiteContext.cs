using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;

namespace Nostalgia_MVC.Services;

// Read-only, bounded projections. Identity always comes from the authenticated API.
public sealed class AssistantSiteContext(ApplicationDbContext db, IConfiguration configuration)
{
    private static readonly HashSet<string> StopWords = new(StringComparer.OrdinalIgnoreCase)
    {
        "what", "which", "where", "when", "have", "does", "this", "that", "with", "from", "your", "about", "there", "show", "find", "can", "the", "for", "how", "buy", "sell", "please", "price", "items", "item", "listing", "listings", "order", "orders", "auction", "auctions", "my", "في", "من", "على", "كيف", "شو", "عندي", "طلب", "طلباتي", "بدي", "عندكم", "كم", "الموقع", "المزاد", "مزاد", "الطلبات"
    };
    private static readonly (string Arabic, string[] English)[] Categories =
    [
        ("اثاث", ["furniture"]), ("أثاث", ["furniture"]), ("الكترونيات", ["electronics"]), ("إلكترونيات", ["electronics"]),
        ("كتب", ["books"]), ("ملابس", ["clothes", "fashion"]), ("أنتيكات", ["antiques"]), ("انتيكات", ["antiques"]),
        ("اكسسوارات", ["accessories"]), ("حقائب", ["bags"]), ("ألعاب", ["games"]), ("تحف", ["antiques", "collectibles"])
    ];

    public async Task<string> GetAsync(int userId, string question, CancellationToken ct)
    {
        var q = question.ToLowerInvariant();
        bool Has(params string[] terms) => terms.Any(t => q.Contains(t, StringComparison.OrdinalIgnoreCase));
        var terms = Regex.Matches(q, @"[\p{L}\p{N}]{3,}").Select(m => m.Value)
            .Where(t => !StopWords.Contains(t)).Take(6).ToList();
        foreach (var category in Categories.Where(c => q.Contains(c.Arabic))) terms.AddRange(category.English);
        var catalog = new Dictionary<int, object>();
        foreach (var term in terms.Distinct().Take(8))
        {
            var rows = await db.Listings.AsNoTracking()
                .Where(l => (l.Status == "approved" || l.Status == "active" || l.Status == "published")
                    && !db.Orders.Any(o => o.ListingId == l.ListingId && o.Status != "Cancelled")
                    && (l.Title.Contains(term) || l.Category.CategoryName.Contains(term) || l.Category.CategoryKey.Contains(term)))
                .OrderByDescending(l => l.CreatedAt).Take(8)
                .Select(l => new { id = l.ListingId, l.Title, category = l.Category.CategoryName, l.Price, l.CurrencyCode, l.ItemCondition, l.ListingType }).ToListAsync(ct);
            foreach (var row in rows) catalog.TryAdd(row.id, row);
            if (catalog.Count >= 12) break;
        }
        var categories = await db.Categories.AsNoTracking().Where(c => c.IsActive)
            .OrderBy(c => c.CategoryName).Select(c => c.CategoryName).ToListAsync(ct);
        var orderNumber = Regex.Match(question, @"\bNOS-\d{8}-[a-zA-Z0-9]+\b", RegexOptions.IgnoreCase).Value;
        var orders = Has("order", "طلب", "شحن", "delivery", "deliver", "توصيل", "track", "تتبع", "payment", "دفع", "paid", "كاش") || orderNumber.Length > 0
            ? await db.Orders.AsNoTracking().Where(o => o.BuyerId == userId || o.SellerId == userId || (o.Delivery != null && o.Delivery.CourierId == userId))
                .Where(o => orderNumber == "" || o.OrderNumber == orderNumber)
                .OrderByDescending(o => o.CreatedAt).Take(10)
                .Select(o => new { o.OrderNumber, title = o.Listing.Title, o.Status, o.TotalAmount, o.CurrencyCode, o.DeliveryFee,
                    role = o.BuyerId == userId ? "buyer" : o.SellerId == userId ? "seller" : "courier",
                    paymentStatus = o.Payment == null ? null : o.Payment.PaymentMethod == "Cash on Delivery" && o.Delivery != null && o.Delivery.CashCollectedAt != null ? "Paid" : o.Payment.PaymentStatus,
                    paymentMethod = o.Payment == null ? null : o.Payment.PaymentMethod,
                    deliveryStatus = o.Delivery == null ? null : o.Delivery.Status, o.CreatedAt }).ToListAsync(ct)
            : null;
        var listings = Has("my listing", "my item", "my sell", "إعلاناتي", "اعلاناتي", "قطعي", "معروضي", "بضاعتي")
            ? await db.Listings.AsNoTracking().Where(l => l.SellerId == userId).OrderByDescending(l => l.CreatedAt).Take(10)
                .Select(l => new { id = l.ListingId, l.Title, l.Status, l.Price }).ToListAsync(ct) : null;
        var auctions = Has("auction", "bid", "مزاد", "مزاود", "زايد")
            ? await db.Auctions.AsNoTracking().Where(a => ((a.Status == "active" || a.Status == "live") && a.EndsAt > DateTime.UtcNow) || a.WinnerUserId == userId || a.Listing.SellerId == userId || a.Bids.Any(b => b.BidderId == userId))
                .OrderBy(a => a.EndsAt).Take(10).Select(a => new { title = a.Listing.Title, a.Status, a.CurrentBid, a.EndsAt,
                    myWinning = a.WinnerUserId == userId, myBid = a.Bids.Where(b => b.BidderId == userId).Select(b => (decimal?)b.BidAmount).Max() }).ToListAsync(ct) : null;
        var favorites = Has("favorite", "saved", "wishlist", "مفضلة", "المفضلة", "حفظتها", "المحفوظة")
            ? await db.Favorites.AsNoTracking().Where(f => f.UserId == userId).OrderByDescending(f => f.CreatedAt).Take(15)
                .Select(f => new { id = f.ListingId, title = f.Listing.Title, f.Listing.Price, f.Listing.Status }).ToListAsync(ct) : null;
        var settings = Has("notification", "setting", "email alert", "إشعار", "اشعار", "إعدادات", "اعدادات")
            ? await db.UserSettings.AsNoTracking().Where(s => s.UserId == userId)
                .Select(s => new { s.OrderUpdates, s.ListingUpdates, s.AuctionUpdates, s.NewsUpdates }).FirstOrDefaultAsync(ct) : null;
        return JsonSerializer.Serialize(new { categories, matchingPublicListings = catalog.Values.Take(12), ownOrders = orders, ownListings = listings, relevantAuctions = auctions, ownFavorites = favorites, ownNotificationSettings = settings,
            deliveryFeeRangeJod = new { minimum = configuration.GetValue<decimal?>("Checkout:MinimumDeliveryFeeJod") ?? 2m, maximum = configuration.GetValue<decimal?>("Checkout:MaximumDeliveryFeeJod") ?? 5m },
            minimumBidIncrementJod = AuctionLifecycleService.MinimumIncrement });
    }
}
