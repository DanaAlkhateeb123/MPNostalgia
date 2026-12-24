using System.Data;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Services;

// Releases items held by buyers who never pay: unpaid online orders and auction wins without a checkout.
// Only records created on or after PaymentDeadlines:AppliesFromUtc are affected; without that date the service is off.
public sealed class PaymentDeadlineService(IServiceScopeFactory scopes, IConfiguration config, ILogger<PaymentDeadlineService> logger) : BackgroundService
{
    public static int AuctionWinnerHours(IConfiguration config) => Math.Max(1, config.GetValue("PaymentDeadlines:AuctionWinnerHours", 72));

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (config.GetValue<DateTimeOffset?>("PaymentDeadlines:AppliesFromUtc") is not DateTimeOffset start) return;
        var appliesFrom = start.UtcDateTime;
        var orderHours = Math.Max(1, config.GetValue("PaymentDeadlines:UnpaidOrderHours", 24));
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = scopes.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                var orderCutoff = DateTime.UtcNow.AddHours(-orderHours);
                var orderIds = await db.Orders.AsNoTracking()
                    .Where(o => o.Status == "Awaiting Payment" && o.CreatedAt >= appliesFrom && o.CreatedAt <= orderCutoff)
                    .Select(o => o.OrderId).ToListAsync(stoppingToken);
                foreach (var id in orderIds) await RunAsync(id, CancelUnpaidOrderAsync, stoppingToken);

                var auctionCutoff = DateTime.UtcNow.AddHours(-AuctionWinnerHours(config));
                var auctionIds = await db.Auctions.AsNoTracking()
                    .Where(a => a.Status == "ended" && a.WinnerUserId != null && a.ClosedAt >= appliesFrom && a.ClosedAt <= auctionCutoff
                        && !db.Orders.Any(o => o.ListingId == a.ListingId && o.Status != "Cancelled"))
                    .Select(a => a.AuctionId).ToListAsync(stoppingToken);
                foreach (var id in auctionIds) await RunAsync(id, ReleaseAuctionAsync, stoppingToken);
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            { logger.LogWarning(ex, "Could not check payment deadlines"); }
            await Task.Delay(TimeSpan.FromMinutes(1), stoppingToken);
        }
    }

    private async Task RunAsync(int id, Func<ApplicationDbContext, int, CancellationToken, Task> action, CancellationToken token)
    {
        try
        {
            using var scope = scopes.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, token);
            await action(db, id, token);
            await db.SaveChangesAsync(token);
            await transaction.CommitAsync(token);
        }
        catch (Exception ex) when (!token.IsCancellationRequested)
        { logger.LogWarning(ex, "Could not apply the payment deadline to record {Id}; retrying on the next pass", id); }
    }

    private static async Task CancelUnpaidOrderAsync(ApplicationDbContext db, int id, CancellationToken token)
    {
        var order = await db.Orders.Include(o => o.Payment).Include(o => o.Delivery).SingleAsync(o => o.OrderId == id, token);
        if (order.Status != "Awaiting Payment" || order.Payment?.PaymentStatus == "Paid") return;
        var now = DateTime.UtcNow;
        order.Status = "Cancelled"; order.CancelledAt = now;
        if (order.Payment is not null) { order.Payment.PaymentStatus = "Cancelled"; order.Payment.SellerPayoutStatus = "Cancelled"; }
        if (order.Delivery is not null) order.Delivery.Status = "Cancelled";
        db.OrderTrackingEvents.Add(new OrderTrackingEvent { OrderId = id, Status = "Cancelled", Description = "The order was cancelled because it was not paid in time.", EventAt = now });
        db.Notifications.Add(new Notification { UserId = order.BuyerId, Category = "orders", NotificationType = "order_cancelled", Title = "Order cancelled", Body = $"Order #{order.OrderNumber} was cancelled because it was not paid in time.", OrderId = id });
    }

    private static async Task ReleaseAuctionAsync(ApplicationDbContext db, int id, CancellationToken token)
    {
        var auction = await db.Auctions.Include(a => a.Listing).SingleAsync(a => a.AuctionId == id, token);
        if (auction.Status != "ended" || auction.WinnerUserId is not int winnerId
            || await db.Orders.AnyAsync(o => o.ListingId == auction.ListingId && o.Status != "Cancelled", token)) return;
        auction.WinnerUserId = null;
        db.Notifications.AddRange(
            new Notification { UserId = winnerId, Category = "auctions", NotificationType = "AuctionWinExpired", Title = "Your auction win has expired", Body = $"You did not complete checkout for ‘{auction.Listing.Title}’ in time.", ActionText = "View auctions", Href = "/legacy/auctions/auctions.html", AuctionId = id, ListingId = auction.ListingId },
            new Notification { UserId = auction.Listing.SellerId, Category = "auctions", NotificationType = "AuctionWinnerUnpaid", Title = "The auction winner did not complete checkout", Body = $"The winner of ‘{auction.Listing.Title}’ did not check out in time. You can create a new listing for this item.", ActionText = "Create a listing", Href = "/legacy/selling/selling.html", AuctionId = id, ListingId = auction.ListingId });
    }
}
