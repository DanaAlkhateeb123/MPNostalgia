using System.Globalization;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace Nostalgia_MVC.Services;

/// <summary>Everything one side of a completed order may see on paper.</summary>
public sealed record InvoiceData
{
    public required bool ForSeller { get; init; }
    public required string OrderNumber { get; init; }
    public required string ItemTitle { get; init; }
    public string? ItemCondition { get; init; }
    public string? CategoryKey { get; init; }
    public string? CategoryName { get; init; }
    public byte[]? ItemPhoto { get; init; }
    public bool FromAuction { get; init; }
    public required string SellerName { get; init; }
    public string? PickupPlace { get; init; }
    public string? BuyerName { get; init; }
    public string? BuyerAddress { get; init; }
    public string? BuyerPhone { get; init; }
    public string? CourierName { get; init; }
    public decimal ItemPrice { get; init; }
    public decimal Discount { get; init; }
    public string? CouponCode { get; init; }
    public decimal DeliveryFee { get; init; }
    public decimal Total { get; init; }
    public decimal Commission { get; init; }
    public decimal NetAmount { get; init; }
    public string? PaymentMethod { get; init; }
    public bool Paid { get; init; }
    public string? PayoutStatus { get; init; }
    public DateTime? PayoutSentAt { get; init; }
    public string? PayoutReference { get; init; }
    public DateTime OrderedAt { get; init; }
    public DateTime? PaidAt { get; init; }
    public DateTime? PickedUpAt { get; init; }
    public DateTime? DeliveredAt { get; init; }
    public DateTime CompletedAt { get; init; }
}

/// <summary>Draws the buyer's invoice and the seller's sale statement as an A4 PDF, in English or Arabic.</summary>
public sealed class InvoicePdf
{
    private const string Burgundy = "#432421", Gold = "#B08A4C", GoldText = "#86602C", Ink = "#2B2422", Muted = "#6F635C", Line = "#E9E1D6", Paper = "#FBF8F4", Cream = "#EAD7AD";
    private const string CheckMark = "<svg viewBox=\"0 0 20 20\" xmlns=\"http://www.w3.org/2000/svg\"><circle cx=\"10\" cy=\"10\" r=\"10\" fill=\"#B08A4C\"/><path d=\"M5.8 10.4l2.8 2.8 5.6-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>";
    private static readonly string[] Serif = ["Georgia", "Lato"];
    private static readonly string[] Body = ["Segoe UI", "Lato"];
    internal static readonly Dictionary<string, string> Categories = new(StringComparer.OrdinalIgnoreCase)
    {
        ["antiques"] = "تحف", ["furniture"] = "أثاث", ["electronics"] = "إلكترونيات", ["clothes"] = "ملابس", ["books"] = "كتب",
        ["games"] = "ألعاب", ["accessories"] = "إكسسوارات", ["bags"] = "حقائب", ["shoes"] = "أحذية", ["other"] = "أخرى"
    };
    private readonly Image logo;

    public InvoicePdf(IWebHostEnvironment environment)
    {
        // Free for students, non-profits and companies under the licence's revenue limit.
        QuestPDF.Settings.License = LicenseType.Community;
        // Windows fonts, because they include Arabic. A server without them falls back to another font instead of failing.
        QuestPDF.Settings.UseSystemFonts = true;
        QuestPDF.Settings.ThrowOnMissingFontFamilies = false;
        logo = Image.FromFile(Path.Combine(environment.WebRootPath, "legacy", "assets", "images", "invoice-logo.png"));
    }

