using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;
using Nostalgia_MVC.Services;

namespace Nostalgia_MVC.Controllers;

[ApiController, Route("api/listings")]
public sealed class ListingsApiController(ApplicationDbContext db) : ControllerBase
{
    private int? CurrentUserId => int.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;

    private static string PublicStatus(string status) => status.ToLowerInvariant() switch
    {
        "approved" or "published" or "active" => "Published",
        "pending" or "pending_approval" => "Pending",
        "sold" => "Sold",
        "rejected" => "Rejected",
        "blocked" => "Blocked",
        _ => status
    };

    [HttpGet]
    public async Task<IActionResult> Get([FromQuery] string? q, [FromQuery] int? categoryId, [FromQuery] string? categoryKey,
        [FromQuery] string? type, [FromQuery] string? status, [FromQuery] bool featured = false,
        [FromQuery] bool includeAuctions = false, [FromQuery] int limit = 0)
    {
        var query = db.Listings.AsNoTracking().Where(x => (x.Status == "approved" || x.Status == "active" || x.Status == "published") && !db.Orders.Any(o => o.ListingId == x.ListingId && o.Status != "Cancelled"));
        query = includeAuctions
            ? query.Where(x => x.Auction == null || x.Auction.Status == "active" || x.Auction.Status == "live")
            : query.Where(x => x.Auction == null && (x.ListingType == null || !x.ListingType.ToLower().Contains("auction")));
        if (!string.IsNullOrWhiteSpace(q)) query = query.Where(x => x.Title.Contains(q) || (x.Description != null && x.Description.Contains(q)));
        if (categoryId.HasValue) query = query.Where(x => x.CategoryId == categoryId.Value);
        if (!string.IsNullOrWhiteSpace(categoryKey)) query = query.Where(x => x.Category.CategoryKey == categoryKey.ToLower());
        if (!string.IsNullOrWhiteSpace(type)) query = query.Where(x => x.ListingType == type || x.ListingType.ToLower() == type.ToLower());
        if (!string.IsNullOrWhiteSpace(status) && !new[] { "published", "approved", "active" }.Contains(status.ToLowerInvariant())) return Ok(Array.Empty<object>());
        var rows = query.OrderByDescending(x => x.CreatedAt).Select(x => new
        {
            id = x.ListingId, listingId = x.ListingId, x.Title, x.Description, x.ItemCondition, condition = x.ItemCondition,
            x.Material, x.ItemLocation, location = x.ItemLocation, x.ListingType, x.Price, x.CurrencyCode,
            status = x.Status == "approved" || x.Status == "active" || x.Status == "published" ? "Published" : x.Status == "pending" || x.Status == "pending_approval" ? "Pending" : x.Status == "sold" ? "Sold" : x.Status == "rejected" ? "Rejected" : x.Status == "blocked" ? "Blocked" : x.Status, categoryKey = x.Category.CategoryKey, categoryName = x.Category.CategoryName, category = x.Category.CategoryName,
            sellerName = x.Seller.FirstName + " " + x.Seller.LastName, seller = x.Seller.FirstName + " " + x.Seller.LastName,
            sellerAvatarUrl = x.Seller.ProfilePhoto, sellerVerified = db.VerifiedMemberIds().Contains(x.SellerId),
            sellerRating = db.Reviews.Where(r => r.Order.SellerId == x.SellerId && r.Order.Status == "Completed").Select(r => (double?)r.SellerRating).Average(),
            sellerRatingCount = db.Reviews.Count(r => r.Order.SellerId == x.SellerId && r.Order.Status == "Completed"),
            sellerMemberSince = x.Seller.CreatedAt,
            imageUrl = x.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault(),
            image = x.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault(),
            images = x.Images.OrderBy(i => i.SortOrder).Select(i => new { i.ImageSource, i.AltText, i.SortOrder }),
            x.CreatedAt, auctionId = x.Auction == null ? (int?)null : x.Auction.AuctionId
        });
        if (featured) rows = rows.OrderByDescending(x => x.CreatedAt);
        if (limit is > 0 and <= 100) rows = rows.Take(limit);
        return Ok(await rows.ToListAsync());
    }

