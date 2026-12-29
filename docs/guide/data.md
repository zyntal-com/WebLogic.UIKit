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

## Columns, filters, totals, export and views

Each is one attribute, and a grid without them is as before. The gallery shows them under **Data → Columns and filters**.

```html
<table class="wui-table" id="invoices" data-wui="grid" data-filter data-columns data-export data-views="invoices" data-remember="invoices">
  <thead><tr>
    <th data-field="id" data-title data-pin="start" data-total="count">Invoice</th>
    <th data-field="customer">Customer</th>
    <th data-field="status" data-type="badge" data-format="open:info:Open, paid:success:Paid">Status</th>
    <th data-field="amount" data-type="money" data-total="sum">Amount</th>
    <th data-field="date" data-type="date">Sent</th>
  </tr></thead>
</table>
```

### A filter per column: `data-filter`

On the table it gives every searchable column a filter; on a `<th>` only that column (`data-filter="false"` leaves one out).
A **Filter** button opens them all in one panel, which also works where the rows are cards. What is filtered stands above
the table, each with a button that takes it away. Filters, the search field and the sorting work together.

| Column | Filter | Kept as |
| --- | --- | --- |
| text (default) | the words it must contain | `lund` |
| `number`, `money`, `progress` | from and to, either may be left out, ends included. Typed as the page's language writes numbers | `100..500` |
| `date` | from and to, the last day whole | `2026-01-01..2026-12-31` |
| `badge`, `icon` | tick the ones to show | `open,paid` |

`data-filter="text"`, `"number"`, `"date"` or `"choices"` on a `<th>` says another kind. Choices come from `data-format`,
from `data-choices="value:Label, …"`, or else from the values in the rows (at most 100; a value with a comma cannot be a
choice). With a server there are no rows to look through: without a list the column takes values typed with commas between.

### Columns: `data-columns`

A **Columns** button shows and hides columns, moves them earlier or later, and pins them to the start or the end, where they
stay while the rest is scrolled sideways (left and right, the other way round from right to left). The edge of a header
widens its column: pull it with mouse or finger, or focus it and press the arrow keys; Home or a double press gives the
width back. **As it was** undoes everything.

The head can say how it starts, with or without `data-columns`: `data-pin="start"` or `"end"` (`left` and `right` are read
the same), `data-hidden`, `data-width="160"`. With `data-remember` the browser keeps the columns too. Pins that would cover
most of a narrow place are let go, and cards have none. A head of two rows cannot be rearranged.

### Totals: `data-total`

