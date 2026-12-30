// What a server does on a real site (saving, sending new content) is played here, so every button answers.
import '../../gallery/themes/gallery/assets/code.js'; // first: it keeps the source before the kit builds it
import './assets.js'; // then the pictures go in, and the page learns to answer for its server
import './server.js';
import { FULL } from './full.js';
import '../../src/js/wui.js';
import './notes.js';
import '../../gallery/themes/gallery/assets/data.js';
import '../../gallery/themes/gallery/assets/crowds.js';
import './grid-server.js';
import '../../gallery/themes/gallery/assets/instruments.js';
import '../../gallery/themes/gallery/assets/dashboard.js';
import '../../gallery/themes/gallery/assets/net-map.js';
import '../../gallery/themes/gallery/assets/net-ports.js';
import '../../gallery/themes/gallery/assets/net-tables.js';
import '../../gallery/themes/gallery/assets/net-flow.js';
import '../../gallery/themes/gallery/assets/editor-demo.js';
import '../../gallery/themes/gallery/assets/viewing.js';
import '../../gallery/themes/gallery/assets/albums.js';
import '../../gallery/themes/gallery/assets/windows.js';

// What menus fetch.
const soon = (data) => new Promise((resolve) => setTimeout(() => resolve(new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } })), 400));
const pictures = JSON.parse(document.querySelector('#menu-pictures').textContent);
wui.answerFor('/notes', () => soon({ count: 2, items: [{ id: '1', title: 'Order 1048 is paid', text: '12,400 kr. from Lund Møbler', icon: 'money', tone: 'success', at: new Date(Date.now() - 24e4).toISOString() }, { id: '2', title: 'Delivery tomorrow', text: 'The van leaves at 8', icon: 'truck', tone: 'info', at: new Date(Date.now() - 72e5).toISOString() }, { id: '3', title: 'Anna joined the shop', icon: 'users', read: true }] }));
wui.answerFor('/menu/customers', () => soon([{ text: 'Lund Møbler', badge: 3, src: '/menu/more' }, { text: 'Café Nord', href: '#menus' }]));
wui.answerFor('/menu/more', () => soon([{ text: 'Open', items: [{ text: '1048 Tables', href: '#menus' }] }]));
wui.answerFor('/menu/news', () => soon({ title: 'From the harbour', more: { text: 'All news', href: '#menus' }, cards: [
  { title: 'The new quay opens in May', text: 'Room for forty more boats, a café and our second shop.', badge: 'News', date: 'May 3', image: pictures.harbour, href: '#menus' },
  { title: 'Lamps from old signals', text: 'Each one is different.', badge: 'New', image: pictures.lamp, href: '#menus' }, { title: 'Oak that was a floor', text: 'Tables with two lives.', image: pictures.table, href: '#menus' },
  { title: 'How to tie a bowline', text: 'A minute of reading.', image: pictures.rope, href: '#menus' }, { title: 'Evening classes', text: 'Varnish, knots and sails.', badge: '3 places', image: pictures.class, href: '#menus' }] }));

