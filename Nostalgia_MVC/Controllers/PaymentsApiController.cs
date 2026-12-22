using System.Data;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Controllers;

[ApiController, Authorize(Roles = AdminBootstrapper.UserRole), Route("api/payments")]
public sealed class PaymentsApiController(ApplicationDbContext db, IConfiguration configuration) : ControllerBase
{
    [HttpGet("methods")]
    public IActionResult Methods() => Ok(new { joPaccCliQ = configuration.GetValue<bool>("JoPacc:DemoEnabled") });

    [HttpPost("orders/{orderId:int}/simulate")]
    public async Task<IActionResult> Simulate(int orderId)
    {
        var buyerId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var payment = await db.Payments.Include(p => p.Order)
            .SingleOrDefaultAsync(p => p.OrderId == orderId && p.Order.BuyerId == buyerId);
        if (payment is null) return NotFound();
        if (!configuration.GetValue<bool>("JoPacc:DemoEnabled") || payment.PaymentMethod != "JoPACC Demo")
            return Conflict(new { message = "Only local JoPACC demo payments can be simulated." });
        if (payment.PaymentStatus == "Paid")
            return Ok(new { payment.PaymentStatus, payment.PaidAt, payment.Amount, payment.CurrencyCode, simulated = true });
        if (payment.PaymentStatus != "Pending" || payment.Order.Status != "Awaiting Payment")
            return Conflict(new { message = "This order is not waiting for payment." });

        payment.PaymentStatus = "Paid";
        payment.PaidAt = DateTime.UtcNow;
        payment.ProviderReference = $"DEMO-{Guid.NewGuid():N}";
        payment.Order.Status = "Order Confirmed";
        db.OrderTrackingEvents.Add(new OrderTrackingEvent {
            OrderId = payment.OrderId, Status = "Order Confirmed",
            Description = "Demo payment completed. The order is ready for seller preparation.",
            EventAt = payment.PaidAt.Value, RecordedByUserId = buyerId
        });
        db.Notifications.Add(new Notification {
            UserId = payment.Order.SellerId, Category = "selling", NotificationType = "seller_order_received",
            Title = "New Order Received", Body = $"Demo payment for order #{payment.Order.OrderNumber} is complete. Please prepare the item for pickup.",
            OrderId = payment.OrderId
        });
        await db.SaveChangesAsync();
        await transaction.CommitAsync();
        return Ok(new { payment.PaymentStatus, payment.PaidAt, payment.Amount, payment.CurrencyCode, simulated = true });
    }
}
