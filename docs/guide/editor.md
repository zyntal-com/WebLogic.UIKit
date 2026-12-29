# Editor and upload

Two elements. Both work in the browser: a picture is turned upright, cut, corrected and made smaller **before** it is sent.

- `data-wui="editor"`: edit one picture.
- `data-wui="dropzone"`: collect several pictures, with thumbnails, editing and reordering.

Without the script you have an ordinary `<img>` or an ordinary file field.

## Editor

### In a form

```html
<form action="/posters" method="post" enctype="multipart/form-data">
  <input type="file" data-wui="editor" name="picture" accept="image/*" data-shape="3:2" data-max="1600">
  <button class="wui-button">Send</button>
</form>
```

Choosing a picture opens the editor under the field. "Use picture" puts the result in the field. "Cancel" the first time leaves the field
empty. Sending the form while the editor is open uses the picture as it is on the screen, so an area you blurred never goes out clear.

### A picture that is already there

```html
<figure data-wui="editor" data-src="/pictures/7.jpg" data-save="/pictures/7" data-name="picture">
  <img src="/pictures/7.jpg" alt="The van at the shop door">
</figure>
```

The address must be on your own site (or a `data:` picture). "Save" posts the result to `data-save` as multipart.

### In a window

```html
<figure data-wui="editor" data-src="/mug.jpg" data-open="dialog" data-shape="circle" data-shape-only data-save="/badge">
  <img src="/mug.jpg" alt="A mug">
</figure>
```

From your own script:

```js
const result = await wui.editor(fileOrAddress, { shape: '1:1', shapeOnly: true, max: 800 });
if (result) upload(result.file); // { blob, file, width, height, state }; null when closed
```

Give `result.state` back as `{ state }` with the same original to go on editing without losing quality.

### Attributes

| Attribute | Meaning |
|---|---|
| `data-src` | The picture (otherwise the `<img>` inside). |
| `data-save` | Where Save posts it. |
| `data-name` | The field name when posting (`picture`). |
| `data-open="dialog"` | Edit in a window. |
| `data-shape` | Start cut: `free`, `1:1`, `4:3`, `3:2`, `16:9`, `circle`. |
| `data-shape-only` | The visitor cannot choose another cut. |
| `data-max` | Longest side of the result in pixels (2400, at most 4096). |
| `data-type` | `image/jpeg`, `image/png` or `image/webp`. Default: JPEG; PNG for a circle or a see-through picture. |
| `data-quality` | 0.3 to 1 (0.86). |

### What the visitor can do

Cut with handles; turn, mirror, straighten; light, contrast, colour, warmth; nine looks with previews; pen, arrow, box, text;
blur or pixelate faces and number plates; choose the size and see roughly how large the file will be; undo and redo; hold the eye to see the
original; zoom and pan.

### Keyboard and touch

| Do | Keys | Touch |
|---|---|---|
| Undo, redo | Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z | buttons |
| Zoom | `+`, `-`, `0` (also Ctrl + wheel) | two fingers |
| Move a zoomed view | arrows on the picture | drag |
| Cut | Tab to the cut or a handle, arrows; Shift for larger steps | drag |
| Draw, blur, pixelate | on the picture: arrows move a point, Enter starts and ends, Escape drops | drag |
| Text | write it, then Enter on the picture | tap |
| See the original | hold `O`, or Space on the eye | hold the eye |
| Reset one slider | | tap it twice |

The bar over the picture (undo, zoom, save) is a toolbar: one stop for Tab, then the arrow keys, Home and End.

### Events

`wui:editor` fires on the element when the visitor saves, with `{ blob, file, width, height, state }`. Call `preventDefault()` to handle it
yourself; then nothing is posted or put in the field.

```js
document.addEventListener('wui:editor', (event) => {
  event.preventDefault();
  myUpload(event.detail.file);
});
```

## Dropzone

```html
<input type="file" data-wui="dropzone" name="photos" accept="image/*" multiple data-max-files="8">
```

Drop, paste (Ctrl+V or the Paste button), choose, or take a photo (on touch screens). Each picture gets a thumbnail with earlier, later,
edit and remove. The first one is marked as the main picture. Editing again starts from the chosen original.

Without `data-save` the field holds the processed files, in the shown order, and they go with the form. With `data-save="/pictures"` a
button posts all of them in one request, in order:

```html
<input type="file" data-wui="dropzone" name="photos" accept="image/*" multiple data-max-files="8" data-save="/pictures">
```

