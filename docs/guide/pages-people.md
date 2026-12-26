# Pages about people

Eight example pages of a made-up shop, Harbour: a profile, the team, signing in, a new account, a forgotten password,
messages, contact and notifications. They are ordinary templates in `gallery/themes/gallery/templates`, with pictures drawn as
SVG in `gallery/themes/gallery/assets` (`people-*.svg`). Point at a block in the gallery and press **Copy code**.

The pages read without the script. Their forms are plain `<form method="post">` with `{csrf}`. The gallery only redirects;
a real site checks every field, knows who is signed in and does the work.

## What each page is made of

| Page | Template | Made of | Posts to |
|---|---|---|---|
| Profile | `profile.html` | `wui-masthead` with `wui-counts`, tabs, `wui-details`, `wui-timeline`, a `wui-table-stack`, `wui-shots`, `wui-members` | `/profile/follow` |
| Team | `team.html` | `wui-intro`, `wui-spotlight`, `wui-people` with `wui-person` cards, `wui-stat`, `wui-members` | |
| Sign in | `sign-in.html` | `wui-gate`, `data-wui="password"`, `wui-divider` | `/sign-in`, `/sign-in/link` |
| Create account | `register.html` | `wui-gate`, `wui-perks`, `wui-pair`, `data-strength` | `/register` |
| Forgotten password | `forgot.html` | `wui-slim`, `wui-emblem`, `wui-code` | `/forgot`, `/forgot/reset` |
| Messages | `messages.html` | `wui-inbox`: tabs as the list, `data-wui="filter"`, `wui-thread`, a dialog | `/messages/send`, `/messages/reply` |
| Contact | `contact.html` | `wui-reach`, a form with `wui-checks`, `wui-hours`, `wui-place` | `/contact` |
| Notifications | `notifications.html` | `wui-sift`, `wui-notices`, `wui-setting`, `wui-alert` | `/notifications/read`, `/notifications/settings` |

## The classes

All are CSS only and take their colours from the theme.

| Class | What it does |
|---|---|
| `wui-intro`, `wui-eyebrow`, `wui-lead` | The words at the top of a page |
| `wui-meta` | Small facts in a row, each a `<span class="wui-icon-…">` |
| `wui-emblem` | An `<i class="wui-icon-…">` in a round mark; `wui-small` for rows |
| `wui-masthead`, `-picture`, `-head`, `-avatar`, `-name`, `-actions` | A card with a wide picture and a person over its edge |
| `wui-counts` | A `<dl>` of numbers in a row; two by two when narrow |
| `wui-details` | A `<dl>` of names and values; each pair in a `<div>` |
| `wui-shots` | Figures with pictures of one size |
| `wui-members`, `wui-member` | Rows with a picture, two lines and a button |
| `wui-people`, `wui-person`, `wui-person-picture`, `wui-person-role`, `wui-person-open` | Cards of people, and one for a free place |
| `wui-spotlight` | A large picture beside words |
| `wui-gate`, `-art`, `-form`, `-foot` | A picture beside a form; on a phone the picture is a band |
| `wui-pair`, `wui-checks`, `wui-perks`, `wui-center`, `wui-slim` | Small helpers for forms |
| `wui-inbox`, `-side`, `-search`, `-read` | A list beside the one being read; under each other when narrow |
| `wui-mail`, `-text`, `-top`, `-subject`, `-preview`, `-time` | A row of the list; `data-unread` marks it |
| `wui-thread`, `wui-messages`, `wui-message`, `wui-mine`, `wui-bubble`, `wui-answer` | A conversation and its answer field |
| `wui-reach`, `wui-hours`, `wui-place` | Ways to get in touch, opening hours, a map card |
| `wui-notices`, `wui-notice-day`, `wui-notice`, `wui-notice-time` | Notifications by day; `data-unread` marks one |
| `wui-sift` | Radios with `data-show` choose which `data-kind` rows are seen |

`wui-sift` knows the values `all`, `unread`, `order`, `message` and `stock`. It needs no script, but a browser with `:has()`.

## Messages without the script

The list is tab links (see [tabs](navigation-and-layout.md#tabs)). With the script one conversation is shown at a time;
without it all of them stand under each other and the links jump. The search field does nothing then.
