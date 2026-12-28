using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;

namespace Nostalgia_MVC.Services;

/// <summary>
/// Answers "where is my order?", "open my purchases" and "where is the invoice?" from the database, with a link to the right page.
/// No AI model is involved, so the status is exact and the answer is immediate. Anything else returns null and goes on to the chat model.
/// It only ever reads the signed-in member's own orders.
/// </summary>
public sealed class AssistantOrdersService(ApplicationDbContext db)
{
    public sealed record OrderCard(int Id, string Title, string? ImageUrl, string Status, string Url);
    public sealed record PageLink(string Label, string Url);
    public sealed record Answer(string Reply, OrderCard[] Orders, PageLink[] Links, string? OpenUrl);

    private sealed record Page(string Role, string English, string Arabic, string Url, Regex Asked);
    private sealed record Row(int Id, string Number, string Title, string? Image, string Status, bool Selling);

    private static Regex Words(string pattern) => new(pattern, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.Compiled);

    // Every Arabic pattern below is matched after Plain(), which writes أ إ آ as ا, ة as ه and ى as ي.
    private static readonly Regex Open = Words(@"\b(open|take\s+me|bring\s+me|go\s+to)\b|افتح|وديني|ودني|توديني|تودني|يوديني|خذني|خدني|تاخذني|انقلني|حولني");
    private static readonly Regex Show = Words(@"\b(show\s+me|where\s+(is|are|can|do)|find)\b|ورجيني|فرجيني|اعرضلي|وين|اين");
    private static readonly Regex Order = Words(@"طلبي|طلباتي|(?<!\p{L})طلب(?!\p{L})|الطلب(?!ات)|اوردر|اشتريت|شريت|مشترياتي|غرضي|اغراضي|\b(my|the|this)\s+(orders?|package|parcel|purchases?|stuff|delivery)\b|\bi\s+(bought|ordered|purchased)\b|\border\s+status\b|\b(talabi|talabaty|talabati)\b");
    private static readonly Regex Sale = Words(@"مبيعاتي|(?<!\p{L})(بعت|بعته|بعتها|بعتهم)(?!\p{L})|\bi\s+sold\b|\bmy\s+sales?\b");
    private static readonly Regex Status = Words(@"وين|اين|حاله|وضع|صار|وصل|يصل|متي|ايمت|تتبع|اتبع|تاخر|\b(where|status|track\w*|arriv\w*|when|happen\w*|update|late|wen|ween)\b");
    // These need an explanation rather than a status, so the chat model answers them from the help guide.
    private static readonly Regex Explain = Words(@"الغ|كنسل|استرجاع|استرد|ارجع|عنوان|رسوم|دفع|ادفع|شكوي|\b(cancel\w*|refund\w*|return\w*|address|fees?|pay|paid|payment|complain\w*|change)\b");
    private static readonly Regex Invoice = Words(@"فاتور|كشف\s+البيع|\b(invoices?|sale\s+statement)\b");
    private static readonly Regex Number = Words(@"\bNOS-\d{8}-[a-z0-9]+\b");

