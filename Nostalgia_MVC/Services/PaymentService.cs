using System.Data;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Services;

/// <summary>Pays an order through JoPACC (CliQ) or PayPal. An order counts as paid only after the server itself saw the confirmation.</summary>
public sealed class PaymentService(ApplicationDbContext db, JoPaccGateway gateway, PayPalGateway payPal, IConfiguration configuration)
{
    public const string CliQ = "JoPACC CliQ", PayPal = "PayPal";
    private const string TryAgain = " Your order is saved, and you can try the payment again from Buying.";
    private static readonly TimeSpan Turn = TimeSpan.FromMinutes(2);

    public sealed record Result(string Status, string Message, PaymentTransaction? Transaction = null);

    /// <summary>JoPACC: request, status check and confirmation in one go.</summary>
    public Task<Result?> PayWithCliQAsync(int orderId, int buyerId, CancellationToken ct) => RunAsync(orderId, buyerId, CliQ, ContinueAsync, ct);

    /// <summary>Gives the PayPal order that the buyer approves in PayPal's window.</summary>
    public Task<Result?> StartPayPalAsync(int orderId, int buyerId, CancellationToken ct) => RunAsync(orderId, buyerId, PayPal, StartPayPalAsync, ct);

    /// <summary>Takes the payment that the buyer approved.</summary>
    public Task<Result?> CapturePayPalAsync(int orderId, int buyerId, CancellationToken ct) => RunAsync(orderId, buyerId, PayPal, CapturePayPalAsync, ct);

    private async Task<Result?> RunAsync(int orderId, int buyerId, string method, Func<PaymentTransaction, string, Task<Result>> work, CancellationToken ct)
    {
        var payment = await db.Payments.Include(p => p.Order).SingleOrDefaultAsync(p => p.OrderId == orderId && p.Order.BuyerId == buyerId, ct);
        if (payment is null) return null;
        var transaction = await db.PaymentTransactions.Where(t => t.PaymentId == payment.PaymentId && t.Status != "Failed").SingleOrDefaultAsync(ct);
        if (payment.PaymentStatus == "Paid") return new("Succeeded", "This order is already paid.", transaction);
        if ((payment.PaymentMethod != method && !(method == CliQ && payment.PaymentMethod == "JoPACC Demo")) || payment.PaymentStatus != "Pending" || payment.Order.Status != "Awaiting Payment")
            return new("Conflict", "This order is not waiting for payment.");

        var now = DateTime.UtcNow;
        if (transaction is null)
        {
            transaction = new PaymentTransaction { PaymentId = payment.PaymentId, Provider = method, Reference = $"NOS-{Guid.NewGuid():N}", Amount = payment.Amount, CurrencyCode = payment.CurrencyCode, ChargedAmount = method == PayPal ? PayPalGateway.ToDollars(payment.Amount, configuration) : payment.Amount, ChargedCurrency = method == PayPal ? PayPalGateway.Currency : payment.CurrencyCode, LockedUntil = now + Turn };
            db.PaymentTransactions.Add(transaction);
            // The database allows one open transaction for a payment, so of two clicks at once only one continues.
            try { await db.SaveChangesAsync(ct); }
            catch (DbUpdateException ex) when (ex.InnerException is Microsoft.Data.SqlClient.SqlException { Number: 2601 or 2627 }) { return Busy; }
        }
        else
        {
            var taken = await db.PaymentTransactions.Where(t => t.PaymentTransactionId == transaction.PaymentTransactionId && (t.LockedUntil == null || t.LockedUntil < now))
                .ExecuteUpdateAsync(s => s.SetProperty(t => t.LockedUntil, now + Turn), ct);
            if (taken == 0) return Busy;
            await db.Entry(transaction).ReloadAsync(ct);
        }

        // Closing the page does not stop a payment half way.
        try { return await work(transaction, payment.Order.OrderNumber); }
        finally { await db.PaymentTransactions.Where(t => t.PaymentTransactionId == transaction.PaymentTransactionId).ExecuteUpdateAsync(s => s.SetProperty(t => t.LockedUntil, (DateTime?)null)); }
    }

