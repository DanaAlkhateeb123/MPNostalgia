using System.Globalization;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;

namespace Nostalgia_MVC.Services;

/// <summary>
/// What the assistant can show inside the chat: live auctions, favorites, own listings, offers and so on.
/// Plain requests are recognised here at once. For any other wording the chat model names one of these actions, and only the names in this list are carried out.
/// Every action only reads, and personal ones read the signed-in member's own records.
/// </summary>
public sealed class AssistantActionsService(ApplicationDbContext db, AdminTodayService today)
{
    private const string User = AdminBootstrapper.UserRole, Admin = AdminBootstrapper.AdminRole, Courier = AdminBootstrapper.CourierRole;
    private sealed record Show(string Role, string Name, string About, Regex Asked);

    private static Regex Words(string pattern) => new(pattern, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.Compiled);

    // Matched after Plain(), which writes أ إ آ as ا, ة as ه and ى as ي.
    // An explanation, a count or a payment question is for the other services.
    private static readonly Regex Explain = Words(@"كيف|ليش|لماذا|شو\s+يعني|ما\s+معني|الفرق|هل\s+(يمكن|استطيع)|بقدر|اقدر|ممكن\s+(الغ|اغير|اعدل)|الغ|احذف|عدل|غير|شروط|قوانين|\b(how|why|what\s+does|what\s+is\s+(an?|the)|can\s+i|cancel|delete|edit|change|rules?|difference)\b");
    private static readonly Show[] Shows =
    [
        new(User, "upcoming-auctions", "auctions that have not started yet", Words(@"مزاد\p{L}*\s+(ال)?(قادم|جاي|جديد)|مزاد.*(قريبا|رح\s+(يبلش|يبدا))|\bupcoming\s+auctions?\b|\bauctions?\s+(coming|soon|next)\b")),
        new(User, "my-bids", "auctions the user has bid on, and whether they lead or won", Words(@"مزايداتي|زاودت|زايدت|(ربحت|فزت|كسبت|خسرت)\s*\p{L}*\s*\p{L}*مزاد|\bmy\s+bids?\b|\b(i\s+bid|did\s+i\s+win|am\s+i\s+winning)\b")),
        new(User, "live-auctions", "auctions open for bids now", Words(@"(شو|وين|في|فيه|ورجيني|فرجيني|اعرض\p{L}*|اعطيني|ما\s+هي|هات)\s+.*مزاد|مزاد\p{L}*\s+.*(هلا|هلق|الان|اليوم|مباشر|مفتوح|شغال|حالي)|\b(live|open|current|running|active)\s+auctions?\b|\bauctions?\b.*\b(now|today|live|open|running)\b|\bany\s+auctions?\b")),
        new(User, "my-favorites", "items the user saved", Words(@"(شو|وين|ورجيني|فرجيني|اعرض\p{L}*|هات)\s+.*(مفضل|حفظت|محفوظ)|القطع\s+(الي|اللي|التي)\s+حفظت|\b(show|what|which|see)\b.*\b(favou?rites?|saved|wishlist)\b")),
        new(User, "my-listings", "the user's own listings with their review status", Words(@"(شو|وين|حاله|وضع|ورجيني|فرجيني|اعرض\p{L}*|هات|وافق\p{L}*|انقبل\p{L}*|نزل)\s*.*(اعلاناتي|اعلاني|قطعتي|قطعي|معروضاتي)|\b(show|what|which|see|status|approved)\b.*\bmy\s+(listings?|items?)\b|\bmy\s+listings?\s+status\b")),
        new(User, "my-earnings", "what the site owes this seller and what was already sent", Words(@"ارباحي|مستحقاتي|(وين|متي|ايمت\p{L}*|كم)\s*.*(مصاري|فلوس\p{L}*|حوال\p{L}*)\s*.*(بيع|بعت|وصل|يوصل|توصل|الي)|(متي|ايمت\p{L}*)\s+.*وصل\p{L}*\s+.*(مصاري|فلوس|حوال)|كم\s+(الي|ربحت|كسبت)(?!.*مزاد)|\bmy\s+(earnings?|payouts?)\b|\bwhen\s+(do|will)\s+i\s+get\s+paid\b|\bhow\s+much\s+(have\s+i\s+earned|am\s+i\s+owed)\b")),
        new(User, "unread-notifications", "the user's unread notifications", Words(@"(شو|في|عندي|اخر|جديد|ورجيني)\s*.*(اشعار|تنبيه)|شو\s+(في\s+)?جديد(\s+عندي)?$|\b(unread|new|any|latest)\s+notifications?\b|\bwhat'?s\s+new(\s+for\s+me)?\b")),
        new(User, "newest-items", "the newest items for sale", Words(@"(اخر|احدث|جديد)\s*.*(قطع|القطع|منتجات|اغراض|اعلانات)|(قطع|منتجات|اغراض)\s+(ال)?جديد|\b(new(est)?|latest)\s+(items?|arrivals?|pieces?|products?|listings?)\b")),
        new(User, "cheapest-items", "the cheapest items for sale", Words(@"ارخص\s+(\p{L}*قطع\p{L}*|اشي|شي|منتج\p{L}*|الموجود)|\bcheapest\s+(items?|things?|pieces?|products?)\b")),
        new(Courier, "my-deliveries", "the courier's open deliveries", Words(@"(شو|وين|كم|عندي|ورجيني|اعرض\p{L}*|باقي)\s*.*(توصيل|طلب)|توصيلاتي|\b(my|open|current|remaining)\s+deliver(y|ies)\b")),
        new(Courier, "new-offers", "delivery offers waiting for the courier's answer", Words(@"عرض|عروض|\b(new\s+)?offers?\b")),
        new(Admin, "waiting-today", "everything waiting for the administrator now", Words(@"(شو|ايش|ماذا)\s*.*(مستني|بستن|ينتظر|تنتظر|ناقص|عندي\s+اليوم|علي\s+اليوم|لازم\s+اعمل|جديد)|ملخص\s+اليوم|من\s+وين\s+ابلش|\b(what'?s|what\s+is|anything)\s+(waiting|pending|new|urgent)\b|\btoday'?s\s+summary\b|\bto\s*-?do\b")),
        new(Admin, "sellers-to-pay", "sellers the site owes money", Words(@"(مين|لمين|شو|كم)\s*.*(ندفع|ادفع|احول|نحول|مستحق)|مستحقات\s+\p{L}*(بايع|باي?ع)|\b(sellers?\s+to\s+pay|owed?\s+(to\s+)?sellers?|payouts?\s+due)\b")),
        new(Admin, "latest-orders", "the latest orders on the site", Words(@"(اخر|احدث)\s+\p{L}*(طلب|اوردر)|\b(latest|newest|recent|last)\s+orders?\b")),
        new(Admin, "live-auctions", "auctions open for bids now", Words(@"(شو|وين|ورجيني|اعرض\p{L}*)\s+.*مزاد|\b(show|which|what)\b.*\bauctions?\b")),
    ];

