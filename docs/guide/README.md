# WebLogic.UIKit user guide

For web developers who build server-rendered sites with [CL.WebLogic](https://github.com/zyntal-com/CL.WebLogic2). The kit is one
stylesheet and one script. You write ordinary HTML, and an element says what it is with a class or with `data-wui="…"`.

The kit is an early preview (0.1.0). Names may still change before 1.0.

## Start here

- [Getting started](getting-started.md): install the kit, turn it on, make a first page, the `wui.*` JavaScript API

## Build pages

- [Forms](forms.md)
- [Menus](menus.md)
- [Navigation and layout](navigation-and-layout.md)
- [Widgets and boards](widgets-and-boards.md)

## Show and control things

- [Controls and readings](controls-and-readings.md)
- [Charts](charts.md)
- [Network](network.md)
- [Live values and state](live-and-state.md)

## Looks

- [Themes](themes.md): 16 themes, light and dark, sizes, your own theme, colour scales, dividers
- [Icons](icons.md): 756 icons, colour, movement, your own SVG

## See everything at once

The `gallery` folder is a real WebLogic site with the elements on it. Build the kit first, then run `dotnet run` in that folder.
`demo/index.html` opens straight in a browser, without a server.

The gallery page **Examples** (`gallery/themes/gallery/templates/examples.html`) has user menus, settings windows, profile cards and dialogs ready to copy.

In the gallery and the demo, point at an example and press **Copy code**: you get the HTML you would write, with the windows and menus it opens.

Also: [Small things](small-things.md): press twice, push to unlock, copy, tooltip, rolling number, carousel, before and after, paint, search in a list.
