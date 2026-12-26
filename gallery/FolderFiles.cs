using System.Globalization;
using System.Text;
using System.Text.Json;
using CL.WebLogic.Results;
using CL.WebLogic.Routing;
using CL.WebLogic.Routing.Services;
using CL.WebLogic.Runtime.Models;

namespace Gallery;

/// <summary>
/// The file browser's server: a tree kept in memory, so no path ever reaches a disk. Every visitor changes a copy of their
/// own, so nothing one visitor uploads is served to another. A real site does the same checks against its own storage, asks
/// who is asking before every one of them, and never lets somebody who is not signed in upload (docs/guide/folders.md).
/// </summary>
public static class FolderFiles
{
    private const int MaxFile = 1_000_000, MaxTotal = 8_000_000, MaxEntries = 300, MaxDepth = 8;

    private sealed class Entry
    {
        public SortedDictionary<string, Entry>? Children;
        public byte[] Data = [];
        public string Type = "";
        public DateTimeOffset Modified = DateTimeOffset.UtcNow;
    }

    private sealed record NameRequest(string? Path, string? Name, string? To);
    private sealed record NamesRequest(string? Path, string[]? Names, string? To);

    // What may be uploaded, and what it is served as. Never SVG or HTML: those can run script on this site.
    private static readonly Dictionary<string, string> Uploadable = new(StringComparer.OrdinalIgnoreCase)
    {
        [".png"] = "image/png", [".jpg"] = "image/jpeg", [".jpeg"] = "image/jpeg", [".gif"] = "image/gif", [".webp"] = "image/webp",
        [".txt"] = "text/plain; charset=utf-8", [".md"] = "text/plain; charset=utf-8", [".csv"] = "text/plain; charset=utf-8", [".pdf"] = "application/pdf"
    };

    private const int MaxVisitors = 50;
    private static readonly object Gate = new();
    private static Entry _seed = Folder(); // never changed: what a visitor sees before changing anything
    private static readonly Dictionary<string, Entry> Copies = new();
    private static readonly Queue<string> Order = new();

    /// <summary>The page names a visitor's copy first: two first uploads at the same moment would otherwise make two.</summary>
    public static void Visit(WebRequestContext r)
    {
        if (r.Session.GetString("folders") is null) r.Session.SetString("folders", Guid.NewGuid().ToString("N"));
    }

    /// <summary>The visitor's tree; asked for under the lock.</summary>
    private static Entry Root(WebRequestContext r, bool write)
    {
        var key = r.Session.GetString("folders");
        if (key is not null && Copies.TryGetValue(key, out var own)) return own;
        if (!write) return _seed;
        if (key is null) r.Session.SetString("folders", key = Guid.NewGuid().ToString("N"));
        while (Copies.Count >= MaxVisitors && Order.TryDequeue(out var old)) Copies.Remove(old);
        Order.Enqueue(key);
        return Copies[key] = Copy(_seed);
    }

    private static Entry Copy(Entry from) => new()
    {
        Data = from.Data, Type = from.Type, Modified = from.Modified,
        Children = from.Children is null ? null : new(from.Children.ToDictionary(c => c.Key, c => Copy(c.Value)), StringComparer.OrdinalIgnoreCase)
    };

    /// <summary>A body that is not JSON is the same as none.</summary>
    private static async Task<T?> Read<T>(WebRequestContext r, CancellationToken ct)
    {
        try { return await r.ReadJsonAsync<T>(ct); }
        catch (JsonException) { return default; }
    }

