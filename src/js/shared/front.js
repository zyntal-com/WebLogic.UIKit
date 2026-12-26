/**
 * What the front of a switch and a cabinet have in common: the list in the page stays the source, and a picture of it is drawn
 * beside it. Every <li> is one thing to choose, with the mouse, the arrow keys or data-chosen="its key" on the list. A line below
 * tells about the chosen one. Values come from the attributes of the <li>, or live as NAME.KEY.what (NAME is data-live or data-name).
 */
import { h, id } from './dom.js';
import * as live from './live.js';
import { report } from './report.js';
import { t } from './text.js';
import { wrap } from './wrap.js';

/** state -> tone and icon; its words come from the two that use it. */
export const STATES = { up: ['success', 'check'], warning: ['warning', 'warning'], error: ['danger', 'warning'], down: ['neutral', 'minus'], off: ['neutral', 'power'], unknown: ['neutral', 'info'] };
const SAME = { true: 'up', on: 'up', 1: 'up', false: 'down', 0: 'down', '': 'unknown' };
export const stateOf = (li) => {
  const said = (li.dataset.state ?? 'up').toLowerCase();
  const state = SAME[said] ?? said;
  return Object.hasOwn(STATES, state) ? state : 'unknown';
};
export const nameOfItem = (li) => li.dataset.name ?? li.textContent.trim().replace(/\s+/g, ' ');
/** A number from an attribute, or null. */
export const number = (text) => (text === undefined || text.trim() === '' || !Number.isFinite(Number(text)) ? null : Number(text));

/** A state as a small mark and a word; the mark has its own shape for each state. */
export const badge = (state, word) => h('span', { class: `wui-badge wui-${STATES[state][0]}` }, h('i', { class: `wui-icon-${STATES[state][1]}`, 'aria-hidden': 'true' }), word);
/** One fact in the line below. */
export const fact = (name, ...value) => h('span', { class: 'wui-front-fact' }, h('small', {}, name), h('strong', {}, value.map((one) => (typeof one === 'string' ? h('bdi', {}, one) : one))));

/**
 * keyOf(li, index); build(items, panel) makes item.node (a button) for each and puts them in; draw(item) shows one;
 * label(item) is its name for screen readers; about(item) are the nodes of the line below; sum(items) those of the last line.
 */
