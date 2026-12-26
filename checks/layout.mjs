// npm run check:layout : breakpoints, containers, both grids, gutters, z-index and every group of utilities, by real
// computed geometry at several widths, in light and dark. Build the kit and the gallery first.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { launch, sleep } from './browser.mjs';
import { startSite } from './site.mjs';

const WIDTHS = [400, 600, 800, 1100, 1300, 1600];
const NAMES = ['xs', 'sm', 'md', 'lg', 'xl', '2xl'];
const FROM = [0, 576, 768, 1024, 1280, 1536];
const MAX = [0, 540, 720, 960, 1200, 1440];
const at = (width) => FROM.filter((from) => width >= from).length - 1;
const near = (got, want, what, by = 1) => assert.ok(Math.abs(got - want) <= by, `${what}: ${got}, not ${want}`);

const site = await startSite();
const browser = await launch();
let failed = 0;
let passed = 0;

/** A page of its own for each check: the kit's stylesheet and nothing around what is measured. */
async function check(name, run, { path = 'layout', width = 1300, scheme = 'light' } = {}) {
  const page = await browser.page({ width, height: 900 });
  try {
    await page.open(`${site.url}/${path}?scheme=${scheme}`);
    await run(page);
    assert.deepEqual(page.complaints, []);
    passed++;
    console.log(`  ok  ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n      ${error.message.split('\n').join('\n      ')}`);
  } finally {
    await page.close();
  }
}