    public static void Map(WebContributionBuilder builder, string assets)
    {
        _seed = Seed(assets);
        string[] all = ["upload", "folder", "rename", "move", "delete"];
        builder.MapApi("/folders/files", (r, _) => Listing(r, "/folders/raw", "", all)).AllowAnonymous();
        builder.MapApi("/folders/posters", (r, _) => Listing(r, "/folders/raw", "/Marketing", [])).AllowAnonymous();
        builder.MapApi("/folders/raw", (r, _) =>
        {
            lock (Gate)
            {
                var file = Find(Root(r, false), r.GetQuery("path"));
                return ValueTask.FromResult<WebResult>(file is null || file.Children is not null
                    ? WebResult.Problem(404, "There is no such file.")
                    : WebResult.Bytes(file.Data, file.Type));
            }
        }).AllowAnonymous();

        builder.MapApi("/folders/files/folder", async (r, ct) =>
        {
            var ask = await Read<NameRequest>(r, ct);
            if (ask is null) return Refuse("That is not a request.");
            lock (Gate)
            {
                var root = Root(r, true);
                var parent = Find(root, ask?.Path);
                if (parent?.Children is null) return Gone();
                if (!Good(ask!.Name) || Depth(ask.Path) >= MaxDepth) return Refuse("That name cannot be used.");
                if (Count(root) >= MaxEntries) return Refuse("The gallery is full. Delete something first.");
                if (parent.Children.ContainsKey(ask.Name!)) return Refuse("That name is already in use.");
                parent.Children[ask.Name!] = Folder();
                return WebResult.NoContent();
            }
        }, "POST").AllowAnonymous().WithBodyLimit(4096);

        builder.MapApi("/folders/files/rename", async (r, ct) =>
        {
            var ask = await Read<NameRequest>(r, ct);
            if (ask is null) return Refuse("That is not a request.");
            lock (Gate)
            {
                var root = Root(r, true);
                var parent = Find(root, ask?.Path);
                if (parent?.Children is null || ask!.Name is null || !parent.Children.TryGetValue(ask.Name, out var item)) return Gone();
                if (!Good(ask.To)) return Refuse("That name cannot be used.");
                // The new name must not turn an upload into something it is not.
                if (item.Children is null && !Path.GetExtension(ask.To!).Equals(Path.GetExtension(ask.Name), StringComparison.OrdinalIgnoreCase)) return Refuse("Keep the ending of the name.");
                if (parent.Children.ContainsKey(ask.To!) && !ask.To!.Equals(ask.Name, StringComparison.OrdinalIgnoreCase)) return Refuse("That name is already in use.");
                parent.Children.Remove(ask.Name);
                parent.Children[ask.To!] = item;
                return WebResult.NoContent();
            }
        }, "POST").AllowAnonymous().WithBodyLimit(4096);

        builder.MapApi("/folders/files/move", async (r, ct) =>
        {
            var ask = await Read<NamesRequest>(r, ct);
            if (ask is null) return Refuse("That is not a request.");
            lock (Gate)
            {
                var root = Root(r, true);
                var from = Find(root, ask?.Path);
                var to = Find(root, ask?.To);
                if (from?.Children is null || to?.Children is null || ask!.Names is not { Length: > 0 and <= 100 }) return Gone();
                // Everything is checked before anything moves.
                foreach (var name in ask.Names)
                {
                    if (!from.Children.TryGetValue(name, out var item)) return Gone();
                    if (item == to || Contains(item, to) || from == to) return Refuse("It cannot be moved there.");
                    if (to.Children.ContainsKey(name)) return Refuse($"'{name}' is already there.");
                }
                foreach (var name in ask.Names.Distinct(StringComparer.OrdinalIgnoreCase))
                {
                    to.Children[name] = from.Children[name];
                    from.Children.Remove(name);
                }
                return WebResult.NoContent();
            }
        }, "POST").AllowAnonymous().WithBodyLimit(32_768);

        builder.MapApi("/folders/files/delete", async (r, ct) =>
        {
            var ask = await Read<NamesRequest>(r, ct);
            if (ask is null) return Refuse("That is not a request.");
            lock (Gate)
            {
                var root = Root(r, true);
                var from = Find(root, ask?.Path);
                if (from?.Children is null || ask!.Names is not { Length: > 0 and <= 100 }) return Gone();
                foreach (var name in ask.Names) from.Children.Remove(name);
                return WebResult.NoContent();
            }
        }, "POST").AllowAnonymous().WithBodyLimit(32_768);

        builder.MapApi("/folders/files/upload", async (r, ct) =>
        {
            var file = (await r.ReadFormAsync(ct)).Files.GetFile("file");
            if (file is not { Length: > 0 and <= MaxFile }) return Refuse("A file of at most 1 MB.");
            var name = Path.GetFileName(file.FileName);
            if (!Good(name) || !Uploadable.TryGetValue(Path.GetExtension(name), out var type)) return Refuse("This type of file is not allowed.");
            using var copy = new MemoryStream();
            await file.CopyToAsync(copy, ct);
            var bytes = copy.ToArray();
            if (!Matches(type, bytes)) return Refuse("The content does not match the name.");
            lock (Gate)
            {
                var root = Root(r, true);
                var folder = Find(root, r.GetQuery("path"));
                if (folder?.Children is null) return Gone();
                if (Count(root) >= MaxEntries || Size(root) + bytes.Length > MaxTotal) return Refuse("The gallery is full. Delete something first.");
                var free = name;
                for (var n = 2; folder.Children.ContainsKey(free); n++) free = $"{Path.GetFileNameWithoutExtension(name)} ({n}){Path.GetExtension(name)}";
                folder.Children[free] = new Entry { Data = bytes, Type = type };
                return WebResult.Json(new { name = free });
            }
        }, "POST").AllowAnonymous().WithBodyLimit(MaxFile + 20_000);
    }

