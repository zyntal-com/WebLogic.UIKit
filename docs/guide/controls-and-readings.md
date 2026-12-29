# Controls and readings

Everything on the gallery's **Smart home** (`/house`) and **Common** (`/common`) pages. The examples assume the kit is already added to your layout (`{ui_kit}` and `{weblogic_scripts}`).

Put `data-wui="name"` on plain HTML. The kit draws the control around it. The real `<input>`, `<meter>` or `<button>` stays, so forms keep working. Add your own `<label>` or `aria-label`: it is the name shown on the control.

## The three things most elements share

### Events

A control built on a form field sends the usual `input` and `change` events, so listen for those. Some elements add their own `wui:` events, listed below.

### Live values

`data-wui-live="name"` makes an element follow a value. Set it from your script:

```js
wui.live.set('house.inside', 21.4);
```

or from the server over WebLogic realtime, as an event of type `wui.live` (the page must be connected, with `wl.realtime.connect()` or the setting `realtime.clientAutoConnect`):

```csharp
// hub is a WebRealtimeHub from dependency injection (CL.WebLogic.Realtime.Services).
await hub.PublishAsync("wui.live", new Dictionary<string, object> { ["house.inside"] = 21.4 },
    WebRealtimeAudience.Public, cancellationToken: ct);
```

A live value does not fire `change`, so it is not sent back to the server.

### Sending a change to the server

`data-wui-send="/address"` posts a change and shows that it is on its way. A failed change goes back to the old value and shows a message.

```html
<label><input type="checkbox" name="lamp" data-wui-send="/house/lamp" data-wui-live="house.lamp"> Lamp</label>
```

Request (`POST /house/lamp`). The key is the live name, or the field's `name` if there is none:

```json
{ "house.lamp": true }
```

Answer:

```json
{ "value": true }
```

An answer without a body (204) means "done as asked". The endpoint:

```csharp
builder.MapApi("/house/lamp", async (r, ct) =>
{
    var change = await r.ReadJsonAsync<Dictionary<string, JsonElement>>(ct);
    if (change is null || !change.TryGetValue("house.lamp", out var lamp))
        return WebResult.Problem(400, detail: "Nothing to change.");
    var on = lamp.GetBoolean(); // switch the real lamp here
    return WebResult.Json(new { value = on });
}, "POST").AllowAnonymous(); // use your own access rules
```

The `detail` of a problem answer is shown to the person. Other attributes: `data-wui-wait="live"` (done only when the live value arrives), `data-wui-timeout="10"` (seconds), `data-wui-done="Saved"`, `data-wui-failed="keep"`.

`data-to="/address"` is different: it is for things that only report an action (buttons, remotes, the knob, ports). It posts `{ "name": "what happened" }` and only complains if the server refuses.

### Without the script

The page shows the plain HTML: a slider stays a slider and a `<meter>` stays a meter. An `<output>` shows only its text (the name), not the `data-value`. So write the value into the text yourself if it matters.

---

## Open, stop, close

### mover

Opens, stops and closes something, with a small picture that moves.

```html
<input type="range" data-wui="mover" data-shape="shutter" name="shutter" aria-label="Shutter" value="60">
```

| Attribute | Meaning |
|---|---|
| `data-shape` | `shutter` (default), `blind`, `curtain`, `awning`, `window`, `door`, `garage`, `gate`, `screen`, `valve` |
| `data-now` | Where it really is while it is still moving, in the slider's units |
| `data-seconds` | How long the picture takes from end to end when there is no `data-now` (default 1.2) |
| `data-stop` | Address the Stop button posts to |
| `data-slats` | `name` of another slider that sets a blind's slats |

The slider's `min` is closed and `max` is open. **Events:** `input`, `change`, and `wui:stop` with `{ name, what: "stop" }`. **Live:** a number. **Keyboard:** Tab to Open, Stop, Close and the slider; arrows, Home and End move the slider. **Without script:** a slider.

With `data-stop="/house/stop"`, Stop posts `{ "shutter": "stop" }`.

A blind with slats:

```html
<input type="range" data-wui="mover" data-shape="blind" data-slats="slats" name="blind" aria-label="Blind" value="0">
<label>Slats <input class="wui-range" type="range" name="slats" value="80"></label>
```

## Set

### limits

One dial with two handles, such as "heat below, cool above".

