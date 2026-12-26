using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Nostalgia_MVC.Services;

/// <summary>PayPal Orders v2: the server creates the PayPal order, the buyer approves it in PayPal's own window, and the server captures it.</summary>
public sealed class PayPalGateway(HttpClient http, IConfiguration configuration, ILogger<PayPalGateway> logger)
{
    public const string Currency = "USD";
    public enum State { Open, Approved, Captured, Waiting, Refused, Missing, Unavailable, Refunded }
    public sealed record Answer(State State, string? OrderId = null, string? CaptureId = null, decimal? Amount = null, string? Currency = null, string? Reference = null, string? Problem = null);
    private const string NoAnswer = "PayPal did not answer.";
    private static readonly SemaphoreSlim TokenGate = new(1, 1);
    private static (string Client, string Value, DateTime Until)? token;

    // The keys are in user secrets. Without them the option stays off.
    public static bool IsEnabled(IConfiguration c) => c.GetValue<bool>("PayPal:Enabled") && new[] { "PayPal:BaseUrl", "PayPal:ClientId", "PayPal:ClientSecret" }.All(k => !string.IsNullOrWhiteSpace(c[k]));

    /// <summary>PayPal has no Jordanian dinar, so the amount is charged in US dollars at the fixed rate in the settings.</summary>
    public static decimal ToDollars(decimal dinars, IConfiguration c) => decimal.Round(dinars / JodPerDollar(c), 2, MidpointRounding.AwayFromZero);
    public static decimal JodPerDollar(IConfiguration c) => c.GetValue<decimal?>("PayPal:JodPerDollar") is { } rate and > 0 ? rate : 0.709m;

    public Task<Answer> CreateAsync(decimal amount, string reference, string description, Guid key, CancellationToken ct) => SendAsync(HttpMethod.Post, "v2/checkout/orders", new
    {
        intent = "CAPTURE",
        purchase_units = new[] { new { reference_id = "default", custom_id = reference, description, amount = new { currency_code = Currency, value = amount.ToString("0.00", CultureInfo.InvariantCulture) } } },
        payment_source = new { paypal = new { experience_context = new { brand_name = "Nostalgia", shipping_preference = "NO_SHIPPING", user_action = "PAY_NOW", payment_method_preference = "IMMEDIATE_PAYMENT_REQUIRED" } } }
    }, key, ct);

    public Task<Answer> GetAsync(string orderId, CancellationToken ct) => SendAsync(HttpMethod.Get, $"v2/checkout/orders/{Uri.EscapeDataString(orderId)}", null, null, ct);
    public Task<Answer> CaptureAsync(string orderId, Guid key, CancellationToken ct) => SendAsync(HttpMethod.Post, $"v2/checkout/orders/{Uri.EscapeDataString(orderId)}/capture", new { }, key, ct);

    /// <summary>Gives back part of a captured payment, or all of it. The same key never pays back twice. OrderId of the answer is the number of the refund.</summary>
    public Task<Answer> RefundAsync(string captureId, decimal amount, string reference, Guid key, CancellationToken ct) => SendAsync(HttpMethod.Post, $"v2/payments/captures/{Uri.EscapeDataString(captureId)}/refund",
        new { amount = new { currency_code = Currency, value = amount.ToString("0.00", CultureInfo.InvariantCulture) }, custom_id = reference, note_to_payer = "Your Nostalgia order was cancelled." }, key, ct, refund: true);
    public Task<Answer> GetRefundAsync(string refundId, CancellationToken ct) => SendAsync(HttpMethod.Get, $"v2/payments/refunds/{Uri.EscapeDataString(refundId)}", null, null, ct, refund: true);

