// npm run demo : one HTML file with the whole kit in it, to open with a double click. It reuses the gallery's own templates.
import { build } from 'esbuild';
import { compile } from 'sass';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { embedIcons } from './icons.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8');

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

const template = (name) => read(`gallery/themes/gallery/templates/${name}.html`).replace('{layout:layouts/main}\n', '').replace('{partial:templates/part}', '').replaceAll('{model:Number}', '0');
const css = embedIcons(compile(join(root, 'src/scss/wui.scss'), { style: 'compressed' }).css) + '\n' + read('demo/src/demo.css');
const js = await build({ entryPoints: [join(root, 'demo/src/demo.js')], bundle: true, format: 'iife', target: 'es2022', charset: 'utf8', legalComments: 'none', write: false });

const parts = {
  css,
  js: js.outputFiles[0].text.replaceAll('</script', '<\\/script'),
  logo: read('gallery/themes/gallery/assets/wui.svg').trim().replace('<svg ', '<svg width="26" height="26" aria-hidden="true" '),
  wall: Object.entries(THEMES).map(tile).join('\n'),
  menu: Object.entries(THEMES).map(item).join('\n'),
  home: template('home').replace(/<ol class="wui-crumbs">.*?<\/ol>\n/, ''),
  order: read('demo/src/order.html'),
  house: read('demo/src/home.html').replace('<h1>', '<h1 class="wui-h1">'),
  parts: template('parts').replace(/<li><a class="wui-option" href="\/[a-z]*">/g, '<li><a class="wui-option" href="#">').replace('href="#">Overview', 'href="#dashboard">Overview').replace('href="#">New order', 'href="#order">New order').replace('href="#">Shop setup<small>Page', 'href="#components">Components<small>Page').replace('href="#">All 16 themes', 'href="#themes">All 16 themes'),
  part: template('part'),
  menus: template('menus'),
  pictures: JSON.stringify(Object.fromEntries(['harbour', 'lamp', 'table', 'rope', 'class'].map((name) => [name, 'data:image/svg+xml,' + encodeURIComponent(read(`gallery/themes/gallery/assets/news-${name}.svg`).trim())]))),
  common: template('common'),
  network: template('network').replace(/data-src="\/[^"]*"/g, ''),
  icons: template('icons'),
  examples: template('examples').replaceAll('{asset:avatar.svg}', 'data:image/svg+xml,' + encodeURIComponent(read('gallery/themes/gallery/assets/avatar.svg').trim())),
  account: template('account').replaceAll('{asset:avatar.svg}', 'data:image/svg+xml,' + encodeURIComponent(read('gallery/themes/gallery/assets/avatar.svg').trim())),
  arrange: template('arrange'),
  charts: template('charts')
};
const html = read('demo/src/page.html').replace(/\{\{([a-z]+)\}\}/g, (_, name) => parts[name]);
const left = html.match(/\{(?:model|partial|layout|foreach|asset):[^}]*\}/);
if (left) throw new Error(`A template command is left in the demo: ${left[0]}`);
writeFileSync(join(root, 'demo/index.html'), html.replace('<head>', '<head>\n<!-- WebLogic.UIKit | MIT | Copyright (c) 2026 Zyntal.com -->'));
console.log(`demo/index.html: ${(html.length / 1024).toFixed(0)} KB`);
