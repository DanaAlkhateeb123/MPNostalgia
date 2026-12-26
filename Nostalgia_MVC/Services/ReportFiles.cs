using System.Globalization;
using System.IO.Compression;
using System.Text;
using System.Xml;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace Nostalgia_MVC.Services;

/// <summary>Turns a report into a file: an Excel sheet to work with, or a PDF to print.</summary>
public sealed class ReportFiles
{
    private const string Burgundy = "#432421", GoldText = "#86602C", Ink = "#2B2422", Muted = "#6F635C", Line = "#E9E1D6", Paper = "#FBF8F4", Cream = "#EAD7AD";
    private static readonly string[] Body = ["Segoe UI", "Lato"];
    private readonly Image logo;

    public ReportFiles(IWebHostEnvironment environment)
    {
        // The same settings as the invoices.
        QuestPDF.Settings.License = LicenseType.Community;
        QuestPDF.Settings.UseSystemFonts = true;
        QuestPDF.Settings.ThrowOnMissingFontFamilies = false;
        logo = Image.FromFile(Path.Combine(environment.WebRootPath, "legacy", "assets", "images", "invoice-logo.png"));
    }

    private static string Left(ReportTable report) => report.Found > report.Rows.Length
        ? report.Arabic ? $"يعرض أول {report.Rows.Length} من {report.Found}. اختر فترة أقصر لرؤية الباقي." : $"Shows the first {report.Rows.Length} of {report.Found}. Choose a shorter period to see the rest." : "";

