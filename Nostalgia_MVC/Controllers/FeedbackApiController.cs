using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Controllers;

[ApiController, Route("api/feedback")]
public sealed class FeedbackApiController(ApplicationDbContext db) : ControllerBase
{
    public sealed record FeedbackInput([Required, MaxLength(160)] string Name, [Required, EmailAddress, MaxLength(255)] string Email,
        [Required, MaxLength(80)] string Topic, [Required, MaxLength(10000)] string MessageText);

    [HttpPost]
    public async Task<IActionResult> Submit(FeedbackInput input)
    {
        int? userId = null;
        if (User.Identity?.IsAuthenticated == true && int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id)) userId = id;
        var feedback = new Feedback { UserId = userId, Name = input.Name.Trim(), Email = input.Email.Trim(), Topic = input.Topic.Trim(), MessageText = input.MessageText.Trim(), Status = "New", SubmittedAt = DateTime.UtcNow };
        db.Feedback.Add(feedback); await db.SaveChangesAsync();
        return Created($"/api/feedback/{feedback.FeedbackId}", new { feedback.FeedbackId, feedback.Status, feedback.SubmittedAt });
    }
}
