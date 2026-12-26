# Picture widgets

A photo frame, a stack of memories, a camera wall, numbered points, a loupe, turning a thing round, a collage, a banner and
a stack of faces. Each works on an ordinary page and inside a [widget on a board](widgets-and-boards.md). Your layout needs
`{ui_kit}`, and `{weblogic_scripts}` if you use the server.

- [Photo frame](#photo-frame) - [Memories](#memories) - [Camera wall](#camera-wall) - [Numbered points](#numbered-points)
- [Loupe](#loupe) - [Turn it round](#turn-it-round) - [Collage](#collage) - [Banner](#banner) - [Faces](#faces)
- [Server contract](#server-contract)

Addresses of pictures may be `http`, `https` or `data:image/…`; others are ignored. WebLogic's Content-Security-Policy allows
pictures from your own site and `data:`, not `blob:`. Always write a real `alt`.

## Photo frame

```html
<figure data-wui="frame" data-seconds="8" aria-label="From the shop">
  <img src="/p/quay.jpg" alt="The quay at dawn" data-caption="Early boats" data-date="2026-05-02">
  <img src="/p/shop.jpg" alt="The shop window">
</figure>
```

From data instead: `<figure data-wui="frame" data-src="/pictures.json"></figure>`.

| Attribute | What it does |
|---|---|
| `data-seconds` | How long each picture stays (default 8, at least 2; `0`: only by hand) |
| `data-paused` | Starts paused |
| `data-fit="contain"` | The whole picture instead of filling the frame |
| `data-shape` | `4/3` (default), `1`, `3/4`, `16/9` |
| `data-src` | A list `[{ "src", "alt", "caption"?, "date"? }]`, or `{ "pictures": [...] }` |
| `data-caption`, `data-date` | On a picture: the title and the date (`2026-05-02` is written in the page's language) |

**Events.** `wui:picture` `{ index, src, alt }`. Send `wui:data` with `detail: { pictures }` to give a new list.

**Keyboard.** Arrows go back and on, Space pauses. Swipe works too. It waits while pointed at or focused, and does nothing while
it cannot be seen. With "reduce motion" it starts paused.

**Without the script** the pictures stand one after another.

## Memories

```html
<div data-wui="memories" aria-label="Last summer">
  <figure><img src="/m/regatta.jpg" alt="Boats at the start"><figcaption>Regatta <time datetime="2025-06-14"></time></figcaption></figure>
  <figure><img src="/m/bench.jpg" alt="The new bench"><figcaption>The new bench</figcaption></figure>
</div>
```

An empty `<time datetime>` is filled in. `data-src` and `wui:data` work as for the frame. **Events:** `wui:picture`.
**Keyboard:** arrows turn the cards, Home starts over; or pull the top card aside, or use the buttons.
**Without the script** the cards stand in a grid.

## Camera wall

```html
<div data-wui="camwall" data-seconds="5" aria-label="Cameras">
  <img src="/cam/door" alt="Front door">
  <img src="/cam/stock" alt="Stock room" data-seconds="30">
</div>
```

`data-seconds` (on the wall or on a camera, default 5, `0`: never) is how often the picture is fetched again; `?wui=<time>` is
added so no cache answers. **Live** is shown only while new pictures arrive. When a fetch fails or takes too long, the last
picture stays, greyed, with its time ("Not live"). A camera that never gave one says "No picture". Nothing is fetched while the
wall cannot be seen. These are still pictures taken again and again, not video.

**Events.** `wui:camera` `{ name, state }`, `state` being `live`, `old`, `none` or `still` (for `data-seconds="0"`).
**Keyboard.** Each picture is a button: Enter shows it large, Enter again or Escape makes it small.
**Width.** In your own CSS: `.wui-camwall { --wui-min: 10em; }` for more in a row.

## Numbered points

```html
<figure data-wui="hotspots">
  <img src="/window.jpg" alt="The shop window">
  <ol>
    <li data-at="22 45"><strong>Oak stool</strong> 450 kr. <a href="/stool">Look closer</a></li>
    <li data-at="70 30"><strong>Signal lamp</strong> From the old pier.</li>
  </ol>
</figure>
```

`data-at` is "across down" in percent of the picture. A note's name is its `<strong>` or heading. On a picture narrower than
34rem the note opens under it. **Events:** `wui:hotspot` `{ index, name }` (`-1` when closed). **Keyboard:** Tab or arrows go
from point to point, Enter opens and moves into the note, Escape closes. **Without the script:** the picture and the numbered list.

## Loupe

```html
<figure data-wui="magnifier" data-zoom="3">
  <img src="/chart.jpg" alt="Chart of the harbour" data-large="/chart-large.jpg">
</figure>
```

`data-zoom` from 1.5 to 8 (default 2.5). `data-large` is a sharper picture, fetched when the loupe is first used. A mouse just
points; a finger taps the picture, pulls, and taps again to put the loupe away. **Keyboard:** the button turns it on, arrows move
it (Shift: further), `+` and `-` change the zoom, Escape puts it away.

## Turn it round

```html
<div data-wui="spin" aria-label="Oak stool" data-frames="/stool/{nn}.jpg" data-count="36">
  <img src="/stool/01.jpg" alt="Oak stool">
</div>
```

Pictures are numbered from 1: `{n}`, `{nn}` (two digits), `{nnn}`. Or write them all as `<img>` inside, in order. `data-reverse`
turns the other way. A template's `{asset:…}` adds a fingerprint to one file only, so give `data-frames` a plain address.
All pictures are fetched at once: keep them small. **Events:** `wui:spin` `{ frame, degrees }`. **Keyboard:** it is a slider:
arrows, Page Up and Down (an eighth), Home. Nothing turns by itself until the play button is pressed.

## Collage

```html
<div data-wui="collage" aria-label="The workshop">
  <img src="/w/bench.jpg" alt="The bench">
  <a href="/w/lamps-large.jpg"><img src="/w/lamps.jpg" alt="Lamps" data-caption="New in May"></a>
</div>
```

The arrangement follows from the number of pictures (2 to 6). `data-look="row"` keeps them side by side. A link around a
picture, or `data-large`, gives the large one. With more than six, the sixth says `+3` and the rest are reached in the large
view. **Events:** `wui:picture`. **Keyboard:** Enter opens, arrows go through, Escape closes and the focus goes back.
**Without the script** the arrangement is the same (all pictures, so give no more than six then), and links open the large one.

## Banner

```html
<header data-wui="hero">
  <img src="/harbour.jpg" alt="" data-focus="70% 40%">
  <h1>Spring in the harbour</h1>
  <p>New oak stools from the old pier.</p>
  <p><a class="wui-button" href="/stools">See them</a> <a class="wui-button wui-line" href="/visit">Visit us</a></p>
</header>
```

The words stand on the theme's own surface colour, so they can be read in every theme, light or dark, over any picture: beside
the picture when there is room, under it on a phone. `data-look="panel"` puts them on a card at the foot of the picture.
Several `<img>` give a dot each; it never changes by itself. `data-focus` is the part to keep in view (needs the script).
**Events:** `wui:picture` when a dot is pressed.

## Faces

```html
<ul data-wui="faces" data-max="4" data-total="9" aria-label="At work today">
  <li><img src="/anna.jpg" alt="">Anna Berg</li>
  <li>Bo Lind</li>
</ul>
```

The text is the name; without a picture the first letters stand there. `data-max` faces are shown (default 4), the rest as
`+5`. `data-total` says how many there are when the list holds only some. Pressing opens the list (Enter; Escape closes).
**Without the script** it is a list of names.

## Server contract

| Who asks | Request | Answer |
|---|---|---|
| frame, memories | `GET data-src` | `200` JSON `[{ "src", "alt", "caption"?, "date"? }]` or `{ "pictures": [...] }` |
| camwall | `GET` the picture's address, with `?wui=<time>` | `200` a fresh picture; `204` or an error when there is none |

```csharp
builder.MapApi("/pictures.json", (_, _) => ValueTask.FromResult<WebResult>(WebResult.Json(new[]
{
    new { src = "/assets/lamps.jpg", alt = "Four lamps over a shelf", caption = "Lamps from old signals", date = "2026-05-03" }
}))).RequireAuthenticated();

builder.MapApi("/cam/door", async (_, ct) =>
{
    byte[]? picture = await cameras.LatestAsync("door", maxAge: TimeSpan.FromSeconds(15), ct); // your own code
    return picture is null
        ? WebResult.NoContent()                       // says "no picture", never an old one as live
        : WebResult.Bytes(picture, "image/jpeg").WithHeader("Cache-Control", "no-store");
}).RequireAuthenticated();
```

**The server must:**

- check on every request that this visitor may see these pictures and cameras. Hiding an element protects nothing, and a
  picture's address can be opened by anyone who has it. Use `AllowAnonymous()` only for pictures that are meant for everybody.
- never answer a camera with a stored old picture as if it were new: the page calls whatever arrives "Live".
- not build a file path from anything in the request without checking it against a known list.
- serve pictures from uploads only after checking their bytes (`WebUploadChecker`), with the right content type.
