// npm run check:sizes [folder] : every page of the gallery and the demo, at all five sizes, from desktop to phone.
// No word is cut across two lines, and no page scrolls sideways. A folder gets a picture of every failing view.
// SHARE=1/4 ... SHARE=4/4 are parts to run side by side. PAGES=examples,parts SIZES=l,xl WIDTHS=360 THEME=telex narrow it down.
import { mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './browser.mjs';
import { startSite } from './site.mjs';

const PAGES = ['', 'order', 'setup', 'parts', 'menus', 'charts', 'house', 'common', 'network', 'icons', 'arrange', 'examples', 'sheet', 'editor', 'viewing', 'pictures', 'albums', 'folders', 'media', 'documents', 'codes', 'layout', 'utilities', 'windows', 'variants', 'content', 'fields', 'data', 'data-json', 'data-server', 'data-partial', 'data-cells',
  'dashboards', 'dashboard', 'dashboard/wall', 'dashboard/my-day', 'dashboard/home', 'dashboard/sales', 'dashboard/network', 'dashboard/support', 'dashboard/finance', 'dashboard/warehouse', 'dashboard/project', 'articles', 'article', 'faq', 'help', 'changelog', 'profile', 'team', 'sign-in', 'register', 'forgot', 'messages', 'contact', 'notifications', 'shop', 'shop/pricing', 'shop/products', 'shop/product', 'shop/checkout', 'shop/order', 'shop/invoice', 'shop/search', 'shop/404', 'shop/500', 'shop/offline', 'shop/maintenance'];
const DEMO = ['content', 'fields', 'variants', 'windows', 'themes', 'layout', 'utilities', 'dashboard', 'home', 'network', 'common', 'arrange', 'editor', 'viewing', 'pictures', 'albums', 'folders', 'media', 'documents', 'codes', 'icons', 'components', 'order', 'menus', 'examples', 'charts', 'data', 'data-json', 'data-server', 'data-partial', 'data-cells',
  'dashboards', 'dash-shop', 'dash-wall', 'dash-day', 'dash-home', 'dash-sales', 'dash-network', 'dash-support', 'dash-finance', 'dash-warehouse', 'dash-project', 'articles', 'article', 'faq', 'help', 'changelog', 'profile', 'team', 'sign-in', 'register', 'forgot', 'messages', 'contact', 'notifications', 'shop', 'shop-pricing', 'shop-products', 'shop-product', 'shop-checkout', 'shop-order', 'shop-invoice', 'shop-search', 'shop-404', 'shop-500', 'shop-offline', 'shop-maintenance'];
// The full-screen pages: one per template screen-*.html and per page in errors/, so a new one is checked without being listed.
const gallery = fileURLToPath(new URL('../gallery/themes/gallery', import.meta.url));
const SCREENS = [
  ...readdirSync(gallery + '/templates').filter((f) => /^screen-.*\.html$/.test(f)).map((f) => f.slice(7, -5)),
  ...readdirSync(gallery + '/errors').map((f) => f.slice(0, -5)).map((n) => (/^\d+$/.test(n) ? 'error-' + n : n === 'error' ? 'error-other' : n))
];
PAGES.push('screens', ...SCREENS.map((name) => 'screen/' + name));
DEMO.push('screens', ...SCREENS.map((name) => 'screen-' + name));
const list = (name, all) => (process.env[name] === undefined ? all : process.env[name].split(',').map((v) => v === 'home' && name === 'PAGES' ? '' : v));
const sizes = list('SIZES', ['xs', 's', 'm', 'l', 'xl']);
const widths = list('WIDTHS', ['1440', '1280', '1024', '768', '414', '360']).map(Number);
const theme = process.env.THEME || 'uplink';
const folder = process.argv[2];
if (folder) mkdirSync(folder, { recursive: true });

/** Runs in the page: the words that stand on two lines, inside what is shown. */
function splitWords(root) {
  const found = [];
  // Longer than any box can be asked to hold: addresses, hashes, keys. Those may be cut.
  const overLong = (word) => word.length >= 24 || word.includes('://') || /^[0-9a-f]{16,}$/i.test(word) || /^[\w-]{3,}(\.[\w-]+){2,}$/.test(word) && word.length >= 20;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent || !node.data.trim() || parent.closest('script, style, svg, option, textarea, .wui-sr, [inert] .wui-sr')) continue;
    if (!parent.checkVisibility({ visibilityProperty: true })) continue;
    // Text a box hides from the eye (read aloud only) is one pixel wide.
    let hidden = false;
    for (let e = parent; e && e !== root; e = e.parentElement) if (e.offsetWidth <= 1 && getComputedStyle(e).overflow !== 'visible') hidden = true;
    if (hidden) continue;
    // A hyphen, a dash, a slash and a soft hyphen are places where a line may end.
    for (const match of node.data.matchAll(/[^\s\-‐–—/­​]+/g)) {
      const [word] = match;
      const chunk = node.data.slice(node.data.slice(0, match.index).search(/\S*$/), match.index) + node.data.slice(match.index).match(/^\S*/)[0];
      if (word.length < 2 || overLong(chunk)) continue;
      range.setStart(node, match.index);
      range.setEnd(node, match.index + word.length);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0.5);
      if (rects.length < 2 || !rects.some((r) => Math.abs(r.top - rects[0].top) > r.height / 2)) continue;
      const where = parent.closest('[class], [id]') || parent;
      found.push(`"${word}" in ${where.localName}${where.id ? '#' + where.id : ''}${[...where.classList].slice(0, 3).map((c) => '.' + c).join('')} (${Math.round(parent.getBoundingClientRect().width)} px)`);
    }
  }
  return [...new Set(found)];
}

