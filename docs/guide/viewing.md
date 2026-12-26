# Galleries and sliders

A gallery, a large view and a slider. Each starts from plain HTML that already makes sense without the script.

## Gallery

```html
<ul data-wui="gallery" data-look="justified" aria-label="Summer range">
  <li><a href="/pictures/lamp.jpg"><img src="/pictures/lamp-small.jpg" alt="Brass lamp" width="400" height="300"></a></li>
  <li data-caption="Seats six. 8,400 kr."><a href="/pictures/table.jpg"><img src="/pictures/table-small.jpg" alt="Oak table" width="600" height="375"></a></li>
</ul>
```

The link is the large picture, the `img` the small one. Give `width` and `height`: the rows are then right before the pictures
arrive. Pictures are loaded when they come near (`loading="lazy"`), over a soft placeholder.

| Attribute | What it does |
| --- | --- |
| `data-look` | `grid` (default, squares), `masonry` (their own shapes, left to right) or `justified` (rows of equal height) |
| `data-size` | `s` or `l`: smaller or larger pictures. `--wui-shot` sets any size |
| `data-seconds` | Pace of the slideshow in the large view (4) |
| `data-select="name"` | Adds "Select" and a check box on every picture: `name`, and `data-id` of the `li` as value. In a `<form>` they are sent with it |
| `data-actions="id"` | Shows that element only while something is selected |
| `data-more="/address"` | Adds "Show more" |

The caption is `data-caption` on the item, else a `<figcaption>` in it, else the `alt` text.

### Selecting

```html
<form method="post" action="/pictures/remove" data-wl-form>
  <ul data-wui="gallery" data-select="picture" data-actions="chosen" aria-label="Your pictures">
    <li data-id="17"><a href="/pictures/17.jpg"><img src="/pictures/17-small.jpg" alt="Quay" width="400" height="300"></a></li>
  </ul>
  <p id="chosen"><button class="wui-button wui-danger">Remove</button></p>
</form>
```

A form that posts to the server also needs what every such form in your site needs (its anti-forgery token).
Without the script there are no boxes, so write your own `<input type="checkbox">` in the items if this has to work without it;
the kit uses them instead of adding its own.

## The large view

Opens from a gallery, or from a slider with `data-open`.

| | Mouse | Touch | Keyboard |
| --- | --- | --- | --- |
| Next, previous | arrows, thumbnails, pull sideways | swipe | arrows, Home, End |
| Zoom | wheel, click, buttons | pinch, double tap | `+`, `-`, `0` |
| Move when zoomed | pull | pull | arrows |
| Turn a quarter | button | button | `R` |
| Slideshow | button | button | space |
| Full screen | button | button | `F` |
| Close | button, click beside the picture, browser's back | button, pull down, back | Escape |

A tap on a touch screen hides the bars, another brings them back. There is also a download link. After closing, the focus is on
the picture that was shown last. Full screen is offered only where the browser can do it.

## Slider

```html
<div data-wui="slider" data-thumbs data-open aria-label="New in the shop">
  <figure><img src="/pictures/lamp.jpg" alt="Brass lamp" width="1200" height="675"><figcaption>Lamps are back</figcaption></figure>
  <img src="/pictures/table.jpg" alt="Oak table" width="1200" height="675">
  <article><h3>Any slide</h3><p>It does not have to be a picture.</p></article>
</div>
```

Every child is a slide; in a `ul` or `ol` every `li`. Without the script it is a strip that scrolls sideways.

| Attribute | What it does |
| --- | --- |
| `data-look` | `slide` (default), `fade`, `cards` (in depth), `zoom` (slowly closer) or `stories` |
| `data-thumbs` | Small pictures below instead of dots |
| `data-vertical` | Up and down |
| `data-ratio="4/3"` | Shape of the pictures (16/9; stories 9/16) |
| `data-once` | Stops at the ends |
| `data-at="2"` | The first one shown, counted from 0 |
| `data-open` | A picture opens in the large view |
| `data-autoplay="5"` | Moves by itself, seconds per slide |

It never moves by itself without `data-autoplay`. With it there is a pause button, and it waits while the pointer is over it,
while it has the keyboard focus, when it is off screen and in a hidden tab. For people who ask for less movement it does not
start, and slides change without animation.

Keys, with the focus in the slider: left and right (up and down when vertical), Home, End; Enter opens the picture with `data-open`.
In stories a short tap on the first third goes back and elsewhere on; holding waits.

## Events

| Event | From | Detail |
| --- | --- | --- |
| `wui:open` | gallery | `{ index, src }`; `preventDefault()` keeps the large view closed |
| `wui:select` | gallery | `{ values, count }` |
| `wui:more` | gallery | `{ added }` |
| `wui:slide` | slider | `{ index }` |

## What the server answers

`data-more="/pictures/more"` asks this site with GET:

```json
{ "items": [ { "id": "18", "src": "/pictures/18.jpg", "thumb": "/pictures/18-small.jpg", "alt": "Rope", "caption": "By the metre", "width": 1200, "height": 900 } ],
  "more": "/pictures/more?page=3" }
```

An empty `more` removes the button. Everything is shown as text. An address that is not `http`, `https` or a `data:image` is left
out, and `more` must be on this site. WebLogic's content security policy only shows pictures of your own site and `data:`.

```csharp
builder.MapApi("/pictures/more", async (r, ct) =>
{
    var page = int.TryParse(r.GetQuery("page"), out var n) && n is > 0 and < 10_000 ? n : 1;
    var found = await pictures.PageAsync(r.Identity.UserId!, page, 24, ct); // only this person's
    return WebResult.Json(new
    {
        items = found.Items.Select(p => new { id = p.Id, src = $"/pictures/{p.Id}", thumb = $"/pictures/{p.Id}/small", alt = p.Title, width = p.Width, height = p.Height }),
        more = found.HasMore ? $"/pictures/more?page={page + 1}" : ""
    });
}).RequireAuthenticated();

builder.MapApi("/pictures/remove", async (r, ct) =>
{
    var ids = (await r.ReadFormAsync(ct))["picture"];
    foreach (var id in ids.Take(200))
        await pictures.RemoveAsync(r.Identity.UserId!, id, ct); // removes only a picture this person owns
    return WebResult.NoContent();
}, "POST").RequireAuthenticated().WithBodyLimit(16_384);
```

`pictures` stands for your own storage.

The server has to check, every time:

- who is asking, and that each picture (the large one, the small one and the list) is theirs to see; an address that is hard to
  guess is not a permission;
- that every id it is sent belongs to that person before it changes or removes anything;
- paging and the number of ids, so one request cannot ask for everything;
- for pictures people upload: the content, not the name (see `WebUploadChecker`), and serve them with their real content type and
  `X-Content-Type-Options: nosniff`. Do not serve an uploaded SVG as a picture of your own site: it can carry script.
