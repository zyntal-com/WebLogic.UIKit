# Icons

The kit has 764 icons of its own. They are inside the stylesheet, so there is nothing more to load and they show without the
script. An icon takes the colour and size of the text around it.

To find one, open the gallery's `/icons` page: it searches in 16 groups and copies the class. The names are also the file names
in [`src/icons`](https://github.com/zyntal-com/WebLogic.UIKit/tree/main/src/icons).

## Use one

Add `wui-icon-NAME` to an element. On its own, use an `<i>`:

```html
<i class="wui-icon-bell" aria-hidden="true"></i>
<button class="wui-button wui-icon-plus" type="button">Add order</button>
<button class="wui-button wui-square wui-icon-trash wui-danger" type="button" aria-label="Delete"></button>
<a href="/customers"><i class="wui-icon-users" aria-hidden="true"></i> Customers</a>
```

- Buttons and the kit's menus leave a space between the icon and the words. In running text or a plain link, use an `<i>` and a space.
- An icon alone says nothing to a screen reader. Give the button or link an `aria-label`, or add text.
- `wui-icon-left` and `wui-icon-right` turn around in right-to-left pages.
- Some elements take the name in an attribute, such as `data-icon="bulb"`. Their pages say so.

An icon is not a control: it has no events, live values or keys. The button or link it stands on works as usual.

| Attribute | Does |
|---|---|
| `data-wui-colors` | Colour by value, on a `<span>` (see below). |
| `data-value`, `data-min`, `data-max` | The value and its range for that colour. |

## Size

Icons follow the font size. `wui-icon-2x` and `wui-icon-3x` make them two or three times as big.

```html
<i class="wui-icon-home wui-icon-2x" aria-hidden="true"></i>
```

## Tint

`wui-tint-NAME` colours only the icon, not the text beside it.

| Kind | Names |
|---|---|
| Temperature and light | `cold`, `mild`, `warm`, `hot`, `sun`, `violet` |
| Meaning | `success`, `warning`, `danger`, `info`, `accent`, `muted` |
| Fades of several colours | `rainbow`, `sunset`, `ocean`, `forest` |

```html
<i class="wui-icon-snow wui-tint-cold" aria-hidden="true"></i>
<i class="wui-icon-heart wui-icon-2x wui-tint-rainbow" aria-hidden="true"></i>
```

## Movement

`wui-anim-NAME`: `spin`, `pulse`, `beat`, `bounce`, `shake`, `ring`, `blink`, `float`, `flip`, `pop`, `rise`.

```html
<i class="wui-icon-bell wui-tint-warm wui-anim-ring" aria-hidden="true"></i>
<i class="wui-icon-heart wui-anim-beat wui-anim-once" aria-hidden="true"></i>
<button class="wui-button wui-icon-refresh wui-anim-spin wui-anim-hover" type="button">Reload</button>
```

| Class | Does |
|---|---|
| `wui-anim-hover` | Moves only while the element with the class is pointed at or has keyboard focus. Put the classes on the button or link itself; on an `<i>` inside it, only pointing at the icon moves it. |
| `wui-anim-once` | Moves twice, then stands still. |

Set `--wui-anim-time` in your CSS to change the speed. Nothing moves for visitors who ask their system for less motion.

## Colour by value

[`data-wui-colors`](themes.md#colour-scales-data-wui-colors) can colour an icon by a value. Use a `<span>`: on an `<i>` the
colour does not show.

```html
<span class="wui-icon-thermometer wui-icon-3x" data-value="28" data-min="10" data-max="30"
      data-wui-colors="heat" role="img" aria-label="28 degrees"></span>
```

It follows `data-value` when that changes. Without the script the icon keeps the text colour.

## Your own SVG

Draw it on a square `viewBox`. Only its shape is used: the colour comes from the text, so a many-coloured drawing turns into one
colour.

Add a class in your `site.css`. A path in `url()` is relative to the CSS file, so this finds `assets/logo.svg`:

```css
.wui-icon-logo::before {
  content: "";
  display: inline-block;
  width: 1.125em;
  height: 1.125em;
  background: currentcolor;
  mask: url("logo.svg") center / contain no-repeat;
}
```

```html
<i class="wui-icon-logo wui-tint-info" aria-hidden="true"></i>
```

Tints and movements work on it, and so does `data-icon="logo"` on a device tile.

To replace one of the kit's icons everywhere, set its variable. Use a path from the site's root here, because a relative one is
looked up beside the kit's stylesheet and not found:

```css
:root { --wui-i-home: url("/assets/my-home.svg"); }
```
