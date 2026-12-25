using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Services;

namespace Nostalgia_MVC.Controllers;

/// <summary>Search by meaning, search by photo and price comparison. Nothing here changes any data.</summary>
[ApiController, Route("api/discovery")]
public sealed class DiscoveryApiController(DiscoveryService discovery, ILogger<DiscoveryApiController> logger) : ControllerBase
{
    public sealed record PriceRequest(string? Title, int? ListingId);
    private string Who => User.FindFirstValue(ClaimTypes.NameIdentifier) ?? "guest:" + HttpContext.Connection.RemoteIpAddress;

    [HttpGet("search")]
    public async Task<IActionResult> Search([FromQuery] string? q, CancellationToken cancellationToken)
    {
        q = q?.Trim() ?? "";
        if (q.Length is 0 or > 150) return BadRequest(new { message = "Please keep your search under 150 characters." });
        if (!LocalAi.Allow("search:" + Who, 12)) return StatusCode(429, new { message = "You have searched several times. Please wait a minute and try again." });
        return await RunAsync(async () => Ok(await discovery.SearchAsync(q, cancellationToken)), "Smart search is not available right now.");
    }

    [HttpPost("photo"), RequestSizeLimit(ListingPhotoService.MaxPhotoBytes + 20_000)]
    public async Task<IActionResult> Photo(IFormFile? photo, CancellationToken cancellationToken)
    {
        if (photo is null || photo.Length == 0 || photo.Length > ListingPhotoService.MaxPhotoBytes) return BadRequest(new { message = "This photo could not be read. Please try another one." });
        await using var stream = new MemoryStream(); await photo.CopyToAsync(stream, cancellationToken);
        var jpeg = stream.ToArray();
        if (!LocalAi.IsJpeg(jpeg)) return BadRequest(new { message = "This photo could not be read. Please try another one." });
        if (!LocalAi.Allow("photo:" + Who, 6)) return StatusCode(429, new { message = "You have tried several photos. Please wait a minute and try again." });
        return await RunAsync(async () => await discovery.SearchPhotoAsync(jpeg, cancellationToken) is { } result ? Ok(result)
            : UnprocessableEntity(new { message = "We could not find an item in this photo. Try a clear photo of the item on its own." }), "Photo search is not available right now.");
    }

    [Authorize(Roles = AdminBootstrapper.UserRole), HttpPost("price")]
    public async Task<IActionResult> Price([FromBody] PriceRequest request, CancellationToken cancellationToken)
    {
        var title = request.Title?.Trim() ?? "";
        if (title.Length is < 3 or > 200) return BadRequest(new { message = "Write the item title first, so we can find similar items." });
        if (!LocalAi.Allow("price:" + Who, 8)) return StatusCode(429, new { message = "You have asked several times. Please wait a minute and try again." });
        return await RunAsync(async () => Ok(await discovery.AdvisePriceAsync(title, request.ListingId, cancellationToken)), "Price comparison is not available right now.");
    }

    private async Task<IActionResult> RunAsync(Func<Task<IActionResult>> action, string unavailable)
    {
        try { return await action(); }
        catch (LocalAiException error)
        {
            logger.LogWarning(error, "A discovery request could not be answered.");
            return StatusCode(503, new { message = unavailable });
        }
    }
}
