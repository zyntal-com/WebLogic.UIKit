// npm run check : everything that has to work, in a real browser against a real WebLogic site.
import assert from 'node:assert/strict';
import { launch, sleep } from './browser.mjs';
import { startSite } from './site.mjs';

const THEMES = ['plainsong', 'ledger', 'linocut', 'marginalia', 'pebble', 'kiln', 'switchyard', 'broadside', 'glasshouse', 'telex', 'planroom', 'velvet', 'waymark', 'enamel', 'foldwork', 'uplink'];
const checks = {};
const check = (name, path, run, options) => { checks[name] = { path, run, options }; };
const focus = 'document.activeElement';

for (const path of ['', 'order', 'setup', 'parts', 'menus', 'charts', 'house', 'common', 'network', 'icons', 'arrange', 'examples', 'sheet']) check(`no console or CSP complaints on /${path}`, path, async () => {});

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
  // Two quick changes: only the last one counts, whatever answers last.
  await page.js("(() => { for (const v of [3, 4]) { num.value = v; num.dispatchEvent(new Event('change', { bubbles: true })); } calls[1].resolve({ value: 4 }); setTimeout(() => calls[0].resolve({ value: 3 }), 50); })()");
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
});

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
    const c = await wui.chart(f, { type: 'bar', duration: 400, data: [{ n: 'a', v: 100 }] });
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
  await page.until("!document.querySelector('#colours [data-wui]:not([data-wui-ready])') && document.querySelector('#c-table td.wui-colored') !== null && document.querySelector('#c-chart path[data-i]') !== null");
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
  assert.deepEqual([await of('#c-table tbody tr:nth-child(3) td'), await of('#c-table tbody tr:nth-child(2) td:last-child')], ['cold', 'warm']);
  const bars = await page.js(`[...document.querySelectorAll('#c-chart path[data-i]')].map((p) => (${hue})(getComputedStyle(p).fill))`);
  assert.deepEqual([bars[0], bars[6]], ['cold', 'warm']);
  // Every theme, light and dark: the number in a coloured cell can be read.
  const weak = await page.js(`(() => {
    const c = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
    const light = (colour) => { c.clearRect(0, 0, 1, 1); c.fillStyle = colour; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0); };
    const bad = [];
    for (const scheme of ['light', 'dark']) for (const theme of ${JSON.stringify(THEMES)}) {
      document.documentElement.dataset.wuiTheme = theme; document.documentElement.dataset.wuiScheme = scheme;
      for (const cell of document.querySelectorAll('#c-table td')) { const [a, b] = [light(getComputedStyle(cell).color), light(getComputedStyle(cell).backgroundColor)].sort((x, y) => y - x); const r = (a + 0.05) / (b + 0.05); if (r < 4.5) bad.push(theme + ' ' + scheme + ' ' + cell.textContent + ' ' + r.toFixed(2)); }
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
  await sleep(1700);
  await page.js("document.querySelector('[name=garage]').closest('.wui-mover').querySelector('button').click()");
  assert.equal(await value('garage'), '100');
  await sleep(700);
  await page.js("document.querySelector('[name=garage]').closest('.wui-mover').querySelectorAll('button')[1].click()");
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
    const seen = await page.js(`(() => { const card = document.querySelector('#${nav} .wui-menu-card'); const b = card.getBoundingClientRect(); return [card.checkVisibility({ visibilityProperty: true }), b.width > 100, b.x >= 0, b.right <= innerWidth]; })()`);
    assert.deepEqual(seen, [true, true, true, true], nav);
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
  await page.js("document.querySelector('#n-map').scrollIntoView()");
  await page.js("wui.live.set({ 'shop.till1.load': 90, 'shop.till1.state': 'down', 'shop.nobody.load': 4, 'shop.office.load': null })");
  await page.until("document.querySelector('[data-id=till1] > button').dataset.state === 'down'");
  await page.until("/1 slow|2 slow/.test(document.querySelector('#n-map-tree .wui-map-said').textContent) && /2 down/.test(document.querySelector('#n-map-tree .wui-map-said').textContent)");
  assert.deepEqual(await page.js("[document.querySelector('[data-id=till1] small b').textContent, document.querySelector('[data-id=till1] .wui-map-load').textContent, document.querySelector('[data-id=office] .wui-map-load').textContent]"), ['Down', '90%', '']);
  await page.until("/Till 1: Down/.test(document.querySelector('#n-map-tree [role=status]').textContent)");
  const count = "[document.querySelectorAll('*').length, document.getAnimations().length]";
  await page.js("wui.live.set({ 'shop.till1.state': 'up' })");
  await sleep(300);
  await page.call('HeapProfiler.collectGarbage');
  const [nodes, moving] = await page.js(count);
  const heap = async () => { await page.call('HeapProfiler.collectGarbage'); return page.js('performance.memory.usedJSHeapSize'); };
  const before = await heap();
  await page.js(`(async () => { for (let i = 0; i < 1000000; i++) { wui.live.set('shop.till1.load', i % 100); if (i % 5000 === 0) await new Promise(requestAnimationFrame); } wui.live.set('shop.till1.load', 50); })()`);
  await page.until("document.querySelector('[data-id=till1] .wui-map-load').textContent === '50%'");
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
  const worst = await page.js(`new Promise((done) => { let n = 0; const times = []; const step = () => { const from = performance.now(); for (let i = 0; i < 4; i++) wui.live.set('t.log', JSON.stringify({ level: n % 7, from: 'wan', text: 'Answer number ' + n++ })); requestAnimationFrame(() => { document.querySelector('#t-log').scrollTop; setTimeout(() => { times.push(performance.now() - from); n < 1600 ? setTimeout(step, 4) : done(times.sort((a, b) => a - b)[Math.floor(times.length * 0.95)]); }); }); }; step(); })`);
  assert.ok(worst < 40, `95 of 100 frames within 40 ms, not ${worst.toFixed(1)}`);
  await page.js("for (let i = 0; i < 100000; i++) wui.live.set('t.log', 'debug: line ' + i)");
  await page.until("document.querySelector('#t-log li:last-child .text').textContent === 'line 99999'");
  assert.ok(await page.js("document.querySelectorAll('#here *').length") <= nodes, 'no more elements than before');
  const grown = (await heap()) - start;
  assert.ok(grown < 3e6, `${(grown / 1e6).toFixed(1)} MB more`);
  return `${worst.toFixed(1)} ms a frame`;
});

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
  const moves = async () => { const one = await at(); await sleep(500); return one !== await at(); };
  assert.ok(await moves(), 'it moves');
  await flowPoint(page, '#net-traffic .wui-over-plot', 0.4);
  await page.until("document.querySelector('#net-traffic .wui-over-tip').checkVisibility()");
  await sleep(1300); // a value has come meanwhile
  assert.equal(await moves(), false);
  assert.match(await page.js("document.querySelector('#net-traffic .wui-over-tip').textContent"), /\d:\d\d:\d\d.*Down[\d.]+\sMbit\/s.*Up[\d.]+\sMbit\/s/);
  // The dot stands on the line and under the pointer.
  assert.ok(await page.js("(() => { const p = document.querySelector('#net-traffic .wui-over-plot').getBoundingClientRect(), d = document.querySelector('#net-traffic b.down').getBoundingClientRect(); return Math.abs(d.x + d.width / 2 - p.x - p.width * 0.4) < 12 && d.y < p.y + p.height; })()"));
  await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
  assert.ok(await moves(), 'and goes on');
  await page.js("document.querySelector('#net-traffic .wui-over-plot').focus()");
  await page.key('ArrowLeft');
  const first = await page.js("document.querySelector('#net-traffic [role=status]').textContent");
  await page.key('ArrowLeft');
  const second = await page.js("document.querySelector('#net-traffic [role=status]').textContent");
  assert.match(first, /Down .*Mbit/);
  assert.notEqual(first, second);
  await page.key('Escape');
  assert.equal(await page.js("document.querySelector('#net-traffic .wui-over-tip').checkVisibility()"), false);
  await page.click('#net-traffic .wui-over-head button');
  await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
  await sleep(300);
  assert.equal(await moves(), false);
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
  await sleep(300);
  assert.equal(await page.js("document.querySelector('#flow').getAnimations({ subtree: true }).length"), 0);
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
});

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

// Alone at the end: it measures time.
const last = ['500 controls start quickly', 'many', async (page) => {
  await page.until("document.querySelectorAll('[data-wui]').length > 370 && !document.querySelector('[data-wui]:not([data-wui-ready])')");
  const ms = await page.js(`new Promise((done) => { const main = document.querySelector('.wui-grid'); const copy = main.cloneNode(true);
    copy.querySelectorAll('[data-wui]').forEach((e) => { delete e.dataset.wuiReady; e.querySelectorAll(':scope > button, :scope > [popover]').forEach((b) => b.remove()); });
    const start = performance.now(); main.replaceWith(copy);
    const look = () => copy.querySelector('[data-wui]:not([data-wui-ready])') ? setTimeout(look, 1) : done(performance.now() - start); look(); })`);
  assert.ok(ms < 1000, `${ms.toFixed(0)} ms`);
  return `${ms.toFixed(0)} ms`;
}];

const [site, browser] = await Promise.all([startSite(), launch()]);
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
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let next = list.shift(); next; next = list.shift()) await run(next[0], next[1].path, next[1].run, next[1].options);
  }));
  if (share === of && !ONLY) await run(...last);
  console.log(failed ? `${failed} failed` : `all ${count + Number(share === of && !ONLY)} passed`);
} finally {
  await browser.close();
  await site.stop();
}
process.exitCode = failed ? 1 : 0;
