namespace Nostalgia_MVC.Models;

/// <summary>What the assistant found when it looked at one listing, kept so the same listing is never read twice.</summary>
public sealed class ListingCheck
{
    public int ListingId { get; set; }
    /// <summary>Made from the title, price and photo that were read. When the seller changes one of them, the listing is read again.</summary>
    public string Fingerprint { get; set; } = "";
    /// <summary>The thing in the main photo, in a few words; empty when the photo could not be read.</summary>
    public string? PhotoShows { get; set; }
    public bool? PhotoMatches { get; set; }
    /// <summary>The lowest and highest price of similar items; empty when there are fewer than two.</summary>
    public decimal? SimilarLow { get; set; }
    public decimal? SimilarHigh { get; set; }
    public Listing Listing { get; set; } = null!;
}
