using System.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Services;

public sealed class DeliveryAssignmentService(ApplicationDbContext db, UserManager<NostalgiaUser> users)
{
    public static readonly TimeSpan OfferLifetime = TimeSpan.FromMinutes(10);
    public const int MaxOpenDeliveriesPerCourier = 3;

    public static string EffectiveAvailability(string savedPreference, int openSlotsUsed)
    {
        if (openSlotsUsed >= MaxOpenDeliveriesPerCourier) return "Busy";
        return "Available";
    }

    public async Task OfferWaitingAsync(CancellationToken cancellationToken = default)
    {
        var waitingIds = await db.Deliveries.AsNoTracking()
            .Where(x => x.CourierId == null && x.Status == "Unassigned" && x.Order.Status == "Preparing" && x.PickupDetails != null)
            .OrderBy(x => x.Order.CreatedAt).Select(x => x.DeliveryId).Take(100).ToListAsync(cancellationToken);
        foreach (var deliveryId in waitingIds)
            await OfferNextAsync(deliveryId, cancellationToken);
    }

    public async Task OfferNextAsync(int deliveryId, CancellationToken cancellationToken = default)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        var delivery = await db.Deliveries.Include(x => x.Order).Include(x => x.PickupDetails)
            .SingleOrDefaultAsync(x => x.DeliveryId == deliveryId, cancellationToken);
        if (delivery is null || delivery.CourierId is not null || delivery.PickupDetails is null
            || delivery.Order.Status != "Preparing")
        { await transaction.CommitAsync(cancellationToken); return; }

        var now = DateTime.UtcNow;
        var pending = await db.DeliveryAssignmentOffers.Where(x => x.DeliveryId == deliveryId && x.Status == "Pending").ToListAsync(cancellationToken);
        foreach (var offer in pending.Where(x => x.ExpiresAt <= now))
        { offer.Status = "Expired"; offer.ExpiredAt = now; offer.RespondedAt = now; }
        if (pending.Any(x => x.ExpiresAt > now)) { await db.SaveChangesAsync(cancellationToken); await transaction.CommitAsync(cancellationToken); return; }

        var courierUsers = await users.GetUsersInRoleAsync(AdminBootstrapper.CourierRole);
        var courierIds = courierUsers.Select(x => x.Id).ToArray();
        // Allow an expired offer to be retried after a cooldown. Declines remain excluded.
        var retryAfter = now.Subtract(OfferLifetime);
        var triedIds = await db.DeliveryAssignmentOffers
            .Where(x => x.DeliveryId == deliveryId &&
                (x.Status != "Expired" || (x.ExpiredAt ?? x.ExpiresAt) > retryAfter))
            .Select(x => x.CourierId).Distinct().ToListAsync(cancellationToken);
        var candidates = await db.CourierProfiles.Where(x => courierIds.Contains(x.UserId) && x.IsActive && !triedIds.Contains(x.UserId))
            .ToListAsync(cancellationToken);

        var activeCounts = await db.Deliveries.Where(x => x.CourierId != null && x.Status != "Completed" && x.Status != "Cancelled" && x.Order.Status != "Completed" && x.Order.Status != "Cancelled")
            .GroupBy(x => x.CourierId!.Value).Select(x => new { CourierId = x.Key, Count = x.Count() }).ToDictionaryAsync(x => x.CourierId, x => x.Count, cancellationToken);
        var pendingCounts = await db.DeliveryAssignmentOffers.Where(x => x.Status == "Pending" && x.ExpiresAt > now)
            .GroupBy(x => x.CourierId).Select(x => new { CourierId = x.Key, Count = x.Count() }).ToDictionaryAsync(x => x.CourierId, x => x.Count, cancellationToken);
        var openCounts = candidates.ToDictionary(x => x.UserId, x => activeCounts.GetValueOrDefault(x.UserId) + pendingCounts.GetValueOrDefault(x.UserId));
        candidates = candidates.Where(x => openCounts[x.UserId] < MaxOpenDeliveriesPerCourier).ToList();