/** Replaces the body with the markup, so widths are those of the window. */
const sandbox = (page, markup) => page.html(`<body class="wui">${markup}</body>`, 'body');
const rects = (page, selector) => page.js(`[...document.querySelectorAll(${JSON.stringify(selector)})].map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })`);
const style = (page, selector, property) => page.js(`getComputedStyle(document.querySelector(${JSON.stringify(selector)})).getPropertyValue(${JSON.stringify(property)})`);
const times = (n, html) => Array.from({ length: n }, (_, i) => html(i)).join('');
const resize = async (page, width) => {
  await page.call('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
  await sleep(60);
};

await check('the breakpoints: one name shows at each width, on the Layout page', async (page) => {
  for (const width of WIDTHS) {
    await resize(page, width);
    assert.deepEqual(await page.js("[...document.querySelectorAll('#at [data-at]')].filter((e) => e.checkVisibility()).map((e) => e.dataset.at)"), [NAMES[at(width)]], `at ${width}`);
  }
});

await check('containers: widest width per breakpoint, fluid and from a breakpoint', async (page) => {
  const kinds = ['wui-container', ...NAMES.slice(1).map((n) => `wui-${n}:container`), 'wui-container-fluid'];
  await sandbox(page, kinds.map((k) => `<div class="${k}"><div>x</div></div>`).join(''));
  for (const width of WIDTHS) {
    await resize(page, width);
    const got = await page.js("[...document.body.children].map((e) => [e.getBoundingClientRect().width, e.getBoundingClientRect().x, e.firstElementChild.getBoundingClientRect().width])");
    kinds.forEach((kind, i) => {
      const from = i === 0 ? 1 : i === kinds.length - 1 ? 99 : i;
      const want = at(width) >= from ? MAX[at(width)] : width;
      near(got[i][0], want, `${kind} at ${width}`);
      near(got[i][1], (width - want) / 2, `${kind} is centred at ${width}`);
      near(got[i][2], want - 24, `${kind} padding at ${width}`);
    });
  }
});

await check('12 columns: every span, offset, shares, automatic width and row columns', async (page) => {
  await sandbox(page, times(12, (i) => `<div class="wui-cols" data-span="${i + 1}"><div class="wui-col-${i + 1}">a</div>${i < 11 ? `<div class="wui-col-${11 - i}">b</div>` : ''}</div>`)
    + times(11, (i) => `<div class="wui-cols" data-off="${i + 1}"><div class="wui-col-1 wui-offset-${i + 1}">a</div></div>`)
    + `<div class="wui-cols" id="share"><div class="wui-col">a</div><div class="wui-col">b</div><div class="wui-col-auto">short</div></div>`
    + times(6, (i) => `<div class="wui-cols wui-row-cols-${i + 1}" data-rows="${i + 1}">${times(7, () => '<div>x</div>')}</div>`));
  for (const width of [400, 1100]) {
    await resize(page, width);
    const gap = 24;
    for (let n = 1; n <= 12; n++) {
      const got = await rects(page, `[data-span="${n}"] > *`);
      near(got[0].w, (width + gap) * n / 12 - gap, `col-${n} at ${width}`);
      if (n < 12) {
        near(got[1].y, got[0].y, `col-${n} + col-${12 - n} share a line`);
        near(got[1].x + got[1].w, width, `col-${n} + col-${12 - n} fill the row`);
      }
    }
    for (let n = 1; n < 12; n++) near((await rects(page, `[data-off="${n}"] > *`))[0].x, (width + gap) * n / 12, `offset-${n} at ${width}`);
    const share = await rects(page, '#share > *');
    near(share[0].w, share[1].w, 'two shares are equal');
    assert.ok(share[2].w < 80 && Math.abs(share[2].x + share[2].w - width) <= 1, 'col-auto takes its content');
    for (let n = 1; n <= 6; n++) {
      const got = await rects(page, `[data-rows="${n}"] > *`);
      near(got[0].w, (width + gap) / n - gap, `row-cols-${n}`);
      assert.equal(new Set(got.map((r) => Math.round(r.y))).size, Math.ceil(7 / n), `row-cols-${n} lines`);
    }
  }
});

await check('12 columns by breakpoint: spans, offsets and row columns change at their widths', async (page) => {
  await sandbox(page, NAMES.slice(1).map((n) => `<div class="wui-cols" data-at="${n}"><div class="wui-col-12 wui-${n}:col-3 wui-${n}:offset-6">a</div></div><div class="wui-cols wui-${n}:row-cols-4" data-rows="${n}"><div>a</div></div>`).join(''));
  for (const width of WIDTHS) {
    await resize(page, width);
    for (const [i, n] of NAMES.slice(1).entries()) {
      const on = at(width) > i;
      const [col] = await rects(page, `[data-at="${n}"] > *`);
      near(col.w, on ? (width + 24) / 4 - 24 : width, `${n}:col-3 at ${width}`);
      near(col.x, on ? (width + 24) / 2 : 0, `${n}:offset-6 at ${width}`);
      near((await rects(page, `[data-rows="${n}"] > *`))[0].w, on ? (width + 24) / 4 - 24 : width, `${n}:row-cols-4 at ${width}`);
    }
  }
});

await check('gutters: every step, across and down, by breakpoint, and they follow the size', async (page) => {
  const row = (cls, id) => `<div class="wui-cols ${cls}" id="${id}">${times(3, () => '<div class="wui-col-6"><div>x</div></div>')}</div>`;
  await sandbox(page, times(13, (n) => row(`wui-g-${n}`, `g${n}`) + row(`wui-gx-${n}`, `x${n}`) + row(`wui-gy-${n}`, `y${n}`)) + row('wui-g-1 wui-md:g-4 wui-xl:g-8', 'grow') + row('wui-gap-0 wui-g-4', 'none')
    + `<div data-wui-size="xl">${row('', 'big')}</div>`);
  const gaps = async (id) => { const [a, b, c] = await rects(page, `#${id} > *`); return [b.x - a.x - a.w, c.y - a.y - a.h, a.w]; };
  for (let n = 0; n <= 12; n++) {
    for (const [id, x, y] of [[`g${n}`, n * 4, n * 4], [`x${n}`, n * 4, 0], [`y${n}`, 24, n * 4]]) {
      const [gx, gy, w] = await gaps(id);
      near(gx, x, `${id} across`);
      near(gy, y, `${id} down`);
      near(w, (1300 + x) / 2 - x, `${id} widths follow the gutter`);
    }
  }
  for (const [width, want] of [[400, 4], [800, 16], [1300, 32]]) {
    await resize(page, width);
    near((await gaps('grow'))[0], want, `g-1 md:g-4 xl:g-8 at ${width}`);
  }
  assert.ok((await gaps('big'))[0] > 30, 'gutters grow with data-wui-size');
});

await check('equal columns move to a new line rather than cut a word, unless told they may be narrow', async (page) => {
  const row = (id, cls) => `<div class="wui-cols wui-g-2" id="${id}">${times(6, () => `<div class="${cls}">Administration</div>`)}</div>`;
  await sandbox(page, row('kept', 'wui-col') + row('cut', 'wui-col wui-min-w-0'));
  await resize(page, 360);
  const lines = (id) => page.js(`[...document.querySelectorAll('#${id} > *')].map((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getClientRects().length; })`);
  assert.deepEqual(await lines('kept'), [1, 1, 1, 1, 1, 1]);
  assert.ok((await lines('cut')).every((n) => n > 1), 'wui-min-w-0 keeps them on one row');
  assert.ok(await page.js('document.documentElement.scrollWidth <= innerWidth'));
});

await check('order, alignment, a forced new line and nesting', async (page) => {
  const order = await rects(page, '#g-order > *');
  assert.ok(order[2].x < order[1].x && order[1].x < order[0].x, 'last, plain, first');
  const align = await rects(page, '#g-align > *');
  near(align[1].y + align[1].h, align[0].y + align[0].h, 'align-items-end');
  near(align[2].y, align[0].y, 'align-self-start');
  const row = (await rects(page, '#g-align'))[0];
  near(align[0].x - row.x, row.x + row.w - align[2].x - align[2].w, 'justify-content-center');
  const [outer] = await rects(page, '#g-nest');
  const inner = await rects(page, '#g-nest .wui-cols > *');
  near(inner[1].x + inner[1].w, outer.x + outer.w, 'the nested row ends where the row does');
  near(inner[0].w, inner[1].w, 'nested halves');
});

await check('CSS grid: spans, starts, unclassed children and rows', async (page) => {
  await sandbox(page, `<div class="wui-cssgrid">${times(11, (i) => `<div class="wui-g-col-${i + 1}" data-span="${i + 1}">x</div>`)}<div class="wui-g-col-12" data-span="12">x</div></div>`
    + `<div class="wui-cssgrid">${times(11, (i) => `<div class="wui-g-start-${i + 1}" data-start="${i + 1}">x</div>`)}</div>`
    + `<div class="wui-cssgrid" id="auto">${times(13, () => '<div>x</div>')}</div>`
    + `<div class="wui-cssgrid wui-grid-rows-3 wui-gap-0" id="rows"><div class="wui-h-100">x</div></div>`);
  const track = (1300 - 11 * 24) / 12;
  for (let n = 1; n <= 12; n++) near((await rects(page, `[data-span="${n}"]`))[0].w, track * n + 24 * (n - 1), `g-col-${n}`);
  for (let n = 1; n <= 11; n++) near((await rects(page, `[data-start="${n}"]`))[0].x, (track + 24) * (n - 1), `g-start-${n}`);
  const auto = await rects(page, '#auto > *');
  near(auto[0].w, track, 'a child with no class is one track');
  near(auto[12].y - auto[0].y - auto[0].h, 24, 'the gap between rows');
  assert.equal((await style(page, '#rows', 'grid-template-rows')).split(' ').length, 3);
});

await check('CSS grid follows its own width, not the window', async (page) => {
  for (const [width, resp, half] of [[600, 2, 2], [1100, 3, 2], [1600, 3, 2]]) {
    await resize(page, width);
    const perLine = async (id) => { const got = await rects(page, `#${id} > *`); return got.filter((r) => Math.abs(r.y - got[0].y) < 1).length; };
    assert.equal(await perLine('c-resp'), resp, `the whole row at ${width}`);
    assert.equal(await perLine('c-half'), half, `half a row at ${width}`);
    assert.equal(await perLine('c-three'), 3);
  }
  await sandbox(page, NAMES.slice(1).map((n) => `<div class="wui-cssgrid" data-at="${n}"><div class="wui-g-col-12 wui-${n}:g-col-3 wui-${n}:g-start-4">x</div></div>`).join(''));
  for (const width of WIDTHS) {
    await resize(page, width);
    for (const [i, n] of NAMES.slice(1).entries()) {
      const track = (width - 264) / 12;
      const [col] = await rects(page, `[data-at="${n}"] > *`);
      near(col.w, at(width) > i ? track * 3 + 48 : width, `${n}:g-col-3 at ${width}`);
      near(col.x, at(width) > i ? (track + 24) * 3 : 0, `${n}:g-start-4 at ${width}`);
    }
  }
});

await check('z-index: one scale, and the kit\'s own overlays use it', async (page) => {
  const levels = { menu: 1000, sticky: 1010, fixed: 1020, drawer: 1030, dialog: 1040, popover: 1050, tooltip: 1060, toast: 1070 };
  await sandbox(page, Object.keys(levels).map((n) => `<div class="wui-position-relative wui-z-${n}" id="${n}">x</div>`).join('') + times(3, (i) => `<div class="wui-position-relative wui-z-${i + 1}" id="low${i + 1}">x</div>`)
    + '<div class="wui-position-relative wui-z-n1" id="under">x</div><div class="wui-toasts"></div><div class="wui-overlay" hidden></div><div class="wui-loading"></div><div class="wui-dock"></div><div class="wui-fab"></div><div class="wui-fixed-top" id="ft">x</div><div class="wui-sticky-top" id="st">x</div><div class="wui-arrange" data-editing><div class="wui-arrange-bar" id="bar">x</div></div>');
  const z = async (selector) => Number(await style(page, selector, 'z-index'));
  for (const [name, want] of Object.entries(levels)) assert.equal(await z('#' + name), want, name);
  for (const i of [1, 2, 3]) assert.equal(await z('#low' + i), i);
  assert.equal(await z('#under'), -1);
  assert.deepEqual([await z('.wui-toasts'), await z('.wui-overlay'), await z('.wui-loading'), await z('.wui-dock'), await z('.wui-fab'), await z('#ft'), await z('#st')], [1070, 1040, 1071, 1020, 1010, 1020, 1010]);
  assert.equal(await z('#bar'), 999, 'the arrange bar stays under a sticky header and open lists');
});

// Each row: the classes of the parent, the classes of the element, the property and what it computes to.
const SAMPLES = [
  ['', 'wui-d-none', 'display', 'none'], ['', 'wui-d-inline-grid', 'display', 'inline-grid'], ['', 'wui-d-table-cell', 'display', 'table-cell'], ['', 'wui-d-contents', 'display', 'contents'], ['', 'wui-d-flow-root', 'display', 'flow-root'],
  ['', 'wui-flex-fill', 'flex', '1 1 auto'], ['', 'wui-flex-column-reverse', 'flex-direction', 'column-reverse'], ['', 'wui-flex-grow-1', 'flex-grow', '1'], ['', 'wui-flex-shrink-0', 'flex-shrink', '0'], ['', 'wui-flex-wrap-reverse', 'flex-wrap', 'wrap-reverse'],
  ['', 'wui-justify-content-evenly', 'justify-content', 'space-evenly'], ['', 'wui-justify-items-center', 'justify-items', 'center'], ['', 'wui-justify-self-end', 'justify-self', 'end'],
  ['', 'wui-align-items-baseline', 'align-items', 'baseline'], ['', 'wui-align-content-around', 'align-content', 'space-around'], ['', 'wui-align-self-stretch', 'align-self', 'stretch'], ['', 'wui-place-items-end', 'place-items', 'end'],
  ['', 'wui-grid-cols-fill', 'grid-column', '1 / -1'], ['', 'wui-grid-auto-flow-dense', 'grid-auto-flow', 'dense'], ['', 'wui-order-last', 'order', '6'], ['', 'wui-order-first', 'order', '-1'],
  ['', 'wui-m-5', 'margin-top', '20px'], ['', 'wui-my-2', 'margin-bottom', '8px'], ['', 'wui-ms-n2', 'margin-left', '-8px'], ['', 'wui-me-12', 'margin-right', '48px'], ['', 'wui-p-3', 'padding-top', '12px'], ['', 'wui-px-6', 'padding-left', '24px'], ['', 'wui-pe-1', 'padding-right', '4px'],
  ['', 'wui-gap-7', 'row-gap', '28px'], ['', 'wui-row-gap-2', 'row-gap', '8px'], ['', 'wui-column-gap-9', 'column-gap', '36px'],
  ['wui-space-x-4', '', 'margin-right', '16px'], ['wui-space-y-4', '', 'margin-bottom', '16px'], ['wui-divide-x', ':last', 'border-left-width', '1px'], ['wui-divide-y', ':last', 'border-top-width', '1px'], ['wui-divide-y', '', 'border-top-width', '0px'],
  ['', 'wui-w-50', 'width', '650px'], ['', 'wui-w-6', 'width', '96px'], ['', 'wui-h-fit', 'height', '24px'], ['', 'wui-min-w-0', 'min-width', '0px'], ['', 'wui-max-h-100', 'max-height', '100%'], ['', 'wui-vw-100', 'width', '1300px'], ['', 'wui-min-vh-100', 'min-height', '900px'], ['', 'wui-dvh-100', 'height', '900px'],
  ['', 'wui-text-center', 'text-align', 'center'], ['', 'wui-text-uppercase', 'text-transform', 'uppercase'], ['', 'wui-text-nowrap', 'text-wrap-mode', 'nowrap'], ['', 'wui-text-balance', 'text-wrap-style', 'balance'], ['', 'wui-text-break', 'overflow-wrap', 'break-word'],
  ['', 'wui-fs-xs', 'font-size', '12px'], ['', 'wui-text-md', 'line-height', '24px'], ['', 'wui-fw-semibold', 'font-weight', '600'], ['', 'wui-fst-italic', 'font-style', 'italic'], ['', 'wui-lh-1', 'line-height', '16px'], ['', 'wui-font-tabular-nums', 'font-variant-numeric', 'tabular-nums'],
  ['', 'wui-text-decoration-line-through', 'text-decoration-line', 'line-through'], ['', 'wui-underline-offset-2', 'text-underline-offset', '4px'], ['', 'wui-underline-thickness-4', 'text-decoration-thickness', '4px'],
  ['', 'wui-align-text-bottom', 'vertical-align', 'text-bottom'], ['', 'wui-ratio-16x9', 'aspect-ratio', '16 / 9'], ['', 'wui-float-start', 'float', 'inline-start'], ['', 'wui-object-fit-scale', 'object-fit', 'scale-down'], ['', 'wui-opacity-25', 'opacity', '0.25'],
  ['', 'wui-overflow-x-auto', 'overflow-x', 'auto'], ['', 'wui-contains-inline', 'container-type', 'inline-size'], ['', 'wui-position-sticky', 'position', 'sticky'], ['', 'wui-position-absolute wui-end-0', 'right', '0px'],
  ['', 'wui-border', 'border-top-width', '1px'], ['', 'wui-border wui-border-4', 'border-left-width', '4px'], ['', 'wui-border wui-border-0', 'border-top-width', '0px'], ['', 'wui-border-start', 'border-left-width', '1px'],
  ['', 'wui-rounded-0', 'border-top-left-radius', '0px'], ['', 'wui-rounded-circle', 'border-top-left-radius', '50%'], ['', 'wui-rounded-end-pill', 'border-top-right-radius', '1584px'],
  ['', 'wui-visible', 'visibility', 'visible'], ['', 'wui-invisible', 'visibility', 'hidden'], ['', 'wui-user-select-all', 'user-select', 'all'], ['', 'wui-pe-none', 'pointer-events', 'none'],
  ['', 'wui-transition-none', 'transition-property', 'none'], ['', 'wui-animation-none', 'animation-name', 'none'], ['', 'wui-animation-shake', 'animation-name', 'wui-shake'], ['', 'wui-animation-pop', 'animation-name', 'wui-pop'],
  ['', 'wui-text-truncate', 'text-overflow', 'ellipsis'], ['', 'wui-visually-hidden', 'width', '1px'], ['', 'wui-vr', 'width', '1px'], ['', 'wui-fixed-bottom', 'bottom', '0px'], ['', 'wui-sticky-bottom', 'position', 'sticky'],
  ['', 'wui-link-icon', 'display', 'inline-flex'], ['', 'wui-hstack', 'flex-direction', 'row'], ['', 'wui-vstack', 'flex-direction', 'column']
];
// Colours: the class, the property and the same colour written by hand.
const mix = (colour, share, other = 'var(--wui-surface)') => `color-mix(in oklab, ${colour} ${share}%, ${other})`;
const COLOURS = [
  ['wui-fg-success', 'color', mix('var(--wui-success)', 78, 'var(--wui-ink)')], ['wui-fg-muted', 'color', 'var(--wui-muted)'], ['wui-fg-emphasis-danger', 'color', mix('var(--wui-danger)', 50, 'var(--wui-ink)')], ['wui-fg-contrast-warning', 'color', 'var(--wui-on-warning)'],
  ['wui-fg-info wui-fg-opacity-50', 'color', mix(mix('var(--wui-info)', 78, 'var(--wui-ink)'), 50, 'transparent')],
  ['wui-bg-primary', 'background-color', 'var(--wui-accent)'], ['wui-bg-page', 'background-color', 'var(--wui-page)'], ['wui-bg-subtle-second', 'background-color', mix('var(--wui-second)', 13)], ['wui-bg-muted-info', 'background-color', mix('var(--wui-info)', 26)],
  ['wui-bg-danger wui-bg-opacity-25', 'background-color', mix('var(--wui-danger)', 25, 'transparent')],
  ['wui-border wui-border-success', 'border-top-color', 'var(--wui-success)'], ['wui-border wui-border-subtle-danger', 'border-top-color', mix('var(--wui-danger)', 45)], ['wui-border', 'border-top-color', 'var(--wui-line)'], ['wui-border wui-border-ink wui-border-opacity-50', 'border-top-color', mix('var(--wui-ink)', 50, 'transparent')],
  ['wui-success wui-theme-contrast', 'background-color', 'var(--wui-success)'], ['wui-danger wui-theme-subtle', 'background-color', mix('var(--wui-danger)', 13)], ['wui-info wui-theme-muted', 'background-color', mix('var(--wui-info)', 21)], ['wui-warning wui-theme-border', 'border-top-color', mix('var(--wui-warning)', 45)],
  ['wui-underline-info', 'text-decoration-color', mix('var(--wui-info)', 78, 'var(--wui-ink)')]
];

for (const scheme of ['light', 'dark']) {
  await check(`utilities of every group compute what they say (${scheme})`, async (page) => {
    await sandbox(page, SAMPLES.map(([parent, cls], i) => `<div class="${parent}" data-n="${i}">${parent ? `<div></div><div></div>` : `<div class="${cls}">x</div>`}</div>`).join(''));
    const bad = [];
    for (const [i, [parent, cls, property, want]] of SAMPLES.entries()) {
      const selector = `[data-n="${i}"] > :${parent && cls === ':last' ? 'last' : 'first'}-child`;
      const got = await style(page, selector, property);
      if (got !== want) bad.push(`${parent} ${cls} ${property}: ${got}, not ${want}`);
    }
    assert.deepEqual(bad, []);
  }, { path: 'utilities', scheme });

  await check(`colour utilities and shadows follow the theme (${scheme})`, async (page) => {
    await sandbox(page, COLOURS.map(([cls]) => `<div class="${cls}">x</div>`).join('') + '<div class="wui-shadow-lg" id="s1">x</div><div class="wui-shadow-lg wui-shadow-danger" id="s2">x</div><div class="wui-shadow-lg wui-shadow-opacity-25" id="s3"><div class="wui-shadow-lg">x</div></div>');
    const bad = await page.js(`(() => ${JSON.stringify(COLOURS)}.flatMap(([cls, property, same], i) => {
      const e = document.body.children[i];
      const probe = document.createElement('div');
      probe.className = cls.split(' ').filter((c) => !c.startsWith('wui-fg') && !c.startsWith('wui-bg') && !c.startsWith('wui-border') && !c.startsWith('wui-theme') && !c.startsWith('wui-underline')).join(' ');
      probe.style.setProperty(property, same);
      document.body.append(probe);
      const [got, want] = [getComputedStyle(e)[property.replace(/-./g, (m) => m[1].toUpperCase())], getComputedStyle(probe).getPropertyValue(property)];
      probe.remove();
      return got === want ? [] : [cls + ' ' + property + ': ' + got + ', not ' + want];
    }))()`);
    assert.deepEqual(bad, []);
    const shadow = (id) => style(page, id, 'box-shadow');
    const [plain, red, faint, child] = [await shadow('#s1'), await shadow('#s2'), await shadow('#s3'), await shadow('#s3 > *')];
    assert.ok(plain !== 'none' && plain !== red && plain !== faint, 'colour and strength change the shadow');
    assert.equal(child, plain, 'the strength of a shadow is not passed on');
  }, { path: 'utilities', scheme });
}

await check('light and dark give different colours', async (page) => {
  await sandbox(page, '<div class="wui-color-scheme-light"><div class="wui-bg-surface wui-fg-body" id="l">x</div></div><div class="wui-color-scheme-dark"><div class="wui-bg-surface wui-fg-body" id="d">x</div></div>');
  assert.notEqual(await style(page, '#l', 'background-color'), await style(page, '#d', 'background-color'));
  assert.notEqual(await style(page, '#l', 'color'), await style(page, '#d', 'color'));
}, { path: 'utilities' });

await check('utilities by breakpoint, and stacks by the width of their box', async (page) => {
  const groups = [['d-none', 'display', 'none'], ['flex-row-reverse', 'flex-direction', 'row-reverse'], ['justify-content-center', 'justify-content', 'center'], ['order-3', 'order', '3'], ['m-4', 'margin-top', '16px'], ['p-4', 'padding-top', '16px'], ['gap-4', 'row-gap', '16px'], ['float-end', 'float', 'inline-end'], ['object-fit-cover', 'object-fit', 'cover'], ['text-end', 'text-align', 'end'], ['grid-cols-4', 'grid-column', 'auto'], ['align-self-center', 'align-self', 'center'], ['sticky-top', 'position', 'sticky']];
  await sandbox(page, NAMES.slice(1).map((n) => groups.map(([cls]) => `<div><div class="wui-${n}:${cls}" data-u="${n} ${cls}">x</div></div>`).join('')).join('') + '<div class="wui-stack-container" id="box"><div class="wui-md:hstack wui-vstack" id="stack"><i>a</i><i>b</i></div></div>');
  for (const width of [400, 600, 800, 1100, 1300, 1600]) {
    await resize(page, width);
    const bad = [];
    for (const [i, n] of NAMES.slice(1).entries()) {
      for (const [cls, property, want] of groups) {
        if (cls === 'grid-cols-4') continue;
        const got = await style(page, `[data-u="${n} ${cls}"]`, property);
        if ((got === want) !== (at(width) > i)) bad.push(`${n}:${cls} at ${width}: ${got}`);
      }
    }
    assert.deepEqual(bad, []);
    assert.equal(await style(page, '#stack', 'flex-direction'), width >= 768 ? 'row' : 'column', `stack at ${width}`);
  }
  await resize(page, 1600);
  await page.js("document.querySelector('#box').style.setProperty('width', '500px')");
  assert.equal(await style(page, '#stack', 'flex-direction'), 'column', 'a narrow box in a wide window');
}, { path: 'utilities' });

await check('right to left: starts and ends change sides', async (page) => {
  await page.js("document.documentElement.dir = 'rtl'");
  await sandbox(page, '<div class="wui-cols"><div class="wui-col-3 wui-offset-3" id="off">x</div></div><div class="wui-d-flex"><div class="wui-ms-12 wui-ps-3" id="ms">x</div></div>'
    + '<div class="wui-position-relative wui-w-50 wui-h-fit" id="box"><div class="wui-position-absolute wui-start-50 wui-translate-middle-x" id="mid">mid</div></div>');
  const [off] = await rects(page, '#off');
  near(1300 - off.x - off.w, (1300 + 24) / 4, 'the offset is on the right');
  const [ms] = await rects(page, '#ms');
  near(1300 - ms.x - ms.w, 48, 'ms is on the right');
  assert.equal(await style(page, '#ms', 'padding-right'), '12px');
  const [box, mid] = [(await rects(page, '#box'))[0], (await rects(page, '#mid'))[0]];
  near(mid.x + mid.w / 2, box.x + box.w / 2, 'translate-middle centres from the right too');
});

// Elements are made one by one: the pages take no HTML from strings.
const BUILD = "const el = (cls, ...kids) => { const e = document.createElement('div'); e.className = cls; e.append(...kids); return e; }; const many = (n, cls) => Array.from({ length: n }, () => el(cls, 'x'));";
const SIZES = ['xs', 'sm', 'md', 'lg', 'xl'];

await check('wide gutters in narrow windows never widen the page, at every size', async (page) => {
  await sandbox(page, '<div id="host"></div>');
  for (const width of [320, 361, 577]) {
    await resize(page, width);
    for (const size of SIZES) {
      for (const g of ['wui-g-0', 'wui-g-6', 'wui-g-12', 'wui-gx-12']) {
        const over = await page.js(`(() => { ${BUILD}
          const all = el('wui-container', el('wui-cols ${g}', ...many(12, 'wui-col-1')), el('wui-cols ${g}', el('wui-col-3 wui-offset-9', 'x')),
            el('wui-cssgrid ${g}', ...many(12, '')), el('wui-cols ${g}', el('wui-col-6', el('wui-cssgrid ${g}', el('wui-g-col-12', 'x')))));
          all.dataset.wuiSize = '${size}';
          host.replaceChildren(all);
          const edge = host.getBoundingClientRect().right;
          return [document.documentElement.scrollWidth - innerWidth, ...[...host.querySelectorAll('.wui-cssgrid > *')].map((e) => Math.round(e.getBoundingClientRect().right - edge)).filter((d) => d > 0)]; })()`);
        assert.deepEqual(over, [0], `${width}px, ${size}, ${g}`);
      }
    }
  }
});

await check('sizes XS to XL: spacing, gutters, widths and container padding follow', async (page) => {
  await sandbox(page, SIZES.map((size) => `<div data-wui-size="${size}"><div class="wui-p-3 wui-mb-4 wui-w-6" data-n="${size}">x</div><div class="wui-cols wui-g-2" data-g="${size}"><div class="wui-col-6">a</div><div class="wui-col-6">b</div></div><div class="wui-container" data-c="${size}">x</div></div>`).join(''));
  const got = [];
  for (const size of SIZES) {
    const unit = parseFloat(await style(page, `[data-n="${size}"]`, 'padding-top')) / 3;
    near(parseFloat(await style(page, `[data-n="${size}"]`, 'margin-bottom')), unit * 4, `${size} margin`, 0.1);
    near((await rects(page, `[data-n="${size}"]`))[0].w, unit * 24, `${size} width`, 0.1);
    near(parseFloat(await style(page, `[data-g="${size}"]`, 'column-gap')), unit * 2, `${size} gutter`, 0.1);
    near(parseFloat(await style(page, `[data-c="${size}"]`, 'padding-left')), unit * 3, `${size} container`, 0.1);
    got.push(unit);
  }
  assert.ok(got.every((unit, i) => i === 0 || unit >= got[i - 1]) && got[0] < got[2] && got[2] < got[4], `XS is tighter than M, XL roomier: ${got}`);
});

await check('a utility wins over every component of the kit', async (page) => {
  await sandbox(page, '<div id="host"></div>');
  const css = readFileSync(new URL(`../kit/themes/weblogic-ui/assets/wui/${JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version}/wui.css`, import.meta.url), 'utf8');
  // Class names of the layers below the utilities.
  const names = [...new Set([...css.slice(0, css.indexOf('@layer wui.utilities {')).matchAll(/\.(wui-[a-z0-9-]+)/g)].map((m) => m[1]))];
  assert.ok(names.length > 500, 'the component classes were found');
  const tests = [['wui-d-none', 'display', 'none'], ['wui-d-block', 'display', 'block'], ['wui-p-0', 'padding-top', '0px'], ['wui-m-0', 'margin-top', '0px'], ['wui-position-static', 'position', 'static'],
    ['wui-bg-transparent', 'background-color', 'rgba(0, 0, 0, 0)'], ['wui-text-end', 'text-align', 'end'], ['wui-rounded-0', 'border-top-left-radius', '0px'], ['wui-border-0', 'border-top-width', '0px'], ['wui-shadow-none', 'box-shadow', 'none']];
  const lost = await page.js(`${JSON.stringify(names)}.flatMap((name) => ['div', 'button'].flatMap((tag) => ${JSON.stringify(tests)}.flatMap(([utility, property, want]) => {
    const e = document.createElement(tag);
    e.className = name + ' ' + utility;
    host.replaceChildren(e);
    const s = getComputedStyle(e);
    const got = s.getPropertyValue(property);
    return got === want || s.animationName !== 'none' || s.transitionDuration !== '0s' ? [] : [name + ' ' + tag + ' ' + utility + ': ' + got];
  })))`);
  assert.deepEqual(lost, []);
});

await check('CSS grid: rows laid out in advance are equal', async (page) => {
  await sandbox(page, '<div class="wui-cssgrid wui-grid-rows-3 wui-g-0" id="rows"><div class="wui-g-col-12">x</div><div class="wui-g-col-12"><p>a</p><p>b</p><p>c</p></div><div class="wui-g-col-12">x</div></div>');
  const got = await rects(page, '#rows > *');
  near(got[0].h, got[1].h, 'the first row is as tall as the tallest');
  near(got[2].h, got[1].h, 'and the last');
});

await check('graded and softer colours, and every step of opacity', async (page) => {
  const steps = [10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90, 100];
  const each = (classes) => `<div>${classes.map((cls) => `<div class="${cls}">x</div>`).join('')}</div>`;
  await sandbox(page, each([1, 2, 3, 4].map((n) => `wui-fg-${n}`)) + each([1, 2, 3, 4].map((n) => `wui-bg-${n}`)) + each(steps.map((n) => `wui-fg-success wui-fg-opacity-${n}`))
    + each(steps.map((n) => `wui-bg-success wui-bg-opacity-${n}`)) + each(steps.map((n) => `wui-border wui-border-success wui-border-opacity-${n}`)) + each(['wui-border wui-border-subtle', 'wui-border', 'wui-border wui-border-emphasized']));
  const values = (i, property) => page.js(`[...document.body.children[${i}].children].map((e) => getComputedStyle(e).${property})`);
  for (const [i, property, count] of [[0, 'color', 4], [1, 'backgroundColor', 4], [2, 'color', 12], [3, 'backgroundColor', 12], [4, 'borderTopColor', 12], [5, 'borderTopColor', 3]]) {
    assert.equal(new Set(await values(i, property)).size, count, `${property} of group ${i}`);
  }
}, { path: 'utilities' });

await check('printing: chosen backgrounds print, and a dark area is printed light', async (page) => {
  await sandbox(page, '<div class="wui-bg-primary wui-fg-white" id="bg">x</div><div class="wui-success wui-theme-contrast" id="theme">x</div><div class="wui-color-scheme-dark" id="dark">x</div><div class="wui-d-none" id="none">x</div>');
  await page.call('Emulation.setEmulatedMedia', { media: 'print' });
  for (const id of ['bg', 'theme']) assert.equal(await style(page, '#' + id, 'print-color-adjust'), 'exact', id);
  assert.equal(await style(page, '#dark', 'color-scheme'), 'light');
  assert.equal(await style(page, '#none', 'display'), 'none');
}, { path: 'utilities' });

await check('right to left: floats, space between, dividers, corners and grid starts', async (page) => {
  await page.js("document.documentElement.dir = 'rtl'");
  await sandbox(page, '<div class="wui-d-flow-root"><div class="wui-float-start" id="float">x</div></div><div class="wui-space-x-4"><span id="space">a</span><span>b</span></div>'
    + '<div class="wui-d-flex wui-divide-x"><div>a</div><div id="divide">b</div></div><div class="wui-rounded-start" id="round">x</div><div class="wui-cssgrid"><div class="wui-g-start-1" id="start">x</div></div>');
  const [float] = await rects(page, '#float');
  near(float.x + float.w, 1300, 'float-start is on the right');
  assert.equal(await style(page, '#space', 'margin-left'), '16px');
  assert.equal(await style(page, '#divide', 'border-right-width'), '1px');
  assert.equal(await style(page, '#round', 'border-top-left-radius'), '0px');
  assert.notEqual(await style(page, '#round', 'border-top-right-radius'), '0px');
  const [start] = await rects(page, '#start');
  near(start.x + start.w, 1300, 'g-start-1 is on the right');
});

await check('both pages fit narrow and wide windows, in both schemes, and give their code', async (page) => {
  for (const path of ['layout', 'utilities']) {
    for (const scheme of ['light', 'dark']) {
      await page.open(`${site.url}/${path}?scheme=${scheme}`);
      for (const width of [360, 800, 1600]) {
        await resize(page, width);
        const over = await page.js("document.documentElement.scrollWidth - innerWidth");
        assert.ok(over <= 0, `${path} is ${over}px too wide at ${width}`);
      }
      const code = await page.js("[...document.querySelectorAll('[data-demo-code]')].map((e) => galleryCode(e))");
      assert.ok(code.length > 30 && code.every((text) => /wui-/.test(text) && !/data-demo|style=/.test(text)), `${path}: the code of ${code.length} examples`);
    }
  }
});

// What the pages and the guides name has to be in the stylesheet: a misspelt class does nothing and nobody notices.
await check('every class the pages and guides use is in the kit', async () => {
  const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
  const version = JSON.parse(read('package.json')).version;
  const css = read(`kit/themes/weblogic-ui/assets/wui/${version}/wui.css`);
  const known = new Set([...css.matchAll(/\.(wui-(?:[\w-]|\\:)+)/g)].map((m) => m[1].replaceAll('\\', '')));
  const missing = new Set();
  for (const file of ['gallery/themes/gallery/templates/layout.html', 'gallery/themes/gallery/templates/utilities.html']) {
    for (const [, list] of read(file).matchAll(/class="([^"]*)"/g)) for (const name of list.split(/\s+/)) if (name.startsWith('wui-') && !known.has(name)) missing.add(`${file}: ${name}`);
  }
  for (const file of ['docs/guide/layout.md', 'docs/guide/utilities.md']) {
    // "wui-gap-*" and "wui-bg-{tone}" are families, not classes; custom properties and data attributes are not classes either.
    for (const [name] of read(file).matchAll(/(?<!-)\bwui-(?:[a-z0-9]|[-:](?=[a-z0-9]))+(?![a-z0-9]|[-:][a-z0-9*{])/g)) if (!known.has(name) && !/^wui-(sm|md|lg|xl|2xl)$/.test(name)) missing.add(`${file}: ${name}`);
  }
  assert.deepEqual([...missing], []);
});

await browser.close();
await site.stop();
console.log(`\n${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
