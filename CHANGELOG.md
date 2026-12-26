# Changelog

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

The kit is not yet as complete as Bootstrap 6: see [what is missing](docs/components.md#less-than-bootstrap-6).

In a page opened straight from disk, the players and the file browser may show files given as `data:` addresses. On a site
nothing changes.

## 0.1.0 (preview)

First release: 16 themes in light and dark, five sizes, 756 icons with colours and movement, forms with WebLogic, menus,
charts, network, smart home and common elements, widgets, drag and drop, arranging a page, notifications, a user menu with a settings window and a round profile picture,
eight ways for a window to arrive and six for the page behind it, live values and state.

The gallery and `demo/index.html` have an Examples page, and every example can be copied as code.

See [the guide](docs/guide/README.md) and [the component list](docs/components.md).
