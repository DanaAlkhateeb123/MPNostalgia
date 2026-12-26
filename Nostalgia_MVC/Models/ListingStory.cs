namespace Nostalgia_MVC.Models;

/// <summary>The story card of one antique: what the seller tells about it and a rough age. Kind, Signs and Period hold fixed keys, so both languages can show them.</summary>
public sealed class ListingStory
{
    public int ListingId { get; set; }
    public string? Text { get; set; }
    public string Period { get; set; } = "unknown";
    public bool PeriodBySeller { get; set; }
    public string Kind { get; set; } = "other";
    public string Signs { get; set; } = "";
    public Listing Listing { get; set; } = null!;
}