    // More specific names come first: "order history" before "orders".
    private static readonly Page[] Pages =
    [
        new("ADMIN", "Users", "المستخدمين", "/legacy/admin-users/admin-users.html", Words(@"مستخدم|يوزر|اعضاء|\b(users?|members?|accounts)\b")),
        new("ADMIN", "Couriers", "المندوبين", "/legacy/admin-couriers/admin-couriers.html", Words(@"مندوب|موصل|\bcouriers?\b")),
        new("ADMIN", "Deliveries", "التوصيلات", "/legacy/admin-deliveries/admin-deliveries.html", Words(@"توصيل|\bdeliver(y|ies)\b")),
        new("ADMIN", "Payments", "المدفوعات", "/legacy/admin-payments/admin-payments.html", Words(@"مدفوعات|\bpayments?\b")),
        new("ADMIN", "Audit log", "سجل النشاط", "/legacy/admin-audit/admin-audit.html", Words(@"سجل\s+(ال)?(نشاط|تدقيق|عمليات)|\baudit(\s+logs?)?\b")),
        new("ADMIN", "Reports", "التقارير", "/legacy/admin-reports/admin-reports.html", Words(@"تقرير|تقارير|\breports?\b")),
        new("ADMIN", "Listings", "الإعلانات", "/legacy/admin-listings/admin-listings.html", Words(@"اعلان|القطع|\blistings?\b")),
        new("ADMIN", "Auctions", "المزادات", "/legacy/admin-auctions/admin-auctions.html", Words(@"مزاد|\bauctions?\b")),
        new("ADMIN", "Orders", "الطلبات", "/legacy/admin-orders/admin-orders.html", Words(@"طلبات|\borders?\b")),
        new("ADMIN", "Feedback", "التقييمات", "/legacy/admin-feedback/admin-feedback.html", Words(@"الاراء|التقييمات|رسايل|رسائل|\b(feedback|messages)\b")),
        new("ADMIN", "Settings", "الإعدادات", "/legacy/admin-settings/admin-settings.html", Words(@"اعداد|\bsettings?\b")),
        new("ADMIN", "Dashboard", "لوحة التحكم", "/legacy/admin-dashboard/admin-dashboard.html", Words(@"لوحه|داشبورد|\bdashboard\b")),

        new("COURIER", "History", "السجل", "/legacy/courier/history", Words(@"سجل|سابق|\bhistory\b")),
        new("COURIER", "Notifications", "الإشعارات", "/legacy/courier/notifications", Words(@"اشعار|\bnotifications?\b")),
        new("COURIER", "My Deliveries", "توصيلاتي", "/legacy/courier/deliveries", Words(@"توصيل|\bdeliver(y|ies)\b")),
        new("COURIER", "Dashboard", "لوحة التحكم", "/legacy/courier/dashboard", Words(@"لوحه|داشبورد|\bdashboard\b")),

        new("USER", "Order history", "الطلبات السابقة", "/legacy/order-history/order-history.html", Words(@"طلبات\p{L}*\s+(ال)?(سابق|قديم)|سجل\s+\p{L}*طلبات|\b(order\s+history|(past|old|previous)\s+orders)\b")),
        new("USER", "Buying", "مشترياتي", "/legacy/user-buying/user-buying.html", Words(@"مشتريات|طلبي|طلباتي|\b(buying|my\s+(orders?|purchases))\b")),
        new("USER", "Selling", "مبيعاتي", "/legacy/user-selling/user-selling.html", Words(@"مبيعات|\b(selling|my\s+sales)\b")),
        new("USER", "My Listings", "إعلاناتي", "/legacy/user-listings/user-listings.html", Words(@"اعلاناتي|قطعي|معروضاتي|\bmy\s+(listings?|items)\b")),
        new("USER", "Sell an item", "بيع قطعة", "/legacy/selling/selling.html", Words(@"صفحه\s+البيع|(ابيع|بيع|اعرض|اضيف|انزل)\s+\p{L}*(قطع|غرض|اشي|شي)|\bsell\s+(an?|my|something|page)\b|\badd\s+(an?\s+)?(item|listing)\b")),
        new("USER", "Favorites", "المفضلة", "/legacy/saved-favorites/saved-favorites.html", Words(@"مفضل|\b(favou?rites?|wishlist|saved\s+items)\b")),
        new("USER", "Auctions", "المزادات", "/legacy/auctions/auctions.html", Words(@"صفحه\s+المزاد|المزادات|\bauctions(\s+page)?\b")),
        new("USER", "Notifications", "الإشعارات", "/legacy/notifications/notifications.html", Words(@"اشعار|\bnotifications?\b")),
        new("USER", "Settings", "الإعدادات", "/legacy/settings/settings.html", Words(@"اعدادات|\bsettings\b")),
        new("USER", "My Profile", "ملفي الشخصي", "/legacy/profile/profile.html", Words(@"بروفايل|ملفي|حسابي|\bmy\s+(profile|account)\b|\bprofile\s+page\b")),
        new("USER", "Categories", "التصنيفات", "/legacy/categories/categories.html", Words(@"الاقسام|التصنيفات|كاتيجوري|\bcategories\b")),
        new("USER", "Contact Us", "تواصل معنا", "/legacy/contact-us/contact-us.html", Words(@"تواصل|الدعم|\bcontact(\s+us)?\b|\bsupport\b")),
    ];

