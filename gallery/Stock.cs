using System.Globalization;
using System.Text.Json;
using CL.WebLogic.Results;
using CL.WebLogic.Routing;
using CL.WebLogic.Routing.Services;
using CL.WebLogic.Runtime.Models;

namespace Gallery;

/// <summary>
/// The server of an editable data grid, written by hand: a page of rows with filters, groups and totals, and one address that
/// takes changes (see "Saving" in the guide). The list lives in memory and starts over when it grows too long; a real site
/// uses its database, checks who is asking, and keeps deleted rows so that they can be restored.
/// </summary>
public static class Stock
{
    private sealed record Item(int Id, string Name, string Category, decimal Price, int Quantity);

    private sealed record Change(string? Action, string? Key, Dictionary<string, JsonElement>? Values, Dictionary<string, JsonElement>? Was);

    private const int MostRows = 120;
    private static readonly string[] Categories = ["chairs", "lamps", "rope", "tables"];
    private static readonly string[] Sortable = ["name", "category", "price", "quantity"];
    private static readonly Lock Gate = new();
    private static readonly List<Item> Items = Fresh();
    private static readonly Dictionary<int, Item> Deleted = [];
    private static int _next = 100;

    private static List<Item> Fresh()
    {
        string[] names = ["Oak stool", "Signal lamp", "Manila rope", "Long table", "Deck chair", "Lantern", "Sisal rope", "Side table", "Rocking chair", "Desk lamp", "Anchor line", "Work bench"];
        return [.. names.Select((name, n) => new Item(n + 1, name, Categories[new[] { 0, 1, 2, 3 }[n % 4]], 120 + n * 137 % 900 + 0.5m, 3 + n * 7 % 40))];
    }

    /// <summary>Maps the two addresses.</summary>
    public static void Map(WebContributionBuilder builder)
    {
        builder.MapApi("/grid/stock", (r, _) => ValueTask.FromResult<WebResult>(WebResult.Json(Page(r)))).AllowAnonymous();
        builder.MapApi("/grid/stock/save", async (r, ct) =>
        {
            var sent = await r.BindJsonAsync<Change>(ct);
            if (!sent.IsValid)
                return sent.ToProblem();
            lock (Gate)
                return Save(sent.Model!);
        }, "POST").AllowAnonymous().WithBodyLimit(4096);
    }

    private static object Page(WebRequestContext r)
    {
        var ask = GridRequest.Read(r, Sortable);
        var group = ask.Group(["category"]);
        lock (Gate)
        {
            IEnumerable<Item> found = Items;
            foreach (var word in ask.Search.Split(' ', StringSplitOptions.RemoveEmptyEntries))
                found = found.Where(i => $"{i.Name} {i.Category}".Contains(word, StringComparison.CurrentCultureIgnoreCase));
            if (ask.Text("name") is { } name) found = found.Where(i => i.Name.Contains(name, StringComparison.CurrentCultureIgnoreCase));
            if (ask.Choices("category", Categories) is { } categories) found = found.Where(i => categories.Contains(i.Category));
            if (ask.Numbers("price") is { } price) found = found.Where(i => !(i.Price < price.From) && !(i.Price > price.To));
            if (ask.Numbers("quantity") is { } quantity) found = found.Where(i => !(i.Quantity < quantity.From) && !(i.Quantity > quantity.To));
            var list = found.ToList();

            // The group is sorted first, so that its rows lie together also across pages.
            var sort = ask.Sort.ToList();
            if (group is not null)
            {
                var own = sort.FindIndex(one => one.Column == group);
                var first = own < 0 ? new GridSort(group, false) : sort[own];
                if (own >= 0) sort.RemoveAt(own);
                sort.Insert(0, first);
            }
            IOrderedEnumerable<Item>? sorted = null;
            foreach (var (column, descending) in sort)
            {
                Func<Item, IComparable> key = column switch { "name" => i => i.Name, "category" => i => i.Category, "price" => i => i.Price, _ => i => i.Quantity };
                sorted = sorted is null
                    ? descending ? list.OrderByDescending(key) : list.OrderBy(key)
                    : descending ? sorted.ThenByDescending(key) : sorted.ThenBy(key);
            }
            var ordered = sorted?.ThenByDescending(i => i.Id) ?? list.OrderByDescending(i => i.Id);
            var pagination = ask.Paginate(list.Count);
            return new
            {
                Items = pagination.Apply(ordered).Items,
                Pagination = pagination,
                Totals = Totals(list),
                // Of the whole group, not only of the rows on this page.
                Groups = group is null ? null : list.GroupBy(i => i.Category).ToDictionary(g => g.Key, g => new { Count = g.Count(), Totals = Totals(g) })
            };
        }
    }

