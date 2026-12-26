# Utilities

One class, one job. They win over the look of the components; your own stylesheet still wins over them. Spacing follows
`data-wui-size`, colours follow the theme and light or dark, and starts and ends turn with right-to-left text. The gallery
page **Utilities** shows each group live, with **Copy code**.

Where the table says **by breakpoint**, `wui-d-none` also exists as `wui-sm:d-none`, `wui-md:d-none` and so on
(see [Layout](layout.md#breakpoints)).

`tone` below is `primary`, `second`, `success`, `warning`, `danger`, `info` or `neutral`. A **step** is 0 to 12 units of the
theme's spacing (0.25rem each at size M).

## Layout

| Classes | By breakpoint | What they do |
|---|---|---|
| `wui-d-none`, `-inline`, `-inline-block`, `-block`, `-grid`, `-inline-grid`, `-flex`, `-inline-flex`, `-table`, `-table-row`, `-table-cell`, `-contents`, `-flow-root` | yes | `display` |
| `wui-float-start`, `-end`, `-none` | yes | |
| `wui-object-fit-contain`, `-cover`, `-fill`, `-scale`, `-none` | yes | pictures and video |
| `wui-overflow-auto`, `-hidden`, `-visible`, `-scroll`; also `-x-` and `-y-` | | |
| `wui-position-static`, `-relative`, `-absolute`, `-fixed`, `-sticky` | | |
| `wui-top-0`, `-50`, `-100`; also `bottom-`, `start-`, `end-` | | edges |
| `wui-translate-middle`, `-middle-x`, `-middle-y` | | centre on the point given by the edges |
| `wui-z-n1`, `-0` ... `-3`, `-menu`, `-sticky`, `-fixed`, `-drawer`, `-dialog`, `-popover`, `-tooltip`, `-toast` | | [z-index](layout.md#z-index) |
| `wui-contains-inline`, `-size` | | makes a container for `@container` |
| `wui-ratio-auto`, `-1x1`, `-4x3`, `-16x9`, `-21x9` | | `aspect-ratio` |
| `wui-align-baseline`, `-top`, `-middle`, `-bottom`, `-text-top`, `-text-bottom` | | `vertical-align` |

## Flex and grid

| Classes | By breakpoint |
|---|---|
| `wui-flex-fill`, `-row`, `-column`, `-row-reverse`, `-column-reverse`, `-grow-0`, `-grow-1`, `-shrink-0`, `-shrink-1`, `-wrap`, `-nowrap`, `-wrap-reverse` | yes |
| `wui-justify-content-start`, `-end`, `-center`, `-between`, `-around`, `-evenly` | yes |
| `wui-justify-items-*` (start, end, center, stretch), `wui-justify-self-*` (start, end, center) | yes |
| `wui-align-items-*` (start, end, center, baseline, stretch) | yes |
| `wui-align-content-*` (start, end, center, between, around, stretch) | yes |
| `wui-align-self-*` (auto, start, end, center, baseline, stretch) | yes |
| `wui-place-items-*` (start, end, center, stretch) | yes |
| `wui-grid-cols-1`, `-2`, `-3`, `-4`, `-6`, `-subgrid`, `-fill` | yes |
| `wui-grid-auto-flow-row`, `-column`, `-dense` | yes |
| `wui-order-first`, `-0` ... `-5`, `-last` | yes |

## Spacing

All by breakpoint.

| Classes | What they do |
|---|---|
| `wui-m-*`, `mx-`, `my-`, `mt-`, `me-`, `mb-`, `ms-` + step or `auto` | margin |
| `wui-me-n1`, `-n2`, `wui-ms-n1`, `-n2` | a little negative margin |
| `wui-p-*`, `px-`, `py-`, `pt-`, `pe-`, `pb-`, `ps-` + step | padding |
| `wui-gap-*`, `wui-row-gap-*`, `wui-column-gap-*` + step | gap of flex and grid |
| `wui-space-x-*`, `wui-space-y-*` + step | margin between children, outside flex and grid |
| `wui-divide-x`, `wui-divide-y`, `-0` | lines between children |

`t` and `b` are top and bottom; `s` and `e` are start and end of the line.

```html
<div class="wui-d-flex wui-flex-column wui-md:flex-row wui-gap-3 wui-p-5">
  <a class="wui-button" href="/orders">Orders</a>
  <a class="wui-button wui-line wui-md:ms-auto" href="/help">Help</a>
</div>
```

## Sizing

| Classes | What they do |
|---|---|
| `wui-w-1` ... `wui-w-12` | 1 to 12rem at size M |
| `wui-w-25`, `-50`, `-75`, `-100`, `-auto`, `-min`, `-max`, `-fit` | width |
| `wui-h-25` ... `wui-h-fit` | height, the same words |
| `wui-max-w-100`, `wui-min-w-0`, `wui-min-w-100`, `wui-max-h-100`, `wui-min-h-0`, `wui-min-h-100` | limits |
| `wui-vw-100`, `wui-min-vw-100`, `wui-dvw-100`, `wui-min-dvw-100`; `vh`, `dvh` the same | the window |

## Text

| Classes | What they do |
|---|---|
| `wui-text-start`, `-center`, `-end` | by breakpoint |
| `wui-text-lowercase`, `-uppercase`, `-capitalize` | case |
| `wui-text-wrap`, `-nowrap`, `-balance`, `-pretty`, `-break` | wrapping |
| `wui-fs-xs`, `-sm`, `-md`, `-lg`, `-xl`, `-2xl` ... `-6xl` | size, as steps of the theme's text |
| `wui-text-xs` ... `wui-text-6xl` | size and line height |
| `wui-fw-lighter`, `-light`, `-normal`, `-medium`, `-semibold`, `-bold`, `-bolder` | weight |
| `wui-fst-italic`, `-normal` | style |
| `wui-lh-1`, `-sm`, `-md`, `-lg` | line height (`md` is the theme's) |
| `wui-font-body`, `-head`, `-number`, `-monospace`, `-tabular-nums` | the theme's fonts, and figures of equal width |
| `wui-text-decoration-none`, `-underline`, `-line-through` | |

## Colours

| Classes | What they do |
|---|---|
| `wui-fg-{tone}`, `-body`, `-muted`, `-surface`, `-white`, `-black`, `-reset` | text colour |
| `wui-fg-1` ... `wui-fg-4` | text, a step paler each time |
| `wui-fg-emphasis-{tone}` | stronger |
| `wui-fg-contrast-{tone}` | what is readable on that tone |
| `wui-fg-opacity-10` ... `-100` | in tens, and also `-25` and `-75` |
| `wui-bg-{tone}`, `-page`, `-surface`, `-raised`, `-field`, `-ink`, `-white`, `-black`, `-transparent`, `-inherit` | background |
| `wui-bg-1` ... `wui-bg-4` | the surface, a step stronger each time |
| `wui-bg-subtle-{tone}`, `wui-bg-muted-{tone}` | pale backgrounds |
| `wui-bg-opacity-*`, `wui-bg-gradient` | |
| `wui-theme-contrast`, `-subtle`, `-muted`, `-border` | background and text together, in the tone of the element or its surroundings |
| `wui-theme-reset` | back to the accent |
| `wui-color-scheme-light`, `-dark`, `-auto` | |

`wui-fg-success` sets one colour. `wui-success wui-theme-subtle` gives a matching pair. Check the contrast when you thin a
colour with an opacity class.

## Borders, corners and shadows

| Classes | What they do |
|---|---|
| `wui-border`, `-top`, `-end`, `-bottom`, `-start`, `-x`, `-y`; `-0` removes | the theme's line |
| `wui-border-1` ... `-5`, `wui-border-keyline` | width |
| `wui-border-{tone}`, `-line`, `-ink`, `-muted`, `-surface`, `-white`, `-black`, `-transparent`, `-subtle`, `-emphasized` | colour |
| `wui-border-subtle-{tone}`, `wui-border-opacity-*` | softer colour |
| `wui-rounded`, `-0` ... `-9`, `-circle`, `-pill` | corners, from the theme's own (a square theme stays square) |
| `wui-rounded-top`, `-end`, `-bottom`, `-start`, with the same endings | two corners |
| `wui-rounded-size-*` | the size the four side classes use |
| `wui-shadow`, `-xs`, `-sm`, `-lg`, `-xl`, `-none` | |
| `wui-shadow-{tone}`, `-current`, `-black`, `-white`, `wui-shadow-opacity-10` ... `-100` | colour and strength (50 is as drawn) |
| `wui-opacity-0`, `-25`, `-50`, `-75`, `-100` | |

## Links, interaction and motion

| Classes | What they do |
|---|---|
| `wui-link-opacity-*` | colour of a link, thinned (the same steps as `wui-fg-opacity-*`) |
| `wui-underline-{tone}`, `-body`, `-muted` | colour of the underline |
| `wui-underline-offset-1`, `-2`, `-3`, `wui-underline-thickness-1` ... `-5`, `wui-underline-opacity-*` | the underline |
| the four above with `-hover` | only while pointed at |
| `wui-visible`, `wui-invisible` | keeps its room |
| `wui-user-select-all`, `-auto`, `-text`, `-none` | |
| `wui-pe-none`, `wui-pe-auto` | pointer events |
| `wui-transition-none`, `wui-animation-none` | no motion |
| `wui-animation-shake`, `wui-animation-pop` | once; not for people who ask for less motion |

## Helpers

| Classes | What they do |
|---|---|
| `wui-hstack`, `wui-vstack` | a row, a column. By breakpoint inside a `wui-stack-container`, measured on that box. (`wui-stack` is an older class: a grid with a gap) |
| `wui-vr` | a line between things |
| `wui-link-icon`, `wui-link-icon-hover` | a link with an icon that moves when pointed at |
| `wui-stretched-link` | the whole nearest `wui-position-relative` box is the link |
| `wui-focus-ring` | the focus outline, in the tone of the element |
| `wui-hover-lift` | rises when pointed at or focused |
| `wui-text-truncate` | one line with three dots (give it a width) |
| `wui-visually-hidden`, `wui-visually-hidden-focusable` | for screen readers; the second shows when it has the focus |
| `wui-sticky-top`, `wui-sticky-bottom` (by breakpoint) | stays while the page moves |
| `wui-fixed-top`, `wui-fixed-bottom` | stays over the window; leave room for it |

## Printing

A background from `wui-bg-*` or `wui-theme-*` is printed with its text colour, and a `wui-color-scheme-dark` area is
printed light. Breakpoints on paper follow the width of the sheet.
