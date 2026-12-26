/**
 * data-wui="addresses" on a list of the addresses that are known: the whole network as small cells, up to 256.
 *   <ul data-wui="addresses" data-net="192.168.10.0/24" data-live="net" aria-label="Shop network">
 *     <li>192.168.10.1 Router</li>
 *     <li data-state="reserved">192.168.10.200-219 Phones</li>
 *   </ul>
 * data-state: used (as when there is none), reserved, offline, conflict; every other address is free. Live values are named by address:
 * wui.live.set('net.192.168.10.23', 'offline'), or 'used:Till 2' with a name. The legend counts and filters. Choosing a cell sets
 * data-value and sends "wui:address" { what, state, title }; data-fills="field" writes a free one into the field with that id.
 */
import { change, h } from '../shared/dom.js';
import * as live from '../shared/live.js';
import { filters, tableTool } from '../shared/overview.js';
import { report } from '../shared/report.js';
import { t } from '../shared/text.js';
import { wrap } from '../shared/wrap.js';

const STATES = { used: ['success', 'ipUsed'], free: ['neutral', 'ipFree'], reserved: ['info', 'ipReserved'], offline: ['warning', 'sOffline'], conflict: ['danger', 'ipConflict'] };
const OTHER = { true: 'used', on: 'used', online: 'used', 1: 'used', false: 'offline', off: 'offline', 0: 'offline', null: 'free', '': 'free' };
const stateOf = (text) => (Object.hasOwn(STATES, text) ? text : Object.hasOwn(OTHER, text) ? OTHER[text] : 'used');
const number = (address) => {
  const parts = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(address)?.slice(1).map(Number);
  return parts?.every((part) => part < 256) ? parts.reduce((sum, part) => sum * 256 + part, 0) : NaN;
};
const words = (value) => [24, 16, 8, 0].map((by) => Math.floor(value / 2 ** by) % 256).join('.');

