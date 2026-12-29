# Live values and state

Two things: an element can **follow a value** that changes on the server (`data-wui-live`), and a control can **ask for a change**
and show honestly how it goes (`data-wui-send`).

WebLogic's strict Content-Security-Policy does not run inline scripts. Put the JavaScript on this page in a file of your own, and
use `wui` when it is ready:

```js
if (globalThis.wui) start();
else document.addEventListener('wui:ready', start, { once: true });
function start() { /* your wui calls */ }
```

## Follow a value: `data-wui-live`

Any element with `data-wui-live="name"` changes when the value of that name changes.

<!-- ex:live -->
```html
<p>Temperature: <span data-wui-live="room.temp" data-decimals="1" data-unit=" °C">20.0 °C</span></p>
<p>Door: <span class="wui-badge" data-wui-live="room.door" data-wui-words="true:Open false:Closed" data-wui-tones="true:danger false:success">Closed</span></p>
<p><progress class="wui-progress" max="100" value="10" data-wui-live="job.done" aria-label="Job"></progress></p>
<p><label class="wui-check"><input class="wui-box wui-switch" type="checkbox" role="switch" data-wui-live="room.lamp"> Lamp</label></p>
```

```js
wui.live.set({ 'room.temp': 21.46, 'room.door': true, 'job.done': 60, 'room.lamp': true });
```

| Element | What the value does |
|---|---|
| Text element | Shows it as text (never as HTML) |
| `<input>`, `<select>`, `<textarea>` | Sets the value |
| Checkbox | Checked for `true`, `1`, `"on"`, `"yes"` |
| Radio | The one whose `value` matches is checked |
| `<select multiple>` | A comma list, such as `"a,b"` |
| `<meter>`, `<progress>` | Sets the value; a non-number keeps the last one and marks it as old |
| Button with `aria-pressed` | Pressed or not |
| `data-wui="spark"` | Adds a point to `data-values` |

| Attribute | Does |
|---|---|
| `data-wui-live="name"` | The value to follow |
| `data-wui-live-to="…"` | Put it elsewhere: `hidden`, `disabled`, `title`, or a `data-…` / `aria-…` attribute |
| `data-wui-words="true:On false:Off"` | Words for values. With spaces in the words, separate by `;` |
| `data-wui-tones="0:info 18:success 25:warning"` | Colour: a number gets the tone from that number up; a word such as `open:danger` |
| `data-decimals`, `data-unit` | For numbers in text |
| `data-format` | `bytes`, `bits`, `rate`, `byterate`, `duration`, `count` or `share` (0 to 1), in the fitting unit |
| `data-wui-flash` | A short blink when the value changes |
| `data-wui-stale="10"` | Marked as old (`wui-stale`) when nothing has come for 10 seconds |
| `data-keep` | On a spark: how many points to keep |

`data-wui-words` wins over the number settings. A value can only be text, a number, `true`, `false` or `null`.

Good to know:

- A field somebody is typing in, or a slider being held, is not changed under their hands. The value arrives when they let go.
- When a person changes a control with `data-wui-live`, other elements of the same name follow at once. This does not save
  anything.
- A live value does not fire `change`, so a value from the server is not sent back.
- Without the script, the element shows what the server rendered.

From code: `wui.live.set(name, value)` or `set({ … })`, `wui.live.get(name)`, and
`wui.live.on(name, (value, name) => …)`, where `'*'` means all names. `on` returns a function that stops it.

## Where values come from

A message is always a JSON object of names and values: `{ "room.temp": 21.5, "room.door": false }`.

### WebLogic's realtime

The kit listens for realtime messages of type `wui.live`. You only publish them.

```csharp
using CL.WebLogic.Realtime.Models;
using CL.WebLogic.Realtime.Services;

var hub = r.GetRequiredService<WebRealtimeHub>();
await hub.PublishAsync("wui.live",
    new Dictionary<string, object> { ["room.temp"] = 21.5, ["room.door"] = false },
    WebRealtimeAudience.Public, cancellationToken: ct);
```

Use a dictionary: names with a dot cannot be C# property names. Choose the audience with care (`Authenticated`, `User(id)`,
`Group(name)`, …): everybody in it gets the values.

The browser has to be connected. Either set `realtime.clientAutoConnect` to `true` in WebLogic's configuration, or connect from
your script:

```js
document.addEventListener('wl:ready', ({ detail: wl }) => wl.realtime.connect({ transport: 'sse' }));
```

