using System.Collections.Concurrent;
using System.Text.Json;
using CL.WebLogic.Results;
using CL.WebLogic.Routing;
using CL.WebLogic.Routing.Services;
using CL.WebLogic.Runtime.Models;

namespace Gallery;

/// <summary>
/// The endpoints behind /albums: a shared album and a thread of comments. Every visitor has a copy of their own in memory,
/// so nothing one visitor writes is shown to another. A real site stores this, takes the person from the sign-in and
/// checks what they may see: docs/guide/albums.md.
/// </summary>
internal static class Albums
{
    private const string Me = "anna";
    private const int MaxText = 1000, MaxComments = 60, MaxVisitors = 500;
    private static readonly Dictionary<string, string> People = new()
    {
        [Me] = "Anna Berg", ["bo"] = "Bo Kjær", ["ida"] = "Ida Lund", ["jens"] = "Jens Ørum", ["sofie"] = "Sofie Dahl"
    };
    private static readonly string[] Reactions = ["like", "love", "smile", "party", "sad"];
    private static readonly (string Id, string File, string Title, string By, string Alt)[] Pictures =
    [
        ("p1", "harbour", "The quay in the morning", "Anna Berg", "Coloured houses along a quay with two sailing boats"),
        ("p2", "regatta", "Regatta Saturday", "Bo Kjær", "Three sailing boats on blue water in front of green hills"),
        ("p3", "lighthouse", "The lighthouse at dusk", "Ida Lund", "A lighthouse shining over the sea in the evening"),
        ("p4", "market", "The stall on the square", "Anna Berg", "A market stall with a striped awning and crates of fruit"),
        ("p5", "sunset", "End of the pier", "Jens Ørum", "Somebody fishing from a pier at sunset"),
        ("p6", "dunes", "Kite weather", "Sofie Dahl", "A child flying a kite over sand dunes")
    ];
    private static readonly ConcurrentDictionary<string, Copy> Copies = new();
    private static readonly ConcurrentQueue<string> Order = new();

    /// <summary>
    /// The page gives a visitor the name of their copy before the script asks anything: two first requests at the same
    /// moment would otherwise each start a session of their own.
    /// </summary>
    public static void Visit(WebRequestContext r)
    {
        if (r.Session.GetString("albums") is null) r.Session.SetString("albums", Guid.NewGuid().ToString("N"));
    }