    /// <summary>What a reader calls the action, for when the model wrote its name inside a sentence.</summary>
    internal static string NameOf(string role, string name, bool arabic) => !Shows.Any(s => s.Role == role && s.Name == name) ? ""
        : !arabic ? name.Replace('-', ' ') : name switch
        {
            "live-auctions" or "upcoming-auctions" or "my-bids" => "المزادات", "my-favorites" => "المفضلة", "my-listings" => "إعلاناتي", "my-earnings" => "مبيعاتي", "unread-notifications" => "الإشعارات",
            "my-deliveries" => "توصيلاتي", "new-offers" or "waiting-today" => "لوحة التحكم", "sellers-to-pay" => "المدفوعات", "latest-orders" => "الطلبات", _ => "استكشف"
        };

    /// <summary>The names the chat model may use, one per line, with the pages of this role.</summary>
    public static string Menu(string role) => string.Join('\n', Shows.Where(s => s.Role == role).Select(s => $"[[{s.Name}]] = shows {s.About}")
        .Concat(AssistantOrdersService.PagesFor(role).Select(p => $"[[{p.Key}]] = a button to the {p.Name} page")));

    public async Task<AssistantOrdersService.Answer?> TryAnswerAsync(int userId, string role, string question, CancellationToken ct)
    {
        if (question.Length > 120) return null;
        var text = AssistantOrdersService.Plain(question.Trim().TrimEnd('?', '؟', '!', '.', ' '));
        // "Open my favorites" means the page; "show me my favorites" is shown here.
        if (Explain.IsMatch(text) || AssistantOrdersService.AsksToOpen(text)) return null;
        var show = Shows.FirstOrDefault(s => s.Role == role && s.Asked.IsMatch(text));
        return show is null ? null : await ShowAsync(userId, show, AssistantSiteContext.IsArabic(question), ct);
    }

