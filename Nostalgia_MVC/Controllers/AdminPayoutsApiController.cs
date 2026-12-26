using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;
using Nostalgia_MVC.Services;

namespace Nostalgia_MVC.Controllers;

/// <summary>What Nostalgia owes the sellers. The administrator sends the money outside the site and writes the transfer down here.</summary>
[ApiController, Authorize(Roles = AdminBootstrapper.AdminRole), Route("api/admin/payouts")]
public sealed class AdminPayoutsApiController(ApplicationDbContext db, AuditTrail audit) : ControllerBase
{
    private const string PaidAction = "Seller paid", ReferenceLabel = "Transfer reference: ";
    public sealed record PaidInput(string? Reference);

    [HttpGet]
    public async Task<IActionResult> List([FromQuery] string? status = null, [FromQuery] string? search = null, [FromQuery] int page = 1, [FromQuery] int size = 10)
    {
        var all = db.Orders.AsNoTracking().Where(o => o.Payment != null);
        IQueryable<Order> due = all.Where(o => o.Payment!.SellerPayoutStatus == "Due"), paid = all.Where(o => o.Payment!.SellerPayoutStatus == "Paid");
        var showPaid = status == "paid";
        var rows = showPaid ? paid : due;
        if (search?.Trim() is { Length: > 0 } text)
            rows = rows.Where(o => o.OrderNumber.Contains(text) || (o.Seller.FirstName + " " + o.Seller.LastName).Contains(text)
                || db.AuditLogs.Any(a => a.Action == PaidAction && a.TargetId == o.OrderId && a.Details!.Contains(text)));
        size = Math.Clamp(size, 1, 100);
        var total = await rows.CountAsync();
        page = Math.Clamp(page, 1, Math.Max(1, (int)Math.Ceiling(total / (double)size)));
        // Whoever has waited longest comes first; paid sellers are shown newest first.
        rows = showPaid ? rows.OrderByDescending(o => db.AuditLogs.Where(a => a.Action == PaidAction && a.TargetId == o.OrderId).Max(a => (DateTime?)a.CreatedAt)).ThenByDescending(o => o.OrderId)
            : rows.OrderBy(o => o.Delivery!.BuyerConfirmedAt ?? o.CreatedAt).ThenBy(o => o.OrderId);
        var found = await rows.Skip((page - 1) * size).Take(size).Select(o => new
        {
            id = o.OrderId, o.OrderNumber, item = o.Listing.Title, amount = o.SellerAmount, seller = o.Seller.FirstName + " " + o.Seller.LastName, email = o.Seller.Email,
            phone = o.Delivery!.PickupDetails != null ? o.Delivery.PickupDetails.PhoneNumber : o.Seller.PhoneNumber,
            dueSince = o.Delivery!.BuyerConfirmedAt ?? o.CreatedAt,
            transfer = db.AuditLogs.Where(a => a.Action == PaidAction && a.TargetId == o.OrderId).OrderByDescending(a => a.AuditLogId).Select(a => new { a.CreatedAt, a.Details }).FirstOrDefault()
        }).ToListAsync();
        var items = found.Select(o => new { o.id, o.OrderNumber, o.item, o.amount, o.seller, o.email, o.phone, o.dueSince, paidAt = o.transfer?.CreatedAt, reference = Reference(o.transfer?.Details) });
        async Task<object> Sum(IQueryable<Order> group) => new { count = await group.CountAsync(), amount = await group.SumAsync(o => (decimal?)o.SellerAmount) ?? 0m };
        return Ok(new { items, total, page, summary = new { due = await Sum(due), paid = await Sum(paid) } });
    }

    [HttpPost("{orderId:int}/paid")]
    public async Task<IActionResult> MarkPaid(int orderId, PaidInput input)
    {
        var reference = string.Join(' ', (input.Reference ?? "").Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        if (reference.Length is < 3 or > 60) return BadRequest(new { message = "Write the transfer reference, from 3 to 60 characters." });
        var order = await db.Orders.AsNoTracking().Where(o => o.OrderId == orderId).Select(o => new { o.OrderNumber, o.SellerId, o.SellerAmount }).SingleOrDefaultAsync();
        if (order is null) return NotFound(new { message = "This order is no longer there." });
        await using var tx = await db.Database.BeginTransactionAsync();
        // Only an amount that is due can be paid, and only once, even when the button is pressed twice.
        if (await db.Payments.Where(p => p.OrderId == orderId && p.SellerPayoutStatus == "Due").ExecuteUpdateAsync(p => p.SetProperty(x => x.SellerPayoutStatus, "Paid")) == 0)
            return Conflict(new { message = "This amount is not due, or it was already marked as paid." });
        var amount = order.SellerAmount.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture);
        db.Notifications.Add(new Notification { UserId = order.SellerId, Category = "orders", NotificationType = "seller_paid", Title = "Your money was sent", Body = $"Nostalgia sent you {amount} JD for order #{order.OrderNumber}. {ReferenceLabel}{reference}", OrderId = orderId });
        await audit.AddAsync("Payments", PaidAction, orderId, "#" + order.OrderNumber, "Due", "Paid", $"{amount} JD · {ReferenceLabel}{reference}");
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return NoContent();
    }

    private static string? Reference(string? details)
    {
        var start = details?.IndexOf(ReferenceLabel, StringComparison.Ordinal) ?? -1;
        return start < 0 ? null : details![(start + ReferenceLabel.Length)..];
    }
}
