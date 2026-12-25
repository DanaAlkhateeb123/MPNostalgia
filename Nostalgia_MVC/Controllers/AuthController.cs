using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Data;
using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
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
    EmailOtpService otp,
    AuditTrail audit) : ControllerBase
{
    private const string UserRole = "USER";

    public sealed record RegisterRequest(
        [Required, EmailAddress, MaxLength(255)] string Email,
        [Required, MinLength(10)] string Password,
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
        if (string.Equals(email, Nostalgia_MVC.Data.AdminBootstrapper.AdminEmail, StringComparison.OrdinalIgnoreCase))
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
        {
            if (await users.IsInRoleAsync(user, "ADMIN")) await audit.SecurityAsync(user, "Sign-in failed", result.IsLockedOut ? "Account locked" : "Wrong password");
            return Unauthorized(new { message = "Email or password is incorrect." });
        }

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
        if (accountRoles.Contains("ADMIN", StringComparer.OrdinalIgnoreCase)) await audit.SecurityAsync(user, "Signed in");
        return Ok(new
        {
            id = user.Id, user.Email, user.FirstName, user.LastName,
            roles = accountRoles
        });
    }

    [AllowAnonymous, HttpGet("providers")]
    public async Task<IActionResult> Providers() =>
        Ok(new { google = (await signIn.GetExternalAuthenticationSchemesAsync()).Any(scheme => scheme.Name == "Google") });

    [AllowAnonymous, HttpGet("google")]
    public async Task<IActionResult> Google([FromQuery] string? returnUrl = null)
    {
        if (!(await signIn.GetExternalAuthenticationSchemesAsync()).Any(scheme => scheme.Name == "Google")) return SignInPage("unavailable");
        var next = Url.Action(nameof(GoogleComplete), new { returnUrl });
        return Challenge(signIn.ConfigureExternalAuthenticationProperties("Google", next), "Google");
    }

    /// <summary>Google confirmed who this is: sign in, link the account with the same email, or create one.</summary>
    [AllowAnonymous, HttpGet("google/complete")]
    public async Task<IActionResult> GoogleComplete([FromQuery] string? returnUrl = null)
    {
        var info = await signIn.GetExternalLoginInfoAsync();
        var email = info?.Principal.FindFirstValue(ClaimTypes.Email);
        if (info is null || string.IsNullOrWhiteSpace(email)
            || !string.Equals(info.Principal.FindFirstValue("email_verified"), "true", StringComparison.OrdinalIgnoreCase))
            return SignInPage("failed");

        var user = await users.FindByLoginAsync(info.LoginProvider, info.ProviderKey);
        if (user is null)
        {
            await using var transaction = await db.Database.BeginTransactionAsync();
            user = await users.FindByEmailAsync(email);
            if (user is null)
            {
                user = new NostalgiaUser
                {
                    UserName = email, Email = email, EmailConfirmed = true, RequiresEmailConfirmation = true, CreatedAt = DateTime.UtcNow,
                    FirstName = Limit(info.Principal.FindFirstValue(ClaimTypes.GivenName) ?? email.Split('@')[0]),
                    LastName = Limit(info.Principal.FindFirstValue(ClaimTypes.Surname) ?? "")
                };
                if (!(await users.CreateAsync(user)).Succeeded || !(await users.AddToRoleAsync(user, UserRole)).Succeeded) return SignInPage("failed");
            }
            else if (!user.EmailConfirmed)
            {
                // Someone else may have registered this address without confirming it; their password must not stay valid.
                if (user.RequiresEmailConfirmation && user.PasswordHash is not null && !(await users.RemovePasswordAsync(user)).Succeeded) return SignInPage("failed");
                user.EmailConfirmed = true;
                if (!(await users.UpdateAsync(user)).Succeeded) return SignInPage("failed");
            }
            if (!(await users.AddLoginAsync(user, info)).Succeeded) return SignInPage("failed");
            await transaction.CommitAsync();
        }

        var roles = await users.GetRolesAsync(user);
        var isCourier = roles.Contains("COURIER", StringComparer.OrdinalIgnoreCase);
        if (isCourier && !await db.CourierProfiles.AnyAsync(profile => profile.UserId == user.Id && profile.IsActive)) return SignInPage("inactive");
        // Also refuses suspended accounts.
        var result = await signIn.ExternalLoginSignInAsync(info.LoginProvider, info.ProviderKey, isPersistent: false, bypassTwoFactor: true);
        await HttpContext.SignOutAsync(IdentityConstants.ExternalScheme);
        if (!result.Succeeded) return SignInPage(result.IsLockedOut ? "inactive" : "failed");
        if (isCourier) return LocalRedirect("/legacy/courier/dashboard");
        if (roles.Contains("ADMIN", StringComparer.OrdinalIgnoreCase))
        {
            await audit.SecurityAsync(user, "Signed in", "Google");
            return LocalRedirect("/legacy/admin-dashboard/admin-dashboard.html");
        }
        return LocalRedirect(returnUrl is not null && returnUrl.StartsWith("/legacy/", StringComparison.Ordinal) && Url.IsLocalUrl(returnUrl)
            && !returnUrl.StartsWith("/legacy/login/", StringComparison.Ordinal) ? returnUrl : "/legacy/home/home.html");
    }

    private static string Limit(string value) => value.Trim() is { Length: > 80 } name ? name[..80] : value.Trim();

    private IActionResult SignInPage(string reason) => LocalRedirect($"/legacy/login/login.html?google={reason}");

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

    public sealed record ForgotPasswordRequest([Required, EmailAddress, MaxLength(255)] string Email);

    [AllowAnonymous, HttpPost("forgot-password")]
    public async Task<IActionResult> ForgotPassword(ForgotPasswordRequest input)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var user = await users.FindByEmailAsync(input.Email.Trim());
        if (user is not null)
        {
            var since = DateTime.UtcNow.AddMinutes(-2);
            if (!await db.EmailJobs.AnyAsync(j => j.UserId == user.Id && j.Kind == EmailOtpService.PasswordReset && j.CreatedAt >= since))
            {
                db.EmailJobs.Add(otp.Create(user.Id, EmailOtpService.PasswordReset));
                await db.SaveChangesAsync();
            }
        }
        await transaction.CommitAsync();
        // The same answer for every address, so this endpoint does not reveal who has an account.
        return Accepted(new { message = "If this address has an account, a reset code will be sent shortly." });
    }

    public sealed record ResetPasswordRequest(
        [Required, EmailAddress, MaxLength(255)] string Email,
        [Required, RegularExpression(@"^[0-9]{6}$")] string Code,
        [Required, MinLength(10)] string NewPassword);

    [AllowAnonymous, HttpPost("reset-password")]
    public async Task<IActionResult> ResetPassword(ResetPasswordRequest input)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var invalid = BadRequest(new { message = "Code is invalid or expired. Request a new code." });
        var user = await users.FindByEmailAsync(input.Email.Trim());
        if (user is null) return invalid;
        var job = await db.EmailJobs.Where(j => j.UserId == user.Id && j.Kind == EmailOtpService.PasswordReset)
            .OrderByDescending(j => j.Id).FirstOrDefaultAsync();
        if (job?.ProtectedCode is null || job.CodeConsumedAt is not null || job.CodeExpiresAt <= DateTime.UtcNow || job.CodeAttempts >= 5)
            return invalid;
        if (!otp.Matches(job, input.Code))
        {
            job.CodeAttempts++;
            await db.SaveChangesAsync();
            await transaction.CommitAsync();
            return invalid;
        }
        var token = await users.GeneratePasswordResetTokenAsync(user);
        var changed = await users.ResetPasswordAsync(user, token, input.NewPassword);
        // A password that breaks the rules leaves the code usable for another try.
        if (!changed.Succeeded) return BadRequest(new { errors = changed.Errors.Select(error => error.Description) });
        user.EmailConfirmed = true;
        user.AccessFailedCount = 0;
        // Lift the short lock from failed sign-ins, but never a suspension set by an administrator.
        if (user.LockoutEnd <= DateTimeOffset.UtcNow.AddDays(1)) user.LockoutEnd = null;
        var saved = await users.UpdateAsync(user);
        if (!saved.Succeeded) return Conflict(new { message = "Please try again." });
        job.CodeConsumedAt = DateTime.UtcNow;
        job.ProtectedCode = null;
        await db.SaveChangesAsync();
        await transaction.CommitAsync();
        if (await users.IsInRoleAsync(user, "ADMIN")) await audit.SecurityAsync(user, "Password changed", "Email code");
        return Ok(new { message = "Your password has been changed. You can now sign in." });
    }

    [Authorize, HttpPost("logout")]
    public async Task<IActionResult> Logout()
    {
        if (User.IsInRole("ADMIN") && await users.GetUserAsync(User) is { } administrator) await audit.SecurityAsync(administrator, "Signed out");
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
