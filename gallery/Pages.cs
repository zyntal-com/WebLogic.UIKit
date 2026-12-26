using CL.WebLogic.Results;
using CL.WebLogic.Routing;
using CL.WebLogic.Routing.Services;
using CL.WebLogic.Runtime.Models;

namespace Gallery;

/// <summary>The gallery's pages. ?theme= and ?scheme= choose the look on the server; the bar at the top does it in the browser.</summary>
public sealed class Pages : IWebContributor
{
    /// <summary>All themes, in the order of the plan.</summary>
    public static readonly string[] Themes =
    [
        "plainsong", "ledger", "linocut", "marginalia", "pebble", "kiln", "switchyard", "broadside",
        "glasshouse", "telex", "planroom", "velvet", "waymark", "enamel", "foldwork", "uplink"
    ];

    private static readonly string[] Schemes = ["auto", "light", "dark"];
    private static readonly string[] Sizes = ["xs", "s", "m", "l", "xl"];
    private int _refreshes;

    /// <inheritdoc/>
    public Task ContributeAsync(WebContributionBuilder builder, CancellationToken cancellationToken)
    {
        Page("/", "home");
        Page("/order", "order", r => r.Forms.Prefill(new OrderForm()));
        Page("/setup", "setup", r => r.Forms.Prefill(new SetupForm()));
        Page("/parts", "parts");
        Page("/menus", "menus");
        Page("/charts", "charts");
        Page("/house", "house");
        Page("/common", "common");
        Page("/network", "network");
        Page("/icons", "icons");
        Page("/arrange", "arrange");
        Page("/examples", "examples");
        Page("/sheet", "sheet");
        Page("/many", "many");
        builder.MapPage("/order", async (r, ct) =>
        {
            var submission = await r.Forms.BindAsync<OrderForm>(ct);
            return submission.IsValid
                ? FormResult.Success($"Saved '{submission.Model.Title}' for {submission.Model.DeliverOn:yyyy-MM-dd}.", "/order", submission.Model.Labels)
                : submission.Invalid("Please check the marked fields.", "templates/order", Model(r));
        }, "POST").AllowAnonymous();
        builder.MapPage("/setup", async (r, ct) =>
        {
            var submission = await r.Forms.BindAsync<SetupForm>(ct);
            return submission is { IsComplete: true, IsValid: true } ? FormResult.Success("The shop is ready.", "/setup") : submission.Continue("templates/setup", Model(r));
        }, "POST").AllowAnonymous();
        builder.MapApi("/menu/customers", (_, _) => ValueTask.FromResult<WebResult>(WebResult.Json(new object[] { new { text = "Lund Møbler", badge = 3, src = "/menu/more" }, new { text = "Café Nord", href = "/" }, new { text = "Trick", href = "javascript:alert(1)" } }))).AllowAnonymous();
        builder.MapApi("/menu/more", (_, _) => ValueTask.FromResult<WebResult>(WebResult.Json(new[] { new { text = "Open", items = new[] { new { text = "1048 <b>Tables</b>", href = "/order" } } } }))).AllowAnonymous();
        builder.MapPage("/menu/news", async (_, ct) => { await Task.Delay(350, ct); return WebResult.Fragment("templates/menu-news", null); }).AllowAnonymous(); // slow enough to see that it is fetched
        builder.MapApi("/notes", (_, _) => ValueTask.FromResult<WebResult>(WebResult.Json(new
        {
            count = 2,
            items = new[]
            {
                new { id = "1", title = "Order 1048 is paid", text = "12,400 kr. from Lund Møbler", icon = "money", tone = "success", href = "/order", at = DateTimeOffset.UtcNow.AddMinutes(-4), read = false },
                new { id = "2", title = "Delivery tomorrow", text = "The van leaves at 8", icon = "truck", tone = "info", href = "", at = DateTimeOffset.UtcNow.AddHours(-2), read = false },
                new { id = "3", title = "Anna joined the shop", text = "", icon = "users", tone = "", href = "", at = DateTimeOffset.UtcNow.AddDays(-1), read = true }
            }
        }))).AllowAnonymous();
        builder.MapApi("/notes/read", (_, _) => ValueTask.FromResult<WebResult>(WebResult.NoContent()), "POST").AllowAnonymous().WithBodyLimit(4096);
        // The browser has already cut and shrunk it; a real site checks the bytes (WebUploadChecker) and stores it for the person.
        builder.MapApi("/account/picture", async (r, ct) =>
        {
            var file = (await r.ReadFormAsync(ct)).Files.GetFile("picture");
            return file is { Length: > 0 and < 500_000, ContentType: "image/jpeg" } ? WebResult.NoContent() : WebResult.Problem(400, "That is not a small picture.");
        }, "POST").AllowAnonymous().WithBodyLimit(600_000);
        builder.MapApi("/account/picture/remove", (_, _) => ValueTask.FromResult<WebResult>(WebResult.NoContent()), "POST").AllowAnonymous();
        builder.MapApi("/account/{section}", (_, _) => ValueTask.FromResult<WebResult>(WebResult.NoContent()), "POST").AllowAnonymous().WithBodyLimit(8192);
        builder.MapApi("/save", (_, _) => ValueTask.FromResult<WebResult>(WebResult.NoContent()), "POST").AllowAnonymous();
        builder.MapPage("/part", (_, _) => ValueTask.FromResult<WebResult>(WebResult.Fragment("templates/part", new { Number = Interlocked.Increment(ref _refreshes) })), "GET", "POST").AllowAnonymous();
        return Task.CompletedTask;

        void Page(string path, string template, Action<WebRequestContext>? prepare = null) =>
            builder.MapPage(path, (r, _) =>
            {
                prepare?.Invoke(r);
                return ValueTask.FromResult<WebResult>(WebResult.Page("templates/" + template, Model(r)));
            }).AllowAnonymous();
    }

    private static object Model(WebRequestContext request) => new
    {
        Theme = Themes.Contains(request.GetQuery("theme")) ? request.GetQuery("theme") : "plainsong",
        Scheme = Schemes.Contains(request.GetQuery("scheme")) ? request.GetQuery("scheme") : "auto",
        Size = Sizes.Contains(request.GetQuery("size")) ? request.GetQuery("size") : "m",
        Dir = request.GetQuery("dir") == "rtl" ? "rtl" : "ltr",
        Themes = Themes.Select(name => new { name }).ToArray(),
        Rows = Enumerable.Range(1, 125).Select(n => new { n }).ToArray(),
        Number = 0,
        Path = request.Path
    };
}
