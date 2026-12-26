using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;
using Nostalgia_MVC.Services;

namespace Nostalgia_MVC.Controllers;

/// <summary>Reading only: there is deliberately no way to change or delete an entry.</summary>
[ApiController, Authorize(Roles = AdminBootstrapper.AdminRole), Route("api/admin/audit-logs")]
public sealed class AuditLogsApiController(ApplicationDbContext db) : ControllerBase
{
    private const int LargestPage = 100, ExportLimit = 5000;

    [HttpGet]
    public async Task<IActionResult> List([FromQuery] string? category = null, [FromQuery] string? search = null, [FromQuery] string? range = null, [FromQuery] int page = 1, [FromQuery] int size = 20)
    {
        var rows = Filter(category, search, range);
        size = Math.Clamp(size, 1, LargestPage);
        var total = await rows.CountAsync();
        var pages = Math.Max(1, (int)Math.Ceiling(total / (double)size));
        page = Math.Clamp(page, 1, pages);
        var items = await rows.OrderByDescending(x => x.CreatedAt).ThenByDescending(x => x.AuditLogId).Skip((page - 1) * size).Take(size)
            .Select(x => new { id = x.AuditLogId, x.ActorName, x.Category, x.Action, x.TargetId, x.Target, x.Before, x.After, x.Details, x.IpAddress, x.CreatedAt }).ToListAsync();
        DateTime today = Start("today")!.Value, week = Start("7d")!.Value;
        var all = db.AuditLogs.AsNoTracking();
        return Ok(new
        {
            items, total, page, pages,
            summary = new
            {
                total = await all.CountAsync(), today = await all.CountAsync(x => x.CreatedAt >= today), week = await all.CountAsync(x => x.CreatedAt >= week),
                failedSignIns = await all.CountAsync(x => x.CreatedAt >= week && x.Action == "Sign-in failed")
            }
        });
    }

    [HttpGet("export")]
    public async Task<IActionResult> Export([FromQuery] string? category = null, [FromQuery] string? search = null, [FromQuery] string? range = null)
    {
        var rows = await Filter(category, search, range).OrderByDescending(x => x.CreatedAt).ThenByDescending(x => x.AuditLogId).Take(ExportLimit).ToListAsync();
        var csv = new StringBuilder("Time (Amman),Administrator,Section,Action,Item,Before,After,Details,IP address\r\n");
        foreach (var row in rows)
            csv.AppendJoin(',', new[] { JordanTime.ToJordan(row.CreatedAt).ToString("yyyy-MM-dd HH:mm:ss"), row.ActorName, row.Category, row.Action, row.Target, row.Before, row.After, row.Details, row.IpAddress }.Select(Cell)).Append("\r\n");
        // The mark at the start lets Excel read Arabic.
        return File(Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(csv.ToString())).ToArray(), "text/csv", $"nostalgia-audit-log-{JordanTime.Now:yyyy-MM-dd}.csv");
    }

    private IQueryable<AuditLog> Filter(string? category, string? search, string? range)
    {
        var rows = db.AuditLogs.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(category) && category != "all") rows = rows.Where(x => x.Category == category);
        if (Start(range) is { } start) rows = rows.Where(x => x.CreatedAt >= start);
        if (search?.Trim() is { Length: > 0 } text)
            rows = rows.Where(x => x.ActorName.Contains(text) || x.Action.Contains(text) || (x.Target != null && x.Target.Contains(text)) || (x.Details != null && x.Details.Contains(text)));
        return rows;
    }

    private static DateTime? Start(string? range) => range switch
    {
        "today" => JordanTime.ToUtc(JordanTime.Now.Date), "7d" => JordanTime.ToUtc(JordanTime.Now.Date.AddDays(-6)), "30d" => JordanTime.ToUtc(JordanTime.Now.Date.AddDays(-29)), _ => null
    };

    // Text that starts like a formula would run in Excel, so it is marked as text.
    private static string Cell(string? value)
    {
        value ??= "";
        if (value.Length > 0 && "=+-@\t\r".Contains(value[0])) value = "'" + value;
        return "\"" + value.Replace("\"", "\"\"") + "\"";
    }
}