    public sealed record RecentListing(int Id, string Title, decimal? Price, string CurrencyCode, string? ImageUrl);

    /// <summary>A member gets the history of their own account, on any device. A visitor has none, and an administrator's visits are not counted, so for them the browser sends the ids it remembers.</summary>
    [HttpGet("recently-viewed")]
    public async Task<IActionResult> RecentlyViewed([FromQuery] string? ids, [FromQuery] int current = 0)
    {
        Response.Headers.CacheControl = "no-store";
        var keys = CurrentUserId is int memberId && !User.IsInRole("ADMIN")
            ? await db.ListingViews.AsNoTracking().Where(v => v.ViewerUserId == memberId && v.ListingId != current && v.Listing.SellerId != memberId)
                .GroupBy(v => v.ListingId).OrderByDescending(g => g.Max(v => v.ViewedAt)).Select(g => g.Key).Take(30).ToArrayAsync()
            : (ids ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries).Take(12)
            .Select(s => int.TryParse(s, out var id) ? id : 0).Where(id => id > 0 && id != current).Distinct().ToArray();
        var rows = await db.Listings.AsNoTracking()
            .Where(x => keys.Contains(x.ListingId) && (x.Status == "approved" || x.Status == "active" || x.Status == "published")
                && !db.Orders.Any(o => o.ListingId == x.ListingId && o.Status != "Cancelled"))
            .Select(x => new RecentListing(x.ListingId, x.Title, x.Price, x.CurrencyCode,
                x.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault())).ToListAsync();
        return Ok(keys.Select(id => rows.FirstOrDefault(x => x.Id == id)).Where(x => x != null).Take(5));
    }
    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetById(int id)
    {
        var listing = await db.Listings.Include(x => x.Auction).SingleOrDefaultAsync(x => x.ListingId == id);
        if (listing is null) return NotFound();
        var viewerId = CurrentUserId;
        var hasActiveOrder = await db.Orders.AnyAsync(o => o.ListingId == id && o.Status != "Cancelled");
        var publicListing = (listing.Status is "approved" or "active" or "published") && (listing.Auction is null || listing.Auction.Status is "active" or "live") && !hasActiveOrder;
        var allowed = publicListing || viewerId == listing.SellerId || User.IsInRole("ADMIN");
        if (!allowed) return NotFound();
        if (publicListing && viewerId != listing.SellerId && !User.IsInRole("ADMIN"))
        {
            db.ListingViews.Add(new ListingView { ListingId = id, ViewerUserId = viewerId, ViewedAt = DateTime.UtcNow });
            await db.SaveChangesAsync();
        }
        var item = await db.Listings.AsNoTracking().Where(x => x.ListingId == id).Select(x => new
        {
            id = x.ListingId, listingId = x.ListingId, x.Title, x.Description, x.ItemCondition, condition = x.ItemCondition,
            x.Material, x.ItemLocation, location = x.ItemLocation, x.ListingType, x.Price, x.CurrencyCode, status = x.Status == "approved" || x.Status == "active" || x.Status == "published" ? "Published" : x.Status == "pending" || x.Status == "pending_approval" ? "Pending" : x.Status == "sold" ? "Sold" : x.Status == "rejected" ? "Rejected" : x.Status == "blocked" ? "Blocked" : x.Status,
            x.CategoryId, categoryKey = x.Category.CategoryKey, categoryName = x.Category.CategoryName, category = x.Category.CategoryName,
            sellerName = x.Seller.FirstName + " " + x.Seller.LastName, seller = x.Seller.FirstName + " " + x.Seller.LastName,
            sellerAvatarUrl = x.Seller.ProfilePhoto, sellerVerified = db.VerifiedMemberIds().Contains(x.SellerId), sellerCity = x.Seller.City, isOwner = viewerId == x.SellerId, isOrdered = hasActiveOrder,
            sellerRating = db.Reviews.Where(r => r.Order.SellerId == x.SellerId && r.Order.Status == "Completed").Select(r => (double?)r.SellerRating).Average(),
            sellerRatingCount = db.Reviews.Count(r => r.Order.SellerId == x.SellerId && r.Order.Status == "Completed"),
            sellerMemberSince = x.Seller.CreatedAt,
            imageUrl = x.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault(),
            image = x.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault(),
            images = x.Images.OrderBy(i => i.SortOrder).Select(i => new { i.ImageSource, i.AltText, i.SortOrder }),
            auctionId = x.Auction == null ? (int?)null : x.Auction.AuctionId,
            auction = x.Auction == null ? null : new { id = x.Auction.AuctionId, x.Auction.CurrentBid, x.Auction.StartingPrice, x.Auction.StartsAt, x.Auction.EndsAt, x.Auction.Status }
        }).SingleAsync();
        return Ok(item);
    }