    /// <summary>The pages of a role under the names the chat model uses for them.</summary>
    internal static IEnumerable<(string Key, string Name)> PagesFor(string role) => Pages.Where(p => p.Role == role).Select(p => (Key(p), p.English));
    // The chat shows "my listings" and "my deliveries" itself, so their pages need a name of their own.
    private static string Key(Page page) => page.English.ToLowerInvariant().Replace(' ', '-') is var key && key.StartsWith("my-") && key != "my-profile" ? key + "-page" : key;
    internal static PageLink LinkTo(string role, string key, bool arabic) => Pages.First(p => p.Role == role && Key(p) == key) is var page && arabic ? new("افتح " + page.Arabic, page.Url) : new("Open " + page.English, page.Url);
    internal static string? NameOf(string role, string key, bool arabic) => Pages.FirstOrDefault(p => p.Role == role && Key(p) == key) is { } page ? arabic ? page.Arabic : page.English : null;
    internal static bool AsksToOpen(string text) => Open.IsMatch(text);

    // What people call things in everyday Arabic, beside the words the photo helper already knows.
    internal static readonly (string English, string Arabic)[] Everyday =
    [
        ("bag", "شنط"), ("handbag", "شنط"), ("handbag", "حقيب"), ("sofa", "كنب"), ("table", "طاول"), ("bicycle", "دراج"), ("bicycle", "بسكليت"), ("bike", "بسكليت"), ("shirt", "قميص"), ("jacket", "جاكيت"), ("dress", "فستان"),
        ("shoe", "كندر"), ("shoe", "بوط"), ("clock", "ساع"), ("watch", "ساع"), ("vase", "مزهري"), ("quilt", "لحاف"), ("candlestick", "شمع"), ("book", "كتب"), ("literature", "كتب"), ("mirror", "مراي"), ("earring", "حلق")
    ];
    private static readonly HashSet<string> Common = ["vintage", "classic", "antique", "retro", "with", "pair", "from", "order", "item", "small", "large", "black", "white", "brown", "green", "blue", "cream"];

    public async Task<Answer?> TryAnswerAsync(int userId, string role, string question, CancellationToken ct)
    {
        question = question.Trim();
        if (question.Length > 200) return null;
        var arabic = AssistantSiteContext.IsArabic(question);
        var text = Plain(question);
        var open = Open.IsMatch(text);
        if (role == AdminBootstrapper.UserRole && !Explain.IsMatch(text) && await OrdersAsync(userId, text, arabic, open, ct) is { } orders) return orders;

        if (!open && !(Show.IsMatch(text) && !Explain.IsMatch(text))) return null;
        var page = Pages.FirstOrDefault(p => p.Role == role && p.Asked.IsMatch(text));
        if (page is null) return null;
        var name = arabic ? page.Arabic : page.English;
        return new Answer(open ? arabic ? $"حاضر، أفتح لك صفحة {name}." : $"Sure, opening {name}." : arabic ? $"تجد ذلك في صفحة {name}." : $"You will find that on the {name} page.",
            [], [new PageLink(arabic ? "افتح " + name : "Open " + name, page.Url)], open ? page.Url : null);
    }

