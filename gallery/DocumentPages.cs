using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using CL.WebLogic.Results;
using CL.WebLogic.Routing;
using CL.WebLogic.Routing.Services;
using CL.WebLogic.Runtime.Models;

namespace Gallery;

/// <summary>/documents: a PDF, Markdown and a signature, with the server's side of each.</summary>
public static partial class DocumentPages
{
    private const string Handbook = """
        ## Opening the shop

        The key hangs in the **blue cabinet**. Switch the alarm off *before* you turn on the lights.

        - [x] Unlock the door
        - [x] Count the till
        - [ ] Put the sign out

        ## Deliveries

        | Day | Carrier | Parcels |
        |:--|:--|--:|
        | Monday | Havnens Fragt | 12 |
        | Thursday | Own van | 7 |

        1. Check the list against the boxes.
        2. Write damage down at once.
           Take a picture too.
        3. Sign the note.

        > When in doubt, ring Anna. Nobody has ever been sorry for ringing.

        ### The alarm code

        It is not written here. Ask for it, and type it as `* 4 digits #`.

        ```sh
        backup --till --to nas://shop/backup
        ```

        See [the supplier's page](https://example.com/supplier) or write to <mailto:shop@example.com>.
        """;

    public static void Map(WebContributionBuilder builder, Func<WebRequestContext, object> model)
    {
        // The page may frame files of its own site: needed for the viewer.
        builder.MapPage("/documents", (r, _) => ValueTask.FromResult<WebResult>(WebResult.Page("templates/documents", model(r))))
            .AllowAnonymous().WithCsp(c => c.AddFrameSource("'self'"));

        // This PDF may be shown in a frame of this site. Only this answer is opened up, not the whole site.
        builder.MapPage("/documents/price-list.pdf", (r, _) =>
        {
            r.Security.OverrideHeader("X-Frame-Options", "SAMEORIGIN");
            r.Security.OverrideHeader("Content-Security-Policy", "frame-ancestors 'self'");
            return ValueTask.FromResult<WebResult>(WebResult.Bytes(PriceList(), "application/pdf"));
        }).AllowAnonymous();

        // With the usual headers: the card offers Open and Download, and says why.
        builder.MapPage("/documents/terms.pdf", (_, _) => ValueTask.FromResult<WebResult>(
            WebResult.Bytes(Terms(), "application/pdf"))).AllowAnonymous();

        builder.MapPage("/documents/handbook.md", (_, _) => ValueTask.FromResult<WebResult>(
            WebResult.Bytes(Encoding.UTF8.GetBytes(Handbook), "text/markdown; charset=utf-8"))).AllowAnonymous();

        // The binder has already run WebLogic's sanitiser over the HTML: what comes back is safe to show as it is, and
        // once more as text so that one can see what was kept.
        builder.MapPage("/documents/story", async (r, ct) =>
        {
            var sent = await r.Forms.BindAsync<StoryForm>(ct);
            if (!sent.IsValid) return sent.Invalid("Please check the text.", "templates/documents", model(r));
            var story = sent.Model.Story ?? "";
            return FormResult.Success("Saved.", commands: WebCommand.Replace("#story-result",
                $"<div id=\"story-result\" class=\"wui-stack\"><h3>What the server keeps</h3><div>{story}</div><pre><code>{WebUtility.HtmlEncode(story)}</code></pre></div>"));
        }, "POST").AllowAnonymous().WithBodyLimit(32_768);

        builder.MapPage("/documents/sign", async (r, ct) =>
        {
            var form = await r.ReadFormAsync(ct);
            var problem = Check(form["signature"].ToString(), form["signature__kind"].ToString(), form["signature__picture"].ToString());
            return problem is null
                ? WebResult.Bytes(Encoding.UTF8.GetBytes("Signed. Thank you."), "text/plain; charset=utf-8")
                : WebResult.Problem(400, problem);
        }, "POST").AllowAnonymous().WithBodyLimit(400_000);
    }

    /// <summary>What a server has to check before it keeps a signature. Null when it is in order.</summary>
    private static string? Check(string value, string kind, string picture)
    {
        if (value.Length is 0 or > 20_000) return "Sign, or type your name.";
        if (kind == "drawn")
        {
            if (!PathData().IsMatch(value)) return "That is not a drawing.";
        }
        else if (kind is "typed" or "")
        {
            // Without the script there is no kind: the field is a name.
            if (value.Trim().Length is < 2 or > 100 || value.Any(char.IsControl)) return "Type your name.";
        }
        else return "Unknown kind of signature.";
        if (picture.Length == 0) return null;
        const string start = "data:image/png;base64,";
        if (!picture.StartsWith(start, StringComparison.Ordinal) || picture.Length > 300_000) return "That is not a small PNG.";
        var bytes = new byte[picture.Length];
        return Convert.TryFromBase64String(picture[start.Length..], bytes, out var length) && length > 8
            && bytes.AsSpan(0, 8).SequenceEqual(PngStart)
            ? null
            : "That is not a PNG.";
    }

    [GeneratedRegex(@"\A(?:M\d{1,3} \d{1,3}(?: [QL]?\d{1,3} \d{1,3})*)+\z", RegexOptions.NonBacktracking)]
    private static partial Regex PathData();

    private static readonly byte[] PngStart = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];

    // ── Two small PDFs, written here so the gallery needs no files from elsewhere ──
    private static byte[] PriceList() => Pdf("Price list 2027",
    [
        "Rope, hemp, 10 mm ................. 18 kr. per metre",
        "Rope, sisal, 12 mm ................ 14 kr. per metre",
        "Brass lamp, small ................. 449 kr.",
        "Oak table, 180 cm ................. 6,200 kr.",
        "Delivery within the town .......... 75 kr.",
        "",
        "All prices include VAT. Valid from 1 January 2027."
    ]);

    private static byte[] Terms() => Pdf("Terms of sale",
    [
        "1. Goods are ours until they are paid for.",
        "2. Payment is due within 14 days.",
        "3. Unused goods can be returned within 30 days."
    ]);

    private static byte[] Pdf(string title, string[] lines)
    {
        static string Text(string value) => value.Replace("\\", "\\\\").Replace("(", "\\(").Replace(")", "\\)");
        var page = new StringBuilder("0.06 0.42 0.40 rg 0 812 595 30 re f\n0 0 0 rg\n");
        page.Append($"BT /F2 24 Tf 56 760 Td ({Text(title)}) Tj ET\n");
        for (var i = 0; i < lines.Length; i++) page.Append($"BT /F1 12 Tf 56 {720 - i * 22} Td ({Text(lines[i])}) Tj ET\n");
        string[] objects =
        [
            "<< /Type /Catalog /Pages 2 0 R >>",
            "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>",
            $"<< /Length {page.Length} >>\nstream\n{page}endstream",
            "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
            "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"
        ];
        var file = new StringBuilder("%PDF-1.4\n");
        var at = new List<int>();
        for (var i = 0; i < objects.Length; i++)
        {
            at.Add(file.Length);
            file.Append($"{i + 1} 0 obj\n{objects[i]}\nendobj\n");
        }
        var table = file.Length;
        file.Append($"xref\n0 {objects.Length + 1}\n0000000000 65535 f \n");
        foreach (var offset in at) file.Append($"{offset:D10} 00000 n \n");
        file.Append($"trailer\n<< /Size {objects.Length + 1} /Root 1 0 R >>\nstartxref\n{table}\n%%EOF\n");
        return Encoding.Latin1.GetBytes(file.ToString());
    }
}
