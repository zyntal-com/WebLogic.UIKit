using System.Globalization;
using CL.WebLogic.Results;
using CL.WebLogic.Routing;
using CL.WebLogic.Routing.Services;
using CL.WebLogic.Runtime.Models;

namespace Gallery;

/// <summary>The pages of the menu group "Data", and the two addresses a data grid asks: JSON, and rows as HTML.</summary>
internal static class DataGridPages
{
    internal sealed record Order(int Id, string Customer, string City, string Status, decimal Amount, DateOnly Date);

    private static readonly string[] Customers = ["Aarhus Cykler", "Birk & Søn", "Café Nord", "Delta Print", "Fjord Outdoor", "Havnens Fisk", "Lund Møbler", "Nordlys Energi", "Skovgaard", "Vestkysten Brød", "<b>Ebbe</b> & Co"];
    private static readonly string[] Cities = ["Aarhus", "Odense", "Aalborg", "Esbjerg", "Randers", "Kolding", "Vejle"];
    private static readonly string[] Statuses = ["open", "paid", "late", "draft"];

    /// <summary>A made-up shop's orders. A real site asks its database instead.</summary>
    private static readonly Order[] Orders = [.. Enumerable.Range(0, 1248).Select(n => new Order(
        2248 - n, Customers[(n * 7 + n / 11) % Customers.Length], Cities[n * 5 % Cities.Length], Statuses[(n * 3 + n / 5) % Statuses.Length],
        250 + n * 7919 % 48000 + n % 4 * 0.25m, new DateOnly(2026, 12, 24).AddDays(-n / 4)))];

    /// <summary>The only columns that can be sorted by, and how each is sorted.</summary>
    private static readonly Dictionary<string, Func<Order, IComparable>> Columns = new()
    {
        ["id"] = o => o.Id,
        ["customer"] = o => o.Customer,
        ["city"] = o => o.City,
        ["status"] = o => o.Status,
        ["amount"] = o => o.Amount,
        ["date"] = o => o.Date.DayNumber
    };

    private static readonly string[] Sortable = [.. Columns.Keys];

    internal static void Contribute(WebContributionBuilder builder, Action<string, string> page, Func<WebRequestContext, object?, object> model)
    {
        foreach (var name in new[] { "data-json", "data-server", "data-partial", "data-cells", "data-tools", "data-edit" }) page("/" + name, name);
        Stock.Map(builder);
        builder.MapPage("/data", (r, _) => ValueTask.FromResult<WebResult>(WebResult.Page("templates/data", model(r, Orders.Take(64).Select(Row).ToArray())))).AllowAnonymous();

        // A page of rows as JSON: { items: [...], pagination: { page, pageSize, totalItems, ... } }.
        builder.MapApi("/grid/orders", (r, _) =>
        {
            var ask = GridRequest.Read(r, Sortable);
            var (rows, pagination) = Find(ask);
            var page_ = new WebPagedResult<object>([.. rows.Select(o => (object)new { o.Id, o.Customer, o.City, o.Status, o.Amount, Date = o.Date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) })], pagination);
            // The totals of every match, not only of this page: a grid shows them in its foot.
            return ValueTask.FromResult<WebResult>(WebResult.Json(new { page_.Items, page_.Pagination, Totals = new { Amount = Matches(ask).Sum(o => o.Amount) } }));
        }).AllowAnonymous();

        // The same question, answered with rows the server has written itself. The template encodes every value.
        builder.MapPage("/grid/rows", (r, _) =>
        {
            var ask = GridRequest.Read(r, Sortable);
            var (rows, pagination) = Find(ask);
            return ValueTask.FromResult<WebResult>(WebResult.Fragment("templates/data-rows", new { Total = pagination.TotalItems, pagination.Page, Rows = rows.Select(Row).ToArray() }));
        }).AllowAnonymous();
    }

    /// <summary>The rows the search and the column filters leave. The server decides what kind of filter each column has.</summary>
    private static IEnumerable<Order> Matches(GridRequest ask)
    {
        IEnumerable<Order> found = Orders;
        foreach (var word in ask.Search.Split(' ', StringSplitOptions.RemoveEmptyEntries))
            found = found.Where(o => $"{o.Id} {o.Customer} {o.City} {o.Status}".Contains(word, StringComparison.CurrentCultureIgnoreCase));
        if (ask.Text("customer") is { } customer) found = found.Where(o => o.Customer.Contains(customer, StringComparison.CurrentCultureIgnoreCase));
        if (ask.Text("city") is { } city) found = found.Where(o => o.City.Contains(city, StringComparison.CurrentCultureIgnoreCase));
        if (ask.Choices("status", Statuses) is { } statuses) found = found.Where(o => statuses.Contains(o.Status));
        if (ask.Numbers("id") is { } ids) found = found.Where(o => !(o.Id < ids.From) && !(o.Id > ids.To));
        if (ask.Numbers("amount") is { } amounts) found = found.Where(o => !(o.Amount < amounts.From) && !(o.Amount > amounts.To));
        if (ask.Dates("date") is { } dates) found = found.Where(o => !(o.Date < dates.From) && !(o.Date > dates.To));
        return found;
    }

    private static (IReadOnlyList<Order> Rows, WebPagination Pagination) Find(GridRequest ask)
    {
        var list = Matches(ask).ToList();
        IOrderedEnumerable<Order>? sorted = null;
        foreach (var (column, descending) in ask.Sort)
        {
            var key = Columns[column];
            sorted = sorted is null
                ? descending ? list.OrderByDescending(key) : list.OrderBy(key)
                : descending ? sorted.ThenByDescending(key) : sorted.ThenBy(key);
        }
        // Always a last word that no two rows share, or a row could show on two pages.
        var ordered = sorted?.ThenByDescending(o => o.Id) ?? list.OrderByDescending(o => o.Id);
        var pagination = ask.Paginate(list.Count);
        return (pagination.Apply(ordered).Items, pagination);
    }

    private static object Row(Order o) => new
    {
        o.Id,
        o.Customer,
        o.City,
        Status = o.Status switch { "paid" => "Paid", "late" => "Overdue", "draft" => "Draft", _ => "Open" },
        Tone = o.Status switch { "paid" => "success", "late" => "danger", "draft" => "warning", _ => "info" },
        Amount = o.Amount.ToString("N2", CultureInfo.InvariantCulture),
        Raw = o.Amount.ToString(CultureInfo.InvariantCulture),
        Date = o.Date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
        Shown = o.Date.ToString("d MMM yyyy", CultureInfo.InvariantCulture)
    };
}
