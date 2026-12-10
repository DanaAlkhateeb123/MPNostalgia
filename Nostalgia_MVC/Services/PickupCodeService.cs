using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.DataProtection;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Services;

public sealed class PickupCodeService(IDataProtectionProvider protection)
{
    private readonly IDataProtector protector = protection.CreateProtector("Nostalgia.Courier.PickupCode.v1");

    public string Issue(PickupDetails pickup, DateTime now)
    {
        var code = RandomNumberGenerator.GetInt32(100000, 1000000).ToString();
        var salt = RandomNumberGenerator.GetBytes(16);
        var hash = Rfc2898DeriveBytes.Pbkdf2(Encoding.UTF8.GetBytes(code), salt, 250_000, HashAlgorithmName.SHA256, 32);
        pickup.VerificationCodeSalt = Convert.ToBase64String(salt);
        pickup.VerificationCodeHash = Convert.ToBase64String(hash);
        pickup.VerificationCodeProtected = protector.Protect(code);
        pickup.VerificationCodeExpiresAt = now.AddDays(2);
        pickup.VerificationCodeAttempts = 0;
        pickup.VerificationCodeLockedUntil = null;
        pickup.VerifiedAt = null;
        pickup.Status = "scheduled";
        return code;
    }

    public string? Reveal(PickupDetails pickup)
    {
        if (string.IsNullOrWhiteSpace(pickup.VerificationCodeProtected) || pickup.VerifiedAt is not null) return null;
        try { return protector.Unprotect(pickup.VerificationCodeProtected); }
        catch (CryptographicException) { return null; }
    }

    public bool Verify(PickupDetails pickup, string code, DateTime now)
    {
        if (pickup.VerifiedAt is not null || pickup.VerificationCodeExpiresAt <= now
            || pickup.VerificationCodeLockedUntil > now
            || string.IsNullOrWhiteSpace(pickup.VerificationCodeHash)
            || string.IsNullOrWhiteSpace(pickup.VerificationCodeSalt)) return false;
        var salt = Convert.FromBase64String(pickup.VerificationCodeSalt);
        var expected = Convert.FromBase64String(pickup.VerificationCodeHash);
        var actual = Rfc2898DeriveBytes.Pbkdf2(Encoding.UTF8.GetBytes(code), salt, 250_000, HashAlgorithmName.SHA256, 32);
        var valid = CryptographicOperations.FixedTimeEquals(expected, actual);
        pickup.VerificationCodeAttempts++;
        if (!valid && pickup.VerificationCodeAttempts >= 5) pickup.VerificationCodeLockedUntil = now.AddMinutes(15);
        if (valid) { pickup.VerifiedAt = now; pickup.Status = "verified"; pickup.VerificationCodeProtected = null; }
        return valid;
    }
}
