using System.Net;
using System.Net.Mail;

namespace Nostalgia_MVC.Services;

/// <summary>Sends one plain email from the site's own address.</summary>
public sealed class EmailSender(IConfiguration config)
{
    /// <summary>False until the SMTP app password is saved in user secrets.</summary>
    public bool Ready => !string.IsNullOrWhiteSpace(config["Email:From"]) && !string.IsNullOrWhiteSpace(config["Email:SmtpPassword"]);

    public async Task SendAsync(string to, string subject, string body, CancellationToken cancellationToken)
    {
        using var message = new MailMessage(config["Email:From"]!, to, subject, body);
        using var smtp = new SmtpClient(config["Email:Host"] ?? "smtp.gmail.com", config.GetValue("Email:Port", 587))
        {
            EnableSsl = config.GetValue("Email:EnableSsl", true),
            Credentials = new NetworkCredential(config["Email:From"], config["Email:SmtpPassword"]),
            Timeout = 30000
        };
        await smtp.SendMailAsync(message, cancellationToken);
    }
}
