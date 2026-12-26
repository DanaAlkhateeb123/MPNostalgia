using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;

namespace Nostalgia_MVC.Services;

/// <summary>Finishes PayPal refunds that did not go through at the moment of cancelling. A failed try is repeated after ten minutes.</summary>
public sealed class PaymentRefundService(IServiceScopeFactory scopes, IConfiguration configuration, ILogger<PaymentRefundService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!PayPalGateway.IsEnabled(configuration)) return;
        var pause = TimeSpan.FromMinutes(Math.Max(0, configuration.GetValue("PayPal:RefundRetryMinutes", 10)));
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(30));
        try
        {
            while (await timer.WaitForNextTickAsync(stoppingToken))
            {
                try
                {
                    await using var scope = scopes.CreateAsyncScope();
                    var before = DateTime.UtcNow - pause;
                    var due = await PaymentService.Refundable(scope.ServiceProvider.GetRequiredService<ApplicationDbContext>()).Where(t => t.FailureReason == null || t.UpdatedAt <= before)
                        .OrderBy(t => t.UpdatedAt).Select(t => t.PaymentId).Take(20).ToListAsync(stoppingToken);
                    foreach (var id in due) await scope.ServiceProvider.GetRequiredService<PaymentService>().RefundAsync(id);
                }
                catch (Exception ex) when (!stoppingToken.IsCancellationRequested) { logger.LogWarning(ex, "Could not finish the pending refunds"); }
            }
        }
        catch (OperationCanceledException) { }
    }
}