    private static object Totals(IEnumerable<Item> items) =>
        new Dictionary<string, decimal> { ["price"] = items.Sum(i => i.Price), ["quantity"] = items.Sum(i => i.Quantity) };

    // Called inside the lock. Everything in the change comes from the browser.
    private static WebResult Save(Change change)
    {
        var id = int.TryParse(change.Key, NumberStyles.None, CultureInfo.InvariantCulture, out var n) ? n : 0;
        var at = Items.FindIndex(i => i.Id == id);
        switch (change.Action)
        {
            case "create":
                if (Items.Count >= MostRows)
                {
                    Items.Clear();
                    Items.AddRange(Fresh());
                    Deleted.Clear();
                }
                return Read(new Item(_next + 1, "", "", 0, 0), change.Values, all: true, out var made, out var wrong)
                    ? Keep(made, () => Items.Add(made), () => _next++)
                    : wrong!;
            case "update":
                if (at < 0)
                    return Gone();
                var now = Items[at];
                // Somebody else was first: the row as it is goes back with the refusal.
                if (change.Was is { } was && was.Any(one => Differs(now, one.Key, one.Value)))
                    return WebResult.Json(new { detail = "Somebody else changed this row first.", item = now }, 409);
                return Read(now, change.Values, all: false, out var changed, out var refused) ? Keep(changed, () => Items[at] = changed) : refused!;
            case "delete":
                if (at < 0)
                    return Gone();
                Deleted[id] = Items[at];
                Items.RemoveAt(at);
                return WebResult.NoContent();
            case "restore":
                // Only what the server itself deleted comes back, whatever the browser says it was.
                if (!Deleted.Remove(id, out var old))
                    return Gone();
                Items.Add(old);
                return WebResult.Json(new { item = old });
            default:
                return WebResult.Problem(400, "Unknown action.");
        }
    }

    private static WebResult Gone() => WebResult.Problem(404, "Not found", "The row is not there any more.");

    private static WebResult Keep(Item item, params Action[] store)
    {
        foreach (var one in store)
            one();
        return WebResult.Json(new { item });
    }

    private static bool Differs(Item item, string field, JsonElement was) => field switch
    {
        "name" => was.ValueKind != JsonValueKind.String || was.GetString() != item.Name,
        "category" => was.ValueKind != JsonValueKind.String || was.GetString() != item.Category,
        "price" => was.ValueKind != JsonValueKind.Number || !was.TryGetDecimal(out var price) || price != item.Price,
        "quantity" => was.ValueKind != JsonValueKind.Number || !was.TryGetDecimal(out var quantity) || quantity != item.Quantity,
        _ => false
    };

    /// <summary>Takes only the fields it knows, each checked; what is wrong is said by field name.</summary>
    private static bool Read(Item item, Dictionary<string, JsonElement>? values, bool all, out Item result, out WebResult? refused)
    {
        var errors = new Dictionary<string, string[]>(StringComparer.Ordinal);
        result = item;
        bool Sent(string field, out JsonElement value)
        {
            value = default;
            return values?.TryGetValue(field, out value) == true || all;
        }
        static string Text(JsonElement value) => value.ValueKind == JsonValueKind.String ? value.GetString()!.Trim() : "";

        if (Sent("name", out var sent))
        {
            var name = Text(sent);
            if (name.Length is 0 or > 60) errors["name"] = ["A name of 1 to 60 characters is needed."];
            else if (Items.Any(i => i.Id != item.Id && string.Equals(i.Name, name, StringComparison.OrdinalIgnoreCase))) errors["name"] = ["There is already an item with this name."];
            result = result with { Name = name };
        }
        if (Sent("category", out sent))
        {
            var category = Text(sent);
            if (!Categories.Contains(category)) errors["category"] = ["Choose a category."];
            result = result with { Category = category };
        }
        if (Sent("price", out sent))
        {
            if (sent.ValueKind != JsonValueKind.Number || !sent.TryGetDecimal(out var price) || price is < 1 or > 100000) errors["price"] = ["The price is between 1 and 100,000."];
            else result = result with { Price = price };
        }
        if (Sent("quantity", out sent))
        {
            if (sent.ValueKind != JsonValueKind.Number || !sent.TryGetInt32(out var quantity) || quantity is < 0 or > 9999) errors["quantity"] = ["A whole number from 0 to 9999."];
            else result = result with { Quantity = quantity };
        }
        refused = errors.Count > 0 ? WebResult.ValidationProblem(errors) : null;
        return refused is null;
    }
}
