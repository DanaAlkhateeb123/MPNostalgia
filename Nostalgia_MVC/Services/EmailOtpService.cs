using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.DataProtection;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Services;

public sealed class EmailOtpService(IDataProtectionProvider protection)
{
    public const string Confirmation = "confirmation";
    public const string PasswordReset = "password-reset";
    private readonly IDataProtector protector = protection.CreateProtector("Nostalgia.EmailConfirmation.Otp.v1");

    public EmailJob Create(int userId, string kind = Confirmation)
    {
        var code = RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6", System.Globalization.CultureInfo.InvariantCulture);
        return new EmailJob
        {
            UserId = userId, Kind = kind, ProtectedCode = protector.Protect(code),
            CodeExpiresAt = DateTime.UtcNow.AddMinutes(10)
        };
    }

    public string Read(EmailJob job) => protector.Unprotect(job.ProtectedCode
        ?? throw new InvalidOperationException("Confirmation code is unavailable."));

    public bool Matches(EmailJob job, string input) => CryptographicOperations.FixedTimeEquals(
        Encoding.UTF8.GetBytes(Read(job)), Encoding.UTF8.GetBytes(input));
}
