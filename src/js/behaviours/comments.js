/**
 * data-wui="comments": a thread of comments under anything, with replies, reactions, mentions and unread marks.
 *
 *   <section data-wui="comments" data-src="/comments/news-42" data-live="news.42" aria-label="Comments">
 *     <p>Comments need JavaScript.</p>
 *   </section>
 *
 * data-src answers { me, may: { comment }, people: [{ id, name }], comments: [{ id, by, text, at, replyTo, mine, unread,
 * reactions }] } and takes new ones as POST; data-src/{id} changes, data-src/{id}/delete removes, data-src/{id}/react and
 * data-src/read are the rest. data-people="/names" is asked with ?q= instead of the list in `people`.
 * data-live: JSON { comment } adds or changes one, { removed: id } takes one away, anything else reads the thread again.
 * Code can do the same: element.dispatchEvent(new CustomEvent('wui:talk', { detail })).
 * Events: "wui:comment" { comment } after you wrote or changed one, "wui:read" { ids }.
 */
import { h } from '../shared/dom.js';
import * as live from '../shared/live.js';
import { t } from '../shared/text.js';
import { thread } from '../shared/thread.js';
import { classes } from '../shared/wrap.js';

export function start(element) {
  const { src, people, live: name } = element.dataset;
  if (!src) return;
  const stop = new AbortController();
  const before = [...element.childNodes];
  const undo = classes(element, 'wui-comments');
  const count = h('span', { class: 'wui-talk-count' });
  const host = h('div', {});
  element.replaceChildren(h('h3', { class: 'wui-talk-title' }, t('talkComments'), count), host);
  const tell = (type, detail) => element.dispatchEvent(new CustomEvent(`wui:${type}`, { bubbles: true, detail }));
  const talk = thread(host, {
    src,
    people,
    signal: stop.signal,
    changed: ({ total }) => { count.textContent = total ? String(total) : ''; },
    posted: (comment) => tell('comment', { comment }),
    read: (ids) => tell('read', { ids })
  });
  element.addEventListener('wui:talk', ({ detail }) => talk.receive(detail), { signal: stop.signal });
  const quiet = name ? live.each(name, (value) => talk.receive(parsed(value))) : () => {};
  return () => {
    stop.abort();
    quiet();
    talk.stop();
    element.replaceChildren(...before);
    undo();
  };
}

/** A live value is text, a number or true/false; news with content comes as JSON in text. */
export function parsed(value) {
  try {
    const data = typeof value === 'string' ? JSON.parse(value) : value;
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}