```html
<div data-wui="limits" data-gap="2" data-unit="°">
  <input type="range" name="heat" aria-label="Heat" min="10" max="30" step="0.5" value="20" data-now="21.5">
  <input type="range" name="cool" aria-label="Cool" min="10" max="30" step="0.5" value="25">
</div>
```

| Attribute | Meaning |
|---|---|
| `data-gap` | Smallest distance between the two (default: the step) |
| `data-unit` | Text after the numbers |
| `data-now` | On the first slider: a measured value, marked on the dial |

The range comes from the first slider. **Events:** `input` and `change` on each slider. **Live:** a number on each slider. **Keyboard:** each slider takes arrows, Home, End. **Without script:** two sliders.

### pad

A remote: up, down, left, right, OK, and extra keys.

```html
<div data-wui="pad" data-name="tv" data-keys="back home menu mute" aria-label="Remote"></div>
```

| Attribute | Meaning |
|---|---|
| `data-name` | Name sent with each key |
| `data-keys` | Extra keys, separated by spaces |
| `data-to` | Address each key is posted to |

**Events:** `wui:key` with `{ name, what }`; `what` is `up`, `down`, `left`, `right`, `ok` or your key. Holding a direction repeats. **Keyboard:** Tab to a key, Enter or Space; arrows inside the cross move and press. **Without script:** nothing (the `div` is empty).

With `data-to="/house/tv"` the request is `{ "tv": "up" }`; answer with 204.

```csharp
builder.MapApi("/house/tv", (_, _) => ValueTask.FromResult<WebResult>(WebResult.NoContent()), "POST").AllowAnonymous();
```

### transport

Previous, play or pause, and next.

```html
<div data-wui="transport" data-name="player" data-value="true" aria-label="Player"></div>
```

| Attribute | Meaning |
|---|---|
| `data-value` | `true`, `1` or `on` while playing |
| `data-name`, `data-to` | As for `pad` |

**Events:** `wui:key`; `what` is `previous`, `play`, `pause` or `next`. The picture changes only when the value changes, so your code or the server must set it. **Live:** `data-wui-live`, true or false. **Keyboard:** Tab, Enter or Space. **Without script:** nothing.

### main

One switch for a group of checkboxes; it shows "partly on" when only some are.

```html
<label><input class="wui-box wui-switch" type="checkbox" role="switch" data-wui="main" data-of="strip"> All sockets</label>
<div id="strip">
  <label><input type="checkbox" checked> Socket 1</label>
  <label><input type="checkbox"> Socket 2</label>
</div>
```

| Attribute | Meaning |
|---|---|
| `data-of` | `id` of the element that holds the checkboxes |

**Events:** pressing it sends `input` and `change` on each checkbox it changes; `wui:count` with `{ on, of }`. **Keyboard:** Space. **Without script:** a checkbox that does nothing by itself.

### tile

A device as a tile that lights up when on.

```html
<label data-wui="tile" data-icon="bulb"><input type="checkbox" name="hall"> Hall lamp</label>
```

| Attribute | Meaning |
|---|---|
| `data-icon` | Icon name (default `power`) |
| `data-words` | The two state words, `On/Off` by default |

**Events:** `input`, `change`. **Live:** `data-wui-live` on the checkbox. **Keyboard:** Space. **Without script:** a checkbox with its label.

### week

A plan of seven days by 24 hours that you paint.

```html
<input data-wui="week" name="plan" aria-label="Heating plan" value="1:6-9,16-22; 6:8-23">
```

The value is text: day 1 is Monday, and `6-9` means from 6:00 to 9:00. It is saved like any other field. There are no `data-*` options.

**Events:** `input`, `change` when a stroke ends. **Live:** the same text. **Keyboard:** arrows move between hours, Enter or Space switches one; Tab to a day's name and press it to paint the whole day. **Without script:** a text field with the plan.

## States and readings

These are not form fields. Put the value in `data-value`; the element's text is its name (`data-name` overrides it).

### state

An icon, a word and a colour for a sensor's state.

```html
<output data-wui="state" data-kind="leak" data-value="false">Kitchen sink</output>
```

