# Full-screen pages

Signing in, errors and other states, without the app's menu. The gallery lists them at `/screens`; the demo has the same
list under **Full screen**. Point at a page and press **Copy code**.

They are plain templates: the error pages in `gallery/themes/gallery/errors`, the rest in
`gallery/themes/gallery/templates/screen-*.html`, the drawings in `gallery/themes/gallery/assets/screen-*.svg` (our own).
The classes are in the kit's stylesheet; the pictures and templates are yours to copy and change.

## The frames

| Markup | Looks like |
|---|---|
| `<main class="wui-full wui-full-center">` | Nothing but the words and the form |
| `wui-full-split` with `wui-full-art` and `wui-full-side` | A picture or slideshow on the left, the form on the right |
| `wui-full-split wui-full-mirror` | The other way round |
| `wui-full-cover` with `<img class="wui-full-bg">` and a `wui-full-panel wui-card` | A card over a full picture |
| `wui-full-cover` with `wui-full-lights` and three `<i>` | A card over slow lights; still for those who ask for less motion |

Inside: `wui-full-panel`, `wui-full-brand`, `wui-full-picture` (a drawing), `wui-full-code` ("Error 404"),
`wui-full-actions`, `wui-full-foot`, `wui-full-steps`, `wui-full-list`. A drawing in a split page goes in
`wui-full-art wui-full-contain`, which shows it whole. On a narrow screen the picture becomes a band above the form. A slideshow has buttons: write its
`wui-full-art` after `wui-full-side` in the page, and it still shows first while the keyboard reaches the form first.

## What the script does

`data-wui="full"` on the page:

| Attribute | Does |
|---|---|
| `data-screen-back` | A "Go back" button, shown when there is somewhere to go |
| `data-screen-reload` | Loads the page again |
| `data-when-ready` | A link that waits until the page's countdown has ended |
| `data-offline`, `data-online` | The second takes the first one's place when the connection returns |

With no attribute it also sends a form only once (the button spins) and, after a refusal, focuses the field to write again.

`data-wui="idle"` warns before signing out somebody who has walked away:

```html
<div data-wui="idle" data-after="1500" data-warn="60" data-every="300">
  <dialog class="wui-dialog" data-idle-dialog aria-labelledby="idle-title">
    <div class="wui-dialog-head"><h2 id="idle-title">Are you still there?</h2></div>
    <div class="wui-dialog-body"><p class="wui-full-clock"><strong data-idle-left>60</strong> <span>seconds left</span></p></div>
    <div class="wui-dialog-foot">
      <button class="wui-button wui-line" type="button" data-idle-go>Sign out now</button>
      <button class="wui-button" type="button" data-idle-stay autofocus>Stay signed in</button>
    </div>
  </dialog>
  <form method="post" action="/sign-out" data-idle-leave hidden>{csrf}</form>
  <form method="post" action="/keep-alive" data-idle-keep hidden>{csrf}</form>
</div>
```

The warning is not the protection. The server ends a session after `security.session.idleTimeoutMinutes` (60 by default)
whatever the page does, so keep `data-after` plus `data-warn` shorter than that. While the person is active the second
form is posted now and then, so reading a long page does not end the session. Both routes are yours: one calls
`request.Auth.SignOutAsync()`, the other only answers `204`. Tabs of one site tell each other about activity.

**Events:** `wui:idle` when the window opens, `wui:idle-out` before signing out (`preventDefault()` keeps the page).
A `data-idle-try` button inside the element opens the window at once, to show what it looks like.

## In a WebLogic site: the error pages

WebLogic renders `errors/{status}.html` from the theme, else `errors/error.html`, for a response with a status of 400 or
more that has no body of its own (an unknown address, an exception, a refused request). Nothing needs to be configured.

1. Copy `errors/` and the `screen-*.svg` pictures you use into your theme.
2. Add a layout without a menu, `layouts/screen.html`:

```html
<!doctype html>
<html lang="en" data-wui-theme="plainsong" data-wui-scheme="auto">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{model:page_title}</title>
{ui_kit}
{weblogic_scripts}
</head>
<body class="wui">{renderbody}</body>
</html>
```

The model of an error page is `status_code`, `reason`, `trace_id`, `page_title` and, in Development only, `error_message`.
The templates here show `trace_id` as the number to quote. API and JSON callers get ProblemDetails instead, and a template
that fails is replaced by WebLogic's built-in page.

