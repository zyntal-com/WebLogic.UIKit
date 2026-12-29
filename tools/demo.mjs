// npm run demo : one HTML file with the whole kit in it, to open with a double click. It reuses the gallery's own templates.
import { build } from 'esbuild';
import { compile } from 'sass';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { embedIcons } from './icons.mjs';
import { fullPages } from './demo-full.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8').replace(/\r\n/g, '\n');

const THEMES = {
  plainsong: ['Calm and clear, with a teal accent. The one to start with when nothing special is asked for.', 'any site'],
  ledger: ['Small, square and tight, with the whole table drawn up. Made for people who work in it all day.', 'finance, stock, admin'],
  linocut: ['Carved like a print: thick outlines, hard shadows, and buttons that drop onto their shadow.', 'shops, events, campaigns'],
  marginalia: ['Set like a good book. Serif text, underlined fields and boxes with a fine double frame.', 'articles, archives, law'],
  pebble: ['Smooth and friendly, with round shapes everywhere and plenty of room.', 'consumer apps, schools'],
  kiln: ['Shaped by hand in clay. No two corners are the same, and buttons sink when pressed.', 'craft, food, hospitality'],
  switchyard: ['A control room: capitals, sunken fields and signal colours that stand out when something is wrong.', 'operations, monitoring'],
  broadside: ['A printed poster. Huge headings, heavy rules, no curves at all.', 'magazines, culture'],
  glasshouse: ['Light through panes, with large round corners over a soft coloured backdrop.', 'travel, wellness, portals'],
  telex: ['One typewriter face in one size. Dashes, capitals and spacing do all the work.', 'developer tools, logs'],
  planroom: ['An architect\'s drawing with hairlines on a faint grid.', 'building, engineering'],
  velvet: ['Quiet luxury: tall fields, wide margins, light serif headings and hardly a line.', 'hotels, fashion, galleries'],
  waymark: ['The easiest one to read. Large text, strong borders and a big marker around what is in focus.', 'public services, health'],
  enamel: ['Glossy buttons with a bright edge and a springy press.', 'media, tools, games'],
  foldwork: ['Folded from coloured paper: flat planes, and a turned corner on every card.', 'associations, education'],
  uplink: ['Strict and compact, for screens full of live numbers: hairlines, cool greys and one electric blue.', 'networks, servers, dashboards']
};
const title = (name) => name[0].toUpperCase() + name.slice(1);
const quote = (text) => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;');

const tile = ([name, [about, use]]) => `<div class="wui demo-tile" data-wui-theme="${name}" data-about="${quote(about)}" data-use="${quote(use)}"><button type="button" aria-label="${title(name)}" aria-pressed="false"></button><div inert aria-hidden="true"><h3>${title(name)}</h3><div class="wui-card"><div class="wui-tabs"><span class="wui-tab" aria-current="true">All</span><span class="wui-tab">Open</span></div><input class="wui-input" value="Lund Møbler" tabindex="-1"><div class="wui-row"><button class="wui-button" type="button" tabindex="-1">Save</button><button class="wui-button wui-line" type="button" tabindex="-1">Cancel</button></div><div class="wui-row"><input class="wui-box wui-switch" type="checkbox" checked tabindex="-1"><input class="wui-box" type="checkbox" checked tabindex="-1"><span class="wui-badge wui-success wui-dot">Paid</span></div></div></div></div>`;
const item = ([name]) => `<button type="button" data-wui-theme="${name}">${title(name)}<span class="demo-dots"><i></i><i></i><i></i></span></button>`;

const template = (name) => read(`gallery/themes/gallery/templates/${name}.html`).replace(/\{layout:layouts\/main\}\r?\n/, '').replace('{partial:templates/part}', '').replaceAll('{model:Number}', '0');
const css = embedIcons(compile(join(root, 'src/scss/wui.scss'), { style: 'compressed' }).css) + '\n' + read('demo/src/demo.css');
const js = await build({ entryPoints: [join(root, 'demo/src/demo.js')], bundle: true, format: 'iife', target: 'es2022', charset: 'utf8', legalComments: 'none', write: false });

