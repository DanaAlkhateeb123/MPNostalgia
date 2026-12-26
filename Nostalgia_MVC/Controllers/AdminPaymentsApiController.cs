using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;
using Nostalgia_MVC.Services;

namespace Nostalgia_MVC.Controllers;

/// <summary>Reading only: a payment changes through JoPACC or PayPal, never by hand.</summary>
[ApiController, Authorize(Roles = AdminBootstrapper.AdminRole), Route("api/admin/payments")]
public sealed class AdminPaymentsApiController(ApplicationDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List([FromQuery] string? status = null, [FromQuery] string? search = null, [FromQuery] string? range = null, [FromQuery] string? provider = null, [FromQuery] int page = 1, [FromQuery] int size = 20)
    {
        // A payment that never finished cannot finish any more once its order is cancelled.
        var all = db.PaymentTransactions.AsNoTracking();
        IQueryable<PaymentTransaction> succeeded = all.Where(t => t.Status == "Succeeded"), pending = all.Where(t => t.Status == "Pending" && t.Payment.Order.Status != "Cancelled"),
            failed = all.Where(t => t.Status == "Failed" || t.Status == "Pending" && t.Payment.Order.Status == "Cancelled");
        var rows = status switch { "succeeded" => succeeded, "pending" => pending, "failed" => failed, _ => all };
        var today = JordanTime.Now.Date;
        DateTime? start = range switch { "today" => JordanTime.ToUtc(today), "7d" => JordanTime.ToUtc(today.AddDays(-6)), "30d" => JordanTime.ToUtc(today.AddDays(-29)), _ => null };
        if (start is { } from) rows = rows.Where(t => t.CreatedAt >= from);
        if (!string.IsNullOrEmpty(provider) && provider != "all") rows = rows.Where(t => t.Provider == provider);
        if (search?.Trim() is { Length: > 0 } text)
            rows = rows.Where(t => t.Reference.Contains(text) || (t.MessageId != null && t.MessageId.Contains(text)) || (t.ConfirmationId != null && t.ConfirmationId.Contains(text))
                || t.Payment.Order.OrderNumber.Contains(text) || (t.Payment.Order.Buyer.FirstName + " " + t.Payment.Order.Buyer.LastName).Contains(text));
        size = Math.Clamp(size, 1, 100);
        var total = await rows.CountAsync();
        var pages = Math.Max(1, (int)Math.Ceiling(total / (double)size));
        page = Math.Clamp(page, 1, pages);
        var items = await rows.OrderByDescending(t => t.CreatedAt).ThenByDescending(t => t.PaymentTransactionId).Skip((page - 1) * size).Take(size).Select(t => new
        {
            id = t.PaymentTransactionId, t.Provider, t.ChargedAmount, t.ChargedCurrency, t.Reference, t.MessageId, t.ConfirmationId, t.Amount, t.CurrencyCode, t.CreatedAt, t.CompletedAt,
            status = t.Status == "Pending" && t.Payment.Order.Status == "Cancelled" ? "Failed" : t.Status,
            reason = t.Status == "Pending" && t.Payment.Order.Status == "Cancelled" ? "The order was cancelled before the payment finished." : t.FailureReason,
            refundAmount = t.Status == "Succeeded" ? t.Payment.RefundAmount : 0m, refundStatus = t.Payment.RefundStatus, refundId = t.Provider == PaymentService.PayPal ? t.InstructionId : null,
            t.Payment.Order.OrderNumber, buyer = t.Payment.Order.Buyer.FirstName + " " + t.Payment.Order.Buyer.LastName
        }).ToListAsync();
        async Task<object> Sum(IQueryable<PaymentTransaction> group) => new { count = await group.CountAsync(), amount = await group.SumAsync(t => (decimal?)t.Amount) ?? 0m };
        return Ok(new { items, total, page, pages, summary = new { all = await Sum(all), succeeded = await Sum(succeeded), pending = await Sum(pending), failed = await Sum(failed) } });
    }
}
