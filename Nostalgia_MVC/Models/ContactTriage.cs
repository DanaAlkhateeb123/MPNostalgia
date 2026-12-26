namespace Nostalgia_MVC.Models;

/// <summary>What one contact message is about. Kind is a fixed key; how urgent it is and the suggested reply follow from it.</summary>
public sealed class ContactTriage
{
    public int FeedbackId { get; set; }
    public string Kind { get; set; } = "other";
    /// <summary>An administrator chose the kind, so the assistant does not read the message again.</summary>
    public bool ByAdmin { get; set; }
    public Feedback Feedback { get; set; } = null!;
}
