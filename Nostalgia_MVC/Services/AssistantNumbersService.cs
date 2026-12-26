using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;

namespace Nostalgia_MVC.Services;

/// <summary>Answers an administrator's "how many" questions straight from the database: at once, and never guessed by the model.</summary>
public sealed class AssistantNumbersService(ApplicationDbContext db)
{
    private static Regex Words(string pattern) => new(pattern, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.Compiled);

    // Matched after Plain(), which writes أ إ آ as ا, ة as ه and ى as ي.
    private static readonly Regex Asks = Words(@"(?<!\p{L})ا?كم(?!\p{L})|قديش|عدد|مجموع|اجمالي|متوسط|معدل|اكثر|اكتر|اعلي|احصائي|\b(how\s+(many|much)|number\s+of|count|totals?|average|best|top|most|statistics?|stats)\b");
    private static readonly Regex Limit = Words(@"(?<!\p{L})ا?كم\s+(سؤال|سوال)|كم\s+مره\s+(بقدر|اقدر)?\s*اسال|\bhow\s+many\s+questions\b");
    private static readonly Regex Today = Words(@"اليوم|\btoday\b"), Week = Words(@"اسبوع|\bweek\b"), Month = Words(@"شهر|\bmonth\b");
    // Periods the chat does not count; the reports page takes any two dates.
    private static readonly Regex OtherPeriod = Words(@"مبارح|امس|سنه|سنوي|عام\s|الماضي|الفايت|اللي\s+فات|بين\s|\b(yesterday|year|last\s+(week|month)|between|since)\b|\b20\d\d\b");
    // One category, one member or one item is a question about details, not a total.
    private static readonly Regex Detail = Words(@"سعر|بقسم|في\s+قسم|\b(price|cost|in\s+(the\s+)?(furniture|antiques|clothes|electronics|books|games|bags|shoes|accessories))\b");
    private static readonly Regex Visitors = Words(@"زا[يئ]ر|زوار|زياره|زيارات|\b(visitors?|visits|page\s*views|traffic)\b");
    private static readonly Regex Best = Words(@"اكثر|اكتر|اعلي|\b(best|top|most)\b"), Category = Words(@"قسم|اقسام|تصنيف|كاتيجوري|فئه|\bcategor(y|ies)\b");
    private static readonly Regex Sales = Words(@"مبيعات|ايراد|الدخل|\b(sales|revenue|gmv)\b"), Commission = Words(@"عمول|ربح|ارباح|\b(commission|profit|earnings?)\b");
    private static readonly Regex Average = Words(@"متوسط|معدل|\baverage\b"), Rating = Words(@"تقييم|نجوم|\b(ratings?|reviews?|satisfaction)\b");
    private static readonly Regex Orders = Words(@"طلب|اوردر|\borders?\b"), Completed = Words(@"مكتمل|اكتمل|خلص|\bcomplet\w*"), Cancelled = Words(@"ملغي|ملغا|الغ|كنسل|\bcancel\w*");
    private static readonly Regex Verified = Words(@"موثق|موكد|فيريفايد|\bverif\w*"), Suspended = Words(@"موقوف|محظور|موقف|\b(suspend\w*|banned|blocked)\b");
    private static readonly Regex Accounts = Words(@"يوزر|مستخدم|عضو|اعضاء|حساب|زبون|زباين|\b(users?|members?|accounts?|customers?)\b"), Couriers = Words(@"مندوب|موصل|\bcouriers?\b");
    private static readonly Regex Auctions = Words(@"مزاد|\bauctions?\b"), Listings = Words(@"قطع|اعلان|منتج|\b(listings?|items?|products?)\b"), Waiting = Words(@"تنتظر|بتستني|مستني|الموافقه|معلق|\b(pending|waiting|approval)\b");
    private static readonly Regex Complaints = Words(@"شكوي|شكاوي|\bcomplaints?\b"), Messages = Words(@"رساله|رسايل|رسائل|\bmessages?\b");

    public async Task<AssistantOrdersService.Answer?> TryAnswerAsync(string role, string question, CancellationToken ct)
    {
        if (question.Length > 200) return null;
        var arabic = AssistantSiteContext.IsArabic(question);
        var text = AssistantOrdersService.Plain(question);
        string Say(string ar, string en) => arabic ? ar : en;
        AssistantOrdersService.Answer Reply(string reply, params (string Arabic, string English, string Url)[] links) =>
            new(reply, [], links.Select(l => new AssistantOrdersService.PageLink(arabic ? "افتح " + l.Arabic : "Open " + l.English, l.Url)).ToArray(), null);

        if (Limit.IsMatch(text)) return Reply(Say($"تقدر تسألني حتى {AssistantChatService.QuestionsPerMinute} سؤالًا في الدقيقة، ولا يوجد حد يومي.", $"You can ask me up to {AssistantChatService.QuestionsPerMinute} questions a minute. There is no daily limit."));
        if (role != AdminBootstrapper.AdminRole || !Asks.IsMatch(text) || Detail.IsMatch(text)) return null;

        var reports = ("التقارير", "Reports", "/legacy/admin-reports/admin-reports.html");
        if (Visitors.IsMatch(text)) return Reply(Say("الموقع لا يسجل عدد الزوار، فلا يوجد رقم أعطيك إياه.", "The site does not count visitors, so there is no number to give you."));

        var today = JordanTime.Now.Date;
        DateTime? start = Today.IsMatch(text) ? JordanTime.ToUtc(today) : Week.IsMatch(text) ? JordanTime.ToUtc(today.AddDays(-6)) : Month.IsMatch(text) ? JordanTime.ToUtc(today.AddDays(-29)) : null;
        var period = start is null ? "" : Today.IsMatch(text) ? Say(" اليوم", " today") : Week.IsMatch(text) ? Say(" في آخر 7 أيام", " in the last 7 days") : Say(" في آخر 30 يومًا", " in the last 30 days");
        var from = start ?? DateTime.MinValue;
        string Money(decimal amount) => amount.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture) + Say(" دينار", " JD");

