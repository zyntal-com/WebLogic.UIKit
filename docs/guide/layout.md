# Layout

Breakpoints, containers, two grids and the z-index scale. CSS only: no script, and nothing needs a `style` attribute.
Your layout needs `{ui_kit}`. The gallery page **Layout** shows each example live, with **Copy code**.

- [Breakpoints](#breakpoints)
- [Containers](#containers)
- [Grid](#grid)
- [Columns](#columns)
- [Gutters](#gutters)
- [CSS grid](#css-grid)
- [Z-index](#z-index)

## Breakpoints

| Name | From | In class names |
|---|---|---|
| xs | 0 | no prefix: `wui-col-6` |
| sm | 36rem (576px) | `wui-sm:col-6` |
| md | 48rem (768px) | `wui-md:col-6` |
| lg | 64rem (1024px) | `wui-lg:col-6` |
| xl | 80rem (1280px) | `wui-xl:col-6` |
| 2xl | 96rem (1536px) | `wui-2xl:col-6` |

A class with a breakpoint applies from that width **and wider**. In your own stylesheet write the colon with a backslash:
`.wui-md\:col-6`.

The flex grid and the utilities follow the width of the **window**. The CSS grid and the stacks follow the width of
**their own box** (container queries). `wui-contains-inline` makes any element such a box for your own `@container` rules.

To change the widths, change `$breakpoints` and `$containers` in `src/scss/system/_breakpoints.scss` and build again.

## Containers

A container is centred and padded.

| Class | Full width | Then at most |
|---|---|---|
| `wui-container` | below sm | 33.75, 45, 60, 75, 90rem from sm, md, lg, xl, 2xl |
| `wui-sm:container` ... `wui-2xl:container` | below that breakpoint | the same from there on |
| `wui-container-fluid` | always | |

The padding at each side is 0.75rem at size M. Change it with `--wui-container-pad` in your stylesheet.

```html
<div class="wui-container">
  <div class="wui-cols">
    <div class="wui-col-12 wui-md:col-8">Text</div>
    <div class="wui-col-12 wui-md:col-4">Beside it</div>
  </div>
</div>
```

## Grid

Twelve columns: a `wui-cols` row with columns as its children. (`wui-row` is something else: things side by side. `wui-grid`
is as many equal boxes as fit.)

| Class | On | What it does |
|---|---|---|
| `wui-cols` | row | the row |
| `wui-col-1` ... `wui-col-12` | column | that many twelfths |
| `wui-col` | column | an equal share of what is left |
| `wui-col-auto` | column | as wide as its content |
| `wui-row-cols-1` ... `-6`, `wui-row-cols-auto` | row | every column the same, said once |
| `wui-offset-1` ... `wui-offset-11` | column | empty twelfths before it (`wui-md:offset-0` takes it away again) |

All of them take a breakpoint. A column with no class is a full line. Columns that add up to more than 12 wrap. A row
inside a column is a new grid of twelve.

```html
<div class="wui-cols wui-row-cols-1 wui-md:row-cols-3">
  <div>One</div>
  <div>Two</div>
  <div>Three</div>
</div>
```

Outside a `wui-cols` row, `wui-col-6` is half of its parent and `wui-offset-3` a quarter of it.

A `wui-col` is never narrower than its longest word: rather than cutting it, the row moves columns to a new line. Where
long content should be cut off or scroll inside the column, give the column `wui-min-w-0`.

## Columns

| To | Use |
|---|---|
| Place columns across | `wui-justify-content-start`, `-center`, `-end`, `-between`, `-around`, `-evenly` on the row |
| Place them down | `wui-align-items-start`, `-center`, `-end` on the row; `wui-align-self-*` on one column |
| Change the order | `wui-order-first`, `wui-order-0` ... `-5`, `wui-order-last` |
| Start a new line | an empty `<div class="wui-w-100"></div>`; add `wui-d-none wui-md:d-block` to do it from md only |

Order changes what is seen, not the order for the keyboard and screen readers. Do not use it where the order matters.

## Gutters

The gap between columns is 1.5rem at size M. It is a real `gap`: rows have no negative margins and columns no padding.

| Class | What it does |
|---|---|
| `wui-g-0` ... `wui-g-12` | across and down |
| `wui-gx-*` | across |
| `wui-gy-*` | down, between wrapped lines |

A step is one unit of the theme's spacing (0.25rem at size M), so gutters follow `data-wui-size`. All take a breakpoint.
Use these, not `wui-gap-*`, on a `wui-cols` row: the column widths are worked out from them. Put a new `wui-cols` or
`wui-cssgrid` **inside** a column, not on it: the column's width would be worked out with the inner gutter.

With a very wide gutter in a narrow window, many small columns wrap onto more lines. On a CSS grid `wui-g-*` and
`wui-gx-*` shrink instead, so they never push the page sideways; `wui-gap-*` is taken as written.

## CSS grid

`wui-cssgrid` has twelve tracks and a gap of 1.5rem both ways. Children with no class take one track each.

| Class | What it does |
|---|---|
| `wui-g-col-1` ... `wui-g-col-12` | spans that many tracks |
| `wui-g-start-1` ... `wui-g-start-11` | begins at that track |
| `wui-grid-cols-1`, `-2`, `-3`, `-4`, `-6` | another number of tracks |
| `wui-grid-cols-subgrid` | a grid inside a grid uses the outer tracks |
| `wui-grid-rows-2`, `-3` | rows laid out in advance |
| `wui-gap-*`, `wui-g-*`, `wui-gx-*`, `wui-gy-*` | the gaps |

```html
<div class="wui-cssgrid">
  <div class="wui-g-col-12 wui-md:g-col-8">Text</div>
  <div class="wui-g-col-12 wui-md:g-col-4">Beside it</div>
</div>
```

Here `md` means **the grid is at least 48rem wide**, wherever it stands. For another number of tracks or rows, set
`--wui-grid-columns` or `--wui-grid-rows` on the grid in your stylesheet. Because the grid measures itself, it cannot
take its width from its content: inside a row it takes the room there is.

## Z-index

| Name | Value | Used by the kit for |
|---|---|---|
| menu | 1000 | suggestion and search lists; the arrange bar is one below |
| sticky | 1010 | sticky classes, the round corner button |
| fixed | 1020 | fixed classes, the dock, the reading bar |
| drawer | 1030 | |
| dialog | 1040 | the blocking overlay |
| popover | 1050 | |
| tooltip | 1060 | |
| toast | 1070 | toasts; the loading bar is one above |

Each is a class, `wui-z-fixed`, and a custom property, `var(--wui-z-fixed)`. Dialogs, menus, popovers and tooltips of the
kit open in the browser's top layer, above every `z-index`. Inside a component use `wui-z-1`, `-2`, `-3`, and `wui-z-0`
or `wui-z-n1` to close it off or put something behind.
