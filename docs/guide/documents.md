# Documents and signature

A PDF file, Markdown text, rich text and a signature. The gallery shows all four on `/documents`
(`gallery/themes/gallery/templates/documents.html`, `gallery/DocumentPages.cs`).

## PDF

```html
<a data-wui="pdf" href="/files/price-list.pdf">Price list 2027</a>
```

Without the script this is the link. With it, it is a card with the name, the size, **Open** and **Download**, and under it the
browser's own viewer where that works.

| Attribute | Does |
|---|---|
| `data-height="30"` | The viewer's height in rem (32 rem or 70% of the window when not given). |
| `data-view="card"` | Never shows the viewer. |
| `data-file="prices.pdf"` | The name the download gets. |

Event `wui:pdf` on the link: `{ shown, why }`. `why` is `''` (shown), `card`, `browser`, `headers`, `type`, `missing` or
`elsewhere` (another site: only **Open**).

Keyboard: the link and the two buttons are reached with Tab. Inside the viewer the keys are the browser's own.

### What a site must set to show the viewer

WebLogic's default headers do **not** allow it: `frame-src 'none'`, `object-src 'none'`, `frame-ancestors 'none'` and
`X-Frame-Options: DENY`. Two things have to be opened, and only those:

```csharp
// 1. The page with the link may frame files of its own site.
builder.MapPage("/documents", (_, _) => ValueTask.FromResult<WebResult>(WebResult.Page("templates/documents")))
    .AllowAnonymous().WithCsp(c => c.AddFrameSource("'self'"));

// 2. This PDF may be framed by this site.
builder.MapPage("/documents/price-list.pdf", (request, _) =>
{
    request.Security.OverrideHeader("X-Frame-Options", "SAMEORIGIN");
    request.Security.OverrideHeader("Content-Security-Policy", "frame-ancestors 'self'");
    return ValueTask.FromResult<WebResult>(WebResult.Bytes(File.ReadAllBytes(path), "application/pdf"));
}).AllowAnonymous();
```

For a whole site instead, set `headers.frameSources` and `headers.frameAncestors` to `["'self'"]` in `config.weblogic.json`.
That lets every page of the site be framed by the site itself, so prefer the two lines above.

The kit looks before it frames: it asks for the file, reads its headers, and only then makes the frame. If the page's own
policy refuses the frame (for example after WebLogic's page change without reload, which keeps the first page's policy), the
frame is taken away again and the card says so; the browser also writes that refusal in its console. Give pages with a viewer
their own `data-wl-layout`, or link to them with a full load, to avoid that.

Not everywhere has a viewer. Most phone browsers report none, and Apple's phones and tablets draw only the first page inside a
page, so both get the card with a sentence that says why.

**Server side.** The card's check asks for the file once more than the visitor does; count downloads with that in mind. Check the
visitor's right to the file in the PDF's own route. Serve only real PDFs as `application/pdf`, and do not open framing for
files that visitors have uploaded unless you have decided to.

## Markdown

Show a text:

```html
<pre data-wui="markdown">## Opening hours

Monday to Friday **9–17**.</pre>
```

A file of this site, with a table of contents:

```html
<div data-wui="markdown" data-src="/handbook.md" data-toc><a href="/handbook.md">Read the handbook</a></div>
```

An editor:

```html
<textarea class="wui-input" data-wui="markdown" name="description" rows="14" aria-label="Description"></textarea>
```

Without the script the text is readable as written, and the editor is a textarea that posts the same Markdown.

| Attribute | Does |
|---|---|
| `data-toc`, `data-toc="2"` | A table of contents, of so many levels of headings (3). Beside the text where there is room, folded above it where not. |
| `data-top="2"` | `#` becomes an `<h2>`. Use it where the page already has its `<h1>`. |
| `data-src="/file.md"` | Fetches the text; this site only. |
| `data-images="any"` | Also loads pictures from other sites. The site's `img-src` must allow them (`headers.imageSources`); otherwise a picture from elsewhere is a link. |
| `data-view="write"`, `"preview"`, `"both"` | How the editor starts (`both`; on a narrow screen that shows the text). |

