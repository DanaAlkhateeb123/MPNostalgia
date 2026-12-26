using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Services;

/// <summary>The delivery fee, commission and coupons as the administrator set them. An order keeps the amounts it was placed with, so a change only touches new orders.</summary>
public sealed class SiteRules(ApplicationDbContext db, IConfiguration configuration)
{
    private SiteSetting? current;

    public async Task<SiteSetting> CurrentAsync(CancellationToken ct = default) => current ??= await db.SiteSettings.AsNoTracking().SingleOrDefaultAsync(ct) ?? new SiteSetting();

    /// <summary>The support address an administrator saved. There is one for the whole site, whoever saved it.</summary>
    public async Task<string?> SavedSupportEmailAsync(CancellationToken ct = default) =>
        await db.AdminSettings.AsNoTracking().Where(s => s.SupportEmail != null && s.SupportEmail != "").OrderByDescending(s => s.AdminSettingsId).Select(s => s.SupportEmail).FirstOrDefaultAsync(ct);

    /// <summary>What customers see when nobody saved one: the address the site sends email from.</summary>
    public string UsualSupportEmail => configuration["Email:From"] ?? "nostalgia.antique2@gmail.com";

    /// <summary>The commission as people read it, such as 5% or 7.5%.</summary>
    public async Task<string> CommissionTextAsync(CancellationToken ct = default) => Percent((await CurrentAsync(ct)).CommissionPercent);

    public static string Percent(decimal value) => value.ToString("0.##", CultureInfo.InvariantCulture) + "%";

    public async Task<decimal> CommissionAsync(decimal price) => decimal.Round(price * (await CurrentAsync()).CommissionPercent / 100m, 2, MidpointRounding.AwayFromZero);

    /// <summary>The coupon behind a code, or null when it does not exist, is switched off or has ended.</summary>
    public async Task<Coupon?> CouponAsync(string code)
    {
        var today = DateOnly.FromDateTime(JordanTime.Now);
        return await db.Coupons.AsNoTracking().Where(c => c.Code == code && c.IsActive && (c.LastDay == null || c.LastDay >= today)).SingleOrDefaultAsync();
    }
}