### Other sources: `wui.live.from`

```js
const stop = wui.live.from('/api/stream');                        // server-sent events (the default)
wui.live.from('/api/values', { type: 'poll', every: 10 });        // asks every 10 seconds, not while the page is hidden
wui.live.from('wss://example.com/values');                        // WebSocket, by the address
wui.live.from('/house', { type: 'websocket' });                   // WebSocket on your own site
wui.live.from('house', { type: 'tab' });                          // other tabs of this site
```

It returns a function that stops the source. `map` turns another shape of message into names and values:

<!-- ex:map -->
```html
<span data-wui-live="boiler.temp" data-unit=" °C">–</span>
```

```js
wui.live.from('/api/boiler', { type: 'poll', every: 5, map: (data) => ({ 'boiler.temp': data.temperature }) });
```

Another tab sends with `new BroadcastChannel('house').postMessage({ 'room.temp': 22 })`. A source on another origin must also be
allowed by your Content-Security-Policy.

## Ask for a change: `data-wui-send`

On a control or a button. The page shows what was asked for, with a spinner, and then what really happened.

<!-- ex:send -->
```html
<label class="wui-check">
  <input class="wui-box wui-switch" type="checkbox" role="switch" name="lamp" data-wui-live="lamp" data-wui-send="/home/set">
  Hall lamp
</label>
<button class="wui-button" type="button" name="door" data-wui-send="/home/set" data-wui-ask="open" data-wui-done="Door: {value}">Open the door</button>
<p>Lamp is <span data-wui-live="lamp" data-wui-words="true:on false:off">off</span></p>
```

1. **Pending.** The control shows what was asked for, greyed, with a spinner, and so does every element with the same live
   name. A plain button (without `aria-pressed`) only shows the spinner. A checkbox or button cannot be pressed again until
   the answer is in.
2. **Done.** The answer's value is shown; the server may have made something else of it.
3. **Failed.** The control goes back to what is really so, and a message with "Try again" is shown.

| Attribute | Does |
|---|---|
| `data-wui-send="/address"` | Post the change there. `link:/path` uses a WebSocket, `name:…` your own way |
| `data-wui-name` | The name sent. Without it: `data-wui-live`, `name` or `id` |
| `data-wui-ask="open"` | What a plain button asks for (default `true`; numbers and words). A button with `aria-pressed` asks for the opposite |
| `data-wui-wait="live"` | The answer only says "order taken"; it is done when the live value arrives (a real device) |
| `data-wui-timeout="10"` | Seconds before it counts as failed (default 10) |
| `data-wui-done="Saved"` | A message when done; `{value}` is the new value. Without it a success is quiet |
| `data-wui-failed="keep"` | On failure keep what was asked for, marked as failed |

A field that is written in (text, number, `textarea` and the like) shows that it is saved with a tick at its end and an
outline, and a screen reader hears its label and "Saved". With `data-wui-done` or a `message` in the answer, that message is
shown and read instead. When there was no answer at all (the network is down, the server dropped the connection) the message
says so in the kit's words.

One change of a name is on its way at a time. A newer one is sent when the one before it has been answered, so answers
cannot cross and a refusal goes back to what the server has; of those still waiting only the newest is sent. After a
timeout or a lost connection nothing is known: the server may have done it, so report real states as live values too.
When one that was already sent is refused after a newer one has replaced it, the refusal is still shown, and nothing is put
back over the newer one; its `wui:failed` has `replaced: true`.

WebLogic's own instant save (`data-wl-save`) works with `data-wui-live` as well: after a refusal everything of that name
shows what was last said from outside or saved, and a question (`data-wl-confirm`) answered "no" changes nothing.

Events on the element (they bubble): `wui:pending`, `wui:done` and `wui:failed`, with `detail = { name, value }` plus `message`
(and `keep` when failed). While it runs the element has `aria-busy="true"`, and `data-wui-state` is `pending`, `done` or
`failed` on it or on the box around it.

Keyboard: the control's own keys. Without the script nothing is sent: a checkbox or a plain button does nothing on its own, so
put it in a form with a submit button if the page must work without JavaScript.

### Request and answer

```
POST /home/set     { "lamp": true }
```

```json
{ "ok": true, "value": true, "message": "Saved." }
```

All parts of the answer are optional, and an empty `204` means "done as asked".