    public sealed record ListingInput(string? Title, string? Description, string? ItemCondition, string? Material,
        string? ItemLocation, string? ListingType, decimal? Price, int? CategoryId, string? CategoryKey,
        string? CurrencyCode, DateTime? StartsAt, DateTime? EndsAt, string? Status, Guid? SubmissionId = null, string? Story = null);

    private async Task<(ListingInput? Input, List<IFormFile> Files)> ReadInputAsync()
    {
        if (Request.HasFormContentType)
        {
            var form = await Request.ReadFormAsync();
            decimal? price = decimal.TryParse(form["price"], System.Globalization.NumberStyles.Number, System.Globalization.CultureInfo.InvariantCulture, out var p) ? p : null;
            int? categoryId = int.TryParse(form["categoryId"], out var c) ? c : null;
            DateTime? startsAt = DateTime.TryParse(form["startsAt"], null, System.Globalization.DateTimeStyles.RoundtripKind, out var start) ? start : null;
            DateTime? endsAt = DateTime.TryParse(form["endsAt"], null, System.Globalization.DateTimeStyles.RoundtripKind, out var end) ? end : null;
            var input = new ListingInput(form["title"], form["description"], form["itemCondition"], form["material"], form["itemLocation"], form["listingType"], price, categoryId, form["categoryKey"], form["currencyCode"], startsAt, endsAt, form["status"], Guid.TryParse(form["submissionId"], out var submissionId) ? submissionId : null, form.TryGetValue("story", out var story) ? story.ToString() : null);
            return (input, form.Files.GetFiles("images").ToList());
        }
        var json = await Request.ReadFromJsonAsync<ListingInput>();
        return (json, new List<IFormFile>());
    }

    private static async Task<List<ListingImage>?> ConvertImagesAsync(IEnumerable<IFormFile> files)
    {
        var list = files.ToList();
        if (list.Count > 10 || list.Any(f => f.Length == 0 || f.Length > 8_000_000 || !new[] { "image/jpeg", "image/png", "image/webp", "image/gif" }.Contains(f.ContentType.ToLowerInvariant()))) return null;
        var output = new List<ListingImage>();
        for (var i = 0; i < list.Count; i++)
        {
            await using var stream = new MemoryStream(); await list[i].CopyToAsync(stream);
            output.Add(new ListingImage { ImageSource = $"data:{list[i].ContentType};base64,{Convert.ToBase64String(stream.ToArray())}", AltText = Path.GetFileNameWithoutExtension(list[i].FileName)[..Math.Min(200, Path.GetFileNameWithoutExtension(list[i].FileName).Length)], SortOrder = i + 1 });
        }
        return output;
    }

    [Authorize(Roles = AdminBootstrapper.UserRole), HttpPost("photo-suggestion"), RequestSizeLimit(Nostalgia_MVC.Services.ListingPhotoService.MaxPhotoBytes + 20_000)]
    public async Task<IActionResult> PhotoSuggestion(IFormFile? photo, [FromForm] string? language, [FromServices] Nostalgia_MVC.Services.ListingPhotoService photos, CancellationToken cancellationToken)
    {
        if (photo is null || photo.Length == 0 || photo.Length > Nostalgia_MVC.Services.ListingPhotoService.MaxPhotoBytes) return BadRequest(new { message = "This photo could not be read. Please try another one." });
        await using var stream = new MemoryStream(); await photo.CopyToAsync(stream, cancellationToken);
        var (result, error, status) = await photos.SuggestAsync(CurrentUserId!.Value, stream.ToArray(), language == "ar", cancellationToken);
        return error is null ? Ok(result) : StatusCode(status, new { message = error });
    }

