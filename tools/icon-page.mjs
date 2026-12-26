// The page with every icon, for the gallery (npm run build) and for a site: node tools/icon-page.mjs <file>.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { iconNames } from './icons.mjs';

const root = new URL('..', import.meta.url);
const groups = JSON.parse(readFileSync(new URL('src/icons/groups.json', root), 'utf8'));
const listed = Object.values(groups).flatMap((group) => Object.keys(group));
if (String([...listed].sort()) !== String(iconNames())) throw new Error('src/icons/groups.json and src/icons do not have the same icons.');

const cell = ([name, words]) => `<button type="button" data-text="wui-icon-${name}"${words ? ` data-words="${words}"` : ''}><i class="wui-icon-${name}" aria-hidden="true"></i><span>${name}</span></button>`;
const tints = 'cold mild warm hot sun violet success warning danger rainbow sunset ocean forest'.split(' ');
const moves = 'spin pulse beat bounce shake ring blink float flip pop rise'.split(' ');
const sample = { spin: 'settings', pulse: 'wifi', beat: 'heart', bounce: 'download', shake: 'warning', ring: 'bell', blink: 'record', float: 'cloud', flip: 'coins', pop: 'star', rise: 'upload' };
const effects = `<section class="wui-card" id="icon-effects"><div class="wui-card-head"><h2>Colour and movement</h2></div><div class="wui-card-body wui-stack"><p class="wui-muted">Add <code>wui-tint-…</code> for a colour and <code>wui-anim-…</code> for movement; with <code>wui-anim-hover</code> it moves only while pointed at. Press one to copy.</p><div class="wui-icons" data-wui="copy">${tints.map((name, i) => `<button type="button" data-text="wui-icon-${['snow', 'drop', 'sun', 'flame', 'bulb', 'star', 'done', 'warning', 'failed', 'palette', 'heart', 'cloud', 'leaf'][i]} wui-tint-${name}"><i class="wui-icon-${['snow', 'drop', 'sun', 'flame', 'bulb', 'star', 'done', 'warning', 'failed', 'palette', 'heart', 'cloud', 'leaf'][i]} wui-tint-${name}" aria-hidden="true"></i><span>${name}</span></button>`).join('')}</div><div class="wui-icons" data-wui="copy">${moves.map((name) => `<button type="button" data-text="wui-icon-${sample[name]} wui-anim-${name}"><i class="wui-icon-${sample[name]} wui-anim-${name}" aria-hidden="true"></i><span>${name}</span></button>`).join('')}</div></div></section>`;
const page = `{layout:layouts/main}
<div class="wui-page-head"><div><h1>Icons</h1><span class="wui-muted">${listed.length} of our own. Press one to copy its class. They take the colour and the size of the text around them.</span></div></div>
${effects}
<div class="wui-row icons-search"><div class="wui-adorn wui-icon-search"><input class="wui-input" type="search" placeholder="Search, such as money, arrow or delete" aria-label="Search the icons" data-wui="filter" data-of="icons" data-items="button"></div></div>
<div class="wui-stack" id="icons" data-wui="copy">
${Object.entries(groups).map(([title, group]) => `<section data-filter-group><h2>${title}</h2><div class="wui-icons">${Object.entries(group).map(cell).join('')}</div></section>`).join('\n')}
</div>
`;
for (const file of [fileURLToPath(new URL('gallery/themes/gallery/templates/icons.html', root)), ...process.argv.slice(2)]) writeFileSync(file, page);
