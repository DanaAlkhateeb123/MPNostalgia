using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;

namespace Nostalgia_MVC.Services;

/// <summary>How a transfer to a seller is written in the audit log, and how it is read back.</summary>
public static class SellerTransfer
{
    public const string PaidAction = "Seller paid", ReferenceLabel = "Transfer reference: ";

    public static string? Reference(string? details)
    {
        var start = details?.IndexOf(ReferenceLabel, StringComparison.Ordinal) ?? -1;
        return start < 0 ? null : details![(start + ReferenceLabel.Length)..];
    }

    public static async Task<(DateTime? SentAt, string? Reference)> ForOrderAsync(ApplicationDbContext db, int orderId)
    {
        var entry = await db.AuditLogs.AsNoTracking().Where(a => a.Action == PaidAction && a.TargetId == orderId).OrderByDescending(a => a.AuditLogId).Select(a => new { a.CreatedAt, a.Details }).FirstOrDefaultAsync();
        return (entry?.CreatedAt, Reference(entry?.Details));
    }
}
