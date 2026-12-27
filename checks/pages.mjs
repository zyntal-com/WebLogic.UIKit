// npm run check:pages : the dashboards and the example pages, in the gallery and in the one-file demo.
// SHARE=1/4 ... SHARE=4/4 are parts to run side by side. ONLY="journal" runs what has that in its name.
import assert from 'node:assert/strict';
import { launch, sleep } from './browser.mjs';
import { startSite } from './site.mjs';

const THEMES = ['plainsong', 'ledger', 'linocut', 'marginalia', 'pebble', 'kiln', 'switchyard', 'broadside', 'glasshouse', 'telex', 'planroom', 'velvet', 'waymark', 'enamel', 'foldwork', 'uplink'];
const checks = [];
const check = (name, path, run, options) => checks.push({ name, path, run, options });
const shown = (selector) => `[...document.querySelectorAll('${selector}')].filter((e) => e.checkVisibility()).length`;

// ── Dashboards ──
const DASHBOARDS = ['dashboards', 'dashboard', 'dashboard/wall', 'dashboard/my-day', 'dashboard/home', 'dashboard/sales', 'dashboard/network', 'dashboard/support', 'dashboard/finance', 'dashboard/warehouse', 'dashboard/project'];
for (const path of DASHBOARDS) check(`no console or CSP complaints on /${path}`, path, async () => { await sleep(2500); });

check('the index has a drawing and a working link for each of the ten dashboards', 'dashboards', async (page) => {
  const found = await page.js("Promise.all([...document.querySelectorAll('.dash-preview')].map(async (card) => [Boolean(card.querySelector('svg.dash-thumb')), (await fetch(card.querySelector('a').href)).status]))");
  assert.equal(found.length, 10);
  assert.deepEqual(found.filter(([drawn, status]) => !drawn || status !== 200), []);
});

for (const path of DASHBOARDS.slice(1)) check(`rows of /${path} are level and have no holes`, path, async (page) => {
  await page.until("[...document.querySelectorAll('[data-wui=widget]')].every((one) => one.classList.contains('wui-widget'))");
  await sleep(400);
  const wrong = await page.js(`[...document.querySelectorAll('.dash-board')].flatMap((board) => {
    const edge = board.getBoundingClientRect();
    const rows = new Map();
    for (const widget of board.children) { if (widget.hidden) continue; const box = widget.getBoundingClientRect(); const top = Math.round(box.top); (rows.get(top) || rows.set(top, []).get(top)).push(box); }
    return [...rows.values()].filter((row) => Math.abs(Math.max(...row.map((b) => b.right)) - edge.right) > 2 || Math.max(...row.map((b) => b.height)) - Math.min(...row.map((b) => b.height)) > 2).map((row) => board.closest('section[data-title]').id + ' ' + row.map((b) => Math.round(b.width) + 'x' + Math.round(b.height)).join(' '));
  })`);
  assert.deepEqual(wrong, []);
}, { width: 1600 });

for (const path of DASHBOARDS) check(`/${path} fits 360 px in every theme`, path, async (page) => {
  await sleep(1000);
  const wide = [];
  for (const theme of THEMES) {
    await page.js(`document.documentElement.dataset.wuiTheme = '${theme}'`);
    await sleep(300);
    const found = await page.js("[document.documentElement.scrollWidth - innerWidth, [...document.querySelectorAll('main .wui-card-body')].filter((one) => one.scrollWidth > one.clientWidth + 2).map((one) => one.parentElement.id)]");
    if (found[0] > 0 || found[1].length) wide.push(`${theme} ${found}`);
  }
  assert.deepEqual(wide, []);
}, { width: 360, height: 800, touch: true });

check('every block of a dashboard can be copied as code, without what is only the gallery\'s', 'dashboard', async (page) => {
  await page.until("!!document.querySelector('#shop-sales.wui-card')");
  const [loose, code] = await page.js("[[...document.querySelectorAll('main [data-wui=widget]')].filter((one) => !one.matches('.wui-card') || !one.id).length, galleryCode(document.querySelector('#shop-sales'))]");
  assert.equal(loose, 0);
  assert.match(code, /data-wui="chart"/);
  assert.equal(/data-dash|wui-chart-plot|data-wui-ready/.test(code), false, code.slice(0, 300));
});

