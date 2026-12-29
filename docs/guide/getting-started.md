# Getting started

You need a CL.WebLogic site on version 5.2.35-preview or newer, and Node to run the copy script. If you have no site yet,
start with [CL.WebLogic's getting started](https://github.com/zyntal-com/CL.WebLogic2/blob/main/docs/getting-started.md).

5.2 is a preview, so name the version. Without it NuGet installs the latest stable CL.WebLogic, 5.1, which lacks what the
kit needs. In your site's folder:

```bash
dotnet add package CodeLogic.WebLogic --version 5.2.38-preview
```

## 1. Copy the kit into your site

From the WebLogic.UIKit folder:

```bash
node tools/put.mjs path/to/your/site
```

This writes two things into the site folder:

```
themes/weblogic-ui/              the kit: stylesheet and script
ui-kits/weblogic-ui.uikit.json   how WebLogic marks up forms, messages and widgets
```

Both belong to the kit. The script replaces them, so do not change them. Run it again to update.

## 2. Turn the kit on

Register the kit in `Program.cs`:

```csharp
builder.AddCodeLogicWebLogic(web =>
{
    web.AddUiKit("ui-kits/weblogic-ui.uikit.json");
    // your forms and contributors as before
});
```

Then choose it, and your own theme, in WebLogic's settings. The site reads them from the `codelogic` folder next to the
*built* application (`bin/Debug/net11.0/codelogic` under `dotnet run`), not from your project folder. So keep a file of your
own in the project folder, `codelogic/Libraries/CL.WebLogic/config.weblogic.json`; the lines below copy it there:

```json
{
  "uiKit": "weblogic-ui",
  "theme": { "localPath": "themes/mysite" }
}
```

You need both: `AddUiKit` makes the kit known, `uiKit` chooses it. If you already have that file, add the two settings to it.

A build does not publish a theme's pages, styles and scripts by itself. Add this to your `.csproj`, or the published site has
no pages and no styling:

```xml
<ItemGroup>
  <Content Update="ui-kits\*.json" CopyToOutputDirectory="PreserveNewest" CopyToPublishDirectory="PreserveNewest" />
  <None Update="themes\**\*" CopyToPublishDirectory="PreserveNewest" />
  <Content Update="themes\**\*" CopyToPublishDirectory="PreserveNewest" />
  <Content Update="codelogic\Libraries\**\config.*.json" CopyToOutputDirectory="Always" CopyToPublishDirectory="Always" />
</ItemGroup>
```

The last line also sends your settings with every publish, over any that were changed on the server.

## 3. Your theme

Your theme stands next to the kit's theme and has it as parent:

```
themes/
  weblogic-ui/          from the kit
  mysite/
    theme.json
    layouts/main.html
    templates/home.html
    assets/site.css
    assets/site.js
```

`themes/mysite/theme.json`:

```json
{ "name": "My site", "parent": "weblogic-ui" }
```

A parent is a folder beside your theme. If your site uses the default `theme` folder today, move it to `themes/mysite`.

## 4. The layout

`themes/mysite/layouts/main.html`:

```html
<!doctype html>
<html lang="en" data-wui-theme="plainsong" data-wui-scheme="auto" data-wui-size="m">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>My site</title>
  {ui_kit}
  <link rel="stylesheet" href="{asset:site.css}">
  <script src="{asset:site.js}"></script>
  {weblogic_scripts}
</head>
<body class="wui">
<div class="wui-app">
  <aside class="wui-side">
    <a class="wui-brand" href="/">My site</a>
    <nav aria-label="Main">
      <ul class="wui-nav" data-current>
        <li><a class="wui-icon-home" href="/">Home</a></li>
        <li><a class="wui-icon-users" href="/customers">Customers</a></li>
      </ul>
    </nav>
  </aside>
  <header class="wui-top"><strong>Shop</strong></header>
  <main class="wui-main" data-wl-shell>
{renderbody}
  </main>
</div>
</body>
</html>
```

- `{ui_kit}` writes the kit's stylesheet and script. Put your own CSS after it, so yours wins.
- `class="wui"` on `<body>` gives plain HTML the theme's look.
- `data-current` marks the link to the page you are on.
- The sidebar, top bar and content become one column on a narrow screen.

## 5. A first page

`themes/mysite/templates/home.html`:

```html
{layout:layouts/main}
<div class="wui-page-head">
  <h1>Hello</h1>
  <button class="wui-button wui-icon-bell" type="button" id="hello">Say hello</button>
</div>
<section class="wui-card">
  <div class="wui-card-head"><h2>Living room</h2></div>
  <div class="wui-card-body">
    <input type="range" data-wui="dial" name="target" min="10" max="28" value="21" data-unit="°C" aria-label="Living room">
  </div>
</section>
```

The page's route, in an `IWebContributor`:

```csharp
builder.MapPage("/", (_, _) => ValueTask.FromResult<WebResult>(
    WebResult.Page("templates/home"))).AllowAnonymous();
```

`themes/mysite/assets/site.js`:

```js
document.addEventListener('wui:ready', ({ detail: wui }) => {
  document.addEventListener('click', ({ target }) => {
    if (target.closest('#hello')) wui.notify('Hello!', { tone: 'success' });
  });
});
```

Keep your scripts in files. WebLogic's Content-Security-Policy is strict about scripts written inside the page.

Without the script the page still works as a page: the dial is an ordinary slider, and the button does nothing.

## The JavaScript API

The kit puts one object on the page, `window.wui`. It is ready when the `wui:ready` event fires on `document`; the event's
`detail` is the same object. You need it only for things HTML cannot say.

### Messages and effects

| Call | Does |
|---|---|
| `wui.notify(text, options)` | Shows a message. `tone`: `success`, `info` (default), `warning`, `danger`, `primary`, `neutral`. `duration` in ms (6000; 0 stays). `action`: `{ text, run }`. `title`, and `place` such as `top-end`. Returns the element. |
| `wui.celebrate(element)` | A short burst from the element. Nothing if the visitor asked for less motion. |
| `wui.use(target, kind, options)`, `wui.get(target, kind)` | The instance of anything that opens and closes, with `show`, `hide` and `toggle`. See [Windows and panels](windows.md#methods-and-events). |
| `wui.dialog.open(id)` | Opens a `<dialog>` (id or element) as a modal window. |
| `wui.dialog.close(id, value)` | Closes it; `value` becomes its `returnValue`. |

```js
wui.notify('The order is saved.', { tone: 'success', action: { text: 'Undo', run() { /* … */ } } });
```

A button can open a dialog without any script of yours:

```html
<button class="wui-button" type="button" commandfor="ask" command="show-modal">Open</button>
<dialog class="wui-dialog" id="ask">
  <div class="wui-dialog-body">Hello</div>
  <div class="wui-dialog-foot"><button class="wui-button" type="button" commandfor="ask" command="close">Close</button></div>
</dialog>
```

### Elements and behaviours

| Call | Does |
|---|---|
| `wui.create(spec)` | Makes an element (or a list, from an array) from data. You append it yourself. |
| `await wui.chart(figure, options)` | Draws a chart; returns it, with `update(data)`. See [Charts](charts.md). |
| `wui.define(name, start)` | Your own behaviour for `data-wui="name"`. `start(element)` may return a clean-up function. |
| `wui.scan(root)` | Starts behaviours under a root that is not part of the page. Elements added to the page start by themselves. |
| `wui.refresh(root)` | Call it after your code has set a value itself, such as `input.value = 7`. |
| `wui.running()` | How many behaviours are running or loading. |

```js
const card = wui.create({
  type: 'widget', label: 'Heat',
  items: [{ type: 'dial', name: 'living', label: 'Living room', min: 10, max: 28, value: 20 }]
});
document.querySelector('main').append(card);

wui.define('hello', (element) => {
  element.textContent = 'Started';
  return () => { /* the element left the page */ };
});
```

Text given to `wui.create` is always shown as text, never read as HTML.

### Sending changes and live values

| Call | Does |
|---|---|
| `await wui.send(name, value, { to })` | Asks the server for a change. Resolves with `{ value, message }`; rejects with an error that has `reason`. Also `wait`, `timeout` (seconds, 10) and `element`. |
| `wui.state(name)` | `'pending'` while a change of that name is on its way, otherwise `'idle'`. |
| `wui.way(name, carry)` | Your own way to carry a change, used as `data-wui-send="name:…"`. |
| `wui.link(address)` | One WebSocket for values in and changes out. |
| `wui.live.set(name, value)` | Sets a value; every `data-wui-live="name"` shows it. Also `set({ a: 1, b: 2 })`. |
| `wui.live.get(name)` | The last value. |
| `wui.live.on(name, listener)` | Calls `listener(value, name)` on new values; `'*'` is all names. Returns a stop function. |
| `wui.live.from(address, options)` | Listens to a WebSocket, server-sent events, polling or another tab. Returns a stop function. |

```html
<button class="wui-button" type="button" aria-pressed="false" data-wui-live="lamp" data-wui-send="/save">Lamp</button>
<output data-wui-live="temp" data-unit=" °C">–</output>
```

Pressing the button sends:

```json
POST /save
{ "lamp": true }
```

The server may answer with no content, or with JSON:

```json
{ "message": "Saved" }
```

`value` in the answer replaces what was asked for. A status that is not 2xx, or `"ok": false`, puts the old value back and shows a
message. A minimal endpoint:

```csharp
builder.MapApi("/save", (_, _) => ValueTask.FromResult<WebResult>(
    WebResult.Json(new { message = "Saved" })), "POST").AllowAnonymous();
```

More in [Live values and state](live-and-state.md).

### Look and words

| Call | Does |
|---|---|
| `wui.theme.get()` | The page's theme name. |
| `wui.theme.set(name)` | Changes the theme. |
| `wui.theme.scheme(value)` | `light`, `dark` or `auto`. |
| `wui.theme.size(value)` | `xs`, `s`, `m`, `l` or `xl`. |
| `wui.text({ key: word })` | Changes the kit's own words, such as `{ close: 'Shut' }`. English and Danish come with it, chosen by `<html lang>`. |
| `wui.answerFor(path, answer)` | For pages without a server: `answer(url)` returns a `Response` to the questions guides, menus and calendars ask at that path. |

The kit does not remember a visitor's choice of look. See [Themes](themes.md#let-the-visitor-choose).

## Next

[Forms](forms.md) · [Themes](themes.md) · [Icons](icons.md) · [all pages](README.md)
