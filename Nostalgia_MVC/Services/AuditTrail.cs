using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Services;

/// <summary>Writes down what administrators do.</summary>
public sealed class AuditTrail(ApplicationDbContext db, IHttpContextAccessor http, ILogger<AuditTrail> logger)
{
    /// <summary>Adds the entry without saving it: the next save writes the change and its entry together, or neither.</summary>
    public async Task AddAsync(string category, string action, int? targetId = null, string? target = null, string? before = null, string? after = null, string? details = null)
    {
        int? actorId = int.TryParse(http.HttpContext?.User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;
        var actor = actorId is null ? null : await db.Users.AsNoTracking().Where(u => u.Id == actorId).Select(u => u.FirstName + " " + u.LastName).SingleOrDefaultAsync();
        db.AuditLogs.Add(Entry(actorId, actor, category, action, targetId, target, before, after, details));
    }

    /// <summary>For signing in and out. Never stands in the way of it: a failure is only logged.</summary>
    public async Task SecurityAsync(NostalgiaUser administrator, string action, string? details = null)
    {
        var entry = Entry(administrator.Id, $"{administrator.FirstName} {administrator.LastName}", "Security", action, null, null, null, null, details);
        try
        {
            db.AuditLogs.Add(entry);
            await db.SaveChangesAsync();
        }
        catch (Exception exception) when (exception is DbUpdateException or InvalidOperationException)
        {
            db.Entry(entry).State = EntityState.Detached;
            logger.LogError(exception, "The audit entry {Action} could not be saved.", action);
        }
    }

    private AuditLog Entry(int? actorId, string? actor, string category, string action, int? targetId, string? target, string? before, string? after, string? details)
    {
        var address = http.HttpContext?.Connection.RemoteIpAddress;
        if (address is { IsIPv4MappedToIPv6: true }) address = address.MapToIPv4();
        return new AuditLog
        {
            ActorUserId = actorId, ActorName = Cut(actor?.Trim(), 160) is { Length: > 0 } name ? name : "Unknown",
            Category = category, Action = action, TargetId = targetId, Target = Cut(target?.Trim(), 200),
            Before = Cut(before, 60), After = Cut(after, 60), Details = Cut(details?.Trim(), 500) is { Length: > 0 } text ? text : null,
            IpAddress = address is null ? null : System.Net.IPAddress.IsLoopback(address) ? "127.0.0.1" : address.ToString()
        };
    }

    private static string? Cut(string? value, int length) => value is null || value.Length <= length ? value : value[..(length - 1)] + "…";
}
