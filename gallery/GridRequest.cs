using System.Globalization;
using CL.WebLogic.Runtime.Models;

namespace Gallery;

/// <summary>One level of sorting. <paramref name="Column"/> is always one of the names the server listed itself.</summary>
public sealed record GridSort(string Column, bool Descending);

/// <summary>
/// What a data grid (data-mode="server" or "html") asks for: ?page=2&amp;size=25&amp;sort=amount,-date&amp;q=lund&amp;f.amount=100..500.
/// Everything in it comes from the browser, so nothing is trusted: a sort name that is not on the list is left out, and the
/// numbers are kept inside their limits. Copy this file into your own site.
/// </summary>
public sealed class GridRequest
{
    /// <summary>A longer search text is cut here.</summary>
    public const int MaxSearch = 100;

    /// <summary>No more levels of sorting than this.</summary>
    public const int MaxSort = 4;

    private readonly int _maxSize;
    private readonly Func<string, string?> _query;

    private GridRequest(Func<string, string?> query, int page, int size, int maxSize, IReadOnlyList<GridSort> sort, string search)
    {
        _query = query;
        Page = page;
        Size = size;
        _maxSize = maxSize;
        Sort = sort;
        Search = search;
    }

    /// <summary>The page asked for, 1 or more. It may be past the end: <see cref="Paginate"/> brings it back.</summary>
    public int Page { get; }

    /// <summary>Rows per page, between 1 and the most allowed.</summary>
    public int Size { get; }

    /// <summary>The sorting asked for, only with allowed names, spelled as the list spells them.</summary>
    public IReadOnlyList<GridSort> Sort { get; }

    /// <summary>The search text, trimmed; empty when there is none. Give it to a query as a parameter, never as part of the text.</summary>
    public string Search { get; }

    /// <summary>Reads the request. <paramref name="sortable"/> lists the only names that may be sorted by.</summary>
    public static GridRequest Read(WebRequestContext request, IReadOnlyList<string> sortable, int defaultSize = 25, int maxSize = WebPagination.DefaultMaxPageSize)
    {
        ArgumentNullException.ThrowIfNull(request);
        ArgumentNullException.ThrowIfNull(sortable);
        var size = int.TryParse(request.GetQuery("size"), NumberStyles.None, CultureInfo.InvariantCulture, out var asked) && asked >= 1
            ? Math.Min(asked, maxSize)
            : Math.Min(defaultSize, maxSize);
        var sort = new List<GridSort>();
        foreach (var part in (request.GetQuery("sort") ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            var descending = part.StartsWith('-');
            var name = descending ? part[1..] : part;
            var allowed = sortable.FirstOrDefault(column => string.Equals(column, name, StringComparison.OrdinalIgnoreCase));
            if (allowed is null || sort.Any(one => one.Column == allowed)) continue;
            sort.Add(new GridSort(allowed, descending));
            if (sort.Count == MaxSort) break;
        }
        // A database may refuse a zero byte or another control character; nobody searches for one.
        var search = string.Concat((request.GetQuery("q") ?? "").Select(c => char.IsControl(c) ? ' ' : c)).Trim();
        return new GridRequest(request.GetQuery, WebPagination.ParsePage(request), size, maxSize, sort, Cut(search));
    }

    /// <summary>The column the rows are grouped by (&amp;group=name), if it is one of <paramref name="allowed"/>; the server sorts by it first.</summary>
    public string? Group(IReadOnlyList<string> allowed) => allowed.FirstOrDefault(column => column == _query("group"));

    // A column filter is f.name=... . Ask only for names you list yourself; what cannot be read is no filter.

    /// <summary>The words the column must contain, or null.</summary>
    public string? Text(string column) =>
        Cut(string.Concat(Filter(column).Select(c => char.IsControl(c) ? ' ' : c)).Trim()) is { Length: > 0 } text ? text : null;

    /// <summary>The asked choices that are among <paramref name="allowed"/>, or null.</summary>
    public IReadOnlySet<string>? Choices(string column, IReadOnlyList<string> allowed)
    {
        var chosen = Filter(column).Split(',').Where(allowed.Contains).ToHashSet(StringComparer.Ordinal);
        return chosen.Count > 0 ? chosen : null;
    }

    /// <summary>A range "100..500", "100.." or "..500", ends included, or null.</summary>
    public (decimal? From, decimal? To)? Numbers(string column) => Range<decimal>(column, text =>
        decimal.TryParse(text, NumberStyles.AllowLeadingSign | NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var n) ? n : null);

    /// <summary>A range of days "2026-01-01..2026-12-31", either end may be left out, or null.</summary>
    public (DateOnly? From, DateOnly? To)? Dates(string column) => Range<DateOnly>(column, text =>
        DateOnly.TryParseExact(text, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var day) ? day : null);

    private string Filter(string column) => _query("f." + column) ?? "";

    private (T? From, T? To)? Range<T>(string column, Func<string, T?> read) where T : struct
    {
        var ends = Filter(column).Split("..");
        if (ends.Length != 2 || (ends[0].Length == 0 && ends[1].Length == 0)) return null;
        T? from = null, to = null;
        if (ends[0].Length > 0 && (from = read(ends[0])) is null) return null;
        if (ends[1].Length > 0 && (to = read(ends[1])) is null) return null;
        return (from, to);
    }

    // Never through the middle of a character made of two halves, such as an emoji.
    private static string Cut(string text) =>
        text.Length <= MaxSearch ? text : text[..(char.IsHighSurrogate(text[MaxSearch - 1]) ? MaxSearch - 1 : MaxSearch)];

    /// <summary>WebLogic's page arithmetic for a list of <paramref name="total"/> matches: count first, then take Skip and PageSize.</summary>
    public WebPagination Paginate(long total) => WebPagination.Create(Page, Size, total, _maxSize);
}