    public static void Map(WebContributionBuilder builder)
    {
        builder.MapApi("/albums/harbour", (r, _) =>
        {
            var copy = Of(r, false);
            lock (copy)
            {
                return ValueTask.FromResult<WebResult>(WebResult.Json(new
                {
                    title = "Harbour days",
                    me = new { id = Me, name = People[Me] },
                    pictures = Pictures.Select(p => new
                    {
                        id = p.Id, src = $"/assets/album-{p.File}.svg", title = p.Title, alt = p.Alt, by = "Picture by " + p.By,
                        comments = copy.Thread(p.Id).Count(c => !c.Deleted),
                        unread = copy.Thread(p.Id).Count(c => !c.Deleted && !c.Read && c.By != Me),
                        thread = "/talk/" + p.Id
                    })
                }));
            }
        }).AllowAnonymous();

        builder.MapApi("/talk/{thread}", (r, _) => ValueTask.FromResult(On(r, false, (copy, list) => WebResult.Json(new
        {
            me = new { id = Me, name = People[Me] },
            may = new { comment = true },
            people = People.Select(p => new { id = p.Key, name = p.Value }),
            comments = list.Select(c => View(c, true))
        })))).AllowAnonymous();

        builder.MapApi("/talk/{thread}", async (r, ct) =>
        {
            var body = await Read(r, ct);
            var text = Text(body);
            if (text is null) return Refuse("Write between 1 and 1000 characters.");
            return On(r, true, (copy, list) =>
            {
                if (list.Count >= MaxComments) return Refuse("This example takes no more comments.");
                Comment? parent = null;
                if (body.TryGetProperty("replyTo", out var to) && to.ValueKind == JsonValueKind.String)
                {
                    parent = list.Find(c => c.Id == to.GetString());
                    if (parent is null) return WebResult.Problem(404, "That comment is gone.");
                    if (parent.ReplyTo is { } above) parent = list.Find(c => c.Id == above) ?? parent; // one level
                }
                var added = new Comment { Id = copy.NextId(), By = Me, Text = text, At = DateTimeOffset.UtcNow, ReplyTo = parent?.Id, Read = true };
                if (parent is null && body.TryGetProperty("point", out var point) && point.ValueKind == JsonValueKind.Object
                    && Share(point, "x") is { } x && Share(point, "y") is { } y)
                    (added.X, added.Y) = (x, y);
                list.Add(added);
                return WebResult.Json(View(added, true), 201);
            });
        }, "POST").AllowAnonymous().WithBodyLimit(8192);

        builder.MapApi("/talk/{thread}/read", async (r, ct) =>
        {
            var body = await Read(r, ct);
            if (!body.TryGetProperty("ids", out var ids) || ids.ValueKind != JsonValueKind.Array || ids.GetArrayLength() > MaxComments)
                return Refuse("Which comments?");
            var read = ids.EnumerateArray().Where(i => i.ValueKind == JsonValueKind.String).Select(i => i.GetString()).ToHashSet();
            return On(r, true, (_, list) =>
            {
                list.ForEach(c => c.Read |= read.Contains(c.Id));
                return WebResult.NoContent();
            });
        }, "POST").AllowAnonymous().WithBodyLimit(4096);

        builder.MapApi("/talk/{thread}/{id}", async (r, ct) =>
        {
            var text = Text(await Read(r, ct));
            if (text is null) return Refuse("Write between 1 and 1000 characters.");
            return One(r, true, (_, comment) =>
            {
                (comment.Text, comment.Edited) = (text, true);
                return WebResult.Json(View(comment, true));
            });
        }, "POST").AllowAnonymous().WithBodyLimit(8192);

        builder.MapApi("/talk/{thread}/{id}/delete", (r, _) => ValueTask.FromResult(One(r, true, (list, comment) =>
        {
            if (list.Any(c => c.ReplyTo == comment.Id))
            {
                (comment.Deleted, comment.Text, comment.X, comment.Y) = (true, "", null, null);
                comment.Reactions.Clear();
            }
            else list.Remove(comment);
            return WebResult.NoContent();
        })), "POST").AllowAnonymous().WithBodyLimit(1024);

        builder.MapApi("/talk/{thread}/{id}/react", async (r, ct) =>
        {
            var body = await Read(r, ct);
            var key = body.TryGetProperty("key", out var k) && k.ValueKind == JsonValueKind.String ? k.GetString()! : "";
            if (!Reactions.Contains(key)) return Refuse("That is not a reaction.");
            var on = body.TryGetProperty("on", out var o) && o.ValueKind == JsonValueKind.True;
            return On(r, true, (_, list) =>
            {
                var comment = list.Find(c => c.Id == r.GetRouteValue("id") && !c.Deleted);
                if (comment is null) return WebResult.Problem(404, "That comment is gone.");
                if (!comment.Reactions.TryGetValue(key, out var who)) comment.Reactions[key] = who = [];
                if (on) who.Add(Me); else who.Remove(Me);
                return WebResult.Json(new { reactions = View(comment, true).Reactions });
            });
        }, "POST").AllowAnonymous().WithBodyLimit(1024);

        // Only for the example: somebody else writes, and the page passes the news to wui.live as a site's realtime would.
        builder.MapApi("/albums/knock", async (r, ct) =>
        {
            var body = await Read(r, ct);
            var of = body.TryGetProperty("of", out var o) && o.ValueKind == JsonValueKind.String ? o.GetString()! : "";
            if (of != "news" && Pictures.All(p => p.Id != of)) return Refuse("Of what?");
            var copy = Of(r, true);
            lock (copy)
            {
                var list = copy.Thread(of);
                if (list.Count >= MaxComments) return WebResult.NoContent();
                string[] lines = ["Oh, I like this one!", "@Anna Berg shall we print it for the shop?", "Who took the boat out that day?", "I remember that evening."];
                var n = list.Count;
                var added = new Comment { Id = copy.NextId(), By = n % 2 == 0 ? "bo" : "ida", Text = lines[n % lines.Length], At = DateTimeOffset.UtcNow };
                list.Add(added);
                // News for several people says nothing about "mine" or "unread": the page works that out from by.id.
                var news = JsonSerializer.Serialize(new { picture = of, comment = View(added, false) }, new JsonSerializerOptions(JsonSerializerDefaults.Web));
                return WebResult.Json(new { name = of == "news" ? "talk.news" : "album.harbour", value = news });
            }
        }, "POST").AllowAnonymous().WithBodyLimit(1024);
    }

    private static WebResult Refuse(string why) => WebResult.Problem(400, why);

    private static async Task<JsonElement> Read(WebRequestContext r, CancellationToken ct)
    {
        try
        {
            var body = await r.ReadJsonAsync<JsonElement>(ct);
            return body.ValueKind == JsonValueKind.Object ? body : JsonDocument.Parse("{}").RootElement;
        }
        catch (JsonException)
        {
            return JsonDocument.Parse("{}").RootElement;
        }
    }

    private static string? Text(JsonElement body) =>
        body.TryGetProperty("text", out var t) && t.ValueKind == JsonValueKind.String && t.GetString()!.Trim() is { Length: > 0 and <= MaxText } text ? text : null;

    private static double? Share(JsonElement point, string name) =>
        point.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Number && v.GetDouble() is >= 0 and <= 1 and var n ? n : null;

