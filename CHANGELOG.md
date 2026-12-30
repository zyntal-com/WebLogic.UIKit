# Changelog

## 0.3.3 (preview)

- **Fixed, focus:** the focus ring shows on movable pins, the current slider thumbnail, a filled current link in a
  folding navbar, the current standing tab and the video play button.
- **Fixed, dialogs:** a dialog that scrolls, or fills the window, keeps its layout while it closes.
- **Fixed, contrast:** muted text in the Velvet and Planroom light themes, the small text on a chosen switch port, and
  a marked word inside a link are easier to read.
- **Fixed, navbar:** the current link in a row of links is marked under the word, not at its side, and links in a
  drawer on a phone stand one under another.
- **Fixed, demo:** switching themes quickly no longer freezes the tab in Chrome 158.
- **Docs:** a checklist for testing by hand (Safari, phones, screen readers), the idle warning's events, and gallery
  examples for painting over boxes and the colour ring.
- **Checks:** drawn contrast and focus rings in all 32 looks, behaviours no check started before, taking every
  behaviour away and starting it again, steadier timing checks, and a GitHub workflow that runs them on Linux.

## 0.3.2 (preview)

- **Drag lists inside each other:** only the innermost list takes a press, and lists inside the moving item are never
  a target.
- **Menus:** closed lists of a bar menu stay hidden; `data-more` puts entries that do not fit a navbar under "More"; a
  bar menu in a navbar on a narrow screen opens on a line of its own.
- **Link tabs** (`data-wui="tabs"`): the current tab is brought into view and a cut edge fades.
- **Saved fields:** text and number fields show and say that they saved. A send that got no answer says so in the
  kit's own words.
- **Copy** works over plain HTTP too.
- **Fixed:** one icon on a bell message, centred network map icons, and `data-count="inside"` keeps a filter's count
  within its field.
- **New, opt-in:** 24-hour clock times in charts and elsewhere, and a map's own words and tones for its states.
- **Drag:** `wui:dropfailed` tells the page that a refused item has gone back.
- **Guide:** after a form is sent, its answers are no longer written back into the browser.
- **Data grid, columns:** a filter per column (`data-filter`: text, number range, date range, choices), columns that
  can be shown, hidden, moved, pinned and widened, totals in the foot, CSV and JSON export, copy, print, and saved views
  shared by link (`data-views`). A server grid gets filters as `f.<column>`.
- **Data grid, rows:** editing in the cell or in a window with add, delete and undo (`data-edit`), server validation
  shown at the field, row details, grouping with sums, tree rows, and dragging rows into order.
- **Gallery:** two new pages for the grid, with their own server code.
- **Charts, zoom and pan** (`data-zoom`): Ctrl or Cmd and the wheel, pinch, drag, keys and buttons; `range()`, `zoom()`,
  `wui:range` and `detail()` let a site fetch finer rows. A wheel alone still scrolls the page.
- **Charts, shared crosshair:** charts with one `data-sync` name point at the same place.
- **Charts, very many points:** 100,000 points draw in a fraction of a second, keeping every peak; the data table stops
  at 1,000 rows and says so.
- **Rich text editor** (`data-wui="richtext"`): WebLogic's HTML fields get it by themselves. It keeps to what WebLogic's
  sanitiser keeps, runs under strict CSP with Trusted Types, and leaves text it cannot keep as HTML source.
- **Uploads in parts:** the drop zone and the image editor send `InParts` fields in parts too.
- **Toolbars:** one stop for Tab, then arrow keys, Home and End.
- **Forms:** `wui-ok` and `wui-bad` are read with their field, floating tips have an arrow, and the guide says which
  controls a WebLogic field can use.
- **Headings:** `h2` to `h4` get smaller on narrow screens.
- **Gallery:** WebLogic forms with kit controls, and a booking with its own endpoints.
- **Knob:** the arrow keys and typing send `wui:turn` and the `data-to` value, as dragging and the wheel do.
- **Rolling number:** it rolls when a script changes its text; text that is not one number stays as written.
- **Uploads:** choosing a file again while it waits to retry keeps what has already arrived.
- **Instant save:** a refusal of a press that a newer one replaced is shown, without putting the control back.
- **Docs:** the component list no longer names built features as missing.