    private async Task<Answer> SendAsync(HttpMethod method, string path, object? body, Guid? key, CancellationToken ct, bool refund = false)
    {
        try
        {
            if (await TokenAsync(ct) is not { } access) return new(State.Unavailable, Problem: "PayPal did not accept the site's keys.");
            using var request = new HttpRequestMessage(method, path);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", access);
            request.Headers.Add("Prefer", "return=representation");
            if (key is { } value) request.Headers.Add("PayPal-Request-Id", value.ToString());
            if (body is not null) request.Content = JsonContent.Create(body);
            using var response = await http.SendAsync(request, ct);
            var root = JsonNode.Parse(await response.Content.ReadAsStringAsync(ct));
            if (response.IsSuccessStatusCode) return refund ? ReadRefund(root) : Read(root);

            var issue = Text((root?["details"] as JsonArray)?.FirstOrDefault()?["issue"]) ?? Text(root?["name"]);
            logger.LogWarning("PayPal answered {Status} {Issue} (debug id {DebugId})", (int)response.StatusCode, issue, Text(root?["debug_id"]));
            if (response.StatusCode == HttpStatusCode.Unauthorized) token = null;
            if (refund && response.StatusCode is (HttpStatusCode.BadRequest or HttpStatusCode.Forbidden or HttpStatusCode.NotFound or HttpStatusCode.UnprocessableEntity))
                return new(State.Refused, Problem: $"PayPal refused the refund ({issue ?? "no reason given"}).");
            return response.StatusCode switch
            {
                HttpStatusCode.NotFound => new(State.Missing, Problem: "This PayPal payment has expired."),
                HttpStatusCode.UnprocessableEntity when issue is "INSTRUMENT_DECLINED" or "PAYER_CANNOT_PAY" or "PAYMENT_DENIED" or "TRANSACTION_REFUSED" => new(State.Refused, Problem: "PayPal declined the payment."),
                HttpStatusCode.UnprocessableEntity when issue is "ORDER_NOT_APPROVED" => new(State.Open),
                HttpStatusCode.BadRequest => new(State.Refused, Problem: "PayPal refused the payment request."),
                _ => new(State.Unavailable, Problem: NoAnswer)
            };
        }
        catch (Exception ex) when (!ct.IsCancellationRequested && ex is HttpRequestException or OperationCanceledException or JsonException or InvalidOperationException or IOException)
        {
            logger.LogWarning("PayPal could not be used: {Problem}", ex.Message);
            return new(State.Unavailable, Problem: NoAnswer);
        }
    }

    private async Task<string?> TokenAsync(CancellationToken ct)
    {
        string client = configuration["PayPal:ClientId"]!, secret = configuration["PayPal:ClientSecret"]!;
        await TokenGate.WaitAsync(ct);
        try
        {
            if (token is { } saved && saved.Client == client && saved.Until > DateTime.UtcNow) return saved.Value;
            using var request = new HttpRequestMessage(HttpMethod.Post, "v1/oauth2/token") { Content = new FormUrlEncodedContent(new Dictionary<string, string> { ["grant_type"] = "client_credentials" }) };
            request.Headers.Authorization = new AuthenticationHeaderValue("Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes($"{client}:{secret}")));
            using var response = await http.SendAsync(request, ct);
            if (!response.IsSuccessStatusCode) { logger.LogWarning("PayPal did not give an access token: {Status}", (int)response.StatusCode); return null; }
            var root = JsonNode.Parse(await response.Content.ReadAsStringAsync(ct));
            if (Text(root?["access_token"]) is not { } value) return null;
            token = (client, value, DateTime.UtcNow.AddSeconds((int.TryParse(Text(root?["expires_in"]), out var seconds) ? seconds : 300) - 60));
            return value;
        }
        finally { TokenGate.Release(); }
    }

    private static Answer Read(JsonNode? root)
    {
        var unit = (root?["purchase_units"] as JsonArray)?.FirstOrDefault();
        var capture = (unit?["payments"]?["captures"] as JsonArray)?.LastOrDefault();
        // What was really captured counts more than what was asked for.
        var money = capture?["amount"] ?? unit?["amount"];
        var state = Text(capture?["status"]) switch
        {
            "COMPLETED" => State.Captured, "PENDING" => State.Waiting, "DECLINED" or "FAILED" => State.Refused,
            null => Text(root?["status"]) switch { "APPROVED" => State.Approved, "VOIDED" => State.Missing, "COMPLETED" => State.Waiting, _ => State.Open },
            _ => State.Waiting
        };
        return new(state, Text(root?["id"]), Text(capture?["id"]), decimal.TryParse(Text(money?["value"]), NumberStyles.Number, CultureInfo.InvariantCulture, out var amount) ? amount : null,
            Text(money?["currency_code"]), Text(capture?["custom_id"]) ?? Text(unit?["custom_id"]), state == State.Refused ? "PayPal declined the payment." : null);
    }

    private static Answer ReadRefund(JsonNode? root)
    {
        var state = Text(root?["status"]) switch { "COMPLETED" => State.Refunded, "FAILED" or "CANCELLED" => State.Refused, _ => State.Waiting };
        return new(state, Text(root?["id"]), Problem: state == State.Refused ? "PayPal could not complete the refund." : null);
    }

    private static string? Text(JsonNode? node) => node is JsonValue ? node.ToString() : null;
}
