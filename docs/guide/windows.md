# Windows and panels

What opens and closes: collapse, toggler, dialogs, drawers, menus, popovers, tooltips and toasts. All of them are in the
gallery and the demo under **Windows and panels**, with **Copy code** on every example.

- [Methods and events](#methods-and-events)
- [Collapse](#collapse)
- [Toggler](#toggler)
- [Dialogs](#dialogs)
- [Drawers](#drawers)
- [Menus](#menus)
- [Popovers](#popovers)
- [Tooltips](#tooltips)
- [Toasts](#toasts)

## Methods and events

`wui.use(target)` gives an element's instance and makes it if need be; `wui.get(target)` gives the one it already has, or
`null`. A target is an element, an id, `#id` or a selector. The second argument is the kind, needed only when the element
does not say it itself: `wui.use(button, 'popover', { content: 'Hello' })`.

```js
await wui.use('#ask').show(); // resolves when it has arrived
wui.use('#more', 'collapse').toggle();
```

| Kind | On | Methods |
|---|---|---|
| `collapse` | the `.wui-collapse` | `show`, `hide`, `toggle`, `dispose`, `isShown` |
| `toggler` | the button | `toggle(on)`, `dispose` |
| `dialog`, `drawer` | the `<dialog class="wui-dialog">` | `show`, `hide(value)`, `toggle`, `dispose`, `isShown` |
| `menu` | the button | `show`, `hide`, `toggle`, `update`, `isShown` |
| `popover`, `tooltip` | the button | `show`, `hide`, `toggle`, `update`, `enable`, `disable`, `toggleEnabled`, `setContent`, `dispose`, `isShown` |
| `toast` | the `.wui-toast` | `show`, `hide`, `toggle`, `dispose`, `isShown` |

`show`, `hide` and `toggle` return a promise: `true` when it happened, `false` when there was nothing to do or a listener
refused. The toggler's `toggle` answers at once.

The events bubble, and `detail.kind` says which part sent them.

| Event | When | Can be refused with `preventDefault()` |
|---|---|---|
| `wui:show` | before it opens | yes |
| `wui:shown` | when it has arrived | |
| `wui:hide` | before it closes | yes |
| `wui:hidden` | when it has gone | |
| `wui:hide-prevented` | a dialog ignored Escape or a click outside (`detail.by`) | |
| `wui:toggle`, `wui:toggled` | before and after a toggler | `wui:toggle` |

Menus, popovers and tooltips send them from their button. Put your script in a file of your site; WebLogic's
Content-Security-Policy blocks inline scripts.

```js
document.addEventListener('wui:hide', (event) => {
  if (event.target.id === 'editor' && unsaved) event.preventDefault();
});
```

Code that calls the browser's own `close()`, `showModal()` or `hidePopover()` goes past the question: there is then no
`wui:show` or `wui:hide` to refuse, only `wui:shown` (for dialogs, in browsers that report it) and `wui:hidden`. The
bottom sheet's handle and the command palette close this way.

One limit comes from the browser: Escape pressed twice in a row without anything in between closes a modal dialog even
when `wui:hide` refused it. A dialog that must stay gets `closedby="none"`.

## Collapse

```html
<button class="wui-button" type="button" data-wui="collapse" data-wui-target="#details">Details</button>
<div class="wui-collapse" id="details"><div class="wui-card"><div class="wui-card-body">…</div></div></div>
```

| Attribute or class | On | What it does |
|---|---|---|
| `data-wui="collapse"` | a button or link | Opens and closes the targets; it gets `aria-expanded` and `aria-controls` |
| `data-wui-target="selector"` | the trigger | What to open; several are allowed. A link may use its `href="#id"` |
| `wui-collapse` | the panel | Closed until opened. Put padding and borders on an element inside it |
| `wui-open` | the panel | Open from the start |
| `wui-across` | the panel | Grows sideways; the content is 18rem wide, or `--wui-across` |
| `wui-instant` | the panel | No movement |
| `data-wui-group="#parent"` | the panel | Opening one closes the others of the group inside that parent |
| `data-wui-hash` | the panel | An address ending in its `#id` opens it |

**Keyboard.** Enter or Space. **Without the script** every panel is open.

## Toggler

A button that switches a class or an attribute, on other elements or on itself.

```html
<button type="button" class="wui-button" data-wui="toggler" data-wui-target="#list" data-wui-class="wui-table-banded">Bands</button>
<button type="button" class="wui-button" data-wui="toggler" data-wui-target="#fields" data-wui-attribute="disabled">Lock</button>
```

| Attribute | What it does |
|---|---|
| `data-wui-target` | What to switch; without it, the button itself |
| `data-wui-class` | Class names to switch on and off |
| `data-wui-attribute` | An attribute instead of a class. `aria-*` without a value goes between `true` and `false`; others are added and removed |
| `data-wui-value` | The value the attribute gets |

Only `class`, `hidden`, `disabled`, `open`, `inert`, `readonly`, `aria-*` and your own `data-*` can be switched. Nothing
that loads, sends or unlocks.

A button with `aria-pressed` follows what it switched. `id`, `style`, event handlers, addresses (`href`, `src`, `action`
and the like) and the kit's own `data-wui` attributes are never switched.

## Dialogs

A dialog is the browser's `<dialog>` with `wui-dialog`; a button opens it with `commandfor` and `command="show-modal"`,
and closes it with `command="close"`. See [Navigation and layout](navigation-and-layout.md#dialogs-and-drawers) for the
parts inside.

| You write | What it does |
|---|---|
| `closedby="any"` | A click outside closes it, as Escape does |
| no `closedby` | Escape closes it; a click outside does not |
| `closedby="none"` | Neither does; it gives a small nudge |
| `data-wui-static` | Also nudges when a click outside is ignored |
| `data-wui-modal="false"` | Opens beside the page, which stays usable. Open it with `command="--show"` or `--toggle` |
| `data-wui-scroll` | The page behind can still be scrolled (otherwise it is locked while a modal is open) |
| `data-wui-backdrop="none"` | No shade behind |
| `data-wui-swap` | On a button inside one dialog that opens another: the new one takes its place |
| `wui-dialog-s`, `-l`, `-xl`, `-2xl` | Widths 18, 50, 71 and 90rem (32rem without) |
| `wui-dialog-full` | The whole screen |
| `wui-dialog-full-under-sm` (`md`, `lg`, `xl`, `2xl`) | The whole screen on narrower windows |
| `wui-dialog-scroll` | Heading and buttons stay, the body scrolls. Give the body `tabindex="0"` |
| `data-wui-enter`, `wui-instant` | [How it arrives](navigation-and-layout.md), or at once |
| `data-wui-scheme="dark"`, `wui-translucent` | Always dark; see-through |

`command="--hide"` closes too. `wui.dialog.open(id)` and `wui.dialog.close(id, value)` work as before and send the events.

## Drawers

`wui-drawer` on a dialog. Without more it comes from the end side; it mirrors itself right to left.

| Class | Where |
|---|---|
| `wui-drawer-start` | The start side |
| `wui-drawer-top`, `wui-drawer-bottom` | From above or below; `--wui-drawer-height` sets the most height (30rem) |
| `wui-drawer-bottom wui-drawer-middle` | A sheet at the bottom, at most 48rem wide |
| `wui-drawer-full` | The whole screen |
| `wui-drawer-sm` to `-2xl` with `data-wui="drawer"` | A drawer under that width, an ordinary part of the page from it on |

The other dialog settings work here too. A drawer is closed by pushing its heading towards its own edge
(`data-wui-swipe="false"` turns that off). A responsive drawer closes itself when the window grows past its width;
if `wui:hide` refuses, it stays open as a drawer.

```html
<button class="wui-button wui-lg:d-none" type="button" commandfor="filters" command="show-modal">Filters</button>
<dialog class="wui-dialog wui-drawer wui-drawer-start wui-drawer-lg" data-wui="drawer" id="filters" aria-labelledby="filters-t">
  <div class="wui-dialog-head"><h2 id="filters-t">Filters</h2><button class="wui-close" type="button" commandfor="filters" command="close" aria-label="Close"></button></div>
  <div class="wui-dialog-body">…</div>
</dialog>
```

## Menus

Both [Dropdown](menus.md#dropdown) and [Button menu](menus.md#button-menu) take these on their button.

| Attribute | What it does |
|---|---|
| `data-wui-placement` | `bottom-start` and the like: see [placements](#placements) |
| `data-wui-offset` | Distance in px, or `distance,sideways` |
| `data-wui-autoclose` | `true` (default): a choice or a click outside closes it. `inside`: only a choice. `outside`: only a click outside. `false`: neither. Escape always closes |

In the menu:

- `<span>Title<small>More about it</small></span>` inside an entry makes two lines; the second is read as its description.
- `aria-current="page"` marks where you are; `aria-disabled="true"` keeps an entry in reach of the keys but does nothing.
- `wui-danger`, `wui-success`, `wui-warning`, `wui-info`, `wui-primary` colour one entry.
- `<p class="wui-menu-text">` is plain text; `wui-menu-scroll` on the list limits the height (`--wui-menu-height`);
  `wui-translucent` and `data-wui-scheme="dark"` change the look.
- A button menu with form fields in it is a small window rather than a menu: it keeps its own keys and stays open
  while you fill it in.

## Popovers

```html
<button class="wui-button" type="button" data-wui="popover" data-wui-title="Delivery" data-wui-content="Tuesdays and Fridays.">When?</button>
```

A button with `popovertarget="id"` and `data-wui="popover"` uses that element as the panel.

| Attribute (or option of `wui.use`) | What it does |
|---|---|
| `data-wui-title` (`title`), `data-wui-content` (`content`) | Heading and text. Text stays text |
| `data-wui-template="#id"` (`template`) | Markup from a `<template>` or element of the page |
| `data-wui-placement` (`placement`) | Where; `bottom` unless said |
| `data-wui-trigger` (`trigger`) | `click` (default), `hover`, `focus`, `manual`; several with a space. Whoever gets `hover` also gets it with the keyboard |
| `data-wui-delay` (`delay`) | ms before showing and hiding, `"200,100"` |
| `data-wui-offset` (`offset`) | Distance in px, or `distance,sideways` |
| `data-wui-custom` (`custom`) | Classes of your own on the panel |

From code, `title` and `content` may also be an element or a function of the button, and `setContent({ title, content })`
changes them. A popover with neither never shows. The arrow follows the side the browser chose. A click outside or
Escape closes it; inside a dialog the first Escape closes the popover only. It is placed in the browser's top layer, so no
`overflow` cuts it and there is no container to choose.

## Tooltips

```html
<button class="wui-button" type="button" data-wui="tip" title="Keep it on top">Star</button>
```

The same attributes as a popover, but the text is the `title`, `placement` is `top`, `trigger` is `hover focus` and the
delay `300,200`. The pointer can move onto the tip; Escape closes it. Put a tip for a disabled button on a wrapper with
`tabindex="0"`. **Without the script** the browser shows `title`.

### Placements

`top`, `bottom`, `start`, `end`, `left`, `right`, each also with `-start` or `-end`. `start` and `end` change sides right
to left; `left` and `right` do not. A breakpoint before the word applies from that width:
`data-wui-placement="top md:right lg:bottom-end"`. When there is no room the browser turns the panel to the other side.
A browser without CSS anchor positioning shows these panels at the bottom of the window.

## Toasts

Messages from code are described under [Toasts](navigation-and-layout.md#toasts). One can also be written in the page:

```html
<button class="wui-button" type="button" data-wui="toast" data-wui-target="#saved">Save</button>
<div class="wui-toasts" data-wui-place="top-center">
  <div class="wui-toast wui-success" id="saved" aria-atomic="true" hidden>
    <div class="wui-toast-head"><strong>Saved</strong><button class="wui-close" type="button" aria-label="Close"></button></div>
    <div>The order is saved.</div>
  </div>
</div>
```

| Attribute or class | What it does |
|---|---|
| `data-wui-place` on `.wui-toasts` | `top-`, `middle-` or `bottom-` with `start`, `center` or `end` (bottom end without); `static` leaves them in the page |
| `data-wui-delay` | ms before it hides (6000) |
| `data-wui-autohide="false"` | It stays until closed |
| `data-wui-dismiss` | On a button inside it: closes it, as `.wui-close` does |
| `wui-translucent`, `wui-instant` | See-through; no movement |

A toast waits while it is pointed at or focused. Inside a dialog, write the `.wui-toasts` inside the dialog.