    private static ValueTask<WebResult> Listing(WebRequestContext request, string raw, string below, string[] can)
    {
        lock (Gate)
        {
            var path = Tidy(request.GetQuery("path"));
            var folder = path is null ? null : Find(Root(request, false), below + path);
            if (folder?.Children is null) return ValueTask.FromResult<WebResult>(Gone());
            var folders = folder.Children.Where(c => c.Value.Children is not null)
                .Select(c => new { name = c.Key, folders = c.Value.Children!.Values.Count(v => v.Children is not null), modified = c.Value.Modified }).ToArray();
            var files = folder.Children.Where(c => c.Value.Children is null).Select(c =>
            {
                var full = $"{(below + path).TrimEnd('/')}/{c.Key}";
                var url = $"{raw}?path={Uri.EscapeDataString(full)}&v={c.Value.Modified.ToUnixTimeMilliseconds()}";
                return new { name = c.Key, size = c.Value.Data.Length, modified = c.Value.Modified, url, thumb = c.Value.Type.StartsWith("image/", StringComparison.Ordinal) ? url : null };
            }).ToArray();
            return ValueTask.FromResult<WebResult>(WebResult.Json(new { path, can, folders, files }));
        }
    }

    private static WebResult Gone() => WebResult.Problem(404, "It is not there any more.");
    private static WebResult Refuse(string why) => WebResult.Problem(400, why);

    /// <summary>One part of a path: no separators, no "." or "..", no control characters.</summary>
    private static bool Good(string? name) =>
        !string.IsNullOrWhiteSpace(name) && name.Length <= 120 && name is not ("." or "..") && name == name.Trim()
        && !name.Any(c => c is '/' or '\\' || char.IsControl(c));

    private static string? Tidy(string? path)
    {
        var parts = (path ?? "").Split('/', StringSplitOptions.RemoveEmptyEntries);
        return parts.All(Good) ? "/" + string.Join('/', parts) : null;
    }

    private static Entry? Find(Entry root, string? path)
    {
        if (Tidy(path) is not { } tidy) return null;
        var at = root;
        foreach (var part in tidy.Split('/', StringSplitOptions.RemoveEmptyEntries))
            if (at.Children is null || !at.Children.TryGetValue(part, out at!)) return null;
        return at;
    }

    private static int Depth(string? path) => (path ?? "").Split('/', StringSplitOptions.RemoveEmptyEntries).Length;
    private static bool Contains(Entry folder, Entry other) => folder.Children?.Values.Any(c => c == other || Contains(c, other)) == true;
    private static int Count(Entry entry) => entry.Children?.Values.Sum(c => 1 + Count(c)) ?? 0;
    private static long Size(Entry entry) => entry.Data.Length + (entry.Children?.Values.Sum(Size) ?? 0);

