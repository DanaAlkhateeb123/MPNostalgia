using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;
using Nostalgia_MVC.Models.Validation;

namespace Nostalgia_MVC.Controllers;

[ApiController, Authorize(Roles = AdminBootstrapper.UserRole + "," + AdminBootstrapper.AdminRole), Route("api/profile")]
public sealed class ProfileApiController(ApplicationDbContext db, UserManager<NostalgiaUser> users) : ControllerBase
{
    private int UserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
    [HttpGet]
    public async Task<IActionResult> Get()
    {
        var user = await users.FindByIdAsync(UserId.ToString());
        return user is null ? NotFound() : Ok(new { user.Id, user.Email, user.FirstName, user.LastName, user.PhoneNumber, user.Gender, user.City, user.ProfilePhoto, user.CreatedAt });
    }
    public sealed record ProfileInput([Required, MaxLength(80)] string FirstName, [Required, MaxLength(80)] string LastName,
        [Required, JordanianMobile, MaxLength(30)] string PhoneNumber, [MaxLength(30)] string? Gender, [MaxLength(100)] string? City, [MaxLength(500000)] string? ProfilePhoto);
    [HttpPut]
    public async Task<IActionResult> Update(ProfileInput input)
    {
        var user = await users.FindByIdAsync(UserId.ToString()); if (user is null) return NotFound();
        user.FirstName = input.FirstName.Trim(); user.LastName = input.LastName.Trim(); user.PhoneNumber = input.PhoneNumber?.Trim(); user.Gender = input.Gender?.Trim(); user.City = input.City?.Trim(); user.ProfilePhoto = input.ProfilePhoto;
        var result = await users.UpdateAsync(user); return result.Succeeded ? NoContent() : BadRequest(new { errors = result.Errors.Select(e => e.Description) });
    }
    public sealed record PasswordInput([Required] string CurrentPassword, [Required, MinLength(10)] string NewPassword);
    [HttpPost("password")]
    public async Task<IActionResult> ChangePassword(PasswordInput input)
    {
        var user = await users.FindByIdAsync(UserId.ToString()); if (user is null) return NotFound();
        var result = await users.ChangePasswordAsync(user, input.CurrentPassword, input.NewPassword);
        if (result.Succeeded && User.IsInRole("ADMIN")) await HttpContext.RequestServices.GetRequiredService<Nostalgia_MVC.Services.AuditTrail>().SecurityAsync(user, "Password changed");
        return result.Succeeded ? NoContent() : BadRequest(new { errors = result.Errors.Select(e => e.Description) });
    }
    [HttpGet("settings")]
    public async Task<IActionResult> Settings()
    {
        var settings = await db.UserSettings.AsNoTracking().SingleOrDefaultAsync(s => s.UserId == UserId);
        return Ok(settings ?? new UserSettings { UserId = UserId });
    }
    public sealed record PreferenceInput(bool OrderUpdates, bool ListingUpdates, bool AuctionUpdates, bool NewsUpdates);
    [HttpPut("settings")]
    public async Task<IActionResult> SaveSettings(PreferenceInput input)
    {
        var settings = await db.UserSettings.SingleOrDefaultAsync(s => s.UserId == UserId);
        if (settings is null) { settings = new UserSettings { UserId = UserId }; db.UserSettings.Add(settings); }
        settings.OrderUpdates = input.OrderUpdates; settings.ListingUpdates = input.ListingUpdates; settings.AuctionUpdates = input.AuctionUpdates; settings.NewsUpdates = input.NewsUpdates;
        await db.SaveChangesAsync(); return NoContent();
    }
    public sealed record PickupInput([Required, MaxLength(160)] string ContactName, [Required, JordanianMobile, MaxLength(30)] string PhoneNumber, [Required, MaxLength(80)] string Governorate, [Required, MaxLength(100)] string City, [Required, MaxLength(200)] string Street, [Required, MaxLength(80)] string Building, [MaxLength(80)] string? Unit, [MaxLength(500)] string? Notes, [Range(-90,90)] decimal Latitude, [Range(-180,180)] decimal Longitude);
    [HttpGet("pickup-address")]
    public async Task<IActionResult> PickupAddress() => Ok(await db.UserPickupAddresses.AsNoTracking().Where(a => a.UserId == UserId).Select(a => new { a.ContactName,a.PhoneNumber,a.Governorate,a.City,a.Street,a.Building,a.Unit,a.Notes,a.Latitude,a.Longitude,a.UpdatedAt }).SingleOrDefaultAsync());
    [HttpPut("pickup-address")]
    public async Task<IActionResult> SavePickupAddress(PickupInput input)
    {
        var address = await db.UserPickupAddresses.SingleOrDefaultAsync(a => a.UserId == UserId);
        if (address is null) { address = new UserPickupAddress { UserId = UserId }; db.UserPickupAddresses.Add(address); }
        address.ContactName=input.ContactName.Trim(); address.PhoneNumber=input.PhoneNumber.Trim(); address.Governorate=input.Governorate.Trim(); address.City=input.City.Trim(); address.Street=input.Street.Trim(); address.Building=input.Building.Trim(); address.Unit=input.Unit?.Trim(); address.Notes=input.Notes?.Trim(); address.Latitude=input.Latitude; address.Longitude=input.Longitude; address.UpdatedAt=DateTime.UtcNow;
        await db.SaveChangesAsync(); return NoContent();
    }
}
