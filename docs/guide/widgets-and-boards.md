# Widgets and boards

Boxes people can fold, move and close, and pages they arrange themselves. Your layout needs `{ui_kit}`, and `{weblogic_scripts}` to save to the server.

Put your own JavaScript in a file of your site; WebLogic's Content-Security-Policy blocks inline scripts.

- [Widget](#widget)
- [Board](#board)
- [Shelf](#shelf)
- [Arrange](#arrange)
- [Drag and drop](#drag-and-drop)

## Widget

A frame with a head and buttons to fold, widen, fill the screen and close.

```html
<section data-wui="widget" id="climate" data-title="Climate" data-icon="thermometer">
  <p>21 degrees in the shop.</p>
</section>
```

The head is made from `data-title`; everything inside becomes the body.

| Attribute | What it does |
|---|---|
| `data-title` | The heading |
| `data-icon` | An icon before the heading |
| `data-level` | Heading level, default 2 (`<h2>`) |
| `data-tools` | Which buttons, from `fold wide full close` (default all) |
| `data-collapsed` | Folded |
| `data-wide` | Takes two columns on a board; `data-wide="all"` takes the whole row |
| `hidden` | Closed |
| `id` | Keep it stable: saving and restoring use it |

**Events.** Every change sends `wui:layout` with `detail: { id }` (it bubbles). Send `wui:open` to a closed widget to bring it back:

```js
document.getElementById('climate').dispatchEvent(new Event('wui:open'));
```

**Keyboard.** The buttons are normal buttons. Escape leaves full screen. Closing shows a message with "Undo". The "wide" button is hidden on screens narrower than 48rem.

**Without the script** you see the content, but no frame and no heading (the title is only in `data-title`). If the title matters then, put a heading in the content.

## Board

A grid of widgets that can be sorted.

```html
<div data-wui="board" id="home" data-remember="home">
  <section data-wui="widget" id="sales" data-title="Sales"><p>12,480 kr.</p></section>
  <section data-wui="widget" id="orders" data-title="Orders" data-wide><p>Four are waiting.</p></section>
</div>
```

Each widget gets a handle in its head. Only direct children with `data-wui="widget"` are sorted. Give every widget an `id`, or saved layouts cannot find it.

| Attribute | What it does |
|---|---|
| `data-wui="board"` | Makes the grid and the handles |
| `data-remember="name"` | Keeps order, folding, width and closed widgets in this browser |
| `data-save="/address"` | Sends the layout to your server when something changes |
| `data-locked` | Nothing can be moved |
| `id` | Needed for a [shelf](#shelf) |

**Events.** `wui:board`, `detail: { layout }`, after every change. `layout` is the list shown below.

**Keyboard.** Tab to the handle, then use the arrow keys to move the widget. Past the first or last place it goes into the next board inside the same [arrange](#arrange). With a mouse or finger, pull the handle.

**Without the script** the widgets' contents are shown one after the other.

### Saving on the server

With `data-save="/board/save"`, the kit sends `POST /board/save` with the whole list, in order:

```json
[
  { "id": "orders", "collapsed": false, "wide": true, "closed": false },
  { "id": "sales",  "collapsed": true,  "wide": false, "closed": false }
]
```

Any 2xx answer is fine; `204 No Content` is enough. On an error a warning is shown (using the problem's `detail` if there is one). The request goes through `WebLogic.http`, so it needs `{weblogic_scripts}`.

```csharp
// outside the method
public sealed record WidgetPlace(string Id, bool Collapsed, bool Wide, bool Closed);

// inside ContributeAsync
builder.MapApi("/board/save", async (request, ct) =>
{
    var layout = await request.ReadJsonAsync<List<WidgetPlace>>(ct);
    // check it, then store it for this user
    return WebResult.NoContent();
}, "POST").AllowAnonymous();
```

`data-save` does not read the layout back. To show it again, write the HTML in the saved order with `data-collapsed`, `data-wide` and `hidden`, or use [arrange](#arrange) with `data-layout`. (`AllowAnonymous` is only for the example; protect real data.)

## Shelf

A place that gets a button for each closed widget on a board.

```html
<div class="wui-row" data-wui-shelf="shelf-board"></div>
<div data-wui="board" id="shelf-board">
  <section data-wui="widget" id="notes" data-title="Notes" hidden><p>Ask about the oak.</p></section>
  <section data-wui="widget" id="wind" data-title="Wind"><p>7 m/s.</p></section>
</div>
```

| Attribute | On | What it does |
|---|---|---|
| `data-wui-shelf="board-id"` | any element | Filled with a button for every closed widget of that board |

The buttons are normal buttons; pressing one opens the widget. No events of its own. Without the script the shelf is empty.

## Arrange

People arrange a whole page themselves: move widgets between groups, name and add groups, then save.

```html
<div data-wui="arrange" id="my-page" data-name="overview" data-remember="overview">
  <section data-title="Today" id="today">
    <div data-wui="board">
      <section data-wui="widget" id="a-sales" data-title="Sales today"><p>12,480 kr.</p></section>
    </div>
  </section>
  <section data-title="This month" id="month">
    <div data-wui="board">
      <section data-wui="widget" id="a-goal" data-title="Goal"><p>68 %</p></section>
    </div>
  </section>
</div>
```

Each group is a direct `<section>` child with `data-title`, holding a board of widgets or a [drag list](#drag-and-drop). "Edit layout" unlocks the page. Undo takes one step back, Cancel all of them, Default shows the page as you wrote it. Nothing is kept before Save.

| Attribute | What it does |
|---|---|
| `data-name` | Sent with the layout (default: the `id`) |
| `data-save="/address"` | Posts the layout as JSON |
| `data-remember="name"` | Keeps it in this browser instead, or as well |
| `data-layout='{...}'` | The saved layout, from your server, in the shape below |
| `data-default='{...}'` | The default, if it is not the HTML itself |
| `data-auto` | No button: always open, saves shortly after every change |
| `data-fixed` | Groups cannot change; only their contents move |

`<div data-wui-arrange-tools="my-page"></div>` elsewhere on the page receives the buttons; `my-page` is the `id` of the arrange element.

**Events.** `wui:arranged` after a save, `detail: { name, groups }`.

**Keyboard.** The handles of widgets and drag lists work as described for [board](#board) and [drag](#drag-and-drop). Ctrl+Z (Command+Z) undoes while editing.

**Without the script** the groups' contents are shown as written, without buttons or group headings (titles are in `data-title`).

### Server

`POST /layout` with:

```json
{
  "name": "overview",
  "groups": [
    { "id": "today", "title": "Today",
      "items": [ { "id": "a-sales", "collapsed": false, "wide": false, "closed": false } ] },
    { "id": "month", "title": "This month", "items": [] }
  ]
}
```

A 2xx answer means saved. On an error the page stays in editing with a message.

```csharp
// outside the method
public sealed record PlacedItem(string Id, bool Collapsed, bool Wide, bool Closed);
public sealed record PlacedGroup(string Id, string Title, List<PlacedItem> Items);
public sealed record PageLayout(string Name, List<PlacedGroup> Groups);

// inside ContributeAsync
builder.MapApi("/layout", async (request, ct) =>
{
    var layout = await request.ReadJsonAsync<PageLayout>(ct);
    // check it, then store it for this user
    return WebResult.NoContent();
}, "POST").AllowAnonymous();
```

To show a saved layout again, put the same JSON into `data-layout` when you render the page (HTML-encoded, as any attribute). Widgets that are not in it stay where you wrote them.

## Drag and drop

A list whose items can be pulled to another place, or to another list of the same group.

```html
<ul data-wui="drag" data-group="devices" data-list="kitchen" aria-label="Kitchen">
  <li data-id="lamp-1" data-kind="lamp">Lamp</li>
  <li data-id="fan-2" data-kind="fan">Fan</li>
</ul>
<ul data-wui="drag" data-group="devices" data-list="living" aria-label="Living room">
  <li data-id="tv-4" data-kind="tv">TV</li>
</ul>
```

Only children with `data-id` can be moved. `aria-label` is read out to people who use a screen reader.

Lists may stand in the items of other lists, such as blocks in blocks, all in one group. A press on an item of an inner list
takes only that item, and an item never goes into a list inside itself, by pointer or by keys. An inner list that does not
take the press (`data-locked`, or beside its `data-handle`) leaves it to the list around it.

| Attribute | On | What it does |
|---|---|---|
| `data-wui="drag"` | list | Makes its items movable |
| `data-list` | list | Its name in events (default: the `id`) |
| `data-group` | list | Items move between lists with the same group |
| `data-save="/address"` | list | Sends each drop to the server (the list dropped into, else the one left) |
| `data-accepts="order file"` | list | Which kinds it takes |
| `data-max="5"` | list | Most items |
| `data-copy` | list | Keeps its item; a copy goes to the other list |
| `data-zone` | element | Takes a drop without keeping it, such as a bin |
| `data-handle=".grip"` | list | Only this part can be pulled |
| `data-locked` | list | Nothing leaves |
| `data-id` | item | Required |
| `data-kind` | item | Used by `data-accepts` |
| `data-data` | item | Extra data, JSON or text, sent along |

**Events.**

- `wui:drag` when a pointer pull starts, `detail: { id, from }`. `preventDefault()` stops it.
- `wui:drop` on the list it lands in, `detail: { id, kind, data, from, to, index, before, order, copy, item }`. `preventDefault()` puts it back. In a zone, `index` is -1 and `order` is empty, and the item goes back unless you remove it.
- `wui:dropfailed` when `data-save` refused it or did not answer, after the item has gone back; the same `detail`, and `error`. Count again here if you counted on `wui:drop`.

**Keyboard.** Space picks up the focused item, arrows move it (Left and Right to another list), Space or Enter lets go, Escape puts it back.

A finger must rest a moment on the item before pulling, so the page can still be scrolled.

**Without the script** they are ordinary lists.

### Server

With `data-save="/devices/move"` the kit sends `POST /devices/move`:

```json
{ "id": "lamp-1", "kind": "lamp", "data": null, "from": "kitchen", "to": "living",
  "index": 1, "before": null, "order": ["tv-4", "lamp-1"], "copy": false }
```

Answer options:

| Answer | Result |
|---|---|
| `204`, or `{}` | Kept |
| `{ "message": "Moved" }` | Kept, with a message |
| `{ "ok": false, "message": "Not allowed" }` or an error status | Put back, with the message |
| `{ "remove": true }` (for a zone) | The item is removed |

Saving needs `{weblogic_scripts}`; without WebLogic's client nothing is sent.

```csharp
// outside the method
public sealed record Drop(string Id, string? Kind, string From, string To, int Index, string? Before, List<string> Order, bool Copy);

// inside ContributeAsync
builder.MapApi("/devices/move", async (request, ct) =>
{
    var drop = await request.ReadJsonAsync<Drop>(ct);
    if (drop is null) return WebResult.Json(new { ok = false, message = "Nothing to move." });
    return WebResult.Json(new { message = "Moved" });
}, "POST").AllowAnonymous();
```
