# WebLogic.UIKit user guide

For web developers who build server-rendered sites with [CL.WebLogic](https://github.com/zyntal-com/CL.WebLogic2). The kit is one
stylesheet and one script. You write ordinary HTML, and an element says what it is with a class or with `data-wui="…"`.

The kit is an early preview (0.3.3). Names may still change before 1.0.

## Start here

- [Getting started](getting-started.md): install the kit, turn it on, make a first page, the `wui.*` JavaScript API

## Build pages

- [Forms](forms.md)
- [Text, images and tables](content.md): plain HTML, text classes, pictures, figures and table looks
- [Menus](menus.md)
- [Navigation and layout](navigation-and-layout.md)
- [Windows and panels](windows.md): collapse, toggler, dialogs, drawers, menus, popovers, tooltips, toasts, and their methods and events
- [Cards, lists and navigation](variants.md): accordion, alerts, badges, buttons, cards, lists, navbar, steps, tabs, carousel, their variants and methods
- [Layout](layout.md): breakpoints, containers, a 12-column grid, CSS grid, z-index
- [Utilities](utilities.md): spacing, flex, colours, borders, text and more, as classes
- [Widgets and boards](widgets-and-boards.md)

## Whole pages

Finished pages in the gallery and the demo, under **Dashboards**, **Reading pages**, **People pages** and **Shop pages** in the menu.

- [Dashboard pages](pages-dashboard.md): ten dashboards and the page that lists them
- [Reading pages](pages-reading.md): journal, article, help centre, questions, list of releases
- [People pages](pages-people.md): profile, team, messages, notifications, contact, signing in
- [Shop pages](pages-shop.md): landing page, pricing, products, checkout, invoice, error pages
- [Full-screen pages](screens.md): signing in in several layouts, error and state pages, and how a WebLogic site uses them

## Pictures

- [Editor and upload](editor.md): crop, correct, hide and draw before a picture leaves the browser
- [Galleries and sliders](viewing.md): grids, the large view, sliders and stories
- [Picture widgets](pictures.md): photo frame, memories, camera wall, numbered points, loupe, 360°, collage, faces
- [Albums and comments](albums.md): a shared album, comments, replies and reactions

## Files and media

- [File browser](folders.md): folders and files from your server
- [Video and audio](media.md): player, playlist, voice recorder
- [Documents and signature](documents.md): PDF files, Markdown, rich text, signing
- [QR and barcodes](codes.md): drawing codes and reading them with the camera

## Show and control things

- [Controls and readings](controls-and-readings.md)
- [Data tables](data.md): sorting, search and pages for HTML, JSON and server rows
- [Charts](charts.md)
- [Network](network.md)
- [Live values and state](live-and-state.md)

## Looks

- [Themes](themes.md): 16 themes, light and dark, sizes, your own theme, colour scales, dividers
- [Icons](icons.md): 764 icons, colour, movement, your own SVG

## See everything at once

The `gallery` folder is a real WebLogic site with the elements on it. Build the kit first, then run `dotnet run` in that folder.
`demo/index.html` opens straight in a browser, without a server.

The gallery page **Examples** (`gallery/themes/gallery/templates/examples.html`) has user menus, settings windows, profile cards and dialogs ready to copy.

In the gallery and the demo, point at an example and press **Copy code**: you get the HTML you would write, with the windows and menus it opens.

Also: [Small things](small-things.md): press twice, push to unlock, copy, tooltip, rolling number, carousel ([settings](variants.md#carousel)), before and after, paint, search in a list.
