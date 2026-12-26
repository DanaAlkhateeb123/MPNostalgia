using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;

namespace Nostalgia_MVC.Services;

public enum ReportValue { Text, Number, Money, Date }
public sealed record ReportColumn(string Key, string English, string Arabic, ReportValue Kind = ReportValue.Text, bool Chosen = true) { public string Name(bool arabic) => arabic ? Arabic : English; }
public sealed record ReportTable(string Title, string Period, string Filters, (string Label, object Value, ReportValue Kind)[] Totals, ReportColumn[] Columns, object?[][] Rows, int Found, bool Arabic);

/// <summary>Builds the report an administrator asks for: the subject, the dates, the status, the category and the columns are all their choice.</summary>
public sealed class AdminReportService(ApplicationDbContext db)
{
    /// <summary>A longer report would be slow to draw; the file then says how many rows were left out.</summary>
    public const int MostRows = 5000;

    public sealed record Request(string? Type, string? Range, DateOnly? From, DateOnly? To, string? Status, string? Category, string? Columns, string? Language);
    private sealed record Choice(string Key, string English, string Arabic);
    private sealed record Subject(string English, string Arabic, string DateMeaning, string ArabicDateMeaning, bool HasCategory, Choice[] Statuses, ReportColumn[] Columns);

    private static readonly Choice[] OrderStatuses =
    [
        new("Awaiting Payment", "Awaiting Payment", "بانتظار الدفع"), new("Order Confirmed", "Order Confirmed", "تم تأكيد الطلب"), new("Preparing", "Preparing", "قيد التجهيز"), new("Courier Assigned", "Courier Assigned", "تم تعيين مندوب"),
        new("Pickup In Progress", "Pickup In Progress", "جارٍ الاستلام من البائع"), new("Picked Up", "Picked Up", "تم الاستلام من البائع"), new("Out for Delivery", "Out for Delivery", "في الطريق"), new("Delivered Awaiting Buyer", "Delivered Awaiting Buyer", "بانتظار تأكيد المشتري"),
        new("Delivered", "Delivered", "تم التوصيل"), new("Completed", "Completed", "مكتمل"), new("Disputed", "Disputed", "عليه اعتراض"), new("Cancelled", "Cancelled", "ملغى")
    ];
    private static readonly ReportColumn[] OrderColumns =
    [
        new("number", "Order", "رقم الطلب"), new("date", "Date", "التاريخ", ReportValue.Date), new("item", "Item", "القطعة"), new("category", "Category", "الفئة"), new("buyer", "Buyer", "المشتري"), new("seller", "Seller", "البائع"),
        new("city", "City", "المدينة", Chosen: false), new("status", "Status", "الحالة"), new("payment", "Payment method", "طريقة الدفع", Chosen: false), new("itemPrice", "Item price", "سعر القطعة", ReportValue.Money, false), new("discount", "Discount", "الخصم", ReportValue.Money, false),
        new("delivery", "Delivery fee", "رسوم التوصيل", ReportValue.Money, false), new("total", "Total", "المجموع", ReportValue.Money), new("commission", "Commission", "العمولة", ReportValue.Money), new("sellerAmount", "Seller receives", "صافي البائع", ReportValue.Money, false)
    ];
    private static readonly Dictionary<string, Subject> Subjects = new()
    {
        ["sales"] = new("Sales", "المبيعات", "Completed orders, by order date", "الطلبات المكتملة، حسب تاريخ الطلب", true, [], [.. OrderColumns.Where(c => c.Key != "status")]),
        ["orders"] = new("Orders", "الطلبات", "By order date", "حسب تاريخ الطلب", true, OrderStatuses, OrderColumns),
        ["listings"] = new("Listings", "القطع", "By the date they were added", "حسب تاريخ الإضافة", true,
            [new("published", "Published", "منشورة"), new("sold", "Sold", "مباعة"), new("pending", "Pending", "بانتظار المراجعة"), new("blocked", "Returned", "مُعادة للبائع"), new("rejected", "Rejected", "مرفوضة")],
            [new("title", "Item", "القطعة"), new("category", "Category", "الفئة"), new("seller", "Seller", "البائع"), new("price", "Price", "السعر", ReportValue.Money), new("type", "Sale type", "نوع البيع"), new("condition", "Condition", "حالة القطعة", Chosen: false),
             new("location", "Location", "الموقع", Chosen: false), new("status", "Status", "الحالة"), new("views", "Views", "المشاهدات", ReportValue.Number), new("saves", "Saves", "مرات الحفظ", ReportValue.Number), new("date", "Added", "تاريخ الإضافة", ReportValue.Date)]),
        ["members"] = new("Members", "المستخدمون", "By the date they joined", "حسب تاريخ الانضمام", false,
            [new("active", "Active", "نشط"), new("suspended", "Suspended", "موقوف")],
            [new("name", "Name", "الاسم"), new("email", "Email", "الإيميل", Chosen: false), new("city", "City", "المدينة"), new("role", "Role", "الدور"), new("status", "Status", "الحالة"), new("verified", "Verified", "موثّق"),
             new("listings", "Listings", "القطع", ReportValue.Number), new("bought", "Completed purchases", "مشتريات مكتملة", ReportValue.Number), new("sold", "Completed sales", "مبيعات مكتملة", ReportValue.Number), new("date", "Joined", "تاريخ الانضمام", ReportValue.Date)]),
        ["auctions"] = new("Auctions", "المزادات", "By the date they started", "حسب تاريخ البداية", true,
            [new("live", "Live", "جارٍ"), new("ended", "Ended", "منتهٍ"), new("paused", "Paused", "متوقف"), new("pending_approval", "Pending", "بانتظار المراجعة"), new("cancelled", "Cancelled", "ملغى")],
            [new("title", "Item", "القطعة"), new("category", "Category", "الفئة"), new("seller", "Seller", "البائع"), new("start", "Starting price", "سعر البداية", ReportValue.Money), new("current", "Highest bid", "أعلى مزايدة", ReportValue.Money),
             new("bids", "Bids", "عدد المزايدات", ReportValue.Number), new("winner", "Winner", "الفائز"), new("status", "Status", "الحالة"), new("starts", "Started", "البداية", ReportValue.Date), new("ends", "Ends", "النهاية", ReportValue.Date)])
    };