    private async Task<Answer?> OrdersAsync(int userId, string text, bool arabic, bool open, CancellationToken ct)
    {
        var number = Number.Match(text).Value;
        var invoice = Invoice.IsMatch(text);
        var selling = Sale.IsMatch(text);
        var asksStatus = Status.IsMatch(text);
        if (number == "" && !invoice && !asksStatus && !open) return null;

        var rows = await db.Orders.AsNoTracking().Where(o => o.BuyerId == userId || o.SellerId == userId).OrderByDescending(o => o.CreatedAt).Take(60)
            .Select(o => new Row(o.OrderId, o.OrderNumber, o.Listing.Title, null, o.Status, o.SellerId == userId)).ToListAsync(ct);
        Row[] found;
        if (number != "")
        {
            found = rows.Where(o => o.Number.Equals(number, StringComparison.OrdinalIgnoreCase)).ToArray();
            if (found.Length == 0) return new Answer(arabic ? "لم أجد طلبًا بهذا الرقم في حسابك. تأكد من الرقم أو راجع صفحة مشترياتي." : "I couldn't find an order with that number in your account. Check the number, or look on the Buying page.", [], [Buying(arabic)], null);
        }
        else
        {
            var named = rows.Where(o => Names(text, o.Title)).ToArray();
            // "Where is the camera?" is about an order only when a camera was ordered.
            var aboutOrders = Order.IsMatch(text) || selling || invoice;
            if (!aboutOrders && (named.Length == 0 || !asksStatus)) return null;
            // "Open my purchases" means the page, not one order.
            if (open && !asksStatus && !invoice && named.Length == 0 && Regex.IsMatch(text, @"طلباتي|مشترياتي|مبيعاتي|\b(orders|purchases|sales)\b")) return null;
            var side = rows.Where(o => o.Selling == selling).ToArray();
            found = named.Any(o => o.Selling == selling) ? named.Where(o => o.Selling == selling).ToArray() : named.Length > 0 && !Order.IsMatch(text) ? named : side;
            if (invoice)
            {
                // Both sides of a completed order have a document, so without a name every completed order counts.
                var pool = named.Length > 0 ? named : selling ? side : rows.ToArray();
                return InvoiceAnswer(pool, arabic, named.Length > 0);
            }
            if (found.Length == 0) return selling
                ? new Answer(arabic ? "لا توجد مبيعات في حسابك بعد." : "You have no sales yet.", [], [new(arabic ? "افتح إعلاناتي" : "Open My Listings", "/legacy/user-listings/user-listings.html")], null)
                : new Answer(arabic ? "لا توجد طلبات في حسابك بعد. عندما تشتري قطعة، ستجدها هنا وفي صفحة مشترياتي." : "You have no orders yet. When you buy something, you can follow it here and on the Buying page.", [], [new(arabic ? "تصفح القطع" : "Browse items", "/legacy/categories/categories.html")], null);
            // Without a name, what is still on its way matters most; otherwise the latest order.
            if (named.Length == 0)
            {
                var moving = found.Where(o => o.Status is not ("Completed" or "Cancelled")).ToArray();
                found = moving.Length > 0 ? moving : found.OrderBy(o => o.Status == "Cancelled").Take(1).ToArray();
            }
        }
        if (invoice) return InvoiceAnswer(found, arabic, true);

        var shown = await WithPhotosAsync(found.Take(3), ct);
        var cards = shown.Select(o => new OrderCard(o.Id, o.Title, o.Image, Where(o, arabic), Tracking(o.Id))).ToArray();
        var all = shown[0].Selling ? new PageLink(arabic ? "افتح مبيعاتي" : "Open Selling", "/legacy/user-selling/user-selling.html") : Buying(arabic);
        if (cards.Length == 1)
        {
            var order = shown[0];
            return new Answer(Sentence(order, arabic), cards, [new(arabic ? "افتح صفحة الطلب" : "Open this order", Tracking(order.Id))], open ? Tracking(order.Id) : null);
        }
        var reply = found.Length > cards.Length
            ? arabic ? $"عدد الطلبات: {found.Length}. هذه أحدث {cards.Length}، اضغط على أي طلب لفتح صفحته:" : $"There are {found.Length} orders. These are the latest {cards.Length}; select one to open it:"
            : arabic ? "هذه الطلبات، اضغط على أي طلب لفتح صفحته:" : "Here are the orders; select one to open it:";
        return new Answer(reply, cards, [all], null);
    }

    private static Answer InvoiceAnswer(Row[] orders, bool arabic, bool named)
    {
        var ready = orders.Where(o => o.Status == "Completed").Take(3).ToArray();
        var history = new PageLink(arabic ? "افتح الطلبات السابقة" : "Open Order history", "/legacy/order-history/order-history.html");
        if (ready.Length == 0) return new Answer(named && orders.Length > 0
            ? arabic ? $"الفاتورة تجهز عندما يكتمل الطلب. حالة \"{orders[0].Title}\" الآن: {Where(orders[0], true)}." : $"The invoice is ready once the order is completed. \"{orders[0].Title}\" is now: {Where(orders[0], false)}."
            : arabic ? "لا توجد طلبات مكتملة بعد. الفاتورة تجهز عندما يكتمل الطلب." : "You have no completed orders yet. An invoice is ready once the order is completed.",
            [], [named && orders.Length > 0 ? new(arabic ? "افتح صفحة الطلب" : "Open this order", Tracking(orders[0].Id)) : history], null);
        return new Answer(arabic ? "تفضل، اضغط لفتح الملف (PDF):" : "Here you are. Select one to open the PDF:", [],
            [.. ready.Select(o => new PageLink((o.Selling ? arabic ? "كشف البيع: " : "Sale statement: " : arabic ? "الفاتورة: " : "Invoice: ") + o.Title, $"/api/orders/{o.Id}/invoice?lang={(arabic ? "ar" : "en")}")), history], null);
    }

