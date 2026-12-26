namespace Nostalgia_MVC.Models;

/// <summary>The one row of choices that hold for the whole site. Without it the values below apply.</summary>
public sealed class SiteSetting
{
    public const int OnlyId = 1;
    public int SiteSettingId { get; set; } = OnlyId;
    public decimal MinimumDeliveryFee { get; set; } = 2m;
    public decimal MaximumDeliveryFee { get; set; } = 5m;
    public decimal CommissionPercent { get; set; } = 5m;
    public bool AnnouncementOn { get; set; }
    public string? Announcement { get; set; }
    public string? AnnouncementArabic { get; set; }
}

/// <summary>A code that takes a share off the item price at checkout. The seller still receives the full amount; Nostalgia pays the discount.</summary>
public sealed class Coupon
{
    public int CouponId { get; set; }
    public string Code { get; set; } = "";
    public decimal Percent { get; set; }
    /// <summary>The most it takes off one order, in dinars. Empty: no limit.</summary>
    public decimal? MaxDiscount { get; set; }
    /// <summary>The last day it works, in Jordan. Empty: no end.</summary>
    public DateOnly? LastDay { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
