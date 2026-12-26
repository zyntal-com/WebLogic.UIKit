# Components

Everything Bootstrap 6 has is the minimum; the second half is what we add. **Draft** means it is in the gallery and works, but is not yet finished in all 16 themes. **Next** is not built yet.

## All of Bootstrap 6

| Theirs | Ours | State |
|---|---|---|
| Breakpoints, containers, grid, columns, gutters, CSS grid | `wui-app`, `wui-stack`, `wui-row`, `wui-grid`, `wui-split` | Draft; column spans and container widths: next |
| Utilities, z-index | A small set only: themes decide spacing and colour | Next |
| Reboot, typography, images, prose | Plain HTML in `.wui`, `wui-prose`, `wui-figure` | Draft |
| Tables | `wui-table`, stacked on phones | Draft |
| Field, form control, layout, validation | `wui-field`, `wui-input`, `wui-form`, errors from WebLogic | Draft |
| Checkbox, radio, switch, range | `wui-box`, `wui-switch`, `wui-range` | Draft |
| Input group, floating labels, form adorn | `wui-group`, `wui-float`, `wui-adorn` | Draft |
| Combobox, datepicker | `wui-pick`, `wui-date` | Draft; adding own values, date ranges: next |
| OTP input, password strength | `wui-code`, `data-wui="password"` | Draft |
| Accordion, collapse | `wui-accordion` | Draft; collapse on its own: next |
| Alert, badge, avatar, chips | `wui-alert`, `wui-badge`, `wui-avatar`, `wui-chip` | Draft; badge on an icon, status dot on an avatar: next |
| Breadcrumb, pagination, stepper, tab | `wui-crumbs`, `wui-pager`, `wui-steps`, `wui-tabs` | Draft |
| Button, button group, close button, toggler | `wui-button`, `wui-join`, `wui-close`, `aria-pressed` | Draft; toggler that switches by itself: next |
| Card, list group, carousel | `wui-card`, `wui-items`, `wui-carousel` | Draft |
| Dialog, drawer, menu, popover, tooltip, toasts | `wui-dialog`, `wui-drawer`, `wui-menu`, `wui-popover`, `data-wui="tip"`, `wui.notify()` | Draft; submenus: next |
| Nav, nav overflow, navbar, scrollspy | `wui-nav`, `data-wui="fit"`, `wui-navbar`, `data-wui="spy"` | Draft |
| Placeholder, progress, spinner | `wui-skeleton`, `wui-progress`, `wui-spinner` | Draft |

## What we add

Everything here is in the gallery and works (draft).

- **Forms:** select with search, own calendar, two-handle slider, stars, swatches, number with − and +, uploads with previews (in parts with progress and pause from the next CL.WebLogic release), a guide that asks one question at a time (`data-wui="guide"`) with checks and lookups on the server, on the page or in a window over the blurred page, a booking calendar with free times.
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
- **Charts:** line, area, bar (standing, lying, stacked, floating), bars with lines, pie, doughnut, half and nested rings, polar, radar, scatter, bubble, heat, treemap, funnel, waterfall, size distribution, candles; six movements, live data, table view, keys; eight tested colours per theme and mode.
- **Small things:** celebration, copy button, tooltip, second press to delete, reading progress, before and after.

**Next:**
- **Charts:** zoom and pan, shared crosshair, notes at a point, saving as picture or CSV, canvas for very many points, boxes, Sankey, Gantt, a C# helper.
- **Forms:** tags, date ranges, colour picker, rich text, mentions, signature, phone and card formats, editing in place, image crop.
- **Getting around:** guided tour over a page, notification centre, shortcut overview.
- **Data:** column choice and resizing, fixed columns, opening rows, editing in the table, comments and chat, resizable panes.
- **Badges:** soft, solid, outline, ribbon, counter on an icon, live, removable, a set for statuses.
- **Later than 1.0:** scheduler, spreadsheet-style grid, maps.

## Icons

Our own set, drawn for this kit: one 24 × 24 grid, 2 px round lines, no brand logos. There are 756, in 16 groups; the Icons page finds them, also by other words, and copies their class.

- **Why not Font Awesome or Bootstrap Icons as the base:** both can be used (Bootstrap Icons is MIT; Font Awesome's free icons are CC BY 4.0, which asks for credit). But 2,000 icons drawn for another style do not follow our themes.
- **Icons follow the theme:** thin in Planroom, heavy in Linocut, square ends in Telex. This needs line weight and ends as theme values, so each icon is drawn as lines, not as finished shapes.
- **Other sets still fit:** any SVG file can be used as an icon, and a site can swap ours one by one.
- **No waiting:** icons are inside the stylesheet, so none appears late.
