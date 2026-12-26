// npm run check:firefox [picture.png] : the same kit in Firefox, over WebDriver BiDi.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sleep } from './browser.mjs';
import { startSite } from './site.mjs';

const FIREFOX = [process.env.FIREFOX_PATH, 'C:/Program Files/Mozilla Firefox/firefox.exe', '/usr/bin/firefox', '/Applications/Firefox.app/Contents/MacOS/firefox'].find((path) => path && existsSync(path));
if (!FIREFOX) throw new Error('No Firefox found; set FIREFOX_PATH.');
const port = await new Promise((resolve) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => resolve(p)); }); });
const profile = mkdtempSync(join(tmpdir(), 'wui-ff-'));
const site = await startSite();
const firefox = spawn(FIREFOX, ['--headless', '--no-remote', '--profile', profile, '--remote-debugging-port', String(port), 'about:blank'], { stdio: 'ignore' });
let socket;
let failed = 0;
try {
  for (let i = 0; i < 100 && !socket; i++) {
    socket = await new Promise((resolve) => { const s = new WebSocket(`ws://127.0.0.1:${port}/session`); s.onopen = () => resolve(s); s.onerror = () => resolve(null); });
    if (!socket) await sleep(150);
  }
  assert.ok(socket, 'Firefox did not answer');
  const waiting = new Map();
  let complaints = [];
  let next = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'log.entryAdded' && ['error', 'warn'].includes(message.params.level)) complaints.push(message.params.text);
    const wait = waiting.get(message.id);
    if (wait) message.type === 'error' ? wait.reject(new Error(message.message)) : wait.resolve(message.result);
  };
  const send = (method, params) => new Promise((resolve, reject) => { waiting.set(++next, { resolve, reject }); socket.send(JSON.stringify({ id: next, method, params })); });
  await send('session.new', { capabilities: {} });
  await send('session.subscribe', { events: ['log.entryAdded'] });
  const { contexts: [{ context }] } = await send('browsingContext.getTree', {});
  await send('browsingContext.setViewport', { context, viewport: { width: 1280, height: 1000 } });
  const js = async (expression) => {
    const answer = await send('script.evaluate', { expression: `JSON.stringify(${expression})`, target: { context }, awaitPromise: true });
    if (answer.type === 'exception') throw new Error(answer.exceptionDetails.text);
    return answer.result.value === undefined ? undefined : JSON.parse(answer.result.value);
  };
  const until = async (expression) => { for (let i = 0; i < 100; i++, await sleep(40)) if (await js(expression)) return; throw new Error(`Never true: ${expression}`); };
  const keys = (...list) => send('input.performActions', { context, actions: [{ type: 'key', id: 'k', actions: list.flatMap((value) => [{ type: 'keyDown', value }, { type: 'keyUp', value }]) }] });
  const check = async (name, path, body) => {
    complaints = [];
    try {
      await send('browsingContext.navigate', { context, url: `${site.url}/${path}`, wait: 'complete' });
      await until('!!window.wui && !document.querySelector("[data-wui]:not([data-wui-ready]):not([data-wui=none])")');
      await body();
      assert.deepEqual(complaints, []);
      console.log(`ok    ${name}`);
    } catch (error) {
      failed++;
      console.log(`FAIL  ${name}\n      ${error.message}`);
    }
  };
  for (const path of ['', 'order', 'setup', 'parts', 'menus', 'charts', 'house', 'common', 'network', 'icons', 'arrange', 'examples', 'sheet', 'editor', 'viewing', 'pictures', 'albums', 'folders', 'media', 'documents', 'codes', 'data', 'data-json', 'data-server', 'data-partial', 'data-cells', 'layout', 'utilities', 'screens',
    ...readdirSync(new URL('../gallery/themes/gallery/templates', import.meta.url)).filter((f) => /^screen-.*\.html$/.test(f)).map((f) => 'screen/' + f.slice(7, -5)),
    'screen/error-404', 'screen/error-503', 'screen/suspended']) await check(`Firefox: no complaints on /${path}`, path, async () => {});
  await check('Firefox: select with search, menu, one calendar only', '', async () => {
    assert.equal(await js("document.querySelectorAll('.wui-date-button').length"), 0, 'Firefox keeps its own calendar');
    await js("void document.querySelector('#q-city ~ button').focus()");
    await keys('\uE015');
    await until("document.activeElement.getAttribute('role') === 'combobox'");
    await keys(...'ran', '\uE007');
    assert.equal(await js("document.querySelector('#q-city').value"), 'Randers');
    await js("void document.querySelector('[popovertarget=row-menu]').focus()");
    await keys('\uE015');
    await until("document.activeElement.textContent === 'Edit'");
    const [button, menu] = await js("['[popovertarget=row-menu]', '#row-menu'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.right, r.bottom, r.left, r.top]; })");
    assert.ok(Math.abs(menu[3] - button[1]) < 40 || Math.abs(menu[1] - button[3]) < 40, `the menu is next to its button: ${button} / ${menu}`);
  });
  if (process.argv[2]) {
    const { data } = await send('browsingContext.captureScreenshot', { context, origin: 'document' });
    writeFileSync(process.argv[2], Buffer.from(data, 'base64'));
  }
  await send('browser.close', {}).catch(() => {});
} finally {
  socket?.close();
  await sleep(300);
  firefox.kill();
  await site.stop();
  await sleep(300);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* temp folder */ }
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exitCode = failed ? 1 : 0;
