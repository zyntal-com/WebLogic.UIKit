# Cards, lists and navigation

The variants of the everyday parts. All of them are in the gallery and the demo under **Cards, lists and navigation**, with
**Copy code** on every example. `wui.use`, `wui.get`, promises and the `wui:` events work as under
[Windows and panels](windows.md#methods-and-events).

- [Methods and events](#methods-and-events)
- [Accordion](#accordion)
- [Dismissing alerts and chips](#dismissing-alerts-and-chips)
- [Avatars and badges](#avatars-and-badges)
- [Breadcrumbs and pagination](#breadcrumbs-and-pagination)
- [Buttons and groups](#buttons-and-groups)
- [Cards](#cards)
- [List groups](#list-groups)
- [Links that do not fit](#links-that-do-not-fit)
- [Navbar with a drawer](#navbar-with-a-drawer)
- [Placeholder, spinner and progress](#placeholder-spinner-and-progress)
- [Steps](#steps)
- [Contents that follow](#contents-that-follow)
- [Tabs](#tabs)
- [Carousel](#carousel)

## Methods and events

| Kind | On | Methods and values |
|---|---|---|
| `alert` | `.wui-alert`, `.wui-chip` | `show`, `hide`, `toggle`, `dispose`, `isShown` |
| `accordion` | `.wui-accordion` | `show` (all parts), `hide` (all), `toggle`, `dispose`, `isShown` |
| `tab` | `a.wui-tab` | `show`, `dispose`, `isShown` |
| `carousel` | the `.wui-carousel` | `to(i)`, `next`, `prev`, `play`, `pause`, `dispose`, `index`, `isPlaying` |
| `spy` | the list | `refresh`, `dispose`, `current` |
| `fit` | the list | `update`, `dispose`, `hidden` |

`to`, `next` and `prev` return a promise: `false` when nothing moved or a listener refused. `play` and `pause` answer at once.

| Event | From | `detail` | Can be refused |
|---|---|---|---|
| `wui:show`, `wui:hide` | alert, chip, accordion part, tab | `kind`; for tabs `related` | yes |
| `wui:shown`, `wui:hidden` | the same | the same | |
| `wui:slide`, `wui:slid` | carousel | `from`, `to` | `wui:slide` |
| `wui:activate` | spy | `link`, `section` | |
| `wui:fit` | fit | `hidden` (how many are in the menu) | |

## Accordion

`wui-accordion` holds `<details>`; no script is needed, and `name` on them keeps one open. It opens with a movement in
browsers that can animate to `auto` (Chrome and Edge); elsewhere at once.

| Class | What it does |
|---|---|
| `wui-accordion-small` | Lower and smaller |
| `wui-accordion-flush` | No box of its own |
| `wui-accordion-apart` | Every part a box of its own |
| `wui-accordion-plus` | Plus and minus instead of the arrow |

An icon of your own: `--wui-accordion-icon: url("caret.svg")` in your stylesheet. An accordion can stand inside another.

`<button data-wui="expand" data-wui-target="#help">` opens all, or closes all when all are open. `data-wui="accordion"` on
the accordion adds the events. Opening all of a `name` group takes the name off until they are closed again.

## Dismissing alerts and chips

```html
<div class="wui-alert wui-info"><div>A new price list is ready.</div>
  <button class="wui-close" type="button" data-wui="dismiss" aria-label="Close"></button></div>
<li class="wui-chip">Rope<button class="wui-close" type="button" data-wui="dismiss" aria-label="Remove Rope"></button></li>
```

It is taken out of the page; with `data-wui-keep` on the alert or chip it is only hidden, and `wui.use(...).show()` brings it
back. The focus goes on to the next thing that can have it. Without the script the button does nothing.

## Avatars and badges

- Sizes: `wui-avatar-xs`, `-s`, `-l`, `-xl` on an avatar, `wui-avatars-s` and so on on a stack.
- Status: `data-status="online | busy | away | offline"`. Say it in words too, with `<span class="wui-sr">`.
- Badges: `wui-badge-solid`, `wui-badge-line`. On a corner: a `wui-badged` around the thing and `wui-badge-corner` on the
  badge; `wui-badge-dot` is a dot with its words in `wui-sr`.

## Breadcrumbs and pagination

- Dividers: `wui-crumbs-arrow`, `-dot`, `-pipe`, `-dash`; `--wui-crumb: "~"` for text of your own,
  `--wui-crumb-icon: url(...)` with `wui-crumbs-arrow` for an icon of your own.
- Pagination: `wui-pager-small`, `wui-pager-large`; a switched-off step is `<a aria-disabled="true">` without `href`.

## Buttons and groups

- `wui-xsmall` (never under 24 px), `wui-block` for the whole width.
- A button that stays in: `data-wui="toggler" data-wui-attribute="aria-pressed" aria-pressed="false"`.
- A checkbox or radio button as a button: `<label class="wui-button wui-line"><input type="checkbox">Bold</label>`.
- `wui-join-down` stands the group, `wui-join-split` draws a line between solid buttons, `data-wui-size="s"` on the group
  sizes all of it, `wui-toolbar` holds several groups. Give each group `role="group"` and a name.
- A `wui-toolbar` is one stop for Tab; the arrow keys (turned round right to left), Home and End move between its buttons and
  links. It gets `role="toolbar"`; give it a name with `aria-label`. Text fields, lists, sliders and radio buttons in it keep
  their own Tab stop, as they need the arrows. When the control that has the stop is hidden, by any means, another takes it;
  a bar that is taken apart gives every control back the `tabindex` it had. `data-wui="none"` leaves a bar as written.

## Cards

| Class | What it does |
|---|---|
| `wui-card-img` | A picture (`img` or `svg`) first or last in a card, with the card's corners |
| `wui-card-over` and `wui-card-overlay` | Text over the picture, on a dark shade |
| `wui-card-row` | Picture beside the text; above it when there is no room |
| `wui-card-group` | Cards joined, all of a height; `--wui-min` is the narrowest |
| `wui-translucent` | See-through |

A `wui-items` list directly in a card loses its own box. Tabs in `wui-card-head` take its width.

## List groups

`wui-items-numbered`, `wui-items-flush`, `wui-items-across` (side by side, wrapping). A tone class on an entry colours it.
A switched-off entry has `aria-disabled="true"` and no `href`, or is a `<button disabled>`.

## Links that do not fit

`data-wui="fit"` on the `<ul>`.

| Attribute | What it does |
|---|---|
| `data-wui-keep="2"` | So many from the start always stay (1 unless said; 0 lets all go) |
| `data-wui-keep` on an `<li>` | That one stays |
| `data-wui-threshold="2"` | The menu takes at least so many |
| `data-wui-collapse="md"` | Under that width all of them go (sm, md, lg, xl, 2xl) |
| `data-wui-label`, `data-wui-icon` | The menu button's words and icon |
| `data-wui-place="start"` | The button before the links |

`data-wui-collapse="lg"` moves every link into the menu under that breakpoint of the window; a number of pixels, while the row
itself is narrower.
`data-wui-icon` takes a kit icon or `#id` of an `<svg>` of your own, `data-wui-icon-place="end"` puts it after the words,
and `data-wui-placement` places the menu. `wui:fit` tells `hidden` and `visible`. With an empty `data-wui-label` the button
is still called More.

## Navbar with a drawer

Under the breakpoint the links are a drawer; from it on they are part of the bar. `wui-drawer-md`, `-lg` and so on say where,
`wui-drawer-start`, `-end`, `-top` or `-bottom` from which edge. Hide the button from the same width with `wui-lg:d-none`.

```html
<nav class="wui-navbar" aria-label="Main">
  <a class="wui-brand" href="/">Harbour</a>
  <button class="wui-button wui-line wui-navbar-toggle wui-lg:d-none" type="button" commandfor="nav" command="show-modal">Menu</button>
  <dialog class="wui-dialog wui-drawer wui-drawer-lg" data-wui="drawer" id="nav" closedby="any" aria-label="Menu">
    <div class="wui-dialog-head"><h2>Harbour</h2><button class="wui-close" type="button" commandfor="nav" command="close" aria-label="Close"></button></div>
    <div class="wui-dialog-body"><ul class="wui-nav"><li><a href="/shop">Shop</a></li></ul></div>
  </dialog>
</nav>
```

`wui-translucent` makes the bar see-through; `data-wui-scheme="dark"` or `"light"` on it gives it a scheme of its own.

## Placeholder, spinner and progress

- Placeholder: `wui-skeleton`, with `-small` or `-large`, a tone class, the width utilities and `wui-skeleton-wave`.
- Spinner: `-s`, `-l`, `-xl`, and `wui-spinner-grow`. Give it `role="status"` and words in `wui-sr`.
- Progress: `wui-progress-thin`, `-thick`, `wui-striped`, `wui-animated`. A number on the bar:

```html
<div class="wui-progress-box"><progress class="wui-progress" value="65" max="100" aria-label="Packed"></progress><span aria-hidden="true">65 %</span></div>
```

Movement is still for people who ask for less of it.

- Several bars in one: `<div class="wui-progress-stack" role="img" aria-label="Packed 40 %, sent 25 %"><i style="--wui-part:40"></i>…</div>`.
  Under a policy that refuses `style` attributes, set `--wui-part` from a stylesheet or a script.

## More small variants

`wui-badge-large`, `wui-table-small`, `wui-alert-link`, `wui-nav-fill`, `wui-card-soft`, `wui-glossy` on a button,
`wui-inverse`, and `wui-md:items-across` (also `sm`, `lg`, `xl`, `2xl`) on a list group.

## Steps

| Class | What it does |
|---|---|
| `wui-steps-line` | A row joined by lines; it scrolls when it is too long |
| `wui-steps-down` | Standing |
| `wui-steps-across-md` | Standing under the breakpoint, a row from it on |
| `wui-steps-scroll` | A row without lines that scrolls instead of wrapping |

A step that is a link holds an `<a>`; mark the current one with `aria-current="step"`. Give a row that can scroll
`tabindex="0"` and a name. The space between steps is set with the gap utilities.

## Contents that follow

`data-wui="spy"` on the list.

| Attribute | What it does |
|---|---|
| `data-wui-offset="80"` | So many pixels at the top do not count |
| `data-wui-top-margin="12%"` or `"96px"` | A line that far down: the last section above it is current |
| `data-wui-margin`, `data-wui-threshold` | The observer's `rootMargin` and `threshold` |
| `data-wui-root="#box"` | A box that scrolls instead of the page (give it `tabindex="0"`; `wui-scroll-y` makes one) |
| `data-wui-smooth` | Glides there and moves the focus to the section |

In a nested list the links above the current one get `data-wui-within`. Entries added to the list are found by themselves;
call `refresh()` after adding only sections.

## Tabs

See [tabs](navigation-and-layout.md#tabs) for the markup. Buttons work as well as links: `<button data-wui-target="#wood">`. `wui-tabs-fade` fades a section in. From code:
`wui.use('#wood-tab', 'tab').show()`.

## Carousel

| On `.wui-carousel` | What it does |
|---|---|
| `data-wui-autoplay="4000"` | Moves by itself, with a pause button; `data-wui-interval` on a slide gives that one its own time |
| `data-wui-ends="stop"`, `"wrap"`, `"loop"` | Stops at the ends, jumps back (also `data-wui-wrap`), or goes on round |
| `data-wui-pause="false"` | The pointer over it does not hold it |
| `data-wui-controls="false"` | No bar of the kit's; `data-wui-bar="top"` puts the bar first |
| `data-wui-slide="prev"`, `"next"`, `"2"` | Your own buttons, inside it or with `data-wui-target="#id"`; numbers count from 0 |
| `wui-carousel-center` | The shown slide in the middle |
| `wui-carousel-many` | Several at a time: `--wui-per-view`, `--wui-gap`, `--wui-peek` |
| `wui-carousel-progress` | The dot of the slide shown fills while its time runs |
| `data-wui-keys="false"` | No arrow, Home or End keys on the strip |
| `wui-carousel-fade` | Fades instead of sliding; a finger's pull turns it |
| `wui-carousel-over` | The buttons on the picture |
| `wui-carousel-peek`, `wui-carousel-auto` | The next slide in sight; slides as wide as their content |

Moving it yourself (a button, a dot, a key, a swipe) stops it moving by itself; Play starts it again. `wui:slide` and
`wui:slid` carry `from`, `to`, `direction` and `relatedTarget`; `nextWhenVisible()` moves only a carousel that is seen.

It waits while the pointer is over it or the keyboard is inside it, and when it cannot be seen. For people who ask for less
movement it does not start until Play is pressed. Give the carousel `role="region"` and a name.
