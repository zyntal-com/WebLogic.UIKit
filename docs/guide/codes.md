# QR and barcodes

Three elements: one draws a QR code, one draws a bar code, and one reads either into a text field. The kit draws the codes
itself; nothing is fetched and nothing leaves the browser. The gallery page **QR and barcodes** shows them.

## QR code

```html
<a data-wui="qr" href="https://example.com/menu">Our menu</a>
<p data-wui="qr" data-level="Q" data-text="WIFI:T:WPA;S:Shop guest;P:fair winds;;">Shop guest, password “fair winds”</p>
<input class="wui-input" data-wui="qr" value="https://example.com" aria-label="Address for the code">
<a data-wui="qr" data-download="ticket" data-size="240" href="/ticket/1048">Ticket 1048</a>
```

The code holds `data-text`; without it a field's value, a link's address (made complete, so `/menu` becomes
`https://your.site/menu`) or else the element's text. The element stays under the code as its caption. A code on a field
follows what is typed; with `data-wui-live` it follows a live value.

| Attribute | Does | Default |
|---|---|---|
| `data-text` | What the code says | see above |
| `data-size` | Width in pixels (64 to 1024); it shrinks in a narrow place | 176 |
| `data-level` | Error correction `L`, `M`, `Q` or `H`: about 7, 15, 25 and 30 % may be damaged | `M` |
| `data-quiet` | Light edge in modules (1 to 16). Readers expect 4; less may not scan | 4 |
| `data-download="name"` | Buttons that save it as `name.svg` or `name.png`, black on white | none |

It holds up to 2953 bytes at level `L` (1273 at `H`); letters such as `æ` take two or more. The text is written as UTF-8
without an ECI mark, which today's readers understand; a very old one may show accented letters wrongly. Addresses that
begin with `javascript:`, `data:`, `vbscript:`, `file:` or `blob:` are refused: whoever scans cannot see where they lead.

The code is always dark on light, in the theme's own light colours, also when the page is dark, and is never mirrored in
right-to-left pages.

**A code is not a secret.** Anyone who sees it can read it. Put a one-time token in a ticket, not the person's details, and
let the server decide whether the token is still good.

## Bar code

```html
<span data-wui="barcode">HB-004711</span>
<span data-wui="barcode" data-type="ean13">570123456789</span>
<span data-wui="barcode" data-type="ean13" data-download="rope">5701234567899</span>
```

| Attribute | Does | Default |
|---|---|---|
| `data-type` | `code128` or `ean13` | `code128` |
| `data-text` | The value, when it is not the element's text or a field's value | |
| `data-size` | Width of the narrowest bar in pixels (1 to 8) | 2 |
| `data-height` | Height of the bars, counted in narrow bars (12 to 200) | 44 |
| `data-label="false"` | No number under the bars | shown |
| `data-download="name"` | Buttons for SVG and PNG | none |

- **Code 128** takes up to 80 printable ASCII characters. Runs of digits are packed two to a symbol.
- **EAN-13** takes 12 digits and adds the check digit, or 13 digits whose check digit is right. A wrong one is shown as an
  error, never quietly corrected. Spaces and hyphens are ignored. The kit does not give out numbers: real EAN numbers come
  from GS1.

A long bar code in a narrow place is shrunk, and thin bars are hard to scan from a screen with few pixels. Give a long
value a wide place. For print, save the SVG.

## Scanner

```html
<label class="wui-label" for="code">Product code</label>
<input class="wui-input" id="code" name="code" data-wui="scanner" data-formats="ean_13 code_128 qr_code" autocomplete="off">
```

The field is always there to type in. Where the browser can read codes, the script adds a camera button and a picture
button. What is read goes into the field, as if typed.

| Attribute | Does |
|---|---|
| `data-formats` | Kinds to look for, by the browser's names: `qr_code`, `ean_13`, `ean_8`, `code_128`, … Without it, all it knows |
| `data-continuous` | The camera stays on after a find; the same code counts again after three seconds out of sight |
| `data-picture="/address"` | Where the browser cannot read codes, a chosen picture is sent here (this site only) |