// The rows the server of the gallery would write into the page "Table from HTML".
const orders = () => Array.from({ length: 64 }, (_, n) => {
  const who = ['Aarhus Cykler', 'Birk &amp; Søn', 'Café Nord', 'Delta Print', 'Fjord Outdoor', 'Havnens Fisk', 'Lund Møbler', 'Nordlys Energi', 'Skovgaard', 'Vestkysten Brød'][(n * 7 + Math.floor(n / 11)) % 10];
  const [status, tone] = [['Open', 'info'], ['Paid', 'success'], ['Overdue', 'danger'], ['Draft', 'warning']][(n * 3 + Math.floor(n / 5)) % 4];
  const amount = 250 + ((n * 7919) % 48000) + (n % 4) * 0.25;
  const date = new Date(Date.UTC(2026, 11, 24) - Math.floor(n / 4) * 864e5);
  return { id: 2248 - n, customer: who, city: ['Aarhus', 'Odense', 'Aalborg', 'Esbjerg', 'Randers', 'Kolding', 'Vejle'][(n * 5) % 7], status, tone, amount: amount.toLocaleString('en', { minimumFractionDigits: 2 }), raw: amount, date: date.toISOString().slice(0, 10), shown: date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) };
});
const listed = (html) => html.replace(/\{foreach:model:Orders as o\}(.*)\{\/foreach\}/, (_, row) => orders().map((order) => row.replace(/\{o:([a-z]+)\}/g, (__, name) => order[name])).join(''));