Do not put `required` on a field with `data-save`: the field itself stays empty.

| Attribute | Meaning |
|---|---|
| `multiple`, `data-max-files` | How many. Without `multiple`, one. |
| `data-save` | Post them here. |
| `data-max` | Longest side (2400). |
| `data-type`, `data-quality` | As for the editor. |
| `data-main="off"` | No "Main" mark. |

Keys on a picture: arrows go to the next one, Alt+arrows move it, Delete removes, Enter edits. Thumbnails can also be dragged.

Events: `wui:dropzone` `{ files }` after each change; `wui:sent` `{ files }` when `data-save` took them.

A GIF is kept as it is (it may move) and cannot be edited. HEIC pictures are read only by browsers that can show them.

## In a WebLogic form

A `[WebFile]` field can be a dropzone or an editor. Say so where the form is configured:

```csharp
public sealed class ProductSetup : IWebFormConfigurator<ProductForm>
{
    public void Configure(WebFormBuilder<ProductForm> form)
    {
        form.Field(x => x.Photos).Attribute("data-wui", "dropzone").Attribute("data-max-files", "4");
        form.Field(x => x.Portrait).Attribute("data-wui", "editor").Attribute("data-shape", "1:1");
    }
}
```

Register it with `web.ConfigureForm<ProductForm, ProductSetup>()`. The pictures go with the form and WebLogic checks them by the
field's `[WebFile]` rules.

With `[WebFile(InParts = true)]` (CL.WebLogic 5.2.35-preview or newer) each picture is sent in parts as soon as it is ready,
exactly as for [other file fields](forms.md#large-files-in-parts): progress, pause, going on after a lost connection, the
field's limits, and the form waits for what is on its way. A dropzone shows this on each picture; the pictures arrive in the
order shown, and one that is edited is sent again. An editor lists the used picture under the field; with `data-open="dialog"`
a window closed without "Use picture" sends what was chosen.
If a picture is replaced by another while the form is waiting, the form is not sent by itself: the visitor is told to send it
again, so it never leaves without the new picture. A field with `data-save` posts to that address instead.

```csharp
[WebFile(Extensions = ".jpg,.png", MaxFiles = 4, MaxBytes = 5_000_000, InParts = true)]
public List<WebUploadedFile> Photos { get; set; } = [];
```

Without parts, the whole form has to fit the route's body limit, and `data-max-files` should be the field's `MaxFiles` (in
parts WebLogic says it itself). The gallery's page "WebLogic forms" has both.

## The server

The browser's work is a convenience. **Anybody can post anything to your address.** The server must:

1. check who is asking (and keep the antiforgery check on);
2. limit the body size, the number of files and the size of each;
3. decide the type from the **bytes**, not the name or `Content-Type`;
4. limit width and height;
5. choose the file name itself, and store outside the program's folders;
6. ideally decode and re-encode the picture with an image library. That removes hidden data such as GPS positions; the editor does so
   too, but a caller who skips the page does not.

The multipart field is the `name` of the input (or `data-name`).

```csharp
using CL.WebLogic.Forms.Uploads;

builder.MapApi("/pictures", async (request, cancellationToken) =>
{
    var files = (await request.ReadFormAsync(cancellationToken)).Files.GetFiles("photos");
    if (files.Count is 0 or > 8) return WebResult.Problem(400, "Send 1 to 8 pictures.");
    foreach (var file in files)
    {
        if (file.Length is 0 or > 10_000_000) return WebResult.Problem(400, "A picture may be at most 10 MB.");
        var head = new byte[(int)Math.Min(65536, file.Length)];
        await using var stream = file.OpenReadStream();
        await stream.ReadExactlyAsync(head, cancellationToken);
        if (FileSignatureSniffer.Detect(head) is not ("image/jpeg" or "image/png" or "image/webp" or "image/gif"))
            return WebResult.Problem(400, "That is not a picture.");
        if (ImageHeaderReader.TryRead(head, out var picture) && (picture.Width > 4096 || picture.Height > 4096))
            return WebResult.Problem(400, "The picture is too large.");
    }
    // Store them here, for this user, under names of your own.
    return WebResult.NoContent();
}, "POST").WithBodyLimit(40_000_000);
```

A form posted the ordinary way can instead use a `[WebFile(ImagesOnly = true)]` property; WebLogic then makes these checks.
