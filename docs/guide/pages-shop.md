# Shop pages

Twelve finished pages for a small shop, Harbour: copy the template, put your own words and pictures in it. The shop, its
goods and its people are made up, and the pictures are SVG drawings in `gallery/themes/gallery/assets/shop-*.svg`.

They are ordinary HTML and CSS. All of them work without the script; the few things a script adds are named below.

| Page | Template | Made of |
|---|---|---|
| Landing page | `shop.html` | `wui-shop-hero`, `wui-feature` cards, `wui-products`, `wui-showcase`, `wui-quote`, `wui-cta`, `wui-foot-columns` |
| Pricing | `shop-pricing.html` | `wui-period` with `wui-segment`, `wui-plan`, `wui-table wui-matrix`, `wui-accordion` |
| Products | `shop-products.html` | `wui-with-aside`, `wui-facets`, `wui-product`, search with `data-wui="filter"` |
| Product | `shop-product.html` | `wui-duo`, `wui-pview`, `wui-buybox`, `wui-option-card`, `data-wui="counter"` and `"tabs"`, `wui-specs`, `wui-reviews` |
| Basket and checkout | `shop-checkout.html` | `wui-checkout`, `wui-steps`, `wui-lines`, `wui-sum`, `wui-fields` |
| Order confirmation | `shop-order.html` | `wui-thanks`, `data-wui="copy"`, `wui-timeline`, `wui-lines` |
| Invoice | `shop-invoice.html` | `wui-invoice`, `wui-table-stack`, `wui-specs`, `wui-sum` |
| Search results | `shop-search.html` | `wui-facets`, `wui-chip`, `wui-result`, `wui-pager` |
| 404, 500, offline, maintenance | `shop-404.html` and so on | `wui-status` |

## The classes

| Class | What it does |
|---|---|
| `wui-canvas` | The page's widest measure, in the middle. With `wui-narrow`, for text and papers |
| `wui-section-head`, `wui-kicker`, `wui-lead` | A centred title, the small words over it and the larger text under it |
| `wui-shop-hero` | A card in two halves, `wui-shop-hero-words` and `wui-shop-hero-picture`; one over the other when narrow |
| `wui-cta` | A card on the accent colour; `wui-cta-main` is its light button |
| `wui-products` | As many product cards in a row as fit. `--wui-min` sets the narrowest |
| `wui-product` | `wui-product-picture`, `wui-product-flag`, a body and `wui-product-buy` |
| `wui-price`, `wui-stars` | A price with the old one in `<s>`; stars, with the empty ones in an inner `<span>` |
| `wui-with-aside` | `wui-aside` beside `wui-content`, or over and under when there is no room |
| `wui-status` | A picture, a title, words and buttons in the middle of the page |
| `wui-no-print` | Left out on paper |

## Switches without a script

**Monthly and yearly.** Inside `wui-period`, `wui-if-month` shows until `<input value="year">` is checked, then `wui-if-year`.

**Filters.** Inside `wui-facets`, a checked `<input data-facet="2">` hides every `wui-facet-item` whose `data-facets` lacks `2`.
The values are `1` to `8`, `s` and `o`. Use radio buttons for "one of these" and checkboxes for "only these"; a radio without
`data-facet` shows all. It filters what is on the page: for a long list, send the form and filter on the server.

**Pictures.** In `wui-pview`, the n-th radio button in `wui-thumbs` shows the n-th child of `wui-pview-stage` (up to 8).

**Steps.** The checkout's steps are links to `wui-checkout-step` sections; the one in the address is shown, else the first. The
n-th link in `wui-steps` belongs to the n-th section. One form holds everything (`form="shop-order"` on the fields), so nothing is
lost between steps. No field is `required`, as a browser cannot point to a field in a hidden step: check on the server and send the
person back to the step (`/shop/checkout#shop-step-delivery`).

## What your server gets

| Posted to | Fields |
|---|---|
| `/shop/basket` | `product`, `colour`, `quantity`; from the basket: `quantity-{product}` |
| `/shop/basket/remove` | `remove`, `quantity-{product}` |
| `/shop/basket/code` | `code`, `quantity-{product}` |
| `/shop/order` | `name`, `email`, `phone`, `street`, `zip`, `city`, `delivery`, `payment`, `note`, `terms` |
| `/shop/club` | `plan` |
| `/shop/letter` | `email` |
| `/shop/search` (GET) | `q` |

The prices and sums in the pages are written out: work them out on the server.

## Printing

The invoice prints alone on light paper with the browser's own Print. The button on the page needs one line in your own script:

```js
document.addEventListener('click', ({ target }) => target.closest?.('[data-demo="print"]') && print());
```
