# Menus

Menus are built from plain lists. The script adds the buttons, roles and keys.

Your layout needs `{ui_kit}`, and `{weblogic_scripts}` for partial page loading. Add `data-wui="..."` to say what an element is.

- [Dropdown](#dropdown)
- [Page menus (nav)](#page-menus-nav)
- [Groups](#groups)
- [Panels](#panels)
- [Levels fetched from the server](#levels-fetched-from-the-server)
- [Button menu](#button-menu)
- [Right-click menu](#right-click-menu)
- [Command palette](#command-palette)
- [Partial pages and data-current](#partial-pages-and-data-current)

## Dropdown

A button with a menu under it, with submenus up to five levels.

```html
<button class="wui-button" type="button" data-wui="dropdown">Export</button>
<ul>
  <li><button type="button" data-icon="file" data-keys="Ctrl P">PDF</button></li>
  <li><button type="button">Excel</button></li>
  <li><hr></li>
  <li><span>Send to</span>
    <ul>
      <li><button type="button">Anna</button></li>
      <li><button type="button">Bo</button></li>
    </ul>
  </li>
</ul>
```

The list must come right after the button. `<li><hr></li>` draws a line and `<li><strong>Heading</strong></li>` names a group. A `<span>` with a list inside opens a submenu.

| Attribute | On | What it does |
|---|---|---|
| `data-wui="dropdown"` | the button | Turns the next list into its menu |
| `data-src` | the button, with an empty `<ul></ul>` after it | Fetches the whole menu when opened (see [fetched levels](#levels-fetched-from-the-server)) |
| `data-src` | an entry | Fetches its submenu when opened |
| `data-icon` | an entry | Adds an icon, for example `file` |
| `data-keys` | an entry | Shows a shortcut such as `Ctrl S`. It only shows the text; your code must handle the key |
| `aria-checked="true/false"` | an entry | The entry can be switched on and off |
| `role="menuitemradio"` with `aria-checked` | an entry | One of several |
| `data-value` | an entry | The value sent with the event |

Two-line entries, placement, offset, auto-close and the `wui:show` and `wui:hide` events are in [Windows and panels](windows.md#menus).

**Events.** `wui:choose` is sent from the chosen entry and bubbles. `detail` is `{ value, checked }`. `value` is the entry's `value` or `data-value`, else its text. Entries that open a submenu send nothing. Put your script in a file of your site, not inline, because WebLogic's Content-Security-Policy blocks inline scripts.

```js
document.addEventListener('wui:choose', ({ target, detail }) => console.log(detail.value, detail.checked));
```

**Keyboard.** Enter, Space or Down on the button opens (Up opens at the last entry). Up, Down, Home, End move. Right opens a submenu; Left or Escape goes back. Escape on the first level closes. Typing a letter jumps to an entry. Tab closes. In right-to-left pages Left and Right are swapped.

**Without the script** you see the button and the nested list, all open.

Under 36rem a level takes its parent's place, with Back on top. `data-wui-submenu="click"` opens levels by press only, and
`data-wui-submenu-delay="160"` sets how long the pointer rests.

## Page menus (nav)

A site menu built from lists inside lists, up to five levels.

```html
<nav aria-label="Main">
  <ul data-wui="nav" data-look="bar" id="main-menu">
    <li><a href="/">Home</a></li>
    <li><a href="/shop">Shop</a>
      <ul>
        <li><a href="/shop/tables">Tables</a></li>
        <li><a href="/shop/chairs">Chairs</a></li>
      </ul>
    </li>
    <li><span>Help</span>
      <ul><li><a href="/contact">Contact</a></li></ul>
    </li>
  </ul>
</nav>
```

A link that has a list keeps working as a link, and gets a small button beside it that opens the list. An entry with no address is a `<span>` or `<button>`.

The look is chosen with `data-look`:

| `data-look` | What you get |
|---|---|
| `bar` (default) | Links side by side, each with a panel that drops down |
| `mega` | Like `bar`, but a panel is wide and shows two levels at once |
| `side` | Standing, opens and closes in place |
| `fly` | Standing, the next level opens beside it |
| `drill` | One level at a time, sliding, with a way back |
| `rail` | Icons only, the rest flies out. Give each top entry an icon class such as `class="wui-icon-home"` |

| Attribute | On | What it does |
|---|---|---|
| `data-wui="nav"` | the top `<ul>` | Makes it a menu |
| `data-look` | the top `<ul>` | The look, see above |
| `data-narrow` | the top `<ul>` | What to do below 48rem wide. By default `bar`, `mega`, `fly`, `rail` and `drill` become `drill` behind one "menu" button, and `side` stays `side`. Set another look name, or `off` to keep the wide look |
| `aria-current="page"` | a link | The current page. In `side` the way to it opens by itself |
| `data-more` | the top `<ul>` | `bar` and `mega` only: keep one line, see [long bars](#long-bars) |
| `data-wui-keep` | a top `<li>` | With `data-more`: this entry never moves |
| `data-src`, `data-panel` | an entry | See below |
| `aria-label` | the top `<ul>` | Names the button shown on a narrow screen |

**Events.** None of its own.

**Keyboard.** Tab reaches the entries. In `bar` and `mega` the top row moves with Left and Right, and Down opens. In the standing looks Up and Down move, Right opens and Left goes back. Escape closes one level, Home and End jump, and a letter jumps to an entry.

**Closed lists.** A list that is not open stays hidden, in every look and also in a `wui-navbar`.

**Mouse.** Pointing at an entry opens it after a short moment, except in `side` and `drill`, where you click.

**Without the script** all the lists are simply there, one inside the other.

## Long bars

A bar with more entries than there is room for wraps onto more lines. With `data-more` it stays on one, and what has no room
moves into a last entry, "More", with its lists, and comes back when there is room:

```html
<nav class="wui-navbar" aria-label="Main">
  <a class="wui-brand" href="/">Harbour</a>
  <ul class="wui-nav" data-wui="nav" data-look="bar" data-more>
    <li><a href="/">Home</a></li>
    <li><a href="/shop">Shop</a><ul><li><a href="/shop/tables">Tables</a></li></ul></li>
    <li><a href="/orders">Orders</a></li>
    <li data-wui-keep><a href="/help">Help</a></li>
  </ul>
</nav>
```

Entries go from the end; the first one stays, and so does every `<li data-wui-keep>`. If even those do not fit, the bar takes a
second line. An element of your own around the list, inside a flex line, needs `min-width: 0` to be allowed to shrink.
`data-more="Other"` changes the word. On a narrow screen the menu slides as usual, with everything in it.

## Groups

A `<strong>` followed by a list is a group: a name over entries that are always visible.

```html
<ul data-wui="nav" data-look="side" id="shop-menu">
  <li><strong>Shop</strong>
    <ul>
      <li><a href="/orders">Orders <span class="wui-badge">12</span></a></li>
      <li><a href="/customers">Customers</a></li>
    </ul>
  </li>
  <li><strong data-fold="closed">Money</strong>
    <ul><li><a href="/invoices">Invoices</a></li></ul>
  </li>
</ul>
```

| Attribute | On | What it does |
|---|---|---|
| `data-fold` | the `<strong>` | People can fold the group |
| `data-fold="closed"` | the `<strong>` | Folded from the start |

The folded state is kept in the browser if the menu's `<ul>` has an `id`. A group with the current page in it is never folded at the start. The fold button works with Enter and Space. Without the script the name and its list are both shown.

## Panels

A `<div>` in an entry (instead of a list) is a panel with any content: text, a form, pictures.

```html
<ul data-wui="nav" data-look="bar">
  <li><span>Visit us</span>
    <div data-size="small">
      <p class="wui-menu-title">Come by</p>
      <p>Quay 4, open every day.</p>
    </div>
  </li>
  <li><span data-panel="/menu/news">News</span></li>
</ul>
```

| Attribute | On | What it does |
|---|---|---|
| `data-size="small"` | the `<div>` | As wide as its button needs, not as wide as the menu |
| `data-panel="/address"` | the entry | Fetches the panel the first time it is opened |

The server is asked with `GET /menu/news`. It can answer with **HTML** (a page fragment of your own site) or **JSON**:

```json
{
  "title": "From the harbour",
  "cards": [
    { "title": "New quay", "text": "Opens in May.", "badge": "News", "date": "May 3",
      "image": "/img/quay.jpg", "href": "/news/quay" }
  ],
  "links": [ { "text": "All courses", "href": "/courses" } ],
  "more": { "text": "All news", "href": "/news" }
}
```

Only `cards` items need a `title`; everything else is optional.

```csharp
builder.MapApi("/menu/news", (_, _) => ValueTask.FromResult<WebResult>(WebResult.Json(new
{
    title = "From the harbour",
    cards = new[] { new { title = "New quay", text = "Opens in May.", href = "/news/quay" } },
    more = new { text = "All news", href = "/news" }
}))).AllowAnonymous();
```

Or return a theme template without its layout:

```csharp
builder.MapPage("/menu/news", (_, _) => ValueTask.FromResult<WebResult>(WebResult.Fragment("templates/menu-news", null))).AllowAnonymous();
```

HTML is put in through `WebLogic.dom`, which takes out scripts and event attributes. If WebLogic's client is not on the page, the browser must have `setHTML`.

While it loads, grey cards are shown. If it fails there is a "Try again" button. Without the script, a `<div>` written in the page is shown, and a `data-panel` entry shows only its name.

## Levels fetched from the server

An entry with `data-src` and no list of its own gets its list when it is opened.

```html
<ul data-wui="nav" data-look="side">
  <li><span data-src="/menu/customers">Customers</span></li>
</ul>
```

The server is asked with `GET /menu/customers`, with `Accept: application/json`. The answer is a list, or `{ "items": [...] }`:

```json
[
  { "heading": "Recent", "items": [ { "text": "Café Nord", "href": "/customers/7" } ] },
  { "divider": true },
  { "text": "Lund Møbler", "badge": 3, "src": "/menu/customers/12" }
]
```

| Field | Meaning |
|---|---|
| `text` | The words shown (always as plain text) |
| `href` | Makes it a link. Only `http`, `https`, `mailto`, `tel` and `file` addresses are used |
| `src` | Its own next level is fetched when opened |
| `items` | A submenu sent right away |
| `icon` | An icon name, small letters only |
| `badge` | A number or word beside the text |
| `current` | `true` marks it as the current page |
| `value` | Sent with the dropdown's `wui:choose` |
| `heading` | With `items`, a group |
| `divider` | `true` draws a line |

```csharp
builder.MapApi("/menu/customers", (_, _) => ValueTask.FromResult<WebResult>(WebResult.Json(new object[]
{
    new { text = "Lund Møbler", badge = 3, src = "/menu/customers/12" },
    new { text = "Café Nord", href = "/customers/7" }
}))).AllowAnonymous();
```

The same works on a dropdown:

```html
<button class="wui-button" type="button" data-wui="dropdown" data-src="/menu/customers">Customers</button>
<ul></ul>
```

A failed request shows "Try again". Without the script these entries show only their name.

## Button menu

A simple popover of commands: one level, no submenus.

```html
<button class="wui-button wui-line" type="button" popovertarget="row-menu" data-wui="menu">Actions</button>
<div class="wui-menu" id="row-menu" popover>
  <button type="button" class="wui-icon-edit">Edit</button>
  <hr>
  <button type="button" class="wui-danger wui-icon-trash">Delete</button>
</div>
```

| Attribute | On | What it does |
|---|---|---|
| `data-wui="menu"` | the button | Adds roles, arrow keys and focus |
| `popovertarget="id"` | the button | Which popover to open. Several buttons may share one |

Placement, auto-close and forms in a menu are in [Windows and panels](windows.md#menus).

**Events.** `wui:show`, `wui:shown`, `wui:hide` and `wui:hidden` from the button; for choices listen for `click` on the buttons. **Keyboard.** Enter, Space or Down opens. Up, Down, Home, End and letters move. Escape or Tab closes. **Without the script** the browser still opens and closes the popover, without arrow keys.

## Right-click menu

A menu that opens where the right mouse button is pressed.

```html
<div data-wui="context" data-menu="file-menu" tabindex="0">Right-click here</div>
<div class="wui-menu" id="file-menu" popover>
  <button type="button">Open</button>
  <button type="button">Rename</button>
</div>
```

| Attribute | On | What it does |
|---|---|---|
| `data-wui="context"` | the area | Takes over its context menu |
| `data-menu="id"` | the area | The menu to show. Several areas may share one |

**Events.** None of its own; listen for `click` on the buttons. **Keyboard.** Give the area `tabindex="0"`; then the menu key or Shift+F10 opens the menu. Arrows, Home and End move, Escape closes. **Without the script** the browser's own menu appears. Keep `popover` on the menu so it stays hidden.

## Command palette

A dialog with a search field and links. Ctrl+K (or Command+K) opens it, typing filters, Enter goes there.

```html
<button class="wui-button wui-line" type="button" commandfor="find" command="show-modal">Find <kbd>Ctrl K</kbd></button>

<dialog class="wui-dialog wui-command" id="find" data-wui="command" aria-label="Find anything">
  <div class="wui-adorn wui-icon-search"><input class="wui-input" type="text" aria-label="Search" autofocus></div>
  <ul>
    <li><a class="wui-option" href="/">Overview<small>Page</small></a></li>
    <li><a class="wui-option" href="/order">New order<small>Action</small></a></li>
  </ul>
</dialog>
```

| Attribute | On | What it does |
|---|---|---|
| `data-wui="command"` | the `<dialog>` | Makes it searchable. It needs one `<input>` and one `<ul>` |
| `data-wui-key` | the `<dialog>` | Another letter than `k`, in small letters |

Entries are `<a>` or `<button>` in the list. Every typed word must be in the entry's text, in any order.

**Events.** None of its own; a button entry sends a normal `click`. **Keyboard.** Ctrl+K opens and closes, Up and Down move, Enter chooses, Escape closes. **Without the script** the button still opens the dialog (in browsers that know `commandfor`), and you see all the links.

## Partial pages and data-current

WebLogic can load the next page into a part of the current one. Mark that part with `data-wl-shell` in your layout and put menus outside it. Add `data-current` to a menu, or to any element around links, and the kit keeps `aria-current="page"` on the right link, also after a partial load.

```html
<nav aria-label="Main">
  <ul class="wui-nav" data-current>
    <li><a href="/">Overview</a></li>
    <li><a href="/orders">Orders</a></li>
  </ul>
</nav>
<main data-wl-shell>{renderbody}</main>
```

| Attribute | On | What it does |
|---|---|---|
| `data-current` | a menu or any box with links | Marks the link to the shown page |
| `data-wl-shell` | your page's content area | WebLogic swaps only this part |
| `data-wl-nav="off"` | a link or a box around links | Load these pages in full |

The page `/orders/1048` also marks `/orders`; the closest link wins. The query string is ignored. Links that start with `#` and links to other sites are left alone. There are no events of the kit's own here, and no special keys.

**Without the script** links load whole pages. Nothing is marked unless your template writes `aria-current="page"` itself.

## Notifications

A bell with the number of unread ones. It rings, and the number pops, when more arrive.

As a sign only, on a link:

```html
<a data-wui="bell" href="/inbox" data-count="3" data-live="inbox.count">Messages</a>
```

As a menu, on a button. The list is fetched when it is opened:

```html
<button type="button" data-wui="bell" data-src="/notes" data-read="/notes/read" data-live="notes" data-all="/inbox">Notifications</button>
```

| Attribute | What it does |
|---|---|
| `data-src` | Answers `{ "count": 2, "items": [ … ] }`, or only the list |
| `data-read` | Gets `{ "ids": ["1"] }` when one is pressed, or `{ "all": true }` |
| `data-count` | The number before anything is fetched |
| `data-live` | A number is the new count; JSON text with a `title` is a notification that has just come; other text fetches the list again |
| `data-icon` | Another icon than the bell, such as `mail` |
| `data-toast` | Also shows what arrives as a message |
| `data-all` | A link at the bottom to all of them |

An item is `{ "id", "title", "text", "icon", "tone", "href", "at", "read" }`. Tones are `success`, `info`, `warning` and `danger`. A message shows one icon, its `icon` (`info` when it has none).

```csharp
builder.MapApi("/notes", (_, _) => ValueTask.FromResult<WebResult>(WebResult.Json(new
{
    count = 1,
    items = new[] { new { id = "1", title = "Order 1048 is paid", icon = "money", tone = "success", at = DateTimeOffset.UtcNow, read = false } }
}))).AllowAnonymous();
builder.MapApi("/notes/read", (_, _) => ValueTask.FromResult<WebResult>(WebResult.NoContent()), "POST").AllowAnonymous();
```

Use `RequireAuthenticated()` instead of `AllowAnonymous()` for real notifications. From code: `element.dispatchEvent(new CustomEvent('wui:bell', { detail: { title: 'Hello' } }))`. The event `wui:read` says which were read.
**Keyboard:** Enter opens, Tab goes through the entries, Escape closes. **Without the script** the link or button shows its text.

## User menu and settings

A menu under a person's avatar, and their settings in a window over the blurred page.

```html
<button type="button" class="wui-user-button" popovertarget="user-menu" data-wui="menu" aria-label="Anna Berg, account">
  <span class="wui-avatar" aria-hidden="true">AB</span>
</button>
<div class="wui-menu wui-user-menu" id="user-menu" popover aria-label="Account">
  <div class="wui-user-head"><span class="wui-avatar" aria-hidden="true">AB</span><strong>Anna Berg</strong><small>anna@example.com</small></div>
  <button type="button" class="wui-icon-user" commandfor="account" command="show-modal" data-tab="profile">Profile</button>
  <button type="button" class="wui-icon-shield" commandfor="account" command="show-modal" data-tab="privacy">Privacy</button>
</div>

<dialog data-wui="settings" id="account" aria-label="Your settings">
  <section data-title="Profile" data-icon="user" id="profile">
    <form data-save="/account/profile" class="wui-stack">
      <label class="wui-stack">Name<input class="wui-input" name="name" value="Anna Berg" required></label>
    </form>
  </section>
  <section data-title="Privacy" data-icon="shield" id="privacy">
    <form data-save="/account/privacy">
      <label class="wui-setting"><span><strong>Show my profile</strong><small>Colleagues can see it</small></span>
        <input class="wui-box wui-switch" type="checkbox" role="switch" name="visible" checked></label>
    </form>
  </section>
</dialog>
```

The tabs are made from the sections. A form with `data-save` shows **Save** and **Undo** as soon as something differs, sends its
fields as JSON (a box is `true` or `false`; several boxes with one name are the list of ticked values; hidden fields go along),
and closing with unsaved changes asks first. Password fields are emptied after saving. A control with
`data-look="theme"`, `"scheme"` or `"size"` changes the look at once. Controls that save by themselves (`data-wl-save`,
`data-wui-send`) and fields with `data-unwatched`, such as a file, are left alone. After a save: the event `wui:settings` with
`{ name, values }`.

```csharp
builder.MapApi("/account/privacy", async (request, cancellationToken) =>
{
    var values = await request.ReadJsonAsync<Dictionary<string, object>>(cancellationToken);
    // check and store them for the signed-in person
    return WebResult.NoContent();
}, "POST").RequireAuthenticated();
```

Check everything on the server: who the person is, which names are allowed and what values they may have.
**Keyboard:** arrows move between tabs, Enter in a field saves, Escape closes. **Without the script** the window still opens (in
browsers that know `commandfor`) and shows all sections under each other; nothing is saved by the kit then.

### The picture

```html
<input type="file" data-wui="portrait" name="picture" accept="image/*" aria-label="Your picture"
       data-src="/me.jpg" data-name="Anna Berg" data-save="/account/picture" data-remove="/account/picture/remove" data-show="me">
<span class="wui-avatar" data-wui-portrait="me"><img src="/me.jpg" alt=""></span>
```

A round picture that is pressed to choose another. The browser cuts it to a square from the middle and makes it small
(`data-size`, 320 pixels), shows it at once, and posts it to `data-save` as `multipart/form-data` under the field's name. Every
element with `data-wui-portrait` equal to `data-show` takes it too. Without a picture the first letters of `data-name` stand
there. Without `data-save` the small picture goes along with the form around it. Event: `wui:portrait` with `{ url }`.
The server must check what it gets (size, type and the bytes themselves) and store it for the signed-in person only.
**Without the script** it is an ordinary file field.
