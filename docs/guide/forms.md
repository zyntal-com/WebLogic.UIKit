# Forms

Form controls, checks with WebLogic forms, the one-question-at-a-time guide, booking and uploads.

Every page needs the kit (`{ui_kit}` in the layout, see the [README](https://github.com/zyntal-com/WebLogic.UIKit#readme)). Forms that are checked and sent
without a reload also need WebLogic's own client: `{weblogic_scripts}` in the layout.

An element says what it is with `data-wui="…"` and the script builds the rest. The real `<input>` or `<select>` stays in the
page and keeps the value, so the form posts as it always did. All controls also fire the usual `input` and `change` events.
The script's own words ("Next", "Search" and so on) come in English and Danish, after `<html lang>`.

## A WebLogic form

Write the form as a class. This is ordinary CL.WebLogic; the kit only decides how it looks.

```csharp
using System.ComponentModel.DataAnnotations;
using CL.WebLogic.Forms.Attributes;
using CL.WebLogic.Forms.Models;

[WebForm(Id = "welcome", SubmitLabel = "Create my shop")]
public sealed class WelcomeForm
{
    [Required, StringLength(40)]
    public string? FirstName { get; set; }

    [Required, StringLength(60)]
    public string? ShopName { get; set; }

    [Required, WebField(WebFieldType.Radio), WebOptions("food|Food", "furniture|Furniture")]
    public string? Sells { get; set; }

    [Required]
    public DateOnly? OpensOn { get; set; }
}
```

Register it in `Program.cs` and put `{form:welcome}` in a template:

```csharp
web.AddUiKit("ui-kits/weblogic-ui.uikit.json")
   .AddForm<WelcomeForm>();
```

```csharp
builder.MapPage("/welcome", (_, _) => ValueTask.FromResult<WebResult>(WebResult.Page("templates/welcome", null))).AllowAnonymous();

builder.MapPage("/welcome", async (r, ct) =>
{
    var submission = await r.Forms.BindAsync<WelcomeForm>(ct);
    return submission.IsValid
        ? FormResult.Success($"Welcome, {submission.Model.FirstName}.", "/welcome")
        : submission.Invalid("Please check the marked fields.", "templates/welcome", null);
}, "POST").AllowAnonymous();
```

With the kit, WebLogic's fields get these controls by themselves:

| Field type | Becomes |
|---|---|
| Date | `data-wui="calendar"` |
| MultiSelect | `data-wui="pick"` |
| Select | the browser's own list, in the theme's look |
| Range | `data-wui="range"` |
| File | `data-wui="files"` |
| Switch | a switch |

Other controls on this page (counter, password, keypad and so on) are not added to WebLogic fields by the kit. Write the field
yourself, or override the field type in your theme (see CL.WebLogic's forms guide).

### What is sent and answered

The browser checks the rules first, then posts the form. When the server refuses it, the answer is status 422:

```json
{
  "ok": false,
  "formId": "order",
  "errors": { "Title": ["Title is required."] },
  "summary": "Please check the marked fields.",
  "title": "Please check the marked fields.",
  "message": null,
  "redirect": null,
  "commands": [],
  "data": null,
  "step": null
}
```

Errors are shown under their fields. When it is accepted, `ok` is `true`, `message` is shown as a notification and the page
goes to `redirect`. The form then fires `wl:form-success`. Without scripts the same endpoint re-renders the template with the
errors, or redirects.

## Simple fields

No script needed for these. They are plain HTML with classes.

<!-- ex:fields -->
```html
<form class="wui-form">
  <div class="wui-field">
    <label class="wui-label" for="name">Name <span class="wui-required">*</span></label>
    <input class="wui-input" id="name" name="name" required>
    <p class="wui-help">As on the invoice.</p>
  </div>
  <div class="wui-field">
    <label class="wui-label" for="mail">E-mail</label>
    <input class="wui-input" id="mail" name="mail" type="email" value="anna@" aria-invalid="true" aria-describedby="mail-error">
    <p class="wui-error" id="mail-error">Write a whole e-mail address.</p>
  </div>
  <div class="wui-field">
    <label class="wui-label" for="kind">Kind</label>
    <select class="wui-input" id="kind" name="kind"><option>Invoice</option><option>Offer</option></select>
  </div>
  <div class="wui-field">
    <label class="wui-label" for="note">Note</label>
    <textarea class="wui-input" id="note" name="note"></textarea>
  </div>
  <label class="wui-check"><input class="wui-box" type="checkbox" name="terms"> I accept the terms</label>
  <label class="wui-check"><input class="wui-box wui-switch" type="checkbox" role="switch" name="news"> News by e-mail</label>
  <div class="wui-actions"><button class="wui-button" type="submit">Save</button></div>
</form>
```

Floating label, icon or unit inside the field, and text joined to the field:

<!-- ex:extras -->
```html
<div class="wui-float"><input class="wui-input" id="city" placeholder=" "><label for="city">City</label></div>
<div class="wui-adorn wui-icon-search"><input class="wui-input" type="search" aria-label="Search"></div>
<div class="wui-group"><span class="wui-affix">DKK</span><input class="wui-input wui-count" type="number" aria-label="Amount"></div>
```

A row of choices, stars and colours. All are radio buttons, so arrow keys work as usual.

<!-- ex:choices -->
```html
<fieldset class="wui-field">
  <legend class="wui-label">Send by</legend>
  <div class="wui-segment">
    <label><input type="radio" name="by" value="post" checked> Post</label>
    <label><input type="radio" name="by" value="van"> Van</label>
  </div>
</fieldset>
<fieldset class="wui-field">
  <legend class="wui-label">How was it?</legend>
  <div class="wui-rating">
    <label><input type="radio" name="stars" value="1" aria-label="1 of 3"></label>
    <label><input type="radio" name="stars" value="2" aria-label="2 of 3" checked></label>
    <label><input type="radio" name="stars" value="3" aria-label="3 of 3"></label>
  </div>
</fieldset>
<fieldset class="wui-field">
  <legend class="wui-label">Colour</legend>
  <div class="wui-swatches">
    <input class="wui-primary" type="radio" name="colour" value="primary" aria-label="Primary" checked>
    <input class="wui-success" type="radio" name="colour" value="success" aria-label="Success">
  </div>
</fieldset>
```

## Layout, valid and invalid

<!-- ex:validation -->
```html
<form class="wui-form wui-form-side wui-show-valid">
  <div class="wui-field">
    <label class="wui-label" for="m">E-mail</label>
    <input class="wui-input" id="m" name="m" type="email" required>
    <p class="wui-ok">Looks right.</p>
    <p class="wui-bad">Write an address such as anna@example.com.</p>
  </div>
</form>
```

| Class | Does |
|---|---|
| `wui-form-side` | Labels beside the fields where the form is at least 32rem wide; `--wui-label-col` sets their column |
| `wui-show-valid` (form or part), `wui-valid` (one field) | A valid field gets a green edge and its `wui-ok` message |
| `wui-bad` | A message the browser shows by itself after somebody left a wrong field. Not for WebLogic forms, which have their own `wui-error` |
| `wui-tips` | Messages float under their field and take no room |
| `wui-warning`, `wui-info` on a field, with `<p class="wui-note wui-warning">` | A state of your own |
| `wui-input-plain`, `wui-input-ghost`, `wui-float-up` | Read-only as plain text, no frame, a floating label that stays up |

Valid in the browser is not valid on the server: the server's `wui-error` and `aria-invalid` always win. While a `wui-ok` or
`wui-bad` text is shown, the script adds it to the field's `aria-describedby`, so a screen reader says it with the field; when it
is hidden it is taken out again. With `wui-tips` the message has an arrow to its field. For several columns use the
[grid](layout.md).

## Filters applied by the server

A search field and selects whose choice belongs in the address need nothing from the kit: CL.WebLogic's `data-wl-filter` on a
`method="get"` form (in a CL.WebLogic newer than 5.2.37-preview) loads the page again on submit and when a select changes. See
"Filters applied by the server" in CL.WebLogic's client guide. A `data-wui="pick"` around such a select works, and keeps the
focus; with `multiple`, each tick loads at once, so give several choices checkboxes and a button instead. For a list filtered in
the browser, without the server, see [`data-wui="filter"`](small-things.md).

```html
<form method="get" action="/devices" data-wl-filter>
  <input class="wui-input" type="search" name="q" aria-label="Search">
  <div class="wui-pick" data-wui="pick"><select name="room" aria-label="Room"><option value="">All rooms</option></select></div>
  <button class="wui-button" type="submit">Show</button>
</form>
```

## The kit's controls on WebLogic form fields

A form field gets a control of the kit by an attribute, set where the form is configured:

```csharp
public sealed class AccountSetup : IWebFormConfigurator<AccountForm>
{
    public void Configure(WebFormBuilder<AccountForm> form)
    {
        form.Field(x => x.Boxes).Attribute("data-wui", "counter");
        form.Field(x => x.Password).Attribute("data-wui", "password").Attribute("data-strength", "").Attribute("data-min", "10");
        form.Field(x => x.DoorCode).Attribute("data-wui", "keypad").Attribute("data-length", "4");
    }
}
```

Register it with `web.ConfigureForm<AccountForm, AccountSetup>()`. The field stays a real field, so WebLogic's checks, error
messages and binding work as before. The gallery's page "WebLogic forms" has all three.

| Control | Field | Note |
|---|---|---|
| `counter` | a number | Set the limits with `[Range]`. Also works with a prefix or suffix |
| `password` | `[DataType(DataType.Password)]` | `data-strength`, `data-rules` and `data-min` work. The meter is a hint; check the length on the server |
| `keypad` | a password or text field | Give `data-length`. **Not with a prefix or suffix** (`Affix`): the keys would stand in the field's row |

## Slider with its value: `range`

Draws the filled part of a slider and writes the value into `<output>`.

<!-- ex:range -->
```html
<div class="wui-field" data-wui="range">
  <label class="wui-label" for="off">Discount: <output>15</output>%</label>
  <input class="wui-range" id="off" name="off" type="range" min="0" max="50" value="15">
</div>
```

| Attribute | Does |
|---|---|
| `data-format="{} %"` | The value in your words; screen readers hear the same |
| `data-bubble` | The value over the thumb |
| `list="…"` with a `<datalist>` | Ticks under the track, with the options' labels |

Keyboard: the browser's slider keys. Without the script the slider works, and `<output>` keeps the text
the server wrote.

## From and to: `between`

Two sliders that cannot pass each other.

<!-- ex:between -->
```html
<fieldset class="wui-field">
  <legend class="wui-label">Price: <output>200</output> to <output>650</output></legend>
  <div class="wui-between" data-wui="between">
    <input type="range" name="from" min="0" max="1000" step="10" value="200" aria-label="From">
    <input type="range" name="to" min="0" max="1000" step="10" value="650" aria-label="To">
  </div>
</fieldset>
```

No `data-*`. The first `<output>` shows "from", the second "to". Keyboard: Tab between the two handles, arrows move them.
Without the script there are two ordinary sliders that can cross, so check the order on the server.

## Sliding choice: `slide`

Up to five options side by side, with a marker you tap or drag.

<!-- ex:slide -->
```html
<select data-wui="slide" name="size" aria-label="Size">
  <option value="s">Small</option>
  <option value="m" selected>Medium</option>
  <option value="l">Large</option>
</select>
```

| On `<option>` | Does |
|---|---|
| `data-icon="sun"` | An icon of the kit |
| `data-tone="warning"` | Colour of the marker when chosen (`primary`, `success`, `warning`, `danger`, `info`, …) |

Keyboard: arrows, Home and End choose. Without the script: the drop-down list.

## Select with search: `pick`

A list with a search field; with `multiple` it has ticks.

<!-- ex:pick -->
```html
<div class="wui-field">
  <label class="wui-label" for="town">Town</label>
  <select class="wui-input" id="town" name="town" data-wui="pick">
    <option value="">Choose a town</option>
    <option>Aalborg</option>
    <option>Odense</option>
    <option>Randers</option>
  </select>
</div>
```

Add `multiple` for several choices; `<optgroup>` and `disabled` work. An empty first option is the placeholder, and
can be chosen again unless the field is `required` or `multiple`.

Keyboard: Enter, Space or arrow up/down open the list, type to search, arrows move, Enter chooses, Escape closes. With
`multiple` the list stays open. The search looks in the options that are in the page. Without the script: the browser's list.

### Chips, new values and rich choices

<!-- ex:chips -->
```html
<select class="wui-input" name="labels" multiple aria-label="Labels" data-wui="pick" data-chips data-create data-max="5">
  <option value="gift" data-icon="star" data-note="Wrapped" selected>Gift</option>
  <hr>
  <option value="export">Export</option>
</select>
```

| Attribute | Does |
|---|---|
| `data-chips` | What is chosen stands in the field, each with a remove button; Backspace takes the last one |
| `data-create` | Typed text that no option has can be added. It is posted like any value |
| `data-max="5"` | No more than this many |
| `data-icon`, `data-note` on `<option>` | An icon and a second line |
| `<hr>` in the select | A line |

A new value is **only accepted if the server accepts it**: a WebLogic field with `WebOptions` refuses it, so use `data-create`
where any text is allowed, and check it there. `data-max` is a help in the browser, not a rule.

Search ignores accents (`data-exact` stops that). More settings: `data-separator=","` lets typed or pasted text bring several
values, `data-create-on-blur` keeps what was typed when the list closes, `data-search="false"` leaves the search field out.
In the chips the arrow keys move, Shift and Ctrl + A mark several, and Delete takes them away.

From code (`wui.use('#labels-field')`, the element with `data-wui`): `show`, `hide`, `toggle`, `update`, `focus`,
`getValues`, `add(value, label)`, `remove(value)`, `clear`. Events: `wui:show`, `wui:shown`, `wui:hide`, `wui:hidden`,
`wui:add` and `wui:remove` (`detail.value`, can be refused), `wui:select`, `wui:change` (`detail.value` is a list).

## Date: `calendar`

The kit's own month next to a real date field.

<!-- ex:calendar -->
```html
<div class="wui-field">
  <label class="wui-label" for="day">Deliver on</label>
  <input class="wui-input" type="date" id="day" name="day" min="2027-01-01" max="2027-12-31" data-wui="calendar">
</div>
```

`min`, `max`, `disabled` and `readonly` of the field are used. The value is `yyyy-mm-dd`.

Keyboard: F4, Space or Alt + arrow down in the field opens. Then arrows move by day and week, Home and End to the ends of the
week, Page Up and Page Down by month (with Shift by year), Enter chooses, Escape closes.

### Ranges, several days, several months, on the page

<!-- ex:dates -->
```html
<div class="wui-date-range" data-wui="calendar" data-months="2" data-actions>
  <div class="wui-field"><label class="wui-label" for="from">From</label><input class="wui-input" id="from" name="from" type="date"></div>
  <div class="wui-field"><label class="wui-label" for="to">To</label><input class="wui-input" id="to" name="to" type="date"></div>
</div>
<input class="wui-input" name="days" aria-label="Several days" data-wui="calendar" data-multiple data-off-days="0,6">
<input class="wui-input" name="visit" type="date" aria-label="Visit" data-wui="calendar" data-inline data-off="2027-01-13">
```

| Attribute | Does |
|---|---|
| Two date fields inside | A range: the first press is the first day, the second the last. Each field posts its own name |
| `data-multiple` (on a text field) | Several days, written and posted as `2027-01-05, 2027-01-07`; split it on the server |
| `data-inline` | The calendar is on the page, under the field |
| `data-months="2"` | Up to twelve months side by side; under 36rem always one |
| `data-range` (on one text field) | A range in one field, written and posted as `2027-01-02 – 2027-01-09` (an en dash); split it on the server |
| `data-locale="da-DK"` | Language and first weekday of this field |
| `data-display="#id"`, `data-format` | Shows what is chosen there as words (`full`, `long`, `medium`, `short`) |
| `data-wui-placement="top-start"` | Where it opens |
| `data-theme`, `data-scheme` | A look of its own for the panel |
| `data-own` | The kit's calendar also where the system's picker would come |
| `data-first="1"` | First weekday, 0 (Sunday) to 6; otherwise from the language |
| `data-off="2027-01-13,…"`, `data-off-days="0,6"` | Days that cannot be chosen (typed ones make the field invalid) |
| `data-actions` | Buttons Today and Clear |

The month and the year are chosen in two lists in the calendar's head. An end before the start and a day that is off make the
field invalid in the browser; **check both on the server too.**

On touch screens, and in browsers where the built-in calendar cannot be hidden (Firefox), the browser's own picker is used
for one date or a plain range; inline, several days and several months always use the kit's calendar.
Without the script: the browser's date field.

From code (`wui.use(element)`): `show`, `hide`, `toggle`, `update`, `getSelectedDates`, `setSelectedDates`. Events: `wui:show`
(can be refused), `wui:shown`, `wui:hide`, `wui:hidden` (a press elsewhere always closes) and `wui:change` (`detail.dates`).

## Number with − and +: `counter`

<!-- ex:counter -->
```html
<div class="wui-field">
  <label class="wui-label" for="guests">Guests</label>
  <input class="wui-input wui-count" id="guests" name="guests" type="number" min="0" max="12" value="2" data-wui="counter">
</div>
```

No `data-*`; the field's `min`, `max` and `step` are kept. Keyboard: arrow up and down in the field (the two buttons are not
tab stops). Without the script: a number field.

## Password: `password`

A button that shows the password, and optionally a strength bar.

<!-- ex:password -->
```html
<div class="wui-field">
  <label class="wui-label" for="pw">Password</label>
  <input class="wui-input" id="pw" name="pw" type="password" autocomplete="new-password" data-wui="password" data-strength>
</div>
```

| Attribute | Does |
|---|---|
| `data-strength` | Four bars and a word (easy to guess, could be stronger, good, strong) |

| `data-strength="bar"` | One bar instead of four |
| `data-min="12"` | A shorter password counts as easy to guess and says so |
| `data-rules` | A list of what is met: length, letters, number, sign |
| `data-words="a\|b\|c\|d"` | Your own words for the four levels |
| `data-target="#place"` | Puts the meter elsewhere |
| `data-thresholds="7,10.5,14.5"` | Moves the four levels |
| `data-input="#field"` | Only a meter, for a field that stays as it is |

Events: `wui:score` (set `detail.score`, 0 to 4, to judge it yourself) and `wui:strength` when the level changes
(`detail = { score, level, length }`). From code: `getStrength()`, `evaluate(password)`, and `scorer = (password) => 0…4`.

The bar is only a hint. Your server decides what it accepts. Keyboard: the eye button is the next tab stop. The password is
hidden again when the form is sent. Without the script: a password field.

## One-time code

A single real field drawn as boxes. It is only CSS, so pasting and the phone's code suggestion work.

<!-- ex:code -->
```html
<div class="wui-field">
  <label class="wui-label" for="otp">One-time code</label>
  <input class="wui-code" id="otp" name="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6">
</div>
```

Six boxes; add `wui-code-4` or `wui-code-8` for four or eight, and set `maxlength` to match.

### Boxes with groups and masking: `code`

Digits unless `data-chars` says `alphanumeric`, `letters` or `any`. A pasted `123-456` is cleaned before it is cut to length
(`wui:paste` comes first; change `detail.text` or refuse it). `data-joined` joins the boxes, `data-separator="/"` writes a
sign between groups, `inputmode` and `autocomplete="one-time-code"` are set if you leave them out, and there are at most 32
boxes. From code: `getValue`, `setValue`, `clear`, `focus`.

<!-- ex:codeboxes -->
```html
<input class="wui-code" name="otp" aria-label="One-time code" data-wui="code" data-groups="3" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}">
```

| Attribute | Does |
|---|---|
| `maxlength` | How many boxes |
| `data-groups="3"` or `"2,4"` | A dash between groups |
| `data-mask` | Shows dots |
| `data-chars="digits"`, `"letters"`, `"any"` | What may be typed (digits with `inputmode="numeric"`) |

It is still one field, so screen readers, pasting and the phone's suggestion work. A press on a box writes over it. When every
box is filled it fires `wui:complete` (`detail = { value }`).

## Code on a keypad: `keypad`

Large number keys under a password or text field, for a door or alarm code.

<!-- ex:keypad -->
```html
<input type="password" name="code" data-wui="keypad" data-length="4" aria-label="Door code">
```

| Attribute | Does |
|---|---|
| `data-length="4"` | A whole code: at the fourth digit the field fires `change`. Without it (and without `maxlength`) there is an OK key |
| `data-mix` | The keys change places each time |

Event: `wui:code` with `detail = { name, value }`. With `data-wui-send` ([live and state](live-and-state.md)) the code is sent at
once; the field is emptied after the answer. Keyboard: type in the field; the keys are ordinary buttons. Without the script:
the field.

## Uploads: `files`

A file field with a list of what was chosen, small previews, and a button to take each one out.

<!-- ex:files -->
```html
<div class="wui-field">
  <label class="wui-label" for="docs">Attachments</label>
  <input class="wui-input wui-file" id="docs" name="docs" type="file" multiple accept=".pdf,.png,.jpg" data-wui="files">
</div>
```

In a WebLogic form, a `[WebFile]` property gets this by itself:

```csharp
[WebFile(Extensions = ".pdf,.png,.jpg", MaxFiles = 3)]
public List<WebUploadedFile> Attachments { get; set; } = [];
```

The files are sent with the form, and the server checks them. Outside a WebLogic form, remember
`enctype="multipart/form-data"`. Without the script: a file field.

### Large files in parts

`[WebFile(InParts = true)]` sends each file before the form, in parts, with progress, pause, and it goes on by itself after a
lost connection. **This needs CL.WebLogic 5.2.35-preview or newer**; with an older version files are sent with the form.
An empty file is listed as refused. When the form is refused, each file that was ready is asked about, and one the server no
longer has is sent again. A file chosen a second time takes the place of the first.

Three files are sent at a time. WebLogic keeps at most 50 waiting uploads for one visitor (`PartUploadMaxWaitingPerVisitor`),
and limits their bytes together, so the field holds the rest back until earlier ones are sent with their form or taken out.
The first press on send says so when files are left; the next one sends the form without them, and they are uploaded
afterwards. A form that goes to another page after saving leaves them behind, so set `MaxFiles` to 50 or less there. A site
that lowers the number of files gets a wait of its own: the server says there is no room, and the file stands in line.

WebLogic writes these attributes on the field. You do not write them.

| Attribute | Does |
|---|---|
| `data-wl-upload` | Address where an upload starts; this turns parts on |
| `data-wl-max-bytes`, `data-wl-max-total`, `data-wl-max-files` | Limits checked before sending |
| `data-wl-max-width`, `data-wl-max-height` | Picture size limit |

A `[WebFile]` field made a [dropzone or a picture editor](editor.md#in-a-weblogic-form) sends in parts in the same way.

The browser asks WebLogic itself; you write no endpoint:

```
POST /_weblogic/forms/{form}/upload/{field}     { "name": "film.mp4", "size": 52428800 }
                                             -> { "ticket": "…", "partBytes": 2097152, "parts": 25 }
POST /_weblogic/forms/upload-parts/{index}      one part (multipart), header X-WebLogic-Upload: {ticket}
GET  /_weblogic/forms/upload-parts              which parts have arrived
POST /_weblogic/forms/upload-parts/cancel       forget the upload
```

(The sizes above are only an example.) The form then posts `{field}__parts` with the ticket. If the visitor presses the send
button while files are on their way, the form is sent when they have arrived.

## Booking: `booking`

A month where only days with free times can be chosen, and the day's free times as buttons.

<!-- ex:booking -->
```html
<div data-wui="booking" data-src="/slots" data-hold="/slots/hold">
  <div class="wui-field"><label class="wui-label" for="bday">Day</label><input class="wui-input" type="date" id="bday" name="day"></div>
  <div class="wui-field"><label class="wui-label" for="btime">Time</label><input class="wui-input" type="time" id="btime" name="time"></div>
</div>
```

| Attribute | Does |
|---|---|
| `data-src` | Where free days and times are asked for (this site only) |
| `data-hold` | A chosen time is posted there at once; a refusal means somebody was faster |
| `data-live="bookings"` | Loads again when the live value `bookings` changes |

The time field may also be a `<select>`.

```
GET /slots?month=2027-01        -> { "days": { "2027-01-04": 2, "2027-01-05": 5 } }
GET /slots?day=2027-01-04       -> { "times": ["09:00", "09:30"] }
POST /slots/hold                   { "day": "2027-01-04", "time": "09:00" }
                                -> 204, or 409 with { "title": "…", "detail": "…" }
```

```csharp
builder.MapApi("/slots", (r, _) =>
{
    if (r.GetQuery("day") is not null)
        return ValueTask.FromResult<WebResult>(WebResult.Json(new { times = new[] { "09:00", "09:30" } }));
    var month = r.GetQuery("month"); // yyyy-MM
    return ValueTask.FromResult<WebResult>(WebResult.Json(new { days = new Dictionary<string, int> { [$"{month}-28"] = 2 } }));
}).AllowAnonymous();

builder.MapApi("/slots/hold", async (r, ct) =>
{
    var hold = await r.ReadJsonAsync<Hold>(ct);
    return hold?.Time == "09:30" ? WebResult.Problem(409, "Taken", "That time has just been taken.") : WebResult.NoContent();
}, "POST").AllowAnonymous();

public sealed record Hold(string Day, string Time);
```

This example only shows the shapes. Your code must find the real free times, and must check again when the form is sent.
Without WebLogic's client on the page, the hold is a `GET /slots/hold?day=…&time=…` that must answer with JSON.

The gallery's page "WebLogic forms" has a booking with endpoints of its own (`gallery/Bookings.cs`): month, day, hold, and a
form post that checks the time again.

Events: `input` and `change` on the date and time fields. Keyboard: arrows move between days, Enter or Space chooses; arrows
move between the times, Enter or Space takes one. Without the script: the two fields.

## The guide: `guide`

Shows a form one question at a time, as a conversation. It is still the same form: same rules, errors and sending.

<!-- ex:guide -->
```html
<div data-wui="guide" data-remember="welcome">
  <template data-step="hello"><h2>Welcome aboard</h2><p>Three short questions.</p></template>
  <template data-for="FirstName"><h2>What should we call you?</h2></template>
  <template data-for="ShopName" data-check="/welcome/check"><h2>Hello <b data-answer="FirstName"></b>! And your shop?</h2></template>
  <template data-for="Sells"><h2>What do you sell?</h2></template>
  <template data-for="Cold" data-when="Sells=food"><h2>Does it have to be kept cold?</h2></template>
  <form method="post" action="/welcome">
    <div class="wui-field"><label class="wui-label" for="FirstName">First name</label><input class="wui-input" id="FirstName" name="FirstName" required></div>
    <div class="wui-field"><label class="wui-label" for="ShopName">Shop</label><input class="wui-input" id="ShopName" name="ShopName" required></div>
    <fieldset class="wui-field"><legend class="wui-label">You sell</legend>
      <label class="wui-check"><input class="wui-box" type="radio" name="Sells" value="food" required> Food</label>
      <label class="wui-check"><input class="wui-box" type="radio" name="Sells" value="furniture"> Furniture</label>
    </fieldset>
    <label class="wui-field wui-check"><input class="wui-box" type="checkbox" name="Cold"> Keep it cold</label>
    <div class="wui-actions"><button class="wui-button" type="submit">Send</button></div>
  </form>
</div>
```

With a WebLogic form, put `{form:welcome}` where the `<form>` is. The names in `data-for` are the property names.

The steps come in the order of the templates; a field without a `<template>` gets a step of its own after them. So `data-when`
can only look at an earlier question. The last step lists all answers, each with a "Change" button. The templates must be
direct children of the guide.

On the guide:

| Attribute | Does |
|---|---|
| `data-remember="welcome"` | Keeps the answers in this browser (14 days at most) until WebLogic's client has sent the form. Never passwords, files, hidden fields or one-time codes |
| `data-begin`, `data-send`, `data-last` | Words for the first button, the send button and the last heading |

On a `<template>`:

| Attribute | Does |
|---|---|
| `data-step="hello"` | A step without a field |
| `data-for="A B"` | The fields this step asks for |
| `data-when="Sells=food\|drink"` | Ask only when an earlier answer fits. Also `!=`, `>`, `<`, `>=`, `<=`, and `&` between rules |
| `data-check="/address"` | Ask the server while somebody types |
| `data-lookup="/address"` | Send the step's first field and fill other fields from the answer |
| `data-booking="/slots"` | A booking calendar for the step's date and time fields, with `data-hold` and `data-live` |

Inside a template, `<b data-answer="FirstName" data-else="friend"></b>` is replaced by the answer (or the `data-else` word).

A field in a step that is not asked is disabled, so it is **not sent**. Make such a property optional in C#.

Keyboard: Enter goes on (in a `<textarea>` or on a button it does what it always does). Clicking a radio button with a pointer
goes on by itself; choosing with the keyboard does not. When the server refuses the form, the guide goes to the first field
with an error. Without the script: an ordinary form; the templates are not shown.

### Check and lookup

`data-check` sends `GET /welcome/check?field=ShopName&value=…` and expects:

```json
{ "ok": false, "message": "That name is taken.", "suggestions": ["Lund & Co"] }
```

With `ok: false` the visitor cannot go on. `suggestions` (up to five) are shown as buttons. `data-lookup` sends
`GET /welcome/postcode?Postcode=8000` (the name of the step's first field) and expects:

```json
{ "values": { "City": "Aarhus" }, "message": "Found." }
```

A field the visitor has typed in is not overwritten. If the request fails, the visitor can go on, so check again when the form
is sent.

```csharp
builder.MapApi("/welcome/check", (r, _) =>
{
    var taken = string.Equals(r.GetQuery("value"), "Lund", StringComparison.OrdinalIgnoreCase);
    return ValueTask.FromResult<WebResult>(WebResult.Json(new
    {
        ok = !taken,
        message = taken ? "That name is taken." : "That name is free.",
        suggestions = taken ? new[] { "Lund & Co" } : []
    }));
}).AllowAnonymous();

builder.MapApi("/welcome/postcode", (r, _) => ValueTask.FromResult<WebResult>(r.GetQuery("Postcode") == "8000"
    ? WebResult.Json(new { values = new { City = "Aarhus" }, message = "Found." })
    : WebResult.Json(new { ok = false, message = "Unknown postcode." }))).AllowAnonymous();
```

### The guide as a window

Put `data-wui="guide"` on a `<dialog>` and it opens over the page, which goes out of focus behind it.

<!-- ex:window -->
```html
<button class="wui-button" type="button" commandfor="setup" command="show-modal">Set up your shop</button>
<dialog data-wui="guide" id="setup">
  <template data-for="shop"><h2>What is your shop called?</h2></template>
  <form method="dialog">
    <div class="wui-field"><label class="wui-label" for="shop">Shop</label><input class="wui-input" id="shop" name="shop" required></div>
    <div class="wui-actions"><button class="wui-button" type="submit">Done</button></div>
  </form>
</dialog>
```

| Attribute | Does |
|---|---|
| `open` (on the dialog) | The window comes by itself when the page loads |
| `data-once="setup"` | With `open`: only until it has been closed once in this browser |
| `data-must` | No close button, and Escape does not close it |
| `data-look="bare"` | The questions float without a box |

Escape and the close button close it; the answers stay while the page is open. After a WebLogic form has been accepted the
window closes by itself, with the return value `sent`.