    public static string Text(object? value, ReportValue kind, bool arabic) => value switch
    {
        null or "" => "—",
        DateTime date => date.ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture),
        decimal money when kind == ReportValue.Money => money.ToString("#,##0.00", CultureInfo.InvariantCulture) + (arabic ? " دينار" : " JD"),
        IFormattable number => number.ToString(kind == ReportValue.Number ? "#,##0" : null, CultureInfo.InvariantCulture),
        _ => value.ToString()!
    };

    public byte[] Pdf(ReportTable report)
    {
        var arabic = report.Arabic; string T(string english, string translated) => arabic ? translated : english;
        // Numbers and dates keep their own direction inside Arabic text.
        string Show(object? value, ReportValue kind) => arabic && value is DateTime ? "\u2066" + Text(value, kind, arabic) + "\u2069" : Text(value, kind, arabic);
        // With many columns the unit moves to the column name and the time is left out, so words stay whole.
        var wide = report.Columns.Length > 9; var size = wide ? 6.8f : 8.5f; var gap = wide ? 3 : 5;
        string Cell(object? value, ReportValue kind) => wide && value is decimal money ? money.ToString("#,##0.00", CultureInfo.InvariantCulture) : wide && value is DateTime date ? date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) : Show(value, kind);
        return Document.Create(document => document.Page(page =>
        {
            page.Size(PageSizes.A4.Landscape());
            page.DefaultTextStyle(style => style.FontFamily(Body).FontSize(size).FontColor(Ink).LineHeight(1.3f));
            if (arabic) page.ContentFromRightToLeft(); else page.ContentFromLeftToRight();
            page.Header().ShowOnce().Background(Burgundy).PaddingVertical(20).PaddingHorizontal(36).Row(row =>
            {
                row.RelativeItem().AlignMiddle().Width(130).Image(logo);
                row.AutoItem().AlignMiddle().Column(column =>
                {
                    column.Item().AlignRight(arabic).Text(report.Title).FontSize(19).SemiBold().FontColor(Cream);
                    column.Item().AlignRight(arabic).Text(report.Period).FontSize(10).FontColor("#D8C6BC");
                });
            });
            page.Content().PaddingHorizontal(36).PaddingVertical(18).Column(column =>
            {
                column.Spacing(14);
                column.Item().Text(report.Filters).FontSize(9.5f).FontColor(Muted);
                column.Item().Row(row =>
                {
                    row.Spacing(12);
                    foreach (var (label, value, kind) in report.Totals)
                        row.RelativeItem().Background(Paper).Border(1).BorderColor(Line).CornerRadius(8).PaddingVertical(10).PaddingHorizontal(14).Column(total =>
                        {
                            total.Item().Text(label).FontSize(8.5f).SemiBold().FontColor(GoldText);
                            total.Item().Text(Show(value, kind)).FontSize(16).SemiBold().FontColor(Burgundy);
                        });
                });
                if (report.Rows.Length == 0) { column.Item().PaddingVertical(30).AlignCenter().Text(T("Nothing was found for these choices.", "لا توجد نتائج لهذه الاختيارات.")).FontSize(12).FontColor(Muted); return; }
                column.Item().Table(table =>
                {
                    table.ColumnsDefinition(widths => { foreach (var c in report.Columns) widths.RelativeColumn(c.Key switch { "number" => 2.95f, "item" or "title" => 2.4f, "email" => 2.2f, "buyer" or "seller" or "name" or "winner" or "location" => 1.5f, "category" or "status" or "commission" => 1.35f, _ => c.Kind == ReportValue.Date ? 1.4f : 1.15f }); });
                    table.Header(header => { foreach (var c in report.Columns) header.Cell().Background("#F1E8DB").PaddingVertical(7).PaddingHorizontal(gap).Text(c.Name(arabic) + (wide && c.Kind == ReportValue.Money ? T(" (JD)", " (دينار)") : "")).SemiBold().FontColor(Burgundy); });
                    foreach (var row in report.Rows)
                        for (var i = 0; i < row.Length; i++)
                            table.Cell().ShowEntire().BorderBottom(.5f).BorderColor(Line).PaddingVertical(6).PaddingHorizontal(gap).Text(Cell(row[i], report.Columns[i].Kind));
                });
                if (Left(report) is { Length: > 0 } left) column.Item().Text(left).FontColor(Muted);
            });
            page.Footer().PaddingHorizontal(36).PaddingBottom(16).Row(row =>
            {
                row.RelativeItem().Text(T("Made on ", "تاريخ الإنشاء: ") + (arabic ? "\u2066" : "") + JordanTime.Now.ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture) + (arabic ? "\u2069" : "") + T(" (Jordan time)", " (بتوقيت الأردن)")).FontColor(Muted);
                row.AutoItem().Text(text => { text.DefaultTextStyle(style => style.FontColor(Muted)); text.Span(T("Page ", "صفحة ")); text.CurrentPageNumber(); text.Span(T(" of ", " من ")); text.TotalPages(); });
            });
        })).WithMetadata(new DocumentMetadata { Title = report.Title, Author = "Nostalgia", Language = arabic ? "ar" : "en" }).GeneratePdf();
    }

    /// <summary>A plain workbook with one sheet. Text is stored as text, so nothing a member typed can run as a formula.</summary>
    public byte[] Excel(ReportTable report)
    {
        using var file = new MemoryStream();
        using (var zip = new ZipArchive(file, ZipArchiveMode.Create, true))
        {
            void Part(string name, string xml) { using var stream = zip.CreateEntry(name).Open(); stream.Write(Encoding.UTF8.GetBytes("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>" + xml)); }
            Part("[Content_Types].xml", "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/><Override PartName=\"/xl/worksheets/sheet1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/><Override PartName=\"/xl/styles.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml\"/></Types>");
            Part("_rels/.rels", "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"xl/workbook.xml\"/></Relationships>");
            Part("xl/_rels/workbook.xml.rels", "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet1.xml\"/><Relationship Id=\"rId2\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles\" Target=\"styles.xml\"/></Relationships>");
            Part("xl/workbook.xml", $"<workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"><sheets><sheet name=\"{Safe(report.Title)}\" sheetId=\"1\" r:id=\"rId1\"/></sheets></workbook>");
            // Cell styles: 0 plain, 1 title, 2 column name, 3 money, 4 date, 5 whole number, 6 small label
            Part("xl/styles.xml", "<styleSheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><numFmts count=\"2\"><numFmt numFmtId=\"164\" formatCode=\"#,##0.00\"/><numFmt numFmtId=\"165\" formatCode=\"yyyy\\-mm\\-dd\\ hh:mm\"/></numFmts><fonts count=\"4\"><font><sz val=\"11\"/><name val=\"Calibri\"/></font><font><b/><sz val=\"16\"/><color rgb=\"FF432421\"/><name val=\"Calibri\"/></font><font><b/><sz val=\"11\"/><color rgb=\"FFFFFFFF\"/><name val=\"Calibri\"/></font><font><sz val=\"11\"/><color rgb=\"FF6F635C\"/><name val=\"Calibri\"/></font></fonts><fills count=\"3\"><fill><patternFill patternType=\"none\"/></fill><fill><patternFill patternType=\"gray125\"/></fill><fill><patternFill patternType=\"solid\"><fgColor rgb=\"FF432421\"/></patternFill></fill></fills><borders count=\"1\"><border/></borders><cellStyleXfs count=\"1\"><xf/></cellStyleXfs><cellXfs count=\"7\"><xf/><xf fontId=\"1\" applyFont=\"1\"/><xf fontId=\"2\" fillId=\"2\" applyFont=\"1\" applyFill=\"1\"/><xf numFmtId=\"164\" applyNumberFormat=\"1\"/><xf numFmtId=\"165\" applyNumberFormat=\"1\"/><xf numFmtId=\"3\" applyNumberFormat=\"1\"/><xf fontId=\"3\" applyFont=\"1\"/></cellXfs></styleSheet>");
            using var sheet = new StreamWriter(zip.CreateEntry("xl/worksheets/sheet1.xml").Open(), new UTF8Encoding(false));
            var headerRow = 5 + report.Totals.Length + 1;
            sheet.Write($"<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><sheetViews><sheetView workbookViewId=\"0\"{(report.Arabic ? " rightToLeft=\"1\"" : "")}><pane ySplit=\"{headerRow}\" topLeftCell=\"A{headerRow + 1}\" activePane=\"bottomLeft\" state=\"frozen\"/></sheetView></sheetViews><cols>");
            for (var i = 0; i < report.Columns.Length; i++)
            {
                var longest = report.Rows.Take(500).Select(r => Text(r[i], report.Columns[i].Kind, false).Length).Append(report.Columns[i].Name(report.Arabic).Length + 3).Max();
                sheet.Write($"<col min=\"{i + 1}\" max=\"{i + 1}\" width=\"{Math.Clamp(longest + 2, i == 0 ? 22 : 11, 46)}\" customWidth=\"1\"/>");
            }
            sheet.Write("</cols><sheetData>");
            var number = 0;
            void Row(params (object? Value, int Style)[] cells)
            {
                number++; sheet.Write($"<row r=\"{number}\">");
                for (var i = 0; i < cells.Length; i++)
                {
                    var (value, style) = cells[i]; var place = Column(i) + number;
                    if (value is null or "") continue;
                    if (value is string text) sheet.Write($"<c r=\"{place}\" s=\"{style}\" t=\"inlineStr\"><is><t xml:space=\"preserve\">{Safe(text)}</t></is></c>");
                    else sheet.Write(string.Create(CultureInfo.InvariantCulture, $"<c r=\"{place}\" s=\"{style}\"><v>{(value is DateTime date ? date.ToOADate() : value)}</v></c>"));
                }
                sheet.Write("</row>");
            }
            static int Style(ReportValue kind) => kind switch { ReportValue.Money => 3, ReportValue.Date => 4, ReportValue.Number => 5, _ => 0 };
            Row((report.Title, 1)); Row((report.Period, 6)); Row((report.Filters, 6)); Row((Left(report), 6)); 
            foreach (var (label, value, kind) in report.Totals) Row((label + (kind == ReportValue.Money ? report.Arabic ? " (دينار)" : " (JD)" : ""), 0), (value, Style(kind)));
            Row();
            Row([.. report.Columns.Select(c => ((object?)(c.Name(report.Arabic) + (c.Kind == ReportValue.Money ? report.Arabic ? " (دينار)" : " (JD)" : "")), 2))]);
            foreach (var row in report.Rows) Row([.. row.Select((value, i) => (value, Style(report.Columns[i].Kind)))]);
            sheet.Write("</sheetData>");
            if (report.Rows.Length > 0) sheet.Write($"<autoFilter ref=\"A{headerRow}:{Column(report.Columns.Length - 1)}{number}\"/>");
            sheet.Write("</worksheet>");
        }
        return file.ToArray();
    }

    private static string Column(int index) => ((char)('A' + index)).ToString();
    private static string Safe(string text) => System.Security.SecurityElement.Escape(string.Concat(text.Where(XmlConvert.IsXmlChar)));
}
