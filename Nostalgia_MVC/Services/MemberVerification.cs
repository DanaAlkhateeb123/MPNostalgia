using Nostalgia_MVC.Data;

namespace Nostalgia_MVC.Services;

/// <summary>
/// The "Verified" badge. An administrator gives it by hand, and it is kept as a claim on the member's account.
/// It only counts while the member still has a confirmed email and a phone number.
/// </summary>
public static class MemberVerification
{
    public const string ClaimType = "nostalgia:verified-member";

    public static IQueryable<int> VerifiedMemberIds(this ApplicationDbContext db) =>
        db.Users.Where(u => u.EmailConfirmed && u.PhoneNumber != null && u.PhoneNumber != ""
            && db.UserClaims.Any(c => c.UserId == u.Id && c.ClaimType == ClaimType)).Select(u => u.Id);
}