    /// <summary>Everything the page needs to draw the choices.</summary>
    public async Task<object> OptionsAsync(CancellationToken cancellationToken) => new
    {
        types = Subjects.Select(s => new { key = s.Key, name = s.Value.English, arabic = s.Value.Arabic, dates = s.Value.DateMeaning, arabicDates = s.Value.ArabicDateMeaning, hasCategory = s.Value.HasCategory, statuses = s.Value.Statuses.Select(x => new { key = x.Key, name = x.English, arabic = x.Arabic }), columns = s.Value.Columns.Select(c => new { key = c.Key, name = c.English, arabic = c.Arabic, chosen = c.Chosen }) }),
        categories = (await db.Categories.AsNoTracking().Where(c => c.IsActive).OrderBy(c => c.CategoryId).Select(c => new { c.CategoryKey, c.CategoryName }).ToListAsync(cancellationToken)).Select(c => new { key = c.CategoryKey, name = c.CategoryName, arabic = InvoicePdf.Categories.GetValueOrDefault(c.CategoryKey, c.CategoryName) })
    };

    public async Task<(ReportTable? Table, string? Error)> BuildAsync(Request request, CancellationToken cancellationToken)
    {
        if (request.Type is null || !Subjects.TryGetValue(request.Type, out var subject)) return (null, "Choose a report.");
        var arabic = request.Language == "ar"; string T(string english, string translated) => arabic ? translated : english;
        var today = DateOnly.FromDateTime(JordanTime.Now);
        DateOnly? from = null, to = null;
        switch (request.Range)
        {
            case "7d": from = today.AddDays(-6); break;
            case "30d" or null: from = today.AddDays(-29); break;
            case "90d": from = today.AddDays(-89); break;
            case "12m": from = new DateOnly(today.Year, today.Month, 1).AddMonths(-11); break;
            case "all": break;
            case "custom":
                if (request.From is null || request.To is null) return (null, "Choose the first and the last day.");
                if (request.From > request.To) return (null, "The first day must be before the last day.");
                if (request.From.Value.Year < 2000 || request.To.Value.Year > 2100) return (null, "Choose the first and the last day.");
                (from, to) = (request.From, request.To); break;
            default: return (null, "Choose a period.");
        }
        // The other periods run up to today, the same as the charts on the page.
        if (request.Range is not ("all" or "custom")) to = today;
        var start = from is null ? DateTime.UnixEpoch : JordanTime.ToUtc(from.Value.ToDateTime(TimeOnly.MinValue));
        var end = to is null ? DateTime.MaxValue : JordanTime.ToUtc(to.Value.AddDays(1).ToDateTime(TimeOnly.MinValue));

        var status = string.IsNullOrWhiteSpace(request.Status) || request.Status == "all" ? null : subject.Statuses.FirstOrDefault(s => s.Key == request.Status);
        if (status is null && !(string.IsNullOrWhiteSpace(request.Status) || request.Status == "all")) return (null, "Choose a status from the list.");
        var category = !subject.HasCategory || string.IsNullOrWhiteSpace(request.Category) || request.Category == "all" ? null : request.Category;
        var categoryName = category is null ? null : await db.Categories.Where(c => c.CategoryKey == category).Select(c => c.CategoryName).SingleOrDefaultAsync(cancellationToken);
        if (category is not null && categoryName is null) return (null, "Choose a category from the list.");
        var picked = (request.Columns ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToHashSet();
        var columns = subject.Columns.Where(c => picked.Count == 0 ? c.Chosen : picked.Contains(c.Key)).ToArray();
        if (columns.Length == 0) return (null, "Choose at least one column.");

        string Word(Choice[] words, string key) => words.FirstOrDefault(w => w.Key == key) is { } word ? T(word.English, word.Arabic) : key;
        string Category(string key, string name) => arabic ? InvoicePdf.Categories.GetValueOrDefault(key, name) : name;
        List<Dictionary<string, object?>> rows; (string, object, ReportValue)[] totals;

        if (request.Type is "sales" or "orders")
        {
            var only = request.Type == "sales" ? "Completed" : status?.Key;
            var found = await db.Orders.AsNoTracking().Where(o => o.CreatedAt >= start && o.CreatedAt < end && (only == null || o.Status == only) && (category == null || o.Listing.Category.CategoryKey == category)).OrderByDescending(o => o.CreatedAt)
                .Select(o => new { o.OrderNumber, o.CreatedAt, o.Listing.Title, o.Listing.Category.CategoryKey, o.Listing.Category.CategoryName, Buyer = o.Buyer.FirstName + " " + o.Buyer.LastName, Seller = o.Seller.FirstName + " " + o.Seller.LastName, City = o.Delivery == null ? null : o.Delivery.City, o.Status,
                    Method = o.Payment == null ? null : o.Payment.PaymentMethod, o.ItemPrice, o.DiscountAmount, o.DeliveryFee, o.TotalAmount, o.CommissionAmount, o.SellerAmount }).ToListAsync(cancellationToken);
            rows = [.. found.Select(o => new Dictionary<string, object?>
            {
                ["number"] = o.OrderNumber, ["date"] = JordanTime.ToJordan(o.CreatedAt), ["item"] = o.Title, ["category"] = Category(o.CategoryKey, o.CategoryName), ["buyer"] = o.Buyer, ["seller"] = o.Seller, ["city"] = o.City, ["status"] = Word(OrderStatuses, o.Status),
                ["payment"] = o.Method switch { "Cash on Delivery" => T("Cash on delivery", "نقدًا عند الاستلام"), "JoPACC Demo" or PaymentService.CliQ => T("CliQ (demo)", "كليك (تجريبي)"), _ => o.Method },
                ["itemPrice"] = o.ItemPrice, ["discount"] = o.DiscountAmount, ["delivery"] = o.DeliveryFee, ["total"] = o.TotalAmount, ["commission"] = o.CommissionAmount, ["sellerAmount"] = o.SellerAmount
            })];
            var done = found.Where(o => o.Status == "Completed").ToList();
            totals = request.Type == "sales"
                ? [(T("Completed orders", "طلبات مكتملة"), done.Count, ReportValue.Number), (T("Gross sales", "إجمالي المبيعات"), done.Sum(o => o.TotalAmount), ReportValue.Money), (T("Nostalgia commission", "عمولة نوستالجيا"), done.Sum(o => o.CommissionAmount), ReportValue.Money), (T("Sellers receive", "صافي البائعين"), done.Sum(o => o.SellerAmount), ReportValue.Money)]
                : [(T("Orders", "الطلبات"), found.Count, ReportValue.Number), (T("Completed", "مكتملة"), done.Count, ReportValue.Number), (T("Cancelled", "ملغاة"), found.Count(o => o.Status == "Cancelled"), ReportValue.Number), (T("Completed sales", "مبيعات مكتملة"), done.Sum(o => o.TotalAmount), ReportValue.Money)];
        }
        else if (request.Type == "listings")
        {
            var found = (await db.Listings.AsNoTracking().Where(l => l.CreatedAt >= start && l.CreatedAt < end && (category == null || l.Category.CategoryKey == category)).OrderByDescending(l => l.CreatedAt)
                .Select(l => new { l.Title, l.Category.CategoryKey, l.Category.CategoryName, Seller = l.Seller.FirstName + " " + l.Seller.LastName, l.Price, IsAuction = l.Auction != null || l.ListingType.ToLower().Contains("auction"), l.ItemCondition, l.ItemLocation, l.Status, Ordered = db.Orders.Any(o => o.ListingId == l.ListingId && o.Status != "Cancelled"), Views = l.Views.Count(), Saves = l.Favorites.Count(), l.CreatedAt }).ToListAsync(cancellationToken))
                .Select(l => (Row: l, State: l.Ordered || l.Status == "sold" ? "sold" : l.Status is "approved" or "active" ? "published" : l.Status)).Where(l => status is null || l.State == status.Key).ToList();
            rows = [.. found.Select(l => new Dictionary<string, object?>
            {
                ["title"] = l.Row.Title, ["category"] = Category(l.Row.CategoryKey, l.Row.CategoryName), ["seller"] = l.Row.Seller, ["price"] = l.Row.Price, ["type"] = l.Row.IsAuction ? T("Auction", "مزاد") : T("Fixed price", "سعر ثابت"),
                ["condition"] = InvoicePdf.Condition(l.Row.ItemCondition, arabic), ["location"] = l.Row.ItemLocation, ["status"] = Word(subject.Statuses, l.State), ["views"] = l.Row.Views, ["saves"] = l.Row.Saves, ["date"] = JordanTime.ToJordan(l.Row.CreatedAt)
            })];
            totals = [(T("Listings", "القطع"), found.Count, ReportValue.Number), (T("Published", "منشورة"), found.Count(l => l.State == "published"), ReportValue.Number), (T("Sold", "مباعة"), found.Count(l => l.State == "sold"), ReportValue.Number), (T("Views", "المشاهدات"), found.Sum(l => l.Row.Views), ReportValue.Number)];
        }
        else if (request.Type == "members")
        {
            var now = DateTimeOffset.UtcNow;
            var found = await db.Users.AsNoTracking().Where(u => u.CreatedAt >= start && u.CreatedAt < end && (status == null || (u.LockoutEnd > now.AddDays(1)) == (status.Key == "suspended"))).OrderByDescending(u => u.CreatedAt)
                .Select(u => new { Name = u.FirstName + " " + u.LastName, u.Email, u.City, Suspended = u.LockoutEnd > now.AddDays(1), Role = db.UserRoles.Where(r => r.UserId == u.Id).Join(db.Roles, r => r.RoleId, r => r.Id, (_, r) => r.Name).OrderBy(n => n).FirstOrDefault(),
                    Verified = db.UserClaims.Any(c => c.UserId == u.Id && c.ClaimType == MemberVerification.ClaimType), Listings = db.Listings.Count(l => l.SellerId == u.Id), Bought = db.Orders.Count(o => o.BuyerId == u.Id && o.Status == "Completed"), Sold = db.Orders.Count(o => o.SellerId == u.Id && o.Status == "Completed"), u.CreatedAt }).ToListAsync(cancellationToken);
            rows = [.. found.Select(u => new Dictionary<string, object?>
            {
                ["name"] = u.Name, ["email"] = u.Email, ["city"] = u.City, ["role"] = u.Role switch { "ADMIN" => T("Administrator", "أدمن"), "COURIER" => T("Courier", "مندوب"), _ => T("Member", "مستخدم") }, ["status"] = u.Suspended ? T("Suspended", "موقوف") : T("Active", "نشط"),
                ["verified"] = u.Verified ? T("Yes", "نعم") : T("No", "لا"), ["listings"] = u.Listings, ["bought"] = u.Bought, ["sold"] = u.Sold, ["date"] = JordanTime.ToJordan(u.CreatedAt)
            })];
            totals = [(T("Members", "المستخدمون"), found.Count, ReportValue.Number), (T("Active", "نشطون"), found.Count(u => !u.Suspended), ReportValue.Number), (T("Suspended", "موقوفون"), found.Count(u => u.Suspended), ReportValue.Number), (T("Verified", "موثّقون"), found.Count(u => u.Verified), ReportValue.Number)];
        }
        else
        {
            var found = (await db.Auctions.AsNoTracking().Where(a => a.StartsAt >= start && a.StartsAt < end && (category == null || a.Listing.Category.CategoryKey == category)).OrderByDescending(a => a.StartsAt)
                .Select(a => new { a.Listing.Title, a.Listing.Category.CategoryKey, a.Listing.Category.CategoryName, Seller = a.Listing.Seller.FirstName + " " + a.Listing.Seller.LastName, a.StartingPrice, Highest = a.Bids.Max(b => (decimal?)b.BidAmount), Bids = a.Bids.Count(), Winner = a.Winner == null ? null : a.Winner.FirstName + " " + a.Winner.LastName, a.Status, a.StartsAt, a.EndsAt }).ToListAsync(cancellationToken))
                .Select(a => (Row: a, State: a.Status is "active" ? "live" : a.Status)).Where(a => status is null || a.State == status.Key).ToList();
            rows = [.. found.Select(a => new Dictionary<string, object?>
            {
                ["title"] = a.Row.Title, ["category"] = Category(a.Row.CategoryKey, a.Row.CategoryName), ["seller"] = a.Row.Seller, ["start"] = a.Row.StartingPrice, ["current"] = a.Row.Highest, ["bids"] = a.Row.Bids, ["winner"] = a.Row.Winner, ["status"] = Word(subject.Statuses, a.State),
                ["starts"] = JordanTime.ToJordan(a.Row.StartsAt), ["ends"] = JordanTime.ToJordan(a.Row.EndsAt)
            })];
            totals = [(T("Auctions", "المزادات"), found.Count, ReportValue.Number), (T("Live", "جارية"), found.Count(a => a.State == "live"), ReportValue.Number), (T("With bids", "عليها مزايدات"), found.Count(a => a.Row.Bids > 0), ReportValue.Number), (T("Highest bid", "أعلى مزايدة"), found.Max(a => a.Row.Highest) ?? 0m, ReportValue.Money)];
        }

        string Day(DateOnly day) => day.ToString("d MMMM yyyy", CultureInfo.GetCultureInfo(arabic ? "ar-JO" : "en-GB"));
        var period = from is null ? T("All dates", "كل التواريخ") : from == to ? Day(from.Value) : $"{Day(from.Value)} – {Day(to!.Value)}";
        var filters = string.Join("  ·  ", new[] { T(subject.DateMeaning, subject.ArabicDateMeaning), status is null ? null : T("Status: ", "الحالة: ") + T(status.English, status.Arabic), categoryName is null ? null : T("Category: ", "الفئة: ") + Category(category!, categoryName) }.Where(x => x is not null));
        return (new ReportTable(T(subject.English + " report", "تقرير " + subject.Arabic), period, filters, totals, columns, [.. rows.Take(MostRows).Select(row => columns.Select(c => row[c.Key]).ToArray())], rows.Count, arabic), null);
    }
}
