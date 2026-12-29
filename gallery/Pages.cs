using System.Text.Json;
using System.Text.Json.Nodes;
using CL.WebLogic.Forms.Uploads;
using CL.WebLogic.Results;
using CL.WebLogic.Routing;
using CL.WebLogic.Routing.Services;
using CL.WebLogic.Runtime.Models;
using Microsoft.AspNetCore.Http;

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
    private static readonly Dictionary<string, string> Products = new(StringComparer.Ordinal)
    {
        ["5701234567899"] = "Rope, 8 mm, 20 m: 149 kr.",
        ["4006381333931"] = "Marking pen: 18 kr."
    };
    private int _refreshes;

    /// <inheritdoc/>
    public Task ContributeAsync(WebContributionBuilder builder, CancellationToken cancellationToken)
    {
        Page("/", "home");
        Page("/order", "order", r => r.Forms.Prefill(new OrderForm()));
        Page("/setup", "setup", r => r.Forms.Prefill(new SetupForm()));
        Page("/parts", "parts");
        Page("/menus", "menus");
        Page("/windows", "windows");
        Page("/variants", "variants");
        Page("/content", "content");
        Page("/fields", "fields");
        Page("/forms", "forms", r => r.Forms.Prefill(new KitFieldsForm()));
        KitForms.Map(builder, Model);
        Bookings.Map(builder);
        // What the form controls' examples post: the server says back what it got, without the token. Nothing is kept.
        builder.MapApi("/echo", async (r, ct) => WebResult.Json((await r.ReadFormAsync(ct)).Where(f => !f.Key.StartsWith("__", StringComparison.Ordinal)).ToDictionary(f => f.Key, f => f.Value.ToArray())), "POST").AllowAnonymous().WithBodyLimit(16_384);
        Page("/charts", "charts");
        Page("/house", "house");
        Page("/common", "common");
        Page("/network", "network");
        Page("/icons", "icons");
        Page("/arrange", "arrange");
        Page("/examples", "examples");
        Page("/sheet", "sheet");
        Page("/many", "many");
        Page("/layout", "layout");
        Page("/utilities", "utilities");
        DataGridPages.Contribute(builder, (path, template) => Page(path, template), Model);
        // Dashboards
        Page("/dashboards", "dash-index");
        Page("/dashboard", "dash-shop");
        foreach (var (address, template) in new[] { ("wall", "wall"), ("my-day", "day"), ("home", "home"), ("sales", "sales"), ("network", "network"), ("support", "support"), ("finance", "finance"), ("warehouse", "warehouse"), ("project", "project") })
            Page("/dashboard/" + address, "dash-" + template);
        // Example pages: reading
        foreach (var name in new[] { "articles", "article", "faq", "help", "changelog" }) Page("/" + name, name);
        Sent("/articles/subscribe", "/articles");
        Sent("/article/comment", "/article");
        Sent("/help/message", "/help");
        Sent("/changelog/subscribe", "/changelog");
        foreach (var address in new[] { "/article/like", "/article/save", "/help/feedback" })
            builder.MapApi(address, (_, _) => ValueTask.FromResult<WebResult>(WebResult.NoContent()), "POST").AllowAnonymous().WithBodyLimit(4096);
        // Example pages: people. Nothing is stored; a real site checks the fields and does the work before it redirects.
        foreach (var name in new[] { "profile", "team", "sign-in", "register", "forgot", "messages", "contact", "notifications" }) Page("/" + name, name);
        foreach (var (path, back) in new[] { ("/sign-in", "/profile"), ("/sign-in/link", "/sign-in"), ("/register", "/profile"), ("/forgot", "/forgot"), ("/forgot/reset", "/sign-in"),
            ("/profile/follow", "/profile"), ("/messages/send", "/messages"), ("/messages/reply", "/messages"), ("/contact", "/contact"), ("/notifications/read", "/notifications"), ("/notifications/settings", "/notifications") })
            Sent(path, back);
        // Example pages: shop
        foreach (var name in new[] { "", "pricing", "products", "product", "checkout", "order", "invoice", "search", "404", "500", "offline", "maintenance" })
            Page(name.Length == 0 ? "/shop" : "/shop/" + name, name.Length == 0 ? "shop" : "shop-" + name);
        foreach (var post in new[] { "/shop/basket", "/shop/basket/remove", "/shop/basket/code", "/shop/order", "/shop/club", "/shop/letter" })
            Sent(post, post == "/shop/order" ? "/shop/order" : "/shop/checkout");
        // Pictures
        Page("/editor", "editor");
        Page("/viewing", "viewing");
        Page("/pictures", "pictures");
        Page("/albums", "albums", Albums.Visit);
        // Files and media
        Page("/folders", "folders", FolderFiles.Visit);
        // Full-screen pages: signing in, errors and other states (Screens.cs), and the page that lists them.
        Page("/screens", "screens");
        Screens.Map(builder);
        // WebLogic's default Permissions-Policy switches the microphone and the camera off; only these two pages ask for one.
        Page("/media", "media", r => r.Security.OverrideHeader("Permissions-Policy", Media.Permissions));
        Page("/codes", "codes", r => r.Security.OverrideHeader("Permissions-Policy", "camera=(self), microphone=(), geolocation=(), payment=(), usb=()"));
        Albums.Map(builder);
        FolderFiles.Map(builder, Path.Combine(AppContext.GetData("GALLERY_ROOT") as string ?? Directory.GetCurrentDirectory(), "themes/gallery/assets"));
        Media.Map(builder);
        DocumentPages.Map(builder, Model);
        // The browser has cut and shrunk the pictures; a server still checks every byte. The gallery keeps nothing; a real site
        // asks for a signed-in person (no AllowAnonymous), re-encodes what it stores and serves it with a type of its own.
        builder.MapApi("/editor/picture", async (r, ct) => await Upload(r, "picture", 1, ct), "POST").AllowAnonymous().WithBodyLimit(12_000_000);
        builder.MapApi("/editor/pictures", async (r, ct) => await Upload(r, "photos", 8, ct), "POST").AllowAnonymous().WithBodyLimit(40_000_000);
        // "Show more" under a gallery: text and addresses only. A real site sends the signed-in person only pictures they may see.
        builder.MapApi("/viewing/more", (r, _) => ValueTask.FromResult<WebResult>(WebResult.Json(r.GetQuery("page") == "2"
            ? new { items = new[] { Picture("bowls", "Three glazed bowls", 1000, 1000), Picture("chair", "Rope chair in the window", 800, 1000), Picture("table", "Oak table with olive branches", 1400, 875) }, more = "" }
            : new { items = new[] { Picture("plant", "Large plant in a clay pot", 900, 1200), Picture("rope", "Coils of rope", 1200, 900), Picture("candles", "Hand-dipped candles", 800, 1000) }, more = "/viewing/more?page=2" }))).AllowAnonymous();
        builder.MapApi("/pictures.json", (_, _) => ValueTask.FromResult<WebResult>(WebResult.Json(new[]
        {
            new { src = "/assets/pic-lamps.svg", alt = "Four lamps over a shelf", caption = "Lamps from old signals", date = "2026-05-03" },
            new { src = "/assets/pic-noon.svg", alt = "The harbour at noon", caption = "The new quay opens", date = "2026-05-20" }
        }))).AllowAnonymous();
        // Made-up cameras. A camera with no fresh picture says so, so the wall never shows an old one as live.
        foreach (var camera in new[] { "door", "stock", "quay" })
            builder.MapApi("/cam/" + camera, (_, _) => ValueTask.FromResult<WebResult>(WebResult.Bytes(Camera(camera), "image/svg+xml"))).AllowAnonymous();
        builder.MapApi("/cam/yard", (_, _) => ValueTask.FromResult<WebResult>(WebResult.NoContent())).AllowAnonymous();
        builder.MapApi("/codes/find", async (r, ct) =>
        {
            // What a scanner read is only what somebody sent: it is checked here like anything typed.
            JsonNode? sent;
            try { sent = await JsonNode.ParseAsync(r.HttpContext.Request.Body, cancellationToken: ct); }
            catch (JsonException) { return WebResult.Problem(400, "That is not JSON."); }
            var code = sent is JsonObject o && o["code"] is JsonValue v && v.TryGetValue<string>(out var text) ? text.Trim() : "";
            var answer = Products.TryGetValue(code, out var found) ? found : code.Length == 0 ? "" : "No product has that code.";
            return WebResult.Json(new { values = new Dictionary<string, string> { ["product"] = answer } });
        }, "POST").AllowAnonymous().WithBodyLimit(1024);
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
        // The browser has already cut and shrunk it, but anybody can post anything: the bytes are read here too. A real site
        // asks for a signed-in person and stores it for them.
        builder.MapApi("/account/picture", async (r, ct) =>
        {
            var file = (await r.ReadFormAsync(ct)).Files.GetFile("picture");
            var wrong = file is { Length: < 500_000 } ? await WrongPicture(file, 1024, ct, "image/jpeg") : "That is not a small picture.";
            return wrong is null ? WebResult.NoContent() : WebResult.Problem(400, wrong);
        }, "POST").AllowAnonymous().WithBodyLimit(600_000);
        builder.MapApi("/account/picture/remove", (_, _) => ValueTask.FromResult<WebResult>(WebResult.NoContent()), "POST").AllowAnonymous();
        builder.MapApi("/account/{section}", (_, _) => ValueTask.FromResult<WebResult>(WebResult.NoContent()), "POST").AllowAnonymous().WithBodyLimit(8192);
        builder.MapApi("/save", (_, _) => ValueTask.FromResult<WebResult>(WebResult.NoContent()), "POST").AllowAnonymous();
        builder.MapPage("/part", (_, _) => ValueTask.FromResult<WebResult>(WebResult.Fragment("templates/part", new { Number = Interlocked.Increment(ref _refreshes) })), "GET", "POST").AllowAnonymous();
        return Task.CompletedTask;

        // A form of the example pages: a real site keeps what was sent, then shows a page again.
        void Sent(string path, string back) =>
            builder.MapPage(path, (_, _) => ValueTask.FromResult<WebResult>(WebResult.Redirect(back)), "POST").AllowAnonymous().WithBodyLimit(16_384);

        void Page(string path, string template, Action<WebRequestContext>? prepare = null) =>
            builder.MapPage(path, (r, _) =>
            {
                prepare?.Invoke(r);
                return ValueTask.FromResult<WebResult>(WebResult.Page("templates/" + template, Model(r)));
            }).AllowAnonymous();
    }

    private static async Task<WebResult> Upload(WebRequestContext request, string field, int most, CancellationToken cancellationToken)
    {
        var files = (await request.ReadFormAsync(cancellationToken)).Files.GetFiles(field);
        if (files.Count is 0 || files.Count > most) return WebResult.Problem(400, $"Send 1 to {most} pictures.");
        foreach (var file in files)
            if (await WrongPicture(file, 4096, cancellationToken, "image/jpeg", "image/png", "image/webp", "image/gif") is { } wrong)
                return WebResult.Problem(400, wrong);
        return WebResult.NoContent();
    }

    /// <summary>Why a posted picture is refused, or null. What cannot be read is refused.</summary>
    private static async Task<string?> WrongPicture(IFormFile file, int side, CancellationToken cancellationToken, params string[] types)
    {
        if (file.Length is 0 or > 10_000_000) return "A picture may be at most 10 MB.";
        var bytes = new byte[(int)file.Length];
        await using var stream = file.OpenReadStream();
        await stream.ReadExactlyAsync(bytes, cancellationToken);
        // What the bytes say, not the name or the type the browser claims.
        if (FileSignatureSniffer.Detect(bytes.AsSpan(0, Math.Min(65536, bytes.Length))) is not { } type || !types.Contains(type)) return "That is not a picture.";
        // The whole file: a camera's notes can put the size far from the start.
        if (!ImageHeaderReader.TryRead(bytes, out var picture)) return "The size of the picture cannot be read.";
        return picture.Width > side || picture.Height > side ? "The picture is too large." : null;
    }

    private static object Picture(string name, string alt, int width, int height) =>
        new { id = name, src = $"/assets/view-{name}.svg", thumb = $"/assets/view-{name}.svg", alt, caption = alt, width, height };

    private static byte[] Camera(string name)
    {
        var step = (int)(DateTimeOffset.UtcNow.ToUnixTimeSeconds() % 60) * 8;
        var scene = name switch
        {
            "door" => $"<path fill='#d9c7a8' d='M0 0h320v240H0z'/><path fill='#2f4b57' d='M100 40h120v170H100z'/><path fill='#9fd0e3' d='M114 54h92v80h-92z'/><circle cx='204' cy='148' r='6' fill='#f1cf6b'/><path fill='#8d6e57' d='M0 210h320v30H0z'/><ellipse cx='{40 + step % 260}' cy='196' rx='16' ry='22' fill='#c4553f'/><circle cx='{40 + step % 260}' cy='166' r='11' fill='#5a3b35'/>",
            "stock" => "<path fill='#3b4650' d='M0 0h320v240H0z'/><path fill='#6a5240' d='M20 70h280v8H20zM20 140h280v8H20zM20 210h280v8H20z'/><path fill='#c9a36a' d='M36 30h54v40H36zM100 40h70v30h-70zM190 24h46v46h-46zM40 100h80v40H40zM140 108h50v32h-50zM220 96h60v44h-60zM60 176h60v34H60zM180 168h90v42h-90z'/>",
            _ => $"<path fill='#8fc7e6' d='M0 0h320v150H0z'/><path fill='#2f6f86' d='M0 150h320v90H0z'/><path fill='#7a5a44' d='M0 140h320v14H0z'/><g transform='translate({step / 2} 0)'><path fill='#b8453a' d='M20 180h80l-14 20H34z'/><path fill='#fbf6ea' d='M62 112v64h34z'/></g>"
        };
        var time = DateTime.Now.ToString("HH:mm:ss", System.Globalization.CultureInfo.InvariantCulture);
        return System.Text.Encoding.UTF8.GetBytes($"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 240' width='320' height='240'>{scene}<path fill='#000' opacity='.55' d='M8 8h92v24H8z'/><text x='54' y='25' font-family='monospace' font-size='15' text-anchor='middle' fill='#fff'>{time}</text></svg>");
    }

    private static object Model(WebRequestContext request) => Model(request, null);

    private static object Model(WebRequestContext request, object? orders) => new
    {
        Theme = Themes.Contains(request.GetQuery("theme")) ? request.GetQuery("theme") : "plainsong",
        Scheme = Schemes.Contains(request.GetQuery("scheme")) ? request.GetQuery("scheme") : "auto",
        Size = Sizes.Contains(request.GetQuery("size")) ? request.GetQuery("size") : "m",
        Dir = request.GetQuery("dir") == "rtl" ? "rtl" : "ltr",
        Themes = Themes.Select(name => new { name }).ToArray(),
        Rows = Enumerable.Range(1, 125).Select(n => new { n }).ToArray(),
        Number = 0,
        Orders = orders,
        Path = request.Path
    };
}
