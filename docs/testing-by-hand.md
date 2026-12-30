# Testing by hand

The automatic checks run in Chrome and Firefox. **Safari, real iPhones and Android phones, and screen readers have not been
tried by a person.** This list is for doing that. It names the parts most likely to differ; write down the device, the
browser and its version with what you find.

Use a running gallery or your own site. Try at least one light and one dark theme, for example Plainsong and Waymark.

## Safari on a Mac

- **Rich text editor** (`/documents`): write, select, bold, make a list and a link; paste from a word processor and a web
  page; undo and redo; `Alt+F10` to the toolbar and `Escape` back. Send the form and compare what arrived.
- **Grid editing** (`/data-edit`): open a cell with `Enter`, `F2` and a double click; `Enter` saves, `Escape` gives up, `Tab`
  goes on; a date and a choice; add, delete and undo; the edit window.
- **Drag:** rows into order in a grid, widgets on `/arrange`, pictures in the dropzone, the handle of a bottom sheet.
- **Zoom:** a chart with zoom and the network map with a trackpad pinch and with `Ctrl` and the wheel; the page must not zoom
  instead.
- **Dialogs and menus:** click outside, `Escape`, a dialog from a dialog; long text scrolls inside; menus and popovers open
  beside their button and inside the window; the fly-out menu does not close on the way to a level.
- **Keys:** switch on "Press Tab to highlight each item" in Safari's settings, then go through a form: the ring shows everywhere.

## Phones: iOS Safari and Android Chrome

- **Rich text editor:** the toolbar stays in reach with the keyboard up; select with the handles, format, paste; the page does
  not jump.
- **Grid editing:** a narrow grid stacks; open a value with a tap, save and give up; the keyboard does not cover the field.
- **Drag with a finger:** rows, widgets, dials, sliders, pulling over hours and boxes. Pulling the page past them still scrolls.
- **Pinch and swipe:** the large picture view, the picture editor, chart zoom, the network map, the slider and the carousel.
  Two fingers elsewhere still zoom the page.
- **Dialogs, drawers and sheets:** the page behind does not scroll; the close button is not under the notch or the home bar;
  turn the phone while one is open; the Back gesture does what you expect.
- **Menus:** the sliding menu and the dock; a long press opens a right-click menu; a tap outside closes, without also pressing
  what was under the finger.
- **Fields:** no zoom when a field gets the focus; date and time pickers; the one-time code is offered from the message.
- **Large text:** set the phone's text size up: nothing is cut off or lies over something else.

## Screen readers: NVDA (Windows, Firefox or Chrome) and VoiceOver (macOS and iOS Safari)

- **Rich text editor:** the field has its name; bold and list state are read; the toolbar is one stop with names on every
  button; leaving the field with `Escape` then `Tab` works and is understandable.
- **Grid:** column names and sort order are read; choosing a row, opening a field, a refused value and saving are announced.
- **Drag:** order rows by keys only; where the row is now is read out.
- **Charts and maps:** the name, the values by arrow keys, and "Show as table".
- **Dialogs:** the title is read when it opens, the focus stays inside, and goes back to the button after.
- **Menus:** open or closed is read, the arrows move, `Escape` goes back one level.
- **Messages:** toasts, form errors, the countdown before a sign out and upload progress are heard once, not over and over.

## When something is wrong

Note the page, the theme, light or dark, the steps, what you expected and what happened. A screenshot or a short recording
helps.
