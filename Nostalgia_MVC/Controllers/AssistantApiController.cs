using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Nostalgia_MVC.Services;

namespace Nostalgia_MVC.Controllers;

[ApiController, Authorize, Route("api/assistant")]
public sealed class AssistantApiController(AssistantChatService assistant, AssistantShoppingService shopping, AssistantOrdersService orders, AssistantNumbersService numbers) : ControllerBase
{
    public sealed record AskRequest(string? Message, List<AssistantChatService.ChatTurn>? History);

    [HttpPost("chat"), ValidateAntiForgeryToken, RequestSizeLimit(64000)]
    public async Task<IActionResult> Chat([FromBody] AskRequest request, CancellationToken cancellationToken)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return Unauthorized();
        // "Where is my order?" and "open my purchases" come from the database, with a link to the page.
        var role = User.IsInRole("ADMIN") ? "ADMIN" : User.IsInRole("COURIER") ? "COURIER" : "USER";
        if (request.Message is { Length: > 0 and <= 1000 } && await orders.TryAnswerAsync(userId, role, request.Message, cancellationToken) is { } answer) return Ok(answer);
        // "How many members do we have?" is counted in the database, never by the model.
        if (request.Message is { Length: > 0 and <= 1000 } && await numbers.TryAnswerAsync(role, request.Message, cancellationToken) is { } counted) return Ok(counted);
        // "A camera under 80 JD" is answered from the database, with the items themselves.
        if (request.Message is { Length: > 0 and <= 1000 } && await shopping.TryAnswerAsync(userId, role == "USER", request.Message, cancellationToken) is { } found) return Ok(found);
        var result = await assistant.AskAsync(userId, role, request.Message, request.History, cancellationToken);
        return result.Error is null ? Ok(new { reply = result.Reply }) : StatusCode(result.Status, new { message = result.Error });
    }
}
