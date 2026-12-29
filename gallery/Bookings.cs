using System.Globalization;
using CL.WebLogic.Results;
using CL.WebLogic.Routing;
using CL.WebLogic.Routing.Services;
using CL.WebLogic.Runtime.Models;

namespace Gallery;

/// <summary>
/// The booking example's own endpoints: the free days of a month, the free times of a day, holding a time and booking it.
/// The hours are made up and nothing is kept; a real site reads its own calendar, and holds and books in one transaction.
/// </summary>
public static class Bookings
{
    private static readonly string[] Hours = ["09:00", "10:00", "11:00", "13:00", "14:00"];

    /// <summary>Somebody else is always just faster for this one, so the refusal can be seen.</summary>
    private const string Contested = "11:00";

    private sealed record Slot(string? Day, string? Time);

    /// <summary>Maps the endpoints.</summary>
    public static void Map(WebContributionBuilder builder)
    {
        builder.MapApi("/forms/slots", (r, _) =>
        {
            if (r.GetQuery("day") is { } day)
                return ValueTask.FromResult<WebResult>(WebResult.Json(new { times = Date(day) is { } date ? Free(date) : [] }));
            if (Date(r.GetQuery("month") + "-01") is not { } month)
                return ValueTask.FromResult<WebResult>(WebResult.Problem(400, "A day or a month is needed."));
            var days = Enumerable.Range(0, DateTime.DaysInMonth(month.Year, month.Month))
                .Select(month.AddDays)
                .Select(date => (date, free: Free(date).Length))
                .Where(one => one.free > 0)
                .ToDictionary(one => one.date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), one => one.free);
            return ValueTask.FromResult<WebResult>(WebResult.Json(new { days }));
        }).AllowAnonymous();

        builder.MapApi("/forms/slots/hold", async (r, ct) =>
        {
            var slot = await r.BindJsonAsync<Slot>(ct);
            if (!slot.IsValid)
                return slot.ToProblem();
            return IsFree(slot.Model?.Day, slot.Model?.Time) ? WebResult.NoContent() : WebResult.Problem(409, "That time has just been taken.");
        }, "POST").AllowAnonymous().WithBodyLimit(256);

        // The browser only helps to choose: what is posted is checked again here.
        builder.MapPage("/forms/book", async (r, ct) =>
        {
            var form = await r.ReadFormAsync(ct);
            string day = form["day"].ToString(), time = form["time"].ToString();
            return IsFree(day, time) ? FormResult.Success($"Booked {day} at {time}.") : WebResult.Problem(409, "Choose a free day and time.");
        }, "POST").AllowAnonymous().WithBodyLimit(4096);
    }

    private static DateOnly? Date(string? text) =>
        DateOnly.TryParseExact(text, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date) ? date : null;

    private static bool IsFree(string? day, string? time) =>
        time != Contested && Date(day) is { } date && Free(date).Contains(time);

    /// <summary>Working days from tomorrow and 90 days on.</summary>
    private static string[] Free(DateOnly date)
    {
        var from = date.DayNumber - DateOnly.FromDateTime(DateTime.Today).DayNumber;
        if (from is < 1 or > 90 || date.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday)
            return [];
        return [.. Hours.Where((hour, i) => hour == Contested || (date.Day + i) % 4 != 0)];
    }
}
