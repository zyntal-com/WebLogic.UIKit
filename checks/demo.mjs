// npm run check:demo [folder] : the one-file demo, opened from disk as people will.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { launch, sleep } from './browser.mjs';

const url = new URL('../demo/index.html', import.meta.url).href;
const folder = process.argv[2];
if (folder) mkdirSync(folder, { recursive: true });
const browser = await launch();
let failed = 0;
const check = async (name, body, options) => {
  const page = await browser.page(options);
  try {
    await page.open(url);
    await body(page);
    assert.deepEqual(page.complaints, []);
    console.log(`ok    ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n      ${error.message}`);
  } finally {
    await page.close();
  }
};
const theme = 'document.documentElement.dataset.wuiTheme';
try {
  await Promise.all([
    check('every tile and every menu item sets its theme', async (page) => {
      const names = await page.js("[...document.querySelectorAll('.demo-tile')].map((t) => t.dataset.wuiTheme)");
      assert.equal(new Set(names).size, 16);
      for (const name of names) {
        await page.js(`document.querySelector('.demo-tile[data-wui-theme=${name}] > button').click()`);
        await page.until(`${theme} === '${name}' && document.querySelector('h1[data-theme-name]').textContent.toLowerCase() === '${name}'`);
      }
      // Clicks do not reach the page while the new look opens.
      await sleep(100);
      await page.until("!document.getAnimations().some((a) => a.effect?.pseudoElement?.startsWith('::view-transition'))");
      await sleep(100);
      await page.click('.demo-current');
      await page.until("document.querySelector('#picker').matches(':popover-open')");
      await sleep(500);
      if (folder) await page.shot(`${folder}/menu.png`);
      await page.js("document.querySelector('#picker [data-wui-theme=telex]').click()");
      await page.until(`${theme} === 'telex'`);
    }),
    check('every page of the menu shows its content', async (page) => {
      const names = await page.js("[...document.querySelectorAll('.demo-pages a')].map((a) => a.hash.slice(1))");
      for (const name of names) {
        await page.js(`location.hash = '${name}'`);
        await page.until(`!document.querySelector('[data-view="${name}"]').hidden`);
        await page.js("new Promise((done) => requestAnimationFrame(() => setTimeout(done, 200)))");
        const seen = await page.js(`(() => { const v = document.querySelector('[data-view="${name}"]'); return [v.querySelectorAll('*').length, v.getBoundingClientRect().height]; })()`);
        assert.ok(seen[0] > 40 && seen[1] > 400, `${name}: ${seen}`);
      }
      assert.equal(await page.js("document.querySelectorAll('[data-view=arrange] [data-wui=widget]').length"), 6);
    }),
    check('an example can be copied as code', async (page) => {
      await page.js("location.hash = 'menus'");
      await page.until("!document.querySelector('[data-view=menus]').hidden && typeof galleryCode === 'function'");
      const code = await page.js("galleryCode(document.querySelector('#nav-bar').closest('.wui-card'))");
      assert.match(code, /<ul data-wui="nav" data-look="bar" id="nav-bar">/);
      assert.equal(/wui-menu-more|data-wui-ready|popover="manual"/.test(code), false, code.slice(0, 200));
    }),
    check('light, dark and auto change the colours', async (page) => {
      const seen = {};
      for (const scheme of ['light', 'dark']) {
        await page.js(`document.querySelector('[name=scheme][value=${scheme}]').click()`);
        await page.until(`document.documentElement.dataset.wuiScheme === '${scheme}'`);
        await sleep(600);
        seen[scheme] = await page.js('getComputedStyle(document.body).backgroundColor');
      }
      assert.notEqual(seen.light, seen.dark);
      await page.js("document.querySelector('[name=scheme][value=auto]').click()");
      for (const scheme of ['light', 'dark']) {
        await page.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
        await page.until(`document.documentElement.dataset.wuiScheme === 'auto' && getComputedStyle(document.body).backgroundColor === '${seen[scheme]}'`);
      }
    }),
    check('the order form shows its messages, then saves', async (page) => {
      await page.js("location.hash = 'order'");
      await page.until("!document.querySelector('[data-view=order]').hidden");
      await page.js("document.querySelector('#order-form').requestSubmit()");
      await page.until("document.querySelectorAll('#order-form [aria-invalid=true]').length >= 4");
      if (folder) await page.shot(`${folder}/errors.png`, { full: true });
      await page.js("(() => { for (const [i, v] of Object.entries({ 'o-title': 'Autumn', 'o-customer': 'Skovgaard', 'o-date': '2027-01-05' })) { const e = document.getElementById(i); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); } document.getElementById('o-terms').click(); document.querySelector('#order-form').requestSubmit(); })()");
      await page.until("/Autumn/.test(document.querySelector('.wui-toast')?.textContent) && !document.querySelector('#order-form [aria-invalid=true]')");
    }),
    check('sorting, bulk action, new content, order lines', async (page) => {
      await page.js("location.hash = 'dashboard'");
      await page.until("!!document.querySelector('#live .wui-date[data-wui-ready]')");
      await page.js("document.querySelectorAll('.wui-table th a')[2].click()");
      assert.equal(await page.js("document.querySelector('#orders tbody tr').cells[4].textContent"), '860.00');
      await page.js("document.querySelector('#bulk button').click()");
      assert.equal(await page.js("document.querySelectorAll('#orders tbody .wui-success').length"), 2);
      await page.js("document.querySelector('#live [data-wl-action]').click()");
      await page.until("document.querySelector('#live .wui-badge').textContent === '2' && !!document.querySelector('#live .wui-date[data-wui-ready]')");
      await page.js("location.hash = 'order'; document.querySelector('[data-add]').click()");
      await page.until("document.querySelectorAll('.demo-line [data-wui-ready]').length === 3");
    }),
    check('smart home: live values, a scene, and a layout that is remembered', async (page) => {
      await page.js("location.hash = 'home'");
      const temperature = "document.querySelector('[data-wui-live=temp]').textContent";
      const before = await page.js("document.querySelector('[data-wui=spark][data-wui-live]').dataset.values");
      await page.until(`document.querySelector('[data-wui=spark][data-wui-live]').dataset.values !== '${before}' && /°/.test(${temperature})`);
      await page.js("[...document.querySelectorAll('#scenes [role=radio]')].at(-1).click()");
      await page.until("!document.querySelector('[name=lamp]').checked && document.querySelector('[name=target]').value === '15'");
      await page.js("document.querySelector('[name=fan]').click()");
      await page.until("wui.state('fan') === 'pending'");
      await page.until("wui.state('fan') === 'idle' && document.querySelector('[name=fan]').checked");
      await page.js("document.querySelector('#air [data-tool=fold]').click()");
      await page.open(url + '?again#home');
      await page.until("document.querySelector('#air')?.dataset.collapsed === ''");
    }),
    check('drag and drop: another list, the bin, and what would be sent', async (page) => {
      await page.js("location.hash = 'components'");
      await page.until("!document.querySelector('[data-view=components]').hidden && !!document.querySelector('#drag-a[data-wui-ready]')");
      await page.js("document.querySelector('#drag-a').scrollIntoView({ block: 'center' })");
      const pull = async (from, to) => {
        const [a, b] = await page.js(`[${JSON.stringify(from)}, ${JSON.stringify(to)}].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })`);
        const mouse = (type, x, y) => page.call('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
        await mouse('mousePressed', ...a);
        for (let i = 1; i <= 6; i++) { await mouse('mouseMoved', a[0] + ((b[0] - a[0]) * i) / 6, a[1] + ((b[1] - a[1]) * i) / 6); await sleep(40); }
        await mouse('mouseReleased', ...b);
      };
      await pull('[data-id=fan-2]', '[data-id=tv-4]');
      const sent = JSON.parse(await page.js("document.querySelector('#drag-sent').textContent"));
      assert.deepEqual([sent.id, sent.kind, sent.data.watt, sent.from, sent.to, sent.order.length], ['fan-2', 'fan', 35, 'kitchen', 'living', 2]);
      await pull('[data-id=lamp-1]', '#drag-bin');
      assert.ok(await page.js("!document.querySelector('[data-id=lamp-1]') && JSON.parse(document.querySelector('#drag-sent').textContent).to === 'bin'"));
    }),
    ...['themes', 'dashboard', 'home', 'order', 'components', 'menus'].flatMap((view) => [[1360, 900], [720, 900], [360, 740]].map(([width, height]) => check(`${view} fits ${width} px in every theme`, async (page) => {
      await page.js(`location.hash = '${view}'`);
      await sleep(300);
      const wide = await page.js(`[...document.querySelectorAll('.demo-tile')].map((t) => t.dataset.wuiTheme).filter((name) => { ${theme} = name; return document.documentElement.scrollWidth > innerWidth; })`);
      const what = wide.length ? await page.js(`(() => { ${theme} = '${wide[0]}'; return [...document.querySelectorAll('[data-view=${view}] *, .wui-top *, .wui-side *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 4).map((e) => e.className || e.tagName).join(' | '); })()`) : '';
      assert.deepEqual(wide, [], what);
      await page.js(`${theme} = '${{ themes: 'linocut', dashboard: 'pebble', home: 'kiln', order: 'marginalia', components: 'switchyard', menus: 'planroom' }[view]}'`);
      await sleep(300);
      if (folder) await page.shot(`${folder}/${view}-${width}.png`, { full: view === 'themes' });
    }, { width, height, touch: width < 400 })))
  ]);
} finally {
  await browser.close();
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exitCode = failed ? 1 : 0;
