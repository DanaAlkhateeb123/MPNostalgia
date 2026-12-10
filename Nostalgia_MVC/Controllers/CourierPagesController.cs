using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;

namespace Nostalgia_MVC.Controllers;

[Route("legacy/courier")]
public sealed class CourierPagesController(ApplicationDbContext db) : Controller
{
    private static readonly HashSet<string> AllowedPages = new(StringComparer.OrdinalIgnoreCase)
    { "dashboard", "deliveries", "delivery-details", "history", "notifications", "profile", "help" };

    [HttpGet]
    public Task<IActionResult> Index() => Render("dashboard");

    [HttpGet("{page}")]
    public Task<IActionResult> Page(string page) => Render(page);

    private async Task<IActionResult> Render(string page)
    {
        if (User.Identity?.IsAuthenticated != true)
        {
            var returnUrl = Request.Path + Request.QueryString;
            return Redirect("/legacy/login/login.html?returnUrl=" + Uri.EscapeDataString(returnUrl));
        }
        if (!User.IsInRole(AdminBootstrapper.CourierRole)) return Forbid();
        if (!int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)
            || !await db.CourierProfiles.AnyAsync(profile => profile.UserId == userId && profile.IsActive)) return Forbid();

        page = page.EndsWith(".html", StringComparison.OrdinalIgnoreCase) ? page[..^5] : page;
        if (!AllowedPages.Contains(page)) return NotFound();
        ViewData["CourierPage"] = page.ToLowerInvariant();
        return View("~/Views/Pages/courier/app.cshtml");
    }
}
