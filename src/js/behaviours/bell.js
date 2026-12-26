/**
 * data-wui="bell": notifications. On a link it is only the sign: the bell, how many are unread, and a ring when more come.
 *
 *   <a data-wui="bell" href="/inbox" data-count="3" data-live="inbox.count">Notifications</a>
 *
 * On a button with data-src it opens a list that is fetched from the server:
 *
 *   <button data-wui="bell" data-src="/notes" data-read="/notes/read" data-live="notes" data-all="/inbox">Notifications</button>
 *
 * data-src answers { count, items: [{ id, title, text, icon, tone, href, at, read }] } (or only the list).
 * data-read gets { ids: [...] } as JSON when one is pressed, or { all: true }.
 * data-live: a number is the new count; text with JSON { title, … } is a notification that has just come; any other change
 * makes the list be fetched again. Code can do the same: element.dispatchEvent(new CustomEvent('wui:bell', { detail })).
 * data-icon picks another picture than the bell, data-toast also shows what comes as a message.
 * Events: "wui:read" { ids, all }. The text of the element is its name.
 */
import { ago } from '../shared/ago.js';
import { askServer } from '../shared/ask.js';
import { anchor, h, id } from '../shared/dom.js';
import * as live from '../shared/live.js';
import { notify } from '../shared/notify.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';

const safe = (href) => {
  try {
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(new URL(href, document.baseURI).protocol);
  } catch {
    return false;
  }
};
const TONES = ['success', 'info', 'warning', 'danger'];