    /// <summary>Sends the money of a cancelled PayPal order back to the buyer. True once PayPal says it is done; otherwise the refund stays pending and PaymentRefundService tries again.</summary>
    public async Task<bool> RefundAsync(int paymentId)
    {
        if (!PayPalGateway.IsEnabled(configuration)) return false;
        var ct = CancellationToken.None; var now = DateTime.UtcNow;
        var taken = await Refundable(db).Where(t => t.PaymentId == paymentId && (t.LockedUntil == null || t.LockedUntil < now))
            .ExecuteUpdateAsync(s => s.SetProperty(t => t.LockedUntil, now + Turn), ct);
        if (taken == 0) return false;
        db.ChangeTracker.Clear();
        var transaction = await db.PaymentTransactions.Include(t => t.Payment).ThenInclude(p => p.Order).SingleAsync(t => t.PaymentId == paymentId && t.Status == "Succeeded", ct);
        try
        {
            // The dollars go back in the same proportion as the dinars, so a later change of rate makes no difference.
            var payment = transaction.Payment;
            var dollars = payment.RefundAmount >= payment.Amount ? transaction.ChargedAmount : decimal.Round(transaction.ChargedAmount * payment.RefundAmount / payment.Amount, 2, MidpointRounding.AwayFromZero);
            var answer = transaction.InstructionId is { } known ? await payPal.GetRefundAsync(known, ct) : await payPal.RefundAsync(transaction.ConfirmationId!, dollars, transaction.Reference, transaction.RequestKey, ct);
            transaction.InstructionId ??= answer.OrderId;
            transaction.UpdatedAt = DateTime.UtcNow;
            transaction.FailureReason = answer.State == PayPalGateway.State.Refunded ? null : answer.Problem ?? "PayPal is still working on this refund.";
            if (answer.State == PayPalGateway.State.Refunded) await RefundedAsync(transaction, ct);
            await db.SaveChangesAsync(ct);
            return answer.State == PayPalGateway.State.Refunded;
        }
        finally { await db.PaymentTransactions.Where(t => t.PaymentTransactionId == transaction.PaymentTransactionId).ExecuteUpdateAsync(s => s.SetProperty(t => t.LockedUntil, (DateTime?)null)); }
    }

    public static IQueryable<PaymentTransaction> Refundable(ApplicationDbContext db) => db.PaymentTransactions.Where(t => t.Provider == PayPal && t.Status == "Succeeded" && t.ConfirmationId != null
        && t.Payment.RefundStatus == "Pending" && t.Payment.RefundAmount > 0 && t.Payment.Order.Status == "Cancelled");

    private async Task RefundedAsync(PaymentTransaction transaction, CancellationToken ct)
    {
        var payment = transaction.Payment; var order = payment.Order;
        payment.RefundStatus = payment.PaymentStatus = "Refunded";
        payment.RefundedAt = DateTime.UtcNow;
        var kept = order.CancellationFee > 0 ? $" Nostalgia kept its commission of {order.CancellationFee:0.00} JOD." : "";
        var cancelled = await db.OrderTrackingEvents.Where(e => e.OrderId == order.OrderId && e.Status == "Cancelled").OrderByDescending(e => e.EventAt).FirstOrDefaultAsync(ct);
        if (cancelled is not null) cancelled.Description = $"The order was cancelled and {payment.RefundAmount:0.00} JOD went back to the buyer through PayPal.{kept}";
        db.Notifications.Add(new Notification { UserId = order.BuyerId, Category = "orders", NotificationType = "refund_sent", Title = "Your money was sent back", Body = $"Order #{order.OrderNumber} was cancelled and {payment.RefundAmount:0.00} JOD was sent back to your PayPal account.{kept}", OrderId = order.OrderId });
    }

    private static Result Busy => new("Pending", "This payment is already being processed. Check it again in a moment.");

