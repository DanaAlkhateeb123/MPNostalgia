using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Services;

namespace Nostalgia_MVC.Controllers;

[ApiController, Authorize(Roles = AdminBootstrapper.UserRole), Route("api/payments")]
public sealed class PaymentsApiController(PaymentService payments, IConfiguration configuration) : ControllerBase
{
    [HttpGet("methods")]
    public IActionResult Methods() => Ok(new
    {
        joPaccCliQ = JoPaccGateway.IsEnabled(configuration),
        // The client ID is public: PayPal's button needs it in the page. The secret never leaves the server.
        payPal = PayPalGateway.IsEnabled(configuration) ? new { clientId = configuration["PayPal:ClientId"], currency = PayPalGateway.Currency, jodPerDollar = PayPalGateway.JodPerDollar(configuration), test = configuration["PayPal:BaseUrl"]!.Contains("sandbox", StringComparison.OrdinalIgnoreCase) } : null
    });

    /// <summary>Pays the order, or continues a payment that did not finish. It takes no card details: the amount comes from the order.</summary>
    [HttpPost("orders/{orderId:int}/pay")]
    public Task<IActionResult> Pay(int orderId, CancellationToken cancellationToken) => AnswerAsync(JoPaccGateway.IsEnabled(configuration), buyer => payments.PayWithCliQAsync(orderId, buyer, cancellationToken));

    [HttpPost("orders/{orderId:int}/paypal")]
    public Task<IActionResult> StartPayPal(int orderId, CancellationToken cancellationToken) => AnswerAsync(PayPalGateway.IsEnabled(configuration), buyer => payments.StartPayPalAsync(orderId, buyer, cancellationToken));

    [HttpPost("orders/{orderId:int}/paypal/capture")]
    public Task<IActionResult> CapturePayPal(int orderId, CancellationToken cancellationToken) => AnswerAsync(PayPalGateway.IsEnabled(configuration), buyer => payments.CapturePayPalAsync(orderId, buyer, cancellationToken));

    private async Task<IActionResult> AnswerAsync(bool enabled, Func<int, Task<PaymentService.Result?>> work)
    {
        if (!enabled) return Conflict(new { message = "Online payments are turned off." });
        var result = await work(int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!));
        if (result is null) return NotFound();
        if (result.Status == "Conflict") return Conflict(new { message = result.Message });
        var t = result.Transaction;
        return Ok(new { status = result.Status, message = result.Message, t?.Provider, t?.Reference, t?.MessageId, t?.ConfirmationId, t?.Amount, t?.CurrencyCode, t?.ChargedAmount, t?.ChargedCurrency, t?.CompletedAt });
    }
}
