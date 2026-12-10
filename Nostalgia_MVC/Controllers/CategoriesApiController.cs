using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;

namespace Nostalgia_MVC.Controllers;

[ApiController, Route("api/categories")]
public sealed class CategoriesApiController(ApplicationDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get() => Ok(await db.Categories.AsNoTracking().Where(c => c.IsActive).OrderBy(c => c.CategoryName).Select(c => new { c.CategoryId, c.CategoryKey, c.CategoryName }).ToListAsync());
}
