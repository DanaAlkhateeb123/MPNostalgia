using System.Net;
using System.Net.Mail;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Nostalgia_MVC.Data;
using Nostalgia_MVC.Models;
using System.Text;

namespace Nostalgia_MVC.Services;

public sealed class EmailDeliveryService(IServiceScopeFactory scopes, IConfiguration config, ILogger<EmailDeliveryService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (string.IsNullOrWhiteSpace(config["Email:SmtpPassword"]))
        {
            logger.LogInformation("Email delivery is waiting for the SMTP app password.");
            return;
        }
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(15));
        do
        {
            try
            {
                using var scope = scopes.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                var users = scope.ServiceProvider.GetRequiredService<UserManager<NostalgiaUser>>();
                var otp = scope.ServiceProvider.GetRequiredService<EmailOtpService>();
                for (var i = 0; i < 20 && !stoppingToken.IsCancellationRequested; i++)
                {
                    var now = DateTime.UtcNow;
                    var id = await db.EmailJobs.Where(j => j.Status == "Pending" && j.NextAttemptAt <= now
                        && (j.LeaseUntil == null || j.LeaseUntil < now)).OrderBy(j => j.Id)
                        .Select(j => (int?)j.Id).FirstOrDefaultAsync(stoppingToken);
                    if (id is null) break;
                    var lease = Guid.NewGuid();
                    var claimed = await db.EmailJobs.Where(j => j.Id == id && j.Status == "Pending"
                        && (j.LeaseUntil == null || j.LeaseUntil < now))
                        .ExecuteUpdateAsync(s => s.SetProperty(j => j.LeaseId, lease)
                            .SetProperty(j => j.LeaseUntil, now.AddMinutes(5)), stoppingToken);
                    if (claimed == 0) continue;
                    var job = await db.EmailJobs.Include(j => j.Notification).SingleAsync(j => j.Id == id, stoppingToken);
                    try
                    {
                        var user = await users.FindByIdAsync(job.UserId.ToString());
                        var subject = "";
                        var body = "";
                        if (user?.Email is not null && job.Kind == "confirmation" && !user.EmailConfirmed
                            && job.ProtectedCode is not null && job.CodeExpiresAt > DateTime.UtcNow
                            && job.CodeConsumedAt is null
                            && !await db.EmailJobs.AnyAsync(j => j.UserId == job.UserId && j.Kind == "confirmation" && j.Id > job.Id, stoppingToken))
                        {
                            var code = otp.Read(job);
                            subject = "Confirm your Nostalgia account";
                            body = $"Hi {user.FirstName},\n\nYour Nostalgia verification code is {code}.\nEnter it on the verification screen within 10 minutes.\n\nIf you did not create this account, you can ignore this email.";
                        }
                        else if (user?.Email is not null && job.Kind == EmailOtpService.PasswordReset
                            && job.ProtectedCode is not null && job.CodeExpiresAt > DateTime.UtcNow
                            && job.CodeConsumedAt is null
                            && !await db.EmailJobs.AnyAsync(j => j.UserId == job.UserId && j.Kind == EmailOtpService.PasswordReset && j.Id > job.Id, stoppingToken))
                        {
                            subject = "Reset your Nostalgia password";
                            body = $"Hi {user.FirstName},\n\nYour password reset code is {otp.Read(job)}.\nEnter it on the reset screen within 10 minutes.\n\nIf you did not ask to reset your password, you can ignore this email. Do not share this code with anyone.";
                        }
                        else if (user?.Email is not null && user.EmailConfirmed && job.Kind == "notification" && job.Notification is not null)
                        {
                            var preferences = await db.UserSettings.AsNoTracking().SingleOrDefaultAsync(s => s.UserId == user.Id, stoppingToken);
                            var enabled = job.Notification.Category.ToLowerInvariant() switch
                            {
                                "orders" or "selling" => preferences?.OrderUpdates ?? true,
                                "listings" => preferences?.ListingUpdates ?? true,
                                "auctions" => preferences?.AuctionUpdates ?? true,
                                "news" => preferences?.NewsUpdates ?? false,
                                _ => false
                            };
                            if (enabled) { subject = job.Notification.Title; body = $"Hi {user.FirstName},\n\n{job.Notification.Body}\n\nNostalgia"; }
                        }
                        if (subject.Length == 0) job.Status = "Skipped";
                        else
                        {
                            using var message = new MailMessage(config["Email:From"], user!.Email!, subject, body);
                            using var smtp = new SmtpClient(config["Email:Host"] ?? "smtp.gmail.com", config.GetValue("Email:Port", 587))
                            {
                                EnableSsl = true,
                                Credentials = new NetworkCredential(config["Email:From"], config["Email:SmtpPassword"]),
                                Timeout = 30000
                            };
                            await smtp.SendMailAsync(message, stoppingToken);
                            job.Status = "Sent";
                            job.SentAt = DateTime.UtcNow;
                        }
                    }
                    catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
                    {
                        job.Attempts++;
                        job.Status = job.Attempts >= 8 ? "Failed" : "Pending";
                        job.NextAttemptAt = DateTime.UtcNow.AddMinutes(Math.Min(60, Math.Pow(2, job.Attempts)));
                        logger.LogWarning("Email job {JobId} failed ({ErrorType}); status {Status}.", job.Id, ex.GetType().Name, job.Status);
                    }
                    job.LeaseId = null;
                    job.LeaseUntil = null;
                    await db.SaveChangesAsync(stoppingToken);
                    db.ChangeTracker.Clear();
                }
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                logger.LogWarning("Email queue unavailable ({ErrorType}).", ex.GetType().Name);
            }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