    public sealed record StoryNotes(string? Title, string? Origin, string? Owner, string? Memory);

    [Authorize(Roles = AdminBootstrapper.UserRole), HttpPost("antique-estimate"), RequestSizeLimit(ListingPhotoService.MaxPhotoBytes + 20_000)]
    public async Task<IActionResult> AntiqueEstimate(IFormFile? photo, [FromServices] AntiqueStoryService stories, CancellationToken cancellationToken)
    {
        if (photo is null || photo.Length == 0 || photo.Length > ListingPhotoService.MaxPhotoBytes) return BadRequest(new { message = "This photo could not be read. Please try another one." });
        await using var stream = new MemoryStream(); await photo.CopyToAsync(stream, cancellationToken);
        var (result, error, status) = await stories.EstimateAsync(CurrentUserId!.Value, stream.ToArray(), cancellationToken);
        return error is null ? Ok(result) : StatusCode(status, new { message = error });
    }

    [Authorize(Roles = AdminBootstrapper.UserRole), HttpPost("antique-story")]
    public async Task<IActionResult> AntiqueStory([FromBody] StoryNotes notes, [FromServices] AntiqueStoryService stories, CancellationToken cancellationToken)
    {
        var (story, error, status) = await stories.WriteAsync(CurrentUserId!.Value, notes.Title, notes.Origin, notes.Owner, notes.Memory, cancellationToken);
        return error is null ? Ok(new { story }) : StatusCode(status, new { message = error });
    }

    /// <summary>The story card of an antique, for whoever may see the item itself. An item without one answers with no content.</summary>
    [HttpGet("{id:int}/story")]
    public async Task<IActionResult> Story(int id)
    {
        var viewerId = CurrentUserId; var isAdmin = User.IsInRole(AdminBootstrapper.AdminRole);
        var story = await db.ListingStories.AsNoTracking().Where(s => s.ListingId == id && (isAdmin || s.Listing.SellerId == viewerId
                || (s.Listing.Auction == null
                    ? (s.Listing.Status == "approved" || s.Listing.Status == "active" || s.Listing.Status == "published") && !db.Orders.Any(o => o.ListingId == id && o.Status != "Cancelled")
                    : s.Listing.Auction.Status == "active" || s.Listing.Auction.Status == "live" || s.Listing.Auction.Status == "ended")))
            .Select(s => new { s.Text, s.Period, s.PeriodBySeller, s.Kind, s.Signs }).SingleOrDefaultAsync();
        return story is null ? NoContent() : Ok(new { story.Text, story.Period, story.PeriodBySeller, story.Kind, signs = story.Signs.Split(',', StringSplitOptions.RemoveEmptyEntries) });
    }

