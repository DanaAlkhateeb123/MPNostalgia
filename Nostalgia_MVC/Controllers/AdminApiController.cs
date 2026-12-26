using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Models;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Services;

namespace Nostalgia_MVC.Controllers;

[ApiController, Authorize(Roles = "ADMIN"), Route("api/admin")]
public sealed class AdminApiController(ApplicationDbContext db, UserManager<Models.NostalgiaUser> users, AuditTrail audit, SiteRules rules) : ControllerBase
{
    private sealed record AdminFeedbackRow(int Id, int? ContactId, string Name, string? Email, string Type, int? Rating, string Subject, string Message, string Status, DateTime Date, string? Reply = null);

    [HttpGet("overview")]
    public async Task<IActionResult> Overview() => Ok(new { Users = await db.Users.CountAsync(), PendingListings = await db.Listings.CountAsync(l => l.Status == "pending"), Orders = await db.Orders.CountAsync(), OpenFeedback = await db.Feedback.CountAsync(f => f.Status == "New"), Auctions = await db.Auctions.CountAsync(a => a.Status == "active" || a.Status == "live") });

    [HttpGet("dashboard")]
    public async Task<IActionResult> Dashboard([FromQuery] string range = "30d")
    {
        if (range is not ("7d" or "30d" or "90d" or "12m")) range = "30d";
        var now = DateTime.UtcNow; var jordanNow = JordanTime.Now;
        DateTime PeriodStart(string key)
        {
            var today = jordanNow.Date;
            return key switch { "7d" => today.AddDays(-6), "90d" => today.AddDays(-89), "12m" => new DateTime(jordanNow.Year, jordanNow.Month, 1).AddMonths(-11), _ => today.AddDays(-29) };
        }
        var startLocal = PeriodStart(range); var start = JordanTime.ToUtc(startLocal);
        var completed = await db.Orders.AsNoTracking().Where(o => o.Status == "Completed" && o.CreatedAt >= start).Select(o => new { o.TotalAmount, o.CommissionAmount, o.CreatedAt, o.Listing.CategoryId, Listing = o.Listing.Category.CategoryName, City = o.Delivery == null ? "Unknown" : o.Delivery.City }).ToListAsync();
        var allCurrentOrders = await db.Orders.AsNoTracking().CountAsync(o => o.CreatedAt >= start);
        var historyStartLocal = new DateTime(jordanNow.Year, jordanNow.Month, 1).AddMonths(-25);
        var historyStart = JordanTime.ToUtc(historyStartLocal);
        var salesHistory = await db.Orders.AsNoTracking().Where(o => o.Status == "Completed" && o.CreatedAt >= historyStart).Select(o => new { o.TotalAmount, o.CreatedAt }).ToListAsync();
        var orderHistory = await db.Orders.AsNoTracking().Where(o => o.CreatedAt >= historyStart).Select(o => o.CreatedAt).ToListAsync();
        var memberHistory = await db.Users.AsNoTracking().Where(u => u.CreatedAt >= JordanTime.ToUtc(historyStartLocal.AddYears(-1))).Select(u => u.CreatedAt).ToListAsync();
        object BuildPeriod(string key)
        {
            var monthly = key == "12m"; var count = key == "7d" ? 7 : monthly ? 12 : 10;
            var periodStart = PeriodStart(key); var periodEnd = monthly ? jordanNow.AddTicks(1) : jordanNow.Date.AddDays(1); var span = periodEnd - periodStart; var previousStart = monthly ? periodStart.AddMonths(-12) : periodStart - span;
            var labels = Enumerable.Range(0, count).Select(i => monthly ? periodStart.AddMonths(i) : periodStart.AddDays((int)Math.Floor((periodEnd - periodStart).TotalDays * i / count))).ToArray();
            int Index(DateTime date, DateTime from, DateTime to)
            {
                if (date < from || date >= to) return -1;
                if (monthly) return Math.Clamp((date.Year - from.Year) * 12 + date.Month - from.Month, 0, count - 1);
                return Math.Clamp((int)((date - from).TotalDays / ((to - from).TotalDays / count)), 0, count - 1);
            }
            var currentSales = new decimal[count]; var previousSales = new decimal[count]; var currentOrders = new int[count]; var previousOrders = new int[count]; var currentMembers = new int[count]; var previousMembers = new int[count];
            foreach (var row in salesHistory) { var localDate = JordanTime.ToJordan(row.CreatedAt); var i = Index(localDate, periodStart, periodEnd); if (i >= 0) currentSales[i] += row.TotalAmount; var p = Index(monthly ? localDate.AddMonths(12) : localDate + span, periodStart, periodEnd); if (p >= 0) previousSales[p] += row.TotalAmount; }
            foreach (var date in orderHistory) { var localDate = JordanTime.ToJordan(date); var i = Index(localDate, periodStart, periodEnd); if (i >= 0) currentOrders[i]++; var p = Index(monthly ? localDate.AddMonths(12) : localDate + span, periodStart, periodEnd); if (p >= 0) previousOrders[p]++; }
            foreach (var date in memberHistory) { var localDate = JordanTime.ToJordan(date); var i = Index(localDate, periodStart, periodEnd); if (i >= 0) currentMembers[i]++; var p = Index(monthly ? localDate.AddMonths(12) : localDate + span, periodStart, periodEnd); if (p >= 0) previousMembers[p]++; }
            return new { labels = labels.Select(d => monthly ? d.ToString("MMM yyyy") : d.ToString("MMM d")).ToArray(), sales = currentSales, previousSales, orders = currentOrders, previousOrders, newMembers = currentMembers, previousNewMembers = previousMembers };
        }
        var periods = new Dictionary<string, object> { ["7d"] = BuildPeriod("7d"), ["30d"] = BuildPeriod("30d"), ["90d"] = BuildPeriod("90d"), ["12m"] = BuildPeriod("12m") };
        var totalSales = completed.Sum(x => x.TotalAmount); var totalCommission = completed.Sum(x => x.CommissionAmount);
        var categoryMix = completed.GroupBy(x => new { x.CategoryId, x.Listing }).Select(g => new { id = g.Key.CategoryId, name = g.Key.Listing, value = g.Sum(x => x.TotalAmount) }).OrderByDescending(x => x.value).ToArray();
        var cityRows = completed.GroupBy(x => x.City).Select(g => new { name = g.Key, orders = g.Count() }).OrderByDescending(x => x.orders).ToArray();
        var ordersByStatus = (await db.Orders.AsNoTracking().Where(o => o.CreatedAt >= start).GroupBy(o => o.Status).Select(g => new { name = g.Key, orders = g.Count() }).ToListAsync()).OrderByDescending(x => x.orders).ToArray();
        var allListings = await db.Listings.AsNoTracking().CountAsync(l => l.CreatedAt >= start);
        var approvedListings = await db.Listings.AsNoTracking().CountAsync(l => l.CreatedAt >= start && (l.Status == "approved" || l.Status == "active" || l.Status == "published"));
        var pending = await db.Listings.AsNoTracking().Where(l => l.Status == "pending").OrderBy(l => l.SubmittedAt).Select(l => new { id = l.ListingId, l.Title, sellerName = l.Seller.FirstName + " " + l.Seller.LastName, sellerEmail = l.Seller.Email, categoryName = l.Category.CategoryName, condition = l.ItemCondition, l.Material, location = l.ItemLocation, type = l.ListingType, price = l.Price, status = l.Status, l.ReviewReason, image = l.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource).FirstOrDefault(), submittedAt = l.SubmittedAt, endAt = l.Auction == null ? (DateTime?)null : l.Auction.EndsAt }).ToListAsync();
        var liveAuctions = await db.Auctions.AsNoTracking().Where(a => (a.Status == "active" || a.Status == "live") && a.StartsAt <= now && a.EndsAt > now).CountAsync();
        var auctionRows = await db.Auctions.AsNoTracking().Where(a => (a.Status == "active" || a.Status == "live") && a.StartsAt <= now && a.EndsAt > now).OrderBy(a => a.EndsAt).Take(6).Select(a => new { id = a.AuctionId, title = a.Listing.Title, sellerName = a.Listing.Seller.FirstName + " " + a.Listing.Seller.LastName, currentBid = a.CurrentBid, a.StartingPrice, a.EndsAt, bidCount = a.Bids.Count(), watcherCount = db.AuctionReminders.Count(r => r.AuctionId == a.AuctionId), image = a.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/admin/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault() }).ToListAsync();
        // With nothing live, the last results are more useful than an empty box.
        var endedAuctions = await db.Auctions.AsNoTracking().Where(a => a.Status == "ended" && a.Bids.Any()).OrderByDescending(a => a.ClosedAt ?? a.EndsAt).Take(4).Select(a => new { id = a.AuctionId, title = a.Listing.Title, sellerName = a.Listing.Seller.FirstName + " " + a.Listing.Seller.LastName, currentBid = a.CurrentBid, a.StartingPrice, endsAt = a.ClosedAt ?? a.EndsAt, bidCount = a.Bids.Count(), image = a.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/admin/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault() }).ToListAsync();
        var recentOrders = await db.Orders.AsNoTracking().OrderByDescending(o => o.CreatedAt).Take(12).Select(o => new { id = o.OrderId, o.OrderNumber, listingTitle = o.Listing.Title, categoryName = o.Listing.Category.CategoryName, buyerName = o.Buyer.FirstName + " " + o.Buyer.LastName, sellerName = o.Seller.FirstName + " " + o.Seller.LastName, o.TotalAmount, o.CurrencyCode, status = o.Status, o.CreatedAt, image = o.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/admin/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault() }).ToListAsync();
        var sellerTotals = await db.Orders.AsNoTracking().Where(o => o.Status == "Completed" && o.CreatedAt >= start).GroupBy(o => o.SellerId).Select(g => new { UserId = g.Key, Sales = g.Sum(o => o.TotalAmount) }).OrderByDescending(x => x.Sales).Take(5).ToListAsync();
        var sellerIds = sellerTotals.Select(x => x.UserId).ToArray();
        var sellerUsers = await db.Users.AsNoTracking().Where(u => sellerIds.Contains(u.Id)).ToDictionaryAsync(u => u.Id);
        var bids = await db.Bids.AsNoTracking().Where(b => b.BidTime >= JordanTime.ToUtc(jordanNow.Date)).Select(b => new { b.BidTime, b.BidderId }).ToListAsync();
        var upliftAuctions = await db.Auctions.AsNoTracking().Where(a => a.Bids.Any() && a.StartingPrice > 0).Select(a => new { a.StartingPrice, a.CurrentBid }).ToListAsync();
        var bidUplift = upliftAuctions.Count == 0 ? 0 : Math.Round(upliftAuctions.Average(a => (double)((a.CurrentBid - a.StartingPrice) / a.StartingPrice * 100m)), 1);
        var hourCounts = Enumerable.Range(0, 24).Select(h => bids.Count(b => JordanTime.ToJordan(b.BidTime).Hour == h)).ToArray();
        var recentActivity = await db.OrderTrackingEvents.AsNoTracking().OrderByDescending(e => e.EventAt).ThenByDescending(e => e.TrackingEventId).Take(9).Select(e => new { status = e.Status, item = e.Order.Listing.Title, createdAt = e.EventAt }).ToListAsync();
        var everyOrder = await db.Orders.CountAsync(); var cancelledOrders = await db.Orders.CountAsync(o => o.Status == "Cancelled");
        var averageRating = await db.Reviews.Where(r => r.Order.Status == "Completed").Select(r => (double?)r.SellerRating).AverageAsync();
        var everyMessage = await db.Feedback.CountAsync(); var openMessages = await db.Feedback.CountAsync(f => f.Status == "New");
        var everyMember = await db.Users.CountAsync(); var verifiedMembers = await db.UserClaims.Where(x => x.ClaimType == MemberVerification.ClaimType).Select(x => x.UserId).Distinct().CountAsync();
        static int Share(int part, int whole) => whole == 0 ? 0 : (int)Math.Round(100d * part / whole);
        var health = new[]
        {
            new { label = "Average seller rating", value = averageRating is null ? "—" : $"{averageRating:0.0} / 5", percentage = (int)Math.Round((averageRating ?? 0) * 20) },
            new { label = "Orders not cancelled", value = $"{everyOrder - cancelledOrders} / {everyOrder}", percentage = Share(everyOrder - cancelledOrders, everyOrder) },
            new { label = "Messages you reviewed", value = $"{everyMessage - openMessages} / {everyMessage}", percentage = Share(everyMessage - openMessages, everyMessage) },
            new { label = "Verified members", value = $"{verifiedMembers} / {everyMember}", percentage = Share(verifiedMembers, everyMember) }
        };
        var activeMembers = await db.Users.CountAsync(u => u.LockoutEnd == null || u.LockoutEnd <= DateTimeOffset.UtcNow);
        var totalOrders = completed.Count;
        var funnel = new[] { new { name = "Listings created", count = allListings, percentage = 100d }, new { name = "Listings approved", count = approvedListings, percentage = allListings == 0 ? 0d : approvedListings * 100d / allListings }, new { name = "Orders completed", count = totalOrders, percentage = allListings == 0 ? 0d : totalOrders * 100d / allListings } };
        var viewHistory = await db.ListingViews.AsNoTracking().Where(v => v.ViewedAt >= JordanTime.ToUtc(jordanNow.Date.AddDays(-6))).Select(v => v.ViewedAt).ToListAsync();
        var heatmap = Enumerable.Range(0, 7).Select(day => { var date = jordanNow.Date.AddDays(-6 + day); return new { day = date.ToString("ddd"), values = Enumerable.Range(0, 24).Select(hour => viewHistory.Count(v => JordanTime.ToJordan(v).Date == date && JordanTime.ToJordan(v).Hour == hour)).ToArray() }; }).ToArray();
        return Ok(new { currencyCode = "JOD", grossSales = totalSales, platformRevenue = totalCommission, completedOrders = completed.Count, activeMembers, newListings = allListings, liveAuctions, conversionRate = allCurrentOrders == 0 ? 0 : Math.Round(100d * completed.Count / allCurrentOrders, 1), averageOrderValue = completed.Count == 0 ? 0 : Math.Round(totalSales / completed.Count, 2), periods = periods, categoryMix, ordersByCity = cityRows, funnel, ordersByStatus, auctions = auctionRows, endedAuctions, recentOrders, pendingListings = pending, topSellers = sellerTotals.Select(s => { var user = sellerUsers[s.UserId]; return new { name = user.FirstName + " " + user.LastName, city = user.City, sales = s.Sales, rating = db.Reviews.Where(r => r.Order.SellerId == s.UserId).Select(r => (double?)r.SellerRating).Average() }; }), bidsToday = bids.Count, activeBidders = bids.Select(b => b.BidderId).Distinct().Count(), bidUplift, bidsByHour = hourCounts.Select((count, hour) => new { hour, count }), heatmapDays = heatmap, heatmapHours = Enumerable.Range(0, 24).Select(h => h.ToString("00")), health, activityFeed = recentActivity });
    }

    /// <summary>A photo that is stored in the database, given back as a file so the page stays light.</summary>
    [HttpGet("images/{imageId:int}")]
    public async Task<IActionResult> Image(int imageId)
    {
        var source = await db.ListingImages.AsNoTracking().Where(i => i.ListingImageId == imageId).Select(i => i.ImageSource).SingleOrDefaultAsync();
        if (!StoredPicture.TryRead(source, out var bytes, out var type)) return NotFound();
        Response.Headers.CacheControl = "private, max-age=604800, immutable";
        Response.Headers.XContentTypeOptions = "nosniff";
        return File(bytes, type);
    }

    [HttpGet("listings")]
    public async Task<IActionResult> Listings([FromQuery] string? status = null) => Ok(await db.Listings.AsNoTracking().Where(l => status == null || status == "all" || l.Status.ToLower() == status.ToLower()).OrderByDescending(l => l.SubmittedAt).Select(l => new { id = l.ListingId, listingId = l.ListingId, l.Title, l.Description, status = l.Status == "approved" || l.Status == "active" ? "published" : l.Status, price = l.Price, l.CurrencyCode, submittedAt = l.SubmittedAt, l.CreatedAt, l.ReviewReason, previousReviewReason = l.PreviousReviewReason, sellerName = l.Seller.FirstName + " " + l.Seller.LastName, seller = l.Seller.Email, sellerEmail = l.Seller.Email, categoryName = l.Category.CategoryName, category = l.Category.CategoryName, condition = l.ItemCondition, itemCondition = l.ItemCondition, material = l.Material, location = l.ItemLocation, type = l.ListingType, listingType = l.ListingType, image = l.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/admin/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault(), startsAt = l.Auction == null ? (DateTime?)null : l.Auction.StartsAt, endAt = l.Auction == null ? (DateTime?)null : l.Auction.EndsAt }).ToListAsync());

    /// <summary>What the assistant already noticed about the listings that wait for a decision.</summary>
    [HttpGet("listings/checks")]
    public async Task<IActionResult> ListingChecks([FromServices] ListingCheckService checks, CancellationToken cancellationToken) => Ok(await checks.SavedAsync(cancellationToken));

    [HttpPost("listings/{id:int}/check")]
    public async Task<IActionResult> CheckListing(int id, [FromServices] ListingCheckService checks, CancellationToken cancellationToken) => await checks.CheckAsync(id, cancellationToken) is { } result ? Ok(result) : NotFound();

    public sealed record ReviewListingRequest(string Decision, string? Reason);
    [HttpPatch("listings/{id:int}"), HttpPost("listings/{id:int}/review")]
    public async Task<IActionResult> ReviewListing(int id, ReviewListingRequest request)
    {
        var decision = request.Decision.Trim().ToLowerInvariant() switch { "approve" or "approved" => "approved", "return" or "returned" or "block" or "blocked" => "blocked", "reject" or "rejected" => "rejected", _ => "" };
        if (decision.Length == 0) return BadRequest(new { message = "Decision must be approve, return or reject." });
        if (decision == "blocked" && string.IsNullOrWhiteSpace(request.Reason)) return BadRequest(new { message = "A reason is required when returning a listing to the seller." });
        var listing = await db.Listings.Include(l => l.Auction).SingleOrDefaultAsync(l => l.ListingId == id);
        if (listing is null) return NotFound(); if (listing.Status == "sold") return Conflict(new { message = "Sold listings cannot be reviewed." });
        if (decision == "approved" && listing.Auction is not null && listing.Auction.EndsAt <= DateTime.UtcNow) return Conflict(new { message = "This auction has expired and cannot be approved. Ask the seller to create a new listing." });
        if (listing.Auction is not null && (listing.Auction.Status is "ended" or "cancelled" || (listing.Auction.Status is "active" or "live" && await db.Bids.AnyAsync(b => b.AuctionId == listing.Auction.AuctionId))))
            return Conflict(new { message = "An auction with bids or a closed auction cannot be reviewed again." });
        var adminId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        await audit.AddAsync("Listings", decision == "approved" ? "Listing approved" : decision == "blocked" ? "Listing returned" : "Listing rejected", id, listing.Title, ListingWord(listing.Status), ListingWord(decision), request.Reason);
        listing.PreviousReviewReason = listing.ReviewReason; listing.ReviewReason = request.Reason?.Trim(); listing.Status = decision; listing.ReviewedAt = DateTime.UtcNow; listing.ReviewedByUserId = adminId;
        db.Notifications.Add(new Models.Notification { UserId = listing.SellerId, Category = "listings", NotificationType = decision == "approved" ? "ListingApproved" : decision == "blocked" ? "ListingReturned" : "ListingRejected", Title = decision == "approved" ? "Listing approved" : decision == "blocked" ? "Changes requested for your listing" : "Listing rejected", Body = decision == "approved" ? $"Your listing ‘{listing.Title}’ was approved and published." : listing.ReviewReason ?? $"Your listing ‘{listing.Title}’ needs changes.", ActionText = decision == "blocked" ? "Edit listing" : null, Href = "/legacy/user-listings/user-listings.html", ListingId = id });
        if (listing.Auction is not null) listing.Auction.Status = decision == "approved" ? "active" : "pending_approval";
        await db.SaveChangesAsync(); return NoContent();
    }

    private static string ListingWord(string status) => status switch { "approved" or "active" or "published" => "Published", "blocked" => "Returned", "rejected" => "Rejected", "pending" => "Pending", _ => status };

    [HttpGet("feedback"), HttpGet("contact-messages")]
    public async Task<IActionResult> Feedback([FromQuery] string? status)
    {
        var messages = await db.Feedback.AsNoTracking().OrderByDescending(f => f.SubmittedAt)
            .Select(f => new AdminFeedbackRow(f.FeedbackId, f.FeedbackId, f.Name, f.Email, "Contact", null, f.Topic, f.MessageText,
                f.Status == "In progress" ? "Follow-up" : f.Status == "Resolved" || f.Status == "Closed" ? "Reviewed" : f.Status, f.SubmittedAt, f.AdminNote))
            .ToListAsync();
        var reviews = await db.Reviews.AsNoTracking().Where(r => r.Order.Status == "Completed").OrderByDescending(r => r.CreatedAt)
            .Select(r => new AdminFeedbackRow(r.ReviewId, null, r.Order.Buyer.FirstName + " " + r.Order.Buyer.LastName,
                r.FollowUpEmail, "Buyer review", r.SellerRating, "Marketplace review", r.ReviewText, "Reviewed", r.CreatedAt, null))
            .ToListAsync();
        IEnumerable<AdminFeedbackRow> rows = messages.Concat(reviews).OrderByDescending(row => row.Date);
        if (!string.IsNullOrWhiteSpace(status)) rows = rows.Where(row => string.Equals(row.Status, status, StringComparison.OrdinalIgnoreCase));
        return Ok(rows);
    }

    public sealed record FeedbackUpdate(string Status, string? AdminNote);
    [HttpPatch("feedback/{id:int}"), HttpPatch("contact-messages/{id:int}")]
    public async Task<IActionResult> UpdateFeedback(int id, FeedbackUpdate input)
    {
        var status = input.Status.Trim() switch { "New" => "New", "Follow-up" or "In progress" => "In progress", "Reviewed" or "Resolved" => "Resolved", "Closed" => "Closed", _ => "" };
        if (status.Length == 0) return BadRequest(new { message = "Invalid feedback status." });
        var item = await db.Feedback.SingleOrDefaultAsync(f => f.FeedbackId == id); if (item is null) return NotFound();
        if (item.Status != status) await audit.AddAsync("Feedback", "Message status changed", id, $"{item.Name} · {item.Topic}", item.Status, status);
        item.Status = status; if (input.AdminNote is not null) item.AdminNote = input.AdminNote.Trim(); item.ReviewedAt = DateTime.UtcNow; await db.SaveChangesAsync(); return NoContent();
    }

    /// <summary>Sorts open contact messages by importance, a few new ones at a time.</summary>
    [HttpPost("contact-messages/triage")]
    public async Task<IActionResult> Triage([FromServices] ContactTriageService triage, CancellationToken cancellationToken) => Ok(await triage.ReadAsync(cancellationToken));

    public sealed record TriageInput(string? Kind);
    [HttpPut("contact-messages/{id:int}/triage")]
    public async Task<IActionResult> ChooseKind(int id, TriageInput input, [FromServices] ContactTriageService triage, CancellationToken cancellationToken)
        => await triage.ChooseAsync(id, input.Kind ?? "", cancellationToken) is { } row ? Ok(row) : BadRequest(new { message = "Choose what this message is about." });

    public sealed record ReplyInput(string? Text);
    /// <summary>Emails the administrator's reply to the customer. A sent reply is kept with the message, which then counts as reviewed.</summary>
    [HttpPost("contact-messages/{id:int}/reply")]
    public async Task<IActionResult> Reply(int id, ReplyInput input, [FromServices] EmailSender email, [FromServices] ILogger<AdminApiController> logger, CancellationToken cancellationToken)
    {
        var text = input.Text?.Trim() ?? "";
        if (text.Length is < 10 or > 4000) return BadRequest(new { message = "Write a reply between 10 and 4000 characters." });
        var item = await db.Feedback.AsNoTracking().SingleOrDefaultAsync(f => f.FeedbackId == id, cancellationToken); if (item is null) return NotFound();
        if (!email.Ready) return StatusCode(503, new { message = "The site's email is not set up. Copy the reply and send it from your own email." });
        // The message is taken first, so two clicks or two administrators never send two replies.
        var taken = await db.Feedback.Where(f => f.FeedbackId == id && (f.Status == "New" || f.Status == "In progress"))
            .ExecuteUpdateAsync(s => s.SetProperty(f => f.Status, "Resolved"), cancellationToken);
        if (taken == 0) return Conflict(new { message = "This message has already been answered or reviewed." });
        try { await email.SendAsync(item.Email, "Re: " + string.Join(' ', item.Topic.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)), text, CancellationToken.None); }
        catch (Exception error) when (error is System.Net.Mail.SmtpException or FormatException or InvalidOperationException or IOException)
        {
            logger.LogWarning("The reply to message {MessageId} was not sent ({ErrorType}).", id, error.GetType().Name);
            await db.Feedback.Where(f => f.FeedbackId == id).ExecuteUpdateAsync(s => s.SetProperty(f => f.Status, item.Status), CancellationToken.None);
            return StatusCode(502, new { message = "The email could not be sent. Try again, or copy the reply and send it from your own email." });
        }
        var saved = await db.Feedback.SingleAsync(f => f.FeedbackId == id, CancellationToken.None);
        saved.AdminNote = text; saved.ReviewedAt = DateTime.UtcNow;
        await audit.AddAsync("Feedback", "Reply sent", id, $"{item.Name} · {item.Topic}", item.Status, "Resolved");
        await db.SaveChangesAsync(CancellationToken.None);
        return NoContent();
    }

    [HttpGet("settings")]
    public async Task<IActionResult> Settings()
    {
        var adminId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var settings = await db.AdminSettings.AsNoTracking().SingleOrDefaultAsync(s => s.AdminUserId == adminId);
        var site = await db.SiteSettings.AsNoTracking().SingleOrDefaultAsync() ?? new SiteSetting();
        return Ok(new
        {
            supportEmail = await rules.SavedSupportEmailAsync(), usualSupportEmail = rules.UsualSupportEmail, listingAlerts = settings?.ListingAlerts ?? true, orderAlerts = settings?.OrderAlerts ?? true, auctionAlerts = settings?.AuctionAlerts ?? true,
            site.MinimumDeliveryFee, site.MaximumDeliveryFee, site.CommissionPercent, site.AnnouncementOn, site.Announcement, site.AnnouncementArabic
        });
    }

    [HttpPut("settings")]
    public async Task<IActionResult> SaveSettings(AdminSettingsInput input)
    {
        var adminId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        var settings = await db.AdminSettings.SingleOrDefaultAsync(s => s.AdminUserId == adminId);
        if (settings is null) { settings = new Models.AdminSetting { AdminUserId = adminId }; db.AdminSettings.Add(settings); }
        var email = string.IsNullOrWhiteSpace(input.SupportEmail) ? null : input.SupportEmail.Trim();
        if (email is not null && (email.Length > 255 || !System.Net.Mail.MailAddress.TryCreate(email, out var address) || address.Address != email)) return BadRequest(new { message = "Enter a valid email address." });
        static bool Amount(decimal? value, decimal most) => value is { } x && x >= 0 && x <= most && decimal.Round(x, 2) == x;
        if (!Amount(input.MinimumDeliveryFee, 100) || !Amount(input.MaximumDeliveryFee, 100)) return BadRequest(new { message = "Write delivery fees from 0 to 100 JD." });
        if (input.MinimumDeliveryFee > input.MaximumDeliveryFee) return BadRequest(new { message = "The lowest delivery fee cannot be more than the highest." });
        if (!Amount(input.CommissionPercent, 50)) return BadRequest(new { message = "Write a commission from 0 to 50." });
        string? english = Line(input.Announcement), arabic = Line(input.AnnouncementArabic);
        if (english?.Length > 160 || arabic?.Length > 160) return BadRequest(new { message = "Keep the announcement under 160 letters." });
        if (input.AnnouncementOn && english is null && arabic is null) return BadRequest(new { message = "Write the announcement before you show it." });
        var changed = new List<string>();
        void Compare(string name, object? before, object? after) { if (!Equals(before, after)) changed.Add(name); }
        var (shownBefore, shownAfter) = (await rules.SavedSupportEmailAsync() ?? rules.UsualSupportEmail, email ?? rules.UsualSupportEmail);
        if (shownBefore != shownAfter) await audit.AddAsync("Settings", "Support email changed", before: shownBefore, after: shownAfter);
        Compare("Listing alerts", settings.ListingAlerts, input.ListingAlerts); Compare("Order alerts", settings.OrderAlerts, input.OrderAlerts); Compare("Auction alerts", settings.AuctionAlerts, input.AuctionAlerts);
        var site = await db.SiteSettings.SingleOrDefaultAsync();
        if (site is null) { site = new SiteSetting(); db.SiteSettings.Add(site); }
        // Prices matter to everyone, so the log keeps what they were.
        async Task Record(string action, string before, string after) { if (before != after) await audit.AddAsync("Settings", action, before: before, after: after); }
        await Record("Delivery fees changed", $"{site.MinimumDeliveryFee:0.00} to {site.MaximumDeliveryFee:0.00} JD", $"{input.MinimumDeliveryFee:0.00} to {input.MaximumDeliveryFee:0.00} JD");
        await Record("Commission changed", SiteRules.Percent(site.CommissionPercent), SiteRules.Percent(input.CommissionPercent!.Value));
        string Shown(bool on, string? en, string? ar) => (on ? "On" : "Off") + ((en ?? ar) is { } text ? ": " + text : "");
        if ((site.AnnouncementOn, site.Announcement, site.AnnouncementArabic) != (input.AnnouncementOn, english, arabic)) await audit.AddAsync("Settings", "Announcement changed", before: Shown(site.AnnouncementOn, site.Announcement, site.AnnouncementArabic), after: Shown(input.AnnouncementOn, english, arabic));
        site.MinimumDeliveryFee = input.MinimumDeliveryFee!.Value; site.MaximumDeliveryFee = input.MaximumDeliveryFee!.Value; site.CommissionPercent = input.CommissionPercent.Value;
        site.AnnouncementOn = input.AnnouncementOn; site.Announcement = english; site.AnnouncementArabic = arabic;
        if (changed.Count > 0) await audit.AddAsync("Settings", "Settings changed", details: string.Join(", ", changed));
        // One address for the whole site, so one saved earlier by another administrator gives way.
        foreach (var other in await db.AdminSettings.Where(s => s.AdminUserId != adminId && s.SupportEmail != null).ToListAsync()) other.SupportEmail = null;
        settings.SupportEmail = email; settings.ListingAlerts = input.ListingAlerts; settings.OrderAlerts = input.OrderAlerts; settings.AuctionAlerts = input.AuctionAlerts;
        await db.SaveChangesAsync(); return NoContent();
    }

    private static string? Line(string? text) => string.IsNullOrWhiteSpace(text) ? null : System.Text.RegularExpressions.Regex.Replace(text.Trim(), @"\s+", " ");

    public sealed record AdminSettingsInput(string? SupportEmail, bool ListingAlerts, bool OrderAlerts, bool AuctionAlerts,
        decimal? MinimumDeliveryFee, decimal? MaximumDeliveryFee, decimal? CommissionPercent, bool AnnouncementOn, string? Announcement, string? AnnouncementArabic);

    [HttpGet("orders")]
    public async Task<IActionResult> Orders() => Ok(await db.Orders.AsNoTracking().OrderByDescending(o => o.CreatedAt).Select(o => new { id=o.OrderId, orderId=o.OrderId,o.OrderNumber,status=o.Status,totalAmount=o.TotalAmount,o.CurrencyCode,createdAt=o.CreatedAt,image=o.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/admin/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault(),listingTitle=o.Listing.Title,categoryName=o.Listing.Category.CategoryName,buyerName=o.Buyer.FirstName+" "+o.Buyer.LastName,sellerName=o.Seller.FirstName+" "+o.Seller.LastName,Listing=o.Listing.Title,Buyer=o.Buyer.Email,Seller=o.Seller.Email }).ToListAsync());
    [HttpGet("orders/{id:int}/details")]
    public async Task<IActionResult> OrderDetails(int id)
    {
        var order = await db.Orders.AsNoTracking().Where(o => o.OrderId == id).Select(o => new
        {
            id = o.OrderId, orderId = o.OrderId, o.OrderNumber, o.BuyerId, o.SellerId, o.ListingId,
            listing = new { id = o.ListingId, title = o.Listing.Title, imageUrl = o.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/admin/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault(), itemCondition = o.Listing.ItemCondition, location = o.Listing.ItemLocation, listingType = o.Listing.ListingType },
            listingTitle = o.Listing.Title, title = o.Listing.Title,
            sellerName = o.Seller.FirstName + " " + o.Seller.LastName, buyerName = o.Buyer.FirstName + " " + o.Buyer.LastName,
            sellerEmail = o.Seller.Email, buyerEmail = o.Buyer.Email, status = o.Status,
            itemAmount = o.ItemPrice, itemPrice = o.ItemPrice, o.DeliveryFee, o.TotalAmount, o.CurrencyCode, o.CreatedAt,
            paymentStatus = o.Payment == null ? "Pending" : o.Payment.PaymentStatus,
            paymentMethod = o.Payment == null ? null : o.Payment.PaymentMethod,
            refundAmount = o.Payment == null ? 0 : o.Payment.RefundAmount,
            refundStatus = o.Payment == null ? "None" : o.Payment.RefundStatus,
            payoutStatus = o.Payment == null ? "Pending" : o.Payment.SellerPayoutStatus,
            delivery = o.Delivery == null ? null : new { name = o.Delivery.RecipientName, recipientName = o.Delivery.RecipientName, phone = o.Delivery.PhoneNumber, o.Delivery.Governorate, o.Delivery.City, o.Delivery.Street, o.Delivery.Building, o.Delivery.Unit, notes = o.Delivery.DeliveryNotes, latitude = o.Delivery.Latitude, longitude = o.Delivery.Longitude, status = o.Delivery.Status, courierName = o.Delivery.Courier == null ? null : o.Delivery.Courier.FirstName + " " + o.Delivery.Courier.LastName },
            trackingEvents = o.TrackingEvents.OrderBy(e => e.EventAt).Select(e => new { e.Status, e.Description, eventAt = e.EventAt, e.Location }),
            auctionId = o.Listing.Auction == null ? (int?)null : o.Listing.Auction.AuctionId,
            estimatedFrom = o.Status == "Cancelled" ? null : o.TrackingEvents.Where(e => e.Status == "Order Confirmed").Min(e => (DateTime?)e.EventAt.AddDays(DeliveryEstimate.FirstDay)),
            estimatedTo = o.Status == "Cancelled" ? null : o.TrackingEvents.Where(e => e.Status == "Order Confirmed").Min(e => (DateTime?)e.EventAt.AddDays(DeliveryEstimate.LastDay)),
            deliveredAt = o.Delivery != null && o.Delivery.DeliveredAt != null ? o.Delivery.DeliveredAt
                : o.TrackingEvents.Where(e => e.Status == "Delivered" || e.Status == "Delivered Awaiting Buyer" || e.Status == "Delivery Confirmed").Min(e => (DateTime?)e.EventAt),
            sellerVerified = db.VerifiedMemberIds().Contains(o.SellerId),
            sellerAvatarUrl = o.Seller.ProfilePhoto, buyerConfirmedDelivery = o.Status == "Completed", adminView = true
        }).SingleOrDefaultAsync();
        return order is null ? NotFound() : Ok(order);
    }
    [HttpPatch("orders/{id:int}")]
    public async Task<IActionResult> UpdateOrder(int id, OrderStatusRequest input)
    {
        var order = await db.Orders.Include(o => o.Payment).Include(o => o.Delivery).ThenInclude(d => d!.PickupDetails).Include(o => o.TrackingEvents).SingleOrDefaultAsync(o => o.OrderId == id);
        if (order is null) return NotFound();
        if (input.Status is not ("Preparing" or "Picked Up" or "Out for Delivery" or "Delivered" or "Cancelled")) return BadRequest(new { message = "Unsupported order status." });
        if (order.Delivery?.CourierId is not null && input.Status is "Picked Up" or "Out for Delivery" or "Delivered") return Conflict(new { message = "The assigned Courier must update pickup and delivery progress from the Courier workspace." });
        if (order.Status is "Completed" or "Delivered" or "Cancelled") return Conflict(new { message = "Closed orders cannot be changed." });
        var isCash = order.Payment?.PaymentMethod == "Cash on Delivery";
        var isPaid = order.Payment?.PaymentStatus == "Paid";
        var canTransition = input.Status switch
        {
            "Preparing" => order.Status == "Order Confirmed" && (isCash || isPaid) && order.Delivery?.PickupDetails?.Status == "scheduled",
            "Picked Up" => order.Status == "Preparing" && order.Delivery?.PickupDetails is not null,
            "Out for Delivery" => order.Status == "Picked Up",
            "Delivered" => order.Status == "Out for Delivery",
            "Cancelled" => (order.Status is "Order Confirmed" or "Preparing") && order.Delivery?.PickupDetails is null && !isPaid,
            _ => false
        };
        if (!canTransition) return Conflict(new { message = input.Status switch
        {
            "Picked Up" => "The seller must save pickup details and prepare the order before pickup.",
            "Out for Delivery" => "Only picked-up orders can go out for delivery.",
            "Delivered" => "Only orders out for delivery can be marked delivered.",
            "Cancelled" => "An order can only be cancelled before pickup is scheduled and before Nostalgia picks it up.",
            _ => "This order cannot move to the requested status."
        } });

        await audit.AddAsync("Orders", input.Status == "Cancelled" ? "Order cancelled" : "Order status changed", id, "#" + order.OrderNumber, order.Status, input.Status);
        order.Status = input.Status;
        if (order.Delivery is not null) order.Delivery.Status = input.Status;
        if (input.Status == "Picked Up" && order.Delivery?.PickupDetails is not null) order.Delivery.PickupDetails.Status = "picked-up";
        if (input.Status == "Cancelled" && order.Delivery?.PickupDetails is not null) order.Delivery.PickupDetails.Status = "cancelled";
        var now = DateTime.UtcNow;
        var location = input.Status == "Picked Up" ? order.Delivery?.PickupDetails?.City + ", " + order.Delivery?.PickupDetails?.Governorate : order.Delivery?.City;
        var description = input.Status switch
        {
            "Preparing" => "The seller started preparing the order.",
            "Picked Up" => "Nostalgia picked up the item from the seller.",
            "Out for Delivery" => "Your item is on its way to you! ❤️",
            "Delivered" => "Your item has been delivered! Please confirm that you received it. ❤️",
            _ => "The marketplace cancelled the order before pickup."
        };
        order.TrackingEvents.Add(new Models.OrderTrackingEvent { Status = input.Status, Description = description, EventAt = now, Location = location, RecordedByUserId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!) });
        var message = input.Status switch
        {
            "Preparing" => $"Your order #{order.OrderNumber} is being prepared.",
            "Picked Up" => $"Nostalgia picked up your order #{order.OrderNumber}.",
            "Out for Delivery" => $"Your order #{order.OrderNumber} is out for delivery.",
            "Delivered" => $"Your order #{order.OrderNumber} is marked delivered. Please confirm receipt.",
            _ => $"Your order #{order.OrderNumber} was cancelled before pickup."
        };
        // The steps in between are on the tracking page.
        if (input.Status is not ("Preparing" or "Picked Up"))
            db.Notifications.Add(new Models.Notification { UserId = order.BuyerId, Category = "orders", NotificationType = "order_" + input.Status.ToLowerInvariant().Replace(' ', '_'), Title = "Order " + input.Status, Body = message, OrderId = order.OrderId });
        if (input.Status == "Cancelled")
        {
            order.CancelledAt = now;
            db.Notifications.Add(new Models.Notification { UserId = order.SellerId, Category = "orders", NotificationType = "order_cancelled", Title = "Order cancelled", Body = $"Order #{order.OrderNumber} was cancelled before pickup.", OrderId = order.OrderId });
        }
        await db.SaveChangesAsync(); return NoContent();
    }
    public sealed record OrderStatusRequest(string Status);
    [HttpGet("auctions")]
    public async Task<IActionResult> Auctions() => Ok(await db.Auctions.AsNoTracking().OrderByDescending(a => a.Listing.CreatedAt).ThenByDescending(a => a.AuctionId).Select(a => new { createdAt=a.Listing.CreatedAt, id=a.AuctionId,auctionId=a.AuctionId,title=a.Listing.Title,sellerName=a.Listing.Seller.FirstName+" "+a.Listing.Seller.LastName,a.Status,a.StartingPrice,a.CurrentBid,a.CurrencyCode,a.StartsAt,a.EndsAt,bidCount=a.Bids.Count(),image=a.Listing.Images.OrderBy(i => i.SortOrder).Select(i => i.ImageSource.StartsWith("data:") ? "/api/admin/images/" + i.ListingImageId : i.ImageSource).FirstOrDefault(),watcherCount=db.AuctionReminders.Count(r=>r.AuctionId==a.AuctionId) }).ToListAsync());
    [HttpPatch("auctions/{id:int}")]
    public async Task<IActionResult> UpdateAuction(int id, AuctionStatusRequest input)
    {
        var auction = await db.Auctions.Include(a => a.Listing).SingleOrDefaultAsync(a => a.AuctionId == id); if (auction is null) return NotFound();
        var status = input.Status.Trim().ToLowerInvariant() switch { "live" => "active", "resume" => "active", "pause" => "paused", var value => value };
        if (status is not ("active" or "paused" or "ended" or "cancelled")) return BadRequest(new { message = "Auction status must be active, paused, ended or cancelled." });
        if (auction.Status is "ended" or "cancelled") return Conflict(new { message = "A closed auction cannot be reopened or changed." });
        if (status == "active" && auction.EndsAt <= DateTime.UtcNow) return Conflict(new { message = "An expired auction cannot be resumed." });
        if (status == "ended")
        {
            var lifecycle = HttpContext.RequestServices.GetRequiredService<AuctionLifecycleService>();
            // The lifecycle service owns its transaction and persists the winning bid.
            var before = AuctionWord(auction.Status); var title = auction.Listing.Title;
            if (!await lifecycle.CloseAsync(id, administrator: true)) return Conflict(new { message = "This auction cannot be closed." });
            await audit.AddAsync("Auctions", "Auction ended", id, title, before, "Ended");
            await db.SaveChangesAsync(); return NoContent();
        }
        if (AuctionWord(auction.Status) != AuctionWord(status))
            await audit.AddAsync("Auctions", status switch { "active" => "Auction resumed", "paused" => "Auction paused", _ => "Auction cancelled" }, id, auction.Listing.Title, AuctionWord(auction.Status), AuctionWord(status));
        auction.Status = status; auction.Listing.Status = status == "cancelled" ? "blocked" : status == "active" ? "approved" : auction.Listing.Status;
        auction.ClosedAt = status is "ended" or "cancelled" ? DateTime.UtcNow : null;
        await db.SaveChangesAsync(); HttpContext.RequestServices.GetRequiredService<AuctionLiveFeed>().AuctionChanged(id); return NoContent();
    }
    private static string AuctionWord(string status) => status switch { "active" or "live" => "Live", "paused" => "Paused", "cancelled" => "Cancelled", "ended" => "Ended", "pending_approval" => "Pending", _ => status };
    public sealed record AuctionStatusRequest(string Status);
    [HttpGet("users")]
    public async Task<IActionResult> Users()
    {
        var records = await db.Users.AsNoTracking().OrderByDescending(u => u.CreatedAt)
            .Select(u => new { u.Id, u.FirstName, u.LastName, u.Email, u.City, u.CreatedAt, u.EmailConfirmed, HasPhone = u.PhoneNumber != null && u.PhoneNumber != "", u.LockoutEnabled, u.LockoutEnd })
            .ToListAsync();
        var ids = records.Select(u => u.Id).ToArray();
        var adminIds = (await users.GetUsersInRoleAsync("ADMIN")).Select(u => u.Id).ToHashSet();
        var courierIds = (await users.GetUsersInRoleAsync("COURIER")).Select(u => u.Id).ToHashSet();
        var verifiedIds = (await db.VerifiedMemberIds().ToListAsync()).ToHashSet();
        var listingCounts = await db.Listings.AsNoTracking().Where(l => ids.Contains(l.SellerId)).GroupBy(l => l.SellerId).Select(g => new { Id = g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.Id, x => x.Count);
        var buyerOrderCounts = await db.Orders.AsNoTracking().Where(o => ids.Contains(o.BuyerId)).GroupBy(o => o.BuyerId).Select(g => new { Id = g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.Id, x => x.Count);
        var sellerOrderCounts = await db.Orders.AsNoTracking().Where(o => ids.Contains(o.SellerId)).GroupBy(o => o.SellerId).Select(g => new { Id = g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.Id, x => x.Count);
        var bidCounts = await db.Bids.AsNoTracking().Where(b => ids.Contains(b.BidderId)).GroupBy(b => b.BidderId).Select(g => new { Id = g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.Id, x => x.Count);
        return Ok(records.Select(u =>
        {
            var asBuyer = buyerOrderCounts.GetValueOrDefault(u.Id);
            var asSeller = sellerOrderCounts.GetValueOrDefault(u.Id);
            var sellerListings = listingCounts.GetValueOrDefault(u.Id);
            var bids = bidCounts.GetValueOrDefault(u.Id);
            var activity = new List<string>();
            if (sellerListings > 0) activity.Add($"Listings {sellerListings}");
            if (asBuyer > 0) activity.Add($"Purchases {asBuyer}");
            if (asSeller > 0) activity.Add($"Sales {asSeller}");
            if (bids > 0) activity.Add($"Bids {bids}");
            return new
            {
                u.Id, u.FirstName, u.LastName, u.Email, u.City, u.CreatedAt,
                IsAdministrator = adminIds.Contains(u.Id),
                IsCourier = courierIds.Contains(u.Id),
                IsVerified = verifiedIds.Contains(u.Id),
                CanVerify = u.EmailConfirmed && u.HasPhone,
                Status = u.LockoutEnabled && u.LockoutEnd > DateTimeOffset.UtcNow ? "Suspended" : "Active",
                Activity = activity.Count == 0 ? "No marketplace activity" : string.Join(" · ", activity)
            };
        }));
    }

    public sealed record UserVerifiedRequest(bool Verified);
    [HttpPut("users/{id:int}/verified")]
    public async Task<IActionResult> SetUserVerified(int id, UserVerifiedRequest input)
    {
        var user = await users.FindByIdAsync(id.ToString());
        if (user is null) return NotFound();
        var current = (await users.GetClaimsAsync(user)).Where(c => c.Type == MemberVerification.ClaimType).ToArray();
        IdentityResult result = IdentityResult.Success;
        if (!input.Verified)
        {
            if (current.Length > 0)
            {
                await audit.AddAsync("Users", "Verification removed", id, user.FirstName + " " + user.LastName, "Verified", "Not verified");
                result = await users.RemoveClaimsAsync(user, current);
            }
        }
        else
        {
            var roles = await users.GetRolesAsync(user);
            if (roles.Contains("ADMIN") || roles.Contains("COURIER")) return Conflict(new { message = "Only buyer and seller accounts can be verified." });
            if (!user.EmailConfirmed || string.IsNullOrWhiteSpace(user.PhoneNumber))
                return Conflict(new { message = "This member needs a confirmed email and a phone number first." });
            if (current.Length == 0)
            {
                await audit.AddAsync("Users", "Member verified", id, user.FirstName + " " + user.LastName, "Not verified", "Verified");
                result = await users.AddClaimAsync(user, new Claim(MemberVerification.ClaimType, "true"));
            }
        }
        if (!result.Succeeded) return BadRequest(new { message = string.Join(" ", result.Errors.Select(e => e.Description)) });
        return Ok(new { isVerified = input.Verified });
    }

    public sealed record UserStatusRequest(string Status);
    [HttpPatch("users/{id:int}/status"), HttpPatch("users/{id:int}")]
    public async Task<IActionResult> UpdateUserStatus(int id, UserStatusRequest input)
    {
        if (input.Status is not ("Active" or "Suspended")) return BadRequest(new { message = "Status must be Active or Suspended." });
        var adminId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        if (id == adminId) return Conflict(new { message = "You cannot change your own account status." });
        var user = await users.FindByIdAsync(id.ToString());
        if (user is null) return NotFound();
        if ((await users.GetRolesAsync(user)).Contains("ADMIN")) return Conflict(new { message = "Administrator accounts cannot be suspended here." });
        var suspended = user.LockoutEnabled && user.LockoutEnd > DateTimeOffset.UtcNow;
        var enabled = await users.SetLockoutEnabledAsync(user, true);
        if (!enabled.Succeeded) return BadRequest(new { message = string.Join(" ", enabled.Errors.Select(e => e.Description)) });
        if (suspended != (input.Status == "Suspended"))
            await audit.AddAsync("Users", suspended ? "Account reactivated" : "Account suspended", id, user.FirstName + " " + user.LastName, suspended ? "Suspended" : "Active", input.Status);
        var result = await users.SetLockoutEndDateAsync(user, input.Status == "Suspended" ? DateTimeOffset.MaxValue : null);
        if (!result.Succeeded) return BadRequest(new { message = string.Join(" ", result.Errors.Select(e => e.Description)) });
        return Ok(new { status = input.Status == "Suspended" ? "Suspended" : "Active", emailConfirmed = user.EmailConfirmed });
    }
}