const parts = {
  css,
  datahtml: listed(template('data')),
  datajson: template('data-json'),
  // The demo is opened from disk: the address bar stays as it is.
  dataserver: template('data-server').replace(' data-url="history"', ''),
  datapartial: template('data-partial'),
  datacells: template('data-cells'),
  datatools: template('data-tools').replace(' data-url="replace"', ''),
  dataedit: template('data-edit'),
  js: js.outputFiles[0].text.replaceAll('</script', '<\\/script'),
  logo: read('gallery/themes/gallery/assets/wui.svg').trim().replace('<svg ', '<svg width="26" height="26" aria-hidden="true" '),
  wall: Object.entries(THEMES).map(tile).join('\n'),
  menu: Object.entries(THEMES).map(item).join('\n'),
  home: template('home').replace(/<ol class="wui-crumbs">.*?<\/ol>\n/, ''),
  order: read('demo/src/order.html'),
  house: read('demo/src/home.html').replace('<h1>', '<h1 class="wui-h1">'),
  parts: template('parts').replace(/<li><a class="wui-option" href="\/[a-z]*">/g, '<li><a class="wui-option" href="#">').replace('href="#">Front page', 'href="#dashboard">Order desk').replace('href="#">New order', 'href="#order">New order').replace('href="#">Shop setup<small>Page', 'href="#components">Components<small>Page').replace('href="#">All 16 themes', 'href="#themes">All 16 themes'),
  part: template('part'),
  menus: template('menus'),
  newspictures: JSON.stringify(Object.fromEntries(['harbour', 'lamp', 'table', 'rope', 'class'].map((name) => [name, 'data:image/svg+xml,' + encodeURIComponent(read(`gallery/themes/gallery/assets/news-${name}.svg`).trim())]))),
  common: template('common'),
  network: template('network').replace(/data-src="\/[^"]*"/g, ''),
  icons: template('icons'),
  examples: template('examples').replaceAll('{asset:avatar.svg}', 'data:image/svg+xml,' + encodeURIComponent(read('gallery/themes/gallery/assets/avatar.svg').trim())),
  account: template('account').replaceAll('{asset:avatar.svg}', 'data:image/svg+xml,' + encodeURIComponent(read('gallery/themes/gallery/assets/avatar.svg').trim())),
  arrange: template('arrange'),
  charts: template('charts'),
  layout: template('layout'),
  windows: template('windows'),
  variants: template('variants'),
  content: template('content').replaceAll('{asset:pic-harbour.svg}', 'data:image/svg+xml,' + encodeURIComponent(read('gallery/themes/gallery/assets/pic-harbour.svg').trim())),
  fields: template('fields').replaceAll('{csrf}', ''),
  utilities: template('utilities').replaceAll('{asset:pic-harbour.svg}', 'data:image/svg+xml,' + encodeURIComponent(read('gallery/themes/gallery/assets/pic-harbour.svg').trim()))
};
// ── The pictures, files and media pages ──
const NOTES = {
  editor: 'This demo is one file with no server: you can cut, correct and draw, and what you save goes nowhere.',
  viewing: 'This demo has no server: the page answers “Show more” itself.',
  pictures: 'This demo has no server, so the cameras stand still. On a real site each one fetches a new picture every few seconds.',
  albums: 'This demo has no server: what you write is kept until the page is loaded again, and the answers are made up by the page.',
  folders: 'This demo has no server: the folders live in this page, and loading it again brings them back.',
  media: 'This demo has no server: recordings are not sent anywhere. The microphone needs your permission, and some browsers refuse it to a page opened from disk.',
  documents: 'This demo has no server: a PDF cannot be shown inside the page here, so each one is a file to download. A signature is kept by nobody.',
  codes: 'This demo has no server: the codes are drawn right here and the page answers the look-up. Reading a code needs the camera and a browser with a code reader, which many computers do not have.'
};
const stools = Array.from({ length: 36 }, (_, i) => `<img src="{asset:pic-stool-${String(i + 1).padStart(2, '0')}.svg}" alt="Oak stool">`).join('');
const OWN = {
  editor: (t) => t.replace(/data-pictures="([^"]*)"/g, (_, list) => `data-pictures="${list}" data-names="${[...list.matchAll(/\{asset:([^}]*)\.svg\}/g)].map((m) => m[1]).join(' ')}"`),
  pictures: (t) => t.replace(/data-frames="[^"]*" data-count="36">\s*<img[^>]*>/, '>' + stools).replace('<div data-wui="camwall" data-seconds="4"', '<div data-wui="camwall" data-seconds="0"')
    .replace(/ data-seconds="12"/, '').replace(/src="\/cam\/([a-z]+)"/g, 'src="cam:$1"'),
  folders: (t) => t.replace('data-title="Harbour"', 'data-title="Harbour" data-link=""').replace(/href="\/folders\/[^"]*"/g, 'href="#folders"'),
  media: (t) => t.replace(/src="\/media\/film-(en|da|chapters)\.vtt"/g, 'src="vtt:$1"').replace(/href="\/media\/tune\/(\d)\.wav"/g, 'href="tune:$1"'),
  documents: (t) => t.replace(/href="\/documents\/([a-z-]+)\.pdf"/g, 'href="pdf:$1" download="$1.pdf"').replace('href="/documents/handbook.md"', 'href="#documents"').replace('{csrf}', '')
};
const assets = {};
const asset = (name) => {
  if (name.endsWith('.webm')) assets[name] = 'data:video/webm;base64,' + readFileSync(join(root, 'gallery/themes/gallery/assets', name)).toString('base64');
  else assets[name] = 'data:image/svg+xml,' + encodeURIComponent(read('gallery/themes/gallery/assets/' + name).trim());
  return 'asset:' + name;
};
const own = Object.fromEntries(Object.entries(NOTES).map(([name, note]) => {
  let text = template(name);
  text = (OWN[name] ?? ((t) => t))(text).replace(/\{asset:([^}]*)\}/g, (_, file) => asset(file));
  // Addresses the page fills in itself wait under another name, so the browser never asks for "asset:…".
  text = text.replace(/ (src|href)="((?:asset|cam|tune|vtt|pdf):[^"]*)"/g, ' data-lazy-$1="$2"');
  return [name, `<p class="wui-alert wui-info" data-own>${note}</p>\n${text}`];
}));
// ── The dashboards and the example pages ──
// Address on the gallery: [the view in this file, its template]. Links between them become places in the one file.
const EXAMPLES = {
  '/dashboards': ['dashboards', 'dash-index'],
  '/dashboard': ['dash-shop', 'dash-shop'],
  '/dashboard/wall': ['dash-wall', 'dash-wall'],
  '/dashboard/my-day': ['dash-day', 'dash-day'],
  '/dashboard/home': ['dash-home', 'dash-home'],
  '/dashboard/sales': ['dash-sales', 'dash-sales'],
  '/dashboard/network': ['dash-network', 'dash-network'],
  '/dashboard/support': ['dash-support', 'dash-support'],
  '/dashboard/finance': ['dash-finance', 'dash-finance'],
  '/dashboard/warehouse': ['dash-warehouse', 'dash-warehouse'],
  '/dashboard/project': ['dash-project', 'dash-project'],
  '/articles': ['articles', 'articles'],
  '/article': ['article', 'article'],
  '/help': ['help', 'help'],
  '/faq': ['faq', 'faq'],
  '/changelog': ['changelog', 'changelog'],
  '/profile': ['profile', 'profile'],
  '/team': ['team', 'team'],
  '/messages': ['messages', 'messages'],
  '/notifications': ['notifications', 'notifications'],
  '/contact': ['contact', 'contact'],
  '/sign-in': ['sign-in', 'sign-in'],
  '/register': ['register', 'register'],
  '/forgot': ['forgot', 'forgot'],
  '/shop': ['shop', 'shop'],
  '/shop/pricing': ['shop-pricing', 'shop-pricing'],
  '/shop/products': ['shop-products', 'shop-products'],
  '/shop/product': ['shop-product', 'shop-product'],
  '/shop/checkout': ['shop-checkout', 'shop-checkout'],
  '/shop/order': ['shop-order', 'shop-order'],
  '/shop/invoice': ['shop-invoice', 'shop-invoice'],
  '/shop/search': ['shop-search', 'shop-search'],
  '/shop/404': ['shop-404', 'shop-404'],
  '/shop/500': ['shop-500', 'shop-500'],
  '/shop/offline': ['shop-offline', 'shop-offline'],
  '/shop/maintenance': ['shop-maintenance', 'shop-maintenance']
};
const full = fullPages(join(root, 'gallery/themes/gallery'));
const places = (text) => text.replace(/href="(\/[^"#?]*)(?:\?[^"#]*)?(?:#[^"]*)?"/g, (all, path) => (path === '/' ? 'href="#dashboard"' : EXAMPLES[path] ?? full[path] ? `href="#${(EXAMPLES[path] ?? full[path])[0]}"` : all));
const pages = [...Object.values(EXAMPLES).map(([view, name]) => [view, template(name)]), ...Object.values(full)].map(([view, markup]) => {
  const text = places(markup).replaceAll('{csrf}', '').replace(/\{asset:([^}]*)\}/g, (_, file) => asset(file)).replace(/ (src|href)="(asset:[^"]*)"/g, ' data-lazy-$1="$2"');
  return `<section data-view="${view}" hidden>\n${text}\n</section>`;
}).join('\n');
// What the server's answers show: more pictures, the album, the files.
for (const file of readdirSync(join(root, 'gallery/themes/gallery/assets'))) if (/^(view|album)-.*\.svg$|^pic-(lamps|noon)\.svg$|^harbour-tide\.webm$/.test(file)) asset(file);
const handbook = /Handbook = """\r?\n([\s\S]*?)\r?\n\s*""";/.exec(read('gallery/DocumentPages.cs'))[1].replace(/\r/g, '').replace(/^ {8}/gm, '');
const inJson = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');
Object.assign(parts, own, { pages }, { assets: inJson(assets), handbook: inJson(handbook) });

const html = read('demo/src/page.html').replace(/\{\{([a-z]+)\}\}/g, (_, name) => parts[name]);
const left = html.match(/\{(?:model|partial|layout|foreach|asset):[^}]*\}/);
if (left) throw new Error(`A template command is left in the demo: ${left[0]}`);
writeFileSync(join(root, 'demo/index.html'), html.replace('<head>', '<head>\n<!-- WebLogic.UIKit | MIT | Copyright (c) 2026 Zyntal.com -->'));
console.log(`demo/index.html: ${(html.length / 1024).toFixed(0)} KB`);