    [Authorize(Roles = AdminBootstrapper.UserRole), HttpPost]
    [RequestSizeLimit(55_000_000)]
    public async Task<IActionResult> Create()
    {
        var (input, files) = await ReadInputAsync();
        if (input is null) return BadRequest(new { message = "Listing details are required." });
        var title = input.Title?.Trim(); var typeText = input.ListingType?.Trim().ToLowerInvariant() ?? "";
        var type = typeText.Contains("auction") ? "auction" : "fixed";
        if (string.IsNullOrWhiteSpace(title) || title.Length > 200 || string.IsNullOrWhiteSpace(input.ItemCondition) || string.IsNullOrWhiteSpace(input.Material) || string.IsNullOrWhiteSpace(input.ItemLocation)) return BadRequest(new { message = "Title, condition, material, and location are required." });
        var category = input.CategoryId.HasValue ? await db.Categories.SingleOrDefaultAsync(c => c.CategoryId == input.CategoryId && c.IsActive) : await db.Categories.SingleOrDefaultAsync(c => c.CategoryKey == input.CategoryKey && c.IsActive);
        if (category is null) return BadRequest(new { message = "Category is unavailable." });
        if (type == "fixed" && input.Price is null or <= 0) return BadRequest(new { message = "A fixed price listing needs a positive price." });
        if (type == "auction" && (input.Price is null or <= 0 || input.StartsAt is null || input.EndsAt is null || input.EndsAt <= input.StartsAt)) return BadRequest(new { message = "Provide a positive auction starting price and a valid time range." });
        var images = await ConvertImagesAsync(files);
        if (images is null) return BadRequest(new { message = "Upload up to 10 JPEG, PNG, WEBP or GIF images, no larger than 8 MB each." });
        if (images.Count == 0) return BadRequest(new { message = "Add at least one photo to your listing." });
        var sellerId = CurrentUserId!.Value; var now = DateTime.UtcNow;
        if (input.SubmissionId is Guid existingKey && existingKey != Guid.Empty)
        {
            var existingId = await db.Listings.Where(l => l.SellerId == sellerId && l.SubmissionId == existingKey).Select(l => (int?)l.ListingId).SingleOrDefaultAsync();
            if (existingId.HasValue) return Ok(new { id = existingId.Value, listingId = existingId.Value, status = "Pending" });
        }
        const string currency = "JOD";
        if (!string.IsNullOrWhiteSpace(input.CurrencyCode) && !string.Equals(input.CurrencyCode.Trim(), currency, StringComparison.OrdinalIgnoreCase)) return BadRequest(new { message = "All marketplace prices must use JOD." });
        var item = new Listing { SubmissionId = input.SubmissionId == Guid.Empty ? null : input.SubmissionId, SellerId = sellerId, CategoryId = category.CategoryId, Title = title, Description = input.Description?.Trim(), ItemCondition = input.ItemCondition.Trim(), Material = input.Material.Trim(), ItemLocation = input.ItemLocation.Trim(), ListingType = type, Price = input.Price, CurrencyCode = currency, Status = "pending", SubmittedAt = now, CreatedAt = now, Images = images };
        if (AntiqueStoryService.Apply(item, category.CategoryKey, input.Story) is string storyError) return BadRequest(new { message = storyError });
        if (type == "auction") item.Auction = new Auction { StartingPrice = input.Price!.Value, CurrentBid = input.Price.Value, CurrencyCode = currency, StartsAt = input.StartsAt!.Value, EndsAt = input.EndsAt!.Value, Status = "pending_approval" };
        db.Listings.Add(item);
        var adminRoleId = await db.Roles.Where(role => role.Name == AdminBootstrapper.AdminRole).Select(role => (int?)role.Id).SingleOrDefaultAsync();
        if (adminRoleId.HasValue)
        {
            var adminIds = await db.UserRoles.Where(userRole => userRole.RoleId == adminRoleId.Value).Select(userRole => userRole.UserId).ToListAsync();
            foreach (var adminId in adminIds)
            {
                db.Notifications.Add(new Notification
                {
                    UserId = adminId,
                    Category = "listings",
                    NotificationType = "ListingSubmittedForReview",
                    Title = "New listing awaiting review",
                    Body = $"A new listing, ‘{item.Title}’, was submitted and is waiting for your review.",
                    ActionText = "Review listing",
                    Href = "../admin-listings/admin-listings.html",
                    Listing = item
                });
            }
        }
        try { await db.SaveChangesAsync(); }
        catch (DbUpdateException ex) when (input.SubmissionId.HasValue && ex.InnerException is Microsoft.Data.SqlClient.SqlException sql && (sql.Number == 2601 || sql.Number == 2627))
        {
            db.ChangeTracker.Clear();
            var existingId = await db.Listings.Where(l => l.SellerId == sellerId && l.SubmissionId == input.SubmissionId).Select(l => (int?)l.ListingId).SingleOrDefaultAsync();
            if (!existingId.HasValue) throw;
            return Ok(new { id = existingId.Value, listingId = existingId.Value, status = "Pending" });
        }
        return CreatedAtAction(nameof(GetById), new { id = item.ListingId }, new { id = item.ListingId, listingId = item.ListingId, status = "Pending" });
    }

