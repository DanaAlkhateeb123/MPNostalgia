using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Data;

/// <summary>Adds the marketplace categories to a new, empty database. Existing categories are never changed.</summary>
public static class CategorySeeder
{
    private static readonly (string Key, string Name)[] Categories =
    [
        ("antiques", "Antiques"), ("furniture", "Furniture"), ("electronics", "Electronics"), ("clothes", "Clothes"),
        ("books", "Books"), ("games", "Games"), ("accessories", "Accessories"), ("bags", "Bags"), ("shoes", "Shoes"), ("other", "Other")
    ];

    public static async Task SeedAsync(IServiceProvider services)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        if (await db.Categories.AnyAsync()) return;
        db.Categories.AddRange(Categories.Select(c => new Category { CategoryKey = c.Key, CategoryName = c.Name, IsActive = true }));
        await db.SaveChangesAsync();
    }
}
