# Themes

A theme changes colours, shapes, sizes, type, lines, depth and motion. The HTML stays the same in all of them. You choose the
look with three attributes, usually on `<html>`:

```html
<html lang="en" data-wui-theme="pebble" data-wui-scheme="auto" data-wui-size="m">
```

| Attribute | Values | Does |
|---|---|---|
| `data-wui-theme` | one of the 16 names below, or your own | The theme. Without it you get Plainsong. |
| `data-wui-scheme` | `auto`, `light`, `dark` | Light or dark. `auto` follows the visitor's system. |
| `data-wui-size` | `xs`, `s`, `m`, `l`, `xl` | How big text and controls are. |

All three are plain CSS, so they work without the script. They have no events, live values or keys of their own.

## The 16 themes

| Name | Character |
|---|---|
| `plainsong` | Calm all-rounder, the default |
| `ledger` | Business: small, square, tight, full table grid |
| `linocut` | Carved print: thick outlines, hard shadows |
| `marginalia` | A well-set book: serif text, underlined fields |
| `pebble` | Smooth and friendly: pills, big rounded boxes |
| `kiln` | Hand-shaped clay: uneven corners, pressed-in fields |
| `switchyard` | Control room: mono capitals, inset fields, signal colours |
| `broadside` | Printed poster: square, heavy rules, very large headings |
| `glasshouse` | Light through panes: large corners, soft coloured backdrop |
| `telex` | Printer roll: one mono typeface, dashed rules |
| `planroom` | Architect's drawing: hairlines, a faint grid |
| `velvet` | Quiet luxury: no box lines, tall controls, light serif headings |
| `waymark` | The most readable one: large text, strong borders, big focus ring |
| `enamel` | Glossy buttons with a springy press |
| `foldwork` | Folded paper: flat tints, folded corners, no outlines |
| `uplink` | Network console: compact, hairlines, cool greys |

The gallery's page `/sheet` shows them together.

## Part of a page

**Larger sizes and narrow screens.** Grids, tiles and cards measure their smallest width in `em`, so at `l` and `xl` there
are fewer in a row instead of squeezed ones; give your own `--wui-min` in `em` for the same. A word is only cut when it is
longer than its own box. A device tile too narrow for icon and name side by side puts the icon above the name.

The theme and size also work on any element:

```html
<div class="wui-row" data-wui-theme="pebble" data-wui-size="s">
  <button class="wui-button" type="button">Save</button>
  <input class="wui-input" aria-label="Name" value="Lund Møbler">
</div>
```

An inner theme keeps the page's light or dark unless the element has its own `data-wui-scheme`.

## Let the visitor choose

`wui.theme.set`, `.scheme` and `.size` change the look at once, but the kit does not remember it. This keeps the theme in the
browser:

```html
<label>Theme
  <select class="wui-input" id="theme">
    <option>plainsong</option>
    <option>pebble</option>
    <option>ledger</option>
  </select>
</label>
```

In your `site.js`, loaded in `<head>`:

```js
const kept = localStorage.getItem('theme');
if (kept) document.documentElement.dataset.wuiTheme = kept;   // before the page is drawn

document.addEventListener('wui:ready', ({ detail: wui }) => {
  if (kept) wui.theme.set(kept);                              // also keep it when WebLogic changes the page
  const select = document.querySelector('#theme');
  if (select) select.value = wui.theme.get();
});
document.addEventListener('change', ({ target }) => {
  if (!target.matches('#theme')) return;
  localStorage.setItem('theme', target.value);
  wui.theme.set(target.value);
});
```

The select is an ordinary one: Tab reaches it and the arrow keys choose. Without the script it shows but changes nothing.

## Your own theme

A theme is a set of CSS variables on `[data-wui-theme="yourname"]`. Put it in your `site.css` and set
`data-wui-theme="harbour"` on `<html>`. Write only what differs:

```css
[data-wui-theme="harbour"] {
  --wui-page: light-dark(#f4f7fb, #0f141c);
  --wui-surface: light-dark(#ffffff, #171e29);
  --wui-accent: light-dark(#0a5c9e, #6cc0ff);
  --wui-on-accent: light-dark(#ffffff, #06233a);
  --wui-font: Georgia, serif;
  --wui-round-box: 2px;
  --wui-round-field: 2px;
  --wui-round-button: 2px;
  --wui-base-control: 3rem;
  --wui-tabs: pill;
}
```

Each colour is written once as `light-dark(light, dark)`. What you leave out keeps the default, or, on an element inside a page,
the value of the theme around it.

