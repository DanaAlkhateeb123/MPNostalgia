using System.Globalization;
using System.Net;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Nostalgia_MVC.Services;

/// <summary>JoPACC's sandbox for domestic CliQ payments. It moves no real money, and it never receives card details.</summary>
public sealed class JoPaccGateway(HttpClient http, IConfiguration configuration, ILogger<JoPaccGateway> logger)
{
    public enum Outcome { Accepted, Waiting, Rejected, Unavailable }
    public sealed record Answer(Outcome Outcome, string? MessageId = null, string? InstructionId = null, string? ConfirmationId = null, decimal? Amount = null, string? Currency = null, string? Problem = null);

    public static bool IsEnabled(IConfiguration configuration) => configuration.GetValue<bool>("JoPacc:Enabled") && !string.IsNullOrWhiteSpace(configuration["JoPacc:BaseUrl"]);

    public Task<Answer> InitiateAsync(decimal amount, string currency, string reference, string description, Guid key, CancellationToken ct) =>
        SendAsync(HttpMethod.Post, configuration["JoPacc:InitiationPath"]!, new
        {
            groupHeader = Header(amount, currency),
            instructionsInfo = new[] { new { trxAmount = new { amount, currency }, identifications = new { endToEnd = reference }, remittanceInformation = new { unstructured = new[] { description } } } }
        }, key, ct);

    public Task<Answer> StatusAsync(string messageId, CancellationToken ct) =>
        SendAsync(HttpMethod.Get, $"{configuration["JoPacc:InitiationPath"]!.TrimEnd('/')}/{Uri.EscapeDataString(messageId)}", null, null, ct);

    // The confirmation takes only these fields; the message ID is refused there.
    public Task<Answer> ConfirmAsync(decimal amount, string currency, string instructionId, Guid key, CancellationToken ct) =>
        SendAsync(HttpMethod.Post, configuration["JoPacc:ConfirmationPath"]!, new
        {
            groupHeader = Header(amount, currency),
            confirmationInfo = new[] { new { instructionId, trxAmount = new { amount, currency } } }
        }, key, ct);

    private static object Header(decimal amount, string currency) => new
    {
        batchBooking = "true", numberOfTrx = "1", paymentMethod = "DOMESTIC.CLIQ", totalTrxAmount = new { amount, currency }, batchPurpose = "PIS.IPS.Initiation.ecom"
    };

    private async Task<Answer> SendAsync(HttpMethod method, string path, object? body, Guid? key, CancellationToken ct)
    {
        using var request = new HttpRequestMessage(method, path);
        request.Headers.Add("x-interactions-id", Guid.NewGuid().ToString());
        if (key is { } value) request.Headers.Add("x-idempotency-key", value.ToString());
        if (body is not null) request.Content = JsonContent.Create(body);
        try
        {
            using var response = await http.SendAsync(request, ct);
            var text = await response.Content.ReadAsStringAsync(ct);
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning("JoPACC sandbox answered {Status}: {Body}", (int)response.StatusCode, text.Length > 500 ? text[..500] : text);
                // Only a refused request is a failed payment. Anything else says nothing about the payment.
                return response.StatusCode is HttpStatusCode.BadRequest or HttpStatusCode.UnprocessableEntity
                    ? new(Outcome.Rejected, Problem: "The JoPACC sandbox refused the payment request.")
                    : new(Outcome.Unavailable, Problem: $"The JoPACC sandbox answered with error {(int)response.StatusCode}.");
            }
            return Read(JsonNode.Parse(text));
        }
        catch (Exception ex) when (!ct.IsCancellationRequested && ex is HttpRequestException or OperationCanceledException or JsonException or InvalidOperationException or IOException)
        {
            logger.LogWarning("The JoPACC sandbox could not be used: {Problem}", ex.Message);
            return new(Outcome.Unavailable, Problem: "The JoPACC sandbox did not answer.");
        }
    }

    private static Answer Read(JsonNode? root)
    {
        var instruction = (root?["instructionsInfo"] as JsonArray)?.FirstOrDefault();
        var money = root?["groupHeader"]?["totalTrxAmount"] ?? instruction?["trxAmount"];
        // Both the whole request and its one instruction have a result; the worse one counts.
        var outcomes = new[] { Result(root?["totalResult"]), instruction?["result"] is { } result ? Result(result) : Outcome.Accepted };
        var outcome = outcomes.Contains(Outcome.Rejected) ? Outcome.Rejected : outcomes.Contains(Outcome.Waiting) ? Outcome.Waiting : Outcome.Accepted;
        return new(outcome, Text(root?["messageId"]), Text(instruction?["instructionId"]), Text(root?["confirmationId"]),
            decimal.TryParse(Text(money?["amount"]), NumberStyles.Number, CultureInfo.InvariantCulture, out var amount) ? amount : null, Text(money?["currency"]),
            outcome == Outcome.Rejected ? "The payment was rejected by the JoPACC sandbox." : null);
    }

    private static string? Text(JsonNode? node) => node is JsonValue ? node.ToString() : null;

    private static Outcome Result(JsonNode? node) => Text(node)?.ToLowerInvariant() switch
    {
        "accepted" => Outcome.Accepted,
        "rejected" or "failed" or "cancelled" or "canceled" or "expired" or "declined" => Outcome.Rejected,
        _ => Outcome.Waiting
    };
}