    private static bool Matches(string type, byte[] data) => type switch
    {
        "image/png" => data.AsSpan().StartsWith(new byte[] { 0x89, 0x50, 0x4E, 0x47 }),
        "image/jpeg" => data.AsSpan().StartsWith(new byte[] { 0xFF, 0xD8, 0xFF }),
        "image/gif" => data.AsSpan().StartsWith("GIF8"u8),
        "image/webp" => data.Length > 12 && data.AsSpan(8, 4).SequenceEqual("WEBP"u8),
        "application/pdf" => data.AsSpan().StartsWith("%PDF-"u8),
        _ => !data.Contains((byte)0)
    };

    // ── Made-up content: every picture is drawn here ──
    private static Entry Folder() => new() { Children = new(StringComparer.OrdinalIgnoreCase) };

    private static Entry Seed(string assets)
    {
        var root = Folder();
        var now = DateTimeOffset.UtcNow;

        void Add(string path, byte[] data, string type, int daysAgo)
        {
            var parts = path.Split('/');
            var at = root;
            foreach (var part in parts[..^1])
            {
                if (!at.Children!.TryGetValue(part, out var next)) at.Children[part] = next = Folder();
                if (next.Modified > now.AddDays(-daysAgo) || next.Children!.Count == 0) next.Modified = now.AddDays(-daysAgo);
                at = next;
            }
            at.Children![parts[^1]] = new Entry { Data = data, Type = type, Modified = now.AddDays(-daysAgo).AddMinutes(-parts[^1].Length * 7) };
        }
        void Picture(string path, string svg, int daysAgo) => Add(path, Encoding.UTF8.GetBytes(svg), "image/svg+xml", daysAgo);
        void Words(string path, string text, int daysAgo) => Add(path, Encoding.UTF8.GetBytes(text.ReplaceLineEndings("\n")), "text/plain; charset=utf-8", daysAgo);

        static string Art(string sky, string ground, string shapes, int width = 640, int height = 480) =>
            $"<svg xmlns='http://www.w3.org/2000/svg' width='{width}' height='{height}' viewBox='0 0 640 480' preserveAspectRatio='xMidYMid slice'>"
            + $"<rect width='640' height='480' fill='{sky}'/><rect y='340' width='640' height='140' fill='{ground}'/>{shapes}</svg>";

        const string lamp = "<ellipse cx='320' cy='398' rx='150' ry='18' fill='#000' opacity='.14'/><path d='M262 392h116l-18-34h-80z' fill='#2d4a55'/><path d='M272 358h96l-14-170h-68z' fill='#c9543a'/><path d='M280 262h80l3 36h-86z' fill='#f4ead8'/><rect x='276' y='140' width='88' height='50' rx='6' fill='#ffd873'/><path d='M262 142h116l-22-40h-72z' fill='#2d4a55'/><path d='M364 165l190-55v110z' fill='#ffd873' opacity='.35'/><path d='M276 165L86 110v110z' fill='#ffd873' opacity='.35'/>";
        const string table = "<ellipse cx='320' cy='400' rx='230' ry='20' fill='#000' opacity='.14'/><rect x='110' y='246' width='420' height='34' rx='8' fill='#b97f4a'/><rect x='110' y='246' width='420' height='10' rx='5' fill='#d29b63'/><path d='M140 280h30l-14 122h-22zM470 280h30l8 122h-22z' fill='#8c5a32'/><circle cx='250' cy='222' r='26' fill='#f4ead8'/><rect x='224' y='218' width='52' height='28' rx='12' fill='#f4ead8'/><rect x='360' y='170' width='40' height='76' rx='14' fill='#4d7d74'/><path d='M380 172c-30-40-18-70 2-84 2 30 30 36 6 84z' fill='#5f9a63'/>";
        const string rope = "<ellipse cx='320' cy='392' rx='190' ry='20' fill='#000' opacity='.14'/><g fill='none' stroke='#c79a5b' stroke-width='30'><ellipse cx='320' cy='350' rx='165' ry='44'/><ellipse cx='320' cy='320' rx='150' ry='40'/><ellipse cx='320' cy='292' rx='132' ry='35'/><path d='M452 292c70-20 80-120 10-150'/></g><g fill='none' stroke='#8d6a3c' stroke-width='3' stroke-dasharray='4 14'><ellipse cx='320' cy='350' rx='165' ry='44'/><ellipse cx='320' cy='320' rx='150' ry='40'/><ellipse cx='320' cy='292' rx='132' ry='35'/></g>";
        const string bowls = "<ellipse cx='330' cy='396' rx='220' ry='20' fill='#000' opacity='.13'/><path d='M120 290h200c0 62-44 100-100 100s-100-38-100-100z' fill='#3f6d8c'/><ellipse cx='220' cy='290' rx='100' ry='18' fill='#6f9ab4'/><path d='M330 250h200c0 90-40 140-100 140s-100-50-100-140z' fill='#e8dcc4'/><ellipse cx='430' cy='250' rx='100' ry='20' fill='#cbb995'/><path d='M350 300h160' stroke='#c9543a' stroke-width='10'/>";
        const string boat = "<circle cx='500' cy='110' r='52' fill='#ffd873'/><path d='M0 330q80-24 160 0t160 0t160 0t160 0v150H0z' fill='#2f6f86'/><path d='M180 312h270l-44 52H222z' fill='#c9543a'/><path d='M306 80v232H190z' fill='#f4ead8'/><path d='M318 120l110 192H318z' fill='#fff'/><path d='M306 64h8v250h-8z' fill='#2d4a55'/>";
        const string front = "<rect x='90' y='120' width='460' height='270' fill='#e8dcc4'/><path d='M70 130l60-70h380l60 70z' fill='#2d4a55'/><path d='M110 160h420v46q-35 26-70 0q-35 26-70 0q-35 26-70 0q-35 26-70 0q-35 26-70 0q-35 26-70 0z' fill='#c9543a'/><rect x='130' y='240' width='160' height='110' fill='#9fc7cf'/><rect x='350' y='240' width='70' height='150' fill='#4d7d74'/><rect x='446' y='240' width='74' height='110' fill='#9fc7cf'/><circle cx='406' cy='318' r='5' fill='#ffd873'/><path d='M150 350v-50l30-20 30 20v50zM230 350a26 36 0 0152 0z' fill='#2d4a55' opacity='.75'/>";

        Picture("Pictures/Products/Harbour lamp.svg", Art("#cfe3e6", "#b6c9c4", lamp), 3);
        Picture("Pictures/Products/Oak table.svg", Art("#f0e3d2", "#d9c3a5", table), 5);
        Picture("Pictures/Products/Hemp rope, 20 m.svg", Art("#dfe6dc", "#c3cfbd", rope), 12);
        Picture("Pictures/Products/Stoneware bowls.svg", Art("#f3ddd2", "#e0bfae", bowls), 20);
        Picture("Pictures/The shop/Shop front.svg", Art("#bfdcea", "#a8a296", front), 41);
        Picture("Pictures/The shop/Out on the fjord.svg", Art("#f6d9b8", "#2f6f86", boat), 64);
        Picture("Pictures/Window display.svg", Art("#e3dcef", "#c9bfdd", "<g transform='translate(-110 40) scale(.9)'>" + lamp + "</g><g transform='translate(230 60) scale(.8)'>" + bowls + "</g>"), 2);
        Picture("Marketing/Autumn poster.svg", Art("#1f4753", "#16343d", "<g transform='translate(0 20)'>" + lamp + "</g><text x='320' y='72' fill='#f4ead8' font-family='Georgia,serif' font-size='52' text-anchor='middle'>Harbour evenings</text><text x='320' y='452' fill='#ffd873' font-family='system-ui' font-size='24' text-anchor='middle'>Lamps and rope, all October</text>"), 9);
        Picture("Marketing/Summer poster.svg", Art("#ffe3a8", "#2f6f86", boat + "<text x='60' y='70' fill='#2d4a55' font-family='Georgia,serif' font-size='52'>Sail days</text>"), 160);
        Words("Marketing/Newsletter draft.md", "# Harbour, October\n\nThe evenings are longer, so the lamps are back in the window.\n\n- Harbour lamp, 649 kr.\n- Hemp rope by the metre\n- Stoneware from the potter on Kirkegade\n\nSee you on the quay.\n", 6);
        Words("Documents/Opening hours.txt", "Monday to Friday   10 – 18\nSaturday           10 – 15\nSunday             closed\n\nIn December the shop is open late on Thursdays.\n", 30);
        Words("Documents/Price list.csv", "Item;Price\nHarbour lamp;649\nOak table;3200\nHemp rope 20 m;189\nStoneware bowl;145\nSignal flag;89\n", 1);
        Words("Documents/Suppliers/Potter on Kirkegade.txt", "Orders before the 10th arrive the same month.\nAsk for Mette.\n", 75);
        Add("Documents/Invoices/Invoice 1048.pdf", Pdf("Harbour - invoice 1048 - 12,400 kr."), "application/pdf", 4);
        Add("Documents/Invoices/Invoice 1047.pdf", Pdf("Harbour - invoice 1047 - 3,200 kr."), "application/pdf", 11);
        Add("Sounds/Door chime.wav", Chime(), "audio/wav", 90);
        var video = Path.Combine(assets, "harbour-tide.webm");
        if (File.Exists(video)) Add("Videos/Tide at the quay.webm", File.ReadAllBytes(video), "video/webm", 15);
        Words("Read me.txt", "These files live in memory. Change them as you like: a restart brings them back.\n", 100);
        Add("Stock count.xlsx", new byte[18_400], "application/octet-stream", 8);
        root.Children!["New deliveries"] = Folder();
        return root;
    }

