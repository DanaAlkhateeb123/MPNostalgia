using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Services;

namespace Nostalgia_MVC.Controllers;

[ApiController, Authorize(Roles = AdminBootstrapper.AdminRole), Route("api/admin/today")]
public sealed class AdminTodayApiController(AdminTodayService today) : ControllerBase
{
    /// <param name="assistant">The robot leaves out what the administrator switched off in the settings; the dashboard always lists everything.</param>
    [HttpGet]
    public async Task<IActionResult> Items([FromQuery] bool assistant, CancellationToken ct)
    {
        var items = await today.ItemsAsync(ct);
        return Ok(new { items = assistant ? await today.WantedAsync(int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!), items, ct) : items });
    }

    /// <summary>Asked for separately, so the numbers never wait for the model.</summary>
    [HttpGet("~/api/admin/today-advice")]
    public async Task<IActionResult> Advice(CancellationToken ct) => Ok(new { advice = await today.AdviceAsync(ct) });
}