    /// <summary>Carries out the action the model named. An unknown name, or one of another role, does nothing.</summary>
    public async Task<AssistantOrdersService.Answer?> RunAsync(int userId, string role, string name, string question, CancellationToken ct)
    {
        var arabic = AssistantSiteContext.IsArabic(question);
        if (Shows.FirstOrDefault(s => s.Role == role && s.Name == name) is { } show)
        {
            var shown = await ShowAsync(userId, show, arabic, ct);
            // Someone asking how something works wants the explanation and the page, not a list of items.
            return Explain.IsMatch(AssistantOrdersService.Plain(question)) ? shown with { Orders = [] } : shown;
        }
        return AssistantOrdersService.PagesFor(role).Any(p => p.Key == name) ? new("", [], [AssistantOrdersService.LinkTo(role, name, arabic)], null) : null;
    }

    private async Task<AssistantOrdersService.Answer> ShowAsync(int userId, Show show, bool arabic, CancellationToken ct)
    {
        var now = DateTime.UtcNow; var role = show.Role;
        string Say(string ar, string en) => arabic ? ar : en;
        string Money(decimal? amount) => (amount ?? 0).ToString("0.##", CultureInfo.InvariantCulture) + Say(" دينار", " JD");
        AssistantOrdersService.Answer Reply(string reply, AssistantOrdersService.OrderCard[] cards, params string[] pages) =>
            new(reply, cards, pages.Select(p => AssistantOrdersService.LinkTo(role, p, arabic)).ToArray(), null);
        static string Room(int id) => "/legacy/auction-room/auction-room.html?auction=" + id;
        static string Item(int id) => "/legacy/item-details/item-details.html?item=" + id;

        switch (show.Name)
        {
            case "live-auctions":
            {
                var rows = await db.Auctions.AsNoTracking().Where(a => (a.Status == "active" || a.Status == "live") && a.StartsAt <= now && a.EndsAt > now).OrderBy(a => a.EndsAt).Take(4)
                    .Select(a => new { a.AuctionId, a.Listing.Title, a.CurrentBid, a.EndsAt, Image = a.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/assistant/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault() }).ToListAsync(ct);
                if (rows.Count == 0)
                {
                    var next = role == User ? await db.Auctions.CountAsync(a => (a.Status == "active" || a.Status == "live") && a.StartsAt > now, ct) : 0;
                    return Reply(Say("لا يوجد مزاد مباشر الآن.", "No auction is live right now.") + (next > 0 ? Say($" لكن {next} مزاد قادم، تقدر تفعّل التذكير له من صفحة المزادات.", $" {next} are coming up; you can set a reminder on the Auctions page.") : ""), [], "auctions");
                }
                return Reply(Say("المزادات المباشرة الآن، الأقرب انتهاءً أولًا:", "Live now, ending soonest first:"), rows.Select(a => Card(a.AuctionId, a.Title, a.Image, Money(a.CurrentBid) + " · " + Left(a.EndsAt - now, arabic), Room(a.AuctionId))).ToArray(), "auctions");
            }
            case "upcoming-auctions":
            {
                var rows = await db.Auctions.AsNoTracking().Where(a => (a.Status == "active" || a.Status == "live") && a.StartsAt > now).OrderBy(a => a.StartsAt).Take(4)
                    .Select(a => new { a.AuctionId, a.Listing.Title, a.StartingPrice, a.StartsAt, Image = a.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/assistant/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault() }).ToListAsync(ct);
                return rows.Count == 0 ? Reply(Say("لا توجد مزادات قادمة الآن.", "No auctions are scheduled yet."), [], "auctions")
                    : Reply(Say("المزادات القادمة:", "Coming up:"), rows.Select(a => Card(a.AuctionId, a.Title, a.Image, Say("يبدأ ", "Starts ") + When(a.StartsAt) + " · " + Money(a.StartingPrice), Room(a.AuctionId))).ToArray(), "auctions");
            }
            case "my-bids":
            {
                var rows = await db.Auctions.AsNoTracking().Where(a => a.Bids.Any(b => b.BidderId == userId)).OrderByDescending(a => a.EndsAt).Take(4)
                    .Select(a => new { a.AuctionId, a.Listing.Title, a.CurrentBid, a.EndsAt, a.Status, a.WinnerUserId, Mine = a.Bids.Where(b => b.BidderId == userId).Max(b => b.BidAmount),
                        Leader = a.Bids.OrderByDescending(b => b.BidAmount).ThenBy(b => b.BidTime).ThenBy(b => b.BidId).Select(b => b.BidderId).First(), Image = a.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/assistant/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault() }).ToListAsync(ct);
                if (rows.Count == 0) return Reply(Say("لم تزايد على أي قطعة بعد.", "You have not placed a bid yet."), [], "auctions");
                return Reply(Say("مزايداتك، الأحدث أولًا:", "Your bids, latest first:"), rows.Select(a => Card(a.AuctionId, a.Title, a.Image, (a.Status is "active" or "live") && a.EndsAt > now
                    ? a.Leader == userId ? Say("أنت الأعلى الآن · ", "You are leading · ") + Money(a.CurrentBid) : Say("سبقك مزايد آخر · ", "You were outbid · ") + Money(a.CurrentBid)
                    : a.WinnerUserId == userId ? Say("ربحتها بسعر ", "You won it for ") + Money(a.CurrentBid) : Say("انتهى · مزايدتك ", "Ended · your bid ") + Money(a.Mine), Room(a.AuctionId))).ToArray(), "auctions");
            }
            case "my-favorites":
            {
                var saved = db.Favorites.AsNoTracking().Where(f => f.UserId == userId);
                var rows = await saved.OrderByDescending(f => f.CreatedAt).Take(4).Select(f => new { f.ListingId, f.Listing.Title, f.Listing.Price, Sold = db.Orders.Any(o => o.ListingId == f.ListingId && o.Status != "Cancelled"), Image = f.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/assistant/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault() }).ToListAsync(ct);
                if (rows.Count == 0) return Reply(Say("مفضلتك فارغة. اضغط القلب على أي قطعة لتحفظها.", "You have no favorites yet. Tap the heart on an item to save it."), [], "categories");
                var all = await saved.CountAsync(ct);
                return Reply(all > rows.Count ? Say($"في مفضلتك {all} قطعة، وهذه الأحدث:", $"You saved {all} items. The latest:") : Say("القطع التي حفظتها:", "Your saved items:"),
                    rows.Select(f => Card(f.ListingId, f.Title, f.Image, f.Sold ? Say("بيعت", "Sold") : f.Price is null ? Say("في مزاد", "In an auction") : Money(f.Price), Item(f.ListingId))).ToArray(), "favorites");
            }
            case "my-listings":
            {
                var mine = db.Listings.AsNoTracking().Where(l => l.SellerId == userId);
                var rows = await mine.OrderByDescending(l => l.CreatedAt).Take(4).Select(l => new { l.ListingId, l.Title, l.Price, l.Status, l.ReviewReason, Sold = db.Orders.Any(o => o.ListingId == l.ListingId && o.Status != "Cancelled"), Image = l.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/assistant/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault() }).ToListAsync(ct);
                if (rows.Count == 0) return Reply(Say("لا توجد لديك إعلانات بعد. ابدأ بصورة، والباقي نساعدك فيه.", "You have no listings yet. Start with a photo and we help with the rest."), [], "sell-an-item");
                var all = await mine.CountAsync(ct);
                return Reply(all > rows.Count ? Say($"عندك {all} إعلان، وهذه الأحدث:", $"You have {all} listings. The latest:") : Say("إعلاناتك:", "Your listings:"),
                    rows.Select(l => Card(l.ListingId, l.Title, l.Image, l.Sold ? Say("بيعت", "Sold") : l.Status switch
                    {
                        "pending" => Say("بانتظار موافقة الإدارة", "Waiting for approval"),
                        "approved" or "active" or "published" => Say("منشورة", "Published") + (l.Price is null ? "" : " · " + Money(l.Price)),
                        "blocked" or "rejected" => Say("أعيدت إليك للتعديل", "Returned to you to edit"),
                        _ => l.Status
                    }, l.Status is "approved" or "active" or "published" ? Item(l.ListingId) : "/legacy/user-listings/user-listings.html")).ToArray(), "my-listings-page");
            }
            case "my-earnings":
            {
                var sales = db.Orders.AsNoTracking().Where(o => o.SellerId == userId && o.Payment != null && o.Status != "Cancelled");
                decimal due = await sales.Where(o => o.Payment!.SellerPayoutStatus == "Due").SumAsync(o => o.SellerAmount, ct), paid = await sales.Where(o => o.Payment!.SellerPayoutStatus == "Paid").SumAsync(o => o.SellerAmount, ct),
                    later = await sales.Where(o => o.Payment!.SellerPayoutStatus == "Pending" && o.Status != "Awaiting Payment").SumAsync(o => o.SellerAmount, ct);
                if (due + paid + later == 0) return Reply(Say("لا توجد مبيعات لها مستحقات بعد.", "You have no sales with earnings yet."), [], "selling");
                return Reply(Say($"مستحق لك الآن: {Money(due)}\nتم تحويله: {Money(paid)}\nبانتظار تأكيد المشتري: {Money(later)}\n\nيصبح المبلغ مستحقًا بعد أن يؤكد المشتري الاستلام، ويصلك إشعار برقم الحوالة عند التحويل.",
                    $"Due to you now: {Money(due)}\nAlready sent: {Money(paid)}\nWaiting for the buyer: {Money(later)}\n\nAn amount is due after the buyer confirms receipt. You get a notification with the transfer reference when it is sent."), [], "selling");
            }
            case "unread-notifications":
            {
                var unread = db.Notifications.AsNoTracking().Where(n => n.UserId == userId && !n.IsRead); var count = await unread.CountAsync(ct);
                return Reply(count == 0 ? Say("لا جديد، قرأت كل إشعاراتك.", "Nothing new. You have read all your notifications.") : Say($"عندك {count} إشعار غير مقروء. افتح الصفحة لتراها:", $"You have {count} unread notifications. Open the page to see them:"), [], "notifications");
            }
            case "newest-items" or "cheapest-items":
            {
                var forSale = AssistantShoppingService.ForSale(db).Where(l => l.SellerId != userId && l.Price != null);
                var rows = await (show.Name == "newest-items" ? forSale.OrderByDescending(l => l.CreatedAt) : forSale.OrderBy(l => l.Price)).Take(4).Select(l => new { l.ListingId, l.Title, l.Price, Image = l.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/assistant/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault() }).ToListAsync(ct);
                return Reply(rows.Count == 0 ? Say("لا توجد قطع متاحة الآن.", "Nothing is available right now.") : show.Name == "newest-items" ? Say("أحدث القطع المتاحة:", "The newest items:") : Say("أرخص القطع المتاحة:", "The cheapest items:"),
                    rows.Select(l => Card(l.ListingId, l.Title, l.Image, Money(l.Price), Item(l.ListingId))).ToArray(), "categories");
            }
            case "my-deliveries":
            {
                var rows = await db.Deliveries.AsNoTracking().Where(d => d.CourierId == userId && d.Status != "Completed" && d.Status != "Cancelled" && d.Order.Status != "Completed" && d.Order.Status != "Cancelled").OrderBy(d => d.AssignedAt).Take(4)
                    .Select(d => new { d.DeliveryId, d.Order.Listing.Title, d.Order.Status, d.City, Image = d.Order.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/assistant/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault() }).ToListAsync(ct);
                return rows.Count == 0 ? Reply(Say("لا توجد توصيلات مفتوحة لديك الآن.", "You have no open deliveries now."), [], "dashboard")
                    : Reply(Say("توصيلاتك المفتوحة:", "Your open deliveries:"), rows.Select(d => Card(d.DeliveryId, d.Title, d.Image, d.City + " · " + CourierStage(d.Status, arabic), "/legacy/courier/deliveries")).ToArray(), "my-deliveries-page");
            }
            case "new-offers":
            {
                var rows = await db.DeliveryAssignmentOffers.AsNoTracking().Where(o => o.CourierId == userId && o.Status == "Pending" && o.ExpiresAt > now).OrderBy(o => o.ExpiresAt).Take(4)
                    .Select(o => new { o.OfferId, o.Delivery.Order.Listing.Title, o.Delivery.City, o.ExpiresAt, Image = o.Delivery.Order.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/assistant/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault() }).ToListAsync(ct);
                return rows.Count == 0 ? Reply(Say("لا توجد عروض توصيل جديدة الآن.", "There are no new delivery offers now."), [], "dashboard")
                    : Reply(Say("عروض تنتظر ردك:", "Offers waiting for your answer:"), rows.Select(o => Card(o.OfferId, o.Title, o.Image, o.City + " · " + Left(o.ExpiresAt - now, arabic), "/legacy/courier/dashboard")).ToArray(), "dashboard");
            }
            case "waiting-today":
            {
                var items = await today.ItemsAsync(ct);
                if (items.Length == 0) return Reply(Say("كل شيء منجز، لا شيء ينتظرك الآن.", "All clear. Nothing is waiting for you."), [], "dashboard");
                return Reply(Say("هذا ما ينتظرك الآن، الأهم أولًا:", "Waiting for you now, the most important first:"),
                    items.Select((x, i) => Card(i, x.Count + " · " + (arabic ? Waiting(x.Key) : x.Label), x.Photo, x.About is { Length: > 70 } ? x.About[..70] + "…" : x.About ?? "", x.Href.Replace("../", "/legacy/"))).ToArray());
            }
            case "sellers-to-pay":
            {
                var due = db.Orders.AsNoTracking().Where(o => o.Payment != null && o.Payment.SellerPayoutStatus == "Due"); var sum = await due.SumAsync(o => o.SellerAmount, ct);
                var rows = await due.OrderBy(o => o.CreatedAt).Take(4).Select(o => new { o.OrderId, o.Listing.Title, o.SellerAmount, Seller = o.Seller.FirstName + " " + o.Seller.LastName, Image = o.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/assistant/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault() }).ToListAsync(ct);
                return rows.Count == 0 ? Reply(Say("لا توجد مبالغ مستحقة للبائعين الآن.", "Nothing is due to sellers now."), [], "payments")
                    : Reply(Say($"المستحق للبائعين: {Money(sum)}. الأقدم أولًا:", $"Due to sellers: {Money(sum)}. Oldest first:"), rows.Select(o => Card(o.OrderId, o.Title, o.Image, o.Seller + " · " + Money(o.SellerAmount), "/legacy/admin-payments/admin-payments.html")).ToArray(), "payments");
            }
            default:
            {
                var rows = await db.Orders.AsNoTracking().OrderByDescending(o => o.CreatedAt).Take(4).Select(o => new { o.OrderId, o.Listing.Title, o.Status, o.TotalAmount, Image = o.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/assistant/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault() }).ToListAsync(ct);
                return Reply(rows.Count == 0 ? Say("لا توجد طلبات بعد.", "There are no orders yet.") : Say("أحدث الطلبات:", "The latest orders:"),
                    rows.Select(o => Card(o.OrderId, o.Title, o.Image, Money(o.TotalAmount) + " · " + AssistantSiteContext.WhereIsItNow(o.Status, false, arabic), "/legacy/admin-orders/admin-orders.html")).ToArray(), "orders");
            }
        }
    }