Read: headings, paragraphs, line breaks, lists (nested, numbered, task boxes), tables with alignment, code (inline and fenced),
quotes, rules, links, images, bold, italic and struck text. **Not** read: HTML (shown as text), footnotes, reference links and
underlined headings. Links go to `http`, `https`, `mailto` and `tel` only. After 200,000 characters the rest is shown unread.
A table may have 50 columns, and all tables of one text 5,000 cells together; what is over that is shown as text.

Events: `wui:markdown` `{ headings: [{ level, text, id }] }` after each drawing. The textarea fires `input` and `change` as
usual. After your code has set the text, call `wui.refresh()`.

Keyboard in the editor: Ctrl+B bold, Ctrl+I italic, Ctrl+K link; Enter goes on with a list or a quote, and on an empty item
ends it; Tab leaves the field as always. In the toolbar the arrow keys move and Tab leaves.

**Server side.** The field holds Markdown, which is text from a visitor. Limit its length. Store it as text and put it back
HTML-encoded, as WebLogic's `{model:…}` does, never with a raw tag: `<pre data-wui="markdown">{model:Description}</pre>`. What
the browser shows safely is not thereby safe for anything else: if the server turns it into HTML itself, or mails it, it has to
do its own escaping.

## Rich text

An editor for HTML, on a textarea:

```html
<textarea class="wui-input" data-wui="richtext" name="body" aria-label="Description">&lt;p&gt;Hello&lt;/p&gt;</textarea>
```

A WebLogic form needs nothing: a property with `[DataType(DataType.Html)]` is written as a textarea with
`data-wl-richtext`, and every such textarea gets the editor.

```csharp
[Required, DataType(DataType.Html), StringLength(4000)]
public string? Story { get; set; }
```

`data-wui="none"` on the textarea (or another `data-wui`) leaves it as it is. Without the script it is a textarea with HTML
in it, and posts the same.

The toolbar has the text style (paragraph, three headings, quote, code block), bold, italic, underline, struck through,
inline code, highlight, subscript, superscript, bulleted and numbered lists, indent and outdent, link and remove link,
horizontal line, clear formatting, undo, redo and the HTML source. There is no alignment, colour or font: WebLogic removes
`style`. Pictures, tables, `details` and the like that are already in a text are kept and their words can be changed; the
editor does not insert them.

**The value.** The textarea stays where it is, out of sight, and holds the HTML. It is written only after somebody has
edited: a text that is only looked at is posted exactly as it came. It fires `input` on each change and `change` when the
focus leaves the editor. An empty text is `""`, so `required` works. `minlength` and `maxlength` are counted on the HTML, as
the server counts them, and reported as the field's validity message. The field follows `disabled`, `readonly`,
`aria-invalid`, the class `is-invalid`, `aria-describedby`, a form reset and `wui.refresh()`. Its `dir` and `lang` are
also those of the editor, so `dir="auto"` follows what is written.

**What is dropped.** The editor knows what WebLogic's sanitiser keeps by default: paragraphs, headings, quotes, code,
lists, tables, links, pictures, `details` and simple inline elements, with `title`, `lang`, `dir` and the few attributes of
links, pictures, cells and lists; addresses with `http`, `https`, `mailto`, `tel` or none; classes only as `language-…`.
A text with anything else (another class, `style`, `id`, a frame, an entity it does not know) opens as HTML source with a
note that says what would go, and is only shown visually when asked twice. If your site allows more in
`WebHtmlSanitizerOptions`, such texts are therefore edited as source. `rel` on links is not counted: the server writes its
own. The editor writes none.

**Paste and drop** bring the words and their meaning only: no classes, styles, ids, event attributes or `data:` and `file:`
pictures. Bold and italic said by a style (word processors do that) become `<strong>` and `<em>`. `Ctrl+Shift+V` pastes
plain text. List items, table rows and cells copied without their list or table get one around them. Files are ignored, and after 200,000 characters the rest is left out, with a note. Text cannot be dragged about
inside the editor; cut and paste it.

