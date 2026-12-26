# WebLogic.UIKit

Our own UI kit for [CL.WebLogic](https://github.com/zyntal-com/CL.WebLogic2): one stylesheet and one script, 16 themes that
really look different, each in light and dark, in five sizes, and 756 icons of its own.

**Status: 0.1.0, an early preview.** It works and is tested in Chrome and Firefox, but names may still change before 1.0.

- **Forms** with WebLogic's own validation, a guided one-question-at-a-time view, booking, uploads.
- **Menus** in six looks, up to five levels, groups, panels with content from the server, partial pages.
- **Charts** of about twenty kinds, live; **maps, switch fronts, logs, traffic and uptime** for networks.
- **Account:** user menus, a settings window with tabs, profile picture, notifications.
- **Smart home** controls and readings, each device with its own settings; widgets that fold, move and close; drag and drop; pages people arrange themselves.
- **Live values** over realtime or WebSocket, and state for every change: asked, waiting, done or failed.

The whole list is in [docs/components.md](docs/components.md), and [the guide](docs/guide/README.md) shows how to use each part.

**Documentation and live demo: https://zyntal-com.github.io/WebLogic.UIKit/**

![Uplink in dark: live network traffic and a map of the shop's network](docs/images/uplink-dark.jpg)

<p align="center"><em>Uplink: network</em></p>

| ![Linocut in light: smart home widgets](docs/images/linocut-light.jpg) | ![Glasshouse in dark: charts](docs/images/glasshouse-dark.jpg) |
|:---:|:---:|
| Linocut: smart home | Glasshouse: charts |

## Try it

Download `demo/index.html` and open it in a browser: everything is in that one file. Point at an example to copy its code.

## Use it in a site

Needs CL.WebLogic 5.2.33-preview or newer. Copy the kit into the site, then turn it on:

```
node tools/put.mjs path/to/your/site
```

Both steps are needed: register the kit, and name it in the site's configuration.

```csharp
web.AddUiKit("ui-kits/weblogic-ui.uikit.json");
```

```json
{ "uiKit": "weblogic-ui" }
```

A theme of your site has `weblogic-ui` as its parent. Its layout, at the least:

```html
<html lang="en" data-wui-theme="pebble" data-wui-scheme="auto" data-wui-size="m">
<head>{ui_kit}{weblogic_scripts}</head>
<body class="wui">{renderbody}</body>
</html>
```

 An element says what it is, and the script builds
the rest: `<input type="range" data-wui="dial" name="target" min="10" max="28">`.

Sending large files in parts (`[WebFile(InParts = true)]`) needs a CL.WebLogic version that is not released yet; until then
files are sent with the form as usual.

## Work on it

| Command | Does |
|---|---|
| `npm install` | Sass and esbuild |
| `npm run build` | One stylesheet and one script in `kit/` |
| `npm run demo` | `demo/index.html` |
| `npm run put -- <site>` | Copies the kit into a WebLogic site |
| `cd gallery && dotnet run` | The gallery, a real WebLogic site with every element (build the kit first) |
| `npm run check` | The checks, in Chrome, against the built gallery. `SHARE=1/4` runs a part, `ONLY="menu"` some |

To work on the kit you need the .NET 11 SDK, Node 22 or newer, and Chrome or Edge for the checks. A site's visitors need a
current browser (Chrome, Edge, Firefox or Safari from 2025 on).

Plain files, no NuGet or npm package. Runs under WebLogic's strict Content-Security-Policy. No code, artwork or icons from
other projects; no company logos. MIT licensed.