| Attribute | Meaning |
|---|---|
| `data-kind` | `motion`, `contact`, `leak`, `smoke`, `gas`, `tamper`, `vibration`, `tilt`, `occupied`, `light`, `power` (default), `lock`, `alarm`, `jam`, `online`, `button` |
| `data-value` | `true` or `false` (also `on`/`off`, `1`/`0`); anything else is shown as it is, or as "unknown" when empty |
| `data-states` | Your own states, `value:word:icon:tone` separated by `;` |
| `data-since` | Time of the last change, shown as "3 minutes ago". A live change sets it |

```html
<output data-wui="state" data-states="heating:Heating:flame:warning; idle:Resting:leaf:neutral" data-value="heating">Heat pump</output>
```

**Live:** `data-wui-live`. A change to a "danger" state is read out by screen readers. **Keyboard:** not interactive. **Without script:** the name only.

### reading

A measured value with a trend arrow and the lowest and highest since the page opened.

```html
<output data-wui="reading" data-value="21.2" data-unit="°C" data-other="°F:1.8:32" data-icon="thermometer" data-spark>Living room</output>
```

| Attribute | Meaning |
|---|---|
| `data-unit` | Unit |
| `data-decimals` | Decimals (default 1) |
| `data-icon` | Icon name |
| `data-spark` | Draws a small line of the values |
| `data-other` | Second unit as `unit:times:plus`. People press the unit to switch; the choice is remembered in the browser |
| `data-wui-tones` | Colour by value, such as `0:success 1000:warning 1600:danger` |
| `data-wui-colors`, `data-min`, `data-max` | A colour that follows the value (see below) |

**Live:** `data-wui-live`, a number. **Keyboard:** the unit is a button when there is `data-other`. **Without script:** the name only.

### compass

A wind direction and speed.

```html
<output data-wui="compass" data-value="225" data-speed="7" data-unit=" m/s">Wind</output>
```

| Attribute | Meaning |
|---|---|
| `data-value` | Degrees the wind comes from |
| `data-speed` | Speed |
| `data-unit` | Unit of the speed |
| `data-speed-live` | Live name for the speed |

**Live:** `data-wui-live` is the direction, `data-speed-live` the speed. **Without script:** the name only.

### zones

A scale split into named parts, with a mark at the value.

```html
<meter data-wui="zones" min="0" max="11" value="4" aria-label="UV index" data-zones="0:Low:success; 3:Moderate:warning; 6:High:danger">4</meter>
```

| Attribute | Meaning |
|---|---|
| `data-zones` | `from:name:tone` separated by `;` |
| `data-decimals` | Decimals (default 1) |
| `data-unit` | Unit |

**Live:** a number. **Without script:** a `<meter>`.

### odometer

A counter whose digits roll, such as a power meter.

```html
<output data-wui="odometer" data-value="12345.6" data-digits="6" data-decimals="1" data-unit="kWh">Electricity</output>
```

| Attribute | Meaning |
|---|---|
| `data-digits` | Digits before the decimal point (default 6) |
| `data-decimals` | Decimals (default 0) |
| `data-unit` | Unit |

**Live:** a number. **Without script:** the name only.

## Set and press

### knob

A wheel without an end, on a number field.

```html
<input type="number" data-wui="knob" name="level" aria-label="Level" value="12">
```

| Attribute | Meaning |
|---|---|
| `data-unit` | Unit |

`min`, `max` and `step` work as on any number field. **Events:** `input`, `change`, and `wui:turn` with `{ name, what: "right" | "left", value }` for each notch (15 degrees) turned by dragging or with the mouse wheel, and for each change by the arrow keys or typing. With `data-to`, `{ "level": "right" }` is posted. **Live:** a number. **Keyboard:** arrows up and down, or type. The mouse wheel works once the knob has focus. **Without script:** a number field.

### bars

A few steps as rising bars, such as fan speed.

```html
<input type="range" data-wui="bars" name="fan" aria-label="Fan" min="0" max="4" value="2" data-words="Off,Low,Medium,High,Full">
```

| Attribute | Meaning |
|---|---|
| `data-words` | Names for the steps, lowest first, separated by commas |
| `data-unit` | Unit, when there are no words |

Use it for up to ten steps. **Events:** `input`, `change`. **Live:** a number. **Keyboard:** arrows, Home, End. **Without script:** a slider.

### keypad

Large keys under a field for a code.

```html
<input type="password" data-wui="keypad" data-length="4" name="code" aria-label="Code">
```

| Attribute | Meaning |
|---|---|
| `data-length` | Length of a full code. It is then sent without an OK press (`maxlength` does the same) |
| `data-mix` | Moves the digits around each time |

