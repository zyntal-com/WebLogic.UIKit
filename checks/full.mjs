// npm run check:full : the full-screen pages, in the gallery and in the one-file demo. They answer their forms, the error pages
// are what WebLogic shows for a real error, and every page fits every width (and short screens) at all five sizes, light and dark.
// ONLY=flows or ONLY=sizes runs one half. SHARE=1/4 ... 4/4 splits the sizes. THEME=waymark another look. A folder gets pictures.
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './browser.mjs';
import { startSite } from './site.mjs';

const gallery = fileURLToPath(new URL('../gallery/themes/gallery', import.meta.url));
const PAGES = ['screens',
  ...readdirSync(gallery + '/templates').filter((f) => /^screen-.*\.html$/.test(f)).map((f) => 'screen/' + f.slice(7, -5)),
  ...readdirSync(gallery + '/errors').map((f) => f.slice(0, -5)).map((n) => 'screen/' + (/^\d+$/.test(n) ? 'error-' + n : n === 'error' ? 'error-other' : n))];
const view = (path) => path.replace('/', '-');
const demo = new URL('../demo/index.html', import.meta.url).href;
const theme = process.env.THEME || 'uplink';
const folder = process.argv[2];
if (folder) mkdirSync(folder, { recursive: true });
let failed = 0;
let done = 0;
const fail = (what, why) => { failed++; console.log(`FAIL  ${what}\n      ${why}`); };

/** Runs in the page: words on two lines, sideways scrolling, and controls that cannot be reached. */
function wrong() {
  const found = [];
  const page = document.documentElement;
  if (page.scrollWidth > page.clientWidth + 1) found.push(`${page.scrollWidth - page.clientWidth} px too wide`);
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!node.data.trim() || parent.closest('script, style, svg, option, code, .wui-sr, .wui-top') || !parent.checkVisibility({ visibilityProperty: true })) continue;
    for (const match of node.data.matchAll(/[^\s\-‐–—/]+/g)) {
      if (match[0].length < 2 || match[0].length >= 24 || match[0].includes('@')) continue;
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0.5);
      if (rects.some((r) => Math.abs(r.top - rects[0].top) > r.height / 2)) found.push(`"${match[0]}" is cut in two`);
    }
  }
  // Every control of the page can be scrolled to and is not under another one.
  for (const control of document.querySelectorAll('main a[href], main button, main input:not([type=hidden]), .wui-full a[href], .wui-full button, .wui-full input:not([type=hidden])')) {
    if (!control.checkVisibility() || control.closest('dialog, .wui-sr, [inert], .wui-slider, .screens-list') || control.matches('.wui-sr, [hidden]')) continue;
    control.scrollIntoView({ block: 'center' });
    const box = control.getClientRects()[0] ?? control.getBoundingClientRect(); // a link on two lines has no middle of its own
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    if (box.width && hit !== control && !control.contains(hit) && !control.closest('label')?.contains(hit) && !hit?.closest('.code-bar')) found.push(`${control.localName} "${control.textContent.trim() || control.name}" is under ${hit?.localName}.${hit?.className}`);
  }
  scrollTo(0, 0);
  return [...new Set(found)];
}

const [site, browser] = await Promise.all([startSite(), launch()]);
const only = process.env.ONLY;

async function flow(name, run) {
  const page = await browser.page({ width: 1280, height: 800 });
  try {
    await run(page);
    // A refused form is answered with 422, and the error pages with their status; the browser notes both.
    const complaints = page.complaints.filter((text) => !/status of (404|405|422)/.test(text));
    assert.deepEqual(complaints, []);
    done++;
  } catch (error) {
    fail(name, String(error.message).split('\n').slice(0, 6).join('\n      '));
  } finally {
    await page.close();
  }
}
const submit = (page, fill, scope = 'document') => page.js(`(() => { const f = ${scope}.querySelector('form'); const e = f.elements; ${fill}; f.requestSubmit(); })()`);
const at = (page, path) => page.until(`location.pathname === '/${path}' && document.readyState === 'complete' && !!window.wui`);
const signedIn = "e.email.value = 'a@example.com'; e.password.value = 'long enough'";

