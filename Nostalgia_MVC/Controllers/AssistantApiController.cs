using System.Collections.Concurrent;
using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Services;

namespace Nostalgia_MVC.Controllers;

[ApiController, Authorize, Route("api/assistant")]
public sealed class AssistantApiController(AssistantChatService assistant, AssistantShoppingService shopping, AssistantOrdersService orders, AssistantNumbersService numbers, AssistantActionsService actions, SiteRules rules, ApplicationDbContext db) : ControllerBase
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private static readonly ConcurrentDictionary<string, DateTime> Warmed = new();

    public sealed record AskRequest(string? Message, List<AssistantChatService.ChatTurn>? History);

    private string Role => User.IsInRole("ADMIN") ? "ADMIN" : User.IsInRole("COURIER") ? "COURIER" : "USER";

    /// <summary>Known questions are answered from the database as one JSON object. The model's answers arrive as they are written, one JSON object per line.</summary>
    [HttpPost("chat"), ValidateAntiForgeryToken, RequestSizeLimit(64000)]
    public async Task<IActionResult> Chat([FromBody] AskRequest request, CancellationToken cancellationToken)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return Unauthorized();
        var role = Role;
        if (request.Message is { Length: > 0 and <= 1000 } message)
        {
            // "Which auctions are live?" and "what is waiting for me?" are shown in the chat.
            if (await actions.TryAnswerAsync(userId, role, message, cancellationToken) is { } shown) return Ok(shown);
            // "Where is my order?" and "open my purchases" come from the database, with a link to the page.
            if (await orders.TryAnswerAsync(userId, role, message, cancellationToken) is { } answer) return Ok(answer);
            if (AssistantHelpGuide.Rule(role, message, await rules.CommissionTextAsync(cancellationToken)) is { } rule) return Ok(rule);
            // "How many members do we have?" is counted in the database, never by the model.
            if (await numbers.TryAnswerAsync(role, message, cancellationToken) is { } counted) return Ok(counted);
            // "A camera under 80 JD" is answered from the database, with the items themselves.
            if (await shopping.TryAnswerAsync(userId, role == "USER", message, cancellationToken) is { } found) return Ok(found);
        }

        async Task SendAsync(object part)
        {
            if (!Response.HasStarted) { Response.ContentType = "application/x-ndjson; charset=utf-8"; Response.Headers.CacheControl = "no-store"; }
            await Response.WriteAsync(JsonSerializer.Serialize(part, Json) + "\n", cancellationToken);
            await Response.Body.FlushAsync(cancellationToken);
        }
        var result = await assistant.AskAsync(userId, role, request.Message, request.History, text => SendAsync(new { text }), cancellationToken);
        if (result.Error is not null)
        {
            if (!Response.HasStarted) return StatusCode(result.Status, new { message = result.Error });
            await SendAsync(new { error = result.Error });
            return new EmptyResult();
        }
        var extra = result.Action is null ? null : await actions.RunAsync(userId, role, result.Action, request.Message!, cancellationToken);
        await SendAsync(new { done = true, reply = result.Reply!.Length > 0 ? result.Reply : extra?.Reply ?? "", orders = extra?.Orders ?? [], links = extra?.Links ?? [] });
        return new EmptyResult();
    }

    /// <summary>Called when someone opens the chat, so the model is ready by the time they have written their question.</summary>
    [HttpPost("ready"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Ready()
    {
        var now = DateTime.UtcNow; var role = Role;
        // Once for everybody of a role is enough while the model stays loaded.
        if (Warmed.TryGetValue(role, out var last) && now - last < TimeSpan.FromMinutes(5)) return NoContent();
        Warmed[role] = now;
        await assistant.WarmAsync(role, CancellationToken.None);
        return NoContent();
    }

    /// <summary>An uploaded picture as a small request of its own instead of inside the answer. Only for pieces this person may see.</summary>
    [HttpGet("images/{imageId:int}")]
    public async Task<IActionResult> Image(int imageId)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return Unauthorized();
        var admin = User.IsInRole("ADMIN");
        var source = await db.ListingImages.AsNoTracking().Where(i => i.ListingImageId == imageId && (admin || i.Listing.Status == "approved" || i.Listing.Status == "active" || i.Listing.Status == "published" || i.Listing.SellerId == userId
                || db.Orders.Any(o => o.ListingId == i.ListingId && (o.BuyerId == userId || (o.Delivery != null && (o.Delivery.CourierId == userId || db.DeliveryAssignmentOffers.Any(f => f.DeliveryId == o.Delivery.DeliveryId && f.CourierId == userId)))))))
            .Select(i => i.ImageSource).SingleOrDefaultAsync();
        if (!StoredPicture.TryRead(source, out var bytes, out var type)) return NotFound();
        Response.Headers.CacheControl = "private, max-age=604800, immutable";
        Response.Headers.XContentTypeOptions = "nosniff";
        return File(bytes, type);
    }
}
