using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Nostalgia_MVC.Services;

namespace Nostalgia_MVC.Controllers;

/// <summary>The bare paper that the server prints into a PDF. Each address is secret and works once.</summary>
[AllowAnonymous, ApiExplorerSettings(IgnoreApi = true)]
public sealed class InvoicePaperController(PaperPdf papers) : Controller
{
    [HttpGet("invoice-paper/{key}")]
    public IActionResult Show(string key)
    {
        if (papers.Take(key) is not { } sheet) return NotFound();
        Response.Headers.CacheControl = "no-store";
        return View("~/Views/Pages/invoice/invoice-paper.cshtml", sheet);
    }
}