**Events:** `change` and `wui:code` with `{ name, value }` when the code is complete (or OK is pressed). With `data-wui-send="/house/code"` the request is `{ "code": "1234" }`; refuse a wrong code with a problem answer and the field empties:

```csharp
builder.MapApi("/house/code", async (r, ct) =>
{
    var sent = await r.ReadJsonAsync<Dictionary<string, string>>(ct);
    return sent?.GetValueOrDefault("code") == "1234" // check your own secret, and limit the tries
        ? WebResult.NoContent()
        : WebResult.Problem(403, detail: "That is not the code.");
}, "POST").AllowAnonymous();
```

**Keyboard:** type or paste in the field; the keys are buttons too. **Without script:** a password field.

### mixer

Sliders for the parts of a colour, with a box that shows the result.

```html
<div data-wui="mixer">
  <input type="color" class="wui-input" value="#d06a28" aria-label="Colour">
  <input type="range" data-channel="red" aria-label="Red" value="70">
  <input type="range" data-channel="green" aria-label="Green" value="30">
  <input type="range" data-channel="blue" aria-label="Blue" value="10">
</div>
```

| Attribute | Meaning |
|---|---|
| `data-channel` | On each slider: `red`, `green`, `blue`, `white`, `warm` or `cold` |
| `data-unit` | On a slider: unit after its number |

The `<input type="color">` is optional and works both ways. **Events:** `input`, `change` on the sliders. **Live:** put `data-wui-live` on each slider. **Keyboard:** each slider takes arrows. **Without script:** a colour field and sliders.

### press and run

`press` is a button that knows whether it was pressed once, twice, three times or held. `run` is on only while you hold it.

```html
<button class="wui-button" type="button" data-wui="press" data-name="doorbell">Press me</button>
<button class="wui-button wui-line" type="button" data-wui="run" data-name="motor">Hold to run</button>
```

| Attribute | Meaning |
|---|---|
| `data-name` | Name sent with the event |
| `data-to` | Address to post to |

**Events:** `wui:press` with `what` = `single`, `double`, `triple`, `hold`, `release`; `wui:run` with `what` = `start`, `stop`. A `single` comes about a third of a second after the press, to see if another follows. `run` also stops when the window loses focus or the page is left, but your device should still have its own time limit. **Keyboard:** Space or Enter, held works like a held finger. **Without script:** a button that does nothing.

The request is `{ "motor": "start" }`, then `{ "motor": "stop" }`; answer 204.

### countdown

A ring that empties, with the time left.

```html
<output data-wui="countdown" data-seconds="90" data-control data-name="timer">Eggs</output>
```

| Attribute | Meaning |
|---|---|
| `data-seconds` | Length in seconds (default 60) |
| `data-until` | A date and time to count down to, instead of seconds |
| `data-from` | With `data-until`: when the ring was full |
| `data-control` | Adds start, pause and reset, and waits to be started |
| `data-name` | Name in the event |

**Events:** `wui:ended` once, with `{ name }`. **Live:** the seconds left. **Keyboard:** Tab to the two buttons. **Without script:** the name only.

## Colour by value

### dial

A slider turned round.

```html
<input type="range" min="10" max="30" step="0.5" value="21" data-wui="dial" data-unit="°" data-wui-colors="heat" aria-label="Heating">
```

| Attribute | Meaning |
|---|---|
| `data-unit` | Unit |
| `data-now` | A measured value, marked inside the ring |

`data-wui="hue"` on a range with `min="0" max="360"` gives a full ring of colours. **Events:** `input`, `change`. **Live:** a number. **Keyboard:** arrows, Page Up and Down, Home, End. **Without script:** a slider.

### fader

A thick slider to push.

```html
<input type="range" min="0" max="100" value="40" data-wui="fader" data-unit="%" data-icon="bulb" aria-label="Lamp">
```

| Attribute | Meaning |
|---|---|
| `data-icon` | Icon inside |
| `data-unit` | Unit |
| `data-tall` | Stands upright |
| `data-look="warm"` | A scale from warm to cold light, without the number |

**Events, live, keyboard, without script:** as a slider.

### range

A plain slider with a filled track and its value written out.

```html
<div data-wui="range"><label for="off">Discount: <output>15</output>%</label>
<input class="wui-range" id="off" name="off" type="range" min="0" max="50" value="15"></div>
```