    private static AssistantOrdersService.OrderCard Card(int id, string title, string? image, string line, string url) => new(id, title, image, line, url);
    private static string When(DateTime utc) => JordanTime.ToJordan(utc).ToString("d/M HH:mm", CultureInfo.InvariantCulture);
    private static string Left(TimeSpan time, bool arabic) => time.TotalDays >= 1 ? arabic ? $"باقي {Count((int)time.TotalDays, "يوم", "يومان", "أيام")} و{Count(time.Hours, "ساعة", "ساعتان", "ساعات")}" : $"{(int)time.TotalDays}d {time.Hours}h left"
        : time.TotalHours >= 1 ? arabic ? $"باقي {Count(time.Hours, "ساعة", "ساعتان", "ساعات")} و{Count(time.Minutes, "دقيقة", "دقيقتان", "دقائق")}" : $"{time.Hours}h {time.Minutes}m left" : arabic ? $"باقي {Count(Math.Max(1, time.Minutes), "دقيقة", "دقيقتان", "دقائق")}" : $"{Math.Max(1, time.Minutes)}m left";
    private static string Count(int number, string one, string two, string few) => number switch { 1 => one, 2 => two, >= 3 and <= 10 => $"{number} {few}", _ => $"{number} {one}" };
    private static string CourierStage(string status, bool arabic) => status switch
    {
        "Courier Assigned" => arabic ? "بانتظار أن تستلمه من البائع" : "collect it from the seller",
        "Delivered Awaiting Buyer" => arabic ? "بانتظار تأكيد المشتري" : "waiting for the buyer to confirm",
        "Pickup In Progress" => arabic ? "أنت عند البائع، أدخل رمز الاستلام" : "at the seller, enter the pickup code",
        _ => arabic ? "معك، في الطريق إلى المشتري" : "with you, on the way to the buyer"
    };
    private static string Waiting(string key) => key switch
    {
        "sign-ins" => "محاولات دخول فاشلة لحسابك", "complaints" => "شكاوى جديدة", "deliveries" => "طلبات تنتظر مندوبًا", "listings" => "إعلانات تنتظر الموافقة", "auctions" => "مزادات تنتهي اليوم", _ => "رسائل غير مقروءة"
    };
}