## 0.3.1 (preview)

Needs CL.WebLogic 5.2.35-preview or newer. With 5.2.37-preview the stylesheet and script also go out compressed and the
stylesheet gets a preload header; with an older version turn on `compression.enabled`.

Fixed:

- After a page change, a theme, scheme or size the server had sent no longer stays on a page that sends none.
- A wrong `data-items` selector on `data-wui-colors` no longer stops other elements from being coloured.
- The check for stale live values rests while the page is hidden.

## 0.3.0 (preview)

Needs CL.WebLogic 5.2.35-preview or newer; 5.2.36-preview is recommended, for its protection of uploads in parts.

Fixed after a review of 0.2.0 in a real site:

- **Instant save:** two controls of one name no longer leave the first waiting for ever; a refusal no longer leaves a
  control showing what never happened; one change of a name is sent at a time; a redirect (a sign-in page) is not a yes.
- **WebLogic's `data-wl-save` with `data-wui-live`:** after a refusal or a "no" to the question, controls and readings show
  what is really so.
- **Uploads in parts:** an empty file no longer breaks the list; a file the server lost is sent again.
- **Getting started:** the version to install, where the settings are read from, and what to publish.

What opens and closes, with more to set and one way to reach it from code. A new page, **Windows and panels**, in the
gallery, the demo and the guide, with examples to copy.

- **Collapse:** `data-wui="collapse"` and `wui-collapse`: downwards or sideways, several targets, groups that keep one open,
  opening from the address.
- **Toggler:** `data-wui="toggler"` switches classes and attributes; never ones that run code or load anything.
- **Dialogs:** `closedby` for outside clicks and Escape, static, beside the page, swapping, sizes, full screen (also under a
  breakpoint), scrolling body, and the page behind is locked.
- **Drawers:** start, top, bottom, a sheet, full screen, pushed back by the heading, and a drawer that becomes part of the
  page from a breakpoint (`data-wui="drawer"`).
- **Menus:** placement (also by breakpoint), offset, auto-close, two-line, current, switched-off and coloured entries,
  scrolling, see-through, and forms.
- **Popovers and tooltips:** `data-wui="popover"` with heading and arrow; placement, triggers, delay, offset, content from
  a template; `data-wui="tip"` takes the same settings.
- **Toasts:** written in the page (`data-wui="toast"`), with heading, place, delay and events; `wui.notify` takes `title`
  and `place`.
- **For your own scripts:** `wui.use` and `wui.get`, `show`, `hide` and `toggle` that return promises, and `wui:show`,
  `wui:shown`, `wui:hide`, `wui:hidden` (and `wui:hide-prevented`); the two "before" events can be refused.

A second new page, **Cards, lists and navigation**, in the gallery, the demo and the guide.

- **Accordion:** small, flush, separated and plus/minus variants, your own icon, open and close all, a movement, events.
- **Alerts and chips:** dismissed with `data-wui="dismiss"`, with events; removed or only hidden.
- **Avatars and badges:** five sizes, status dot, solid and outline badges, badges and dots on a corner.
- **Breadcrumbs and pagination:** other dividers; switched-off steps and two more sizes.
- **Buttons:** extra small, full width, checkbox and radio buttons as buttons, standing and split groups, toolbar.
- **Cards and lists:** picture caps, text over a picture, picture beside, card groups, lists and tabs in cards; numbered,
  coloured, switched-off, flush and side-by-side list groups.
- **Navigation:** settings and an event for links that do not fit, a navbar with a drawer from any edge and breakpoint,
  steps with lines, standing or scrolling, contents that follow with settings, nesting and an event, tabs that fade and
  can be shown from code.
- **Carousel:** moving by itself with a pause button, wrap, keys, fading, buttons on the picture, methods and events.
- **Waiting:** placeholder tones, sizes and wave; growing spinner and sizes; progress heights, stripes and a number on the bar.

Two more new pages, **Text, images and tables** and **Form controls**.