async function flows() {
  for (const path of PAGES) await flow(`no complaints on /${path}`, async (page) => {
    await page.open(`${site.url}/${path}`);
    assert.equal(await page.js("performance.getEntriesByType('navigation')[0].responseStatus"), 200);
    await page.until("!document.querySelector('[data-wui]:not([data-wui-ready]):not([data-wui=none])')");
  });
  for (const [path, fill, to] of [
    ['sign-in', signedIn, 'welcome'], ['sign-in-mirror', signedIn, 'welcome'], ['sign-in-card', signedIn, 'welcome'], ['sign-in-aurora', signedIn, 'welcome'], ['sign-in-minimal', signedIn, 'welcome'],
    ['sign-in', "e.email.value = 'locked@example.com'; e.password.value = 'long enough'", 'locked'], ['sign-in', "e.email.value = 'waiting@example.com'; e.password.value = 'long enough'", 'approval'],
    ['sign-in', "e.email.value = 'twostep@example.com'; e.password.value = 'long enough'", 'two-step'], ['two-step', "e.code.value = '123456'", 'welcome'],
    ['register', "e.namedItem('name').value = 'A'; e.email.value = 'a@example.com'; e.password.value = 'a long sentence'; e.terms.checked = true", 'check-email'],
    ['forgot', "e.email.value = 'a@example.com'", 'check-email'], ['new-password', "e.password.value = 'a long sentence'; e.repeat.value = 'a long sentence'", 'sign-in'],
    ['lock', "e.password.value = 'long enough'", 'welcome'], ['lock', '', 'signed-out']
  ]) await flow(`${path} leads to ${to}`, async (page) => {
    await page.open(`${site.url}/screen/${path}`);
    if (fill) await submit(page, fill);
    else await page.click('form[action="/screen/sign-out"] button');
    await at(page, 'screen/' + to);
  });
  for (const [path, fill, says] of [['sign-in', "e.email.value = 'a@example.com'; e.password.value = 'wrong'", 'not right'], ['new-password', "e.password.value = 'a long sentence'; e.repeat.value = 'another sentence'", 'not the same'], ['two-step', "e.code.value = '000000'", 'not right']]) {
    await flow(`${path} says what is wrong`, async (page) => {
      await page.open(`${site.url}/screen/${path}`);
      await submit(page, fill);
      await page.until(`document.querySelector('.wui-alert.wui-danger')?.textContent.includes('${says}')`);
    });
  }
  const post = async (page, address, values) => {
    await page.open(`${site.url}/screen/${address}`);
    await submit(page, values);
  };
  await flow('signing in comes back to the page asked for, on this site only', async (page) => {
    await post(page, 'sign-in?returnUrl=%2Ficons', signedIn);
    await at(page, 'icons');
    for (const bad of ['https://example.org/', '//example.org/', '/\\example.org', 'javascript:alert(1)']) {
      await post(page, 'sign-in?returnUrl=' + encodeURIComponent(bad), signedIn);
      await at(page, 'screen/welcome');
    }
    // A forged field is checked again on the way in.
    await post(page, 'sign-in', signedIn + "; e.returnUrl.value = '//example.org/'");
    await at(page, 'screen/welcome');
  });
  await flow('the return address survives a wrong password and the two-step code', async (page) => {
    await post(page, 'sign-in?returnUrl=%2Ficons', "e.email.value = 'twostep@example.com'; e.password.value = 'wrong'");
    await page.until("!!document.querySelector('.wui-alert.wui-danger') && !!window.wui");
    assert.equal(await page.js('document.forms[0].returnUrl.value'), '/icons');
    await page.until("document.activeElement.name === 'password'");
    assert.match(await page.js('document.activeElement.getAttribute("aria-describedby")'), /wui-full-error/);
    await submit(page, "e.password.value = 'long enough'");
    await at(page, 'screen/two-step');
    await submit(page, "e.code.value = '123456'");
    await at(page, 'icons');
  });
  await flow('a form is sent once, however often the button is pressed', async (page) => {
    await page.open(`${site.url}/screen/sign-in-minimal`);
    const sent = await page.js(`(() => { const f = document.querySelector('form'); const e = f.elements; ${signedIn}; const seen = [];
      addEventListener('submit', (x) => { seen.push(x.defaultPrevented); }); f.requestSubmit(); f.requestSubmit(); return seen; })()`);
    assert.deepEqual(sent, [false, true]);
    await at(page, 'screen/welcome');
  });
  await flow('the answers do not tell whether there is an account', async (page) => {
    await post(page, 'sign-in', "e.email.value = 'waiting@example.com'; e.password.value = 'wrong'");
    await page.until("document.querySelector('.wui-alert.wui-danger')?.textContent.includes('e-mail or the password')");
    await page.open(`${site.url}/screen/check-email`);
    await submit(page, '');
    await page.until("document.querySelector('.wui-alert.wui-success')?.textContent.startsWith('If there is an account')");
  });
  await flow('a saved password is said so', async (page) => {
    await post(page, 'new-password', "e.password.value = 'a long sentence'; e.repeat.value = 'a long sentence'");
    await page.until("document.querySelector('.wui-alert.wui-success')?.textContent.includes('saved')");
  });
  await flow('password managers find the name and the password', async (page) => {
    for (const [path, want] of [['sign-in', 'username current-password'], ['register', 'name username new-password'], ['new-password', 'username new-password new-password'],
      ['lock', 'username current-password'], ['sign-in-password', 'username current-password'], ['two-step', 'one-time-code']]) {
      await page.open(`${site.url}/screen/${path}`);
      assert.equal(await page.js("[...document.querySelectorAll('.wui-full [autocomplete]')].map((e) => e.autocomplete).join(' ')"), want, path);
    }
  });
  await flow('the two steps keep the address', async (page) => {
    await page.open(`${site.url}/screen/sign-in-stepped`);
    await submit(page, "e.email.value = 'a@example.com'");
    await page.until("!!document.querySelector('[name=password]') && !!window.wui");
    assert.equal(await page.js("document.querySelector('[data-screen-email]').textContent"), 'a@example.com');
    await submit(page, "e.password.value = 'long enough'");
    await at(page, 'screen/welcome');
  });
  await flow('a post without the token is refused', async () => {
    const answer = await fetch(`${site.url}/screen/sign-in`, { method: 'POST', body: new URLSearchParams({ email: 'a@example.com', password: 'long enough' }), redirect: 'manual' });
    assert.equal(answer.status, 403);
  });
  await flow('a real 404 and 405 are the pages of errors/', async () => {
    for (const [path, status, heading] of [['nothing-here', 404, 'drifted off'], ['screen/keep', 405, 'cannot be done']]) {
      const answer = await fetch(`${site.url}/${path}`, { headers: { Accept: 'text/html' } });
      assert.equal(answer.status, status);
      assert.match(await answer.text(), new RegExp(`wui-full[\\s\\S]*${heading}`));
    }
  });
  await flow('the inactivity warning: stay, or be signed out', async (page) => {
    await page.open(`${site.url}/screen/idle`);
    await page.click('[data-idle-try]');
    await page.until("document.querySelector('[data-idle-dialog]').open");
    await page.click('[data-idle-stay]');
    await page.until("!document.querySelector('[data-idle-dialog]').open");
    await page.click('[data-idle-try]');
    await page.key('Escape');
    await page.until("!document.querySelector('[data-idle-dialog]').open");
    await page.click('[data-idle-try]');
    await page.click('[data-idle-go]');
    await at(page, 'screen/signed-out-idle');
  });
  await flow('the countdown ends and the button wakes', async (page) => {
    await page.open(`${site.url}/screen/error-429`);
    await page.until("document.querySelector('[data-when-ready]').getAttribute('aria-disabled') === 'true'");
    await page.js("document.querySelector('[data-wui=countdown]').dataset.wuiValue = '1'");
    await page.until("!document.querySelector('[data-when-ready]').hasAttribute('aria-disabled')");
  });
  await flow('the offline page notices the connection', async (page) => {
    await page.open(`${site.url}/screen/offline`);
    await page.js("dispatchEvent(new Event('online'))");
    await page.until("!document.querySelector('[data-online]').hidden && document.querySelector('[data-offline]').hidden");
    await page.js("dispatchEvent(new Event('offline'))");
    await page.until("document.querySelector('[data-online]').hidden");
  });
  await flow('the code of a page can be copied, without the gallery\'s words', async (page) => {
    await page.open(`${site.url}/screen/sign-in`);
    const code = await page.js("galleryCode(document.querySelector('.wui-full'))");
    assert.match(code, /data-wui="slider"/);
    assert.equal(/data-own|data-demo|data-wui-ready|wui-slider-stage|__RequestVerification/.test(code), false, code.slice(0, 600));
  });
  await flow('the index links to every page', async (page) => {
    await page.open(`${site.url}/screens`);
    const links = await page.js("[...document.querySelectorAll('.screens-list a')].map((a) => a.pathname.slice(1))");
    const hidden = ['screen/sign-in-password']; // the second half of the two steps
    assert.deepEqual(PAGES.filter((p) => p !== 'screens' && !links.includes(p) && !hidden.includes(p)), []);
  });
  await flow('the demo plays the forms', async (page) => {
    const shown = (name) => page.until(`location.hash === '#${name}' && document.querySelector('[data-view="${name}"]').checkVisibility()`);
    const view = (name) => `document.querySelector('[data-view="${name}"]')`;
    await page.open(`${demo}#screen-sign-in`);
    await submit(page, signedIn, view('screen-sign-in'));
    await shown('screen-welcome');
    await page.open(`${demo}#screen-sign-in-stepped`);
    await shown('screen-sign-in-stepped');
    await submit(page, "e.email.value = 'b@example.com'", view('screen-sign-in-stepped'));
    await shown('screen-sign-in-password');
    await page.open(`${demo}#screen-idle`);
    await shown('screen-idle');
    await page.click('[data-view="screen-idle"] [data-idle-try]');
    await page.click('[data-view="screen-idle"] [data-idle-go]');
    await shown('screen-signed-out-idle');
    const framed = "document.querySelector('.wui-top').checkVisibility()";
    assert.equal(await page.js(framed), false, 'a full-screen page has no top bar');
    await page.open(`${demo}#screens`);
    await shown('screens');
    await page.until(framed);
  });
}

