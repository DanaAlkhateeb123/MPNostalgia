using System.Collections.Concurrent;
using System.Net.Http.Json;
using System.Text.Json;

namespace Nostalgia_MVC.Services;

/// <summary>Raised when the local model is off, too slow or answers with something unreadable.</summary>
public sealed class LocalAiException(string message, Exception? inner = null) : Exception(message, inner);

/// <summary>Short questions to the small Ollama models on this computer. Everything goes through one queue, so the computer is never asked to do two at once.</summary>
public sealed class LocalAi(IHttpClientFactory clients, IConfiguration configuration)
{
    private static readonly SemaphoreSlim OneAtATime = new(1, 1);
    // When Ollama is off, Windows takes seconds to say so. For a short while after that, nobody waits for it again.
    private static long offUntil;
    private static readonly ConcurrentDictionary<string, Queue<DateTime>> Requests = new();
    /// <summary>The chat and the short questions share one model. The same size everywhere keeps it loaded instead of loading it again for each of them.</summary>
    public const int ContextSize = 8192;
    public const string KeepLoaded = "20m";
    // Arabic letters as they are; written as codes, an example teaches the model nothing.
    private static readonly JsonSerializerOptions Readable = new() { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
    private readonly HttpClient client = clients.CreateClient("nostalgia-ollama");
    private readonly string baseUrl = (configuration["Assistant:OllamaBaseUrl"] ?? "http://localhost:11434").TrimEnd('/');
    private readonly string visionModel = configuration["Assistant:OllamaVisionModel"] ?? "gemma3:4b";
    private readonly string embeddingModel = configuration["Assistant:OllamaEmbeddingModel"] ?? "bge-m3";

    public static object Text() => new { type = "string" };
    /// <summary>Arabic letters, digits and simple punctuation only, so a small model cannot mix English words in.</summary>
    public static object ArabicText() => new { type = "string", pattern = "^[\u0621-\u063A\u0641-\u064A0-9 .،-]+$" };
    /// <summary>Plain English words, so the model cannot run on past the end of its sentence.</summary>
    public static object EnglishText() => new { type = "string", pattern = "^[A-Za-z][A-Za-z ,'-]+[.!]$" };
    /// <summary>A few plain English sentences.</summary>
    public static object EnglishStory() => new { type = "string", pattern = "^[A-Za-z][A-Za-z0-9 ,.'-]+[.]$" };
    public static object SomeOf(int most, params string[] values) => new { type = "array", items = OneOf(values), minItems = 1, maxItems = most };
    public static object OneOf(params string[] values) => new { type = "string", @enum = values };

    /// <summary>Asks for an answer in the given shape. Examples show the model earlier questions with good answers. The caller still checks every value it uses.</summary>
    public async Task<JsonElement> AskAsync(string instructions, string question, Dictionary<string, object> shape, byte[]? jpeg, int maximumTokens, CancellationToken cancellationToken, (string Question, object Answer)[]? examples = null)
    {
        object user = jpeg is null ? new { role = "user", content = question } : new { role = "user", content = question, images = new[] { Convert.ToBase64String(jpeg) } };
        var reply = await PostAsync("/api/chat", new
        {
            model = visionModel, stream = false,
            // Released soon after use, because the chat assistant needs the same graphics memory.
            keep_alive = KeepLoaded,
            options = new { temperature = 0, num_predict = maximumTokens, num_ctx = ContextSize },
            format = new { type = "object", properties = shape, required = shape.Keys },
            messages = (object[])[new { role = "system", content = instructions }, .. (examples ?? []).SelectMany(e => new object[] { new { role = "user", content = e.Question }, new { role = "assistant", content = JsonSerializer.Serialize(e.Answer, Readable) } }), user]
        }, cancellationToken);
        try
        {
            using var answer = JsonDocument.Parse(reply.GetProperty("message").GetProperty("content").GetString() ?? "");
            return answer.RootElement.Clone();
        }
        catch (Exception error) when (error is JsonException or InvalidOperationException or KeyNotFoundException) { throw new LocalAiException("The model's answer could not be read.", error); }
    }

    /// <summary>Turns texts into numbers whose closeness reflects closeness in meaning.</summary>
    public async Task<float[][]> EmbedAsync(IReadOnlyList<string> texts, CancellationToken cancellationToken)
    {
        var reply = await PostAsync("/api/embed", new { model = embeddingModel, input = texts, keep_alive = "2m" }, cancellationToken);
        try
        {
            var vectors = reply.GetProperty("embeddings").EnumerateArray().Select(v => v.EnumerateArray().Select(n => n.GetSingle()).ToArray()).ToArray();
            return vectors.Length == texts.Count ? vectors : throw new LocalAiException("The model returned too few results.");
        }
        catch (Exception error) when (error is InvalidOperationException or KeyNotFoundException or FormatException) { throw new LocalAiException("The model's answer could not be read.", error); }
    }

    private async Task<JsonElement> PostAsync(string path, object body, CancellationToken cancellationToken)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeout.CancelAfter(TimeSpan.FromSeconds(60));
        var entered = false;
        try
        {
            await OneAtATime.WaitAsync(timeout.Token);
            entered = true;
            if (Environment.TickCount64 < Interlocked.Read(ref offUntil)) throw new LocalAiException("The local model is off.");
            using var response = await client.PostAsJsonAsync(baseUrl + path, body, timeout.Token);
            if (!response.IsSuccessStatusCode) throw new LocalAiException($"The local model answered {(int)response.StatusCode}.");
            return await response.Content.ReadFromJsonAsync<JsonElement>(timeout.Token);
        }
        catch (OperationCanceledException error) when (!cancellationToken.IsCancellationRequested) { throw new LocalAiException("The local model took too long.", error); }
        catch (HttpRequestException error) when (error.HttpRequestError == HttpRequestError.ConnectionError)
        {
            Interlocked.Exchange(ref offUntil, Environment.TickCount64 + 15_000);
            throw new LocalAiException("The local model could not be reached.", error);
        }
        catch (Exception error) when (error is HttpRequestException or JsonException) { throw new LocalAiException("The local model could not be reached.", error); }
        finally { if (entered) OneAtATime.Release(); }
    }

    /// <summary>A small limit per person, so nobody can keep the model busy.</summary>
    public static bool Allow(string who, int perMinute)
    {
        var now = DateTime.UtcNow;
        if (Requests.Count > 2000) foreach (var old in Requests.Where(r => r.Value.Count == 0 || now - r.Value.Last() > TimeSpan.FromMinutes(1)).Select(r => r.Key).ToList()) Requests.TryRemove(old, out _);
        var queue = Requests.GetOrAdd(who, _ => new Queue<DateTime>());
        lock (queue)
        {
            while (queue.Count > 0 && now - queue.Peek() >= TimeSpan.FromMinutes(1)) queue.Dequeue();
            if (queue.Count >= perMinute) return false;
            queue.Enqueue(now);
            return true;
        }
    }

    public static bool IsJpeg(byte[] bytes) => bytes.Length > 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF;
}
