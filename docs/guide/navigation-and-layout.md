# Navigation and layout

Tabs, top bars, page layout, tables and the windows that open over a page. Your layout needs `{ui_kit}`.

- [Tabs](#tabs)
- [Navbar](#navbar)
- [Links that fit](#links-that-fit)
- [Scroll spy](#scroll-spy)
- [Layout classes](#layout-classes)
- [Tables](#tables)
- [Dialogs and drawers](#dialogs-and-drawers)
- [Bottom sheet](#bottom-sheet)
- [Toasts](#toasts)
- [Cards](#cards)

## Tabs

Show one section at a time.

```html
<nav class="wui-tabs" data-wui="tabs" aria-label="Order">
  <a class="wui-tab" href="#details">Details</a>
  <a class="wui-tab" href="#history">History</a>
</nav>
<div id="details">The details.</div>
<div id="history">The history.</div>
```

Each tab is a link to the `id` of its section.

| Attribute or class | What it does |
|---|---|
| `data-wui="tabs"` | Turns the links into real tabs |
| `href="#id"` | The section the tab shows |
| `wui-tabs-line`, `-pill`, `-folder`, `-block` | A look (the theme has its own default) |
| `wui-tabs-standing` | Tabs stand under each other. Wrap the tabs and sections in `<div class="wui-tabs-beside">` to put them side by side |
| `wui-tabs-fill`, `-middle`, `-end`, `-under` | Fill the row, centre, align at the end, icon above the words |

**Events and live values.** None. If the address holds `#history`, or `#something` inside that section, that tab opens. A link elsewhere on the page to it does the same.

**Keyboard.** Left and Right move between tabs (Up and Down when standing), Home and End jump. The chosen tab opens as you move.

**Without the script** they are ordinary links and all sections are shown.

For tabs that load other pages, write `aria-current="page"` on the current link:

```html
<nav class="wui-tabs wui-tabs-line" data-wui="tabs" aria-label="Order">
  <a class="wui-tab" href="/order/details">Details</a>
  <a class="wui-tab" href="/order/history" aria-current="page">History</a>
</nav>
```

They stay ordinary links. With `data-wui="tabs"`, a row too long for its place brings the current tab into view (the row
moves, the page does not), and an edge where it goes on fades. Without `data-wui` the row only scrolls.

## Navbar

A bar with your name and links.

```html
<nav class="wui-navbar" aria-label="Main">
  <a class="wui-brand" href="/">Harbour</a>
  <ul class="wui-nav" data-current>
    <li><a href="/orders">Orders</a></li>
    <li><a href="/customers">Customers</a></li>
  </ul>
</nav>
```

It is CSS only. `data-current` marks the current page (see [menus](menus.md#partial-pages-and-data-current)). Links wrap onto more lines when there is no room. No events. Keyboard is the normal Tab and Enter. It looks the same without the script, except that nothing marks the current page.

To hide the links behind a button on narrow screens (below 48rem), put the list in a `<details>`:

```html
<nav class="wui-navbar" aria-label="Main">
  <a class="wui-brand" href="/">Harbour</a>
  <details>
    <summary class="wui-button wui-line">Menu</summary>
    <ul class="wui-nav"><li><a href="/orders">Orders</a></li></ul>
  </details>
</nav>
```

On wide screens the links are always shown and the button is hidden.

A [page menu](menus.md#long-bars) (`data-wui="nav"`) with lists has its own "More": `data-more`.

## Links that fit

Links with no room move into a "More" menu, and come back when there is room.

```html
<nav class="wui-navbar" aria-label="Main">
  <a class="wui-brand" href="/">Harbour</a>
  <ul class="wui-nav" data-wui="fit">
    <li><a href="/today">Today</a></li>
    <li><a href="/orders">Orders</a></li>
    <li><a href="/customers">Customers</a></li>
    <li><a href="/products">Products</a></li>
  </ul>
</nav>
```

`data-wui="fit"` goes on the `<ul>`. [Its attributes and the `wui:fit` event](variants.md#links-that-do-not-fit). The "More" button works with Enter and Space, and its links are reached with Tab. Unless told otherwise the first link stays in the row. **Without the script** the links wrap (inside a navbar).

## Scroll spy

Marks the link of the section being read.

```html
<nav aria-label="On this page">
  <ul class="wui-nav" data-wui="spy">
    <li><a href="#intro">Intro</a></li>
    <li><a href="#prices">Prices</a></li>
  </ul>
</nav>
<section id="intro"><h2>Intro</h2></section>
<section id="prices"><h2>Prices</h2></section>
```

`data-wui="spy"` goes on the list. The current link gets `aria-current="location"`. [Its settings and the `wui:activate` event](variants.md#contents-that-follow). **Without the script** the links still jump to their sections; nothing is marked.

## Layout classes

These are CSS only: no script, events or keys, and they look the same without the script.

| Class | What it does |
|---|---|
| `wui-stack` | Things under each other, with a gap |
| `wui-row` | Things side by side, wrapping |
| `wui-spread` | With `wui-row`: pushes things apart |
| `wui-grid` | As many equal columns as fit (at least 14rem each) |
| `wui-split` | Two columns (3 to 2) on wide screens, one on narrow |
| `wui-page-head` | A title and its buttons at the top of a page |
| `wui-scroll` | Something wide scrolls sideways inside its box |
| `wui-app`, `wui-side`, `wui-top`, `wui-main` | The page frame: side column, top bar, content |

```html
<div class="wui-grid">
  <div class="wui-card"><div class="wui-card-body">One</div></div>
  <div class="wui-card"><div class="wui-card-body">Two</div></div>
</div>
```

To change the smallest column width, set `--wui-min` in your theme's stylesheet (WebLogic's Content-Security-Policy may block inline `style`):

```css
.my-small-grid { --wui-min: 10em; }
```

For columns with spans, containers and breakpoints, see [Layout](layout.md).

## Tables

`wui-table` styles a table. `wui-table-stack` turns each row into a small card on a phone. `data-wui="table"` adds "select all", ranges and a count.

```html
<p><span data-wui-count="orders">0</span> chosen</p>
<table class="wui-table wui-table-stack" id="orders" data-wui="table">
  <thead>
    <tr>
      <th scope="col"><input class="wui-box" type="checkbox" aria-label="All orders"></th>
      <th scope="col">Order</th>
      <th scope="col" class="wui-end">Amount</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><input class="wui-box" type="checkbox" name="id" value="1048" aria-label="Order 1048"></td>
      <td data-label="Order">1048</td>
      <td data-label="Amount" class="wui-end">12,400</td>
    </tr>
    <tr>
      <td><input class="wui-box" type="checkbox" name="id" value="1049" aria-label="Order 1049"></td>
      <td data-label="Order">1049</td>
      <td data-label="Amount" class="wui-end">3,980</td>
    </tr>
  </tbody>
</table>
```

The row checkbox must be in the first cell. The "all" checkbox is the one in `<thead>`.

| Attribute or class | What it does |
|---|---|
| `data-wui="table"` | Selection behaviour |
| `data-wui-count="tableId"` | Any element; shows how many rows are chosen. The table needs that `id` |
| `data-label="..."` | On a `<td>`: its name on a phone (with `wui-table-stack`) |
| `wui-table-wrap` | A box around a wide table, to scroll sideways |
| `wui-end` | Aligns a cell to the end |
| `aria-sort="ascending/descending"` on `<th>` with a link | Shows the sort arrow. Sorting itself is done by your server |

**Events.** `wui:selection` from the table, `detail: { count }`, after a change. Rows that are `hidden`, or whose box is disabled, are not counted or selected by "all".

**Keyboard.** Checkboxes work as usual (Space). Shift+click selects a range.

**Without the script** the checkboxes work one by one, and the count does not change.

## Dialogs and drawers

A window over the page. A drawer slides in from the side. Use the browser's own `<dialog>`.

```html
<button class="wui-button" type="button" commandfor="send" command="show-modal">Send</button>

<dialog class="wui-dialog" id="send" aria-labelledby="send-title">
  <div class="wui-dialog-head">
    <h2 id="send-title">Send it today?</h2>
    <button class="wui-close" type="button" commandfor="send" command="close" aria-label="Close"></button>
  </div>
  <div class="wui-dialog-body">The van leaves at 15:00.</div>
  <div class="wui-dialog-foot">
    <button class="wui-button wui-line" type="button" commandfor="send" command="close">Not yet</button>
    <button class="wui-button" type="button" commandfor="send" command="close">Send it</button>
  </div>
</dialog>
```

For a drawer, add `wui-drawer`: `<dialog class="wui-dialog wui-drawer" ...>`. `wui-divided` adds lines under the head and over the foot.

| Attribute | What it does |
|---|---|
| `commandfor="id"` and `command="show-modal"` or `"close"` | Opens and closes without code. The kit fills in for browsers that do not know it |

**Events.** `wui:show`, `wui:shown`, `wui:hide` and `wui:hidden`, besides the browser's own such as `close`. From your own script: `wui.dialog.open('send')`, `wui.dialog.close('send')` and `wui.use('send')`. Sizes, full screen, outside clicks, drawer edges and the rest are in [Windows and panels](windows.md#dialogs).

**Keyboard.** Escape closes. In a modal dialog the focus stays inside.

**Without the script** the buttons work in browsers that know `commandfor`.

## Bottom sheet

A dialog that comes up from the bottom and can be pulled down to close. Good on phones.

```html
<button class="wui-button" type="button" commandfor="more" command="show-modal">More</button>
<dialog data-wui="sheet" id="more" aria-labelledby="more-title">
  <div class="wui-dialog-head"><h2 id="more-title">More</h2></div>
  <div class="wui-dialog-body">Choose something.</div>
</dialog>
```

`data-wui="sheet"` goes on the `<dialog>`; the script adds the classes and the handle. No attributes or events of its own. **Keyboard.** Escape closes; the handle is a button (Enter closes). **Without the script** it is a plain, unstyled dialog without a handle.

## Toasts

A short message in the corner. There is no HTML to write; call it from your own script file or send it from the server.

```js
wui.notify('Saved', { tone: 'success', action: { text: 'Undo', run() { /* your code */ } } });
```

| Option | What it does |
|---|---|
| `tone` | `info` (default), `success`, `warning`, `danger`, `primary`, `neutral` |
| `duration` | Milliseconds, default 6000. `0` stays until closed |
| `action` | `{ text, run }` adds a button |

`title` adds a heading and `place` (such as `top-end`) moves it; toasts can also be [written in the page](windows.md#toasts). A toast waits while it is pointed at or focused. It is read by screen readers. Keyboard: Tab to its buttons. Inside an open modal dialog the message is shown in the dialog. Without the script there are no toasts.

When WebLogic's client is on the page, its toasts use these too. A server answer can send one, for example to a `data-wl-action` button:

```html
<button class="wui-button" type="button" data-wl-action="/orders/send">Send</button>
```

```csharp
builder.MapPage("/orders/send", (_, _) => ValueTask.FromResult<WebResult>(
    WebResult.Commands(WebCommand.Toast("The order is sent.", "success"))), "POST").AllowAnonymous();
```

The answer is a list of commands, made by `WebResult.Commands`.

## Cards

A box for one thing.

```html
<section class="wui-card">
  <div class="wui-card-head"><h2>Orders</h2></div>
  <div class="wui-card-body">Four are waiting.</div>
  <div class="wui-card-foot"><a href="/orders">All orders</a></div>
</section>
```

| Class | What it does |
|---|---|
| `wui-card` | The box |
| `wui-card-head`, `wui-card-body`, `wui-card-foot` | Its parts, all optional |
| `wui-divided` | Lines between head, body and foot |
| `wui-stat` | A label and a big number: `<dl class="wui-stat"><dt>Sales</dt><dd>12,480</dd></dl>` |

CSS only: no events or keys, and it looks the same without the script.

## How a window arrives, and what is behind it

On any `<dialog>` of the kit:

```html
<dialog class="wui-dialog" data-wui-enter="zoom" data-wui-blur="strong">…</dialog>
```

| Attribute | Values |
|---|---|
| `data-wui-enter` | `fade`, `zoom`, `rise`, `drop`, `slide`, `flip`, `bounce`, `unfold` |
| `data-wui-blur` | `none`, `dim`, `soft`, `strong`, `frost`, `tint` |

Nothing moves for people who ask for less motion, and nothing is blurred for people who ask for less transparency.

### A device's own settings

`data-settings="id"` on a tile adds a gear that opens that dialog; pressing the gear does not switch the device.

```html
<label data-wui="tile" data-icon="bulb" data-settings="lamp-settings"><input type="checkbox"> Ceiling lamp</label>
<dialog data-wui="settings" class="wui-settings-small" id="lamp-settings" aria-label="Ceiling lamp">
  <section data-title="Light" id="light"><form data-save="/devices/lamp">…</form></section>
</dialog>
```