`data-total="sum"`, `avg`, `min`, `max` or `count` on a `<th>` puts that in the foot, of all rows that match and not only of
the page. In a narrow place the totals are a list with their column names. With a server the browser has one page only, so
the server sends them, see [the contract](#the-server-contract).

### Export: `data-export`

An **Export** button: `csv`, `json`, `copy` (for pasting into a spreadsheet) and `print`, or only those you name
(`data-export="csv print"`). They take every row that matches, in the order on screen, with the visible columns; action and
picture columns are left out. `data-export-name="invoices"` names the file, `data-csv-separator=";"` suits spreadsheets that
expect semicolons.

A cell that starts like a formula (`=`, `+`, `-`, `@`, a tab) gets an apostrophe in CSV and in the copied text, so that a
spreadsheet shows it and does not work it out. A plain number such as `-5` stays a number. In the copied text a cell that
starts with a double quote gets one too. Paper has a progress bar's share once and an avatar's name without its initials.

With a server the grid asks page by page, 100 rows at a time, for at most `data-export-max` rows (10000) and says so when
there were more. A file a person makes in their browser is only what they may already see; a large report is better made by
the server.

### Saved views: `data-views="name"`

A **Views** button keeps the search, filters, sorting, page size and columns under a name in this browser, and copies a link
that shows the same to somebody else: `?view=…` in the page's address. A link, like everything from an address, is only
taken for what it may say: unknown columns and values are dropped. The columns of a link, like remembered ones, count only
where the grid has `data-columns`, so that nobody is left without a way to bring a hidden one back. It holds what was typed in the search and filters, so
treat it as you would treat those words.

## Editing, adding and deleting

For rows from a JSON list or a server that answers JSON (`data-mode="server"`). A table written as HTML, and rows as HTML,
are not edited. The gallery shows everything here under **Data → Editing, groups and trees**.

```html
<table class="wui-table" data-wui="grid" data-src="/grid/stock" data-mode="server" data-save="/grid/stock/save"
       data-edit data-add data-delete>
  <thead><tr>
    <th data-field="name" data-title data-required data-maxlength="60">Item</th>
    <th data-field="category" data-type="badge" data-format="chairs:info:Chairs, lamps:warning:Lamps">Category</th>
    <th data-field="price" data-type="money">Price</th>
  </tr></thead>
</table>
```

| Attribute of the grid | Meaning |
| --- | --- |
| `data-edit` | change a value in its cell. `data-edit="window"`: an **Edit** button on every row opens the row in a window |
| `data-add` | an **Add** button; the new row is filled in a window |
| `data-delete` | a **Delete** button on every row, and one for the chosen rows when rows can be chosen |
| `data-save` | where changes are sent, see [Saving](#saving). Without it they stay in the page |
| `data-undo="off"` | no undo; deleting then asks first |

If the [row menu](#cell-types) of the page already has `data-action="edit"` or `"delete"`, the grid answers those itself and
adds no buttons. A row whose record has `"_readonly": true` is not edited or deleted.

| Attribute of a column (`<th>`) | Meaning |
| --- | --- |
| `data-edit="false"` | read only (so are the key, actions and picture columns) |
| `data-editor` | `text`, `textarea`, `number`, `date`, `select`, `checkbox`. Without it, from `data-type` |
| `data-choices="a:Apples, b:Pears"` | what a `select` offers; else the labels of `data-format`, else the values in the rows |
| `data-required`, `data-maxlength` | checked in the browser, to help. **The server decides** |

A number is typed as the page's language writes it and sent as a number; a day as `2026-12-24`; a checkbox as `true`/`false`.
A field left as it was filled changes nothing, whatever form the value has behind it: a full time, `"12.50"` as text or
words with spaces around them stay as they are. Another day for a full time keeps the time and the zone.

**Keys, in a cell.** With `data-edit` the table is an ARIA grid: one Tab stop, the arrows go from cell to cell, Home and End
along the row (with Ctrl, to the first and last row). Enter or F2 opens a field, Enter saves, Escape gives it up, Tab saves
and opens the next. In a cell with several buttons Enter goes in and Escape out. A mouse opens a field with two presses, a
finger with one. Leaving a field saves it; a field the server refused stays open with what it said until it is saved or
given up, and another field does not open meanwhile. If its row leaves the screen (another page, a sorting, a reload), the
grid says it was not saved and keeps what was typed for when the row is back; opening another field then gives it up. Rows
that [arrive](#rows-that-arrive-data-live) never write over the field being typed in. A row's window stays open while it is
being saved.

**Undo.** After a change, **Undo** (also Ctrl+Z or ⌘Z in the grid) sends the opposite change to the same address: the old
value, a `delete` for an added row, a `restore` for a deleted one. The last 20 are kept, until the page is left. What the
server does not take back stays under **Undo** to be tried again. If your server cannot restore, use `data-undo="off"`.

**Chosen rows.** The bar's **Delete** sends one `delete` for every chosen row, also those chosen on other pages of a server.

### Saving

Each change is one `POST` of JSON to `data-save`, on this site only, one at a time in the order made. With WebLogic's script
on the page it goes through `WebLogic.http`, which adds the anti-forgery token.

| `action` | Also sent |
| --- | --- |
| `update` | `key`, `values` (only what changed, by `data-field`), `was` (those values before) |
| `create` | `values` (the fields that were filled), `parent` in a tree |
| `delete` | `key` |
| `restore` | `key`, `values` (the row as it was), `before` (the key that followed it, or `null`): an undone delete |
| `move` | `key`, `before` and `after` (the rows it now stands between), `parent` in a tree |

```json
{ "action": "update", "key": "7", "values": { "price": 450 }, "was": { "price": 400 } }
```

| Answer | What the grid does |
| --- | --- |
| `200 { "item": { … } }` or `204` | takes the change, with `item` as the row now is. **`create` must answer with `item` and its key** |
| `400` or `422` with `{ "errors": { "price": ["…"] } }` | shows each message at its field; messages for other names stand above the window's fields |
| `409` with `{ "detail": "…", "item": { … } }` | somebody else was first: the row becomes `item`, the message is shown, what was typed can be saved again |
| anything else, or no answer | nothing changes; `detail` is shown when there is one |

`errors` is what WebLogic's `ValidationProblem` and `ToProblem()` answer; names are matched without regard to case, and a
leading `values.` is left off. `{ "ok": false }` counts as a refusal.

**The server must check everything again:** who is asking, that they may do this to this key, every field name against a
list of your own and every value. `was` is only a way to notice that the row changed. For `restore`, bring back what **you**
kept when it was deleted rather than believing `values`. A `move` between pages has `before: null` when the row was dropped
last of what the browser has; use `after` then. The gallery's `Stock.cs` does all of this in one file.

`wui:change` is sent from the grid before each change (`detail` is the body above); `preventDefault()` stops it. Without
`data-save` this is where a page keeps the change.

## Details that open

A `<template data-row-detail>` in the table gives every row an arrow; what is in it shows under the row, at any width.
An element with `data-field` gets that value of the row, drawn like its column.

```html
<table class="wui-table" data-wui="grid">
  <template data-row-detail><p>Note: <span data-field="note"></span></p></template>
  <thead>…</thead>
</table>
```

`wui:detail` (`key`, `row`, `place`) is sent when a row's details are made, to fill `place` with more; it is sent again after
the row changes. Put values in as text, or through your own server's HTML.

## Groups with sums

`data-group="city"` groups the rows by a column. `data-grouping="city status"` offers those in a **Group by** list. Each
group has a head with its name, the number of rows and the `data-total` of its columns, and folds with its button. The rows
are sorted by the group first, then as the person asked. Pages hold the rows that are open and one place for each folded
group.

With a server the question carries `group=city`: **sort by that column first** (the person's direction, if `sort` names it).
The browser has one page, so send the numbers of whole groups beside the rows, keyed by value:

```json
{ "items": [], "pagination": {}, "groups": { "Odense": { "count": 12, "totals": { "amount": 9100 } } } }
```

## Tree rows

`data-tree="parent"` names the field with the key of the row above (`null` at the top). The rows are a JSON list
(`data-src` or in the page), not a paging server.

```json
[ { "id": 1, "parent": null, "name": "Workshop" }, { "id": 2, "parent": 1, "name": "Bench" } ]
```

Rows start closed (`data-tree-open`: open). Sorting orders the rows that share a parent; search and filters show each match
with the rows above it. With `data-columns` the title column cannot be hidden, as the arrows are in it. It is an ARIA `treegrid` with the keys above: on the first column, right opens a row and left closes
it (the other way round from right to left). With `data-add` each row has **Add under**. A row with rows under it is not
deleted before they are. Trees and groups are not combined.

## Dragging rows into order

`data-reorder` puts a handle before every row. Pull it with mouse or finger, or focus it, press Space, move with up and down,
and press Space again (Escape puts it back). Each move is sent as `move` and can be undone (the undo names the row that
was above as `after`, for a row that had none below it on the page); if the server refuses, the row
goes back. A sorted, searched, filtered or grouped list has no order of its own to change, so the handles are off then. With
pages a row moves within its page; in a tree among the rows with the same parent. Give the rows in their saved order when
`sort` is empty, and do not set `data-sort`.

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
| `data-filter`, `data-columns`, `data-export`, `data-views` | [filters, columns, export and views](#columns-filters-totals-export-and-views) |
| `data-edit`, `data-add`, `data-delete`, `data-save`, `data-undo` | [editing](#editing-adding-and-deleting) |
| `data-group`, `data-grouping`, `data-tree`, `data-reorder` | [groups](#groups-with-sums), [trees](#tree-rows), [order](#dragging-rows-into-order) |
| `data-icon-first`, `-previous`, `-next`, `-last`, `-more`, `-sort`, `-search`, `-actions`, `-detail`, `-ascending`, `-descending` | another [icon](icons.md) for that button |

## Attributes of a column (`<th>`)

| Attribute | Meaning |
| --- | --- |
| `data-field` | the name in the data, and in `sort=` |
| `data-type`, `data-format` | what the column holds, below |
| `data-title` | the column that names a row: the heading of its card, and what buttons are called |
| `data-less` | less important: in a narrow place it moves under its row |
| `data-sort="false"`, `data-search="false"` | leave it out |
| `data-filter`, `data-choices`, `data-total`, `data-pin`, `data-hidden`, `data-width` | [filters, totals and columns](#columns-filters-totals-export-and-views) |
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
`element.dispatchEvent(new Event('wui:reload'))` fetches the rows again. `wui:grid` also tells the `filters`.

## Phones and narrow places

The grid answers to its own width, not the screen's. Below about 576 px each row becomes a card. If any column has
`data-less`, the table stays a table: those columns leave it below about 700 px and are shown under the row when its arrow is
pressed. Headers are not there on cards; the **Sort** button does the sorting.

## Keys and screen readers

Without editing or a tree it stays a real table. A header is a button (Shift adds a level); the first level carries `aria-sort`. The row menu opens
with Enter and moves with the arrows. The count line ("11–20 of 64") is announced.

## The server contract

```html
<table class="wui-table" data-wui="grid" data-src="/grid/orders" data-mode="server" data-url="history"> … </table>
```

The grid asks:

```
GET /grid/orders?page=2&size=25&sort=amount,-date&q=lund
```

`sort` lists `data-field` names; `-` means descending. Column filters add one parameter each, `f.` and the field name, only
while they are used:

```
GET /grid/orders?page=1&size=25&sort=&q=&f.customer=nord&f.amount=100..500&f.date=2026-01-01..2026-12-31&f.status=open,paid
```

Text is what the column must contain; a number or date range is `from..to`, `from..` or `..to`; choices are joined with
commas. The server decides what kind each column is. For totals the answer may carry them beside the rows, of everything that
matches: `{ "items": [...], "pagination": {...}, "totals": { "amount": 91200 } }`; rows as HTML carry them as
`<tbody data-totals="{&quot;amount&quot;:91200}">`. It waits until typing stops, gives up on the question before, and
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

Column filters are checked the same way: only your own column names, each value read as the kind you say it is, text as a
parameter. The gallery's `GridRequest.cs` does 1 to 3 and reads the filters; copy it.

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
