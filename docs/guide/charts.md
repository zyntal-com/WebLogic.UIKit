# Charts

One element draws every chart: `data-wui="chart"` on a `<figure>` or a `<table>`. The gallery page `/charts` shows them all.

```html
<figure data-wui="chart" data-type="line">
  <figcaption>Orders a day</figcaption>
  <script type="application/json">[{"day":"2026-10-01","north":37,"south":74},{"day":"2026-10-02","north":41,"south":76}]</script>
</figure>
```

The names above a chart switch series off and on, and a button shows the same numbers as a table. The examples assume the kit is in your layout.

## Where the data comes from

The chart takes the first of these it finds.

### A table

```html
<table class="wui-table" data-wui="chart" data-type="bar">
  <caption>Room temperature</caption>
  <thead><tr><th>Hour</th><th>Living room</th><th>Bedroom</th></tr></thead>
  <tbody><tr><td>6:00</td><td>18.2</td><td>17.5</td></tr><tr><td>8:00</td><td>19.8</td><td>18.1</td></tr></tbody>
</table>
```

The first row gives the names. A cell's `data-value` wins over its text. Without the script the reader sees the table, so this is the best choice when the numbers matter.

A `<table>` inside a `<figure data-wui="chart">` works too.

### JSON inside the figure

The first example above. Without the script only the caption shows.

### An address: data-src

```html
<figure data-wui="chart" data-type="bar" data-src="/sales.json"><figcaption>Sales</figcaption></figure>
```

The chart sends `GET /sales.json` to your site and accepts JSON or CSV (by the `Content-Type`).

```json
[{ "month": "Jan", "sales": 304 }, { "month": "Feb", "sales": 290 }]
```

```csharp
builder.MapApi("/sales.json", (_, _) => ValueTask.FromResult<WebResult>(WebResult.Json(new[]
{
    new { month = "Jan", sales = 304 },
    new { month = "Feb", sales = 290 }
}))).AllowAnonymous(); // use your own access rules
```

Changing `data-src` loads again. If it fails, the chart says it has no data.

### From your script

```html
<figure id="sales" data-wui="chart"><figcaption>Sales</figcaption></figure>
```

```js
const chart = await wui.chart(document.getElementById('sales'), { type: 'bar', data: [{ month: 'Jan', sales: 304 }] });
chart.update([{ month: 'Jan', sales: 304 }, { month: 'Feb', sales: 290 }]); // new data
chart.push({ month: 'Mar', sales: 276 }, { keep: 12 });                      // one more row
```

The options have the same names as the attributes without `data-`, in camel case (`unitX`, `goals: [{ value, name }]`, `colors` for `data-wui-colors`). `names` is an object, `y` and `dashed` are lists.

## Data shapes

All of these mean the same, in `data-src`, inline JSON or `wui.chart`:

| Shape | Example |
|---|---|
| Rows | `[{ "month": "Jan", "sales": 12 }]` |
| Columns | `{ "month": ["Jan"], "sales": [12] }` |
| Wrapped rows | `{ "data": [ ... ] }` or `{ "rows": [ ... ] }` |
| Plain numbers | `[12, 14, 9]` |
| Pairs | `[["Jan", 12], ["Feb", 14]]` |
| CSV text | `month;sales` and then `Jan;12` |

How it reads them:

- The first column that is not a number is the x axis (or set `data-x`). Every number column is a series (or set `data-y`).
- Dates such as `2026-10-01` or `2026-10-01 14:00` give a time axis, sorted by time.
- A missing value (`null` or empty) is a gap, not zero.
- Send plain numbers. `"12 kr."` is not a number; put the unit in `data-unit`.
- At most eight series or parts get colours of their own; the smallest are added up as "others".

## Options