check('the period switch changes the sales chart and its total', 'dashboard', async (page) => {
  await page.until("!!document.querySelector('#shop-chart .wui-chart-plot')");
  await page.js("document.querySelector('[name=dash-period][value=year]').click()");
  await page.until("/Jan/.test(document.querySelector('#shop-chart svg').textContent) && !document.querySelector('[data-dash-total]').textContent.startsWith('76,400')");
  await page.js("document.querySelector('[name=dash-period][value=today]').click()");
  await page.until("/8:00/.test(document.querySelector('#shop-chart svg').textContent) && document.querySelector('[data-dash-total]').textContent === '76,400 kr.'");
});

check('a ticked task is counted', 'dashboard', async (page) => {
  await page.until("!!document.querySelector('#shop-tasks.wui-card')");
  await page.js("document.querySelector('#shop-todo input:not(:checked)').click()");
  assert.deepEqual(await page.js("[document.querySelector('[data-dash-done]').textContent, document.querySelector('[data-dash-progress]').value]"), ['3', 3]);
});

check('a widget can be hidden, saved, and brought back', 'dashboard', async (page) => {
  const button = (word) => `[...document.querySelectorAll('.wui-arrange-bar button')].find((one) => one.textContent.trim() === '${word}').click()`;
  await page.until("!!document.querySelector('#shop-goals.wui-card') && !!document.querySelector('.wui-arrange-bar button')");
  await page.js(button('Edit layout'));
  await page.js("document.querySelector('#shop-goals [data-tool=close]').click()");
  await page.js(button('Save'));
  await page.until("!document.querySelector('.wui-arrange[data-editing]')");
  await page.open(await page.js('location.href'));
  await page.until("document.querySelector('#shop-goals').hidden");
  await page.js(button('Edit layout'));
  await page.js("document.querySelector('.wui-arrange-shelf button').click()");
  await page.js(button('Save'));
  await page.until("!document.querySelector('#shop-goals').hidden");
  await page.js('localStorage.clear()');
});

check('numbers play while the page is seen, and rest when it is not', 'dashboard', async (page) => {
  const now = "document.querySelector('[data-wui-live=\"shop.revenue\"][data-wui=spark]').dataset.values";
  await page.until("!!document.querySelector('.wui-spark polyline')");
  const first = await page.js(now);
  await page.until(`${now} !== ${JSON.stringify(first)}`, 9000);
  await page.js("document.querySelector('[data-dash]').hidden = true");
  await sleep(1800);
  const rest = await page.js(now);
  await sleep(3500);
  assert.equal(await page.js(now), rest);
});

check('a card pulled to another lane with the keyboard is counted there', 'dashboard/support', async (page) => {
  await page.until("!!document.querySelector('[data-list=desk-new][data-wui-ready]')");
  await page.js("document.querySelector('[data-list=desk-new] > [data-id]').focus()");
  for (const key of [' ', 'ArrowRight', ' ']) await page.key(key, key === ' ' ? { code: 'Space' } : {});
  await page.until("document.querySelector('[data-dash-count=desk-new]').textContent === '1' && document.querySelector('[data-dash-count=desk-working]').textContent === '4'");
});

check('a scene sets the lamps of the house', 'dashboard/home', async (page) => {
  await page.until("!!document.querySelector('#home-living [data-wui=tile] input') && !!window.wui");
  await page.js("document.querySelector('[name=home-scene][value=away]').click()");
  await page.until("!document.querySelector('[data-wui-live=\"home.living.lamp\"]').checked && document.querySelector('[data-wui-live=\"home.living.dim\"]').value === '0'");
});

// ── Reading pages ──
const READING = ['articles', 'article', 'faq', 'help', 'changelog'];

for (const path of READING) check(`no console or CSP complaints on /${path}`, path, async () => {});

for (const path of READING) for (const width of [1360, 360]) check(`/${path} fits ${width} px in every theme, light and dark, both directions`, path, async (page) => {
  const wide = await page.js(`(() => { const root = document.documentElement, wide = [];
    for (const dir of ['ltr', 'rtl']) for (const scheme of ['light', 'dark']) for (const theme of ${JSON.stringify(THEMES)}) {
      root.dir = dir; root.dataset.wuiScheme = scheme; root.dataset.wuiTheme = theme;
      if (root.scrollWidth > innerWidth) wide.push([theme, scheme, dir].join(' '));
    }
    return wide; })()`);
  assert.deepEqual(wide, []);
}, { width });

