using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Nostalgia_MVC.Controllers;

/// <summary>Friendly pages for missing pages, missing permission and unexpected errors.</summary>
[AllowAnonymous, IgnoreAntiforgeryToken, ApiExplorerSettings(IgnoreApi = true)]
public sealed class StatusPagesController : Controller
{
    [Route("/Account/AccessDenied")]
    public IActionResult AccessDenied() => Page(StatusCodes.Status403Forbidden);

    [Route("/status/{code:int}")]
    public IActionResult Status(int code) => Page(code is >= 400 and <= 599 ? code : StatusCodes.Status404NotFound);

    private ViewResult Page(int code)
    {
        Response.StatusCode = code;
        ViewData["StatusCode"] = code;
        return View("~/Views/Pages/status/status.cshtml");
    }
}
