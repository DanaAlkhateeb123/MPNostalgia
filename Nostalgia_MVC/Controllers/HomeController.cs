using System.Diagnostics;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Controllers;

public class HomeController : Controller
{
    private readonly IWebHostEnvironment _environment;

    public HomeController(IWebHostEnvironment environment)
    {
        _environment = environment;
    }

    public IActionResult Index()
    {
        return View("~/Views/Pages/home/home.cshtml");
    }

    public IActionResult Privacy()
    {
        return View();
    }

    [AllowAnonymous]
    [HttpGet("/media/nostalgia-hero")]
    public IActionResult HeroVideo()
    {
        var path = Path.Combine(_environment.WebRootPath, "legacy", "home", "assets", "nostalgia-hero.mp4");
        if (!System.IO.File.Exists(path)) return NotFound();

        return PhysicalFile(path, "video/mp4", enableRangeProcessing: true);
    }

    [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
    public IActionResult Error()
    {
        return View(new ErrorViewModel { RequestId = Activity.Current?.Id ?? HttpContext.TraceIdentifier });
    }
}