const root = document.documentElement;
const $ = (selector, from = document) => from.querySelector(selector);
const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
const keep = { get: (k) => { try { return localStorage.getItem('wui-demo-' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('wui-demo-' + k, v); } catch { /* private window */ } } };
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ── Looks ──
const tiles = $$('.demo-tile');
const names = tiles.map((tile) => tile.dataset.wuiTheme);
const title = (name) => name[0].toUpperCase() + name.slice(1);
const WORDS = { tabs: { line: 'a line under the tab', pill: 'rounded buttons', folder: 'folder tabs', block: 'solid blocks' }, table: { ruled: 'thin rules', banded: 'every other row shaded', grid: 'a full grid', cards: 'a card per row' } };

function describe() {
  const name = root.dataset.wuiTheme;
  const tile = tiles[names.indexOf(name)];
  $$('[data-theme-name]').forEach((node) => { node.textContent = title(name); });
  $('[data-about]').textContent = tile.dataset.about;
  const style = getComputedStyle(root);
  const value = (key) => style.getPropertyValue('--wui-' + key).trim();
  const facts = { 'Good for': tile.dataset.use, 'Button height': `${Math.round($('.wui-top .wui-button').getBoundingClientRect().height)} px`, Corners: value('round-box').replace(/^0px$/, 'none, all square'), Tabs: WORDS.tabs[value('tabs')], Tables: WORDS.table[value('table')] };
  $('[data-facts]').replaceChildren(...Object.entries(facts).flatMap(([key, text]) => {
    const [dt, dd] = [document.createElement('dt'), document.createElement('dd')];
    dt.textContent = key;
    dd.textContent = text;
    return [dt, dd];
  }));
  tiles.forEach((other) => $('button', other).setAttribute('aria-pressed', String(other === tile)));
  $$('#picker button').forEach((button) => (button.dataset.wuiTheme === name ? button.setAttribute('aria-current', 'true') : button.removeAttribute('aria-current')));
}

/** The new look opens as a circle from where you clicked. */
let opening = false;
let pending = null; // the change that an opening circle has not made yet
const flush = () => { pending?.(); pending = null; };
function look(change, event) {
  const apply = () => { change(); describe(); };
  // A second circle started while one is still opening can freeze Chrome 158: the change is made at once instead.
  if (!document.startViewTransition || calm.matches || opening) { flush(); return apply(); }
  const box = event?.target?.getBoundingClientRect?.();
  const [x, y] = event?.clientX ? [event.clientX, event.clientY] : box ? [box.x + box.width / 2, box.y + box.height / 2] : [innerWidth / 2, 0];
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  opening = true;
  pending = apply;
  const transition = document.startViewTransition(flush);
  transition.ready.then(() => root.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] }, { duration: 420, easing: 'ease-out', pseudoElement: '::view-transition-new(root)' }), () => {});
  transition.finished.catch(() => {}).then(() => { opening = false; });
}
function theme(name, event) {
  if (!names.includes(name)) return;
  keep.set('theme', name);
  look(() => { root.dataset.wuiTheme = name; }, event);
}
const step = (by, event) => theme(names[(names.indexOf(root.dataset.wuiTheme) + by + names.length) % names.length], event);

let playing = 0;
function play(on) {
  clearInterval(playing);
  playing = on ? setInterval(() => step(1), 2200) : 0;
  const button = $('[data-play]');
  button.setAttribute('aria-pressed', String(on));
  button.textContent = on ? 'Stop' : 'Play all 16';
}

// ── Pages ──
const PAGES = { content: 'Text, images and tables', fields: 'Form controls', variants: 'Cards, lists and navigation', windows: 'Windows and panels', themes: 'Themes', dashboard: 'Order desk', home: 'Smart home', order: 'Order form', components: 'Components', layout: 'Layout', utilities: 'Utilities', common: 'Common', network: 'Network', icons: 'Icons', arrange: 'Arrange', examples: 'Examples', menus: 'Menus', charts: 'Charts', editor: 'Editor', viewing: 'Galleries', pictures: 'Picture widgets', albums: 'Albums', folders: 'Files', media: 'Media', documents: 'Documents', codes: 'Codes', data: 'Table from HTML', 'data-json': 'From JSON', 'data-server': 'From the server', 'data-partial': 'Partial pages', 'data-cells': 'Cell types', 'data-tools': 'Columns and filters', 'data-edit': 'Editing, groups and trees' };
// The dashboards and the example pages.
const EXAMPLES = { dashboards: 'Dashboards', 'dash-shop': 'Shop overview', 'dash-wall': 'Operations wall', 'dash-day': 'My day', 'dash-home': 'Home', 'dash-sales': 'Sales and marketing', 'dash-network': 'Network and servers', 'dash-support': 'Support desk', 'dash-finance': 'Finance', 'dash-warehouse': 'Warehouse', 'dash-project': 'Project and team', articles: 'Journal', article: 'Article', help: 'Help centre', faq: 'Questions', changelog: 'What is new', profile: 'Profile', team: 'Team', messages: 'Messages', notifications: 'Notifications', contact: 'Contact', 'sign-in': 'Sign in', register: 'Create account', forgot: 'Forgot password', shop: 'Landing page', 'shop-pricing': 'Pricing', 'shop-products': 'Products', 'shop-product': 'Product', 'shop-checkout': 'Checkout', 'shop-order': 'Confirmation', 'shop-invoice': 'Invoice', 'shop-search': 'Search', 'shop-404': 'Not found', 'shop-500': 'Server error', 'shop-offline': 'Offline', 'shop-maintenance': 'Maintenance' };
Object.assign(EXAMPLES, FULL); // the full-screen pages
Object.assign(PAGES, EXAMPLES);
// These pages work by themselves: the dashboard's stand-ins below keep their hands off them.
const SELF = ['content', 'fields', 'variants', 'windows', 'layout', 'utilities', 'editor', 'viewing', 'pictures', 'albums', 'folders', 'media', 'documents', 'codes', 'data', 'data-json', 'data-server', 'data-partial', 'data-cells', 'data-tools', 'data-edit'];
// A link to a place on a page changes the address too, so the page that is seen says it.
const onOwnPage = () => { const view = $('#main > [data-view]:not([hidden])')?.dataset.view; return SELF.includes(view) || Object.hasOwn(EXAMPLES, view); };
function page() {
  const name = location.hash.slice(1);
  if (name && !PAGES[name]) return; // a link to a place on the page
  const now = name || 'themes';
  $$('#main > [data-view]').forEach((view) => { view.hidden = view.dataset.view !== now; });
  const marked = now.startsWith('dash-') ? 'dashboards' : now;
  $$('.demo-pages a').forEach((link) => (link.hash.slice(1) === marked ? link.setAttribute('aria-current', 'page') : link.removeAttribute('aria-current')));
  scrollTo(0, 0);
}
addEventListener('hashchange', page);