| Status | Worth knowing |
|---|---|
| 401 | A page that needs a signed-in person redirects to the sign-in page instead; this is seen when credentials that were sent are not valid |
| 403 | Also what a form posted without a valid CSRF token gets |
| 429 | WebLogic sends `Retry-After`. From CL.WebLogic 5.2.38 the template gets the seconds as `{model:wait}`; with an older version the page shows no countdown and says to wait a few minutes |
| 503 | `{model:back_at}` and `{model:done}` are only the gallery's too. WebLogic has no maintenance switch: answer `WebResult.Status(503)` from your own routes, or render the page with your own model |
| 502, 504 | These usually come from a proxy in front of the site, which cannot render a template: give it a saved copy of the page |
| Suspended | `errors/suspended.html` (model `reason`, `until`, `indefinite`) is shown by `WebResult.AccountSuspended(result.Suspension)` |

## In a WebLogic site: signing in

Map a page for the form and name it in `config.weblogic.json`. Pages that need a person redirect there with a
`returnUrl` (and `reauth=1` when a recent sign-in is asked for).

```json
{ "security": { "loginPath": "/sign-in" } }
```

`WithLoginPath(path)` gives one area its own, and `WithAccessDeniedPath(path)` a page for signed-in people without access
(instead of the 403 page). A template here has `<form method="post" action="/screen/sign-in">`: change the address, and
carry the return address along:

```html
<input type="hidden" name="returnUrl" value="{model:ReturnUrl}">
```

Give the model the value on the GET (from the query) and again when a refused form is shown anew (from the posted form):
a POST to `/sign-in` has no query of its own, so `{query:returnUrl}` would be lost after one wrong password. Redirect to it
only through `WebRequestAuth.GetSafeReturnUrl`, which lets through paths of this site and nothing else.

```csharp
// SignInForm is yours: Email, Password, Remember, ReturnUrl. The page itself (GET) is mapped with AllowAnonymous too.
b.MapPage("/sign-in", async (request, ct) =>
{
    var sent = await request.Forms.BindAsync<SignInForm>(ct);
    if (!sent.IsValid) return WebResult.Page("templates/sign-in", new { sent.Model.Email, sent.Model.ReturnUrl }, statusCode: 422);
    var result = await request.Auth.PasswordSignInAsync(sent.Model.Email!, sent.Model.Password!, persistent: sent.Model.Remember, ct);
    return result.Status switch
    {
        WebSignInStatus.Succeeded => WebResult.Redirect(WebRequestAuth.GetSafeReturnUrl(sent.Model.ReturnUrl)),
        WebSignInStatus.RequiresTwoFactor => WebResult.Redirect("/two-step"),
        WebSignInStatus.LockedOut or WebSignInStatus.Throttled => WebResult.Redirect("/locked"),
        _ => WebResult.Page("templates/sign-in",
            new { sent.Model.Email, sent.Model.ReturnUrl, Error = "The e-mail or the password is not right." }, statusCode: 422)
    };
}, "POST").AllowAnonymous().WithRateLimit("login");
```

The other statuses (`RequiresPasswordChange`, `Suspended`, `NotAllowed`) are described in WebLogic's authentication guide.
Say the same thing whether or not an account exists:

- **Sign-in:** one message for an unknown address and a wrong password. A locked account answers `LockedOut` whatever the
  password, so the page behind it says only that signing in is closed for a while; `result.RetryAfter` is the countdown.
- **Register:** `RegisterAsync` fails with `weblogic.auth.duplicate_user` when the address is taken. Do not show that text;
  answer "check your e-mail" as for a new account, and mail the owner of the address instead.
- **Forgotten password:** `RequestPasswordResetAsync` is silent for an unknown address. Always show the same page, and give
  the route a rate limit (`.WithRateLimit("login")`) so nobody can fill a mailbox.

A new password from a reset link: carry the link's token in a hidden field, call `ResetPasswordAsync(token, password)`, and
put the account's address in the hidden `username` field so a password manager saves the right entry.

`data-wui="full"` also keeps a form from being sent twice, and after a refused form puts the cursor in the field to write
again.

The gallery has no accounts: `gallery/Screens.cs` binds the same kind of forms and makes the answers up. Its forms have
`AntiBot = false`, because the HTML is written by hand and so has none of the fields `{form:…}` adds.

## The other states

- **Lock screen, welcome, waiting for approval, signed out, session expired:** pages of your own routes; redirect to them.
- **Offline:** shown by a service worker of your own that keeps a copy of the page; the kit has none.
- **Browser too old:** your server decides. A very old browser shows the page without the kit's styles, still readable.
- **No JavaScript:** a `<noscript>` link in your layout can lead to it.
