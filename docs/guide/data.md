# Data tables

`data-wui="grid"` gives a table sorting, search, pages and choosing of rows. The rows can be the table's own, a JSON list, or
come from your server a page at a time. [`data-wui="table"`](getting-started.md) (choosing rows only) works as before.

The gallery shows all of it under **Data**, and so does `demo/index.html`.

## A table you already have

```html
<table class="wui-table" id="orders" data-wui="grid" data-page-size="10">
  <thead><tr>
    <th scope="col" data-field="id">Order</th>
    <th scope="col" data-field="customer">Customer</th>
    <th scope="col" data-field="amount" data-type="money">Amount</th>
    <th scope="col" data-field="date" data-type="date">Ordered</th>
  </tr></thead>
  <tbody>
    <tr><td>2248</td><td>Lund Møbler</td><td class="wui-end" data-value="12400.00">12,400.00</td><td><time datetime="2026-12-24">24 Dec 2026</time></td></tr>
  </tbody>
</table>
```

Without the script it is still the whole table. The script sorts by `data-value`, then by `<time datetime>`, then by the text
in the cell. Write `data-value` for numbers when the text is not plain. A header that already holds a link (your own sorting
without a script) keeps the link; with the script, a press sorts in the browser. `aria-sort` on a header says how the rows
are sorted when the page arrives.

## A list in the page, or in a file

The head describes the columns. The rows are objects, or arrays (then `data-field` is the position, `"0"`, `"1"`…).

```html
<table class="wui-table" data-wui="grid" data-page-size="10">
  <thead><tr>
    <th data-field="id" data-title>Order</th>
    <th data-field="customer.name">Customer</th>
    <th data-field="status" data-type="badge" data-format="open:info:Open, paid:success:Paid">Status</th>
    <th data-field="amount" data-type="money" data-format="DKK">Amount</th>
  </tr></thead>
  <script type="application/json">
    [{ "id": 1, "customer": { "name": "Café Nord" }, "status": "paid", "amount": 860 }]
  </script>
</table>
```

With `data-src="/orders.json"` the list is fetched from your own site instead; `{ "items": [...] }` is read too. While it is
on its way the table shows grey rows. If it cannot be fetched there is a **Try again** button. `data-empty="No orders yet"`
is what an empty list says.

100,000 rows are fine: only the page that is shown is drawn, and a column is prepared for sorting the first time it is used.
(A list in the address of a `data-src` is still fetched whole. Past a few megabytes, let the server page.)

Search looks at the values as the data has them (`2026-12-24`, `12400`), and at the labels of badges and icons. A head of
two rows works when the last one has one `<th>` for every column; merged cells in the rows are not supported. A row of one
cell across the whole table ("No orders") is taken as a note, not as a row.

## Rows that arrive: `data-live`

```html
<table class="wui-table" data-wui="grid" data-live="orders" data-key="id">
```

```js
wui.live.set('orders', JSON.stringify({ id: 3102, status: 'packed' }));   // changes that row (only what you send)
wui.live.set('orders', JSON.stringify({ id: 3109, customer: 'Bo' }));     // a key that is new: a new row, first
wui.live.set('orders', JSON.stringify({ id: 3101, _remove: true }));      // takes it away
```

A list of such objects works too. It comes from wherever [live values](live-and-state.md) come from. When the server pages,
any value of that name simply fetches the page again.

## Attributes of the grid

| Attribute | Meaning |
| --- | --- |
| `data-page-size="10"` | rows per page |
| `data-sizes="10 25 50 100"` | the choices; `all` (not with a server) and `none` (no choice) |
| `data-paging` | `pages` (default), `more` ("Load more"), `scroll` (on as you scroll, with the button too), `none` |
| `data-search="off"` | no search field |
| `data-select` | a checkbox on every row (a table that has checkboxes in its first column is found by itself) |
| `data-name="id"` | the name those checkboxes are sent with in a form, also the chosen rows of other pages |
| `data-key="id"` | which value says which row is which |
| `data-src`, `data-mode` | where rows come from; `data-mode="server"` or `"html"` for a page at a time |
| `data-url` | `history` (back button) or `replace`: page, size, sort and search in the address. `data-url-prefix="a."` when a page has two |
| `data-remember="name"` | keeps sorting and page size in this browser. An address that says otherwise wins |
| `data-sort="amount,-date"` | the sorting at the start |
| `data-empty` | what an empty list says |
| `data-icon-first`, `-previous`, `-next`, `-last`, `-more`, `-sort`, `-search`, `-actions`, `-detail`, `-ascending`, `-descending` | another [icon](icons.md) for that button |

## Attributes of a column (`<th>`)

| Attribute | Meaning |
| --- | --- |
| `data-field` | the name in the data, and in `sort=` |
| `data-type`, `data-format` | what the column holds, below |
| `data-title` | the column that names a row: the heading of its card, and what buttons are called |
| `data-less` | less important: in a narrow place it moves under its row |
| `data-sort="false"`, `data-search="false"` | leave it out |
| `data-wui-colors`, `data-min`, `data-max` | a [colour by value](themes.md) |

## Cell types

These draw what a list (JSON) holds. In a table you wrote yourself, and in rows from `data-mode="html"`, the cells stay as
you wrote them; `data-type` then only says how to sort and align. Everything from data is put in as text. An address is used
only if it is `http`, `https`, `mailto`, `tel` or relative.

