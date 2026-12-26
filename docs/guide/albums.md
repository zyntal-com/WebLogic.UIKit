# Albums and comments

Two elements share one thread of comments:

- `data-wui="comments"`: comments under anything.
- `data-wui="album"`: a grid of pictures; one opens large with its comments beside it.

Both ask your server for everything and only show what it answers. **Your server decides who may see, write, change and
delete.** The buttons the script draws are a convenience, not a lock.

## Comments under anything

```html
<section data-wui="comments" data-src="/comments/news-42" data-live="news.42" aria-label="Comments">
  <p>Comments need JavaScript. <a href="/news/42/comments">Read them here.</a></p>
</section>
```

What stands inside is what a visitor without JavaScript sees; make it a link to a page you render yourself, or the comments
rendered by the server.

## A shared album

```html
<div data-wui="album" data-src="/albums/summer" data-live="album.summer" aria-label="Summer">
  <a href="/summer">Summer, the pictures</a>
</div>
```

## Attributes

| Attribute | On | Does |
|---|---|---|
| `data-src` | both | The address that answers the JSON below. This site only. |
| `data-people="/names"` | both | Asked with `?q=` while a name is typed after `@`. Without it the list in `people` is searched in the browser. |
| `data-live="name"` | both | The live value to follow, see [Live comments](#live-comments). |
| `aria-label` | both | What the grid or the section is called. |

## What people can do

- Write, change and delete their own comments. Deleting takes a second press. A comment that has replies stays as
  "This comment was deleted".
- Reply, one level deep: a reply to a reply stands under the same comment, with the name written first.
- React with `like`, `love`, `smile`, `party` or `sad`.
- Mention somebody: type `@`, choose a name.
- In an album: point at a spot on the picture. The comment gets a number, and so does the spot.
- See what is new: unread comments are marked, and count as read once they have been on the screen for a moment.

## Keys

| Where | Key | Does |
|---|---|---|
| Grid | Tab, arrows, Home, End | Between pictures |
| Grid | Enter, Space | Opens the picture |
| Open picture | Left, Right | Previous and next picture (swapped in right-to-left) |
| Open picture | Escape | Closes it; the focus goes back to the grid |
| Choosing a spot | arrows (Shift: faster) | Moves the cross |
| Choosing a spot | Enter or Space / Escape | Places it / gives up |
| Writing | Ctrl+Enter or Cmd+Enter | Sends |
| Writing | Escape | Closes a reply or a change |
| Names | Up, Down, Enter or Tab, Escape | Chooses a name |

With a finger, pull across the picture to turn the page, and tap the picture to place a spot.

## Events

| Event | `detail` |
|---|---|
| `wui:comment` | `{ comment }` after you wrote or changed one; in an album also `picture` |
| `wui:read` | `{ ids }`; in an album also `picture` |
| `wui:picture` | `{ id }` when a picture is shown |

Send news in from your own code with `element.dispatchEvent(new CustomEvent('wui:talk', { detail }))`; `detail` is what a
live value would say.

## The server

### The album

`GET data-src`:

```json
{
  "title": "Summer",
  "me": { "id": "u1", "name": "Anna Berg" },
  "pictures": [
    { "id": "p1", "src": "/summer/p1.jpg", "thumb": "/summer/p1-small.jpg", "alt": "Boats at the quay",
      "title": "The quay", "by": "Picture by Bo", "comments": 4, "unread": 2 }
  ]
}
```

The comments of a picture are at `data-src/{id}/comments`, or wherever `"thread": "/address"` on the picture says.
`alt` is read aloud; write one.

### A thread

`GET` the thread's address:

```json
{
  "me": { "id": "u1", "name": "Anna Berg" },
  "may": { "comment": true },
  "people": [ { "id": "u2", "name": "Bo Kjær" } ],
  "reactions": ["like", "love"],
  "comments": [
    { "id": "7", "by": { "id": "u2", "name": "Bo Kjær", "picture": "/faces/u2.jpg" },
      "text": "Look, @Anna Berg", "at": "2026-12-26T09:00:00Z", "edited": false, "deleted": false,
      "replyTo": null, "point": { "x": 0.31, "y": 0.45 }, "mine": false, "unread": true,
      "mentions": ["Anna Berg"], "reactions": [ { "key": "like", "count": 2, "mine": true } ] }
  ]
}
```

`me: null` means not signed in: everything can be read, nothing written. `may.comment: false` closes the thread for
writing. `reactions` (which ones to offer), `by.picture`, `point` and `mentions` may be left out. `x` and `y` are
shares of the picture's width and height, from 0 to 1, counted from the top left. Comments are shown in the order given.

### Changes

All are `POST` with JSON. WebLogic's client sends the CSRF token.

| Address | Body | Answer |
|---|---|---|
| `thread` | `{ text, mentions: [ids], replyTo?, point? }` | The new comment, `201` |
| `thread/{id}` | `{ text, mentions }` | The comment as it is now |
| `thread/{id}/delete` | `{}` | `204` |
| `thread/{id}/react` | `{ key, on }` | `{ reactions }` |
| `thread/read` | `{ ids }` | `204` |

A refusal is any status that is not 2xx; the `title` or `detail` of a problem answer is shown, and what was typed stays.

### What your server must check

On **every** address, reading ones included:

1. Who is asking: take it from the sign-in (`request.Identity.UserId`), never from the body.
2. That this person may see the album or thread. Check it for `GET`, for each change, for `data-people`, and for the
   picture files themselves: a picture address that anyone can open is not private.
3. That the comment in the address belongs to that thread.
4. Change and delete: only the writer's own (and whoever you let moderate). `mine` in the JSON is only for drawing buttons.
5. `replyTo` is a comment of the same thread; `point` is two numbers from 0 to 1; `key` is a reaction you know.
6. The length of `text` (the field stops at 2000 characters, a request need not), the size of the body and how often one
   person writes.
7. `mentions`: notify only people who may see the thread. The ids come from the browser and prove nothing.
8. `people` and `data-people`: only names this person may know. It is a list of who is in the album.

Store the text as it is. The kit never reads it as HTML; escape it wherever else you show it.

```csharp
public sealed record NewComment(string? Text, string? ReplyTo);

builder.MapApi("/albums/{album}/{picture}/comments/{id}/delete", async (r, ct) =>
{
    var user = r.Identity.UserId!;
    var (album, picture, id) = (r.GetRouteValue("album")!, r.GetRouteValue("picture")!, r.GetRouteValue("id")!);
    if (!await albums.MaySeeAsync(user, album, ct)) return WebResult.Problem(404, "There is no such album.");
    var comment = await albums.FindCommentAsync(album, picture, id, ct);
    if (comment is null) return WebResult.Problem(404, "That comment is gone.");
    if (comment.UserId != user) return WebResult.Problem(403, "That is not your comment.");
    await albums.DeleteAsync(comment, ct);
    return WebResult.NoContent();
}, "POST").RequireAuthenticated().WithBodyLimit(1024);

builder.MapApi("/albums/{album}/{picture}/comments", async (r, ct) =>
{
    var user = r.Identity.UserId!;
    var (album, picture) = (r.GetRouteValue("album")!, r.GetRouteValue("picture")!);
    if (!await albums.MaySeeAsync(user, album, ct)) return WebResult.Problem(404, "There is no such album.");
    var body = await r.ReadJsonAsync<NewComment>(ct);
    var text = body?.Text?.Trim();
    if (text is not { Length: > 0 and <= 2000 }) return WebResult.Problem(400, "Write between 1 and 2000 characters.");
    var added = await albums.AddAsync(album, picture, user, text, body!.ReplyTo, ct); // checks that replyTo is in this thread
    return WebResult.Json(added, 201);
}, "POST").RequireAuthenticated().WithBodyLimit(8192);
```

`albums` is your own store. To limit how often somebody writes, add a policy under `security.rateLimits` and
`.WithRateLimit("comments")` on the route.

## Live comments

A live value is text, so the news is JSON in a string:

| Value | Does |
|---|---|
| `{"picture":"p1"}` (album) or `{}` (comments) | Reads again. The safest: the news holds nothing secret, and your `GET` checks who asks. |
| `{"picture":"p1","comment":{…}}` | Adds or changes that comment at once |
| `{"picture":"p1","removed":"7"}` | Takes it away |

With `comment`, leave out `mine` and `unread`, and `mine` inside `reactions`: one message reaches several people, and the
page works it out from `by.id`. With WebLogic's realtime, send it only to those who may see it:

```csharp
foreach (var member in await albums.MembersAsync("summer", ct))
{
    await hub.PublishAsync("wui.live",
        new Dictionary<string, string> { ["album.summer"] = JsonSerializer.Serialize(new { picture = "p1" }) },
        WebRealtimeAudience.User(member), cancellationToken: ct);
}
```

A field somebody is writing in is left alone when news comes.

## Security headers

Nothing has to be changed for pictures from your own site. WebLogic's policy allows images from `'self'` and `data:`.
Pictures from another host are blocked by the browser until you allow that host, for the page that shows the album:

```csharp
builder.MapPage("/summer", SummerAsync).WithCsp(c => c.AddImageSource("https://pictures.example.com"));
```

or for the whole site with `security.headers.imageSources` in `config.weblogic.json`. The JSON addresses themselves must be
on your own site.

## Look

The colours, corners and type are the theme's. `--wui-album-side` on `.wui-album-view` is the width of the comments beside
a picture (24rem):

```css
.wui .wui-album-view { --wui-album-side: 28rem; }
```

Below 52rem the picture and the comments stand above each other, and the field to write in stays at the bottom.
