using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Data;
using Nostalgia_MVC.Services;
using Nostalgia_MVC.Models;
using Nostalgia_MVC.Models.Validation;

namespace Nostalgia_MVC.Controllers;

[ApiController, Route("api/auth")]
public sealed class AuthController(
    UserManager<NostalgiaUser> users,
    SignInManager<NostalgiaUser> signIn,
    IAntiforgery antiforgery,
    Nostalgia_MVC.Data.ApplicationDbContext db,
    EmailOtpService otp) : ControllerBase
{
    private const string AdminEmail = "danakhateeb2003@gmail.com";
    private const string UserRole = "USER";

    public sealed record RegisterRequest(
        [Required, EmailAddress, MaxLength(255)] string Email,
        [Required, MinLength(8)] string Password,
        [Required, MaxLength(80)] string FirstName,
        [Required, MaxLength(80)] string LastName,
        [JordanianMobile, MaxLength(30)] string? PhoneNumber);

    public sealed record LoginRequest(
        [Required, EmailAddress, MaxLength(255)] string Email,
        [Required] string Password,
        bool RememberMe = false);

    [AllowAnonymous, HttpGet("csrf")]
    public IActionResult CsrfToken()
    {
        var tokens = antiforgery.GetAndStoreTokens(HttpContext);
        Response.Headers.CacheControl = "no-store, no-cache";
        return Ok(new { requestToken = tokens.RequestToken });
    }

    [HttpPost("register")]
    public async Task<IActionResult> Register(RegisterRequest request)
    {
        var email = request.Email.Trim();
        if (string.Equals(email, AdminEmail, StringComparison.OrdinalIgnoreCase))
            return Conflict(new { message = "This address is reserved for the marketplace administrator." });

        var user = new NostalgiaUser
        {
            UserName = email,
            Email = email,
            FirstName = request.FirstName.Trim(),
            LastName = request.LastName.Trim(),
            PhoneNumber = request.PhoneNumber?.Trim(),
            RequiresEmailConfirmation = true,
            CreatedAt = DateTime.UtcNow
        };

        var created = await users.CreateAsync(user, request.Password);
        if (!created.Succeeded)
            return BadRequest(new { errors = created.Errors.Select(error => error.Description) });

        var assigned = await users.AddToRoleAsync(user, UserRole);
        if (!assigned.Succeeded)
        {
            await users.DeleteAsync(user);
            return StatusCode(StatusCodes.Status500InternalServerError,
                new { errors = assigned.Errors.Select(error => error.Description) });
        }

        db.EmailJobs.Add(otp.Create(user.Id));
        await db.SaveChangesAsync();
        return Accepted(new { confirmationRequired = true, message = "Enter the verification code sent to your email." });
    }

    [HttpPost("login")]
    public async Task<IActionResult> Login(LoginRequest request)
    {
        var user = await users.FindByEmailAsync(request.Email.Trim());
        if (user is null) return Unauthorized(new { message = "Email or password is incorrect." });

        var result = await signIn.PasswordSignInAsync(user, request.Password,
            isPersistent: request.RememberMe, lockoutOnFailure: true);
        if (!result.Succeeded)
            return Unauthorized(new { message = "Email or password is incorrect." });

        if (user.RequiresEmailConfirmation && !user.EmailConfirmed)
        {
            await signIn.SignOutAsync();
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "Please confirm your email before signing in. You can resend the confirmation below." });
        }

        var accountRoles = await users.GetRolesAsync(user);
        if (accountRoles.Contains("COURIER", StringComparer.OrdinalIgnoreCase)
            && !await db.CourierProfiles.AnyAsync(profile => profile.UserId == user.Id && profile.IsActive))
        {
            await signIn.SignOutAsync();
            return StatusCode(StatusCodes.Status403Forbidden, new { message = "This Courier account is inactive. Contact Nostalgia support." });
        }
        return Ok(new
        {
            id = user.Id, user.Email, user.FirstName, user.LastName,
            roles = accountRoles
        });
    }

    public sealed record VerifyEmailRequest(
        [Required, EmailAddress, MaxLength(255)] string Email,
        [Required, RegularExpression(@"^[0-9]{6}$")] string Code);

    [AllowAnonymous, HttpPost("verify-email")]
    public async Task<IActionResult> VerifyEmail(VerifyEmailRequest input)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var user = await users.FindByEmailAsync(input.Email.Trim());
        if (user is null || user.EmailConfirmed) return BadRequest(new { message = "Code is invalid or expired. Request a new code." });
        var job = await db.EmailJobs.Where(j => j.UserId == user.Id && j.Kind == "confirmation")
            .OrderByDescending(j => j.Id).FirstOrDefaultAsync();
        if (job?.ProtectedCode is null || job.CodeConsumedAt is not null || job.CodeExpiresAt <= DateTime.UtcNow || job.CodeAttempts >= 5)
            return BadRequest(new { message = "Code is invalid or expired. Request a new code." });
        job.CodeAttempts++;
        if (!otp.Matches(job, input.Code))
        {
            await db.SaveChangesAsync();
            await transaction.CommitAsync();
            return BadRequest(new { message = "Incorrect code. Check the code or request a new one." });
        }
        user.EmailConfirmed = true;
        var result = await users.UpdateAsync(user);
        if (!result.Succeeded) return StatusCode(409, new { message = "Please try again." });
        job.CodeConsumedAt = DateTime.UtcNow;
        job.ProtectedCode = null;
        await db.SaveChangesAsync();
        await transaction.CommitAsync();
        return Ok(new { message = "Email confirmed. You can now sign in." });
    }

    public sealed record ResendConfirmationRequest([Required, EmailAddress, MaxLength(255)] string Email);

    [AllowAnonymous, HttpPost("resend-confirmation")]
    public async Task<IActionResult> ResendConfirmation(ResendConfirmationRequest input)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var user = await users.FindByEmailAsync(input.Email.Trim());
        if (user is not null && !user.EmailConfirmed)
        {
            var since = DateTime.UtcNow.AddMinutes(-2);
            if (!await db.EmailJobs.AnyAsync(j => j.UserId == user.Id && j.Kind == "confirmation" && j.CreatedAt >= since))
            {
                db.EmailJobs.Add(otp.Create(user.Id));
                await db.SaveChangesAsync();
            }
        }
        await transaction.CommitAsync();
        return Accepted(new { message = "If this address needs confirmation, a verification code will be sent shortly." });
    }

    [Authorize, HttpPost("logout")]
    public async Task<IActionResult> Logout()
    {
        await signIn.SignOutAsync();
        return NoContent();
    }

    [Authorize, HttpGet("me")]
    public async Task<IActionResult> Me()
    {
        var user = await users.GetUserAsync(User);
        if (user is null) return Unauthorized();
        return Ok(new
        {
            id = user.Id, user.Email, user.FirstName, user.LastName,
            user.PhoneNumber, phone = user.PhoneNumber, user.Gender, user.City,
            user.ProfilePhoto, photo = user.ProfilePhoto,
            roles = await users.GetRolesAsync(user)
        });
    }
}