    public byte[] Create(InvoiceData data, bool arabic)
    {
        var culture = CultureInfo.GetCultureInfo(arabic ? "ar-JO" : "en-GB");
        string T(string english, string translated) => arabic ? translated : english;
        // Numbers and codes keep their own direction inside Arabic text.
        string Ltr(string text) => arabic ? "\u2066" + text + "\u2069" : text;
        string Money(decimal amount) => arabic ? Ltr(amount.ToString("0.00", CultureInfo.InvariantCulture)) + " دينار" : amount.ToString("0.00", CultureInfo.InvariantCulture) + " JD";
        string Date(DateTime utc) => JordanTime.ToJordan(utc).ToString("d MMMM yyyy", culture);
        string Time(DateTime utc) => Ltr(JordanTime.ToJordan(utc).ToString("HH:mm", CultureInfo.InvariantCulture));

        var selling = data.ForSeller;
        var title = selling ? T("Sale statement", "كشف البيع") : T("Invoice", "فاتورة");
        var amount = selling ? data.NetAmount : data.Total;
        var state = selling
            ? data.PayoutStatus switch { "Paid" => T("Paid to you", "دُفع لك"), "Due" => T("Due to you", "مستحق لك"), _ => T("Payout pending", "لم يُستحق بعد") }
            : data.Paid ? T("Paid", "مدفوعة") : T("Payment pending", "بانتظار الدفع");
        var settled = selling ? data.PayoutStatus is "Paid" or "Due" : data.Paid;

        var lines = new List<(string Label, string Value)> { (selling ? T("Sale price", "سعر البيع") : T("Item price", "سعر القطعة"), Money(data.ItemPrice)) };
        if (selling)
        {
            var rate = data.ItemPrice > 0 ? Math.Round(data.Commission / data.ItemPrice * 100, 1).ToString("0.#", CultureInfo.InvariantCulture) + "%" : "";
            lines.Add((T("Nostalgia commission", "عمولة نوستالجيا") + (rate == "" ? "" : " (" + Ltr(rate) + ")"), "− " + Money(data.Commission)));
        }
        else
        {
            if (data.Discount > 0) lines.Add((T("Discount", "الخصم") + (data.CouponCode is null ? "" : " (" + Ltr(data.CouponCode) + ")"), "− " + Money(data.Discount)));
            lines.Add((T("Delivery", "التوصيل"), data.DeliveryFee == 0 ? T("Free", "مجاني") : Money(data.DeliveryFee)));
        }

        var journey = new List<(string Label, DateTime? At)>
        {
            (T("Ordered", "تم الطلب"), data.OrderedAt),
            // The seller is not told when or how the buyer paid.
            (T("Paid", "تم الدفع"), selling ? null : data.PaidAt),
            (selling ? T("Collected from you", "استُلمت منك") : T("Collected", "استُلمت من البائع"), data.PickedUpAt),
            (T("Delivered", "تم التوصيل"), data.DeliveredAt),
            (selling ? T("Buyer confirmed", "أكد المشتري") : T("You confirmed", "أكدت الاستلام"), data.CompletedAt)
        }.Where(step => step.At is not null).OrderBy(step => step.At).ToList();

        var facts = string.Join("  ·  ", new[]
        {
            string.IsNullOrWhiteSpace(data.CategoryName) ? null : arabic && data.CategoryKey is not null && Categories.TryGetValue(data.CategoryKey, out var category) ? category : data.CategoryName,
            Condition(data.ItemCondition, arabic),
            data.FromAuction ? selling ? T("Sold at auction", "بيعت في مزاد") : T("Won at auction", "فزت بها في مزاد") : T("Fixed price", "سعر ثابت")
        }.Where(fact => !string.IsNullOrWhiteSpace(fact)));

        return Document.Create(document => document.Page(page =>
        {
            page.Size(PageSizes.A4);
            page.DefaultTextStyle(style => style.FontFamily(Body).FontSize(10).FontColor(Ink).LineHeight(1.35f));
            if (arabic) page.ContentFromRightToLeft(); else page.ContentFromLeftToRight();

            TextStyle Heading(float size) => arabic ? TextStyle.Default.FontFamily(Body).FontSize(size * .9f).SemiBold() : TextStyle.Default.FontFamily(Serif).FontSize(size);
            void Label(IContainer box, string text) => box.Text(text).FontSize(8.5f).FontColor(GoldText).SemiBold();

            page.Header().Background(Burgundy).PaddingVertical(26).PaddingHorizontal(44).Row(row =>
            {
                row.RelativeItem().AlignMiddle().Width(150).Image(logo);
                row.AutoItem().AlignMiddle().Column(column =>
                {
                    column.Item().AlignRight(arabic).Text(title).Style(Heading(23)).FontColor(Cream);
                    column.Item().AlignRight(arabic).PaddingTop(2).Text(Ltr("#" + data.OrderNumber)).FontSize(9).FontColor("#D8C6BC");
                });
            });

            page.Content().PaddingHorizontal(44).PaddingVertical(26).Column(column =>
            {
                column.Spacing(20);

                // The answer first: how much, and whether it is settled
                column.Item().Background(Paper).Border(1).BorderColor(Line).CornerRadius(10).PaddingVertical(16).PaddingHorizontal(20).Row(row =>
                {
                    row.Spacing(20);
                    row.RelativeItem().AlignMiddle().Column(total =>
                    {
                        Label(total.Item(), selling ? T("You receive", "صافي المبلغ لك") : T("Total", "المجموع"));
                        total.Item().Text(Money(amount)).Style(Heading(27)).FontColor(Burgundy);
                    });
                    row.AutoItem().AlignMiddle().Column(status =>
                    {
                        status.Item().AlignRight(arabic).Background(settled ? "#E3EFE6" : "#F6ECDA").CornerRadius(10).PaddingVertical(4).PaddingHorizontal(12).Text(state).FontSize(10).SemiBold().FontColor(settled ? "#2F6646" : "#80560F");
                        status.Item().AlignRight(arabic).PaddingTop(5).Text(T("Completed on ", "اكتمل في ") + Date(data.CompletedAt)).FontSize(9).FontColor(Muted);
                    });
                });

                column.Item().Row(row =>
                {
                    row.Spacing(18);
                    void Party(string label, string name, params string?[] details) => row.RelativeItem().Column(party =>
                    {
                        Label(party.Item(), label);
                        party.Item().PaddingTop(3).Text(name).FontSize(11.5f).SemiBold();
                        foreach (var detail in details.Where(detail => !string.IsNullOrWhiteSpace(detail))) party.Item().Text(detail!).FontSize(9.5f).FontColor(Muted);
                    });
                    Party(T("Seller", "البائع"), data.SellerName, data.PickupPlace);
                    Party(T("Buyer", "المشتري"), data.BuyerName ?? T("Nostalgia buyer", "مشترٍ من نوستالجيا"), data.BuyerAddress, data.BuyerPhone is null ? null : Ltr(data.BuyerPhone), selling ? T("Their details stay private.", "بياناته تبقى خاصة.") : null);
                    if (data.CourierName is not null) Party(T("Delivered by", "وصّلها"), data.CourierName, T("Nostalgia courier", "مندوب نوستالجيا"));
                });

                column.Item().Border(1).BorderColor(Line).CornerRadius(10).Column(card =>
                {
                    card.Item().Padding(16).Row(item =>
                    {
                        item.Spacing(16);
                        if (data.ItemPhoto is not null) item.ConstantItem(72).Height(72).CornerRadius(8).Background("#F4EEE6").AlignCenter().AlignMiddle().Image(data.ItemPhoto).FitArea();
                        item.RelativeItem().AlignMiddle().Column(text =>
                        {
                            text.Item().Text(data.ItemTitle).FontSize(14).SemiBold().FontColor(Burgundy);
                            text.Item().PaddingTop(3).Text(facts).FontSize(9.5f).FontColor(Muted);
                        });
                    });
                    foreach (var (label, value) in lines)
                        card.Item().BorderTop(1).BorderColor(Line).PaddingHorizontal(16).PaddingVertical(9).Row(row => { row.RelativeItem().Text(label).FontColor(Muted); row.AutoItem().Text(value); });
                    card.Item().Background(Paper).CornerRadiusBottomLeft(10).CornerRadiusBottomRight(10).BorderTop(1.5f).BorderColor(Gold).PaddingHorizontal(16).PaddingVertical(12).Row(row =>
                    {
                        row.RelativeItem().AlignMiddle().Text(selling ? T("You receive", "صافي المبلغ لك") : T("Total", "المجموع")).FontSize(12).SemiBold();
                        row.AutoItem().Text(Money(amount)).FontSize(14).Bold().FontColor(Burgundy);
                    });
                });

                column.Item().Column(steps =>
                {
                    Label(steps.Item(), selling ? T("How the sale went", "مراحل البيع") : T("How it reached you", "كيف وصلتك"));
                    steps.Item().PaddingTop(9).Row(row =>
                    {
                        for (var i = 0; i < journey.Count; i++)
                        {
                            var (label, at) = journey[i]; var last = i == journey.Count - 1;
                            row.RelativeItem().Column(step =>
                            {
                                step.Item().Row(mark =>
                                {
                                    mark.ConstantItem(16).Height(16).Svg(CheckMark);
                                    if (!last) mark.RelativeItem().AlignMiddle().LineHorizontal(1.5f).LineColor(Gold);
                                });
                                step.Item().PaddingTop(6).Text(label).FontSize(9.5f).SemiBold();
                                step.Item().Text(Date(at!.Value)).FontSize(8.5f).FontColor(Muted);
                                step.Item().Text(Time(at.Value)).FontSize(8.5f).FontColor(Muted);
                            });
                        }
                    });
                });

                column.Item().Column(note =>
                {
                    Label(note.Item(), selling ? T("Your payout", "مستحقاتك") : T("Payment", "الدفع"));
                    note.Item().PaddingTop(3).Text(selling
                        ? data.PayoutStatus == "Paid" ? T("Nostalgia has paid you this amount.", "دفعت لك نوستالجيا هذا المبلغ.")
                            : data.PayoutStatus != "Due" ? T("This amount has not been marked as due yet.", "لم يُسجّل هذا المبلغ كمستحق بعد.")
                            : T("The buyer confirmed receipt, so Nostalgia now owes you this amount.", "أكد المشتري الاستلام، فأصبح هذا المبلغ مستحقًا لك من نوستالجيا.")
                        : data.PaymentMethod switch
                        {
                            "Cash on Delivery" => T("Cash, paid to the courier on delivery.", "نقدًا للمندوب عند الاستلام."),
                            PaymentService.PayPal => T("PayPal", "باي بال PayPal"),
                            PaymentService.CliQ => T("CliQ through the JoPACC sandbox. This was a test payment; no real money was transferred.", "كليك عبر بيئة JoPACC التجريبية. هذا دفع تجريبي ولم تُحوّل أموال حقيقية."),
                            "JoPACC Demo" => T("CliQ through JoPACC. This was a demo payment; no real money was transferred.", "كليك عبر JoPACC. هذا دفع تجريبي ولم تُحوّل أموال حقيقية."),
                            _ => data.PaymentMethod ?? "—"
                        });
                    if (data.PayoutReference is { } reference && data.PayoutSentAt is { } sentAt)
                        note.Item().PaddingTop(2).Text(text =>
                        {
                            text.Span(T("Transfer reference: ", "رقم الحوالة: "));
                            text.Span(Ltr(reference)).SemiBold();
                            text.Span(" · " + Date(sentAt));
                        });
                    if (selling) note.Item().Text(T("The delivery fee is paid by the buyer and is not part of your sale.", "رسوم التوصيل يدفعها المشتري وليست جزءًا من بيعتك.")).FontSize(9.5f).FontColor(Muted);
                });
            });

            page.Footer().PaddingHorizontal(44).PaddingBottom(26).Column(column =>
            {
                column.Item().LineHorizontal(1).LineColor(Line);
                column.Item().PaddingTop(12).Text(selling ? T("Thank you for giving it a new home.", "شكرًا لأنك منحت القطعة بيتًا جديدًا.") : T("Thank you for giving it a new story.", "شكرًا لأنك منحت القطعة حكاية جديدة.")).Style(Heading(13)).FontColor(Burgundy);
                column.Item().PaddingTop(3).Text(T("Questions? Write to us from Contact Us on Nostalgia and include the order number.", "لديك سؤال؟ راسلنا من صفحة تواصل معنا في نوستالجيا واذكر رقم الطلب.")).FontSize(8.5f).FontColor(Muted);
            });
        })).WithMetadata(new DocumentMetadata { Title = title + " " + data.OrderNumber, Author = "Nostalgia", Language = arabic ? "ar" : "en" }).GeneratePdf();
    }

    internal static string? Condition(string? value, bool arabic) => (value ?? "").Trim().ToLowerInvariant().Replace('-', ' ') switch
    {
        "" => null,
        "new" => arabic ? "جديدة" : "New",
        "like new" => arabic ? "كالجديدة" : "Like new",
        "excellent" => arabic ? "حالة ممتازة" : "Excellent condition",
        "very good" => arabic ? "حالة جيدة جدًا" : "Very good condition",
        "good" => arabic ? "حالة جيدة" : "Good condition",
        "fair" => arabic ? "حالة مقبولة" : "Fair condition",
        "poor" => arabic ? "حالة ضعيفة" : "Poor condition",
        _ => value!.Trim()
    };
}

internal static class InvoiceLayout
{
    /// <summary>Pushes text to the far edge of the page: right in English, left in Arabic.</summary>
    public static IContainer AlignRight(this IContainer box, bool arabic) => arabic ? box.AlignLeft() : box.AlignRight();
}
