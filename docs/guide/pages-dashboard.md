# Dashboard pages

Ten finished pages in the gallery, built from the kit's own elements, and an index with a drawing of each. Use one as it is, or
copy the blocks you need: in the gallery and the demo, point at a block and press **Copy code**.

| Page | Route | What is on it |
|---|---|---|
| Dashboards (index) | `/dashboards` | A card with a drawing of the layout for each page |
| Shop overview | `/dashboard` | Key figures, sales with a period switch, goals, breakdowns, orders, activity, tasks, stock, deliveries, customers, team, quick actions |
| Operations wall | `/dashboard/wall` | Always dark and large, a full screen button, live orders, countdown, uptime |
| My day | `/dashboard/my-day` | Greeting, schedule, own list, focus timer, messages, handover |
| Smart home | `/dashboard/home` | Scenes, rooms, climate, heating week, shutters, locks, cameras, energy, air, weather |
| Sales and marketing | `/dashboard/sales` | Funnel, channels, pipeline, campaigns, best sellers, reach |
| Network and servers | `/dashboard/network` | Map, uptime, traffic, ping, switch ports, server, addresses, Wi-Fi, log |
| Support desk | `/dashboard/support` | Queue with priority and age, agents, board, response times, satisfaction |
| Finance | `/dashboard/finance` | Cash flow, budgets, profit, forecast, invoices, VAT, costs, payments, accounts |
| Warehouse and deliveries | `/dashboard/warehouse` | Stock levels, reorder, picking, routes, dock slots, returns |
| Project and team | `/dashboard/project` | Timeline, task board, burndown, workload, calendar, milestones, decisions |

The templates are `gallery/themes/gallery/templates/dash-*.html`. All names and numbers are made up.

## The board

Each page is an [arrange](widgets-and-boards.md#arrange) of groups. Each group holds a board with the class `dash-board`, where a
widget takes a share of twelve:

```html
<div data-wui="arrange" id="shop-layout" data-name="shop" data-remember="dash-shop">
  <section data-title="Selling" id="shop-selling">
    <div data-wui="board" class="dash-board">
      <section data-wui="widget" class="dash-9" id="sales" data-title="Sales"><p>A chart.</p></section>
      <section data-wui="widget" class="dash-3" id="goals" data-title="Goals"><p>Two gauges.</p></section>
    </div>
  </section>
</div>
```

| Class | Share of the row |
|---|---|
| `dash-2`, `dash-3`, `dash-4`, `dash-6`, `dash-8`, `dash-9`, `dash-12` | That many twelfths (without one: `dash-4`) |
| `data-wide` (attribute) | Twice the share, at most the whole row |

- Widgets in a row are equally high.
- When a widget is closed or moved away, the others in its row share the room, so there are no holes.
- On a narrower board the shares grow (two or three to a row), and on a phone each widget has a row of its own.

Without the script the contents follow each other in the order of the file.

## Classes for the insides

| Class | What it is for |
|---|---|
| `dash-kpi`, `dash-big` | A key figure with its trend and spark line |
| `dash-list`, `dash-text`, `dash-dot` | Lines of who and what, with an avatar or an icon |
| `dash-tasks`, `dash-summary` | A list to tick off, and how far it is |
| `dash-meter` | A name, a number and a bar |
| `dash-lanes`, `dash-lane` | Cards to pull from lane to lane (with `data-wui="drag"`) |
| `dash-actions` | Large buttons for quick actions |
| `dash-agenda`, `dash-month`, `dash-gantt` | A day, a month, a timeline |
| `dash-hero`, `dash-scenes`, `dash-wall` | The head of My day and Smart home; the dark wall |

The camera pictures, the route map and the timeline are drawn SVG in the theme's colours. A real site puts its own pictures and
data there.

## Making the numbers real

The gallery plays the numbers with `gallery/themes/gallery/assets/dashboard.js`, only while the page is seen. It is not part of
the kit. On your site the same elements follow [live values](live-and-state.md): publish `wui.live` events from the server with
the names in `data-wui-live` and `data-live` (such as `shop.revenue` or `wall.web`). The period switch calls
`chart.update(rows)`; on a site you would set `data-src` to another address instead.

The notification bell is the one in the top bar of the gallery's layout:

```html
<button type="button" data-wui="bell" data-src="/notes" data-read="/notes/read" data-live="demo.notes">Notifications</button>
```