Use a text field (`inputmode="numeric"` for a number pad), not `type="number"`: a code may hold letters.

### Which browsers can read

Reading uses the browser's own `BarcodeDetector`. Expect it in Chrome on Android, macOS and ChromeOS, and **not** on
Windows or Linux, in Firefox or in Safari (we checked Chrome on Windows only; the rest is from the browsers' own notes). The script asks the browser, and where
the answer is no, the field says “This browser cannot read codes itself” and stays a text field. Do not build something
that only works by scanning.

### The camera needs the header

WebLogic sends `Permissions-Policy: camera=()` by default, which switches the camera off. The field then says that the page
does not allow it, and still offers a picture. The camera also needs `https` (or `localhost`). Nothing else has to change:
the default Content-Security-Policy allows the camera's preview.

For the whole site, in `config.weblogic.json`:

```json
{
  "security": {
    "headers": { "permissionsPolicy": "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" }
  }
}
```

Or for one page only, in its route:

```csharp
builder.MapPage("/stock", (request, _) =>
{
    request.Security.OverrideHeader("Permissions-Policy", "camera=(self), microphone=(), geolocation=(), payment=(), usb=()");
    return ValueTask.FromResult<WebResult>(WebResult.Page("templates/stock"));
}).AllowAnonymous();
```

With the header on one page only, links to that page must load it anew, because the browser keeps the header of the page
it first loaded:

```html
<a href="/stock" data-wl-nav="off">Stock count</a>
```

### When the camera is on

Only after a press on the camera button. It is released at once when a code is found (unless `data-continuous`), when
**Stop the camera** or Escape is pressed, when the field is hidden (a closed dialog, another tab of the page), when the
browser tab is left, when the form is sent or reset, and when the element is removed. One field has the camera at a time.

### Events and keyboard

| Event | When | `detail` |
|---|---|---|
| `wui:scan` | A code was read, after the field's own `input` and `change` | `{ value, format }` |
| `wui:qr`, `wui:barcode` | A code was drawn anew, or could not be | `{ value, problem, … }`: also `version` and `level`, or `code` |

Listen for `wui:qr` and `wui:barcode` on `document`: the first one fires as the element starts.

Tab reaches the field, the camera button and the picture button; Enter or Space presses them. With the camera on, the focus
is on **Stop the camera**, and Escape stops it (a dialog around it stays open). A find is announced to screen readers.

### On the server

What a scanner reads is only text somebody sent. Anyone can print a code that says anything, or type it. Check it like any
input: its length and form, an EAN's check digit, that the thing exists, and that this person may see or change it. Never
follow an address from a code without checking that it is one of yours.

```csharp
builder.MapApi("/codes/find", async (request, ct) =>
{
    var sent = await JsonNode.ParseAsync(request.HttpContext.Request.Body, cancellationToken: ct);
    var code = sent is JsonObject o && o["code"] is JsonValue v && v.TryGetValue<string>(out var text) ? text.Trim() : "";
    var answer = Products.TryGetValue(code, out var product) ? product : "No product has that code.";
    return WebResult.Json(new { values = new Dictionary<string, string> { ["product"] = answer } });
}, "POST").AllowAnonymous().WithBodyLimit(1024);
```

```html
<input class="wui-input" name="code" aria-label="Product code" data-wui="scanner" data-wui-live="code" data-wui-send="/codes/find">
<output data-wui-live="product" aria-live="polite"></output>
```

**A picture for the server.** With `data-picture`, a browser that cannot read codes sends the chosen picture as multipart,
field `picture`; answer `{ "value": "…", "format": "…" }`, or `{}` when there is no code in it. Neither the kit nor WebLogic
can read a code in a picture: your site needs its own reader for this. Treat it as any upload: limit the size (`WithBodyLimit`),
check the bytes, not the name or the content type, and limit how often one visitor may ask.

## Without the script

The link is a link, the text is text, the number of a bar code is printed, and the scanner is a text field.
