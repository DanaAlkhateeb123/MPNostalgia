namespace Nostalgia_MVC.Models;

public sealed class EmailJob
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public int? NotificationId { get; set; }
    public Notification? Notification { get; set; }
    public string Kind { get; set; } = "notification";
    public string Status { get; set; } = "Pending";
    public int Attempts { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime NextAttemptAt { get; set; } = DateTime.UtcNow;
    public DateTime? LeaseUntil { get; set; }
    public Guid? LeaseId { get; set; }
    public DateTime? SentAt { get; set; }
    public string? ProtectedCode { get; set; }
    public DateTime? CodeExpiresAt { get; set; }
    public int CodeAttempts { get; set; }
    public DateTime? CodeConsumedAt { get; set; }
}
