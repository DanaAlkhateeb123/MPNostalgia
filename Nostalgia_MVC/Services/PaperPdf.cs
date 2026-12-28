using System.Collections.Concurrent;
using System.Diagnostics;
using System.Security.Cryptography;

namespace Nostalgia_MVC.Services;

/// <summary>Turns the invoice and the sale contract, exactly as they are drawn on the page, into a PDF.
/// The browser that comes with Windows prints them; without one the caller uses the simpler InvoicePdf.</summary>
public sealed class PaperPdf(ILogger<PaperPdf> logger)
{
    public sealed record Sheet(string Json, bool Arabic, DateTime Until);

    private static readonly string? Browser = new[]
    {
        (Environment.SpecialFolder.ProgramFilesX86, @"Microsoft\Edge\Application\msedge.exe"), (Environment.SpecialFolder.ProgramFiles, @"Microsoft\Edge\Application\msedge.exe"),
        (Environment.SpecialFolder.ProgramFiles, @"Google\Chrome\Application\chrome.exe"), (Environment.SpecialFolder.LocalApplicationData, @"Google\Chrome\Application\chrome.exe")
    }.Select(place => Path.Combine(Environment.GetFolderPath(place.Item1), place.Item2)).FirstOrDefault(File.Exists);

    private readonly ConcurrentDictionary<string, Sheet> sheets = new();
    private readonly SemaphoreSlim turns = new(2);

    /// <summary>The browser is not signed in, so it opens the paper with a secret address that works once.</summary>
    public Sheet? Take(string key) => sheets.TryRemove(key, out var sheet) && sheet.Until > DateTime.UtcNow ? sheet : null;

    public async Task<byte[]?> CreateAsync(string json, bool arabic, string site, CancellationToken cancellation)
    {
        if (Browser is null || !await turns.WaitAsync(TimeSpan.FromSeconds(20), cancellation)) return null;
        var key = Convert.ToHexString(RandomNumberGenerator.GetBytes(24));
        var folder = Directory.CreateTempSubdirectory("nostalgia-pdf-").FullName;
        try
        {
            sheets[key] = new Sheet(json, arabic, DateTime.UtcNow.AddMinutes(1));
            var file = Path.Combine(folder, "paper.pdf");
            var start = new ProcessStartInfo(Browser) { UseShellExecute = false, CreateNoWindow = true };
            foreach (var option in new[] { "--headless=new", "--disable-gpu", "--no-first-run", "--disable-extensions", "--disable-sync", "--no-pdf-header-footer", "--user-data-dir=" + Path.Combine(folder, "profile"), "--print-to-pdf=" + file, $"{site}/invoice-paper/{key}" })
                start.ArgumentList.Add(option);
            using var browser = Process.Start(start);
            if (browser is null) return null;
            using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
            limit.CancelAfter(TimeSpan.FromSeconds(25));
            try { await browser.WaitForExitAsync(limit.Token); }
            finally { if (!browser.HasExited) browser.Kill(entireProcessTree: true); }
            // An unopened sheet means an error page was printed, and a tiny file is an empty page: the paper alone is far larger.
            return !sheets.ContainsKey(key) && File.Exists(file) && new FileInfo(file).Length > 100_000 ? await File.ReadAllBytesAsync(file, cancellation) : null;
        }
        catch (Exception error) when (!cancellation.IsCancellationRequested)
        {
            logger.LogWarning(error, "The browser could not print the paper; the simple PDF is used.");
            return null;
        }
        finally
        {
            sheets.TryRemove(key, out _);
            turns.Release();
            for (var attempt = 0; attempt < 5; attempt++)
            {
                try { Directory.Delete(folder, true); break; }
                catch (Exception error) when (error is IOException or UnauthorizedAccessException) { await Task.Delay(200, CancellationToken.None); }
            }
        }
    }
}
