/**
 * Menus that fetch their next level when it is opened: an entry with data-src="/menu/products" and no list of its own.
 * The answer is a list of { text, href?, icon?, current?, badge?, src?, items? }, { heading, items? } (a group) or { divider: true }; "src" makes the next level load as well.
 *
 * An entry with data-panel="/menu/news" opens a panel with content of any kind instead of links; so does a <div> written in the
 * entry. The answer is HTML from the site itself, or { title?, cards: [{ title, text?, image?, href?, badge?, date? }],
 * links?: [entries], more?: { text, href } }.
 */
import { h } from './dom.js';
import { askServer } from './ask.js';
import { t } from './text.js';

const safe = (href) => {
  try {
    return ['http:', 'https:', 'mailto:', 'tel:', 'file:'].includes(new URL(href, document.baseURI).protocol);
  } catch {
    return false;
  }
};

export function entry({ text = '', href, icon, current, badge, src, items, value, divider, heading }) {
  if (divider) return h('li', {}, h('hr'));
  if (heading) return h('li', {}, h('strong', {}, String(heading)), Array.isArray(items) && h('ul', {}, build(items)));
  const attributes = { class: icon && /^[a-z]+$/.test(icon) ? `wui-icon-${icon}` : null, 'aria-current': current ? 'page' : null, 'data-src': src, 'data-value': value };
  const inside = [String(text), badge !== undefined && h('span', { class: 'wui-badge' }, String(badge))];
  const own = href && safe(href) ? h('a', { ...attributes, href }, inside) : items || src ? h('span', attributes, inside) : h('button', { type: 'button', ...attributes }, inside);
  return h('li', {}, own, Array.isArray(items) && h('ul', {}, build(items)));
}

const build = (items) => items.filter((one) => one && typeof one === 'object').map(entry);

/** Entries that wait to be fetched get an empty list, so the menu treats them like every other. */
export function prepare(list) {
  for (const item of list.children) {
    const custom = item.querySelector(':scope > [data-panel]');
    if (custom && !item.querySelector(':scope > div')) item.append(h('div', { 'data-src': custom.dataset.panel }));
    const own = item.querySelector(':scope > [data-src]:not(div)');
    if (own && !item.querySelector(':scope > ul')) item.append(h('ul', { 'data-src': own.dataset.src }));
  }
}

/** Fills a list that waits; then(list) puts the menu's own touches on what came. True when it was filled now. `retry` is what "Try again" does. */
export async function fill(list, then, retry = () => fill(list, then)) {
  if (!list.dataset.src || list.getAttribute('aria-busy') === 'true') return false;
  const address = list.dataset.src;
  const keep = [...list.querySelectorAll(':scope > .wui-menu-back')];
  list.setAttribute('aria-busy', 'true');
  list.replaceChildren(...keep, h('li', { class: 'wui-menu-wait' }, h('span', { class: 'wui-spinner', role: 'status', 'aria-label': t('loading') })));
  try {
    const data = await askServer(address, {});
    const items = Array.isArray(data) ? data : data?.items;
    if (!Array.isArray(items)) throw new Error('wui: a menu level is a list of entries.');
    const made = build(items);
    delete list.dataset.src;
    list.replaceChildren(...keep, ...(made.length ? made : [h('li', { class: 'wui-menu-wait' }, t('nothing'))]));
    then(list);
    return true;
  } catch {
    list.replaceChildren(...keep, h('li', { class: 'wui-menu-wait' }, h('button', { type: 'button', on: { click: (event) => { event.stopPropagation(); retry(); } } }, `${t('notLoaded')} ${t('again')}`)));
    return false;
  } finally {
    list.removeAttribute('aria-busy');
  }
}

const picture = (src) => (/^data:image\//.test(src) || safe(src) ? h('img', { src, alt: '', loading: 'lazy', decoding: 'async' }) : null);
function card({ title = '', text, image, href, badge, date }) {
  const inside = [image && picture(image), h('span', {}, badge !== undefined && h('span', { class: 'wui-badge' }, String(badge)), h('strong', {}, String(title)), text && h('small', {}, String(text)), date && h('time', {}, String(date)))];
  return href && safe(href) ? h('a', { class: 'wui-menu-card', href }, inside) : h('div', { class: 'wui-menu-card' }, inside);
}
function content({ title, cards = [], links = [], more }) {
  if (!Array.isArray(cards) || !Array.isArray(links)) throw new Error('wui: a menu panel has cards and links as lists.');
  return [title && h('p', { class: 'wui-menu-title' }, String(title)),
    h('div', { class: 'wui-menu-inside' }, cards.length > 0 && h('div', { class: 'wui-menu-cards' }, cards.filter(Boolean).map(card)), links.length > 0 && h('ul', { class: 'wui-menu-links' }, build(links))),
    more?.href && safe(more.href) && h('a', { class: 'wui-menu-all', href: more.href }, String(more.text || more.href))].filter(Boolean);
}

/** Fills a panel that waits. HTML goes through WebLogic, which takes scripts and event attributes out of it. */
export async function fillPanel(panel, retry) {
  if (!panel.dataset.src || panel.getAttribute('aria-busy') === 'true') return false;
  const keep = [...panel.querySelectorAll(':scope > .wui-menu-back')];
  panel.setAttribute('aria-busy', 'true');
  // Grey cards in the place of the real ones, so the panel does not jump when they come.
  panel.replaceChildren(...keep, h('div', { class: 'wui-menu-cards wui-menu-ghost', role: 'status', 'aria-label': t('loading') }, h('i'), h('i'), h('i')));
  try {
    const data = await askServer(panel.dataset.src, {}, { html: true });
    const place = h('div', { class: 'wui-menu-content' });
    if (data.html === undefined) place.append(...content(data));
    else if (globalThis.WebLogic?.dom) WebLogic.dom.swap(place, data.html);
    else if (place.setHTML) place.setHTML(data.html);
    else throw new Error('wui: HTML in a menu needs WebLogic, or a browser with setHTML.');
    delete panel.dataset.src;
    panel.replaceChildren(...keep, place);
    globalThis.WebLogic?.enhance?.(place);
    return true;
  } catch (error) {
    if (!error?.status) console.warn('wui: a menu panel could not be filled.', error);
    panel.replaceChildren(...keep, h('p', { class: 'wui-menu-wait' }, h('button', { type: 'button', class: 'wui-button wui-line wui-small', on: { click: (event) => { event.stopPropagation(); retry(); } } }, `${t('notLoaded')} ${t('again')}`)));
    return false;
  } finally {
    panel.removeAttribute('aria-busy');
  }
}