Keyboard: `Ctrl`/`Cmd` with `B`, `I`, `U`, `K` (link), `Z`, `Y` and `Shift+Z`; `Ctrl+Shift+7` numbered and `Ctrl+Shift+8`
bulleted list; `Enter` new paragraph or item (an empty item leaves the list, an empty last line leaves a code block),
`Shift+Enter` new line; `Tab` and `Shift+Tab` indent and outdent in a list where that is possible, otherwise they leave as
everywhere, and `Escape` then `Tab` always leaves. In a list where `Tab` would indent, that `Escape` stays in the editor,
so a dialog around it is not closed; a second one closes it. `Alt+F10` goes to the toolbar, arrows move in it, `Escape` comes back.

A link's address may be typed short: `example.com` becomes `https://example.com`, an e-mail address `mailto:…`. Other
schemes are refused.

**Server side.** The editor is a convenience, not a guard: anybody can post anything. WebLogic's form binder runs
`IWebHtmlSanitizer` over every posted rich text value; if you read the field yourself, do that yourself.

```csharp
builder.MapPage("/story", async (request, ct) =>
{
    var sent = await request.Forms.BindAsync<StoryForm>(ct); // the HTML is sanitised here
    return sent.IsValid ? FormResult.Success("Saved") : sent.Invalid("Please check the text.", "templates/story");
}, "POST");
```

## Signature

```html
<input class="wui-input" data-wui="signature" name="signature" aria-label="Your signature" required maxlength="20000">
```

Without the script this is a field for the name. With it there is a pad for mouse, finger and pen, with **Undo** and **Clear**,
and **Type name** for those who cannot or will not draw.

Posted:

| Field | Value |
|---|---|
| `signature` | SVG path data in a box of 600 × 240 (`M12 80 Q…L…`), or the typed name. |
| `signature__kind` | `drawn`, `typed` or empty. Missing without the script. |
| `signature__picture` | `data:image/png;base64,…`, 600 × 240, black on white. `data-picture="none"` leaves it out. |

`data-mode="type"` starts with typing. `maxlength` is the longest the drawing may get (20,000); a very long one is made
coarser. Lines are of one width: pen pressure is not recorded.

Show a stored drawing again with `<svg viewBox="0 0 600 240"><path d="…"/></svg>` (`fill: none; stroke: currentColor;
stroke-width: 3.5; stroke-linecap: round`), or prefill the field's value.

Event `wui:signature` `{ kind, value }`; the field fires `input` and `change`.

Keyboard: Tab reaches **Draw**, **Type name**, **Undo**, **Clear** and the pad. On the pad Enter or Space goes to typing;
Delete, Backspace or Ctrl+Z takes back the last line. Undo also brings back what Clear took.

**Server side.** Everything comes from the visitor's browser. The form needs `{csrf}`. Check all of it:

```csharp
builder.MapPage("/sign", async (request, ct) =>
{
    var form = await request.ReadFormAsync(ct);
    string value = form["signature"].ToString(), kind = form["signature__kind"].ToString(), picture = form["signature__picture"].ToString();
    var drawn = kind == "drawn";
    if (value.Length is 0 or > 20_000
        || drawn && !Regex.IsMatch(value, @"\A(?:M\d{1,3} \d{1,3}(?: [QL]?\d{1,3} \d{1,3})*)+\z", RegexOptions.NonBacktracking)
        || !drawn && (value.Trim().Length is < 2 or > 100 || value.Any(char.IsControl)))
        return WebResult.Problem(400, "Sign, or type your name.");
    if (picture.Length > 0 && (picture.Length > 300_000 || !picture.StartsWith("data:image/png;base64,", StringComparison.Ordinal)))
        return WebResult.Problem(400, "That is not a small PNG.");
    // Also: decode the picture and check that it is a PNG; keep who, when and what was signed beside it.
    return WebResult.Json(new { message = "Signed" });
}, "POST").WithBodyLimit(400_000);
```

The picture is not proof that it shows the path, and neither proves who made it. Tie the signature to a signed-in person and to
the exact text that was signed. A drawn or typed signature of this kind is not a qualified electronic signature; if the law asks
for one, use a service that gives one.