async function sizes() {
  const [share, of] = (process.env.SHARE || '1/1').split('/').map(Number);
  const wide = [[1440, 900], [1280, 800], [1024, 768], [768, 1024], [414, 800], [360, 740]];
  const short = [[1280, 480], [740, 360], [360, 560]];
  const jobs = PAGES.flatMap((path, p) => ['xs', 's', 'm', 'l', 'xl'].map((size, s) => ({ path, size, scheme: (p + s) % 2 ? 'dark' : 'light' }))).filter((_, i) => i % of === share - 1);
  const queue = [...jobs.map((job) => ({ ...job })), ...jobs.filter((j) => j.size === 'm' || j.size === 'xl').map((job) => ({ ...job, demo: true }))];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const { path, size, scheme } = job;
      const name = `${job.demo ? 'demo#' + view(path) : '/' + path} ${size} ${scheme}`;
      const page = await browser.page({ width: 1440, height: 900 });
      try {
        await page.open(job.demo ? `${demo}#${view(path)}` : `${site.url}/${path}?theme=${theme}&scheme=${scheme}&size=${size}`);
        await page.js(`(() => { const d = document.documentElement.dataset; d.wuiTheme = '${theme}'; d.wuiScheme = '${scheme}'; d.wuiSize = '${size}'; })()`);
        for (const [width, height] of [...wide, ...short]) {
          await page.call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
          await page.js('new Promise((done) => requestAnimationFrame(() => setTimeout(done, 80)))');
          const found = await page.js(`(${wrong})()`);
          done++;
          if (found.length) fail(`${name} at ${width}x${height}`, found.slice(0, 5).join('\n      '));
          if (folder && !job.demo && (size === 'm' && [1280, 360].includes(width) || found.length)) await page.shot(`${folder}/${view(path)}-${size}-${width}x${height}.png`);
        }
      } catch (error) {
        fail(name, String(error.message).split('\n')[0]);
      } finally {
        await page.close();
      }
    }
  }));
}

try {
  if (only !== 'sizes') await flows();
  if (only !== 'flows') await sizes();
  console.log(failed ? `${failed} failed, ${done} passed` : `all ${done} passed`);
} finally {
  await sleep(100);
  await browser.close();
  await site.stop();
}
process.exitCode = failed ? 1 : 0;