        if (candidates.Count == 0)
        {
            var newlyUnassigned = delivery.Status != "Unassigned";
            delivery.Status = "Unassigned";
            if (newlyUnassigned)
            {
                foreach (var admin in await users.GetUsersInRoleAsync(AdminBootstrapper.AdminRole))
                    db.Notifications.Add(new Notification { UserId = admin.Id, Category = "orders", NotificationType = "delivery_unassigned", Title = "Delivery needs assignment", Body = $"Order #{delivery.Order.OrderNumber} has no Courier with an open delivery slot. Assign one from delivery management.", OrderId = delivery.OrderId, Href = "/legacy/admin-deliveries/admin-deliveries.html" });
            }
            await db.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            return;
        }

        var pickup = delivery.PickupDetails;
        var chosen = candidates.OrderBy(x => openCounts.GetValueOrDefault(x.UserId))
            .ThenBy(x => x.HomeLatitude.HasValue && x.HomeLongitude.HasValue
                ? DistanceKm((double)x.HomeLatitude.Value, (double)x.HomeLongitude.Value, (double)pickup.Latitude, (double)pickup.Longitude)
                : double.MaxValue)
            .ThenBy(x => x.UserId).First();
        db.DeliveryAssignmentOffers.Add(new DeliveryAssignmentOffer { DeliveryId = deliveryId, CourierId = chosen.UserId, Status = "Pending", OfferedAt = now, ExpiresAt = now.Add(OfferLifetime) });
        delivery.Status = "Offer Pending";
        db.Notifications.Add(new Notification { UserId = chosen.UserId, Category = "orders", NotificationType = "courier_delivery_offer", Title = "New delivery offer", Body = $"Order #{delivery.Order.OrderNumber} is ready for pickup. Accept or decline within 10 minutes.", OrderId = delivery.OrderId, Href = "/legacy/courier/deliveries" });
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
    }

    public static double DistanceKm(double lat1, double lon1, double lat2, double lon2)
    {
        const double earthRadiusKm = 6371;
        var dLat = (lat2 - lat1) * Math.PI / 180;
        var dLon = (lon2 - lon1) * Math.PI / 180;
        var a = Math.Pow(Math.Sin(dLat / 2), 2) + Math.Cos(lat1 * Math.PI / 180) * Math.Cos(lat2 * Math.PI / 180) * Math.Pow(Math.Sin(dLon / 2), 2);
        return earthRadiusKm * 2 * Math.Asin(Math.Sqrt(Math.Clamp(a, 0, 1)));
    }
}

public sealed class DeliveryOfferExpirationService(IServiceScopeFactory scopes, ILogger<DeliveryOfferExpirationService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(30));
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                var assignment = scope.ServiceProvider.GetRequiredService<DeliveryAssignmentService>();
                var due = await db.DeliveryAssignmentOffers.Where(x => x.Status == "Pending" && x.ExpiresAt <= DateTime.UtcNow)
                    .OrderBy(x => x.ExpiresAt).Select(x => new { x.OfferId, x.DeliveryId }).Take(100).ToListAsync(stoppingToken);
                foreach (var item in due)
                {
                    var offer = await db.DeliveryAssignmentOffers.SingleOrDefaultAsync(x => x.OfferId == item.OfferId && x.Status == "Pending", stoppingToken);
                    if (offer is null) continue;
                    offer.Status = "Expired"; offer.ExpiredAt = DateTime.UtcNow; offer.RespondedAt = offer.ExpiredAt;
                    await db.SaveChangesAsync(stoppingToken);
                    await assignment.OfferNextAsync(item.DeliveryId, stoppingToken);
                }
                await assignment.OfferWaitingAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception error) { logger.LogError(error, "Courier offer expiration processing failed."); }
            if (!await timer.WaitForNextTickAsync(stoppingToken)) break;
        }
    }
}
