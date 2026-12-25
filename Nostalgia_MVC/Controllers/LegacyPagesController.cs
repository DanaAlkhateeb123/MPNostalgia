using System.Security.Claims;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ViewEngines;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Controllers;

[Route("legacy")]
[Route("legacy/{**page}")]
public sealed class LegacyPagesController(ApplicationDbContext db, ICompositeViewEngine viewEngine) : Controller
{
    [HttpGet]
    public async Task<IActionResult> Render(string? page)
    {
        if (User.Identity?.IsAuthenticated == true && User.IsInRole(Nostalgia_MVC.Data.AdminBootstrapper.CourierRole)
            && (string.IsNullOrWhiteSpace(page) || !page.StartsWith("courier/", StringComparison.OrdinalIgnoreCase)))
            return Redirect("/legacy/courier/dashboard");
        if (string.IsNullOrWhiteSpace(page)) return View("~/Views/Pages/home/home.cshtml");

        var relative = page.Replace('\\', '/');
        if (!relative.EndsWith(".html", StringComparison.OrdinalIgnoreCase)) return NotFound();
        relative = relative[..^5];
        if (relative.Split('/').Any(part => part is "" or "." or "..")) return NotFound();

        // Orders used to be one page with a switch; older notifications and bookmarks still point to it.
        if (relative.Equals("user-orders/user-orders", StringComparison.OrdinalIgnoreCase))
            return Redirect(Request.Query["view"] == "selling" ? "/legacy/user-selling/user-selling.html" : "/legacy/user-buying/user-buying.html");

        var viewPath = $"~/Views/Pages/{relative}.cshtml";
        if (!viewEngine.GetView(null, viewPath, isMainPage: true).Success) return NotFound();
        if (relative.Equals("item-details/item-details", StringComparison.OrdinalIgnoreCase))
        {
            ViewData["InitialListingJson"] = await LoadInitialListingAsync();
            string[] marketplaceCategoryKeys = ["antiques", "furniture", "electronics", "clothes", "books", "games", "accessories", "bags", "shoes", "other"];
            ViewData["SidebarCategories"] = await db.Categories.AsNoTracking()
                .Where(c => c.IsActive && marketplaceCategoryKeys.Contains(c.CategoryKey))
                .OrderBy(c => c.CategoryName).ToListAsync();
        }
        return View(viewPath);
    }

    private async Task<string> LoadInitialListingAsync()
    {
        if (!int.TryParse(Request.Query["item"], out var listingId)) return "null";
        var listing = await db.Listings
            .Include(x => x.Auction)
            .Include(x => x.Category)
            .Include(x => x.Seller)
            .Include(x => x.Images)
            .SingleOrDefaultAsync(x => x.ListingId == listingId);
        if (listing is null) return "null";

        int? viewerId = int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;
        var hasActiveOrder = await db.Orders.AnyAsync(o => o.ListingId == listingId && o.Status != "Cancelled");
        var isPublic = listing.Status is "approved" or "active" or "published"
            && (listing.Auction is null || listing.Auction.Status is "active" or "live")
            && !hasActiveOrder;
        var isSeller = viewerId.HasValue && viewerId.Value == listing.SellerId;
        var isAdmin = User.IsInRole("ADMIN");
        if (!isPublic && !isSeller && !isAdmin) return "null";

        if (isPublic && viewerId != listing.SellerId && !isAdmin)
        {
            db.ListingViews.Add(new ListingView { ListingId = listingId, ViewerUserId = viewerId, ViewedAt = DateTime.UtcNow });
            await db.SaveChangesAsync();
        }

        ViewData["CurrentCategoryKey"] = listing.Category.CategoryKey;
        var firstImage = listing.Images.OrderBy(i => i.SortOrder).FirstOrDefault();
        var ratingQuery = db.Reviews.Where(r => r.Order.SellerId == listing.SellerId && r.Order.Status == "Completed");
        var rating = await ratingQuery
            .Select(r => (double?)r.SellerRating).AverageAsync();
        var ratingCount = await ratingQuery.CountAsync();
        var initialListing = new
        {
            id = listing.ListingId,
            listingId = listing.ListingId,
            title = listing.Title,
            description = listing.Description,
            itemCondition = listing.ItemCondition,
            condition = listing.ItemCondition,
            material = listing.Material,
            itemLocation = listing.ItemLocation,
            location = listing.ItemLocation,
            listingType = listing.ListingType,
            price = listing.Price,
            currencyCode = listing.CurrencyCode,
            status = listing.Status,
            categoryKey = listing.Category.CategoryKey,
            categoryName = listing.Category.CategoryName,
            category = listing.Category.CategoryName,
            sellerName = $"{listing.Seller.FirstName} {listing.Seller.LastName}".Trim(),
            seller = $"{listing.Seller.FirstName} {listing.Seller.LastName}".Trim(),
            isOwner = isSeller, isOrdered = hasActiveOrder,
            sellerRating = rating,
            sellerRatingCount = ratingCount,
            sellerMemberSince = listing.Seller.CreatedAt,
            sellerAvatarUrl = listing.Seller.ProfilePhoto,
            sellerVerified = await db.VerifiedMemberIds().ContainsAsync(listing.SellerId),
            sellerCity = listing.Seller.City,
            imageUrl = firstImage?.ImageSource,
            image = firstImage?.ImageSource,
            images = listing.Images.OrderBy(i => i.SortOrder).Select(i => new { imageSource = i.ImageSource, altText = i.AltText, sortOrder = i.SortOrder }).ToArray(),
            auctionId = listing.Auction?.AuctionId
        };

        return JsonSerializer.Serialize(initialListing);
    }
}
