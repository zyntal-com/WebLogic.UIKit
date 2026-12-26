/**
 * data-wui="feed" on a list: what happened, newest first. Each live value of data-live="events" becomes a line; so does a
 * "wui:feed" event on the list with detail { text, tone, icon, at }. A live text may begin with its tone: "danger: Water in the kitchen".
 * data-keep="20" lines stay. data-from="press key turn stop" also writes down what is done with elements on this page.
 */
import { h } from '../shared/dom.js';
import { ago } from '../shared/ago.js';
import * as live from '../shared/live.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';

const TONES = ['success', 'info', 'warning', 'danger', 'neutral', 'primary'];

export function start(list) {
  const undo = classes(list, 'wui-timeline', 'wui-feed');
  const keep = Number(list.dataset.keep || 20);
  const clocks = new Map();
  list.dataset.empty ??= t('nothingYet');
  if (!list.hasAttribute('role')) list.setAttribute('role', 'log');
  const add = ({ text, tone, icon, at = Date.now() }) => {
    const [, first, rest] = /^(\w+):\s*(.+)$/s.exec(String(text)) || [];
    const known = !tone && TONES.includes(first);
    const time = h('time', { 'aria-live': 'off' }); // it changes by itself; only new lines are news
    const row = h('li', { class: `wui-${known ? first : TONES.includes(tone) ? tone : 'neutral'}` }, h('span', { class: icon && /^[a-z]+$/.test(icon) ? `wui-icon-${icon}` : null }, known ? rest : String(text)), time);
    list.prepend(row);
    const clock = ago(time);
    clock.set(new Date(at).toISOString());
    clocks.set(row, clock);
    while (list.children.length > keep) {
      clocks.get(list.lastElementChild)?.stop();
      clocks.delete(list.lastElementChild);
      list.lastElementChild.remove();
    }
  };
  const stop = new AbortController();
  list.addEventListener('wui:feed', ({ detail }) => add(detail), { signal: stop.signal });
  for (const type of (list.dataset.from || '').split(' ').filter(Boolean)) document.addEventListener(`wui:${type}`, ({ detail }) => add({ text: `${detail.name ?? ''} ${detail.what ?? detail.value ?? ''}`.trim(), tone: 'info' }), { signal: stop.signal });
  const off = list.dataset.live ? live.on(list.dataset.live, (value) => add({ text: value })) : () => {};
  return () => {
    stop.abort();
    off();
    clocks.forEach((clock) => clock.stop());
    undo();
  };
}