check('journal: categories, pages and search choose the stories', 'articles', async (page) => {
  await page.until("!!document.querySelector('[data-wui=filter][data-wui-ready]')");
  assert.equal(await page.js(shown('[data-story]')), 7);
  await page.click('.wui-sift-pager li:nth-child(2) label');
  assert.equal(await page.js(shown('[data-story]')), 3);
  await page.click('label:has(.wui-sift-2)');
  assert.deepEqual([await page.js(shown('[data-story]')), await page.js(shown('.wui-sift-pager'))], [2, 0]);
  await page.click('label:has(.wui-sift-any)');
  await page.js("(() => { const i = document.querySelector('[data-wui=filter]'); i.value = 'varnish'; i.dispatchEvent(new Event('input')); })()");
  assert.equal(await page.js("!!document.querySelector('.wui-top-story').checkVisibility()"), false);
  assert.equal(await page.js(shown('[data-story]')), 2);
});

check('journal: pages and categories work without the script', 'articles', async (page) => {
  assert.equal(await page.js(shown('[data-story]')), 7);
  await page.click('label:has(.wui-sift-4)');
  assert.equal(await page.js(shown('[data-story]')), 2);
}, { script: false });

check('article: the contents follow and a picture can be compared', 'article', async (page) => {
  await page.until("!!document.querySelector('.wui-toc [data-wui=spy][data-wui-ready]') && !!document.querySelector('.wui-compare[data-wui-ready]')");
  await page.js("document.querySelector('#post-joints').scrollIntoView()");
  await page.until("document.querySelector('.wui-toc [aria-current]')?.hash === '#post-joints'");
  await page.click('[data-wui-name="post-c1"]');
  await page.until("document.querySelector('[data-wui-name=\"post-c1\"]').getAttribute('aria-pressed') === 'true' && wui.state('post-c1') === 'idle'");
});

check('questions: search, a category and "did this help"', 'faq', async (page) => {
  await page.until("!!document.querySelector('[data-wui=filter][data-wui-ready]')");
  assert.equal(await page.js(shown('.wui-filter-count')), 0);
  await page.js("(() => { const i = document.querySelector('[data-wui=filter]'); i.value = 'stairs'; i.dispatchEvent(new Event('input')); })()");
  assert.deepEqual([await page.js(shown('#faq-list details')), await page.js(shown('.wui-faq'))], [1, 1]);
  await page.js("(() => { const i = document.querySelector('[data-wui=filter]'); i.value = ''; i.dispatchEvent(new Event('input')); })()");
  await page.click('label:has(.wui-sift-4)');
  assert.equal(await page.js(shown('.wui-faq')), 1);
  assert.equal(await page.js(shown('.wui-helpful-no')), 0);
  await page.click('.wui-helpful label:has([value=no])');
  assert.equal(await page.js(shown('.wui-helpful-no')), 1);
  await page.until("wui.state('faq-helpful') === 'idle' && !document.querySelector('.wui-toast.wui-danger')");
});

check('help centre: the search narrows subjects, questions and guides', 'help', async (page) => {
  await page.until("!!document.querySelector('[data-wui=filter][data-wui-ready]')");
  await page.js("(() => { const i = document.querySelector('[data-wui=filter]'); i.value = 'varnish'; i.dispatchEvent(new Event('input')); })()");
  assert.deepEqual([await page.js(shown('[data-find]')), await page.js(shown('.wui-topics'))], [1, 0]);
});

check('releases: a kind of change hides the others', 'changelog', async (page) => {
  await page.click('label:has(.wui-sift-1)');
  assert.deepEqual([await page.js(shown('.wui-releases > li')), await page.js(shown('.wui-changes > li:not([data-sift="1"])'))], [3, 0]);
});

// ── People pages ──
const PEOPLE = ['profile', 'team', 'sign-in', 'register', 'forgot', 'messages', 'contact', 'notifications'];
for (const path of PEOPLE) {
  check(`no console or CSP complaints on /${path}, and its pictures load`, path, async (page) => {
    await page.js("document.querySelectorAll('.wui-main img').forEach((i) => { i.loading = 'eager'; })");
    await page.until("[...document.querySelectorAll('.wui-main img')].every((i) => i.complete && i.naturalWidth > 0)");
    assert.deepEqual(await page.js("(() => { const ids = [...document.querySelectorAll('.wui-main [id]')].map((e) => e.id); return ids.filter((id, i) => ids.indexOf(id) !== i); })()"), []);
  });
  check(`/${path} fits 360 px in every theme, both ways`, path, async (page) => {
    const wide = await page.js(`['ltr', 'rtl'].flatMap((dir) => ${JSON.stringify(THEMES)}.filter((name) => { document.documentElement.dir = dir; document.documentElement.dataset.wuiTheme = name; return document.documentElement.scrollWidth > innerWidth; }).map((name) => dir + ' ' + name))`);
    assert.deepEqual(wide, []);
  }, { width: 360, height: 740, touch: true });
}

