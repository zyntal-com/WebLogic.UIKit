# Components

What the kit has, what is not there yet, and what each part is called. **Reviewed** means its look has been checked in
the 16 themes: text contrast and the focus ring are measured by script on gallery pages in light and dark, and screenshots
from Chrome, desktop and phone width, have been looked at (a sample, not every part in every theme). **Draft** means it is
in the gallery and works, but has not been through that yet. **Next** is not built yet. The kit takes inspiration from
[Bootstrap](https://getbootstrap.com) and other UI kits and component libraries; its code, names and artwork are its own.

Not tried by a person: Safari, real phones and screen readers. [Testing by hand](testing-by-hand.md) lists what to try.

## The everyday parts

| Area | In the kit | State |
|---|---|---|
| Breakpoints, containers, grid, columns, gutters, CSS grid | `wui-container`, `wui-cols`, `wui-col-*`, `wui-g-*`, `wui-cssgrid` ([Layout](guide/layout.md)); also `wui-app`, `wui-stack`, `wui-row`, `wui-grid`, `wui-split` | Draft |
| Utilities, helpers, z-index | Classes in every group, spacing and colour from the theme ([Utilities](guide/utilities.md)); one z-index scale | Draft |
| Reboot, typography, images, prose | Plain HTML in `.wui`, `wui-prose`, `wui-figure`, `wui-thumbnail`, text and list classes ([guide](guide/content.md)) | Reviewed |
| Tables | `wui-table`: tones, column stripes, plain, framed, groups, footer, stacked or scrolling by breakpoint ([guide](guide/content.md#tables)) | Reviewed |
| Data tables | `data-wui="grid"`: sorting, search, pages, choosing, cell types, column filters, columns shown, moved, pinned and widened, totals, export and print, saved views, editing in the cell or a window with add, delete and undo, row details, groups with sums, tree rows, rows dragged into order, rows from JSON or a server ([guide](guide/data.md)) | Draft |
| Field, form control, layout, validation | `wui-field`, `wui-input`, `wui-form`, `wui-form-side`, valid and invalid, tips; errors from WebLogic ([guide](guide/forms.md#layout-valid-and-invalid)) | Reviewed |
| Checkbox, radio, switch, range | `wui-box`, `wui-switch`, `data-wui="range"` with value over the thumb and ticks | Reviewed |
| Input group, floating labels, form adorn | `wui-group`, `wui-float`, `wui-adorn` | Reviewed |
| Combobox, datepicker | `data-wui="pick"` with chips and new values; `data-wui="calendar"` with ranges, several days and months, month and year, inline ([guide](guide/forms.md)) | Draft |
| OTP input, password strength | `data-wui="code"` with groups and masking, `data-wui="password"` | Reviewed |
| Accordion, collapse | `wui-accordion` ([variants](guide/variants.md#accordion)), `data-wui="collapse"` with `wui-collapse` ([guide](guide/windows.md#collapse)) | Reviewed |
| Alert, badge, avatar, chips | `wui-alert`, `wui-badge`, `wui-avatar`, `wui-chip`, `data-wui="dismiss"` ([guide](guide/variants.md)) | Reviewed |
| Breadcrumb, pagination, stepper, tab | `wui-crumbs`, `wui-pager`, `wui-steps`, `wui-tabs` ([guide](guide/variants.md)) | Reviewed |
| Button, button group, close button, toggler | `wui-button`, `wui-join`, `wui-close`, `aria-pressed`, `data-wui="toggler"` | Reviewed |
| Card, list group, carousel | `wui-card`, `wui-items`, `wui-carousel` | Reviewed |
| Dialog, drawer, menu, popover, tooltip, toasts | `wui-dialog`, `wui-drawer`, `data-wui="menu"` and `"dropdown"`, `data-wui="popover"` and `"tip"`, `wui.notify()`, `wui-toast` ([guide](guide/windows.md)) | Reviewed |
| JavaScript: instances, methods, events before and after | `wui.use`, `wui.get`, `wui:show`, `wui:shown`, `wui:hide`, `wui:hidden` for all of the above ([guide](guide/windows.md#methods-and-events)) | Draft |
| Nav, nav overflow, navbar, scrollspy | `wui-nav`, `data-wui="fit"`, `wui-navbar` with `wui-drawer`, `data-wui="spy"` ([guide](guide/variants.md)) | Reviewed |
| Placeholder, progress, spinner | `wui-skeleton`, `wui-progress`, `wui-spinner` ([guide](guide/variants.md#placeholder-spinner-and-progress)) | Reviewed |

## Not there yet

Layout and utilities are built; these are not, or only in part:

| Area | Missing, or in part |
|---|---|
| Forms | Only `h1` and `wui-display` grow with the screen; a select with search is typed in its list, not in the field; the strength meter has no weights (use a scorer or `wui:score`); a single date field gets the system's picker on touch screens and in Firefox unless `data-own`; no datalist caret; validation messages float (`wui-tips`) but have no arrow |
| Cards, lists and navigation | No ready-made dividers beyond arrow, dot, pipe and dash; the accordion only moves in browsers that can animate to `auto`; a looping carousel shows an empty edge for a moment when a neighbour peeks |
| Menus, popovers, tooltips | No HTML-string option, sanitiser, fallback order, function for placement or offset, boundary, container, reference, static display or strategy; no delegation selector (elements added later start by themselves) |
| For developers | No utility generator or breakpoint mixins for a site's own CSS |

Choices worth knowing:

- A click outside closes a dialog or drawer with `closedby="any"`, as the browser's own dialog.
- A dialog opened from a dialog stacks; `data-wui-swap` swaps (drawers always swap).
- A popover opens below, a tooltip after a short rest (`data-wui-placement`, `data-wui-delay`).
- A toast stays 6 seconds (`data-wui-delay`).
- The carousel stops at the ends; `data-wui-ends="loop"` loops it.
- Scrollspy watches a band, unless `data-wui-top-margin` gives a line.

## What we add

Everything here is in the gallery and works (draft).

- **Forms:** select with search, own calendar, two-handle slider, stars, swatches, number with − and +, uploads with previews (in parts with progress and pause with CL.WebLogic 5.2.35-preview or newer, also from the dropzone and the picture editor), a guide that asks one question at a time (`data-wui="guide"`) with checks and lookups on the server, on the page or in a window over the blurred page, a booking calendar with free times.
- **Controls:** round dial, dial with two limits, knob without an end, colour ring, colour mixer, faders, bars for a few steps, sliding choice, slide to unlock, keypad for a code, movers with open, stop and close in ten shapes (shutter, blind with slats, curtain, awning, window, door, garage, gate, screen, valve), button that knows single, double, triple and hold, hold-to-run, remote and player keys, painted hours, a week of hours, countdown, one switch for many, device tiles.
- **Readings:** states in words with icon and colour (sixteen kinds, or your own), measured values with direction, lowest and highest, small line and a second unit, gauges, levels, scales with named parts, compass, counter with rolling digits, battery, signal, "3 minutes ago", energy flow, rolling numbers, a feed of what happened, pins on a plan or photo.
- **Overviews:** a live console (`data-wui="log"`) with levels, search, pause and copy that keeps every line; a network's addresses as cells (`data-wui="addresses"`) with states, filter, first free one and choosing; Wi-Fi channels as hills (`data-wui="channels"`) with the least crowded channel per band and the table behind it.
- **Network map:** `data-wui="netmap"` draws a nested list (or JSON) as a tree from the top or the side, or as rings: links as thick as their load with moving dots, states in words with icon and dashes, the way to the root, folding, zoom and pinch; on a phone an indented list.
- **Network:** the front of a switch (`data-wui="ports"`: sockets in rows and blocks of six, slots for fibre, link and activity lights, speed, power over the cable, faults) and a cabinet (`data-wui="rack"`: devices by height units, side by side, state, temperature, free units). Both are plain lists, follow live values, and tell about the one you choose with the mouse or the arrow keys.
- **Values over time:** `data-wui="traffic"` (down above and up below one middle line, on the same scale, moving, with current numbers, peak and units that fit), `data-wui="uptime"` (a bar for each minute, hour, day, week or month, the share, the last outage and words for every bar), `data-wui="ping"` (latest answers with lowest, average, highest, jitter and lost ones, as bars or dots). All can be read with the pointer, a finger or the arrow keys, and stand still meanwhile.
- **Colour by value:** `data-wui-colors="heat"` (also cool, good, load, water, spectrum, or your own stops such as `18:cold 21:success 26:hot`) on a dial, slider, fader, gauge, level, knob, bars, reading, number, badge, table or chart: the colour follows the value, and straight tracks show the whole scale.
- **Arranging a page:** `data-wui="arrange"` around groups of widgets or lists: locked until “Edit layout”, pull between groups (or by keys), add, name, move and remove groups, undo, cancel, default and save, to the server (`data-save`) or the browser (`data-remember`); `data-auto` saves at every drop. A board or list alone sends its order with `data-save`.
- **Icons:** `wui-tint-…` colours only the icon (tones, temperatures, rainbow, sunset, ocean, forest), `wui-anim-…` moves it (spin, pulse, beat, bounce, shake, ring, blink, float, flip, pop, rise; `wui-anim-hover`, `wui-anim-once`), still for people who ask for less motion; `data-wui-colors` lets an icon follow a value.
- **Notifications:** `data-wui="bell"`: a sign with a count on a link, or on a button a list fetched from the server (`data-src`), marked read one by one or all (`data-read`), with new ones arriving live; it rings and the number pops.
- **Windows:** eight ways to arrive (`data-wui-enter`) and six things to do with the page behind (`data-wui-blur`); a gear on a device tile (`data-settings`) opens its settings.
- **Picture:** `data-wui="portrait"`: a round profile picture, cut and shrunk in the browser, sent to the server, shown in every avatar; initials when there is none.
- **Account:** a user menu with avatar, name and links, and `data-wui="settings"`: a window over the blurred page with a tab per section, unsaved changes noticed, saved as JSON, leaving asked first, and theme, colours and size changed at once.
- **Lists:** `data-wui="filter"` searches any list, table or grid while somebody types, in groups and with other words (`data-words`).
- **Live and state:** `data-wui-live` (any element follows a value from realtime, WebSocket, server events, polling, another tab or code), `data-wui-send` (asked, waiting, done or failed, over ajax or WebSocket).
- **Menus and partial pages:** links load pages in part through WebLogic, and `data-current` keeps the mark on the page that is shown; levels and panels come from the server when they are opened.
- **Menus:** groups with a name that can be folded (`<strong data-fold>`), dropdowns and page menus in six looks (bar, mega, side, fly-out, sliding, rail), up to five levels, levels fetched when they are opened, panels with any content (news with pictures, forms) written in the page or fetched as HTML or JSON, right-click menu, Ctrl+K search, phone dock.
- **Layout:** widgets that fold, widen, fill the screen, close and are sorted by hand; drag and drop with ids and data between lists; bottom sheet, tabs in four looks, standing, and at the start, middle, end or filling the row.
- **Dividers:** `wui-divided` on a card, dialog, drawer, widget, guide, section or page draws lines under heads and over feet, on a menu, list, stack or row between its parts; `wui-undivided` takes them away; `<hr>` (standing in a row), and `wui-divider` with words, an icon, dashed, thick or fading.
- **Sizes:** `data-wui-size="xs | s | m | l | xl"` for the page, a section or one element; every theme keeps its proportions, and nothing gets smaller than a finger can hit (24 px).
- **Charts:** line, area, bar (standing, lying, stacked, floating), bars with lines, pie, doughnut, half and nested rings, polar, radar, scatter, bubble, heat, treemap, funnel, waterfall, size distribution, candles; six movements, live data, tens of thousands of points, zoom and pan, a crosshair shared between charts, table view, keys; eight tested colours per theme and mode.
- **Small things:** celebration, copy button, tooltip, second press to delete, reading progress, before and after.

## Pictures, files and media

Each has a page of its own in the gallery and the demo, and a page in [the guide](guide/README.md). State: draft.

| You write | What it is |
|---|---|
| `data-wui="editor"` | [Picture editor](guide/editor.md): crop, turn, straighten, mirror, light and colour, looks, draw, text, blur or pixelate, resize, undo; on a file field, on a picture or in a window |
| `data-wui="dropzone"` | [Several pictures](guide/editor.md): drop, paste, choose or photograph; edit, reorder, remove; turned upright and made smaller before sending |
| `data-wui="gallery"` | [Grid, masonry or rows of equal height](guide/viewing.md), selecting, “Show more”, and a large view with zoom, swipe, slideshow and download |
| `data-wui="slider"` | [Pictures or any slides](guide/viewing.md): slide, fade, cards, zoom, stories, thumbnails, up and down |
| `data-wui="frame"`, `"memories"`, `"collage"`, `"hero"`, `"faces"` | [Photo frame, card stack, 2 to 6 pictures as one, banner, avatar stack](guide/pictures.md) |
| `data-wui="camwall"` | [Camera pictures](guide/pictures.md) fetched again and again; an old one is never shown as live |
| `data-wui="hotspots"`, `"magnifier"`, `"spin"` | [Numbered points on a picture, a loupe, a thing turned all round](guide/pictures.md) |
| `data-wui="album"`, `"comments"` | [A shared album and comments under anything](guide/albums.md): replies, reactions, @mentions, a spot on a picture, live news |
| `data-wui="explorer"` | [File browser](guide/folders.md): tree, breadcrumbs, grid and list, search, previews, upload, rename, move, delete, deep links |
| `data-wui="player"` | [Video and sound](guide/media.md): chapters, subtitles, speed, waveform, playlist, picture in picture, full screen |
| `data-wui="recorder"` | [Voice recorder](guide/media.md) that sends by itself or with a form |
| `data-wui="pdf"`, `"markdown"`, `"signature"` | [PDF card with viewer, Markdown shown and written, signing by hand or by name](guide/documents.md) |
| `data-wui="richtext"`, `textarea[data-wl-richtext]` | [Rich text editor for HTML fields](guide/documents.md#rich-text) |
| `data-wui="qr"`, `"barcode"`, `"scanner"` | [QR codes, EAN-13 and Code 128, and a field that reads them](guide/codes.md) |

Some need something from the site or the browser:

| Element | Needs |
|---|---|
| Recorder | https (or localhost) and `Permissions-Policy: microphone=(self)` |
| Scanner | https, `Permissions-Policy: camera=(self)`, and the browser's `BarcodeDetector` to read by itself; otherwise it stays a text field |
| PDF viewer inside the page | `frame-src 'self'` on the page and the PDF allowed to be framed; otherwise Open and Download |
| Player, pictures from another host | That host in `media-src` or `img-src` |

The CSP itself needs no change for files from the same site.

**Next:**
- **Charts:** notes at a point, saving as picture or CSV, boxes, Sankey, Gantt, a C# helper.
- **Forms:** a picker window of our own for `input type="color"` (there are swatches, the colour ring and the mixer), rich text, phone and card formats, editing in place.
- **Getting around:** guided tour over a page, shortcut overview.
- **Data:** column choice and resizing, fixed columns, chat, resizable panes.
- **Badges:** a ribbon.
- **Later than 1.0:** scheduler, spreadsheet-style grid, maps.

## Whole pages

Ten dashboards, and pages for reading, people and a shop, each in the gallery and the demo, with **Copy code** on their blocks. See [Whole pages](guide/README.md#whole-pages).

Full-screen pages with no app menu (signing in, errors, other states): `wui-full` and its layouts, `data-wui="full"` and
`data-wui="idle"`. See [Full-screen pages](guide/screens.md).

## Icons

Our own set, drawn for this kit: one 24 × 24 grid, 2 px round lines, no brand logos. There are 758, in 16 groups; the Icons page finds them, also by other words, and copies their class.

- **Why our own set:** icons drawn for another style do not follow our themes.
- **Icons follow the theme:** thin in Planroom, heavy in Linocut, square ends in Telex. This needs line weight and ends as theme values, so each icon is drawn as lines, not as finished shapes.
- **Other sets still fit:** any SVG file can be used as an icon, and a site can swap ours one by one.
- **No waiting:** icons are inside the stylesheet, so none appears late.
