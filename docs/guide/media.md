# Video and audio

Two behaviours: `data-wui="player"` on a `<video>` or `<audio>`, and `data-wui="recorder"` on a file field. The browser's own
player and microphone do the work; the kit draws the controls. Without the script you have the browser's player and an ordinary
file field.

**Before you use the recorder, read [the microphone is off](#the-microphone-is-off-until-you-allow-it).** WebLogic switches it off
for every page until a site says otherwise.

## The player

```html
<video data-wui="player" src="{asset:tour.webm}" controls preload="metadata" aria-label="A tour of the shop">
  <track kind="subtitles" src="/tour.en.vtt" srclang="en" label="English" default>
  <track kind="subtitles" src="/tour.da.vtt" srclang="da" label="Dansk">
  <track kind="chapters" src="/tour.chapters.vtt">
</video>

<audio data-wui="player" src="/talk.mp3" controls aria-label="The talk"></audio>
```

Keep `controls`: it is what people get without the script. `aria-label` (or `title`) is shown as the name. A `<video>` may have a
`poster`, and `<source>` elements in place of `src`.

The kit adds play and pause, a timeline with marks where chapters begin, volume, speed, a list of chapters, a list of subtitles,
picture in picture and full screen. Sound gets a waveform, which is also its timeline. Starting one player pauses the others.

Only what works is shown:

- No chapters or subtitles in the file, no list for them.
- Where a browser does not let a page set the volume (iPhone and iPad), there is only the mute button. In a narrow player the
  volume slider is left out as well.
- Picture in picture needs `document.pictureInPictureEnabled`; browsers without it (Firefox has its own button) get none from us.
- An iPhone has full screen for the film alone, with its own controls.

### A playlist

A list of ordinary links, named by `data-playlist`. Without the script they are links to the files.

```html
<audio data-wui="player" data-playlist="songs" controls aria-label="Songs"></audio>
<ol id="songs">
  <li><a href="/songs/tide.mp3">Morning tide</a></li>
  <li><a href="/songs/ferry.mp3">Night ferry</a></li>
</ol>
```

A film's links may carry what belongs to each:

```html
<li><a href="/two.webm" data-subtitles="/two.en.vtt" data-lang="en" data-chapters="/two.chapters.vtt" data-poster="/two.jpg">Part two</a></li>
```

Only `http:` and `https:` addresses are loaded.

### Attributes

| Attribute | |
|---|---|
| `data-playlist="id"` | The list of links to play from. |
| `data-wave="off"` | No waveform for this sound. |
| `data-wave-max="20"` | The largest file in MB that is read to draw a waveform (20). |
| `preload="none"` | Nothing is fetched, the waveform included, until play is pressed. |

To draw a waveform the browser fetches the file and reads all of it. For long recordings use `data-wave="off"` or `preload="none"`.
Files from another address get a plain timeline.

### Keys

While the focus is in the player:

| Key | |
|---|---|
| Space, `k` | Play or pause |
| Left, Right | 5 seconds back or on (turned round in right-to-left pages) |
| `j`, `l` | 10 seconds back or on |
| Up, Down | Volume |
| `0` to `9` | Jump to that tenth |
| Home, End | Start, end |
| `m` | Mute |
| `f` | Full screen |
| `c` | Subtitles on or off |
| `<`, `>` | Slower, faster |
| `n`, `p` | Next and previous in the playlist |

A slider or list that has the focus keeps its own arrow keys.

### Events

The element's own (`play`, `pause`, `ended`, `timeupdate` …), and `wui:track` when the playlist moves:

```js
document.addEventListener('wui:track', ({ target, detail }) => console.log(target.id, detail.index, detail.src));
```

### Where the files may come from

WebLogic's `Content-Security-Policy` has no `media-src`, so `default-src 'self'` applies: **sound, film, subtitles and chapters
load from your own site only.** For another address, allow it on the route:

```csharp
builder.MapPage("/tour", (_, _) => ValueTask.FromResult<WebResult>(WebResult.Page("templates/tour")))
    .WithCsp(c => c.AddMediaSource("https://media.example.com"))
    .AllowAnonymous();
```

or for the whole site in `config.weblogic.json`, `"security": { "headers": { "mediaSources": ["https://media.example.com"] } }`.
A `poster` is a picture (`img-src`). When a file is refused, the player says so.

Theme assets may be `.mp4`, `.webm`, `.mp3`, `.ogg` or `.wav`, and are served in ranges, so people can jump. **`.vtt` is not in
the list of asset types**: serve subtitles from a route, as here, or add `.vtt` to `theme.allowedAssetExtensions`.

```csharp
builder.MapApi("/tour.en.vtt", (_, _) => ValueTask.FromResult<WebResult>(
    WebResult.Bytes(File.ReadAllBytes("media/tour.en.vtt"), "text/vtt; charset=utf-8"))).AllowAnonymous();
```

A route that serves sound or film itself should use `WebResult.File(stream, "audio/mpeg")` with a stream that can seek: without
ranges a player cannot jump.

## The recorder

```html
<input type="file" data-wui="recorder" name="memo" accept="audio/*" capture data-save="/voice" data-max="120" aria-label="Voice message">
```

A level meter and a running waveform while recording, pause, stop, listen back, record again, remove. "Choose a file instead" is
always there. Without `data-save` the recording stays in the field and goes with its form:

```html
<form class="wui-stack" method="post" action="/report" enctype="multipart/form-data">
  {csrf}
  <label class="wui-stack">What is it about?<input class="wui-input" name="subject" required></label>
  <input type="file" data-wui="recorder" name="note" accept="audio/*" capture aria-label="Spoken note">
  <button class="wui-button" type="submit">Send the report</button>
</form>
```

Do not put the field inside a `<label>`: a press beside the buttons would open the file dialog.
A form drawn by `{form:…}` gives a file field the `files` behaviour. For the recorder, write the field yourself as above.

| Attribute | |
|---|---|
| `data-save="/address"` | A "Send" button posts the recording as multipart, under the field's `name`, with WebLogic's CSRF token. |
| `data-max="600"` | The longest recording in seconds. |
| `data-name="memo"` | The file's name without its ending (`recording`). |
| `data-wl-max-bytes` | Stops the recording before the file gets larger (WebLogic writes it on its own fields). |

Events: `wui:recording` with `{ file, seconds }` (`file` is `null` when it is removed; `seconds` is 0 when not known), and
`wui:sent` with `{ file }`.

Keys: every control is a button or a slider, so Tab, Space and Enter do it all. What happens is also said to screen readers.

What the browser records differs: WebM with Opus in Chrome, Edge and Firefox (or Ogg), MP4 (`.m4a`) in Safari. Accept all three.
Old versions of Safari cannot play WebM, so convert on the server if everyone must be able to listen.

### The microphone is off until you allow it

WebLogic sends `Permissions-Policy: camera=(), microphone=(), …` on every response. With that the browser refuses the
microphone without asking, and the recorder says "This page is not allowed to use the microphone." (Firefox and Safari cannot
tell before asking: there the recorder says that it was not allowed, after the press.)

Allow it where you record, and only there:

```csharp
builder.MapPage("/report", (r, _) =>
{
    r.Security.OverrideHeader("Permissions-Policy", "camera=(), microphone=(self), geolocation=(), payment=(), usb=()");
    return ValueTask.FromResult<WebResult>(WebResult.Page("templates/report"));
}).AllowAnonymous();
```

or for the whole site in `config.weblogic.json`:

```json
{ "security": { "headers": { "permissionsPolicy": "camera=(), microphone=(self), geolocation=(), payment=(), usb=()" } } }
```

With the header on one page only, **links to that page must load it in full**. WebLogic's partial navigation (`data-wl-shell`)
keeps the first page's permissions:

```html
<a href="/report" data-wl-nav="off">Report</a>
```

The page must also be on `https` (or `localhost`).

Nothing else needs changing. Listening back uses Web Audio, so `media-src` does **not** need `blob:`. If your own script puts a
recording into an `<audio>` element with `URL.createObjectURL`, that does need `.WithCsp(c => c.AddMediaSource("blob:"))`.

### On the server

Do not believe the file's name or type: they are what the sender says. Check the size, look at the first bytes, store it under a
name of your own outside the web root, and serve it back only to those who may hear it. WebM, Ogg and MP4 can hold pictures as
well as sound, and the first bytes do not prove the rest is harmless: convert it (ffmpeg, say) if others will play it.

```csharp
builder.MapApi("/voice", async (r, ct) =>
{
    const int most = 4 * 1024 * 1024;
    var file = (await r.ReadFormAsync(ct)).Files.GetFile("memo");
    if (file is not { Length: > 0 and < most }) return WebResult.Problem(400, "That recording is empty or too large.");

    var head = new byte[12];
    await using var stream = file.OpenReadStream();
    var read = await stream.ReadAtLeastAsync(head, head.Length, throwOnEndOfStream: false, ct);
    var sound = read == head.Length
        && (head.AsSpan().StartsWith((ReadOnlySpan<byte>)[0x1A, 0x45, 0xDF, 0xA3])   // WebM
            || head.AsSpan().StartsWith("OggS"u8)                                     // Ogg
            || head.AsSpan(4, 4).SequenceEqual("ftyp"u8));                            // MP4
    if (!sound) return WebResult.Problem(400, "That is not a sound recording.");

    // Store it here, with the signed-in person as its owner.
    return WebResult.NoContent();
}, "POST").RequireAuthenticated().WithBodyLimit(4 * 1024 * 1024 + 65536);
```

In a `[WebForm]` model, list the endings, as audio is not among the default ones:

```csharp
[WebFile(Extensions = ".webm,.ogg,.m4a", MaxBytes = 4 * 1024 * 1024)]
public WebUploadedFile? Note { get; set; }
```

## Tested

In Chrome, with a made-up microphone. Not tested by us: Firefox, Safari, phones, a real microphone, screen readers.