- **Plain HTML:** `h5`, `h6`, nested and description lists, `abbr`, `address`, `blockquote`, `fieldset`, `legend`, `details`,
  text fields, `textarea`, `table` and `iframe` look finished without a class.
- **Text and pictures:** `wui-display`, `wui-mark`, `wui-initialism`, `wui-fine`, `wui-quote`, list classes, `wui-dl-side`,
  `wui-thumbnail`, caption alignment, `wui-not-prose`.
- **Tables:** tones on rows and cells, active marks, column stripes, plain, framed, footer and groups, alignment, scrolling
  and stacking by breakpoint.
- **Forms:** labels beside (`wui-form-side`), a valid state and messages without a script, messages as tips, own states,
  plain and ghost fields.
- **Range:** value over the thumb, ticks from a `<datalist>`, a format of your own.
- **One-time code:** `data-wui="code"` with boxes, groups, masking, character types and `wui:complete`.
- **Password:** one bar or four, least length, rules, own words and scorer, events.
- **Select with search:** chips, new values, a most, icons and second lines, lines between.
- **Calendar:** ranges, several days, several months, month and year lists, inline, first weekday, days that are off,
  Today and Clear.

The gallery and the demo use the layout grid where cards stood in uneven rows: the theme wall (two, three or four to a
row), the smart home and common pages, order desk, dashboards list, team, journal, help and shop pages. Dashboard
figures stand two to a row on a tablet held upright.

More options and methods, after an audit of the above:

- **From code:** range, calendar, select with search, password strength and one-time code have instances and events.
- **Select with search:** accents ignored, separators, create on blur, no search field, chips by keyboard.
- **Calendar:** one-field ranges, own language, chosen dates shown elsewhere, placement, look, up to twelve months, one on
  a phone, never off the screen.
- **Carousel:** loops, your own controls, centre and several at a time, progress dot; moving it stops it moving by itself.
- **Menus and navigation:** a Back item on phones, one drawer at a time, tabs made of buttons, a scrollspy line in percent,
  collapse by the row's own width.
- **Variants:** stacked progress, list groups across from a breakpoint, large badge, small table, filled nav, soft card.
- **Changed:** a one-time code takes digits unless `data-chars` says otherwise; a toggler switches only the attributes listed
  in the guide; a popover template found by a selector is copied, not moved.
- **Fixed:** a pasted code lost digits; a More button with only an icon had no name; checkable popover menu entries showed no
  mark; calendar, overflow row, stacked caption and figure badges were cut off on phones.

- **Fixed:** the ticks under a range no longer share the class `wui-ticks` with the ticked lists of the shop pages, which
  it had squeezed into one line; they are `wui-range-ticks`.

Changed behaviour to look out for:

- A calendar's head now has a month list and a year list instead of the month written out.
- Fields, tables and fieldsets without a class, inside `.wui`, now have the kit's look.
- Menus and tooltips are now manual popovers that the kit closes itself, so that closing can be refused. A menu opened from
  inside another popover that is not its parent in the page may close that popover.
- The page behind a modal `wui-dialog` no longer scrolls.
- A carousel's Previous and Next now say they are switched off at the ends (unless it wraps), and its slides get `role="group"`.
- A `<button>` directly in a `wui-items` list now looks like the other entries.

## 0.2.0 (preview)

Needs CL.WebLogic 5.2.35-preview or newer (uploads in parts).

Nine new families of elements, each with pages of its own in the gallery, the demo and the guide. The side menu has three
new groups, **Data**, **Pictures** and **Files and media**.

- **Full-screen pages** without the app menu, listed at `/screens`: signing in (split, mirrored, card, lights, minimal, two steps),
  register, forgotten and new password, two-step code, lock screen, signed out, session expired, inactivity warning, locked,
  approval, welcome; error pages 400 to 504 in the theme's `errors/` folder; offline, coming soon, old browser, no JavaScript.
  Sign-in pages return to the page asked for (paths of the site only), send each form once and put the cursor in the field to
  write again after a refusal.