export function front(element, { className, values, hint, keyOf, build, draw, label, about, sum }) {
  const made = wrap(element, 'ol, ul', `wui-front ${className}`);
  if (!made) return undefined;
  const { box, control: list } = made;
  const wasHidden = list.hidden;
  list.hidden = true;
  const foot = h('div', { class: 'wui-front-sum', id: id('front') });
  const panel = h('div', { class: 'wui-front-panel', role: 'listbox', 'aria-describedby': foot.id });
  const line = h('div', { class: 'wui-front-about' });
  const notice = h('span', { class: 'wui-sr', role: 'status' });
  box.append(panel, line, foot, notice);
  let items = [];
  let stops = [];
  let chosen = null; // its key
  let summed = '';
  const told = new Map(); // key -> when its error was last announced

  const find = (key) => items.find((item) => item.key === key);
  const tell = () => {
    const item = find(chosen);
    line.replaceChildren(...(item ? about(item) : [h('span', { class: 'wui-muted' }, hint)]));
  };
  const total = () => {
    const parts = sum(items);
    const text = parts.map((part) => `${part.className}${part.textContent}`).join('|');
    if (text !== summed) foot.replaceChildren(...parts);
    summed = text;
  };
  const paint = (item) => {
    const before = item.state;
    item.state = stateOf(item.li);
    item.name = nameOfItem(item.li);
    if (item.node.dataset.state !== item.state) item.node.dataset.state = item.state;
    draw(item);
    const text = label(item);
    if (text !== item.label) {
      item.label = text;
      item.node.setAttribute('aria-label', text);
      item.node.title = text;
    }
    // A fault is said once; one that comes and goes is not said all the time.
    if (item.state === 'error' && before && before !== 'error' && !(Date.now() - told.get(item.key) < 60000)) {
      told.set(item.key, Date.now());
      notice.textContent = text;
    }
  };
  const mark = () => {
    const stop = find(chosen) || items.find((item) => item.node === document.activeElement) || items[0];
    for (const item of items) {
      item.node.setAttribute('aria-selected', String(item.key === chosen));
      item.node.tabIndex = item === stop ? 0 : -1;
    }
    tell();
  };
  const choose = (item) => {
    const key = item ? item.key : null;
    if (key === chosen) return;
    chosen = key;
    if (key === null) delete list.dataset.chosen;
    else list.dataset.chosen = key;
    mark();
    report(list, 'choose', key ?? '', item ? { label: item.name, state: item.state, item: item.li } : {});
  };

  const follow = (li, key) => {
    const name = list.dataset.live || list.dataset.name;
    if (!name) return;
    for (const what of values) {
      const take = (value) => { li.dataset[what] = value === null ? '' : String(value); };
      const known = live.get(`${name}.${key}.${what}`);
      if (known !== undefined) take(known);
      stops.push(live.on(`${name}.${key}.${what}`, take));
    }
  };
  const all = () => {
    const focus = items.find((item) => item.node === document.activeElement)?.key;
    stops.forEach((stop) => stop());
    stops = [];
    items = [...list.children].filter((one) => one.localName === 'li').map((li, i) => ({ li, key: String(keyOf(li, i)), row: 0 }));
    for (const { li, key } of items) follow(li, key);
    panel.setAttribute('aria-label', list.getAttribute('aria-label') || list.dataset.name || t('choose'));
    items = build(items, panel) || items;
    items.forEach(paint);
    chosen = list.dataset.chosen ?? null;
    mark();
    total();
    if (focus !== undefined) (find(focus) || items[0])?.node.focus({ preventScroll: true });
  };

  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  const itemOf = (target) => items.find((item) => item.node === target.closest?.('[role="option"]'));
  on(panel, 'click', ({ target }) => {
    const item = itemOf(target);
    if (!item) return;
    item.node.focus({ preventScroll: true });
    choose(item.key === chosen ? null : item); // once more lets go
  });
  on(panel, 'keydown', (event) => {
    const item = itemOf(event.target);
    if (!item || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === 'Escape' && chosen !== null) {
      event.stopPropagation();
      return choose(null);
    }
    const to = next(event, item, items);
    if (to === undefined) return;
    event.preventDefault();
    if (!to) return;
    to.node.focus();
    choose(to);
  });
  on(element, 'wui:refresh', all);
  const observer = new MutationObserver((changes) => {
    const touched = new Set();
    for (const { target, attributeName } of changes) {
      if (target === list) {
        if (attributeName !== 'data-chosen') return all();
        continue;
      }
      const item = items.find(({ li }) => li.contains(target));
      if (['data-at', 'data-size', 'data-kind', 'data-port', 'data-key'].includes(attributeName)) return all();
      if (item) touched.add(item);
    }
    touched.forEach(paint);
    if ((list.dataset.chosen ?? null) !== chosen) {
      chosen = list.dataset.chosen ?? null;
      mark();
    } else if ([...touched].some((item) => item.key === chosen)) tell();
    if (touched.size) total();
  });
  observer.observe(list, { subtree: true, childList: true, characterData: true, attributes: true });
  all();
  return () => {
    stop.abort();
    observer.disconnect();
    stops.forEach((end) => end());
    for (const part of [panel, line, foot, notice]) part.remove();
    list.hidden = wasHidden;
    made.unwrap();
  };
}

/** Where a key leads: undefined for other keys, null at the edge. Left and right follow the row, also into the next line; up and down go by sight. */
function next({ key, currentTarget }, item, items) {
  if (key === 'Home') return items[0];
  if (key === 'End') return items.at(-1);
  const middle = ({ node }) => { const r = node.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const [x, y] = middle(item);
  const own = item.node.getBoundingClientRect();
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const by = (key === 'ArrowRight') === (getComputedStyle(currentTarget).direction !== 'rtl') ? 1 : -1;
    const row = items.filter((one) => one.row === item.row);
    const side = items[items.indexOf(item) + by];
    // The next one may belong to another row and still stand beside it, such as two slots on a phone.
    return side && side.row !== item.row && Math.abs(middle(side)[1] - y) < 6 ? side : row[row.indexOf(item) + by] || null;
  }
  if (key !== 'ArrowUp' && key !== 'ArrowDown') return undefined;
  let best = null;
  let least = Infinity;
  for (const one of items) {
    const [cx, cy] = middle(one);
    const down = (cy - y) * (key === 'ArrowDown' ? 1 : -1);
    if (down <= 6) continue;
    // How far down, and how far beside it if nothing of it is below; the middle decides between equals.
    const { left, right } = one.node.getBoundingClientRect();
    const far = down + Math.max(0, left - own.right, own.left - right) + Math.abs(cx - x) / 100;
    if (far < least) [best, least] = [one, far];
  }
  return best;
}
