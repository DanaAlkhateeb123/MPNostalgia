using System.Globalization;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;

namespace Nostalgia_MVC.Services;

/// <summary>Answers "find me something" questions in the chat with real items. Other questions are left to the chat model.</summary>
public sealed class AssistantShoppingService(DiscoveryService discovery, ApplicationDbContext db, ILogger<AssistantShoppingService> logger)
{
    private static readonly Regex Asks = new(@"\b(i\s+(need|want)|i'?m\s+looking|looking\s+for|do\s+you\s+have|have\s+you\s+got|any|show\s+me|find|search|recommend|suggest|gift)\b|بدي|بدنا|محتاج|أريد|اريد|ابحث|أبحث|بدور|دورلي|دوّرلي|لاقيلي|ورجيني|فرجيني|اعطيني|أعطيني|عندكم|عندكو|عندك|(?<!\p{L})في(?!\p{L})|هدي[ةه]|اقترح", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    // Questions about the site or the person's own account are not shopping, even when they start with "I want".
    private static readonly Regex Other = new(@"\b(orders?|cancel|refund|return|account|password|profile|settings?|sell|selling|my\s+(orders?|items?|stuff|listings?|account|sales?|purchases?|bids?|favou?rites?)|listing|courier|deliver\w*|shipping|track\w*|auctions?|bids?|bidding|pay|payment|fee|commission|invoice|contact|support|how|why|when|who|review|feedback|help|users?|notifications?|total)\b|طلب|ألغ|الغي|إلغاء|الغاء|حساب|كلم[ةه]|باسوورد|ملفي|إعداد|اعداد|أبيع|ابيع|بيع|إعلان|اعلان|مندوب|توصيل|شحن|تتبع|مزاد|زايد|دفع|رسوم|عمول[ةه]|فاتور|تواصل|كيف|ليش|لماذا|متى|مين|وين|أين|تقييم|مساعد|مشكل|إشعار|اشعار|غرضي|أغراضي|اغراضي|كم\s+عدد|مستخدم|يوزر|عضو|[أا]عضاء|سؤال|سوال|[أا]سئل|(?<!ر)س[أا]ل|[أا]عرف|[أا]حكي|(?<!\p{L})[أا]كم(?!\p{L})|إحصائي|احصائي|تقرير|تقارير|موثق|verified|statistics?|question", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    public sealed record Card(int Id, string Title, decimal? Price, string Condition, string? ImageUrl);
    public sealed record Answer(string Reply, Card[] Items, string? SearchUrl);

    public async Task<Answer?> TryAnswerAsync(int userId, bool shopper, string question, CancellationToken ct)
    {
        question = question.Trim();
        var wishes = DiscoveryService.Understand(question);
        var hasLimits = wishes.MinPrice is not null || wishes.MaxPrice is not null || wishes.CheapestFirst || wishes.Condition is not null;
        // Administrators and couriers ask about their work; for them only a price or a condition means shopping.
        if (!shopper && !hasLimits) return null;
        if (question.Length > 150 || Other.IsMatch(question) || !(hasLimits || Asks.IsMatch(question)) || !LocalAi.Allow("chat-search:" + userId, 12)) return null;
        DiscoveryService.SearchResult found;
        try { found = await discovery.SearchAsync(question, ct); }
        catch (LocalAiException error) { logger.LogWarning(error, "The chat could not search the listings."); return null; }

        var arabic = AssistantSiteContext.IsArabic(question);
        var limits = Limits(found, arabic);
        // Without limits an empty result may simply not have been a shopping question.
        if (found.Ids.Length == 0) return !hasLimits ? null : new Answer(arabic
            ? $"لم أجد قطعة متاحة الآن تناسب طلبك{limits}. جرّب سعرًا مختلفًا أو وصفًا أوسع."
            : $"I couldn't find an available item that fits{limits}. Try a different price or a broader description.", [], null);

        var shown = found.Ids.Take(4).ToArray();
        var rows = await db.Listings.AsNoTracking().Where(l => shown.Contains(l.ListingId))
            .Select(l => new Card(l.ListingId, l.Title, l.Price, l.ItemCondition, l.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault())).ToListAsync(ct);
        var reply = found.Ids.Length == 1
            ? arabic ? $"وجدت قطعة واحدة تناسب طلبك{limits}:" : $"I found one item that fits{limits}:"
            : arabic ? $"هذه القطع المتاحة تناسب طلبك{limits}:" : $"These available items fit{limits}:";
        return new Answer(reply, shown.Select(id => rows.First(r => r.Id == id)).ToArray(),
            found.Ids.Length > shown.Length ? "/legacy/categories/categories.html?search=" + Uri.EscapeDataString(question) : null);
    }

    private static string Limits(DiscoveryService.SearchResult found, bool arabic)
    {
        string Money(decimal amount) => amount.ToString("0.##", CultureInfo.InvariantCulture) + (arabic ? " دينار" : " JD");
        return (found.MinPrice, found.MaxPrice) switch
        {
            ({ } low, { } high) => arabic ? $" بسعر من {Money(low)} إلى {Money(high)}" : $" between {Money(low)} and {Money(high)}",
            (null, { } high) => arabic ? $" بسعر حتى {Money(high)}" : $" up to {Money(high)}",
            ({ } low, null) => arabic ? $" بسعر من {Money(low)} فأكثر" : $" from {Money(low)}",
            _ => ""
        };
    }
}
