using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Models;

namespace Nostalgia_MVC.Data;

public static class AdminBootstrapper
{
    // Set with: dotnet user-secrets set "Administrator:Email" "<email>"
    public static string? AdminEmail { get; private set; }
    public const string AdminRole = "ADMIN";
    public const string UserRole = "USER";
    public const string CourierRole = "COURIER";

    public static async Task SeedAsync(IServiceProvider services, IConfiguration configuration, IHostEnvironment environment)
    {
        AdminEmail = configuration["Administrator:Email"]?.Trim() is { Length: > 0 } email ? email : null;
        using var scope = services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<NostalgiaUser>>();
        var roles = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole<int>>>();

        await EnsureRoleAsync(roles, UserRole);
        await EnsureRoleAsync(roles, AdminRole);
        await EnsureRoleAsync(roles, CourierRole);

        var administrator = AdminEmail is null ? null : await users.FindByEmailAsync(AdminEmail);

        foreach (var account in await users.Users.ToListAsync())
        {
            var assignedRoles = await users.GetRolesAsync(account);
            // Without a configured email the current administrators stay as they are.
            var isAdministrator = AdminEmail is null
                ? assignedRoles.Contains(AdminRole, StringComparer.OrdinalIgnoreCase)
                : administrator is not null && account.Id == administrator.Id;
            var isCourier = !isAdministrator && assignedRoles.Contains(CourierRole, StringComparer.OrdinalIgnoreCase);
            var expectedRole = isAdministrator ? AdminRole : isCourier ? CourierRole : UserRole;

            foreach (var assignedRole in assignedRoles.Where(role => role != expectedRole))
            {
                var removed = await users.RemoveFromRoleAsync(account, assignedRole);
                if (!removed.Succeeded)
                    throw new InvalidOperationException($"Could not remove role {assignedRole} from {account.Email}.");
            }

            if (!assignedRoles.Contains(expectedRole, StringComparer.OrdinalIgnoreCase))
            {
                var assigned = await users.AddToRoleAsync(account, expectedRole);
                if (!assigned.Succeeded)
                    throw new InvalidOperationException($"Could not assign role {expectedRole} to {account.Email}.");
            }

            if (isCourier)
            {
                var db = scope.ServiceProvider.GetRequiredService<Nostalgia_MVC.Data.ApplicationDbContext>();
                if (!await db.CourierProfiles.AnyAsync(profile => profile.UserId == account.Id))
                    db.CourierProfiles.Add(new Nostalgia_MVC.Models.CourierProfile { UserId = account.Id, IsActive = true, Availability = "Available" });
                await db.SaveChangesAsync();
            }
        }
    }

    private static async Task EnsureRoleAsync(RoleManager<IdentityRole<int>> roles, string roleName)
    {
        if (await roles.RoleExistsAsync(roleName)) return;
        var result = await roles.CreateAsync(new IdentityRole<int>(roleName));
        if (!result.Succeeded && !await roles.RoleExistsAsync(roleName))
            throw new InvalidOperationException($"Could not create role {roleName}: {string.Join("; ", result.Errors.Select(error => error.Description))}");
    }
}
