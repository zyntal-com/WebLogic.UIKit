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
| `data-gaps="bridge"` | Joins gaps with a dashed line |
| `data-dashed` | Series to draw dashed |
| `data-scale="log"` | Logarithmic axis |
| `data-wui-colors` | Colour bars and cells by value (`heat`, `load`, ... see [controls and readings](controls-and-readings.md#data-wui-colors)) |

`data-goal`, `data-bands` and the line options apply to charts with two axes (line, area, bar and their relatives).

## Events and keyboard

**Event:** `wui:point` on the figure when someone points at or steps to a place, with `{ index, name, rows: [{ name, text, value }] }`.

```js
document.addEventListener('wui:point', ({ detail }) => console.log(detail.name, detail.rows));
```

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