check('profile: a tab shows its section only', 'profile', async (page) => {
  await page.until("!!document.querySelector('[data-wui=tabs][data-wui-ready]')");
  await page.click('a[href="#prof-orders"]');
  assert.deepEqual(await page.js("['about','activity','orders','photos','followers'].filter((n) => !document.getElementById('prof-' + n).hidden)"), ['orders']);
});

check('messages: rows keep their height, choosing shows the talk, search narrows the list', 'messages', async (page) => {
  await page.until("!!document.querySelector('#msg-list[data-wui-ready]') && !!document.querySelector('[data-wui=filter][data-wui-ready]')");
  assert.ok(await page.js("[...document.querySelectorAll('.wui-mail')].every((row) => row.scrollHeight <= row.clientHeight + 1)"), 'a row is squeezed');
  await page.click('a[href="#msg-3"]');
  assert.deepEqual(await page.js("[...document.querySelectorAll('.wui-thread')].filter((t) => !t.hidden).map((t) => t.id)"), ['msg-3']);
  await page.js("document.querySelector('[data-wui=filter]').focus()");
  for (const letter of 'oak') await page.key(letter);
  assert.equal(await page.js("[...document.querySelectorAll('.wui-mail')].filter((r) => !r.hidden).length"), 1);
}, { width: 360, height: 740 });

check('notifications: the choice of what to show works without the script', 'notifications', async (page) => {
  const seen = () => page.js("[...document.querySelectorAll('.wui-notice')].filter((n) => n.checkVisibility()).length");
  const all = await seen();
  await page.click('[data-show=unread]');
  assert.equal(await seen(), await page.js("document.querySelectorAll('.wui-notice[data-unread]').length"));
  await page.click('[data-show=stock]');
  assert.equal(await seen(), 2);
  assert.equal(await page.js("[...document.querySelectorAll('.wui-notice-day')].filter((d) => d.checkVisibility()).length"), 2);
  await page.click('[data-show=all]');
  assert.equal(await seen(), all);
}, { script: false });

check('without the script every section and talk is on the page', 'messages', async (page) => {
  assert.equal(await page.js("[...document.querySelectorAll('.wui-thread')].filter((t) => t.checkVisibility()).length"), 5);
}, { script: false });

check('a form of the pages posts with its token and comes back', 'contact', async (page) => {
  await page.js("(() => { const set = (id, v) => { document.getElementById(id).value = v; }; set('con-name', 'A. Customer'); set('con-mail', 'customer@example.com'); set('con-text', 'Hello'); window.before = true; })()");
  await page.click('form[action="/contact"] [type=submit]');
  await page.until("location.pathname === '/contact' && !window.before && !!document.querySelector('form[action=\"/contact\"]')");
});

// ── Shop pages ──
const SHOP = ['shop', 'shop/pricing', 'shop/products', 'shop/product', 'shop/checkout', 'shop/order', 'shop/invoice', 'shop/search', 'shop/404', 'shop/500', 'shop/offline', 'shop/maintenance'];
const wide = `(() => { const r = []; for (const dir of ['ltr', 'rtl']) for (const t of ${JSON.stringify(THEMES)}) { document.documentElement.dir = dir; document.documentElement.dataset.wuiTheme = t; if (document.documentElement.scrollWidth > innerWidth) r.push(t + ' ' + dir + ' ' + document.documentElement.scrollWidth); } return r; })()`;
const pictures = `(async () => { const all = [...document.querySelectorAll('main img')]; await Promise.all(all.map((i) => i.decode().catch(() => {}))); return all.filter((i) => i.checkVisibility() && (!i.naturalWidth || !i.hasAttribute('alt'))).map((i) => i.src.slice(-40)); })()`;
for (const path of SHOP) check(`/${path}: fits 360 px in all themes both ways, pictures load, console empty`, path, async (page) => {
  assert.deepEqual(await page.js(wide), []);
  assert.deepEqual(await page.js(pictures), []);
  assert.equal(await page.js("document.querySelectorAll('main h1').length"), 1);
}, { width: 360, height: 760, touch: true });

