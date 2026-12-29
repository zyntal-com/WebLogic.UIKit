# File browser

`data-wui="explorer"` is a file browser fed by your server: a folder tree that loads as it opens, breadcrumbs, a grid and a
list, sorting, search in the folder, a preview of pictures, text, sound and video, several selected at once, moving by
pulling, a menu, new folder, rename, delete, uploading with progress and downloading.

```html
<div data-wui="explorer" id="files" data-src="/files">
  <a href="/files/all">All files</a>
</div>
```

The link is what a visitor without the script sees. Point it at a page of your own that lists the files.

It is read-only until the server's answer says otherwise (`can`). That only decides which buttons are shown: your endpoints
must check every request themselves.

## Attributes

| Attribute | Does |
|---|---|
| `data-src="/files"` | Where the folders are read, and the start of the addresses that change them. This site only. |
| `data-title="Harbour"` | The name of the top folder. |
| `data-view="list"` | Starts as a list. The visitor's own choice of view, sorting, picture size and details is remembered. |
| `data-remember="key"` | The name it is remembered under (the `id`, else `data-src`). |
| `data-path="/Pictures"` | The folder to start in. |
| `data-link="files"` | The folder is in the address as `#files=/Pictures`, and Back goes back. The `id` when not given; `data-link=""` switches it off. |
| `data-live="shop.files"` | Reads again when the [live value](live-and-state.md) of that name changes. |
| `data-refresh="30"` | Reads again every 30 seconds while the page is looked at. |
| `data-accept=".png,.pdf"` | What may be chosen and dropped. |
| `data-max-bytes="2000000"` | The largest file that is sent. |
| `data-preview="off"` | No details pane. Opening a file still shows it. |

The height is `--wui-explorer-height` (36rem). The layout follows the width of the element: below 58rem the details pane
goes away, below 40rem the tree becomes a drawer and, on a phone, the large view a sheet.

```css
#files { --wui-explorer-height: 70dvh; }
```

## Events

| Event | When | `detail` |
|---|---|---|
| `wui:folder` | Another folder is shown | `{ path }` |
| `wui:select` | The selection changes | `{ path, names }` |
| `wui:open` | A file is opened. `preventDefault()` to open it your own way | `{ path, file }` |
| `wui:changed` | A change was accepted | `{ action, path, … }` |

```js
document.querySelector('#files').addEventListener('wui:open', (event) => {
  if (!event.detail.file.name.endsWith('.order')) return;
  event.preventDefault();
  location.href = `/orders/open?file=${encodeURIComponent(event.detail.path)}`;
});
```

`wui.refresh(element)` after your own code has changed something reads the folder again.

## Mouse, touch and keyboard

| To | Mouse | Touch | Keyboard |
|---|---|---|---|
| Select one | Click | Hold | Arrows, Home, End, or type the start of a name |
| Select several | Ctrl or Cmd + click, Shift + click | Hold one, then tap others | Shift + arrows, Ctrl + arrows and Space, Ctrl + A |
| Open | Double-click | Tap | Enter |
| Up one folder | Breadcrumb or arrow button | The same | Backspace, Alt + Up |
| Move | Pull onto a folder, the tree or a breadcrumb | Hold, then pull; or "Move to" | Ctrl + X, open the folder, Ctrl + V; or the menu's "Move to" |
| Menu | Right button | The bar over the files | Menu key or Shift + F10 |
| Rename, delete | The bar or the menu | The bar | F2, Delete |
| Next picture in the large view | Arrow buttons | Swipe | Left, Right |
| Upload | Upload button, or drop files from the computer | Upload button | Upload button |
| Let go | Click beside the files | The cross | Escape |

The bar that appears for what is selected is a toolbar: one stop for Tab, then the arrow keys, Home and End.

Delete always asks first. A move can be undone from its message.

## What the server does

### Reading

`GET /files?path=/Pictures`

```json
{
  "path": "/Pictures",
  "can": ["upload", "folder", "rename", "move", "delete"],
  "folders": [{ "name": "Shop", "folders": 0, "modified": "2026-10-23T09:00:00Z" }],
  "files": [{ "name": "lamp.jpg", "kind": "image", "size": 184000, "modified": "2026-12-23T12:10:00Z",
              "url": "/files/raw?path=%2FPictures%2Flamp.jpg", "thumb": "/files/thumb?path=%2FPictures%2Flamp.jpg" }]
}
```

`kind` is `image`, `text`, `audio`, `video`, `pdf`, `archive`, `sheet`, `document` or `other`; without it the ending of the
name decides. `folders` in a folder is how many folders it holds (0: no arrow in the tree). `url` and `thumb` are addresses
on this site (`thumb` may also be a `data:image/…`); `url` may be another `https:` site, but then it is only offered for
opening and downloading. A status of 404 takes the visitor one folder up.

