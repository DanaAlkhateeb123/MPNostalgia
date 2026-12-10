namespace Nostalgia_MVC.Services;

/// <summary>Central Jordan wall-clock conversions. Persist and compare instants as UTC.</summary>
public static class JordanTime
{
    public static TimeZoneInfo Zone { get; } = ResolveZone();

    public static DateTime Now => TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, Zone);

    /// <summary>Converts a Jordan wall-clock value to the UTC instant stored by the application.</summary>
    public static DateTime ToUtc(DateTime jordanLocal)
    {
        var local = DateTime.SpecifyKind(jordanLocal, DateTimeKind.Unspecified);
        return TimeZoneInfo.ConvertTimeToUtc(local, Zone);
    }

    /// <summary>DB datetime2 values are UTC by convention, even though SQL does not retain DateTime.Kind.</summary>
    public static DateTime ToJordan(DateTime utc)
    {
        var instant = utc.Kind == DateTimeKind.Local ? utc.ToUniversalTime() : DateTime.SpecifyKind(utc, DateTimeKind.Utc);
        return TimeZoneInfo.ConvertTimeFromUtc(instant, Zone);
    }

    private static TimeZoneInfo ResolveZone()
    {
        try { return TimeZoneInfo.FindSystemTimeZoneById("Asia/Amman"); }
        catch (TimeZoneNotFoundException) { return TimeZoneInfo.FindSystemTimeZoneById("Jordan Standard Time"); }
    }
}