/** Runs in the page: does it scroll sideways, and what sticks out? */
function sideways() {
  const page = document.documentElement;
  if (page.scrollWidth <= page.clientWidth + 1) return null;
  const out = [...document.body.querySelectorAll('*')].filter((e) => {
    if (e.getBoundingClientRect().right <= page.clientWidth + 1 || !e.checkVisibility()) return false;
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return false;
    return true;
  });
  const deepest = out.filter((e) => !out.some((other) => other !== e && e.contains(other)));
  return `${page.scrollWidth - page.clientWidth} px too wide: ${deepest.slice(0, 3).map((e) => `${e.localName}${e.id ? '#' + e.id : ''}.${[...e.classList].join('.')} "${e.textContent.trim().slice(0, 30)}"`).join(', ')}`;
}

/** Runs in the page: the words in every window and menu, each opened in turn. */
async function inWindows(view) {
  const found = [];
  for (const box of view.querySelectorAll('dialog, [popover]')) {
    if (box.matches(':popover-open') || box.open) continue;
    try { box.matches('dialog') ? box.showModal() : box.showPopover(); } catch { continue; }
    await new Promise((done) => setTimeout(done, 30));
    for (const animation of box.getAnimations({ subtree: true })) try { animation.finish(); } catch { /* one without an end */ }
    found.push(...splitWords(box).map((text) => `${text}, open ${box.id || box.className}`));
    box.matches('dialog') ? box.close() : box.hidePopover();
  }
  return found;
}

const [share, of] = (process.env.SHARE || '1/1').split('/').map(Number);
const jobs = [
  ...list('PAGES', PAGES).flatMap((path) => sizes.map((size) => ({ name: `/${path}`, path, size }))),
  ...list('DEMO', DEMO).filter(Boolean).flatMap((view) => sizes.map((size) => ({ name: `demo#${view}`, view, size })))
].filter((_, i) => i % of === share - 1);

const [site, browser] = await Promise.all([startSite(), launch()]);
const demo = new URL('../demo/index.html', import.meta.url).href;
let failed = 0;
let views = 0;
async function visit({ name, path, view, size }) {
  const page = await browser.page({ width: widths[0], height: 900 });
  try {
    await page.open(view ? `${demo}#${view}` : `${site.url}/${path}?theme=${theme}&scheme=dark&size=${size}`);
    if (view) await page.js(`(() => { const d = document.documentElement.dataset; d.wuiTheme = '${theme}'; d.wuiScheme = 'dark'; d.wuiSize = '${size}'; })()`);
    const root = view ? `document.querySelector('[data-view="${view}"]')` : 'document.body';
    await page.until(`!!${root} && !document.querySelector('[data-wui]:not([data-wui-ready]):not([data-wui=none])')`).catch(() => {});
    for (const width of widths) {
      await page.call('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
      await page.js('new Promise((done) => requestAnimationFrame(() => setTimeout(done, 120)))');
      const wrong = await page.js(`(async () => { const splitWords = ${splitWords}; const inWindows = ${inWindows}; const sideways = ${sideways};
        const wide = sideways();
        const words = [...splitWords(${root}), ...(${view ? 'false' : 'true'} ? splitWords(document.querySelector('.wui-top') ?? document.createElement('div')) : []), ...await inWindows(${root})];
        return [...(wide ? [wide] : []), ...words]; })()`);
      views++;
      if (!wrong.length) continue;
      failed++;
      console.log(`FAIL  ${name} size ${size} at ${width}\n      ${wrong.slice(0, 8).join('\n      ')}${wrong.length > 8 ? `\n      and ${wrong.length - 8} more` : ''}`);
      if (folder) await page.shot(`${folder}/${name.replace(/[^a-z]+/gi, '-')}-${size}-${width}.png`, { full: true });
    }
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name} size ${size}\n      ${String(error.message).split('\n')[0]}`);
  } finally {
    await page.close();
  }
}

/** One long address in the usual boxes must be cut there, not push the page sideways. */
async function longWords(size) {
  const page = await browser.page({ width: 360, height: 800 });
  try {
    await page.open(`${site.url}/parts?theme=${theme}&size=${size}`);
    const word = 'https://example.com/' + 'a1b2c3d4'.repeat(10);
    await page.html(`<div class="wui-stack" id="here"><p>${word}</p><div class="wui-grid"><div class="wui-card"><div class="wui-card-head"><h3>${word}</h3></div><div class="wui-card-body">${word}</div></div></div><div class="wui-alert">${word}</div><dl class="wui-items"><div class="wui-setting"><span>Address</span><span>${word}</span></div></dl><div class="wui-row"><span class="wui-badge">${word}</span></div></div>`);
    const wide = await page.js(`(${sideways})()`);
    views++;
    if (wide) { failed++; console.log(`FAIL  a long address, size ${size} at 360\n      ${wide}`); }
  } finally {
    await page.close();
  }
}

try {
  const queue = [...jobs];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) await visit(next);
  }));
  if (share === of) for (const size of sizes) await longWords(size);
  console.log(failed ? `${failed} of ${views} views failed` : `all ${views} views passed`);
} finally {
  await sleep(100);
  await browser.close();
  await site.stop();
}
process.exitCode = failed ? 1 : 0;
