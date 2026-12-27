# Small things

Single elements that do one job. Each is a `data-wui` on ordinary HTML.

## Press twice to do it

```html
<button class="wui-button wui-danger" type="button" data-wui="sure">Delete</button>
```

The first press asks, a second within four seconds does it. The same with a mouse, the keyboard and a screen reader.
It guards against a slip of the finger; the server must still check who may delete. **Without the script** the first press does it.

## Push to unlock

```html
<button type="button" data-wui="unlock" data-icon="lock">Slide to open</button>
```

A handle that has to be pushed to the other end. With the keyboard or a screen reader it asks for a second press instead.

## Copy

```html
<button class="wui-button" type="button" data-wui="copy" data-text="Hello">Copy</button>
<button class="wui-button" type="button" data-wui="copy" data-from="order-number">Copy the number</button>
```

`data-from` takes the value of a field, or the text of any other element. Put `data-wui="copy"` around several elements with
`data-text` and a press on one copies that one.

## Tooltip

```html
<button class="wui-button wui-square wui-icon-star" type="button" aria-label="Favourite" title="Keep it on top" data-wui="tip"></button>
```

Our own tooltip in place of the browser's, also for the keyboard; Escape closes it. **Without the script** the browser shows `title`. Placement, triggers, delay and methods: [Windows and panels](windows.md#tooltips).

## Rolling number

```html
<strong data-wui="tally" data-decimals="1" data-unit=" kW" data-wui-live="solar">1.8 kW</strong>
```

Rolls to the new value whenever the text changes.

## Carousel

```html
<div class="wui-carousel" data-wui="carousel">
  <div class="wui-slides" aria-label="Pictures">
    <figure class="wui-figure"><img src="one.jpg" alt="The harbour"></figure>
    <figure class="wui-figure"><img src="two.jpg" alt="The workshop"></figure>
  </div>
</div>
```

Adds buttons and dots. It moves by itself only when asked to ([all its settings](variants.md#carousel)). **Without the script** the strip is scrolled by hand.

## Before and after

```html
<div class="wui-compare" data-wui="compare">
  <img src="before.jpg" alt="Before">
  <img src="after.jpg" alt="After">
  <input type="range" aria-label="How much of the new picture to show" value="50">
</div>
```

## Paint over checkboxes

```html
<fieldset class="wui-paint" data-wui="paint">
  <legend>Hours</legend>
  <label><input type="checkbox" name="hour" value="8">8</label>
  <label><input type="checkbox" name="hour" value="9">9</label>
</fieldset>
```

Press one box and pull over the others to do the same to them. Each changed box sends its own `change`.

## Search in a list

```html
<input class="wui-input" type="search" aria-label="Search" data-wui="filter" data-of="list">
<ul id="list">
  <li>Oak table</li>
  <li data-words="seat stool">Chair</li>
</ul>
```

Shows the entries that have every typed word in their text or `data-words`. `data-items="selector"` when the entries are not the
direct children; an element with `data-filter-group` is hidden when none of its entries is left. Escape empties the field.
It searches what is on the page; for long lists search on the server.
