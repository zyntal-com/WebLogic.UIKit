// npm run check : everything that has to work, in a real browser against a real WebLogic site.
import assert from 'node:assert/strict';
import { launch, sleep } from './browser.mjs';
import { startSite } from './site.mjs';

const THEMES = ['plainsong', 'ledger', 'linocut', 'marginalia', 'pebble', 'kiln', 'switchyard', 'broadside', 'glasshouse', 'telex', 'planroom', 'velvet', 'waymark', 'enamel', 'foldwork', 'uplink'];
const checks = {};
const check = (name, path, run, options) => { checks[name] = { path, run, options }; };
const focus = 'document.activeElement';
/** Starts counting the processor time of the page's main thread (all of it, or the named parts); the answer tells the milliseconds since. */
async function processor(page, parts = ['TaskDuration']) {
  await page.call('Performance.disable');
  await page.call('Performance.enable', { timeDomain: 'threadTicks' });
  const read = async () => (await page.call('Performance.getMetrics')).metrics.filter(({ name }) => parts.includes(name)).reduce((sum, { value }) => sum + value * 1000, 0);
  const from = await read();
  return async () => (await read()) - from;
}

for (const path of ['', 'order', 'setup', 'parts', 'menus', 'charts', 'house', 'common', 'network', 'icons', 'arrange', 'examples', 'sheet', 'editor', 'viewing', 'pictures', 'albums', 'folders', 'media', 'documents', 'codes', 'layout', 'utilities', 'windows', 'variants', 'content', 'fields', 'forms']) check(`no console or CSP complaints on /${path}`, path, async () => {});

check('contrast of text and controls in all 32 looks', 'sheet', async (page) => {
  const bad = await page.js(`(async () => {
    const canvas = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
    const rgb = (c) => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const light = (c) => rgb(c).map((v) => v / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const ratio = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const bad = [];
    for (const scheme of ['light', 'dark']) for (const theme of ${JSON.stringify(THEMES)}) {
      const box = document.createElement('div');
      box.dataset.wuiTheme = theme; box.dataset.wuiScheme = scheme;
      document.body.append(box);
      for (const tone of ['primary', 'second', 'success', 'warning', 'danger', 'info', 'neutral']) {
        const e = document.createElement('i'); e.className = 'wui-' + tone; e.style.transition = 'none'; box.append(e);
        const value = (v) => { e.style.color = v.startsWith('--') ? 'var(' + v + ')' : v; return getComputedStyle(e).color; };
        for (const [front, back, least] of [['--wui-on-tone', '--wui-tone', 4.5], ['--wui-on-tone', '--wui-tone-hover', 4.5], ['--wui-tone-text', '--wui-tone-soft', 4.5], ['--wui-tone-text', '--wui-tone-soft-hover', 4.5], ['--wui-tone-text', '--wui-surface', 4.5], ['--wui-tone', '--wui-surface', 3], ['--wui-tone', '--wui-page', 3],
          ...(tone === 'primary' ? [['--wui-ink', '--wui-page', 7], ['--wui-ink', '--wui-surface', 7], ['--wui-ink', '--wui-raised', 7], ['--wui-ink', '--wui-tone-soft', 7], ['--wui-muted', '--wui-page', 4.5], ['--wui-muted', '--wui-surface', 4.5], ['--wui-muted', '--wui-field', 4.5], ['--wui-field-line', '--wui-surface', 3], ['--wui-field-line', '--wui-field', 3]] : [])]) {
          const r = ratio(value(front), value(back));
          if (r < least) bad.push([theme, scheme, tone, front, 'on', back, r.toFixed(2), '<', least].join(' '));
        }
      }
      box.remove();
    }
    return bad;
  })()`);
  assert.equal(bad.length, 0, `${bad.length} too weak:\n${bad.join('\n')}`);
});

// The check above reads the themes' values. These two read what is drawn: every run of words and every kind of control,
// on the gallery's own pages, in all 32 looks. Words on pictures, gradients and inside drawings are not measured.
const LOOKS = `for (const theme of ${JSON.stringify(THEMES)}) for (const scheme of ['light', 'dark']) {
  document.documentElement.dataset.wuiTheme = theme; document.documentElement.dataset.wuiScheme = scheme;
  const look = theme + ' ' + scheme;
  await new Promise((done) => setTimeout(done, 30));
  finish();`;
const MEASURE = `const canvas = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true }), memo = new Map();
  const rgba = (c) => { if (!memo.has(c)) { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); const d = canvas.getImageData(0, 0, 1, 1).data; memo.set(c, [d[0], d[1], d[2], d[3] / 255]); } return memo.get(c); };
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]));
  const light = (c) => [0, 1, 2].map((i) => c[i] / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const ground = (e) => { const layers = []; for (let n = e; n; n = n.parentElement) { const s = getComputedStyle(n); if (/url\\(|gradient/.test(s.backgroundImage) && n !== document.body && n !== document.documentElement && s.backgroundRepeat !== 'no-repeat') return null; const c = rgba(s.backgroundColor); if (c[3]) layers.push(c); if (c[3] > 0.99) break; } return layers.reverse().reduce((under, c) => over(c, under), [255, 255, 255]); };
  const named = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '.' + [...e.classList].join('.'));
  const finish = () => document.getAnimations().forEach((a) => { if (a.effect.getComputedTiming().endTime !== Infinity) a.finish(); });`;
const settled = "!document.querySelector('[data-wui]:not([data-wui-ready])')";

for (const path of ['parts', 'variants', 'fields', 'network', 'common', 'windows', 'albums', 'shop/search', 'content', 'forms']) check(`contrast of the words drawn on /${path} in all 32 looks`, path, async (page) => {
  await page.until(settled, 20000);
  const bad = await page.js(`(async () => { ${MEASURE}
    const bad = new Map();
    // Left out: what is switched off, words that lie on a picture or on a piece that is beside them (the sliding
    // choice, the free places of a cabinet).
    const apart = ':disabled, [aria-disabled="true"], [inert], option, svg, .wui-card-overlay, .wui-front-panel, .wui-slide-choice, [data-wui="slide"] + *';
    ${LOOKS}
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let t = walker.nextNode(); t; t = walker.nextNode()) {
        const e = t.parentElement;
        if (!/[\\p{L}\\p{N}]/u.test(t.data) || e.closest(apart) || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
        const box = e.getBoundingClientRect(), s = getComputedStyle(e), ink = rgba(s.color);
        if (box.width < 3 || box.height < 3 || s.clipPath !== 'none' || !ink[3]) continue;
        let opacity = 1; for (let n = e; n; n = n.parentElement) opacity *= Number(getComputedStyle(n).opacity);
        const under = ground(e);
        if (!under || opacity < 0.9) continue;
        const size = parseFloat(s.fontSize), least = size >= 24 || (size >= 18.6 && Number(s.fontWeight) >= 700) ? 3 : 4.5;
        const r = ratio(over(ink, under), under);
        if (r < least) bad.set(named(e.parentElement) + ' > ' + named(e) + ' “' + t.data.trim().slice(0, 30) + '”', look + ' ' + r.toFixed(2) + ' < ' + least);
      }
    }
    return [...bad].map(([at, why]) => at + ': ' + why);
  })()`);
  assert.deepEqual(bad.slice(0, 20), [], `${bad.length} too weak`);
});

// A control that takes the focus gets an outline that stands 3 to 1 from what is behind it; another change of looks
// is not enough. Not measured: the handles of the two-handle slider, whose ring is on a part a script cannot read.
for (const path of ['parts', 'common', 'viewing', 'media', 'fields', 'variants', 'content', 'windows', 'forms', 'menus', 'layout']) check(`the focus shows on every kind of control on /${path} in all 32 looks`, path, async (page) => {
  await page.until(settled, 20000);
  const bad = await page.js(`(async () => { ${MEASURE}
    const kinds = new Map(), bad = new Map();
    for (const e of document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex="0"]')) {
      if (e.disabled || e.type === 'hidden' || !e.checkVisibility({ visibilityProperty: true })) continue;
      const key = [e.tagName, e.type, e.className, e.parentElement.className, e.hasAttribute('aria-current')].join('|');
      if (!kinds.has(key)) kinds.set(key, e);
    }
    // The ring may be drawn by the control, by what holds it or by a neighbour.
    const near = (e) => [e, e.parentElement, e.parentElement.parentElement, e.parentElement.parentElement?.parentElement, e.nextElementSibling, e.nextElementSibling?.firstElementChild, e.firstElementChild, ...e.parentElement.querySelectorAll(':scope > .wui-active, .wui-dial-knob, svg .ring, .wui-bars-row')].filter(Boolean);
    const PARTS = [null, '::before', '::after'];
    const drawn = (n, part) => { const s = getComputedStyle(n, part); return [s.outlineStyle, s.outlineWidth, s.outlineColor, s.outlineOffset].join(); };
    ${LOOKS}
      for (const e of kinds.values()) {
        document.activeElement.blur(); finish();
        const around = near(e), before = around.map((n) => PARTS.map((part) => drawn(n, part)));
        e.focus({ focusVisible: true, preventScroll: true }); finish();
        const at = named(e.parentElement) + ' > ' + named(e);
        if (document.activeElement !== e) {
          // Only what is out of reach on purpose may refuse: replaced by another control, or in a closed menu.
          if (!e.closest('[inert], [aria-hidden="true"]') && e.getBoundingClientRect().width) bad.set(at, look + ': does not take the focus');
          continue;
        }
        if (e.matches('.wui-between input')) continue;
        let rings = 0, best = 0;
        around.forEach((n, i) => PARTS.forEach((part, k) => {
          if (before[i][k] === drawn(n, part)) return;
          const s = getComputedStyle(n, part);
          if (s.outlineStyle === 'none' || !parseFloat(s.outlineWidth)) return;
          rings++;
          const under = ground(parseFloat(s.outlineOffset) < 0 ? n : n.parentElement ?? n);
          best = Math.max(best, under ? ratio(over(rgba(s.outlineColor), under), under) : 21);
        }));
        if (!rings) bad.set(at, look + ': no ring'); else if (best < 3) bad.set(at, look + ': ring ' + best.toFixed(2));
      }
      document.activeElement.blur();
    }
    return [...bad].map(([at, why]) => at + ' ' + why);
  })()`);
  assert.deepEqual(bad.slice(0, 20), [], `${bad.length} without a clear ring`);
});

check('dates: keys, picking, min of a month and focus back', '', async (page) => {
  await page.until("document.querySelector('#q-date').parentElement.dataset.wuiReady === ''");
  await page.js("addEventListener('change', (e) => { window.changed = [...(window.changed || []), e.target.id]; })");
  await page.js("document.querySelector('#q-date').focus()");
  await page.key('F4');
  await page.until(`${focus}.dataset.day === '2026-12-29'`);
  await page.key('ArrowDown');
  await page.until(`${focus}.dataset.day === '2027-01-05'`);
  await page.key('PageDown');
  await page.until(`${focus}.dataset.day === '2027-02-05'`);
  await page.key('Enter');
  assert.equal(await page.js("document.querySelector('#q-date').value"), '2027-02-05');
  assert.deepEqual(await page.js('window.changed'), ['q-date']);
  assert.ok(await page.js(`${focus}.matches('.wui-date-button')`), 'focus goes back to the button');
  await page.click('#q-date ~ .wui-date-button');
  await page.until("document.querySelector('#q-date ~ .wui-calendar').matches(':popover-open')");
  await page.key('Escape');
  await page.until("!document.querySelector('.wui-calendar:popover-open')");
});

check('the browser\'s own calendar never opens next to ours', '', async (page) => {
  await page.until("document.querySelector('#q-date').parentElement.dataset.wuiReady === ''");
  assert.equal(await page.nativeIcon('#q-date'), false);
  await page.js("(() => { const i = document.querySelector('#q-date'); i.showPicker = () => { window.native = true; }; i.focus(); })()");
  for (const key of ['F4', 'Escape']) await page.key(key);
  await page.js("document.querySelector('#q-date').focus()");
  await page.key('ArrowDown', { modifiers: 1 });
  await page.until("!!document.querySelector('.wui-calendar:popover-open')");
  assert.ok(!(await page.js('window.native')));
});

check('select with search: type, choose, Escape, reset, label', '', async (page) => {
  await page.until("!!document.querySelector('.wui-pick[data-wui-ready] #q-city')");
  await page.js("document.querySelector('label[for=q-city]').click()");
  await page.until(`${focus}.getAttribute('aria-label') === 'City: København'`);
  await page.key('ArrowDown');
  await page.until(`${focus}.getAttribute('role') === 'combobox'`);
  for (const letter of 'ran') await page.key(letter);
  assert.equal(await page.js("document.querySelectorAll('.wui-pick [data-value]').length"), 1);
  await page.key('Enter');
  assert.equal(await page.js("document.querySelector('#q-city').value"), 'Randers');
  await page.until(`${focus}.getAttribute('aria-label') === 'City: Randers'`);
  await page.click('[data-gallery-quick] [type=reset]');
  await page.until("document.querySelector('#q-city ~ button').textContent === 'København'");
});

check('row menu: arrows, letters, Escape and focus back', '', async (page) => {
  await page.until("document.querySelector('[popovertarget=row-menu]').dataset.wuiReady === ''");
  await page.js("document.querySelector('[popovertarget=row-menu]').focus()");
  await page.key('Enter');
  await page.until(`${focus}.textContent === 'Edit'`);
  await page.key('ArrowDown');
  assert.equal(await page.js(`${focus}.textContent`), 'Send again');
  await page.key('d');
  assert.equal(await page.js(`${focus}.textContent`), 'Delete');
  await page.key('Escape');
  await page.until(`${focus}.matches('[popovertarget=row-menu]')`);
});

check('tabs and the table\'s own checkboxes', '', async (page) => {
  await page.until("!!document.querySelector('.wui-tabs[data-wui-ready]') && !!document.querySelector('#orders[data-wui-ready]')");
  await page.js("document.querySelector('[data-wui=tabs] [role=tab]').focus()");
  await page.key('ArrowRight');
  assert.deepEqual(await page.js("[document.querySelector('#tab-all').hidden, document.querySelector('#tab-open').hidden]"), [true, false]);
  await page.key('ArrowLeft');
  assert.equal(await page.js("document.querySelector('thead .wui-box').indeterminate"), true);
  await page.click('thead .wui-box');
  assert.equal(await page.js("document.querySelector('[data-wui-count]').textContent"), '4');
});

check('messages inside an open dialog can be reached', '', async (page) => {
  await page.js("document.querySelector('[commandfor=new-order][command=show-modal]').click()");
  await page.until("document.querySelector('#new-order').open");
  await page.js("wui.notify('Hello', { tone: 'success' })");
  assert.ok(await page.js("!!document.querySelector('#new-order .wui-toast')"));
  await page.key('Escape');
  await page.until("!document.querySelector('#new-order').open");
});

check('WebLogic\'s own messages use the kit; a form is checked, saved and answered', 'order', async (page) => {
  await page.until("!!window.WebLogic?.ui && !!document.querySelector('form[data-wl-form] .wui-pick[data-wui-ready]')");
  assert.deepEqual(await page.js("['Discount','Ribbon'].map((n) => document.querySelector('[name=' + n + ']').value)"), ['10', '#c2410c']);
  await page.click('form[data-wl-form] [type=submit]');
  await page.until("document.querySelectorAll('form[data-wl-form] [aria-invalid=true]').length > 3");
  await page.js(`(() => {
    const set = (n, v) => { const e = document.querySelector('[name="' + n + '"]'); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
    set('Title', 'Autumn'); set('Status', 'open'); set('DeliverOn', '2027-01-05');
    document.querySelector('[name="Shipping"][value=van]').click();
    document.querySelector('input[type=checkbox][name="Terms"]').click();
    set('Lines[0].Product', 'Rope');
  })()`);
  await page.js("document.querySelector('[name=Customer], [role=combobox]:not(.wui-pick *)').focus()");
  for (const letter of 'fjord') await page.key(letter);
  await page.until("document.querySelectorAll('.wui-list:not(.wui-pick *) .wui-option').length === 1");
  await page.key('ArrowDown');
  await page.key('Enter');
  await page.click('form[data-wl-form] [type=submit]');
  await page.until("!!document.querySelector('.wui-toast.wui-success') || /Saved/.test(document.body.textContent)");
});

check('a repeated row gets working controls, and removing it cleans up', 'order', async (page) => {
  await page.until("document.querySelectorAll('.wui-repeat-item .wui-date[data-wui-ready]').length === 1 && !!window.WebLogic");
  const before = await page.js('wui.running()');
  await page.js("[...document.querySelectorAll('.wui-repeat button')].find((b) => /Add/.test(b.textContent)).click()");
  await page.until("document.querySelectorAll('.wui-repeat-item .wui-date[data-wui-ready]').length === 2");
  await page.until(`wui.running() === ${before + 2}`);
  assert.equal(await page.js("document.querySelectorAll('.wui-repeat-item:last-of-type .wui-date-button').length"), 1);
  await page.js("[...document.querySelectorAll('.wui-repeat-item button')].filter((b) => /Remove/.test(b.textContent)).at(-1).click()");
  await page.until(`wui.running() === ${before}`);
});

check('content the server sends later starts by itself', '', async (page) => {
  await page.until("!!window.WebLogic && !!document.querySelector('#live .wui-date[data-wui-ready]')");
  const before = await page.js('wui.running()');
  await page.click('#live [data-wl-action]');
  await page.until("document.querySelector('#live .wui-badge').textContent !== '0' && !!document.querySelector('#live .wui-date[data-wui-ready]')");
  assert.equal(await page.js('wui.running()'), before);
});

check('a page change without reload keeps the look and starts the new page', '?theme=pebble&scheme=dark', async (page) => {
  await page.until('!!window.WebLogic');
  await page.js('window.same = true');
  await page.click('.wui-side a[href="/order"]');
  await page.until("location.pathname === '/order' && !!document.querySelector('.wui-date[data-wui-ready]')");
  assert.ok(await page.js('window.same'), 'the page was not reloaded');
});

check('the components page: search, tooltip, second press, counter, two handles, links that fit', 'parts', async (page) => {
  await page.until("document.querySelectorAll('[data-wui]:not([data-wui-ready])').length === 0");
  await page.js("(() => { window.sure = 0; document.querySelector('#sure').addEventListener('click', () => window.sure++); })()");
  await page.click('#sure');
  await page.click('#sure');
  assert.equal(await page.js('window.sure'), 0, 'a double-click is not a yes');
  await new Promise((r) => setTimeout(r, 550));
  await page.click('#sure');
  assert.equal(await page.js('window.sure'), 1);
  assert.equal(await page.js("document.querySelector('#sure').textContent"), 'Delete the order');
  await page.click('#f5 ~ button');
  assert.equal(await page.js("document.querySelector('#f5').value"), '3');
  await page.js("(() => { const f = document.querySelector('[name=from]'); f.value = 900; f.dispatchEvent(new Event('input', { bubbles: true })); })()");
  assert.equal(await page.js("document.querySelector('[name=from]').value"), '650');
  assert.ok(await page.js("document.querySelectorAll('#fit ~ .wui-menu li').length > 0 && document.querySelector('#fit').scrollWidth <= document.querySelector('#fit').clientWidth"));
  await page.key('k', { modifiers: 2 });
  await page.until(`document.querySelector('#command').open && ${focus}.getAttribute('role') === 'combobox'`);
  for (const letter of 'order') await page.key(letter);
  await page.until("document.querySelectorAll('#command li:not([hidden])').length === 1");
  await page.key('Escape');
  await page.until("!document.querySelector('#command').open");
  await page.js("document.querySelector('#slides [aria-label=\"3 / 3\"]').click()");
  await page.until("document.querySelector('#slides [aria-label=\"3 / 3\"]').getAttribute('aria-current') === 'true'");
});

check('a message in a dialog moves out when the dialog closes; the focus goes back', '', async (page) => {
  await page.js("wui.dialog.open('new-order')");
  await page.js("wui.notify('Kept', { duration: 0 })");
  await page.js("wui.dialog.close('new-order')");
  await page.until("[...document.querySelectorAll('.wui-toast')].some((t) => t.checkVisibility() && /Kept/.test(t.textContent))");
  await page.js("(() => { document.querySelector('#q-name').focus(); document.querySelector('.wui-toast .wui-close').focus(); })()");
  await page.key('Enter');
  await page.until(`${focus}.id === 'q-name'`);
});

check('dates outside the limits never take the keyboard away; read-only is respected', '', async (page) => {
  await page.until("!!document.querySelector('.wui-date[data-wui-ready] #q-date')");
  await page.js("(() => { const i = document.querySelector('#q-date'); i.min = '2026-12-28'; i.max = '2027-01-03'; i.focus(); })()");
  await page.key('F4');
  await page.until(`${focus}.dataset.day === '2026-12-29'`);
  await page.key('ArrowUp');
  await page.until(`${focus}.dataset.day === '2026-12-28'`);
  await page.key('PageDown');
  await page.until(`${focus}.dataset.day === '2027-01-03'`);
  await page.key('Escape');
  await page.js("(() => { const i = document.querySelector('#q-date'); i.readOnly = true; i.focus(); })()");
  await page.key('F4');
  await page.until("document.querySelector('#q-date ~ button').disabled && !document.querySelector('.wui-calendar:popover-open')");
});

check('select with search: empty choice, groups, values set by code, leaving with Tab', '', async (page) => {
  await page.html('<div class="wui-pick" data-wui="pick"><select id="x" aria-label="X"><option value="">All</option><option>A</option><option selected>B</option><optgroup label="Sold out" disabled><option value="g">G</option></optgroup></select></div>');
  await page.until("!!document.querySelector('[data-wui-ready] > #x')");
  await page.js("document.querySelector('#x ~ button').click()");
  await page.until(`${focus}.getAttribute('role') === 'combobox'`);
  assert.deepEqual(await page.js("[...document.querySelectorAll('#x ~ [popover] li')].map((l) => l.textContent)"), ['All', 'A', 'B', 'Sold out', 'G']);
  await page.js("[...document.querySelectorAll('#x ~ [popover] li')].at(-1).click()");
  assert.equal(await page.js("document.querySelector('#x').value"), 'B');
  await page.js("document.querySelector('#x ~ [popover] li').click()");
  assert.equal(await page.js("document.querySelector('#x').value"), '');
  await page.js("(() => { document.querySelector('#x').value = 'A'; wui.refresh(); })()");
  assert.equal(await page.js("document.querySelector('#x ~ button').textContent"), 'A');
  await page.js("document.querySelector('#x ~ button').click()");
  await page.until(`${focus}.getAttribute('role') === 'combobox'`);
  await page.key('Tab');
  await page.until("!document.querySelector('.wui-pick [popover]:popover-open')");
});

check('one menu for several buttons; a site behaviour that returns a number', '', async (page) => {
  await page.html('<div><button id="m1" popovertarget="mm" data-wui="menu">1</button></div><p>&nbsp;</p><p>&nbsp;</p><p>&nbsp;</p><div><button id="m2" popovertarget="mm" data-wui="menu">2</button></div><div id="mm" class="wui-menu" popover><button>One</button></div>');
  await page.until("document.querySelectorAll('#m1[data-wui-ready], #m2[data-wui-ready]').length === 2");
  await page.click('#m1');
  await page.until("document.querySelector('#mm').matches(':popover-open')");
  assert.ok(await page.js("Math.abs(document.querySelector('#mm').getBoundingClientRect().top - document.querySelector('#m1').getBoundingClientRect().bottom) < 20"));
  await page.js("(() => { wui.define('clock', () => 5); const d = document.createElement('div'); d.id = 'c'; d.dataset.wui = 'clock'; document.querySelector('main').append(d); })()");
  await page.until("document.querySelector('#c').dataset.wuiReady === ''");
  await page.html('<div id="c" data-wui="range"><input type="range"></div>', '#c');
  await page.until("document.querySelector('#c').dataset.wuiReady === ''");
});

check('an area with its own light or dark is readable; print is light with ticks', '?scheme=light', async (page) => {
  await page.html('<div data-wui-scheme="dark"><section class="wui-card" id="n">Text</section></div>');
  assert.notEqual(await page.js("getComputedStyle(document.querySelector('#n')).color"), await page.js('getComputedStyle(document.body).color'));
  await page.js("document.documentElement.dataset.wuiScheme = 'dark'");
  await page.call('Emulation.setEmulatedMedia', { media: 'print' });
  assert.deepEqual(await page.js("[getComputedStyle(document.documentElement).colorScheme, getComputedStyle(document.querySelector('.wui-top')).display, getComputedStyle(document.querySelector('.wui-box')).printColorAdjust]"), ['light', 'none', 'exact']);
});

check('asking for a change: answers, refusals, keeping, replacing, and a WebSocket that drops', 'parts', async (page) => {
  await page.js(`(() => {
    window.calls = [];
    wui.way('test', (changes) => new Promise((resolve, reject) => window.calls.push({ changes, resolve, reject })));
    const add = (tag, attributes) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, v); document.querySelector('main').prepend(e); return e; };
    window.box = add('input', { type: 'checkbox', name: 'q', 'data-wui-live': 'q', 'data-wui-send': 'test:', 'aria-label': 'Q' });
    window.num = add('input', { type: 'number', name: 'n', value: 1, 'data-wui-live': 'n', 'data-wui-send': 'test:', 'data-wui-failed': 'keep', 'aria-label': 'N' });
    window.text = add('output', { 'data-wui-live': 'n' });
    window.go = add('button', { type: 'button', name: 'door', 'data-wui-send': 'test:', 'data-wui-ask': 'open', 'data-wui-done': 'The door is {value}', class: 'wui-button' }); go.textContent = 'Door';
  })()`);
  // The answer may be another value than was asked for.
  await page.js("(() => { num.value = 99; num.dispatchEvent(new Event('change', { bubbles: true })); })()");
  await page.until("num.dataset.wuiState === 'pending' && text.dataset.wuiState === 'pending'");
  await page.js("calls.shift().resolve({ value: 50, message: 'Fifty is the most' })");
  await page.until("num.value === '50' && text.textContent === '50' && /Fifty/.test(document.querySelector('.wui-toasts').textContent)");
  // Refused, but kept and marked.
  await page.js("(() => { num.value = 7; num.dispatchEvent(new Event('change', { bubbles: true })); })()");
  await page.js("calls.shift().reject(new Error('Not allowed'))");
  await page.until("num.dataset.wuiState === 'failed' && num.value === '7'");
  // Refused: back to what is so; "Try again" sends it once more.
  await page.js('box.click()');
  await page.js('box.click()'); // locked while it is on its way
  assert.deepEqual(await page.js('[calls.length, box.checked]'), [1, true]);
  await page.js("calls.shift().reject(new Error('No'))");
  await page.until("!box.checked && box.dataset.wuiState === 'failed'");
  await page.js("[...document.querySelectorAll('.wui-toast')].find((n) => /Q: No/.test(n.textContent)).querySelector('.wui-button').click()");
  await page.until('calls.length === 1 && box.checked');
  await page.js('calls.shift().resolve()');
  await page.until("box.checked && box.dataset.wuiState === 'done'");
  // Two quick changes: the second goes out when the first is answered, and only the last one counts.
  await page.js("(() => { for (const v of [3, 4]) { num.value = v; num.dispatchEvent(new Event('change', { bubbles: true })); } })()");
  await sleep(60);
  assert.equal(await page.js('calls.length'), 1);
  await page.js('calls[0].resolve({ value: 3 })');
  await page.until('calls.length === 2');
  await page.js('calls[1].resolve({ value: 4 })');
  await sleep(200);
  assert.equal(await page.js('num.value'), '4');
  await page.js('(() => { calls.length = 0; go.click(); })()');
  assert.deepEqual(await page.js("[calls[0].changes, go.getAttribute('aria-busy')]"), [{ door: 'open' }, 'true']);
  await page.js('calls.shift().resolve()');
  await page.until("/The door is open/.test(document.querySelector('.wui-toasts').textContent) && !go.hasAttribute('aria-busy')");
  // A socket that is lost while a question is open: it comes back and asks again.
  await page.js(`(() => {
    window.sockets = [];
    window.WebSocket = class { constructor() { this.readyState = 0; this.sent = []; sockets.push(this); setTimeout(() => { this.readyState = 1; this.onopen(); }); } send(text) { this.sent.push(JSON.parse(text)); } close() { this.readyState = 3; } };
    box.dataset.wuiSend = 'link:/house';
    box.click();
  })()`);
  await page.until('sockets[0]?.sent.length === 1');
  await page.js('(() => { sockets[0].readyState = 3; sockets[0].onclose(); })()');
  await page.until('sockets[1]?.sent.length === 1');
  await page.js("(() => { const { id } = sockets[1].sent[0]; sockets[1].onmessage({ data: JSON.stringify({ id, ok: true, value: false }) }); sockets[1].onmessage({ data: JSON.stringify({ n: 12 }) }); })()");
  await page.until("!box.checked && num.value === '12' && wui.state('q') === 'idle'");
});

check('dropdown: five levels with the keyboard, choices, and the way back', 'menus', async (page) => {
  await page.until("!document.querySelector('[data-wui]:not([data-wui-ready])')");
  await page.js("(() => { document.addEventListener('wui:choose', (e) => { window.chosen = e.detail.value; }); document.querySelector('#dd-export').focus(); })()");
  await page.key('ArrowDown');
  await page.until(`${focus}.textContent.startsWith('PDF')`);
  await page.key('s');
  for (const name of ['Anna', 'Sales', 'Carpenters', 'Morning shift']) {
    await page.key('ArrowRight');
    await page.until(`${focus}.textContent === '${name}'`);
    if (name !== 'Morning shift') await page.key('ArrowDown');
  }
  assert.equal(await page.js("document.querySelectorAll('.wui-dropdown:popover-open').length"), 5);
  assert.ok(await page.js("[...document.querySelectorAll('.wui-dropdown:popover-open')].every((m) => { const r = m.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; })"), 'all five are on the screen');
  await page.key('ArrowLeft');
  await page.until(`${focus}.textContent === 'Painters'`);
  await page.key('ArrowRight');
  await page.key('Enter');
  await page.until("window.chosen === 'Morning shift' && !document.querySelector('.wui-dropdown:popover-open')");
  assert.equal(await page.js(`${focus}.id`), 'dd-export');
  await page.click('#dd-view');
  await page.js("[...document.querySelectorAll('#dd-view + ul button')].find((b) => /Stock/.test(b.textContent)).click()");
  assert.ok(await page.js("document.querySelector('#dd-view + ul').matches(':popover-open') && document.querySelectorAll('#dd-view + ul [aria-checked=true]').length === 3"));
});

check('page menus: bar, mega, side, fly-out, sliding and rail go five levels deep', 'menus', async (page) => {
  await page.until("!document.querySelector('[data-wui]:not([data-wui-ready])')");
  assert.ok(await page.js("[...document.querySelectorAll('#nav-side a')].find((a) => a.textContent === 'Standing desks').checkVisibility()"), 'the way to the current page is open');
  for (const look of ['bar', 'fly', 'rail', 'drill']) {
    await page.js(`document.querySelector('#nav-${look} > li:nth-child(2) > .wui-menu-more').focus()`);
    await page.key(look === 'bar' ? 'ArrowDown' : 'ArrowRight');
    const go = async (name) => { for (let i = 0; i < 6 && (await page.js(`${focus}.textContent`)) !== name; i++) await page.key('ArrowDown'); };
    await sleep(80);
    for (const name of ['Furniture', 'Tables']) { await go(name); await page.key('ArrowRight'); await sleep(80); }
    await go('Desks');
    await page.key('ArrowRight');
    await go('Folding desks');
    assert.equal(await page.js(`${focus}.textContent + ${focus}.closest('ul').dataset.level`), 'Folding desks5', look);
    assert.ok(await page.js(`${focus}.checkVisibility({ visibilityProperty: true })`), look);
    await page.key('ArrowLeft');
    await page.until(`${focus}.textContent === 'Desks'`);
    for (let i = 0; i < 4; i++) await page.key('Escape');
    await page.until(`!document.querySelector('#nav-${look} :popover-open, #nav-${look} [data-open]')`);
  }
  const [x, y] = await page.js("(() => { document.querySelector('#nav-mega').scrollIntoView({ block: 'start' }); scrollBy(0, -100); const r = document.querySelector('#nav-mega > li:nth-child(2)').getBoundingClientRect(); return [r.x + 20, r.y + 15]; })()");
  await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await page.until("[...document.querySelectorAll('#nav-mega a')].find((a) => a.textContent === 'Lanterns').checkVisibility()");
  await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 890 });
  await page.until("!document.querySelector('#nav-mega :popover-open')");
});

check('a menu fetches its levels when they are opened, says when it cannot, and trusts nothing', 'menus', async (page) => {
  await page.until("!document.querySelector('[data-wui]:not([data-wui-ready])')");
  await page.js("document.querySelector('#nav-fetched button').focus()");
  await page.key('ArrowRight');
  await page.until(`${focus}.textContent === 'Lund Møbler3'`);
  assert.ok(await page.js("!document.querySelector('#nav-fetched [href^=javascript]') && !document.querySelector('#nav-fetched b')"));
  await page.key('ArrowRight');
  await page.until(`${focus}.textContent === 'Open'`);
  await page.key('ArrowRight');
  await page.until(`${focus}.textContent === '1048 <b>Tables</b>'`);
  await page.js("document.querySelectorAll('#nav-fetched > li > button')[1].click()");
  await page.until("/could not be loaded/.test(document.querySelectorAll('#nav-fetched > li')[1].textContent)");
}, { allow: /404/ });

check('charts: true to the data, the right axis, gaps, colours that stay, keys and the table', 'charts', async (page) => {
  await page.until("!document.querySelector('[data-wui]:not([data-wui-ready])')");
  // Two years side by side: the quarters are along the bottom although "2025" comes first in the object.
  assert.deepEqual(await page.js("[[...document.querySelectorAll('#c-group .wui-chart-axis text')].map((t) => t.textContent).filter((t) => /^Q/.test(t)), document.querySelectorAll('#c-group .wui-chart-legend button').length]"), [['Q1', 'Q2', 'Q3', 'Q4'], 2]);
  // Bars are as long as their values: 48200 against 8300.
  const [long, short] = await page.js("[...document.querySelectorAll('#c-lying path[data-i]')].map((p) => p.getBBox().width).filter((_, i, all) => i === 0 || i === all.length - 1)");
  assert.ok(Math.abs(long / short - 48200 / 8300) < 0.02, `${long} / ${short}`);
  assert.equal(await page.js("document.querySelectorAll('#c-line .wui-c3 .line').length"), 2, 'the missing days are a gap');
  assert.ok(await page.js("[...document.querySelectorAll('.wui-chart svg text')].every((t) => { const r = t.getBoundingClientRect(), s = t.ownerSVGElement.getBoundingClientRect(); return r.left >= s.left - 1 && r.right <= s.right + 1 && r.top >= s.top - 1 && r.bottom <= s.bottom + 1; })"), 'no text is cut off');
  const colour = "getComputedStyle(document.querySelector('#c-line .wui-chart-marks .wui-c2 .line')).stroke";
  const before = await page.js(colour);
  await page.js("document.querySelector('#c-line .wui-chart-legend button').click()");
  assert.deepEqual(await page.js(`[${colour}, document.querySelectorAll('#c-line .wui-chart-marks .wui-c1').length]`), [before, 0]);
  await page.js("document.querySelector('#c-stack .wui-chart-plot').focus()");
  await page.key('ArrowRight');
  await page.key('ArrowRight');
  assert.match(await page.js("document.querySelector('#c-stack .wui-chart-tip').textContent"), /^Feb.*157.*83.*Total/s);
  assert.match(await page.js("document.querySelector('#c-stack [role=status]').textContent"), /Feb, Furniture 157/);
  await page.js("document.querySelector('#c-stack .wui-tool').click()");
  assert.equal(await page.js("document.querySelectorAll('#c-stack tbody tr').length"), 12);
  assert.equal(await page.js("(() => { const c = document.querySelector('#c-table'); return c.closest('figure').querySelectorAll('.wui-chart-marks .line').length; })()"), 2);
});

check('charts: odd data, CSV, dates, many series and nothing at all', 'charts', async (page) => {
  await page.js(`(() => { window.make = async (options) => { const f = document.createElement('figure'); f.innerText = ''; document.querySelector('main').prepend(f); const c = await wui.chart(f, options); return [f, c]; }; })()`);
  const of = (options, read) => page.js(`(async () => { const [f, c] = await make(${JSON.stringify(options)}); const r = (${read})(f, c); f.remove(); return r; })()`);
  assert.match(await of({ data: [] }, '(f) => f.textContent'), /No data yet/);
  assert.equal(await of({ data: [7] }, "(f) => f.querySelectorAll('.dot').length"), 1);
  assert.equal(await of({ data: [5, 5, 5] }, "(f) => /NaN|Infinity/.test(f.innerHTML)"), false);
  assert.equal(await of({ type: 'bar', data: [{ a: 'x', b: -5 }, { a: 'y', b: 5 }] }, "(f) => /NaN/.test(f.innerHTML) + '|' + [...f.querySelectorAll('.wui-chart-axis text')].map((t) => t.textContent).includes('0')"), 'false|true');
  assert.equal(await of({ data: 'Day;Sales\n2026-03-28;1.5\n2026-03-29;2\n2026-03-30;"3"' }, "(f, c) => JSON.stringify([c.data.x.kind, c.data.series[0].values, c.data.x.values.map((v) => new Date(v).getDate())])"), '["date",[1.5,2,3],[28,29,30]]');
  assert.equal(await of({ data: [{ d: '2026-01-03', v: 3 }, { d: '2026-01-01', v: 1 }] }, '(f, c) => c.data.series[0].values.join()'), '1,3', 'time runs one way');
  assert.equal(await of({ data: [Object.fromEntries([['n', 'a'], ...Array.from({ length: 11 }, (_, i) => ['s' + i, i + 1])])] }, "(f, c) => c.data.series.length + c.data.series.at(-1).name + c.data.series.at(-1).values[0]"), '8Others (4)10');
  assert.equal(await of({ type: 'bar', data: [{ n: '<img src=x onerror=alert(1)>', v: 1 }] }, "(f) => f.querySelectorAll('img').length"), 0);
  const ms = await page.js(`(async () => { const data = Array.from({ length: 5000 }, (_, i) => ({ t: 1.7e12 + i * 6e4, a: Math.sin(i / 50), b: Math.cos(i / 70) })); const [f, c] = await make({ data }); const s = performance.now(); for (let i = 0; i < 5; i++) c.draw(); const took = (performance.now() - s) / 5; f.remove(); return took; })()`);
  assert.ok(ms < 60, `${ms.toFixed(0)} ms for 10,000 points`);
}, { alone: true });

check('every kind of chart draws what the data says', 'charts', async (page) => {
  await page.js(`(() => {
    window.draw = async (options, read) => { const f = document.createElement('figure'); document.querySelector('main').prepend(f); f.getBoundingClientRect(); const c = await wui.chart(f, { animate: 'none', ...options }); await new Promise((r) => setTimeout(r, 30)); const out = read(f, c); f.remove(); return out; };
    window.box = (e) => { const b = e.getBBox(); return [b.x, b.y, b.width, b.height]; };
    window.axis = (f) => [...f.querySelectorAll('.wui-chart-axis text, .wui-chart-labels .small')].map((t) => t.textContent);
  })()`);
  const of = (options, read) => page.js(`draw(${JSON.stringify(options)}, ${read})`);
  const near = (a, b, text, by = 0.02) => assert.ok(Math.abs(a - b) <= Math.abs(b) * by + 0.6, `${text}: ${a} instead of ${b}`);
  const parts = [{ n: 'A', v: 60 }, { n: 'B', v: 30 }, { n: 'C', v: 10 }];
  // A pie: the shares, and an angle that fits: half of A's end is at 216 degrees.
  assert.deepEqual(await of({ type: 'pie', data: parts }, "(f) => [...f.querySelectorAll('.inside')].map((t) => t.textContent)"), ['60%', '30%', '10%']);
  assert.match(await of({ type: 'doughnut', data: parts }, "(f, c) => { c.off.add('part:A'); c.draw(); return f.querySelector('.big').textContent + [...f.querySelectorAll('.inside')].map((t) => t.textContent) + f.querySelector('.slice').getAttribute('class'); }"), /^4075%,25%.*wui-c2/, 'the rest is the whole, and B keeps its colour');
  assert.equal(await of({ type: 'pie', data: [{ n: 'All', v: 5 }] }, "(f) => /NaN/.test(f.innerHTML)"), false);
  assert.equal(await of({ type: 'pie', data: Array.from({ length: 12 }, (_, i) => ({ n: `P${i}`, v: i + 1 })) }, "(f, c) => c.allParts.length + c.allParts.at(-1).name + c.data.series[0].values.at(-1) + c.allParts.at(-1).slot"), '8Others (5)150');
  // Radar: the axis tells the truth, also with halves.
  assert.deepEqual(await of({ type: 'radar', data: [{ s: 'a', v: 9 }, { s: 'b', v: 5 }, { s: 'c', v: 10 }] }, "(f) => axis(f).filter((t) => /\\d/.test(t))"), ['2.5', '5.0', '7.5']);
  // Waterfall: each step begins where the last one ended, and the total stands on zero.
  const fall = await of({ type: 'waterfall', height: 400, data: [{ s: 'a', v: 100 }, { s: 'b', v: 50 }, { s: 'c', v: -30 }] }, "(f) => [...f.querySelectorAll('path[data-i]')].map(box)");
  assert.equal(fall.length, 4);
  near(fall[1][1] + fall[1][3], fall[0][1], 'b stands on a');
  near(fall[2][1], fall[1][1], 'c hangs from b');
  near(fall[3][3] / fall[0][3], 1.2, 'the total is 120');
  // Size distribution: nobody is lost or counted twice.
  assert.equal(await of({ type: 'histogram', data: Array.from({ length: 500 }, (_, i) => (i * 37) % 101) }, "(f, c) => c.data.series[0].values.reduce((a, b) => a + b)"), 500);
  assert.equal(await of({ type: 'histogram', data: [3, 3, 3] }, "(f, c) => c.data.series[0].values.reduce((a, b) => a + b)"), 3);
  // Bubbles: twice the value is twice the area.
  const [small, large] = await of({ type: 'bubble', data: [{ x: 1, y: 1, size: 100 }, { x: 2, y: 2, size: 50 }, { x: 3, y: 1, size: 25 }] }, "(f) => { const r = [...f.querySelectorAll('.bubble circle')].map((c) => Number(c.getAttribute('r'))); return [r[1], r[0]]; }");
  near((large / small) ** 2, 2, 'area');
  // Tree map: the areas are the values, and together they fill the picture.
  const [a, b, all] = await of({ type: 'treemap', height: 300, data: parts }, "(f, c) => { const r = [...f.querySelectorAll('rect.slice')].map(box).map(([, , w, h]) => (w + 2) * (h + 2)); return [r[0], r[1], r.reduce((x, y) => x + y) / (c.width * 300)]; }");
  near(a / b, 2, 'area');
  near(all, 1, 'filled');
  // Candles, ranges, a scale of tens, heat, funnel, polar.
  const candle = await of({ type: 'candle', height: 400, data: [{ day: '2026-01-01', open: 10, high: 14, low: 8, close: 12 }, { day: '2026-01-02', open: 12, high: 13, low: 6, close: 7 }] }, "(f) => [f.querySelectorAll('.fell').length, ...[...f.querySelectorAll('.candle')].map((g) => g.querySelector('line').getBBox().height / g.querySelector('rect').getBBox().height)]");
  assert.equal(candle[0], 1);
  near(candle[1], 3, 'high to low against open to close');
  assert.deepEqual(await of({ scale: 'log', data: [{ y: 'a', v: 12 }, { y: 'b', v: 90000 }] }, "(f) => axis(f).slice(0, 5)"), ['10', '100', '1K', '10K', '100K']);
  assert.equal(await of({ type: 'heat', data: [{ h: '1', Mon: 1, Tue: null }, { h: '2', Mon: 3, Tue: 4 }] }, "(f) => f.querySelectorAll('.cell').length + '/' + f.querySelectorAll('.cell.none').length"), '4/1');
  assert.ok(await of({ type: 'funnel', data: [{ s: 'a', v: 200 }, { s: 'b', v: 50 }] }, "(f) => axis(f).includes('25%')"));
  // On the way from old to new, and there in the end.
  const moved = await page.js(`(async () => {
    const f = document.createElement('figure');
    document.querySelector('main').prepend(f);
    const c = await wui.chart(f, { type: 'bar', duration: 2000, data: [{ n: 'a', v: 100 }] });
    const tall = () => f.querySelector('path[data-i]')?.getBBox().height || 0;
    const until = async (is) => { for (let i = 0; i < 300 && !is(); i++) await new Promise((r) => setTimeout(r, 10)); };
    await until(() => tall() > 0 && !c.tween);
    const seen = [tall()];
    c.update([{ n: 'a', v: 100 }, { n: 'b', v: 10 }]);
    c.update([{ n: 'a', v: 50 }, { n: 'b', v: 100 }]);
    await until(() => { const now = tall(); if (now !== seen.at(-1)) seen.push(now); return !c.tween; });
    seen.push(tall());
    f.remove();
    return seen;
  })()`);
  assert.ok(moved.length > 3 && moved.every((one, i) => i === 0 || one <= moved[i - 1] + 0.01), `it goes down step by step: ${moved.map(Math.round)}`);
  near(moved[0] / moved.at(-1), 2, 'from 100 to 50');
  // Data that is not text cannot become something else.
  assert.equal(await of({ type: 'treemap', data: [{ n: '<img src=x>', v: 1 }] }, "(f) => f.querySelectorAll('img').length"), 0);
});

// Pointer moves as a person makes them, from one place in an element to others (shares of its box).
const pull = async (page, selector, ...places) => {
  const box = await page.js(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })()`);
  const at = ([x, y]) => ({ x: box[0] + box[2] * x, y: box[1] + box[3] * y });
  await page.call('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...at(places[0]) });
  for (const place of places.slice(1)) await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', button: 'left', buttons: 1, ...at(place) });
  await page.call('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...at(places.at(-1)) });
};
const instrumentsReady = "document.querySelectorAll('[data-instruments] [data-wui]:not([data-wui-ready])').length === 0";

check('icons: every one is drawn, found by other words too, and copied with a press', 'icons', async (page) => {
  await page.until("document.querySelector('[data-of=icons]').dataset.wuiReady === ''");
  const drawn = await page.js(`(() => { const all = [...document.querySelectorAll('#icons button')]; const pictures = all.map((b) => getComputedStyle(b.querySelector('i'), '::before').maskImage); return [all.length, new Set(pictures).size, pictures.filter((p) => !p.includes('svg')).length]; })()`);
  assert.ok(drawn[0] > 700 && drawn[0] === drawn[1] && drawn[2] === 0, String(drawn));
  const find = async (text) => { await page.js(`(() => { const i = document.querySelector('[data-of=icons]'); i.value = ${JSON.stringify(text)}; i.dispatchEvent(new Event('input', { bubbles: true })); })()`); return page.js("[...document.querySelectorAll('#icons button')].filter((b) => b.checkVisibility()).map((b) => b.textContent)"); };
  assert.ok((await find('delete')).includes('trash'));
  assert.ok((await find('Café')).includes('coffee'));
  assert.ok(await page.js("[...document.querySelectorAll('#icons section')].filter((s) => s.checkVisibility()).length") < 5);
  assert.deepEqual(await find('qqqzz'), []);
  await find('trash');
  await page.js("Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { window.copied = text; } } })");
  await page.click('#icons button:not([hidden]) > span');
  await page.until("copied === 'wui-icon-trash'");
  await page.js("document.querySelector('[data-of=icons]').focus()");
  await page.key('Escape');
  assert.equal(await page.js("document.querySelector('.wui-filter-count').textContent"), String(drawn[0]));
});

check('groups in menus: a name for them, folded and remembered, and the arrow keys go through', 'menus', async (page) => {
  await page.until("document.querySelector('#nav-groups').dataset.wuiReady === ''");
  assert.deepEqual(await page.js("[...document.querySelectorAll('#nav-groups > li > ul')].map((u) => [document.getElementById(u.getAttribute('aria-labelledby')).textContent.trim(), u.checkVisibility()])"), [['Shop', true], ['Money', true], ['Computers', false]]);
  assert.equal(await page.js("[...document.querySelectorAll('#nav-groups li, .wui-side li')].filter((li) => getComputedStyle(li).listStyleType !== 'none').length"), 0, 'no bullets');
  await page.js("document.querySelector('#nav-groups a').focus()");
  const names = [];
  for (let i = 0; i < 7; i++) { await page.key('ArrowDown'); names.push(await page.js(`${focus}.textContent.trim().split(' ')[0]`)); }
  assert.deepEqual(names, ['Orders', 'Products', 'Customers', 'Money', 'Invoices', 'Accounts', 'Computers']);
  await page.key('Enter');
  assert.equal(await page.js("[...document.querySelectorAll('#nav-groups a')].find((a) => a.textContent === 'Servers').checkVisibility()"), true);
  await page.open((await page.js('location.href')));
  await page.until("document.querySelector('#nav-groups').dataset.wuiReady === ''");
  assert.equal(await page.js("[...document.querySelectorAll('#nav-groups a')].find((a) => a.textContent === 'Servers').checkVisibility()"), true, 'remembered');
  // A level inside a group opens and closes; groups inside a panel of the top menu are reached as well.
  await page.js("[...document.querySelectorAll('#nav-groups button')].find((b) => b.textContent.trim() === 'Products').click()");
  assert.equal(await page.js("[...document.querySelectorAll('#nav-groups a')].find((a) => a.textContent === 'Lights').checkVisibility()"), true);
  await page.js("(() => { const b = [...document.querySelectorAll('#nav-bar > li > button')].find((x) => x.textContent.trim() === 'Services'); b.focus(); b.click(); })()");
  await page.key('ArrowDown');
  await page.key('ArrowDown');
  assert.equal(await page.js(`${focus}.textContent.trim()`), 'Courses');
});

// Lets go of the pointer well inside another element, going there in steps as a hand does.
const carry = async (page, from, to) => {
  const at = async (selector, share) => page.js(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [r.x + r.width * ${share[0]}, r.y + r.height * ${share[1]}]; })()`);
  await page.js(`document.querySelector(${JSON.stringify(from)}).scrollIntoView({ block: 'center' })`);
  await sleep(120);
  // What was moved a moment ago still glides to its place: where it is read on the way, the pointer misses it.
  await page.until("!document.getAnimations().some((a) => a.playState === 'running' && a.effect.getComputedTiming().endTime !== Infinity)");
  const [a, b] = [await at(from, [0.5, 0.5]), await at(to, [0.5, 0.5])];
  const mouse = (type, [x, y]) => page.call('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  await mouse('mousePressed', a);
  for (let i = 1; i <= 8; i++) {
    await mouse('mouseMoved', [a[0] + ((b[0] - a[0]) * i) / 8, a[1] + ((b[1] - a[1]) * i) / 8]);
    await sleep(30);
  }
  await mouse('mouseReleased', b);
};

check('arrange: locked until asked; widgets between groups, groups of one\'s own, undo, cancel, default, save', 'arrange', async (page) => {
  await page.until("document.querySelector('#my-page').dataset.wuiReady === '' && !document.querySelector('#my-page [data-wui]:not([data-wui-ready])')");
  const layout = () => page.js("[...document.querySelectorAll('#my-page > section')].map((g) => g.dataset.title + ': ' + [...g.querySelectorAll('[data-wui=widget]')].map((w) => w.id.slice(2) + (w.hidden ? '(x)' : '')).join(' '))");
  const made = await layout();
  assert.deepEqual(made, ['Today: sales orders weather', 'This month: goal groups notes(x)']);
  const press = (text) => page.js(`[...document.querySelectorAll('#my-page .wui-arrange-bar button')].find((b) => b.textContent === ${JSON.stringify(text)}).click()`);
  // Locked: no handle, no way to close.
  assert.equal(await page.js("document.querySelector('#a-sales [data-tool=move]').checkVisibility()"), false);
  await press('Edit layout');
  assert.equal(await page.js("document.querySelector('#a-sales [data-tool=move]').checkVisibility() && document.querySelector('#a-orders .wui-card-body').inert"), true);
  // Pulled into the other group.
  await carry(page, '#a-sales [data-tool=move]', '#a-goal .wui-card-body');
  await sleep(250);
  assert.match((await layout())[1], /sales/);
  assert.equal((await layout())[0].includes('sales'), false);
  await press('Undo');
  await sleep(150);
  assert.deepEqual(await layout(), made);
  // By keys past the end of a board: on into the next one.
  await page.js("document.querySelector('#a-weather [data-tool=move]').focus()");
  await page.key('ArrowRight');
  await sleep(150);
  assert.deepEqual((await layout())[1].split(' ').slice(0, 3), ['This', 'month:', 'weather']);
  // A group of one's own, named, moved up; a closed widget brought back.
  await press('Add a group');
  await page.js("(() => { const i = document.activeElement; i.value = 'Mine'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); })()");
  await page.js("document.querySelector('#group-3 [data-word=layoutUp]').click()");
  await carry(page, '#a-orders [data-tool=move]', '#group-3 [data-wui=board]');
  await sleep(250);
  await page.js("document.querySelector('.wui-arrange-shelf button').click()");
  await sleep(150);
  const mine = await layout();
  assert.deepEqual(mine.map((g) => g.split(':')[0]), ['Today', 'Mine', 'This month']);
  assert.match(mine[1], /orders/);
  assert.equal(mine.join().includes('(x)'), false);
  // Removing a group keeps what was in it.
  await page.js("document.querySelector('#group-3 [data-word=layoutRemove]').click()");
  assert.match((await layout())[0], /orders/);
  await press('Undo');
  await sleep(150);
  assert.deepEqual(await layout(), mine);
  await press('Save');
  await page.until("!document.querySelector('#my-page').hasAttribute('data-editing')");
  await page.open((await page.js('location.href')));
  await page.until("document.querySelector('#my-page').dataset.wuiReady === '' && !document.querySelector('#my-page [data-wui]:not([data-wui-ready])')");
  assert.deepEqual(await layout(), mine, 'kept in the browser');
  // Default puts it back as it was made; Cancel forgets that again.
  await press('Edit layout');
  await press('Default');
  await sleep(150);
  assert.deepEqual(await layout(), made);
  await press('Cancel');
  await sleep(150);
  assert.deepEqual(await layout(), mine);
  // Lists work the same way, and a name is only text.
  await page.js("[...document.querySelectorAll('#my-links .wui-arrange-bar button')].find((b) => b.textContent === 'Edit layout').click()");
  await carry(page, '#my-links [data-id=orders] > span', '#my-links [data-id=cameras]');
  await sleep(250);
  assert.match(await page.js("[...document.querySelectorAll('#links-house [data-id]')].map((i) => i.dataset.id).join()"), /orders/);
  await page.js("(() => { const i = document.querySelector('#links-shop input'); i.value = '<b>x</b>'; i.dispatchEvent(new Event('input', { bubbles: true })); })()");
  assert.equal(await page.js("document.querySelectorAll('#links-shop b').length"), 0);
  await page.js('localStorage.clear()');
}, { width: 1360, height: 900 });

check('colour by value: blue when cold, red when hot, on every kind of thing, live and in every theme', 'common', async (page) => {
  await page.until("!document.querySelector('#colours [data-wui]:not([data-wui-ready])') && document.querySelector('#c-heat td.wui-colored') !== null && document.querySelector('#c-chart path[data-i]') !== null");
  const hue = `(colour) => { const i = document.createElement('i'); i.style.color = colour; document.body.append(i); const c = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true }); c.fillStyle = getComputedStyle(i).color; c.fillRect(0, 0, 1, 1); i.remove(); const [r, g, b] = c.getImageData(0, 0, 1, 1).data; return r > b + 40 ? 'warm' : b > r + 40 ? 'cold' : 'between'; }`;
  const of = (selector) => page.js(`(${hue})(getComputedStyle(document.querySelector('${selector}')).getPropertyValue('--wui-tone'))`);
  const put = (id, value) => page.js(`(() => { const e = document.querySelector('${id}'); e.value = ${value}; e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  for (const [id, box] of [['#c-dial', '#colours .wui-dial'], ['#c-fader', '#colours .wui-fader'], ['#c-range', '#c-range']]) {
    // The colour follows in the next picture, which a busy computer draws late.
    const becomes = async (value, kind) => {
      await put(id, value);
      for (let i = 0; i < 50 && (await of(box)) !== kind; i++) await sleep(40);
      assert.equal(await of(box), kind, id);
    };
    await becomes(10, 'cold');
    await becomes(30, 'warm');
  }
  assert.deepEqual(await page.js("['cold', 'mild', 'warm', 'hot'].every((name) => document.querySelector('#colours .wui-fader').style.getPropertyValue('--wui-scale-colors').includes(name))"), true);
  assert.deepEqual([await of('#c-heat tbody tr:nth-child(3) td'), await of('#c-heat tbody tr:nth-child(2) td:last-child')], ['cold', 'warm']);
  const bars = await page.js(`[...document.querySelectorAll('#c-chart path[data-i]')].map((p) => (${hue})(getComputedStyle(p).fill))`);
  assert.deepEqual([bars[0], bars[6]], ['cold', 'warm']);
  // Every theme, light and dark: the number in a coloured cell can be read.
  const weak = await page.js(`(() => {
    const c = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
    const light = (colour) => { c.clearRect(0, 0, 1, 1); c.fillStyle = colour; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0); };
    const bad = [];
    for (const scheme of ['light', 'dark']) for (const theme of ${JSON.stringify(THEMES)}) {
      document.documentElement.dataset.wuiTheme = theme; document.documentElement.dataset.wuiScheme = scheme;
      for (const cell of document.querySelectorAll('#c-heat td')) { const [a, b] = [light(getComputedStyle(cell).color), light(getComputedStyle(cell).backgroundColor)].sort((x, y) => y - x); const r = (a + 0.05) / (b + 0.05); if (r < 4.5) bad.push(theme + ' ' + scheme + ' ' + cell.textContent + ' ' + r.toFixed(2)); }
    }
    return bad.slice(0, 8);
  })()`);
  assert.deepEqual(weak, []);
  // Taken off, it is as before.
  await page.js("document.querySelector('#c-badge').removeAttribute('data-wui-colors'); document.querySelector('#c-badge').dataset.value = '90'");
  await page.js("wui.live.set('x', 1)");
});

check('icons: colour and movement are the icon\'s own, and still for people who ask for less', 'icons', async (page) => {
  const see = (selector) => page.js(`(() => { const e = document.querySelector('${selector}'); const s = getComputedStyle(e, '::before'); return [s.animationName, s.color === getComputedStyle(e.parentElement).color, s.backgroundImage.includes('gradient')]; })()`);
  assert.deepEqual(await see('#icon-effects .wui-tint-hot'), ['none', false, false]);
  assert.equal((await see('#icon-effects .wui-tint-rainbow'))[2], true);
  assert.equal((await see('#icon-effects .wui-anim-spin'))[0], 'wui-move-spin');
  await page.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  assert.equal((await see('#icon-effects .wui-anim-spin'))[0], 'none');
});

check('notifications: a sign, a fetched list, live arrivals that ring, and read is told to the server', 'menus', async (page) => {
  await page.until("document.querySelector('#bell-menu').dataset.wuiReady === '' && document.querySelector('#bell-sign').dataset.wuiReady === ''");
  const count = (id) => page.js(`(() => { const b = document.querySelector('${id} .wui-bell-count'); return b.hidden ? '' : b.textContent; })()`);
  await page.until("document.querySelector('#bell-menu .wui-bell-count').textContent === '2'");
  assert.deepEqual([await count('#bell-sign'), await count('#bell-mail')], ['3', '12']);
  assert.equal(await page.js("document.querySelector('#bell-mail').getAttribute('aria-label')"), 'Mail, 12 new');
  await page.js("window.told = []; addEventListener('wui:read', (e) => told.push(JSON.stringify(e.detail)))");
  await page.js("document.querySelector('#bells [data-demo=newnote]').click()");
  await page.until("document.querySelector('#bell-menu .wui-bell-count').textContent === '3' && document.querySelector('#bell-sign .wui-bell-count').textContent === '4'");
  assert.equal(await page.js("document.querySelector('#bell-sign > i').classList.contains('wui-anim-ring')"), true);
  await page.click('#bell-menu');
  await page.until("document.querySelectorAll('#bell-menu + .wui-bell-panel .wui-note').length >= 3 && document.querySelector('#bell-menu').getAttribute('aria-expanded') === 'true'");
  assert.equal(await page.js("document.querySelector('#bell-menu + .wui-bell-panel .wui-note strong').textContent"), 'New order 1049', 'what came live is still there after the list is fetched');
  const unread = () => page.js("document.querySelectorAll('#bell-menu + .wui-bell-panel .wui-note[data-unread]').length");
  const before = await unread();
  await page.js("document.querySelector('#bell-menu + .wui-bell-panel button.wui-note[data-unread]').click()");
  await sleep(300);
  assert.equal(await unread(), before - 1);
  await page.js("[...document.querySelectorAll('#bell-menu + .wui-bell-panel button')].find((b) => b.textContent === 'Mark all as read').click()");
  await sleep(300);
  assert.deepEqual([await unread(), await count('#bell-menu')], [0, '']);
  assert.match(await page.js("told.join()"), /"ids".*"all":true/);
  // What arrives is only text.
  await page.js("document.querySelector('#bell-menu').dispatchEvent(new CustomEvent('wui:bell', { detail: { title: '<img src=x>', href: 'javascript:alert(1)' } }))");
  assert.deepEqual(await page.js("(() => { const p = document.querySelector('#bell-menu + .wui-bell-panel'); return [p.querySelectorAll('img, a[href^=\"javascript\"]').length, p.querySelector('.wui-note strong').textContent]; })()"), [0, '<img src=x>']);
});

check('account: the user menu opens the settings on the tab asked for; changes are noticed, saved, or asked about', 'parts', async (page) => {
  await page.until("document.querySelector('#account').dataset.wuiReady === ''");
  await page.js("window.sent = []; addEventListener('wui:settings', (e) => sent.push([e.detail.name, e.detail.values]))");
  await page.click('.wui-user-button');
  await page.until("document.querySelector('#user-menu').matches(':popover-open')");
  await page.js("[...document.querySelectorAll('#user-menu button')].find((b) => b.textContent === 'Privacy').click()");
  await page.until("document.querySelector('#account').matches(':modal')");
  assert.match(await page.js("getComputedStyle(document.querySelector('#account'), '::backdrop').backdropFilter"), /blur/);
  assert.deepEqual(await page.js("[document.querySelector('#account h2').textContent, document.querySelector('#set-privacy').checkVisibility(), document.querySelector('#set-profile').checkVisibility(), document.querySelector('#account .wui-settings-foot').hidden]"), ['Privacy', true, false, true]);
  // A change brings Save; back again takes it away.
  const box = "document.querySelector('#set-privacy [name=news]')";
  await page.js(`${box}.click()`);
  assert.equal(await page.js("document.querySelector('#account .wui-settings-foot').hidden"), false);
  await page.js(`${box}.click()`);
  assert.equal(await page.js("document.querySelector('#account .wui-settings-foot').hidden"), true);
  await page.js(`${box}.click()`);
  // Leaving asks once.
  await page.key('Escape');
  assert.equal(await page.js("document.querySelector('#account').open"), true);
  assert.match(await page.js("document.querySelector('.wui-settings-foot [role=status]').textContent"), /drop them/);
  await page.js("[...document.querySelectorAll('.wui-settings-foot button')].find((b) => b.textContent === 'Save').click()");
  await page.until("sent.length === 1 && document.querySelector('#account .wui-settings-foot').hidden");
  assert.deepEqual(await page.js('sent[0]'), ['set-privacy', { visible: true, presence: true, statistics: false, news: true }]);
  // Tabs by the keys; a wrong field is shown, not sent.
  await page.js("document.querySelector('#set-privacy-tab').focus()");
  await page.key('ArrowUp');
  await page.key('ArrowUp');
  assert.equal(await page.js("document.activeElement.textContent"), 'Profile');
  await page.js("(() => { const e = document.querySelector('#u-mail'); e.value = 'no'; e.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await page.js("document.querySelector('#set-privacy-tab').click(); [...document.querySelectorAll('.wui-settings-foot button')].find((b) => b.textContent === 'Save').click()");
  assert.deepEqual(await page.js("[document.querySelector('#set-profile').checkVisibility(), sent.length]"), [true, 1]);
  // The look changes at once and is nothing to save.
  await page.js("document.querySelector('.wui-settings-foot button.wui-line').click(); document.querySelector('#set-look-tab').click(); const s = document.querySelector('[data-look=theme]'); s.value = 'telex'; s.dispatchEvent(new Event('change', { bubbles: true }))");
  assert.deepEqual(await page.js("[document.documentElement.dataset.wuiTheme, document.querySelector('#account .wui-settings-foot').hidden]"), ['telex', true]);
  await page.key('Escape');
  await page.until("!document.querySelector('#account').open");
}, { width: 1360, height: 900 });

check('the round picture: chosen, cut square and small, sent, shown everywhere, and removed', 'parts', async (page) => {
  await page.until("document.querySelector('#account').dataset.wuiReady === '' && document.querySelector('#account .wui-portrait') !== null");
  await page.js("window.pictures = []; addEventListener('wui:portrait', (e) => pictures.push(e.detail.url.slice(0, 23)))");
  const give = (width, height, type) => page.js(`(async () => { const c = Object.assign(document.createElement('canvas'), { width: ${width}, height: ${height} }); c.getContext('2d').fillRect(0, 0, ${width}, ${height}); const blob = ${type === 'image/png'} ? await new Promise((d) => c.toBlob(d, 'image/png')) : new Blob(['not a picture'], { type: '${type}' }); const input = document.querySelector('#account [data-wui=portrait]'); const holder = new DataTransfer(); holder.items.add(new File([blob], 'x', { type: '${type}' })); input.files = holder.files; input.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await give(1200, 800, 'image/png');
  await page.until('pictures.length === 1');
  const seen = await page.js("(async () => { const all = [...document.querySelectorAll('[data-wui-portrait=me] img, #account .wui-portrait img')]; const i = new Image(); i.src = all[0].src; await i.decode(); return [all.length, i.naturalWidth, i.naturalHeight, all.every((a) => a.src === all[0].src), document.querySelector('#account .wui-settings-foot').hidden]; })()");
  assert.deepEqual(seen, [3, 320, 320, true, true]);
  // What is no picture changes nothing.
  await give(1, 1, 'text/plain');
  await sleep(300);
  assert.equal(await page.js('pictures.length'), 1);
  await page.js("[...document.querySelectorAll('#account .wui-portrait button')].find((b) => b.textContent === 'Remove').click()");
  await page.until('pictures.length === 2');
  assert.equal(await page.js("[...document.querySelectorAll('[data-wui-portrait=me]')].map((a) => a.textContent).join()"), 'AB,AB');
});

check('examples: every menu and every window on the page opens, fits and closes again', 'examples', async (page) => {
  await page.until("!document.querySelector('#examples [data-wui]:not([data-wui-ready], dialog[data-wui=sheet])')");
  const menus = await page.js("[...document.querySelectorAll('#examples .wui-user-button')].map((b) => b.getAttribute('popovertarget'))");
  assert.equal(menus.length, 4);
  for (const id of menus) {
    await page.click(`[popovertarget="${id}"]`);
    await page.until(`document.querySelector('#${id}').matches(':popover-open')`);
    assert.equal(await page.js(`(() => { const b = document.querySelector('#${id}').getBoundingClientRect(); return b.left >= -1 && b.right <= innerWidth + 1 && b.width > 200; })()`), true, id);
    await page.key('Escape');
  }
  const windows = await page.js("[...new Set([...document.querySelectorAll('#examples > * [command=show-modal], #examples > .wui-row [command=show-modal], #examples .wui-tile-box [command=show-modal]')].map((b) => b.getAttribute('commandfor')))]");
  assert.ok(windows.length >= 24, String(windows.length));
  for (const id of windows) {
    await page.js(`[...document.querySelectorAll('#examples [commandfor="${id}"]')].find((b) => b.checkVisibility()).click()`);
    await page.until(`document.querySelector('#${id}').matches(':modal')`);
    // The window has arrived: nothing of its own is still moving.
    await page.until(`document.querySelector('#${id}').getAnimations().every((a) => a.playState === 'finished')`);
    await sleep(100);
    const fit = await page.js(`(() => { const d = document.querySelector('#${id}'); const b = d.getBoundingClientRect(); return [b.width > 250, b.left >= -1, b.right <= innerWidth + 1, b.height > 100, d.scrollWidth <= d.clientWidth + 1]; })()`);
    assert.deepEqual(fit, [true, true, true, true, true], id);
    await page.key('Escape');
    await page.until(`!document.querySelector('#${id}').open`);
  }
}, { width: 1280, height: 860 });

check('device settings and window looks: the gear opens them without switching; every arrival and backdrop is its own', 'examples', async (page) => {
  await page.until("document.querySelectorAll('#x-devices .wui-tile-box').length === 4");
  const on = () => page.js("[...document.querySelectorAll('#x-devices input')].map((i) => i.checked).join()");
  const before = await on();
  await page.click('#x-devices .wui-tool');
  await page.until("document.querySelector('#d-lamp').matches(':modal')");
  assert.equal(await on(), before, 'the gear does not switch the lamp');
  await page.key('Escape');
  await page.until("!document.querySelector('#d-lamp').open");
  const seen = new Set();
  const behind = new Set();
  for (const id of await page.js("[...document.querySelectorAll('#x-enters button, #x-blurs button')].map((b) => b.getAttribute('commandfor'))")) {
    await page.js(`document.querySelector('[commandfor="${id}"]').click()`);
    const look = await page.js(`(() => { const d = document.querySelector('#${id}'); const b = getComputedStyle(d, '::backdrop'); return [getComputedStyle(d).animationName, b.backdropFilter + ' ' + b.backgroundColor]; })()`);
    (id.startsWith('e-') ? seen : behind).add(look[id.startsWith('e-') ? 0 : 1]);
    await page.js(`document.querySelector('#${id}').close()`);
  }
  assert.deepEqual([seen.size, behind.size], [8, 6]);
}, { width: 1280, height: 860 });

check('copy code: the source you would write, with the windows it opens, not what the kit has built', 'examples', async (page) => {
  await page.until("document.querySelectorAll('#x-devices .wui-tile-box').length === 4");
  await page.js("Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { window.copied = text; } } })");
  const take = async (selector) => {
    await page.js(`(() => { window.copied = ''; const e = document.querySelector('${selector}'); e.scrollIntoView({ block: 'center' }); e.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); })()`);
    await page.until("!document.querySelector('.code-bar').hidden");
    await page.js("document.querySelector('.code-bar button').click()");
    await page.until('window.copied.length > 0');
    return page.js('window.copied');
  };
  const tiles = await take('#x-devices');
  assert.match(tiles, /<label data-wui="tile" data-icon="bulb" data-settings="d-lamp">/);
  assert.match(tiles, /<dialog data-wui="settings"[^>]*id="d-lamp"/);
  assert.match(tiles, /Needs your server at: .*\/account\/lamp/);
  for (const built of ['wui-tile-box', 'data-wui-ready', 'wui-settings-body', 'wui-portrait-circle', 'data-demo']) assert.equal(tiles.includes(built), false, built);
  const menu = await take('#examples .wui-card');
  assert.match(menu, /data-wui="menu"[\s\S]*id="x-simple"[\s\S]*<dialog data-wui="settings"[\s\S]*id="x-small"/);
  // It never lies on a control of the example it belongs to.
  for (const [address, selector] of [['network', '#n-map-tree'], ['parts', '.wui-card:has([data-wui=counter])'], ['examples', '#examples .wui-card']]) {
    await page.open((await page.js('location.origin')) + '/' + address);
    await page.until("!!document.querySelector('.code-bar') && !document.querySelector('[data-wui]:not([data-wui-ready], dialog[data-wui=sheet])')");
    await sleep(400);
    const covered = await page.js(`(() => { const block = document.querySelector('${selector}'); block.scrollIntoView({ block: 'center' }); block.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); const bar = document.querySelector('.code-bar').getBoundingClientRect(); return [...block.querySelectorAll('button, a, input, select')].filter((e) => e.checkVisibility()).filter((e) => { const b = e.getBoundingClientRect(); return b.width && b.left < bar.right && b.right > bar.left && b.top < bar.bottom - 2 && b.bottom > bar.top + 2; }).map((e) => e.outerHTML.slice(0, 80)); })()`);
    assert.deepEqual(covered, [], address);
  }
  await page.open((await page.js('location.origin')) + '/examples');
  await page.until("document.querySelectorAll('#x-devices .wui-tile-box').length === 4");
  await page.js("Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { window.copied = text; } } })");
  await take('#examples .wui-card');
  // The view shows the same, as text.
  await page.js("document.querySelectorAll('.code-bar button')[1].click()");
  await page.until("document.querySelector('.code-view').matches(':modal')");
  assert.equal(await page.js("document.querySelector('.code-view pre').textContent === window.copied && document.querySelectorAll('.code-view pre *').length === 0"), true);
}, { width: 1280, height: 860 });

check('account: what is typed while saving is not lost, passwords are not kept, groups of boxes are sent whole', 'parts', async (page) => {
  await page.html('<dialog data-wui="settings" id="odd-settings" aria-label="Odd"><section data-title="One" id="odd-one"><form data-save="/account/odd"><input type="hidden" name="deviceId" value="7"><label><input type="checkbox" name="days" value="mon" checked> Mon</label><label><input type="checkbox" name="days" value="tue"> Tue</label><input name="note" aria-label="Note" value="a"><div data-wui="password"><input type="password" name="next" aria-label="New password" autocomplete="new-password"></div></form></section></dialog><button id="odd-open" commandfor="odd-settings" command="show-modal">Open</button><label data-wui="tile" data-settings="odd-settings" id="odd-tile"><input type="checkbox"> Lamp</label>');
  await page.until("document.querySelector('#odd-settings').dataset.wuiReady === '' && document.querySelector('#odd-settings [data-wui=password] button') !== null && !!document.querySelector('#odd-tile').closest('.wui-tile-box')");
  await page.js("window.sent = []; const real = WebLogic.http.request; addEventListener('wui:settings', (e) => sent.push(e.detail.values))");
  await page.call('Network.enable');
  await page.call('Network.emulateNetworkConditions', { offline: false, latency: 700, downloadThroughput: -1, uploadThroughput: -1 });
  const type = (name, value) => page.js(`(() => { const e = document.querySelector('#odd-settings [name=${name}]'); e.value = '${value}'; e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const press = (text) => page.js(`[...document.querySelectorAll('#odd-settings .wui-settings-foot button')].find((b) => b.textContent === '${text}').click()`);
  await page.js("document.querySelector('#odd-open').click()");
  await type('note', 'First');
  await type('next', 'brand-new-secret-1');
  await page.js("document.querySelector('#odd-settings [data-wui=password] button').click()");
  await press('Save');
  await type('note', 'First SECOND');
  await page.js("document.querySelector('#odd-settings .wui-close').click(); document.querySelector('#odd-settings .wui-close').click()");
  await page.until('sent.length === 1');
  assert.deepEqual(await page.js('sent[0]'), { deviceId: '7', days: ['mon'], note: 'First', next: 'brand-new-secret-1' });
  await sleep(200);
  assert.deepEqual(await page.js("(() => { const d = document.querySelector('#odd-settings'); const p = d.querySelector('[name=next]'); return [d.open, d.querySelector('[name=note]').value, d.querySelector('.wui-settings-foot').hidden, p.value, p.getAttribute('value') || '', p.type]; })()"), [true, 'First SECOND', false, '', '', 'password']);
  await page.call('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  // What is taken off the page stays off.
  await page.js("document.querySelector('#odd-tile').remove()");
  await sleep(250);
  assert.equal(await page.js("document.querySelector('#odd-tile') === null && !document.querySelector('.wui-tile-box #odd-tile')"), true);
});

check('notifications: the heading of the list can be read', 'menus', async (page) => {
  await page.until("document.querySelector('#bell-menu').dataset.wuiReady === ''");
  await page.click('#bell-menu');
  await page.until("document.querySelector('#bell-menu + .wui-bell-panel').matches(':popover-open')");
  assert.ok(await page.js("document.querySelector('#bell-menu + .wui-bell-panel .wui-bell-head > strong').getBoundingClientRect().width > 80"));
});

check('dividers: with and without, in every theme, and for a whole page', 'parts', async (page) => {
  const bad = await page.js(`(() => {
    const bad = []; const line = (e, side) => { const s = getComputedStyle(e); return parseFloat(s['border-' + side + '-width']) >= 1 && s['border-' + side + '-style'] !== 'none'; };
    const q = (s) => document.querySelector('#dividers ' + s);
    for (const theme of ${JSON.stringify(THEMES)}) {
      document.documentElement.dataset.wuiTheme = theme;
      const seen = [line(q('.wui-divided > .wui-card-head'), 'block-end'), line(q('.wui-divided > .wui-card-foot'), 'block-start'), line(q('.wui-undivided > .wui-card-head'), 'block-end'), line(q('.wui-undivided > .wui-card-foot'), 'block-start'), line(q('#dd-with > .wui-dialog-head'), 'block-end'), line(q('#dd-without > .wui-dialog-head'), 'block-end'), line(q('.wui-row > hr'), 'inline-start'), line(q('.wui-nav.wui-divided > li + li'), 'block-start')].join();
      if (seen !== 'true,true,false,false,true,false,true,true') bad.push(theme + ' ' + seen);
    }
    document.body.classList.add('wui-divided');
    if (!line(q('#dd-without > .wui-dialog-head'), 'block-end') || line(q('.wui-undivided > .wui-card-head'), 'block-end')) bad.push('page');
    return bad;
  })()`);
  assert.deepEqual(bad, []);
});

check('five sizes, in every theme, for one element and for a page', 'parts', async (page) => {
  await page.until("document.querySelectorAll('#sizes-card [data-wui]:not([data-wui-ready])').length === 0");
  const wrong = await page.js(`(() => {
    const bad = [];
    const rows = [...document.querySelectorAll('#sizes-card [data-wui-size]')];
    for (const theme of ${JSON.stringify(THEMES)}) {
      document.documentElement.dataset.wuiTheme = theme;
      const all = rows.map((row) => ({ button: row.querySelector('.wui-button').offsetHeight, input: row.querySelector('.wui-input').offsetHeight, text: parseFloat(getComputedStyle(row).fontSize) }));
      all.forEach((one, i) => {
        if (one.button < 24 || one.input < 24) bad.push([theme, i, 'too small', JSON.stringify(one)].join(' '));
        if (i && (one.input <= all[i - 1].input || one.text <= all[i - 1].text)) bad.push([theme, i, 'not larger', JSON.stringify([all[i - 1], one])].join(' '));
      });
      const page = [...document.querySelectorAll('.wui-main .wui-button:not(.wui-small, .wui-large, .wui-square)')].find((b) => !b.closest('#sizes-card') && b.offsetHeight).offsetHeight;
      if (Math.abs(page - all[2].button) > 1) bad.push([theme, 'm is not the normal size', page, all[2].button].join(' '));
    }
    document.documentElement.dataset.wuiTheme = 'plainsong';
    const tall = () => rows[2].querySelector('.wui-input').offsetHeight;
    const before = tall();
    wui.theme.size('xs');
    if (tall() !== before) bad.push('an m inside an xs page changed');
    if (document.querySelector('.wui-top .wui-input').offsetHeight >= before) bad.push('the page did not become smaller');
    return bad;
  })()`);
  assert.deepEqual(wrong, []);
});

check('house: movers, limits, week, one switch for all', 'house', async (page) => {
  await page.until(instrumentsReady);
  await page.js("window.log = []; for (const type of ['stop', 'turn', 'press', 'run', 'key', 'placed', 'code', 'ended']) addEventListener('wui:' + type, (e) => log.push(type + ':' + (e.detail.what ?? e.detail.id ?? ''))); addEventListener('change', (e) => log.push('change:' + e.target.name))");
  const value = (name) => page.js(`document.querySelector('[name="${name}"]').value`);
  const log = () => page.js('log.splice(0)');
  // Open, and stopped on the way: it stands where the picture was.
  await page.js("document.querySelector('[name=garage]').value = 0; wui.refresh()");
  await page.until("document.querySelector('[name=garage]').closest('.wui-mover').querySelector('.wui-mover-text').textContent === 'Closed'");
  // Open, then stop a quarter of the way: counted in the picture's own frames, not in the clock of a busy machine.
  assert.equal(await page.js(`(() => { const input = document.querySelector('[name=garage]'); const keys = input.closest('.wui-mover').querySelectorAll('button'); keys[0].click(); const asked = input.value;
    window.halted = new Promise((done) => { let from = null; const look = (now) => { from ??= now; if (now - from < 300) return requestAnimationFrame(look); keys[1].click(); done(); }; requestAnimationFrame(look); });
    return asked; })()`), '100');
  await page.js('window.halted');
  const stopped = Number(await value('garage'));
  assert.ok(stopped > 3 && stopped < 70, `stopped at ${stopped}`);
  assert.ok((await log()).includes('stop:stop'));
  // News of where it really is.
  await page.js("document.querySelector('[name=shutter]').dataset.now = '20'");
  await page.until("document.querySelector('[name=shutter]').closest('.wui-mover').querySelector('.wui-mover-text').textContent === 'Opening 20%'");
  // Two limits push each other, and never cross.
  await page.js("document.querySelector('[name=heat]').focus()");
  for (let i = 0; i < 9; i++) await page.key('ArrowUp');
  assert.deepEqual([await value('heat'), await value('cool')], ['24.5', '26.5']);
  await page.js("document.querySelector('[name=heat]').value = 30; document.querySelector('[name=heat]').dispatchEvent(new Event('input', { bubbles: true }))");
  assert.deepEqual([await value('heat'), await value('cool')], ['28', '30']);
  // A week: pull over three hours of Monday; the value is text a server can read.
  await page.js("document.querySelector('#i-week').value = '2:6-9'; wui.refresh()");
  await pull(page, '.wui-week-grid [data-at="0"]', [0.5, 0.5], [1.6, 0.5], [2.6, 0.5]);
  assert.equal(await value('plan'), '1:0-3; 2:6-9');
  const step = async (width) => { await page.js(`document.querySelector('#i-week').closest('.wui-card').style.width = '${width}'; document.querySelector('.wui-week-grid [data-at="30"]').focus()`); await sleep(60); await page.key('ArrowRight'); const right = await page.js('document.activeElement.dataset.at'); await page.key('ArrowDown'); return [right, await page.js('document.activeElement.dataset.at')]; };
  assert.deepEqual([await step('60rem'), await step('20rem')], [['31', '55'], ['54', '55']]);
  await page.js("document.querySelector('.wui-week-grid [data-day=\"6\"]').click()");
  assert.equal(await value('plan'), '1:0-3; 2:6-9; 7:0-24');
  assert.ok((await log()).length);
  // One switch: some, all, none.
  assert.equal(await page.js("document.querySelector('#i-main').indeterminate"), true);
  await page.click('#i-main');
  const on = () => page.js("[...document.querySelectorAll('#i-strip input')].map((i) => i.checked).join()");
  const first = await on();
  await page.click('#i-main');
  assert.deepEqual([first, await on()].sort(), ['false,false,false,false', 'true,true,true,true']);
});

check('common: knob, bars, keypad, presses, what was done, pins', 'common', async (page) => {
  await page.until(instrumentsReady);
  await page.js("window.log = []; for (const type of ['stop', 'turn', 'press', 'run', 'key', 'placed', 'code', 'ended']) addEventListener('wui:' + type, (e) => log.push(type + ':' + (e.detail.what ?? e.detail.id ?? ''))); addEventListener('change', (e) => log.push('change:' + e.target.name))");
  const value = (name) => page.js(`document.querySelector('[name="${name}"]').value`);
  const log = () => page.js('log.splice(0)');
  // The knob: a quarter turn is six notches, and back.
  await log();
  await pull(page, '.wui-knob > svg', [0.5, 0.2], [0.65, 0.24], [0.76, 0.35], [0.8, 0.5]);
  assert.equal(await value('level'), '18');
  assert.equal((await log()).filter((one) => one === 'turn:right').length, 6);
  // Bars: press the third, press the first twice.
  await pull(page, '#i-controls .wui-bars-row', [0.6, 0.5]);
  assert.equal(await value('fan'), '3');
  assert.equal(await page.js("document.querySelector('[name=fan]').getAttribute('aria-valuetext')"), 'High');
  for (let i = 0; i < 2; i++) await pull(page, '#i-controls .wui-bars-row', [0.1, 0.5]);
  assert.equal(await value('fan'), '0');
  // A code: wrong and right, by its keys.
  const code = (text) => page.js(`for (const digit of '${text}') [...document.querySelectorAll('.wui-keypad-keys button')].find((b) => b.textContent === digit).click()`);
  await code('9999');
  await page.until("[...document.querySelectorAll('.wui-toast')].some((t) => /Try 1234/.test(t.textContent)) && document.querySelector('[name=code]').value === ''");
  await code('1234');
  await page.until("[...document.querySelectorAll('.wui-toast')].some((t) => /The code is right/.test(t.textContent))");
  assert.equal(await page.js("[...document.querySelectorAll('.wui-toast')].some((t) => t.textContent.includes('9999'))"), false);
  // Once, twice, held; and a motor that stops when the window loses the focus.
  await log();
  await page.click('#i-press');
  await sleep(450);
  await page.click('#i-press');
  await page.click('#i-press');
  await sleep(450);
  await page.js("(() => { const b = document.querySelector('#i-press'); b.focus(); b.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true })); })()");
  await sleep(650);
  await page.js("document.querySelector('#i-press').dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true }))");
  await page.js("document.querySelector('#i-run').dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true })); dispatchEvent(new Event('blur'))");
  assert.deepEqual((await log()).filter((one) => /press|run/.test(one)), ['press:single', 'press:double', 'press:hold', 'press:release', 'run:start', 'run:stop']);
  // What was done, in words.
  assert.match(await page.js("document.querySelector('#i-feed').textContent"), /Motor stop/);
  // Pins: by keys, and told.
  await log();
  await page.js("document.querySelector('[data-id=lamp]').focus()");
  await page.key('ArrowRight');
  assert.deepEqual([await page.js("document.querySelector('[data-id=lamp]').dataset.x"), await log()], ['19.0', ['placed:lamp']]);
});

check('readings and states: live, announced, other units, rolling digits, and gone without a trace', 'house', async (page) => {
  await page.until(instrumentsReady);
  const text = (selector) => page.js(`document.querySelector('${selector}').textContent`);
  await page.js("wui.live.set({ 'play.leak': true, 'play.uv': 9, 'play.meter': 99999.9, 'play.inside': 20 })");
  await page.until("document.querySelector('#i-leak').textContent.includes('Water')");
  assert.equal(await page.js("document.querySelector('#i-leak').nextElementSibling.textContent"), 'Kitchen sink: Water');
  assert.match(await text('#i-leak time'), /now/);
  await page.until("document.querySelector('#i-uv').getAttribute('aria-valuetext') === '9 Very high'");
  assert.match(await text('#i-meter .wui-sr'), /^99,999\.9 kWh$/);
  await page.js("document.querySelector('#i-reading .wui-unit').click()");
  assert.match(await text('#i-reading strong'), /^68\.\d$/);
  assert.equal(await text('#i-reading .wui-unit'), '°F');
  // A countdown ends once, also when nobody looks.
  await page.js("(() => { const t = document.createElement('output'); t.dataset.wui = 'countdown'; t.dataset.seconds = '1'; t.id = 'short'; window.ends = 0; t.addEventListener('wui:ended', () => ends++); document.querySelector('main').prepend(t); })()");
  await page.until('window.ends === 1', 3000);
  await sleep(400);
  assert.equal(await page.js('ends'), 1);
  // Everything goes away again, and the plain HTML is what is left.
  const gone = () => page.js(`(async () => {
    const all = [...document.querySelectorAll('[data-instruments] [data-wui]')];
    all.forEach((one) => { one.dataset.kept = one.dataset.wui; one.removeAttribute('data-wui'); });
    await new Promise((r) => setTimeout(r, 300));
    return ['.wui-mover-top', '.wui-knob-text', '.wui-keypad-keys', '.wui-week-grid', '.wui-shown', '.wui-zones-bar', '.wui-pad-cross', '.wui-bars-row', '.wui-mixer-seen', '.wui-dial-middle'].filter((s) => document.querySelector('[data-instruments] ' + s));
  })()`);
  assert.deepEqual(await gone(), []);
  await page.open((await page.js('location.origin')) + '/common');
  await page.until(instrumentsReady);
  assert.deepEqual(await gone(), []);
});

check('a sensor that says nothing is not a sensor that says all is well', 'house', async (page) => {
  await page.html('<div id="odd"><output data-wui="state" data-kind="smoke" data-value="unavailable">A</output><output data-wui="state" data-kind="smoke">B</output><output data-wui="state" data-kind="lock" data-value="unknown" data-wui-live="odd.lock">C</output><output data-wui="compass" data-speed="unavailable">D</output><output data-wui="odometer" data-value="-120" data-digits="4">E</output><output data-wui="odometer" data-value="unavailable">F</output><meter data-wui="battery" value="0.8" aria-label="G"></meter><meter data-wui="battery" max="255" value="204" aria-label="H"></meter><output data-wui="reading" data-value="20" data-unit="C" data-other="F:1.8:32" data-wui-live="odd.reading" id="odd-reading">I</output><output data-wui="countdown" data-seconds="90" data-wui-live="odd.left" id="odd-left"></output><output data-wui="countdown" data-seconds="1:30" id="odd-bad">plain</output></div>');
  await page.until("document.querySelector('#odd-reading .wui-unit') !== null");
  const said = await page.js("[...document.querySelectorAll('#odd .wui-state')].map((e) => e.textContent + '/' + e.dataset.tone)");
  assert.deepEqual(said, ['Aunavailable/neutral', 'BUnknown/neutral', 'CUnknown/neutral']);
  assert.equal(await page.js("/NaN|N · 0/.test(document.querySelector('#odd').textContent)"), false);
  assert.deepEqual(await page.js("[...document.querySelectorAll('#odd .wui-odometer .wui-sr')].map((e) => e.textContent.trim())"), ['-120', '–']);
  assert.deepEqual(await page.js("[...document.querySelectorAll('#odd .wui-battery > span')].map((e) => e.textContent)"), ['80%', '80%']);
  assert.equal(await page.js("document.querySelectorAll('#odd output:not([role])').length <= 1"), true, 'no reading is a live region');
  // The unit's button stays the same one while values come in.
  await page.js("document.querySelector('#odd-reading .wui-unit').focus()");
  await page.js("wui.live.set({ 'odd.reading': 21, 'odd.lock': null })");
  await page.until("document.querySelector('#odd-reading strong').textContent.startsWith('21')");
  assert.equal(await page.js("document.activeElement.className"), 'wui-unit');
  // Nothing left is nothing left, and is said once.
  await page.js("window.ends = 0; document.querySelector('#odd-left').addEventListener('wui:ended', () => ends++); wui.live.set('odd.left', 0)");
  await page.until("ends === 1 && document.querySelector('#odd-left strong').textContent === '0:00'");
}, { allow: /a countdown needs/ });

check('nothing sticks out of its card, in any theme at the largest size', 'house?size=xl', async (page) => {
  await page.until(instrumentsReady);
  const find = `(() => { const bad = []; for (const theme of ${JSON.stringify(THEMES)}) { document.documentElement.dataset.wuiTheme = theme;
    for (const card of document.querySelectorAll('[data-instruments] .wui-card')) { const right = card.getBoundingClientRect().right; for (const one of card.querySelectorAll('.wui-keypad-keys > *, .wui-odometer-digits, .wui-state strong, .wui-mover-keys, .wui-pad-row > *, .wui-mixer-row > *, .wui-compass-text')) { const b = one.getBoundingClientRect(); if (b.right > right + 1) bad.push(theme + ' ' + one.className + ' ' + Math.round(b.right - right)); } }
    for (const name of document.querySelectorAll('.wui-state > .wui-shown > span')) if (name.getBoundingClientRect().width < 40) bad.push(theme + ' narrow ' + name.textContent); } return bad.slice(0, 12); })()`;
  assert.deepEqual(await page.js(find), []);
  await page.open((await page.js('location.origin')) + '/common?size=xl');
  await page.until(instrumentsReady);
  assert.deepEqual(await page.js(find), []);
});

check('menu panels: fetched once, any content, keys, in every look', 'menus', async (page) => {
  await page.until("document.querySelectorAll('[data-wui=nav][data-wui-ready]').length >= 7");
  const press = (nav, text) => page.js(`(() => { const b = [...document.querySelectorAll('#${nav} > li > button')].find((x) => x.textContent.trim() === '${text}'); b.focus(); b.click(); })()`);
  await page.js("window.asked = 0; new PerformanceObserver((l) => l.getEntries().forEach((e) => /menu.news/.test(e.name) && asked++)).observe({ type: 'resource' })");
  for (const nav of ['nav-bar', 'nav-mega', 'nav-fly', 'nav-rail', 'nav-side', 'nav-drill']) {
    await press(nav, 'News');
    await page.until(`document.querySelectorAll('#${nav} .wui-menu-card').length === 5`);
    await page.until(`document.querySelector('#${nav}').contains(${focus}) && ${focus}.closest('.wui-menu-panel') !== null`);
    // The panel may still be sliding in.
    await page.until(`(() => { const card = document.querySelector('#${nav} .wui-menu-card'); const b = card.getBoundingClientRect(); return card.checkVisibility({ visibilityProperty: true }) && b.width > 100 && b.x >= 0 && b.right <= innerWidth; })()`);
    if (nav === 'nav-bar') {
      await page.key('ArrowRight');
      assert.equal(await page.js(`${focus}.textContent.includes('Lamps')`), true);
      await page.key('Escape');
      assert.equal(await page.js(`${focus}.textContent.trim()`), 'News');
      await press(nav, 'News');
      await press(nav, 'News');
    }
  }
  assert.equal(await page.js('asked'), 6, 'one question for each menu');
  // A form in a panel: typing is typing.
  await press('nav-bar', 'Visit us');
  await page.until(`${focus}.type === 'email'`);
  for (const letter of 'home') await page.key(letter);
  assert.equal(await page.js(`${focus}.value`), 'home');
  // The sliding menu can be left again, also after a link was followed inside it.
  await page.js("document.querySelector('#nav-drill .wui-menu-card').click()");
  assert.equal(await page.js("[...document.querySelectorAll('#nav-drill > li > .wui-menu-entry')].filter((e) => e.checkVisibility({ visibilityProperty: true })).length >= 5"), true);
  // What a server sends as HTML cannot run.
  const before = page.complaints.length;
  const safe = await page.js(`(async () => {
    window.ran = 0;
    wui.answerFor('/menu/bad', () => new Response('<img src="data:image/png;base64,AA" onerror="ran++"><b onclick="ran++" onerror="ran++">b</b><script>ran++<\\/script><p>text</p>', { headers: { 'Content-Type': 'text/html' } }));
    wui.answerFor('/menu/json', () => new Response(JSON.stringify({ cards: [{ title: '<b>x</b>', href: 'javascript:ran++' }] }), { headers: { 'Content-Type': 'application/json' } }));
    const list = document.createElement('ul');
    for (const address of ['/menu/bad', '/menu/json']) { const item = document.createElement('li'); const own = document.createElement('span'); own.dataset.panel = address; own.textContent = address; item.append(own); list.append(item); }
    list.dataset.wui = 'nav'; list.dataset.look = 'side';
    document.querySelector('main').prepend(list);
    await new Promise((r) => setTimeout(r, 200));
    list.querySelectorAll('.wui-menu-opens').forEach((b) => b.click());
    await new Promise((r) => setTimeout(r, 400));
    return [ran, list.querySelector('p')?.textContent, list.querySelectorAll('script, [onerror], a').length, list.querySelector('.wui-menu-card strong').textContent];
  })()`);
  assert.deepEqual(safe, [0, 'text', 0, '<b>x</b>']);
  // Some Chrome versions also report the policy blocking the handlers that were sent on purpose. Only that is let through.
  page.complaints.push(...page.complaints.splice(before).filter((line) => !line.startsWith('Executing inline event handler violates')));
});

check('a guide in a window: opens on the question, keeps its answers, and some cannot be left', 'parts', async (page) => {
  await page.until("document.querySelector('#guide-window').dataset.wuiReady === ''");
  assert.equal(await page.js("document.querySelector('#guide-window').checkVisibility()"), false);
  await page.click('[commandfor="guide-window"]');
  await page.until("document.querySelector('#guide-window').open");
  assert.match(await page.js("getComputedStyle(document.querySelector('#guide-window'), '::backdrop').backdropFilter"), /blur/);
  await page.js("[...document.querySelectorAll('.wui-guide-foot button')].find((b) => b.textContent === \"Let's go\").click()");
  await page.until(`${focus}.name === 'g-name'`);
  for (const letter of 'Bo') await page.key(letter);
  await page.key('Enter');
  await page.until("[...document.querySelectorAll('#guide-window h2')].some((h) => h.checkVisibility() && /do you make, Bo/.test(h.textContent))");
  // Food, cold, and then something else: the question that is skipped has no answer any more.
  await page.click('[name="g-kind"][value="food"]');
  await page.until("document.querySelector('[name=\"g-cold\"]').checkVisibility()");
  await page.key('Escape');
  await page.until("!document.querySelector('#guide-window').open");
  await page.click('[commandfor="guide-window"]');
  await page.until("document.querySelector('[name=\"g-cold\"]').checkVisibility()");
  await page.click('[name="g-cold"][value="yes"]');
  await page.until("document.querySelector('.wui-guide-answers').checkVisibility()");
  assert.match(await page.js("document.querySelector('.wui-guide-answers').textContent"), /Bo.*Food.*Yes/s);
  await page.js("(() => { const f = document.querySelector('#guide-window form'); f.elements['g-kind'].value = 'boats'; f.querySelector('[name=g-kind]:checked').dispatchEvent(new Event('change', { bubbles: true })); })()");
  assert.equal(await page.js("new FormData(document.querySelector('#guide-window form')).has('g-cold')"), false);
  await page.key('Escape');
  // One that must be answered, opened by the page itself.
  await page.html('<dialog open data-wui="guide" data-must id="must"><form><div class="wui-field"><label for="mm">Name</label><input class="wui-input" id="mm" name="mm" required></div><div class="wui-actions"><button>Send</button></div></form></dialog>');
  await page.until("document.querySelector('#must').matches(':modal')");
  for (let i = 0; i < 3; i++) await page.key('Escape');
  await sleep(300);
  assert.deepEqual(await page.js("[document.querySelector('#must').matches(':modal'), document.querySelector('#must .wui-guide-leave').checkVisibility(), document.activeElement.id]"), [true, false, 'mm']);
});

check('guide: repeaters stay whole, passwords stay secret, answers with commas stay whole', 'order', async (page) => {
  await page.js("document.querySelector('form[data-wl-form]').parentElement.dataset.wui = 'guide'");
  await page.until("document.querySelector('.wui-guide-steps') !== null");
  const parts = await page.js("(() => { const r = document.querySelector('[data-wl-repeater]'); return [r.closest('.wui-guide-step') !== null, r.querySelector('[data-wl-repeater-add]') !== null, r.querySelector('[data-wl-repeater-items]') !== null, [...document.querySelectorAll('.wui-guide-step')].filter((s) => s.contains(r) || r.contains(s)).length, new Set([...document.querySelectorAll('[name=\"Lines[0].Product\"]')]).size]; })()");
  assert.deepEqual(parts, [true, true, true, 1, 1]);
  await page.html('<div data-wui="guide" id="small-guide"><template data-for="who"><h2>Who?</h2></template><template data-for="pin"><h2>Hello <b data-answer="who" id="said"></b></h2></template><form><div class="wui-field"><label for="who">Who</label><input id="who" name="who" value="Lund, Møller &amp; Co"></div><div class="wui-field"><label for="pin">Pin</label><input id="pin" name="pin" type="password" value="hunter2"></div><div class="wui-actions"><button>Send</button></div></form></div>');
  await page.until("document.querySelector('#small-guide').dataset.wuiReady === ''");
  assert.ok((await page.js("document.querySelector('#who').getAttribute('aria-describedby')")).length > 3);
  const next = () => page.js("[...document.querySelectorAll('#small-guide .wui-guide-foot button')].find((b) => b.textContent === 'Next').click()");
  await next();
  await sleep(100);
  assert.equal(await page.js("document.querySelector('#said').textContent"), 'Lund, Møller & Co');
  await next();
  await sleep(100);
  const all = await page.js("document.querySelector('#small-guide .wui-guide-answers').textContent");
  assert.ok(all.includes('Lund, Møller & Co') && !all.includes('hunter2'), all);
});

check('guide: once sent, nothing is kept again until somebody writes', 'parts', async (page) => {
  await page.html('<div data-wui="guide" id="kept-guide" data-remember="kept"><form><div class="wui-field"><label for="kk">Name</label><input class="wui-input" id="kk" name="kk"></div><div class="wui-actions"><button>Send</button></div></form></div>');
  await page.until("document.querySelector('#kept-guide').dataset.wuiReady === ''");
  const kept = () => page.js("localStorage.getItem('wui-guide-kept')");
  const change = () => page.js("document.querySelector('#kk').dispatchEvent(new Event('change', { bubbles: true }))");
  await change();
  assert.notEqual(await kept(), null);
  await page.js("document.querySelector('#kept-guide form').dispatchEvent(new CustomEvent('wl:form-success', { bubbles: true }))");
  await change(); // the page's own doing
  assert.equal(await kept(), null);
  await page.js("document.querySelector('[id=kept-guide] .wui-guide-foot .wui-button:not(.wui-plain)').click()");
  await page.js("(() => { const e = document.querySelector('#kk'); e.closest('section').hidden = false; e.focus(); })()");
  await page.call('Input.insertText', { text: 'Bo' });
  await change();
  assert.match(await kept(), /Bo/);
});

check('asking for a change: back to what is true, whatever kind of control asked', 'parts', async (page) => {
  await page.js("window.next = []; wui.way('test', (changes, { signal }) => new Promise((resolve, reject) => { next.push({ resolve, reject }); signal.addEventListener('abort', () => reject(signal.reason)); }))");
  await page.html('<div id="asks"><input type="checkbox" name="a1" data-wui-send="test:"><input type="radio" name="a2" value="x" checked data-wui-send="test:"><input type="radio" name="a2" value="y" data-wui-send="test:"><input type="number" name="a3" data-wui-send="test:"><select multiple name="a4" data-wui-send="test:"><option selected>1</option><option selected>2</option><option>3</option></select><button type="button" name="a5" data-wui-ask="open" data-wui-send="test:">Open</button><span data-wui-live="a5">closed</span><button type="button" name="a6" aria-pressed="false" data-wui-send="test:">Fan</button><input type="number" data-wui-live="a7" id="a7" data-wui-send="test:"><meter data-wui-live="m1" value="0.5" id="m1"></meter><span data-wui-live="m2" id="m2">old</span></div>');
  const said = () => page.js("(() => { const q = (s) => document.querySelector('#asks ' + s); return [q('[name=a1]').checked, q('[name=a2]:checked').value, q('[name=a3]').value, [...q('[name=a4]').selectedOptions].map((o) => o.value).join(), q('span').textContent, q('[name=a6]').getAttribute('aria-pressed')]; })()");
  const before = await said();
  await page.js("(() => { const q = (s) => document.querySelector('#asks ' + s); q('[name=a1]').click(); q('[value=y]').click(); q('[name=a3]').value = '7'; q('[name=a3]').dispatchEvent(new Event('change', { bubbles: true })); q('[name=a4]').value = '3'; q('[name=a4]').dispatchEvent(new Event('change', { bubbles: true })); q('[name=a5]').click(); q('[name=a6]').click(); })()");
  await sleep(80);
  assert.equal(await page.js("document.querySelector('[name=a6]').getAttribute('aria-pressed')"), 'true', 'what was asked for shows at once');
  await page.js("next.splice(0).forEach((one) => one.reject(new Error('No')))");
  await page.until("document.querySelector('[name=a1]').getAttribute('aria-busy') === null");
  await sleep(80);
  assert.deepEqual(await said(), before);
  // Newer news than what stood there before is what a refusal goes back to.
  await page.js("wui.live.set('a7', 10)");
  await page.until("document.querySelector('#a7').value === '10'");
  await page.js("(() => { const e = document.querySelector('#a7'); e.value = 30; e.dispatchEvent(new Event('change', { bubbles: true })); })()");
  await page.js("wui.live.set('a7', 20)");
  await sleep(60);
  await page.js("next.splice(0).forEach((one) => one.reject(new Error('No')))");
  await page.until("document.querySelector('#a7').value === '20'");
  // "unavailable" is not a number for a meter, and does not stop the others. (The meter keeps what it knew.)
  await page.js("wui.live.set({ m1: 'unavailable', m2: 'new' })");
  await page.until("document.querySelector('#m2').textContent === 'new'");
  assert.deepEqual(await page.js("[document.querySelector('#m1').value, document.querySelector('#m1').classList.contains('wui-stale')]"), [0.5, true]);
});

/** Controls of its own on the parts page, a way of its own that waits to be answered, and a lamp. */
const asks = async (page, html) => {
  await page.js(`(() => {
    window.next = [];
    wui.way('test', (changes, { signal }) => new Promise((resolve, reject) => { next.push({ changes, resolve, reject }); signal.addEventListener('abort', () => reject(signal.reason)); }));
    window.q = (s) => document.querySelector('#asks ' + s);
    window.change = (s, value) => { q(s).value = value; q(s).dispatchEvent(new Event('change', { bubbles: true })); };
  })()`);
  await page.html(`<div id="asks">${html}</div>`);
};
/** WebLogic's save address answers yes or no; its token is given. */
const server = (page, ok) => page.js(`window.fetch = async (url) => new Response(String(url).includes('/lock') ? '{"ok":${ok},"message":"No"}' : '{"token":"t"}', { headers: { 'Content-Type': 'application/json' } })`);

check('a page change takes away only the look the server sent, and a wrong colour selector stops nothing else', 'parts', async (page) => {
  const go = (theme) => page.js(`{ const next = document.implementation.createHTMLDocument(''); if ('${theme}') next.documentElement.setAttribute('data-wui-theme', '${theme}'); WebLogic.bus.emit('navigate:end', { document: next }); }`);
  const theme = () => page.js("document.documentElement.getAttribute('data-wui-theme')");
  await go('uplink');
  assert.equal(await theme(), 'uplink');
  await go('');
  assert.equal(await page.js("document.documentElement.hasAttribute('data-wui-theme')"), false);
  await page.html('<div data-wui-colors="heat" data-items="td["></div><output id="hot" data-wui-colors="heat" data-value="90">90</output>');
  await page.until("document.querySelector('#hot').classList.contains('wui-colored')");
}, { allow: /data-wui-colors/ });

check('asking for a change: two controls of one name, clicked quickly, both show the outcome', 'parts', async (page) => {
  await asks(page, '<input type="checkbox" name="lock" id="a" data-wui-send="test:"><input type="checkbox" name="lock" id="b" data-wui-send="test:"><input type="radio" name="mode" id="x" value="x" checked data-wui-send="test:"><input type="radio" name="mode" id="y" value="y" data-wui-send="test:"><input type="radio" name="mode" id="z" value="z" data-wui-send="test:">');
  const boxes = "[q('#a'), q('#b')].map((e) => [e.checked, e.dataset.wuiState || e.closest('.wui-check')?.dataset.wuiState || '', e.getAttribute('aria-busy')])";
  for (const [answer, shown, state] of [['reject(new Error("No"))', false, 'failed'], ['resolve()', true, 'done']]) {
    await page.js("q('#a').click(); q('#b').click()");
    await page.until('next.length === 1');
    await page.js('next.shift().resolve()');
    await page.until('next.length === 1');
    // The first was saved; when the second is refused, that is what both go back to.
    await page.js(`next.shift().${answer}`);
    await page.until("!q('#a').hasAttribute('aria-busy') && !q('#b').hasAttribute('aria-busy')");
    assert.deepEqual(await page.js(boxes), [[true, state, null], [true, state, null]], shown);
    await page.js("q('#a').checked = q('#b').checked = false; q('#a').defaultChecked = q('#b').defaultChecked = false; wui.live.set('lock', false)");
  }
  await page.js("q('#y').click(); q('#z').click()");
  await page.until('next.length === 1');
  await page.js('next.shift().reject(new Error("No"))');
  await page.until('next.length === 1');
  await page.js('next.shift().reject(new Error("No"))');
  await page.until("q('#x').checked && !q('#y').hasAttribute('aria-busy') && !q('#z').hasAttribute('aria-busy')");
});

check('asking for a change: answers cannot cross, and a sign-in page is not a yes', 'parts', async (page) => {
  await asks(page, '<select name="s" id="s" data-wui-send="test:"><option>a</option><option>b</option><option>c</option><option>d</option></select><input type="checkbox" name="door" id="door" data-wui-send="/lock">');
  await page.js("change('#s', 'b'); change('#s', 'c'); change('#s', 'd')");
  await sleep(80);
  assert.deepEqual(await page.js('next.map((one) => one.changes.s)'), ['b']);
  await page.js('next.shift().resolve()');
  await page.until('next.length === 1');
  assert.deepEqual(await page.js('next.map((one) => one.changes.s)'), ['d'], 'one that was replaced while waiting is never sent');
  await page.js('next.shift().reject(new Error("No"))');
  await page.until("q('#s').value === 'b'");
  await page.js(`window.fetch = async (url) => {
    const answer = new Response(String(url).includes('/lock') ? '<h1>Sign in</h1>' : '{"token":"t"}', { headers: { 'Content-Type': String(url).includes('/lock') ? 'text/html' : 'application/json' } });
    if (String(url).includes('/lock')) Object.defineProperty(answer, 'redirected', { value: true });
    return answer;
  }`);
  await page.js("q('#door').click()");
  await page.until("!q('#door').checked && !q('#door').hasAttribute('aria-busy')");
});

check('instant save of WebLogic: a refusal shows what is really so, on every control of the name', 'parts', async (page) => {
  await asks(page, '<input type="checkbox" name="door" id="a" checked data-wui-live="door" data-wl-save="/lock"><button type="button" name="fan" id="t" aria-pressed="true" data-wui-live="fan" data-wl-save="/lock">Fan</button><input type="number" name="temp" id="n" value="5" data-wui-live="temp" data-wl-save="/lock"><span data-wui-live="door" id="door-lamp">true</span><span data-wui-live="fan" id="fan-lamp">true</span><span data-wui-live="temp" id="temp-lamp">5</span>');
  const settled = (id) => page.until(`q('${id}').dataset.wlSaveState === 'failed'`).then(() => sleep(120));
  await server(page, false);
  // The outside says it is open; locking it is refused: it is still open.
  await page.js("wui.live.set('door', false)");
  await page.until("!q('#a').checked");
  await page.js("q('#a').click()");
  await settled('#a');
  assert.deepEqual(await page.js("[q('#a').checked, q('#door-lamp').textContent]"), [false, 'false']);
  // Saved since then: that is what is so, not the older news.
  await server(page, true);
  await page.js("q('#a').click()");
  await page.until("q('#a').dataset.wlSaveState === 'saved'");
  await server(page, false);
  await page.js("q('#a').click()");
  await settled('#a');
  assert.deepEqual(await page.js("[q('#a').checked, q('#door-lamp').textContent]"), [true, 'true']);
  await page.js("q('#t').click()");
  await settled('#t');
  assert.deepEqual(await page.js("[q('#t').getAttribute('aria-pressed'), q('#fan-lamp').textContent]"), ['true', 'true']);
  // Typed text stays in its field, marked; nothing else takes it for saved.
  await page.js("change('#n', '9')");
  await settled('#n');
  assert.deepEqual(await page.js("[q('#n').value, q('#temp-lamp').textContent]"), ['9', '5']);
});

check('instant save of WebLogic: "no" to the question changes nothing anywhere', 'parts', async (page) => {
  await asks(page, '<input type="checkbox" name="door" id="a" checked data-wui-live="door" data-wl-save="/lock" data-wl-confirm="Unlock?"><span data-wui-live="door" id="lamp">true</span>');
  const no = async () => {
    await page.until("!!document.querySelector('dialog[open]')");
    await sleep(80);
    assert.equal(await page.js("q('#lamp').textContent"), await page.js('window.was'), 'nothing has changed while it asks');
    await page.key('Escape');
    await page.until("!document.querySelector('dialog[open]')");
    await sleep(150);
  };
  await page.js("window.was = 'true'; q('#a').click()");
  await no();
  assert.deepEqual(await page.js("[q('#a').checked, q('#lamp').textContent]"), [true, 'true']);
  await page.js("wui.live.set('door', false)");
  await page.until("!q('#a').checked");
  await page.js("window.was = 'false'; q('#a').click()");
  await no();
  assert.deepEqual(await page.js("[q('#a').checked, q('#lamp').textContent]"), [false, 'false']);
});

check('a control that is taken out stays out; a fieldset switches off and on; new options are drawn', 'parts', async (page) => {
  await page.html('<fieldset disabled id="set"><select data-wui="slide" id="sl"><option>A</option><option disabled>B</option><option>C</option></select><input type="range" data-wui="dial" id="dl"></fieldset>');
  await page.until("document.querySelectorAll('#set [data-wui-ready]').length === 2");
  await page.js("document.querySelector('#set').disabled = false");
  await page.until("[...document.querySelectorAll('#set .wui-slide-choice button')].map((b) => b.disabled).join() === 'false,true,false' && !document.querySelector('#set .wui-dial').matches('[data-off]')");
  await page.js("document.querySelector('#set .wui-slide-choice button').focus()");
  await page.key('ArrowRight');
  assert.equal(await page.js("document.querySelector('#sl').value"), 'C');
  await page.js("document.querySelector('#sl').replaceChildren(new Option('X'), new Option('Y'))");
  await page.until("[...document.querySelectorAll('#set .wui-slide-choice button')].map((b) => b.textContent).join('') === 'XY'");
  await page.js("document.querySelector('#dl').remove(); document.querySelector('#sl').replaceWith(Object.assign(document.createElement('input'), { id: 'other' }))");
  await sleep(250);
  assert.deepEqual(await page.js("[document.querySelector('#dl'), document.querySelector('.wui-main #sl'), document.querySelector('#set .wui-dial, #set .wui-slide-choice'), document.querySelector('#set #other') !== null]"), [null, null, null, true]);
});

// ── Charts: findings of the review ──
/** draw(options, read) makes a chart, reads it and takes it away; `lang` and `dir` are the page's for that long. */
const drawing = async (page) => {
  await page.js(`(() => {
    window.wait = (ms) => new Promise((r) => setTimeout(r, ms));
    window.draw = async ({ lang, dir, width, theme, scheme, ...options }, read) => {
      const root = document.documentElement;
      const before = [root.lang, root.dir];
      if (lang) root.lang = lang;
      if (dir) root.dir = dir;
      const box = document.createElement('div');
      if (theme) { box.dataset.wuiTheme = theme; box.dataset.wuiScheme = scheme; }
      if (width) box.style.width = width + 'px';
      const f = document.createElement('figure');
      box.append(f);
      document.querySelector('main').prepend(box);
      try {
        const c = await wui.chart(f, { animate: 'none', ...options });
        await wait(40);
        return await read(f, c);
      } finally { box.remove(); [root.lang, root.dir] = before; }
    };
    window.texts = (f, selector) => [...f.querySelectorAll(selector)].map((t) => t.textContent);
    window.under = (f) => { const all = [...f.querySelectorAll('.wui-chart-axis text')]; const low = Math.max(...all.map((t) => Number(t.getAttribute('y')))); return all.filter((t) => Number(t.getAttribute('y')) === low).map((t) => t.textContent); };
    window.side = (f) => { const all = [...f.querySelectorAll('.wui-chart-axis text')]; const low = Math.max(...all.map((t) => Number(t.getAttribute('y')))); return all.filter((t) => Number(t.getAttribute('y')) !== low).map((t) => t.textContent); };
    window.tip = (f, c, i) => { c.point(i); return f.querySelector('.wui-chart-tip').textContent; };
    window.cells = (f, c) => { c.showTable(true); return texts(f, 'tbody td'); };
  })()`);
  return (options, read) => page.js(`draw(${JSON.stringify(options)}, ${read})`);
};

check('charts: candles stay inside the picture and tell all four prices', 'charts', async (page) => {
  const of = await drawing(page);
  const data = [{ day: '2026-01-01', open: 9, high: 30, low: 1, close: 12 }, { day: '2026-01-02', open: 12, high: 13, low: 8, close: 9 }];
  const seen = await of({ type: 'candle', data }, `(f, c) => {
    const picture = f.querySelector('svg').getBoundingClientRect(), left = Math.max(...[...f.querySelectorAll('.wui-chart-axis text')].filter((t) => t.getAttribute('text-anchor') === 'end').map((t) => t.getBoundingClientRect().right));
    const inside = [...f.querySelectorAll('.candle line')].every((l) => { const r = l.getBoundingClientRect(); return r.top >= picture.top && r.bottom <= picture.bottom - 20; });
    return [inside, f.querySelector('.candle rect').getBoundingClientRect().left > left, tip(f, c, 0), cells(f, c)[0], f.querySelector('.wui-chart-plot').getAttribute('aria-label')]; }`);
  assert.deepEqual(seen.slice(0, 2), [true, true]);
  for (const text of seen.slice(2, 4)) assert.match(text, /9 → 12 {2}\(1 – 30\)/);
  assert.match(seen[4], /1 – 30/);
  assert.equal(await of({ type: 'candle', data: [{ day: 'a', open: 1, high: null, low: null, close: 2 }, { day: 'b', open: null, high: 3, low: 1, close: 2 }] }, "(f) => f.querySelectorAll('.candle').length + '/' + f.querySelectorAll('.candle line').length + /NaN/.test(f.innerHTML)"), '1/0false');
});

check('charts: marks and values are never rounded into something else', 'charts', async (page) => {
  const of = await drawing(page);
  const large = await of({ data: [{ n: 'a', v: 1000000 }, { n: 'b', v: 1002000 }] }, '(f) => side(f)');
  assert.equal(new Set(large).size, large.length, large.join(' '));
  assert.ok(large.includes('1,000,500'), large.join(' '));
  assert.ok((await of({ type: 'bar', data: [{ n: 'a', v: 2e6 }, { n: 'b', v: 1e6 }] }, '(f) => side(f)')).includes('1M'), 'short where that is true');
  assert.deepEqual(await of({ data: [12, 14, 9] }, '(f) => under(f)'), ['1', '2', '3']);
  const tiny = await of({ type: 'bar', data: [{ n: 'a', v: 4e-8 }, { n: 'b', v: 1e-8 }] }, '(f, c) => [side(f), cells(f, c)]');
  assert.equal(new Set(tiny[0]).size, tiny[0].length, tiny[0].join(' '));
  assert.deepEqual(tiny[1], ['4E-8', '1E-8']);
  const small = await of({ data: [{ n: 'a', v: 0.0004 }, { n: 'b', v: 0.0001 }] }, "(f, c) => [tip(f, c, 0), ...cells(f, c), f.querySelector('.wui-chart-plot').getAttribute('aria-label')]");
  assert.match(small[0], /0\.0004/);
  assert.deepEqual(small.slice(1, 3), ['0.0004', '0.0001']);
  assert.match(small[3], /0\.0001 – 0\.0004/);
  assert.match(await of({ data: Array.from({ length: 300 }, (_, i) => ({ n: `n${i}`, v: i < 200 ? i : i + 0.4 })) }, '(f, c) => tip(f, c, 250)'), /250\.4/);
  assert.match(await of({ data: Array.from({ length: 20 }, (_, i) => ({ n: `n${i}`, v: Math.sin(i) })) }, '(f, c) => tip(f, c, 1)'), /0\.841(?!\d)/, 'and not with all sixteen');
  assert.deepEqual(await of({ data: [0.1 + 0.2, 0.3] }, '(f, c) => [cells(f, c), /NaN|Infinity/.test(f.innerHTML)]'), [['0.3', '0.3'], false]);
});

check('charts: a waterfall with dates, numbers, gaps or nothing', 'charts', async (page) => {
  const of = await drawing(page);
  const dated = await of({ type: 'waterfall', unit: ' kr.', data: [{ m: '2026-01', v: 0.1 }, { m: '2026-02', v: 0.2 }, { m: '2026-03', v: null }, { m: '2026-04', v: -0.05 }] }, '(f, c) => [tip(f, c, 1), cells(f, c), texts(f, "tbody th"), /NaN|null/.test(f.textContent)]');
  assert.match(dated[0], /\+0\.20 kr\./);
  assert.deepEqual(dated[1], ['+0.10 kr.', '+0.20 kr.', '–', '-0.05 kr.', '0.25 kr.']);
  assert.match(dated[2][0], /Jan.*2026/);
  assert.equal(dated[2].at(-1), 'Total');
  assert.equal(dated[3], false);
  assert.deepEqual(await of({ type: 'waterfall', data: [5, 2, -3] }, '(f, c) => [under(f), cells(f, c)]'), [['1', '2', '3', 'Total'], ['+5', '+2', '-3', '4']]);
  for (const type of ['waterfall', 'range', 'candle', 'histogram', 'scatter']) assert.match(await of({ type, data: [] }, '(f) => f.textContent'), /No data yet/, type);
});

check('charts: dates under bars tell the bars apart', 'charts', async (page) => {
  const of = await drawing(page);
  const labels = (type, ...days) => of({ type, data: days.map((d, i) => ({ d, v: i + 1 })) }, '(f) => under(f)');
  assert.deepEqual(await labels('bar', '2026-01-05', '2026-01-06'), ['Jan 5', 'Jan 6']);
  for (const type of ['bar', 'line']) assert.deepEqual(await labels(type, '2026-01-05'), ['Jan 5'], type);
  assert.deepEqual(await labels('bar', '2026-01-03', '2026-01-15', '2026-08-20'), ['Jan 3', 'Jan 15', 'Aug 20']);
  assert.deepEqual(await labels('bar', '2026-01', '2026-02'), ['Jan', 'Feb']);
  assert.deepEqual(await labels('bar', '2025-12', '2026-01'), ['Dec 25', 'Jan 26']);
  assert.match((await labels('bar', '2026-01-05 08:00', '2026-01-06 08:00')).join(), /Jan 5.*8:00.*Jan 6.*8:00/);
  assert.ok((await labels('line', '2026-01-05', '2026-01-06')).every((text) => !/:/.test(text)), 'whole days have no hours');
});

check('charts: an empty column is not the x axis; live values stand on time from the first', 'charts', async (page) => {
  const of = await drawing(page);
  assert.equal(await of({ data: [{ t: 1798288761956, a: 5, b: null }, { t: 1798288771956, a: 6, b: null }] }, '(f, c) => c.data.x.key + c.data.x.kind + c.data.series.map((s) => s.key)'), 'tdatea');
  await page.html('<figure id="live-one" data-wui="chart" data-live="q.cpu q.mem" data-animate="none"><figcaption>Load</figcaption></figure>');
  await page.until("document.querySelector('#live-one').dataset.wuiReady === ''");
  await page.js("wui.live.set('q.cpu', 5)");
  await page.until("document.querySelector('#live-one .wui-chart-marks .dot')");
  await page.js("document.querySelector('#live-one .wui-tool').click()");
  const head = "[...document.querySelectorAll('#live-one thead th')].map((t) => t.textContent)";
  assert.deepEqual(await page.js(head), ['time', 'q.cpu']);
  await page.js("wui.live.set('q.mem', 7)");
  await page.until(`${head}.length === 3`);
  assert.deepEqual(await page.js(head), ['time', 'q.cpu', 'q.mem']);
});

check('charts: one more point keeps the history, the type and the table', 'charts', async (page) => {
  const of = await drawing(page);
  const push = (options, row, read) => of(options, `async (f, c) => { c.push(${JSON.stringify(row)}); for (let i = 0; i < 100 && c.frame; i++) await wait(10); return (${read})(f, c); }`);
  assert.deepEqual(await push({ data: 'a,b,c\n1,2,3\n2,4,5' }, { a: '3', b: 6, c: 7 }, '(f, c) => c.data.series.map((s) => s.values.join())'), ['2,4,6', '3,5,7']);
  assert.equal(await push({ data: { n: ['a', 'b'], v: [1, 2] } }, { n: 'c', v: 3 }, '(f, c) => c.data.x.values + c.data.series[0].values'), 'a,b,c1,2,3');
  assert.equal(await push({ data: [12, 14, 9] }, 7, '(f, c) => c.data.x.values + "|" + c.data.series[0].values'), '1,2,3,4|12,14,9,7');
  assert.equal(await push({ type: 'candle', data: [{ d: 'a', open: 1, high: 4, low: 0, close: 2 }, { d: 'b', open: 2, high: 4, low: 0, close: 1 }] }, { d: 'c', open: 2, high: 5, low: 1, close: 3 }, "(f) => f.querySelectorAll('.candle').length"), 3);
  assert.equal(await push({ type: 'histogram', data: [1, 2, 2, 3, 3, 3, 4] }, 3, '(f, c) => c.data.series[0].values.reduce((a, b) => a + b)'), 8);
  assert.equal(await push({ type: 'pie', data: [{ n: 'a', v: 1 }] }, { n: 'b', v: 1 }, "(f) => f.querySelectorAll('.slice').length + '/' + f.querySelectorAll('.wui-chart-legend button').length"), '2/2');
  assert.equal(await push({ type: 'scatter', data: [{ x: 1, y: 1 }, { x: 2, y: 2 }] }, { x: 3, y: 3 }, "(f) => f.querySelectorAll('.dot').length"), 3);
  assert.equal(await push({ data: Array.from({ length: 80 }, (_, i) => ({ n: `n${i}`, v: i })) }, { n: 'x', v: 1 }, '(f, c) => c.data.x.values.length'), 80, 'a long history is not cut to 60');
  assert.deepEqual(await of({ data: [{ n: 'a', v: 1 }] }, "async (f, c) => { c.showTable(true); c.push({ n: 'b', v: 2 }); return texts(f, 'tbody td'); }"), ['1', '2']);
  // On the page: columns first, then a live value.
  await page.html('<figure id="live-two" data-wui="chart" data-live="q.disk" data-animate="none"><script type="application/json">{"time":["2026-01-05 10:00","2026-01-05 10:01","2026-01-05 10:02"],"q.disk":[1,2,3]}</script></figure>');
  await page.until("document.querySelector('#live-two .wui-chart-marks .line')");
  await page.js("wui.live.set('q.disk', 4)");
  await page.js("document.querySelector('#live-two .wui-tool').click()");
  await page.until("texts(document.querySelector('#live-two'), 'tbody td').join() === '1,2,3,4'"); // also with the table open
});

check('charts: an older, slower answer does not come back over a newer one', 'charts', async (page) => {
  await drawing(page);
  await page.js(`(() => { const real = window.fetch; window.fetch = async (url, options) => {
    const name = /answer-(\\w+)/.exec(url)?.[1];
    if (!name) return real(url, options);
    await wait(name === 'slow' ? 400 : 50); // as if it could not be stopped
    return new Response(JSON.stringify([{ n: name, v: 1 }]), { headers: { 'Content-Type': 'application/json' } });
  }; })()`);
  await page.html('<figure id="late" data-wui="chart" data-type="bar" data-animate="none" data-src="/answer-slow"></figure>');
  await page.until("document.querySelector('#late').dataset.wuiReady === ''");
  await page.js("document.querySelector('#late').dataset.src = '/answer-fast'");
  await page.until("under(document.querySelector('#late')).join() === 'fast'");
  assert.equal(await page.js("document.querySelector('#late').hasAttribute('data-wui-busy')"), false);
  await sleep(500);
  assert.equal(await page.js("under(document.querySelector('#late')).join()"), 'fast');
});

check('charts: decimal commas in files and tables', 'charts', async (page) => {
  const of = await drawing(page);
  const values = (data, lang) => of({ data, lang }, '(f, c) => c.data.series.map((s) => s.values.join())');
  assert.deepEqual(await values('d;v\na;0,125\nb;0,250'), ['0.125,0.25']);
  assert.deepEqual(await values('d;v\na;12,5\nb;13,5'), ['12.5,13.5']);
  assert.deepEqual(await values('d;v;w\na;1.234,5;1,234\nb;2.000,25;2,5'), ['1234.5,2000.25', '1.234,2.5']);
  assert.deepEqual(await values('d;v\na;1.234\nb;12.345', 'da'), ['1234,12345']);
  assert.deepEqual(await values('d;v\na;1.234\nb;2.5'), ['1.234,2.5'], 'a point that can only be a decimal point is one');
  assert.deepEqual(await values('d,v\na,1.5\nb,"1,234"'), ['1.5,1234']);
  assert.deepEqual(await values([{ d: 'a', v: '1,234' }, { d: 'b', v: '−2,000' }]), ['1234,-2000']);
  const table = (lang, id, cells) => `<table id="${id}" lang="${lang}" data-wui="chart" data-animate="none"><thead><tr><th>D</th><th>V</th></tr></thead><tbody>${cells.map((cell, i) => `<tr><td>r${i}</td>${cell}</tr>`).join('')}</tbody></table>`;
  await page.html(`<div>${table('da', 'one', ['<td>1.234</td>', '<td>0,125</td>'])}${table('da', 'two', ['<td data-value="1.234">1,234</td>', '<td data-value="2.125">2,125</td>'])}${table('en', 'three', ['<td>1,234</td>', '<td>2.5</td>'])}</div>`);
  await page.until("['one', 'two', 'three'].every((id) => document.querySelector('#' + id).closest('figure')?.querySelector('.wui-chart-marks .line'))");
  const label = (id) => page.js(`document.querySelector('#${id}').closest('figure').querySelector('.wui-chart-plot').getAttribute('aria-label')`);
  assert.match(await label('one'), /0\.125 – 1,234/);
  assert.match(await label('two'), /1\.234 – 2\.125/);
  assert.match(await label('three'), /2\.5 – 1,234/);
  assert.deepEqual(page.complaints, []);
  await of({ data: [{ d: 'a', v: '12 kr.' }, { d: 'b', v: '14 kr.' }] }, '() => 0');
  assert.match(page.complaints.join(), /the column 'v' of a chart looks like numbers, but '12 kr\.'/);
}, { allow: /looks like numbers/ });

check('charts: years and dates as names', 'charts', async (page) => {
  const of = await drawing(page);
  const years = [{ year: 2020, v: 1 }, { year: 2021, v: 3 }, { year: 2022, v: 2 }];
  for (const type of ['line', 'bar']) assert.deepEqual(await of({ type, data: years }, '(f, c) => [under(f).join(), /2020/.test(tip(f, c, 0)), c.showTable(true) || texts(f, "tbody th").join()]'), ['2020,2021,2022', true, '2020,2021,2022'], type);
  const months = [{ m: '2026-01', v: 3 }, { m: '2026-02', v: 2 }, { m: '2026-03', v: 1 }];
  for (const type of ['radar', 'funnel']) assert.match(await of({ type, data: months }, "(f, c) => texts(f, '.wui-chart-axis text').join() + '|' + tip(f, c, 0)"), /^Jan 1, 2026.*\|Jan 1, 2026/, type);
  for (const data of [months, years]) assert.ok((await of({ type: 'bar', lying: true, data }, "(f) => texts(f, '.wui-chart-axis text[text-anchor=end]')")).every((text) => /202\d$/.test(text)), 'lying bars have room for their names');
});

check('charts: nothing is drawn outside the scale', 'charts', async (page) => {
  const of = await drawing(page);
  const bands = (from, to, low, high) => of({ bands: [{ from, to }], data: [{ n: 'a', v: low }, { n: 'b', v: high }] }, "(f) => [...f.querySelectorAll('.wui-chart-bands rect')].map((r) => [r.getAttribute('y'), r.getAttribute('height')].map(Number))");
  assert.deepEqual(await bands(0, 20, 80, 100), []);
  assert.deepEqual(await bands(60, 100, 10, 30), []);
  assert.deepEqual(await bands(0, 20, 0, 40), [[133, 121]]);
  const log = await of({ type: 'bar', scale: 'log', data: [{ n: 'a', v: 10 }, { n: 'b', v: 100 }, { n: 'c', v: 1000 }, { n: 'd', v: 0 }, { n: 'e', v: -1000 }] }, "(f) => [...f.querySelectorAll('path[data-i]')].map((p) => Math.round(p.getBBox().height))");
  assert.equal(log.length, 3, 'zero and less are gaps');
  assert.ok(log[0] > 20 && Math.abs(log[1] - 2 * log[0]) < 3 && Math.abs(log[2] - 3 * log[0]) < 3, log.join());
  assert.equal(await of({ scale: 'log', data: [{ n: 'a', v: 10 }, { n: 'b', v: 0 }, { n: 'c', v: 1000 }] }, "(f) => f.querySelectorAll('.dot').length + '/' + f.querySelectorAll('.line').length"), '2/0');
  assert.equal(await of({ scale: 'log', data: [{ n: 'a', v: -5 }, { n: 'b', v: 0 }] }, "(f) => /NaN|Infinity/.test(f.innerHTML)"), false);
  assert.ok(await of({ min: 50, data: [{ n: 'a', v: 20 }, { n: 'b', v: 90 }] }, "(f) => f.querySelector('.line').getBBox().y + f.querySelector('.line').getBBox().height <= 254.1"), 'data-min does not push values out');
});

check('charts: what was switched off comes back when nothing else is left', 'charts', async (page) => {
  const of = await drawing(page);
  const seen = await of({ data: [{ n: 'a', x: 1, y: 2 }, { n: 'b', x: 2, y: 3 }] }, `async (f, c) => {
    f.querySelector('.wui-chart-legend button').click();
    c.update([{ n: 'a', x: 1, y: 2 }, { n: 'b', x: 2, y: 4 }]);
    const still = f.querySelectorAll('.wui-chart-marks .line').length;
    c.update([{ n: 'a', x: 1 }, { n: 'b', x: 2 }]);
    return [still, f.querySelectorAll('.wui-chart-marks .line').length, /No data/.test(f.textContent)]; }`);
  assert.deepEqual(seen, [1, 1, false]);
});

check('charts: a moved chart keeps its title, and one that is gone is freed', 'charts', async (page) => {
  await drawing(page);
  await page.html('<div><figure id="carried" data-wui="chart" data-animate="none"><figcaption>Our title</figcaption><script type="application/json">[1,2,3]</script></figure><section id="carried-around"><table id="carried-too" data-wui="chart" data-animate="none"><caption>In a table</caption><tr><th>a</th><th>b</th></tr><tr><td>x</td><td>1</td></tr></table></section></div>');
  await page.until("document.querySelectorAll('#carried .line, #carried-around .dot').length === 2");
  const titles = () => page.js("[...document.querySelectorAll('#carried, #carried-around')].map((e) => e.querySelectorAll('figcaption').length + e.querySelector('figcaption').textContent + '|' + e.querySelector('.wui-chart-plot').getAttribute('aria-label').split('.')[0])");
  const before = await titles();
  assert.deepEqual(before, ['1Our title|Our title', '1In a table|In a table']);
  await page.js("(async () => { for (const e of document.querySelectorAll('#carried, #carried-around > figure')) { const p = e.parentNode, next = e.nextSibling; e.remove(); await wait(200); p.insertBefore(e, next); } })()");
  await page.until("document.querySelectorAll('#carried .line, #carried-around .dot').length === 2");
  assert.deepEqual(await titles(), before);
  await page.js(`(async () => { window.gone = []; for (let i = 0; i < 20; i++) { const f = document.createElement('figure'); document.querySelector('main').append(f); const c = await wui.chart(f, { animate: 'none', data: [1, 2, 3] }); await wait(5); gone.push(new WeakRef(c)); f.remove(); } })()`);
  let left = 20;
  for (let i = 0; i < 25 && left > 1; i++) {
    await sleep(150);
    await page.call('HeapProfiler.collectGarbage');
    left = await page.js('gone.filter((one) => one.deref()).length');
  }
  assert.ok(left <= 1, `${left} of 20 are still in memory`);
  // The one watcher they share still tells those on the page.
  await page.js("document.querySelector('#carried svg').firstChild.dataset.old = ''; document.documentElement.dataset.wuiTheme = 'ledger'; 0");
  await page.until("!document.querySelector('#carried [data-old]')");
});

check('charts: after a failed load nothing old can be read, and it recovers', 'charts', async (page) => {
  await drawing(page);
  await page.js(`(() => { const real = window.fetch; window.fetch = async (url, options) => /answer-/.test(url) ? (/bad/.test(url) ? new Response('', { status: 404 }) : new Response('[{"n":"a","v":41},{"n":"b","v":42}]', { headers: { 'Content-Type': 'application/json' } })) : real(url, options); })()`);
  await page.html('<figure id="fails" data-wui="chart" data-animate="none" data-src="/answer-good"><figcaption>Sums</figcaption></figure>');
  await page.until("document.querySelector('#fails .line')");
  await page.js("document.querySelector('#fails .wui-tool').click()");
  await page.js("document.querySelector('#fails').dataset.src = '/answer-bad'");
  await page.until("/could not be loaded/.test(document.querySelector('#fails svg').textContent)");
  const seen = await page.js("[document.querySelector('#fails .wui-chart-plot').getAttribute('aria-label'), document.querySelector('#fails [role=status]').textContent, document.querySelector('#fails .wui-tool').checkVisibility(), document.querySelector('#fails .wui-chart-table').checkVisibility(), document.querySelector('#fails .wui-chart-plot').checkVisibility()]");
  assert.deepEqual(seen, ['Sums. The data could not be loaded', 'The data could not be loaded', false, false, true]);
  await page.js("document.querySelector('#fails .wui-chart-plot').focus()");
  await page.key('ArrowRight');
  assert.doesNotMatch(await page.js("document.querySelector('#fails [role=status]').textContent + document.querySelector('#fails .wui-chart-tip').checkVisibility()"), /4[12]|true/);
  await page.js("document.querySelector('#fails').dataset.src = '/answer-good'");
  await page.until("document.querySelector('#fails .line')");
  assert.deepEqual(await page.js("[document.querySelector('#fails .wui-tool').checkVisibility(), document.querySelector('#fails [role=status]').textContent]"), [true, '']);
}, { allow: /the chart has no data/ });

check('charts: words stay in their places from right to left, and in a small radar', 'charts', async (page) => {
  const of = await drawing(page);
  const parts = [{ n: 'Alpha', v: 60 }, { n: 'Beta', v: 30 }, { n: 'Gamma', v: 25 }];
  for (const dir of ['ltr', 'rtl']) {
    assert.ok(await of({ dir, type: 'treemap', data: parts }, "(f) => { const boxes = [...f.querySelectorAll('rect.slice')].map((r) => r.getBoundingClientRect()); const words = [...f.querySelectorAll('.inside')].map((t) => t.getBoundingClientRect()); return words.length === 6 && words.every((t) => boxes.some((b) => t.left >= b.left && t.right <= b.right && t.top >= b.top && t.bottom <= b.bottom)); }"), `treemap ${dir}`);
    assert.deepEqual(await of({ dir, type: 'radar', data: [...parts, { n: 'Delta', v: 40 }, { n: 'Epsilon', v: 50 }] }, "(f, c) => { const middle = f.querySelector('svg').getBoundingClientRect(); const x = middle.left + middle.width / 2; return [...f.querySelectorAll('.wui-chart-axis text')].slice(1).map((t) => { const r = t.getBoundingClientRect(); return r.left > x ? 'right' : r.right < x ? 'left' : 'over'; }); }"), ['right', 'right', 'left', 'left'], `radar ${dir}`);
    for (const type of ['funnel', 'waterfall', 'bar', 'radar', 'heat']) assert.deepEqual(await of({ dir, type, lying: true, goals: type === 'bar' ? [{ value: 5, name: 'Goal' }] : [], data: parts }, "(f) => { const s = f.querySelector('svg').getBoundingClientRect(); return [...f.querySelectorAll('svg text')].filter((t) => { const r = t.getBoundingClientRect(); return r.left < s.left - 1 || r.right > s.right + 1; }).map((t) => t.textContent); }"), [], `${type} ${dir}`);
  }
  const overlaps = "(f) => { const all = [...f.querySelectorAll('svg text')].map((t) => t.getBoundingClientRect()); return all.some((a, i) => all.some((b, k) => k > i && a.left < b.right && b.left < a.right && a.top < b.bottom - 2 && b.top < a.bottom - 2)); }";
  for (const width of [230, 270, 320, 600]) assert.equal(await of({ width, type: 'radar', data: [{ s: 'Woodwork', v: 9 }, { s: 'Paint', v: 5 }, { s: 'Prices', v: 10 }, { s: 'Speed', v: 7 }] }, overlaps), false, `radar, ${width} px`);
});

check('charts: numbers on heat maps and funnels reach 4.5 to 1 in all looks', 'charts', async (page) => {
  const of = await drawing(page);
  const read = `(f) => {
    const pen = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
    const light = (c) => { pen.fillStyle = c; pen.fillRect(0, 0, 1, 1); return [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0) + 0.05; };
    const cells = [...f.querySelectorAll('.cell, .slice')];
    return [...f.querySelectorAll('.inside')].map((t) => { const r = t.getBBox(), x = r.x + r.width / 2, y = r.y + r.height / 2; const cell = cells.find((c) => { const b = c.getBBox(); return x > b.x && x < b.x + b.width && y > b.y && y < b.y + b.height; }); const [a, b] = [t, cell].map((e) => light(getComputedStyle(e).fill)); return Math.max(a, b) / Math.min(a, b); }); }`;
  const weak = [];
  for (const theme of THEMES) for (const scheme of ['light', 'dark']) for (const [type, data] of [['heat', [{ h: 'a', ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`s${i}`, i * 3])) }, { h: 'b', ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`s${i}`, i * 3 + 1.5])) }]], ['funnel', [100, 95, 90, 85, 80].map((v, i) => ({ s: `s${i}`, v }))], ['treemap', Array.from({ length: 8 }, (_, i) => ({ s: `s${i}`, v: 10 }))]]) {
    const found = await of({ theme, scheme, type, data }, read);
    assert.ok(found.length >= 5, `${type}: ${found.length}`);
    if (Math.min(...found) < 4.5) weak.push(`${theme} ${scheme} ${type} ${Math.min(...found).toFixed(2)}`);
  }
  assert.deepEqual(weak, []);
});

// ── Charts: zoom, pan and a shared crosshair ──
/** make(id, options) puts a chart first on the page and keeps it as window[id]; hourly(n) is n hours from 1 January. */
const zooming = (page) => page.js(`(() => {
  window.wait = (ms) => new Promise((r) => setTimeout(r, ms));
  window.begin = new Date(2026, 0, 1).getTime();
  window.HOUR = 36e5;
  window.hourly = (n, from = 0) => Array.from({ length: n }, (_, i) => ({ time: begin + (from + i) * HOUR, a: (from + i) % 17 }));
  window.hours = (range) => [(range.from - begin) / HOUR, (range.to - begin) / HOUR].map((v) => Math.round(v * 100) / 100);
  window.make = async (id, options) => {
    const f = Object.assign(document.createElement('figure'), { id: id + '-figure' });
    f.append(Object.assign(document.createElement('figcaption'), { textContent: 'Load ' + id }));
    document.querySelector('main').prepend(f);
    window[id] = await wui.chart(f, { animate: 'none', zoom: true, data: hourly(101), ...options });
    f.scrollIntoView({ block: 'center' });
    await wait(60);
    return true;
  };
  window.plot = (id) => window[id].plot;
  window.box = (id) => { const c = window[id], r = c.svg.getBoundingClientRect(), b = c.geometry.box; return { left: r.x + b.left, width: b.right - b.left, y: r.y + (b.top + b.bottom) / 2 }; };
  window.wheel = (id, part, more) => { const b = box(id); const e = new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: b.left + part * b.width, clientY: b.y, ...more }); plot(id).dispatchEvent(e); return e.defaultPrevented; };
  window.tools = (id) => [...window[id].figure.querySelectorAll('[data-zoom-tool]')].map((t) => t.getAttribute('aria-disabled') === 'true' ? 0 : 1).join('');
  window.tool = (id, name) => window[id].figure.querySelector('[data-zoom-tool=' + name + ']').click();
  window.ticks = (id) => [...window[id].figure.querySelectorAll('.wui-chart-axis text')].map((t) => t.textContent);
  return true;
})()`);

check('zoom: Ctrl and wheel zoom round the pointer, Shift and wheel move, a wheel alone scrolls the page', 'charts', async (page) => {
  await zooming(page);
  await page.js("make('c', {})");
  assert.deepEqual(await page.js('[wheel("c", 0.5, { deltaY: -100 }), wheel("c", 0.5, { deltaY: 100, shiftKey: true }), c.range().zoomed]'), [false, false, false]);
  const all = await page.js('ticks("c")');
  assert.equal(await page.js('wheel("c", 0.25, { deltaY: -100, ctrlKey: true })'), true);
  // 0.8 of 100 hours, and the hour under the pointer (25) has not moved.
  const zoomed = await page.js('hours(c.range())'); // the pointer stands on whole pixels
  assert.ok(Math.abs(zoomed[0] - 5) < 0.1 && Math.abs(zoomed[1] - 85) < 0.1, String(zoomed));
  assert.notDeepEqual(await page.js('ticks("c")'), all);
  assert.equal(await page.js('wheel("c", 0.5, { deltaY: 40, shiftKey: true })'), true);
  const moved = await page.js('hours(c.range())');
  assert.ok(moved[0] > 6 && Math.abs(moved[1] - moved[0] - 80) < 0.1, String(moved));
  for (let i = 0; i < 12; i++) await page.js('wheel("c", 0.5, { deltaY: 500, metaKey: true })');
  assert.deepEqual(await page.js('[c.range().zoomed, hours(c.range())]'), [false, [0, 100]]);
  // As close as three of the distances between neighbours, not closer.
  for (let i = 0; i < 40; i++) await page.js('wheel("c", 0.5, { deltaY: -500, ctrlKey: true })');
  assert.deepEqual(await page.js('(() => { const [a, b] = hours(c.range()); return [b - a, tools("c")[0]]; })()'), [3, '0']);
  // Without zoom the chart takes no wheel at all and has no buttons.
  await page.js("make('plain', { zoom: false })");
  assert.deepEqual(await page.js('[wheel("plain", 0.5, { deltaY: -100, ctrlKey: true }), plain.figure.querySelector(".wui-chart-zoom").checkVisibility()]'), [false, false]);
});

check('zoom: buttons and keys zoom, move and show everything; the arrows take the picture along', 'charts', async (page) => {
  await zooming(page);
  await page.js("make('c', {})");
  assert.equal(await page.js('tools("c")'), '10000');
  await page.js('tool("c", "zoomIn")');
  assert.deepEqual(await page.js('[hours(c.range()), tools("c")]'), [[25, 75], '11111']);
  assert.match(await page.js('c.status.textContent'), /^Showing .*2026.* – .*2026/);
  assert.match(await page.js('plot("c").getAttribute("aria-label")'), /Showing .* – /);
  await page.js('tool("c", "later")');
  assert.deepEqual(await page.js('hours(c.range())'), [50, 100]);
  assert.equal(await page.js('tools("c")'), '11101', 'no further than the last value');
  await page.js('tool("c", "earlier")');
  assert.deepEqual(await page.js('hours(c.range())'), [25, 75]);
  await page.js('tool("c", "resetZoom")');
  assert.deepEqual(await page.js('[c.range().zoomed, c.status.textContent]'), [false, 'Showing everything']);
  await page.js('plot("c").focus()');
  await page.key('+', { code: 'Equal', vk: 187 });
  assert.deepEqual(await page.js('hours(c.range())'), [25, 75]);
  await page.key('ArrowRight', { modifiers: 8 });
  assert.deepEqual(await page.js('hours(c.range())'), [37.5, 87.5]);
  await page.key('ArrowLeft', { modifiers: 8 });
  // A step over the edge moves the picture, and Home and End go to the ends of all of it.
  await page.key('ArrowRight');
  assert.match(await page.js('c.tip.textContent'), /1:00/);
  await page.key('End');
  assert.deepEqual(await page.js('[hours(c.range())[1] > 99, c.tip.hidden, c.data.x.values[c.at] === begin + 100 * HOUR]'), [true, false, true]);
  await page.key('Home');
  assert.deepEqual(await page.js('[hours(c.range())[0], c.at]'), [0, 0]);
  await page.key('0', { code: 'Digit0', vk: 48 });
  assert.equal(await page.js('c.range().zoomed'), false);
  await page.key('-', { code: 'Minus', vk: 189 });
  assert.equal(await page.js('c.range().zoomed'), false);
});

check('zoom: pulling with the mouse moves what is shown, from right to left too', 'charts', async (page) => {
  await zooming(page);
  const mouse = (type, x, y) => page.call('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  const pull = async (by) => {
    const b = await page.js('box("c")');
    const x = b.left + b.width / 2;
    await mouse('mousePressed', x, b.y);
    for (const part of [0.5, 1]) await mouse('mouseMoved', x + by * b.width * part, b.y);
    await mouse('mouseReleased', x + by * b.width, b.y);
    return page.js('hours(c.range())');
  };
  await page.js("make('c', {})");
  assert.deepEqual(await pull(0.2), [0, 100], 'nothing to move while all is shown');
  await page.js('c.zoom(begin + 25 * HOUR, begin + 75 * HOUR)');
  assert.deepEqual(await pull(0.2), [15, 65]);
  assert.deepEqual(await page.js('[c.tip.hidden, c.gesture]'), [true, false]);
  await page.js("document.documentElement.dir = 'rtl'; c.zoom(); c.zoom(begin + 25 * HOUR, begin + 75 * HOUR)");
  await page.js('c.draw()');
  assert.deepEqual(await pull(0.2), [35, 85]);
  await page.js('plot("c").focus()');
  await page.key('ArrowLeft', { modifiers: 8 });
  assert.deepEqual(await page.js('hours(c.range())'), [47.5, 97.5], 'left is later');
  await page.js("document.documentElement.dir = ''");
});

check('zoom: two fingers pinch and one moves, on a phone 360 px wide, in every look', 'charts', async (page) => {
  await zooming(page);
  await page.js("make('c', {})");
  const touch = (type, ...points) => page.call('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const b = await page.js('box("c")');
  const at = (part) => [b.left + part * b.width, b.y];
  await touch('touchStart', at(0.4));
  await touch('touchStart', at(0.4), at(0.6));
  for (const spread of [0.15, 0.2]) await touch('touchMove', at(0.5 - spread), at(0.5 + spread));
  await touch('touchEnd');
  const pinched = await page.js('hours(c.range())');
  assert.ok(Math.abs(pinched[0] - 25) < 2 && Math.abs(pinched[1] - 75) < 2, `twice as far apart is half as much: ${pinched}`);
  await touch('touchStart', at(0.5));
  for (const part of [0.6, 0.7]) await touch('touchMove', at(part));
  await touch('touchEnd');
  const pulled = await page.js('hours(c.range())');
  assert.ok(pulled[0] < pinched[0] - 5 && Math.abs(pulled[1] - pulled[0] - (pinched[1] - pinched[0])) < 0.1, `${pinched} then ${pulled}`);
  const bad = await page.js(`(async () => { const bad = []; for (const dir of ['ltr', 'rtl']) for (const scheme of ['light', 'dark']) for (const theme of ${JSON.stringify(THEMES)}) {
    Object.assign(document.documentElement, { dir }); Object.assign(document.documentElement.dataset, { wuiTheme: theme, wuiScheme: scheme });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const frame = c.figure.getBoundingClientRect();
    if (document.documentElement.scrollWidth > innerWidth || [...c.figure.querySelectorAll('.wui-chart-head .wui-tool')].some((t) => { const r = t.getBoundingClientRect(); return !r.width || r.left < frame.left - 12 || r.right > frame.right + 12; })) bad.push(theme + ' ' + scheme + ' ' + dir);
  } return bad; })()`);
  assert.deepEqual(bad, []);
}, { width: 360, height: 800, touch: true });

check('zoom: range(), zoom() and wui:range; finer rows are drawn where they are, and the table says all of it', 'charts', async (page) => {
  await zooming(page);
  await page.js("make('c', {})");
  await page.js("window.told = []; c.figure.addEventListener('wui:range', (e) => told.push(e.detail))");
  await page.js("c.zoom('2026-01-02T00:00', new Date(begin + 34 * HOUR))");
  await page.until('told.length === 1');
  assert.deepEqual(await page.js('[hours(told[0]), told[0].zoomed, told[0].kind, hours(c.range())]'), [[24, 34], true, 'date', [24, 34]]);
  const dots = () => page.js('plot("c").querySelector(".wui-chart-marks .line").getAttribute("d").split("L").length');
  assert.equal(await dots(), 13, 'the eleven in the picture and one on each side');
  await page.js('c.detail(Array.from({ length: 101 }, (_, i) => ({ time: begin + 24 * HOUR + i * 6 * 6e4, a: 5 })))');
  await page.until('plot("c").querySelector(".wui-chart-marks .line").getAttribute("d").split("L").length > 90');
  // Now it can be looked at more closely than the rows from the start allowed.
  for (let i = 0; i < 20; i++) await page.js('c.zoomBy(0.5)');
  assert.deepEqual(await page.js('(() => { const [a, b] = hours(c.range()); return Math.round((b - a) * 10) / 10; })()'), 0.3);
  await page.js('c.showTable(true)');
  assert.equal(await page.js('c.table.querySelectorAll("tbody tr").length'), 101 - 11 + 101, 'the rows from the start outside the finer ones, and those');
  assert.equal(await page.js('c.figure.querySelector(".wui-chart-zoom").checkVisibility()'), false);
  await page.js('c.showTable(false); c.zoom(begin, begin + 80 * HOUR)');
  await page.until('plot("c").querySelector(".wui-chart-marks .line").getAttribute("d").split("L").length === 82');
  await page.js('told.length = 0; c.zoom(); c.showTable(true)');
  assert.deepEqual(await page.js('[told.length, told[0].zoomed, hours(told[0])]'), [1, false, [0, 100]], 'zoom() from code is told at once');
  assert.equal(await page.js('c.table.querySelectorAll("tbody tr").length'), 191, 'also while it is not zoomed');
  await page.js('c.detail(null)');
  assert.equal(await page.js('c.table.querySelectorAll("tbody tr").length'), 101);
  await page.js('c.zoom(); c.zoom()');
  await sleep(250);
  assert.equal(await page.js('told.length'), 1, 'nothing is told that has not changed');
  // A wheel turns in many steps: they are told once, when it rests.
  await page.js('told.length = 0; for (let i = 0; i < 5; i++) c.zoomBy(0.8)');
  assert.equal(await page.js('told.length'), 0);
  await page.until('told.length === 1');
});

check('zoom: new and live values leave the zoom where it is, or follow the newest', 'charts', async (page) => {
  await zooming(page);
  await page.js("make('c', {})");
  await page.js('c.zoom(begin + 20 * HOUR, begin + 40 * HOUR)');
  await page.js('c.push(hourly(1, 101)[0])');
  assert.deepEqual(await page.js('hours(c.range())'), [20, 40]);
  await page.js('c.update(hourly(110))');
  assert.deepEqual(await page.js('hours(c.range())'), [20, 40]);
  await page.js('c.zoom(begin + 89 * HOUR, begin + 109 * HOUR)');
  await page.js('c.push(hourly(1, 110)[0])');
  assert.deepEqual(await page.js('hours(c.range())'), [90, 110]);
  await page.js('for (let i = 111; i < 121; i++) c.push(hourly(1, i)[0], { keep: 100 })');
  assert.deepEqual(await page.js('hours(c.range())'), [100, 120]);
  await page.js('c.update(hourly(300))');
  assert.deepEqual(await page.js('hours(c.range())'), [279, 299]);
  await page.js('c.zoom(begin + 20 * HOUR, begin + 40 * HOUR); c.update(hourly(50, 1000))');
  assert.equal(await page.js('c.range().zoomed'), false, 'nothing of what was looked at is left');
});

check('zoom: bars, candles, names and points', 'charts', async (page) => {
  await zooming(page);
  const names = Array.from({ length: 40 }, (_, i) => ({ n: `N${i}`, a: i === 0 ? 1000 : i }));
  await page.js(`make('c', { type: 'bar', data: ${JSON.stringify(names)} })`);
  const bars = () => page.js('plot("c").querySelectorAll(".wui-chart-marks path[data-i]").length');
  await page.js('c.zoom("N10", "N19")');
  assert.deepEqual(await page.js('[c.range().from, c.range().to]'), ['N10', 'N19']);
  assert.equal(await bars(), 12, 'ten in the picture and one on each side');
  assert.ok(await page.js('!ticks("c").includes("1,000") && !ticks("c").includes("N0") && ticks("c").includes("N10")'), 'the scale fits what is shown');
  await page.js('c.tableButton.click()');
  assert.equal(await page.js('c.table.querySelectorAll("tbody tr").length'), 40);
  await page.js("make('d', { type: 'candle', data: hourly(60).map((row) => ({ day: row.time, open: 1, high: 3, low: 0, close: 2 })) })");
  await page.js('d.zoom(begin + 10 * HOUR, begin + 19 * HOUR)');
  assert.deepEqual(await page.js('[hours(d.range()), plot("d").querySelectorAll(".candle").length]'), [[10, 19], 12]);
  await page.js("make('e', { type: 'scatter', data: Array.from({ length: 50 }, (_, i) => ({ x: i, y: i * 2 })) })");
  await page.js('e.zoom(10, 20)');
  assert.deepEqual(await page.js('[e.range().from, e.range().to, plot("e").querySelectorAll(".wui-chart-marks > g").length]'), [10, 20, 11]);
  for (const type of ['pie', 'radar', 'funnel', 'heat']) {
    await page.js(`make('f', { type: '${type}', data: hourly(20) })`);
    assert.equal(await page.js('f.figure.querySelector(".wui-chart-zoom").checkVisibility()'), false, type);
  }
});

check('a shared crosshair: charts of one group show the same time, by pointer and by keys', 'charts', async (page) => {
  await zooming(page);
  await page.js("make('c', { sync: 'g', zoom: false })");
  await page.js("make('d', { sync: 'g', zoom: false, data: hourly(51, 25).reverse() })");
  await page.js("make('e', { sync: 'other', zoom: false })");
  await page.js("window.points = 0; document.addEventListener('wui:point', () => points++)");
  const shown = () => page.js('[c, d, e].map((one) => one.tip.hidden ? null : one.tip.querySelector("p").textContent)');
  await page.js('c.point(30)');
  const [mine, theirs, other] = await shown();
  assert.equal(theirs, mine);
  assert.deepEqual([other, await page.js('points')], [null, 1]);
  await page.js('c.point(5)');
  assert.deepEqual((await shown()).slice(1), [null, null], 'a time the other one does not have');
  await page.js('plot("d").focus()');
  await page.key('End');
  const [first, second] = await shown();
  assert.ok(second && first === second, `${first} / ${second}`);
  await page.key('Escape');
  assert.deepEqual(await shown(), [null, null, null]);
  await page.js('c.point(30); d.draw(); c.draw()');
  assert.ok((await shown())[1], 'a redraw keeps both');
  await page.js('c.leave()');
  assert.deepEqual(await shown(), [null, null, null]);
});

check('zoom: names that repeat stay where they are, and small steps of a pad add up', 'charts', async (page) => {
  await zooming(page);
  await page.js(`(async () => {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    await make('c', { type: 'bar', data: Array.from({ length: 21 }, (_, i) => ({ day: days[i % 7], v: i + 1 })) });
    await make('d', { type: 'bar', data: Array.from({ length: 16 }, (_, i) => ({ name: 'N' + i, v: i + 1 })) });
    window.shown = (chart) => { const now = chart.window(); return [now.low, now.high]; };
  })()`);
  await page.js('c.zoomBy(3 / 21, 0.95)');
  assert.deepEqual(await page.js('shown(c)'), [17, 20]);
  await page.js('c.zoom(); c.zoomBy(0.5, 0.9)');
  const [low, high] = await page.js('shown(c)');
  assert.ok(low >= 9 && high >= 19, `${low} to ${high}`);
  // More than one week: the last name is the one near the other end, not the first of that name.
  await page.js('c.zoom(); c.zoomBy(10 / 21, 0)');
  assert.deepEqual(await page.js('shown(c)'), [0, 10]);
  await page.js('c.panBy(1)');
  assert.deepEqual(await page.js('shown(c)'), [10, 20]);
  await page.js('c.showTable(true); c.showTable(false)');

  await page.js('d.zoom("N2", "N11")');
  await page.js('for (let i = 0; i < 60; i++) d.zoomBy(Math.exp(-0.03), 0.5)');
  assert.equal(await page.js('shown(d)[1] - shown(d)[0]'), 3, 'sixty small steps closer');
  await page.js('for (let i = 0; i < 60; i++) d.zoomBy(Math.exp(0.03), 0.5)');
  assert.ok(await page.js('!d.range().zoomed || shown(d)[1] - shown(d)[0] >= 10'), 'and back out');
  await page.js('d.zoom(); for (let i = 0; i < 12; i++) d.zoomBy(Math.exp(-0.03), 0.5)');
  assert.equal(await page.js('d.range().zoomed'), true, 'small steps from the whole chart');
  await page.js('d.zoom("N0", "N9"); for (let i = 0; i < 100; i++) d.panBy(0.005)');
  assert.deepEqual(await page.js('shown(d)'), [5, 15]);
  // A step from code starts again from what is shown.
  await page.js('d.panBy(0.02); d.zoom("N2", "N11"); d.panBy(0.04)');
  assert.deepEqual(await page.js('shown(d)'), [2, 12]);
});

check('zoom: keys in an empty window, rows that push it out, no data, and a bridge over a long gap', 'charts', async (page) => {
  await zooming(page);
  await page.js(`(async () => {
    await make('c'); await make('d');
    await make('e', { type: 'scatter', data: [0, 1, 2, 9, 1000, 1001, 1009].map((x) => ({ x, y: x % 10 })) });
    window.failed = [];
    addEventListener('error', (event) => failed.push(event.message));
    window.press = (chart, key) => chart.plot.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  })()`);
  await page.js("e.zoom(400, 600); for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End', 'PageDown']) press(e, key)");
  assert.deepEqual(await page.js('[failed, e.range().zoomed]'), [[], true]);

  await page.js("window.told = []; c.figure.addEventListener('wui:range', (e) => told.push(e.detail.zoomed)); c.zoom(begin + 12 * HOUR, begin + 22 * HOUR)");
  await page.js('for (let i = 101; i < 180; i++) c.push({ time: begin + i * HOUR, a: i }, { keep: 60 })');
  assert.deepEqual(await page.js('[told, c.view, c.range().zoomed]'), [[true, false], null, false]);
  await page.js("told.length = 0; c.zoom(begin + 130 * HOUR, begin + 140 * HOUR); c.update(hourly(20))");
  assert.deepEqual(await page.js('[told, c.view]'), [[true, false], null], 'also with new data');

  await page.js('d.zoom(begin + 10 * HOUR, begin + 40 * HOUR)');
  assert.equal(await page.js("d.figure.classList.contains('wui-zoomed')"), true);
  await page.js('d.update([])');
  assert.equal(await page.js("d.figure.matches('.wui-zoomed, .wui-zoomable')"), false);

  await page.js("(async () => { await make('f', { gaps: 'bridge', data: hourly(101).map((row, i) => (i >= 20 && i < 60 ? { ...row, a: null } : row)) }); f.zoom(begin + 30 * HOUR, begin + 45 * HOUR); })()");
  assert.equal(await page.js("f.figure.querySelectorAll('.bridge').length"), 1);
});

check('charts: the shared crosshair stays on the same value while rows arrive', 'charts', async (page) => {
  await zooming(page);
  await page.js("(async () => { await make('c', { sync: 'live', zoom: false, data: hourly(20) }); await make('d', { sync: 'live', zoom: false, data: hourly(20) }); })()");
  await page.js(`(() => {
    window.read = (chart) => (chart.tip.hidden ? null : chart.tip.querySelector('p').textContent);
    c.point(5);
  })()`);
  const first = await page.js('read(c)');
  assert.equal(await page.js('read(d)'), first);
  await page.js('d.push({ time: begin + 20 * HOUR, a: 3 }, { keep: 20 })');
  await page.js('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))');
  assert.deepEqual(await page.js('[read(c), read(d)]'), [first, first], 'rows that move the other chart');
  await page.js('c.push({ time: begin + 20 * HOUR, a: 3 }, { keep: 20 })');
  await page.js('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))');
  const moved = await page.js('read(c)');
  assert.notEqual(moved, first);
  assert.equal(await page.js('read(d)'), moved, 'rows that move the chart that is read');
  await page.js('c.leave(); d.draw()');
  assert.deepEqual(await page.js('[read(c), read(d)]'), [null, null]);
});

check('charts: a range passed to a chart with less data does not come back', 'charts', async (page) => {
  await page.until("!!document.querySelector('#z-temp .wui-chart-zoom') && !!document.querySelector('#z-damp .wui-chart-zoom')");
  await page.js(`(async () => {
    window.a = await wui.chart(document.querySelector('#z-temp'));
    window.b = await wui.chart(document.querySelector('#z-damp'));
    b.update(Array.from({ length: 96 }, (_, i) => ({ time: new Date(2026, 11, 10).getTime() + i * 36e5, humidity: 60 + (i % 9) })));
    a.zoom('2026-12-09T00:00', '2026-12-11T00:00');
  })()`);
  await page.js('new Promise((done) => setTimeout(done, 400))');
  assert.deepEqual(await page.js("[a.range().from === new Date(2026, 11, 9).getTime(), b.range().zoomed]"), [true, true]);
});

check('charts: the pair in the gallery zooms together and fetches finer readings', 'charts', async (page) => {
  await page.until("!!document.querySelector('#z-temp .wui-chart-zoom') && !!document.querySelector('#z-damp .wui-chart-zoom')");
  await page.js("(async () => { window.a = await wui.chart(document.querySelector('#z-temp')); window.b = await wui.chart(document.querySelector('#z-damp')); a.zoom('2026-12-05T00:00', '2026-12-06T00:00'); })()");
  await page.until('b.range().zoomed && b.range().from === a.range().from && a.whole.x.values.length > a.over.x.values.length && b.whole.x.values.length > b.over.x.values.length');
  await page.js('a.zoom()');
  await page.until('!b.range().zoomed');
});

// ── Charts: very many points ──
/** many(n) is n minutes from 1 January with noise; spikes(n) puts one high and one low value among them. Steady noise, the same each run. */
const crowds = async (page) => {
  await zooming(page);
  await page.js(`(() => {
    let seed = 1;
    window.noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    window.many = (n) => Array.from({ length: n }, (_, i) => ({ time: begin + i * 6e4, a: Math.round((50 + Math.sin(i / 3000) * 20 + noise() * 10) * 100) / 100 }));
    window.spikes = (n) => { const rows = many(n); rows[Math.round(n * 0.3)].a = 200; rows[Math.round(n * 0.7)].a = -100; return rows; };
    window.dots = (n) => Array.from({ length: n }, (_, i) => ({ x: Math.round(noise() * 1e5) / 100, y: Math.round(noise() * 1e5) / 100, group: i % 100 ? 'common' : 'rare' }));
    /** The corners of the drawn paths, as [x, y]. */
    window.corners = (c, what = '.line') => [...c.plot.querySelectorAll('.wui-chart-marks ' + what)].map((p) => [...p.getAttribute('d').matchAll(/(-?[\\d.]+),(-?[\\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]));
    return true;
  })()`);
};

check('very many points: a line draws what a screen can show, keeps the highest and lowest, and reads every one', 'charts', async (page) => {
  await crowds(page);
  await page.js("make('c', { data: spikes(100000), points: true })");
  const [count, width, top, bottom, box, symbols] = await page.js('(() => { const all = corners(c)[0]; const ys = all.map((p) => p[1]); const b = c.geometry.box; return [all.length, b.right - b.left, Math.min(...ys), Math.max(...ys), [b.top, b.bottom], c.plot.querySelectorAll(".wui-chart-marks .dot").length]; })()');
  assert.ok(count > width && count <= 4 * (width + 2), `${count} corners for ${width} pixels`);
  // The two single values stand out as far as they should: the scale runs from -100 to 200.
  assert.ok(Math.abs(top - box[0]) < 1 && Math.abs(bottom - box[1]) < 1, `${top} ${bottom} in ${box}`);
  assert.equal(symbols, 0, 'no mark on every point');
  // The pointer on the spike reads the spike, not one of the hundred values beside it.
  const spike = await page.js('(() => { const r = c.svg.getBoundingClientRect(), b = c.geometry.box; return [r.x + b.left + (30000 / 99999) * (b.right - b.left), r.y + b.top + 2]; })()');
  await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: spike[0], y: spike[1] });
  assert.deepEqual(await page.js('[c.at, c.tip.querySelector("strong").textContent]'), [30000, '200.00']);
  await page.js('c.leave(); plot("c").focus()');
  await page.key('Home');
  await page.key('ArrowRight');
  assert.equal(await page.js('c.at'), 1, 'the keys step through the values, not through what is drawn');
  // Close up there is room for every value again, with its mark.
  await page.js('c.zoom(begin + 500 * 6e4, begin + 599 * 6e4)');
  assert.deepEqual(await page.js('[corners(c)[0].length, c.plot.querySelectorAll(".wui-chart-marks .dot").length]'), [102, 102]);
});

check('very many points: piles stay closed, bands and gaps stay, in one element of each', 'charts', async (page) => {
  await crowds(page);
  await page.js("make('c', { type: 'area', stack: true, data: many(20000).map((row) => ({ time: row.time, a: row.a, b: Math.round(noise() * 4000) / 100 })) })");
  // The foot of the upper area is the top of the lower one, corner for corner.
  const gap = await page.js(`(() => { const [lower, upper] = corners(c, '.line'); const [, fill] = corners(c, '.fill'); const foot = fill.slice(upper.length).reverse();
    return [lower.length, foot.length, foot.filter((p, i) => String(p) !== String(lower[i])).length]; })()`);
  assert.ok(gap[0] > 500 && gap[0] === gap[1] && gap[2] === 0, String(gap));
  // Holes: thousands of stretches, one path for them and one for the bridges; a value on its own is still drawn.
  await page.js("make('d', { gaps: 'bridge', data: many(20000).map((row, i) => (i % 5 === 4 || (i > 9000 && i < 11000 && i !== 10000) ? { ...row, a: null } : row)) })");
  assert.deepEqual(await page.js('["line:not(.bridge)", "bridge"].map((one) => d.plot.querySelectorAll(".wui-chart-marks ." + one).length)'), [1, 1]);
  assert.match(await page.js('d.plot.querySelector(".wui-chart-marks .line:not(.bridge)").getAttribute("d")'), /M[\d.]+,[\d.]+h0/);
  assert.equal(await page.js('getComputedStyle(d.plot.querySelector(".dense .line")).strokeLinecap'), 'round');
  // A band from low to high keeps the ends of both edges.
  await page.js("make('e', { type: 'range', data: many(20000).map((row, i) => ({ time: row.time, low: i === 7000 ? -100 : row.a - 30, high: row.a })) })");
  assert.ok(await page.js('(() => { const ys = corners(e, ".fill")[0].map((p) => p[1]); return Math.abs(Math.max(...ys) - e.geometry.box.bottom) < 1 && ys.length < 9000; })()'), 'the lowest of the low edge is drawn');
});

check('very many points: a scatter is one path a group, the far one stays, and all can be read', 'charts', async (page) => {
  await crowds(page);
  await page.js("make('c', { type: 'scatter', data: [...dots(100000), { x: 1500, y: 1500, group: 'common' }] })");
  assert.ok(await page.js('c.plot.querySelectorAll(".wui-chart-marks *").length') <= 4);
  assert.deepEqual(await page.js('[...c.plot.querySelectorAll(".wui-chart-marks > g")].map((g) => g.getAttribute("class"))'), ['wui-c2 dense', 'wui-c1 dense'], 'the smaller group on top');
  const far = await page.js('(() => { const r = c.svg.getBoundingClientRect(), a = c.geometry.anchor(100000); return [r.x + a.x - 5, r.y + a.y]; })()');
  await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: far[0], y: far[1] });
  assert.deepEqual(await page.js('[c.at, [...c.tip.querySelectorAll("strong")].map((s) => s.textContent)]'), [100000, ['1,500.00', '1,500.00']]);
  await page.js('plot("c").focus()');
  await page.key('Home');
  await page.key('ArrowRight');
  assert.deepEqual(await page.js('[c.at, c.geometry.n, c.tip.querySelectorAll("li").length]'), [1, 100001, 2]);
  // The legend switches a group off; few enough, and every point is an element of its own.
  await page.js('c.legend.querySelector("button:last-child").click()');
  assert.equal(await page.js('c.plot.querySelectorAll(".wui-chart-marks > g").length'), 1000);
});

check('very many points: the table lists a thousand rows, says so, and follows the zoom, also in Danish', 'charts', async (page) => {
  await crowds(page);
  await page.js("make('c', { data: many(100000) })");
  await page.js('c.tableButton.click()');
  const table = () => page.js('[c.table.querySelectorAll("tbody tr").length, c.table.querySelector("caption")?.textContent, c.table.querySelector("tbody td").textContent]');
  const first = await table();
  assert.deepEqual(first.slice(0, 2), [1000, '1,000 of 100,000 rows are listed. Zoom in on the chart to choose which.']);
  await page.js('c.zoom(begin + 5000 * 6e4, begin + 6999 * 6e4)');
  assert.equal(Number((await table())[2]), await page.js('c.data.series[0].values[5000]'));
  await page.js("document.documentElement.lang = 'da'; c.fillTable()");
  assert.equal((await table())[1], '1.000 af 100.000 rækker er med. Zoom ind i diagrammet for at vælge hvilke.');
  await page.js("document.documentElement.lang = 'en'; make('d', { type: 'scatter', zoom: false, data: dots(3000) })");
  await page.js('d.tableButton.click()');
  assert.deepEqual(await page.js('[d.table.querySelectorAll("tbody tr").length, d.table.querySelector("caption").textContent]'), [1000, '1,000 of 3,000 rows are listed.']);
  await page.js('d.update(dots(1000))');
  assert.deepEqual(await page.js('[d.table.querySelectorAll("tbody tr").length, d.table.querySelector("caption")]'), [1000, null]);
});

check('very many points: on a sharp phone screen, 360 px wide, in every look and direction, and after a new size', 'charts', async (page) => {
  await crowds(page);
  await page.js("make('c', { data: many(50000) })");
  await page.js("make('d', { type: 'scatter', data: dots(50000) })");
  const [count, width] = await page.js('[corners(c)[0].length, c.geometry.box.right - c.geometry.box.left]');
  // Two columns to a pixel, however sharp the screen is.
  assert.ok(count > 4 * width && count <= 8 * (width + 2), `${count} corners for ${width} pixels`);
  const bad = await page.js(`(async () => { const bad = []; const probe = document.createElement('i'); c.plot.append(probe);
    for (const dir of ['ltr', 'rtl']) for (const scheme of ['light', 'dark']) for (const theme of ${JSON.stringify(THEMES)}) {
      Object.assign(document.documentElement, { dir }); Object.assign(document.documentElement.dataset, { wuiTheme: theme, wuiScheme: scheme });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      probe.style.setProperty('color', 'var(--wui-c1)');
      const want = getComputedStyle(probe).color;
      const line = c.plot.querySelector('.dense .line'), dot = d.plot.querySelector('.dense .dots');
      const xs = corners(c)[0].map((p) => p[0]);
      if (document.documentElement.scrollWidth > innerWidth || getComputedStyle(line).stroke !== want || !getComputedStyle(dot).stroke.match(/rgb|ok|color/) || (xs[0] > xs.at(-1)) !== (dir === 'rtl')) bad.push(theme + ' ' + scheme + ' ' + dir);
    } return bad; })()`);
  assert.deepEqual(bad, []);
  await page.js("c.figure.style.setProperty('max-width', '200px')");
  await page.until('corners(c)[0].length <= 8 * (c.geometry.box.right - c.geometry.box.left + 2) && c.width === 200');
}, { width: 360, height: 800, touch: true, scale: 3 });

check('very many points: 100,000 are drawn, and drawn again, in a generous time', 'charts', async (page) => {
  await crowds(page);
  await page.js('window.lines = many(100000); window.spots = dots(100000); window.words = lines.map((row, i) => ({ n: `N${i}`, a: row.a }))');
  const notes = [];
  for (const [name, type, data] of [['line', 'line', 'lines'], ['area', 'area', 'lines'], ['scatter', 'scatter', 'spots'], ['names', 'line', 'words']]) {
    const times = [];
    for (const run of [`make('${name}', { type: '${type}', data: ${data} })`, `(${name}.zoomBy(0.8), ${name}.zoom(), ${name}.draw())`]) {
      const used = await processor(page);
      await page.js(run);
      await page.js('new Promise((r) => requestAnimationFrame(() => setTimeout(r)))');
      times.push(await used()); // of the page's own thread: other work on the machine does not count
    }
    assert.ok(times[0] < 1500 && times[1] < 1500, `${name}: ${times.map((ms) => ms.toFixed(0))} ms`);
    notes.push(`${name} ${times[0].toFixed(0)}+${times[1].toFixed(0)}`);
    await page.js(`${name}.destroy(); ${name}.figure.remove()`);
  }
  return `ms of work, first + three redraws: ${notes.join(', ')}`;
}, { alone: true });

check('charts: the examples with very many points in the gallery are filled when they come near', 'charts', async (page) => {
  assert.equal(await page.js("document.querySelectorAll('#many-line .wui-chart-marks path, #many-dots .wui-chart-marks path').length"), 0, 'not before');
  await page.js("document.querySelector('#many-line').scrollIntoView()");
  await page.until("!!document.querySelector('#many-line .dense .line') && !!document.querySelector('#many-dots .dense .dots')");
  assert.deepEqual(await page.js("(async () => { const [a, b] = await Promise.all(['#many-line', '#many-dots'].map((one) => wui.chart(document.querySelector(one)))); return [a.data.x.values.length, b.points.length]; })()"), [50000, 20000]);
});

// A network map stands still and is complete: every node has its place.
const mapReady = (page) => page.until("!document.querySelector('[data-wui=netmap]:not([data-wui-ready])') && document.querySelectorAll('#n-map-tree .wui-map-node').length === 29");
const mapWords = `(map) => { const boxes = [...map.querySelectorAll('.wui-map-node')].filter((e) => e.checkVisibility()).map((e) => ({ n: e.textContent, r: e.getBoundingClientRect() }));
  const hits = []; boxes.forEach((a, i) => boxes.forEach((b, k) => { if (k > i && a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1) hits.push(a.n + ' / ' + b.n); })); return hits; }`;

check('netmap: no name on another in any look, theme and direction', 'network', async (page) => {
  await mapReady(page);
  const bad = await page.js(`(async () => { const of = ${mapWords}; const bad = []; const map = document.querySelector('#n-map'); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    for (const theme of ${JSON.stringify(THEMES)}) for (const dir of ['ltr', 'rtl']) {
      document.documentElement.dataset.wuiTheme = theme; document.documentElement.dir = dir; await wait(60);
      for (const look of ['down', 'side', 'ring', 'list']) {
        if (look === 'ring') map.dataset.look = 'ring'; else { delete map.dataset.look; map.dataset.way = look; }
        await wait(look === 'down' ? 30 : 5); wui.refresh(); 
        const port = map.closest('.wui-map-port') || document.querySelector('#n-map-tree .wui-map-port');
        const hits = of(port); const out = [...port.querySelectorAll('.wui-map-node')].filter((e) => { const r = e.getBoundingClientRect(), p = port.getBoundingClientRect(); return e.checkVisibility() && port.dataset.large === undefined && (r.left < p.left || r.right > p.right || r.top < p.top || r.bottom > p.bottom); }).length;
        if (hits.length || out) bad.push([theme, dir, look, port.dataset.look, out, ...hits].join(' '));
      }
    } return bad; })()`);
  assert.deepEqual(bad, []);
}, { width: 1360 });

check('netmap: arrow keys reach everybody, choosing marks the way, Escape lets go', 'network', async (page) => {
  await mapReady(page);
  await page.js("addEventListener('wui:choose', (e) => { window.chose = [...(window.chose || []), e.detail]; })");
  for (const look of ['down', 'side', 'ring', 'list']) {
    await page.js(`(() => { const map = document.querySelector('#n-map'); ${look === 'ring' ? "map.dataset.look = 'ring'" : `delete map.dataset.look; map.dataset.way = '${look}'`}; })()`);
    await sleep(400);
    const lost = await page.js(`(() => { const port = document.querySelector('#n-map-tree .wui-map-port'); const all = [...port.querySelectorAll('.wui-map-node')].filter((e) => e.checkVisibility()); const seen = new Set([all[0]]); const queue = [all[0]];
      for (let from = queue.shift(); from; from = queue.shift()) for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) { if (port.dataset.look === 'list' && /Left|Right/.test(key)) continue; from.focus(); from.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); const to = document.activeElement; if (!seen.has(to)) { seen.add(to); queue.push(to); } }
      return all.filter((e) => !seen.has(e)).map((e) => e.textContent); })()`);
    assert.deepEqual(lost, [], look);
    assert.equal(await page.js("document.querySelectorAll('#n-map-tree .wui-map-node[tabindex=\"0\"]').length"), 1);
  }
  await page.js("(() => { const map = document.querySelector('#n-map'); delete map.dataset.look; delete map.dataset.way; map.querySelector('[data-id=nas] > button').focus(); })()");
  await page.key('Enter');
  await page.until('window.chose?.length === 1');
  assert.deepEqual(await page.js("[chose[0].id, chose[0].path, document.querySelector('[data-id=nas] > button').getAttribute('aria-pressed'), document.querySelector('[data-id=shop] > button').dataset.part, document.querySelector('[data-id=switch] > button').dataset.part, document.querySelector('#n-map-tree .wui-map-path').textContent]"), ['nas', ['net', 'router', 'switch', 'nas'], 'true', 'other', 'way', 'InternetRouterSwitch, back roomFiles and backup']);
  await page.key('Escape');
  assert.deepEqual(await page.js("[chose.at(-1).id, document.querySelector('[data-id=shop] > button').dataset.part]"), [null, '']);
  await page.js("document.querySelector('#n-map').dataset.chosen = 'cam2'");
  await page.until("chose.at(-1).id === 'cam2'");
}, { width: 1360 });

check('netmap: folding hides and counts, and tells what is wrong inside', 'network', async (page) => {
  await mapReady(page);
  const guest = "document.querySelector('[data-id=guest] > .wui-map-fold')";
  assert.deepEqual(await page.js(`[${guest}.textContent, ${guest}.getAttribute('aria-expanded'), document.querySelector('[data-id=guest] li button').checkVisibility()]`), ['+12', 'false', false]);
  await page.click('[data-id=guest] > .wui-map-fold');
  await page.until("document.querySelector('[data-id=guest] li button').checkVisibility()");
  await page.click('[data-id=switch] > .wui-map-fold');
  assert.deepEqual(await page.js("(() => { const f = document.querySelector('[data-id=switch] > .wui-map-fold'); return [f.textContent, f.classList.contains('wui-danger'), f.getAttribute('aria-label')]; })()"), ['+5', true, 'Unfold: Switch, back room, 5 devices, 1 Down']);
  // Choosing somebody inside opens the branch.
  await page.js("document.querySelector('#n-map').dataset.chosen = 'till1'");
  await page.until("document.querySelector('[data-id=till1] > button').checkVisibility()");
}, { width: 1360 });

check('netmap: live loads and states; very many of them leave nothing behind', 'network', async (page) => {
  await mapReady(page);
  // The page plays a network of its own, with loads for the same devices: that stops, or it writes over what is sent here.
  await page.js("(() => { for (let i = 1; i < 10000; i++) clearInterval(i); window.setInterval = () => 1; })()");
  await page.js("document.querySelector('#n-map').scrollIntoView()");
  await page.js("wui.live.set({ 'shop.till1.load': 90, 'shop.till1.state': 'down', 'shop.nobody.load': 4, 'shop.office.load': null })");
  await page.until("document.querySelector('[data-id=till1] > button').dataset.state === 'down'");
  await page.until("/1 slow|2 slow/.test(document.querySelector('#n-map-tree .wui-map-said').textContent) && /2 down/.test(document.querySelector('#n-map-tree .wui-map-said').textContent)");
  assert.deepEqual(await page.js("[document.querySelector('[data-id=till1] small b').textContent, document.querySelector('[data-id=till1] .wui-map-load').textContent, document.querySelector('[data-id=office] .wui-map-load').textContent]"), ['Down', '90%', '']);
  await page.until("/Till 1: Down/.test(document.querySelector('#n-map-tree [role=status]').textContent)");
  const count = "[document.querySelectorAll('.wui-map, .wui-map *').length, document.getAnimations().length]";
  await page.js("wui.live.set({ 'shop.till1.state': 'up' })");
  await sleep(300);
  // Counted when the page has stopped changing, however long that takes.
  for (let last = '', now = ''; (now = String(await page.js(count))) !== last; last = now) await sleep(400);
  await page.call('HeapProfiler.collectGarbage');
  const [nodes, moving] = await page.js(count);
  const heap = async () => { await page.call('HeapProfiler.collectGarbage'); return page.js('performance.memory.usedJSHeapSize'); };
  const before = await heap();
  await page.js(`(async () => { for (let i = 0; i < 1000000; i++) { wui.live.set('shop.till1.load', i % 100); if (i % 5000 === 0) await new Promise(requestAnimationFrame); } wui.live.set('shop.till1.load', 50); })()`);
  await page.until("document.querySelector('[data-id=till1] .wui-map-load').textContent === '50%'");
  await page.until(`document.querySelectorAll('.wui-map, .wui-map *').length === ${nodes}`);
  // A changed load or state eases over: those movements end by themselves. What is left after them would stay.
  await page.until("!document.getAnimations().some((a) => a instanceof CSSTransition)");
  const after = await page.js(count);
  assert.equal(after[0], nodes);
  assert.ok(after[1] <= moving + 6, `${after[1]} movements, ${moving} before`);
  const grown = (await heap()) - before;
  assert.ok(grown < 1500000, `${grown} bytes`);
  return `${(grown / 1024).toFixed(0)} KB after a million`;
}, { width: 1360 });

check('netmap: the wheel is the page\'s until the map was chosen; zoom, pull and fit', 'network', async (page) => {
  await mapReady(page);
  await page.js("document.querySelector('#n-map-tree').scrollIntoView()");
  await sleep(700); // the board has found its places
  const at = await page.js("(() => { const r = document.querySelector('#n-map-tree .wui-map-port').getBoundingClientRect(); return [r.x + 30, r.y + 30]; })()");
  const size = "new DOMMatrix(getComputedStyle(document.querySelector('#n-map-tree .wui-map-world')).transform).a";
  const mouse = (type, x, y, more = {}) => page.call('Input.dispatchMouseEvent', { type, x, y, ...more });
  const first = await page.js(size);
  const top = await page.js('scrollY');
  await mouse('mouseWheel', ...at, { deltaX: 0, deltaY: 120 });
  await page.until(`scrollY > ${top}`);
  assert.equal(await page.js(size), first);
  await page.js("document.querySelector('#n-map-tree').scrollIntoView()");
  await sleep(200);
  for (const type of ['mousePressed', 'mouseReleased']) await mouse(type, ...at, { button: 'left', clickCount: 1 });
  const still = await page.js('scrollY');
  await mouse('mouseWheel', ...at, { deltaX: 0, deltaY: -400 });
  await page.until(`${size} > ${first} * 1.4`);
  assert.equal(await page.js('scrollY'), still);
  // Pulling moves the map and chooses nobody.
  const card = await page.js("(() => { const r = document.querySelector('[data-id=net] > button').getBoundingClientRect(); return [r.x + 20, r.y + 20]; })()");
  const place = "document.querySelector('[data-id=net] > button').getBoundingClientRect().x";
  const x = await page.js(place);
  await mouse('mousePressed', at[0] + 200, at[1] + 200, { button: 'left', clickCount: 1 });
  await mouse('mouseMoved', at[0] + 140, at[1] + 190, { button: 'left', buttons: 1 });
  await mouse('mouseMoved', at[0] + 100, at[1] + 190, { button: 'left', buttons: 1 });
  await mouse('mouseReleased', at[0] + 100, at[1] + 190, { button: 'left', clickCount: 1 });
  assert.ok(Math.abs((await page.js(place)) - x + 100) < 2, `${card} moved ${(await page.js(place)) - x}`);
  assert.equal(await page.js("document.querySelector('#n-map-tree .wui-map-node[aria-pressed=true]')?.textContent"), undefined);
  await page.click('#n-map-tree .wui-map-foot .wui-icon-fit');
  await page.until(`Math.abs(${size} - ${first}) < 0.01`);
}, { width: 1360 });

check('netmap: a phone gets a list that fits, and may still have the map with two fingers', 'network', async (page) => {
  await mapReady(page);
  assert.deepEqual(await page.js("[...document.querySelectorAll('.wui-map-port')].map((p) => p.dataset.look)"), ['list', 'list', 'list']);
  assert.ok(await page.js('document.documentElement.scrollWidth <= innerWidth'));
  const cut = await page.js(`(() => { const r = []; for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dataset.wuiTheme = t; if (document.documentElement.scrollWidth > innerWidth) r.push(t); } document.documentElement.dataset.wuiTheme = 'plainsong'; return r; })()`);
  assert.deepEqual(cut, []);
  await sleep(200);
  assert.deepEqual(await page.js(`(${mapWords})(document.querySelector('#n-map-tree'))`), []);
  assert.deepEqual(await page.js("[...document.querySelectorAll('#n-map-tree .wui-map-name, #n-map-tree small')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent)"), []);
  await page.click('#n-map-tree .wui-map-foot .wui-icon-network');
  await page.until("document.querySelector('#n-map-tree .wui-map-port').dataset.look === 'down'");
  await sleep(400);
  const size = "new DOMMatrix(getComputedStyle(document.querySelector('#n-map-tree .wui-map-world')).transform).a";
  const first = await page.js(size);
  const [x, y] = await page.js("(() => { const p = document.querySelector('#n-map-tree .wui-map-port'); p.scrollIntoView({ block: 'center' }); const r = p.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()");
  const touch = (type, wide) => page.call('Input.dispatchTouchEvent', { type, touchPoints: wide ? [{ x: x - wide, y, id: 1 }, { x: x + wide, y, id: 2 }] : [] });
  await touch('touchStart', 20);
  for (const wide of [30, 45, 60, 80]) await touch('touchMove', wide);
  await touch('touchEnd', 0);
  assert.ok((await page.js(size)) > first * 2, `${first} to ${await page.js(size)}`);
}, { width: 320, height: 800, touch: true });

check('netmap: data from outside is text; rings in the graph, strangers and failures do no harm', 'network', async (page) => {
  await mapReady(page);
  await page.html('<div id="given" data-wui="netmap" aria-label="Given"></div>');
  await page.until("document.querySelector('#given').dataset.wuiReady === ''");
  await page.js(`document.querySelector('#given').dispatchEvent(new CustomEvent('wui:data', { detail: { nodes: [{ id: 1, name: '<img src=x onerror=alert(1)>', kind: 'internet' }, { id: 2, name: 'Two', icon: 'x" onclick="1' }, { id: 3, name: 'Three', state: 'offline' }, { id: 4 }, null], links: [{ from: 1, to: 2, load: 400 }, { from: 2, to: 3 }, { from: 3, to: 1 }, { from: 9, to: 1 }, { from: 2, to: 2 }] } }))`);
  assert.deepEqual(await page.js("(() => { const g = document.querySelector('#given'); return [g.querySelectorAll('.wui-map-node').length, g.querySelectorAll('img').length, g.querySelector('.wui-map-name').textContent, g.querySelectorAll('.wui-map-also').length, g.querySelector('[data-id=\"2\"] .wui-map-load').textContent, g.querySelector('[data-id=\"3\"] > button').dataset.state, g.querySelector('.wui-map-port').getAttribute('aria-label')]; })()"), [4, 0, '<img src=x onerror=alert(1)>', 1, '100%', 'down', 'Given']);
  await page.js("document.querySelector('#given').dataset.src = '/there-is-none'");
  await page.until("/could not be loaded/.test(document.querySelector('#given [role=status]').textContent)");
  assert.equal(await page.js("document.querySelectorAll('#given .wui-map-node').length"), 4);
  await page.js("wui.answerFor('/network', () => new Response('{\"nodes\":[{\"id\":\"a\"}]}')); document.querySelector('#given').dataset.src = '/network'");
  await page.until("document.querySelectorAll('#given .wui-map-node').length === 1");
  // An entry written by code joins the map.
  await page.js("(() => { const li = document.createElement('li'); li.dataset.id = 'new'; li.textContent = 'New one'; document.querySelector('[data-id=shop] > ul').append(li); })()");
  await page.until("document.querySelector('[data-id=new] > .wui-map-node')");
}, { width: 1360, allow: /could not be loaded|404/ });

check('netmap: taken away it gives the list back and stops everything', 'network', async (page) => {
  await mapReady(page);
  await page.html('<ul id="plain" data-wui="none"><li data-id="a">A <em>b</em>\n<ul><li>One</li><li><a href="/x">Two</a></li></ul>\n</li></ul>');
  const before = await page.js("document.querySelector('#plain').outerHTML");
  for (let i = 0; i < 3; i++) {
    await page.js("document.querySelector('#plain').dataset.wui = 'netmap'");
    await page.until("document.querySelector('#plain').closest('.wui-map')");
    await page.js("wui.live.set('a.state', 'slow')");
    await sleep(100);
    await page.js("document.querySelector('#plain').dataset.wui = 'none'");
    await page.until("!document.querySelector('#plain').closest('.wui-map')");
  }
  assert.equal(await page.js("document.querySelector('#plain').outerHTML"), before);
  await page.js(`(async () => { const wait = (ms) => new Promise((r) => setTimeout(r, ms)); window.gone = []; for (let i = 0; i < 20; i++) { const box = document.createElement('div'); const ul = document.createElement('ul'); const li = document.createElement('li'); li.textContent = 'x'; ul.append(li); ul.dataset.wui = 'netmap'; box.append(ul); document.querySelector('main').append(box); await wait(30); gone.push(new WeakRef(ul)); box.remove(); await wait(5); } })()`);
  let left = 20;
  for (let i = 0; i < 25 && left > 1; i++) {
    await sleep(150);
    await page.call('HeapProfiler.collectGarbage');
    left = await page.js('gone.filter((one) => one.deref()).length');
  }
  assert.ok(left <= 1, `${left} of 20 are still in memory`);
}, { width: 1360 });

check('netmap: nothing moves out of sight or for those who asked for calm', 'network', async (page) => {
  await mapReady(page);
  const runs = "document.querySelector('#n-map-tree .wui-map-port').getAnimations({ subtree: true }).filter((a) => a.playState === 'running' && a.effect.getComputedTiming().iterations === Infinity).length";
  await page.js("document.querySelector('#n-map-tree').scrollIntoView()");
  await page.until(`${runs} > 10`);
  await page.js("scrollTo(0, document.documentElement.scrollHeight)");
  await page.until(`${runs} === 0`);
  await page.js("scrollTo(0, 0)");
  await page.until(`${runs} > 10`);
  await page.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await page.until(`${runs} === 0`);
}, { width: 1360, height: 700 });

const netReady = "document.querySelectorAll('.wui-ports > .wui-front-panel, .wui-rack > .wui-front-panel').length === 3 && !document.querySelector('[data-wui]:not([data-wui-ready])')";

check('ports: a socket for each line, in two rows and blocks of six, chosen by mouse and keys, and told', 'network', async (page) => {
  await page.until(netReady);
  await page.js("window.log = []; addEventListener('wui:choose', (e) => log.push([e.target.dataset.name, e.detail.what, e.detail.label, e.detail.state].join('|')))");
  const chosen = () => page.js("document.querySelector('#net-switch ol').dataset.chosen ?? null");
  assert.deepEqual(await page.js("[...document.querySelectorAll('#net-switch .wui-ports-group')].map((g) => g.children.length)"), [12, 12, 2]);
  // 1 stands over 2, and 3 beside 1.
  assert.ok(await page.js("(() => { const [a, b, c] = [...document.querySelectorAll('#net-switch .wui-port')].map((p) => p.getBoundingClientRect()); return Math.abs(a.x - b.x) < 1 && b.y > a.y + 20 && c.x > a.x + 20 && Math.abs(c.y - a.y) < 1; })()"));
  assert.equal(await page.js("document.querySelectorAll('#net-switch .wui-port')[6].getAttribute('aria-label')"), 'Port 7, Wi-Fi, shop floor, Connected, 2.5 Gbit/s, 13.8 W');
  await page.click('#net-switch .wui-port');
  assert.equal(await chosen(), '1');
  assert.match(await page.js("document.querySelector('#net-switch .wui-front-about').textContent"), /^1Till 1192\.168\.10\.21 · TillsConnectedSpeed1 Gbit\/s/);
  for (const [key, to] of [['ArrowRight', '3'], ['ArrowDown', '4'], ['ArrowLeft', '2'], ['ArrowUp', '1'], ['End', 'F2'], ['ArrowUp', 'F1'], ['ArrowLeft', '23'], ['Home', '1'], ['ArrowUp', '1']]) {
    await page.key(key);
    assert.equal(await chosen(), to, key);
  }
  assert.deepEqual(await page.js("[...document.querySelectorAll('#net-switch .wui-port[tabindex=\"0\"], #net-switch .wui-port[aria-selected=true]')].map((p) => p.querySelector('b').textContent)"), ['1']);
  await page.key('Escape');
  assert.equal(await chosen(), null);
  assert.equal((await page.js('log')).at(0), 'shop-switch|1|Till 1|up');
  assert.equal((await page.js('log')).at(-1), 'shop-switch|||');
  // From code, without an event.
  const before = await page.js('log.length');
  await page.js("document.querySelector('#net-switch ol').dataset.chosen = '14'");
  await page.until("document.querySelector('#net-switch .wui-port[aria-selected=true] b')?.textContent === '14'");
  assert.equal(await page.js('log.length'), before);
});

check('ports: live by name, faults said once, no chatter from the load, lines that come and go', 'network', async (page) => {
  await page.until(netReady);
  const port = "document.querySelectorAll('#net-switch .wui-port')";
  const said = "document.querySelector('#net-switch .wui-ports > [role=status]').textContent";
  await page.js("document.querySelector('#net-switch ol').dataset.chosen = '1'; window.names = 0; new MutationObserver((l) => { names += l.length; }).observe(document.querySelector('#net-switch .wui-port'), { attributes: true, attributeFilter: ['aria-label'] })");
  await page.js("wui.live.set({ 'shop-switch.1.load': 88 })");
  await page.until("/Load88 %/.test(document.querySelector('#net-switch .wui-front-about').textContent)");
  assert.deepEqual(await page.js(`[${port}[0].querySelector('.busy').dataset.pace, names, ${said}]`), ['4', 0, '']);
  await page.js("wui.live.set({ 'shop-switch.1.state': 'error', 'shop-switch.2.state': false, 'shop-switch.3.speed': 1000, 'shop-switch.6.state': '<b>odd</b>' })");
  await page.until(`${port}[0].dataset.state === 'error' && ${port}[1].dataset.state === 'down' && ${port}[2].querySelector('small').textContent === '1G' && ${port}[5].dataset.state === 'unknown'`);
  assert.equal(await page.js(said), 'Port 1, Till 1, Error');
  assert.match(await page.js("document.querySelector('#net-switch .wui-front-sum').textContent"), /2 Error/);
  await page.js("(async () => { window.told = 0; new MutationObserver((l) => { told += l.length; }).observe(document.querySelector('#net-switch .wui-ports > [role=status]'), { childList: true, characterData: true, subtree: true }); for (let i = 0; i < 6; i++) { wui.live.set('shop-switch.1.state', i % 2 ? 'error' : 'up'); await new Promise((r) => setTimeout(r, 60)); } })()");
  assert.equal(await page.js('told'), 0);
  // Lines in the page are the source: another one, another name, one less.
  await page.js("(() => { const list = document.querySelector('#net-small-switch ol'); const li = document.createElement('li'); li.textContent = 'Fridge <i>'; list.append(li); list.children[0].textContent = 'Uplink'; })()");
  await page.until("document.querySelectorAll('#net-small-switch .wui-port').length === 7");
  assert.deepEqual(await page.js("[...document.querySelectorAll('#net-small-switch .wui-port')].filter((p, i) => i % 6 === 0).map((p) => p.getAttribute('aria-label').split(',')[1])"), [' Uplink', ' Fridge <i>']);
});

check('rack: devices at their units, two side by side, warm ones in a word, keys, live', 'network', async (page) => {
  await page.until(netReady);
  const seen = await page.js(`(() => {
    const box = (e) => e.getBoundingClientRect();
    const by = (text) => [...document.querySelectorAll('.wui-rack-device')].find((d) => d.querySelector('strong').textContent === text);
    const unit = (n) => box([...document.querySelectorAll('.wui-rack-unit.first')].find((u) => u.textContent === String(n)));
    const [battery, files, copy] = ['Backup battery', 'Files', 'Nightly copy'].map((n) => box(by(n)));
    return [Math.abs(battery.top - unit(2).top) < 2, Math.abs(battery.bottom - unit(1).bottom) < 2, Math.abs(files.top - copy.top) < 1, files.right <= copy.left + 1, by('Router').getAttribute('aria-label'), document.querySelectorAll('.wui-rack-free').length];
  })()`);
  assert.deepEqual(seen, [true, true, true, true, 'Router, Running, unit 11, Warm', 3]);
  await page.js("window.log = []; addEventListener('wui:choose', (e) => log.push(e.detail.what))");
  await page.click('.wui-rack-device');
  for (const key of ['ArrowDown', 'End', 'ArrowUp', 'ArrowRight']) await page.key(key);
  assert.deepEqual(await page.js('log'), ['patch', 'router', 'battery', 'files', 'copy']);
  await page.js("document.querySelector('#net-cabinet ol').dataset.chosen = 'server'");
  // Said again each time: the page plays numbers of its own for this cabinet.
  await page.until("wui.live.set({ 'cabinet.server.temperature': 52, 'cabinet.server.value': '97 %', 'cabinet.server.state': 'warning' }), /Load97 %Temperature52 °CHot/.test(document.querySelector('#net-cabinet .wui-front-about').textContent)");
  assert.match(await page.js("document.querySelector('#net-cabinet .wui-front-sum').textContent"), /1 Needs a look.*Warmest 52 °C/);
  // Nonsense stays inside the cabinet.
  await page.html('<ol id="odd" data-wui="rack" data-units="4"><li data-at="3" data-size="4">Tall</li><li data-at="-2">Low</li><li data-at="x" data-temperature="hot">Word</li><li data-at="99999">Far</li></ol>');
  await page.until("document.querySelector('.wui-front #odd')");
  assert.deepEqual(await page.js("(() => { const b = document.querySelector('#odd').parentElement; return [b.querySelectorAll('.wui-rack-device').length, b.querySelectorAll('.wui-rack-unit.first').length]; })()"), [3, 60]);
});

check('ports and rack: gone without a trace, and many values leave nothing behind', 'network', async (page) => {
  await page.until(netReady);
  const grown = await page.js(`(async () => {
    const count = () => document.querySelectorAll('main *').length;
    const wait = () => new Promise((r) => setTimeout(r, 80));
    const before = count();
    for (let round = 0; round < 40; round++) { for (let i = 0; i < 5000; i++) wui.live.set({ ['shop-switch.' + (1 + i % 24) + '.load']: i % 101, ['cabinet.server.value']: i + ' %' }); await new Promise(requestAnimationFrame); }
    await wait();
    return Math.abs(count() - before);
  })()`);
  assert.ok(grown < 6, `${grown} more elements`);
  const left = await page.js(`(async () => {
    const all = [...document.querySelectorAll('#net-switch ol, #net-cabinet ol')];
    all.forEach((one) => { one.dataset.kept = one.dataset.wui; one.removeAttribute('data-wui'); });
    await new Promise((r) => setTimeout(r, 200));
    const plain = [document.querySelectorAll('#net-switch .wui-front, #net-cabinet .wui-front, #net-switch button.wui-port').length, all.every((one) => one.checkVisibility()), all[0].children.length];
    wui.live.set('shop-switch.1.state', 'off');
    await new Promise((r) => setTimeout(r, 80));
    plain.push(all[0].children[0].dataset.state ?? null);
    all.forEach((one) => { one.dataset.wui = one.dataset.kept; });
    await new Promise((r) => setTimeout(r, 300));
    return [...plain, document.querySelectorAll('#net-switch .wui-port').length];
  })()`);
  assert.deepEqual(left, [0, true, 26, null, 26]);
});

check('ports: from right to left, and calm for those who asked for it', 'network?dir=rtl', async (page) => {
  await page.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await page.until(netReady);
  assert.ok(await page.js("(() => { const p = document.querySelectorAll('#net-switch .wui-port'); return p[2].getBoundingClientRect().x < p[0].getBoundingClientRect().x; })()"));
  await page.click('#net-switch .wui-port');
  await page.key('ArrowLeft');
  assert.equal(await page.js("document.querySelector('#net-switch ol').dataset.chosen"), '3');
  assert.equal(await page.js("[...document.querySelectorAll('.wui-port .busy')].some((b) => getComputedStyle(b).animationName !== 'none')"), false);
});

check('ports and rack: 320 px wide in all themes, sockets a finger can hit', 'network', async (page) => {
  await page.until(netReady);
  const wrong = await page.js(`(() => { const r = []; for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dataset.wuiTheme = t;
    if (document.documentElement.scrollWidth > innerWidth) r.push(t + ' page ' + document.documentElement.scrollWidth);
    for (const p of document.querySelectorAll('.wui-front-panel')) if (p.scrollWidth > p.clientWidth + 1 || p.getBoundingClientRect().width > p.parentElement.getBoundingClientRect().width + 1) r.push(t + ' panel');
    const ports = [...document.querySelectorAll('#net-switch .wui-port')].map((p) => p.getBoundingClientRect());
    if (Math.min(...ports.map((p) => Math.min(p.width, p.height))) < 24) r.push(t + ' small ' + ports[0].width);
    if (Math.abs(ports[10].y - ports[0].y) > 1 || ports[12].y < ports[1].bottom) r.push(t + ' blocks');
    const cut = [...document.querySelectorAll('.wui-port .text')].filter((s) => s.scrollWidth > s.clientWidth + 1); if (cut.length) r.push(t + ' text ' + cut[0].textContent); } return r; })()`);
  assert.deepEqual(wrong, []);
  await page.js("document.querySelectorAll('#net-switch .wui-port')[24].click()");
  await page.key('ArrowRight');
  assert.equal(await page.js("document.querySelector('#net-switch ol').dataset.chosen"), 'F2');
}, { width: 320, height: 700, touch: true });

check('ports and rack: without JavaScript a plain list', 'network', async (page) => {
  assert.deepEqual(await page.js("[document.querySelector('#net-switch li').textContent, document.querySelector('#net-switch ol').offsetHeight > 200]"), ['Till 1', true]);
}, { script: false });

const LOG = "document.querySelector('.wui-log ol')";
const everyStarted = "document.querySelector('[data-wui]') && !document.querySelector('[data-wui]:not([data-wui-ready])')";

check('log: no line lost at many a frame, no more kept than asked for, and it follows the end', 'network', async (page) => {
  await page.until(everyStarted);
  await page.html('<div id="here"><ol data-wui="log" data-live="t.log" data-keep="300" id="t-log" aria-label="Test"><li data-level="err"><time datetime="2026-12-26T14:02:11Z">x</time> <b>wan</b> First <i>line</i></li></ol></div>');
  await page.until("document.querySelector('#t-log').dataset.wuiReady === '' && document.querySelectorAll('#t-log li').length === 1");
  assert.deepEqual(await page.js("(() => { const li = document.querySelector('#t-log li'); return [li.dataset.level, li.querySelector('b').textContent, li.querySelector('.text').textContent]; })()"), ['error', 'wan', 'First line']);
  // Fifty in one moment, one by one: the live values show only the last of a frame, a log needs all.
  await page.js("for (let i = 0; i < 50; i++) wui.live.set('t.log', JSON.stringify({ time: Date.now(), level: 'warn', from: 'a', text: `n${i}` }))");
  await page.until("document.querySelectorAll('#t-log li').length === 51");
  await page.js("wui.live.set('t.log', JSON.stringify(Array.from({ length: 1000 }, (_, i) => ({ level: i % 7, from: 'b', text: `m${i}` }))))");
  await page.until("document.querySelector('#t-log li:last-child .text').textContent === 'm999'");
  assert.equal(await page.js("document.querySelectorAll('#t-log li').length"), 300);
  assert.equal(await page.js("[...document.querySelectorAll('#here .wui-filter b')].reduce((sum, b) => sum + Number(b.textContent), 0)"), 300, 'the counts are those of the lines kept');
  assert.ok(await page.js("(() => { const l = document.querySelector('#t-log'); return l.scrollHeight - l.scrollTop - l.clientHeight < 2; })()"));
});

check('log: text stays text, colour codes go, plain words and broken JSON are lines too', 'network', async (page) => {
  await page.until(everyStarted);
  await page.html('<div id="here"><ol data-wui="log" data-live="t.log" id="t-log"></ol></div>');
  await page.until("document.querySelector('#t-log').dataset.wuiReady === ''");
  assert.equal(await page.js("document.querySelector('#here .wui-log-none').textContent"), 'Nothing yet');
  await page.js("['error: <img src=x onerror=alert(1)>', '{not json', '\\u001b[31mred\\u001b[0m', JSON.stringify({ level: 'constructor', text: { a: 1 }, time: 'never' }), JSON.stringify([null, 5, { level: 'crit', text: 'x' }])].forEach((v) => wui.live.set('t.log', v))");
  await page.until("document.querySelector('#t-log li:last-child .text')?.textContent === 'x'");
  assert.deepEqual(await page.js("[...document.querySelectorAll('#t-log li')].map((li) => li.dataset.level + '|' + li.querySelector('.text').textContent)"), ['error|<img src=x onerror=alert(1)>', 'info|{not json', 'info|red', 'info|[object Object]', 'info|5', 'error|x']);
  assert.equal(await page.js("document.querySelectorAll('#t-log img').length"), 0);
});

check('log: scrolling up stops the following, new lines are counted, and the place stays when old ones go', 'network', async (page) => {
  await page.until(everyStarted);
  await page.html('<div id="here"><ol data-wui="log" data-live="t.log" data-keep="100" id="t-log"></ol></div>');
  await page.until("document.querySelector('#t-log').dataset.wuiReady === ''");
  await page.js("wui.live.set('t.log', JSON.stringify(Array.from({ length: 100 }, (_, i) => ({ text: `a${i}` }))))");
  await page.until("document.querySelectorAll('#t-log li').length === 100");
  await page.js("(() => { const l = document.querySelector('#t-log'); l.scrollTop = l.scrollHeight / 2; })()");
  await page.until("!document.querySelector('#here .wui-log-new').hidden");
  const place = "(() => { const l = document.querySelector('#t-log'), y = l.getBoundingClientRect().top; const li = [...l.children].find((one) => one.getBoundingClientRect().top >= y + 5); return li.querySelector('.text').textContent + Math.round(li.getBoundingClientRect().top - y); })()";
  const before = await page.js(place);
  await page.js("wui.live.set('t.log', JSON.stringify(Array.from({ length: 12 }, (_, i) => ({ text: `b${i}` }))))");
  await page.until("document.querySelector('#here .wui-log-new').textContent === '12 new'");
  assert.equal(await page.js(place), before);
  await page.click('#here .wui-log-new');
  await page.until("document.querySelector('#here .wui-log-new').hidden");
  await page.js("wui.live.set('t.log', 'the last')");
  await page.until("(() => { const l = document.querySelector('#t-log'); return l.lastElementChild.textContent.includes('the last') && l.scrollHeight - l.scrollTop - l.clientHeight < 2; })()");
  assert.ok(await page.js("document.activeElement.id === 't-log'"), 'the focus does not fall off the button that goes');
});

check('log: levels, search with marks, pause that counts, copy', 'network', async (page) => {
  await page.until(everyStarted);
  await page.html('<div id="here"><ol data-wui="log" data-live="t.log" id="t-log"></ol></div>');
  await page.until("document.querySelector('#t-log').dataset.wuiReady === ''");
  await page.js("wui.live.set('t.log', JSON.stringify([{ level: 'error', from: 'wan', text: 'No (answer) from ANSWER' }, { level: 'info', from: 'dns', text: 'fine' }, { level: 'warn', from: 'answer', text: 'slow' }]))");
  await page.until("document.querySelectorAll('#t-log li').length === 3");
  const shown = "document.querySelectorAll('#t-log li:not([hidden])').length";
  await page.click('#here .wui-filter');
  assert.equal(await page.js(shown), 1);
  await page.click('#here .wui-filter');
  assert.equal(await page.js(shown), 3);
  await page.js("(() => { const i = document.querySelector('#here input'); i.value = '(ans'; i.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await page.until("document.querySelector('#here .wui-log-hits').textContent === '1 found'");
  await page.js("(() => { const i = document.querySelector('#here input'); i.value = 'answer'; i.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await page.until("document.querySelectorAll('#t-log mark').length === 3");
  assert.equal(await page.js(shown), 2);
  assert.equal(await page.js("document.querySelector('#t-log .text').textContent"), 'No (answer) from ANSWER');
  await page.js("Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => { window.copied = text; } } }); document.querySelector('#here .wui-icon-copy').click()");
  await page.until('!!window.copied');
  assert.equal(await page.js("window.copied.split('\\n').length + ' ' + /ERROR {2}wan {2}No \\(answer\\)/.test(window.copied)"), '2 true');
  await page.js("document.querySelector('#here input').focus()");
  await page.key('Escape');
  assert.equal(await page.js(shown), 3);
  await page.click('#here .wui-icon-pause');
  await page.js("for (let i = 0; i < 7; i++) wui.live.set('t.log', `n${i}`)");
  await page.until("document.querySelector('#here .wui-icon-play b').textContent === '7'");
  assert.equal(await page.js("document.querySelectorAll('#t-log li').length"), 3);
  assert.equal(await page.js("document.querySelector('#here .wui-icon-play').getAttribute('aria-label')"), 'Go on, 7 waiting');
  await page.click('#here .wui-icon-play');
  await page.until("document.querySelectorAll('#t-log li').length === 10");
});

check('log: smooth at 200 lines a second, and nothing grows', 'network', async (page) => {
  await page.until(everyStarted);
  await page.html('<div id="here"><ol data-wui="log" data-live="t.log" data-keep="500" id="t-log"></ol></div>');
  await page.until("document.querySelector('#t-log').dataset.wuiReady === ''");
  await page.js("wui.live.set('t.log', JSON.stringify(Array.from({ length: 500 }, (_, i) => ({ text: 'x' + i }))))");
  await sleep(300);
  const heap = async () => { await page.call('HeapProfiler.collectGarbage'); return page.js('performance.memory.usedJSHeapSize'); };
  const nodes = await page.js("document.querySelectorAll('#here *').length");
  const start = await heap();
  // What 400 frames of four lines each cost in script, style and layout, in the page's own processor time: time on the wall
  // counts other work on the machine, and drawing without a graphics card is the machine's own.
  const used = await processor(page, ['ScriptDuration', 'RecalcStyleDuration', 'LayoutDuration']);
  await page.js(`new Promise((done) => { let n = 0; const times = []; const step = () => { const from = performance.now(); for (let i = 0; i < 4; i++) wui.live.set('t.log', JSON.stringify({ level: n % 7, from: 'wan', text: 'Answer number ' + n++ })); requestAnimationFrame(() => { document.querySelector('#t-log').scrollTop; setTimeout(() => { times.push(performance.now() - from); n < 1600 ? setTimeout(step, 4) : done(times.sort((a, b) => a - b)[Math.floor(times.length * 0.95)]); }); }); }; step(); })`);
  const cost = ((await used()) / 400);
  assert.ok(cost < 8, `half a frame of 60 a second at most, not ${cost.toFixed(1)} ms of work`);
  await page.js("for (let i = 0; i < 100000; i++) wui.live.set('t.log', 'debug: line ' + i)");
  await page.until("document.querySelector('#t-log li:last-child .text').textContent === 'line 99999'");
  assert.ok(await page.js("document.querySelectorAll('#here *').length") <= nodes, 'no more elements than before');
  const grown = (await heap()) - start;
  assert.ok(grown < 3e6, `${(grown / 1e6).toFixed(1)} MB more`);
  return `${cost.toFixed(1)} ms of work a frame`;
}, { alone: true });

check('overviews: taken off the page they leave nothing, and the plain HTML comes back', 'network', async (page) => {
  await page.until(everyStarted);
  const before = '<ol data-wui="log" data-live="t.log" id="t-a"><li data-level="info">One</li></ol><ul data-wui="addresses" data-live="t.net" id="t-b"><li>10.0.0.4 Shelf</li></ul><table data-wui="channels" id="t-c"><tbody><tr><td>Net</td><td>6</td><td>20</td><td>-50</td></tr></tbody></table>';
  const running = await page.js('wui.running()');
  await page.html(`<div id="here">${before}</div>`);
  await page.until(`wui.running() === ${running + 3} && ${everyStarted}`);
  await page.js("(() => { for (const one of document.querySelectorAll('#here [data-wui]')) one.dataset.wui = 'none'; })()");
  await page.until(`wui.running() === ${running}`);
  assert.equal(await page.js("(() => { const copy = document.querySelector('#here').cloneNode(true); return copy.querySelectorAll('div, button, svg, p').length + ' ' + copy.querySelectorAll('[role], [tabindex], [hidden]').length + ' ' + [...copy.children].map((one) => one.localName + one.textContent).join('|'); })()"), '0 0 olOne|ul10.0.0.4 Shelf|tableNet620-50');
  await page.js("(() => { for (const one of document.querySelectorAll('#here [id]')) one.dataset.wui = { 't-a': 'log', 't-b': 'addresses', 't-c': 'channels' }[one.id]; })()");
  await page.until(`wui.running() === ${running + 3} && ${everyStarted}`);
  await page.js("document.querySelector('#here').remove()");
  await page.until(`wui.running() === ${running}`);
  await page.js("wui.live.set({ 't.log': 'after', 't.net.10.0.0.4': 'free' })");
  await sleep(100);
});

check('addresses: cells from a list, ranges, keys, choosing, and a field that gets a free one', 'network', async (page) => {
  await page.until(everyStarted);
  await page.html('<div id="here"><input id="t-field"><ul data-wui="addresses" data-net="10.0.5.0/24" data-fills="t-field" data-live="t.net" id="t-net" aria-label="Test"><li>10.0.5.1 <b>Router</b></li><li data-state="reserved">10.0.5.20-29 Phones</li><li data-state="conflict">10.0.5.7 Two &lt;b&gt;</li><li>nonsense</li><li>10.0.9.1 Elsewhere</li></ul></div>');
  await page.until("document.querySelector('#t-net').dataset.wuiReady === ''");
  const cell = (n) => `document.querySelector('#here [data-at="${n}"]')`;
  assert.equal(await page.js("document.querySelectorAll('#here .wui-addresses-grid > button').length"), 256);
  assert.deepEqual(await page.js("[...document.querySelectorAll('#here .wui-filter b')].map((b) => b.textContent)"), ['1', '242', '12', '0', '1']);
  assert.equal(await page.js(`${cell(7)}.getAttribute('aria-label')`), '10.0.5.7, Conflict, Two <b>');
  assert.equal(await page.js("document.querySelectorAll('#here .wui-addresses-grid [tabindex=\"0\"]').length"), 1, 'one stop for Tab');
  await page.js("addEventListener('wui:address', ({ detail }) => { window.chose = detail; })");
  await page.js(`${cell(1)}.focus()`);
  await page.key('ArrowRight');
  await page.key('ArrowDown');
  assert.equal(await page.js('document.activeElement.dataset.at'), '34', '32 in a row on a wide page');
  assert.equal(await page.js("document.querySelector('#here .wui-addresses-now strong').textContent"), '10.0.5.34');
  await page.key('Enter');
  await page.until("window.chose?.what === '10.0.5.34'");
  assert.deepEqual(await page.js("[window.chose.state, document.querySelector('#t-field').value, document.querySelector('#t-net').dataset.value, document.activeElement.getAttribute('aria-pressed')]"), ['free', '10.0.5.34', '10.0.5.34', 'true']);
  await page.click('#here [data-at="7"]');
  assert.equal(await page.js("document.querySelector('#t-field').value"), '10.0.5.34', 'one in use is not filled in');
  await page.key('End');
  await page.key('ArrowRight');
  await page.key('Home');
  assert.equal(await page.js('document.activeElement.dataset.at'), '32');
  await page.click('#here .wui-addresses-now button');
  assert.equal(await page.js("document.querySelector('#t-field').value"), '10.0.5.2');
});

check('addresses: live by address, filter and table', 'network', async (page) => {
  await page.until(everyStarted);
  await page.js("wui.live.set('t.net.10.0.5.9', 'used:Early')");
  await page.html('<div id="here"><ul data-wui="addresses" data-net="10.0.5.0/26" data-live="t.net" id="t-net"><li>10.0.5.1 Router</li></ul></div>');
  await page.until("document.querySelector('#t-net').dataset.wuiReady === ''");
  assert.equal(await page.js("document.querySelectorAll('#here .wui-addresses-grid > button').length"), 64);
  const said = (n) => page.js(`document.querySelector('#here [data-at="${n}"]').getAttribute('aria-label')`);
  await page.until("document.querySelector('#here [data-at=\"9\"]').dataset.state === 'used'");
  await page.js("wui.live.set({ 't.net.10.0.5.1': 'offline', 't.net.10.0.5.5': 'conflict:A: and B', 't.net.10.0.5.200': 'used', 't.net.10.0.5.x': 'used', 't.net': 'used' })");
  await page.until("document.querySelector('#here [data-at=\"5\"]').dataset.state === 'conflict'");
  assert.deepEqual([await said(1), await said(5)], ['10.0.5.1, Offline, Router', '10.0.5.5, Conflict, A: and B']);
  await page.js("[...document.querySelectorAll('#here .wui-filter')].at(-1).click()");
  assert.equal(await page.js("document.querySelectorAll('#here .wui-addresses-grid > button:not([data-out])').length"), 1);
  await page.click('#here .wui-tool');
  assert.deepEqual(await page.js("[...document.querySelectorAll('#here tbody tr:not([hidden])')].map((row) => row.innerText.replace(/\\s+/g, ' ').trim())"), ['10.0.5.5 Conflict A: and B']);
  await page.js("for (let i = 0; i < 200000; i++) wui.live.set('t.net.10.0.5.' + (2 + i % 60), i % 3 ? 'used:n' + i : 'free')");
  await page.until("document.querySelector('#here [data-at=\"5\"]').dataset.state !== 'conflict'");
  assert.equal(await page.js("[...document.querySelectorAll('#here .wui-filter b')].reduce((sum, b) => sum + Number(b.textContent), 0)"), 64);
});

check('addresses: on a phone 16 in a row, and a finger can slide to the right one', 'network', async (page) => {
  await page.until(everyStarted);
  assert.equal(await page.js("getComputedStyle(document.querySelector('.wui-addresses-grid')).gridTemplateColumns.split(' ').length"), 17);
  const [a, b] = await page.js("(() => { const g = document.querySelector('.wui-addresses-grid'); g.scrollIntoView({ block: 'center' }); return [33, 37].map((n) => { const r = g.querySelector(`[data-at=\"${n}\"]`).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }); })()");
  await page.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] });
  for (let i = 1; i <= 4; i++) await page.call('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + ((b.x - a.x) * i) / 4, y: a.y }] });
  await page.until("document.querySelector('.wui-addresses-now strong').textContent === '192.168.10.37'");
  await page.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.until("document.querySelector('[data-wui=addresses]').dataset.value === '192.168.10.37'");
}, { width: 360, height: 800, touch: true });

check('channels: hills where the networks are, advice, keys, live strength and the table', 'network', async (page) => {
  await page.until(everyStarted);
  await page.html('<div id="here"><table data-wui="channels" id="t-wifi" aria-label="Test"><thead><tr><th>Network</th><th>Channel</th><th>Width</th><th>Signal</th></tr></thead><tbody><tr data-own><td>Mine</td><td>1</td><td>20</td><td data-wui-live="t.dbm">-50</td></tr><tr><td>&lt;b&gt;Near</td><td>1</td><td>20</td><td>-45</td></tr><tr><td>Far</td><td>11</td><td>20</td><td>-90</td></tr><tr><td>Mine</td><td>44</td><td>80</td><td>-60</td></tr><tr><td>Broken</td><td>x</td><td></td><td></td></tr></tbody></table></div>');
  await page.until("document.querySelector('#t-wifi').dataset.wuiReady === ''");
  const at = (band, i) => page.js(`(() => { const m = new DOMMatrix(document.querySelectorAll('#here [data-band="${band}"] .hill')[${i}].style.transform); return [m.e, m.a, m.d]; })()`);
  assert.equal(await page.js("document.querySelectorAll('#here [data-band=\"2.4\"] .hill').length + ' ' + document.querySelectorAll('#here [data-band=\"5\"] .hill').length"), '3 1');
  assert.equal(await page.js("document.querySelector('#here .wui-channels-top').textContent"), '2.4 GHzLeast crowded: 6Yours: 1');
  assert.equal(await page.js("[...document.querySelectorAll('#here [data-band=\"2.4\"] .hill')].at(-1).classList.contains('own')"), true, 'your own is in front');
  const before = await at('2.4', 2);
  await page.js("wui.live.set('t.dbm', -80)");
  await sleep(150);
  const after = await at('2.4', 2);
  assert.ok(after[2] < before[2] * 0.6 && after[0] === before[0], 'weaker is lower, in the same place');
  await page.js("document.querySelector('#here [data-band=\"2.4\"]').focus()");
  await page.key('ArrowRight');
  await page.key('ArrowRight');
  await page.key('ArrowRight');
  assert.equal(await page.js("document.querySelector('#here [role=status]').textContent"), 'Far, channel 11, 20 MHz, -90 dBm');
  assert.equal(await page.js("document.querySelectorAll('#here .hill[data-here]').length"), 1);
  assert.equal(await page.js("document.querySelector('#here .wui-channels-now').textContent"), 'Farchannel 1120 MHz-90 dBm');
  await page.js("document.querySelector('#t-wifi tbody').rows[2].remove()");
  await page.until("document.querySelectorAll('#here [data-band=\"2.4\"] .hill').length === 2");
  await page.click('#here .wui-tool');
  assert.ok(await page.js("document.querySelector('#t-wifi').checkVisibility() && !document.querySelector('#here .hill').checkVisibility()"));
});

for (const dir of ['ltr', 'rtl']) check(`320 px wide: /net (overviews) fits in all themes, ${dir}`, `network?dir=${dir}`, async (page) => {
  await page.until(everyStarted);
  const wide = await page.js(`(async () => { const r = []; for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dataset.wuiTheme = t; await new Promise((done) => setTimeout(done, 60)); if (document.documentElement.scrollWidth > innerWidth) r.push(t + ' ' + document.documentElement.scrollWidth); for (const e of document.querySelectorAll('.wui-log button, .wui-addresses button:not([data-at])')) if (e.checkVisibility() && (e.scrollWidth > e.clientWidth + 1 || e.offsetHeight < 24)) r.push(t + ': ' + e.className + ' ' + e.textContent); } return r; })()`);
  assert.deepEqual(wide, []);
}, { width: 320, height: 700, touch: true });

// ── Values over time: traffic, uptime, ping, units (page: the one with net-flow.html) ──
const flowReady = "!!window.wui && !document.querySelector('[data-wui]:not([data-wui-ready])')";
const flowPoint = async (page, selector, share) => {
  const [x, y] = await page.js(`(() => { const e = document.querySelector('${selector}'); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width * ${share}, r.y + r.height / 2]; })()`);
  await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
};

check('traffic: numbers with units, peak, and a picture with both sides on one scale', 'network', async (page) => {
  await page.until(flowReady);
  await page.html('<figure id="flow" data-wui="traffic" data-live="q.down q.up" data-values="100e6/50e6, 20e6/10e6"><figcaption>Line</figcaption></figure>');
  await page.until("document.querySelector('#flow').dataset.wuiReady === ''");
  await page.js("wui.live.set({ 'q.down': 84200000, 'q.up': 1500 })");
  await page.until("[...document.querySelectorAll('#flow .wui-traffic-now > div')].map((e) => e.children[1].textContent).join('|') === '84.2 Mbit/s|1.5 kbit/s'");
  assert.deepEqual(await page.js("[...document.querySelectorAll('#flow small span')].map((e) => e.textContent.replace(/\\s/g, ' '))"), ['100 Mbit/s', '50.0 Mbit/s']);
  await sleep(600);
  // 100 up is as tall as 50 down is twice as tall: measured on the drawn lines.
  const [down, up] = await page.js("['down', 'up'].map((s) => document.querySelector(`#flow g.${s} .line`).getBBox().height)");
  const ends = await page.js("['down', 'up'].map((s) => Math.max(...document.querySelector(`#flow g.${s} .line`).getAttribute('d').match(/-?[\\d.]+,(-?[\\d.]+)/g).map((p) => Math.abs(p.split(',')[1]))))");
  assert.ok(down > 0 && up > 0 && Math.abs(ends[0] / ends[1] - 2) < 0.02, ends.join());
  await page.html('<figure id="flow-bytes" data-wui="traffic" data-unit="byte" data-values="2500000/800">Files</figure>');
  await page.until("/2.5 MB\\/s.*800 B\\/s/.test(document.querySelector('#flow-bytes .wui-traffic-now')?.textContent)");
});

check('traffic: stands still under the pointer, reads with keys, goes on by itself, pauses with its button', 'network', async (page) => {
  await page.until(flowReady);
  const at = () => page.js("(() => { const s = document.querySelector('#net-traffic .wui-traffic-moving svg'); return [getComputedStyle(s).transform, document.querySelector('#net-traffic .down .line').getAttribute('d').length].join(); })()");
  // Movement is waited for, however late a busy machine draws it; standing still is read from the animation itself.
  const moves = async () => { const one = await at(); for (let i = 0; i < 100; i++) { await sleep(50); if (one !== await at()) return true; } return false; };
  const still = async () => {
    await page.until("document.querySelector('#net-traffic .wui-traffic-moving svg').getAnimations().every((a) => a.playState !== 'running' && !a.pending)");
    const one = await at();
    await sleep(500);
    return one === await at();
  };
  assert.ok(await moves(), 'it moves');
  await flowPoint(page, '#net-traffic .wui-over-plot', 0.4);
  await page.until("document.querySelector('#net-traffic .wui-over-tip').checkVisibility()");
  await sleep(1300); // a value has come meanwhile
  assert.ok(await still(), 'it stands still');
  assert.match(await page.js("document.querySelector('#net-traffic .wui-over-tip').textContent"), /\d:\d\d:\d\d.*Down[\d.]+\sMbit\/s.*Up[\d.]+\sMbit\/s/);
  // The dot stands on the line and under the pointer.
  assert.ok(await page.js("(() => { const p = document.querySelector('#net-traffic .wui-over-plot').getBoundingClientRect(), d = document.querySelector('#net-traffic b.down').getBoundingClientRect(); return Math.abs(d.x + d.width / 2 - p.x - p.width * 0.4) < 12 && d.y < p.y + p.height; })()"));
  await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
  assert.ok(await moves(), 'and goes on');
  await page.js("document.querySelector('#net-traffic .wui-over-plot').focus()");
  await page.key('ArrowLeft');
  const first = await page.js("document.querySelector('#net-traffic [role=status]').textContent");
  await page.key('ArrowLeft');
  await page.until(`document.querySelector('#net-traffic [role=status]').textContent !== ${JSON.stringify(first)}`);
  assert.match(first, /Down .*Mbit/);
  await page.key('Escape');
  assert.equal(await page.js("document.querySelector('#net-traffic .wui-over-tip').checkVisibility()"), false);
  await page.click('#net-traffic .wui-over-head button');
  await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
  assert.ok(await still(), 'paused');
  assert.equal(await page.js("document.querySelector('#net-traffic .wui-over-head button').getAttribute('aria-label')"), 'Go on: 203.0.113.24');
  await page.js("document.querySelector('#net-traffic .wui-over-head button').click()");
  assert.ok(await moves());
});

check('traffic: without news the numbers fade and the line ends; nothing moves for those who asked for less', 'network', async (page) => {
  await page.until(flowReady);
  await page.html('<figure id="flow" data-wui="traffic" data-seconds="20" data-live="q.a q.b">Line</figure>');
  await page.until("document.querySelector('#flow').dataset.wuiReady === ''");
  for (let i = 0; i < 4; i++) { await page.js(`wui.live.set({ 'q.a': ${5e6 + i}, 'q.b': 1e6 })`); await sleep(100); }
  await page.until("document.querySelector('#flow strong').textContent === '5.0' && !document.querySelector('#flow').hasAttribute('data-quiet')");
  await page.until("document.querySelector('#flow').hasAttribute('data-quiet')", 5000);
  await page.js("wui.live.set({ 'q.a': 6e6, 'q.b': 1e6 })");
  await page.until("!document.querySelector('#flow').hasAttribute('data-quiet') && document.querySelector('#flow .down .line').getAttribute('d').split('M').length === 3"); // two pieces
  await page.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await page.until("document.querySelector('#flow').getAnimations({ subtree: true }).length === 0"); // the page hears of it with its next frame
});

check('uptime: share, last outage, words for each bar, keys, and bars that arrive', 'network', async (page) => {
  await page.until(flowReady);
  await page.html('<figure id="up" data-wui="uptime" data-live="q.day" data-now-live="q.today" data-keep="7" data-values="1,,1,0.5,1,1,1">Shop</figure>');
  await page.until("document.querySelector('#up').dataset.wuiReady === ''");
  const seen = () => page.js("[document.querySelector('#up .wui-over-head strong').textContent, document.querySelector('#up .wui-over-foot').children[1].textContent, document.querySelectorAll('#up li').length]");
  assert.deepEqual(await seen(), ['91.66%', 'Last outage 3 days ago', 7]);
  assert.match(await page.js("document.querySelectorAll('#up li')[3].textContent"), /: 50%, out for 1[12]/); // 12 hours, but for the day the clocks change
  assert.match(await page.js("document.querySelectorAll('#up li')[1].textContent"), /Not measured/);
  await page.js("wui.live.set('q.today', 0.25)");
  await page.until("/today/.test(document.querySelector('#up .wui-over-foot').children[1].textContent)");
  await page.js("wui.live.set('q.day', 1)");
  await page.until("document.querySelector('#up .wui-over-foot').children[1].textContent === 'Last outage yesterday'");
  assert.equal((await seen())[2], 7);
  await page.js("document.querySelector('#up .wui-over-plot').focus()");
  await page.key('ArrowLeft');
  await page.key('ArrowLeft');
  assert.match(await page.js("document.querySelector('#up [role=status]').textContent"), /25%\. out for 18/);
  await page.js("wui.live.set('q.day', 0)"); // waits while somebody reads
  await sleep(200);
  assert.match(await page.js("document.querySelector('#up .wui-over-foot').children[1].textContent"), /yesterday/);
  await page.key('Escape');
  await page.until("/today/.test(document.querySelector('#up .wui-over-foot').children[1].textContent)");
  await page.html(`<figure id="up-json" data-wui="uptime" data-end="2026-12-20" data-values='[1,{"share":0.98,"text":"Power <b>cut</b>"}]'>Shop</figure>`);
  await page.until("document.querySelector('#up-json').dataset.wuiReady === ''");
  assert.match(await page.js("document.querySelectorAll('#up-json li')[1].textContent"), /Sunday, December 20: 98%, out for 2\d min, Power <b>cut<\/b>/);
});

check('ping: lowest, average, highest, jitter and lost, also live and with no answer', 'network', async (page) => {
  await page.until(flowReady);
  await page.html('<figure id="ping" data-wui="ping" data-live="q.ping" data-keep="5" data-slow="100" data-values="9,10,20,,30">Server</figure>');
  await page.until("document.querySelector('#ping').dataset.wuiReady === ''");
  const facts = () => page.js("[...document.querySelectorAll('#ping dd')].map((e) => e.textContent.replace(/\\s/g, ' '))");
  assert.deepEqual(await facts(), ['9 ms', '17 ms', '30 ms', '5.5 ms', '20%']);
  assert.deepEqual(await page.js("[...document.querySelectorAll('#ping .wui-ping-row i')].map((e) => e.dataset.is)"), ['', '', '', 'lost', '']);
  await page.js("wui.live.set('q.ping', null)");
  await page.until("document.querySelector('#ping .wui-over-head strong').textContent === 'No answer'");
  assert.deepEqual(await facts(), ['10 ms', '20 ms', '30 ms', '10 ms', '40%']);
  await page.js("wui.live.set('q.ping', 120)");
  await page.until("document.querySelector('#ping .wui-ping-row i:last-child').dataset.is === 'slow'");
  await flowPoint(page, '#ping .wui-over-plot', 0.7);
  await page.until("/1 before the latest.*No answer/.test(document.querySelector('#ping .wui-over-tip').textContent)");
});

check('values over time: a fast stream stays small, and all of it goes when it is removed', 'network', async (page) => {
  await page.until(flowReady);
  await page.html('<div id="many"><figure data-wui="traffic" data-seconds="10" data-live="q.x q.y">A</figure><figure data-wui="ping" data-live="q.x">B</figure><figure data-wui="uptime" data-live="q.z">C</figure></div>');
  await page.until("document.querySelectorAll('#many [data-wui-ready]').length === 3");
  const nodes = () => page.js("document.querySelectorAll('#many *').length");
  const feed = (n) => page.js(`(async () => { for (let i = 0; i < ${n}; i++) { for (let k = 0; k < 500; k++) wui.live.set({ 'q.x': i + k, 'q.y': k, 'q.z': k % 3 ? 1 : 0.5 }); await new Promise(requestAnimationFrame); } })()`);
  await feed(150);
  await sleep(300);
  const [count, length] = [await nodes(), await page.js("document.querySelector('#many .line').getAttribute('d').length")];
  await page.call('HeapProfiler.collectGarbage');
  const heap = (await page.call('Runtime.getHeapUsage')).usedSize;
  await feed(600); // 300,000 of each
  await sleep(300);
  await page.call('HeapProfiler.collectGarbage');
  const grown = (await page.call('Runtime.getHeapUsage')).usedSize - heap;
  assert.ok(Math.abs(await nodes() - count) < 8, `${count} -> ${await nodes()}`);
  assert.ok(await page.js("document.querySelector('#many .line').getAttribute('d').length") < Math.max(12000, length * 4));
  assert.ok(grown < 600000, `${grown} bytes more`);
  await page.js("window.kept = [...document.querySelectorAll('#many figure')]; document.querySelector('#many').remove()");
  await page.until("kept.every((e) => !('wuiReady' in e.dataset))");
  assert.deepEqual(await page.js("kept.map((e) => e.outerHTML)"), ['<figure data-wui="traffic" data-seconds="10" data-live="q.x q.y" class="">A</figure>', '<figure data-wui="ping" data-live="q.x" class="">B</figure>', '<figure data-wui="uptime" data-live="q.z" class="" style="">C</figure>']);
  await feed(5);
  assert.deepEqual(await page.js("kept.map((e) => e.children.length)"), [0, 0, 0]);
});

check('traffic: scrolling costs the page next to nothing', 'network', async (page) => {
  await page.until(flowReady);
  await page.call('Performance.enable');
  const busy = async () => (await page.call('Performance.getMetrics')).metrics.find(({ name }) => name === 'ScriptDuration').value;
  const before = await busy();
  const frames = await page.js("new Promise((done) => { let n = 0, start = performance.now(); const next = () => performance.now() - start < 2000 ? (n++, requestAnimationFrame(next)) : done(n / 2); requestAnimationFrame(next); })");
  const spent = ((await busy()) - before) / 2;
  assert.ok(spent < 0.1, `${(spent * 100).toFixed(1)} % of the time`);
  return `${frames.toFixed(0)} frames a second, script ${(spent * 100).toFixed(1)} % of the time`;
}, { alone: true });

check('values over time: Danish, right to left, and names that are only text', 'network', async (page) => {
  await page.until(flowReady);
  await page.js("document.documentElement.lang = 'da'; document.documentElement.dir = 'rtl'");
  await page.html('<div id="da"><figure data-wui="traffic" data-values="1234567/999960">&lt;img src=x&gt;</figure><figure data-wui="ping" data-values="1.5,2.5">P</figure><figure data-wui="uptime" data-values="0.9987,1">U</figure></div>');
  await page.until("document.querySelectorAll('#da [data-wui-ready]').length === 3");
  const text = (await page.js("document.querySelector('#da').textContent")).replace(/\s/g, ' ');
  for (const part of ['<img src=x>', 'Ned1,2 Mbit/s', 'Op1,0 Mbit/s', 'højest', 'Gennemsnit2 ms', 'Laveste1,5 ms', '99,93 %', 'Seneste udfald i går']) assert.ok(text.includes(part), `${part} in ${text}`);
  // Time still goes to the right.
  assert.ok(await page.js("(() => { const [a, b] = document.querySelectorAll('#da li'); return a.getBoundingClientRect().x < b.getBoundingClientRect().x; })()"));
});

check('values over time: fits 320 px in all themes', 'network', async (page) => {
  await page.until(flowReady);
  const wide = await page.js(`(() => { const r = []; for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dataset.wuiTheme = t; if (document.documentElement.scrollWidth > innerWidth) r.push(t); for (const e of document.querySelectorAll('.wui-over *')) if (!e.closest('.wui-traffic-moving, .wui-sr') && e.checkVisibility() && e.getBoundingClientRect().right > e.closest('.wui-card').getBoundingClientRect().right) r.push(t + ' ' + (e.className || e.tagName)); } return r; })()`);
  assert.deepEqual(wide, []);
}, { width: 320, height: 700, touch: true });

check('units: the one that fits, in the page\'s language', '', async () => {
  globalThis.document ??= { documentElement: { lang: 'en' } };
  const { say } = await import('../src/js/shared/units.js');
  const all = (kind, ...values) => values.map((value) => say(value, kind).replace(/\s/g, ' ')).join('|');
  assert.equal(all('rate', 0, 950, 84.2e6, 999960, 1e9, 2.5e14, -3e6), '0 bit/s|950 bit/s|84.2 Mbit/s|1.0 Mbit/s|1.0 Gbit/s|250 Tbit/s|-3.0 Mbit/s');
  assert.equal(all('byterate', 1.25e6), '1.3 MB/s');
  assert.equal(all('bytes', 1536, 5e12), '1.5 kB|5.0 TB');
  assert.equal(all('bits', 64000), '64.0 kbit');
  assert.equal(all('duration', 0, 0.0124, 0.0011, 4.25, 59.7, 200, 3600, 86399, 90061), '0 sec|12 ms|1.1 ms|4.3 sec|1 min|3 min 20 sec|1 hr|1 day|1 day 1 hr');
  assert.equal(all('share', 1, 0.99999, 0.5), '100%|99.99%|50%');
  assert.equal(all('count', 12400), '12.4K');
  assert.equal(all('rate', null, '', 'x', NaN), '–|–|–|–');
  document.documentElement.lang = 'da';
  assert.equal(all('rate', 84.2e6), '84,2 Mbit/s');
  document.documentElement.lang = 'en';
});

check('page menus on a phone slide, behind one button', 'menus', async (page) => {
  await page.until("!document.querySelector('[data-wui]:not([data-wui-ready])')");
  assert.ok(await page.js("!document.querySelector('#nav-bar').checkVisibility()"));
  await page.js("document.querySelector('[aria-controls=nav-bar]').click()");
  await page.js("document.querySelector('#nav-bar .wui-menu-more').click()");
  await page.js("[...document.querySelectorAll('#nav-bar button')].find((b) => b.textContent === 'Furniture').click()");
  await sleep(300);
  assert.ok(await page.js("document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#nav-bar a')].find((a) => a.textContent === 'Chairs').checkVisibility({ visibilityProperty: true })"));
}, { width: 390, height: 800, touch: true });

check('works without JavaScript', 'order', async (page) => {
  assert.ok(await page.js("!document.querySelector('[data-wui-ready]')"));
  assert.ok(await page.js("[...document.querySelectorAll('form[data-wl-form] select')].every((s) => s.offsetHeight > 20 && getComputedStyle(s).opacity === '1')"));
  assert.equal(await page.nativeIcon('[name=DeliverOn]'), true);
}, { script: false });

check('phones: nothing wider than the screen, the system\'s date picker', '', async (page) => {
  assert.ok(await page.js('document.documentElement.scrollWidth <= innerWidth'), `page is ${await page.js('document.documentElement.scrollWidth')} wide`);
  assert.ok(await page.js("!document.querySelector('.wui-date-button')"));
}, { width: 390, height: 800, touch: true });
for (const path of ['', 'parts', 'order', 'menus', 'charts']) check(`320 px wide (or 400% zoom): /${path} fits in all themes`, path, async (page) => {
  const wide = await page.js(`(() => { const r = []; for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dataset.wuiTheme = t; if (document.documentElement.scrollWidth > innerWidth) r.push(t + ' ' + document.documentElement.scrollWidth + ': ' + [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 4).map((e) => e.className || e.tagName).join(' | ')); } return r; })()`);
  assert.deepEqual(wide, []);
}, { width: 320, height: 700, touch: true });

// ── editor ──
{
// ── Pictures: the editor and the dropzone ── paste above "Alone at the end"; add 'editor' to the list of pages without complaints.
const vanReady = "!!document.querySelector('#ed-van .wui-editor:not([aria-busy])')";
const facts = "document.querySelector('#ed-van .wui-editor-facts').textContent";
const van = (selector) => `document.querySelector('#ed-van ${selector}')`;
/** Saves the van picture without posting it, and leaves the result in window.result with its pixels. */
const keepResult = `addEventListener('wui:editor', async (e) => { e.preventDefault(); const d = e.detail; const b = await createImageBitmap(d.blob); const c = new OffscreenCanvas(b.width, b.height).getContext('2d', { willReadFrequently: true }); c.drawImage(b, 0, 0); window.result = { width: d.width, height: d.height, type: d.blob.type, name: d.file.name, at: (x, y) => [...c.getImageData(x, y, 1, 1).data] }; })`;
const saveVan = async (page) => {
  await page.js("window.result = null");
  await page.js(van('.wui-editor-end .wui-button:last-child') + '.click()');
  await page.until('!!window.result');
};

check('editor: turn, undo and redo, by button and by Ctrl+Z', 'editor', async (page) => {
  await page.until(vanReady);
  await page.until(`${facts} === '1,600 × 1,100'`);
  await page.js(van('[data-tool=turn]') + '.click()');
  await page.js(van('[data-pane=turn] .wui-editor-action:nth-child(2)') + '.click()');
  await page.until(`${facts} === '1,100 × 1,600'`);
  await page.js(van('.wui-editor-stage') + '.focus()');
  await page.key('z', { modifiers: 2 });
  await page.until(`${facts} === '1,600 × 1,100'`);
  await page.key('y', { modifiers: 2 });
  await page.until(`${facts} === '1,100 × 1,600'`);
  assert.equal(await page.js(van('[data-tool=turn]') + '.getAttribute("aria-selected")'), 'true');
});

check('editor: cutting with the keyboard and by shape, and the saved size', 'editor', async (page) => {
  await page.until(vanReady);
  await page.js(keepResult);
  await page.js(van('[data-at=e]') + '.focus()');
  await page.key('ArrowLeft', { modifiers: 8 });
  await page.until(`${facts} === '1,440 × 1,100'`);
  await page.js(van('.wui-editor-crop') + '.focus()');
  await page.key('ArrowRight', { modifiers: 8 });
  await page.js(van('[data-shape="1:1"]') + '.click()');
  await page.until(`${facts} === '1,100 × 1,100'`);
  await saveVan(page);
  assert.deepEqual(await page.js('[result.width, result.height, result.type, result.name]'), [1100, 1100, 'image/jpeg', 'harbour-van.jpg']);
  await page.js(van('[data-shape=circle]') + '.click()');
  await saveVan(page);
  assert.deepEqual(await page.js('[result.type, result.at(2, 2)[3], result.at(550, 550)[3]]'), ['image/png', 0, 255]);
});

check('editor: a number plate is hidden by keys alone, and it is in the saved pixels', 'editor', async (page) => {
  await page.until(vanReady);
  await page.js(keepResult);
  await saveVan(page);
  // How much the pixels across the plate differ: letters on white differ a lot.
  const rough = "(() => { let sum = 0, last = null; for (let x = 1310; x < 1455; x += 3) { const v = result.at(x, 710)[0]; if (last !== null) sum += Math.abs(v - last); last = v; } return sum; })()";
  const before = await page.js(rough);
  await page.js(van('[data-tool=draw]') + '.click()');
  await page.js(van('[data-draw=blur]') + '.click()');
  await page.js(van('.wui-editor-stage') + '.focus()');
  // From the middle: right and down to the plate, then a box around it.
  for (let i = 0; i < 15; i++) await page.key('ArrowRight');
  for (let i = 0; i < 3; i++) await page.key('ArrowDown');
  await page.key('Enter');
  for (let i = 0; i < 6; i++) await page.key('ArrowRight');
  for (let i = 0; i < 3; i++) await page.key('ArrowDown');
  await page.key('Enter');
  await page.until(`!${van('[data-pane=draw] .wui-icon-trash')}.disabled`);
  await saveVan(page);
  const after = await page.js(rough);
  assert.ok(after < before / 3, `${before} -> ${after}`);
});

check('editor: a look changes the pixels; holding O shows the original', 'editor', async (page) => {
  await page.until(vanReady);
  await page.js(keepResult);
  await page.js(van('[data-tool=looks]') + '.click()');
  await page.js(van('[data-look-name=charcoal]') + '.click()');
  await saveVan(page);
  const [r, g, b] = await page.js('result.at(700, 700)');
  assert.ok(Math.abs(r - g) < 4 && Math.abs(g - b) < 4, `${r} ${g} ${b}`);
  await page.js(van('.wui-editor-stage') + '.focus()');
  await page.call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'o', code: 'KeyO', windowsVirtualKeyCode: 79, text: 'o' });
  await page.until(`${van('[aria-label="Hold to see the original"]')}.getAttribute('aria-pressed') === 'true'`);
  await page.call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'o', code: 'KeyO', windowsVirtualKeyCode: 79 });
  await page.until(`${van('[aria-label="Hold to see the original"]')}.getAttribute('aria-pressed') === 'false'`);
});

check('editor: save posts the picture and the server takes it', 'editor', async (page) => {
  await page.until(vanReady);
  await page.js(van('.wui-editor-end .wui-button') + '.click()');
  await page.until("!!document.querySelector('.wui-toast.wui-success')");
});

check('editor on a file field: used result is in the field; cancel chooses nothing; sending the form uses the edit', 'editor', async (page) => {
  const field = "document.querySelector('#ed-poster')";
  const open = "!!document.querySelector('#ed-window .wui-editor:not([aria-busy])')";
  const fill = async () => {
    await page.js("document.querySelector('[data-demo-fill=ed-poster]').click()");
    await page.until(open);
  };
  await page.until(`${field}.dataset.wuiReady === ''`);
  await fill();
  await page.js("document.querySelector('#ed-window .wui-editor-end .wui-button').click()"); // Cancel
  await page.until(`!document.querySelector('#ed-window .wui-editor') && ${field}.files.length === 0`);
  await fill();
  await page.js("document.querySelector('#ed-window .wui-editor-end .wui-button:last-child').click()");
  await page.until(`!document.querySelector('#ed-window .wui-editor') && !document.querySelector('#ed-window .wui-editor-card').hidden`);
  assert.deepEqual(await page.js(`createImageBitmap(${field}.files[0]).then((b) => [b.width, b.height])`), [1600, 1067]);
  await fill();
  await page.js(`addEventListener('submit', (e) => { e.preventDefault(); createImageBitmap(${field}.files[0]).then((b) => { window.sent = [b.width, b.height]; }); })`);
  await page.js("document.querySelector('#ed-window [type=submit]').click()");
  await page.until('!!window.sent');
  assert.deepEqual(await page.js('window.sent'), [1600, 1067]);
});

check('editor in a window: opens, Escape closes, the picture on the page stays; saved as a circle', 'editor', async (page) => {
  await page.until("!!document.querySelector('#ed-sign .wui-editor-open')");
  await page.click('#ed-sign .wui-editor-open');
  await page.until("!!document.querySelector('.wui-editor-dialog[open] .wui-editor:not([aria-busy])')");
  await page.key('Escape');
  await page.until("!document.querySelector('.wui-editor-dialog')");
  assert.ok(await page.js("document.querySelector('#ed-sign img').checkVisibility()"));
  await page.click('#ed-sign .wui-editor-open');
  await page.until("!!document.querySelector('.wui-editor-dialog .wui-editor:not([aria-busy])')");
  await page.js("document.querySelector('.wui-editor-dialog .wui-editor-end .wui-button:last-child').click()");
  await page.until("!document.querySelector('.wui-editor-dialog') && !document.querySelector('#ed-sign .wui-editor-face').hidden");
  assert.match(await page.js("document.querySelector('#ed-sign small').textContent"), /^640 × 640/);
});

const rows = "[...document.querySelectorAll('#ed-product .wui-dropzone-item')]";
const names = `${rows}.map((r) => r.querySelector('.wui-dropzone-name').textContent.replace('harbour-', ''))`;
const filled = async (page) => {
  await page.until("document.querySelector('#ed-photos').dataset.wuiReady === ''");
  await page.js("document.querySelector('[data-demo-fill=ed-photos]').click()");
  await page.until(`${rows}.length === 3 && !document.querySelector('.wui-dropzone-item[aria-busy]')`);
};

check('dropzone: order and removing by keys and buttons, then sent in that order', 'editor', async (page) => {
  await filled(page);
  await page.js(`${rows}[0].focus()`);
  await page.key('ArrowRight', { modifiers: 1 });
  assert.deepEqual(await page.js(names), ['rope.jpg', 'lantern.jpg', 'mug.jpg']);
  assert.ok(await page.js(`document.activeElement === ${rows}[1]`), 'the focus goes with the picture');
  await page.key('Delete');
  assert.deepEqual(await page.js(names), ['rope.jpg', 'mug.jpg']);
  await page.js(`${rows}[1].querySelector('.wui-icon-left').click()`);
  assert.deepEqual(await page.js(names), ['mug.jpg', 'rope.jpg']);
  await page.js("window.posted = []; const real = WebLogic.http.request.bind(WebLogic.http); WebLogic.http.request = (url, o) => { posted.push([url, o.form.getAll('photos').map((f) => f.name)]); return real(url, o); }");
  await page.js("document.querySelector('#ed-product .wui-dropzone-foot .wui-icon-upload').click()");
  await page.until(`${rows}.length === 0 && !!document.querySelector('.wui-toast.wui-success')`);
  assert.deepEqual(await page.js('posted'), [['/editor/pictures', ['harbour-mug.jpg', 'harbour-rope.jpg']]]);
});

check('dropzone: editing one picture changes what will be sent', 'editor', async (page) => {
  await filled(page);
  await page.js(`${rows}[1].querySelector('.wui-icon-edit').click()`);
  await page.until("!!document.querySelector('.wui-editor-dialog .wui-editor:not([aria-busy])')");
  await page.js("document.querySelector('.wui-editor-dialog [data-shape=\"16:9\"]').click()");
  await page.js("document.querySelector('.wui-editor-dialog .wui-editor-end .wui-button:last-child').click()");
  await page.until(`${rows}[1].querySelector('small').textContent.startsWith('1200 × 675')`);
});

check('dropzone: a large photo lying on its side comes out upright and small; no data-save keeps it in the field', 'editor', async (page) => {
  await page.until("!!window.wui");
  await page.html('<form id="f"><input type="file" data-wui="dropzone" name="p" multiple data-max="1000" data-max-files="2"></form>');
  await page.until("document.querySelector('#f input').dataset.wuiReady === ''");
  // A 4000 × 3000 JPEG with the camera's note "turn me a quarter" (EXIF orientation 6).
  await page.js(`(async () => {
    const c = Object.assign(document.createElement('canvas'), { width: 4000, height: 3000 });
    c.getContext('2d').fillRect(0, 0, 2000, 3000);
    const jpeg = new Uint8Array(await (await new Promise((done) => c.toBlob(done, 'image/jpeg'))).arrayBuffer());
    const exif = [0xff, 0xe1, 0, 34, 69, 120, 105, 102, 0, 0, 77, 77, 0, 42, 0, 0, 0, 8, 0, 1, 1, 18, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0];
    const turned = new File([jpeg.slice(0, 2), new Uint8Array(exif), jpeg.slice(2)], 'side.jpg', { type: 'image/jpeg' });
    const data = new DataTransfer();
    for (const file of [turned, new File(['no'], 'note.txt', { type: 'text/plain' }), new File(['<svg'], 'bad.png', { type: 'image/png' })]) data.items.add(file);
    document.querySelector('#f .wui-dropzone').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }));
  })()`);
  await page.until("document.querySelector('#f input').files.length === 1 && !document.querySelector('#f [aria-busy]')");
  assert.deepEqual(await page.js("createImageBitmap(document.querySelector('#f input').files[0]).then((b) => [b.width, b.height])"), [750, 1000]);
  assert.ok(await page.js("document.querySelector('#f input').files[0].arrayBuffer().then((b) => !new TextDecoder('latin1').decode(b.slice(0, 200)).includes('Exif'))"), 'the camera\'s notes are gone');
  await page.until("document.querySelectorAll('.wui-toast').length >= 2");
  // Pasting adds one more; a third is one too many.
  await page.js(`(async () => { const c = Object.assign(document.createElement('canvas'), { width: 40, height: 30 }); const blob = await new Promise((done) => c.toBlob(done)); for (const n of ['one.png', 'two.png']) { const data = new DataTransfer(); data.items.add(new File([blob], n, { type: 'image/png' })); document.querySelector('#f .wui-dropzone-item').focus(); document.querySelector('#f .wui-dropzone-item').dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data })); } })()`);
  await page.until("document.querySelectorAll('#f .wui-dropzone-item').length === 2 && !document.querySelector('#f [aria-busy]')");
  await page.js("document.querySelector('#f').reset()");
  await page.until("document.querySelectorAll('#f .wui-dropzone-item').length === 0 && document.querySelector('#f input').files.length === 0");
});

check('pictures: the server refuses what is not a picture', 'editor', async (page) => {
  const status = await page.js("(() => { const body = new FormData(); body.set('photos', new File(['<script>'], 'x.jpg', { type: 'image/jpeg' })); return WebLogic.http.request('/editor/pictures', { method: 'POST', form: body }).then(() => 200, (e) => e.status); })()");
  assert.equal(status, 400);
}, { allow: /400/ });

check('pictures: removing the elements leaves the page as it was', 'editor', async (page) => {
  await page.until(vanReady);
  await page.html('<div id="gone"><figure data-wui="editor" data-src="/nothing-here.png"><img alt="x"></figure><input type="file" data-wui="editor"><input type="file" data-wui="dropzone" multiple></div>');
  await page.until("document.querySelectorAll('#gone input[data-wui-ready]').length === 2");
  await page.js("document.querySelectorAll('#gone [data-wui]').forEach((e) => { delete e.dataset.wui; })");
  await page.until("!document.querySelector('#gone .wui-dropzone, #gone .wui-editor, #gone .wui-editor-card') && ![...document.querySelectorAll('#gone input')].some((i) => i.className || i.hasAttribute('tabindex'))");
  await page.js("window.figure = document.querySelector('#ed-van figure'); figure.remove()");
  await page.until("!('wuiReady' in figure.dataset) && !figure.querySelector('.wui-editor') && !figure.querySelector('img').hidden");
}, { allow: /404|nothing-here/ });

check('pictures: 320 px wide fits in all themes, with touch', 'editor', async (page) => {
  await page.until(vanReady);
  await filled(page);
  const wide = await page.js(`(() => { const r = []; for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dataset.wuiTheme = t; if (document.documentElement.scrollWidth > innerWidth) r.push(t + ' ' + document.documentElement.scrollWidth); for (const box of document.querySelectorAll('.wui-editor, .wui-dropzone')) for (const e of box.querySelectorAll('button')) if (e.checkVisibility() && !e.closest('.wui-editor-stage') && e.getBoundingClientRect().right > box.getBoundingClientRect().right + 1) r.push(t + ' ' + e.className); } return r; })()`);
  assert.deepEqual(wide, []);
  assert.ok(await page.js(van('.wui-editor-stage') + '.offsetHeight > 150'));
}, { width: 320, height: 700, touch: true });

check('pictures: without JavaScript there are pictures and file fields', 'editor', async (page) => {
  assert.ok(await page.js("!document.querySelector('.wui-editor, .wui-dropzone') && document.querySelector('#ed-van img').checkVisibility() && document.querySelector('#ed-photos').offsetHeight > 20"));
}, { script: false });
}

// ── viewing ──
{
// Pictures: data-wui="gallery", the large view and data-wui="slider". Paste above "// ── "Copy code" on the pictures and files pages ──
for (const path of ['editor', 'viewing', 'pictures', 'albums', 'folders', 'media', 'documents', 'codes']) for (const width of [1360, 360]) check(`Copy code on /${path} at ${width} px: there for every example, and never on a control`, path, async (page) => {
  await page.until("!!document.querySelector('.code-bar') && !document.querySelector('.wui-main [data-wui]:not([data-wui-ready]):not([data-wui=none])')");
  await sleep(600); // what a server sends has found its place
  const seen = await page.js(`(async () => {
    const frame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const bar = document.querySelector('.code-bar');
    const covered = [];
    let shown = 0;
    for (const block of document.querySelectorAll('.wui-main .wui-card, .wui-main [data-wui="widget"], .wui-main [data-wui="hero"]')) {
      block.scrollIntoView({ block: 'start', behavior: 'instant' });
      scrollBy(0, -140);
      await frame();
      document.body.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
      block.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
      await frame();
      if (bar.hidden) continue;
      shown++;
      const b = bar.getBoundingClientRect();
      for (const one of document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, [tabindex]:not([tabindex="-1"])')) {
        if (bar.contains(one) || one.contains(block) || !one.checkVisibility()) continue;
        const r = one.getBoundingClientRect();
        const menu = one.closest('.wui-side > nav')?.getBoundingClientRect(); // on a phone it scrolls in a box of its own
        if (menu && (r.top >= menu.bottom || r.bottom <= menu.top)) continue;
        if (r.width && r.left < b.right - 1 && r.right > b.left + 1 && r.top < b.bottom - 1 && r.bottom > b.top + 1) covered.push((block.id || block.querySelector('h2')?.textContent) + ': ' + (one.ariaLabel || one.textContent.trim().slice(0, 30) || one.className));
      }
    }
    return { shown, covered };
  })()`);
  assert.ok(seen.shown >= 1, 'the bar never showed');
  assert.deepEqual(seen.covered, []);
}, { width, height: 800 });

// Alone at the end" in checks/run.mjs,
// and add 'viewing' to the list of pages checked for console and CSP complaints.
const viewReady = "!document.querySelector('#viewing [data-wui]:not([data-wui-ready])')";
const counter = "document.querySelector('.wui-view-count').textContent";
const openFirst = async (page, at = 1) => {
  await page.until(viewReady);
  await page.click(`#v-rows li:nth-child(${at}) img`);
  await page.until("!!document.querySelector('dialog.wui-view[open] [data-state=loaded]')");
};
const touch = async (page, type, points) => page.call('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
const swipe = async (page, from, to) => {
  await touch(page, 'touchStart', from);
  for (let i = 1; i <= 8; i++) await touch(page, 'touchMove', from.map(([x, y], p) => [x + ((to[p][0] - x) * i) / 8, y + ((to[p][1] - y) * i) / 8]));
  await touch(page, 'touchEnd', []);
};
const current = (id) => `[...document.querySelectorAll('${id} .wui-slider-item')].findIndex((s) => s.hasAttribute('data-front'))`;

check('gallery: rows of equal height, lazy pictures, the large view by keyboard, focus back to the picture shown', 'viewing', async (page) => {
  await page.until(viewReady);
  assert.ok(await page.js("[...document.querySelectorAll('#v-rows img')].every((i) => i.loading === 'lazy')"));
  const rows = await page.js("(() => { const by = {}; for (const li of document.querySelectorAll('#v-rows li')) { const r = li.getBoundingClientRect(); (by[Math.round(r.y)] ||= []).push(Math.round(r.height)); } return Object.values(by); })()");
  for (const row of rows) assert.ok(Math.max(...row) - Math.min(...row) <= 2, `one height in a row: ${JSON.stringify(rows)}`);
  await page.js("document.querySelector('#v-rows a').focus()");
  await page.key('Enter');
  await page.until("!!document.querySelector('dialog.wui-view:modal')");
  assert.equal(await page.js(counter), '1 / 8');
  await page.key('ArrowRight');
  await page.until(`${counter} === '2 / 8'`);
  await page.key('ArrowLeft');
  await page.until(`${counter} === '1 / 8'`);
  await page.key('ArrowLeft');
  await page.until(`${counter} === '8 / 8'`);
  await page.key('Home');
  await page.until(`${counter} === '1 / 8'`);
  await page.click('.wui-view-thumb:nth-child(3)');
  assert.equal(await page.js("document.querySelector('.wui-view-caption').textContent"), 'Saturday market on the quay');
  assert.ok(await page.js("document.querySelector('.wui-view a[download]').href.endsWith(document.querySelector('#v-rows li:nth-child(3) a').getAttribute('href'))"));
  await page.key('Escape');
  await page.until("!document.querySelector('.wui-view') && document.activeElement === document.querySelector('#v-rows li:nth-child(3) a')");
});

check('large view: the back button closes it and stays on the page; a new window after that stays open', 'viewing', async (page) => {
  await openFirst(page);
  await page.js('window.same = 1');
  await page.js('history.back()');
  await page.until("!document.querySelector('.wui-view')");
  await sleep(300);
  assert.equal(await page.js('window.same'), 1);
  assert.ok(await page.js("location.pathname === '/viewing'"));
  await openFirst(page, 2);
  await page.click('.wui-view-tools .wui-icon-close');
  await openFirst(page, 3);
  await sleep(400);
  assert.equal(await page.js(counter), '3 / 8');
  assert.ok(await page.js("!!history.state?.wuiView"));
});

check('large view: zoom by keys, wheel and double click, pulling stays inside, turning', 'viewing', async (page) => {
  await openFirst(page);
  const transform = "new DOMMatrix(getComputedStyle(document.querySelector('.wui-view-cell[data-place=\"0\"] .wui-view-picture')).transform)";
  await page.key('+', { code: 'Equal', vk: 187 });
  assert.equal(await page.js(`${transform}.a`), 1.5);
  for (let i = 0; i < 40; i++) await page.key('ArrowLeft');
  const far = await page.js(`${transform}.e`);
  assert.ok(far > 0 && far < 600, `moved ${far}, and no further than the picture`);
  assert.equal(await page.js(counter), '1 / 8', 'zoomed, the arrows move the picture');
  await page.key('0', { code: 'Digit0', vk: 48 });
  assert.equal(await page.js(`${transform}.a`), 1);
  await page.call('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 640, y: 450, deltaX: 0, deltaY: -400 });
  await page.until(`${transform}.a > 2`);
  for (let i = 0; i < 9; i++) await page.key('-', { code: 'Minus', vk: 189 });
  assert.equal(await page.js(`${transform}.a`), 1);
  for (const type of ['mousePressed', 'mouseReleased']) await page.call('Input.dispatchMouseEvent', { type, x: 640, y: 430, button: 'left', clickCount: 1 });
  assert.equal(await page.js(`${transform}.a`), 2.5);
  await page.key('0', { code: 'Digit0', vk: 48 });
  await page.key('r');
  assert.ok(Math.abs(await page.js(`${transform}.b`)) > 0.1, 'turned a quarter');
  for (const type of ['mousePressed', 'mouseReleased']) await page.call('Input.dispatchMouseEvent', { type, x: 4, y: 450, button: 'left', clickCount: 1 });
  await page.until("!document.querySelector('.wui-view')");
});

check('large view by finger: swipe, pinch, pull down to close', 'viewing', async (page) => {
  await openFirst(page);
  await swipe(page, [[300, 400]], [[60, 405]]);
  await page.until(`${counter} === '2 / 8'`);
  await sleep(350);
  await swipe(page, [[60, 400]], [[300, 405]]);
  await page.until(`${counter} === '1 / 8'`);
  await sleep(350);
  await swipe(page, [[150, 400], [210, 400]], [[80, 400], [290, 400]]);
  await page.until("new DOMMatrix(getComputedStyle(document.querySelector('.wui-view-cell[data-place=\"0\"] .wui-view-picture')).transform).a > 2");
  await page.key('0', { code: 'Digit0', vk: 48 });
  await swipe(page, [[190, 300]], [[195, 560]]);
  await page.until("!document.querySelector('.wui-view')");
}, { width: 390, height: 800, touch: true });

check('slideshow: only when asked, moves on, waits in a hidden tab, stops', 'viewing', async (page) => {
  await page.until(viewReady);
  await page.js("document.querySelector('#v-rows ul').dataset.seconds = '1'");
  await openFirst(page);
  await sleep(1300);
  assert.equal(await page.js(counter), '1 / 8');
  await page.click('.wui-view-tools .wui-icon-play');
  await page.until(`${counter} === '2 / 8'`, 3000);
  await page.js("Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))");
  await sleep(300);
  const there = await page.js(counter);
  await sleep(1400);
  assert.equal(await page.js(counter), there, 'nothing moves while hidden');
  await page.js("delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))");
  await page.until(`${counter} !== '${there}'`, 3000);
  await page.click('.wui-view-tools .wui-icon-pause');
  assert.equal(await page.js('document.querySelector(".wui-view").getAnimations({ subtree: true }).filter((a) => a.playState === "running" && a.effect.target.matches(".wui-view-progress")).length'), 0);
});

check('selecting: button, Space, Shift, form values, actions, Escape', 'viewing', async (page) => {
  await page.until(viewReady);
  await page.js("addEventListener('wui:select', (e) => { window.sent = e.detail; })");
  assert.ok(await page.js("document.querySelector('#view-actions').hidden && !document.querySelector('#v-select input').checkVisibility()"));
  await page.click('#v-select .wui-gallery-bar button');
  await page.click('#v-select li:nth-child(2) a');
  await page.js("document.querySelector('#v-select li:nth-child(4) a').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: true }))");
  assert.deepEqual(await page.js('window.sent'), { values: ['lighthouse', 'lamp', 'bowls'], count: 3 });
  assert.ok(await page.js("!document.querySelector('.wui-view') && !document.querySelector('#view-actions').hidden"));
  assert.equal(await page.js("document.querySelector('#v-select .wui-gallery-count').textContent"), '3 selected');
  await page.js("document.querySelector('#v-select li:nth-child(1) a').focus()");
  await page.key(' ', { code: 'Space' });
  assert.equal(await page.js('window.sent.count'), 4);
  await page.js("(() => { const f = document.createElement('form'); const ul = document.querySelector('#v-select ul'); ul.closest('.wui-card-body').prepend(f); f.append(ul); })()");
  assert.deepEqual(await page.js("new FormData(document.querySelector('#v-select form')).getAll('picture')"), ['harbour', 'lighthouse', 'lamp', 'bowls']);
  await page.js("document.querySelector('#v-select li:nth-child(1) a').focus()");
  await page.key('Escape');
  assert.ok(await page.js("window.sent.count === 0 && document.querySelector('#view-actions').hidden && !('selecting' in document.querySelector('#v-select ul').dataset)"));
  await page.key('ArrowRight');
  assert.ok(await page.js("document.activeElement === document.querySelector('#v-select li:nth-child(2) a')"));
});

check('selecting by finger: a rest starts it, a tap goes on', 'viewing', async (page) => {
  await page.until(viewReady);
  const at = await page.js("(() => { const e = document.querySelector('#v-select li a'); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()");
  await sleep(200);
  await touch(page, 'touchStart', [at]);
  await sleep(650);
  await touch(page, 'touchEnd', []);
  await page.until("document.querySelector('#v-select input').checked");
  assert.ok(await page.js("!document.querySelector('.wui-view')"));
}, { width: 390, height: 800, touch: true });

check('show more: text stays text, only picture addresses, the button goes when there is no more', 'viewing', async (page) => {
  await page.until(viewReady);
  await page.click('#v-rows .wui-gallery-more button');
  await page.until("document.querySelectorAll('#v-rows li').length === 11");
  await page.click('#v-rows .wui-gallery-more button');
  await page.until("document.querySelectorAll('#v-rows li').length === 14 && !document.querySelector('#v-rows .wui-gallery-more').checkVisibility()");
  await page.js("wui.answerFor('/hostile', () => new Response(JSON.stringify({ items: [{ src: 'javascript:alert(1)' }, { src: 'blob:x' }, { src: '/assets/view-bay.svg', alt: '<img src=x onerror=alert(1)>', caption: '<b>x</b>' }] }), { headers: { 'Content-Type': 'application/json' } }))");
  await page.html('<ul data-wui="gallery" data-more="/hostile" id="bad"></ul>');
  await page.until("!!document.querySelector('#bad + .wui-gallery-more button')");
  await page.js("document.querySelector('#bad + .wui-gallery-more button').click()");
  await page.until("document.querySelectorAll('#bad li').length === 1");
  assert.deepEqual(await page.js("[document.querySelector('#bad img').alt, document.querySelectorAll('#bad b, #bad [onerror]').length]"), ['<img src=x onerror=alert(1)>', 0]);
});

check('slider: keys, buttons, dots, pulling, round and round, only the one shown can be reached', 'viewing', async (page) => {
  await page.until(viewReady);
  await page.js("addEventListener('wui:slide', (e) => { window.slide = e.detail.index; })");
  await page.js("document.querySelector('#v-slide .wui-slider-track').focus()");
  await page.key('ArrowRight');
  assert.equal(await page.js(current('#v-slide')), 1);
  assert.equal(await page.js('window.slide'), 1);
  await page.key('End');
  assert.equal(await page.js(current('#v-slide')), 4);
  await page.key('ArrowRight');
  assert.equal(await page.js(current('#v-slide')), 0);
  await page.click('#v-slide .wui-slider-previous');
  assert.equal(await page.js(current('#v-slide')), 4);
  await page.click('#v-slide .wui-slider-thumb:nth-child(3)');
  assert.equal(await page.js(current('#v-slide')), 2);
  assert.equal(await page.js("document.querySelectorAll('#v-slide .wui-slider-item:not([inert])').length"), 1);
  await sleep(600);
  const [x, y] = await page.js("(() => { const r = document.querySelector('#v-slide .wui-slider-stage').getBoundingClientRect(); return [r.x + r.width * 0.75, r.y + r.height / 3]; })()");
  await page.call('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  for (let i = 1; i <= 6; i++) await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x - i * 35, y, button: 'left', buttons: 1 });
  await page.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x - 210, y, button: 'left', clickCount: 1 });
  assert.equal(await page.js(current('#v-slide')), 3);
  assert.ok(await page.js("!document.querySelector('.wui-view')"), 'a pull is not a click');
  await page.click('#v-slide [data-front] img');
  await page.until("!!document.querySelector('.wui-view:modal')");
  assert.equal(await page.js(counter), '4 / 5');
  await page.key('ArrowRight');
  await page.until(`${counter} === '5 / 5'`);
  await page.key('Escape');
  await page.until(`!document.querySelector('.wui-view') && ${current('#v-slide')} === 4`);
});

check('slider: stops at the ends with data-once, up and down, right to left', 'viewing', async (page) => {
  await page.until(viewReady);
  assert.ok(await page.js("document.querySelector('#v-words .wui-slider-previous').disabled"));
  await page.js("document.querySelector('#v-words .wui-slider-track').focus()");
  await page.key('ArrowLeft');
  assert.equal(await page.js(current('#v-words')), 0);
  await page.js("document.querySelector('#v-vertical .wui-slider-track').focus()");
  await page.key('ArrowDown');
  assert.equal(await page.js(current('#v-vertical')), 1);
  await page.js("document.documentElement.dir = 'rtl'; document.querySelector('#v-slide .wui-slider-track').focus()");
  await page.key('ArrowLeft');
  assert.equal(await page.js(current('#v-slide')), 1);
});

check('slider by itself: only when asked, pause button, waits under the pointer, never for less movement', 'viewing', async (page) => {
  await page.until(viewReady);
  assert.ok(await page.js("!document.querySelector('#v-slide .wui-slider-play')"));
  await page.js("document.querySelector('#v-fade').scrollIntoView({ block: 'center' })");
  const running = "document.querySelector('#v-fade .wui-slider-dots').getAnimations({ subtree: true }).filter((a) => a.constructor.name === 'Animation' && a.playState === 'running').length";
  await page.until(`${running} === 1`);
  const [x, y] = await page.js("(() => { const r = document.querySelector('#v-fade .wui-slider-stage').getBoundingClientRect(); return [r.x + 40, r.y + 40]; })()");
  await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await page.until(`${running} === 0`);
  await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 });
  await page.until(`${running} === 1`);
  await page.until(`${current('#v-fade')} === 1`, 8000);
  await page.click('#v-fade .wui-slider-play');
  assert.equal(await page.js("document.querySelector('#v-fade .wui-slider-play').getAttribute('aria-label')"), 'Play');
  assert.equal(await page.js(running), 0);
  await page.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await page.html('<div data-wui="slider" data-autoplay="1" id="less"><p>a</p><p>b</p></div>');
  await page.until("!!document.querySelector('.wui-slider #less[data-wui-ready]')");
  await sleep(1300);
  assert.equal(await page.js("[...document.querySelector('#less').children].findIndex((s) => s.hasAttribute('data-front'))"), 0);
});

check('stories: a tap on the sides goes back and on, holding waits', 'viewing', async (page) => {
  await page.until(viewReady);
  const box = await page.js("(() => { const e = document.querySelector('#v-story .wui-slider-stage'); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x, r.y + r.height / 2, r.width]; })()");
  await sleep(200);
  // A tap is sent in one go: waiting between its two halves would make it a hold on a busy machine.
  const tap = async (share, hold = 0) => {
    const down = touch(page, 'touchStart', [[box[0] + box[2] * share, box[1]]]);
    if (hold) { await down; await sleep(hold); }
    await Promise.all([down, touch(page, 'touchEnd', [])]);
    await sleep(100);
  };
  await tap(0.8);
  await page.until(`${current('#v-story')} === 1`);
  await tap(0.15);
  await page.until(`${current('#v-story')} === 0`);
  await tap(0.8, 600);
  assert.equal(await page.js(current('#v-story')), 0);
}, { width: 390, height: 800, touch: true });

check('gallery and slider: taken away they leave the page as it was, and nothing taken out comes back', 'viewing', async (page) => {
  await page.until(viewReady);
  await page.html('<div id="t"><ul data-wui="gallery" data-select="p" data-more="/x"><li data-id="1"><a href="/assets/view-bay.svg"><img src="/assets/view-bay.svg" alt="Bay" width="2" height="1"></a></li></ul><div data-wui="slider" data-autoplay="3"><p>a</p><p>b</p></div></div>');
  await page.until("document.querySelectorAll('#t [data-wui-ready]').length === 2");
  await page.js("document.querySelectorAll('#t [data-wui]').forEach((e) => { e.dataset.wui = 'none'; })");
  await page.until("!document.querySelector('#t [data-wui-ready], #t .wui-gallery-bar, #t .wui-slider, #t input, #t button, #t .wui-gallery-more')");
  assert.ok(await page.js("!document.querySelector('#t ul').className && !document.querySelector('#t p[inert], #t p[role], #t p[class]:not([class=\"\"])') && document.querySelectorAll('#t p').length === 2"));
  await page.js("document.querySelector('#t > div').dataset.wui = 'slider'");
  await page.until("!!document.querySelector('#t .wui-slider-track[data-wui-ready]')");
  await page.js("document.querySelector('#t .wui-slider-track').remove()");
  await page.until("!document.querySelector('#t .wui-slider')");
  assert.ok(await page.js("!document.querySelector('#t p')"));
  await openFirst(page);
  await page.js("document.querySelector('#v-rows ul').remove()");
  await page.until("!document.querySelector('.wui-view, #v-rows .wui-gallery-more')");
});

check('pictures without the script: links and a strip that scrolls', 'viewing', async (page) => {
  assert.ok(await page.js("document.querySelector('#v-rows li a').offsetHeight > 80 && getComputedStyle(document.querySelector('#v-rows img')).opacity === '1'"));
  assert.ok(await page.js("(() => { const s = document.querySelector('#v-slide [data-wui=slider]'); return s.scrollWidth > s.clientWidth && s.children[0].offsetWidth > 200 && document.documentElement.scrollWidth <= innerWidth; })()"));
}, { script: false });

check('pictures: 320 px wide fits in all themes, the large view too', 'viewing', async (page) => {
  await page.until(viewReady);
  const wide = await page.js(`(() => { const r = []; for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dataset.wuiTheme = t; if (document.documentElement.scrollWidth > innerWidth) r.push(t + ' ' + document.documentElement.scrollWidth); } return r; })()`);
  assert.deepEqual(wide, []);
  await openFirst(page);
  const out = await page.js(`(() => { const r = []; for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dataset.wuiTheme = t; for (const b of document.querySelectorAll('.wui-view-tools > *')) { const box = b.getBoundingClientRect(); if (box.width && (box.right > innerWidth + 1 || box.left < -1)) r.push(t + ' ' + b.getAttribute('aria-label')); } } return r; })()`);
  assert.deepEqual(out, []);
}, { width: 320, height: 700, touch: true });
}

// ── pictures ──
{
// ── Pictures (put into checks/run.mjs; 'pictures' also belongs in the list of pages with no console complaints) ──
const picturesReady = "!document.querySelector('[data-wui]:not([data-wui-ready])')";
const art = '/assets/pic-';
/** Puts markup on the page, outside the board, and waits until it has started. */
async function place(page, markup) {
  await page.until(picturesReady);
  await page.html(`<div id="t">${markup}</div>`);
  await page.until("document.querySelectorAll('#t [data-wui]').length && !document.querySelector('#t [data-wui]:not([data-wui-ready])')");
  await page.js("document.querySelector('#t').scrollIntoView()");
}

check('pictures: a frame changes by itself, waits when asked, and is worked by keys', 'pictures', async (page) => {
  await place(page, `<figure data-wui="frame" data-seconds="2"><img src="${art}shop.svg" alt="One" data-date="2026-05-02"><img src="${art}rope.svg" alt="Two"></figure>`);
  const title = "document.querySelector('#t .wui-frame-title').textContent";
  assert.equal(await page.js(title), 'One');
  assert.equal(await page.js("document.querySelector('#t time').textContent"), 'May 2, 2026');
  await page.until(`${title} === 'Two'`, 4000);
  await page.js("document.querySelector('#t .wui-frame-stage').focus()");
  await page.key('ArrowRight');
  assert.equal(await page.js(title), 'One');
  await page.key(' ');
  assert.equal(await page.js("document.querySelector('#t .wui-frame-tools .wui-icon-play').getAttribute('aria-label')"), 'Play');
  await page.js('document.activeElement.blur()');
  await sleep(2500);
  assert.equal(await page.js(title), 'One');
  assert.equal(await page.js("document.querySelectorAll('#t img[aria-hidden]').length"), 1);
});

check('pictures: a list from data is only text, and only pictures that may be fetched', 'pictures', async (page) => {
  await place(page, '<figure data-wui="frame" data-seconds="0"></figure><div data-wui="memories"></div>');
  await page.js(`for (const e of document.querySelectorAll('#t [data-wui]')) e.dispatchEvent(new CustomEvent('wui:data', { detail: { pictures: [{ src: 'javascript:alert(1)', alt: 'bad' }, { src: '${art}rope.svg', alt: '<img src=x>', caption: '<b>Rope</b>' }, null, { src: 'blob:x' }] } }))`);
  assert.equal(await page.js("document.querySelectorAll('#t img').length"), 2);
  assert.equal(await page.js("document.querySelector('#t .wui-frame-title').textContent"), '<b>Rope</b>');
  assert.equal(await page.js("document.querySelectorAll('#t b').length"), 0);
});

check('pictures: with "reduce motion" a frame starts paused', 'pictures', async (page) => {
  await page.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await place(page, `<figure data-wui="frame" data-seconds="2"><img src="${art}shop.svg" alt="One"><img src="${art}rope.svg" alt="Two"></figure>`);
  await sleep(2600);
  assert.equal(await page.js("document.querySelector('#t .wui-frame-title').textContent"), 'One');
});

check('pictures: memories turn by keys and by pulling', 'pictures', async (page) => {
  await page.until(picturesReady);
  const top = "document.querySelector('#memories figure[data-top] figcaption').textContent";
  await page.js("document.querySelector('.wui-memories-pile').scrollIntoView({ block: 'center' }); document.querySelector('.wui-memories-pile').focus()");
  assert.match(await page.js(top), /regatta.*June 14, 2025/);
  await page.key('ArrowRight');
  assert.match(await page.js(top), /bench/);
  await page.key('ArrowLeft');
  assert.match(await page.js(top), /regatta/);
  await sleep(500);
  const [x, y] = await page.js("(() => { const r = document.querySelector('#memories figure[data-top]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + 40]; })()");
  await page.call('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x - 150, y, button: 'left', buttons: 1 });
  await page.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x - 150, y, button: 'left', clickCount: 1 });
  assert.match(await page.js(top), /bench/);
  assert.equal(await page.js("document.querySelectorAll('#memories figure:not([inert])').length"), 1);
});

check('pictures: cameras are live, say so when they are not, and grow when pressed', 'pictures', async (page) => {
  await place(page, '<div data-wui="camwall" data-seconds="1"><img src="/cam/door" alt="Door"><img src="/cam/yard" alt="Yard"></div>');
  const state = "[...document.querySelectorAll('#t .wui-cam')].map((c) => c.dataset.state).join()";
  await page.until(`${state} === 'live,none'`);
  const first = await page.js("document.querySelector('#t img').src");
  await page.until(`document.querySelector('#t img').src !== ${JSON.stringify(first)}`, 4000);
  assert.equal(await page.js("document.querySelectorAll('#t .wui-cam-state')[1].textContent"), 'Off');
  await page.js("document.querySelector('#t .wui-cam-picture').click()");
  assert.ok(await page.js("document.querySelector('#t .wui-cam').getBoundingClientRect().width > document.querySelector('#t .wui-camwall').clientWidth - 2"), 'the large one takes the whole row');
  await page.js("document.querySelector('#t .wui-cam-picture').focus()");
  await page.key('Escape');
  assert.equal(await page.js("document.querySelectorAll('#t [data-large]').length"), 0);
  await page.call('Network.enable');
  await page.call('Network.setBlockedURLs', { urls: ['*cam/door*'] });
  await page.until(`${state} === 'old,none'`, 5000);
  assert.match(await page.js("document.querySelector('#t .wui-cam-picture').getAttribute('aria-label')"), /No new picture since \d/);
  // Away from the screen nothing is asked for.
  await page.js('scrollTo(0, document.body.scrollHeight)');
  await sleep(1500);
  const count = "performance.getEntriesByType('resource').filter((e) => e.name.includes('/cam/door?')).length";
  const before = await page.js(count);
  await sleep(2200);
  assert.equal(await page.js(count), before);
}, { allow: /Failed to load resource/ });

check('pictures: points open their notes, under the picture when it is narrow', 'pictures', async (page) => {
  await page.until(picturesReady);
  await page.js("document.querySelector('.wui-hotspot').scrollIntoView({ block: 'center' }); document.querySelector('.wui-hotspot').focus()");
  await page.key('ArrowRight');
  assert.equal(await page.js("document.activeElement.textContent"), '2');
  await page.key('Enter');
  assert.match(await page.js(`${focus}.textContent`), /Oak stool/);
  assert.equal(await page.js("document.querySelector('.wui-hotspot[aria-expanded=true]').textContent"), '2');
  assert.ok(await page.js(`(() => { const note = ${focus}.getBoundingClientRect(); const picture = document.querySelector('.wui-hotspots-stage').getBoundingClientRect(); return note.left >= picture.left - 1 && note.right <= picture.right + 1; })()`));
  await page.key('Escape');
  assert.equal(await page.js(`${focus}.textContent`), '2');
  assert.equal(await page.js("document.querySelectorAll('#window li[data-open]').length"), 0);
  await page.js("document.querySelector('#window figure').style.setProperty('width', '18rem'); document.querySelector('.wui-hotspot').click()");
  assert.ok(await page.js("document.querySelector('#window li[data-open]').getBoundingClientRect().top >= document.querySelector('.wui-hotspots-stage').getBoundingClientRect().bottom"));
});

check('pictures: the loupe by keys', 'pictures', async (page) => {
  await page.until(picturesReady);
  await page.js("document.querySelector('#chart button.wui-pic-button').scrollIntoView({ block: 'center' }); document.querySelector('#chart button.wui-pic-button').focus()");
  await page.key('Enter');
  assert.ok(await page.js("!document.querySelector('.wui-lens').hidden"));
  const where = "document.querySelector('.wui-lens > img').style.transform";
  const before = await page.js(where);
  await page.key('ArrowRight');
  assert.notEqual(await page.js(where), before);
  await page.key('+');
  assert.equal(await page.js("document.querySelector('#chart [role=status]').textContent"), '3.5×');
  await page.key('Escape');
  assert.ok(await page.js("document.querySelector('.wui-lens').hidden"));
});

check('pictures: the loupe by finger', 'pictures', async (page) => {
  await page.until(picturesReady);
  const [x, y] = await page.js("(() => { document.querySelector('#chart img').scrollIntoView({ block: 'center' }); const r = document.querySelector('#chart img').getBoundingClientRect(); return [r.x + r.width / 3, r.y + r.height / 2]; })()");
  const tap = async () => { await page.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await page.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(200); };
  await tap();
  assert.ok(await page.js("!document.querySelector('.wui-lens').hidden"));
  await tap();
  assert.ok(await page.js("document.querySelector('.wui-lens').hidden"));
}, { width: 390, height: 800, touch: true });

check('pictures: turning by keys and by pulling', 'pictures', async (page) => {
  await page.until(picturesReady);
  const now = "+document.querySelector('.wui-spin-stage').getAttribute('aria-valuenow')";
  await page.js("document.querySelector('.wui-spin-stage').scrollIntoView({ block: 'center' }); document.querySelector('.wui-spin-stage').focus()");
  await page.key('ArrowRight');
  assert.equal(await page.js(now), 10);
  assert.match(await page.js("document.querySelector('.wui-spin img').src"), /stool-02/);
  await page.key('Home');
  await page.key('ArrowLeft');
  assert.equal(await page.js(now), 350);
  await page.key('Home');
  const [x, y, w] = await page.js("(() => { const r = document.querySelector('.wui-spin-stage').getBoundingClientRect(); return [r.x + 20, r.y + r.height / 2, r.width]; })()");
  await page.call('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x + w / 2, y, button: 'left', buttons: 1 });
  await page.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x + w / 2, y, button: 'left', clickCount: 1 });
  assert.equal(await page.js(now), 180);
  await page.js("document.querySelector('.wui-spin-bar [aria-pressed]').click()");
  await page.until(`${now} !== 180`, 2000);
});

check('pictures: a collage opens large and gives the focus back', 'pictures', async (page) => {
  await page.until(picturesReady);
  assert.equal(await page.js("document.querySelectorAll('.wui-collage > button:not([hidden])').length"), 6);
  assert.equal(await page.js("document.querySelector('.wui-collage > [data-more]').dataset.more"), '+2');
  await page.js("document.querySelector('.wui-collage > button').scrollIntoView({ block: 'center' }); document.querySelector('.wui-collage > button').focus()");
  await page.key('Enter');
  const count = "document.querySelector('.wui-viewer-count').textContent";
  assert.equal(await page.js(count), '1 / 8');
  await page.key('ArrowLeft');
  assert.equal(await page.js(count), '8 / 8');
  await page.js("document.documentElement.dir = 'rtl'");
  await page.key('ArrowLeft');
  assert.equal(await page.js(count), '1 / 8');
  await page.key('Escape');
  await page.until("!document.querySelector('.wui-viewer')");
  assert.ok(await page.js(`${focus} === document.querySelector('.wui-collage > button')`));
});

check('pictures: faces with the rest as a number, and a banner with several pictures', 'pictures', async (page) => {
  await page.until(picturesReady);
  assert.equal(await page.js("document.querySelector('.wui-faces-rest').textContent"), '+5');
  await page.js("document.querySelector('.wui-faces-button').scrollIntoView({ block: 'center' }); document.querySelector('.wui-faces-button').focus()");
  await page.key('Enter');
  assert.ok(await page.js("document.querySelector('.wui-faces-list').matches(':popover-open') && document.querySelectorAll('.wui-faces-list > li').length === 9"));
  await page.key('Escape');
  assert.ok(await page.js("!document.querySelector('.wui-faces-list').matches(':popover-open')"));
  await page.js("document.querySelectorAll('.wui-hero-dots button')[2].click()");
  assert.match(await page.js("[...document.querySelector('.wui-hero').querySelectorAll(':scope > img')].filter((i) => i.checkVisibility()).map((i) => i.src).join()"), /^[^,]*pic-dusk[^,]*$/);
});

check('pictures: what is taken away leaves nothing behind, and nothing comes back', 'pictures', async (page) => {
  await page.until(picturesReady);
  const img = (name) => `<img src="${art}${name}.svg" alt="${name}">`;
  await page.html(`<div id="t"><figure class="a">${img('shop')}${img('rope')}<figcaption>Own words</figcaption></figure><div class="b"><figure>${img('shop')}</figure><figure>${img('rope')}</figure></div><div class="c">${img('shop')}${img('rope')}</div><figure class="d">${img('window')}<ol><li data-at="10 10">One</li></ol></figure><figure class="e">${img('chart')}</figure><div class="f">${img('stool-01')}${img('stool-02')}</div><div class="g">${img('shop')}${img('rope')}</div><header class="h">${img('shop')}${img('rope')}<h2>Title</h2></header><ul class="i"><li>Anna Berg</li><li>Bo</li></ul></div>`);
  const clean = "document.querySelector('#t').innerHTML.replace(/ (class|style)=\"\"/g, '')";
  const before = await page.js(clean);
  const names = { a: 'frame', b: 'memories', c: 'camwall', d: 'hotspots', e: 'magnifier', f: 'spin', g: 'collage', h: 'hero', i: 'faces' };
  await page.js(`for (const [c, name] of Object.entries(${JSON.stringify(names)})) document.querySelector('#t .' + c).dataset.wui = name`);
  await page.until("document.querySelectorAll('#t [data-wui-ready]').length === 9");
  await page.js("document.querySelectorAll('#t [data-wui]').forEach((e) => { e.dataset.wui = 'none'; })");
  await page.until("!document.querySelector('#t [data-wui-ready]')");
  assert.equal((await page.js(clean)).replace(/ data-wui="none"/g, ''), before);
  // Somebody takes a picture out while it runs.
  await page.js("for (const [c, name] of [['a', 'frame'], ['c', 'camwall'], ['g', 'collage']]) document.querySelector('#t .' + c).dataset.wui = name");
  await page.until("document.querySelectorAll('#t [data-wui-ready]').length === 3");
  await page.js("for (const c of ['a', 'c', 'g']) document.querySelector('#t .' + c + ' img').remove()");
  await page.js("document.querySelectorAll('#t .a, #t .c, #t .g').forEach((e) => { e.dataset.wui = 'none'; })");
  await page.until("!document.querySelector('#t [data-wui-ready]')");
  assert.deepEqual(await page.js("['a', 'c', 'g'].map((c) => document.querySelectorAll('#t .' + c + ' img').length)"), [1, 1, 1]);
});

check('pictures: fit 320 px in all themes, also right to left', 'pictures', async (page) => {
  await page.until(picturesReady);
  const wide = await page.js(`(() => { const r = []; for (const dir of ['ltr', 'rtl']) for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dir = dir; document.documentElement.dataset.wuiTheme = t; if (document.documentElement.scrollWidth > innerWidth) r.push(dir + ' ' + t + ' ' + document.documentElement.scrollWidth); } return r; })()`);
  assert.deepEqual(wide, []);
}, { width: 320, height: 700, touch: true });

check('pictures: without JavaScript the pictures, the list and the names are there', 'pictures', async (page) => {
  assert.ok(await page.js("!document.querySelector('[data-wui-ready]')"));
  assert.ok(await page.js("[...document.querySelectorAll('[data-wui=frame] img, [data-wui=memories] img, [data-wui=camwall] img, [data-wui=hotspots] img')].every((i) => i.offsetHeight > 20)"));
  assert.ok(await page.js("[...document.querySelectorAll('[data-wui=hotspots] li, [data-wui=faces] li')].every((li) => li.checkVisibility())"));
  assert.ok(await page.js("document.documentElement.scrollWidth <= innerWidth"));
}, { script: false });
}

// ── albums ──
{
// The example keeps one copy for each browser, and the checks share one browser: they count from what they find.
// Add 'albums' to the list of paths in "no console or CSP complaints", and these blocks before "// Alone at the end".
const albumReady = "!!document.querySelector('.wui-album-tile') && !!document.querySelector('.wui-comments .wui-comment')";
const openFirst = async (page) => {
  await page.until(albumReady);
  await page.js("document.querySelector('.wui-album-tile').focus()");
  await page.key('Enter');
  await page.until("document.querySelectorAll('.wui-album-view[open] .wui-comment').length >= 4");
};
const type = (page, text) => page.call('Input.insertText', { text });

check('no console or CSP complaints on /albums', 'albums', async (page) => page.until(albumReady));

check('album: keyboard opens, turns pages, closes and gives the focus back', 'albums', async (page) => {
  await openFirst(page);
  await page.key('ArrowRight');
  await page.until("document.querySelector('.wui-album-counter').textContent === '2 of 6'");
  await page.key('ArrowLeft');
  await page.key('ArrowLeft');
  await page.until("document.querySelector('.wui-album-counter').textContent === '6 of 6'");
  await page.key('Escape');
  await page.until("!document.querySelector('.wui-album-view[open]') && document.activeElement.matches('.wui-album-tile')");
  await page.js("document.documentElement.dir = 'rtl'; document.querySelector('.wui-album-tile').click()");
  await page.until("!!document.querySelector('.wui-album-view[open]')");
  await page.key('ArrowLeft');
  await page.until("document.querySelector('.wui-album-counter').textContent === '2 of 6'");
});

check('album: mention by keys, send, text stays text, somebody answers live', 'albums', async (page) => {
  await openFirst(page);
  await page.js("document.querySelector('.wui-album-side textarea').focus()");
  const n = await page.js("document.querySelectorAll('.wui-album-side .wui-comment').length");
  await type(page, '<img src=x> @bo');
  await page.until("document.querySelector('.wui-album-side [role=option]')?.textContent.endsWith('Bo Kjær')");
  await page.key('Enter');
  assert.equal(await page.js("document.activeElement.value"), '<img src=x> @Bo Kjær ');
  await page.key('Enter', { modifiers: 2 });
  await page.until("[...document.querySelectorAll('.wui-album-side .wui-comment-text')].some((p) => p.textContent.trim() === '<img src=x> @Bo Kjær')");
  assert.ok(await page.js("!document.querySelector('.wui-album-side .wui-comment-text img') && document.querySelector('.wui-album-side .wui-comment:not([data-unread]) .wui-mention') !== null"));
  assert.equal(await page.js("document.querySelector('.wui-album-side textarea').value"), '');
  // The example's other person answers; the field somebody types in is left alone.
  await type(page, 'half written');
  await page.until(`document.querySelectorAll('.wui-album-side .wui-comment').length >= ${n + 2}`, 9000);
  assert.equal(await page.js("document.activeElement.value"), 'half written');
});

check('album: Escape in a reply closes the reply, not the picture', 'albums', async (page) => {
  await openFirst(page);
  await page.click('.wui-album-side [data-do=reply]');
  await page.until("document.activeElement.matches('textarea')");
  await page.key('Escape');
  await page.until("document.activeElement.matches('[data-do=reply]')");
  assert.ok(await page.js("!!document.querySelector('.wui-album-view[open]') && !document.querySelector('.wui-comment-slot form')"));
});

check('comments: reply one level, edit and delete only your own, reactions', 'albums', async (page) => {
  await page.until(albumReady);
  const box = '.wui-comments';
  const all = `[...document.querySelectorAll('${box} .wui-comment')]`;
  assert.ok(await page.js(`${all}.every((c) => Boolean(c.querySelector('[data-do=edit]')) === (c.querySelector('strong')?.textContent === 'Anna Berg'))`), 'only your own can be changed');
  // A reply to a reply stands under the same comment.
  await page.click(`${box} .wui-replies [data-do=reply]`);
  await page.until("document.activeElement.value === '@Bo Kjær '");
  await type(page, 'agreed');
  await page.key('Enter', { modifiers: 2 });
  await page.until(`document.querySelectorAll('${box} .wui-replies .wui-comment').length >= 2`);
  assert.equal(await page.js(`document.querySelectorAll('${box} .wui-replies .wui-replies .wui-comment').length`), 0);
  await page.click(`${box} [data-do=edit]`);
  await page.until("document.activeElement.matches('textarea')");
  await page.key('Escape');
  await page.until("document.activeElement.matches('[data-do=edit]')");
  await page.key('Enter');
  await page.js("document.activeElement.value = 'Changed'");
  await page.key('Enter', { modifiers: 2 });
  await page.until(`${all}.some((c) => c.textContent.includes('Changed') && c.textContent.includes('edited'))`);
  // Delete asks first.
  const before = await page.js(`${all}.length`);
  const del = `${box} li[data-comment="10"] [data-do=delete]`;
  await page.click(del);
  await page.until(`document.querySelector('${del}').textContent === 'Press again to confirm'`);
  assert.equal(await page.js(`${all}.length`), before);
  await sleep(600);
  await page.click(del);
  await page.until(`!document.querySelector('${box} li[data-comment="10"]')`);
  // Reactions, by keys.
  await page.js(`document.querySelector('${box} [data-do=add]').focus()`);
  await page.key('Enter');
  await page.until("document.activeElement.matches('.wui-reaction-picker button')");
  await page.key('ArrowRight');
  await page.key('Enter');
  const chip = `${box} li[data-comment="8"] > .wui-comment [data-react=love]`;
  await page.until(`document.querySelector('${chip}')?.getAttribute('aria-pressed') === 'true' && document.activeElement.matches('[data-react=love]')`);
  await page.key('Enter');
  await page.until(`!document.querySelector('${chip}')`);
});

check('comments: the server refuses what is not yours, and unread marks are remembered', 'albums', async (page) => {
  await openFirst(page);
  const status = await page.js("WebLogic.http.request('/talk/p1/1', { method: 'POST', json: { text: 'mine now' } }).then(() => 200, (e) => e.status)");
  assert.equal(status, 403);
  page.complaints.length = 0; // the browser notes the refused request
  await page.until("!document.querySelector('.wui-album-tile').hasAttribute('data-unread')", 9000);
  // The page takes the mark away at once and tells the server a moment later: wait until the server knows.
  await page.until("fetch('/talk/p1', { headers: { Accept: 'application/json' } }).then((r) => r.json()).then((talk) => !talk.comments.some((c) => c.unread && !c.mine))");
  await page.js('location.reload()');
  await sleep(300);
  await page.until(albumReady);
  assert.ok(await page.js("!document.querySelector('.wui-album-tile').hasAttribute('data-unread')"));
});

check('album: a spot chosen with the keys, and its pin', 'albums', async (page) => {
  await openFirst(page);
  const pins = await page.js("document.querySelectorAll('button.wui-album-pin').length");
  await page.click('.wui-talk-pin');
  await page.until("document.activeElement.matches('.wui-album-frame[data-picking]')");
  await page.key('ArrowRight', { modifiers: 8 });
  await page.key('Enter');
  await page.until("document.activeElement.matches('textarea') && !!document.querySelector('.wui-album-draft')");
  await type(page, 'Here');
  await page.key('Enter', { modifiers: 2 });
  await page.until(`document.querySelectorAll('button.wui-album-pin').length === ${pins + 1}`);
  assert.equal(await page.js("[...document.querySelectorAll('button.wui-album-pin')].at(-1).style.getPropertyValue('--x')"), '60%');
  await page.click('button.wui-album-pin');
  await page.until("document.activeElement.closest('[data-comment]')?.dataset.comment === '1'");
});

check('album: news while closed counts up; removed album leaves no trace', 'albums', async (page) => {
  await page.until(albumReady);
  await page.click('[data-knock=p2]');
  await page.until("/[1-9] new/.test(document.querySelectorAll('.wui-album-tile')[1].getAttribute('aria-label'))");
  await page.js("window.kept = document.querySelector('.wui-album'); window.n = wui.running(); kept.querySelector('.wui-album-tile').click()");
  await page.until("!!document.querySelector('.wui-album-view[open] .wui-comment')");
  await page.js('kept.remove()');
  await page.until('wui.running() < n');
  assert.equal(await page.js('kept.textContent.trim()'), 'The album needs JavaScript.');
  assert.equal(await page.js("kept.querySelectorAll('dialog, [class*=wui-album]').length"), 0);
  assert.ok(await page.js("!document.querySelector(':modal')"));
});

check('album: a touch across the picture turns the page', 'albums', async (page) => {
  await openFirst(page);
  const [x, y] = await page.js("(() => { const r = document.querySelector('.wui-album-stage').getBoundingClientRect(); return [r.x + r.width * 0.7, r.y + r.height / 2]; })()");
  const touch = (type_, px) => page.call('Input.dispatchTouchEvent', { type: type_, touchPoints: type_ === 'touchEnd' ? [] : [{ x: px, y }] });
  await touch('touchStart', x);
  await touch('touchMove', x - 60);
  await touch('touchMove', x - 120);
  await touch('touchEnd', x - 120);
  await page.until("document.querySelector('.wui-album-counter').textContent === '2 of 6'");
}, { width: 390, height: 800, touch: true });

check('comments: not signed in, unsafe addresses, Danish', 'albums', async (page) => {
  await page.until(albumReady);
  await page.js(`document.documentElement.lang = 'da';
    wui.answerFor('/x/talk', () => new Response(JSON.stringify({ comments: [{ id: 1, by: { name: '<b>Ole</b>', picture: 'javascript:alert(1)' }, text: 'hej', reactions: [{ key: 'like', count: 1 }, { key: 'constructor', count: 2 }] }] }), { headers: { 'Content-Type': 'application/json' } }));
    wui.answerFor('/x/album', () => new Response(JSON.stringify({ pictures: [{ id: 1, src: 'javascript:alert(1)' }] }), { headers: { 'Content-Type': 'application/json' } }))`);
  await page.html('<div id="x"><div data-wui="comments" data-src="/x/talk">Uden</div><div data-wui="album" data-src="/x/album">Uden</div></div>');
  await page.until("!!document.querySelector('#x .wui-comment') && document.querySelector('#x .wui-album').textContent.includes('Ingen billeder endnu')");
  assert.ok(await page.js("!document.querySelector('#x b, #x .wui-comments img, #x .wui-comments textarea, #x [data-do]')"));
  assert.ok(await page.js("document.querySelector('#x').textContent.includes('Log ind for at kommentere.') && document.querySelectorAll('#x .wui-reaction').length === 1"));
});

check('albums: 320 px wide, the page and an open picture, in all themes', 'albums', async (page) => {
  await page.until(albumReady);
  const look = `(() => { const r = []; for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dataset.wuiTheme = t; if (document.documentElement.scrollWidth > innerWidth) r.push(t); const d = document.querySelector('.wui-album-view[open]'); if (d) for (const e of d.querySelectorAll('.wui-album-main, .wui-album-head')) if (e.scrollWidth > e.clientWidth) r.push(t + ' ' + e.className + ' ' + e.scrollWidth); } return r; })()`;
  assert.deepEqual(await page.js(look), []);
  await page.js("document.querySelector('.wui-album-tile').click()");
  await page.until("document.querySelectorAll('.wui-album-view[open] .wui-comment').length >= 4");
  assert.deepEqual(await page.js(look), []);
}, { width: 320, height: 640, touch: true });
}

// ── folders ──
{
// Checks of data-wui="explorer" (the gallery's /folders). Paste into checks/run.mjs before "Alone at the end".
// They change files, but only ones they make themselves in "New deliveries".
const box = '#files';
const item = (name) => `document.querySelector('#files .wui-explorer-item[data-name="${name}"]')`;
const names = "[...document.querySelectorAll('#files .wui-explorer-item')].map((e) => e.dataset.name)";
const picked = "[...document.querySelectorAll('#files .wui-explorer-item[aria-selected=true]')].map((e) => e.dataset.name)";
const filesReady = "!!document.querySelector('#files[data-wui-ready] .wui-explorer-item')";
const press = (page, key, vk, modifiers = 0) => page.key(key, { vk, modifiers, code: key });
const centre = (page, expression) => page.js(`(() => { const e = ${expression}; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
const mouseOn = async (page, expression, { times = 1, modifiers = 0, button = 'left' } = {}) => {
  const [x, y] = await centre(page, expression);
  for (let n = 1; n <= times; n++) for (const type of ['mousePressed', 'mouseReleased']) await page.call('Input.dispatchMouseEvent', { type, x, y, button, clickCount: n, modifiers });
};
const openFolder = async (page, name) => {
  await mouseOn(page, item(name), { times: 2 });
  await page.until(`document.querySelector('#files [aria-current=page]')?.textContent === '${name}'`);
};
/** A folder of the check's own, open and empty. */
const ownFolder = async (page, name) => {
  await page.until(filesReady);
  await page.js(`(async () => { const t = await WebLogic.http.csrfToken(); await fetch('/folders/files/folder', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': t }, body: JSON.stringify({ path: '/New deliveries', name: '${name}' }) }); location.hash = 'files=/New%20deliveries/${name}'; })()`);
  await page.until(`document.querySelector('#files [aria-current=page]')?.textContent === '${name}'`);
};
const give = (page, ...files) => page.js(`(() => { const input = document.querySelector('#files input[type=file]'); const holder = new DataTransfer(); for (const [name, text] of ${JSON.stringify(files)}) holder.items.add(new File([text], name)); input.files = holder.files; input.dispatchEvent(new Event('change', { bubbles: true })); })()`);

check('folders: the list is drawn, the tree loads as it opens, and removing cleans up', 'folders', async (page) => {
  await page.until(filesReady);
  assert.ok(await page.js("!document.querySelector('#files > a').checkVisibility()"), 'the plain link makes way');
  assert.deepEqual((await page.js(names)).slice(0, 3), ['Documents', 'Marketing', 'New deliveries']);
  await page.js("document.querySelector('#files [data-path=\"/Documents\"] .wui-dirs-toggle').click()");
  await page.until("!!document.querySelector('#files [data-path=\"/Documents/Invoices\"]')");
  assert.equal(await page.js("document.querySelector('#files [data-path=\"/Documents\"]').getAttribute('aria-expanded')"), 'true');
  assert.equal(await page.js("document.querySelectorAll('#posters [role=option]').length"), 3);
  assert.equal(await page.js("document.querySelector('#posters .wui-explorer-make button:not([hidden])')"), null, 'without "can" nothing changes');
  await page.js("window.kept = document.querySelector('#files'); kept.removeAttribute('data-wui')");
  await page.until("!('wuiReady' in kept.dataset)");
  assert.equal(await page.js("kept.children.length + ' ' + kept.querySelector('a').textContent + ' ' + kept.classList.contains('wui-explorer')"), '1 The list of files false');
});

check('folders: keyboard opens, goes back, selects, and Escape lets go', 'folders', async (page) => {
  await page.until(filesReady);
  await page.js(`${item('Documents')}.focus()`);
  await press(page, 'End', 35);
  assert.equal((await page.js(picked)).length, 1);
  await press(page, 'Home', 36);
  await press(page, 'ArrowRight', 39, 8);
  assert.deepEqual(await page.js(picked), ['Documents', 'Marketing']);
  await press(page, 'ArrowRight', 39, 2);
  assert.equal((await page.js(picked)).length, 2, 'ctrl moves without picking');
  await press(page, ' ', 32);
  assert.equal((await page.js(picked)).length, 3);
  await press(page, 'Escape', 27);
  assert.deepEqual(await page.js(picked), []);
  await press(page, 'a', 65, 2);
  assert.equal((await page.js(picked)).length, (await page.js(names)).length);
  await press(page, 'Home', 36);
  await press(page, 'Enter', 13);
  await page.until(`document.querySelector('#files [aria-current=page]')?.textContent === 'Documents' && ${focus}.matches('.wui-explorer-item')`);
  await press(page, 'Backspace', 8);
  await page.until(`${focus}.dataset.name === 'Documents' && !!${item('Marketing')}`);
  await press(page, 'F10', 121, 8);
  await page.until(`${focus}.getAttribute('role') === 'menuitem'`);
  await press(page, 'Escape', 27);
  await page.until(`${focus}.dataset.name === 'Documents'`);
});

check('folders: the folder is in the address, and Back goes back', 'folders#files=/Pictures/Products', async (page) => {
  await page.until(`${item('Oak table.svg')} !== null`);
  // The tree has its own answer to wait for: on a slow machine it comes after the list.
  await page.until("document.querySelector('#files [role=treeitem][aria-selected=true]')?.dataset.path === '/Pictures/Products'");
  await page.click('#files .wui-explorer-crumbs li:first-child button');
  await page.until(`${item('Documents')} !== null && location.hash === ''`);
  await page.js('history.back()');
  await page.until(`location.hash === '#files=/Pictures/Products' && ${item('Oak table.svg')} !== null`);
});

check('folders: search, sorting, list view and the preview', 'folders#files=/Documents', async (page) => {
  await page.until(`${item('Price list.csv')} !== null`);
  await page.js("(() => { const s = document.querySelector('#files input[type=search]'); s.value = 'PRICE'; s.dispatchEvent(new Event('input', { bubbles: true })); })()");
  assert.deepEqual(await page.js(names), ['Price list.csv']);
  await page.js("(() => { const s = document.querySelector('#files input[type=search]'); s.value = ''; s.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await page.js("document.querySelector('#files [aria-label=List]').click()");
  await page.click('#files .wui-explorer-col-size');
  assert.deepEqual(await page.js(names), ['Invoices', 'Suppliers', 'Opening hours.txt', 'Price list.csv'], 'folders stay first, biggest first');
  await mouseOn(page, item('Price list.csv'));
  await page.until("document.querySelector('#files .wui-explorer-pane pre')?.textContent.startsWith('Item;Price')");
  await mouseOn(page, item('Price list.csv'), { times: 2 });
  await page.until("document.querySelector('#files .wui-explorer-viewer').open");
  await press(page, 'ArrowLeft', 37);
  await page.until("document.querySelector('#files .wui-explorer-viewer h2').textContent === 'Opening hours.txt'");
  await press(page, 'Escape', 27);
  await page.until(`!document.querySelector('#files .wui-explorer-viewer').open && ${focus}.dataset.name === 'Opening hours.txt'`);
  await page.js('localStorage.clear()');
});

check('folders: upload, new folder, rename, cut and paste, undo and delete', 'folders', async (page) => {
  await ownFolder(page, 'check one');
  await give(page, ['notes.txt', 'hello'], ['bad.svg', '<svg/>']);
  await page.until(`${item('notes.txt')} !== null && document.querySelector('#files .wui-explorer-uploads .wui-danger') !== null`);
  await page.click('#files .wui-explorer-make button');
  await page.until(`${focus}.matches('#files .wui-explorer-ask input')`);
  for (const letter of 'box') await page.key(letter);
  await press(page, 'Enter', 13);
  await page.until(`${item('box')} !== null && ${focus}.dataset.name === 'box'`);
  await mouseOn(page, item('notes.txt'));
  await press(page, 'F2', 113);
  await page.until(`${focus}.matches('#files .wui-explorer-ask input')`);
  for (const letter of 'memo') await page.key(letter); // the name without its ending is selected
  await press(page, 'Enter', 13);
  await page.until(`${item('memo.txt')} !== null`);
  await press(page, 'x', 88, 2);
  await page.js(`${item('box')}.focus()`);
  await mouseOn(page, item('box'), { times: 2 });
  await page.until("document.querySelector('#files [aria-current=page]')?.textContent === 'box'");
  await page.js("document.querySelector('#files [role=listbox]').focus()");
  await press(page, 'v', 86, 2);
  await page.until(`${item('memo.txt')} !== null`);
  await page.js("[...document.querySelectorAll('.wui-toast button')].find((b) => b.textContent === 'Undo').click()");
  await page.until(`${item('memo.txt')} === null`);
  await page.click('#files .wui-explorer-crumbs li:nth-last-child(2) button');
  await page.until(`${item('memo.txt')} !== null`);
  await mouseOn(page, item('memo.txt'));
  await press(page, 'Delete', 46);
  await page.until("document.querySelector('#files .wui-explorer-ask').open");
  await page.click('#files .wui-explorer-ask [type=submit]');
  await page.until(`${item('memo.txt')} === null`);
});

check('folders: pulled with the mouse onto a folder, and moved with "Move to"', 'folders', async (page) => {
  await ownFolder(page, 'check two');
  await give(page, ['a.txt', 'a'], ['b.txt', 'b']);
  await page.until(`${item('b.txt')} !== null`);
  await page.js("(async () => { const t = await WebLogic.http.csrfToken(); await fetch('/folders/files/folder', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': t }, body: JSON.stringify({ path: '/New deliveries/check two', name: 'in' }) }); document.querySelector('#files').dispatchEvent(new Event('wui:refresh')); })()");
  await page.until(`${item('in')} !== null`);
  const from = await centre(page, item('a.txt'));
  const to = await centre(page, item('in'));
  const mouse = (type, [x, y], more) => page.call('Input.dispatchMouseEvent', { type, x, y, button: 'left', ...more });
  await mouse('mousePressed', from, { clickCount: 1 });
  for (let i = 1; i <= 5; i++) await mouse('mouseMoved', [from[0] + ((to[0] - from[0]) * i) / 5, from[1] + ((to[1] - from[1]) * i) / 5], { buttons: 1 });
  assert.ok(await page.js(`!!document.querySelector('#files .wui-explorer-ghost') && 'over' in ${item('in')}.dataset`));
  await mouse('mouseReleased', to, { clickCount: 1 });
  await page.until(`${item('a.txt')} === null && !document.querySelector('.wui-explorer-ghost')`);
  await mouseOn(page, item('b.txt'));
  await page.js("[...document.querySelectorAll('#files .wui-explorer-acts button')].find((b) => b.textContent === 'Move to…').click()");
  await page.until("!!document.querySelector('#files .wui-explorer-ask [data-path=\"/New deliveries/check two/in\"]')");
  await page.js("document.querySelector('#files .wui-explorer-ask [data-path=\"/New deliveries/check two/in\"] > .wui-dirs-row .wui-dirs-name').click()");
  await page.click('#files .wui-explorer-ask [type=submit]');
  await page.until(`${item('b.txt')} === null`);
});

check('folders: what the server sends is only text, and odd addresses are not used', 'folders', async (page) => {
  await page.until(filesReady);
  await page.js(`wui.answerFor('/evil', () => Response.json({ path: '/', folders: [{ name: '../up' }, { name: 'a/b' }], files: [{ name: '<img src=x onerror=alert(1)>.txt', url: 'javascript:alert(1)', thumb: 'https://example.com/x.png', size: 3 }] }))`);
  await page.html('<div data-wui="explorer" data-src="/evil" id="evil"></div>');
  await page.until("!!document.querySelector('#evil [role=option]')");
  assert.equal(await page.js("document.querySelectorAll('#evil [role=option]').length"), 1);
  assert.equal(await page.js("document.querySelectorAll('#evil img').length"), 0);
  await page.js("document.querySelector('#evil [role=option]').click()");
  await page.until("document.querySelector('#evil .wui-explorer-viewer').open");
  assert.equal(await page.js("document.querySelectorAll('#evil a[href], #evil img, #evil pre').length"), 0);
});

check('folders: the gallery refuses what a real site has to refuse', 'folders', async (page) => {
  await page.until(filesReady);
  const answers = await page.js(`(async () => {
    const t = await WebLogic.http.csrfToken();
    const post = (url, body) => fetch(url, { method: 'POST', headers: { 'X-CSRF-Token': t, ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }) }, body: body instanceof FormData ? body : JSON.stringify(body) }).then((r) => r.status);
    const form = (name, text) => { const f = new FormData(); f.append('file', new File([text], name)); return f; };
    return [
      (await fetch('/folders/files?path=/../..')).status,
      (await fetch('/folders/raw?path=../appsettings.json')).status,
      await post('/folders/files/folder', { path: '/', name: '..' }),
      await post('/folders/files/rename', { path: '/', name: 'Read me.txt', to: 'x.html' }),
      await post('/folders/files/move', { path: '/', names: ['Pictures'], to: '/Pictures/Products' }),
      await post('/folders/files/upload?path=/', form('x.svg', '<svg/>')),
      await post('/folders/files/upload?path=/', form('x.png', 'not a picture')),
      (await fetch('/folders/files/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status
    ];
  })()`);
  assert.deepEqual(answers, [404, 404, 400, 400, 400, 400, 400, 403]);
}, { allow: /status of (400|403|404)/ });

check('folders: a finger holds to select, taps add, and the tree is a drawer', 'folders', async (page) => {
  await page.until(filesReady);
  const touch = (type, at) => page.call('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1], id: 1 }] : [] });
  const tap = async (expression, hold = 30) => { const at = await centre(page, expression); await touch('touchStart', at); await sleep(hold); await touch('touchEnd'); await sleep(120); };
  await tap(item('Documents'), 650);
  assert.deepEqual(await page.js(picked), ['Documents']);
  await tap(item('Marketing'));
  assert.deepEqual(await page.js(picked), ['Documents', 'Marketing']);
  await page.js("document.querySelector('#files .wui-explorer-selection .wui-tool').click()");
  await tap(item('Documents'));
  await page.until("document.querySelector('#files [aria-current=page]')?.textContent === 'Documents'");
  assert.ok(await page.js("!document.querySelector('#files [role=tree]').checkVisibility({ visibilityProperty: true })"));
  await page.click('#files .wui-explorer-drawer');
  await page.until("document.querySelector('#files [role=tree]').checkVisibility({ visibilityProperty: true })");
  await press(page, 'Escape', 27);
  await page.until("!('drawer' in document.querySelector('#files').dataset)");
}, { width: 360, height: 780, touch: true });

check('folders: fits 320 px in all themes, right to left as well', 'folders#files=/Documents', async (page) => {
  await page.until(`${item('Price list.csv')} !== null`);
  await mouseOn(page, item('Price list.csv'));
  const wide = await page.js(`(async () => { const r = []; for (const dir of ['ltr', 'rtl']) for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dir = dir; document.documentElement.dataset.wuiTheme = t; const box = document.querySelector('#files').getBoundingClientRect(); if (document.documentElement.scrollWidth > innerWidth) r.push(t + dir + ' page'); for (const e of document.querySelectorAll('#files button, #files select, #files input:not([type=file])')) { const b = e.getBoundingClientRect(); if (b.width && e.checkVisibility({ visibilityProperty: true }) && !e.closest('.wui-explorer-path, .wui-explorer-side') && (b.right > box.right + 1 || b.left < box.left - 1)) r.push(t + dir + ' ' + e.className + ' ' + e.textContent); } } return r; })()`);
  assert.deepEqual(wide, []);
}, { width: 320, height: 700, touch: true });
}

// ── media ──
{
// The media page: data-wui="player" and data-wui="recorder". Paste before "// Alone at the end" in checks/run.mjs,
// and add 'media' to the list of pages at the top ("no console or CSP complaints").
const playerReady = "!document.querySelector('[data-wui]:not([data-wui-ready])') && document.querySelector('#m-video').duration === 18";
// A microphone for a test: a quiet tone, made by the browser itself. Nothing is recorded from the machine.
const fakeMic = `(() => { window.tracks = []; navigator.mediaDevices.getUserMedia = async () => {
  const context = new AudioContext(); const tone = context.createOscillator(); const out = context.createMediaStreamDestination();
  tone.connect(out); tone.start(); await context.resume(); window.tracks.push(...out.stream.getTracks()); return out.stream; }; })()`;
const recorder = (id) => `document.querySelector('#${id}').closest('.wui-recorder')`;
const shownButtons = (id) => `[...${recorder(id)}.querySelectorAll('.wui-recorder-tools > :not([hidden])')].map((b) => b.textContent).join('|')`;
// A real press: sound may only be made after somebody has done something.
const press = async (page, id, text) => {
  await page.js(`(() => { document.querySelector('#t-press')?.removeAttribute('id'); [...${recorder(id)}.querySelectorAll('button')].find((b) => b.textContent === '${text}').id = 't-press'; })()`);
  await page.click('#t-press');
};

check('player: keys, chapters, subtitles, speed and names', 'media', async (page) => {
  await page.until(playerReady);
  const v = "document.querySelector('#m-video')";
  await page.until(`${v}.parentElement.closest('.wui-media').querySelectorAll('.wui-media-marks > i').length === 2`);
  assert.equal(await page.js(`${v}.hasAttribute('controls')`), false);
  await page.js(`${v}.closest('.wui-media').focus()`);
  await page.key('ArrowRight', { vk: 39 });
  await page.until(`${v}.currentTime === 5`);
  await page.key('7', { vk: 55 });
  await page.until(`Math.abs(${v}.currentTime - 12.6) < 0.01`);
  await page.until(`document.querySelector('.wui-media-pick select[aria-label=Chapters]').value === '2'`);
  await page.key('>', { code: 'Period', vk: 190 });
  await page.until(`${v}.playbackRate === 1.25`);
  await page.key('k', { vk: 75 });
  await page.until(`!${v}.paused`);
  await page.key(' ', { code: 'Space' });
  await page.until(`${v}.paused`);
  await page.js(`${v}.currentTime = 2`);
  await page.until(`document.querySelector('.wui-media-video .wui-media-cue').textContent.startsWith('A harbour')`);
  await page.key('c', { vk: 67 });
  await page.until(`document.querySelector('.wui-media-video .wui-media-cue').hidden`);
  await page.js(`(() => { const s = document.querySelector('.wui-media-pick select[aria-label=Subtitles]'); s.value = '1'; s.dispatchEvent(new Event('change')); })()`);
  await page.until(`document.querySelector('.wui-media-video .wui-media-cue').textContent.startsWith('En havn')`);
  const unnamed = await page.js("[...document.querySelectorAll('.wui-media :is(button, input, select)')].filter((e) => !e.getAttribute('aria-label')).length");
  assert.equal(unnamed, 0);
  await page.js(`${v}.closest('.wui-media').focus()`);
  await page.js(`${v}.currentTime = 2`);
  for (const [key, vk, at] of [['l', 76, 12], ['j', 74, 2], ['End', 35, null], ['Home', 36, 0]]) {
    await page.key(key, { vk });
    await page.until(at === null ? `${v}.currentTime > ${v}.duration - 0.2` : `Math.abs(${v}.currentTime - ${at}) < 0.3`);
  }
  const muted = await page.js(`${v}.muted`);
  await page.key('m', { vk: 77 });
  await page.until(`${v}.muted === ${!muted}`);
});

check('player: waveform, playlist, one at a time, and it goes away clean', 'media', async (page) => {
  await page.until(playerReady);
  const a = "document.querySelector('#m-audio')";
  await page.until("!document.querySelector('.wui-media-audio .wui-media-flat')");
  assert.ok(await page.js(`${a}.src.endsWith('/media/tune/1.wav')`));
  await page.click('#m-tunes li:nth-child(2) a');
  await page.until(`${a}.src.endsWith('/media/tune/2.wav') && !${a}.paused`);
  assert.equal(await page.js("document.querySelector('#m-tunes a[aria-current]').textContent"), 'Night ferry');
  assert.equal(await page.js('location.pathname'), '/media');
  await page.click('.wui-media-video .wui-media-play');
  await page.until(`${a}.paused`);
  await page.js(`window.kept = ${a}; window.box = kept.closest('.wui-media'); delete kept.dataset.wui; kept.setAttribute('data-wui', 'none')`);
  await page.until("!('wuiReady' in kept.dataset)");
  assert.equal(await page.js("kept.outerHTML.includes('controls') && !box.isConnected && !document.querySelector('#m-tunes a[aria-current]')"), true);
  assert.equal(await page.js("kept.hasAttribute('src')"), false);
});

check('player: a file that cannot be played says so; text stays text', 'media', async (page) => {
  await page.until(playerReady);
  await page.html('<div id="bad"><audio data-wui="player" src="/media/tune/99.wav" controls aria-label="&lt;img src=x&gt;"></audio></div>');
  await page.until("document.querySelector('#bad .wui-media-note:not([hidden])')?.textContent.startsWith('It cannot be played here.')");
  assert.equal(await page.js("document.querySelectorAll('#bad img').length"), 0);
}, { allow: /404|Failed to load/ });

check('recorder: record, pause, listen back and send; the microphone is let go', 'media', async (page) => {
  await page.until(playerReady);
  await page.js(fakeMic);
  await page.js("addEventListener('wui:sent', (e) => { window.sent = e.detail.file.name; })");
  await press(page, 'm-recorder', 'Record');
  await page.until(`${recorder('m-recorder')}.dataset.state === 'recording'`);
  await page.until(`Number(${recorder('m-recorder')}.querySelector('.wui-recorder-level').style.getPropertyValue('--wui-level')) > 0.3`);
  await sleep(700);
  await press(page, 'm-recorder', 'Pause');
  assert.equal(await page.js(`${recorder('m-recorder')}.dataset.state`), 'paused');
  await press(page, 'm-recorder', 'Go on');
  await sleep(400);
  await press(page, 'm-recorder', 'Stop');
  await page.until(`${shownButtons('m-recorder')} === 'Listen|Send|Record again|Remove'`);
  assert.equal(await page.js("tracks.every((t) => t.readyState === 'ended')"), true);
  assert.equal(await page.js("document.querySelector('#m-recorder').files[0].name"), 'recording.webm');
  await press(page, 'm-recorder', 'Listen');
  await page.until(`Number(${recorder('m-recorder')}.querySelector('.wui-media-line').style.getPropertyValue('--wui-at')) > 0.2`);
  await press(page, 'm-recorder', 'Send');
  await page.until("window.sent === 'recording.webm'");
  await page.until(`${recorder('m-recorder')}.dataset.state === 'idle'`);
});

check('recorder: in a form the field holds it; reset and removal clean up', 'media', async (page) => {
  await page.until(playerReady);
  await page.js(fakeMic);
  await press(page, 'm-field', 'Record');
  await page.until(`${recorder('m-field')}.dataset.state === 'recording'`);
  await sleep(500);
  await press(page, 'm-field', 'Stop');
  await page.until(`${recorder('m-field')}.dataset.state === 'ready'`);
  assert.ok(await page.js("new FormData(document.querySelector('#m-form')).get('note').size > 500"));
  await page.js("document.querySelector('#m-form').reset()");
  await page.until(`${recorder('m-field')}.dataset.state === 'idle'`);
  assert.equal(await page.js("document.querySelector('#m-field').files.length"), 0);
  await press(page, 'm-field', 'Record');
  await page.until(`${recorder('m-field')}.dataset.state === 'recording'`);
  await page.js("window.kept = document.querySelector('#m-field'); kept.closest('.wui-recorder').remove()");
  await page.until("tracks.every((t) => t.readyState === 'ended')");
});

check('recorder: refused, missing and switched off are said in plain words', 'media', async (page) => {
  await page.until(playerReady);
  await page.js("navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('', 'NotAllowedError'); }");
  await press(page, 'm-recorder', 'Record');
  await page.until(`${recorder('m-recorder')}.querySelector('.wui-recorder-note').textContent.startsWith('The microphone was not allowed')`);
  await page.js("navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('', 'NotFoundError'); }");
  await press(page, 'm-recorder', 'Record');
  await page.until(`${recorder('m-recorder')}.querySelector('.wui-recorder-note').textContent === 'No microphone was found.'`);
  await page.js("window.MediaRecorder = undefined");
  await page.html('<div id="no"><input type="file" data-wui="recorder" aria-label="X"></div>');
  await page.until("document.querySelector('#no .wui-recorder-note')?.textContent === 'This browser cannot record sound here.'");
  assert.equal(await page.js("[...document.querySelectorAll('#no button')].find((b) => b.textContent === 'Record').disabled"), true);
});

check('recorder: the microphone is off where the site keeps it off', 'sheet', async (page) => {
  await page.html('<div id="off"><input type="file" data-wui="recorder" aria-label="X"></div>');
  await page.until("document.querySelector('#off .wui-recorder-note')?.textContent === 'This page is not allowed to use the microphone.'");
});

check('media: without JavaScript the browser\'s own player and file field', 'media', async (page) => {
  assert.ok(await page.js("document.querySelector('#m-video').controls && document.querySelector('#m-recorder').offsetHeight > 20 && !document.querySelector('.wui-media, .wui-recorder')"));
}, { script: false });

check('media: fits 320 px in all themes, also right to left', 'media', async (page) => {
  await page.until(playerReady);
  const wide = await page.js(`(() => { const r = []; for (const dir of ['ltr', 'rtl']) for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dir = dir; document.documentElement.dataset.wuiTheme = t; if (document.documentElement.scrollWidth > innerWidth) r.push(dir + ' ' + t + ' page'); for (const e of document.querySelectorAll('.wui-media :is(button, input, select, .wui-media-pick), .wui-recorder button')) { const box = e.closest('.wui-media, .wui-recorder').getBoundingClientRect(), at = e.getBoundingClientRect(); if (e.checkVisibility() && (at.right > box.right + 1 || at.left < box.left - 1)) r.push(dir + ' ' + t + ' ' + (e.className || e.tagName)); } } return r; })()`);
  assert.deepEqual(wide, []);
}, { width: 320, height: 700, touch: true });
}

// ── documents ──
{
// data-wui="pdf", "markdown" and "signature": paste into checks/run.mjs before "// Alone at the end".
// They use /documents (gallery/DocumentPages.cs and templates/documents.html).
const ready = "!document.querySelector('[data-wui]:not([data-wui-ready])') && !!document.querySelector('.wui-md-body h3')";

check('no console or CSP complaints on /documents', 'documents', async (page) => {
  await page.until(ready);
});

check('pdf: the viewer only where the headers allow it, and words where not; removed cleanly', 'documents', async (page) => {
  await page.until("document.querySelectorAll('.wui-pdf[data-view]').length === 2");
  const [viewer, first, second] = await page.js("[navigator.pdfViewerEnabled, ...[...document.querySelectorAll('.wui-pdf')].map((e) => e.dataset.view)]");
  assert.equal(first, viewer ? 'here' : 'browser');
  assert.equal(second, viewer ? 'headers' : 'browser');
  assert.equal(await page.js("document.querySelectorAll('.wui-pdf iframe').length"), viewer ? 1 : 0);
  assert.ok(await page.js("[...document.querySelectorAll('.wui-pdf')][1].querySelector('.wui-pdf-why').textContent.length > 10"));
  assert.equal(await page.js("document.querySelector('.wui-pdf a[download]').getAttribute('download')"), 'price-list.pdf');
  // A script's link, another site and a missing file are never framed.
  await page.js(`(() => { for (const [id, href] of [['bad', 'javascript:alert(1)'], ['far', 'https://example.com/a.pdf'], ['gone', '/documents/none.pdf']]) document.querySelector('main').append(Object.assign(document.createElement('a'), { id, href, textContent: id })); for (const id of ['bad', 'far', 'gone']) document.getElementById(id).dataset.wui = 'pdf'; })()`);
  await page.until("document.querySelector('#gone').closest('.wui-pdf')?.dataset.view === 'missing' && document.querySelector('#far').closest('.wui-pdf').dataset.view === 'elsewhere'");
  assert.ok(await page.js("!document.querySelector('#bad').closest('.wui-pdf') && !document.querySelector('#far').closest('.wui-pdf').querySelector('iframe, [download]')"));
  await page.js("document.querySelector('#gone').removeAttribute('data-wui')");
  await page.until("!document.querySelector('#gone').closest('.wui-pdf')");
}, { allow: /404/ });

check('pdf: a page without frame-src says so instead of showing an empty frame', 'parts', async (page) => {
  await page.js("(() => { const a = Object.assign(document.createElement('a'), { id: 'p', href: '/documents/price-list.pdf', textContent: 'Prices' }); document.querySelector('main').prepend(a); a.dataset.wui = 'pdf'; })()");
  await page.until("['headers', 'browser'].includes(document.querySelector('#p').closest('.wui-pdf')?.dataset.view)");
  assert.ok(await page.js("!document.querySelector('#p').closest('.wui-pdf').querySelector('iframe') && document.querySelector('#p').closest('.wui-pdf').querySelector('.wui-pdf-why').textContent.length > 10"));
}, { allow: /frame-src|Framing/i });

check('markdown: tags are text, bad addresses are not links, lists, tables, tasks and contents', 'documents', async (page) => {
  await page.until(ready);
  await page.js(`(() => { const pre = document.createElement('pre'); pre.id = 'md'; pre.dataset.toc = '';
    pre.textContent = '# One\\n\\n<img src=x onerror=alert(1)>\\n\\n[x](javascript:alert(1)) [y](JaVaScRiPt:alert(1)) [z](data:text/html,a) [ok](/order "Orders")\\n\\n## One\\n\\n- a\\n  - b\\n- [ ] c\\n\\n3. d\\n4. e\\n\\n| h | i |\\n|---|--:|\\n| \\\\| | 2 |\\n\\n***both*** ~~gone~~ snake_case_name \`<b>\` <https://example.com/(a)> ![far](https://example.com/p.png)\\n\\n\`\`\`js\\n# not a heading\\n\`\`\`\\n' + '['.repeat(20000) + '\\n\\n' + '> '.repeat(500) + 'deep\\n\\n' + '*a '.repeat(3000);
    document.querySelector('main').append(pre); window.hostile = pre; })()`);
  const used = await processor(page);
  await page.js("hostile.dataset.wui = 'markdown'");
  await page.until("!!document.querySelector('#md + .wui-md h2')");
  const spent = await used(); // of the page's own thread: other work on the machine does not count
  assert.ok(spent < 1500, `hostile text is quick, not ${spent.toFixed(0)} ms`);
  const got = await page.js(`(() => { const m = document.querySelector('#md + .wui-md .wui-md-body'); const all = (s) => [...m.querySelectorAll(s)];
    return { img: all('img').length, links: all('a').map((a) => a.getAttribute('href')), ids: all('h1, h2').map((h) => h.id.replace(/^wui-md-\\d+-/, '')), nested: all('ul ul li').length, task: all('input:disabled').length, start: m.querySelector('ol').start, cell: m.querySelector('td').textContent, end: m.querySelector('td:last-child').dataset.align, strong: all('em strong, strong em').length, del: all('del').length, code: all('code')[0].textContent, toc: m.parentElement.querySelectorAll('.wui-md-toc a').length, snake: m.textContent.includes('snake_case_name') }; })()`);
  const origin = await page.js('location.origin');
  assert.deepEqual(got, { img: 0, links: [`${origin}/order`, 'https://example.com/(a)', 'https://example.com/p.png'], ids: ['one', 'one-1'], nested: 1, task: 1, start: 3, cell: '|', end: 'end', strong: 1, del: 1, code: '<b>', toc: 2, snake: true });
  await page.js("document.querySelector('#md').remove()");
  await page.js("document.querySelector('#md + .wui-md')?.remove()");
}, { alone: true });

check('markdown editor: buttons and keys write into the textarea, the preview follows, lists go on', 'documents', async (page) => {
  await page.until(ready);
  const area = "document.querySelector('textarea[data-wui=markdown]')";
  await page.js(`(() => { const a = ${area}; a.focus(); a.value = 'word'; a.select(); a.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await page.key('b', { modifiers: 2 });
  assert.equal(await page.js(`${area}.value`), '**word**');
  await page.key('b', { modifiers: 2 });
  assert.equal(await page.js(`${area}.value`), 'word');
  await page.click('.wui-md-tools .wui-icon-list');
  assert.equal(await page.js(`${area}.value`), '- word');
  await page.js(`${area}.setSelectionRange(6, 6)`);
  await page.key('Enter');
  assert.equal(await page.js(`${area}.value`), '- word\n- ');
  await page.key('Enter');
  assert.equal(await page.js(`${area}.value`), '- word\n');
  await page.until("document.querySelector('.wui-md-preview li')?.textContent === 'word'");
  await page.js("document.querySelector('.wui-md-tools [tabindex=\"0\"]').focus()");
  await page.key('ArrowRight');
  assert.ok(await page.js("document.activeElement.matches('.wui-icon-bold')"));
  await page.click('.wui-md-modes [data-mode=preview]');
  assert.ok(await page.js(`!${area}.checkVisibility() && document.querySelector('.wui-md-tools button').disabled`));
  await page.js(`(() => { ${area}.closest('.wui-md-editor').before(${area}.closest('.wui-md-editor')); ${area}.removeAttribute('data-wui'); })()`);
  await page.until("!document.querySelector('.wui-md-editor')");
  assert.ok(await page.js("document.querySelector('textarea[name=description]').checkVisibility()"));
});

check('signature: draw, undo, clear, type by keyboard, reset; the field and its companions', 'documents', async (page) => {
  await page.until(ready);
  const field = "document.querySelector('[name=signature]')";
  const values = `[${field}.value, document.querySelector('[name=signature__kind]').value, document.querySelector('[name=signature__picture]').value.slice(0, 22)]`;
  assert.deepEqual(await page.js(values), ['', '', '']);
  assert.equal(await page.js(`${field}.checkValidity()`), false, 'required');
  const stroke = async (from, to) => {
    const [x, y, w, h] = await page.js("(() => { const p = document.querySelector('.wui-signature-pad'); p.scrollIntoView({ block: 'center' }); const r = p.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })()");
    const at = (share, type) => page.call('Input.dispatchMouseEvent', { type, x: x + w * share, y: y + h * (share > 0.5 ? 0.4 : 0.6), button: 'left', buttons: 1, clickCount: 1 });
    await at(from, 'mousePressed');
    for (let i = 1; i <= 6; i++) await at(from + ((to - from) * i) / 6, 'mouseMoved');
    await at(to, 'mouseReleased');
  };
  await stroke(0.2, 0.4);
  await stroke(0.6, 0.8);
  const [two, kind, png] = await page.js(values);
  assert.match(two, /^M\d+ \d+.* L\d+ \d+M\d+ \d+.* L\d+ \d+$/);
  assert.deepEqual([kind, png], ['drawn', 'data:image/png;base64,']);
  await page.click('.wui-signature .wui-icon-undo');
  assert.equal(await page.js(`${field}.value`), two.slice(0, two.indexOf('M', 1)));
  await page.click('.wui-signature .wui-icon-trash');
  assert.deepEqual(await page.js(values), ['', '', '']);
  await page.click('.wui-signature .wui-icon-undo');
  assert.equal((await page.js(`${field}.value`)).match(/M/g).length, 1, 'undo after clear');
  // By keyboard: from the pad to the name.
  await page.js("document.querySelector('.wui-signature-pad').focus()");
  await page.key('Enter');
  await page.until(`document.activeElement === ${field}`);
  for (const letter of 'Ann') await page.key(letter);
  assert.deepEqual(await page.js(values), ['Ann', 'typed', 'data:image/png;base64,']);
  await page.js("document.querySelector('[name=signature]').form.reset()");
  // The kit puts its own parts back a tick after the browser's reset.
  await page.until(`${field}.value === '' && document.querySelector('[name=signature__kind]').value === ''`);
  await page.js(`(() => { ${field}.value = 'M10 10 L20 20'; wui.refresh(); })()`);
  assert.equal(await page.js("document.querySelectorAll('.wui-signature-pad path').length"), 1);
  await page.js(`${field}.removeAttribute('data-wui')`);
  await page.until("!document.querySelector('.wui-signature')");
  assert.ok(await page.js(`${field}.checkVisibility() && !${field}.hasAttribute('tabindex') && !${field}.hasAttribute('aria-hidden')`));
});

check('signature: the server takes a drawn one and a finger draws without scrolling', 'documents', async (page) => {
  await page.until(ready);
  await page.js("document.querySelector('.wui-signature-pad').scrollIntoView({ block: 'center' })");
  const [x, y, w, h, top] = await page.js("(() => { const r = document.querySelector('.wui-signature-pad').getBoundingClientRect(); return [r.x, r.y, r.width, r.height, scrollY]; })()");
  const touch = (type, share) => page.call('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + w * share, y: y + h * share }] });
  await touch('touchStart', 0.2);
  for (const share of [0.3, 0.4, 0.5, 0.6, 0.8]) await touch('touchMove', share);
  await touch('touchEnd');
  await page.until("document.querySelector('[name=signature]').value.startsWith('M')");
  assert.equal(await page.js('scrollY'), top);
  const answer = await page.js("(async () => { const f = document.querySelector('[name=signature]').form; const r = await fetch(f.action, { method: 'POST', body: new URLSearchParams(new FormData(f)) }); return `${r.status} ${await r.text()}`; })()");
  assert.equal(answer, '200 Signed. Thank you.');
}, { width: 390, height: 800, touch: true });

check('documents without JavaScript: a link, readable text and a field for the name', 'documents', async (page) => {
  assert.ok(await page.js("!document.querySelector('[data-wui-ready], .wui-pdf, .wui-signature, .wui-md')"));
  assert.ok(await page.js("document.querySelector('a[href$=\"price-list.pdf\"]').checkVisibility() && document.querySelector('textarea[name=description]').checkVisibility() && document.querySelector('textarea[name=Story]').checkVisibility() && document.querySelector('textarea[name=note]').checkVisibility() && !document.querySelector('.wui-rich') && document.querySelector('input[name=signature]').checkVisibility()"));
}, { script: false });

check('320 px wide: /documents fits in all themes, also right to left', 'documents?dir=rtl', async (page) => {
  await page.until(ready);
  const wide = await page.js(`(() => { const r = []; for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dataset.wuiTheme = t; if (document.documentElement.scrollWidth > innerWidth) r.push(t + ' ' + document.documentElement.scrollWidth + ': ' + [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().left < -1).slice(0, 4).map((e) => e.className || e.tagName).join(' | ')); } return r; })()`);
  assert.deepEqual(wide, []);
}, { width: 320, height: 700, touch: true });
}

// ── rich text ──
{
// data-wui="richtext" and textarea[data-wl-richtext].
const R = "document.querySelector('#r')";
const BOX = "document.querySelector('#r').previousElementSibling";
const SURFACE = "document.querySelector('#r').previousElementSibling.querySelector('.wui-rich-surface')";
const value = (page) => page.js(`${R}.value`);
const html = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const BACKSPACE = { vk: 8 };
const DELETE = { vk: 46 };

/** An editor of its own at the top of the page, with helpers in the page: put(text) and pick(text, from, to). */
async function rich(page, content = '', attributes = 'data-wui="richtext"') {
  await page.html(`<div id="rich-test"><button type="button" id="before">Before</button><label for="r">Body</label><textarea class="wui-input" id="r" name="r" ${attributes}>${html(content)}</textarea><button type="button" id="after">After</button></div>`);
  await page.until(`${R}.dataset.wuiReady === ''`);
  await page.js(`
    window.put = (text) => { const a = ${R}; a.value = text; wui.refresh(); };
    window.pick = (text, from = 0, to = from, other = text) => {
      const surface = ${SURFACE};
      const find = (wanted) => { const walk = document.createTreeWalker(surface, 4); for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.data.includes(wanted)) return [n, n.data.indexOf(wanted)]; throw new Error('no text ' + wanted); };
      const [a, i] = find(text), [b, j] = find(other);
      surface.focus();
      getSelection().setBaseAndExtent(a, i + from, b, j + to);
    };`);
}
const press = (page, does) => page.js(`${BOX}.querySelector('[data-do="${does}"]').click()`);
const style = (page, block) => page.js(`(() => { const s = ${BOX}.querySelector('select'); s.value = '${block}'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
// A sign's character code is another key to Chrome ('.' is Delete), so only letters, digits and space bring one.
const type = async (page, text) => { for (const letter of text) await page.key(letter, letter.length > 1 || /[a-z0-9 ]/i.test(letter) ? {} : { vk: 0 }); };
const paste = (page, formats) => page.js(`(() => { const data = new DataTransfer(); for (const [kind, text] of Object.entries(${JSON.stringify(formats)})) data.setData(kind, text); ${SURFACE}.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })); })()`);
const load = (page, content) => page.js(`put(${JSON.stringify(content)})`);

check('rich text: WebLogic\'s textarea gets the editor by itself; data-wui="none" leaves it', 'setup', async (page) => {
  await rich(page, '<p>Hello</p>', 'data-wl-richtext');
  assert.equal(await page.js(`${SURFACE}.textContent`), 'Hello');
  assert.equal(await page.js(`${SURFACE}.getAttribute('role') + ' ' + ${SURFACE}.getAttribute('aria-multiline') + ' ' + document.getElementById(${SURFACE}.getAttribute('aria-labelledby')).textContent`), 'textbox true Body');
  await page.js("document.querySelector('label[for=r]').click()");
  assert.ok(await page.js(`document.activeElement === ${SURFACE}`), 'the label leads into the editor');
  const before = await page.js('wui.running()');
  await page.js("document.querySelector('main').append(Object.assign(document.createElement('div'), { id: 'more' }))");
  await page.js("(() => { for (const [id, wui] of [['off', 'none'], ['later', null]]) { const a = document.createElement('textarea'); a.id = id; a.setAttribute('data-wl-richtext', ''); if (wui) a.dataset.wui = wui; document.querySelector('#more').append(a); } })()");
  await page.until("document.querySelector('#later').dataset.wuiReady === ''");
  assert.deepEqual(await page.js("[wui.running(), document.querySelector('#off').previousElementSibling, document.querySelector('#off').dataset.wuiReady === undefined]"), [before + 1, null, true]);
  await page.js("document.querySelector('#later').dataset.wui = 'none'");
  await page.until("!document.querySelector('#later').previousElementSibling?.matches('.wui-rich')");
});

check('rich text: hostile HTML stays inert, without a complaint from CSP or Trusted Types', 'setup', async (page) => {
  const bad = '<p onclick="window.hacked=1">a<img src="/assets/wui.svg" onerror="window.hacked=2"><a href="javascript:window.hacked=3">link</a><a href="JaVa&#9;ScRiPt:alert(1)">tab</a></p><script>window.hacked=4</script><svg onload="window.hacked=5"></svg><iframe srcdoc="<script>parent.hacked=6</script>"></iframe><style>body{display:none}</style><math><mi xlink:href="data:x">m</mi></math><object data="x">o</object>';
  await rich(page, bad);
  assert.equal(await page.js(`${BOX}.dataset.view`), 'source');
  assert.equal(await page.js(`${SURFACE}.childNodes.length`), 0, 'nothing is built before it is asked for');
  await press(page, 'source');
  await press(page, 'source');
  assert.equal(await page.js(`${BOX}.dataset.view`), 'visual');
  const found = await page.js(`[...${SURFACE}.querySelectorAll('*')].map((e) => e.localName + [...e.attributes].map((a) => ' ' + a.name).join(''))`);
  assert.deepEqual(found, ['p', 'img src', 'a', 'a']);
  await page.js(`${SURFACE}.querySelector('img').click(); ${SURFACE}.querySelector('a').click()`);
  assert.equal(await page.js('window.hacked'), undefined);
  assert.equal(await value(page), bad, 'still not rewritten');
});

check('rich text: an untouched value stays as it was; what would be lost opens as source', 'setup', async (page) => {
  const odd = '<P>two &amp; &#233; <BR/></P>\n   <p>one<a href="/x" rel="nofollow ugc noopener noreferrer">x</a>';
  await rich(page, odd);
  await page.js(`window.seen = []; for (const t of ['input', 'change']) ${R}.addEventListener(t, () => seen.push(t))`);
  assert.equal(await page.js(`${BOX}.dataset.view`), 'visual', 'rel is the server\'s own, not a loss');
  await page.js("pick('one', 1)");
  await page.js("document.querySelector('#after').focus()");
  assert.deepEqual([await value(page), await page.js('seen')], [odd, []]);
  const lossy = '<p class="big" style="color: red">a &zzz; b</p>';
  await load(page, lossy);
  assert.deepEqual(await page.js(`[${BOX}.dataset.view, ${R}.checkVisibility(), ${SURFACE}.checkVisibility()]`), ['source', true, false]);
  const note = await page.js(`${BOX}.querySelector('[role=status]').textContent`);
  for (const word of ['&zzz;', 'class', 'style']) assert.ok(note.includes(word), note);
  await press(page, 'source');
  assert.equal(await page.js(`${BOX}.dataset.view`), 'source', 'the first press only warns');
  assert.match(await page.js(`${BOX}.querySelector('[role=status]').textContent`), /again/);
  await press(page, 'source');
  assert.deepEqual([await page.js(`${BOX}.dataset.view`), await value(page)], ['visual', lossy]);
  // Source view: what is typed there is the value, and the editor shows it.
  await load(page, '<p>a</p>');
  await press(page, 'source');
  await page.js(`(() => { const a = ${R}; a.focus(); a.setSelectionRange(a.value.length, a.value.length); })()`);
  await type(page, 'b');
  await press(page, 'source');
  assert.deepEqual([await value(page), await page.js(`${SURFACE}.textContent`)], ['<p>a</p>b', 'ab']);
});

check('rich text: every command writes its own markup', 'setup', async (page) => {
  await rich(page);
  for (const [does, tag] of [['bold', 'strong'], ['italic', 'em'], ['underline', 'u'], ['strike', 's'], ['code', 'code'], ['mark', 'mark'], ['sub', 'sub'], ['sup', 'sup']]) {
    await load(page, '<p>one two</p>');
    await page.js("pick('one two', 4, 7)");
    await press(page, tag);
    assert.equal(await value(page), `<p>one <${tag}>two</${tag}></p>`, does);
    assert.equal(await page.js(`${BOX}.querySelector('[data-do="${tag}"]').getAttribute('aria-pressed')`), 'true', does);
    await press(page, tag);
    assert.equal(await value(page), '<p>one two</p>', `${does} off`);
  }
  // Half of it bold already: the rest joins it, and neighbours become one element.
  await load(page, '<p><b>one</b> two</p>');
  await page.js("pick('one', 0, 4, ' two')");
  await press(page, 'strong');
  assert.equal(await value(page), '<p><b>one</b><strong> two</strong></p>');
  await load(page, '<p><sub>x</sub></p>');
  await page.js("pick('x', 0, 1)");
  await press(page, 'sup');
  assert.equal(await value(page), '<p><sup>x</sup></p>');
  // With a caret the mark waits for the next letters.
  await load(page, '<p>a</p>');
  await page.js("pick('a', 1)");
  await press(page, 'strong');
  await type(page, 'bc');
  assert.equal(await value(page), '<p>a<strong>bc</strong></p>');

  await load(page, '<p>one two</p>');
  await page.js("pick('one', 1)");
  for (const [block, wanted] of [['h2', '<h2>one two</h2>'], ['h3', '<h3>one two</h3>'], ['h4', '<h4>one two</h4>'], ['blockquote', '<blockquote><p>one two</p></blockquote>'], ['pre', '<pre>one two</pre>'], ['p', '<p>one two</p>']]) {
    await style(page, block);
    assert.equal(await value(page), wanted, block);
    assert.equal(await page.js(`${BOX}.querySelector('select').value`), block);
  }
  await load(page, '<p>a</p><p>b</p>');
  await page.js("pick('a', 0, 1, 'b')");
  await style(page, 'pre');
  assert.equal(await value(page), '<pre>a\nb</pre>');
  await style(page, 'p');
  assert.equal(await value(page), '<p>a</p>\n<p>b</p>');
  await page.js("pick('a', 0, 1, 'b')");
  await press(page, 'ul');
  assert.equal(await value(page), '<ul><li>a</li><li>b</li></ul>');
  await press(page, 'ol');
  assert.equal(await value(page), '<ol><li>a</li><li>b</li></ol>');
  await press(page, 'ol');
  assert.equal(await value(page), '<p>a</p>\n<p>b</p>');
  await load(page, '<ul><li>a</li><li>b</li><li>c</li></ul>');
  await page.js("pick('b', 0, 1, 'c')");
  await press(page, 'indent');
  assert.equal(await value(page), '<ul><li>a<ul><li>b</li><li>c</li></ul></li></ul>');
  await press(page, 'outdent');
  assert.equal(await value(page), '<ul><li>a</li><li>b</li><li>c</li></ul>');
  await page.js("pick('b', 1)");
  await press(page, 'outdent');
  assert.equal(await value(page), '<ul><li>a</li></ul>\n<p>b</p>\n<ul><li>c</li></ul>');

  await load(page, '<p>one two</p>');
  await page.js("pick('one two', 4)");
  await press(page, 'hr');
  assert.equal(await value(page), '<p>one </p>\n<hr>\n<p>two</p>');
  await load(page, '<h2>a <strong>b</strong> <a href="/x">c</a></h2>');
  await page.js("pick('a ', 0, 1, 'c')");
  await press(page, 'clear');
  assert.equal(await value(page), '<p>a b <a href="/x">c</a></p>');
  await page.js("pick('c', 1)");
  await press(page, 'unlink');
  assert.equal(await value(page), '<p>a b c</p>');
  // What the editor cannot insert it keeps, and its words can be changed.
  await load(page, '<table><tbody><tr><th scope="col">H</th></tr></tbody></table><details open=""><summary>S</summary><p>in</p></details><figure><img src="/assets/wui.svg" alt="mark"><figcaption>cap</figcaption></figure>');
  await page.js("pick('cap', 3)");
  await type(page, 's');
  assert.equal(await value(page), '<table><tbody><tr><th scope="col">H</th></tr></tbody></table>\n<details open=""><summary>S</summary><p>in</p></details>\n<figure><img src="/assets/wui.svg" alt="mark"><figcaption>caps</figcaption></figure>');
});

check('rich text: Enter and Backspace keep the structure whole', 'setup', async (page) => {
  await rich(page);
  const after = async (content, at, keys, wanted) => {
    await load(page, content);
    await page.js(`pick(${JSON.stringify(at[0])}, ${at[1]})`);
    for (const one of keys) await (Array.isArray(one) ? page.key(...one) : type(page, one.length > 1 ? [one] : one));
    assert.equal(await value(page), wanted, `${content} ${keys}`);
  };
  await after('<p>ab</p>', ['ab', 1], ['Enter'], '<p>a</p>\n<p>b</p>');
  await after('<p>a</p><p>b</p>', ['b', 0], [['Backspace', BACKSPACE]], '<p>ab</p>');
  await after('<p>a</p><p>b</p>', ['a', 1], [['Delete', DELETE]], '<p>ab</p>');
  await after('<h2>Title</h2>', ['Title', 5], ['Enter', 'x'], '<h2>Title</h2>\n<p>x</p>');
  await after('<ul><li>a</li></ul>', ['a', 1], ['Enter', 'b'], '<ul><li>a</li><li>b</li></ul>');
  await after('<ul><li>a</li></ul>', ['a', 1], ['Enter', 'Enter', 'x'], '<ul><li>a</li></ul>\n<p>x</p>');
  await after('<ul><li>a</li><li>b</li></ul>', ['b', 0], [['Backspace', BACKSPACE]], '<ul><li>a</li></ul>\n<p>b</p>');
  await after('<pre>ab</pre>', ['ab', 1], ['Enter'], '<pre>a\nb</pre>');
  await after('<pre>ab</pre>', ['ab', 2], ['Enter', 'Enter', 'x'], '<pre>ab</pre>\n<p>x</p>');
  await after('<table><tbody><tr><td>ab</td></tr></tbody></table>', ['ab', 1], ['Enter'], '<table><tbody><tr><td>a<br>b</td></tr></tbody></table>');
  await after('<table><tbody><tr><td>a</td><td>b</td></tr></tbody></table>', ['b', 0], [['Backspace', BACKSPACE]], '<table><tbody><tr><td>a</td><td>b</td></tr></tbody></table>');
  await after('<p>ab</p>', ['ab', 1], [['Enter', { modifiers: 8 }]], '<p>a<br>b</p>');
  await after('<p>a</p><hr><p>b</p>', ['b', 0], [['Backspace', BACKSPACE]], '<p>a</p>\n<p>b</p>');
  await after('<blockquote><p>q</p></blockquote>', ['q', 1], ['Enter', 'Enter', 'x'], '<blockquote><p>q</p></blockquote>\n<p>x</p>');
  // Inside a line too: a letter with all its marks, a whole word, and never a styled span.
  await after('<p><strong>ab</strong>c</p>', ['c', 0], [['Delete', DELETE]], '<p><strong>ab</strong></p>');
  await load(page, '<p>one two</p>');
  await page.js("pick('one two', 7)");
  await page.key('Backspace', { vk: 8, modifiers: 2 });
  assert.equal(await value(page), '<p>one </p>');
  await load(page, '<p>a👍🏽</p>');
  await page.js("pick('a', 5)");
  await page.key('Backspace', BACKSPACE);
  assert.equal(await value(page), '<p>a</p>');
  await load(page, '<hr>');
  await page.js(`${SURFACE}.focus()`);
  await page.key('x');
  assert.match(await value(page), /x/);
  // Across blocks: what is chosen goes and the two ends become one, without styled spans.
  await load(page, '<h2>Hello</h2><p><em>World</em></p>');
  await page.js("pick('Hello', 3, 3, 'World')");
  await page.key('Backspace', BACKSPACE);
  assert.equal(await value(page), '<h2>Hel<em>ld</em></h2>');
  await load(page, '<h2>a</h2><ul><li>b</li></ul>');
  await page.js(`(() => { const s = ${SURFACE}; s.focus(); getSelection().selectAllChildren(s); })()`);
  await page.key('z');
  assert.equal(await value(page), '<p>z</p>');
  await page.key('Backspace', BACKSPACE);
  assert.equal(await value(page), '', 'an empty text is nothing at all');
  await type(page, 'a  b');
  assert.equal(await value(page), '<p>a &nbsp;b</p>');
});

check('rich text: undo and redo, typing in bursts', 'setup', async (page) => {
  const first = '<p>x</p>\n\n';
  await rich(page, first);
  await page.js("pick('x', 1)");
  await type(page, 'abc');
  await sleep(700);
  await type(page, 'd');
  const z = () => page.key('z', { modifiers: 2 });
  await z();
  assert.equal(await value(page), '<p>xabc</p>');
  await z();
  assert.equal(await value(page), first, 'back to the very text it began with');
  await page.key('Z', { code: 'KeyZ', modifiers: 10 });
  assert.equal(await value(page), '<p>xabc</p>');
  await page.key('y', { modifiers: 2 });
  assert.equal(await value(page), '<p>xabcd</p>');
  // The caret came back with it.
  await type(page, 'e');
  assert.equal(await value(page), '<p>xabcde</p>');
  await page.js("pick('xabcde', 0, 6)");
  await press(page, 'strong');
  await press(page, 'undo');
  assert.equal(await value(page), '<p>xabcde</p>');
  await press(page, 'redo');
  assert.equal(await value(page), '<p><strong>xabcde</strong></p>');
});

check('rich text: a paste brings the words and their meaning, nothing else', 'setup', async (page) => {
  await rich(page);
  await page.js(`${SURFACE}.focus()`);
  const after = async (formats, wanted) => {
    await load(page, '');
    await page.js(`${SURFACE}.focus()`);
    await paste(page, formats);
    assert.equal(await value(page), wanted);
  };
  await after({ 'text/html': '<p onclick="x()" class="a" id="b" style="color:red" lang="da">a<script>window.hacked=1</script><img src="data:image/png;base64,AAAA"><img src="file:///c:/x.png"><a href="javascript:window.hacked=2">bad</a> <a href="https://example.com/" target="_blank" onmouseover="y">good</a></p><iframe src="https://example.com"></iframe>' }, '<p>abad <a href="https://example.com/">good</a></p>');
  assert.equal(await page.js('window.hacked'), undefined);
  await after({ 'text/html': '<html><head><style>p{margin:0}</style></head><body><!--StartFragment--><h1 style="mso-x:1">Head</h1>\r\n<p class="MsoNormal"><span style="font-size:12pt">Some <b>bold</b> <span style="font-weight:700">heavy</span>\r\nand <span style="font-style:italic">slanted</span></span><o:p></o:p></p><!--EndFragment--></body></html>' }, '<h1>Head</h1>\n<p>Some <strong>bold</strong> <strong>heavy</strong> and <em>slanted</em></p>');
  await after({ 'text/html': '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr" style="line-height:1.38"><span style="font-weight:700">Title</span><span style="font-weight:400"> plain</span></p></b>' }, '<p><strong>Title</strong> plain</p>');
  await load(page, '<p>ab</p>');
  await page.js("pick('ab', 1)");
  await paste(page, { 'text/plain': 'x <i>\nz\n\ny' });
  assert.equal(await value(page), '<p>ax &lt;i&gt;<br>z</p>\n<p>yb</p>');
  await load(page, '<p>ab</p>');
  await page.js("pick('ab', 1)");
  // Only the key press: a real one would also make the browser paste its own (empty) clipboard here.
  await page.js(`${SURFACE}.dispatchEvent(new KeyboardEvent('keydown', { key: 'V', code: 'KeyV', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true }))`);
  await paste(page, { 'text/html': '<b>rich</b>', 'text/plain': 'poor' });
  assert.equal(await value(page), '<p>apoorb</p>');
  await load(page, '<ul><li>ab</li></ul>');
  await page.js("pick('ab', 2)");
  await paste(page, { 'text/html': '<ul><li>c</li></ul>' });
  assert.equal(await value(page), '<ul><li>ab</li><li>c</li></ul>');
  await load(page, '');
  await page.js(`${SURFACE}.focus()`);
  await paste(page, { 'text/plain': 'y'.repeat(200_050) });
  assert.equal((await value(page)).length, 200_007);
  // A drop is read the same way.
  await load(page, '<p>ab</p>');
  await page.js(`(() => { const s = ${SURFACE}; s.scrollIntoView({ block: 'center' }); const r = document.createRange(); r.setStart(s.querySelector('p').firstChild, 2); const at = r.getBoundingClientRect(); const data = new DataTransfer(); data.setData('text/html', '<i onclick="x()">c</i>'); s.dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true, clientX: at.x, clientY: at.y + at.height / 2 })); })()`);
  assert.equal(await value(page), '<p>ab<em>c</em></p>');
});

check('rich text: links are made in a panel, and unsafe ones refused', 'setup', async (page) => {
  await rich(page, '<p>see this</p>');
  const panel = `${BOX}.querySelector('.wui-rich-link')`;
  const address = async (text) => {
    await page.js(`(() => { const i = ${panel}.querySelector('input'); i.value = ''; i.focus(); })()`);
    await type(page, text);
    await page.key('Enter');
  };
  await page.js("pick('see this', 4, 8)");
  await page.key('k', { modifiers: 2 });
  await page.until(`!${panel}.hidden && document.activeElement === ${panel}.querySelector('input')`);
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'vbscript:x']) {
    await address(bad);
    assert.deepEqual(await page.js(`[${panel}.hidden, ${panel}.querySelector('input').getAttribute('aria-invalid'), ${BOX}.querySelector('[role=status]').hidden]`), [false, 'true', false], bad);
    assert.equal(await value(page), '<p>see this</p>');
  }
  await page.key('Escape');
  assert.deepEqual(await page.js(`[${panel}.hidden, document.activeElement === ${SURFACE}, getSelection().toString()]`), [true, true, 'this']);
  await page.key('k', { modifiers: 2 });
  await address('example.com/a?b=1');
  assert.equal(await value(page), '<p>see <a href="https://example.com/a?b=1">this</a></p>');
  await page.js("pick('this', 2)");
  await page.key('k', { modifiers: 2 });
  assert.equal(await page.js(`${panel}.querySelector('input').value`), 'https://example.com/a?b=1');
  await page.js(`${panel}.querySelector('[type=checkbox]').click()`);
  await address('anna@example.com');
  assert.equal(await value(page), '<p>see <a href="mailto:anna@example.com" target="_blank">this</a></p>');
  // Writing on behind a link is not part of it.
  await page.js("pick('this', 4)");
  await type(page, '!');
  assert.equal(await value(page), '<p>see <a href="mailto:anna@example.com" target="_blank">this</a>!</p>');
  await page.js("pick('this', 1)");
  await page.key('k', { modifiers: 2 });
  await page.js(`[...${panel}.querySelectorAll('button')].find((b) => b.textContent === 'Remove link').click()`);
  assert.equal(await value(page), '<p>see this!</p>');
});

check('rich text: required, lengths, reset, and what the server is sent', 'documents', async (page) => {
  const area = "document.querySelector('textarea[name=Story]')";
  const surface = `${area}.previousElementSibling.querySelector('.wui-rich-surface')`;
  const form = `${area}.form`;
  await page.until(`${area}.dataset.wuiReady === '' && !!window.WebLogic?.ui`);
  assert.equal(await page.js(`${form}.checkValidity()`), false);
  await page.click('form[data-wl-form] [type=submit]');
  await page.until(`${surface}.getAttribute('aria-invalid') === 'true' && document.activeElement === ${surface}`);
  await page.js(`window.seen = []; for (const t of ['input', 'change']) ${area}.form.addEventListener(t, (e) => seen.push(t + ' ' + e.target.name))`);
  await type(page, 'Brass');
  await page.until(`${surface}.getAttribute('aria-invalid') !== 'true'`);
  assert.equal(await page.js(`${area}.value`), '<p>Brass</p>');
  await page.js(`${area}.form.querySelector('[type=submit]').focus()`);
  assert.deepEqual(await page.js('[seen.filter((one) => one.startsWith("input")).length, seen.filter((one) => one === "change Story").length, seen.every((one) => one.endsWith("Story"))]'), [5, 1, true]);
  await page.js(`${area}.maxLength = 10`);
  assert.deepEqual(await page.js(`[${area}.validity.customError, ${area}.validationMessage]`), [true, 'No more than 10 characters, HTML included']);
  await page.js(`${area}.maxLength = 4000; ${area}.minLength = 100`);
  assert.equal(await page.js(`${area}.validity.customError`), true);
  await page.js(`${area}.removeAttribute('minlength')`);
  assert.equal(await page.js(`${form}.checkValidity()`), true);
  assert.equal(await page.js(`new FormData(${form}).get('Story')`), '<p>Brass</p>');
  await page.click('form[data-wl-form] [type=submit]');
  await page.until("!!document.querySelector('#story-result pre')");
  assert.equal(await page.js("document.querySelector('#story-result pre').textContent"), '<p>Brass</p>');
  await page.js(`${form}.reset()`);
  await page.until(`${area}.value === '' && ${surface}.textContent === ''`);
  // Code changes it, and the editor follows: on refresh, and when it is come back to.
  await page.js(`${area}.value = '<p>new</p>'; wui.refresh()`);
  assert.equal(await page.js(`${surface}.textContent`), 'new');
  await page.js(`${area}.value = '<p>newer</p>'; ${surface}.focus()`);
  assert.equal(await page.js(`${surface}.textContent`), 'newer');
  // Locked from outside.
  await page.js(`${area}.readOnly = true`);
  await page.until(`${surface}.contentEditable === 'false'`);
  await page.key('x');
  assert.equal(await page.js(`${area}.value`), '<p>newer</p>');
  await page.js(`${area}.readOnly = false; ${area}.disabled = true`);
  await page.until(`${surface}.getAttribute('aria-disabled') === 'true' && ${area}.previousElementSibling.querySelector('[data-do=strong]').disabled`);
});

check('rich text: a tag called <constructor> neither stops the editor nor loses a paste', 'setup', async (page) => {
  await rich(page, '<p>a<constructor>b</p>');
  assert.equal(await page.js(`${BOX}.dataset.view`), 'source');
  await load(page, '');
  await page.js(`${SURFACE}.focus()`);
  await paste(page, { 'text/html': '<p>a<constructor>b</p>' });
  assert.equal(await value(page), '<p>ab</p>');
});

check('rich text: pasted pieces of a list or a table get one around them', 'setup', async (page) => {
  await rich(page);
  const after = async (html, wanted) => {
    await load(page, '<p>a</p>');
    await page.js("pick('a', 1)");
    await paste(page, { 'text/html': html });
    assert.equal(await value(page), wanted);
  };
  await after('<li>one</li><li>two</li>', '<p>a</p>\n<ul><li>one</li><li>two</li></ul>');
  await after('<tr><td>c1</td><td>c2</td></tr>', '<p>a</p>\n<table><tbody><tr><td>c1</td><td>c2</td></tr></tbody></table>');
  await after('<td>c1</td><th>c2</th>', '<p>a</p>\n<table><tbody><tr><td>c1</td><th>c2</th></tr></tbody></table>');
  await after('<tbody><tr><td>c</td></tr></tbody>', '<p>a</p>\n<table><tbody><tr><td>c</td></tr></tbody></table>');
  await after('<dt>t</dt><dd>d</dd>', '<p>a</p>\n<dl><dt>t</dt><dd>d</dd></dl>');
  await after('<div><li>in</li></div>', '<p>a</p>\n<div><ul><li>in</li></ul></div>');
});

check('rich text: in a dialog, the Escape that lets Tab leave a list does not close it', 'setup', async (page) => {
  await page.html('<dialog id="d"><textarea class="wui-input" id="r" data-wui="richtext" aria-label="Body">&lt;ul&gt;&lt;li&gt;ab&lt;/li&gt;&lt;li&gt;cd&lt;/li&gt;&lt;/ul&gt;</textarea><button type="button" id="after">After</button></dialog>');
  await page.until(`${R}.dataset.wuiReady === ''`);
  await page.js("document.querySelector('#d').showModal()");
  await page.js(`(() => { const s = ${SURFACE}; s.focus(); getSelection().collapse(s.querySelectorAll('li')[1].firstChild, 1); })()`);
  const open = () => page.js("document.querySelector('#d').open");
  await page.key('Escape');
  await sleep(100);
  assert.ok(await open());
  await page.key('Tab');
  assert.ok(await page.js("document.activeElement.id === 'after'"));
  // A second Escape is the dialog's.
  await page.js(`${SURFACE}.focus()`);
  await page.key('Escape');
  await page.key('Escape');
  await page.until("!document.querySelector('#d').open");
});

check('rich text: the direction and language of the textarea are the editor\'s', 'setup', async (page) => {
  await rich(page, '<p>a</p>', 'data-wui="richtext" dir="rtl" lang="he"');
  const found = () => page.js(`[getComputedStyle(${SURFACE}).direction, ${SURFACE}.lang]`);
  assert.deepEqual(await found(), ['rtl', 'he']);
  await page.js(`${R}.dir = 'ltr'; ${R}.removeAttribute('lang')`);
  await page.until(`getComputedStyle(${SURFACE}).direction === 'ltr' && !${SURFACE}.hasAttribute('lang')`);
});

check('rich text: all of it by keyboard', 'setup', async (page) => {
  await rich(page);
  const focused = (selector) => page.js(`document.activeElement.matches('${selector}')`);
  await page.js("document.querySelector('#before').focus()");
  await page.key('Tab');
  assert.ok(await focused('.wui-rich-block'), 'the toolbar is one stop');
  await page.key('Tab');
  assert.ok(await focused('.wui-rich-surface'));
  await type(page, 'ab');
  await page.key('*', { code: 'Digit8', vk: 56, modifiers: 10 });
  assert.equal(await value(page), '<ul><li>ab</li></ul>');
  await page.key('&', { code: 'Digit7', vk: 55, modifiers: 10 });
  assert.equal(await value(page), '<ol><li>ab</li></ol>');
  await page.key('Enter');
  await page.key('c');
  await page.key('Tab');
  assert.equal(await value(page), '<ol><li>ab<ol><li>c</li></ol></li></ol>');
  await page.key('Tab', { modifiers: 8 });
  assert.equal(await value(page), '<ol><li>ab</li><li>c</li></ol>');
  for (const [key, tag] of [['b', 'strong'], ['i', 'em'], ['u', 'u']]) {
    await page.js("pick('c', 0, 1)");
    await page.key(key, { modifiers: 2 });
    assert.equal(await value(page), `<ol><li>ab</li><li><${tag}>c</${tag}></li></ol>`);
    await page.key(key, { modifiers: 2 });
  }
  await page.key('F10', { code: 'F10', vk: 121, modifiers: 1 });
  assert.ok(await focused('.wui-rich-bar > *'));
  await page.key('Home');
  await page.key('ArrowRight');
  assert.ok(await focused('[data-do=strong]'));
  await page.key('Enter');
  assert.equal(await value(page), '<ol><li>ab</li><li><strong>c</strong></li></ol>');
  assert.ok(await focused('[data-do=strong]'), 'the focus stays on the toolbar');
  await page.key('Escape');
  assert.ok(await focused('.wui-rich-surface'));
  assert.equal(await page.js('getSelection().toString()'), 'c');
  // In a list, Escape and then Tab leaves.
  await page.js("pick('c', 1)");
  await page.key('Escape');
  await page.key('Tab');
  assert.ok(await focused('#after'));
  assert.equal(await value(page), '<ol><li>ab</li><li><strong>c</strong></li></ol>');
});

for (const scheme of ['light', 'dark']) check(`rich text: 360 px, all themes, right to left, ${scheme}`, `documents?dir=rtl&scheme=${scheme}`, async (page) => {
  await page.until("document.querySelectorAll('.wui-rich').length === 2");
  const wrong = await page.js(`(async () => { const out = [];
    for (const theme of ${JSON.stringify(THEMES)}) {
      document.documentElement.dataset.wuiTheme = theme;
      if (document.documentElement.scrollWidth > innerWidth) out.push(theme + ' page');
      for (const box of document.querySelectorAll('.wui-rich')) {
        const b = box.getBoundingClientRect();
        if (getComputedStyle(box).direction !== 'rtl') out.push(theme + ' direction');
        for (const tool of box.querySelectorAll('.wui-rich-bar > :is(button, select)')) {
          const r = tool.getBoundingClientRect();
          if (r.left < b.left - 1 || r.right > b.right + 1 || r.height < 39) out.push(theme + ' ' + (tool.dataset.do || tool.className) + ' ' + Math.round(r.height));
        }
        if (box.querySelector('.wui-rich-surface').offsetHeight < 150) out.push(theme + ' low');
      }
    }
    return out; })()`);
  assert.deepEqual(wrong, []);
  assert.equal(await page.js("document.querySelectorAll('.wui-rich [style]').length"), 0);
  assert.deepEqual(await page.js("['indent', 'strong'].map((d) => getComputedStyle(document.querySelector(`.wui-rich [data-do=${d}]`), '::before').transform)"), ['matrix(-1, 0, 0, 1, 0, 0)', 'none']);
}, { width: 360, height: 800, touch: true });

check('rich text: taken away, the plain textarea is what it was', 'setup', async (page) => {
  await rich(page, '<p>a</p>', 'data-wui="richtext" required maxlength="3"');
  assert.equal(await page.js(`${R}.validity.customError`), true);
  assert.equal(await page.js(`${R}.getAttribute('tabindex') + ${R}.getAttribute('aria-hidden')`), '-1true');
  await page.js(`${R}.setAttribute('aria-invalid', 'true'); ${R}.setAttribute('aria-describedby', 'before')`);
  await page.until(`${SURFACE}.getAttribute('aria-invalid') === 'true' && ${SURFACE}.getAttribute('aria-describedby').startsWith('before ')`);
  await page.js(`${R}.removeAttribute('data-wui')`);
  await page.until("!document.querySelector('.wui-rich')");
  assert.deepEqual(await page.js(`(() => { const a = ${R}; return [a.checkVisibility(), a.hasAttribute('tabindex'), a.hasAttribute('aria-hidden'), a.validity.customError, a.value, a.className]; })()`), [true, false, false, false, '<p>a</p>', 'wui-input']);
  await page.js(`${R}.dataset.wui = 'richtext'`);
  await page.until("!!document.querySelector('.wui-rich')");
  await page.js(`${R}.remove()`);
  await page.until("!document.querySelector('.wui-rich')");
});
}

// ── codes ──
{
// Codes (data-wui="qr", "barcode", "scanner"). Paste into checks/run.mjs before "// Alone at the end", and add 'codes' to the
// list of pages in the "no console or CSP complaints" loop. BarcodeDetector is missing in Chrome on Windows and Linux, so
// the QR check brings its own reader, and the scanner checks stand in a reader and a camera.

// A reader of our own, written from the standard and sharing no code or function tables with the kit's writer.
const QR_MARKS = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74], [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90], [6, 28, 50, 72, 94], [6, 26, 50, 74, 98], [6, 30, 54, 78, 102], [6, 28, 54, 80, 106], [6, 32, 58, 84, 110], [6, 30, 58, 86, 114], [6, 34, 62, 90, 118], [6, 26, 50, 74, 98, 122], [6, 30, 54, 78, 102, 126], [6, 26, 52, 78, 104, 130], [6, 30, 56, 82, 108, 134], [6, 34, 60, 86, 112, 138], [6, 30, 58, 86, 114, 142], [6, 34, 62, 90, 118, 146], [6, 30, 54, 78, 102, 126, 150], [6, 24, 50, 76, 102, 128, 154], [6, 28, 54, 80, 106, 132, 158], [6, 32, 58, 84, 110, 136, 162], [6, 26, 54, 82, 110, 138, 166], [6, 30, 58, 86, 114, 142, 170]];
// Data codewords for L M Q H, and the number of blocks.
const QR_DATA = '19,16,13,9 34,28,22,16 55,44,34,26 80,64,48,36 108,86,62,46 136,108,76,60 156,124,88,66 194,154,110,86 232,182,132,100 274,216,154,122 324,254,180,140 370,290,206,158 428,334,244,180 461,365,261,197 523,415,295,223 589,453,325,253 647,507,367,283 721,563,397,313 795,627,445,341 861,669,485,385 932,714,512,406 1006,782,568,442 1094,860,614,464 1174,914,664,514 1276,1000,718,538 1370,1062,754,596 1468,1128,808,628 1531,1193,871,661 1631,1267,911,701 1735,1373,985,745 1843,1455,1033,793 1955,1541,1115,845 2071,1631,1171,901 2191,1725,1231,961 2306,1812,1286,986 2434,1914,1354,1054 2566,1992,1426,1096 2702,2102,1502,1142 2812,2216,1582,1222 2956,2334,1666,1276'.split(' ').map((v) => v.split(',').map(Number));
const QR_BLOCKS = '1,1,1,1 1,1,1,1 1,1,2,2 1,2,2,4 1,2,4,4 2,4,4,4 2,4,6,5 2,4,6,6 2,5,8,8 4,5,8,8 4,5,8,11 4,8,10,11 4,9,12,16 4,9,16,16 6,10,12,18 6,10,17,16 6,11,16,19 6,13,18,21 7,14,21,25 8,16,20,25 8,17,23,25 9,17,23,34 9,18,25,30 10,20,27,32 12,21,29,35 12,23,34,37 12,25,34,40 13,26,35,42 14,28,38,45 15,29,40,48 16,31,43,51 17,33,45,54 18,35,48,57 19,37,51,60 19,38,53,63 20,40,56,66 21,43,59,70 22,45,62,74 24,47,65,77 25,49,68,81'.split(' ').map((v) => v.split(',').map(Number));
function readQr(rows) {
  const size = rows.length;
  const version = (size - 17) / 4;
  const at = (x, y) => rows[y][x];
  const bch = (data) => { let rest = data << 10; for (let i = 14; i >= 10; i--) if (rest >>> i & 1) rest ^= 0x537 << (i - 10); return ((data << 10) | rest) ^ 0x5412; };
  assert.equal(bch(0).toString(2).padStart(15, '0'), '101010000010010');
  const first = [...Array.from({ length: 6 }, (_, i) => at(8, i)), at(8, 7), at(8, 8), at(7, 8), ...Array.from({ length: 6 }, (_, i) => at(5 - i, 8))];
  const second = [...Array.from({ length: 8 }, (_, i) => at(size - 1 - i, 8)), ...Array.from({ length: 7 }, (_, i) => at(8, size - 7 + i))];
  assert.deepEqual(first, second, 'both copies of the format say the same');
  const word = first.reduce((sum, bit, i) => sum | (bit << i), 0);
  const data = [...Array(32).keys()].find((one) => bch(one) === word);
  assert.ok(data !== undefined, 'the format bits are a real code word');
  const level = { 1: 0, 0: 1, 3: 2, 2: 3 }[data >> 3];
  const mask = data & 7;
  assert.equal(at(8, size - 8), 1, 'the dark module');
  for (let i = 8; i < size - 8; i++) assert.equal(at(i, 6) + at(6, i) * 2, i % 2 ? 0 : 3, 'timing');
  const used = (x, y) => {
    if ((x < 9 && y < 9) || (x >= size - 8 && y < 9) || (x < 9 && y >= size - 8) || x === 6 || y === 6) return true;
    if (version >= 7 && ((x >= size - 11 && y < 6) || (y >= size - 11 && x < 6))) return true;
    return QR_MARKS[version].some((cy) => QR_MARKS[version].some((cx) => !((cx === 6 && cy === 6) || (cx === 6 && cy === size - 7) || (cx === size - 7 && cy === 6)) && Math.abs(x - cx) < 3 && Math.abs(y - cy) < 3));
  };
  const hidden = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => ((y >> 1) + Math.floor(x / 3)) % 2 === 0, (x, y) => (x * y) % 6 === 0, (x, y) => (x * y) % 6 < 3, (x, y) => (x + y + ((x * y) % 3)) % 2 === 0][mask];
  const bits = [];
  let up = true;
  for (let right = size - 1; right > 0; right -= 2, up = !up) {
    if (right === 6) right--;
    for (let i = 0; i < size; i++) for (const x of [right, right - 1]) { const y = up ? size - 1 - i : i; if (!used(x, y)) bits.push(at(x, y) ^ Number(hidden(x, y))); }
  }
  const words = Array.from({ length: bits.length >> 3 }, (_, i) => Number.parseInt(bits.slice(i * 8, i * 8 + 8).join(''), 2));
  const [count, total] = [QR_BLOCKS[version - 1][level], QR_DATA[version - 1][level]];
  const degree = (words.length - total) / count;
  assert.ok(Number.isInteger(degree) && degree >= 7 && degree <= 30, `correction per block: ${degree}`);
  const blocks = Array.from({ length: count }, () => []);
  const short = Math.floor(total / count);
  let next = 0;
  for (let i = 0; i <= short; i++) for (let b = 0; b < count; b++) if (i < short || b >= count - (total % count)) blocks[b].push(words[next++]);
  const lengths = blocks.map((block) => block.length);
  for (let i = 0; i < degree; i++) for (const block of blocks) block.push(words[next++]);
  // Every block must be a whole Reed-Solomon word: nothing left over at any of the roots.
  const exp = [1];
  for (let i = 1; i < 255; i++) exp[i] = (exp[i - 1] << 1) ^ (exp[i - 1] & 128 ? 0x11d : 0);
  const log = [];
  exp.forEach((value, i) => (log[value] = i));
  for (const block of blocks) for (let root = 0; root < degree; root++) assert.equal(block.reduce((sum, byte) => (sum ? exp[(log[sum] + root) % 255] : 0) ^ byte, 0), 0, 'Reed-Solomon');
  const stream = blocks.flatMap((block, i) => block.slice(0, lengths[i])).map((byte) => byte.toString(2).padStart(8, '0')).join('');
  assert.equal(stream.slice(0, 4), '0100', 'byte mode');
  const wide = version < 10 ? 8 : 16;
  const length = Number.parseInt(stream.slice(4, 4 + wide), 2);
  const bytes = Array.from({ length }, (_, i) => Number.parseInt(stream.slice(4 + wide + i * 8, 12 + wide + i * 8), 2));
  return { text: new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes)), version, level: 'LMQH'[level], mask };
}
/** The modules of a drawn code, read back from its path: the quiet zone is cut off. */
const QR_OF = (selector) => `(() => { const svg = document.querySelector('${selector}'); const side = svg.viewBox.baseVal.width; const grid = Array.from({ length: side }, () => Array(side).fill(0));
  for (const [, x, y, w] of svg.querySelector('path').getAttribute('d').matchAll(/M(\\d+) (\\d+)h(\\d+)v1/g)) for (let i = 0; i < +w; i++) grid[+y][+x + i] = 1;
  const q = grid.findIndex((row) => row.includes(1)); return { quiet: q, rows: grid.slice(q, side - q).map((row) => row.slice(q, side - q)) }; })()`;
const codesReady = "document.querySelectorAll('.wui-symbol-plate').length >= 6 && !!document.querySelector('.wui-scan[data-wui-scan]')";

check('QR: all 40 versions and 4 levels read back, with the capacities of the standard', 'codes', async () => {
  const { qrcode } = await import('../src/js/shared/qrcode.js');
  const rows = (q) => Array.from({ length: q.size }, (_, y) => Array.from({ length: q.size }, (__, x) => Number(q.dark(x, y))));
  for (const [i, level] of [...'LMQH'].entries()) for (let version = 1; version <= 40; version++) {
    const most = QR_DATA[version - 1][i] - (version < 10 ? 2 : 3);
    const text = Array.from({ length: most }, (_, n) => String.fromCharCode(33 + ((n * 7 + version) % 90))).join('');
    const made = qrcode(text, level);
    assert.equal(made.version, version, `${version}-${level} holds ${most} bytes`);
    const read = readQr(rows(made));
    assert.deepEqual([read.text, read.level, read.mask], [text, level, made.mask], `${version}-${level}`);
  }
  assert.equal(qrcode('a'.repeat(2953), 'L').version, 40);
  assert.equal(qrcode('a'.repeat(2954), 'L'), null);
  assert.equal(readQr(rows(qrcode('Ærø – 12 € 🚢', 'H'))).text, 'Ærø – 12 € 🚢');
});

check('QR in a page: link, text, a field that is typed in, a live value, and what is refused', 'codes', async (page) => {
  await page.until(codesReady);
  await page.html(`<div id="t"><a data-wui="qr" href="/order?x=1">Order</a><p data-wui="qr" data-level="h" data-quiet="2" data-text="Secret words">Caption</p><input data-wui="qr" aria-label="Text" value="first"><span data-wui="qr" data-live="q.qr" data-wui-live="q.qr">before</span><a data-wui="qr" href="javascript:alert(1)">bad</a><p data-wui="qr" data-text="${'x'.repeat(3000)}">long</p></div>`);
  await page.until("document.querySelectorAll('#t [data-wui-ready]').length === 6");
  const read = async (n) => { const { quiet, rows } = await page.js(QR_OF(`#t .wui-symbol:nth-child(${n}) svg`)); return { ...readQr(rows), quiet }; };
  assert.equal((await read(1)).text, await page.js("location.origin + '/order?x=1'"));
  assert.deepEqual(await read(2).then((r) => [r.text, r.level, r.quiet]), ['Secret words', 'H', 2]);
  assert.equal((await read(3)).quiet, 4);
  await page.js("(() => { const i = document.querySelector('#t input'); i.value = 'second'; i.dispatchEvent(new Event('input', { bubbles: true })); })()");
  assert.equal((await read(3)).text, 'second');
  await page.js("wui.live.set('q.qr', 'from outside')");
  await page.until("document.querySelector('#t .wui-symbol:nth-child(4) svg').getAttribute('aria-label') === 'QR code: from outside'");
  assert.equal((await read(4)).text, 'from outside');
  assert.deepEqual(await page.js("[...document.querySelectorAll('#t .wui-symbol:nth-child(n+5)')].map((e) => [!!e.querySelector('svg'), e.querySelector('.wui-error').textContent])"), [[false, 'That kind of address is not put into a code.'], [false, 'Too long for a QR code.']]);
});

check('bar codes: check digits, wrong ones refused, and every bar where it belongs', 'codes', async (page) => {
  const { code128, ean13, checkDigit } = await import('../src/js/shared/barcode.js');
  assert.equal(checkDigit('400638133393'), 1);
  assert.equal(ean13('5701234 567899').value, '5701234567899');
  assert.equal(ean13('5701234567890'), null);
  assert.equal(ean13('12345'), null);
  assert.equal(code128('æ'), null);
  assert.equal(code128('PJJ123C').modules.length, 11 * 9 + 13);
  assert.equal(code128('12345678').modules.length, 11 * 6 + 13, 'digits go two to a symbol');
  await page.until(codesReady);
  await page.html('<div id="t"><span data-wui="barcode" data-type="ean13">570123456789</span><span data-wui="barcode" data-type="ean13">5701234567890</span><span data-wui="barcode" data-label="false">AB-12</span></div>');
  await page.until("document.querySelectorAll('#t [data-wui-ready]').length === 3");
  const bars = (n) => page.js(`(() => { const svg = document.querySelector('#t .wui-symbol:nth-child(${n}) svg'); const row = Array(svg.viewBox.baseVal.width).fill('0'); for (const [, x, w] of svg.querySelector('path').getAttribute('d').matchAll(/M(\\d+) \\d+h(\\d+)v/g)) row.fill('1', +x, +x + +w); return row.join(''); })()`);
  assert.equal(await bars(1), '0'.repeat(11) + ean13('5701234567899').modules + '0'.repeat(7));
  assert.equal(await bars(3), '0'.repeat(10) + code128('AB-12').modules + '0'.repeat(10));
  assert.match(await page.js("document.querySelector('#t .wui-symbol:nth-child(2) .wui-error').textContent"), /check digit/);
  assert.equal(await page.js("document.querySelectorAll('#t .wui-symbol:nth-child(3) text').length"), 0);
  assert.equal(await page.js("document.querySelector('#t .wui-symbol:nth-child(1) text:nth-of-type(2)').textContent"), '701234');
});

check('codes are dark on light and never mirrored in all 32 looks', 'codes', async (page) => {
  await page.until(codesReady);
  const bad = await page.js(`(() => {
    const canvas = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
    const light = (c) => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0); };
    const bad = [];
    document.documentElement.dir = 'rtl';
    for (const scheme of ['light', 'dark']) for (const theme of ${JSON.stringify(THEMES)}) {
      document.documentElement.dataset.wuiTheme = theme; document.documentElement.dataset.wuiScheme = scheme;
      const svg = document.querySelector('.wui-symbol-plate');
      const paper = light(getComputedStyle(svg.querySelector('.wui-symbol-paper')).fill), ink = light(getComputedStyle(svg.querySelector('.wui-symbol-ink')).fill);
      if (paper < 0.7 || (paper + 0.05) / (ink + 0.05) < 7 || getComputedStyle(svg).direction !== 'ltr') bad.push(theme + ' ' + scheme + ' ' + paper.toFixed(2) + ' ' + ink.toFixed(2));
    }
    return bad;
  })()`);
  assert.deepEqual(bad, []);
});

check('codes: the download is a real SVG and PNG, and the policy allows it', 'codes', async (page) => {
  await page.until(codesReady);
  await page.js("(() => { window.files = []; const make = URL.createObjectURL; URL.createObjectURL = (blob) => { files.push(blob); return make(blob); }; })()");
  await page.js("document.querySelectorAll('.wui-symbol-save button').forEach((b, i) => i < 2 && b.click())");
  await page.until('files.length === 2');
  const [svg, png] = await page.js("Promise.all(files.map(async (f) => [f.type, f.type.includes('svg') ? await f.text() : (await createImageBitmap(f)).width]))");
  assert.equal(svg[0], 'image/svg+xml');
  assert.match(svg[1], /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]*viewBox="0 0 (\d+) \1"/);
  assert.match(svg[1], /fill="#000"/);
  assert.deepEqual([png[0], png[1] % 8, png[1] > 200], ['image/png', 0, true]);
});

check('codes: fit 320 px in all themes', 'codes', async (page) => {
  await page.until(codesReady);
  const wide = await page.js(`(() => { const r = []; for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dataset.wuiTheme = t; if (document.documentElement.scrollWidth > innerWidth) r.push(t); for (const e of document.querySelectorAll('.wui-symbol-plate, .wui-scan > *')) if (e.getBoundingClientRect().right > e.closest('.wui-card').getBoundingClientRect().right) r.push(t + ' ' + e.className); } return r; })()`);
  assert.deepEqual(wide, []);
}, { width: 320, height: 700, touch: true });

check('codes: removed, the page is as it was written', 'codes', async (page) => {
  await page.until(codesReady);
  await page.html('<div id="t"><a data-wui="qr" data-download="a" href="/">Home</a><span data-wui="barcode">42</span><input data-wui="scanner" aria-label="C" aria-describedby="x"></div>');
  await page.until("document.querySelectorAll('#t [data-wui-ready]').length === 3 && !!document.querySelector('#t .wui-scan-note')");
  await page.js("window.kept = [...document.querySelectorAll('#t [data-wui]')]; kept.forEach((e) => e.setAttribute('data-wui', 'none'))");
  await page.until("!document.querySelector('#t .wui-symbol, #t .wui-scan')");
  assert.deepEqual(await page.js("[document.querySelector('#t').children.length, ...kept.map((e) => e.className), kept[2].getAttribute('aria-describedby')]"), [3, '', '', '', 'x']);
  // Taken out of its box by somebody else: the box goes too.
  await page.js("kept.forEach((e, i) => e.setAttribute('data-wui', ['qr', 'barcode', 'scanner'][i]))");
  await page.until("document.querySelectorAll('#t [data-wui-ready]').length === 3");
  await page.js("kept.forEach((e) => e.remove())");
  await page.until("!document.querySelector('#t .wui-symbol, #t .wui-scan button, #t .wui-scan-panel')");
});

check('scanner without a reader in the browser says so and offers typing', 'codes', async (page) => {
  await page.until(codesReady);
  await page.js('delete window.BarcodeDetector');
  await page.html('<div id="t"><input data-wui="scanner" aria-label="C"></div>');
  await page.until("!!document.querySelector('#t .wui-scan-note')?.textContent");
  assert.equal(await page.js("document.querySelector('#t .wui-scan-note').textContent"), 'This browser cannot read codes itself. Type the code in the field.');
  assert.equal(await page.js("document.querySelectorAll('#t .wui-scan-tools > button').length"), 0);
});

check('scanner without a reader can send a picture to this site, and only to it', 'codes', async (page) => {
  await page.until(codesReady);
  await page.js("(() => { delete window.BarcodeDetector; WebLogic.http.request = async (url, o) => { window.sent = [url, o.method, o.form.get('picture').name]; return { data: { value: '4006381333931', format: 'ean_13' } }; }; })()");
  await page.html('<div id="t"><input data-wui="scanner" data-picture="/codes/picture" aria-label="C"><input data-wui="scanner" data-picture="https://elsewhere.example/x" aria-label="D"></div>');
  await page.until("document.querySelectorAll('#t .wui-scan-note').length === 2 && !!document.querySelector('#t .wui-scan-note:not(:empty)')");
  assert.deepEqual(await page.js("[...document.querySelectorAll('#t .wui-scan')].map((e) => e.querySelectorAll('.wui-scan-tools > button').length)"), [1, 0]);
  await page.js("(() => { const f = document.querySelector('#t input[type=file]'); const d = new DataTransfer(); d.items.add(new File(['x'], 'p.jpg', { type: 'image/jpeg' })); f.files = d.files; f.dispatchEvent(new Event('change', { bubbles: true })); })()");
  await page.until("document.querySelector('#t input').value === '4006381333931'");
  assert.deepEqual(await page.js('sent'), [await page.js("location.origin + '/codes/picture'"), 'POST', 'p.jpg']);
});

// A reader that "sees" window.seeing, and a camera made of a canvas, with real tracks that can be stopped.
const STAND_INS = `(() => {
  window.seeing = null; window.tracks = []; window.slow = 0;
  window.BarcodeDetector = class { static async getSupportedFormats() { return ['qr_code', 'ean_13', 'code_128']; } async detect() { return window.seeing ? [{ rawValue: window.seeing, format: 'ean_13' }] : []; } };
  navigator.mediaDevices.getUserMedia = async () => { await new Promise((r) => setTimeout(r, window.slow)); const c = document.createElement('canvas'); c.width = 320; c.height = 240; const x = c.getContext('2d'); const paint = setInterval(() => { x.fillStyle = 'gray'; x.fillRect(0, 0, 320, 240); }, 50); const stream = c.captureStream(20); const [track] = stream.getTracks(); const stop = track.stop.bind(track); track.stop = () => { clearInterval(paint); stop(); }; window.tracks.push(track); return stream; };
})()`;
const live = "tracks.filter((t) => t.readyState === 'live').length";
async function scanning(page, markup = '<div id="t"><input data-wui="scanner" aria-label="Code"></div>') {
  await page.until(codesReady);
  await page.js(STAND_INS);
  await page.html(markup);
  await page.until("!!document.querySelector('#t .wui-icon-camera')");
  await page.js("(() => { window.got = []; const i = document.querySelector('#t input'); for (const n of ['input', 'change', 'wui:scan']) i.addEventListener(n, (e) => got.push(n + (e.detail ? ' ' + e.detail.value : ''))); })()");
}
const openCamera = async (page) => { await page.click('#t .wui-icon-camera'); await page.until("!!document.querySelector('#t video').srcObject"); };

check('scanner: by keyboard, a find fills the field, tells the page and releases the camera', 'codes', async (page) => {
  await scanning(page);
  await page.js("document.querySelector('#t .wui-icon-camera').focus()");
  await page.key('Enter');
  await page.until(`${focus}.textContent === 'Stop the camera'`);
  assert.deepEqual(await page.js(`[${live}, document.querySelector('#t .wui-icon-camera').getAttribute('aria-expanded'), document.querySelector('#t .wui-icon-camera').getAttribute('aria-label')]`), [1, 'true', 'Scan with the camera: Code']);
  await page.js("window.seeing = '<b>5701234567899</b>'");
  await page.until("document.querySelector('#t .wui-scan-panel').hidden");
  assert.deepEqual(await page.js(`[document.querySelector('#t input').value, got, ${live}, document.activeElement.getAttribute('aria-label'), document.querySelector('#t .wui-scan-note').textContent, !!document.querySelector('#t b')]`),
    ['<b>5701234567899</b>', ['input', 'change', 'wui:scan <b>5701234567899</b>'], 0, 'Code', 'Read: <b>5701234567899</b>', false]);
});

check('scanner: the camera goes back on Escape, hiding, a closed dialog, removal and while still asking', 'codes', async (page) => {
  await scanning(page, '<div id="t"><dialog class="wui-dialog"><div class="wui-dialog-body"><input data-wui="scanner" aria-label="Code"></div></dialog></div>');
  const dialog = "document.querySelector('#t dialog')";
  await page.js(`${dialog}.showModal()`);
  await openCamera(page);
  await page.key('Escape');
  assert.deepEqual(await page.js(`[${live}, ${dialog}.open]`), [0, true], 'Escape closes the camera, not the dialog');
  await openCamera(page);
  await page.js(`${dialog}.close()`);
  await page.until(`${live} === 0`, 1000);
  await page.js(`${dialog}.showModal()`);
  await openCamera(page);
  await page.js("(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); })()");
  assert.equal(await page.js(live), 0, 'at once when the page is hidden');
  await page.js('delete document.hidden; window.slow = 300');
  await page.click('#t .wui-icon-camera');
  await page.click('#t .wui-icon-camera'); // changed their mind while the browser was still asking
  await sleep(500);
  assert.deepEqual(await page.js(`[${live}, tracks.length > 3, document.querySelector('#t .wui-scan-panel').hidden]`), [0, true, true]);
  await page.js('window.slow = 0');
  await openCamera(page);
  await page.js("document.querySelector('#t').remove()");
  await page.until(`${live} === 0`, 1000);
});

check('scanner: a camera that is refused is said in words', 'codes', async (page) => {
  await scanning(page);
  await page.js("navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotAllowedError'); }");
  await page.click('#t .wui-icon-camera');
  await page.until("/was not allowed/.test(document.querySelector('#t .wui-scan-note').textContent)");
  assert.ok(await page.js("document.querySelector('#t .wui-scan-panel').hidden"));
});

check('the camera is allowed on /codes only, as the headers say', 'codes', async (page) => {
  assert.equal(await page.js("document.featurePolicy.allowsFeature('camera')"), true);
  assert.equal(await page.js("document.featurePolicy.allowsFeature('microphone')"), false);
});
check('where the headers forbid the camera the scanner says so and keeps the picture', 'parts', async (page) => {
  await page.js(STAND_INS);
  await page.html('<div id="t"><input data-wui="scanner" aria-label="Code"></div>');
  await page.until("!!document.querySelector('#t .wui-scan-note')?.textContent");
  assert.equal(await page.js("document.querySelector('#t .wui-scan-note').textContent"), 'This page does not allow the camera. Type the code, or use a picture.');
  assert.deepEqual(await page.js("[...document.querySelectorAll('#t .wui-scan-tools > button')].map((b) => b.title)"), ['Read from a picture']);
});

check('the gallery looks a typed code up on the server', 'codes', async (page) => {
  await page.until(codesReady);
  await page.js("document.querySelector('#code').focus()");
  for (const key of '4006381333931') await page.key(key);
  await page.key('Tab');
  await page.until("document.querySelector('[data-wui-live=product]').textContent === 'Marking pen: 18 kr.'");
});
}

{
// ── Data grid (data-wui="grid") ──
for (const path of ['data', 'data-json', 'data-server', 'data-partial', 'data-cells', 'data-tools', 'data-edit']) check(`no console or CSP complaints on /${path}`, path, async (page) => {
  await page.until("!!document.querySelector('.wui-data[data-wui-ready], [data-wui=grid][data-wui-ready]') && !document.querySelector('[aria-busy=true]')");
});

const firstColumn = (table, n = 1) => `[...document.querySelectorAll('${table} tbody tr:not([class*=wui-data-detail]) td:nth-child(${n})')].map((td) => td.textContent)`;
const type = (selector, value) => `(() => { const input = document.querySelector('${selector}'); input.value = ${JSON.stringify(value)}; input.dispatchEvent(new Event('input', { bubbles: true })); })()`;
const info = (scope = '') => `document.querySelector('${scope} .wui-data-info').textContent`;

check('grid from HTML: header sort, Shift for two, aria-sort, search, pages, size', 'data', async (page) => {
  await page.until("!!document.querySelector('#html-orders[data-wui-ready]')");
  assert.equal(await page.js(info()), '1–8 of 64');
  assert.equal(await page.js("document.querySelector('.wui-data-info').getAttribute('role')"), 'status');
  const head = (name) => `[...document.querySelectorAll('#html-orders thead th')].find((th) => th.textContent.startsWith('${name}'))`;
  await page.js(`${head('Customer')}.querySelector('button').click()`);
  assert.equal(await page.js(`${head('Customer')}.getAttribute('aria-sort')`), 'ascending');
  assert.equal(await page.js(`${firstColumn('#html-orders', 3)}[0]`), '<b>Ebbe</b> & Co', 'text stays text');
  await page.js(`${head('Amount')}.querySelector('button').dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }))`);
  await page.js(`${head('Amount')}.querySelector('button').dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }))`);
  const rows = await page.js("[...document.querySelectorAll('#html-orders tbody tr')].map((tr) => [tr.cells[2].textContent, Number(tr.cells[5].dataset.value)])");
  rows.forEach((row, i) => i && rows[i - 1][0] === row[0] && assert.ok(rows[i - 1][1] >= row[1], 'second level: largest first'));
  assert.deepEqual(await page.js("[...document.querySelectorAll('#html-orders th[aria-sort]')].length"), 1, 'aria-sort on the first level only');
  assert.match(await page.js(`${head('Amount')}.textContent`), /descending, sort level 2/);
  await page.js(type('.wui-data-search input', 'lund vejle'));
  await page.until(`${info()} !== '1–8 of 64'`);
  assert.ok(await page.js("[...document.querySelectorAll('#html-orders tbody tr')].every((tr) => /Lund/.test(tr.textContent) && /Vejle/.test(tr.textContent))"));
  await page.js(type('.wui-data-search input', 'nobody at all'));
  await page.until("!!document.querySelector('.wui-data-note')");
  assert.equal(await page.js(info()), 'Nothing found');
  await page.click('[data-go=unsearch]');
  await page.until(`${info()} === '1–8 of 64'`);
  await page.click('.wui-data-pages [data-step=right]');
  assert.equal(await page.js(info()), '9–16 of 64');
  assert.ok(await page.js("document.activeElement.matches('.wui-data-pages [data-step=right]')"), 'the focus stays on the button');
  await page.js("(() => { const s = document.querySelector('.wui-data-size select'); s.value = '32'; s.dispatchEvent(new Event('change', { bubbles: true })); })()");
  assert.equal(await page.js(info()), '1–32 of 64');
  assert.equal(await page.js("document.querySelectorAll('#html-orders tbody tr').length"), 32);
});

/** Waits until something has stopped moving: a click aimed at a gliding entry can hit its neighbour. */
async function still(page, selector) {
  let before;
  for (let i = 0; i < 40; i++) {
    const now = await page.js(`JSON.stringify(document.querySelector('${selector}').getBoundingClientRect())`);
    if (now === before) return;
    before = now;
    await page.js('new Promise((done) => setTimeout(done, 100))');
  }
}

check('grid: the sort menu adds levels and keeps the focus', 'data', async (page) => {
  await page.until("!!document.querySelector('#html-orders[data-wui-ready]')");
  await page.click('.wui-data-bar [popovertarget]');
  await page.until("!!document.querySelector('.wui-data-sortmenu:popover-open')");
  await still(page, '.wui-data-sortmenu');
  await page.click('.wui-data-sortmenu [data-sort-key="status false"]');
  await still(page, '.wui-data-sortmenu');
  await page.click('.wui-data-sortmenu [data-sort-key="amount true"]');
  assert.equal(await page.js("document.querySelector('.wui-data-count').textContent"), '2');
  assert.equal(await page.js("document.activeElement.dataset.sortKey"), 'amount true');
  assert.equal(await page.js("document.activeElement.getAttribute('aria-pressed')"), 'true');
  await page.key('Escape');
  await page.until("!document.querySelector('.wui-data-sortmenu:popover-open')");
});

check('grid: choosing across pages, the count, bulk and row actions by keyboard', 'data', async (page) => {
  await page.until("!!document.querySelector('#html-orders[data-wui-ready]')");
  await page.js("window.acts = []; addEventListener('wui:action', (e) => acts.push([e.detail.action, e.detail.keys.length, e.detail.bulk]))");
  await page.click('#html-orders thead input');
  assert.equal(await page.js("document.querySelector('.wui-data-selection strong').textContent"), '8 selected');
  await page.click('.wui-data-pages [data-step=right]');
  await page.click('#html-orders tbody input');
  assert.equal(await page.js("document.querySelector('.wui-data-selection strong').textContent"), '9 selected');
  assert.equal(await page.js("document.querySelectorAll('.wui-data input[type=hidden][name=order]').length"), 8, 'chosen rows on other pages still go with a form');
  await page.click('.wui-data-selection [data-go=all]');
  assert.equal(await page.js("document.querySelector('.wui-data-selection strong').textContent"), '64 selected');
  await page.click('[data-action=paid]');
  await page.click('.wui-data-selection [data-go=none]');
  assert.ok(await page.js("document.querySelector('.wui-data-selection').hidden"));
  await page.js("document.querySelector('#html-orders tbody .wui-data-more').focus()");
  await page.key('Enter');
  await page.until("document.activeElement.textContent === 'Edit'");
  await page.key('ArrowDown');
  assert.equal(await page.js('document.activeElement.textContent'), 'Send again');
  await page.key('Escape');
  await page.until("document.activeElement.matches('.wui-data-more')");
  await page.key('Enter');
  await page.key('Enter');
  assert.deepEqual(await page.js('acts'), [['paid', 64, true], ['edit', 1, false]]);
});

check('grid without JavaScript is the table itself', 'data', async (page) => {
  assert.equal(await page.js("document.querySelectorAll('#html-orders tbody tr').length"), 64);
  assert.ok(await page.js("!document.querySelector('.wui-data, [data-wui-ready]')"));
  assert.ok(await page.js("document.querySelector('[data-wui-bulk]').hidden"));
}, { script: false });

check('grid from JSON: load more, rows that arrive and change', 'data-json', async (page) => {
  await page.until("document.querySelectorAll('#json-orders tbody tr').length === 5");
  await page.click('.wui-data [data-go=more]');
  assert.equal(await page.js("document.querySelectorAll('#json-orders tbody tr').length"), 8);
  await page.click('[data-grid-demo=arrive]');
  await page.until(`${info()} === '9 of 9 shown'`);
  assert.equal(await page.js("document.querySelector('#json-orders tbody tr td').textContent"), '3109');
  assert.equal(await page.js("document.querySelector('#json-orders tr[data-key=\"3102\"] .wui-badge').textContent"), 'Packed');
  await page.js(`wui.live.set('demo.orders', JSON.stringify({ id: 3101, _remove: true }))`);
  await page.until(`${info()} === '8 of 8 shown'`);
});

check('grid: an endless list goes on while it is scrolled', 'data-json', async (page) => {
  const rows = "document.querySelector('[data-paging=scroll] tbody').rows.length";
  await page.until(`${rows} >= 12`);
  for (let i = 0; i < 20; i++) { await page.js('scrollTo(0, document.body.scrollHeight)'); await sleep(120); }
  await page.until(`${rows} === 140`);
});

check('grid: loading, empty, error with "Try again", and only text from data', 'data-json', async (page) => {
  await page.js("(() => { let n = 0; wui.answerFor('/t/list', () => new Promise((done) => setTimeout(() => done(++n === 1 ? new Response('', { status: 500 }) : new Response(JSON.stringify([['<img src=x onerror=alert(1)>', 'javascript:alert(1)']]))), 300))); wui.answerFor('/t/none', () => Promise.resolve(new Response('[]'))); })()");
  await page.html('<div><table class="wui-table" id="t-err" data-wui="grid" data-src="/t/list"><thead><tr><th data-field="0">Name</th><th data-field="1" data-type="link">Link</th></tr></thead></table><table class="wui-table" id="t-none" data-wui="grid" data-src="/t/none" data-empty="No orders yet"><thead><tr><th data-field="a">A</th></tr></thead></table></div>');
  await page.until("!!document.querySelector('#t-err .wui-data-ghost') && document.querySelector('#t-err').getAttribute('aria-busy') === 'true'");
  await page.until("!!document.querySelector('#t-err .wui-data-note [data-go=retry]')");
  await page.until("document.querySelector('#t-none .wui-data-note')?.textContent === 'No orders yet'");
  await page.click('#t-err [data-go=retry]');
  await page.until("document.querySelector('#t-err tbody td')?.textContent.startsWith('<img')");
  assert.ok(await page.js("!document.querySelector('#t-err img, #t-err a')"), 'no markup and no script address from data');
}, { allow: /could not be loaded|500/ });

check('grid from the server: the question, debounce, late answers, address and back', 'data-server', async (page) => {
  await page.until("document.querySelectorAll('#server-orders tbody tr').length === 10");
  await page.js("(() => { const real = fetch; window.asked = []; window.fetch = (url, options) => { asked.push(new URL(url).search); const slow = new URL(url).searchParams.get('q') === 'slow'; return new Promise((go) => setTimeout(go, slow ? 900 : 0)).then(() => real(url, slow ? { ...options, signal: undefined } : options)); }; })()");
  await page.click('.wui-data-pages [data-step=right]');
  await page.until(`${info()} === '11–20 of 1,248'`);
  assert.equal(await page.js('asked.at(-1)'), '?page=2&size=10&sort=&q=');
  assert.equal(await page.js('location.search.includes("page=2")'), true);
  await page.js('asked.length = 0');
  for (const word of ['l', 'lu', 'lun', 'lund']) await page.js(type('.wui-data-search input', word));
  await page.until(`${info()} !== '11–20 of 1,248' && !document.querySelector('[data-busy]') && asked.length > 0`);
  await sleep(200);
  assert.deepEqual(await page.js('asked'), ['?page=1&size=10&sort=&q=lund'], 'one question, when the typing stops');
  await page.js(type('.wui-data-search input', 'slow'));
  await sleep(450);
  await page.js(type('.wui-data-search input', 'café'));
  await page.until("!document.querySelector('[data-busy]') && [...document.querySelectorAll('#server-orders tbody tr')].every((tr) => tr.textContent.includes('Café'))");
  await sleep(900);
  assert.ok(await page.js("document.querySelector('#server-orders tbody').textContent.includes('Café')"), 'the late answer is ignored');
  await page.js("history.back()");
  await page.until(`${info()} === '1–10 of 1,248' && document.querySelector('.wui-data-search input').value === ''`);
});

check('grid: the server lists what may be asked', 'data-server', async (page) => {
  const answer = await page.js("fetch('/grid/orders?sort=password,-AMOUNT,amount&size=100000&page=99999&q=' + 'x'.repeat(5000)).then((r) => r.json())");
  assert.equal(answer.pagination.pageSize, 100);
  assert.equal(answer.pagination.page, 1);
  const top = await page.js("fetch('/grid/orders?sort=password,-AMOUNT&size=3').then((r) => r.json())");
  assert.ok(top.items[0].amount >= top.items[1].amount && top.items[1].amount >= top.items[2].amount);
});

check('grid: the view is remembered', 'data-server', async (page) => {
  await page.until("document.querySelectorAll('#server-orders tbody tr').length === 10");
  await page.js("[...document.querySelectorAll('#server-orders thead button')].find((b) => b.textContent.startsWith('Customer')).click()");
  await page.until("!document.querySelector('[data-busy]')");
  await page.open((await page.js('location.origin')) + '/data-server');
  await page.until("document.querySelector('#server-orders th[aria-sort=ascending]')?.textContent.startsWith('Customer')");
});

check('grid with rows as HTML from the server', 'data-partial', async (page) => {
  const rows = "document.querySelectorAll('.wui-data tbody tr').length";
  await page.until(`${rows} === 10 && !document.querySelector('[data-busy]')`);
  assert.equal(await page.js("[...document.querySelectorAll('.wui-data tbody td')].some((td) => td.textContent === '<b>Ebbe</b> & Co') && !document.querySelector('.wui-data tbody b')"), true);
  await page.click('.wui-data tbody input');
  await page.click('.wui-data [data-go=more]');
  await page.until(`${rows} === 20`);
  assert.equal(await page.js("document.querySelector('.wui-data tbody input').checked"), true);
  await page.js("[...document.querySelectorAll('.wui-data thead button')].find((b) => b.textContent.startsWith('Amount')).click()");
  await page.until(`${rows} === 10 && document.querySelector('.wui-data tbody td.wui-end').textContent === '250.00'`);
});

check('grid cell types', 'data-cells', async (page) => {
  await page.until("document.querySelectorAll('.wui-data tbody tr').length === 6");
  for (const selector of ['img.wui-data-picture', '.wui-avatar', '.wui-badge.wui-success', '.wui-data-mark[role=img][aria-label]', 'progress[aria-label]', 'a[href="#job-1"]', '.wui-colored', 'time[datetime]', '.wui-data-more[aria-haspopup=menu]']) assert.ok(await page.js(`!!document.querySelector('.wui-data tbody ${selector.replaceAll("'", "\\'")}')`), selector);
  await page.until("[...document.querySelectorAll('.wui-data-picture')].every((img) => img.complete && img.naturalWidth > 0)");
});

check('grid: taking data-wui away gives the table back', 'data', async (page) => {
  await page.until("!!document.querySelector('#html-orders[data-wui-ready]')");
  await page.js("document.querySelector('#html-orders').dataset.wui = 'none'");
  await page.until("!document.querySelector('.wui-data')");
  assert.equal(await page.js("document.querySelectorAll('#html-orders tbody tr').length"), 64);
  assert.equal(await page.js("document.querySelectorAll('#html-orders thead th').length"), 7);
  assert.deepEqual(await page.js("[...document.querySelectorAll('#html-orders .wui-data-sort, #html-orders .wui-data-more, #html-orders input')].map((e) => e.outerHTML).slice(0, 4)"), []);
});

check('grid on a phone: cards, and less important columns under their row', 'data', async (page) => {
  await page.until("!!document.querySelector('#html-orders[data-wui-ready]')");
  assert.equal(await page.js("getComputedStyle(document.querySelector('#html-orders tbody tr')).display"), 'grid');
  assert.equal(await page.js("document.querySelector('#html-orders tbody td[data-label=Customer]').getAttribute('role')"), 'cell');
  await page.open((await page.js('location.origin')) + '/data-server');
  await page.until("document.querySelectorAll('#server-orders tbody tr').length === 10");
  assert.equal(await page.js("getComputedStyle(document.querySelector('#server-orders td.wui-data-less')).display"), 'none');
  await page.click('#server-orders .wui-data-toggle button');
  assert.equal(await page.js("document.querySelector('#server-orders .wui-data-toggle button').getAttribute('aria-expanded')"), 'true');
  assert.match(await page.js("document.querySelector('#server-orders .wui-data-detail').textContent"), /City.*Status.*Amount.*Ordered/);
}, { width: 360, height: 780, touch: true });

for (const path of ['data', 'data-json', 'data-server', 'data-partial', 'data-cells', 'data-tools', 'data-edit']) check(`320 px wide: /${path} fits in all themes`, path, async (page) => {
  await page.until("!!document.querySelector('.wui-data') && !document.querySelector('[aria-busy=true]')");
  const wide = await page.js(`(() => { const r = []; for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dataset.wuiTheme = t; if (document.documentElement.scrollWidth > innerWidth) r.push(t + ' ' + document.documentElement.scrollWidth); } return r; })()`);
  assert.deepEqual(wide, []);
}, { width: 320, height: 700, touch: true });

check('grid: 100,000 rows stay smooth', 'data-json', async (page) => {
  await page.click('[data-grid-demo=big]');
  await page.until("/100,000 rows made/.test(document.querySelector('[data-grid-demo-time]').textContent)", 20000);
  const load = await page.js("Number(/shown in (\\d+) ms/.exec(document.querySelector('[data-grid-demo-time]').textContent)[1])");
  const times = await page.js(`(async () => {
    const table = document.querySelector('[data-grid-demo-place] table');
    const box = table.closest('.wui-data');
    const paint = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
    const timed = async (run) => { await paint(); const from = performance.now(); run(); table.offsetHeight; return Math.round(performance.now() - from); };
    const sort = (name) => () => [...table.querySelectorAll('thead button')].find((b) => b.textContent.startsWith(name)).click();
    const result = {
      'first sort by number': await timed(sort('Value')), 'again, the other way': await timed(sort('Value')),
      'first sort by words': await timed(sort('Station')), 'first sort by date': await timed(sort('Measured')),
      'another page': await timed(() => box.querySelector('[data-step=right]').click()), 'last page': await timed(() => box.querySelector('[data-step=next]').click()),
      'choose all 100,000': await timed(() => { box.querySelector('thead input').click(); box.querySelector('[data-go=all]').click(); })
    };
    const search = async (text) => { const from = performance.now(); const done = new Promise((go) => box.addEventListener('wui:grid', go, { once: true })); const input = box.querySelector('input[type=search]'); input.value = text; input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await done; table.offsetHeight; return Math.round(performance.now() - from); };
    result['first search (builds the text)'] = await search('odense');
    result['next search'] = await search('odense 41');
    result.rows = table.tBodies[0].rows.length;
    result.nodes = box.getElementsByTagName('*').length;
    return result;
  })()`);
  const { rows, nodes, ...ms } = times;
  assert.equal(rows, 10, 'only the page is drawn');
  assert.ok(nodes < 400, `${nodes} elements`);
  assert.ok(load < 4000, `load ${load} ms`);
  for (const [what, time] of Object.entries(ms)) assert.ok(time < 1500, `${what}: ${time} ms`);
  return `made, read, shown ${load} ms; ` + Object.entries(ms).map(([what, time]) => `${what} ${time} ms`).join(', ');
}, { alone: true });

// ── Hard cases ──
const made = (id, attributes, head, rows = '') => `<table class="wui-table" id="${id}" data-wui="grid" ${attributes}><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`;
const ready = (page, id) => page.until(`!!document.querySelector('#${id}[data-wui-ready]')`);
const count = (id) => `document.querySelectorAll('#${id} tbody tr:not(.wui-data-note, .wui-data-ghost, .wui-data-detail)').length`;
const infoOf = (id) => `document.querySelector('#${id}').closest('.wui-data').querySelector('.wui-data-info').textContent`;
// A made server: window.q holds the questions; "cap" is its largest page.
const server = (path, { total = 60, cap = 100, id = true, wait = 0 } = {}) => `(() => { window.q = []; window.fail = false; wui.answerFor('${path}', (url) => { const p = url.searchParams; q.push(url.search); const size = Math.min(${cap}, +p.get('size')); const page = +p.get('page'); const items = Array.from({ length: ${total} }, (_, i) => (${id} ? { id: i + 1, name: 'row ' + (i + 1) } : { name: 'row ' + (i + 1) })).slice((page - 1) * size, page * size); return new Promise((go) => setTimeout(() => go(fail ? new Response('', { status: 500 }) : new Response(JSON.stringify({ items, pagination: { page, pageSize: size, totalItems: ${total} } }))), ${wait})); }); })()`;

check('grid: odd values do not stop the table', '', async (page) => {
  await page.js(`wui.answerFor('/t/odd', () => Promise.resolve(new Response('[{"id":1,"a":{"toString":null},"d":1e20,"g":1e20}, null, 5, "x", {"id":2,"a":[{"toString":1}]}]')))`);
  await page.html(made('odd', 'data-src="/t/odd"', '<th data-field="a">A</th><th data-field="d" data-type="date">D</th><th data-field="g" data-type="date" data-format="ago">G</th>'));
  await page.until(`${infoOf('odd')} === '1–2 of 2'`);
  await page.js("[...document.querySelectorAll('#odd thead button')].forEach((b) => b.click())");
  assert.equal(await page.js(count('odd')), 2);
}, { allow: /could not be loaded|404/ });

check('grid: a "nothing here" row of the page is not a row', '', async (page) => {
  await page.html(made('nil', '', '<th>A</th><th>B</th>', '<tr><td colspan="2">No orders</td></tr>'));
  await ready(page, 'nil');
  assert.equal(await page.js(infoOf('nil')), 'No data yet');
});

check('grid: rows the page adds, then a refresh, are kept; removing gives the page its own rows', '', async (page) => {
  await page.html(made('own', '', '<th>A</th>', '<tr><td>one</td></tr><tr><td>two</td></tr>'));
  await ready(page, 'own');
  await page.js("(() => { const t = document.querySelector('#own'); t.tBodies[0].insertRow().insertCell().textContent = 'three'; t.dispatchEvent(new Event('wui:refresh')); })()");
  assert.equal(await page.js(count('own')), 3);
  await page.js("document.querySelector('#own tbody tr').remove()");
  await page.until(`${count('own')} === 2`);
  await page.js("document.querySelector('#own').dataset.wui = 'none'");
  await page.until("!document.querySelector('#own').closest('.wui-data')");
  assert.deepEqual(await page.js("[...document.querySelector('#own').tBodies[0].rows].map((r) => r.textContent)"), ['two', 'three']);
  await page.js("document.querySelector('#own').dataset.wui = 'grid'");
  await page.until("!!document.querySelector('#own')?.closest('.wui-data')");
  assert.equal(await page.js(count('own')), 2);
});

check('grid: chosen rows still go with the form when nothing is found, and a reset clears them', '', async (page) => {
  await page.html('<form id="f">' + made('frm', 'data-select data-name="pick" data-page-size="2"', '<th>A</th>', '<tr data-key="1"><td>one</td></tr><tr data-key="2"><td>two</td></tr><tr data-key="3"><td>three</td></tr>') + '<button type="reset">r</button></form>');
  await ready(page, 'frm');
  await page.click('#frm tbody input');
  await page.js(type('#f input[type=search]', 'zzz'));
  await page.until(`${infoOf('frm')} === 'Nothing found'`);
  assert.deepEqual(await page.js("new FormData(document.querySelector('#f')).getAll('pick')"), ['1']);
  await page.js(type('#f input[type=search]', ''));
  await page.click('#f [type=reset]');
  await page.until("document.querySelector('#f .wui-data-selection').hidden");
  assert.deepEqual(await page.js("new FormData(document.querySelector('#f')).getAll('pick')"), []);
});

check('grid: a row added and removed in one go stays away; focus survives a live change', '', async (page) => {
  await page.js(`wui.answerFor('/t/lv', () => Promise.resolve(new Response('[{"id":1,"a":"one"}]')))`);
  await page.html(made('lv', 'data-live="t.lv" data-src="/t/lv"', '<th data-field="a" data-title>A</th><th data-type="actions"><template><button data-action="x">X</button></template></th>'));
  await page.until(`${infoOf('lv')} === '1–1 of 1'`);
  await page.js("document.querySelector('#lv .wui-data-more').focus()");
  await page.js(`wui.live.set('t.lv', JSON.stringify([{ id: 2, a: 'two' }, { id: 2, _remove: true }, { id: 1, a: 'uno' }]))`);
  await page.until("document.querySelector('#lv tbody td').textContent === 'uno'");
  assert.equal(await page.js(count('lv')), 1);
  assert.ok(await page.js("document.activeElement.matches('#lv .wui-data-more')"), 'focus stays');
}, { allow: /could not be loaded|404/ });

check('grid server: rows without an id load more and are chosen one by one', '', async (page) => {
  await page.js(server('/t/noid', { id: false }));
  await page.html(made('noid', 'data-src="/t/noid" data-mode="server" data-select data-paging="more" data-page-size="10"', '<th data-field="name">Name</th>'));
  await page.until(`${count('noid')} === 10`);
  await page.click('#noid tbody input');
  await page.js("document.querySelector('#noid').closest('.wui-data').querySelector('[data-go=more]').click()");
  await page.until(`${count('noid')} === 20`);
  assert.equal(await page.js("document.querySelectorAll('#noid tbody input:checked').length"), 1);
  await page.js("[...document.querySelectorAll('#noid thead button')][0].click()");
  await page.until(`${count('noid')} === 10 && !document.querySelector('#noid[aria-busy]')`);
  assert.equal(await page.js("document.querySelectorAll('#noid tbody input:checked').length"), 0, 'another row is not chosen by its place');
});

check('grid server: a reload of a grown list past the largest page keeps every row', '', async (page) => {
  await page.js(server('/t/cap', { total: 60, cap: 20 }));
  await page.html(made('cap', 'data-src="/t/cap" data-mode="server" data-paging="more" data-page-size="10"', '<th data-field="name">Name</th>'));
  for (let n = 10; n <= 50; n += 10) {
    await page.until(`${count('cap')} === ${n} && !document.querySelector('#cap[aria-busy]')`);
    if (n < 50) await page.js("document.querySelector('#cap').closest('.wui-data').querySelector('[data-go=more]').click()");
  }
  await page.js("document.querySelector('#cap').dispatchEvent(new Event('wui:reload'))");
  await sleep(300);
  assert.equal(await page.js(count('cap')), 50);
  assert.equal(await page.js("new Set([...document.querySelectorAll('#cap tbody tr')].map((r) => r.textContent)).size"), 50);
});

check('grid server: a smaller largest page counts the pages right; a failing quiet reload keeps the rows', '', async (page) => {
  await page.js(server('/t/small', { total: 60, cap: 20 }));
  await page.html(made('small', 'data-src="/t/small" data-mode="server" data-page-size="50" data-sizes="10 50"', '<th data-field="name">Name</th>'));
  await page.until(`${infoOf('small')} === '1–20 of 60'`);
  assert.equal(await page.js("document.querySelector('#small').closest('.wui-data').querySelector('[data-step=next]').dataset.page"), '3');
  await page.js("(() => { fail = true; document.querySelector('#small').dispatchEvent(new Event('wui:reload')); })()");
  await sleep(300);
  assert.equal(await page.js(count('small')), 20);
}, { allow: /could not be loaded|500/ });

check('grid server: a server that repeats itself is not asked for ever', '', async (page) => {
  await page.js(`(() => { window.n = 0; wui.answerFor('/t/same', () => { n++; return Promise.resolve(new Response('{"items":[{"id":1,"name":"a"}],"total":99}')); }); })()`);
  await page.html(made('same', 'data-src="/t/same" data-mode="server" data-paging="scroll"', '<th data-field="name">Name</th>'));
  await page.js("document.querySelector('#same').scrollIntoView()");
  await sleep(900);
  assert.ok(await page.js('n <= 2'), 'asked ' + await page.js('n') + ' times');
});

check('grid server: news that keeps coming still gets a reload', '', async (page) => {
  await page.js(server('/t/news', { wait: 100 }));
  await page.html(made('news', 'data-src="/t/news" data-mode="server" data-live="t.news"', '<th data-field="name">Name</th>'));
  await page.until(`${count('news')} === 10`);
  await page.js("(() => { q.length = 0; let n = 0; window.tick = setInterval(() => wui.live.set('t.news', String(++n)), 100); })()");
  await sleep(1600);
  const asked = await page.js('(clearInterval(tick), q.length)');
  assert.ok(asked >= 2 && asked <= 5, `asked ${asked} times`);
});

check('grid server: a page pressed while typing is not thrown away; no search field, no crash', '', async (page) => {
  await page.js(server('/t/type'));
  await page.html(made('typ', 'data-src="/t/type" data-mode="server" data-page-size="10"', '<th data-field="name">Name</th>'));
  await page.until(`${count('typ')} === 10`);
  await page.js("(() => { q.length = 0; const box = document.querySelector('#typ').closest('.wui-data'); const i = box.querySelector('input[type=search]'); i.value = 'r'; i.dispatchEvent(new Event('input', { bubbles: true })); box.querySelector('[data-step=right]').click(); })()");
  await sleep(600);
  assert.deepEqual(await page.js('q'), ['?page=2&size=10&sort=&q=r']);
});

check('grid: a button in the row detail works, copies carry no name', '', async (page) => {
  await page.html(made('det', '', '<th data-title>A</th><th data-less>B</th><th data-less data-type="actions"><template><button data-action="x">X</button></template></th>', '<tr data-key="7"><td>a</td><td><input name="n" id="nn" value="1"></td><td></td></tr>'));
  await ready(page, 'det');
  await page.click('#det .wui-data-toggle button');
  assert.equal(await page.js("document.querySelectorAll('#det [name=n]').length"), 1);
  await page.click('#det .wui-data-detail .wui-data-more');
  await page.until("document.activeElement.textContent === 'X'");
}, { width: 360, height: 780 });

check('grid server: hostile questions to the real helper', 'data-server', async (page) => {
  for (const query of ['page=-5&size=-1', 'page=abc&size=1e9', 'page=99999999999999999999&size=0', 'sort=-,__proto__,constructor,;drop&q=%00%01', 'q=' + 'a'.repeat(99) + '%F0%9F%98%80', 'page=2&page=3&size=&sort=&q[]=1']) {
    const [status, size, page_] = await page.js(`fetch('/grid/orders?${query}').then(async (r) => { const j = await r.json(); return [r.status, j.pagination.pageSize, j.pagination.page]; })`);
    assert.equal(status, 200, query);
    assert.ok(size >= 1 && size <= 100 && page_ >= 1, query);
  }
  assert.equal(await page.js("fetch('/grid/rows?q=%3Cscript%3E&page=-1').then((r) => r.status)"), 200);
});

check('grid: two on a page and right to left', 'data', async (page) => {
  await ready(page, 'html-orders');
  await page.html(made('second', 'data-page-size="1"', '<th>A</th>', '<tr><td>one</td></tr><tr><td>two</td></tr>'));
  await ready(page, 'second');
  await page.js("document.querySelector('#second').closest('.wui-data').querySelector('[data-step=right]').click()");
  assert.equal(await page.js(infoOf('second')), '2–2 of 2');
  assert.equal(await page.js(infoOf('html-orders')), '1–8 of 64');
  await page.js("document.documentElement.dir = 'rtl'");
  await sleep(200);
  assert.ok(await page.js('document.documentElement.scrollWidth <= innerWidth'));
}, { width: 360, height: 780 });

for (const path of ['data', 'data-cells', 'data-tools']) check(`grid: no sideways scroll at 1360 px on /${path} in all themes`, path, async (page) => {
  await page.until("!!document.querySelector('.wui-data tbody tr td') && !document.querySelector('[aria-busy=true]')");
  const wide = await page.js(`(async () => { const r = []; for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dataset.wuiTheme = t; await new Promise((done) => setTimeout(done, 60)); const s = document.querySelector('.wui-data-scroll'); if (s.scrollWidth > s.clientWidth + 1) r.push(t + ' ' + (s.scrollWidth - s.clientWidth)); } return r; })()`);
  assert.deepEqual(wide, []);
}, { width: 1360, height: 900 });

check('grid: pictures keep their shape in all themes', 'data-cells', async (page) => {
  await page.until("!!document.querySelector('.wui-data-picture')");
  const thin = await page.js(`(async () => { const r = []; for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dataset.wuiTheme = t; await new Promise((done) => setTimeout(done, 60)); const w = document.querySelector('.wui-data-picture').getBoundingClientRect().width; if (w < 40) r.push(t + ' ' + w); } return r; })()`);
  assert.deepEqual(thin, []);
}, { width: 1360, height: 900 });

check('grid: an empty list says it once; no rows, nothing to choose; skip marks turn in right to left', 'data', async (page) => {
  await ready(page, 'html-orders');
  await page.js("document.documentElement.dir = 'rtl'");
  assert.equal(await page.js("getComputedStyle(document.querySelector('.wui-data-pages [data-step=next]'), '::before').scale"), '-1 1');
  await page.js(type('.wui-data-search input', 'qqqq'));
  await page.until("!!document.querySelector('.wui-data-note')");
  assert.ok(await page.js("document.querySelector('.wui-data-info').classList.contains('wui-sr') && document.querySelector('.wui-data-info').getBoundingClientRect().width <= 1"));
  assert.ok(await page.js("document.querySelector('#html-orders thead input').disabled"));
});

// ── Data grid tools: filters, columns, totals, export, views ──
const invoices = '#tool-invoices';
const box = (id) => `document.querySelector('${id}').closest('.wui-data')`;
const column = (id, field) => `[...document.querySelectorAll('${id} tbody tr[data-key], ${id} tbody tr:not([class])')].map((tr) => tr.cells[[...document.querySelector('${id}').tHead.rows[0].cells].findIndex((th) => th.textContent.startsWith('${field}'))].textContent)`;
const names = (id) => `[...document.querySelector('${id}').tHead.rows[0].cells].filter((th) => th.checkVisibility()).map((th) => th.textContent.trim()).filter(Boolean)`;
const openTool = async (page, id, tool) => {
  await page.js(`${box(id)}.querySelector('button[data-tool=${tool}]').click()`);
  await page.until(`!!${box(id)}.querySelector('.wui-data-${tool}:popover-open')`);
};
const filter = (id, field, at, value) => `(() => { const input = ${box(id)}.querySelectorAll('.wui-data-filters fieldset[data-field="${field}"] input')[${at}]; input.value = ${JSON.stringify(value)}; input.dispatchEvent(new Event('input', { bubbles: true })); })()`;
const toolsReady = (page) => page.until(`!!document.querySelector('${invoices}[data-wui-ready] tbody tr[data-key]')`);
const columnButton = (act, field) => `${box(invoices)}.querySelector('.wui-data-columns [data-key="${act} ${field}"]')`;
// What a download holds, instead of a file on disk.
const catchFiles = (page) => page.js("(() => { window.files = []; const real = URL.createObjectURL; URL.createObjectURL = (blob) => { blob.text().then((text) => files.push({ type: blob.type, text })); return real(blob); }; HTMLAnchorElement.prototype.click = function () { window.fileName = this.download; }; navigator.clipboard.writeText = async (text) => { window.copiedText = text; }; })()");
const exportAs = async (page, id, format) => {
  await openTool(page, id, 'export');
  await page.js(`${box(id)}.querySelector('[data-format=${format}]').click()`);
};

check('grid filters: words, number range, date range and choices, chips, totals, and nothing left', 'data-tools', async (page) => {
  await toolsReady(page);
  const info_ = infoOf('tool-invoices');
  const foot = `document.querySelector('${invoices} tfoot').textContent`;
  assert.equal(await page.js(info_), '1–6 of 10');
  assert.match(await page.js(foot), /Count 10.*Sum 67,900\.50.*Average 8\.1/);
  await openTool(page, invoices, 'filters');
  assert.equal(await page.js('document.activeElement.getAttribute("aria-label")'), 'Invoice', 'the focus goes into the panel');
  await page.js(filter(invoices, 'customer', 0, 'NOR'));
  await page.until(`${info_} === '1–2 of 2'`);
  await page.js(filter(invoices, 'customer', 0, ''));
  await page.js(filter(invoices, 'amount', 0, '1,990'));
  await page.js(filter(invoices, 'amount', 1, '12400'));
  await page.until(`${info_} === '1–5 of 5'`);
  await page.js(filter(invoices, 'date', 0, '2026-11-09'));
  await page.js(filter(invoices, 'date', 1, '2026-12-04'));
  await page.until(`${info_} === '1–3 of 3'`);
  await page.js(`document.querySelector('.wui-data-filters:popover-open input[value=open]').click()`);
  await page.until(`${info_} === '1–2 of 2'`);
  assert.deepEqual(await page.js(column(invoices, 'Invoice')), ['F-102', 'F-106']);
  assert.match(await page.js(foot), /Count 2.*Sum 11,300\.50/, 'totals are of the filtered rows');
  assert.equal(await page.js(`${box(invoices)}.querySelector('[data-tool=filters] .wui-data-count').textContent`), '3');
  assert.deepEqual(await page.js(`[...${box(invoices)}.querySelectorAll('.wui-data-chip')].map((c) => c.textContent)`), ['Amount: 1,990 – 12,400', 'Sent: 2026-11-09 – 2026-12-04', 'Status: Open']);
  await page.key('Escape');
  await page.click('.wui-data-chips [data-field=amount]');
  await page.until(`${info_} === '1–3 of 3' && ${box(invoices)}.querySelectorAll('.wui-data-chip').length === 2`);
  assert.equal(await page.js('document.activeElement.dataset.field'), 'date', 'the focus goes to the next chip');
  await openTool(page, invoices, 'filters');
  assert.equal(await page.js(`${box(invoices)}.querySelector('.wui-data-filters [data-field=date] input').value`), '2026-11-09', 'the panel says what is filtered');
  await page.js(filter(invoices, 'customer', 0, 'nobody at all'));
  await page.until(`!!document.querySelector('${invoices} .wui-data-note [data-go=unfilter]')`);
  assert.equal(await page.js(info_), 'Nothing found');
  assert.ok(await page.js(`document.querySelector('${invoices} tfoot tr').hidden`), 'no totals of nothing');
  await page.key('Escape');
  await page.click(`${invoices} [data-go=unfilter]`);
  await page.until(`${info_} === '1–6 of 10'`);
});

check('grid filters on a table written as HTML: values, not words', '', async (page) => {
  await page.html(made('hf', 'data-filter', '<th>Name</th><th data-type="money">Amount</th><th data-type="date">Day</th><th data-type="badge" data-format="a:success:Yes, b:danger:No">Ok</th>', '<tr><td>x</td><td data-value="1200">1,200.00</td><td><time datetime="2026-03-04T10:00">4 Mar</time></td><td>Yes</td></tr><tr><td>y</td><td data-value="90">90.00</td><td><time datetime="2026-03-05">5 Mar</time></td><td>No</td></tr><tr><td>z</td><td></td><td></td><td></td></tr>'));
  await ready(page, 'hf');
  await openTool(page, '#hf', 'filters');
  await page.js(filter('#hf', '1', 1, '100'));
  await page.until(`${infoOf('hf')} === '1–1 of 1' && document.querySelector('#hf tbody td').textContent === 'y'`);
  await page.js(filter('#hf', '1', 1, ''));
  await page.js(filter('#hf', '2', 1, '2026-03-04'));
  await page.until(`${infoOf('hf')} === '1–1 of 1' && document.querySelector('#hf tbody td').textContent === 'x'`);
  await page.js(filter('#hf', '2', 1, ''));
  await page.js(`document.querySelector('.wui-data-filters:popover-open input[value=b]').click()`);
  await page.until(`${infoOf('hf')} === '1–1 of 1' && document.querySelector('#hf tbody td').textContent === 'y'`);
});

check('grid filters with a server: the question, the address, its totals, and hostile values', 'data-tools', async (page) => {
  const id = '#tool-orders';
  await page.until(`document.querySelectorAll('${id} tbody tr[data-key]').length === 8`);
  await page.js('(() => { const real = fetch; window.asked = []; window.fetch = (url, options) => { asked.push(decodeURIComponent(new URL(url).search)); return real(url, options); }; })()');
  await openTool(page, id, 'filters');
  await page.js(filter(id, 'customer', 0, 'lund'));
  await page.js(filter(id, 'amount', 0, '1,000.5'));
  await page.js(`document.querySelector('.wui-data-filters:popover-open input[value=open]').click()`);
  await page.js(`document.querySelector('.wui-data-filters:popover-open input[value=paid]').click()`);
  await page.js(filter(id, 'date', 1, '2026-12-01'));
  await page.until(`asked.at(-1)?.includes('f.date') && !${box(id)}.hasAttribute('data-busy')`);
  assert.equal(await page.js('asked.at(-1)'), '?page=1&size=8&sort=&q=&f.customer=lund&f.amount=1000.5..&f.status=open,paid&f.date=..2026-12-01');
  const rows = await page.js(`[...document.querySelectorAll('${id} tbody tr')].map((tr) => tr.textContent)`);
  assert.ok(rows.length && rows.every((row) => /Lund/.test(row) && /Open|Paid/.test(row)));
  for (const part of ['o.f.customer=lund', 'o.f.amount=1000.5..', 'o.f.status=open,paid']) assert.ok((await page.js('decodeURIComponent(location.search)')).includes(part), part);
  assert.match(await page.js(`document.querySelector('${id} tfoot').textContent`), /Sum [\d,]+\.\d\d/);
  await page.open(await page.js('location.href'));
  await page.until(`document.querySelectorAll('${box(id).includes('x') ? '' : ''}${id} tbody tr[data-key]').length > 0 && ${box(id)}.querySelectorAll('.wui-data-chip').length === 4`);
  await page.open((await page.js('location.origin')) + '/data-tools?o.f.amount=1e9..x&o.f.status=bogus&o.f.password=a&o.f.date=yesterday..');
  await page.until(`document.querySelectorAll('${id} tbody tr[data-key]').length === 8`);
  assert.equal(await page.js(`${box(id)}.querySelectorAll('.wui-data-chip').length`), 0);
  const answer = await page.js("fetch('/grid/orders?f.amount=a..b&f.date=2026-13-01..&f.status=%27%3Bdrop&f.customer=%00').then((r) => r.json())");
  assert.equal(answer.pagination.totalItems, 1248);
});

check('grid columns: show, move, pin and widen by keyboard and pointer, remembered, and put back', 'data-tools', async (page) => {
  await toolsReady(page);
  const start = ['Invoice', 'Customer', 'Status', 'City', 'Amount', 'Hours', 'Sent'];
  assert.deepEqual(await page.js(names(invoices)), start);
  await openTool(page, invoices, 'columns');
  await page.js(`${columnButton('show', 'city')}.click()`);
  assert.deepEqual(await page.js(names(invoices)), start.filter((n) => n !== 'City'));
  assert.equal(await page.js(`document.querySelectorAll('${invoices} tbody tr:first-child td:not(.wui-data-off)').length`), 6);
  await page.js(`${columnButton('earlier', 'amount')}.focus()`);
  await page.key('Enter');
  await page.key('Enter');
  assert.deepEqual(await page.js(names(invoices)), ['Invoice', 'Customer', 'Amount', 'Status', 'Hours', 'Sent']);
  assert.equal(await page.js('document.activeElement.dataset.key'), 'earlier amount', 'the focus stays');
  assert.equal(await page.js(`document.querySelector('${invoices} tbody tr:first-child').cells[2].textContent`), '12,400.00');
  assert.match(await page.js(`document.querySelector('${invoices} tfoot tr').cells[2].textContent`), /Sum/, 'the totals move along');
  await page.js(`${columnButton('end', 'customer')}.click()`);
  assert.deepEqual(await page.js(names(invoices)), ['Invoice', 'Amount', 'Status', 'Hours', 'Sent', 'Customer']);
  await page.key('Escape');
  // Narrower than its place: the pinned columns stay while the others are scrolled.
  await page.js(`(() => { const s = ${box(invoices)}.querySelector('.wui-data-scroll'); s.style.width = '420px'; })()`);
  await sleep(200);
  const where = (n) => `document.querySelector('${invoices} thead tr').cells[${n}].getBoundingClientRect().x`;
  await page.until(`document.querySelector('${invoices} thead th').classList.contains('wui-data-pin')`);
  const before = await page.js(`[${where(0)}, ${where(6)}, ${where(2)}]`);
  await page.js(`${box(invoices)}.querySelector('.wui-data-scroll').scrollLeft = 60`);
  const after = await page.js(`[${where(0)}, ${where(6)}, ${where(2)}]`);
  assert.ok(Math.abs(after[0] - before[0]) < 2 && Math.abs(after[1] - before[1]) < 2 && before[2] - after[2] > 40, `${before} then ${after}`);
  await page.js(`(() => { const s = ${box(invoices)}.querySelector('.wui-data-scroll'); s.scrollLeft = 0; s.style.width = ''; })()`);
  const wide = `document.querySelector('${invoices} thead tr').cells[1].offsetWidth`;
  const was = await page.js(wide);
  await page.js(`document.querySelector('${invoices} thead tr').cells[1].querySelector('[role=separator]').focus()`);
  for (let i = 0; i < 4; i++) await page.key('ArrowRight');
  assert.ok((await page.js(wide)) >= was + 50, `${was} to ${await page.js(wide)}`);
  const now = Number(await page.js('document.activeElement.getAttribute("aria-valuenow")'));
  assert.ok(now <= (await page.js(wide)) && now > was, `${now}`);
  const handle = await page.js('(() => { const r = document.activeElement.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()');
  const mouse = (type, x) => page.call('Input.dispatchMouseEvent', { type, x, y: handle[1], button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  const wider = await page.js(wide);
  await mouse('mousePressed', handle[0]);
  await mouse('mouseMoved', handle[0] - 40);
  await mouse('mouseReleased', handle[0] - 40);
  assert.ok(Math.abs((await page.js(wide)) - (wider - 40)) <= 3, `${wider} to ${await page.js(wide)}`);
  assert.equal(await page.js(`document.querySelector('${invoices} thead tr').cells[1].getAttribute('aria-sort')`), null, 'widening does not sort');
  const kept = await page.js(names(invoices));
  const keptWidth = await page.js(wide);
  await page.open((await page.js('location.origin')) + '/data-tools');
  await toolsReady(page);
  assert.deepEqual(await page.js(names(invoices)), kept, 'remembered');
  assert.ok(Math.abs((await page.js(wide)) - keptWidth) <= 3);
  await page.js(`document.querySelector('${invoices}').dataset.wui = 'none'`);
  await page.until(`!document.querySelector('${invoices}').closest('.wui-data')`);
  assert.deepEqual(await page.js(names(invoices)), start);
  assert.equal(await page.js(`document.querySelectorAll('${invoices} :is(tfoot, [role=separator], .wui-data-off, .wui-data-pin, [style])').length`), 0);
  await page.js(`document.querySelector('${invoices}').dataset.wui = 'grid'`);
  await toolsReady(page);
  await openTool(page, invoices, 'columns');
  await page.js(`${box(invoices)}.querySelector('.wui-data-columns [data-act=reset]').click()`);
  assert.deepEqual(await page.js(names(invoices)), start);
});

check('grid export: the filtered rows as CSV, JSON, copied and printed; no formulas get through', 'data-tools', async (page) => {
  await toolsReady(page);
  await catchFiles(page);
  await openTool(page, invoices, 'filters');
  await page.js(filter(invoices, 'amount', 1, '900'));
  await page.until(`${infoOf('tool-invoices')} === '1–3 of 3'`);
  await page.key('Escape');
  await exportAs(page, invoices, 'csv');
  await page.until('files.length === 1');
  assert.equal(await page.js('fileName'), 'tool-invoices.csv');
  assert.equal(await page.js('files[0].text'), '"Invoice","Customer","Status","City","Amount","Hours","Sent"\r\n"F-103","Café Nord","Overdue","Aalborg","860","1","2026-11-12"\r\n"F-105","\'=1+1 ApS","Paid","Vejle","540","0.5","2026-11-27"\r\n"F-109","Delta Print","Paid","Randers","-250","1.5","2026-12-15"\r\n');
  assert.equal(await page.js("[...new TextEncoder().encode('\\ufeff')].join()"), '239,187,191');
  await exportAs(page, invoices, 'json');
  await page.until('files.length === 2');
  const json = JSON.parse(await page.js('files[1].text'));
  assert.deepEqual([json.length, json[2].amount, json[1].customer], [3, -250, '=1+1 ApS']);
  await exportAs(page, invoices, 'copy');
  await page.until("window.copiedText !== undefined");
  assert.equal((await page.js('copiedText')).split('\n')[2], "F-105\t'=1+1 ApS\tPaid\tVejle\t540\t0.5\t2026-11-27");
  assert.equal(await page.js(`${box(invoices)}.querySelector('.wui-data-told').textContent`), 'Copied');
  await page.js('window.print = () => { window.printed = [...document.querySelectorAll(".wui-data-print tbody tr")].map((tr) => tr.textContent); }');
  await exportAs(page, invoices, 'print');
  await page.until('window.printed?.length === 3');
  assert.match(await page.js('printed[2]'), /-250\.00/);
  await page.call('Emulation.setEmulatedMedia', { media: 'print' });
  assert.deepEqual(await page.js("[getComputedStyle(document.querySelector('.wui-data-print')).display, getComputedStyle(document.querySelector('body > :not(.wui-data-print)')).display]"), ['block', 'none']);
  await page.call('Emulation.setEmulatedMedia', { media: '' });
  await page.js("dispatchEvent(new Event('afterprint'))");
  assert.equal(await page.js("document.querySelectorAll('.wui-data-print').length"), 0);
});

check('grid export: the harmless rule itself', '', async (page) => {
  await page.html(made('inj', 'data-export="copy"', '<th>A</th>', ['=a', '+1+2', '-1-1', '@x', ' =b', '＝c', '-12.5', 'a=b'].map((v) => `<tr><td data-value="${v}">${v}</td></tr>`).join('')));
  await ready(page, 'inj');
  await catchFiles(page);
  await exportAs(page, '#inj', 'copy');
  await page.until("window.copiedText !== undefined");
  assert.deepEqual((await page.js('copiedText')).split('\n').slice(1), ["'=a", "'+1+2", "'-1-1", "'@x", "' =b", "'＝c", '-12.5', 'a=b']);
  assert.deepEqual(await page.js(`[...${box('#inj')}.querySelectorAll('.wui-data-export button')].map((b) => b.dataset.format)`), ['copy'], 'only what was asked for');
});

check('grid export: text in quotes is no formula when pasted; paper has initials and shares once', '', async (page) => {
  await page.html(made('inq', 'data-export="copy print"', '<th>A</th>', '<tr><td data-value="&quot;=1+1&quot;">x</td></tr>'));
  await ready(page, 'inq');
  await catchFiles(page);
  await exportAs(page, '#inq', 'copy');
  await page.until('window.copiedText !== undefined');
  assert.equal((await page.js('copiedText')).split('\n')[1], `'"=1+1"`);
  await page.html('<div><table class="wui-table" id="inp" data-wui="grid" data-export="print"><thead><tr><th data-field="name" data-type="avatar" data-title>Name</th><th data-field="done" data-type="progress">Done</th></tr></thead>' + list([{ id: 1, name: 'n1', done: 10 }]) + '</table></div>');
  await page.until(`${rowsOf('inp')} === '1'`);
  await page.js('window.print = () => { window.printed = [...document.querySelectorAll(".wui-data-print tbody td")].map((td) => td.textContent); }');
  await exportAs(page, '#inp', 'print');
  await page.until('!!window.printed');
  assert.deepEqual(await page.js('printed'), ['n1', '10%']);
});

check('grid export with a server: every page of the filtered rows, up to the most allowed', '', async (page) => {
  await page.js(server('/t/exp', { total: 230 }));
  await page.html(made('exp', 'data-src="/t/exp" data-mode="server" data-export data-export-max="150" data-page-size="10"', '<th data-field="name">Name</th>'));
  await page.until(`${count('exp')} === 10`);
  await catchFiles(page);
  await page.js('q.length = 0');
  await exportAs(page, '#exp', 'csv');
  await page.until('files.length === 1');
  assert.equal((await page.js('files[0].text')).trim().split('\r\n').length, 151);
  assert.deepEqual(await page.js('q.map((one) => new URLSearchParams(one).get("page"))'), ['1', '2']);
  assert.equal(await page.js(`${box('#exp')}.querySelector('.wui-data-told').textContent`), 'Only the first 150 rows');
});

check('grid views: saved by name, opened, linked, deleted; a link is only taken for what it may say', 'data-tools', async (page) => {
  await toolsReady(page);
  await catchFiles(page);
  await openTool(page, invoices, 'filters');
  await page.js(`document.querySelector('.wui-data-filters:popover-open input[value=open]').click()`);
  await page.key('Escape');
  await page.js(`[...document.querySelectorAll('${invoices} thead button')].find((b) => b.textContent.startsWith('Amount')).click()`);
  await openTool(page, invoices, 'columns');
  await page.js(`${columnButton('show', 'city')}.click()`);
  await page.key('Escape');
  await openTool(page, invoices, 'views');
  await page.js(`(() => { const i = ${box(invoices)}.querySelector('.wui-data-views input'); i.value = 'Open <b>ones</b>'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); })()`);
  assert.equal(await page.js(`${box(invoices)}.querySelector('.wui-data-viewrow [data-view=open]').textContent`), 'Open <b>ones</b>');
  await page.js(`${box(invoices)}.querySelector('.wui-data-viewrow [data-view=link]').click()`);
  await page.until('window.copiedText !== undefined');
  const link = await page.js('copiedText');
  assert.match(link, /\/data-tools\?view=/);
  await page.key('Escape');
  // Back to how the page came, then the saved view again.
  await page.js(`${box(invoices)}.querySelector('.wui-data-chip').click()`);
  await openTool(page, invoices, 'columns');
  await page.js(`${box(invoices)}.querySelector('.wui-data-columns [data-act=reset]').click()`);
  await page.key('Escape');
  await openTool(page, invoices, 'views');
  await page.js(`${box(invoices)}.querySelector('.wui-data-viewrow [data-view=open]').click()`);
  await page.until(`${box(invoices)}.querySelectorAll('.wui-data-chip').length === 1`);
  assert.equal((await page.js(names(invoices))).includes('City'), false);
  assert.deepEqual(await page.js(column(invoices, 'Invoice')), ['F-102', 'F-110', 'F-106', 'F-104']);
  // Another browser, with nothing kept, gets the same from the link.
  await page.js('localStorage.clear()');
  await page.open(link);
  await toolsReady(page);
  assert.deepEqual(await page.js(column(invoices, 'Invoice')), ['F-102', 'F-110', 'F-106', 'F-104']);
  assert.equal((await page.js(names(invoices))).includes('City'), false);
  await openTool(page, invoices, 'views');
  assert.ok(await page.js(`!${box(invoices)}.querySelector('.wui-data-viewrow')`));
  await page.open((await page.js('location.origin')) + '/data-tools?view=' + encodeURIComponent('cols=-id,-customer,-status,-city,-amount,-hours,-date,nope:w999999&f.status=<img>&f.amount=..&sort=password&size=7'));
  await toolsReady(page);
  assert.equal(await page.js(`${box(invoices)}.querySelectorAll('.wui-data-chip').length`), 0);
  assert.ok((await page.js(names(invoices))).length >= 1, 'something is always shown');
  assert.equal(await page.js(infoOf('tool-invoices')), '1–6 of 10');
});

check('grid tools: a view with a server writes the address and asks again', 'data-tools', async (page) => {
  const id = '#tool-orders';
  await page.until(`document.querySelectorAll('${id} tbody tr[data-key]').length === 8`);
  await page.open((await page.js('location.origin')) + '/data-tools?o.view=' + encodeURIComponent('sort=-amount&size=8&f.city=odense'));
  await page.until(`${box(id)}.querySelectorAll('.wui-data-chip').length === 1 && !${box(id)}.hasAttribute('data-busy') && document.querySelectorAll('${id} tbody tr[data-key]').length === 8`);
  assert.equal(await page.js('location.search.includes("o.view")'), false);
  assert.match(await page.js('decodeURIComponent(location.search)'), /o\.sort=-amount.*o\.f\.city=odense/);
  assert.ok(await page.js(`[...document.querySelectorAll('${id} tbody tr')].every((tr) => tr.textContent.includes('Odense'))`));
});

check('grid tools on a phone, from right to left and in Danish: everything fits and pins turn', 'data-tools', async (page) => {
  await toolsReady(page);
  await page.js("document.documentElement.dir = 'rtl'");
  for (const tool of ['filters', 'columns', 'export', 'views']) {
    await openTool(page, invoices, tool);
    await sleep(150);
    const r = await page.js(`(() => { const r = ${box(invoices)}.querySelector('.wui-data-${tool}').getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom, innerWidth, innerHeight]; })()`);
    assert.ok(r[0] >= -1 && r[1] <= r[4] + 1 && r[1] - r[0] > 100 && r[2] >= -1 && r[3] <= r[5] + 1, `${tool}: ${r}`);
    await page.key('Escape');
  }
  assert.ok(await page.js('document.documentElement.scrollWidth <= innerWidth'));
  assert.equal(await page.js(`getComputedStyle(document.querySelector('${invoices} tfoot tr')).display`), 'flex');
  assert.match(await page.js(`document.querySelector('${invoices} tfoot').textContent`), /Sum 67,900\.50/);
}, { width: 360, height: 780, touch: true });

check('grid columns: a finger widens a column', 'data-tools', async (page) => {
  const touch = (page_, type, points) => page_.call('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  await toolsReady(page);
  const th = `document.querySelector('${invoices} thead tr').cells[1]`;
  const [x, y, was] = await page.js(`(() => { ${th}.scrollIntoView({ block: 'center' }); const r = ${th}.querySelector('[role=separator]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, ${th}.offsetWidth]; })()`);
  await touch(page, 'touchStart', [[x, y]]);
  await touch(page, 'touchMove', [[x + 30, y]]);
  await touch(page, 'touchMove', [[x + 60, y]]);
  await touch(page, 'touchEnd', []);
  assert.ok(Math.abs((await page.js(`${th}.offsetWidth`)) - was - 60) <= 3, `${was} to ${await page.js(`${th}.offsetWidth`)}`);
}, { width: 1000, height: 800, touch: true });

check('grid export: the file name and separator asked for; a column left out of the filters', '', async (page) => {
  await page.html(made('sep', 'data-filter data-export="csv" data-export-name="My list" data-csv-separator=";"', '<th>A</th><th data-filter="false">B</th><th data-type="number" data-total="min">N</th>', '<tr><td>a</td><td>b</td><td>4</td></tr><tr><td>c</td><td>d</td><td>2</td></tr>'));
  await ready(page, 'sep');
  assert.match(await page.js("document.querySelector('#sep tfoot').textContent"), /Smallest 2/);
  await catchFiles(page);
  await exportAs(page, '#sep', 'csv');
  await page.until('files.length === 1');
  assert.deepEqual(await page.js('[fileName, files[0].text]'), ['My-list.csv', '"A";"B";"N"\r\n"a";"b";"4"\r\n"c";"d";"2"\r\n']);
  await openTool(page, '#sep', 'filters');
  assert.deepEqual(await page.js(`[...${box('#sep')}.querySelectorAll('.wui-data-filters legend')].map((l) => l.textContent)`), ['A', 'N']);
});

check('grid tools: rows as HTML carry their totals, hidden and listed choices from the head', '', async (page) => {
  await page.js(`(() => { window.q = []; wui.answerFor('/t/html', (url) => { q.push(decodeURIComponent(url.search)); return Promise.resolve(new Response('<tbody data-total="2" data-page="1" data-totals="{&quot;n&quot;:12}"><tr data-key="1"><td>a</td><td>7</td><td>x</td></tr><tr data-key="2"><td>b</td><td>5</td><td>y</td></tr></tbody>', { headers: { 'Content-Type': 'text/html' } })); }); })()`);
  await page.js("globalThis.WebLogic?.dom || (Element.prototype.setHTML ??= function (html) { this.innerHTML = html; })");
  await page.html(made('rows', 'data-src="/t/html" data-mode="html" data-filter', '<th data-field="a" data-choices="x:Ex, y:Why">A</th><th data-field="n" data-type="number" data-total="max">N</th><th data-field="h" data-hidden>H</th>').replace('data-field="a"', 'data-field="a" data-filter="choices"'));
  await page.until("document.querySelector('#rows tbody tr[data-key]') && document.querySelector('#rows tfoot').textContent.includes('Largest 12')");
  assert.deepEqual(await page.js(names('#rows')), ['A', 'N']);
  await openTool(page, '#rows', 'filters');
  assert.deepEqual(await page.js(`[...${box('#rows')}.querySelectorAll('fieldset[data-field=a] label')].map((l) => l.textContent)`), ['Ex', 'Why']);
  await page.js(`${box('#rows')}.querySelector('input[value=y]').click()`);
  await page.until("q.at(-1).includes('f.a=y')");
});

check('grid tools: pins stay at the right side from right to left; words in Danish', '', async (page) => {
  await page.js("(() => { document.documentElement.dir = 'rtl'; document.documentElement.lang = 'da'; })()");
  await page.html('<div id="narrow">' + made('rtl', 'data-filter data-columns data-export data-views', '<th data-pin="left" data-width="120">A</th><th data-width="400">B</th><th data-width="400">C</th>', '<tr><td>a</td><td>b</td><td>c</td></tr>') + '</div>');
  await ready(page, 'rtl');
  await page.js("document.querySelector('#narrow').style.width = '700px'");
  assert.deepEqual(await page.js(`[...${box('#rtl')}.querySelectorAll('.wui-data-tools > button > span:first-child')].map((s) => s.textContent)`), ['Sortér', 'Filtrer', 'Kolonner', 'Eksportér', 'Visninger']);
  const gap = `${box('#rtl')}.querySelector('.wui-data-scroll').getBoundingClientRect().right - document.querySelector('#rtl th').getBoundingClientRect().right`;
  await page.until("document.querySelector('#rtl th').classList.contains('wui-data-pin')");
  await page.js(`${box('#rtl')}.querySelector('.wui-data-scroll').scrollLeft = -150`);
  assert.ok(Math.abs(await page.js(gap)) < 3, String(await page.js(gap)));
  const wide = "document.querySelector('#rtl th:nth-child(2)').offsetWidth";
  await page.js("document.querySelector('#rtl th:nth-child(2) [role=separator]').focus()");
  const was = await page.js(wide);
  await page.key('ArrowLeft');
  assert.equal(await page.js(wide), was + 16, 'left is wider from right to left');
});
}

// ── Limits and refusals: what a stranger's text, file or request must not be able to do ──
check('markdown: a huge table and a long fence line stay cheap; what is over the limit is shown as text', 'documents', async (page) => {
  await page.until("!document.querySelector('[data-wui]:not([data-wui-ready])')");
  await page.js(`(() => {
    const show = (id, text) => { const pre = Object.assign(document.createElement('pre'), { id, textContent: text }); pre.dataset.wui = 'markdown'; const at = document.createElement('div'); at.id = id + '-at'; at.append(pre); document.querySelector('main').prepend(at); };
    const wide = (n) => '|a'.repeat(n) + '|\\n' + '|-'.repeat(n) + '|\\n';
    show('rows', wide(50) + '|x\\n'.repeat(20000));
    show('wide', wide(1000) + '|x\\n'.repeat(1000));
    show('fence', '\`\`\`' + 'a'.repeat(100000) + '\`\\n\\n~~~' + '~'.repeat(50000) + '\`\\n\\n\`\`\`' + ' '.repeat(40000) + '\`\\n');
    show('kind', '\`\`\`js title\\n1\\n\`\`\`');
  })()`);
  await page.until("['rows', 'wide', 'fence', 'kind'].every((id) => document.querySelector('#' + id + '-at .wui-md'))", 15000);
  assert.ok(await page.js("document.querySelectorAll('#rows-at th, #rows-at td').length <= 5000 && /x/.test(document.querySelector('#rows-at .wui-md pre').textContent)"), 'rows over the limit are text');
  assert.equal(await page.js("document.querySelectorAll('#wide-at table').length"), 0);
  assert.equal(await page.js("document.querySelector('#kind-at code').dataset.language"), 'js');
});

check('uploads: a form field that is a dropzone or an editor gets no second list', '', async (page) => {
  await page.until('!!window.wui');
  await page.html('<form><div data-wui="files" id="own-drop"><input class="wui-input wui-file" type="file" data-wui="dropzone" data-wl-upload="/start" name="p" multiple aria-label="P"></div><div data-wui="files" id="own-edit"><input class="wui-input wui-file" type="file" data-wui="editor" name="q" aria-label="Q"></div><div data-wui="files" id="own-none"><input class="wui-input wui-file" type="file" name="r" aria-label="R"></div></form>');
  await page.until("!!document.querySelector('#own-drop .wui-dropzone') && !!document.querySelector('#own-edit .wui-editor-field') && !!document.querySelector('#own-none .wui-files')");
  assert.deepEqual(await page.js("['#own-drop', '#own-edit', '#own-none'].map((id) => document.querySelectorAll(id + ' ul.wui-files').length)"), [0, 0, 1]);
});

check('uploads: a few files at a time, never more than the server keeps waiting; the rest follow', '', async (page) => {
  await page.until('!!window.WebLogic');
  // A made-up server: it counts what is asked, and answers parts only when told to.
  await page.js(`(() => {
    window.asked = 0; window.held = []; window.room = Infinity; window.kept = 0;
    WebLogic.http.request = (url, { json } = {}) => {
      if (url === '/start') {
        if (kept >= room) return Promise.reject(Object.assign(new Error('full'), { status: 429, problem: { detail: 'Your other uploads take all the room there is for you. Send or remove them first.' } }));
        kept++;
        return Promise.resolve({ data: { ticket: 't' + ++asked, partBytes: 1000, parts: 1 } });
      }
      if (url.endsWith('/cancel')) { kept--; return Promise.resolve({}); }
      return new Promise((done) => held.push(() => done({})));
    };
    const form = Object.assign(document.createElement('form'), { id: 'many' });
    const input = Object.assign(document.createElement('input'), { type: 'file', name: 'f', multiple: true });
    input.dataset.wui = 'files'; input.dataset.wlUpload = '/start';
    form.append(input); document.querySelector('main').prepend(form);
    window.choose = (n) => { const d = new DataTransfer(); for (let i = 0; i < n; i++) d.items.add(new File(['x'], 'f' + i + '.txt')); input.files = d.files; input.dispatchEvent(new Event('change', { bubbles: true })); };
    window.sends = () => form.dispatchEvent(new CustomEvent('wl:form-submit', { cancelable: true }));
    window.sent = () => { kept = 0; form.dispatchEvent(new CustomEvent('wl:form-success')); };
    window.all = () => { const now = held.splice(0); now.forEach((one) => one()); return now.length; };
    window.count = (state) => form.querySelectorAll('li[data-state=' + state + ']').length;
  })()`);
  await page.until("!!document.querySelector('#many [data-wui-ready]')");
  const finish = async (done) => { for (let i = 0; i < 200 && (await page.js("count('done')")) < done; i++) { await page.js('all()'); await sleep(20); } };
  await page.js('choose(54)');
  await page.until('held.length === 3');
  await sleep(200);
  assert.deepEqual(await page.js("[asked, held.length, count('queued')]"), [3, 3, 51]);
  await finish(50);
  await sleep(200);
  assert.deepEqual(await page.js("[asked, count('done'), count('queued')]"), [50, 50, 4]);
  await page.js("document.querySelector('#many li[data-state=done] .wui-close').click()");
  await page.until('asked === 51 && held.length === 1');
  await finish(50);
  assert.deepEqual(await page.js('[sends(), sends()]'), [false, true], 'told once, then it goes without them');
  await page.js('sent()');
  await finish(3);
  assert.deepEqual(await page.js("[asked, count('done'), document.querySelectorAll('#many li').length]"), [54, 3, 3]);
  // The server has less room than that (its limit on bytes): the rest wait in line, and nothing is refused.
  await page.js('sent(); room = 2; choose(4)');
  await finish(2);
  await sleep(200);
  assert.deepEqual(await page.js("[count('done'), count('queued'), count('refused')]"), [2, 2, 0]);
  await page.js('sent()');
  await finish(2);
  await page.until("count('done') === 2 && count('queued') === 0");
});

check('uploads: an empty file is listed as refused; a lost one is sent again, or replaced when chosen again', '', async (page) => {
  await page.until('!!window.WebLogic');
  // A made-up server that can forget an upload, and a form it always refuses.
  await page.js(`(() => {
    window.started = 0; window.lost = new Set(); window.refused = 0;
    WebLogic.http.request = (url, { json, headers } = {}) => {
      const ticket = headers?.['X-WebLogic-Upload'];
      if (url === '/start') return Promise.resolve({ data: { ticket: 't' + ++started, partBytes: 1000, parts: 1 } });
      if (url === '/refuse') { refused++; return Promise.resolve({ data: { ok: false, summary: 'No' }, response: { url: location.href } }); }
      if (url === '/_weblogic/forms/upload-parts') return lost.has(ticket) ? Promise.reject(Object.assign(new Error('gone'), { status: 410 })) : Promise.resolve({ data: { received: [0] } });
      return Promise.resolve({});
    };
    const form = Object.assign(document.createElement('form'), { id: 'lost', method: 'post' });
    form.setAttribute('action', '/refuse'); form.setAttribute('data-wl-form', '');
    const input = Object.assign(document.createElement('input'), { type: 'file', name: 'f', multiple: true });
    input.dataset.wui = 'files'; input.dataset.wlUpload = '/start'; input.dataset.wlMaxFiles = '3';
    form.append(input); document.querySelector('main').prepend(form);
    window.choose = (...files) => { const d = new DataTransfer(); for (const [name, text] of files) d.items.add(new File(text ? [text] : [], name, { lastModified: 1 })); input.files = d.files; input.dispatchEvent(new Event('change', { bubbles: true })); };
    window.rows = () => [...form.querySelectorAll('li')].map((row) => [row.querySelector('span').textContent, row.dataset.state, row.querySelector('[type=hidden]')?.value ?? '']);
    window.tickets = () => new FormData(form).getAll('f__parts').sort();
  })()`);
  await page.until("!!document.querySelector('#lost [data-wui-ready]')");
  await page.js("choose(['a.txt', 'one'], ['empty.txt', ''], ['b.txt', 'two'])");
  await page.until("rows().filter((row) => row[1] === 'done').length === 2");
  assert.deepEqual(await page.js('[rows().map((row) => row.slice(0, 2)), document.querySelector("#lost input[type=file]").files.length]'), [[['a.txt', 'done'], ['empty.txt', 'refused'], ['b.txt', 'done']], 0]);
  // The server forgets the first; the refused form has it sent again.
  const first = await page.js("rows()[0][2]");
  await page.js(`(() => { lost.add('${first}'); WebLogic.forms.submit(document.querySelector('#lost')); })()`);
  await page.until(`refused === 1 && tickets().join() === 't3,${first === 't1' ? 't2' : 't1'}'.split(',').sort().join()`);
  // Chosen again, it takes the old one's place.
  await page.js("choose(['a.txt', 'one'])");
  await page.until("rows().length === 3 && rows().filter((row) => row[1] === 'done').length === 2 && tickets().includes('t4')");
  assert.equal(await page.js('tickets().length'), 2);
});

check('the gallery\'s handlers refuse what they cannot read', 'codes', async (page) => {
  const answers = await page.js(`(async () => {
    const t = await WebLogic.http.csrfToken();
    const post = (url, body, type) => fetch(url, { method: 'POST', headers: { 'X-CSRF-Token': t, ...(type && { 'Content-Type': type }) }, body }).then((r) => r.status);
    const form = (field, bytes) => { const f = new FormData(); f.append(field, new File([new Uint8Array(bytes)], 'p.jpg', { type: 'image/jpeg' })); return f; };
    const noSize = [0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xd9];
    return [
      await post('/codes/find', '{', 'application/json'),
      await post('/editor/picture', form('picture', noSize)),
      await post('/account/picture', form('picture', noSize)),
      await post('/account/picture', form('picture', [1, 2, 3, 4])),
      await post('/folders/files/folder', '{', 'application/json')
    ];
  })()`);
  assert.deepEqual(answers, [400, 400, 400, 400, 400]);
}, { allow: /status of (400|404)/ });

// ── Form controls and content (0.3) ──
// What the gallery server got from a form of /fields: exactly what the form itself would post, token and all.
const echoed = (page, form) => page.js(`fetch('/echo', { method: 'POST', body: new FormData(document.querySelector('${form}')) }).then((r) => r.json())`);
const drawn = (page) => page.until("!document.querySelector('.wui-main [data-wui]:not([data-wui-ready])')");
const typed = async (page, text) => { for (const letter of text) await page.key(letter); };

check('chips and new values: choose, add, remove by key and button, the server gets them', 'fields', async (page) => {
  await drawn(page);
  await page.js("window.seen = 0; document.querySelector('#f-labels').addEventListener('change', () => window.seen++)");
  await page.js("document.querySelector('#f-labels').parentElement.querySelector('button.wui-input').focus()");
  await page.key('ArrowDown');
  await page.until(`${focus}.getAttribute('role') === 'combobox'`);
  await typed(page, 'glass');
  assert.equal(await page.js("document.querySelector('#f-labels').parentElement.querySelector('[data-new]').textContent"), 'Add “glass”');
  await page.key('Enter');
  assert.deepEqual((await echoed(page, '#f-pick')).labels, ['gift', 'glass']);
  await page.key('Backspace');
  assert.deepEqual((await echoed(page, '#f-pick')).labels, ['gift']);
  await page.key('Escape');
  assert.equal(await page.js('window.seen'), 2);
  await page.click('#f-pick button[aria-label="Remove Gift"]');
  assert.equal((await echoed(page, '#f-pick')).labels, undefined);
  assert.ok(await page.js(`${focus}.matches('#f-pick button')`), 'focus stays in the field');
});

check('at most two, with rich choices', 'fields', async (page) => {
  await drawn(page);
  await page.js("document.querySelector('#f-crew').parentElement.querySelector('button.wui-input').click()");
  await page.until("!!document.querySelector('#f-pick [popover]:popover-open [data-value=anna] small')");
  for (const value of ['anna', 'bo', 'ida']) await page.js(`document.querySelector('[popover]:popover-open [data-value=${value}]').click()`);
  assert.deepEqual((await echoed(page, '#f-pick')).crew, ['anna', 'bo']);
  assert.equal(await page.js("document.querySelector('[popover]:popover-open [data-value=ida]').getAttribute('aria-disabled')"), 'true');
  assert.ok((await page.js("document.querySelector('[popover]:popover-open [role=status]').textContent")).includes('2'));
});

check('a range over two months, month and year choice, the end never before the start', 'fields', async (page) => {
  await drawn(page);
  assert.equal(await page.js("document.querySelectorAll('#f-dates .wui-date-range .wui-date-button').length"), 2);
  await page.js("document.querySelector('#f-from').focus()");
  await page.key('F4');
  await page.until("!!document.querySelector('.wui-calendar:popover-open table')");
  assert.equal(await page.js("document.querySelectorAll('.wui-calendar:popover-open table').length"), 2);
  await page.js("(() => { const s = document.querySelector('.wui-calendar:popover-open .wui-calendar-month'); s.value = '2'; s.dispatchEvent(new Event('change', { bubbles: true })); })()");
  await page.js("document.querySelector('.wui-calendar:popover-open [data-day=\"2027-03-10\"]').click()");
  assert.ok(await page.js("!!document.querySelector('.wui-calendar:popover-open')"), 'stays open for the last day');
  await page.js("document.querySelector('.wui-calendar:popover-open [data-day=\"2027-04-02\"]').click()");
  await page.until("!document.querySelector('.wui-calendar:popover-open')");
  const sent = await echoed(page, '#f-dates');
  assert.deepEqual([sent.from, sent.to], [['2027-03-10'], ['2027-04-02']]);
  await page.js("(() => { const i = document.querySelector('#f-to'); i.value = '2027-03-01'; i.dispatchEvent(new Event('change', { bubbles: true })); })()");
  assert.equal(await page.js("document.querySelector('#f-to').checkValidity()"), false);
});

check('several days with weekends off, and a calendar on the page', 'fields', async (page) => {
  await drawn(page);
  await page.click('#f-days ~ .wui-date-button');
  await page.until("!!document.querySelector('.wui-calendar:popover-open [data-day=\"2027-01-07\"]')");
  for (const day of ['07', '09', '05', '06']) await page.js(`document.querySelector('.wui-calendar:popover-open [data-day="2027-01-${day}"]').click()`);
  // the 9th is a Saturday and stays out; the 5th was there and is taken out again
  assert.deepEqual((await echoed(page, '#f-dates')).days, ['2027-01-06, 2027-01-07']);
  await page.key('Escape');
  await page.js("document.querySelector('.wui-calendar-inline [data-day=\"2027-01-13\"]').click()");
  assert.deepEqual((await echoed(page, '#f-dates')).visit, ['2027-01-12']);
  await page.js("document.querySelector('.wui-calendar-inline [data-day=\"2027-01-12\"]').focus()");
  await page.key('ArrowDown');
  await page.until(`${focus}.dataset.day === '2027-01-19'`);
  await page.key('Enter');
  assert.deepEqual((await echoed(page, '#f-dates')).visit, ['2027-01-19']);
});

check('slider bubble and ticks, a code in groups, a hidden PIN, what a password has', 'fields', async (page) => {
  await drawn(page);
  assert.deepEqual(await page.js("[document.querySelector('#f-more .wui-range-value').textContent, document.querySelector('#f-level').getAttribute('aria-valuetext'), document.querySelectorAll('#f-more .wui-range-ticks span').length]"), ['35 %', '35 %', 3]);
  await page.js("window.done = []; document.addEventListener('wui:complete', (e) => window.done.push(e.detail.value)); document.querySelector('#f-code').focus()");
  await typed(page, '12a3456');
  assert.deepEqual(await page.js('window.done'), ['123456']);
  assert.equal(await page.js("document.querySelectorAll('#f-code ~ .wui-otp-cells .wui-otp-dash').length"), 1);
  await page.click('#f-code'); // the middle of the field: a box is pressed and written over
  const at = await page.js("document.querySelector('#f-code').selectionStart");
  await typed(page, '9');
  assert.equal(await page.js("document.querySelector('#f-code').value"), '123456'.slice(0, at) + '9' + '123456'.slice(at + 1));
  await page.js("document.querySelector('#f-pin').focus()");
  await typed(page, '4711');
  assert.deepEqual(await page.js("[document.querySelector('#f-pin').type, document.querySelector('#f-pin ~ .wui-otp-cells').textContent]"), ['password', '••••']);
  await page.js("document.querySelector('#f-pass').focus()");
  await typed(page, 'Harbour-7');
  assert.equal(await page.js("document.querySelector('#f-more .wui-strength').dataset.score"), '1');
  assert.equal(await page.js("document.querySelectorAll('#f-more .wui-rules .wui-met').length"), 3);
  const sent = await echoed(page, '#f-more');
  assert.deepEqual([sent.level, sent.pin, sent.pass], [['35'], ['4711'], ['Harbour-7']]);
});

check('labels beside, a valid state, messages without a script and as tips', 'fields', async (page) => {
  await drawn(page);
  const beside = await page.js("(() => { const i = document.querySelector('#f-mail'); return document.querySelector('label[for=f-mail]').getBoundingClientRect().right <= i.getBoundingClientRect().left; })()");
  assert.ok(beside);
  const shown = (selector) => page.js(`getComputedStyle(document.querySelector('${selector}')).display !== 'none'`);
  await page.js("document.querySelector('#f-mail').focus()");
  await typed(page, 'anna');
  await page.key('Tab');
  assert.deepEqual([await shown('#f-mail ~ .wui-bad'), await shown('#f-mail ~ .wui-ok')], [true, false]);
  await page.js("document.querySelector('#f-mail').select()");
  await page.call('Input.insertText', { text: 'anna@example.com' });
  await page.key('Tab');
  assert.deepEqual([await shown('#f-mail ~ .wui-bad'), await shown('#f-mail ~ .wui-ok')], [false, true]);
  await page.js("document.querySelector('#f-zip').focus()");
  await typed(page, '12');
  await page.key('Tab');
  assert.equal(await page.js("getComputedStyle(document.querySelector('#f-zip ~ .wui-bad')).position"), 'absolute');
  assert.deepEqual((await echoed(page, '#f-side')).email, ['anna@example.com']);
});

check('plain HTML, text, pictures and table looks', 'content', async (page) => {
  const style = (selector, property) => page.js(`getComputedStyle(document.querySelector(${JSON.stringify(selector)}))['${property}']`);
  assert.notEqual(await style('#c-plain fieldset', 'borderTopStyle'), 'groove');
  assert.equal(await style('#c-plain textarea', 'resize'), 'vertical');
  assert.equal(await style('#c-plain table', 'borderCollapse'), 'collapse');
  assert.equal(await style('#c-plain address', 'fontStyle'), 'normal');
  assert.notEqual(await style('#c-tables tr.wui-success td', 'backgroundColor'), await style('#c-tables tbody tr:nth-child(2) td', 'backgroundColor'));
  assert.equal(await style('#c-tables .wui-table-plain td', 'borderBottomStyle'), 'none');
  assert.equal(await style('.wui-dl-side', 'display'), 'grid');
});

for (const path of ['content?dir=rtl&scheme=dark', 'fields?dir=rtl&scheme=dark']) check(`dark and right to left, and at 320 wide: /${path}`, path, async (page) => {
  await drawn(page);
  assert.ok(await page.js('document.documentElement.scrollWidth <= innerWidth'), 'no sideways scrolling');
}, { width: 320 });

// Alone at the end: it measures time.
// ── What opens and closes (0.3) ──
/** Waits for the page "Windows and panels" and writes down every event, so a check can ask for them. */
async function listening(page) {
  await page.until("!document.querySelector('[data-wui]:not([data-wui-ready]):not([data-wui=none])')");
  await page.js(`(() => { window.seen = []; for (const n of ['show', 'shown', 'hide', 'hidden', 'hide-prevented', 'toggle', 'toggled']) document.addEventListener('wui:' + n, (e) => seen.push(n + ' ' + (e.target.id || e.detail.kind))); })()`);
}
const open = (id) => `document.querySelector('#${id}').open`;
const gone = (id) => `!document.querySelector('#${id}').matches(':popover-open')`;

check('collapse: triggers, names, events, refusal, one at a time, the address, sideways', 'windows', async (page) => {
  await listening(page);
  const trigger = '[data-wui-target="#c-one"]';
  assert.deepEqual(await page.js(`[document.querySelector('${trigger}').getAttribute('aria-expanded'), document.querySelector('${trigger}').getAttribute('aria-controls'), document.querySelector('#c-one').checkVisibility()]`), ['false', 'c-one', false]);
  await page.click(trigger);
  await page.until("seen.includes('shown c-one') && document.querySelector('#c-one').checkVisibility()");
  assert.equal(await page.js(`document.querySelector('${trigger}').getAttribute('aria-expanded')`), 'true');
  assert.equal(await page.js("wui.use('#c-one').hide()"), true);
  assert.equal(await page.js("document.querySelector('#c-one').checkVisibility()"), false);
  assert.equal(await page.js("(async () => { addEventListener('wui:show', (e) => e.preventDefault(), { once: true }); return [await wui.use('#c-one').show(), wui.get('#c-one', 'collapse').isShown]; })()").then(String), 'false,false');
  await page.click('[data-wui-target="#g-two"]');
  await page.until("!document.querySelector('#g-one').checkVisibility() && document.querySelector('#g-two').checkVisibility()");
  await page.js("document.querySelector('a[href=\"#c-side\"]').focus()");
  await page.key(' ');
  await page.until("seen.includes('shown c-side')");
  assert.equal(await page.js("Math.round(document.querySelector('#c-side').getBoundingClientRect().width)"), await page.js("Math.round(document.querySelector('#c-side > *').getBoundingClientRect().width)"));
  await page.js("location.hash = 'c-one'");
  await page.until("document.querySelector('#c-one').checkVisibility()");
  await page.js("document.querySelector('#a-keep').click(); document.querySelector('[data-demo=api]').click()");
  await page.until("document.querySelector('#a-panel').checkVisibility()");
  await page.js("document.querySelector('[data-demo=api]').click()");
  await page.until("/wui:hide collapse \\(refused\\)/.test(document.querySelector('#a-log').textContent)");
});

check('toggler: class, attribute, pressed state, refusal, and what it never touches', 'windows', async (page) => {
  await listening(page);
  const [mark, hide, lock] = ['[data-wui-class="wui-theme-subtle"]', '[data-wui-target="#t-box"][data-wui-attribute="hidden"]', '[data-wui-target="#t-fields"]'];
  await page.click(mark);
  assert.deepEqual(await page.js(`[document.querySelector('#t-box').classList.contains('wui-theme-subtle'), document.querySelector('${mark}').getAttribute('aria-pressed')]`), [true, 'true']);
  await page.click(hide);
  await page.click(lock);
  assert.deepEqual(await page.js("[document.querySelector('#t-box').hidden, document.querySelector('#t-field-name').matches(':disabled')]"), [true, true]);
  await page.js("addEventListener('wui:toggle', (e) => e.preventDefault(), { once: true })");
  await page.click(hide);
  assert.equal(await page.js("document.querySelector('#t-box').hidden"), true);
  await page.html('<button type="button" id="bad" data-wui="toggler" data-wui-attribute="onclick" data-wui-value="x">Bad</button>');
  await page.until("document.querySelector('#bad').dataset.wuiReady === ''");
  assert.equal(await page.js("wui.use('#bad').toggle()"), false);
  assert.equal(await page.js("document.querySelector('#bad').hasAttribute('onclick')"), false);
  page.complaints.length = 0; // the warning is the point
});

check('dialogs: outside click and Escape, refusal, static, swap, beside the page, locked page, sizes', 'windows', async (page) => {
  await listening(page);
  const opener = '[commandfor="d-any"][command="show-modal"]';
  const corner = async () => { for (const type of ['mousePressed', 'mouseReleased']) await page.call('Input.dispatchMouseEvent', { type, x: 5, y: 5, button: 'left', clickCount: 1 }); };
  await page.click(opener);
  await page.until("seen.includes('shown d-any')");
  assert.equal(await page.js('getComputedStyle(document.documentElement).overflow'), 'hidden');
  await corner();
  await page.until(`!${open('d-any')} && seen.includes('hidden d-any')`);
  assert.deepEqual(await page.js("seen.filter((s) => s.endsWith('d-any'))"), ['show d-any', 'shown d-any', 'hide d-any', 'hidden d-any']);
  assert.ok(await page.js(`document.activeElement.matches('${opener}')`), 'focus is back');
  // A listener can say no to Escape and to the close button.
  await page.click(opener);
  await page.js("window.no = (e) => e.preventDefault(); document.querySelector('#d-any').addEventListener('wui:hide', no)");
  await page.key('Escape');
  await page.click('#d-any .wui-close');
  await sleep(200);
  assert.equal(await page.js(open('d-any')), true);
  await page.js("document.querySelector('#d-any').removeEventListener('wui:hide', no)");
  await page.click('#d-any [data-wui-swap]');
  await page.until(`${open('d-next')} && !${open('d-any')}`);
  await page.key('Escape');
  await page.until(`!${open('d-next')} && document.activeElement.matches('${opener}')`);
  await page.click('[commandfor="d-static"][command="show-modal"]');
  await page.until("seen.includes('shown d-static')");
  await corner();
  await page.key('Escape');
  await page.until("seen.filter((s) => s === 'hide-prevented d-static').length === 2");
  assert.equal(await page.js(open('d-static')), true);
  await page.click('#d-static .wui-dialog-foot .wui-button');
  await page.until(`!${open('d-static')}`);
  await page.click('[commandfor="d-long"][command="show-modal"]');
  await page.call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 400, deviceScaleFactor: 1, mobile: false });
  await page.until("(() => { const b = document.querySelector('#d-long .wui-dialog-body'); const f = document.querySelector('#d-long .wui-dialog-foot').getBoundingClientRect(); return b.scrollHeight > b.clientHeight && f.bottom <= innerHeight; })()");
  await page.key('Escape');
  await page.call('Emulation.setDeviceMetricsOverride', { width: 400, height: 700, deviceScaleFactor: 1, mobile: false });
  await page.js("wui.use('#d-full').show()");
  assert.deepEqual(await page.js("(() => { const r = document.querySelector('#d-full').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })()"), [400, 700]);
  await page.js("wui.dialog.close('d-full')");
  await page.click('[commandfor="d-beside"]');
  await page.until(open('d-beside'));
  assert.equal(await page.js("document.querySelector('#d-beside').matches(':modal')"), false);
  // With other fonts than Windows has, the open note may lie over the button: there it is done by the keyboard.
  if (process.platform === 'win32') await page.click('[commandfor="d-beside"][command="--toggle"]');
  else {
    await page.js(`document.querySelector('[commandfor="d-beside"][command="--toggle"]').focus()`);
    await page.key('Enter');
  }
  await page.until(`!${open('d-beside')}`);
});

check('dialogs: one that scrolls keeps its layout while it leaves', 'windows', async (page) => {
  await page.until("!!document.querySelector('#d-long') && !document.querySelector('[data-wui]:not([data-wui-ready])')");
  const widths = await page.js(`(() => { const box = document.querySelector('#d-long'); const read = () => [...box.children].map((part) => part.offsetWidth).join();
    box.showModal(); for (const a of box.getAnimations({ subtree: true })) a.finish(); const open = read(); box.close(); return [open, read()]; })()`);
  assert.equal(widths[1], widths[0]);
});

check('drawers: the four edges in both directions, pushed back by the heading, part of the page when wide', 'windows', async (page) => {
  await listening(page);
  const box = (id) => `(() => { const r = document.querySelector('#${id}').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(innerWidth - r.right), Math.round(innerHeight - r.bottom)]; })()`;
  const show = async (id) => { await page.js(`wui.use('#${id}').show()`); return page.js(box(id)); };
  const hide = (id) => page.js(`wui.use('#${id}').hide()`);
  assert.equal((await show('r-start'))[0], 0);
  await hide('r-start');
  assert.equal((await show('r-top'))[1], 0);
  await hide('r-top');
  assert.equal((await show('r-bottom'))[3], 0);
  await hide('r-bottom');
  assert.deepEqual(await show('r-full'), [0, 0, 0, 0]);
  await hide('r-full');
  await page.js("document.documentElement.dir = 'rtl'");
  assert.equal((await show('r-start'))[2], 0);
  // Pushed towards its own edge (the right one here).
  const at = await page.js("(() => { const r = document.querySelector('#r-start h2').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, document.querySelector('#r-start').offsetWidth]; })()");
  const mouse = (type, x) => page.call('Input.dispatchMouseEvent', { type, x, y: at[1], button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  await mouse('mousePressed', at[0]);
  for (let i = 1; i <= 5; i++) await mouse('mouseMoved', at[0] + (at[2] * 0.6 * i) / 5);
  await mouse('mouseReleased', at[0] + at[2] * 0.6);
  await page.until(`!${open('r-start')}`);
  await page.js("document.documentElement.dir = 'ltr'");
  await page.until("seen.includes('hidden r-start')");
  assert.equal(await page.js("document.querySelector('#r-filters').checkVisibility()"), true);
  assert.equal(await page.js("document.querySelector('[commandfor=r-filters][command=show-modal]').checkVisibility()"), false);
  await page.call('Emulation.setDeviceMetricsOverride', { width: 500, height: 800, deviceScaleFactor: 1, mobile: false });
  await page.until("!document.querySelector('#r-filters').checkVisibility()");
  await page.click('[commandfor="r-filters"][command="show-modal"]');
  await page.until("document.querySelector('#r-filters').matches(':modal')");
  await page.call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await page.until("!document.querySelector('#r-filters').matches(':modal') && document.querySelector('#r-filters').checkVisibility()");
});

check('menus: placement, events, two-line and switched-off entries, staying open, a form', 'windows', async (page) => {
  await listening(page);
  const account = '#w-menu [data-wui=dropdown]';
  await page.js(`document.querySelector('${account}').focus()`);
  await page.key('Enter');
  await page.until("seen.includes('shown menu') && document.activeElement.textContent.startsWith('Profile')");
  assert.deepEqual(await page.js("[document.activeElement.getAttribute('aria-label'), !!document.getElementById(document.activeElement.getAttribute('aria-describedby'))]"), ['Profile', true]);
  assert.ok(await page.js(`(() => { const b = document.querySelector('${account}').getBoundingClientRect(); const m = document.querySelector('${account} + ul').getBoundingClientRect(); return m.left >= b.right; })()`), 'at the end from md on');
  await page.key('End');
  await page.key('ArrowUp');
  await page.key('ArrowUp');
  assert.equal(await page.js('document.activeElement.textContent'), 'Billing');
  await page.key('Enter');
  assert.ok(await page.js(`document.querySelector('${account} + ul').matches(':popover-open')`), 'switched off: nothing happens');
  await page.key('Escape');
  await page.until(`document.activeElement.matches('${account}') && seen.includes('hidden menu')`);
  await page.js("addEventListener('wui:show', (e) => e.preventDefault(), { once: true })");
  await page.click(account);
  await sleep(200);
  assert.ok(await page.js(`!document.querySelector('${account} + ul').matches(':popover-open')`));
  await page.click('[popovertarget=m-view]');
  await page.until("document.querySelector('#m-view').matches(':popover-open')");
  // Where it is now: scrolling first would move the panel after its place was read.
  const [x, y] = await page.js("(() => { const r = document.querySelector('#m-view [aria-checked=false]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()");
  for (const type of ['mousePressed', 'mouseReleased']) await page.call('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  assert.deepEqual(await page.js("[...document.querySelectorAll('#m-view button')].map((b) => b.getAttribute('aria-checked'))"), ['true', 'true']);
  assert.ok(await page.js("document.querySelector('#m-view').matches(':popover-open')"), 'stays open');
  await page.click('h1');
  await page.until(gone('m-view'));
  await page.click('[popovertarget=m-mailing]');
  await page.until("document.activeElement.id === 'm-mail'");
  assert.equal(await page.js("document.querySelector('#m-mailing').getAttribute('role')"), 'dialog');
  await page.key('a');
  await page.key('ArrowDown');
  assert.equal(await page.js('document.activeElement.value'), 'a');
  await page.key('Escape');
  await page.until(gone('m-mailing'));
});

check('popovers and tooltips: triggers, sides, an arrow, content, events, switched off', 'windows', async (page) => {
  await listening(page);
  const click = '#w-popover [data-wui-title=Delivery]';
  const panel = `document.getElementById(document.querySelector('${click}').getAttribute('aria-controls'))`;
  await page.click(click);
  await page.until(`${panel}.matches(':popover-open') && seen.includes('shown popover')`);
  assert.deepEqual(await page.js(`[${panel}.getAttribute('role'), document.getElementById(${panel}.getAttribute('aria-labelledby')).textContent, ${panel}.dataset.wuiSide, document.querySelector('${click}').getAttribute('aria-expanded')]`), ['dialog', 'Delivery', 'bottom', 'true']);
  await page.key('Escape');
  await page.until(`!${panel}.matches(':popover-open') && seen.includes('hidden popover')`);
  await page.js(`wui.use('${click}').setContent({ content: '<b>text</b>' })`);
  await page.js(`wui.use('${click}').show()`);
  assert.deepEqual(await page.js(`[${panel}.querySelector('b'), ${panel}.querySelector('.wui-popover-body').textContent]`), [null, '<b>text</b>']);
  await page.click('h1');
  await page.until(`!${panel}.matches(':popover-open')`);
  assert.equal(await page.js(`(async () => { const p = wui.get('${click}'); p.disable(); const no = await p.show(); p.enable(); return no; })()`), false);
  await page.click('#w-popover [data-wui-template]');
  await page.until("!!document.querySelector('.wui-popover:popover-open a[href=\"#w-popover\"]')");
  await page.key('Tab');
  assert.equal(await page.js('document.activeElement.textContent'), 'Read more');
  await page.key('Escape');
  await page.until("document.activeElement.matches('[data-wui-template]')");
  const side = async (selector) => {
    await page.js(`wui.use('${selector}').show()`);
    const seenAt = await page.js(`(() => { const b = document.querySelector('${selector}').getBoundingClientRect(); const t = wui.get('${selector}').panel.getBoundingClientRect(); return t.bottom <= b.top ? 'top' : t.top >= b.bottom ? 'bottom' : t.right <= b.left ? 'left' : 'right'; })()`);
    await page.js(`wui.get('${selector}').hide()`);
    return seenAt;
  };
  const tip = (at) => `#w-tooltip ${at ? `[data-wui-placement=${at}]` : 'button:not([data-wui-placement])'}`;
  assert.deepEqual([await side(tip('')), await side(tip('bottom')), await side(tip('start'))], ['top', 'bottom', 'left']);
  await page.js("document.documentElement.dir = 'rtl'");
  assert.equal(await side(tip('start')), 'right');
  await page.js("document.documentElement.dir = 'ltr'");
  await page.click(tip('end'));
  await page.until(`document.querySelector('${tip('end')}') && wui.get('${tip('end')}').isShown`);
  await page.key('Escape');
  await page.until(`!wui.get('${tip('end')}').isShown`);
});

check('toasts written in the page: show, hide by itself or not, events, refusal, place', 'windows', async (page) => {
  await listening(page);
  await page.click('[data-wui-target="#n-saved"]');
  await page.until("seen.includes('shown n-saved')");
  assert.deepEqual(await page.js("[document.querySelector('#n-saved').closest('.wui-toasts').getAttribute('role'), document.querySelector('#n-saved').getBoundingClientRect().top < innerHeight / 3, wui.get('#n-saved').isShown]"), ['status', true, true]);
  await page.until("seen.includes('hidden n-saved') && document.querySelector('#n-saved').hidden", 7000);
  await page.click('[data-wui-target="#n-stays"]');
  await page.until("seen.includes('shown n-stays')");
  await page.js("addEventListener('wui:hide', (e) => e.preventDefault(), { once: true })");
  await page.click('#n-stays .wui-close');
  await sleep(200);
  assert.equal(await page.js("wui.get('#n-stays').isShown"), true);
  await page.click('#n-stays .wui-close');
  await page.until("seen.includes('hidden n-stays')");
  await page.js("wui.notify('Above', { title: 'Note', place: 'top-end', duration: 0 })");
  await page.until("document.querySelector('.wui-toasts[data-wui-place=top-end] .wui-toast')?.getBoundingClientRect().top < 100");
  assert.equal(await page.js("wui.get(document.querySelector('[data-wui-place=top-end] .wui-toast')).hide()"), true);
  assert.equal(await page.js("document.querySelectorAll('[data-wui-place=top-end] .wui-toast').length"), 0);
});

check('windows and panels in both schemes and right to left: nothing scrolls sideways', 'windows', async (page) => {
  await listening(page);
  for (const [scheme, dir] of [['light', 'rtl'], ['dark', 'ltr']]) {
    await page.js(`(() => { const d = document.documentElement; d.dataset.wuiScheme = '${scheme}'; d.dir = '${dir}'; })()`);
    for (const width of [1280, 360]) {
      await page.call('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false });
      await sleep(150);
      assert.ok(await page.js('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), `${scheme} ${dir} ${width}`);
    }
  }
});

// Cards, lists and navigation (0.3).
async function ready(page) {
  await page.until("!document.querySelector('[data-wui]:not([data-wui-ready]):not([data-wui=none])')");
  await page.js(`(() => { window.seen = []; for (const n of ['show', 'shown', 'hide', 'hidden', 'slide', 'slid', 'activate', 'fit']) document.addEventListener('wui:' + n, (e) => seen.push(n + ' ' + (e.target.id || e.detail.kind))); })()`);
}
const style = (selector, property, pseudo = null) => `getComputedStyle(document.querySelector('${selector}'), ${pseudo ? `'${pseudo}'` : null}).getPropertyValue('${property}')`;

check('accordion: all at once, events, refusal, one at a time, variants', 'variants', async (page) => {
  await ready(page);
  const opened = "[...document.querySelectorAll('#v-acc > details')].map((d) => d.open).join()";
  const button = '[data-wui="expand"]';
  await page.click(button);
  await page.until(`seen.filter((s) => s.startsWith('shown')).length >= 2 && document.querySelector('${button}').getAttribute('aria-expanded') === 'true'`);
  assert.equal(await page.js(opened), 'true,true');
  assert.equal(await page.js("wui.use('#v-acc').hide()"), true);
  await page.js("document.addEventListener('wui:show', (e) => e.preventDefault(), { once: true })");
  await page.click('#v-acc summary');
  await sleep(100);
  assert.equal(await page.js(opened), 'false,false');
  await page.click('#v-acc summary');
  await page.until("document.querySelector('#v-acc details').open");
  await page.click('.wui-accordion-plus details:not([open]) summary');
  await page.until("document.querySelectorAll('.wui-accordion-plus details[open]').length === 1");
  assert.match(await page.js(style('.wui-accordion-plus details[open] summary', 'mask-image', '::after')), /url/);
  assert.equal(await page.js(style('.wui-accordion-flush', 'border-top-width')), '0px');
});

check('alerts and chips are dismissed: events, refusal, focus moves on, kept ones come back', 'variants', async (page) => {
  await ready(page);
  await page.js("document.addEventListener('wui:hide', (e) => e.preventDefault(), { once: true }); document.querySelector('#v-alert .wui-close').click()");
  await sleep(100);
  assert.equal(await page.js("!!document.querySelector('#v-alert')"), true);
  await page.js("document.querySelector('#v-alert .wui-close').focus()");
  await page.key('Enter');
  await page.until("!document.querySelector('#v-alert') && seen.includes('hidden v-alert')");
  assert.equal(await page.js("document.activeElement === document.querySelector('#v-kept .wui-close')"), true);
  assert.equal(await page.js("wui.use('#v-kept').hide()"), true);
  assert.equal(await page.js("document.querySelector('#v-kept').checkVisibility()"), false);
  assert.equal(await page.js("wui.use('#v-kept').show()"), true);
  await page.click('[aria-label="Remove Rope"]');
  await page.until("document.querySelectorAll('#v-dismiss .wui-chip').length === 2");
});

check('badges, avatars, breadcrumbs, pages, buttons, cards, lists, waiting and steps look as asked', 'variants', async (page) => {
  await ready(page);
  const width = (s) => page.js(`document.querySelector('${s}').getBoundingClientRect().width`);
  assert.ok(await width('.wui-avatar-xs') < await width('.wui-avatar-s') && await width('.wui-avatar-l') < await width('.wui-avatar-xl'));
  assert.notEqual(await page.js(style('[data-status=online]', 'background-color', '::after')), await page.js(style('[data-status=busy]', 'background-color', '::after')));
  assert.notEqual(await page.js(style('.wui-badge-solid', 'background-color')), await page.js(style('.wui-badge-line', 'background-color')));
  assert.match(await page.js(style('.wui-crumbs-arrow li + li', 'mask-image', '::before')), /url/);
  assert.match(await page.js(style('.wui-crumbs-dot li + li', 'content', '::before')), /•/);
  assert.ok(await page.js("document.querySelector('.wui-xsmall').getBoundingClientRect().height >= 24"));
  assert.ok(await page.js("(() => { const b = document.querySelector('.wui-block'); return Math.abs(b.getBoundingClientRect().width - b.parentElement.getBoundingClientRect().width) < 2; })()"));
  const off = await page.js(style('#v-buttons label.wui-button', 'background-color'));
  await page.click('#v-buttons label.wui-button');
  assert.equal(await page.js("document.querySelector('#v-buttons [type=checkbox]').checked"), true);
  assert.notEqual(await page.js(style('#v-buttons label.wui-button', 'background-color')), off);
  await page.click('#v-buttons [aria-pressed]');
  assert.equal(await page.js("document.querySelector('#v-buttons [aria-pressed]').getAttribute('aria-pressed')"), 'true');
  assert.ok(await page.js("(() => { const [a, b] = document.querySelector('.wui-join-down').children; return b.getBoundingClientRect().top > a.getBoundingClientRect().top; })()"));
  assert.ok(await page.js("(() => { const c = document.querySelector('.wui-card-row'), [i, t] = c.children; return i.getBoundingClientRect().right <= t.getBoundingClientRect().left + 1; })()"), 'picture beside the text');
  assert.ok(await page.js("(() => { const c = [...document.querySelectorAll('.wui-card-group > .wui-card')].map((e) => e.getBoundingClientRect().height); return Math.max(...c) - Math.min(...c) < 1; })()"));
  assert.match(await page.js(style('.wui-items-numbered > li', 'content', '::before')), /counter/);
  assert.ok(await page.js("new Set([...document.querySelectorAll('.wui-items-across > *')].map((e) => e.getBoundingClientRect().top)).size === 1"));
  assert.ok(await page.js("document.querySelector('.wui-pager-small a').getBoundingClientRect().height < document.querySelector('.wui-pager-large a').getBoundingClientRect().height"));
  assert.match(await page.js(style('.wui-skeleton-wave', 'animation-name')), /wui-wave/);
  assert.equal(await page.js(style('.wui-spinner-grow', 'animation-name')), 'wui-grow');
  assert.ok(await page.js("document.querySelector('.wui-spinner-s').offsetWidth < document.querySelector('.wui-spinner-l').offsetWidth"));
  assert.ok(await page.js("document.querySelector('.wui-progress-thin').offsetHeight < document.querySelector('.wui-progress-thick').offsetHeight"));
  assert.equal(await page.js("document.querySelector('.wui-progress-box > span').checkVisibility()"), true);
  const tops = (s) => page.js(`new Set([...document.querySelectorAll('${s} > .wui-step')].map((e) => Math.round(e.getBoundingClientRect().top))).size`);
  assert.equal(await tops('.wui-steps-line'), 1);
  assert.equal(await tops('.wui-steps-down'), 3);
  assert.equal(await tops('.wui-steps-across-lg'), 1);
  await page.call('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: false });
  await sleep(200);
  assert.equal(await tops('.wui-steps-across-lg'), 3);
  assert.ok(await page.js("(() => { const c = document.querySelector('.wui-card-row'), [i, t] = c.children; return i.getBoundingClientRect().bottom <= t.getBoundingClientRect().top + 1; })()"), 'picture above the text on a phone');
});

check('links that do not fit: what stays, the words, the place, collapse under a breakpoint, events', 'variants', async (page) => {
  await ready(page);
  const shown = (id) => `[...document.querySelectorAll('#${id} > li:not(.wui-nav-more)')].length`;
  assert.equal(await page.js(`${shown('v-fit-all')}`), 7);
  assert.equal(await page.js("document.querySelector('#v-fit-two ~ .wui-menu li')?.textContent ?? ''"), '', 'everything fits on a wide screen');
  await page.call('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: false });
  await page.until(`${shown('v-fit-all')} === 0 && seen.includes('fit v-fit-all')`);
  assert.equal(await page.js("document.querySelector('#v-fit-all > li:first-child button').textContent"), 'Menu');
  assert.ok(await page.js(`${shown('v-fit-two')} >= 2 && wui.get('#v-fit-two', 'fit').hidden > 0`));
  assert.equal(await page.js("document.querySelector('#v-fit-two > .wui-nav-more button').textContent"), 'Everything else');
});

check('navbar: the links are a drawer on a phone and part of the bar when wide', 'variants', async (page) => {
  await ready(page);
  assert.equal(await page.js("document.querySelector('#v-nav').checkVisibility() && !document.querySelector('#v-navbar .wui-navbar-toggle').checkVisibility()"), true);
  await page.call('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: false });
  await page.until("!document.querySelector('#v-nav').checkVisibility()");
  await page.click('#v-navbar .wui-navbar-toggle');
  await page.until("document.querySelector('#v-nav').matches(':modal')");
  await page.key('Escape');
  await page.until("!document.querySelector('#v-nav').open");
});

check('navbar: the current link is marked under the word in a row of links, at its side in a drawer', 'variants', async (page) => {
  await ready(page);
  // The offsets of the marker's shadow, across and down.
  const mark = (link) => page.js(`getComputedStyle(document.querySelector('${link}')).boxShadow.match(/-?[\\d.]+px -?[\\d.]+px/)?.[0]`);
  const [bar, fit, drawer] = ['#v-nav [aria-current]', '#v-navbar .wui-nav-fit [aria-current]', '#v-nav [aria-current]'];
  for (const theme of ['plainsong', 'planroom', 'switchyard']) {
    await page.js(`document.documentElement.dataset.wuiTheme = '${theme}'`);
    await sleep(300);
    assert.deepEqual([await mark(bar), await mark(fit)], ['0px -3px', '0px -3px'], theme);
  }
  await page.call('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: false });
  await page.until("!document.querySelector('#v-nav').checkVisibility()");
  await page.click('#v-navbar .wui-navbar-toggle');
  await page.until("document.querySelector('#v-nav').matches(':modal')");
  await sleep(300);
  assert.equal(await mark(drawer), '3px 0px');
});

check('navbar: in the drawer on a phone the links stand one under another', 'variants', async (page) => {
  await ready(page);
  await page.call('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: false });
  await page.until("!document.querySelector('#v-nav').checkVisibility()");
  await page.click('#v-navbar .wui-navbar-toggle');
  await page.until("document.querySelector('#v-nav').matches(':modal')");
  const tops = await page.js("[...document.querySelectorAll('#v-nav .wui-nav > li')].map((li) => li.offsetTop)");
  assert.ok(tops.length === 3 && tops[0] < tops[1] && tops[1] < tops[2], `tops ${tops}`);
});

check('contents that follow: its own box, the link above, the event, smooth without losing the keyboard', 'variants', async (page) => {
  await ready(page);
  await page.js("document.querySelector('#v-scroll').scrollIntoView({ block: 'center' })");
  await page.js("(() => { const b = document.querySelector('#v-scroll'); b.scrollTop = document.querySelector('#v-s3').offsetTop; })()");
  await page.until("document.querySelector('a[href=\"#v-s3\"]').getAttribute('aria-current') === 'location'");
  assert.equal(await page.js("document.querySelector('a[href=\"#v-s2\"]').hasAttribute('data-wui-within') && seen.some((s) => s.startsWith('activate'))"), true);
  await page.click('a[href="#v-s5"]');
  await page.until(`document.activeElement.id === 'v-s5' && location.hash === '#v-s5' && document.querySelector('a[href="#v-s5"]').getAttribute('aria-current') === 'location'`);
});

check('tabs: from code, events both ways, refusal, fade', 'variants', async (page) => {
  await ready(page);
  await page.click('[data-demo=tab]');
  await page.until("document.querySelector('#v-t2').checkVisibility() && seen.includes('shown v-second')");
  assert.equal(await page.js("document.querySelector('#v-second').getAttribute('aria-selected')"), 'true');
  assert.equal(await page.js(style('#v-t2', 'animation-name')), 'wui-fade-in');
  assert.equal(await page.js("(async () => { addEventListener('wui:hide', (e) => e.preventDefault(), { once: true }); return wui.use('#v-tabs .wui-tab').show(); })()"), false);
  assert.equal(await page.js("document.querySelector('#v-t2').checkVisibility()"), true);
});

check('carousel: ends, wrap, keys, methods and events, moving by itself with a pause, fading', 'variants', async (page) => {
  await ready(page);
  const at = (n) => `wui.get(document.querySelectorAll('#v-carousel .wui-carousel')[${n}]).index`;
  const nth = (n) => `document.querySelectorAll('#v-carousel .wui-carousel')[${n}]`;
  const moving = `wui.use(${nth(0)})`;
  assert.equal(await page.js(`${moving}.isPlaying`), true);
  assert.equal(await page.js(`${nth(0)}.querySelector('[aria-label=Pause]') !== null`), true);
  await page.js(`${nth(0)}.querySelector('[aria-label=Pause]').click()`);
  assert.equal(await page.js(`${moving}.isPlaying`), false);
  assert.equal(await page.js(`${moving}.play()`), true);
  await page.until(`${at(0)} === 1`, 9000);
  assert.equal(await page.js(`${moving}.pause()`), true);
  // The third one does not wrap.
  assert.equal(await page.js(`${nth(2)}.querySelector('[aria-label=Previous]').getAttribute('aria-disabled')`), 'true');
  assert.equal(await page.js(`wui.use(${nth(2)}).prev()`), false);
  await page.js(`${nth(2)}.querySelector('.wui-slides').focus()`);
  await page.key('ArrowRight');
  await page.until(`${at(2)} === 1 && seen.filter((s) => s === 'slid carousel').length > 0`);
  await page.key('End');
  await page.until(`${at(2)} === 2`);
  // The fading one goes round, and only the slide that is shown can be reached.
  assert.equal(await page.js(`wui.use(${nth(1)}).prev()`), true);
  assert.equal(await page.js(`[...${nth(1)}.querySelectorAll('.wui-slides > *')].map((s) => s.inert).join()`), 'true,true,false');
  assert.equal(await page.js(`(async () => { addEventListener('wui:slide', (e) => e.preventDefault(), { once: true }); return wui.use(${nth(1)}).next(); })()`), false);
});

check('carousel waits for a yes when less motion is asked for', 'variants', async (page) => {
  await page.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await page.html('<div class="wui-carousel" data-wui="carousel" data-wui-autoplay="300" id="calm"><div class="wui-slides"><p>a</p><p>b</p></div></div>');
  await page.until("!!document.querySelector('#calm[data-wui-ready]')");
  await sleep(700);
  assert.equal(await page.js("wui.get('#calm').isPlaying || wui.get('#calm').index"), 0);
  assert.equal(await page.js("!!document.querySelector('#calm [aria-label=Play]')"), true);
});

check('cards, lists and navigation in both schemes and right to left: nothing scrolls sideways', 'variants', async (page) => {
  await ready(page);
  for (const [scheme, dir] of [['light', 'rtl'], ['dark', 'ltr']]) {
    await page.js(`(() => { const d = document.documentElement; d.dataset.wuiScheme = '${scheme}'; d.dir = '${dir}'; })()`);
    for (const width of [1280, 360]) {
      await page.call('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false });
      await sleep(150);
      assert.ok(await page.js('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), `${scheme} ${dir} ${width}`);
    }
  }
});

// ── Found by the audit of 0.3 ──
/** Puts a piece of page in and waits until every behaviour in it has started. */
async function put(page, markup) {
  await page.html(`<div id="t">${markup}</div>`);
  // The page's policy refuses style attributes; set from script they are its own.
  await page.js("document.querySelectorAll('#t [data-css]').forEach((e) => { e.style.cssText = e.dataset.css; })");
  await page.until("!!document.querySelector('#t') && !document.querySelector('#t [data-wui]:not([data-wui-ready])')");
}
const value = (selector) => `document.querySelector('${selector}').value`;

check('a pasted code keeps every digit; digits by default; a length that cannot freeze', '', async (page) => {
  await put(page, '<input id="c" class="wui-input wui-code" data-wui="code" maxlength="6"><input id="long" class="wui-input wui-code" data-wui="code" maxlength="100000" data-chars="any">');
  await page.js("document.querySelector('#c').focus()");
  await page.call('Input.insertText', { text: '123-456' });
  assert.equal(await page.js(value('#c')), '123456');
  await page.js("wui.get('#c').clear(); (() => { const d = new DataTransfer(); d.setData('text/plain', ' 98 76 54 '); document.querySelector('#c').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); })()");
  assert.deepEqual(await page.js("[wui.get('#c').getValue(), document.querySelector('#c').inputMode, document.querySelector('#c').autocomplete]"), ['987654', 'numeric', 'one-time-code']);
  assert.equal(await page.js("document.querySelectorAll('#long ~ .wui-otp-cells .wui-otp-box').length"), 32);
});

check('More with only an icon has a name; the row collapses by its own width; what must stay wraps', '', async (page) => {
  await put(page, '<div data-css="width:9rem"><ul class="wui-nav" id="n" data-wui="fit" data-wui-label="" data-wui-icon="more"><li><a href="#a">Overview of all</a></li><li><a href="#b">Second page</a></li><li><a href="#c">Third page</a></li></ul></div><div data-css="width:30rem"><ul class="wui-nav" id="p" data-wui="fit" data-wui-collapse="600"><li><a href="#a">One</a></li><li><a href="#b">Two</a></li></ul></div><div data-css="width:10rem"><ul class="wui-nav" id="k" data-wui="fit" data-wui-keep="2" data-wui-label="Everything else"><li><a href="#a">Overview</a></li><li><a href="#b">Invoices</a></li><li><a href="#c">Third</a></li></ul></div>');
  await page.until("!!document.querySelector('#n > .wui-nav-more') && !!document.querySelector('#p > .wui-nav-more')");
  assert.equal(await page.js("document.querySelector('#n > .wui-nav-more button').getAttribute('aria-label')"), 'More');
  assert.equal(await page.js("wui.get('#p').hidden"), 1);
  assert.ok(await page.js("[...document.querySelectorAll('#k > li')].every((li) => li.getBoundingClientRect().right <= document.querySelector('#k').getBoundingClientRect().right + 1)"), 'nothing is cut off');
});

check('a calendar of three months stays on a small screen, and shows one', '', async (page) => {
  await put(page, '<div data-wui="calendar" data-months="3" data-own><input id="d" type="date" class="wui-input" aria-label="Day" value="2027-03-10"></div>');
  await page.call('Emulation.setDeviceMetricsOverride', { width: 420, height: 480, deviceScaleFactor: 1, mobile: false });
  await page.click('#t .wui-date-button');
  await page.until("!!document.querySelector('.wui-calendar:popover-open table')");
  assert.equal(await page.js("document.querySelectorAll('.wui-calendar:popover-open table').length"), 1);
  await sleep(300);
  assert.ok(await page.js("(() => { const p = document.querySelector('.wui-calendar:popover-open'); const r = p.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && (p.scrollHeight <= p.clientHeight + 1 || getComputedStyle(p).overflowY === 'auto'); })()"));
});

check('a calendar on a phone at the largest size shows all seven days', '', async (page) => {
  await page.call('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: false });
  await page.js("document.documentElement.dataset.wuiSize = 'xl'");
  await put(page, '<div class="wui-card"><div data-wui="calendar" data-inline><input type="date" class="wui-input" aria-label="Day" value="2027-03-10"></div></div>');
  await sleep(200);
  assert.ok(await page.js("(() => { const p = document.querySelector('#t .wui-calendar').getBoundingClientRect(); return [...document.querySelectorAll('#t [data-day]')].every((b) => { const r = b.getBoundingClientRect(); return r.left >= p.left && r.right <= p.right; }); })()"));
});

check('calendar: methods, events, one field for a range, words shown elsewhere, a first day that is nonsense', '', async (page) => {
  await put(page, '<div id="one" data-wui="calendar" data-range data-own data-first="mon" data-display="#shown" data-locale="da-DK"><input class="wui-input" aria-label="Stay"></div><p id="shown">Nothing yet</p>');
  await page.js("window.ev = []; for (const n of ['show', 'shown', 'hide', 'hidden', 'change']) document.querySelector('#one').addEventListener('wui:' + n, (e) => ev.push(n))");
  assert.equal(await page.js("wui.use('#one').show()"), true);
  await page.until("ev.includes('shown')");
  await page.js("document.querySelector('.wui-calendar:popover-open [data-day]').click()");
  await page.js("wui.get('#one').setSelectedDates(['2027-01-02', '2027-01-09'])");
  assert.equal(await page.js("document.querySelector('#one input').value"), '2027-01-02 – 2027-01-09');
  assert.deepEqual(await page.js("wui.get('#one').getSelectedDates()"), ['2027-01-02', '2027-01-09']);
  assert.match(await page.js("document.querySelector('#shown').textContent"), /jan.*–.*jan/);
  await page.js("wui.get('#one').hide()");
  await page.until("ev.includes('hidden')");
  assert.ok(await page.js("['show', 'change', 'hide'].every((n) => ev.includes(n))"));
});

check('pick: accents, a separator, methods, events that can refuse, chips by the keyboard, no search', '', async (page) => {
  await put(page, '<div id="p" data-wui="pick" data-chips data-create data-separator=","><select multiple aria-label="Where"><option value="c">Café</option><option value="b">Bakery</option><option value="s">Shop</option></select></div><div id="q" data-wui="pick" data-search="false"><select aria-label="Plain"><option value="1">One</option><option value="2">Two</option></select></div>');
  await page.js("window.ev = []; for (const n of ['show', 'shown', 'hide', 'hidden', 'add', 'remove', 'select', 'change']) document.querySelector('#p').addEventListener('wui:' + n, () => ev.push(n))");
  const chosen = () => page.js("wui.get('#p').getValues()");
  await page.js("wui.get('#p').show()");
  await page.until("document.activeElement.getAttribute('role') === 'combobox'");
  await page.call('Input.insertText', { text: 'cafe' });
  assert.equal(await page.js("document.querySelector('#p [popover]:popover-open [data-value=c]')?.textContent"), 'Café');
  await page.js("document.querySelector('#p [role=combobox]').value = ''");
  await page.call('Input.insertText', { text: "bakery, a$&b$'c," });
  assert.deepEqual(await chosen(), ['b', "a$&b$'c"]);
  await page.call('Input.insertText', { text: 'x$&y' });
  assert.equal(await page.js("document.querySelector('#p [data-new]').textContent"), 'Add “x$&y”');
  await page.js("wui.get('#p').hide()");
  await page.until("ev.includes('hidden')");
  assert.equal(await page.js("(document.querySelector('#p').addEventListener('wui:add', (e) => e.preventDefault(), { once: true }), wui.get('#p').add('s'))"), false);
  assert.equal(await page.js("wui.get('#p').add('s')"), true);
  await page.js("[...document.querySelectorAll('#p .wui-pick-chips button')].at(-1).focus()");
  await page.key('ArrowLeft', { modifiers: 8 });
  await page.key('Delete', { vk: 46 });
  assert.equal((await chosen()).length, 1);
  assert.equal(await page.js("wui.get('#p').clear()"), true);
  assert.deepEqual(await chosen(), []);
  assert.ok(await page.js("['show', 'shown', 'hide', 'add', 'remove', 'select', 'change'].every((n) => ev.includes(n))"));
  await page.js("wui.get('#q').show()");
  await page.until("document.activeElement.getAttribute('role') === 'listbox'");
  await page.key('ArrowDown');
  await page.key('Enter');
  assert.equal(await page.js(value('#q select')), '2');
});

check('range, strength and code have instances, also before they have started; strength tells a change of level', '', async (page) => {
  await put(page, '<div id="r" data-wui="range"><input type="range" aria-label="R" value="10"></div><div id="s" data-wui="password" data-strength><input type="password" class="wui-input" aria-label="Password"></div><input type="password" id="own" aria-label="Own"><div id="m" data-wui="password" data-input="#own"></div>');
  await page.js("window.levels = []; document.addEventListener('wui:strength', (e) => levels.push(e.detail.level)); window.values = []; document.addEventListener('wui:changed', (e) => values.push(e.detail.value))");
  await page.js("wui.use('#r').set(40)");
  assert.deepEqual(await page.js('values'), [40]);
  await page.js("document.querySelector('#s input').focus()");
  await typed(page, 'abcd');
  assert.deepEqual(await page.js('levels'), ['weak']);
  assert.deepEqual(await page.js("wui.use('#s').evaluate('Harbour-Lantern-72!')"), { score: 4, level: 'strong' });
  await page.js("document.querySelector('#own').focus()");
  await typed(page, 'x');
  assert.equal(await page.js("document.querySelector('#m .wui-strength').dataset.score"), '1');
  assert.equal(await page.js("(async () => { const b = document.createElement('input'); b.className = 'wui-input wui-code'; b.dataset.wui = 'code'; b.maxLength = 4; document.querySelector('#t').append(b); await wui.use(b).setValue('12a3'); return b.value; })()"), '123');
});

check('a popover on focus opens with the mouse; a template by selector is copied and the page keeps its own', '', async (page) => {
  await put(page, '<button type="button" id="f" data-wui="popover" data-wui-trigger="focus" data-wui-content="Press elsewhere">Focus</button> <button type="button" id="v" data-wui="popover" data-wui-template=".victim">Copy</button><p class="victim" id="victim">keep <b>me</b></p>');
  await page.click('#f');
  await page.until("!!document.querySelector('.wui-popover:popover-open')");
  await page.click('#v');
  await page.until("[...document.querySelectorAll('.wui-popover:popover-open')].some((p) => p.textContent === 'keep me')");
  await page.js("document.querySelector('#v').removeAttribute('data-wui')");
  await sleep(100);
  assert.equal(await page.js("document.querySelector('#victim')?.textContent"), 'keep me');
  assert.equal(await page.js("document.querySelector('#victim').closest('.wui-popover')"), null);
});

check('toggler and dismiss reach nothing that matters; an unknown command and a menu without a panel do no harm', '', async (page) => {
  await put(page, '<iframe id="i" sandbox="" title="x"></iframe><a id="a" href="#x">a</a><button type="button" data-wui="toggler" data-wui-target="#i" data-wui-attribute="sandbox">s</button><button type="button" data-wui="toggler" data-wui-target="#a" data-wui-attribute="ping" data-wui-value="/echo">p</button><button type="button" data-wui="dismiss" data-wui-target="main">d</button><dialog class="wui-dialog" id="dg"></dialog><button type="button" commandfor="dg" command="constructor">c</button><button type="button" id="nope" data-wui="menu" popovertarget="missing">n</button>');
  for (const n of [1, 2, 3, 4]) await page.js(`document.querySelectorAll('#t button')[${n - 1}].click()`);
  await sleep(300);
  assert.deepEqual(await page.js("[document.querySelector('#i').hasAttribute('sandbox'), document.querySelector('#a').hasAttribute('ping'), !!document.querySelector('main')]"), [true, false, true]);
  assert.equal(await page.js("wui.use('#nope').show()"), undefined);
}, { allow: /never switches/ });

check('contents that follow: a line given in percent', '', async (page) => {
  await put(page, '<ul class="wui-nav" data-wui="spy" data-wui-top-margin="50%"><li><a href="#z1">1</a></li><li><a href="#z2">2</a></li></ul><section id="z1" data-css="height:600px">1</section><section id="z2" data-css="height:2000px">2</section>');
  await page.js("scrollTo(0, document.querySelector('#z2').getBoundingClientRect().top + scrollY - 200)");
  await page.until("document.querySelector('a[href=\"#z2\"]').getAttribute('aria-current') === 'location'");
});

check('tabs made of buttons', '', async (page) => {
  await put(page, '<div class="wui-tabs" data-wui="tabs"><button type="button" data-wui-target="#b1">One</button><button type="button" data-wui-target="#b2">Two</button></div><section id="b1">1</section><section id="b2">2</section>');
  assert.deepEqual(await page.js("[document.querySelector('#t .wui-tabs').getAttribute('role'), document.querySelector('#b2').hidden]"), ['tablist', true]);
  await page.click('#t .wui-tabs button:nth-child(2)');
  assert.deepEqual(await page.js("[document.querySelector('#b1').hidden, document.querySelector('#b2').hidden]"), [true, false]);
});

check('on a phone a submenu takes its parent\'s place, with a way back', '', async (page) => {
  await page.call('Emulation.setDeviceMetricsOverride', { width: 360, height: 700, deviceScaleFactor: 1, mobile: false });
  await put(page, '<button type="button" id="m" class="wui-button" data-wui="dropdown">Export</button><ul><li><button type="button">PDF</button></li><li><span>Other</span><ul><li><button type="button">CSV</button></li></ul></li></ul>');
  await page.click('#m');
  await page.until("!!document.querySelector('#t .wui-dropdown:popover-open')");
  await page.js("document.querySelector('#t .wui-dropdown [aria-haspopup]').click()");
  await page.until("!!document.querySelector('#t .wui-menu-back')");
  assert.deepEqual(await page.js("[...document.querySelectorAll('#t .wui-dropdown:popover-open')].map((m) => getComputedStyle(m).visibility)"), ['hidden', 'visible']);
  await page.js("document.querySelector('#t .wui-menu-back').click()");
  assert.equal(await page.js("!document.querySelector('#t .wui-menu-back') && getComputedStyle(document.querySelector('#t .wui-dropdown')).visibility"), 'visible');
});

check('a popover menu marks what is switched on, and stays on a short screen', '', async (page) => {
  await page.call('Emulation.setDeviceMetricsOverride', { width: 740, height: 340, deviceScaleFactor: 1, mobile: false });
  await put(page, `<div data-css="height:150px"></div><button type="button" id="m" class="wui-button" data-wui="menu" popovertarget="mm">View</button><div id="mm" class="wui-menu wui-menu-scroll" popover><button type="button" aria-checked="true">Prices</button>${'<button type="button">More</button>'.repeat(8)}</div>`);
  await page.js("document.querySelector('#m').scrollIntoView({ block: 'center' }); document.querySelector('#m').click()");
  await page.until("!!document.querySelector('#mm:popover-open')");
  await sleep(300);
  assert.equal(await page.js("getComputedStyle(document.querySelector('#mm [aria-checked]'), '::after').visibility"), 'visible');
  assert.notEqual(await page.js("getComputedStyle(document.querySelector('#mm [aria-checked]'), '::after').content"), 'none');
  assert.ok(await page.js("(() => { const r = document.querySelector('#mm').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()"));
});

check('one drawer at a time', '', async (page) => {
  await put(page, '<dialog class="wui-dialog wui-drawer" id="da"><button type="button" id="go" commandfor="db" command="show-modal">b</button></dialog><dialog class="wui-dialog wui-drawer" id="db">b</dialog>');
  await page.js("wui.use('#da').show()");
  await page.js("document.querySelector('#go').click()");
  await page.until("document.querySelector('#db').open && !document.querySelector('#da').open");
  await page.js("wui.use('#da').show()");
  await page.until("document.querySelector('#da').open && !document.querySelector('#db').open");
});

check('carousel: a press stops it for good, goes on round, and takes controls of your own', '', async (page) => {
  await put(page, '<div class="wui-carousel wui-carousel-progress" id="cr" data-wui="carousel" data-wui-autoplay="600" data-wui-ends="loop" data-css="width:300px"><div class="wui-slides"><p>a</p><p>b</p><p>c</p></div><button type="button" data-wui-slide="2" id="third">third</button></div>');
  const where = "(() => { const s = document.querySelector('#cr .wui-slides'); return Math.round((s.children[wui.get('#cr').index].getBoundingClientRect().left - s.getBoundingClientRect().left)); })()";
  await page.js("window.ways = []; document.querySelector('#cr').addEventListener('wui:slid', (e) => ways.push([e.detail.to, e.detail.direction, e.detail.relatedTarget.textContent]))");
  await page.click('#third');
  await page.until("wui.get('#cr').index === 2");
  assert.equal(await page.js("wui.get('#cr').isPlaying"), false);
  await sleep(900);
  await page.js("wui.get('#cr').next()");
  assert.equal(await page.js('wui.get("#cr").index'), 0);
  assert.equal(await page.js(where), 0);
  assert.equal(await page.js("[...document.querySelectorAll('#cr .wui-slides > *')].some((s) => s.style.order)"), false);
  await page.js("wui.get('#cr').prev()");
  assert.deepEqual(await page.js('[wui.get("#cr").index, ways.at(-1)]'), [2, [2, 'right', 'c']]);
  assert.equal(await page.js(where), 0);
});

check('a stacked table keeps its caption wide; a badge on a figure card keeps its words; bars share one track', '', async (page) => {
  await page.call('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: false });
  await put(page, '<table class="wui-table wui-table-stack wui-table-stack-lg"><caption>No borders, no hover, stacked rows</caption><tbody><tr><td data-label="A">1</td></tr></tbody></table><dl data-css="width:7rem"><div class="wui-card wui-stat"><dt>Open</dt><strong>37</strong><span class="wui-badge wui-info wui-dot">5 new today</span></div></dl><div class="wui-progress-stack" data-css="width:200px"><i data-css="--wui-part:25"></i><i data-css="--wui-part:50"></i></div>');
  assert.ok(await page.js("document.querySelector('#t caption').getBoundingClientRect().width > 200"));
  assert.ok(await page.js("(() => { const b = document.querySelector('#t .wui-badge'); return b.scrollWidth <= b.clientWidth; })()"));
  assert.deepEqual(await page.js("[...document.querySelectorAll('#t .wui-progress-stack > i')].map((i) => i.offsetWidth)"), [50, 100]);
});

check('knob: the arrow keys and typing send the turn too, a script\'s change does not', 'common', async (page) => {
  await page.until(instrumentsReady);
  await page.js("window.sent = []; window.turns = []; wui.way('test', async (changes) => { sent.push(changes.lvl); }); addEventListener('wui:turn', (e) => turns.push(e.detail.what + ':' + e.detail.value))");
  await page.html('<input type="number" data-wui="knob" id="kn" name="lvl" aria-label="Lvl" value="12" data-to="test:">');
  await page.until("document.querySelector('#kn').dataset.wuiReady === ''");
  await page.js("document.querySelector('#kn').focus()");
  await page.key('ArrowUp');
  await page.key('ArrowDown');
  await page.js("document.querySelector('#kn').select()");
  for (const digit of '40') await page.key(digit);
  await page.key('Enter');
  await page.js("(() => { const e = document.querySelector('#kn'); e.value = 5; e.dispatchEvent(new Event('change', { bubbles: true })); })()");
  // The field still has the focus: the next key turns from where the script left it.
  await page.key('ArrowUp');
  await sleep(100);
  assert.deepEqual(await page.js('[turns, sent]'), [['right:13', 'left:12', 'right:40', 'right:6'], ['right', 'left', 'right', 'right']]);
});

check('tally: it rolls when a script writes the text, also after a live value, and leaves words alone', 'house', async (page) => {
  await page.until(instrumentsReady);
  await page.html('<strong data-wui="tally" id="tl" data-unit=" kW" data-wui-live="tl">10 kW</strong>');
  await page.until("document.querySelector('#tl').dataset.wuiReady === ''");
  await sleep(900);
  await page.js("window.seen = []; window.tl = document.querySelector('#tl'); new MutationObserver(() => seen.push(tl.textContent)).observe(tl, { childList: true, characterData: true, subtree: true })");
  const rolled = async (write, from, to, text = to) => {
    await page.js(`seen.length = 0; ${write}`);
    await page.until(`seen.length > 2 && tl.textContent === '${text} kW'`);
    assert.ok(await page.js(`seen.some((text) => parseFloat(text) > ${Math.min(from, to)} && parseFloat(text) < ${Math.max(from, to)})`), `${from} to ${to}`);
  };
  await rolled("tl.textContent = '90 kW'", 10, 90);
  await sleep(200);
  const drawn = await page.js('seen.length');
  await sleep(300);
  assert.equal(await page.js('seen.length'), drawn, 'its own drawing starts nothing');
  await rolled("wui.live.set('tl', 40)", 90, 40);
  await rolled("tl.textContent = '70 kW'", 40, 70);
  // Anything that is not one number and the unit is words.
  for (const words of ['–', '5 of 8 kW', '12:05', '1.234,5 kW']) {
    await page.js(`tl.textContent = '${words}'`);
    await sleep(900);
    assert.equal(await page.js('tl.textContent'), words);
  }
  // A minus sign is a minus, and the page's language says what groups and what divides.
  await rolled("tl.textContent = '\u221250 kW'", 70, -50);
  await page.js("document.documentElement.lang = 'da'");
  await rolled("tl.textContent = '1.234,5 kW'", -50, 1234.5, '1.234,5');
  await page.js("tl.textContent = '1.8 kW'"); // not a number in Danish
  await sleep(900);
  assert.equal(await page.js('tl.textContent'), '1.8 kW');
});

check('tally: taken away, it finishes a roll cut short and leaves words as they are', 'house', async (page) => {
  await page.until(instrumentsReady);
  await page.html('<div><strong data-wui="tally" id="words" data-unit=" kW">10 kW</strong><strong data-wui="tally" id="rolls" data-decimals="1">10</strong></div>');
  await page.until("document.querySelectorAll('#words[data-wui-ready], #rolls[data-wui-ready]').length === 2");
  await sleep(900);
  await page.js("window.a = document.querySelector('#words'); window.b = document.querySelector('#rolls'); a.textContent = 'offline'");
  await sleep(100);
  await page.js("b.textContent = '90.5'");
  await page.until("b.textContent !== '90.5'");
  await page.js('a.remove(); b.remove()');
  await sleep(100);
  assert.deepEqual(await page.js('[a.textContent, b.textContent]'), ['offline', '90.5']);
});

check('uploads: a file chosen again while it waits to go on keeps what has arrived', '', async (page) => {
  await page.until('!!window.WebLogic');
  await page.js(`(() => {
    window.started = 0; window.down = true;
    WebLogic.http.request = (url) => {
      if (url === '/start') return Promise.resolve({ data: { ticket: 't' + ++started, partBytes: 1000, parts: 2 } });
      if (url.endsWith('/1') && down) return Promise.reject(Object.assign(new Error('down'), { status: 500 }));
      return Promise.resolve({ data: { received: [0] } });
    };
    window.choose = (id) => { const input = document.querySelector(id); const d = new DataTransfer(); d.items.add(new File(['x'.repeat(1500)], 'a.txt', { lastModified: 1 })); input.files = d.files; input.dispatchEvent(new Event('change', { bubbles: true })); };
  })()`);
  await page.html('<form><input type="file" data-wui="files" id="many-again" name="f" multiple data-wl-upload="/start"><input type="file" data-wui="files" id="one-again" name="g" data-wl-upload="/start" data-wl-max-files="1"></form>');
  await page.until("document.querySelectorAll('form [data-wui-ready], form [data-wui-ready] input[type=file]').length >= 2");
  for (const [id, tickets] of [['#many-again', 1], ['#one-again', 2]]) {
    const row = `document.querySelector('${id} ~ ul li')`;
    await page.js(`down = true; choose('${id}')`);
    await page.until(`${row}?.dataset.state === 'waiting'`);
    await page.js(`window.first = ${row}; choose('${id}')`);
    await sleep(100);
    assert.deepEqual(await page.js(`[started, ${row} === first]`), [tickets, true], id);
    await page.js('down = false');
    await page.until(`${row}.dataset.state === 'done'`, 15000);
    assert.equal(await page.js('started'), tickets);
  }
});

check('asking for a change: a refusal of a replaced press is told, and the newer press stays', 'parts', async (page) => {
  await asks(page, '<select name="s" id="s" data-wui-send="test:" aria-label="S"><option>a</option><option>b</option><option>c</option></select><input type="password" name="pin" id="pin" data-wui="keypad" data-length="4" data-wui-send="test:" aria-label="Pin"><input type="number" name="lvl" id="lvl" data-wui="knob" value="1" data-to="test:" aria-label="Lvl">');
  await page.until("q('#pin').dataset.wuiReady === '' && q('#lvl').dataset.wuiReady === ''");
  await page.js("window.failed = []; addEventListener('wui:failed', (e) => failed.push([e.detail.name, e.detail.value, e.detail.replaced === true]))");
  const toasts = (text) => `[...document.querySelectorAll('.wui-toast')].filter((one) => one.textContent.includes('${text}')).length`;
  await page.js("change('#s', 'b'); change('#s', 'c')");
  await page.until('next.length === 1');
  await page.js("next.shift().reject(new Error('Not b'))");
  await page.until(`next.length === 1 && ${toasts('S: Not b')} === 1`);
  assert.deepEqual(await page.js("[q('#s').value, failed.splice(0), q('#s').getAttribute('aria-busy')]"), ['c', [['s', 'b', true]], 'true']);
  await page.js('next.shift().resolve()');
  await page.until("!q('#s').hasAttribute('aria-busy')");
  // A keypad does not empty itself over the newer code.
  await page.js("change('#pin', '1111'); change('#pin', '2222')");
  await page.until('next.length === 1');
  await page.js("next.shift().reject(new Error('Not 1111'))");
  await page.until(`next.length === 1 && ${toasts('Not 1111')} === 1`);
  assert.equal(await page.js("q('#pin').value"), '2222');
  await page.js('next.shift().resolve()');
  // Presses that are all sent at once: one reason is said once.
  await page.js("q('#lvl').focus()");
  for (let i = 0; i < 3; i++) await page.key('ArrowUp');
  await page.until('next.length === 3');
  await page.js("next.shift().reject(new Error('Stuck')); next.shift().reject(new Error('Stuck')); next.shift().resolve()");
  await page.until(`${toasts('Stuck')} > 0`);
  await sleep(150);
  assert.equal(await page.js(toasts('Stuck')), 1);
});

// ── Uploads in parts from the dropzone and the editor, on real WebLogic form fields ──
const told = (words) => `[...document.querySelectorAll('.wui-toast')].some((one) => one.textContent.includes(${JSON.stringify(words)}))`;
/** Draws pictures in the page and chooses them in the field, as somebody would. */
const choosePictures = (page, id, ...names) => page.js(`(async () => {
  const input = document.querySelector('${id}');
  const data = new DataTransfer();
  for (const name of ${JSON.stringify(names)}) {
    const canvas = Object.assign(document.createElement('canvas'), { width: 60, height: 40 });
    canvas.getContext('2d').fillRect(0, 0, 30, 20);
    const type = name.endsWith('.jpg') ? 'image/jpeg' : 'image/png';
    data.items.add(new File([await new Promise((done) => canvas.toBlob(done, type))], name, { type }));
  }
  input.files = data.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
})()`);

check('uploads: a dropzone and an editor on InParts fields send in parts, and the form sends their tickets', 'forms', async (page) => {
  const photos = "document.querySelector('#kf-pictures input[name=Photos]')";
  const form = `${photos}.form`;
  await page.until("!!document.querySelector('#kf-pictures .wui-dropzone') && !!document.querySelector('#kf-pictures .wui-editor-field')");
  assert.ok(await page.js(`Boolean(${photos}.dataset.wlUpload) && ${photos}.dataset.wlMaxFiles === '4'`));
  await choosePictures(page, '#kf-pictures input[name=Photos]', 'one.png', 'two.png');
  await page.until("document.querySelectorAll('#kf-pictures .wui-dropzone-sending[data-state=done]').length === 2");
  assert.deepEqual(await page.js(`[new FormData(${form}).getAll('Photos__parts').length, ${photos}.files.length]`), [2, 0]);
  // The order shown is the order sent.
  const tickets = await page.js(`new FormData(${form}).getAll('Photos__parts')`);
  await page.js("document.querySelectorAll('#kf-pictures .wui-dropzone-item')[1].querySelector('.wui-icon-left').click()");
  assert.deepEqual(await page.js(`new FormData(${form}).getAll('Photos__parts')`), tickets.toReversed());
  await choosePictures(page, '#kf-pictures input[name=Poster]', 'poster.png');
  await page.until("!!document.querySelector('#kf-pictures .wui-editor:not([aria-busy])')");
  await page.js("document.querySelector('#kf-pictures .wui-editor-end .wui-button:last-child').click()");
  await page.until("!!document.querySelector('#kf-pictures .wui-files li[data-state=done]')");
  assert.deepEqual(await page.js(`[new FormData(${form}).getAll('Poster__parts').length, document.querySelector('#kf-pictures input[name=Poster]').files.length]`), [1, 0]);
  await page.js(`${form}.requestSubmit()`);
  await page.until(told('Got: two.png, one.png, poster.png'));
  // What went with the form is gone from the fields.
  await page.until("!document.querySelector('#kf-pictures .wui-dropzone-item, #kf-pictures .wui-files li, #kf-pictures input[type=hidden][name$=__parts]')");
});

check('uploads: the dropzone pauses, goes on, holds the form back and keeps the field\'s limits', '', async (page) => {
  await page.until('!!window.WebLogic');
  // A made-up server: parts are answered only when told to.
  await page.js(`(() => {
    window.held = []; window.started = 0; window.cancelled = 0;
    WebLogic.http.request = (url, { signal } = {}) => {
      if (url === '/start') return Promise.resolve({ data: { ticket: 't' + ++started, partBytes: 1e7, parts: 1 } });
      if (url.endsWith('/cancel')) { cancelled++; return Promise.resolve({}); }
      if (url === '/_weblogic/forms/upload-parts') return Promise.resolve({ data: { received: [] } });
      return new Promise((done, failed) => { held.push(() => done({})); signal.addEventListener('abort', () => failed(new DOMException('', 'AbortError'))); });
    };
  })()`);
  await page.html('<form id="d"><input type="file" data-wui="dropzone" name="p" multiple accept="image/*" data-wl-upload="/start" data-wl-max-files="2" data-wl-max-width="100"></form>');
  await page.js("document.querySelector('#d').addEventListener('submit', (e) => e.preventDefault())");
  await page.until("!!document.querySelector('#d .wui-dropzone')");
  await choosePictures(page, '#d input[name=p]', 'a.png', 'b.png', 'c.png');
  await page.until('held.length === 2');
  assert.equal(await page.js("document.querySelectorAll('#d .wui-dropzone-item').length"), 2, 'no more than the field takes');
  const line = "document.querySelector('#d .wui-dropzone-sending')";
  await page.js(`${line}.querySelector('.wui-icon-pause').click()`);
  assert.equal(await page.js(`${line}.dataset.state`), 'paused');
  assert.equal(await page.js("document.querySelector('#d').dispatchEvent(new CustomEvent('wl:form-submit', { cancelable: true }))"), false, 'the form waits');
  await page.until('held.length === 3');
  await page.js('held.splice(0).forEach((one) => one())');
  await page.until("document.querySelectorAll('#d .wui-dropzone-sending[data-state=done]').length === 2");
  // Taken out: the server forgets it, and its ticket is no longer sent.
  await page.js("document.querySelector('#d .wui-dropzone-item .wui-icon-trash').click()");
  assert.deepEqual(await page.js("[cancelled, new FormData(document.querySelector('#d')).getAll('p__parts').length]"), [1, 1]);
  await page.js("document.querySelector('#d input').dataset.wlMaxBytes = '10'");
  await choosePictures(page, '#d input[name=p]', 'big.png');
  await page.until("!!document.querySelector('#d .wui-dropzone-sending[data-state=refused]')");
  assert.equal(await page.js('started'), 2, 'nothing is asked for what is refused');
  await page.js("document.querySelector('#d').reset()");
  await page.until("!document.querySelector('#d .wui-dropzone-item')");
});

check('uploads: an editor in a window that is closed unused sends what was chosen, in parts', '', async (page) => {
  await page.until('!!window.WebLogic');
  await page.js(`WebLogic.http.request = (url) => Promise.resolve(url === '/start' ? { data: { ticket: 'w1', partBytes: 1e7, parts: 1 } } : {})`);
  await page.html('<form id="w"><input type="file" data-wui="editor" data-open="dialog" name="p" data-wl-upload="/start"></form>');
  await page.until("!!document.querySelector('#w .wui-editor-field')");
  await choosePictures(page, '#w input[name=p]', 'a.png');
  await page.until("!!document.querySelector('#w dialog[open] .wui-editor:not([aria-busy])')");
  await page.key('Escape');
  await page.until("!!document.querySelector('#w .wui-files li[data-state=done]')");
  assert.deepEqual(await page.js("[new FormData(document.querySelector('#w')).getAll('p__parts'), document.querySelector('#w input[type=file]').files.length]"), [['w1'], 0]);
  await page.js("document.querySelector('#w .wui-files .wui-close').click()");
  assert.deepEqual(await page.js("new FormData(document.querySelector('#w')).getAll('p__parts')"), []);
});

check('uploads: a waiting form is not sent when its picture is replaced', '', async (page) => {
  await page.until('!!window.WebLogic');
  // Parts are answered only when told to, so that the form is waiting when the other picture is chosen.
  await page.js(`(() => {
    window.held = []; window.started = 0;
    WebLogic.http.request = (url, { signal } = {}) => {
      if (url === '/start') return Promise.resolve({ data: { ticket: 't' + ++started, partBytes: 1e7, parts: 1 } });
      if (url.endsWith('/cancel')) return Promise.resolve({});
      return new Promise((done, failed) => { held.push(() => done({})); signal.addEventListener('abort', () => failed(new DOMException('', 'AbortError'))); });
    };
  })()`);
  for (const [kind, extra] of [['dropzone', ''], ['editor', 'data-open="dialog"']]) {
    await page.html(`<form id="${kind}"><input type="file" data-wui="${kind}" ${extra} name="p" data-wl-upload="/start"></form>`);
    await page.js(`window.sends = 0; document.querySelector('#${kind}').addEventListener('submit', (e) => { e.preventDefault(); sends++; })`);
    await page.until(`!!document.querySelector('#${kind} :is(.wui-dropzone, .wui-editor-field)') || !!document.querySelector('#${kind} .wui-editor-field')`);
    await page.js('held.length = 0');
    await choosePictures(page, `#${kind} input[name=p]`, 'a.png');
    if (kind === 'editor') {
      await page.until(`!!document.querySelector('#${kind} dialog[open] .wui-editor:not([aria-busy])')`);
      await page.key('Escape');
    }
    await page.until('held.length === 1');
    assert.equal(await page.js(`document.querySelector('#${kind}').dispatchEvent(new CustomEvent('wl:form-submit', { cancelable: true }))`), false, 'the form waits');
    await choosePictures(page, `#${kind} input[name=p]`, 'b.png');
    await sleep(200);
    assert.equal(await page.js('sends'), 0, `${kind}: sent without the new picture`);
    assert.ok(await page.js(told('not sent')));
    if (kind === 'editor') {
      await page.until(`!!document.querySelector('#${kind} dialog[open] .wui-editor:not([aria-busy])')`);
      await page.key('Escape');
    }
    await page.until('held.length === 2');
    await page.js('held.splice(0).forEach((one) => one())');
    await page.until(`!!document.querySelector('#${kind} [data-state=done]')`);
    await sleep(100);
    assert.equal(await page.js('sends'), 0);
    await page.js(`document.querySelector('#${kind}').remove(); document.querySelectorAll('.wui-toast').forEach((one) => one.remove())`);
  }
});

check('kit controls on WebLogic form fields: counter, password meter and keypad, saved by the server', 'forms', async (page) => {
  await page.until("!!document.querySelector('#kf-fields .wui-counter') && !!document.querySelector('#kf-fields .wui-strength') && !!document.querySelector('#kf-fields .wui-keypad-keys')");
  const form = "document.querySelector('#kf-fields form')";
  // Refused by the browser's own rules: the message stands under the whole control, not inside it.
  await page.js(`${form}.requestSubmit()`);
  await page.until(`!!${form}.querySelector('.wui-error')`);
  assert.deepEqual(await page.js(`[...${form}.querySelectorAll('.wui-error')].map((e) => e.parentElement.classList.contains('wui-field'))`), [true, true]);
  assert.equal(await page.js(`${form}.querySelector('.wui-keypad-keys').getAttribute('aria-label')`), 'Door code');
  await page.js(`${form}.querySelector('.wui-counter .wui-icon-plus').click()`);
  await page.js("(() => { const p = document.querySelector('#kf-fields [data-wui=password]'); p.value = 'Quiet-harbour-42'; p.dispatchEvent(new Event('input', { bubbles: true })); })()");
  assert.equal(await page.js(`${form}.querySelector('.wui-strength').dataset.score`), '4');
  await page.js(`for (const digit of '1234') [...${form}.querySelectorAll('.wui-keypad-keys button')].find((b) => b.textContent === digit).click()`);
  await page.js(`${form}.requestSubmit()`);
  await page.until(told('Saved 3 boxes and the code 1234.'));
});

check('a password meter on a field with a unit goes under the group, not into its row', '', async (page) => {
  await page.until('!!window.wui');
  await page.html('<div class="wui-field"><div class="wui-group"><span class="wui-affix">key</span><input class="wui-input" type="password" data-wui="password" data-strength aria-label="P"></div></div>');
  await page.until("!!document.querySelector('.wui-strength')");
  assert.ok(await page.js("document.querySelector('.wui-strength').parentElement.classList.contains('wui-field')"));
});

check('booking with the gallery\'s own endpoints: a free day, a refused time, a held one, and booked', 'forms', async (page) => {
  const box = "document.querySelector('#kf-book [data-wui=booking]')";
  const free = `${box}.querySelector('.wui-booking-days button:not([aria-disabled])')`;
  await page.until(`!!${box}.querySelector('.wui-booking-days')`);
  await page.until(`!${box}.querySelector('.wui-booking-days[aria-busy]')`);
  if (!(await page.js(`!!${free}`))) await page.js(`${box}.querySelector('.wui-calendar-head .wui-icon-right').click()`); // the month's last days
  await page.until(`!!${free}`);
  await page.js(`${free}.click()`);
  const time = (value) => `${box}.querySelector('[data-time="${value}"]')`;
  await page.until(`!!${time('11:00')}`);
  await page.js(`${time('11:00')}.click()`);
  await page.until(told('just been taken'));
  assert.equal(await page.js("document.querySelector('#kf-time').value"), '');
  const other = await page.js(`[...${box}.querySelectorAll('[data-time]')].map((b) => b.dataset.time).find((t) => t !== '11:00')`);
  await page.js(`${time(other)}.click()`);
  await page.until(`document.querySelector('#kf-time').value === '${other}'`);
  const day = await page.js("document.querySelector('#kf-day').value");
  await page.js("document.querySelector('#kf-book').requestSubmit()");
  await page.until(told(`Booked ${day} at ${other}.`));
  // The server does not take the browser's word for it.
  assert.equal(await page.js(`(async () => { const token = await WebLogic.http.csrfToken(); return (await fetch('/forms/book', { method: 'POST', headers: { 'X-CSRF-Token': token }, body: new URLSearchParams({ day: '${day}', time: '11:00' }) })).status; })()`), 409);
}, { allow: /409/ });

check('toolbars: one stop for Tab, arrows move, right to left as well', 'variants', async (page) => {
  const bar = "document.querySelector('#v-buttons .wui-toolbar')";
  const stops = `[...${bar}.querySelectorAll('button, a')].map((e) => e.tabIndex)`;
  const at = `document.activeElement.textContent`;
  await page.until(`${bar}.dataset.wuiReady === ''`);
  assert.deepEqual(await page.js(`[${bar}.getAttribute('role'), ${stops}]`), ['toolbar', [0, -1, -1, -1]]);
  await page.js(`${bar}.querySelector('button').focus()`);
  await page.key('ArrowRight');
  assert.equal(await page.js(at), 'Redo');
  assert.deepEqual(await page.js(stops), [-1, 0, -1, -1]);
  await page.key('End');
  assert.equal(await page.js(at), 'Save');
  await page.key('ArrowRight');
  assert.equal(await page.js(at), 'Undo');
  await page.js("document.documentElement.dir = 'rtl'");
  await page.key('ArrowLeft');
  assert.equal(await page.js(at), 'Redo');
});

check('toolbars: a stop hidden by class or style moves on, and tabindex is given back', 'variants', async (page) => {
  await page.html('<div id="tb" data-wui="toolbar" aria-label="T"><button type="button">A</button><button type="button">B</button><button type="button" tabindex="3">C</button></div>');
  const bar = "document.querySelector('#tb')";
  const stops = `[...${bar}.children].map((e) => e.getAttribute('tabindex'))`;
  await page.until(`${bar}.dataset.wuiReady === ''`);
  assert.deepEqual(await page.js(stops), ['0', '-1', '-1']);
  await page.js(`${bar}.children[0].style.display = 'none'`);
  await page.until(`${bar}.children[1].tabIndex === 0`);
  await page.js(`${bar}.children[1].className = 'wui-hidden'; ${bar}.children[1].style.visibility = 'hidden'`);
  await page.until(`${bar}.children[2].tabIndex === 0`);
  await page.js(`${bar}.dataset.wui = 'none'`);
  await page.until(`${bar}.children[2].getAttribute('tabindex') === '3'`);
  assert.deepEqual(await page.js(stops), [null, null, '3']);
});

check('toolbars: the editor\'s actions are one stop, and what is switched off is passed by', 'editor', async (page) => {
  const bar = "document.querySelector('#ed-van .wui-editor-bar')";
  await page.until(`!!${bar} && !document.querySelector('#ed-van .wui-editor[aria-busy]')`);
  const stops = `[...${bar}.querySelectorAll('button')].filter((b) => b.tabIndex === 0).length`;
  await page.until(`${stops} === 1`);
  await page.js(`${bar}.querySelector('button[tabindex="0"]').focus()`);
  const seen = [];
  for (let i = 0; i < 4; i++) {
    seen.push(await page.js("document.activeElement.getAttribute('aria-label') || document.activeElement.textContent"));
    await page.key('ArrowRight');
  }
  assert.equal(new Set(seen).size, 4);
  assert.equal(await page.js(`document.activeElement.disabled || !${bar}.contains(document.activeElement)`), false);
  assert.equal(await page.js(stops), 1);
});

check('toolbars: the file browser\'s selection bar', 'folders#files=/Documents', async (page) => {
  await page.until("!!document.querySelector('#files[data-wui-ready] .wui-explorer-item')");
  await page.js("document.querySelector('#files [role=listbox]').focus()");
  await page.key(' ');
  const bar = "document.querySelector('#files .wui-explorer-selection')";
  await page.until(`!${bar}.hidden && ${bar}.querySelector('button[tabindex="0"]') !== null`);
  assert.equal(await page.js(`[...${bar}.querySelectorAll('button')].filter((b) => b.tabIndex === 0).length`), 1);
  await page.js(`${bar}.querySelector('button[tabindex="0"]').focus()`);
  await page.key('ArrowRight');
  assert.ok(await page.js(`${bar}.contains(document.activeElement) && document.activeElement !== ${bar}.querySelector('button')`));
});

check('field messages are read with their field only while they are shown', 'fields', async (page) => {
  const described = "(document.querySelector('#f-mail').getAttribute('aria-describedby') || '').split(' ').filter(Boolean).map((id) => document.getElementById(id).className)";
  await page.until('!!window.wui');
  assert.deepEqual(await page.js(described), []);
  await page.js("document.querySelector('#f-mail').focus()");
  await page.call('Input.insertText', { text: 'anna' });
  await page.js("document.querySelector('#f-mail').blur()");
  await page.until(`String(${described}) === 'wui-bad'`);
  await page.js("document.querySelector('#f-mail').focus()");
  await page.call('Input.insertText', { text: '@example.com' });
  await page.until(`String(${described}) === 'wui-ok'`);
  await page.js("document.querySelector('#f-side').reset()");
  await page.until(`${described}.length === 0`);
  await page.js("document.querySelector('#f-mail').classList.add('wui-valid')");
  await page.until(`String(${described}) === 'wui-ok'`);
});

check('floating messages point at their field', 'fields', async (page) => {
  await page.js("(() => { const z = document.querySelector('#f-zip'); z.value = '1'; document.querySelector('#f-tips').requestSubmit(); })()");
  const arrow = "getComputedStyle(document.querySelector('#f-zip ~ .wui-bad'), '::after')";
  assert.deepEqual(await page.js(`[${arrow}.content, ${arrow}.rotate, ${arrow}.borderTopWidth]`), ['""', '45deg', '1px']);
  await page.until("getComputedStyle(document.querySelector('#f-zip ~ .wui-bad')).display !== 'none'");
  assert.ok(await page.js("document.querySelector('#f-zip ~ .wui-bad').getBoundingClientRect().top - document.querySelector('#f-zip').closest('.wui-field').getBoundingClientRect().bottom >= 4"));
});

check('headings give way on a narrow screen, and keep their order in every theme', '', async (page) => {
  await page.html('<div id="hh"><h1>One</h1><h2>Two</h2><h3>Three</h3><h4>Four</h4><p class="wui-h2">Looks like two</p></div>');
  const sizes = `(() => Object.fromEntries(${JSON.stringify(THEMES)}.map((theme) => { document.documentElement.dataset.wuiTheme = theme; return [theme, [...document.querySelectorAll('#hh > *')].map((e) => parseFloat(getComputedStyle(e).fontSize))]; })))()`;
  const wide = await page.js(sizes);
  await page.call('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: false });
  await sleep(60);
  const narrow = await page.js(sizes);
  for (const theme of THEMES) {
    const [one, two, three, four, like] = narrow[theme];
    assert.ok(one >= two && two >= three && three >= four, `${theme} ${narrow[theme]}`);
    assert.equal(two, like, theme);
  }
  for (const i of [1, 2]) assert.ok(narrow.broadside[i] < wide.broadside[i], `level ${i + 1}: ${narrow.broadside[i]} of ${wide.broadside[i]}`);
});

check('the page of WebLogic forms fits 360 px in all themes, right to left as well', 'forms', async (page) => {
  await page.until("!!document.querySelector('#kf-pictures .wui-dropzone') && !!document.querySelector('.wui-booking-days button')");
  await choosePictures(page, '#kf-pictures input[name=Photos]', 'a-rather-long-name-for-a-picture-of-the-harbour.png');
  await page.until("!!document.querySelector('.wui-dropzone-sending[data-state=done]')");
  const wide = await page.js(`(() => { const r = []; for (const dir of ['ltr', 'rtl']) for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dir = dir; document.documentElement.dataset.wuiTheme = t; if (document.documentElement.scrollWidth > innerWidth) r.push(t + ' ' + dir); } return r; })()`);
  assert.deepEqual(wide, []);
}, { width: 360, height: 800, touch: true });

// ── Data grid: editing, adding, deleting, undo, details, groups, trees and moving ──
const cellAt = (id, row, field) => 'document.querySelector(\'#' + id + '\').querySelectorAll(\'tbody tr[data-key="' + row + '"] td\')[[...document.querySelectorAll(\'#' + id + ' thead th\')].findIndex((th) => th.dataset.field === \'' + field + '\')]';
const rowsOf = (id) => `[...document.querySelectorAll('#${id} tbody tr[data-key]')].map((tr) => tr.dataset.key).join()`;
const list = (rows) => '<script type="application/json">' + JSON.stringify(rows) + '</' + 'script>';
const THINGS = [{ id: 1, name: 'Rope', n: 4, kind: 'b' }, { id: 2, name: 'Lamp', n: 9, kind: 'a' }, { id: 3, name: 'Stool', n: 1, kind: 'b' }];
const things = (id, attributes, rows = THINGS, head = '') => `<table class="wui-table" id="${id}" data-wui="grid" ${attributes}><thead><tr><th data-field="name" data-title data-required>Name</th><th data-field="n" data-type="number" data-total="sum">Count</th><th data-field="kind">Kind</th></tr></thead>${head}${list(rows)}</table>`;
/** A server of the page's own: keeps what was sent and answers what window.reply says. */
const listen = (page) => page.js("window.sent = []; window.reply = () => [204]; wui.answerFor('/t/save', (url, request) => { const change = JSON.parse(request.body); sent.push(change); const [status, body] = reply(change); return Promise.resolve(new Response(body ? JSON.stringify(body) : null, { status, headers: { 'Content-Type': 'application/json' } })); })");
const openCell = async (page, id, row, field) => {
  await page.js(`${cellAt(id, row, field)}.focus()`);
  await page.key('Enter');
  await page.until(`!!document.querySelector('#${id} .wui-data-edit') && document.activeElement.closest('.wui-data-edit') !== null`);
};
const enter = (page, value) => page.js(`(() => { document.activeElement.value = ${JSON.stringify(value)}; })()`);

check('grid editing: an ARIA grid, arrows, Enter, the server\'s refusal at the field, Escape and save', '', async (page) => {
  await listen(page);
  await page.html('<div>' + things('e1', 'data-edit data-save="/t/save"') + '</div>');
  await page.until(`${rowsOf('e1')} === '1,2,3'`);
  assert.deepEqual(await page.js("[document.querySelector('#e1').getAttribute('role'), document.querySelector('#e1 tbody td').getAttribute('role'), document.querySelectorAll('#e1 [tabindex=\"0\"]').length]"), ['grid', 'gridcell', 1]);
  await page.js(`${cellAt('e1', 1, 'name')}.focus()`);
  await page.key('ArrowDown');
  await page.key('ArrowRight');
  assert.equal(await page.js('document.activeElement.textContent'), '9');
  await page.key('Enter');
  await page.until("document.activeElement.matches('#e1 .wui-data-edit input')");
  assert.equal(await page.js('document.activeElement.getAttribute("aria-label")'), 'Count of Lamp');
  await enter(page, 'many');
  await page.key('Enter');
  await page.until("document.activeElement.getAttribute('aria-invalid') === 'true'");
  assert.equal(await page.js('sent.length'), 0, 'a word is not sent as a number');
  await page.js("window.reply = () => [400, { errors: { 'values.n': ['Too few in stock.'] } }]");
  await enter(page, '2');
  await page.key('Enter');
  await page.until("document.querySelector('#e1 .wui-data-error').textContent === 'Too few in stock.'");
  assert.deepEqual(await page.js("[document.activeElement.value, document.activeElement.getAttribute('aria-describedby') === document.querySelector('#e1 .wui-data-error').id]"), ['2', true]);
  assert.deepEqual(await page.js('sent[0]'), { action: 'update', key: '2', values: { n: 2 }, was: { n: 9 } });
  await page.key('Escape');
  await page.until(`!document.querySelector('#e1 .wui-data-edit') && document.activeElement === ${cellAt('e1', 2, 'n')}`);
  assert.equal(await page.js('document.activeElement.textContent'), '9');
  await page.js('window.reply = () => [204]');
  await openCell(page, 'e1', 2, 'n');
  await enter(page, '12');
  await page.key('Enter');
  await page.until(`!document.querySelector('#e1 .wui-data-edit') && ${cellAt('e1', 2, 'n')}.textContent === '12'`);
  assert.equal(await page.js("document.querySelector('#e1 tfoot').textContent.includes('17')"), true, 'the total follows');
  // Tab saves and goes on to the next field; an unchanged one sends nothing.
  await openCell(page, 'e1', 2, 'name');
  await page.key('Tab');
  await page.until("document.activeElement.matches('.wui-data-edit input') && document.activeElement.value === '12'");
  assert.equal(await page.js('sent.length'), 2);
}, { allow: /not saved|400/ });

check('grid editing: undo takes the change back through the same address, by button and by Ctrl+Z', '', async (page) => {
  await listen(page);
  await page.html('<div>' + things('e2', 'data-edit data-delete data-save="/t/save"') + '</div>');
  await page.until(`${rowsOf('e2')} === '1,2,3'`);
  await openCell(page, 'e2', 1, 'name');
  await enter(page, 'Line');
  await page.key('Enter');
  await page.until(`${cellAt('e2', 1, 'name')}.textContent === 'Line' && !document.querySelector('#e2 .wui-data-edit')`);
  await page.click('#e2 tr[data-key="2"] [data-go=delete]');
  await page.until(`${rowsOf('e2')} === '1,3'`);
  assert.match(await page.js("document.querySelector('.wui-data-said').textContent"), /Deleted: Lamp/);
  assert.equal(await page.js("document.querySelector('[data-edit=undo]').getAttribute('aria-label')"), 'Undo: Lamp');
  await page.click('[data-edit=undo]');
  await page.until(`${rowsOf('e2')} === '1,2,3'`);
  assert.deepEqual(await page.js('sent.at(-1)'), { action: 'restore', key: '2', values: { id: 2, name: 'Lamp', n: 9, kind: 'a' }, before: '3' });
  await page.js(`${cellAt('e2', 3, 'n')}.focus()`);
  await page.key('z', { code: 'KeyZ', vk: 90, modifiers: 2 });
  await page.until(`${cellAt('e2', 1, 'name')}.textContent === 'Rope'`);
  assert.deepEqual(await page.js('sent.at(-1)'), { action: 'update', key: '1', values: { name: 'Rope' }, was: { name: 'Line' } });
  assert.ok(await page.js("document.querySelector('[data-edit=undo]').hidden"), 'nothing left to take back');
});

check('grid editing: a window adds a row, shows the server\'s answers at the fields, and Undo deletes it', '', async (page) => {
  await listen(page);
  await page.html('<div>' + things('e3', 'data-edit="window" data-add data-save="/t/save"') + '</div>');
  await page.until(`${rowsOf('e3')} === '1,2,3'`);
  assert.equal(await page.js("document.querySelector('#e3').getAttribute('role')"), 'table', 'a window needs no grid keys');
  await page.click('[data-edit=add]');
  await page.until("!!document.querySelector('dialog.wui-data-editor[open]')");
  await page.click('dialog.wui-data-editor [data-window=ok]');
  await page.until("document.querySelector('dialog.wui-data-editor input[aria-invalid=true]') === document.activeElement");
  assert.equal(await page.js('sent.length'), 0, 'a needed field is asked for first');
  await page.js("window.reply = () => [422, { errors: { Name: ['That name is taken.'], other: 'Closed today.' } }]; document.querySelector('dialog.wui-data-editor input').value = 'Rope'");
  await page.click('dialog.wui-data-editor [data-window=ok]');
  await page.until("document.querySelector('dialog.wui-data-editor p[role=alert]').textContent === 'Closed today.'");
  assert.equal(await page.js("document.querySelector('dialog.wui-data-editor .wui-field .wui-data-error').textContent"), 'That name is taken.');
  await page.js("window.reply = (change) => [200, { item: { ...change.values, id: 7, kind: 'c' } }]; document.querySelector('dialog.wui-data-editor input').value = 'Bell'");
  await page.key('Enter');
  await page.until(`!document.querySelector('dialog.wui-data-editor') && ${rowsOf('e3')} === '7,1,2,3'`);
  assert.deepEqual(await page.js('sent.at(-1)'), { action: 'create', values: { name: 'Bell' } });
  await page.click('#e3 tr[data-key="7"] [data-go=edit]');
  await page.until("document.querySelector('dialog.wui-data-editor h2')?.textContent === 'Edit: Bell'");
  await page.key('Escape');
  await page.until("!document.querySelector('dialog.wui-data-editor')");
  await page.js('window.reply = () => [204]');
  await page.click('[data-edit=undo]');
  await page.until(`${rowsOf('e3')} === '1,2,3'`);
  assert.deepEqual(await page.js('sent.at(-1)'), { action: 'delete', key: '7' });
}, { allow: /not saved|422/ });

check('grid editing: a conflict takes the row as the server has it, and data-undo="off" asks before deleting', '', async (page) => {
  await listen(page);
  await page.html('<div>' + things('e4', 'data-edit data-delete data-undo="off" data-select data-save="/t/save"') + '</div>');
  await page.until(`${rowsOf('e4')} === '1,2,3'`);
  await page.js("window.reply = () => [409, { detail: 'Somebody was first.', item: { id: 1, name: 'Twine', n: 40, kind: 'b' } }]");
  await openCell(page, 'e4', 1, 'n');
  await enter(page, '5');
  await page.key('Enter');
  await page.until("document.querySelector('#e4 .wui-data-error').textContent === 'Somebody was first.'");
  assert.equal(await page.js(`${cellAt('e4', 1, 'name')}.textContent`), 'Twine');
  await page.js('window.reply = () => [204]');
  await page.js("document.querySelector('.wui-data-edit input').focus()");
  await page.key('Enter');
  await page.until("!document.querySelector('#e4 .wui-data-edit')");
  assert.deepEqual(await page.js('sent.at(-1).was'), { n: 40 });
  await page.js("document.querySelectorAll('#e4 tbody input[type=checkbox]').forEach((box, i) => { if (i < 2) box.click(); })");
  await page.click('[data-edit=delete]');
  await page.until("!!document.querySelector('dialog[open]')");
  assert.match(await page.js("document.querySelector('dialog.wui-data-editor p').textContent"), /cannot be undone/);
  await page.click('dialog.wui-data-editor [data-window=ok]');
  await page.until(`${rowsOf('e4')} === '3'`);
  assert.equal(await page.js("document.querySelector('[data-edit=undo]')"), null);
}, { allow: /not saved|409/ });

check('grid editing: a finger opens a field with one tap, a mouse with two', '', async (page) => {
  await page.html('<div>' + things('e5', 'data-edit') + '</div>');
  await page.until(`${rowsOf('e5')} === '1,2,3'`);
  await page.js(`${cellAt('e5', 1, 'name')}.scrollIntoView({ block: 'center' })`);
  await page.click('#e5 tbody tr td');
  assert.equal(await page.js("document.querySelector('.wui-data-edit')"), null);
  const at = await page.js(`(() => { const r = ${cellAt('e5', 1, 'name')}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await page.call('Emulation.setTouchEmulationEnabled', { enabled: true });
  await page.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
  await page.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.until("!!document.querySelector('#e5 .wui-data-edit input')");
  // Without an address the change is the page's own, and it can say no.
  await page.js("document.querySelector('#e5').addEventListener('wui:change', (e) => e.preventDefault()); document.querySelector('.wui-data-edit input').value = 'No'");
  await page.key('Enter');
  await page.until("document.querySelector('.wui-data-error').textContent === 'It was not saved.'");
});

check('grid: details the page wrote open under the row, with its values', '', async (page) => {
  await page.html('<div>' + things('e6', '', THINGS, '<template data-row-detail><p class="mine">Kind <b data-field="kind"></b> of <i data-field="name"></i></p></template>') + '</div>');
  await page.until(`${rowsOf('e6')} === '1,2,3'`);
  await page.js("window.told = []; document.querySelector('#e6').addEventListener('wui:detail', (e) => told.push([e.detail.key, e.detail.place.textContent]))");
  const toggle = '#e6 tr[data-key="2"] .wui-data-toggle button';
  assert.notEqual(await page.js(`getComputedStyle(document.querySelector('${toggle}').parentElement).display`), 'none', 'also where there is room');
  await page.js(`document.querySelector('${toggle}').focus()`);
  await page.key('Enter');
  await page.until("!!document.querySelector('#e6 .wui-data-detail .mine')");
  assert.deepEqual(await page.js('told'), [['2', 'Kind a of Lamp']]);
  assert.deepEqual(await page.js(`[document.querySelector('${toggle}').getAttribute('aria-expanded'), document.querySelector('${toggle}').getAttribute('aria-controls') === document.querySelector('#e6 .wui-data-detail').id]`), ['true', true]);
  await page.key('Enter');
  await page.until("!document.querySelector('#e6 .wui-data-detail')");
});

check('grid: groups with counts and sums, folded by keys, chosen in the bar', '', async (page) => {
  await page.html('<div>' + things('g1', 'data-group="kind" data-grouping="kind name" data-sort="-n"') + '</div>');
  await page.until("document.querySelectorAll('#g1 .wui-data-group').length === 2");
  const groups = "[...document.querySelectorAll('#g1 .wui-data-group')].map((tr) => tr.textContent)";
  assert.deepEqual(await page.js(groups), ['Kind: a1 rowsCount, sum: 9', 'Kind: b2 rowsCount, sum: 5']);
  assert.equal(await page.js(`${rowsOf('g1')}`), '2,1,3', 'sorted inside the group');
  await page.js("document.querySelectorAll('#g1 [data-go=group]')[1].focus()");
  await page.key('Enter');
  await page.until(`${rowsOf('g1')} === '2'`);
  assert.deepEqual(await page.js("[document.activeElement.dataset.group, document.activeElement.getAttribute('aria-expanded')]"), ['b', 'false']);
  assert.equal(await page.js(groups + '.length'), 2, 'the head of a folded group stays');
  await page.js("(() => { const s = document.querySelector('.wui-data-groupby select'); s.value = ''; s.dispatchEvent(new Event('change', { bubbles: true })); })()");
  await page.until(`!document.querySelector('#g1 .wui-data-group') && ${rowsOf('g1')} === '2,1,3'`);
});

check('grid from a server: group is asked for, and its own counts and sums are shown', '', async (page) => {
  await page.js("window.asked = []; wui.answerFor('/t/groups', (url) => { asked.push(url.search); return Promise.resolve(new Response(JSON.stringify({ items: [{ id: 1, kind: 'a', n: 2 }], pagination: { page: 1, pageSize: 25, totalItems: 30 }, groups: url.searchParams.get('group') ? { a: { count: 12, totals: { n: 77 } } } : null }), { headers: { 'Content-Type': 'application/json' } })); })");
  await page.html('<div><table class="wui-table" id="g2" data-wui="grid" data-src="/t/groups" data-mode="server" data-group="kind"><thead><tr><th data-field="kind" data-title>Kind</th><th data-field="n" data-type="number" data-total="sum">Count</th></tr></thead></table></div>');
  await page.until("!!document.querySelector('#g2 .wui-data-group')");
  assert.match(await page.js('asked[0]'), /group=kind/);
  assert.equal(await page.js("document.querySelector('#g2 .wui-data-group').textContent"), 'Kind: a12 rowsCount, sum: 77');
});

const find_ = (text) => `(() => { const input = document.querySelector('.wui-data:has(#t1) .wui-data-search input'); input.value = '${text}'; input.dispatchEvent(new Event('input', { bubbles: true })); })()`;

check('grid tree: levels, arrows open and close, search shows the way, delete guards children', '', async (page) => {
  const tree = [{ id: 1, name: 'Shop', p: null }, { id: 2, name: 'Bench', p: 1 }, { id: 3, name: 'Chisel', p: 2 }, { id: 4, name: 'Store', p: null }];
  await page.html('<div><table class="wui-table" id="t1" data-wui="grid" data-tree="p" data-delete data-add data-edit="window"><thead><tr><th data-field="name" data-title>Name</th></tr></thead>' + list(tree) + '</table></div>');
  await page.until(`${rowsOf('t1')} === '1,4'`);
  const state = (key) => `(() => { const tr = document.querySelector('#t1 tr[data-key="${key}"]'); return [tr.getAttribute('aria-level'), tr.getAttribute('aria-expanded'), tr.getAttribute('aria-posinset'), tr.getAttribute('aria-setsize')].join(); })()`;
  assert.equal(await page.js("document.querySelector('#t1').getAttribute('role')"), 'treegrid');
  assert.equal(await page.js(state(1)), '1,false,1,2');
  await page.js(`${cellAt('t1', 1, 'name')}.focus()`);
  await page.key('ArrowRight');
  await page.until(`${rowsOf('t1')} === '1,2,4'`);
  assert.equal(await page.js(state(2)), '2,false,1,1');
  assert.ok(await page.js(`document.activeElement === ${cellAt('t1', 1, 'name')}`), 'focus stays on the row');
  await page.key('ArrowLeft');
  await page.until(`${rowsOf('t1')} === '1,4'`);
  await page.js(find_('chis'));
  await page.until(`${rowsOf('t1')} === '1,2,3'`);
  assert.equal(await page.js(state(3)), '3,,1,1');
  await page.js(find_(''));
  await page.until(`${rowsOf('t1')} === '1,4'`);
  await page.click('#t1 tr[data-key="1"] [data-go=delete]');
  await page.until("document.querySelector('.wui-data-said').textContent === 'Delete or move the rows under it first.'");
  await page.click('#t1 tr[data-key="4"] [data-go=addchild]');
  await page.until("!!document.querySelector('dialog[open] input')");
  await page.js("document.querySelector('dialog.wui-data-editor input').value = 'Shelf'");
  await page.key('Enter');
  await page.until("document.querySelectorAll('#t1 tbody tr[aria-level=\"2\"]').length === 1 && document.querySelector('#t1 tbody tr[aria-level=\"2\"]').textContent.includes('Shelf')");
});

check('grid reorder: by keys and by pointer, sent to the server, put back when refused, not while sorted', '', async (page) => {
  await listen(page);
  await page.html('<div>' + things('m1', 'data-reorder data-save="/t/save"') + '</div>');
  await page.until(`${rowsOf('m1')} === '1,2,3'`);
  const handle = (key) => `#m1 tr[data-key="${key}"] .wui-data-handle`;
  await page.js(`document.querySelector('${handle(1)}').focus()`);
  await page.key(' ');
  assert.equal(await page.js('document.activeElement.getAttribute("aria-pressed")'), 'true');
  await page.key('ArrowDown');
  await page.until("document.querySelector('.wui-data-said').textContent === 'Rope: place 2 of 3'");
  await page.key('Escape');
  await page.until(`${rowsOf('m1')} === '1,2,3'`);
  await page.key(' ');
  await page.key('ArrowDown');
  await page.key(' ');
  await page.until('sent.length === 1');
  assert.deepEqual(await page.js('sent[0]'), { action: 'move', key: '1', before: '3', after: '2' });
  await page.until(`${rowsOf('m1')} === '2,1,3' && document.activeElement.matches('${handle(1)}')`);
  await page.click('[data-edit=undo]');
  await page.until(`${rowsOf('m1')} === '1,2,3'`);
  await page.js("window.reply = () => [400, { detail: 'Locked.' }]");
  const middle = (selector) => page.js(`(() => { const r = document.querySelector('${selector}').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await page.js("document.querySelector('#m1').scrollIntoView({ block: 'center' })");
  const from = await middle(handle(3));
  const to = await middle(handle(1));
  await page.call('Input.dispatchMouseEvent', { type: 'mousePressed', ...from, button: 'left', clickCount: 1 });
  await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: to.x, y: to.y - 8, button: 'left', buttons: 1 });
  await page.until(`${rowsOf('m1')} === '3,1,2'`);
  await page.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: to.x, y: to.y - 8, button: 'left', clickCount: 1 });
  await page.until(`${rowsOf('m1')} === '1,2,3' && /Locked/.test(document.querySelector('.wui-data-said').textContent)`);
  await page.js("[...document.querySelectorAll('#m1 thead button')].find((b) => b.textContent.startsWith('Name')).click()");
  await page.until(`document.querySelector('${handle(1)}').getAttribute('aria-disabled') === 'true'`);
}, { allow: /not saved|400/ });

check('grid editing: taking data-wui away gives the table back', '', async (page) => {
  await page.html('<div>' + things('x1', 'data-edit data-add data-delete data-reorder data-group="kind" data-grouping="kind"') + '</div>');
  await page.until("!!document.querySelector('#x1 .wui-data-group')");
  await page.js(`${cellAt('x1', 1, 'name')}.focus()`);
  await page.key('Enter');
  await page.until("!!document.querySelector('.wui-data-edit')");
  await page.js("window.kept = document.querySelector('#x1'); kept.removeAttribute('data-wui')");
  await page.until("!kept.closest('.wui-data')");
  assert.equal(await page.js("document.querySelectorAll('.wui-data-edit, .wui-data-group, .wui-data-handle, .wui-data-changes, .wui-data-said, dialog.wui-data-editor, .wui-data-groupby').length"), 0);
  assert.equal(await page.js("kept.querySelectorAll('thead th').length"), 3);
});

check('the gallery\'s stock: edit, refusal, add, delete and restore against the real server', 'data-edit', async (page) => {
  await page.until("document.querySelectorAll('#edit-stock tbody tr[data-key]').length === 8 && !!document.querySelector('#edit-stock .wui-data-group')");
  const key = await page.js("document.querySelector('#edit-stock tbody tr[data-key]').dataset.key");
  await openCell(page, 'edit-stock', key, 'price');
  await enter(page, '0');
  await page.key('Enter');
  await page.until("/between 1 and/.test(document.querySelector('#edit-stock .wui-data-error')?.textContent)");
  await enter(page, '321');
  await page.key('Enter');
  await page.until("!document.querySelector('#edit-stock .wui-data-edit')");
  await page.until(`fetch('/grid/stock?size=100').then((r) => r.json()).then((d) => d.items.find((i) => String(i.id) === '${key}').price === 321)`);
  const count = "fetch('/grid/stock?size=100').then((r) => r.json()).then((d) => d.pagination.totalItems)";
  const before = await page.js(count);
  await page.click(`#edit-stock tr[data-key="${key}"] [data-go=delete]`);
  await page.until(`${count}.then((n) => n === ${before - 1})`);
  await page.click('.wui-data:has(#edit-stock) [data-edit=undo]');
  await page.until(`${count}.then((n) => n === ${before})`);
  const conflict = await page.js(`WebLogic.http.request('/grid/stock/save', { method: 'POST', json: { action: 'update', key: '${key}', values: { price: 5 }, was: { price: 1 } } }).then(() => 0, (e) => [e.status, e.data.item.price])`);
  assert.deepEqual(conflict, [409, 321]);
}, { allow: /not saved|400|409|Failed to load resource/ });

check('grid editing on a phone, right to left, in all themes: it fits and the window too', 'data-edit', async (page) => {
  await page.until("document.querySelectorAll('.wui-data tbody tr[data-key]').length > 10 && !document.querySelector('[aria-busy=true]')");
  const wide = await page.js(`(() => { const r = []; for (const dir of ['ltr', 'rtl']) for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dir = dir; document.documentElement.dataset.wuiTheme = t; if (document.documentElement.scrollWidth > innerWidth) r.push(t + ' ' + dir); } return r; })()`);
  assert.deepEqual(wide, []);
  await page.js("document.querySelector('.wui-data:has(#edit-stock) [data-edit=add]').click()");
  await page.until("!!document.querySelector('dialog[open]')");
  assert.ok(await page.js("(() => { const r = document.querySelector('dialog[open]').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; })()"));
}, { width: 360, height: 800, touch: true });

check('grid editing: each kind of field, read-only columns and rows, choices kept', '', async (page) => {
  await listen(page);
  const rows = [{ id: 1, name: 'Ada', on: false, team: 'a', day: '2026-01-05', fixed: 'x' }, { id: 2, name: 'Bo', on: true, team: 'b', day: '2026-02-01', fixed: 'y', _readonly: true }];
  await page.html('<div><table class="wui-table" id="k1" data-wui="grid" data-edit data-delete data-save="/t/save"><thead><tr><th data-field="name" data-title>Name</th><th data-field="on" data-editor="checkbox">On</th><th data-field="team" data-editor="select" data-choices="a:Ants, b:Bees">Team</th><th data-field="day" data-type="date">Day</th><th data-field="fixed" data-edit="false">Fixed</th></tr></thead>' + list(rows) + '</table></div>');
  await page.until(`${rowsOf('k1')} === '1,2'`);
  assert.deepEqual(await page.js(`[${cellAt('k1', 1, 'fixed')}.getAttribute('aria-readonly'), ${cellAt('k1', 2, 'name')}.getAttribute('aria-readonly'), ${cellAt('k1', 1, 'name')}.getAttribute('aria-readonly'), !!document.querySelector('#k1 tr[data-key="2"] [data-go=delete]')]`), ['true', 'true', null, false]);
  await page.js(`${cellAt('k1', 1, 'fixed')}.focus()`);
  await page.key('Enter');
  assert.equal(await page.js("document.querySelector('#k1 .wui-data-edit')"), null);
  await openCell(page, 'k1', 1, 'on');
  await page.key(' ');
  await page.until('sent.length === 1');
  await openCell(page, 'k1', 1, 'team');
  await enter(page, 'b');
  await page.key('Enter');
  await page.until('sent.length === 2');
  await page.until("!document.querySelector('#k1 .wui-data-edit')");
  await openCell(page, 'k1', 1, 'day');
  assert.equal(await page.js('document.activeElement.type'), 'date');
  await enter(page, '2026-03-09');
  await page.key('Enter');
  await page.until('sent.length === 3');
  assert.deepEqual(await page.js('sent.map((one) => one.values)'), [{ on: true }, { team: 'b' }, { day: '2026-03-09' }]);
});

check('grid tree: starts open when asked, and a row moves only among its own', '', async (page) => {
  await listen(page);
  const rows = [{ id: 1, name: 'A', p: null }, { id: 2, name: 'A1', p: 1 }, { id: 3, name: 'B', p: null }];
  await page.html('<div><table class="wui-table" id="t2" data-wui="grid" data-tree="p" data-tree-open data-reorder data-save="/t/save"><thead><tr><th data-field="name" data-title>Name</th></tr></thead>' + list(rows) + '</table></div>');
  await page.until(`${rowsOf('t2')} === '1,2,3'`);
  await page.js("document.querySelector('#t2 tr[data-key=\"1\"] .wui-data-handle').focus()");
  await page.key(' ');
  await page.key('ArrowDown');
  await page.key(' ');
  await page.until(`${rowsOf('t2')} === '3,1,2' && sent.length === 1`);
  assert.deepEqual(await page.js('sent[0]'), { action: 'move', key: '1', before: null, after: '3', parent: null });
});

// ── Data grid: what must not be lost ──
const press = async (page, id, selector) => page.js(`document.querySelector('#${id}').closest('.wui-data').querySelector('${selector}').click()`);
const leave = (page) => page.js("new Promise((done) => { document.activeElement.blur(); setTimeout(done, 80); })");
const ODD = [{ id: 1, name: '  padded ', price: '12.50', when: '2026-03-01T14:30:00Z' }];
const odd = (id, attributes) => `<table class="wui-table" id="${id}" data-wui="grid" ${attributes}><thead><tr><th data-field="name" data-title>Name</th><th data-field="price" data-type="number">Price</th><th data-field="when" data-type="date">When</th></tr></thead>${list(ODD)}</table>`;

check('grid editing: a field left as it was changes nothing; another day keeps the time', '', async (page) => {
  await listen(page);
  await page.html('<div>' + odd('u1', 'data-edit data-save="/t/save"') + odd('u2', 'data-edit="window" data-save="/t/save"') + '</div>');
  await page.until(`${rowsOf('u1')} === '1' && ${rowsOf('u2')} === '1'`);
  for (const field of ['name', 'price', 'when']) {
    await openCell(page, 'u1', 1, field);
    await page.key('Enter');
    await page.until("!document.querySelector('#u1 .wui-data-edit')");
    await openCell(page, 'u1', 1, field);
    await leave(page);
    await page.until("!document.querySelector('#u1 .wui-data-edit')");
  }
  await page.click('#u2 [data-go=edit]');
  await page.until("!!document.querySelector('dialog.wui-data-editor[open]')");
  await page.click('dialog.wui-data-editor [data-window=ok]');
  await page.until("!document.querySelector('dialog.wui-data-editor')");
  assert.equal(await page.js('sent.length'), 0);
  await openCell(page, 'u1', 1, 'when');
  await enter(page, '2026-03-09');
  await page.key('Enter');
  await page.until('sent.length === 1');
  assert.deepEqual(await page.js('sent[0]'), { action: 'update', key: '1', values: { when: '2026-03-09T14:30:00Z' }, was: { when: '2026-03-01T14:30:00Z' } });
});

check('grid editing: a live change to the row being typed in neither saves nor takes the field', '', async (page) => {
  await listen(page);
  await page.html('<div>' + things('u3', 'data-edit data-save="/t/save" data-live="u3rows"') + '</div>');
  await page.until(`${rowsOf('u3')} === '1,2,3'`);
  await openCell(page, 'u3', 1, 'name');
  await page.js("(() => { const i = document.activeElement; i.value = 'half-ty'; i.setSelectionRange(2, 4); })()");
  await page.js("wui.live.set('u3rows', JSON.stringify({ id: 1, n: 40, name: 'Theirs' }))");
  await page.until(`${cellAt('u3', 1, 'n')}.textContent === '40'`);
  await sleep(100);
  assert.deepEqual(await page.js('[sent.length, document.activeElement.value, document.activeElement.selectionStart, document.activeElement.selectionEnd]'), [0, 'half-ty', 2, 4]);
  await page.key('Escape');
  await page.until(`${cellAt('u3', 1, 'name')}.textContent === 'Theirs'`);
});

check('grid editing: a refused field keeps its words when another is wanted and when its row leaves the screen', '', async (page) => {
  await listen(page);
  await page.html('<div>' + things('u4', 'data-edit data-save="/t/save" data-page-size="2" data-sizes="2 10"') + '</div>');
  await page.until(`${rowsOf('u4')} === '1,2'`);
  await page.js("window.reply = () => [400, { detail: 'No.' }]");
  await openCell(page, 'u4', 1, 'name');
  await enter(page, 'Kept');
  await page.key('Enter');
  await page.until("document.querySelector('#u4 .wui-data-error')?.textContent === 'No.'");
  await page.js(`${cellAt('u4', 2, 'name')}.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`);
  await sleep(100);
  assert.deepEqual(await page.js("[document.querySelectorAll('#u4 .wui-data-edit').length, document.querySelector('#u4 .wui-data-edit input').value, document.activeElement.value]"), [1, 'Kept', 'Kept']);
  await press(page, 'u4', '[data-step="next"]');
  await page.until(`${rowsOf('u4')} === '3'`);
  assert.match(await page.js("document.querySelector('.wui-data-said').textContent"), /not saved\. Name, Rope/);
  await press(page, 'u4', '[data-step="previous"]');
  await page.until("document.querySelector('#u4 .wui-data-edit input')?.value === 'Kept'");
}, { allow: /not saved|400/ });

check('grid editing: a row window waits for the answer, and a refusal keeps what was typed', '', async (page) => {
  await page.js("window.sent = 0; wui.answerFor('/t/slow', () => { sent++; return new Promise((go) => { window.answer = () => go(new Response(JSON.stringify({ detail: 'Refused.' }), { status: 400 })); }); })");
  await page.html('<div>' + things('u5', 'data-edit="window" data-save="/t/slow"') + '</div>');
  await page.until(`${rowsOf('u5')} === '1,2,3'`);
  await page.click('#u5 tr[data-key="1"] [data-go=edit]');
  await page.until("!!document.querySelector('dialog.wui-data-editor[open]')");
  await page.js("document.querySelector('dialog.wui-data-editor input').value = 'Typed'");
  await page.click('dialog.wui-data-editor [data-window=ok]');
  await page.until('sent === 1');
  await page.key('Escape');
  await page.click('dialog.wui-data-editor .wui-dialog-foot [data-window=cancel]');
  assert.ok(await page.js("!!document.querySelector('dialog.wui-data-editor[open]')"), 'still there while it saves');
  // Closed behind the grid's back all the same: the refusal brings it back.
  await page.js("document.querySelector('dialog.wui-data-editor').close()");
  await page.until("!document.querySelector('dialog.wui-data-editor')");
  await page.js('answer()');
  await page.until("document.querySelector('dialog.wui-data-editor[open] p[role=alert]')?.textContent === 'Refused.'");
  assert.equal(await page.js("document.querySelector('dialog.wui-data-editor input').value"), 'Typed');
}, { allow: /not saved|400/ });

check('grid editing: an undo the server refuses can be tried again', '', async (page) => {
  await listen(page);
  await page.html('<div>' + things('u6', 'data-delete data-select data-save="/t/save"') + '</div>');
  await page.until(`${rowsOf('u6')} === '1,2,3'`);
  await page.js("document.querySelectorAll('#u6 tbody input[type=checkbox]').forEach((box) => box.click())");
  await press(page, 'u6', '[data-edit=delete]');
  await page.until(`${rowsOf('u6')} === ''`);
  await page.js("window.reply = () => [400, {}]");
  await press(page, 'u6', '[data-edit=undo]');
  await page.until('sent.length === 4 && /not saved/.test(document.querySelector(".wui-data-said").textContent)');
  assert.equal(await page.js("document.querySelector('[data-edit=undo]').hidden"), false);
  await page.js('window.reply = () => [204]');
  await press(page, 'u6', '[data-edit=undo]');
  await page.until(`${rowsOf('u6')} === '1,2,3'`);
}, { allow: /not saved|400/ });

check('grid editing: a deleted last row comes back last', '', async (page) => {
  await page.html('<div>' + things('u7', 'data-delete') + '</div>');
  await page.until(`${rowsOf('u7')} === '1,2,3'`);
  await page.click('#u7 tr[data-key="3"] [data-go=delete]');
  await page.until(`${rowsOf('u7')} === '1,2'`);
  await press(page, 'u7', '[data-edit=undo]');
  await page.until(`${rowsOf('u7')} !== '1,2'`);
  assert.equal(await page.js(rowsOf('u7')), '1,2,3');
});

check('grid editing with a server: Delete takes the chosen rows of other pages too; a move undone names the row above', '', async (page) => {
  await listen(page);
  await page.js("window.rows = [1, 2, 3, 4].map((id) => ({ id, name: 'row ' + id })); wui.answerFor('/t/pages', (url) => { const page = +url.searchParams.get('page'); return Promise.resolve(new Response(JSON.stringify({ items: rows.slice((page - 1) * 2, page * 2), pagination: { page, pageSize: 2, totalItems: rows.length } }))); })");
  const served = (id, attributes) => `<table class="wui-table" id="${id}" data-wui="grid" data-src="/t/pages" data-mode="server" data-save="/t/save" data-page-size="2" data-sizes="2 10" ${attributes}><thead><tr><th data-field="name" data-title>Name</th></tr></thead></table>`;
  await page.html('<div>' + served('u8', 'data-delete data-select') + '</div>');
  await page.until(`${rowsOf('u8')} === '1,2'`);
  await page.click('#u8 tr[data-key="1"] input[type=checkbox]');
  await press(page, 'u8', '[data-step="next"]');
  await page.until(`${rowsOf('u8')} === '3,4'`);
  await page.click('#u8 tr[data-key="3"] input[type=checkbox]');
  await press(page, 'u8', '[data-edit=delete]');
  await page.until('sent.length === 2');
  assert.deepEqual(await page.js('sent.map((one) => [one.action, one.key])'), [['delete', '1'], ['delete', '3']]);
  await page.until("document.querySelector('#u8').closest('.wui-data').querySelector('.wui-data-selection').hidden");
  await press(page, 'u8', '[data-edit=undo]');
  await page.until('sent.length === 4');
  assert.deepEqual(await page.js("sent.slice(2).map((one) => [one.action, one.values.name]).sort()"), [['restore', 'row 1'], ['restore', 'row 3']]);
  await page.js('sent.length = 0');
  await page.html('<div>' + served('u9', 'data-reorder') + '</div>');
  await page.until(`${rowsOf('u9')} === '1,2'`);
  await page.js("document.querySelector('#u9 tr[data-key=\"2\"] .wui-data-handle').focus()");
  for (const key of [' ', 'ArrowUp', ' ']) await page.key(key);
  await page.until('sent.length === 1');
  await press(page, 'u9', '[data-edit=undo]');
  await page.until('sent.length === 2');
  assert.deepEqual(await page.js('sent[1]'), { action: 'move', key: '2', before: null, after: '1' });
});

check('grid columns: a link or memory hides nothing where there is no Columns button; a tree keeps its title column', '', async (page) => {
  await page.js("localStorage.setItem('wui-grid-u10', JSON.stringify({ cols: '-n,name,kind' })); history.replaceState(null, '', '?view=' + encodeURIComponent('cols=-name,n,-kind'))");
  await page.html('<div>' + things('u10', 'data-url="replace" data-remember="u10"') + '</div>');
  await page.until(`${rowsOf('u10')} === '1,2,3'`);
  assert.equal(await page.js("document.querySelectorAll('#u10 .wui-data-off').length"), 0);
  await page.js("history.replaceState(null, '', '?view=' + encodeURIComponent('cols=-name,-n,kind'))");
  const tree = [{ id: 1, name: 'Shop', n: 1, p: null }, { id: 2, name: 'Bench', n: 2, p: 1 }];
  await page.html('<div><table class="wui-table" id="u11" data-wui="grid" data-tree="p" data-columns data-url="replace"><thead><tr><th data-field="name" data-title>Name</th><th data-field="n">N</th></tr></thead>' + list(tree) + '</table></div>');
  await page.until(`${rowsOf('u11')} === '1'`);
  assert.deepEqual(await page.js("[...document.querySelectorAll('#u11 thead th.wui-data-off')].map((th) => th.dataset.field)"), ['n']);
  await press(page, 'u11', '[data-tool=columns]');
  await page.until("!!document.querySelector('.wui-data-columnrow input')");
  assert.equal(await page.js("document.querySelector('.wui-data-columnrow input[data-field=name]').disabled"), true);
});

check('grid on a phone: the cell under a row of a table that stays a table is as wide as the row', '', async (page) => {
  await page.html('<div>' + things('u12', '', THINGS, '<template data-row-detail><p>Kind <b data-field="kind"></b>, a line of words long enough to need the whole width of the row</p></template>').replace('<th data-field="kind">', '<th data-field="kind" data-less>')
    + '<table class="wui-table" id="u13" data-wui="grid"><thead><tr><th>Name</th><th data-less>Kind</th></tr></thead><tbody><tr><td>Rope</td><td>b</td></tr></tbody></table></div>');
  await page.until(`${rowsOf('u12')} === '1,2,3' && !!document.querySelector('#u13 .wui-data-toggle button')`);
  for (const id of ['u12', 'u13']) {
    await page.js(`document.querySelector('#${id} .wui-data-toggle button').click()`);
    await page.until(`!!document.querySelector('#${id} .wui-data-detail')`);
    const [cell, row] = await page.js(`[document.querySelector('#${id} .wui-data-detail > td'), document.querySelector('#${id} tbody tr')].map((e) => e.getBoundingClientRect().width)`);
    assert.ok(Math.abs(cell - row) < 2, `${id}: ${cell} of ${row}`);
  }
}, { width: 360, height: 800, touch: true });

// ── Reported by a site that uses the kit ──

const pointer = (page, type, [x, y], more = {}) => page.call('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...more });
const middle = (page, selector) => page.js(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);

check('drag lists inside each other: the innermost takes the press; a list inside what moves is never a target', '', async (page) => {
  await put(page, '<ul data-wui="drag" data-group="blocks" data-list="outer" aria-label="Outer"><li data-id="a"><span id="nest-a">Block A</span><ul data-wui="drag" data-group="blocks" data-list="in-a" aria-label="In A"><li data-id="a1" id="nest-a1">A one</li></ul></li><li data-id="b" id="nest-b">B</li></ul><ul data-wui="drag" data-group="blocks" data-list="other" aria-label="Other"><li data-id="c">C</li></ul>');
  await page.js("window.pulled = []; document.addEventListener('wui:drag', (event) => pulled.push(event.detail.id)); document.querySelector('#t').scrollIntoView({ block: 'center' })");
  // By pointer: one pull, of the inner item.
  let [x, y] = await middle(page, '#nest-a1');
  await pointer(page, 'mousePressed', [x, y]);
  await pointer(page, 'mouseMoved', [x + 20, y]);
  assert.deepEqual(await page.js("[pulled, document.querySelectorAll('[data-ghost]').length]"), [['a1'], 1]);
  await page.key('Escape');
  await pointer(page, 'mouseReleased', [x + 20, y]);
  // The outer item over its own inner list: the list is not open to it, and nothing breaks.
  await sleep(100);
  [x, y] = await middle(page, '#nest-a');
  await pointer(page, 'mousePressed', [x, y]);
  await pointer(page, 'mouseMoved', [x + 20, y]);
  assert.deepEqual(await page.js("[...document.querySelectorAll('#t ul[data-open]')].map((list) => list.dataset.list)"), ['other']);
  const inner = await middle(page, '#nest-a1');
  await pointer(page, 'mouseMoved', inner);
  await sleep(100);
  assert.equal(await page.js("document.querySelector('[data-list=in-a] > [data-id=a]') === null"), true);
  await page.key('Escape');
  await pointer(page, 'mouseReleased', inner);
  // By keys: Right goes to the other list, past the one inside.
  await page.js("document.querySelector('[data-id=a]').focus()");
  await page.key(' ');
  await page.key('ArrowRight');
  assert.equal(await page.js("document.querySelector('[data-id=a]').parentElement.dataset.list"), 'other');
  await page.key('Escape');
});

check('a menu\'s closed lists stay closed', '', async (page) => {
  for (const look of ['bar', 'mega', 'fly', 'rail']) {
    await put(page, `<ul class="wui-nav" data-wui="nav" data-look="${look}"><li><a href="#x">One</a><ul><li><a href="#y">Two</a></li></ul></li></ul>`);
    assert.equal(await page.js("[...document.querySelectorAll('#t [popover]:not(:popover-open)')].every((list) => getComputedStyle(list).display === 'none') && !!document.querySelector('#t [popover]')"), true, look);
    await page.js("document.querySelector('#t').remove(); document.querySelector('#here')?.remove()");
  }
});

check('a message of the bell has its own icon only, on the line of its title', '', async (page) => {
  await put(page, '<div class="wui-bell-panel"><button type="button" class="wui-note"><i class="wui-icon-check" aria-hidden="true"></i><span><strong>Done</strong></span></button></div>');
  const [before, icon, text] = await page.js("(() => { const row = document.querySelector('#t .wui-note'); return [getComputedStyle(row, '::before').content, ...[...row.children].map((one) => one.getBoundingClientRect()).map((r) => ({ x: r.x, top: r.top, bottom: r.bottom }))]; })()");
  assert.equal(before, 'none');
  assert.ok(icon.x < text.x && text.top < icon.bottom, JSON.stringify([icon, text]));
});

check('a change that got no answer says so in the kit\'s words', '', async (page) => {
  await put(page, '<label><input type="checkbox" name="lamp" data-wui-send="/nowhere"> Lamp</label>');
  await page.call('Network.enable');
  await page.call('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await page.js("document.querySelector('#t input').click()");
  await page.until("/Lamp: No answer/.test(document.querySelector('.wui-toasts')?.textContent)");
  assert.equal(await page.js("/fetch/i.test(document.querySelector('.wui-toasts').textContent)"), false);
}, { allow: /ERR_INTERNET_DISCONNECTED/ });

check('netmap: every icon is in the middle of its square', 'network', async (page) => {
  await mapReady(page);
  const glyphs = [];
  await page.call('DOM.getDocument', { depth: 0 });
  const { result } = await page.call('Runtime.evaluate', { expression: `document.querySelector('#n-map-tree .wui-map-node > i[class*="wui-icon-"]')` });
  const { node } = await page.call('DOM.describeNode', { objectId: result.objectId });
  for (const one of [node, ...node.pseudoElements.filter((pseudo) => pseudo.pseudoType === 'before')]) {
    const { model } = await page.call('DOM.getBoxModel', { backendNodeId: one.backendNodeId });
    glyphs.push((model.border[0] + model.border[4]) / 2, (model.border[1] + model.border[5]) / 2);
  }
  assert.ok(Math.abs(glyphs[0] - glyphs[2]) < 1 && Math.abs(glyphs[1] - glyphs[3]) < 1, `square at ${glyphs.slice(0, 2)}, icon at ${glyphs.slice(2)}`);
});

check('tabs that are links: the current one is in view, and a cut edge fades', '', async (page) => {
  const row = (more) => `<nav class="wui-tabs wui-tabs-line" aria-label="Parts" data-css="width: 300px" ${more}>${Array.from({ length: 8 }, (_, i) => `<a class="wui-tab" href="/?part=${i}"${i === 7 ? ' aria-current="page"' : ''}>Part number ${i}</a>`).join('')}</nav>`;
  for (const dir of ['ltr', 'rtl']) {
    await page.js(`document.documentElement.dir = '${dir}'; document.querySelector('#t')?.remove()`);
    await put(page, row('data-wui="tabs"'));
    const [start, end] = dir === 'ltr' ? ['left', 'right'] : ['right', 'left'];
    const inView = "(() => { const list = document.querySelector('#t nav'); const [a, b] = [list.querySelector('[aria-current]'), list].map((one) => one.getBoundingClientRect()); return a.left >= b.left - 1 && a.right <= b.right + 1; })()";
    await page.until(inView);
    await page.until(`document.querySelector('#t nav').dataset.wuiMore === '${start}'`);
    assert.notEqual(await page.js("getComputedStyle(document.querySelector('#t nav')).maskImage"), 'none');
    assert.equal(await page.js('scrollY'), 0, 'the page stays where it is');
    assert.equal(await page.js("document.querySelector('#t nav').getAttribute('role')"), null);
    // The current one changes: the row follows.
    await page.js("(() => { const all = document.querySelectorAll('#t a'); all[7].removeAttribute('aria-current'); all[0].setAttribute('aria-current', 'page'); })()");
    await page.until(`${inView} && document.querySelector('#t nav').dataset.wuiMore === '${end}'`);
  }
  // Only where it is asked for.
  await page.js("document.documentElement.dir = 'ltr'; document.querySelector('#t').remove()");
  await put(page, row(''));
  assert.deepEqual(await page.js("[document.querySelector('#t nav').scrollLeft, getComputedStyle(document.querySelector('#t nav')).maskImage]"), [0, 'none']);
});

check('a saved text or number field shows a tick and says so', '', async (page) => {
  await page.js("wui.way('test', async () => ({}))");
  await put(page, '<input class="wui-input" name="who" aria-label="Name" data-wui-send="test:"><input class="wui-input" type="number" name="many" aria-label="Many" data-wui-send="test:">');
  for (const [name, label] of [['who', 'Name'], ['many', 'Many']]) {
    await page.js(`(() => { const field = document.querySelector('#t [name=${name}]'); field.focus(); field.value = '3'; field.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await page.until(`document.querySelector('[data-wui-said]')?.textContent === '${label}: Saved'`);
    const looks = await page.js(`(() => { const field = document.querySelector('#t [name=${name}]'); const style = getComputedStyle(field); const probe = document.body.appendChild(document.createElement('i')); probe.style.color = 'var(--wui-success)'; const success = getComputedStyle(probe).color; probe.remove(); return [field.dataset.wuiState, style.backgroundImage.startsWith('linear-gradient'), style.outlineStyle, style.outlineColor === success, parseFloat(style.paddingRight) >= 30]; })()`);
    assert.deepEqual(looks, ['done', true, 'solid', true, true], name);
  }
  // In every look the tick is there.
  const bare = await page.js(`(() => { const field = document.querySelector('#t [name=who]'); field.dataset.wuiState = 'done'; const bad = []; for (const theme of ${JSON.stringify(THEMES)}) { field.parentElement.dataset.wuiTheme = theme; if (!getComputedStyle(field).backgroundImage.startsWith('linear-gradient')) bad.push(theme); } return bad; })()`);
  assert.deepEqual(bare, []);
});

check('copy works where the browser gives no clipboard, as over plain HTTP', '', async (page) => {
  await page.js("Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }); window.addEventListener('copy', (event) => { window.copied = event.clipboardData.getData('text/plain'); })");
  await put(page, '<button class="wui-button" type="button" data-wui="copy" data-text="Hello over HTTP">Copy</button>');
  await page.click('#t button');
  await page.until("window.copied === 'Hello over HTTP' && /Copied/.test(document.querySelector('.wui-toasts')?.textContent)");
});

check('search in a list: the count stays in the field\'s frame where asked', '', async (page) => {
  await put(page, '<div data-css="display: grid; grid-template-columns: 1fr 1fr"><span class="wui-adorn"><input class="wui-input" type="search" aria-label="Find" data-wui="filter" data-of="found" data-count="inside"></span><select class="wui-input" aria-label="Kind"><option>All</option></select></div><ul id="found"><li>One</li><li>Two</li></ul>');
  assert.equal(await page.js("document.querySelector('#t .wui-filter-count').parentElement.className"), 'wui-adorn');
  const [field, select] = await page.js("['#t .wui-adorn', '#t select'].map((one) => document.querySelector(one).getBoundingClientRect().top)");
  assert.ok(Math.abs(field - select) < 8, `${field} and ${select}`);
});

check('clock times: 24 or 12 hours where asked, else as the language says', '', async (page) => {
  const rows = JSON.stringify([0, 1, 2, 3, 4, 5].map((i) => ({ time: `2026-12-26T${13 + i}:00`, load: i })));
  const chart = (id, more = '') => `<figure data-wui="chart" data-animate="none" id="${id}"${more}><figcaption>Load</figcaption><script type="application/json">${rows}</script></figure>`;
  await page.html(`<div>${chart('h-plain')}${chart('h-own', ' data-hours="24"')}<div data-wui-hours="24">${chart('h-around')}${chart('h-back', ' data-hours="12"')}<table data-wui="grid"><thead><tr><th data-type="date" data-format="datetime">When</th></tr></thead><tbody><tr><td>2026-12-26T15:30</td></tr></tbody></table><figure data-wui="uptime" data-per="hour" data-values="1,1">Shop</figure></div></div>`);
  await page.until("document.querySelectorAll('#h-plain svg, #h-own svg, #h-around svg, #h-back svg').length >= 4 && !!document.querySelector('table[data-wui=grid][data-wui-ready]') && !!document.querySelector('.wui-uptime-row li')");
  // The axis, and what is said of the picture: its first and last time.
  const said = (id) => page.js(`[...document.querySelectorAll('#${id} svg text')].map((t) => t.textContent).join(' ') + ' | ' + [...document.querySelectorAll('#${id} [aria-label]')].map((e) => e.getAttribute('aria-label')).join(' ')`);
  const half = /\b[AP]M\b/;
  assert.match(await said('h-plain'), half, 'the language of the page is English: nothing changes unasked');
  for (const id of ['h-own', 'h-around']) {
    const text = await said(id);
    assert.doesNotMatch(text, half, id);
    assert.match(text, /13:00.*18:00/, id);
  }
  assert.match(await said('h-back'), half, 'the chart\'s own wish comes first');
  assert.match(await page.js("document.querySelector('table[data-wui=grid] tbody td').textContent"), /15:30$/);
  assert.doesNotMatch(await page.js("document.querySelector('.wui-uptime-row li').textContent"), half);
  // The whole page at once.
  await page.js("document.documentElement.dataset.wuiHours = '24'");
  await page.html(`<div>${chart('h-page')}</div>`, '#h-plain');
  await page.until("!!document.querySelector('#h-page svg text')");
  assert.doesNotMatch(await said('h-page'), half);
});

check('netmap: values of the page\'s own have their words and a tone', 'network', async (page) => {
  await page.until(netReady);
  const states = 'data-states="asleep:Asleep:away:neutral; weak:Weak signal:warning:warning; busy:Busy::info"';
  await page.html(`<div><ul data-wui="netmap" id="own" data-live="own." ${states} aria-label="Own"><li data-id="r" data-value="up">Router<ul><li data-id="a" data-value="asleep" data-note="10.0.0.2">Lamp</li><li data-id="w" data-value="weak">Plug</li><li data-id="s" data-value="slow">Camera</li></ul></li></ul>
    <div data-wui="netmap" id="fed" ${states} aria-label="Fed"><script type="application/json">{"nodes":[{"id":"x","name":"X","state":"asleep"}],"links":[]}</script></div>
    <ul data-wui="netmap" id="plain-map" aria-label="Plain"><li data-id="p" data-value="asleep">Lamp</li></ul></div>`);
  await page.until("document.querySelectorAll('#own .wui-map-node, #fed .wui-map-node, #plain-map .wui-map-node').length === 6");
  const node = (id) => page.js(`(() => { const card = document.querySelector('[data-id="${id}"] > .wui-map-node'); return [card.querySelector('small b').textContent, card.dataset.state, [...card.classList].find((c) => c !== 'wui-map-node') || '']; })()`);
  assert.deepEqual(await node('a'), ['Asleep', 'unknown', 'wui-neutral']);
  assert.deepEqual(await node('w'), ['Weak signal', 'slow', 'wui-warning']);
  assert.deepEqual(await node('s'), ['Slow', 'slow', 'wui-warning']);
  assert.deepEqual(await node('x'), ['Asleep', 'unknown', 'wui-neutral']);
  assert.deepEqual(await node('p'), ['Unknown', 'unknown', 'wui-neutral'], 'without data-states as before');
  const under = () => page.js("[...document.querySelector('#own').closest('.wui-map').querySelectorAll('.wui-map-said > *')].map((e) => e.textContent)");
  assert.deepEqual(await under(), ['1 up', '1 Weak signal', '1 slow', '1 Asleep']);
  await page.js("addEventListener('wui:choose', (e) => { window.chosen = [e.detail.state, e.detail.word]; })");
  await page.js("document.querySelector('[data-id=a] > .wui-map-node').click()");
  assert.deepEqual(await page.js('window.chosen'), ['unknown', 'Asleep']);
  // Live, from one of its own to another that is drawn the same way.
  await page.js("wui.live.set('own.a.state', 'busy')");
  await page.until("document.querySelector('[data-id=a] > .wui-map-node small b').textContent === 'Busy'");
  assert.deepEqual(await node('a'), ['Busy', 'unknown', 'wui-info']);
  await page.js("wui.live.set('own.a.state', 'up')");
  await page.until("document.querySelector('[data-id=a] > .wui-map-node small b').textContent === 'Up'");
});

check('a long bar menu with data-more: one line, the rest behind More, and back again', 'menus', async (page) => {
  await page.until("!!document.querySelector('#nav-more[data-wui-ready]') && !!document.querySelector('#nav-bar[data-wui-ready]')");
  const resize = (width) => page.call('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
  const shape = () => page.js(`(() => { const list = document.querySelector('#nav-more'); const name = (li) => li.firstElementChild.textContent.trim(); return { top: [...list.children].map(name), more: [...list.querySelectorAll(':scope > .wui-menu-over > ul > li:not(.wui-menu-back)')].map(name), fits: list.scrollWidth <= list.clientWidth, lines: new Set([...list.children].map((li) => li.offsetTop)).size, levels: [...list.querySelectorAll('[data-level]')].map((one) => one.dataset.level).join('') }; })()`);
  assert.equal(await page.js("document.querySelector('#nav-bar .wui-menu-over')"), null, 'only where asked');
  await resize(2400);
  await page.until("!document.querySelector('#nav-more .wui-menu-over')");
  const whole = await shape();
  assert.equal(whole.top.length, 10);
  await resize(1100);
  await page.until("!!document.querySelector('#nav-more .wui-menu-over')");
  const short = await shape();
  assert.ok(short.fits && short.lines === 1, JSON.stringify(short));
  assert.deepEqual(short.top.slice(-2), ['Help', 'More'], 'data-wui-keep stays, More is last');
  assert.equal(short.top[0], 'Home');
  assert.deepEqual([...short.top.slice(0, -2), ...short.more, 'Help'], whole.top, 'in the order they were written');
  // Keys: into More, and on into a list of an entry that moved there.
  await page.js("document.querySelector('#nav-more > .wui-menu-over > button').focus()");
  await page.key('ArrowDown');
  await page.until(`!!${focus}.closest('.wui-menu-over > ul:popover-open')`);
  await page.js("[...document.querySelectorAll('#nav-more .wui-menu-over > ul > li > :first-child')].find((e) => e.textContent.trim() === 'Customers').focus()");
  await page.key('ArrowRight');
  await page.until(`${focus}.textContent === 'Shops'`);
  await page.key('Escape');
  await page.key('Escape');
  await page.until(`${focus}.textContent === 'More' && !document.querySelector('#nav-more :popover-open')`);
  // Another theme has other letters and paddings in the same room: measured again.
  for (const theme of THEMES) {
    await page.js(`document.documentElement.dataset.wuiTheme = '${theme}'`);
    await page.until("(() => { const list = document.querySelector('#nav-more'); return list.scrollWidth <= list.clientWidth; })()");
  }
  await resize(2400);
  await page.until("!document.querySelector('#nav-more .wui-menu-over')");
  await page.js("delete document.documentElement.dataset.wuiTheme");
  assert.deepEqual(await shape(), whole);
  // On a narrow screen it is the sliding menu, with everything in it.
  await resize(600);
  await page.until("document.querySelector('#nav-more').dataset.shown === 'drill'");
  assert.deepEqual((await shape()).top, whole.top);
});

check('data-more in a parent as wide as its content: back again, and what the page adds stays in its place', 'menus', async (page) => {
  const resize = (width) => page.call('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
  const words = ['Home page', 'Products and services', 'Customer stories', 'Documentation', 'Company news', 'Settings'];
  const list = (id) => `<ul data-wui="nav" data-look="bar" data-more id="${id}">${words.map((word) => `<li><a href="#">${word}</a></li>`).join('')}</ul>`;
  await resize(1400);
  // The list straight in the flex line, and one wrapper further down.
  await page.html(`<div><header class="h-line"><b>Harbour</b>${list('wrap-a')}</header><header class="h-line"><b>Harbour</b><nav>${list('wrap-b')}</nav></header></div>`);
  await page.until("document.querySelectorAll('#wrap-a[data-wui-ready], #wrap-b[data-wui-ready]').length === 2");
  await page.js("document.querySelectorAll('.h-line').forEach((line) => Object.assign(line.style, { display: 'flex', justifyContent: 'space-between' }))");
  // A wrapper of the page's own has to be allowed to shrink, as anything in a flex line.
  await page.js("document.querySelector('#wrap-b').parentElement.style.minWidth = '0'");
  const top = (id) => page.js(`[...document.querySelectorAll('#${id} > li')].map((li) => li.firstElementChild.textContent.trim())`);
  for (const id of ['wrap-a', 'wrap-b']) assert.deepEqual(await top(id), words, id);
  await resize(850);
  await page.until("!!document.querySelector('#wrap-a .wui-menu-over') && !!document.querySelector('#wrap-b .wui-menu-over')");
  await resize(1400);
  await page.until("!document.querySelector('#wrap-a .wui-menu-over, #wrap-b .wui-menu-over')");
  for (const id of ['wrap-a', 'wrap-b']) assert.deepEqual(await top(id), words, id);
  await resize(850);
  await page.until("!!document.querySelector('#wrap-a .wui-menu-over')");
  await page.js("document.querySelector('#wrap-a').appendChild(document.createElement('li')).appendChild(document.createElement('span')).append('Added later')");
  // Measured without a resize: it does not wait out of sight at the end of the line.
  await page.until("(() => { const list = document.querySelector('#wrap-a'); return list.scrollWidth <= list.clientWidth && list.lastElementChild.matches('.wui-menu-over'); })()");
  await resize(1600);
  await page.until("!document.querySelector('#wrap-a .wui-menu-over')");
  assert.deepEqual(await top('wrap-a'), [...words, 'Added later']);
});

check('a bar menu in a navbar on a phone: a line of its own once opened, with and without data-more', 'menus', async (page) => {
  await page.call('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 1, mobile: false });
  const bar = (id, more, open, close) => `<nav class="wui-navbar" id="${id}"><a class="wui-brand" href="#">Harbour</a>${open}<ul class="wui-nav" data-wui="nav" data-look="bar"${more}><li><a href="#">Home page</a></li><li><a href="#">Products and services</a></li><li><a href="#">Settings</a></li></ul>${close}<button type="button" class="wui-button">Sign in</button></nav>`;
  await page.html(`<div>${bar('p-plain', '', '', '')}${bar('p-more', ' data-more', '', '')}${bar('p-wrapped', '', '<div>', '</div>')}</div>`);
  await page.until("document.querySelectorAll('#p-plain ul[data-wui-ready], #p-more ul[data-wui-ready], #p-wrapped ul[data-wui-ready]').length === 3");
  for (const id of ['p-plain', 'p-more', 'p-wrapped']) {
    assert.equal(await page.js(`document.querySelector('#${id} ul').checkVisibility()`), false, `${id} is folded`);
    await page.click(`#${id} .wui-menu-toggle`);
    const [list, bare] = await page.js(`(() => { const list = document.querySelector('#${id} ul'); return [list.getBoundingClientRect().width, document.querySelector('#${id}').clientWidth]; })()`);
    assert.ok(list > bare - 40, `${id}: the list is ${list} of ${bare} wide`);
    assert.deepEqual(await page.js(`[...document.querySelectorAll('#${id} ul > li > a')].filter((a) => a.scrollWidth > a.clientWidth).length`), 0, id);
    assert.equal(await page.js(`new Set([...document.querySelectorAll('#${id} ul > li')].map((li) => li.offsetTop)).size`), 3, `${id}: one entry under another`);
  }
});

check('a filter form hears only of its own selects, and finds the select of a pick', '', async (page) => {
  // What WebLogic's data-wl-filter does on a change: it looks at select.form and at what has the focus.
  // A post form, so that WebLogic itself leaves it alone: only the kit's part is looked at, and the page stays.
  await page.html('<form id="ff" method="post" action="/" data-wl-filter><div class="wui-pick" data-wui="pick"><select name="room" id="ff-room" aria-label="Room"><option value="">All</option><option>Hall</option></select></div><div class="wui-date" data-wui="calendar"><input class="wui-input" type="date" name="day" id="ff-day" aria-label="Day"></div></form>');
  await page.until("!!document.querySelector('#ff .wui-pick[data-wui-ready] button') && !!document.querySelector('#ff .wui-date[data-wui-ready]')");
  assert.deepEqual(await page.js("[...document.querySelectorAll('#ff .wui-calendar select')].map((s) => s.form)"), [null, null]);
  await page.js("addEventListener('change', (e) => { if (e.target.id === 'ff-room') window.had = document.activeElement.id; })");
  await page.click('#ff .wui-pick button');
  await page.click('#ff .wui-pick [data-value="Hall"]');
  assert.equal(await page.js('window.had'), 'ff-room');
  await page.until(`${focus}.matches('#ff .wui-pick button')`);
});

// ── Parts that nothing else starts, the calls a page's own code makes, and every behaviour taken away and started again ──
const qaPut = async (page, html, until) => { await page.html(`<div id="here">${html}</div>`); await page.until(until); };
const qaStarted = (selector) => `document.querySelector('${selector}')?.dataset.wuiReady === ''`;
const qaSpot = (page, selector, share = [0.5, 0.5]) => page.js(`(() => { const e = document.querySelector('${selector}'); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width * ${share[0]}, r.y + r.height * ${share[1]}]; })()`);
const qaMouse = (page, type, [x, y], button = 'left') => page.call('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mouseReleased' || (type === 'mouseMoved' && button === 'none') ? 0 : button === 'right' ? 2 : 1, clickCount: 1 });
const qaPull = async (page, from, to) => {
  await qaMouse(page, 'mousePressed', from);
  for (let i = 1; i <= 8; i++) await qaMouse(page, 'mouseMoved', [from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8]);
  await qaMouse(page, 'mouseReleased', to);
};

check('paint: pulling over boxes gives them all the same, each tells of its change, and keys still work', '', async (page) => {
  await qaPut(page, `<fieldset class="wui-paint" data-wui="paint" id="pn">${[1, 2, 3, 4].map((n) => `<label><input type="checkbox" name="hour" value="${n}" id="pn-${n}">${n}</label>`).join('')}</fieldset>`, qaStarted('#pn'));
  await page.js("window.told = []; document.querySelector('#pn').addEventListener('change', (e) => told.push(e.target.value))");
  const boxes = () => page.js("[...document.querySelectorAll('#pn input')].map((box) => Number(box.checked)).join('')");
  const at = (n) => qaSpot(page, `#pn-${n}`);
  await qaPull(page, await at(1), await at(3));
  assert.equal(await boxes(), '1110');
  assert.deepEqual(await page.js('told'), ['1', '2', '3']);
  await qaPull(page, await at(2), await at(3));
  assert.equal(await boxes(), '1000', 'from a checked box the others are unchecked');
  await page.js("document.querySelector('#pn-4').focus()");
  await page.key(' ', { code: 'Space' });
  assert.equal(await boxes(), '1001');
});

check('push to unlock: only all the way counts; the keyboard is asked a second time', '', async (page) => {
  await qaPut(page, '<button type="button" class="wui-button" data-wui="unlock" id="ul">Open the gate</button>', qaStarted('#ul'));
  await page.js("document.querySelector('#ul').style.width = '20rem'");
  await page.js("window.opened = 0; document.querySelector('#ul').addEventListener('click', () => opened++)");
  await page.click('#ul');
  assert.equal(await page.js('opened'), 0, 'a plain press does nothing');
  const handle = await qaSpot(page, '#ul > i');
  const width = await page.js("document.querySelector('#ul').clientWidth");
  await qaPull(page, handle, [handle[0] + width / 2, handle[1]]);
  assert.equal(await page.js('opened'), 0, 'half way is not enough');
  await sleep(400); // the handle glides back
  await qaPull(page, handle, [handle[0] + width, handle[1]]);
  assert.equal(await page.js('opened'), 1);
  await page.js("document.querySelector('#ul').focus()");
  await page.key('Enter');
  assert.equal(await page.js('opened'), 1, 'the first key press asks');
  assert.notEqual(await page.js("document.querySelector('#ul [role=status]').textContent"), '');
  await sleep(600);
  await page.key('Enter');
  assert.equal(await page.js('opened'), 2);
});

check('a full-screen page: sent once, the refused field named and focused, waiting for the countdown, the connection', '', async (page) => {
  await qaPut(page, `<div data-wui="full" id="fs">
    <div><p class="wui-alert wui-danger" role="alert">The password was not right.</p><form method="post" action="/" id="fs-form"><input class="wui-input" name="user" value="anna" id="fs-user" aria-label="User"><input class="wui-input" name="word" id="fs-word" aria-label="Word"><button type="submit">Sign in</button></form></div>
    <output data-wui="countdown" data-seconds="2">Wait</output><a href="#later" data-when-ready id="fs-later">Try again</a>
    <button type="button" data-screen-back id="fs-back">Back</button><p data-offline id="fs-off">No connection</p><p data-online hidden id="fs-on">Back again</p></div>`, qaStarted('#fs'));
  assert.equal(await page.js('document.activeElement.id'), 'fs-word', 'the first empty field');
  assert.ok(await page.js("document.querySelector('#fs-word').getAttribute('aria-describedby').split(' ').some((id) => /not right/.test(document.getElementById(id)?.textContent))"));
  assert.equal(await page.js("document.querySelector('#fs-back').hidden"), await page.js('history.length < 2'));
  assert.equal(await page.js("document.querySelector('#fs-later').getAttribute('aria-disabled')"), 'true');
  await page.click('#fs-later');
  assert.equal(await page.js('location.hash'), '', 'not before the countdown has ended');
  await page.until("!document.querySelector('#fs-later').hasAttribute('aria-disabled')", 8000);
  const sent = await page.js(`(() => {
    const seen = [];
    const note = (event) => seen.push(event.defaultPrevented);
    addEventListener('submit', note);
    const form = document.querySelector('#fs-form');
    form.requestSubmit();
    const busy = form.querySelector('button').getAttribute('aria-busy');
    form.requestSubmit();
    window.stop(); // the page stays: what is looked at is what was let through
    removeEventListener('submit', note);
    return [busy, seen];
  })()`);
  assert.deepEqual(sent, ['true', [false, true]]);
  await page.js("dispatchEvent(new Event('online'))");
  assert.deepEqual(await page.js("[document.querySelector('#fs-off').hidden, document.querySelector('#fs-on').hidden]"), [true, false]);
  await page.js("dispatchEvent(new Event('offline'))");
  assert.deepEqual(await page.js("[document.querySelector('#fs-off').hidden, document.querySelector('#fs-on').hidden]"), [false, true]);
});

check('idle: warns, counts down, staying closes and tells the server, then signs out unless the page says no', '', async (page) => {
  await page.js("window.kept = []; const real = window.fetch; window.fetch = (url, options) => String(url).endsWith('/keep') ? (kept.push(options.method), Promise.resolve(new Response(null, { status: 204 }))) : real(url, options)");
  await qaPut(page, '<div data-wui="idle" data-after="1" data-warn="2" id="id"><dialog class="wui-dialog" data-idle-dialog><strong data-idle-left>?</strong><button type="button" data-idle-stay autofocus>Stay</button></dialog><form method="post" action="/keep" data-idle-keep hidden></form><form method="post" action="/" data-idle-leave hidden></form></div>', qaStarted('#id'));
  await page.js("window.events = []; window.left = 0; document.addEventListener('wui:idle', () => events.push('idle')); document.addEventListener('wui:idle-out', (e) => { events.push('out'); e.preventDefault(); }); document.querySelector('[data-idle-leave]').addEventListener('submit', (e) => { e.preventDefault(); left++; })");
  const open = "document.querySelector('#id dialog').open";
  await page.until(open);
  assert.match(await page.js("document.querySelector('#id [data-idle-left]').textContent"), /^[12]$/);
  await page.click('#id [data-idle-stay]');
  assert.equal(await page.js(open), false);
  assert.deepEqual(await page.js('kept'), ['POST']);
  await page.until(open);
  await page.until("events.includes('out')", 8000);
  assert.deepEqual(await page.js('[events, left]'), [['idle', 'idle', 'out'], 0], 'the page said no');
});

check('context menu: opens where pressed, arrows move, choosing closes it and gives the focus back', '', async (page) => {
  await qaPut(page, '<button type="button" data-wui="context" data-menu="cx-menu" id="cx">A file on the server, long enough to press</button><div id="cx-menu"><button type="button">Open</button><button type="button">Rename</button></div>', qaStarted('#cx'));
  await page.js("document.querySelector('#cx').focus()");
  const at = await qaSpot(page, '#cx', [0.25, 0.5]);
  await qaMouse(page, 'mousePressed', at, 'right');
  await qaMouse(page, 'mouseReleased', at, 'right');
  await page.until("document.querySelector('#cx-menu').matches(':popover-open')");
  const [left, top] = await page.js("(() => { const r = document.querySelector('#cx-menu').getBoundingClientRect(); return [r.left, r.top]; })()");
  assert.ok(Math.abs(left - at[0]) < 3 && Math.abs(top - at[1]) < 3, `${left},${top} for ${at}`);
  assert.equal(await page.js(`${focus}.textContent`), 'Open');
  await page.key('ArrowDown');
  assert.equal(await page.js(`${focus}.textContent`), 'Rename');
  await page.key('Enter');
  await page.until(`!document.querySelector('#cx-menu').matches(':popover-open') && ${focus}.id === 'cx'`);
});

check('before and after, and two handles on a dial: the line and the span follow, and neither handle passes the other', '', async (page) => {
  await qaPut(page, '<div data-wui="compare" id="cm"><input type="range" min="0" max="100" value="50" aria-label="Line"></div><div data-wui="limits" data-gap="2" id="lm"><input type="range" name="lo" aria-label="Heat" min="10" max="30" value="20"><input type="range" name="hi" aria-label="Cool" min="10" max="30" value="24"></div><div data-wui="between" id="bw"><input type="range" aria-label="From" min="0" max="100" value="40"><input type="range" aria-label="To" min="0" max="100" value="42"><output></output><output></output></div>', `${qaStarted('#cm')} && ${qaStarted('#lm')} && ${qaStarted('#bw')}`);
  await page.js("document.querySelector('#bw input').focus()");
  for (let i = 0; i < 4; i++) await page.key('ArrowRight');
  assert.deepEqual(await page.js("[...document.querySelectorAll('#bw input, #bw output')].map((one) => one.value)"), ['42', '42', '42', '42'], 'the first stops at the second');
  await page.js("document.querySelector('#cm input').focus()");
  await page.key('ArrowRight');
  assert.equal(await page.js("document.querySelector('#cm').style.getPropertyValue('--at')"), '51%');
  const values = () => page.js("[...document.querySelectorAll('#lm input')].map((i) => Number(i.value))");
  await page.js("document.querySelector('#lm input').focus()");
  for (let i = 0; i < 5; i++) await page.key('ArrowRight');
  assert.deepEqual(await values(), [25, 27], 'the other one is pushed along');
  // A press on the ring at the top of the dial: the middle of the range, taken by the nearer handle.
  await page.js("window.told = []; document.querySelector('#lm').addEventListener('change', (e) => told.push(e.target.name))");
  const top = await qaSpot(page, '#lm svg', [0.5, 0.08]);
  await qaPull(page, top, top);
  assert.deepEqual(await values(), [20, 27]);
  assert.deepEqual(await page.js('told'), ['lo']);
});

check('charts without axes: pointing at a part tells what it is worth', '', async (page) => {
  const parts = [{ n: 'A', v: 60 }, { n: 'B', v: 30 }, { n: 'C', v: 10 }];
  const xy = [{ x: 1, y: 2, size: 9 }, { x: 2, y: 3, size: 4 }, { x: 3, y: 1, size: 6 }];
  const kinds = { pie: parts, doughnut: parts, polar: parts, radar: parts, treemap: parts, funnel: parts, heat: [{ d: 'Mon', a: 1, b: 2 }, { d: 'Tue', a: 3, b: 4 }], scatter: xy, bubble: xy };
  const silent = [];
  for (const [type, data] of Object.entries(kinds)) {
    await page.js(`(async () => { document.querySelector('#kind')?.remove(); const f = Object.assign(document.createElement('figure'), { id: 'kind' }); document.querySelector('main').prepend(f); await wui.chart(f, { type: '${type}', data: ${JSON.stringify(data)}, animate: 'none', height: 240 }); })()`);
    let told = '';
    for (let y = 1; y < 8 && !told; y++) for (let x = 1; x < 12 && !told; x++) {
      await qaMouse(page, 'mouseMoved', await qaSpot(page, '#kind svg', [x / 12, y / 8]), 'none');
      told = await page.js("(() => { const tip = document.querySelector('#kind .wui-chart-tip'); return tip?.checkVisibility() ? tip.textContent : ''; })()");
    }
    if (!/\d/.test(told)) silent.push(`${type}: '${told}'`);
  }
  assert.deepEqual(silent, []);
});

check('from code: popover switched off and on, content set, taken away', '', async (page) => {
  await qaPut(page, '<button type="button" data-wui="popover" data-wui-content="First" id="po">About</button>', qaStarted('#po'));
  const got = await page.js(`(async () => {
    const one = wui.use('#po', 'popover'); const at = await one;
    const api = at ?? one;
    const out = [];
    await api.toggle(); out.push(api.isShown);
    api.setContent({ content: 'Second' });
    out.push(document.querySelector('.wui-popover:popover-open').textContent.includes('Second'));
    await api.toggle(); out.push(api.isShown);
    api.disable(); out.push(await api.show());
    api.enable(); out.push(await api.show());
    api.toggleEnabled(); out.push(api.isShown, await api.show());
    api.dispose(); out.push(wui.get('#po', 'popover'), document.querySelectorAll('.wui-popover').length);
    return out;
  })()`);
  assert.deepEqual(got, [true, true, false, false, true, false, false, null, 0]);
});

check('from code: how strong a password is, and a judge of one\'s own', '', async (page) => {
  await qaPut(page, '<div data-wui="password" data-strength id="pw"><input class="wui-input" type="password" aria-label="Password" value="abc"></div>', qaStarted('#pw'));
  const got = await page.js(`(async () => {
    const api = await wui.use('#pw');
    const out = [api.getStrength(), api.evaluate('Tr1cky-Harbour-Lantern-9').level];
    api.scorer = () => 3;
    out.push(api.getStrength().level, document.querySelector('#pw ~ .wui-strength, .wui-strength').dataset.score);
    return out;
  })()`);
  assert.deepEqual(got, [{ score: 1, level: 'weak' }, 'strong', 'good', '3']);
});

check('from code: dates set and read, the calendar opened and closed', '', async (page) => {
  await qaPut(page, '<div class="wui-date" data-wui="calendar" id="cd"><input class="wui-input" type="date" aria-label="Day"></div>', qaStarted('#cd'));
  const got = await page.js(`(async () => {
    const api = await wui.use('#cd');
    api.setSelectedDates(new Date(2027, 1, 5));
    const out = [document.querySelector('#cd input').value, api.getSelectedDates()];
    await api.toggle(); out.push(api.isShown);
    await api.toggle(); out.push(api.isShown);
    return out;
  })()`);
  assert.deepEqual(got, ['2027-02-05', ['2027-02-05'], true, false]);
});

check('from code: live values from another tab and by asking, the theme, and elements made from data', '', async (page) => {
  const got = await page.js(`(async () => {
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    const out = [];
    const stop = wui.live.from('qa-house', { type: 'tab', map: (data) => ({ 'qa.heat': data.heat }) });
    const other = new BroadcastChannel('qa-house');
    other.postMessage({ heat: 21 }); await wait(100); out.push(wui.live.get('qa.heat'));
    stop(); other.postMessage({ heat: 25 }); await wait(100); out.push(wui.live.get('qa.heat')); other.close();
    const real = window.fetch;
    window.fetch = async () => new Response('{"qa.poll": 7}', { headers: { 'Content-Type': 'application/json' } });
    const end = wui.live.from('/qa-values', { type: 'poll' }); await wait(50); end(); window.fetch = real;
    out.push(wui.live.get('qa.poll'));
    const root = document.documentElement;
    wui.theme.set('kiln'); wui.theme.scheme('dark'); wui.theme.size('l');
    out.push(wui.theme.get(), root.dataset.wuiScheme, root.dataset.wuiSize);
    const card = wui.create({ type: 'widget', label: '<b>Heat</b>', id: 'qa-made', items: [{ type: 'dial', name: 'living', label: 'Room', min: 10, max: 28, value: 20 }] });
    document.querySelector('main').prepend(card); await wait(800);
    out.push(card.querySelector('h2').textContent, card.querySelectorAll('b').length, card.querySelector('[data-wui=dial]').dataset.wuiReady);
    return out;
  })()`);
  assert.deepEqual(got, [21, 21, 7, 'kiln', 'dark', 'l', '<b>Heat</b>', 0, '']);
});

// Every behaviour of every page is taken away and started again, twice: it must start, and must not leave more behind the second time.
for (const path of ['', 'order', 'setup', 'parts', 'menus', 'charts', 'house', 'common', 'network', 'icons', 'arrange', 'examples', 'sheet', 'editor', 'viewing', 'pictures', 'albums', 'folders', 'media', 'documents', 'codes', 'layout', 'utilities', 'windows', 'variants', 'content', 'fields', 'forms', 'data', 'data-tools', 'data-edit', 'dashboard', 'dashboard/home', 'dashboard/my-day', 'screen/idle', 'screen/sign-in-password']) check(`taken away and started again: /${path}`, path, async (page) => {
  await sleep(1500);
  const wrong = await page.js(`(async () => {
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    const wrong = [];
    // Drawings are redrawn from what they are given, and a live chart from its page's own values: they are not counted.
    // Nor are the lines of a feed: the dashboards play, and a new one may arrive between the two rounds.
    const size = (e) => [...e.querySelectorAll('*')].filter((one) => !one.closest('svg, .wui-chart-plot, .wui-chart-table, #t-live, .wui-feed > li')).length;
    for (const e of [...document.querySelectorAll('[data-wui]:not([data-wui="none"])')]) {
      if (!e.isConnected || !('wuiReady' in e.dataset)) continue;
      const name = e.dataset.wui;
      const sizes = [];
      for (let round = 0; round < 2; round++) {
        e.dataset.wui = 'none';
        await wait(20);
        sizes.push(size(e));
        e.dataset.wui = name;
        for (let i = 0; i < 100 && !('wuiReady' in e.dataset); i++) await wait(30);
        await wait(60);
      }
      const label = name + '#' + (e.id || e.className);
      if (!('wuiReady' in e.dataset)) wrong.push(label + ' did not start again');
      if (sizes[0] !== sizes[1]) wrong.push(label + ' leaves ' + (sizes[1] - sizes[0]) + ' more elements behind');
    }
    return wrong;
  })()`);
  assert.deepEqual(wrong, []);
});

const last = ['500 controls start quickly', 'many', async (page) => {
  await page.until("document.querySelectorAll('[data-wui]').length > 370 && !document.querySelector('[data-wui]:not([data-wui-ready])')");
  const used = await processor(page);
  await page.js(`new Promise((done) => { const main = document.querySelector('.wui-grid'); const copy = main.cloneNode(true);
    copy.querySelectorAll('[data-wui]').forEach((e) => { delete e.dataset.wuiReady; e.querySelectorAll(':scope > button, :scope > [popover]').forEach((b) => b.remove()); });
    const start = performance.now(); main.replaceWith(copy);
    const look = () => copy.querySelector('[data-wui]:not([data-wui-ready])') ? setTimeout(look, 1) : done(performance.now() - start); look(); })`);
  const ms = await used(); // of the page's own thread: other work on the machine does not count
  assert.ok(ms < 1000, `${ms.toFixed(0)} ms`);
  return `${ms.toFixed(0)} ms of work`;
}];

const [site, browser] = await Promise.all([startSite(), launch({ apart: true })]);
let failed = 0;
async function run(name, path, body, options = {}) {
  const page = await browser.page(options);
  try {
    await page.open(`${site.url}/${path}`);
    const note = await body(page);
    assert.deepEqual(page.complaints.filter((text) => !options.allow?.test(text)), [], 'the console stays empty');
    console.log(`ok    ${name}${note ? ` (${note})` : ''}`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n      ${String(error.message).split('\n').slice(0, 45).join('\n      ')}`);
  } finally {
    await page.close();
  }
}
try {
  // SHARE=1/2 and SHARE=2/2 are the two halves, to run side by side. ONLY="guide" TIMES=20 repeats what has that in its name.
  const [share, of] = (process.env.SHARE || '1/1').split('/').map(Number);
  const { ONLY, TIMES = 1 } = process.env;
  const list = ONLY ? Array.from({ length: Number(TIMES) }, () => Object.entries(checks).filter(([name]) => name.includes(ONLY))).flat() : Object.entries(checks).filter((_, i) => i % of === share - 1);
  const count = list.length;
  // Checks that measure time are run one at a time, when the others are done: beside them they measure how busy the machine is.
  const together = list.filter(([, one]) => !one.options?.alone);
  const each = ([name, one]) => run(name, one.path, one.run, one.options);
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let next = together.shift(); next; next = together.shift()) await each(next);
  }));
  for (const next of list.filter(([, one]) => one.options?.alone)) await each(next);
  if (share === of && !ONLY) await run(...last);
  console.log(failed ? `${failed} failed` : `all ${count + Number(share === of && !ONLY)} passed`);
} finally {
  await browser.close();
  await site.stop();
}
process.exitCode = failed ? 1 : 0;
