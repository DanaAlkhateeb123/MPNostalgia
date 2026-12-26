using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;
using Nostalgia_MVC.Services;

namespace Nostalgia_MVC.Controllers;

[ApiController, Authorize(Roles = "ADMIN"), Route("api/admin/coupons")]
public sealed class AdminCouponsApiController(ApplicationDbContext db, AuditTrail audit) : ControllerBase
{
    public sealed record CouponInput(string? Code, decimal Percent, DateOnly? LastDay, bool IsActive = true, decimal? MaxDiscount = null);

    [HttpGet]
    public async Task<IActionResult> List()
    {
        var today = DateOnly.FromDateTime(JordanTime.Now);
        return Ok(await db.Coupons.AsNoTracking().OrderByDescending(c => c.CreatedAt).ThenByDescending(c => c.CouponId).Select(c => new
        {
            id = c.CouponId, c.Code, c.Percent, c.MaxDiscount, c.LastDay, c.IsActive, ended = c.LastDay != null && c.LastDay < today,
            orders = db.Orders.Count(o => o.CouponCode == c.Code && o.Status != "Cancelled"), given = db.Orders.Where(o => o.CouponCode == c.Code && o.Status != "Cancelled").Sum(o => (decimal?)o.DiscountAmount) ?? 0
        }).ToListAsync());
    }

    [HttpPost]
    public async Task<IActionResult> Add(CouponInput input)
    {
        var code = (input.Code ?? "").Trim().ToUpperInvariant();
        if (code.Length is < 3 or > 40 || code.Any(c => !char.IsAsciiLetterOrDigit(c))) return BadRequest(new { message = "Write a code of 3 to 40 English letters and numbers, without spaces." });
        if (Problem(input, null) is { } problem) return BadRequest(new { message = problem });
        if (await db.Coupons.AnyAsync(c => c.Code == code)) return Conflict(new { message = "This code already exists." });
        db.Coupons.Add(new Coupon { Code = code, Percent = input.Percent, MaxDiscount = input.MaxDiscount, LastDay = input.LastDay, IsActive = input.IsActive });
        await audit.AddAsync("Settings", "Coupon added", null, code, after: Describe(input.Percent, input.MaxDiscount, input.LastDay, input.IsActive));
        try { await db.SaveChangesAsync(); }
        catch (DbUpdateException) { return Conflict(new { message = "This code already exists." }); }
        return NoContent();
    }

    /// <summary>The code itself stays as it is, because orders remember it.</summary>
    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, CouponInput input)
    {
        var coupon = await db.Coupons.FindAsync(id);
        if (coupon is null) return NotFound(new { message = "This coupon is no longer there." });
        if (Problem(input, coupon.LastDay) is { } problem) return BadRequest(new { message = problem });
        string before = Describe(coupon.Percent, coupon.MaxDiscount, coupon.LastDay, coupon.IsActive), after = Describe(input.Percent, input.MaxDiscount, input.LastDay, input.IsActive);
        if (before == after) return NoContent();
        coupon.Percent = input.Percent; coupon.MaxDiscount = input.MaxDiscount; coupon.LastDay = input.LastDay; coupon.IsActive = input.IsActive;
        await audit.AddAsync("Settings", "Coupon changed", id, coupon.Code, before, after);
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Remove(int id)
    {
        var coupon = await db.Coupons.FindAsync(id);
        if (coupon is null) return NotFound(new { message = "This coupon is no longer there." });
        db.Coupons.Remove(coupon);
        await audit.AddAsync("Settings", "Coupon deleted", id, coupon.Code, before: Describe(coupon.Percent, coupon.MaxDiscount, coupon.LastDay, coupon.IsActive));
        await db.SaveChangesAsync();
        return NoContent();
    }

    private static string? Problem(CouponInput input, DateOnly? savedDay) =>
        input.Percent is < 1 or > 100 || decimal.Round(input.Percent, 2) != input.Percent ? "Write a discount from 1 to 100."
        : input.MaxDiscount is { } most && (most is < 0.5m or > 10000 || decimal.Round(most, 2) != most) ? "Write a highest amount from 0.50 to 10,000 JD, or leave it empty."
        : input.LastDay is { } day && day != savedDay && day < DateOnly.FromDateTime(JordanTime.Now) ? "The last day cannot be in the past." : null;

    private static string Describe(decimal percent, decimal? most, DateOnly? lastDay, bool active) => $"{SiteRules.Percent(percent)}{(most is null ? "" : $" up to {most:0.##} JD")}, {(lastDay is null ? "no end" : "until " + lastDay.Value.ToString("yyyy-MM-dd"))}, {(active ? "on" : "off")}";
}
