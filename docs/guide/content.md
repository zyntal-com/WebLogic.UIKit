# Text, images and tables

Plain HTML inside `.wui` looks finished without a class: headings `h1` to `h6`, lists (also nested and `<dl>`), links,
`abbr`, `address`, `blockquote`, `fieldset`, `legend`, `details`, `textarea`, text fields, `table` and `iframe`. A `<button>`
without a class gets a look when it sits directly in a plain `fieldset`, `form` or `p`. Every class of the kit and every rule
of your site wins over these.

On narrow screens `h1` to `h4` (and `wui-h1` to `wui-h4`) are made smaller, so long words fit; `h5` and `h6` are already at
the size of the text or below and stay so.

## Text

<!-- ex:text -->
```html
<p class="wui-display">A large heading</p>
<p><span class="wui-mark">Marked</span>, <abbr class="wui-initialism" title="value added tax">vat</abbr>.</p>
<p class="wui-fine">Smaller text.</p>
<figure class="wui-quote"><blockquote><p>Measure twice, cut once.</p></blockquote><figcaption>An old saying</figcaption></figure>
<ul class="wui-list-inline"><li>One</li><li>Two</li></ul>
<dl class="wui-dl-side"><dt>Order</dt><dd>1048</dd></dl>
```

`wui-list-plain` takes the bullets away. `wui-quote` takes `wui-center` or `wui-end`. In `wui-prose` tables, inline code and
`details` are styled; put `wui-not-prose` round a part that should keep the plain look.

## Images and figures

<!-- ex:images -->
```html
<img class="wui-thumbnail" src="quay.jpg" alt="The quay">
<figure class="wui-figure wui-figure-center"><img class="wui-rounded-circle" src="anna.jpg" alt="Anna"><figcaption>Anna</figcaption></figure>
```

`wui-figure-end` puts the caption at the end. Rounding and floating come from the [utilities](utilities.md).

## Tables

<!-- ex:tables -->
```html
<div class="wui-table-wrap wui-table-framed wui-scroll-md" tabindex="0" role="group" aria-label="Orders">
  <table class="wui-table wui-table-columns wui-caption-end">
    <caption>Orders</caption>
    <thead><tr><th>Order</th><th>Status</th></tr></thead>
    <tbody><tr class="wui-success"><td>1048</td><td>Paid</td></tr><tr><td>1049</td><td class="wui-danger">Late</td></tr></tbody>
    <tfoot><tr><th scope="row">Orders</th><td>2</td></tr></tfoot>
  </table>
</div>
```

| Class or attribute | Does |
|---|---|
| A tone (`wui-success`, …) on `tr`, `td` or `th` | Tints it; say the same in words |
| `wui-active` or `aria-current` on a row or cell | Marks it |
| `wui-table-columns`, `wui-table-plain`, `wui-table-still` | Striped columns, no borders, no hover |
| `wui-table-top`, `wui-table-bottom`, `wui-caption-end` | Vertical alignment, caption below |
| A second `<tbody>` | A thicker line between the groups |
| `wui-table-framed` on the wrapper | A rounded outline |
| `wui-scroll-sm` … `wui-scroll-2xl` on the wrapper | Under that width the table keeps its own and scrolls sideways |
| `wui-table-stack` with `wui-table-stack-sm` or `-lg` | Rows become records; `-lg` below 64rem. `wui-table-stack` alone is below 48rem, so `-sm` is used without it |