// ── Buttons that a server would answer ──
const say = (text, tone = 'success') => wui.notify(text, { tone });
let part = 1;
function refresh() {
  const card = $('#live');
  card.replaceChildren($('#part').content.cloneNode(true));
  $('.wui-badge', card).textContent = String(part++);
}
let lines = 0;
function line(text = '', count = 1) {
  const node = document.createElement('div');
  node.className = 'demo-line';
  const n = ++lines;
  node.innerHTML = `<input class="wui-input" aria-label="Product ${n}"><div class="wui-group wui-counter" data-wui="counter"><input class="wui-input wui-count" type="number" min="1" max="99" aria-label="Quantity ${n}"></div><button class="wui-close" type="button" data-remove aria-label="Remove line ${n}"></button>`;
  const [product, amount] = $$('input', node);
  product.value = text;
  amount.value = String(count);
  $('[data-lines]').append(node);
  return product;
}

document.addEventListener('click', (event) => {
  const target = event.target.closest?.('button, a');
  if (!target) return;
  const on = (selector) => target.closest(selector);
  if (playing && !on('[data-play]')) play(false);
  if (target.dataset.step) step(+target.dataset.step, event);
  else if (on('[data-play]')) play(!playing);
  else if (on('[data-demo="print"]')) print();
  else if (onOwnPage()) return;
  else if (on('.demo-tile')) theme(on('.demo-tile').dataset.wuiTheme, event);
  else if (on('#picker')) theme(target.dataset.wuiTheme, event);
  else if (on('.wui-join')) $$('button', on('.wui-join')).forEach((button) => button.setAttribute('aria-pressed', String(button === target)));
  else if (on('.wui-chip .wui-close')) on('.wui-chip').remove();
  else if (on('[data-remove]')) { on('.demo-line').remove(); $('[data-add]').focus(); }
  else if (on('[data-add]')) line().focus();
  else if (on('[data-wl-action]')) refresh();
  else if (on('#bulk')) {
    const rows = $$('#orders tbody tr').filter((row) => $('input', row).checked);
    rows.forEach((row) => { const badge = $('.wui-badge', row); badge.className = 'wui-badge wui-success'; badge.textContent = 'Paid'; });
    say(rows.length ? `${rows.length} marked as paid.` : 'Choose an order first.', rows.length ? 'success' : 'warning');
  } else if (on('#new-order .wui-dialog-foot [data-demo]')) { wui.dialog.close('new-order'); say('The order is created.'); }
  else if (on('#row-menu')) say(`${target.textContent}: order 1048.`, 'info');
  else if (on('.wui-unlock')) { wui.live.set('locked', !now.locked); say(now.locked ? 'The front door is open.' : 'The front door is locked.', now.locked ? 'warning' : 'success'); }
  else if (on('#sure')) say('The order is deleted.', 'danger');
  else if (on('[data-demo="celebrate"]')) wui.celebrate(target);
  else if (on('[data-demo]')) say('The order is saved.');
  else if (target.matches('.wui-table th a')) sort(target.closest('th'));
  else if (target.matches('.wui-pager a')) { $$('.wui-pager a').forEach((a) => a.removeAttribute('aria-current')); if (/\d/.test(target.textContent)) target.setAttribute('aria-current', 'page'); }
  if (target.matches('a') && !PAGES[target.hash.slice(1)] && !target.closest('[data-wui="spy"], [data-wui="tabs"]')) event.preventDefault();
});