| Answer | Means |
|---|---|
| `value` | What the value is now |
| `values` | Other names that changed too: `{ "lamp": true, "power": 12 }` |
| `message` | Shown as a notification |
| `ok: false`, an error status or a redirect | Failed; `message`, or the problem's `detail` or `title`, is shown |

With `{weblogic_scripts}` on the page the post goes through WebLogic's client, which adds the CSRF token.

```csharp
using System.Text.Json;

builder.MapApi("/home/set", async (r, ct) =>
{
    var changes = await r.ReadJsonAsync<Dictionary<string, JsonElement>>(ct) ?? [];
    if (changes.TryGetValue("lamp", out var lamp))
        return WebResult.Json(new { value = lamp.GetBoolean() });
    if (changes.ContainsKey("door"))
        return WebResult.Problem(409, "The door is locked.");
    return WebResult.Problem(400, "Unknown name.");
}, "POST").AllowAnonymous();
```

`AllowAnonymous()` is only for trying it out. Protect a real switch like any other endpoint, and check the name and value.

### Waiting for the device

<!-- ex:wait -->
```html
<button class="wui-button" type="button" aria-pressed="false" name="pump" data-wui-live="pump"
        data-wui-send="/home/pump" data-wui-wait="live" data-wui-timeout="15">Pump</button>
```

The endpoint answers `204` when it has passed the order on. The spinner stays until the live value `pump` arrives, for example
over realtime. If none arrives within 15 seconds it has failed.

### Over a WebSocket

<!-- ex:ws -->
```html
<label class="wui-check"><input class="wui-box wui-switch" type="checkbox" role="switch" name="fan" data-wui-live="fan" data-wui-send="link:/house"> Fan</label>
<span data-wui-live="house.temp" data-unit=" °C">–</span>
```

```js
wui.live.from('/house', { type: 'websocket' });
```

The line is only opened at the first change. The `from` call above opens it when the page loads, so values arrive before that.

One socket carries both directions:

```
browser -> server   { "id": 1, "set": { "fan": true } }
server -> browser   { "id": 1, "ok": true, "value": true }       the answer (also "values", "message")
server -> browser   { "house.temp": 21 }                          live values, without "id"
```

It reconnects by itself, and asks again for what had no answer. The server can therefore get the same question twice.

WebLogic's realtime does not answer in this shape, so write an ASP.NET endpoint of your own in `Program.cs`, after
`app.UseCodeLogicWebLogic()`:

```csharp
using System.Net.WebSockets;
using System.Text.Json;

app.Map("/house", async (HttpContext http) =>
{
    // A WebSocket is not protected by CSRF: check where it comes from (and who it is).
    if (!http.WebSockets.IsWebSocketRequest || http.Request.Headers.Origin != $"{http.Request.Scheme}://{http.Request.Host}")
    {
        http.Response.StatusCode = 403;
        return;
    }
    using var socket = await http.WebSockets.AcceptWebSocketAsync();
    var buffer = new byte[4096];
    Task Send(object data) => socket.SendAsync(JsonSerializer.SerializeToUtf8Bytes(data), WebSocketMessageType.Text, true, http.RequestAborted);

    await Send(new Dictionary<string, object> { ["house.temp"] = 21 });
    while (socket.State == WebSocketState.Open)
    {
        var got = await socket.ReceiveAsync(buffer, http.RequestAborted);
        if (got.MessageType == WebSocketMessageType.Close || !got.EndOfMessage) break;
        using var message = JsonDocument.Parse(buffer.AsMemory(0, got.Count));
        var id = message.RootElement.GetProperty("id").GetInt32();
        var set = message.RootElement.GetProperty("set");
        await Send(set.TryGetProperty("fan", out var fan)
            ? new { id, ok = true, value = (object?)fan.GetBoolean() }
            : new { id, ok = false, value = (object?)null });
    }
});
```

### From code, and ways of your own

```js
await wui.send('lamp', true, { to: '/home/set' });   // also wait: 'live', timeout: 5
wui.state('lamp');                                    // 'pending' or 'idle'
```

`wui.way(name, carry)` adds a way for `data-wui-send="name:…"`. `carry` gets the changes and `{ signal, address }`, and returns
the same kind of answer as above, or throws.

<!-- ex:way -->
```html
<button class="wui-button" type="button" name="bell" data-wui-send="demo:" data-wui-done="Rung">Ring</button>
```

```js
wui.way('demo', async (changes, { signal, address }) => ({ message: 'Sent ' + JSON.stringify(changes) }));
```

A message in the answer is shown instead of the `data-wui-done` text.