export function start(element) {
  const made = wrap(element, 'ul, ol', 'wui-addresses');
  if (!made) return;
  const { box, control: list } = made;
  const known = [...list.children].map((item) => {
    const [, from, to, name = ''] = /^\s*(\d+\.\d+\.\d+\.\d+)(?:\s*[-–]\s*(?:\d+\.\d+\.\d+\.)?(\d+))?\s*(.*)$/s.exec(item.textContent) || [];
    return { from: number(from), last: to, name: name.trim().replace(/\s+/g, ' '), state: stateOf(item.dataset.state ?? 'used') };
  }).filter((one) => !Number.isNaN(one.from));
  const [net, bits = '24'] = (element.dataset.net || words(known[0]?.from ?? 0)).split('/');
  const size = 2 ** (32 - Math.min(32, Math.max(24, Number(bits) || 24))); // at most 256 are shown
  const first = Math.floor((number(net) || 0) / size) * size;
  const all = Array.from({ length: size }, () => ({ state: 'free', name: '' }));
  if (size > 2) {
    all[0] = { state: 'reserved', name: t('ipNet') };
    all[size - 1] = { state: 'reserved', name: t('ipAll') };
  }
  for (const { from, last, name, state } of known) for (let at = from; at <= (last ? from - (from % 256) + Number(last) : from) && at < first + size; at++) if (at >= first) all[at - first] = { state, name };

  const stop = new AbortController();
  const label = list.getAttribute('aria-label') || '';
  const count = Object.fromEntries(Object.keys(STATES).map((key) => [key, 0]));
  let here = Math.max(0, all.findIndex((_, i) => words(first + i) === element.dataset.value));
  let chosen = words(first + here) === element.dataset.value ? here : -1;
  let seen = -1; // the cell somebody points at or stands on; `here` is the one Tab comes to
  let rows = null; // of the table, once it has been asked for

  const legend = filters(t('ipStates'), Object.entries(STATES).map(([key, [tone, word]]) => ({ key, tone, word: t(word), mark: true })), sift);
  const cells = all.map((_, i) => h('button', { type: 'button', tabindex: i === here ? '0' : '-1', 'data-at': i }));
  const grid = h('div', { class: 'wui-addresses-grid', role: 'group', 'aria-label': label || words(first) }, cells.flatMap((cell, i) => (i % 16 ? [cell] : [h('small', { 'aria-hidden': 'true', dir: 'ltr' }, `.${(first + i) % 256}`), cell])));
  const [address, badge, name] = [h('strong', {}), h('span', { class: 'wui-badge' }), h('span', {})];
  const next = h('button', { type: 'button', class: 'wui-button wui-small wui-line' });
  const now = h('div', { class: 'wui-addresses-now' }, h('div', { 'aria-hidden': 'true' }, address, badge, name), next);
  const body = h('tbody', {});
  const table = h('div', { class: 'wui-table-wrap wui-overview-table', hidden: true, tabindex: '0', role: 'region', 'aria-label': label || words(first) }, h('table', { class: 'wui-table' }, h('thead', {}, h('tr', {}, ['ipAddress', 'ipState', 'ipName'].map((word) => h('th', { scope: 'col' }, t(word))))), body));
  const tool = tableTool((on) => {
    if (on && !rows) {
      rows = all.map((_, i) => h('tr', {}, h('th', { scope: 'row' }, words(first + i)), h('td', {}, h('span', { class: 'wui-badge' })), h('td', {})));
      body.append(...rows);
      all.forEach((_, i) => row(i));
    }
    grid.hidden = on;
    now.hidden = on;
    table.hidden = !on;
  });
  const wasHidden = list.hidden;
  list.hidden = true;
  box.append(h('div', { class: 'wui-overview-head' }, h('strong', { class: 'wui-number' }, `${words(first)}/${32 - Math.log2(size)}`), legend.node, tool), grid, now, table);
  const parts = [...box.children].filter((child) => child !== list);

  function row(i) {
    if (!rows) return;
    const { state, name: called } = all[i];
    const [tone, word] = STATES[state];
    rows[i].children[1].firstChild.className = `wui-badge wui-${tone}`;
    rows[i].children[1].firstChild.textContent = t(word);
    rows[i].children[2].textContent = called;
    // Without a filter only what is not free: 200 lines saying "free" tell nothing.
    rows[i].hidden = legend.active ? !legend.has(state) : state === 'free';
  }
  function cell(i) {
    const { state, name: called } = all[i];
    cells[i].dataset.state = state;
    cells[i].toggleAttribute('data-out', !legend.has(state));
    cells[i].setAttribute('aria-pressed', String(i === chosen));
    cells[i].setAttribute('aria-label', [words(first + i), t(STATES[state][1]), called].filter(Boolean).join(', '));
    row(i);
  }
  /** The line below: what is pointed at, otherwise what was chosen. */
  function detail() {
    const i = seen >= 0 ? seen : chosen >= 0 ? chosen : here;
    const { state, name: called } = all[i];
    address.textContent = words(first + i);
    badge.className = `wui-badge wui-${STATES[state][0]}`;
    badge.textContent = t(STATES[state][1]);
    name.textContent = called;
    const free = all.findIndex((one) => one.state === 'free');
    next.hidden = free < 0;
    next.dataset.at = String(free);
    const text = `${t('ipNext')}: ${words(first + free)}`;
    if (next.textContent !== text) next.textContent = text;
  }
  function counts() {
    for (const key in count) legend.count(key, count[key]);
  }
  function sift() {
    all.forEach((_, i) => cell(i));
  }
  function look(i) {
    if (i < 0 || i === seen) return;
    seen = i;
    detail();
  }
  /** Nobody points any more: back to where the focus is, or to what was chosen. */
  function rest() {
    seen = grid.contains(document.activeElement) ? here : -1;
    detail();
  }
  function stand(i) {
    if (i !== here) {
      cells[here].tabIndex = -1;
      cells[i].tabIndex = 0;
      here = i;
    }
    look(i);
  }
  function choose(i) {
    const old = chosen;
    chosen = i;
    if (old >= 0) cell(old);
    cell(i);
    stand(i);
    const value = words(first + i);
    element.dataset.value = value;
    const field = all[i].state === 'free' && element.dataset.fills && document.getElementById(element.dataset.fills);
    if (field) change(field, value);
    report(element, 'address', value, { state: all[i].state, title: all[i].name });
  }

  // Many changes at once are drawn once; each address keeps only its newest.
  const changed = new Set();
  let frame = 0;
  function flush() {
    frame = 0;
    changed.forEach(cell);
    changed.clear();
    counts();
    detail();
  }
  const prefix = `${element.dataset.live}.`;
  function take(value, key) {
    const i = key.startsWith(prefix) ? number(key.slice(prefix.length)) - first : -1;
    if (!(i >= 0 && i < size)) return;
    const [, word, , called] = /^([^:]*)(:(.*))?$/s.exec(String(value));
    const state = stateOf(word.trim().toLowerCase());
    const title = called === undefined ? (state === 'free' ? '' : all[i].name) : called.trim();
    if (state === all[i].state && title === all[i].name) return;
    count[all[i].state]--;
    count[state]++;
    all[i] = { state, name: title };
    changed.add(i);
    frame ||= requestAnimationFrame(flush);
  }

  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  const at = (target) => { const one = target?.closest?.('[data-at]'); return one && grid.contains(one) ? Number(one.dataset.at) : -1; };
  let pressed = -1;
  on(grid, 'pointerdown', (event) => { pressed = event.button === 0 ? at(event.target) : -1; });
  on(grid, 'pointerover', (event) => event.pointerType === 'mouse' && look(at(event.target)));
  on(grid, 'pointermove', (event) => {
    // A finger is wider than a cell: it can slide until the right one is named below, and choose by letting go.
    if (event.pointerType === 'mouse' || pressed < 0) return;
    look(at(document.elementFromPoint(event.clientX, event.clientY)));
  });
  on(grid, 'pointerup', (event) => {
    if (event.pointerType !== 'mouse' && pressed >= 0 && seen >= 0 && seen !== pressed) choose(seen);
    pressed = -1;
  });
  on(grid, 'pointercancel', () => { pressed = -1; });
  on(grid, 'pointerleave', rest);
  on(grid, 'click', (event) => at(event.target) >= 0 && choose(at(event.target)));
  on(grid, 'focusin', (event) => at(event.target) >= 0 && stand(at(event.target)));
  on(grid, 'focusout', (event) => grid.contains(event.relatedTarget) || setTimeout(() => !stop.signal.aborted && rest()));
  on(grid, 'keydown', (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const wide = getComputedStyle(grid).gridTemplateColumns.split(' ').length - 1;
    const right = getComputedStyle(grid).direction === 'rtl' ? -1 : 1;
    const to = { ArrowRight: here + right, ArrowLeft: here - right, ArrowDown: here + wide, ArrowUp: here - wide, Home: here - (here % wide), End: here - (here % wide) + wide - 1, PageUp: here % wide, PageDown: size - wide + (here % wide) }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    if (cells[to]) cells[to].focus();
  });
  on(next, 'click', () => {
    const i = Number(next.dataset.at);
    choose(i);
    cells[i].focus();
  });
  on(element, 'wui:refresh', () => {
    const i = all.findIndex((_, k) => words(first + k) === element.dataset.value);
    const old = chosen;
    chosen = i;
    for (const one of [old, i]) if (one >= 0) cell(one);
    detail();
  });

  for (const { state } of all) count[state]++;
  if (chosen < 0) here = Math.max(0, all.findIndex((one, i) => i > 0 && one.state !== 'free'));
  cells.forEach((one, i) => { one.tabIndex = i === here ? 0 : -1; });
  sift();
  counts();
  detail();
  const off = element.dataset.live ? live.on('*', take) : () => {};
  // What came before this file was loaded.
  if (element.dataset.live) all.forEach((_, i) => { const value = live.get(prefix + words(first + i)); if (value !== undefined) take(value, prefix + words(first + i)); });

  return () => {
    stop.abort();
    off();
    cancelAnimationFrame(frame);
    parts.forEach((part) => part.remove());
    list.hidden = wasHidden;
    made.unwrap();
  };
}
