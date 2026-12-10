using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Controllers;

[ApiController, Authorize(Roles = AdminBootstrapper.UserRole), Route("api/payments")]
public sealed class PaymentsApiController(ApplicationDbContext db) : ControllerBase
{
    [HttpPost("orders/{orderId:int}/simulate")]
    public async Task<IActionResult> Simulate(int orderId)
    {
        var buyerId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var payment = await db.Payments.Include(p => p.Order).SingleOrDefaultAsync(p => p.OrderId == orderId && p.Order.BuyerId == buyerId);
        if (payment is null) return NotFound();
        if (payment.PaymentMethod != "Simulated") return Conflict(new { message = "Only explicitly simulated development payments can be completed here." });
        if (payment.PaymentStatus != "Pending") return Conflict(new { message = "This payment is no longer pending." });
        if (payment.Order.Status != "Awaiting Payment") return Conflict(new { message = "This order is not waiting for payment." });
        payment.PaymentStatus = "Paid"; payment.PaidAt = DateTime.UtcNow; payment.ProviderReference = $"SIM-{Guid.NewGuid():N}";
        payment.Order.Status = "Order Confirmed";
        db.OrderTrackingEvents.Add(new OrderTrackingEvent { OrderId = payment.OrderId, Status = "Order Confirmed", Description = "Payment confirmed. The order is ready for seller preparation.", EventAt = payment.PaidAt.Value, RecordedByUserId = buyerId });
        db.Notifications.Add(new Notification { UserId = payment.Order.SellerId, Category = "selling", NotificationType = "seller_order_received", Title = "Paid order ready", Body = $"Payment for order #{payment.Order.OrderNumber} is confirmed. Please prepare the item for pickup.", OrderId = payment.OrderId });
        await db.SaveChangesAsync();
        return Ok(new { payment.PaymentStatus, payment.PaidAt, payment.Amount, payment.CurrencyCode, simulated = true });
    }
}
