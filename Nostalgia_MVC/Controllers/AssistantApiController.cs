using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Nostalgia_MVC.Services;

namespace Nostalgia_MVC.Controllers;

[ApiController, Authorize, Route("api/assistant")]
public sealed class AssistantApiController(AssistantChatService assistant) : ControllerBase
{
    public sealed record AskRequest(string? Message, List<AssistantChatService.ChatTurn>? History);

    [HttpPost("chat"), ValidateAntiForgeryToken, RequestSizeLimit(64000)]
    public async Task<IActionResult> Chat([FromBody] AskRequest request, CancellationToken cancellationToken)
    {
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return Unauthorized();
        var result = await assistant.AskAsync(userId, request.Message, request.History, cancellationToken);
        return result.Error is null ? Ok(new { reply = result.Reply }) : StatusCode(result.Status, new { message = result.Error });
    }
}