        var lines = new List<string>(); var links = new List<(string, string, string)>();
        void Add(string ar, string en, (string, string, string) page) { lines.Add(Say(ar, en)); if (!links.Contains(page)) links.Add(page); }
        var usersPage = ("المستخدمين", "Users", "/legacy/admin-users/admin-users.html"); var ordersPage = ("الطلبات", "Orders", "/legacy/admin-orders/admin-orders.html");
        var listingsPage = ("الإعلانات", "Listings", "/legacy/admin-listings/admin-listings.html"); var feedbackPage = ("التقييمات", "Feedback", "/legacy/admin-feedback/admin-feedback.html");
        var orders = db.Orders.AsNoTracking().Where(o => o.CreatedAt >= from); var completed = orders.Where(o => o.Status == "Completed");
        bool best = Best.IsMatch(text), average = Average.IsMatch(text);

        if (best && Category.IsMatch(text))
        {
            var rows = (await completed.GroupBy(o => o.Listing.Category.CategoryName).Select(g => new { Name = g.Key, Count = g.Count(), Total = g.Sum(o => o.TotalAmount) }).ToListAsync(ct)).OrderByDescending(x => x.Total).Take(3).ToArray();
            if (rows.Length == 0) Add($"لا توجد مبيعات مكتملة{period}.", $"There are no completed sales{period}.", reports);
            else Add($"أكثر الأقسام مبيعًا{period}: " + string.Join("، ", rows.Select(r => $"{ArabicCategory(r.Name)} ({Money(r.Total)})")) + ".", $"Best-selling categories{period}: " + string.Join(", ", rows.Select(r => $"{r.Name} ({Money(r.Total)})")) + ".", reports);
        }
        // "Who bought the most" needs names, which the reports have.
        else if (best) return null;
        else if (Rating.IsMatch(text))
        {
            var ratings = db.Reviews.AsNoTracking().Where(r => r.CreatedAt >= from); var count = await ratings.CountAsync(ct);
            var value = Math.Round(await ratings.AverageAsync(r => (double?)r.SatisfactionRating, ct) ?? 0, 1).ToString("0.0", System.Globalization.CultureInfo.InvariantCulture);
            if (count == 0) Add($"لا توجد تقييمات{period}.", $"There are no ratings{period}.", feedbackPage);
            else Add($"متوسط التقييم{period}: {value} من 5، وعدد التقييمات {count}.", $"Average rating{period}: {value} out of 5, from {count} ratings.", feedbackPage);
        }
        else
        {
            if (average && (Orders.IsMatch(text) || Sales.IsMatch(text)))
                Add($"متوسط قيمة الطلب المكتمل{period}: {Money(await completed.AverageAsync(o => (decimal?)o.TotalAmount, ct) ?? 0)}.", $"Average completed order{period}: {Money(await completed.AverageAsync(o => (decimal?)o.TotalAmount, ct) ?? 0)}.", reports);
            else
            {
                if (Sales.IsMatch(text)) { var sum = await completed.SumAsync(o => o.TotalAmount, ct); var count = await completed.CountAsync(ct); Add($"المبيعات المكتملة{period}: {Money(sum)}، من {count} طلبات.", $"Completed sales{period}: {Money(sum)}, orders: {count}.", reports); }
                if (Commission.IsMatch(text)) { var sum = await completed.SumAsync(o => o.CommissionAmount, ct); Add($"عمولة الموقع{period}: {Money(sum)}.", $"Site commission{period}: {Money(sum)}.", reports); }
                if (Orders.IsMatch(text) && !Sales.IsMatch(text))
                {
                    int all = await orders.CountAsync(ct), done = await completed.CountAsync(ct), off = await orders.CountAsync(o => o.Status == "Cancelled", ct);
                    if (Completed.IsMatch(text)) Add($"الطلبات المكتملة{period}: {done}.", $"Completed orders{period}: {done}.", ordersPage);
                    if (Cancelled.IsMatch(text)) Add($"الطلبات الملغاة{period}: {off}.", $"Cancelled orders{period}: {off}.", ordersPage);
                    if (!Completed.IsMatch(text) && !Cancelled.IsMatch(text)) Add($"كل الطلبات{period}: {all} (مكتملة {done}، ملغاة {off}، قيد التنفيذ {all - done - off}).", $"All orders{period}: {all} (completed {done}, cancelled {off}, in progress {all - done - off}).", ordersPage);
                }
            }
            if (Couriers.IsMatch(text)) { int all = await CountRoleAsync(AdminBootstrapper.CourierRole, ct), active = await db.CourierProfiles.CountAsync(c => c.IsActive, ct); Add($"المندوبون: {all}، والمفعّل منهم {active}.", $"Couriers: {all}, of them active: {active}.", ("المندوبين", "Couriers", "/legacy/admin-couriers/admin-couriers.html")); }
            bool verified = Verified.IsMatch(text), suspended = Suspended.IsMatch(text);
            if (verified) { var count = await db.VerifiedMemberIds().CountAsync(ct); Add($"الأعضاء الموثقون: {count}.", $"Verified members: {count}.", usersPage); }
            if (suspended) { var count = await db.Users.CountAsync(u => u.LockoutEnabled && u.LockoutEnd > DateTimeOffset.UtcNow, ct); Add($"الحسابات الموقوفة: {count}.", $"Suspended accounts: {count}.", usersPage); }
            if (Accounts.IsMatch(text) && !(suspended && !verified))
            {
                var all = await db.Users.CountAsync(u => u.CreatedAt >= from, ct);
                if (start is not null) Add($"الحسابات الجديدة{period}: {all}.", $"New accounts{period}: {all}.", usersPage);
                else { int members = await CountRoleAsync(AdminBootstrapper.UserRole, ct), couriers = await CountRoleAsync(AdminBootstrapper.CourierRole, ct); Add($"كل الحسابات: {all} (مستخدمون {members}، مندوبون {couriers}، إدارة {all - members - couriers}).", $"All accounts: {all} (members {members}, couriers {couriers}, administrators {all - members - couriers}).", usersPage); }
            }
            if (Auctions.IsMatch(text)) { var now = DateTime.UtcNow; int all = await db.Auctions.CountAsync(ct), live = await db.Auctions.CountAsync(a => (a.Status == "active" || a.Status == "live") && a.StartsAt <= now && a.EndsAt > now, ct); Add($"المزادات المباشرة الآن: {live}، وكل المزادات: {all}.", $"Live auctions now: {live}. All auctions: {all}.", ("المزادات", "Auctions", "/legacy/admin-auctions/admin-auctions.html")); }
            else if (Listings.IsMatch(text))
            {
                var pieces = db.Listings.AsNoTracking().Where(l => l.CreatedAt >= from);
                int all = await pieces.CountAsync(ct), shown = await pieces.CountAsync(l => l.Status == "approved" || l.Status == "active" || l.Status == "published", ct), waiting = await pieces.CountAsync(l => l.Status == "pending", ct);
                if (Waiting.IsMatch(text)) Add($"القطع التي تنتظر الموافقة: {waiting}.", $"Listings waiting for approval: {waiting}.", listingsPage);
                else Add($"القطع{period}: {all} (منشورة {shown}، تنتظر الموافقة {waiting}).", $"Listings{period}: {all} (published {shown}, waiting for approval {waiting}).", listingsPage);
            }
            if (Complaints.IsMatch(text)) { int all = await db.Feedback.CountAsync(f => f.Topic == "Complaint", ct), fresh = await db.Feedback.CountAsync(f => f.Topic == "Complaint" && f.Status == "New", ct); Add($"الشكاوى: {all}، والجديد منها {fresh}.", $"Complaints: {all}, of them new: {fresh}.", feedbackPage); }
            else if (Messages.IsMatch(text)) { int all = await db.Feedback.CountAsync(ct), fresh = await db.Feedback.CountAsync(f => f.Status == "New", ct); Add($"رسائل التواصل: {all}، والجديد منها {fresh}.", $"Contact messages: {all}, of them new: {fresh}.", feedbackPage); }
        }
        if (lines.Count == 0) return null;
        if (OtherPeriod.IsMatch(text)) return Reply(Say("أحسب لك اليوم وآخر 7 أيام وآخر 30 يومًا. لأي فترة أخرى، اختر التاريخين في صفحة التقارير.", "I count today, the last 7 days and the last 30 days. For any other period, choose the two dates on the Reports page."), reports);
        return Reply(string.Join("\n", lines), links.Take(2).ToArray());
    }

    private Task<int> CountRoleAsync(string role, CancellationToken ct) => (from ur in db.UserRoles join r in db.Roles on ur.RoleId equals r.Id where r.Name == role select ur.UserId).CountAsync(ct);

    private static string ArabicCategory(string name) => name switch
    {
        "Furniture" => "الأثاث", "Antiques" => "التحف", "Accessories" => "الإكسسوارات", "Electronics" => "الإلكترونيات", "Books" => "الكتب", "Bags" => "الحقائب",
        "Shoes" => "الأحذية", "Games" => "الألعاب", "Clothes" or "Clothing" => "الملابس", "Other" or "Others" => "أخرى", _ => name
    };
}
