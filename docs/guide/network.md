# Network

The elements on the gallery page `/network`: a map of a network, the front of a switch and of a cabinet, and pictures of what goes on in it. They only draw what you give them; the kit does not scan or measure your network.

The examples assume the kit is in your layout. Live values are set with `wui.live.set(name, value)` or pushed from the server as WebLogic realtime events of type `wui.live` (see [controls and readings](controls-and-readings.md#live-values)).

## netmap

A map of who hangs on whom, drawn from a nested list.

```html
<ul data-wui="netmap" data-live="shop." aria-label="Shop network">
  <li data-id="net" data-kind="internet" data-value="up">Internet
    <ul>
      <li data-id="router" data-kind="router" data-note="192.168.1.1" data-value="up" data-load="46">Router
        <ul>
          <li data-id="till1" data-kind="till" data-note="192.168.1.21" data-value="up">Till 1</li>
          <li data-id="printer" data-kind="printer" data-value="down">Label printer</li>
        </ul>
      </li>
    </ul>
  </li>
</ul>
```

On the list:

| Attribute | Meaning |
|---|---|
| `data-way` | `down` (default), `side`, `list`. A narrow screen may get the list by itself |
| `data-look="ring"` | Rings around the middle |
| `data-fold` | Branches with more entries than this start folded (default 12; 0: never) |
| `data-live` | Put in front of every live name |
| `data-chosen` | `id` of the chosen entry |
| `data-src` | Load the network from this address |
| `data-states` | Values of your own, see [your own states](#your-own-states) |

The icon of an entry stands in the middle of its square.

On an entry:

| Attribute | Meaning |
|---|---|
| `data-id` | Its name in events and live values |
| `data-kind` | `internet`, `router`, `switch`, `wifi`, `server`, `disk`, `desktop`, `laptop`, `phone`, `printer`, `till`, `camera`, `tv`, `speaker`, `meter`, `plug`, `house`, `cloud` |
| `data-icon` | An icon of your own choice |
| `data-note` | A second line, such as the address |
| `data-value` | `up`, `slow`, `down` |
| `data-load` | 0 to 100 |
| `data-also` | `id`s of a second cable |
| `data-folded` | Starts folded |

A link inside an entry is offered under the map when the entry is chosen.

**Events:** `wui:choose` with `{ id, name, state, load, path }`; `id` is `null` when nothing is chosen.
**Live:** `ID.state` and `ID.load`, after the `data-live` prefix: `wui.live.set('shop.router.load', 80)`.
**Keyboard:** Tab to the map, then arrows move between entries, Home and End, Enter or Space chooses, Escape lets go, `+` `-` `0` zoom and fit. In the list view, left and right close and open a branch.
**Without script:** the nested list.

### Your own states

`up`, `slow` and `down` are known (`weak` and `warning` mean `slow`, and are said as "Slow"); anything else is "Unknown". Words
of your own are written as for [`data-wui="state"`](controls-and-readings.md), `value:word:icon:tone`, with `;` between them:

```html
<ul data-wui="netmap" data-states="asleep:Asleep:away:neutral; weak:Weak signal:warning:warning" aria-label="Home">
  <li data-id="hub" data-value="up">Hub<ul><li data-id="lamp" data-value="asleep">Lamp</li></ul></li>
</ul>
```

The tone decides how the entry and its cable are drawn: `success` as up, `warning` as slow, `danger` as down, `neutral` or
`info` as unknown. Word, icon and tone may be left out. The word is said on the entry, under the map (counted by word), and
to screen readers; a value of your own is also taken live and from data (`"state": "asleep"`). In `wui:choose`, `state` stays
one of `up`, `slow`, `down` and `unknown`, and `word` is added for a value of your own.

### From data

```html
<div data-wui="netmap" data-src="/network.json" aria-label="Network"></div>
```

`GET /network.json` answers:

```json
{
  "nodes": [
    { "id": "router", "name": "Router", "kind": "router", "state": "up", "note": "192.168.1.1" },
    { "id": "till1", "name": "Till 1", "kind": "till", "state": "up" }
  ],
  "links": [ { "from": "router", "to": "till1", "load": 6 } ]
}
```

```csharp
builder.MapApi("/network.json", (_, _) => ValueTask.FromResult<WebResult>(WebResult.Json(new
{
    nodes = new object[]
    {
        new { id = "router", name = "Router", kind = "router", state = "up", note = "192.168.1.1" },
        new { id = "till1", name = "Till 1", kind = "till", state = "up" }
    },
    links = new[] { new { from = "router", to = "till1", load = 6 } }
}))).AllowAnonymous(); // a network map is private: use your own access rules
```

The same JSON may stand in a `<script type="application/json">` inside the `div`, or come as a `wui:data` event on it.

## ports

The front of a switch: one socket for each `<li>`, in blocks of six.

```html
<ol data-wui="ports" data-name="shop-switch" data-rows="2" data-power="120" aria-label="Ports of the shop switch">
  <li data-speed="1000" data-load="22" data-about="192.168.10.21">Till 1</li>
  <li data-speed="2500" data-poe="13.8" data-load="58">Wi-Fi, shop</li>
  <li data-state="down">Meeting room</li>
  <li data-state="off" data-about="Closed by the office">Spare</li>
  <li data-port="F1" data-kind="fibre" data-speed="10000">Storeroom switch</li>
</ol>
```

| Attribute | On | Meaning |
|---|---|---|
| `data-name` | list | Name in events and live values |
| `data-rows` | list | 1 to 4 (default 2) |
| `data-power` | list | Watts the switch can give over its cables |
| `data-chosen` | list | Key of the chosen port |
| `data-live` | list | Live prefix instead of `data-name` |
| `data-to` | list | Address the chosen port is posted to |
| `data-state` | entry | `up` (default), `down`, `off`, `error`, `warning`, `unknown` |
| `data-speed` | entry | Mbit/s |
| `data-poe` | entry | Watts over the cable |
| `data-load` | entry | Percent; the light blinks faster |
| `data-about` | entry | More words |
| `data-kind="fibre"` | entry | A slot for a fibre module |
| `data-port` | entry | Its own number (default: place in the list) |

**Events:** `wui:choose` with `{ name, what, label, state }`; `what` is the port's key, empty when nothing is chosen. With `data-to`, `{ "shop-switch": "3" }` is posted; answer 204.
**Live:** `shop-switch.3.state`, `.load`, `.speed`, `.poe`.
**Keyboard:** Tab to the panel; arrows, Home and End move and choose at once. Enter or Space chooses or lets go, Escape lets go.
**Without script:** a numbered list of the ports.

## rack

A cabinet, unit 1 at the bottom.

```html
<ol data-wui="rack" data-units="12" data-name="cabinet" aria-label="Cabinet in the storeroom">
  <li data-key="patch" data-at="12" data-icon="link" data-front="ports">Patch panel</li>
  <li data-key="server" data-at="5" data-size="2" data-icon="server" data-front="disks" data-value="38 %" data-value-name="Load" data-temperature="31">Shop server</li>
  <li data-key="battery" data-at="1" data-size="2" data-icon="battery" data-front="screen" data-value="100 %">Backup battery</li>
</ol>
```

| Attribute | On | Meaning |
|---|---|---|
| `data-units` | list | Height (default 12, at most 60) |
| `data-name`, `data-live`, `data-chosen`, `data-to` | list | As for ports |
| `data-zones` | list | Judges the temperature: `0:Normal:success; 35:Warm:warning; 45:Hot:danger` (that is the default) |
| `data-unit` | list | Temperature unit (default ` °C`) |
| `data-at` | entry | Lowest unit of the device |
| `data-size` | entry | Units it takes. Two at the same place stand side by side |
| `data-key` | entry | Name in events and live values (default: `data-at`) |
| `data-state` | entry | `up` (default), `warning`, `error`, `down`, `off`, `unknown` |
| `data-value`, `data-value-name` | entry | One reading and what it is |
| `data-temperature` | entry | A number |
| `data-front` | entry | `ports`, `disks`, `vents`, `screen` |
| `data-icon`, `data-about` | entry | Icon and more words |

**Events:** `wui:choose` with `{ name, what, label, state }`.
**Live:** `cabinet.server.state`, `.value`, `.temperature`.
**Keyboard and without script:** as for ports.

## traffic

Two directions on one moving picture: down above the middle line, up below it.

```html
<figure data-wui="traffic" data-live="wan.down wan.up" data-values="80e6/17e6, 89e6/14e6, 84e6/12e6">
  <figcaption>Internet line</figcaption>
</figure>
```

| Attribute | Meaning |
|---|---|
| `data-live` | Two live names: down, then up, in bits a second |
| `data-unit="byte"` | The values are bytes a second |
| `data-values` | The past, oldest first, as `down/up` pairs |
| `data-every` | Seconds between those pairs (default 1) |
| `data-seconds` | How much of the past is shown (default 60) |

**Live:** `wui.live.set({ 'wan.down': 84e6, 'wan.up': 12e6 })`. Without news for a while the picture fades.
**Keyboard:** Tab to the pause button, and to the picture, where left and right step through the values, Home and End jump, Escape closes.
**Without script:** the caption only.

## uptime

A bar for each day (or hour), the newest last.

```html
<figure data-wui="uptime" data-values="1,1,0.98,1,0,,1" data-live="web.day" data-now-live="web.today">Web shop</figure>
```

| Attribute | Meaning |
|---|---|
| `data-values` | 1 fine, 0.98 out 2 % of the time, 0 out, empty not measured. Or JSON: `[1, {"share":0.98,"text":"Power cut"}]` |
| `data-per` | `day` (default), `hour`, `minute`, `week`, `month` |
| `data-end` | Time of the newest bar (default now) |
| `data-keep` | Bars to keep (default 30, or as many as given) |
| `data-live` | Each value adds a bar |
| `data-now-live` | Each value changes the newest bar |
| `data-name` | Name, instead of the text |

**Keyboard:** Tab to the bars, left and right, Home, End, Escape.
**Without script:** only the text, so put the important fact in words elsewhere.

## ping

How long the latest answers took, with lowest, average, highest, jitter and lost.

```html
<figure data-wui="ping" data-live="ping.dns" data-slow="100" data-values="12,14,,16,120"><figcaption>Name server</figcaption></figure>
```

| Attribute | Meaning |
|---|---|
| `data-values` | Milliseconds, oldest first; empty means no answer |
| `data-live` | Live name; `null` means no answer |
| `data-slow` | From this many milliseconds an answer is marked |
| `data-keep` | Answers shown (default 60) |
| `data-look="dots"` | Dots instead of bars |

**Live:** `wui.live.set('ping.dns', 12)`.
**Keyboard:** as for uptime.
**Without script:** the caption only.

## log

A console that follows the end until you scroll up, with level filters, search, pause and copy.

```html
<ol data-wui="log" data-live="router.log" data-keep="500" aria-label="Router log">
  <li data-level="info"><time datetime="2026-12-26T13:58:02">13:58:02</time> <b>dhcp</b> Address given to Reception tablet</li>
  <li data-level="warning"><time datetime="2026-12-26T13:59:47">13:59:47</time> <b>wan</b> Slow answer</li>
</ol>
```

| Attribute | Meaning |
|---|---|
| `data-live` | Live name for new lines |
| `data-keep` | Lines kept (default 500) |
| `data-rows` | Height in lines |
| `data-level` | On a line: `debug`, `info`, `warning`, `error` (also common names such as `warn` or `fatal`, and syslog numbers) |

A new line is `{ time, level, from, text }`, or plain text such as `"error: No answer"`. A live value is that object as JSON text, or an array of them as JSON text:

```js
wui.live.set('router.log', JSON.stringify({ time: Date.now(), level: 'warning', from: 'wan', text: 'Slow answer' }));
```

From the server, the value must be a string too:

```csharp
var line = JsonSerializer.Serialize(new { time = DateTimeOffset.UtcNow, level = "warning", from = "wan", text = "Slow answer" });
await hub.PublishAsync("wui.live", new Dictionary<string, object> { ["router.log"] = line },
    WebRealtimeAudience.Authenticated, cancellationToken: ct);
```

In the browser you can also send a `wui:log` event to the list, with the object in `detail`.

**Keyboard:** Tab to the filters, search, buttons and the list (which scrolls with the arrows). Escape empties the search.
**Without script:** the list as written.

## addresses

The whole network as small cells (up to 256), with the known ones filled in.

```html
<ul data-wui="addresses" data-net="192.168.10.0/24" data-live="net.host" aria-label="Shop network">
  <li>192.168.10.1 Router</li>
  <li>192.168.10.10 Till 1</li>
  <li data-state="offline">192.168.10.12 Backup drive</li>
  <li data-state="reserved">192.168.10.200-219 Phones</li>
</ul>
```

| Attribute | On | Meaning |
|---|---|---|
| `data-net` | list | The network, such as `192.168.10.0/24` (default: the one of the first entry) |
| `data-live` | list | Prefix of the live names |
| `data-fills` | list | `id` of a field that gets a free address when one is chosen |
| `data-to` | list | Address the chosen one is posted to |
| `data-state` | entry | `used` (default), `reserved`, `offline`, `conflict`. All other addresses are free |

**Events:** `wui:address` with `{ name, what, state, title }`; `what` is the address. The list's `data-value` holds it too. The `name` is the list's `data-name`, `name` or `id`, otherwise `address`.
**Live:** `net.host.192.168.10.23` with `"offline"`, `"free"`, or `"used:Till 2"` to set a name too.
**Keyboard:** Tab into the grid, arrows, Home and End (ends of a row), Page Up and Down, Enter or Space chooses.
**Without script:** the list of known addresses.

## channels

Wi-Fi networks as hills over the channels they cover, for 2.4 and 5 GHz, from a table.

```html
<table data-wui="channels" aria-label="Wi-Fi around us">
  <thead><tr><th>Network</th><th>Channel</th><th>Width, MHz</th><th>Signal, dBm</th></tr></thead>
  <tbody>
    <tr data-own><td>Harbour</td><td>6</td><td>20</td><td data-wui-live="wifi.harbour">-46</td></tr>
    <tr><td>Bakery</td><td>1</td><td>20</td><td>-71</td></tr>
    <tr><td>Clinic</td><td>44</td><td>40</td><td>-68</td></tr>
  </tbody>
</table>
```

The columns are read by position: name, channel, width, signal. With only three columns there is no width, and 20 MHz is used. `data-own` on a row marks your network. Each band names the least crowded channel, worked out from the rows you give.

**Live:** `data-wui-live` on a cell. Added or removed rows are picked up too.
**Keyboard:** Tab to a band, left and right step through the networks, Home, End; a button shows the table.
**Without script:** the table.