function sort(head) {
  const up = head.getAttribute('aria-sort') !== 'ascending';
  const at = head.cellIndex;
  $$('th', head.parentElement).forEach((other) => other.removeAttribute('aria-sort'));
  head.setAttribute('aria-sort', up ? 'ascending' : 'descending');
  const value = (row) => { const text = row.cells[at].textContent; const number = Number(text.replaceAll(',', '')); return Number.isNaN(number) ? text : number; };
  const body = head.closest('table').tBodies[0];
  body.append(...[...body.rows].sort((a, b) => { const [x, y] = [value(a), value(b)]; return (typeof x === 'number' ? x - y : x.localeCompare(y)) * (up ? 1 : -1); }));
}

// ── The order form's messages, as WebLogic writes them ──
const form = $('#order-form');
function test(control) {
  const wrong = control.type === 'checkbox' ? !control.checked : !control.value.trim();
  const field = control.closest('.wui-field');
  $('.wui-error', field)?.remove();
  control.removeAttribute('aria-invalid');
  control.removeAttribute('aria-describedby');
  if (!wrong) return true;
  const message = document.createElement('p');
  message.className = 'wui-error';
  message.id = control.id + '-error';
  message.textContent = control.type === 'checkbox' ? 'The terms have to be accepted.' : `${control.labels[0].textContent.replace('*', '').trim()} is required.`;
  field.append(message);
  control.setAttribute('aria-describedby', message.id);
  control.setAttribute('aria-invalid', 'true');
  return false;
}
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const wrong = $$('[required]', form).filter((control) => !test(control));
  $('[data-summary]').hidden = wrong.length === 0;
  if (wrong.length) wrong[0].focus();
  else say(`“${$('#o-title').value}” is saved.`);
});
form.addEventListener('change', (event) => event.target.matches('[aria-invalid]') && test(event.target));
form.addEventListener('reset', () => { $$('.wui-error', form).forEach((node) => node.remove()); $$('[aria-invalid]', form).forEach((node) => node.removeAttribute('aria-invalid')); $('[data-summary]').hidden = true; });
document.addEventListener('submit', (event) => {
  if (onOwnPage() && event.target.method !== 'dialog') {
    if (!event.defaultPrevented) say('This demo has no server: nothing was sent.', 'info');
    event.preventDefault();
    // A window with a form closes, as it would when the server had taken it.
    const window_ = Object.hasOwn(EXAMPLES, event.target.closest('#main > [data-view]')?.dataset.view) && event.target.closest('dialog');
    if (window_) { window_.close(); event.target.reset(); }
  } else if (event.target.method !== 'dialog') event.preventDefault();
  else if (event.target.closest('#guide-window')) say('That was all. Thank you!');
});

document.addEventListener('change', ({ target }) => {
  if (target.name === 'size' && target.closest('.demo-size')) {
    keep.set('size', target.value);
    return look(() => { root.dataset.wuiSize = target.value; }, { target: target.parentElement });
  }
  if (target.name !== 'scheme' || !target.closest('.demo-scheme')) return;
  keep.set('scheme', target.value);
  look(() => { root.dataset.wuiScheme = target.value; }, { target: target.parentElement });
});

// ── The house: a real site gets these values from its server ──
const SCENES = {
  morning: { lamp: true, kitchen: true, coffee: true, dim: 80, warmth: 4000, blinds: 100, target: 21 },
  day: { lamp: false, kitchen: false, hall: false, garden: false, blinds: 100, target: 20 },
  evening: { lamp: true, hall: true, dim: 55, warmth: 2700, blinds: 20, target: 21.5 },
  night: { lamp: false, kitchen: false, hall: false, playing: false, blinds: 0, target: 17, locked: true },
  away: { lamp: false, kitchen: false, hall: false, fan: false, coffee: false, playing: false, target: 15, locked: true }
};
const now = { temp: 20.4, humidity: 46, co2: 640, outside: 6.5, solar: 1.8, use: 1.1, charge: 72, tank: 63, today: 7.4, song: 38, target: 21, locked: true, lamp: true, hall: true, playing: true };
wui.live.on('*', (value, name) => {
  now[name] = value;
  if (name === 'scene') wui.live.set(SCENES[value] || {});
});
const drift = (name, step, min, max, digits = 1) => Number(Math.min(max, Math.max(min, now[name] + (Math.random() - 0.5) * 2 * step)).toFixed(digits));
// Devices answer after a moment, except the garden lamp: what data-wui-send shows is real, only the devices are not.
wui.way('http', (changes) => new Promise((resolve) => setTimeout(() => {
  if ('code' in changes) wui.live.set('product', { '5701234567899': 'Rope, 8 mm, 20 m: 149 kr.', '4006381333931': 'Marking pen: 18 kr.' }[changes.code] ?? (changes.code ? 'No product has that code.' : ''));
  else if (!('garden' in changes)) wui.live.set(changes);
  resolve();
}, 900)));
setInterval(() => {
  if (document.hidden || $('[data-view="home"]').hidden) return;
  const heating = now.mode !== 'off' && now.temp < now.target;
  const solar = drift('solar', 0.25, 0.2, 4.2);
  const use = Number((0.35 + ['lamp', 'kitchen', 'hall', 'garden'].filter((name) => now[name]).length * 0.06 + (heating ? 1.4 : 0) + (now.coffee ? 0.9 : 0) + Math.random() * 0.1).toFixed(2));
  wui.live.set({
    temp: Number((now.temp + (heating ? 0.12 : -0.05)).toFixed(2)), humidity: drift('humidity', 0.6, 30, 70), co2: Math.round(drift('co2', 14, 420, 1500)), outside: drift('outside', 0.1, -5, 14),
    solar, use, grid: 0, charge: Math.min(100, Math.max(5, now.charge + (solar - use) * 0.12)), tank: drift('tank', 0.3, 20, 100), today: now.today + use / 1800, song: now.playing ? (now.song + 1) % 100 : now.song
  });
}, 2000);