The full list, with the defaults, is in [`src/scss/core/_theme.scss`](https://github.com/zyntal-com/WebLogic.UIKit/blob/main/src/scss/core/_theme.scss):

| Group | Names (each starts with `--wui-`) |
|---|---|
| Colours | `page surface raised ink muted line field field-line accent second success warning danger info`, and `on-accent`, `on-second` and so on for text on them |
| Type | `font font-head font-number ratio leading head-weight head-case head-track label-weight label-case label-track label-size button-weight` |
| The four measurements | `base-text base-space base-control base-pad` (they are scaled by the size) |
| Shape | `round-box round-field round-button round-small box-line field-width button-line button-edge line-style cap focus` |
| Depth | `rest field-depth button-depth raise pop gloss page-image` |
| Charts | `chart-line chart-round chart-fill chart-dash chart-curve chart-edge chart-edge-width`, series colours `c1` to `c8` |
| Motion | `speed ease press` |

Four words change how some parts are built:

| Variable | Words |
|---|---|
| `--wui-surface-style` | `plain`, `frame`, `tonal`, `fold` |
| `--wui-tabs` | `line`, `pill`, `folder`, `block` |
| `--wui-table` | `ruled`, `banded`, `grid`, `cards` |
| `--wui-mark` | `bar`, `fill`, `dot`, `underline` |

Check the contrast of your colours in both light and dark. The kit's own checks cover only its 16 themes.

### With Sass

If you use Sass, the kit's `theme` mixin catches misspelt names. Keys you leave out get the default theme's value.

```scss
@use "core/theme" as *;   // with src/scss of the kit on Sass's load path

@include theme("harbour",
  $colours: (accent: (#0a5c9e, #6cc0ff), on-accent: (#ffffff, #06233a)),
  $character: (round-box: 2px, control: 3rem, tabs: pill)
);
```

Compile it to a CSS file of your site and link it after `{ui_kit}`.

## Colour scales: `data-wui-colors`

A colour that follows a value, such as blue to red for heat. It works on controls, meters, readings, numbers, badges, tables and
[charts](charts.md). Show the value too, so that colour is never the only sign.

```html
<input type="range" min="0" max="100" value="90" data-wui-colors="load" aria-label="Load">
<output data-wui="reading" data-value="21.4" data-min="10" data-max="30" data-unit="°C"
        data-wui-colors="18:cold 21:success 26:hot">Living room</output>
<table class="wui-table" data-wui-colors="load" data-items="td[data-value]">
  <tr><th>CPU</th><td data-value="12">12 %</td><td data-value="95">95 %</td></tr>
</table>
```

| Attribute | Does |
|---|---|
| `data-wui-colors` | A scale: `heat` (cold to hot), `cool` (hot to cold), `good` (red low, green high), `load` (green low, red high), `water`, `spectrum`, or your own stops. |
| `data-min`, `data-max` | The range, 0 and 100 if not said. A control's own `min` and `max` also count. |
| `data-value` | The value, on elements that are not controls. |
| `data-items` | A CSS selector: each match inside is coloured by its own `data-value` or text. |

Your own stops are colour names, spread evenly (`cold success hot`) or placed at values (`18:cold 26:hot`). The names are
`cold mild warm hot sun violet mist deep success warning danger info accent second neutral`.

The colour changes when the value does: by typing or dragging, by a live value, or when `data-value` changes. It has no events or
keys of its own. Without the script there is no scale colour. For icons, see [Icons](icons.md#colour-by-value).

## Dividers

Lines between things, drawn in the theme's own line. This is CSS only, so it needs no script and has no keys or events.

```html
<article class="wui-card wui-divided">
  <div class="wui-card-head"><h3>Orders</h3></div>
  <div class="wui-card-body">Three orders are waiting.</div>
  <div class="wui-card-foot"><button class="wui-button wui-small" type="button">Open</button></div>
</article>

<div class="wui-divider"><span>or</span></div>
<hr class="wui-divider wui-divider-dashed">
<div class="wui-row">
  <button class="wui-button" type="button">Back</button><hr><button class="wui-button" type="button">Next</button>
</div>
```

| Class | Does |
|---|---|
| `wui-divided` | On a card, dialog, drawer, widget, guide, section or the whole page: a line under each head and over each foot. On a menu, list, stack or row: lines between the parts. |
| `wui-undivided` | Takes those lines away again. |
| `wui-divider` | A line with words or an icon in it (`<div>`), or a plain line (`<hr>`). |
| `wui-divider-start` | Puts the words at the start. |
| `wui-divider-dashed`, `wui-divider-thick`, `wui-divider-fade` | Other kinds of `<hr>`. |

An `<hr>` directly in a row or toolbar stands upright.