    private async Task<Result> ContinueAsync(PaymentTransaction transaction, string orderNumber)
    {
        var ct = CancellationToken.None;
        if (transaction.ConfirmationId is null)
        {
            if (transaction.MessageId is null)
            {
                var started = await gateway.InitiateAsync(transaction.Amount, transaction.CurrencyCode, transaction.Reference, $"Nostalgia order {orderNumber}", transaction.RequestKey, ct);
                if (started.Outcome == JoPaccGateway.Outcome.Rejected) return await FailAsync(transaction, started.Problem!);
                if (started.MessageId is null) return await WaitAsync(transaction, started.Problem);
                transaction.MessageId = started.MessageId;
                transaction.InstructionId = started.InstructionId;
                await db.SaveChangesAsync(ct);
            }

            if (transaction.ConfirmationSentAt is null)
            {
                var status = await gateway.StatusAsync(transaction.MessageId, ct);
                if (status.Outcome == JoPaccGateway.Outcome.Rejected) return await FailAsync(transaction, status.Problem!);
                if (status.Outcome != JoPaccGateway.Outcome.Accepted || (status.InstructionId ?? transaction.InstructionId) is not { } instruction) return await WaitAsync(transaction, status.Problem);
                if (status.Amount != transaction.Amount || status.Currency != transaction.CurrencyCode) return await FailAsync(transaction, "The amount reported by the JoPACC sandbox does not match the order.");
                transaction.InstructionId = instruction;
            }

            var sentBefore = transaction.ConfirmationSentAt is not null;
            transaction.ConfirmationSentAt ??= DateTime.UtcNow;
            await db.SaveChangesAsync(ct);
            var confirmed = await gateway.ConfirmAsync(transaction.Amount, transaction.CurrencyCode, transaction.InstructionId!, transaction.ConfirmationKey, ct);
            // If an earlier confirmation got no answer, it may have gone through, so a refusal now is not proof that it failed.
            if (confirmed.Outcome == JoPaccGateway.Outcome.Rejected && !sentBefore) return await FailAsync(transaction, confirmed.Problem!);
            if (confirmed.Outcome != JoPaccGateway.Outcome.Accepted || confirmed.ConfirmationId is null) return await WaitAsync(transaction, confirmed.Problem);
            transaction.ConfirmationId = confirmed.ConfirmationId;
            await db.SaveChangesAsync(ct);
        }
        return await FinishAsync(transaction.PaymentTransactionId, ct);
    }

    private async Task<Result> StartPayPalAsync(PaymentTransaction transaction, string orderNumber)
    {
        var ct = CancellationToken.None;
        if (transaction.MessageId is { } known)
        {
            var now = await payPal.GetAsync(known, ct);
            if (now.State == PayPalGateway.State.Captured) return await CapturedAsync(transaction, now);
            if (now.State is PayPalGateway.State.Open or PayPalGateway.State.Approved) return new("Ready", "Approve the payment in the PayPal window.", transaction);
            if (now.State is not (PayPalGateway.State.Missing or PayPalGateway.State.Refused)) return await WaitAsync(transaction, now.Problem, "PayPal has not finished this payment yet.");
            // PayPal orders expire after a few hours. The old attempt is closed and a new one starts.
            await FailAsync(transaction, now.Problem ?? "This PayPal payment has expired.");
            transaction = new PaymentTransaction { PaymentId = transaction.PaymentId, Provider = PayPal, Reference = $"NOS-{Guid.NewGuid():N}", Amount = transaction.Amount, CurrencyCode = transaction.CurrencyCode, ChargedAmount = PayPalGateway.ToDollars(transaction.Amount, configuration), ChargedCurrency = PayPalGateway.Currency };
            db.PaymentTransactions.Add(transaction);
            await db.SaveChangesAsync(ct);
        }
        var created = await payPal.CreateAsync(transaction.ChargedAmount, transaction.Reference, $"Nostalgia order {orderNumber}", transaction.RequestKey, ct);
        if (created.State == PayPalGateway.State.Refused) return await FailAsync(transaction, created.Problem!);
        if (created.OrderId is null) return await WaitAsync(transaction, created.Problem, "");
        transaction.MessageId = created.OrderId;
        await db.SaveChangesAsync(ct);
        return new("Ready", "Approve the payment in the PayPal window.", transaction);
    }