    /// <summary>Runs on a thread that exists, one request at a time.</summary>
    private static WebResult On(WebRequestContext r, bool write, Func<Copy, List<Comment>, WebResult> run)
    {
        var thread = r.GetRouteValue("thread") ?? "";
        if (thread != "news" && Pictures.All(p => p.Id != thread)) return WebResult.Problem(404, "There is no such thread.");
        var copy = Of(r, write);
        lock (copy) return run(copy, copy.Thread(thread));
    }

    /// <summary>Only your own comment is changed or removed, whatever the page shows.</summary>
    private static WebResult One(WebRequestContext r, bool write, Func<List<Comment>, Comment, WebResult> run) => On(r, write, (_, list) =>
    {
        var comment = list.Find(c => c.Id == r.GetRouteValue("id") && !c.Deleted);
        if (comment is null) return WebResult.Problem(404, "That comment is gone.");
        return comment.By == Me ? run(list, comment) : WebResult.Problem(403, "That is not your comment.");
    });

    private static Seen View(Comment c, bool forMe) => new(
        c.Id,
        new { id = c.By, name = People[c.By] },
        c.Text, c.At, c.Edited, c.Deleted, c.ReplyTo,
        c.X is { } x && c.Y is { } y ? new { x, y } : null,
        forMe ? c.By == Me : null,
        forMe ? !c.Read && c.By != Me : null,
        People.Values.Where(name => c.Text.Contains("@" + name, StringComparison.Ordinal)).ToArray(),
        c.Reactions.Where(p => p.Value.Count > 0).Select(p => (object)new { key = p.Key, count = p.Value.Count, mine = forMe ? p.Value.Contains(Me) : (bool?)null }).ToArray());

    private sealed record Seen(string Id, object By, string Text, DateTimeOffset At, bool Edited, bool Deleted, string? ReplyTo, object? Point, bool? Mine, bool? Unread, string[] Mentions, object[] Reactions);

    private static Copy Of(WebRequestContext r, bool write)
    {
        var key = r.Session.GetString("albums");
        if (key is not null && Copies.TryGetValue(key, out var copy)) return copy;
        copy = new Copy();
        if (!write) return copy; // reading keeps nothing
        if (key is null) r.Session.SetString("albums", key = Guid.NewGuid().ToString("N"));
        if (Copies.TryAdd(key, copy)) Order.Enqueue(key);
        while (Copies.Count > MaxVisitors && Order.TryDequeue(out var old)) Copies.TryRemove(old, out _);
        return Copies.GetValueOrDefault(key, copy);
    }

    private sealed class Comment
    {
        public string Id = "", By = "", Text = "";
        public DateTimeOffset At;
        public bool Edited, Deleted, Read;
        public string? ReplyTo;
        public double? X, Y;
        public readonly Dictionary<string, HashSet<string>> Reactions = [];
    }

    private sealed class Copy
    {
        private readonly Dictionary<string, List<Comment>> _threads = [];
        private int _next = 100;

        public Copy()
        {
            var now = DateTimeOffset.UtcNow;
            Add("p1", "1", "bo", "The blue boat is back! Is that the one from last summer?", now.AddDays(-2), true, point: (0.79, 0.87)).Reactions["like"] = ["ida", "jens"];
            Add("p1", "2", Me, "Yes, @Jens Ørum painted it over the winter.", now.AddDays(-2).AddHours(1), true, "1");
            Add("p1", "3", "ida", "Who lives in the yellow house? The windows are lovely.", now.AddHours(-3), false, point: (0.31, 0.45)).Reactions["love"] = ["sofie"];
            Add("p1", "4", "jens", "@Anna Berg can we use this one for the poster?", now.AddMinutes(-20), false);
            Add("p2", "5", "sofie", "We came second. Second!", now.AddDays(-1), false).Reactions["party"] = ["bo", Me];
            Add("p3", "6", Me, "Stood here in the cold for an hour. Worth it.", now.AddHours(-9), true);
            Add("p5", "7", "bo", "Did you catch anything?", now.AddDays(-4), true);
            Add("news", "8", "ida", "Good news! Can we bring the dog?", now.AddHours(-5), true).Reactions["smile"] = ["bo"];
            Add("news", "9", "bo", "@Ida Lund the dog is the guest of honour.", now.AddHours(-4), false, "8");
            Add("news", "10", Me, "I will bring the long table.", now.AddHours(-1), true);
        }

        public List<Comment> Thread(string name) => _threads.TryGetValue(name, out var list) ? list : _threads[name] = [];

        public string NextId() => (++_next).ToString(System.Globalization.CultureInfo.InvariantCulture);

        private Comment Add(string thread, string id, string by, string text, DateTimeOffset at, bool read, string? replyTo = null, (double X, double Y)? point = null)
        {
            var comment = new Comment { Id = id, By = by, Text = text, At = at, Read = read, ReplyTo = replyTo, X = point?.X, Y = point?.Y };
            Thread(thread).Add(comment);
            return comment;
        }
    }
}