check('pricing: the switch changes every price', 'shop/pricing', async (page) => {
  const prices = "[...document.querySelectorAll('.wui-plan-price strong')].filter((e) => e.checkVisibility()).map((e) => e.textContent).join()";
  assert.equal(await page.js(prices), '0,39,249');
  await page.click('input[value=year] + span');
  await page.until(`${prices} === '0,390,2,490'`);
});

check('products: kind, offer and words together', 'shop/products', async (page) => {
  const count = shown('.wui-facet-item');
  assert.equal(await page.js(count), 8);
  await page.click('input[value=lighting]');
  await page.until(`${count} === 2`);
  await page.click('input[value=sale]');
  await page.until(`${count} === 1`);
  await page.click('[type=reset]');
  await page.until(`${count} === 8`);
  await page.js("(() => { const i = document.querySelector('input[type=search]'); i.value = 'oak'; i.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await page.until(`${count} > 0 && ${count} < 8`);
});

check('product: a thumbnail chooses the picture', 'shop/product', async (page) => {
  await page.click('.wui-thumbs label:nth-child(3)');
  await page.until("[...document.querySelectorAll('.wui-pview-stage > *')].map((e) => +e.checkVisibility()).join('') === '0010'");
});

const stepped = async (page) => {
  const open = "[...document.querySelectorAll('.wui-checkout-step')].filter((e) => e.checkVisibility()).map((e) => e.id).join()";
  assert.equal(await page.js(open), 'shop-step-basket');
  await page.click('#shop-step-basket a[href="#shop-step-delivery"]');
  await page.until(`${open} === 'shop-step-delivery'`);
  await page.click('.wui-checkout-nav a[href="#shop-step-check"]');
  await page.until(`${open} === 'shop-step-check'`);
};
check('checkout: step by step', 'shop/checkout', stepped);
check('checkout: the same without script', 'shop/checkout', stepped, { script: false });

check('search: the kinds narrow the list', 'shop/search', async (page) => {
  await page.click('input[value=help]');
  await page.until(`${shown('.wui-result')} === 2`);
});

check('invoice: paper has the invoice and nothing else', 'shop/invoice', async (page) => {
  await page.call('Emulation.setEmulatedMedia', { media: 'print' });
  assert.equal(await page.js(shown('.wui-side, .wui-top, .wui-no-print')), 0);
  assert.equal(await page.js(shown('.wui-invoice')), 1);
});

// ── The forms of the example pages: each posts with its token, and is taken ──
for (const path of [...READING, ...PEOPLE, ...SHOP]) check(`every posted form of /${path} is taken`, path, async (page) => {
  const refused = await page.js(`(async () => {
    const bad = [];
    for (const form of document.querySelectorAll('main form')) {
      if (form.method !== 'post') continue;
      const answer = await fetch(form.action, { method: 'POST', body: new URLSearchParams(new FormData(form)) });
      if (!answer.ok) bad.push(form.getAttribute('action') + ' ' + answer.status);
    }
    return bad;
  })()`);
  assert.deepEqual(refused, []);
});

// ── The one-file demo ──
const demo = new URL('../demo/index.html', import.meta.url).href;
const VIEWS = ['dashboard', ...['dashboards', 'dash-shop', 'dash-wall', 'dash-day', 'dash-home', 'dash-sales', 'dash-network', 'dash-support', 'dash-finance', 'dash-warehouse', 'dash-project'], ...READING, ...PEOPLE, ...SHOP.map((path) => path.replace('/', '-'))];

check('the one-file demo shows every dashboard and example page, with pictures, and no id or radio group used twice', '', async (page) => {
  await page.open(demo);
  assert.deepEqual(await page.js("(() => { const seen = new Set(), twice = []; for (const one of document.querySelectorAll('[id]')) { if (seen.has(one.id)) twice.push(one.id); seen.add(one.id); } return twice; })()"), []);
  assert.deepEqual(await page.js("(() => { const where = new Map(); for (const one of document.querySelectorAll('#main input[type=radio][name]')) if (!one.form) (where.get(one.name) || where.set(one.name, new Set()).get(one.name)).add(one.closest('#main > [data-view]').dataset.view); return [...where].filter(([, views]) => views.size > 1).map(([name, views]) => `${name}: ${[...views]}`); })()"), []);
  for (const view of VIEWS) {
    await page.js(`location.hash = '${view}'`);
    await page.until(`document.querySelector('#main > [data-view="${view}"]').getBoundingClientRect().height > 400`);
    await page.js(`document.querySelectorAll('#main > [data-view="${view}"] img[loading]').forEach((i) => { i.loading = 'eager'; })`);
    await page.until(`[...document.querySelectorAll('#main > [data-view="${view}"] img')].every((i) => !i.checkVisibility() || i.complete && i.naturalWidth > 0)`).catch(() => { throw new Error(`a picture of ${view} does not load`); });
  }
  assert.equal(await page.js("document.querySelectorAll('[data-view=dashboards] .dash-preview a[href^=\\\"#dash-\\\"]').length"), 10);
  assert.deepEqual(await page.js("[...document.querySelectorAll('#main a[href^=\\\"/\\\"]')].filter((a) => a.closest('[data-view=dashboards], [data-view^=dash-], [data-view^=shop], [data-view=profile], [data-view=articles], [data-view=help]')).map((a) => a.getAttribute('href'))"), []);
});

check('the one-file demo: links between pages, steps, choosing and sending work', '', async (page) => {
  await page.open(`${demo}#shop`);
  const view = (name) => `#main > [data-view="${name}"]`;
  await page.until(`${shown(`${view('shop')} .wui-shop-hero`.replaceAll("'", "\\'"))} === 1`);
  await page.click(`${view('shop')} .wui-shop-hero a[href="#shop-products"]`);
  await page.until("location.hash === '#shop-products' && document.querySelectorAll('[data-view=shop-products] .wui-product').length === 8 && !document.querySelector('[data-view=shop-products]').hidden");
  await page.js("location.hash = 'shop-checkout'");
  await sleep(200);
  await page.click(`${view('shop-checkout')} a[href="#shop-step-delivery"]`);
  await page.until("document.querySelector('#shop-step-delivery').checkVisibility()");
  await page.js("location.hash = 'articles'");
  await page.until("!document.querySelector('[data-view=articles]').hidden && !!document.querySelector('[data-view=articles] [data-wui=filter][data-wui-ready]')");
  await page.click(`${view('articles')} label:has(.wui-sift-2)`);
  assert.equal(await page.js("[...document.querySelectorAll('[data-view=articles] [data-story]')].filter((e) => e.checkVisibility()).length"), 2);
  await page.js("location.hash = 'contact'; ");
  await page.until("!document.querySelector('[data-view=contact]').hidden");
  await page.js("(() => { for (const [id, v] of [['con-name', 'A. Customer'], ['con-mail', 'customer@example.com'], ['con-text', 'Hello']]) document.getElementById(id).value = v; document.querySelector('[data-view=contact] form[action=\\'/contact\\']').requestSubmit(); })()");
  await page.until("/no server/.test(document.querySelector('body > .wui-toasts')?.textContent)");
  await page.js("location.hash = 'dash-support'");
  await page.until("!!document.querySelector('[data-list=desk-new][data-wui-ready]') && !document.querySelector('[data-view=dash-support]').hidden");
  assert.equal(await page.js("document.querySelector('.demo-pages a[aria-current]').hash"), '#dashboards');
});

const [site, browser] = await Promise.all([startSite(), launch()]);
let failed = 0;
async function run({ name, path, run: body, options = {} }) {
  const page = await browser.page(options);
  try {
    await page.open(`${site.url}/${path}`);
    await body(page);
    assert.deepEqual(page.complaints, [], 'the console stays empty');
    console.log(`ok    ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n      ${String(error.message).split('\n').slice(0, 30).join('\n      ')}`);
  } finally {
    await page.close();
  }
}
try {
  const [share, of] = (process.env.SHARE || '1/1').split('/').map(Number);
  const list = checks.filter((one, i) => (process.env.ONLY ? one.name.includes(process.env.ONLY) : i % of === share - 1));
  const count = list.length;
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let next = list.shift(); next; next = list.shift()) await run(next);
  }));
  console.log(failed ? `${failed} of ${count} failed` : `all ${count} passed`);
} finally {
  await browser.close();
  await site.stop();
}
process.exitCode = failed ? 1 : 0;