    // Photos can be large, so they are read only for the orders that are shown.
    private async Task<Row[]> WithPhotosAsync(IEnumerable<Row> orders, CancellationToken ct)
    {
        var rows = orders.ToArray();
        var ids = rows.Select(o => o.Id).ToArray();
        var photos = await db.Orders.AsNoTracking().Where(o => ids.Contains(o.OrderId))
            .Select(o => new { o.OrderId, Image = o.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/assistant/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault() }).ToDictionaryAsync(o => o.OrderId, o => o.Image, ct);
        return rows.Select(o => o with { Image = photos.GetValueOrDefault(o.Id) }).ToArray();
    }

    private static PageLink Buying(bool arabic) => new(arabic ? "افتح مشترياتي" : "Open Buying", "/legacy/user-buying/user-buying.html");
    private static string Tracking(int id) => "/legacy/order-tracking/order-tracking.html?order=" + id;

    private static string Where(Row order, bool arabic) => order.Selling ? AssistantSiteContext.WhereIsItNow(order.Status, true, arabic) : order.Status switch
    {
        "Out for Delivery" => arabic ? "مع المندوب وفي الطريق إليك" : "with the courier, on the way to you",
        "Delivered Awaiting Buyer" => arabic ? "تم توصيله، بانتظار تأكيدك للاستلام" : "delivered, waiting for you to confirm receipt",
        "Completed" => arabic ? "وصلك والطلب مكتمل" : "received, the order is complete",
        _ => AssistantSiteContext.WhereIsItNow(order.Status, false, arabic)
    };

    private static string Sentence(Row order, bool arabic)
    {
        var next = (order.Status, order.Selling) switch
        {
            ("Awaiting Payment", false) => arabic ? " أكمل الدفع من صفحة الطلب ليبدأ البائع بالتجهيز." : " Complete the payment on the order page so the seller can start.",
            ("Order Confirmed" or "Preparing", true) => arabic ? " جهّز القطعة وأضف تفاصيل الاستلام من صفحة مبيعاتي." : " Prepare the item and add the pickup details on the Selling page.",
            ("Delivered Awaiting Buyer", false) => arabic ? " إذا وصلك، أكّد الاستلام من صفحة الطلب." : " If you have it, confirm receipt on the order page.",
            _ => ""
        };
        return (arabic ? $"\"{order.Title}\": {Where(order, true)}." : $"\"{order.Title}\": {Where(order, false)}.") + next;
    }

    private static bool Names(string text, string title)
    {
        var plainTitle = Plain(title);
        var asked = Regex.Matches(text, @"[\p{L}\p{N}]{3,}").Select(m => Bare(m.Value)).Where(w => w.Length >= 3).ToHashSet();
        if (Regex.Matches(plainTitle, @"[\p{L}\p{N}]{4,}").Select(m => Bare(m.Value)).Any(w => !Common.Contains(w) && asked.Contains(w))) return true;
        bool InTitle(string english) => Regex.IsMatch(plainTitle, @"\b" + english + @"(e?s)?\b");
        return ListingPhotoService.Known.Any(k => asked.Contains(Bare(Plain(k.Arabic))) && InTitle(k.English))
            || Everyday.Any(k => asked.Any(w => w.StartsWith(k.Arabic, StringComparison.Ordinal)) && InTitle(k.English));
    }

    // "الكاميرا" and "كاميرا", "camera" and "cameras" are the same word here.
    internal static string Bare(string word) => word.StartsWith("ال", StringComparison.Ordinal) && word.Length > 4 ? word[2..] : word.Length > 4 && word[^1] == 's' && word[^2] != 's' ? word[..^1] : word;

    internal static string Plain(string text) => Regex.Replace(text.ToLowerInvariant(), "[\u064B-\u0652\u0640]", "")
        .Replace('أ', 'ا').Replace('إ', 'ا').Replace('آ', 'ا').Replace('ى', 'ي').Replace('ة', 'ه');
}