A name with `/` or `\` in it, or `.` or `..`, is left out.

### Changing

All are `POST`, at `data-src` plus:

| Address | Body |
|---|---|
| `/folder` | `{ "path": "/Pictures", "name": "Autumn" }` |
| `/rename` | `{ "path": "/Pictures", "name": "a.jpg", "to": "b.jpg" }` |
| `/move` | `{ "path": "/Pictures", "names": ["a.jpg", "Shop"], "to": "/Archive" }` |
| `/delete` | `{ "path": "/Pictures", "names": ["a.jpg"] }` |
| `/upload?path=/Pictures` | A form with one file, `file`. Two files are sent at a time. |

Answer with no content, or `{ "message": "Saved" }`. Refuse with a status that is not 2xx (`WebResult.Problem`, whose title
is shown), or `{ "ok": false, "message": "…" }`. After an upload, `{ "name": "a (2).jpg" }` says what it was called.

WebLogic's anti-forgery token is sent with every one of them. Do not switch that check off (`WithoutCsrf`).

### A short endpoint

```csharp
var root = Path.GetFullPath("files");   // not inside wwwroot or a theme

// Null for anything that does not stay inside the root.
string? Full(string? path)
{
    var parts = (path ?? "").Split('/', StringSplitOptions.RemoveEmptyEntries);
    if (parts.Any(p => p is "." or ".." || p.Any(c => c is '\\' or ':' || char.IsControl(c)) || p != p.TrimEnd('.', ' ')))
        return null;
    var full = Path.GetFullPath(Path.Combine([root, .. parts]));
    if (full != root && !full.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.Ordinal)) return null;
    // A link inside the folder can point anywhere.
    for (var at = full; at.Length > root.Length; at = Path.GetDirectoryName(at)!)
        if ((File.Exists(at) || Directory.Exists(at)) && File.GetAttributes(at).HasFlag(FileAttributes.ReparsePoint)) return null;
    return full;
}

builder.MapApi("/files", (request, _) =>
{
    if (Full(request.GetQuery("path")) is not { } folder || !Directory.Exists(folder))
        return ValueTask.FromResult<WebResult>(WebResult.Problem(404, "There is no such folder."));
    var relative = Path.GetRelativePath(root, folder);
    var path = relative == "." ? "/" : "/" + relative.Replace('\\', '/');
    var info = new DirectoryInfo(folder);
    return ValueTask.FromResult<WebResult>(WebResult.Json(new
    {
        path,
        folders = info.GetDirectories().Select(d => new { name = d.Name, modified = d.LastWriteTimeUtc }),
        files = info.GetFiles().Select(f => new
        {
            name = f.Name, size = f.Length, modified = f.LastWriteTimeUtc,
            url = "/files/raw?path=" + Uri.EscapeDataString($"{path.TrimEnd('/')}/{f.Name}")
        })
    }));
}).RequirePermissions("files.read");
```

This one only reads. Each address that changes something is a `MapApi(..., "POST")` with its own permission, `WithBodyLimit`,
`request.BindJsonAsync<T>(ct)` or `request.ReadFormAsync(ct)`, and the checks below. The gallery has all of them, over a tree
in memory (a copy for each visitor): `gallery/FolderFiles.cs`. Its routes are `AllowAnonymous` so that anybody can try them;
yours ask for a signed-in person.

## What the server must check

The kit's checks only save the visitor time. Anybody can send anything to your addresses.

**Who is asking.** Every address, `raw` and thumbnails too, needs `RequireAuthenticated`, `RequireGroups` or
`RequirePermissions`, and then: may *this* person see or change *this* folder and *these* files? Take the person from the
session, never from the request. When people have their own files, their root comes from who they are, not from `path`. For a
move, check both ends.

**Paths.** `path`, `name`, `names` and `to` are hostile text. Split the path on `/`, refuse `.`, `..`, `\`, `:`, control
characters and names ending in a dot or a space, build the full path and check that it is still inside the root (with the
separator, so `files-private` does not pass as `files`). Refuse links that lead out. `name` and `to` in `/rename` and each of
`names` are one part, never a path. Better still, keep the files under names of your own and the visitor's names in a database:
then no name ever reaches the disk.

**Changes.** Do not overwrite: refuse, or choose a free name. A folder cannot move into itself. Check the whole list before
you move or delete the first one. Limit how many names one request may hold, how deep folders go and how much one person may
store.

**Uploads.** Limit the size with `WithBodyLimit`. Allow a list of endings, and compare the first bytes with the ending (the
content type the browser sends says nothing). Clean the name (`WebUploadChecker.CleanName`). A rename must not change the
ending to one that is not allowed. Store outside the web root, and scan for viruses if others will download the files.

**Serving.** Send each file with a type you chose from your own list, never one the uploader sent. Never serve an upload as
HTML or SVG from your own site: they can run script as the visitor. Offer everything that is not a picture, sound, video or
plain text as a download (`WebResult.File(stream, type, downloadName)`). Keep `X-Content-Type-Options: nosniff`, which
WebLogic sends.

**Pictures for the grid.** `thumb` should be a small picture your server made. Without one the grid shows only an icon,
except for files of kind `image` that give a `url`: then the browser loads the whole picture.