    /// <summary>One page with one line.</summary>
    private static byte[] Pdf(string line)
    {
        var content = $"BT /F1 20 Tf 60 760 Td ({line}) Tj ET";
        string[] objects =
        [
            "<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>",
            "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
            $"<</Length {content.Length}>>stream\n{content}\nendstream", "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"
        ];
        var pdf = new StringBuilder("%PDF-1.4\n");
        var at = new List<int>();
        for (var i = 0; i < objects.Length; i++)
        {
            at.Add(pdf.Length);
            pdf.Append(CultureInfo.InvariantCulture, $"{i + 1} 0 obj{objects[i]}endobj\n");
        }
        var table = pdf.Length;
        pdf.Append(CultureInfo.InvariantCulture, $"xref\n0 {objects.Length + 1}\n0000000000 65535 f \n");
        foreach (var offset in at) pdf.Append(CultureInfo.InvariantCulture, $"{offset:D10} 00000 n \n");
        pdf.Append(CultureInfo.InvariantCulture, $"trailer<</Size {objects.Length + 1}/Root 1 0 R>>\nstartxref\n{table}\n%%EOF");
        return Encoding.ASCII.GetBytes(pdf.ToString());
    }

    /// <summary>Two soft notes, as a WAV.</summary>
    private static byte[] Chime()
    {
        const int rate = 8000;
        var samples = new short[rate * 3 / 2];
        for (var i = 0; i < samples.Length; i++)
        {
            var t = (double)i / rate;
            var (pitch, since) = t < 0.45 ? (784.0, t) : (622.0, t - 0.45);
            samples[i] = (short)(Math.Sin(2 * Math.PI * pitch * t) * Math.Exp(-3.5 * since) * Math.Min(1, since * 80) * 9000);
        }
        using var stream = new MemoryStream();
        using (var w = new BinaryWriter(stream, Encoding.ASCII, true))
        {
            w.Write("RIFF"u8); w.Write(36 + samples.Length * 2); w.Write("WAVEfmt "u8); w.Write(16); w.Write((short)1); w.Write((short)1);
            w.Write(rate); w.Write(rate * 2); w.Write((short)2); w.Write((short)16); w.Write("data"u8); w.Write(samples.Length * 2);
            foreach (var sample in samples) w.Write(sample);
        }
        return stream.ToArray();
    }
}
