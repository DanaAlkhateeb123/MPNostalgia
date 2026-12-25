using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Services;
using Nostalgia_MVC.Models;
using Nostalgia_MVC.Models.Validation;

namespace Nostalgia_MVC.Controllers;

[ApiController, Authorize, Route("api/users/me")]
public sealed class UsersApiController(ApplicationDbContext db, UserManager<NostalgiaUser> users) : ControllerBase
{
    private const string ProfileSetupPromptedClaim = "nostalgia:profile-setup-prompted";
    private int UserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpGet]
    public async Task<IActionResult> Me()
    {
        var user = await users.FindByIdAsync(UserId.ToString());
        if (user is null) return NotFound();
        var claims = await users.GetClaimsAsync(user);
        var promptAlreadyShown = claims.Any(claim => claim.Type == ProfileSetupPromptedClaim && claim.Value == "true");
        var profileIncomplete = string.IsNullOrWhiteSpace(user.FirstName) || string.IsNullOrWhiteSpace(user.LastName) || string.IsNullOrWhiteSpace(user.PhoneNumber) || string.IsNullOrWhiteSpace(user.City);
        return Ok(new { id = user.Id, user.Email, user.FirstName, user.LastName, name = $"{user.FirstName} {user.LastName}".Trim(), phone = user.PhoneNumber, user.Gender, user.City, photo = user.ProfilePhoto, photoUrl = user.ProfilePhoto, user.CreatedAt, isVerified = await db.VerifiedMemberIds().ContainsAsync(user.Id), profileSetupPending = profileIncomplete && !promptAlreadyShown });
    }

    [HttpPost("profile-setup-prompted")]
    public async Task<IActionResult> MarkProfileSetupPrompted()
    {
        var user = await users.FindByIdAsync(UserId.ToString());
        if (user is null) return NotFound();
        var claims = await users.GetClaimsAsync(user);
        if (claims.Any(claim => claim.Type == ProfileSetupPromptedClaim && claim.Value == "true")) return NoContent();
        var result = await users.AddClaimAsync(user, new Claim(ProfileSetupPromptedClaim, "true"));
        return result.Succeeded ? NoContent() : BadRequest(new { errors = result.Errors.Select(error => error.Description) });
    }

    public sealed record ProfileInput([Required, MaxLength(80)] string FirstName, [Required, MaxLength(80)] string LastName,
        [Required, JordanianMobile, MaxLength(30)] string Phone, [MaxLength(30)] string? Gender, [MaxLength(100)] string? City);

    [HttpPut]
    [RequestSizeLimit(4_000_000)]
    public async Task<IActionResult> UpdateProfile()
    {
        ProfileInput? input;
        IFormFile? photo = null;
        if (Request.HasFormContentType)
        {
            var form = await Request.ReadFormAsync();
            input = new ProfileInput(form["firstName"]!, form["lastName"]!, form["phone"].FirstOrDefault() ?? form["phoneNumber"].FirstOrDefault() ?? string.Empty, form["gender"], form["city"]);
            photo = form.Files.GetFile("photo");
        }
        else input = await Request.ReadFromJsonAsync<ProfileInput>();

        if (input is null) return BadRequest(new { message = "Profile data is required." });
        var errors = new List<ValidationResult>();
        if (!Validator.TryValidateObject(input, new ValidationContext(input), errors, true)) return BadRequest(new { errors = errors.Select(e => e.ErrorMessage) });
        if (photo is { Length: > 3_000_000 }) return BadRequest(new { message = "Profile photos must be 3 MB or smaller." });
        if (photo is not null && (!photo.ContentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase) || photo.Length == 0)) return BadRequest(new { message = "Choose a valid image file." });

        var user = await users.FindByIdAsync(UserId.ToString());
        if (user is null) return NotFound();
        user.FirstName = input.FirstName.Trim(); user.LastName = input.LastName.Trim();
        user.PhoneNumber = input.Phone?.Trim(); user.Gender = input.Gender?.Trim(); user.City = input.City?.Trim();
        if (photo is not null)
        {
            await using var stream = new MemoryStream(); await photo.CopyToAsync(stream);
            user.ProfilePhoto = $"data:{photo.ContentType};base64,{Convert.ToBase64String(stream.ToArray())}";
        }
        var result = await users.UpdateAsync(user);
        return result.Succeeded ? Ok(new { id = user.Id, user.Email, user.FirstName, user.LastName, name = $"{user.FirstName} {user.LastName}".Trim(), phone = user.PhoneNumber, user.Gender, user.City, photo = user.ProfilePhoto, photoUrl = user.ProfilePhoto, user.CreatedAt }) : BadRequest(new { errors = result.Errors.Select(e => e.Description) });
    }

    public sealed record PreferencesInput(bool OrderUpdates, bool ListingUpdates, bool AuctionUpdates, bool NewsUpdates);

    [HttpGet("settings")]
    public async Task<IActionResult> Settings()
    {
        var value = await db.UserSettings.AsNoTracking().SingleOrDefaultAsync(x => x.UserId == UserId);
        return Ok(new { orderUpdates = value?.OrderUpdates ?? true, listingUpdates = value?.ListingUpdates ?? true, auctionUpdates = value?.AuctionUpdates ?? true, newsUpdates = value?.NewsUpdates ?? false });
    }

    [HttpPut("settings")]
    public async Task<IActionResult> SaveSettings(PreferencesInput input)
    {
        var value = await db.UserSettings.SingleOrDefaultAsync(x => x.UserId == UserId);
        if (value is null) { value = new UserSettings { UserId = UserId }; db.UserSettings.Add(value); }
        value.OrderUpdates = input.OrderUpdates; value.ListingUpdates = input.ListingUpdates; value.AuctionUpdates = input.AuctionUpdates; value.NewsUpdates = input.NewsUpdates;
        await db.SaveChangesAsync(); return NoContent();
    }

    public sealed record PasswordInput([Required] string CurrentPassword, [Required, MinLength(10)] string NewPassword);

    [HttpPut("password")]
    public async Task<IActionResult> ChangePassword(PasswordInput input)
    {
        var user = await users.FindByIdAsync(UserId.ToString()); if (user is null) return NotFound();
        var result = await users.ChangePasswordAsync(user, input.CurrentPassword, input.NewPassword);
        if (result.Succeeded && User.IsInRole("ADMIN")) await HttpContext.RequestServices.GetRequiredService<Nostalgia_MVC.Services.AuditTrail>().SecurityAsync(user, "Password changed");
        return result.Succeeded ? NoContent() : BadRequest(new { message = string.Join(" ", result.Errors.Select(e => e.Description)) });
    }

    public sealed record AddressInput([Required, MaxLength(160)] string Name, [Required, JordanianMobile, MaxLength(30)] string Phone,
        [Required, MaxLength(80)] string Governorate, [Required, MaxLength(100)] string City, [Required, MaxLength(200)] string Street,
        [Required, MaxLength(80)] string Building, [MaxLength(80)] string? Unit, [MaxLength(500)] string? Notes,
        [Range(-90, 90)] decimal Latitude, [Range(-180, 180)] decimal Longitude);

    [HttpGet("delivery-address")]
    public async Task<IActionResult> DeliveryAddress()
    {
        var a = await db.UserDeliveryAddresses.AsNoTracking().SingleOrDefaultAsync(x => x.UserId == UserId);
        return a is null ? NoContent() : Ok(new { name = a.RecipientName, phone = a.PhoneNumber, a.Governorate, a.City, a.Street, a.Building, a.Unit, a.Notes, a.Latitude, a.Longitude, a.UpdatedAt });
    }

    [HttpPut("delivery-address")]
    public async Task<IActionResult> SaveDeliveryAddress(AddressInput input)
    {
        var address = await db.UserDeliveryAddresses.SingleOrDefaultAsync(x => x.UserId == UserId);
        if (address is null) { address = new UserDeliveryAddress { UserId = UserId }; db.UserDeliveryAddresses.Add(address); }
        address.RecipientName = input.Name.Trim(); address.PhoneNumber = input.Phone.Trim(); address.Governorate = input.Governorate.Trim(); address.City = input.City.Trim(); address.Street = input.Street.Trim(); address.Building = input.Building.Trim(); address.Unit = input.Unit?.Trim(); address.Notes = input.Notes?.Trim(); address.Latitude = input.Latitude; address.Longitude = input.Longitude; address.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(); return Ok(new { name = address.RecipientName, phone = address.PhoneNumber, address.Governorate, address.City, address.Street, address.Building, address.Unit, address.Notes, address.Latitude, address.Longitude, address.UpdatedAt });
    }

    [HttpGet("pickup-address")]
    public async Task<IActionResult> PickupAddress()
    {
        var a = await db.UserPickupAddresses.AsNoTracking().SingleOrDefaultAsync(x => x.UserId == UserId);
        return a is null ? NoContent() : Ok(new { name = a.ContactName, phone = a.PhoneNumber, a.Governorate, a.City, address = a.Street, a.Building, a.Unit, notes = a.Notes, a.Latitude, a.Longitude, a.UpdatedAt });
    }

    [HttpPut("pickup-address")]
    public async Task<IActionResult> SavePickupAddress(AddressInput input)
    {
        var a = await db.UserPickupAddresses.SingleOrDefaultAsync(x => x.UserId == UserId);
        if (a is null) { a = new UserPickupAddress { UserId = UserId }; db.UserPickupAddresses.Add(a); }
        a.ContactName = input.Name.Trim(); a.PhoneNumber = input.Phone.Trim(); a.Governorate = input.Governorate.Trim(); a.City = input.City.Trim(); a.Street = input.Street.Trim(); a.Building = input.Building.Trim(); a.Unit = input.Unit?.Trim(); a.Notes = input.Notes?.Trim(); a.Latitude = input.Latitude; a.Longitude = input.Longitude; a.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(); return NoContent();
    }
}
