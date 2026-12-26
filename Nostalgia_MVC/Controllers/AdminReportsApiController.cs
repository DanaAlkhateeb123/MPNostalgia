using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Services;

namespace Nostalgia_MVC.Controllers;

[ApiController, Authorize(Roles = "ADMIN"), Route("api/admin/reports")]
public sealed class AdminReportsApiController(AdminReportService reports, ReportFiles files, AuditTrail audit, ApplicationDbContext db) : ControllerBase
{
    [HttpGet("options")]
    public async Task<IActionResult> Options(CancellationToken cancellationToken) => Ok(await reports.OptionsAsync(cancellationToken));

    /// <summary>The totals and the first rows, so the administrator sees what the file will hold.</summary>
    [HttpGet("preview")]
    public async Task<IActionResult> Preview([FromQuery] AdminReportService.Request request, CancellationToken cancellationToken)
    {
        var (table, error) = await reports.BuildAsync(request, cancellationToken);
        if (table is null) return BadRequest(new { message = error });
        return Ok(new
        {
            found = table.Found, limit = AdminReportService.MostRows, title = table.Title, period = table.Period, filters = table.Filters,
            totals = table.Totals.Select(t => new { label = t.Label, value = ReportFiles.Text(t.Value, t.Kind, table.Arabic) }),
            columns = table.Columns.Select(c => c.Name(table.Arabic)),
            rows = table.Rows.Take(5).Select(row => row.Select((value, i) => ReportFiles.Text(value, table.Columns[i].Kind, table.Arabic)))
        });
    }

    [HttpGet("download")]
    public async Task<IActionResult> Download([FromQuery] AdminReportService.Request request, [FromQuery] string? format, CancellationToken cancellationToken)
    {
        if (format is not ("xlsx" or "pdf")) return BadRequest(new { message = "Choose Excel or PDF." });
        var (table, error) = await reports.BuildAsync(request, cancellationToken);
        if (table is null) return BadRequest(new { message = error });
        var file = format == "pdf" ? files.Pdf(table) : files.Excel(table);
        var (english, _) = table.Arabic ? await reports.BuildAsync(request with { Language = "en" }, cancellationToken) : (table, null);
        await audit.AddAsync("Reports", "Report downloaded", null, english!.Title, details: $"{(format == "pdf" ? "PDF" : "Excel")} · {english.Period} · {english.Found} rows");
        await db.SaveChangesAsync(cancellationToken);
        Response.Headers.CacheControl = "no-store";
        return File(file, format == "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", $"nostalgia-{request.Type}-{JordanTime.Now:yyyy-MM-dd}.{format}");
    }
}