    private async Task<Result> CapturePayPalAsync(PaymentTransaction transaction, string orderNumber)
    {
        var ct = CancellationToken.None;
        if (transaction.MessageId is not { } id) return await WaitAsync(transaction, null, "The PayPal payment has not been approved yet.");
        var order = await payPal.GetAsync(id, ct);
        if (order.State == PayPalGateway.State.Approved)
        {
            if (!Matches(transaction, order)) return await FailAsync(transaction, "The amount reported by PayPal does not match the order.");
            transaction.ConfirmationSentAt ??= DateTime.UtcNow;
            await db.SaveChangesAsync(ct);
            order = await payPal.CaptureAsync(id, transaction.ConfirmationKey, ct);
        }
        return order.State switch
        {
            PayPalGateway.State.Captured => await CapturedAsync(transaction, order),
            PayPalGateway.State.Refused or PayPalGateway.State.Missing => await FailAsync(transaction, order.Problem ?? "This PayPal payment has expired."),
            PayPalGateway.State.Open => await WaitAsync(transaction, null, "The PayPal payment has not been approved yet."),
            _ => await WaitAsync(transaction, order.Problem, "PayPal has not finished this payment yet.")
        };
    }

    private static bool Matches(PaymentTransaction transaction, PayPalGateway.Answer answer) => answer.Amount == transaction.ChargedAmount && answer.Currency == transaction.ChargedCurrency && answer.Reference == transaction.Reference;

    private async Task<Result> CapturedAsync(PaymentTransaction transaction, PayPalGateway.Answer answer)
    {
        if (!Matches(transaction, answer) || answer.CaptureId is null) return await WaitAsync(transaction, "The amount reported by PayPal does not match the order.", "");
        transaction.ConfirmationId = answer.CaptureId;
        await db.SaveChangesAsync();
        return await FinishAsync(transaction.PaymentTransactionId, CancellationToken.None);
    }

    private async Task<Result> WaitAsync(PaymentTransaction transaction, string? problem, string waiting = "The JoPACC sandbox has not finished this payment yet.")
    {
        transaction.FailureReason = problem;
        transaction.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return new("Pending", problem is null ? waiting : problem + TryAgain, transaction);
    }

    private async Task<Result> FailAsync(PaymentTransaction transaction, string problem)
    {
        transaction.Status = "Failed";
        transaction.FailureReason = problem;
        transaction.CompletedAt = transaction.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        return new("Failed", problem + TryAgain, transaction);
    }

    private async Task<Result> FinishAsync(int transactionId, CancellationToken ct)
    {
        db.ChangeTracker.Clear();
        await using var work = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var transaction = await db.PaymentTransactions.Include(t => t.Payment).ThenInclude(p => p.Order).SingleAsync(t => t.PaymentTransactionId == transactionId, ct);
        var payment = transaction.Payment; var order = payment.Order; var now = DateTime.UtcNow;
        transaction.Status = "Succeeded";
        transaction.FailureReason = null;
        transaction.CompletedAt = transaction.UpdatedAt = now;
        payment.PaidAt = now;
        payment.ProviderReference = transaction.ConfirmationId;
        var open = order.Status == "Awaiting Payment" && payment.PaymentStatus == "Pending";
        if (open)
        {
            payment.PaymentStatus = "Paid";
            order.Status = "Order Confirmed";
            db.OrderTrackingEvents.Add(new OrderTrackingEvent { OrderId = order.OrderId, Status = "Order Confirmed", Description = transaction.Provider == PayPal ? "Payment confirmed by PayPal. The order is ready for seller preparation." : "Test payment confirmed by the JoPACC sandbox. The order is ready for seller preparation.", EventAt = now, RecordedByUserId = order.BuyerId });
            db.Notifications.Add(new Notification { UserId = order.SellerId, Category = "selling", NotificationType = "seller_order_received", Title = "New Order Received", Body = $"The payment for order #{order.OrderNumber} is complete. Please prepare the item for pickup.", OrderId = order.OrderId });
        }
        else
        {
            // The order was cancelled while the payment was on its way, so all of it goes back.
            payment.PaymentStatus = "Refund Pending";
            payment.RefundAmount = payment.Amount;
            payment.RefundStatus = "Pending";
        }
        await db.SaveChangesAsync(ct);
        await work.CommitAsync(ct);
        return open ? new("Succeeded", "The payment is confirmed.", transaction)
            : new("Failed", "This order was cancelled before the payment finished. The amount is marked for refund.", transaction);
    }
}