export function start(element) {
  const { src, read, all, icon = 'bell' } = element.dataset;
  const name = element.getAttribute('aria-label') || element.textContent.trim() || t('notes');
  const before = [...element.childNodes];
  const given = element.getAttribute('aria-label');
  const undo = classes(element, 'wui-bell', ...(element.classList.contains('wui-button') ? [] : ['wui-button', 'wui-plain', 'wui-neutral']), 'wui-square');
  const sign = h('i', { class: `wui-icon-${/^[a-z]+$/.test(icon) ? icon : 'bell'}`, 'aria-hidden': 'true' });
  const badge = h('span', { class: 'wui-bell-count', 'aria-hidden': 'true' });
  const said = h('span', { class: 'wui-sr', role: 'status' });
  element.replaceChildren(sign, badge);
  element.after(said);
  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });

  let count = Math.max(0, Number(element.dataset.count) || 0);
  let items = [];
  let fresh = []; // came live while the page is open, and may not be in the server's list yet
  let loaded = false;
  const clocks = [];
  let panel = null;
  let list = null;
  let status = null;
  let markAll = null;

  function draw() {
    badge.hidden = count === 0;
    badge.textContent = count > 99 ? '99+' : String(count);
    element.setAttribute('aria-label', count ? `${name}, ${count} ${t('noteNew')}` : name);
    if (markAll) markAll.hidden = !items.some((one) => !one.read);
  }
  /** More than before: the bell rings, and it is said once. */
  function set(next, ring = true) {
    const more = next > count;
    count = Math.max(0, next);
    draw();
    if (!more || !ring) return;
    said.textContent = `${name}: ${count} ${t('noteNew')}`;
    sign.classList.remove('wui-anim-ring', 'wui-anim-once');
    badge.classList.remove('wui-bell-pop');
    void sign.offsetWidth; // so the same movement starts again
    sign.classList.add('wui-anim-ring', 'wui-anim-once');
    badge.classList.add('wui-bell-pop');
  }

  function row(one) {
    const time = one.at ? h('time', {}) : null;
    if (time) {
      const clock = ago(time);
      clock.set(one.at);
      clocks.push(clock);
    }
    const inside = [h('i', { class: `wui-icon-${/^[a-z]+$/.test(one.icon || '') ? one.icon : 'info'}`, 'aria-hidden': 'true' }), h('span', {}, h('strong', {}, String(one.title ?? '')), one.text && h('small', {}, String(one.text)), time)];
    const attributes = { class: `wui-note${TONES.includes(one.tone) ? ` wui-${one.tone}` : ''}`, 'data-unread': !one.read };
    const open = () => tellRead([one]);
    const node = one.href && safe(one.href) ? h('a', { ...attributes, href: one.href, on: { click: open } }, inside) : h('button', { ...attributes, type: 'button', on: { click: open } }, inside);
    one.node = node;
    return h('li', {}, node);
  }
  function render() {
    clocks.splice(0).forEach((clock) => clock.stop());
    list.replaceChildren(...items.map(row));
    status.textContent = items.length ? '' : t('noteNone');
    draw();
  }
  async function load() {
    if (!src) return;
    status.textContent = items.length ? '' : t('loading');
    try {
      const data = await askServer(src, {});
      const came = Array.isArray(data) ? data : data?.items;
      if (!Array.isArray(came)) throw new Error('wui: notifications are a list.');
      const listed = came.filter((one) => one && typeof one === 'object');
      fresh = fresh.filter((one) => !listed.some((other) => one.id !== undefined && other.id === one.id));
      items = [...fresh, ...listed].slice(0, 100);
      loaded = true;
      set(Number.isFinite(data.count) ? data.count + fresh.filter((one) => !one.read).length : items.filter((one) => !one.read).length, false);
      render();
    } catch {
      status.textContent = t('notLoaded');
    }
  }
  async function tellRead(which, everything = false) {
    const unread = which.filter((one) => !one.read);
    if (!unread.length) return;
    unread.forEach((one) => { one.read = true; one.node?.removeAttribute('data-unread'); });
    set(everything ? 0 : count - unread.length);
    const detail = everything ? { all: true } : { ids: unread.map((one) => one.id) };
    element.dispatchEvent(new CustomEvent('wui:read', { bubbles: true, detail }));
    if (!read) return;
    try {
      const http = globalThis.WebLogic?.http;
      if (http) await http.request(read, { method: 'POST', json: detail, keepalive: true });
      else await fetch(read, { method: 'POST', body: JSON.stringify(detail), headers: { 'Content-Type': 'application/json' }, keepalive: true });
    } catch {
      unread.forEach((one) => { one.read = false; one.node?.setAttribute('data-unread', ''); }); // it was not noted
      set(count + unread.length, false);
    }
  }
  /** One that has just come: first in the list, counted, and if wanted also shown. */
  function arrive(one) {
    if (!one || typeof one !== 'object') return;
    if (panel) {
      const came = { ...one, read: false };
      fresh = [came, ...fresh.filter((old) => old.id === undefined || old.id !== one.id)].slice(0, 100);
      items = [came, ...items.filter((old) => old.id === undefined || old.id !== one.id)].slice(0, 100);
      render();
    }
    set(count + 1);
    if ('toast' in element.dataset && !panel?.matches(':popover-open')) notify(String(one.title ?? ''), { tone: TONES.includes(one.tone) ? one.tone : 'info' });
  }

  if (element.localName === 'button' && src) {
    list = h('ul', {});
    status = h('p', { class: 'wui-muted', role: 'status' });
    markAll = h('button', { type: 'button', class: 'wui-button wui-plain wui-small', on: { click: () => tellRead(items, true) } }, t('noteAll'));
    panel = h('div', { class: 'wui-menu wui-bell-panel', id: id('notes'), popover: 'auto', role: 'dialog', 'aria-label': name },
      h('div', { class: 'wui-bell-head' }, h('strong', {}, name), markAll), status, list, all && safe(all) && h('a', { class: 'wui-bell-all', href: all }, t('noteEvery')));
    element.after(panel);
    element.setAttribute('popovertarget', panel.id);
    element.setAttribute('aria-haspopup', 'dialog');
    element.setAttribute('aria-expanded', 'false');
    anchor(element, panel);
    on(panel, 'toggle', (event) => {
      const open = event.newState === 'open';
      element.setAttribute('aria-expanded', String(open));
      if (open) load();
    });
  }
  on(element, 'wui:bell', ({ detail }) => (typeof detail === 'number' ? set(detail) : arrive(detail)));
  const quiet = element.dataset.live ? live.each(element.dataset.live, (value) => {
    if (typeof value === 'number') return set(value);
    let data = null;
    try {
      data = JSON.parse(value);
    } catch { /* not JSON: only news that something changed */ }
    if (data && typeof data === 'object') arrive(data);
    else if (panel) load();
  }) : () => {};
  draw();
  // The number is known without opening anything.
  if (src && element.dataset.count === undefined) {
    if (panel) load();
    else askServer(src, {}).then((data) => set(Number(data?.count) || 0, false), () => {});
  }
  return () => {
    stop.abort();
    quiet();
    clocks.forEach((clock) => clock.stop());
    panel?.remove();
    said.remove();
    for (const name_ of ['popovertarget', 'aria-haspopup', 'aria-expanded']) element.removeAttribute(name_);
    if (given === null) element.removeAttribute('aria-label');
    element.replaceChildren(...before);
    undo();
  };
}