    [Authorize, HttpGet("mine"), HttpGet("~/api/users/me/listings")]
    public async Task<IActionResult> Mine([FromQuery] string? status = null)
    {
        var sellerId = CurrentUserId!.Value;
        var query = db.Listings.AsNoTracking().Where(x => x.SellerId == sellerId);
        if (!string.IsNullOrWhiteSpace(status)) query = query.Where(x => x.Status.ToLower() == status.ToLower());
        return Ok(await query.OrderByDescending(x => x.CreatedAt).Select(x => new { id = x.ListingId, listingId = x.ListingId, x.Title, x.Description, x.ItemCondition, condition = x.ItemCondition, x.Material, x.ItemLocation, location = x.ItemLocation, x.ListingType, type = x.ListingType, x.Price, x.CurrencyCode, hasOrder = db.Orders.Any(o => o.ListingId == x.ListingId && o.Status != "Cancelled"), saleAmount = db.Orders.Where(o => o.ListingId == x.ListingId && o.Status == "Completed").Select(o => (decimal?)o.ItemPrice).FirstOrDefault(), orderStatus = db.Orders.Where(o => o.ListingId == x.ListingId && o.Status != "Cancelled").OrderByDescending(o => o.CreatedAt).Select(o => o.Status).FirstOrDefault(), canEdit = x.Status != "sold" && !db.Orders.Any(o => o.ListingId == x.ListingId && o.Status != "Cancelled") && (x.Auction == null || (x.Auction.Status != "cancelled" && !x.Auction.Bids.Any())), canDelete = !db.Orders.Any(o => o.ListingId == x.ListingId) && x.Auction == null, status = x.Auction != null && x.Auction.Status == "paused" ? "Paused" : x.Status == "approved" || x.Status == "active" || x.Status == "published" ? "Published" : x.Status == "pending" || x.Status == "pending_approval" ? "Pending" : x.Status == "sold" ? "Sold" : x.Status == "rejected" ? "Rejected" : x.Status == "blocked" ? "Blocked" : x.Status, x.CreatedAt, x.SubmittedAt, x.ReviewReason, previousReviewReason = x.PreviousReviewReason, x.Category.CategoryName, category = x.Category.CategoryName, categoryKey = x.Category.CategoryKey, imageUrl = x.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault(), image = x.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault(), viewCount = x.Views.Count, favoriteCount = x.Favorites.Count, saveCount = x.Favorites.Count, auctionId = x.Auction == null ? (int?)null : x.Auction.AuctionId, auctionStatus = x.Auction == null ? null : x.Auction.Status, startsAt = x.Auction == null ? (DateTime?)null : x.Auction.StartsAt, endsAt = x.Auction == null ? (DateTime?)null : x.Auction.EndsAt, currentBid = x.Auction == null ? (decimal?)null : x.Auction.CurrentBid, bidCount = x.Auction == null ? 0 : x.Auction.Bids.Count }).ToListAsync());
    }

    [Authorize, HttpGet("~/api/users/me/listings/analytics")]
    public async Task<IActionResult> Analytics([FromQuery] string metric = "views")
    {
        if (metric is not ("views" or "saves")) return BadRequest(new { message = "Metric must be views or saves." });
        var userId = CurrentUserId!.Value; var jordanNow = JordanTime.Now; var labels = Enumerable.Range(0, 6).Select(i => new DateTime(jordanNow.Year, jordanNow.Month, 1).AddMonths(-5 + i)).ToArray();
        var listingIds = await db.Listings.AsNoTracking().Where(x => x.SellerId == userId).Select(x => x.ListingId).ToListAsync();
        var values = new List<int>();
        foreach (var month in labels)
        {
            var monthUtc = JordanTime.ToUtc(month); var nextUtc = JordanTime.ToUtc(month.AddMonths(1));
            var count = metric == "views"
                ? await db.ListingViews.CountAsync(v => listingIds.Contains(v.ListingId) && v.ViewedAt >= monthUtc && v.ViewedAt < nextUtc)
                : await db.Favorites.CountAsync(f => listingIds.Contains(f.ListingId) && f.CreatedAt >= monthUtc && f.CreatedAt < nextUtc);
            values.Add(count);
        }
        return Ok(new { labels = labels.Select(x => x.ToString("MMM yyyy")), values });
    }