// What a drop sends
document.addEventListener('wui:drop', ({ detail }) => {
  const { item, ...sent } = detail;
  const place = document.querySelector('#drag-sent');
  if (!place || !item.closest('#drag-a, #drag-b')) return;
  place.textContent = JSON.stringify(sent, null, 1);
  if (sent.to === 'bin') item.remove();
});

// Charts: a made-up wind, and movements once more.
{
  let wind = 7;
  setInterval(() => {
    if (document.hidden || !document.querySelector('#t-live')?.checkVisibility()) return;
    wind = Math.max(1, wind + (Math.random() - 0.5) * 1.6);
    wui.live.set({ 'demo.wind': Number(wind.toFixed(1)), 'demo.gust': Number((wind + 1 + Math.random() * 3).toFixed(1)) });
  }, 700);
  document.addEventListener('click', ({ target }) => {
    if (!target.closest?.('[data-demo="replay"]')) return;
    document.querySelectorAll('#moves figure').forEach(async (figure) => (await wui.chart(figure)).animate(true));
  });
}

// Zoom in the pair of charts: both show the same part, and a narrow one is filled with finer readings.
document.addEventListener('wui:range', ({ target, detail }) => {
  if (!target.closest?.('#zoom-pair')) return;
  for (const figure of document.querySelectorAll('#zoom-pair figure')) {
    wui.chart(figure).then((chart) => {
      if (figure !== target) detail.zoomed ? chart.zoom(detail.from, detail.to) : chart.zoom();
      if (!detail.zoomed || detail.to - detail.from > 2 * 864e5) return chart.detail(null);
      // A server would be asked here; these are made up, one every ten minutes.
      const [name, base, sway, slow] = figure.id === 'z-temp' ? ['temperature', 8, 4, 1.5 / 37] : ['humidity', 70, -14, 6 / 29];
      const begin = new Date(2026, 11, 1).getTime();
      const rows = [];
      for (let at = Math.floor((detail.from - begin) / 6e5); at <= Math.ceil((detail.to - begin) / 6e5); at++) {
        const hour = at / 6;
        const value = base + sway * Math.sin(((hour - 9) / 24) * 2 * Math.PI) + slow * (figure.id === 'z-temp' ? 37 * Math.sin(hour / 37) : 29 * Math.sin(hour / 29));
        rows.push({ time: begin + at * 6e5, [name]: Number((value + Math.sin(hour * Math.PI) * 0.6).toFixed(1)) });
      }
      chart.detail(rows.filter((row) => row.time >= begin && row.time <= begin + 14 * 864e5));
    });
  }
});

// ── Start ──
if (names.includes(keep.get('theme'))) root.dataset.wuiTheme = keep.get('theme');
if (['light', 'dark', 'auto'].includes(keep.get('scheme'))) root.dataset.wuiScheme = keep.get('scheme');
if (['xs', 's', 'm', 'l', 'xl'].includes(keep.get('size'))) root.dataset.wuiSize = keep.get('size');
$(`[name="size"][value="${root.dataset.wuiSize}"]`).checked = true;
$(`[name="scheme"][value="${root.dataset.wuiScheme}"]`).checked = true;
line('Oak table', 2);
line('Chairs', 8);
refresh();
describe();
page();