- New behaviours `data-wui="full"` and `data-wui="idle"`, and the `wui-full` classes. `npm run check:full` checks them.
- **Data tables:** `data-wui="grid"`: sorting (also by several columns), search, pages or "Load more", choosing rows, actions,
  row details and cell types, for rows written as HTML, read from JSON or answered by a server. `data-wui="table"` works as before.
- **Editor and upload:** `data-wui="editor"` and `"dropzone"`, and `wui.editor(source, options)`. A WebLogic `[WebFile]` field can be either.
- **Galleries and sliders:** `data-wui="gallery"` with a large view, and `"slider"`.
- **Picture widgets:** `frame`, `memories`, `camwall`, `hotspots`, `magnifier`, `spin`, `collage`, `hero`, `faces`.
- **Albums and comments:** `data-wui="album"` and `"comments"`.
- **File browser:** `data-wui="explorer"`.
- **Video and audio:** `data-wui="player"` and `"recorder"`; two new icons, `captions` and `pip` (758 in all).
- **Documents and signature:** `data-wui="pdf"`, `"markdown"` and `"signature"`.
- **QR and barcodes:** `data-wui="qr"`, `"barcode"` and `"scanner"`.

**Whole pages** to copy from, in the gallery, the demo and the guide, with **Copy code** on their blocks:

- **Dashboards:** an index and ten dashboards under `/dashboards`. The demo's former Dashboard page is now **Order desk**, in the same menu group.
- **Reading pages:** journal, article, help centre, questions and answers, list of releases.
- **People pages:** profile, team, messages, notifications, contact, sign in, create account, forgotten password.
- **Shop pages:** landing page, pricing, products, product, checkout, confirmation, invoice, search, and the pages for not found, server error, offline and maintenance.

In the side menu the group **Shop** is now **Forms** and **Boards** is now **Controls**. The pages' own classes are part of the
kit's stylesheet, so every site loads them.

**Layout and utilities:**

- **Layout:** breakpoints (sm to 2xl), containers, a 12-column grid (`wui-cols`, `wui-col-*`, offsets, row columns, gutters) and a
  CSS grid (`wui-cssgrid`) whose spans follow its own width.
- **Utilities and helpers:** display, flex, spacing, text, colours, borders, corners, shadows and more, many of them by breakpoint
  (`wui-md:d-none`). Gallery pages Layout and Utilities, two guide pages, `npm run check:layout`.
- **Z-index:** one scale, `--wui-z-menu` to `--wui-z-toast`. The kit's own overlays moved to it (from 15 to 110 before), so a
  site's own header with a small `z-index` now lies under toasts, lists, the dock and the corner button.

**Large sizes and narrow screens:** words are no longer cut in the middle to let a column shrink; grids, tiles and cards
get fewer in a row as the text grows; a narrow device tile puts the icon above the name; the side menu's scrollbar is
lighter and thinner. `npm run check:sizes` checks every page at all five sizes, from desktop to phone.

Every new word is there in English and Danish. The recorder, the scanner and the PDF viewer need headers from the site: see
their guide pages. The kit grew: about 215 KB of script and 132 KB of stylesheet with gzip (116 KB and 82 KB in 0.1.0).

**Large files in parts** (`[WebFile(InParts = true)]`, CL.WebLogic 5.2.35-preview or newer): progress, pause and going on
after a lost connection. Three files at a time, and no more waiting than the server keeps for one visitor; the rest follow.

**Limits:** Markdown tables stop at 50 columns and 5,000 cells and show the rest as text.

See [what is not there yet](docs/components.md#not-there-yet).

In a page opened straight from disk, the players and the file browser may show files given as `data:` addresses. On a site
nothing changes.

## 0.1.0 (preview)

First release: 16 themes in light and dark, five sizes, 756 icons with colours and movement, forms with WebLogic, menus,
charts, network, smart home and common elements, widgets, drag and drop, arranging a page, notifications, a user menu with a settings window and a round profile picture,
eight ways for a window to arrive and six for the page behind it, live values and state.

The gallery and `demo/index.html` have an Examples page, and every example can be copied as code.

See [the guide](docs/guide/README.md) and [the component list](docs/components.md).
