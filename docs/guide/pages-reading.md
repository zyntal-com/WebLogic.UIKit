# Pages that are read

Five example pages of a small shop: a journal, an article, questions and answers, a help centre and a list of releases. Take
the page you need and replace its words and pictures. Each is a template in `gallery/themes/gallery/templates`; its pictures
are the `reading-*.svg` files in the gallery's `assets`.

- [Journal](#journal) · [Article](#article) · [Questions and answers](#questions-and-answers) · [Help centre](#help-centre) · [What is new](#what-is-new)
- [Classes](#classes) · [Choosing without a script](#choosing-without-a-script) · [What your server answers](#what-your-server-answers)

## Journal

`articles.html`

| Part | Made of |
|---|---|
| Title and search | `wui-page-head`, `wui-kicker`, `wui-lede`, `wui-find` with `data-wui="filter"` |
| Categories and topics | `wui-chips` of radio buttons in a `wui-sift` |
| Featured story | `wui-card wui-top-story` |
| Stories | `wui-grid wui-stories` of `wui-card wui-story`, with `wui-cover`, `wui-cover-link` and `wui-byline` |
| Pages | `wui-sift-pager` around a `wui-pager` of radio buttons |
| Newsletter | a form with `wui-field-row` |

## Article

`article.html`

| Part | Made of |
|---|---|
| How far you have read | `wui-reading` (no bar where the browser cannot) |
| Lead picture, title, author | `wui-card wui-article-head`, `wui-crumbs`, `wui-byline`, `data-wui="copy"` |
| Contents that follow | `wui-beside`, `wui-aside`, `wui-card wui-toc` with `data-wui="spy"`; one `<section id>` for each entry |
| Facts | `wui-facts` |
| Text, quote, figures | `wui-prose wui-long`, `wui-pull`, `wui-figure`, `data-wui="compare"`, `wui-alert` |
| Author and related stories | `wui-author`, `wui-stories` |
| Comments | `wui-discussion` (a list inside an entry is its answers), `<details class="wui-reply">` |

## Questions and answers

`faq.html`

| Part | Made of |
|---|---|
| Title and search | `wui-card wui-banner`, `wui-find` |
| Groups | `wui-card wui-faq` with a `wui-accordion` of `<details>`; `data-filter-group` hides an empty group |
| Did this help? | `wui-card wui-helpful` |
| Contact | `wui-avatars`, `wui-facts`, a `wui-dialog` with a form |
| More reading | `wui-links` |

## Help centre

`help.html`

| Part | Made of |
|---|---|
| Banner with search | `wui-banner wui-banner-picture` |
| Subjects | `wui-grid wui-topics` of `wui-card wui-topic` with `wui-topic-icon`; a tone class colours one |
| Often asked, and today | `wui-links`, `wui-facts` with badges |
| Guides | `wui-stories` |
| Ways to reach somebody | `wui-card wui-way-in` |

The search shows what has every word, among the elements marked `data-find`.

## What is new

`changelog.html`

| Part | Made of |
|---|---|
| Banner with sign-up | `wui-banner`, `wui-field-row` |
| New, Better, Fixed | radio chips in a `wui-sift` |
| Releases | `<ol class="wui-releases">`: each `<li>` has a `wui-release-when` and a card with `wui-changes` |
| Plans and versions | `wui-soon` with `wui-progress`, `wui-toc` |

## Classes

All are CSS only.

| Class | What it does |
|---|---|
| `wui-kicker`, `wui-lede` | A small line over a title, and the paragraph under it |
| `wui-byline` | A `wui-avatar`, a name and a line under it |
| `wui-cover`, `wui-cover-link` | A picture across a card, and the link that makes the whole card a link |
| `wui-story`, `wui-stories`, `wui-top-story`, `wui-article-head` | A card with a picture, a grid of them, a wide one, the head of an article |
| `wui-banner`, `wui-banner-picture`, `wui-banner-more` | A centred title area, with a picture over it, with links under it |
| `wui-find` | Holds a search field and its count; the count shows once something is typed |
| `wui-beside`, `wui-aside`, `wui-beside-narrow` | Content and a column that stays in view; one column on narrow screens |
| `wui-facts`, `wui-links` | Names with values, and rows of links, inside a card |
| `wui-long`, `wui-pull` | With `wui-prose`: an article in the middle of its card, and a large quote |
| `wui-middle` | Centres a `wui-row` |

## Choosing without a script

Put `wui-sift` around the choices and what they choose from.

```html
<div class="wui-sift">
  <div class="wui-row wui-chips" role="radiogroup" aria-label="Show">
    <label class="wui-chip"><input type="radio" name="show" class="wui-sift-any" checked>Everything</label>
    <label class="wui-chip"><input type="radio" name="show" class="wui-sift-1">News</label>
  </div>
  <article class="wui-card" data-sift="1" data-page="1">…</article>
  <p class="wui-sift-none">Nothing here yet.</p>
</div>
```

`wui-sift-1` to `wui-sift-12` show what has that number in `data-sift` (several numbers with spaces between). With
`wui-sift-any` chosen and no search text, `wui-sift-page-1` to `-6` show what has that `data-page`; a `wui-sift-pager` is hidden
while something else is chosen. It uses the CSS `:has()`; without it everything is shown.

This suits a page that already holds all its entries. A long journal is filtered and paged by your server: use links.

## What your server answers

The pages show all their words without a server. These addresses receive what people send:

| Address | Sent by |
|---|---|
| `POST /articles/subscribe` | `email` |
| `POST /changelog/subscribe` | `email` |
| `POST /article/comment` | `text`, and `to` for an answer |
| `POST /help/message` | `email` and `text` from "Write to us"; `text` from "Not quite" |
| `POST /article/like`, `/article/save` | JSON such as `{ "post-c1": true }` |
| `POST /help/feedback` | JSON such as `{ "faq-helpful": "yes" }` |

The forms have `{csrf}`. Check and limit everything on the server.

**Without the script** the searches and "Useful" or "Save" do nothing, and nothing follows in the contents. The forms,
the choosing, the questions, the replies and "Did this help?" work.
