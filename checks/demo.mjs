// npm run check:demo [folder] : the one-file demo, opened from disk as people will.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { launch, sleep } from './browser.mjs';

const url = new URL('../demo/index.html', import.meta.url).href;
const folder = process.argv[2];
if (folder) mkdirSync(folder, { recursive: true });
const browser = await launch();
let failed = 0;
const list = [];
const check = (name, body, options) => list.push([name, body, options]);
const run = async (name, body, options) => {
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
const OWN = ['editor', 'viewing', 'pictures', 'albums', 'folders', 'media', 'documents', 'codes'];
try {
  [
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
    check('windows and panels: collapse, dialog, popover, toast and code to copy, without a server', async (page) => {
      await page.js("location.hash = 'windows'");
      await page.until("!document.querySelector('[data-view=windows]').hidden && !document.querySelector('[data-view=windows] [data-wui]:not([data-wui-ready])')");
      await page.js(`document.querySelector('[data-wui-target="#c-one"]').click()`);
      await page.until("document.querySelector('#c-one').checkVisibility()");
      await page.js("wui.use('#d-static').show()");
      assert.equal(await page.js("wui.use('#d-static').hide()"), true);
      await page.js("document.querySelector('#w-popover [data-wui-title=Delivery]').click()");
      await page.until("!!document.querySelector('.wui-popover:popover-open')");
      await page.key('Escape');
      await page.js("document.querySelector('[data-demo=api]').click()");
      await page.until("document.querySelector('#a-panel').checkVisibility() && /wui:shown collapse/.test(document.querySelector('#a-log').textContent)");
      const code = await page.js("galleryCode(document.querySelector('#w-popover'))");
      assert.match(code, /data-wui="popover"[^]*<template id="p-rich">/);
      assert.equal(/data-wui-ready|aria-expanded|wui-popover-head/.test(code), false, code);
    }),
    check('cards, lists and navigation: dismiss, tabs, spy and code to copy, without a server', async (page) => {
      await page.js("location.hash = 'variants'");
      await page.until("!document.querySelector('[data-view=variants]').hidden && !document.querySelector('[data-view=variants] [data-wui]:not([data-wui-ready])')");
      await page.js("document.querySelector('#v-alert .wui-close').click()");
      await page.until("!document.querySelector('#v-alert')");
      await page.js("document.querySelector('[data-demo=tab]').click()");
      await page.until("document.querySelector('#v-t2').checkVisibility()");
      await page.js(`document.querySelector('a[href="#v-s5"]').click()`);
      await page.until(`!document.querySelector('[data-view=variants]').hidden && document.querySelector('a[href="#v-s5"]').getAttribute('aria-current') === 'location'`);
      const code = await page.js("galleryCode(document.querySelector('#v-carousel'))");
      assert.match(code, /data-wui="carousel"/);
      assert.equal(/wui-slide-bar|data-wui-ready|role="group"/.test(code), false, code);
    }),
    check('text and form controls: chips, a code, a range and code to copy, without a server', async (page) => {
      await page.js("location.hash = 'fields'");
      await page.until("!document.querySelector('[data-view=fields]').hidden && !document.querySelector('[data-view=fields] [data-wui]:not([data-wui-ready])')");
      await page.js("document.querySelector('#f-pick .wui-pick-chips .wui-close').click()");
      assert.equal(await page.js("document.querySelector('#f-labels').selectedOptions.length"), 0);
      await page.js("document.querySelector('#f-code').focus()");
      for (const letter of '4821') await page.key(letter);
      assert.equal(await page.js("document.querySelector('#f-code ~ .wui-otp-cells').textContent"), '4821');
      await page.click('#f-from ~ .wui-date-button');
      await page.until("document.querySelectorAll('.wui-calendar:popover-open table').length === 2");
      await page.key('Escape');
      const code = await page.js("galleryCode(document.querySelector('#f-more'))");
      assert.match(code, /data-wui="code"[^]*data-wui="password"/);
      assert.equal(/data-wui-ready|wui-otp-cells|wui-strength/.test(code), false, code);
      await page.js("location.hash = 'content'");
      await page.until("!document.querySelector('[data-view=content]').hidden");
      assert.match(await page.js("galleryCode(document.querySelector('#c-tables'))"), /wui-table-framed/);
    }),
    check('every page of the menu shows its content', async (page) => {
      const names = await page.js("[...document.querySelectorAll('.demo-pages a')].map((a) => a.hash.slice(1))");
      for (const name of names) {
        await page.js(`location.hash = '${name}'`);
        await page.until(`!document.querySelector('[data-view="${name}"]').hidden`);
        await page.js("new Promise((done) => requestAnimationFrame(() => setTimeout(done, 200)))");
        const seen = await page.js(`(() => { const v = document.querySelector('[data-view="${name}"]'); return [v.querySelectorAll('*').length, v.getBoundingClientRect().height]; })()`);
        assert.ok(seen[0] > 10 && seen[1] > 400, `${name}: ${seen}`);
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
      await page.until("/Autumn/.test(document.querySelector('.wui-toasts[data-wui-region] .wui-toast')?.textContent) && !document.querySelector('#order-form [aria-invalid=true]')");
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
    check('pictures and files: every new page has started its elements and shows its pictures', async (page) => {
      for (const name of OWN) {
        await page.js(`location.hash = '${name}'`);
        await page.until(`(() => { const v = document.querySelector('#main > [data-view="${name}"]'); return !v.hidden && !v.querySelector('[data-wui]:not([data-wui-ready]):not([data-wui="none"])'); })()`);
        await page.js(`(async () => { const v = document.querySelector('#main > [data-view="${name}"]'); v.querySelectorAll('img[loading]').forEach((i) => { i.loading = 'eager'; }); })()`);
        await page.until(`[...document.querySelectorAll('#main > [data-view="${name}"] img[src]')].every((i) => i.complete && i.naturalWidth)`);
      }
    }),
    check('editor: a drawing is cut, saved and sent; three pictures go into the dropzone', async (page) => {
      await page.js("location.hash = 'editor'");
      await page.until("!!document.querySelector('#ed-van .wui-editor:not([aria-busy])')");
      await page.js("addEventListener('wui:editor', () => { window.edited = true; }); document.querySelector('#ed-van .wui-editor .wui-button').scrollIntoView({ block: 'center' })");
      await page.js("[...document.querySelectorAll('#ed-van .wui-editor button')].find((b) => b.textContent.trim() === 'Save').click()");
      await page.until("window.edited && /saved/i.test(document.querySelector('.wui-toasts')?.textContent)");
      await page.js("document.querySelector('[data-demo-fill=ed-photos]').click()");
      await page.until("document.querySelectorAll('#ed-product .wui-dropzone-item').length === 3 && !document.querySelector('#ed-product [aria-busy]')", 30000); // three pictures are made here: slow without a graphics card
      assert.match(await page.js("document.querySelector('#ed-product .wui-dropzone-item').textContent"), /harbour-lantern/);
    }),
    check('galleries: more pictures arrive and the large view opens', async (page) => {
      await page.js("location.hash = 'viewing'");
      await page.until("!!document.querySelector('#v-rows .wui-gallery-more')");
      await page.js("document.querySelector('#v-rows .wui-gallery-more button').click()");
      await page.until("document.querySelectorAll('#v-rows li').length === 11");
      await page.js("document.querySelector('#v-rows li a').click()");
      await page.until("!!document.querySelector('.wui-view img')");
      await page.key('Escape');
      await page.until("!document.querySelector('.wui-view')");
    }),
    check('albums: a comment is written and somebody answers', async (page) => {
      await page.js("location.hash = 'albums'");
      await page.until("!!document.querySelector('#news-post .wui-comment') && document.querySelectorAll('.wui-album-tile').length === 6");
      const before = await page.js("document.querySelectorAll('#news-post .wui-comment').length");
      await page.js("(() => { const field = document.querySelector('#news-post textarea'); field.scrollIntoView({ block: 'center' }); field.focus(); })()");
      await page.call('Input.insertText', { text: 'See you there' });
      await page.js("[...document.querySelectorAll('#news-post button')].find((b) => b.textContent.trim() === 'Send').click()");
      await page.until(`document.querySelectorAll('#news-post .wui-comment').length >= ${before + 2}`, 10000);
    }),
    check('files: folders open, a file is previewed, one is uploaded', async (page) => {
      await page.js("location.hash = 'folders'");
      await page.until("!!document.querySelector('#files .wui-explorer-item[data-name=Documents]')");
      const open = async (name) => {
        await page.until(`!!document.querySelector('#files .wui-explorer-item[data-name="${name}"]')`);
        await page.js(`document.querySelector('#files .wui-explorer-item[data-name="${name}"]').focus()`);
        await page.key('Enter');
      };
      await open('Documents');
      await page.until("!!document.querySelector('#files .wui-explorer-item[data-name=\"Opening hours.txt\"]')");
      await page.js("document.querySelector('#files .wui-explorer-item[data-name=\"Opening hours.txt\"]').click()");
      await page.until("/Monday/.test(document.querySelector('#files').textContent)");
      await page.js("(() => { const input = document.querySelector('#files input[type=file]'); const holder = new DataTransfer(); holder.items.add(new File(['hello'], 'note.txt', { type: 'text/plain' })); input.files = holder.files; input.dispatchEvent(new Event('change')); })()");
      await page.until("!!document.querySelector('#files .wui-explorer-item[data-name=\"note.txt\"]')");
    }),
    check('the data tables answer without a server and can be copied as code', async (page) => {
      for (const view of ['data', 'data-json', 'data-server', 'data-partial', 'data-cells']) {
        await page.js(`location.hash = '${view}'`);
        await page.until(`!!document.querySelector('[data-view=${view}] [data-wui=grid][data-wui-ready] tbody tr td:nth-child(2)') && !document.querySelector('[data-view=${view}] [aria-busy=true]')`);
        const code = await page.js(`galleryCode(document.querySelector('[data-view=${view}] .wui-card'))`);
        assert.match(code, /data-wui="grid"/, view);
        assert.equal(/data-wui-ready|wui-data-pages|aria-sort/.test(code), false, view + ': ' + code.slice(0, 300));
      }
    }),
    check('the editable grid saves without a server, and says at the field what is wrong', async (page) => {
      await page.js("location.hash = 'data-edit'");
      await page.until("document.querySelectorAll('#edit-stock tbody tr[data-key]').length === 8 && !!document.querySelector('#edit-stock .wui-data-group')");
      const type = (value) => page.js(`(() => { const input = document.querySelector('#edit-stock .wui-data-edit input'); input.value = '${value}'; input.dispatchEvent(new Event('input', { bubbles: true })); input.focus(); })()`);
      await page.js("document.querySelector('#edit-stock tbody td[data-label=Price]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))");
      await page.until("!!document.querySelector('#edit-stock .wui-data-edit input')");
      await type('0');
      await page.key('Enter');
      await page.until("/between 1 and/.test(document.querySelector('#edit-stock .wui-data-error')?.textContent)");
      await type('333');
      await page.key('Enter');
      await page.until("!document.querySelector('#edit-stock .wui-data-edit') && [...document.querySelectorAll('#edit-stock tbody td[data-label=Price]')].some((td) => td.textContent === '333.00')");
    }),
    check('media, documents and codes answer without a server', async (page) => {
      await page.js("location.hash = 'media'");
      await page.until("document.querySelector('[data-view=media] video').duration === 18 && document.querySelector('[data-view=media] audio').duration > 1", 10000);
      await page.until("document.querySelector('[data-view=media] video').textTracks[0].cues?.length === 3 && !!document.querySelector('[data-view=media] .wui-media-marks > i') && !document.querySelector('.wui-media-note:not([hidden])')");
      await page.js("location.hash = 'documents'");
      await page.until("!!document.querySelector('[data-view=documents] .wui-md-body h3') && /Opening the shop/.test(document.querySelector('[data-view=documents]').textContent)");
      assert.equal(await page.js("document.querySelectorAll('[data-view=documents] a[download][href^=\"data:application/pdf\"]').length"), 2);
      await page.js("location.hash = 'codes'");
      await page.until("document.querySelectorAll('[data-view=codes] .wui-symbol-plate').length >= 6");
      await page.js("(() => { const field = document.querySelector('#code'); field.scrollIntoView({ block: 'center' }); field.value = '5701234567899'; field.dispatchEvent(new Event('change', { bubbles: true })); })()");
      await page.until("/149 kr/.test(document.querySelector('[data-wui-live=product]').textContent)");
    }),
    ...['themes', 'dashboard', 'home', 'order', 'components', 'menus', ...OWN].flatMap((view) => [[1360, 900], [720, 900], [360, 740]].map(([width, height]) => check(`${view} fits ${width} px in every theme`, async (page) => {
      await page.js(`location.hash = '${view}'`);
      await sleep(300);
      const wide = await page.js(`[...document.querySelectorAll('.demo-tile')].map((t) => t.dataset.wuiTheme).filter((name) => { ${theme} = name; return document.documentElement.scrollWidth > innerWidth; })`);
      const what = wide.length ? await page.js(`(() => { ${theme} = '${wide[0]}'; return [...document.querySelectorAll('[data-view=${view}] *, .wui-top *, .wui-side *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 4).map((e) => e.className || e.tagName).join(' | '); })()`) : '';
      assert.deepEqual(wide, [], what);
      await page.js(`${theme} = '${{ themes: 'linocut', dashboard: 'pebble', home: 'kiln', order: 'marginalia', components: 'switchyard', menus: 'planroom' }[view] ?? 'plainsong'}'`);
      await sleep(300);
      if (folder) await page.shot(`${folder}/${view}-${width}.png`, { full: view === 'themes' });
    }, { width, height, touch: width < 400 })))
  ];
  // A few at a time: the file is large, and fifty copies loading at once say more about the machine than about the demo.
  // The first one clicks through every look, and a tab behind others may not be drawn: it goes alone.
  await run(...list.shift());
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let next = list.shift(); next; next = list.shift()) await run(...next);
  }));
} finally {
  await browser.close();
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exitCode = failed ? 1 : 0;