| Attribute | Meaning |
|---|---|
| `data-type` | `line` (default), `area`, `bar`, `range`, `waterfall`, `histogram`, `candle`, `pie`, `doughnut`, `polar`, `radar`, `scatter`, `bubble`, `heat`, `treemap`, `funnel` |
| `data-x`, `data-y` | Which columns; `data-y="sales cost"` |
| `data-names` | Shown names: `sales:Sales; cost:Costs` |
| `data-unit` | Text after values, such as `" kr."` |
| `data-height` | Height in pixels (default 280) |
| `data-hours` | `24` or `12`: how clock times are written, see [clock times](#clock-times). From code: `hours: 24` |
| `data-min`, `data-max` | Ends of the value axis. `data-min` is ignored by bars, areas and stacks, which start at zero |
| `data-legend` | `top` (default), `bottom`, `side`, `none` |
| `data-animate` | `grow` (default), `wave`, `drop`, `draw`, `fade`, `pulse`, `none` |
| `data-duration` | Milliseconds |
| `data-stack` | Pile series up; `data-stack="bars"` piles only the bars |
| `data-kinds` | Mix types per series: `goal:line` |
| `data-lying` | Bars lie flat (only when every series is bars) |
| `data-goal` | Target lines: `400:Goal; 250:Last year` |
| `data-bands` | Shaded ranges: `19-22:success 25-:danger` |
| `data-curve` | `straight`, `round`, `steps` |
| `data-points` | Marks on points: a shape such as `circle` or `square`, or `each` for a shape per series |
| `data-gaps="bridge"` | Joins gaps with a dashed line, also one that is wider than the part zoomed to |
| `data-dashed` | Series to draw dashed |
| `data-scale="log"` | Logarithmic axis |
| `data-zoom` | Zoom and pan along x: see [zoom and pan](#zoom-and-pan) |
| `data-sync` | A name: charts with the same one share the crosshair and the box of values |
| `data-wui-colors` | Colour bars and cells by value (`heat`, `load`, ... see [controls and readings](controls-and-readings.md#data-wui-colors)) |

`data-goal`, `data-bands` and the line options apply to charts with two axes (line, area, bar and their relatives).

## Clock times

Times are written as the page's language writes them: `<html lang="en">` gives "03:15 PM". For 24 hours on the whole page, set
it once; a part of the page, or one chart, can have its own:

```html
<html lang="en" data-wui-hours="24">
```

```html
<figure data-wui="chart" data-hours="24">…</figure>
```

`data-hours` on the element wins over the nearest `data-wui-hours` around it. The setting holds for the clock times the kit
writes: the axis, box of values and table of a chart, the times in a data grid (`data-format="time"` or `datetime`),
[traffic](network.md#traffic), [uptime](network.md#uptime), the camera wall and the full date behind "3 minutes ago". `12` asks
for AM and PM. The [log](network.md#log) is always in 24 hours, and the browser's own time fields follow the browser.

## Zoom and pan

`data-zoom` lets the reader look closer along x. It works on line, area, bar (standing), range, waterfall, histogram, candle, scatter and bubble charts with at least three values; other charts ignore it.

```html
<figure data-wui="chart" data-type="line" data-zoom>
  <figcaption>Temperature</figcaption>
  <script type="application/json">[{"time":"2026-12-01T00:00","temperature":5.1},{"time":"2026-12-01T01:00","temperature":4.8},{"time":"2026-12-01T02:00","temperature":4.6},{"time":"2026-12-01T03:00","temperature":4.9},{"time":"2026-12-01T04:00","temperature":5.4}]</script>
</figure>
```

| To | Mouse and touch pad | Touch | Keys (on the chart) | Button |
|---|---|---|---|---|
| Zoom | Ctrl (or Command) and wheel, or pinch on the pad | Pinch | `+` and `-` | Zoom in, Zoom out |
| Move | Drag, or Shift and wheel | Pull sideways | Shift and arrows | Earlier, Later |
| Show everything | | | `0` | Show everything |

A wheel without Ctrl, Command or Shift always scrolls the page, and a finger pulled up or down does too. The arrow keys, Home and End move the picture along when they step out of it. From right to left, time runs from right to left, and so do the gestures and keys. The scale of the values fits what is shown. The table still has every row.

New data (`update`, `data-src`) and live values keep the zoom. When the newest value is in the picture, the picture follows the newest one; otherwise it stays where it is. When nothing of what was looked at is left (for example `data-keep` has dropped it), everything is shown again and `wui:range` says so. Zoomed into a gap between points of a scatter chart, the arrow keys have nothing to step to; zoom and pan keys still work.

### The part that is shown

```js
const chart = await wui.chart(document.getElementById('temperature'));
chart.range();                                     // { from, to, zoomed }
chart.zoom('2026-12-01T00:00', new Date(2026, 11, 2)); // times as text, Date or milliseconds; numbers; names
chart.zoom();                                      // everything again
```

A time comes back as milliseconds. With names along x, `from` and `to` are the first and the last name shown. Names may repeat (weekdays over three weeks): the reader's zoom stays on the places it shows, while `zoom(from, to)` takes the first `from` and the first `to` after it.

**Event:** `wui:range` on the figure when the part shown has changed, with `{ from, to, zoomed, kind }` (`kind` is `date`, `number` or `name`). A wheel or a pull is told once, when it rests; `zoom()` tells at once. Live values that move the picture along tell nothing.

### Finer data when somebody looks closer

`chart.detail(rows)` gives finer rows for a part of x. The rows you started with stay: they are drawn when the reader zooms out or moves away, and the finer ones while the picture lies inside them. The table lists the finer rows together with the other rows outside their span. `detail(null)` takes them away, and so does `update()`. It is for times and numbers along x.

```js
const figure = document.getElementById('temperature');
figure.addEventListener('wui:range', async ({ detail }) => {
  const chart = await wui.chart(figure);
  if (!detail.zoomed || detail.to - detail.from > 2 * 86400000) return chart.detail(null);
  const answer = await fetch(`/temperature.json?from=${detail.from}&to=${detail.to}`);
  if (answer.ok) chart.detail(await answer.json()); // same columns as the chart, for example [{ "time": 1796083200000, "temperature": 5.2 }]
});
```

If answers can arrive out of order, keep only the last one you asked for (with an `AbortController`).

## Very many points

Tens of thousands of points work in `line`, `area` and `scatter` charts (also `range`, and lines over bars) with nothing to set. When there are more than two points for every column of screen pixels, the chart draws only what can be seen:

- **Lines and areas** keep the first, the last, the lowest and the highest value of every column, so a single high or low one is still there. Curves, steps and the marks of `data-points` come back when you look close enough to tell the points apart.
- **Scatter** with more than 2,000 points draws one dot for every square of 3 pixels that has a point, in one path for each group, with the smallest group on top. The dots have no shapes then, only the group's colour; the box and the table name the group. Bubbles are not thinned: each has its own size.

Only the picture is thinned. The box at the pointer, the arrow keys, `wui:point` and the zoom read your values themselves; where many share a pixel, the pointer picks the one whose value is nearest to it. The table lists at most 1,000 rows and says so; in a zoomed chart it starts with what is shown (`data-zoom`).

```html
<figure data-wui="chart" data-type="line" data-zoom data-src="/readings.csv"><figcaption>Water at the quay</figcaption></figure>
```

It is SVG, not a canvas: themes, dark mode, right-to-left and sharp screens work as in every chart. For 100,000 points in one series, the first drawing took about 0.25 s of processor time for a line or an area (most of it reading the rows) and a redraw about 25 ms; a scatter took about 0.25 s and 55 ms. These figures are from headless Chrome on a desktop computer; a phone is slower. A file of 100,000 rows is a few megabytes, so send no more than the reader can use: give fewer to begin with and finer ones with `detail()` when somebody looks closer.

## A shared crosshair

Charts with the same `data-sync` name show the same place: point at one (or step through it with the keys) and the others mark the same x value, each with its own box. A chart that has no value near that place shows nothing. It works between charts with two axes.

```html
<figure data-wui="chart" data-zoom data-sync="weather"><figcaption>Temperature</figcaption><script type="application/json">[{"day":"2026-12-01","t":5},{"day":"2026-12-02","t":4},{"day":"2026-12-03","t":6}]</script></figure>
<figure data-wui="chart" data-zoom data-sync="weather"><figcaption>Rain</figcaption><script type="application/json">[{"day":"2026-12-01","mm":2},{"day":"2026-12-02","mm":8},{"day":"2026-12-03","mm":0}]</script></figure>
```

The others follow by the value, also when live rows or a redraw move it to another place. The group shares the crosshair, not the zoom. To zoom them together, pass the range on. `zoom()` tells its own `wui:range` at once, so ignore what comes while you pass it on: a chart that has less data shows as much of the range as it has, and would otherwise send that back.

```js
const pair = document.querySelectorAll('[data-sync="weather"]');
let passing = false;
document.addEventListener('wui:range', ({ target, detail }) => {
  if (passing || ![...pair].includes(target)) return;
  pair.forEach(async (figure) => {
    if (figure === target) return;
    const chart = await wui.chart(figure);
    passing = true;
    detail.zoomed ? chart.zoom(detail.from, detail.to) : chart.zoom();
    passing = false;
  });
});
```

## Events and keyboard

**Event:** `wui:point` on the figure when someone points at or steps to a place, with `{ index, name, rows: [{ name, text, value }] }`.

```js
document.addEventListener('wui:point', ({ detail }) => console.log(detail.name, detail.rows));
```

`wui:point` comes from the chart that is pointed at, not from the others of its `data-sync` group.

**Keyboard:** Tab to the chart, then arrows step through the values, Home and End jump to the ends, Page Up and Down take bigger steps, Escape closes the box. In a heat map, up and down change row. The series names and the table button are ordinary buttons.

## Live charts

`data-live` names one or more live values. Each time they arrive, the chart adds a point at "now" (or at the next number, when its x values are numbers).

```html
<figure data-wui="chart" data-type="line" data-live="pier.wind pier.gust" data-keep="60" data-unit=" m/s"
        data-names="pier.wind:Wind; pier.gust:Gusts">
  <figcaption>Wind at the pier</figcaption>
</figure>
```

```js
wui.live.set({ 'pier.wind': 6.2, 'pier.gust': 9.1 });
```

| Attribute | Meaning |
|---|---|
| `data-live` | Live names, separated by spaces |
| `data-keep` | Points to keep (default 60, or as many as you started with) |

From the server, publish an event of type `wui.live` (see [controls and readings](controls-and-readings.md#live-values)).

## The types

Each example is complete. Change the `data-type` and the data.

### line, area

```html
<figure data-wui="chart" data-type="area" data-unit=" kW" data-goal="2.5:Limit" data-names="power:House">
  <figcaption>Power used</figcaption>
  <script type="application/json">[{"time":"2026-12-26T00:00","power":0.6},{"time":"2026-12-26T00:15","power":0.82},{"time":"2026-12-26T00:30","power":1.03}]</script>
</figure>
```

### bar

```html
<figure data-wui="chart" data-type="bar" data-stack>
  <figcaption>Sales by month</figcaption>
  <script type="application/json">[{"month":"Jan","Furniture":120,"Lights":60},{"month":"Feb","Furniture":157,"Lights":83}]</script>
</figure>
```

Bars with a line over them:

```html
<figure data-wui="chart" data-type="bar" data-kinds="goal:line" data-names="sales:Sales; goal:Goal">
  <figcaption>Sales and goal</figcaption>
  <script type="application/json">{"month":["Jan","Feb","Mar"],"sales":[304,290,276],"goal":[200,210,220]}</script>
</figure>
```

### range

Two number columns, low then high. Floating bars with `data-kinds="high:bar"`, otherwise a band. A third column becomes a line of its own.

```html
<figure data-wui="chart" data-type="range" data-kinds="high:bar" data-unit="°" data-names="high:Temperature">
  <figcaption>Lowest and highest</figcaption>
  <script type="application/json">[{"month":"Jan","low":-2,"high":3},{"month":"Feb","low":-2,"high":4}]</script>
</figure>
```

### waterfall

One column of changes; a total is added at the end.

```html
<figure data-wui="chart" data-type="waterfall" data-names="change:Change">
  <figcaption>Last year to this year</figcaption>
  <script type="application/json">[{"step":"Last year","change":420},{"step":"New shops","change":130},{"step":"Lost","change":-95}]</script>
</figure>
```

### histogram

One row for each measurement; the chart makes the bins. `data-bins="10"` sets how many, `data-x` picks the column.

```html
<figure data-wui="chart" data-type="histogram">
  <figcaption>How large orders are</figcaption>
  <script type="application/json">[568,902,582,925,597,385,612,395,628,405,410,720]</script>
</figure>
```

### candle

Columns named `open`, `high`, `low`, `close` (`open` and `close` are needed).

```html
<figure data-wui="chart" data-type="candle">
  <figcaption>Price of oak</figcaption>
  <script type="application/json">[{"day":"2026-11-01","open":100,"high":102.7,"low":98.8,"close":99.9},{"day":"2026-11-02","open":99.9,"high":102.4,"low":98.2,"close":101}]</script>
</figure>
```

### pie, doughnut

A name column and a number column. More number columns give rings. `data-half` draws half a circle; `data-middle="seats"` is the word under the total of a doughnut with one ring.

```html
<figure data-wui="chart" data-type="doughnut" data-middle="kr. this month">
  <figcaption>Sales by group</figcaption>
  <script type="application/json">[{"part":"Furniture","sales":420},{"part":"Lights","sales":230},{"part":"Repairs","sales":90}]</script>
</figure>
```

### polar

Every part has the same angle and the value is how far it reaches.

```html
<figure data-wui="chart" data-type="polar">
  <figcaption>How far each reaches</figcaption>
  <script type="application/json">[{"part":"Price","points":11},{"part":"Quality","points":16},{"part":"Service","points":7}]</script>
</figure>
```

### radar

One row for each corner, one column for each person or thing. `data-empty` draws outlines only.

```html
<figure data-wui="chart" data-type="radar" data-legend="bottom">
  <figcaption>Strengths</figcaption>
  <script type="application/json">[{"skill":"Woodwork","Anna":9,"Bo":5},{"skill":"Varnish","Anna":7,"Bo":6},{"skill":"Knots","Anna":4,"Bo":9}]</script>
</figure>
```

### scatter, bubble

The first two number columns are x and y. A text column groups the points by colour (`data-group`), a second one labels them (`data-label`). A bubble's size is the third number (`data-size`). `data-unit-x` is the unit along x.

```html
<figure data-wui="chart" data-type="bubble" data-size="crew" data-unit-x=" m" data-unit="K">
  <figcaption>Boats</figcaption>
  <script type="application/json">[{"harbour":"North","length":6,"price":112,"crew":2},{"harbour":"South","length":18,"price":192,"crew":6},{"harbour":"North","length":22,"price":254,"crew":7}]</script>
</figure>
```

### heat

The x column, then one column for each row of the map.

```html
<figure data-wui="chart" data-type="heat" data-x="hour" data-height="200">
  <figcaption>When people order</figcaption>
  <script type="application/json">[{"hour":"7:00","Mon":7,"Tue":6},{"hour":"8:00","Mon":8,"Tue":11}]</script>
</figure>
```

### treemap

A name and a number: the area shows the size.

```html
<figure data-wui="chart" data-type="treemap" data-unit=" kr.">
  <figcaption>Everything sold</figcaption>
  <script type="application/json">[{"product":"Oak table","total":48200},{"product":"Bench","total":31800},{"product":"Wool blanket","total":21400}]</script>
</figure>
```

### funnel

Steps in order; each shows how much of the step before came through.

```html
<figure data-wui="chart" data-type="funnel">
  <figcaption>From a visit to an order</figcaption>
  <script type="application/json">[{"step":"Visits","people":12400},{"step":"In the basket","people":3100},{"step":"Paid","people":900}]</script>
</figure>
```