It has no `data-*` options. **Keyboard and events:** as a slider. **Without script:** a slider and the number the server wrote.

### gauge and level

A `<meter>` as a half ring (`gauge`) or as a filled shape (`level`).

```html
<meter data-wui="gauge" min="0" max="100" value="82" data-unit="%" aria-label="Disk" data-wui-colors="load">82 %</meter>
<meter data-wui="level" min="0" max="100" value="60" data-unit="%" aria-label="Tank">60 %</meter>
```

| Attribute | Meaning |
|---|---|
| `data-unit`, `data-decimals` | Unit and decimals (default 0) |
| `data-wui-tones` | Colour by value. Without it, the meter's `low`, `high` and `optimum` decide |

**Live:** a number. **Without script:** a `<meter>`.

### data-wui-colors

A colour that follows the value, on a control, a meter, a reading or any element with a value.

```html
<span class="wui-badge" data-wui-colors="load" data-value="35">35 % used</span>
<table class="wui-table" data-wui-colors="heat" data-items="td[data-value]" data-min="10" data-max="30">
  <tr><th>Office</th><td data-value="19">19°</td><td data-value="24">24°</td></tr>
</table>
```

| Value | Colours |
|---|---|
| `heat` | cold blue to hot red |
| `cool` | the other way |
| `good` | red when low, green when high |
| `load` | green when low, red when high |
| `water` | pale to deep blue |
| `spectrum` | the rainbow |
| `cold success hot` | your own, spread evenly |
| `18:cold 21:success 26:hot` | your own, at these values |

| Attribute | Meaning |
|---|---|
| `data-min`, `data-max` | The range (default: the control's, or 0 to 100) |
| `data-items` | Colour every match inside by its own `data-value` or text |

Always show the value as text too; the colour must not be the only clue. **Without script:** no colour.

## Show

### feed

A list of what happened, newest first.

```html
<ul data-wui="feed" data-live="house.events" data-keep="8"></ul>
```

| Attribute | Meaning |
|---|---|
| `data-live` | Live name; every value becomes a line |
| `data-keep` | Lines to keep (default 20) |
| `data-from` | Event types on this page to write down, such as `press key turn` |
| `data-empty` | Text when there is nothing |

```js
wui.live.set('house.events', 'danger: Water in the kitchen');
```

A leading `success:`, `info:`, `warning:`, `danger:`, `neutral:` or `primary:` sets the tone. Your script can also send `wui:feed` to the list with `detail: { text, tone, icon, at }`. **Without script:** the list items you wrote.

### battery and signal

Small pictures of a `<meter>`.

```html
<meter data-wui="battery" max="100" value="82" aria-label="Battery">82 %</meter>
<meter data-wui="signal" max="100" value="45" aria-label="Signal">45</meter>
```

| Attribute | Meaning |
|---|---|
| `low` | At or below this it warns (otherwise below 20 %) |
| `data-charging` | Battery only |
| `data-plain` | No number beside it |
| `data-unit` | Unit; a battery without it shows percent |

**Live:** a number. **Without script:** a `<meter>`.

### ago

"3 minutes ago" that stays true.

```html
<time data-wui="ago" datetime="2026-12-26T09:00:00Z">26 December, 09:00 UTC</time>
```

The time comes from `datetime`, or from a live value (a date text). The exact time is in the tooltip. **Without script:** the text you wrote.

### pins

Elements placed on a picture, such as a floor plan.

```html
<div data-wui="pins" data-edit>
  <svg viewBox="0 0 800 300" role="img" aria-label="Floor plan" fill="none" stroke="currentColor" stroke-width="5"><path d="M10 10H790V290H10ZM300 10V290"/></svg>
  <button class="wui-button wui-small wui-icon-bulb" type="button" data-id="lamp" data-x="18" data-y="45">Lamp</button>
</div>
```

| Attribute | Meaning |
|---|---|
| `data-x`, `data-y` | Place in percent. Only direct children with `data-x` are pins |
| `data-id` | Name in the event (or use `id`) |
| `data-edit` | People may move pins |

**Events:** `wui:placed` with `{ id, x, y }` after a move; save it yourself. **Keyboard:** with `data-edit`, Tab to a pin and use the arrows (one percent each). **Without script:** the picture, then the elements after it.
