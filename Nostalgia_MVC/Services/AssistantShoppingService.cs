using System.Globalization;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Services;

/// <summary>Answers "find me something" questions in the chat with real items. Other questions are left to the chat model.</summary>
public sealed class AssistantShoppingService(DiscoveryService discovery, ApplicationDbContext db, ILogger<AssistantShoppingService> logger)
{
    private static readonly Regex Asks = new(@"\b(i\s+(need|want)|i'?m\s+looking|looking\s+for|do\s+you\s+have|have\s+you\s+got|any|show\s+me|find|search|recommend|suggest|gift)\b|بدي|بدنا|محتاج|أريد|اريد|ابحث|أبحث|بدور|دورلي|دوّرلي|لاقيلي|ورجيني|فرجيني|اعطيني|أعطيني|عندكم|عندكو|عندك|(?<!\p{L})في(?!\p{L})|هدي[ةه]|اقترح", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    // Questions about the site or the person's own account are not shopping, even when they start with "I want".
    private static readonly Regex Other = new(@"\b(orders?|cancel|refund|return|account|password|profile|settings?|sell|selling|my\s+(orders?|items?|stuff|listings?|account|sales?|purchases?|bids?|favou?rites?)|listing|courier|deliver\w*|shipping|track\w*|auctions?|bids?|bidding|pay|payment|fee|commission|invoice|contact|support|how|why|when|who|review|feedback|help|users?|notifications?|total)\b|طلب|ألغ|الغي|إلغاء|الغاء|حساب|كلم[ةه]|باسوورد|ملفي|إعداد|اعداد|أبيع|ابيع|بيع|إعلان|اعلان|مندوب|توصيل|شحن|تتبع|مزاد|زايد|دفع|رسوم|عمول[ةه]|فاتور|تواصل|كيف|ليش|لماذا|متى|مين|وين|أين|تقييم|مساعد|مشكل|إشعار|اشعار|غرضي|أغراضي|اغراضي|كم\s+عدد|مستخدم|يوزر|عضو|[أا]عضاء|سؤال|سوال|[أا]سئل|(?<!ر)س[أا]ل|[أا]عرف|[أا]حكي|(?<!\p{L})[أا]كم(?!\p{L})|إحصائي|احصائي|تقرير|تقارير|موثق|verified|statistics?|question", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    public sealed record Card(int Id, string Title, decimal? Price, string Condition, string? ImageUrl);
    public sealed record Answer(string Reply, Card[] Items, string? SearchUrl, string? OpenUrl = null);

    // More everyday names. Each is the start of a word after Plain(), so "شنطه", "شنط" and "الشنطه" are all found.
    private static readonly (string English, string Arabic)[] Names =
    [
        ("lamp", "لمب"), ("lamp", "مصباح"), ("lamp", "اباجور"), ("typewriter", "كاتبه"), ("frame", "برواز"), ("frame", "اطار"), ("speaker", "سماع"), ("speaker", "سبيكر"), ("headphones", "سماع"), ("record player", "اسطوان"), ("guitar", "جيتار"), ("guitar", "غيتار"),
        ("sneaker", "بوت"), ("sneaker", "حذاء"), ("sneaker", "احذي"), ("shoe", "احذي"), ("boot", "احذي"), ("boot", "بوط"), ("shoe", "صباط"), ("necklace", "سلسال"), ("necklace", "عقد"), ("earring", "اقراط"), ("sunglasses", "نظار"), ("chess", "شطرنج"), ("console", "بلايستيشن"), ("console", "جهاز العاب"),
        ("backpack", "شنط"), ("backpack", "حقيب"), ("stool", "كرسي"), ("rug", "سجاد"), ("tea set", "شاي"), ("cup", "كاس"), ("cup", "كوب"), ("cup", "فنجان"), ("knitwear", "صوف"), ("knitwear", "كنز"), ("poncho", "بونشو"), ("quilt", "بطاني"), ("watch", "ساعه"), ("clock", "ساعه"), ("sofa", "كنبه"), ("sofa", "اريك"), ("chair", "كراسي")
    ];
    private static readonly (string English, string Arabic)[] Colours =
        [("brown", "بني"), ("black", "اسود"), ("black", "سود"), ("blue", "ازرق"), ("blue", "زرق"), ("green", "اخضر"), ("green", "خضر"), ("grey", "رمادي"), ("yellow", "اصفر"), ("yellow", "صفر"), ("orange", "برتقالي"), ("cream", "كريمي"), ("burgundy", "خمري"), ("burgundy", "عنابي"), ("gold", "ذهبي"), ("leather", "جلد"), ("wooden", "خشب"), ("brass", "نحاس")];
    private static readonly (string Key, Regex Asked)[] Sections =
    [
        ("furniture", Section("اثاث|عفش|موبيليا|furniture")), ("antiques", Section("انتيك\\p{L}*|تحف|antiques?")), ("electronics", Section("الكترونيات|electronics")), ("clothes", Section("ملابس|اواعي|clothes|clothing")), ("books", Section("كتب|books?")),
        ("games", Section("العاب|games?")), ("accessories", Section("اكسسوارات|مجوهرات|accessories|jewel\\w*")), ("bags", Section("شنط|حقايب|حقائب|bags")), ("shoes", Section("احذيه|كنادر|shoes"))
    ];
    private static Regex Section(string words) => new(@"(?<!\p{L})(ال|لل|بال|ب)?(" + words + @")(?!\p{L})", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant | RegexOptions.Compiled);

    /// <summary>What a shopper can buy now at a fixed price.</summary>
    internal static IQueryable<Listing> ForSale(ApplicationDbContext db) => db.Listings.AsNoTracking()
        .Where(l => (l.Status == "approved" || l.Status == "active" || l.Status == "published") && l.Auction == null && !l.ListingType.ToLower().Contains("auction")
            && !db.Orders.Any(o => o.ListingId == l.ListingId && o.Status != "Cancelled"));

    /// <summary>Items called by their name, such as "كاميرا تحت 80" or "open the brass clock". No model is needed for these, so the answer is immediate.</summary>
    private async Task<Answer?> NamedAsync(string question, DiscoveryService.Wishes wishes, bool open, CancellationToken ct)
    {
        var text = AssistantOrdersService.Plain(question); var arabic = AssistantSiteContext.IsArabic(question);
        var words = Regex.Matches(text, @"[\p{L}]{3,}").Select(m => m.Value).SelectMany(w => new[] { w, AssistantOrdersService.Bare(w), w.Length > 5 && w[0] is 'ب' or 'ل' or 'و' ? AssistantOrdersService.Bare(w[1..]) : w }).ToHashSet();
        string[] Meant((string English, string Arabic)[] list) => list.Where(k => words.Any(w => w.StartsWith(k.Arabic, StringComparison.Ordinal))).Select(k => k.English).Distinct().ToArray();
        var known = ListingPhotoService.Known.Select(k => (k.English, Arabic: AssistantOrdersService.Bare(AssistantOrdersService.Plain(k.Arabic)))).Concat(AssistantOrdersService.Everyday).Concat(Names).ToArray();
        var kinds = Meant(known); var colours = Meant(Colours);
        var section = Sections.FirstOrDefault(s => s.Asked.IsMatch(text)).Key;
        var all = await ForSale(db).OrderByDescending(l => l.CreatedAt).Select(l => new { l.ListingId, l.Title, l.Price, l.ItemCondition, l.Category.CategoryKey }).ToListAsync(ct);
        bool Has(string title, string word) => Regex.IsMatch(title, @"\b" + Regex.Escape(word) + @"(e?s)?\b", RegexOptions.IgnoreCase);
        // English is compared with the titles themselves, so a new kind of item needs no list. A colour alone is not a kind.
        var plainWords = Regex.Matches(text, @"\b[a-z]{3,}\b").Select(m => m.Value.TrimEnd('s')).Where(w => !Filler.Contains(w)).ToArray();
        var found = all.Select(l => new { l, Kind = kinds.Any(k => Has(l.Title, k)), Hits = plainWords.Count(w => Has(l.Title, w)), Last = plainWords.Any(w => Has(l.Title.Split(' ')[^1], w)), Colour = colours.Count(c => Has(l.Title, c)) })
            .Where(x => x.Kind || x.Last || x.Hits > 1).ToList();
        var bySection = found.Count == 0 && section is not null;
        if (bySection) found = all.Where(l => l.CategoryKey == section).Select(l => new { l, Kind = true, Hits = 0, Last = false, Colour = 0 }).ToList();
        if (found.Count == 0) return null;
        var fits = found.Where(x => (wishes.MinPrice is null || x.l.Price >= wishes.MinPrice) && (wishes.MaxPrice is null || x.l.Price <= wishes.MaxPrice) && (wishes.Condition is null || DiscoveryService.Rank(x.l.ItemCondition) >= DiscoveryService.Rank(wishes.Condition))).ToList();
        var limits = Limits(new([], wishes.MinPrice, wishes.MaxPrice, wishes.Condition, wishes.CheapestFirst), arabic);
        if (fits.Count == 0) return new Answer(arabic ? $"لم أجد قطعة متاحة الآن تناسب طلبك{limits}. هذه الأقرب:" : $"Nothing available fits{limits}. These come closest:",
            await CardsAsync(found.OrderBy(x => Math.Abs((x.l.Price ?? 0) - (wishes.MaxPrice ?? wishes.MinPrice ?? 0))).Take(3).Select(x => x.l.ListingId).ToArray(), ct), null);
        // The best described first: "شنطة بنية" puts the brown bags on top, and "open the tan boots" means that pair.
        var best = fits.Max(x => x.Hits + x.Colour);
        var ordered = (wishes.CheapestFirst ? fits.OrderBy(x => x.l.Price) : fits.OrderByDescending(x => x.Hits + x.Colour)).ToList();
        if (best > (kinds.Length > 0 ? 0 : 1)) ordered = ordered.Where(x => x.Hits + x.Colour == best).ToList();
        var page = bySection ? "/legacy/categories/categories.html?category=" + section : ordered.Count > 4 ? "/legacy/categories/categories.html?search=" + Uri.EscapeDataString(question) : null;
        var cards = await CardsAsync(ordered.Take(4).Select(x => x.l.ListingId).ToArray(), ct);
        var goTo = !open ? null : bySection ? page : ordered.Count == 1 ? "/legacy/item-details/item-details.html?item=" + cards[0].Id : null;
        return new Answer(goTo is not null ? arabic ? "حاضر، أفتحها لك:" : "Sure, opening it:" : cards.Length == 1
            ? arabic ? $"وجدت قطعة واحدة تناسب طلبك{limits}:" : $"I found one item that fits{limits}:"
            : open ? arabic ? "أي واحدة تقصد؟ اضغط عليها لفتحها:" : "Which one do you mean? Select it to open it:" : arabic ? $"هذه القطع المتاحة تناسب طلبك{limits}:" : $"These available items fit{limits}:", cards, page, goTo);
    }
    private static readonly HashSet<string> Filler = ["the", "and", "for", "with", "open", "show", "find", "want", "need", "have", "any", "some", "buy", "get", "you", "under", "below", "above", "over", "item", "thing", "piece", "please", "vintage", "classic", "nice", "good", "cheap", "looking", "price", "set", "new", "take", "page"];

    private async Task<Card[]> CardsAsync(int[] ids, CancellationToken ct)
    {
        var rows = await db.Listings.AsNoTracking().Where(l => ids.Contains(l.ListingId))
            .Select(l => new Card(l.ListingId, l.Title, l.Price, l.ItemCondition, l.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/assistant/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault())).ToListAsync(ct);
        return ids.Select(id => rows.First(r => r.Id == id)).ToArray();
    }

    public async Task<Answer?> TryAnswerAsync(int userId, bool shopper, string question, CancellationToken ct)
    {
        question = question.Trim();
        var wishes = DiscoveryService.Understand(question);
        var hasLimits = wishes.MinPrice is not null || wishes.MaxPrice is not null || wishes.CheapestFirst || wishes.Condition is not null;
        // Administrators and couriers ask about their work; for them only a price or a condition means shopping.
        if (!shopper && !hasLimits) return null;
        if (question.Length > 150) return null;
        var open = AssistantOrdersService.AsksToOpen(AssistantOrdersService.Plain(question));
        if (Other.IsMatch(question)) return null;
        // "كاميرا" on its own is a request too.
        var brief = Regex.Matches(question, @"\p{L}+").Count <= 3;
        if ((hasLimits || open || brief || Asks.IsMatch(question)) && await NamedAsync(question, wishes, open, ct) is { } named) return named;
        if (!(hasLimits || Asks.IsMatch(question)) || !LocalAi.Allow("chat-search:" + userId, 12)) return null;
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
        var reply = found.Ids.Length == 1
            ? arabic ? $"وجدت قطعة واحدة تناسب طلبك{limits}:" : $"I found one item that fits{limits}:"
            : arabic ? $"هذه القطع المتاحة تناسب طلبك{limits}:" : $"These available items fit{limits}:";
        return new Answer(reply, await CardsAsync(shown, ct),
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