| `data-type` | The value | Options |
| --- | --- | --- |
| (none) | text | |
| `number` | a number | `data-format="2"` decimals, or `bytes`, `bits`, `rate`, `byterate`, `duration`, `count`, `share` |
| `money` | a number | `data-format="DKK"` |
| `date` | `2026-12-24` or a full time | `data-format`: `date`, `short`, `long`, `time`, `datetime`, `ago` |
| `badge` | a word | `data-format="late:danger:Overdue, …"` (value, tone, label) |
| `icon` | a word | `data-format="true:bolt:Rush:warning, …"` (value, icon, label, tone) |
| `avatar` | a name | `data-image="photo"`: the field with a picture |
| `picture` | an address | `data-alt="title"` |
| `progress` | a number | `data-min`, `data-max` (0 to 100) |
| `link` | an address, or text with `data-href` | `data-href="/orders/{id}"`, `data-text="name"` |
| `actions` | none | a `<template>` in the `<th>` |

```html
<th data-field="load" data-type="number" data-wui-colors="load">Load %</th>
<th data-type="actions">
  <template>
    <a class="wui-icon-external" data-href="/orders/{id}">Open</a>
    <button type="button" class="wui-icon-edit" data-action="edit">Edit</button>
    <hr>
    <button type="button" class="wui-icon-trash wui-danger" data-action="delete">Delete</button>
  </template>
</th>
```

## Choosing rows and doing something with them

Put your buttons anywhere with `data-wui-bulk="<the table's id>"` and `hidden`. They appear beside the count when something
is chosen. `data-wui-count="<id>"` on any element shows the number, as with `data-wui="table"`.

```html
<div data-wui-bulk="orders" hidden><button type="button" class="wui-button wui-small" data-action="paid">Mark as paid</button></div>
```

```js
document.addEventListener('wui:action', ({ detail }) => {
  // detail.action: "paid"; detail.keys: ["2248", "2241"]; detail.bulk: true (false from a row's menu)
  // detail.rows: the records of a list, or the <tr> elements. With a server, only those of the page on screen.
});
```

"Select all" (every row that matches) is offered when the browser has all the rows. With a server it is not: the browser
cannot know which rows the others are. **The server must check again that the person may do the action to every key it
gets.** A chosen key is only what a browser says.

Events: `wui:selection` (`count`, `keys`), `wui:action`, `wui:grid` after each drawing (`total`, `page`, `size`, `sort`, `q`).
`element.dispatchEvent(new Event('wui:reload'))` fetches the rows again.

## Phones and narrow places

The grid answers to its own width, not the screen's. Below about 576 px each row becomes a card. If any column has
`data-less`, the table stays a table: those columns leave it below about 700 px and are shown under the row when its arrow is
pressed. Headers are not there on cards; the **Sort** button does the sorting.

## Keys and screen readers

It stays a real table. A header is a button (Shift adds a level); the first level carries `aria-sort`. The row menu opens
with Enter and moves with the arrows. The count line ("11–20 of 64") is announced.

## The server contract

```html
<table class="wui-table" data-wui="grid" data-src="/grid/orders" data-mode="server" data-url="history"> … </table>
```

The grid asks:

```
GET /grid/orders?page=2&size=25&sort=amount,-date&q=lund
```

`sort` lists `data-field` names; `-` means descending. It waits until typing stops, gives up on the question before, and
ignores an answer that comes late. The answer is JSON:

```json
{ "items": [ { "id": 1, "amount": 860 } ], "pagination": { "page": 2, "pageSize": 25, "totalItems": 1248 } }
```

This is what `WebPagedResult` of WebLogic looks like. Give every row an `id` (or name the value with `data-key`): without
it a chosen row is forgotten as soon as the page is fetched again. A `pageSize` smaller than the one asked for is believed,
and the pages are counted by it.

**The server must check everything, because anybody can write this address:**

1. **Sort names** against a list of your own. Never put a name from the request into a query. An unknown one is left out.
2. **Size** against a largest (WebLogic's is 100), **page** as a number of 1 or more. `WebPagination.Create` brings a page
   past the end back.
3. **Search** text cut to a length, and given to the database as a parameter. Escape `%` and `_` in a `LIKE`.
4. **Who is asking.** Filter the rows by what this person may see, before counting.
5. A last sort key that no two rows share, or a row can appear on two pages.

The gallery's `GridRequest.cs` does 1 to 3; copy it.

```csharp
string[] sortable = ["customer", "amount", "date"];

builder.MapApi("/grid/orders", async (r, ct) =>
{
    var ask = GridRequest.Read(r, sortable, defaultSize: 25, maxSize: 100);
    var total = await orders.CountAsync(userId, ask.Search, ct);
    var page = ask.Paginate(total);                       // WebPagination: clamps, gives Skip and PageSize
    var items = await orders.ListAsync(userId, ask.Search, ask.Sort, page.Skip, page.PageSize, ct);
    return WebResult.Json(new WebPagedResult<Order>(items, page));
});
```

Without `.AllowAnonymous()` and with your own access rule, the route is protected like any other.

## Partial pages: rows as HTML

With `data-mode="html"` the question is the same and the answer is rows that your own template wrote, so no JSON is needed.
Send one `<tbody>` with the total and the page:

```html
<tbody data-total="{model:total}" data-page="{model:page}">
{foreach:model:rows as o}<tr data-key="{o:id}"><td>{o:id}</td><td>{o:customer}</td></tr>
{/foreach}</tbody>
```

```csharp
builder.MapPage("/grid/rows", (r, ct) => ValueTask.FromResult<WebResult>(
    WebResult.Fragment("templates/order-rows", new { Total = total, page.Page, Rows = rows })));
```

The cells are in the order of the head. A checkbox column is added by the grid (`data-select`), so do not write one.
WebLogic's client takes the HTML apart, without scripts and event attributes; without it the browser's `setHTML` is used.
The template encodes the values, as always: do not use `{raw:…}` for what people typed.
