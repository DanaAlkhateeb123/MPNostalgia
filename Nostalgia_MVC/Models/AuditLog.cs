namespace Nostalgia_MVC.Models;

/// <summary>One thing an administrator did, or a sign-in to an administrator account. Rows are only ever added.</summary>
public sealed class AuditLog
{
    public long AuditLogId { get; set; }
    public int? ActorUserId { get; set; }
    // Copied, so the entry still reads the same after the account is renamed or removed.
    public string ActorName { get; set; } = "";
    public string Category { get; set; } = "";
    public string Action { get; set; } = "";
    public int? TargetId { get; set; }
    public string? Target { get; set; }
    public string? Before { get; set; }
    public string? After { get; set; }
    public string? Details { get; set; }
    public string? IpAddress { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