    [Authorize(Roles = AdminBootstrapper.UserRole), HttpPut("{id:int}")]
    [RequestSizeLimit(55_000_000)]
    public async Task<IActionResult> Update(int id)
    {
        var sellerId = CurrentUserId!.Value;
        await using var transaction = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        var item = await db.Listings.Include(x => x.Images).Include(x => x.Auction).Include(x => x.Story).SingleOrDefaultAsync(x => x.ListingId == id);
        if (item is null) return NotFound(); if (item.SellerId != sellerId) return Forbid(); if (item.Status == "sold") return Conflict(new { message = "Sold listings cannot be edited." });
        if (await db.Orders.AnyAsync(o => o.ListingId == id && o.Status != "Cancelled"))
            return Conflict(new { message = "A listing with an active order cannot be edited." });
        var (input, files) = await ReadInputAsync(); if (input is null) return BadRequest(new { message = "Listing changes are required." });
        var nextStatus = input.Status?.Trim().ToLowerInvariant();
        if (!string.IsNullOrWhiteSpace(input.CurrencyCode) && !string.Equals(input.CurrencyCode.Trim(), "JOD", StringComparison.OrdinalIgnoreCase)) return BadRequest(new { message = "All marketplace prices must use JOD." });
        if (!string.IsNullOrWhiteSpace(input.ListingType))
        {
            var requestedType = input.ListingType.Contains("auction", StringComparison.OrdinalIgnoreCase) ? "auction" : "fixed";
            if (requestedType != item.ListingType) return Conflict(new { message = "A listing's type cannot be changed after it is created." });
        }
        item.CurrencyCode = "JOD";
        if (item.Auction is not null) item.Auction.CurrencyCode = "JOD";
        if (!string.IsNullOrWhiteSpace(nextStatus) && nextStatus is not ("pending" or "resubmit")) return BadRequest(new { message = "Seller listing status can only be resubmitted for review." });
        if ((item.Status is "approved" or "active" or "published") && nextStatus != "pending") return Conflict(new { message = "An active listing must be resubmitted for review after editing." });
        if (item.Auction?.Status == "cancelled") return Conflict(new { message = "This auction was cancelled by the marketplace. Create a new listing instead." });
        if (item.Auction is not null && await db.Bids.AnyAsync(b => b.AuctionId == item.Auction.AuctionId)) return Conflict(new { message = "An auction with bids cannot be edited." });
        if (input.Title is not null) item.Title = input.Title.Trim();
        if (input.Description is not null) item.Description = input.Description.Trim();
        if (input.ItemCondition is not null) item.ItemCondition = input.ItemCondition.Trim();
        if (input.Material is not null) item.Material = input.Material.Trim();
        if (input.ItemLocation is not null) item.ItemLocation = input.ItemLocation.Trim();
        if (input.Price.HasValue) item.Price = input.Price;
        if (string.IsNullOrWhiteSpace(item.Title) || item.Title.Length > 200 || string.IsNullOrWhiteSpace(item.ItemCondition) || string.IsNullOrWhiteSpace(item.Material) || string.IsNullOrWhiteSpace(item.ItemLocation)) return BadRequest(new { message = "Title, condition, material, and location are required." });
        if (item.Price is null or <= 0) return BadRequest(new { message = "The listing price must be greater than zero." });
        if (input.CategoryId.HasValue || input.CategoryKey is not null)
        {
            var category = input.CategoryId.HasValue ? await db.Categories.SingleOrDefaultAsync(c => c.CategoryId == input.CategoryId && c.IsActive) : await db.Categories.SingleOrDefaultAsync(c => c.CategoryKey == input.CategoryKey && c.IsActive);
            if (category is null) return BadRequest(new { message = "Category is unavailable." }); item.CategoryId = category.CategoryId;
        }
        var categoryKey = await db.Categories.Where(c => c.CategoryId == item.CategoryId).Select(c => c.CategoryKey).SingleAsync();
        if (AntiqueStoryService.Apply(item, categoryKey, input.Story) is string storyError) return BadRequest(new { message = storyError });
        if (item.Auction is not null)
        {
            // The form works in whole minutes, so a start within the same minute is the saved start left unchanged.
            var startChanged = input.StartsAt.HasValue && Math.Abs((input.StartsAt.Value - item.Auction.StartsAt).TotalMinutes) >= 1;
            if (startChanged) item.Auction.StartsAt = input.StartsAt!.Value;
            if (input.EndsAt.HasValue) item.Auction.EndsAt = input.EndsAt.Value;
            if (startChanged && item.Auction.StartsAt <= DateTime.UtcNow) return BadRequest(new { message = "Choose an auction start time in the future." });
            if (item.Auction.EndsAt <= DateTime.UtcNow || item.Auction.EndsAt <= item.Auction.StartsAt) return BadRequest(new { message = "Choose an auction end time in the future and after the start." });
            item.Auction.ClosedAt = null;
            item.Auction.WinnerUserId = null;
            item.Auction.StartingPrice = item.Price.Value;
            item.Auction.CurrentBid = item.Price.Value;
            item.Auction.Status = "pending_approval";
        }
        if (files.Count > 0)
        {
            var images = await ConvertImagesAsync(files); if (images is null) return BadRequest(new { message = "Upload up to 10 valid listing images, no larger than 8 MB each." });
            db.ListingImages.RemoveRange(item.Images); item.Images.Clear(); foreach (var image in images) item.Images.Add(image);
        }
        if (nextStatus is "pending" or "resubmit")
        {
            item.PreviousReviewReason = item.ReviewReason; item.ReviewReason = null; item.Status = "pending"; item.SubmittedAt = DateTime.UtcNow;
            var adminRoleId = await db.Roles.Where(role => role.Name == AdminBootstrapper.AdminRole).Select(role => (int?)role.Id).SingleOrDefaultAsync();
            if (adminRoleId.HasValue)
            {
                var adminIds = await db.UserRoles.Where(userRole => userRole.RoleId == adminRoleId.Value).Select(userRole => userRole.UserId).ToListAsync();
                foreach (var adminId in adminIds)
                    db.Notifications.Add(new Notification { UserId = adminId, Category = "listings", NotificationType = "ListingResubmittedForReview", Title = "Listing resubmitted for review", Body = $"The seller updated ‘{item.Title}’ and it is waiting for your review.", ActionText = "Review listing", Href = "../admin-listings/admin-listings.html", Listing = item });
            }
        }
        await db.SaveChangesAsync(); await transaction.CommitAsync(); return NoContent();
    }

    [Authorize(Roles = AdminBootstrapper.UserRole), HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var sellerId = CurrentUserId!.Value;
        await using var transaction = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        var item = await db.Listings.SingleOrDefaultAsync(x => x.ListingId == id);
        if (item is null) return NotFound(); if (item.SellerId != sellerId) return Forbid();
        if (await db.Orders.AnyAsync(o => o.ListingId == id)) return Conflict(new { message = "A listing with order history cannot be deleted." });
        if (await db.Auctions.AnyAsync(a => a.ListingId == id)) return Conflict(new { message = "Auction listings with auction history cannot be deleted." });
        var notices = await db.Notifications.Where(n => n.ListingId == id).ToListAsync();
        foreach (var notice in notices) { notice.ListingId = null; notice.Href = null; notice.ActionText = null; }
        await db.SaveChangesAsync();
        db.Listings.Remove(item); await db.SaveChangesAsync(); await transaction.CommitAsync(); return NoContent();
    }
}

