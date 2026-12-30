/** Headless Chrome over the DevTools protocol, with nothing but Node. */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((path) => path && existsSync(path));
// A desktop with a mouse, said out loud: headless Chrome takes the pointer from the machine, and a Linux
// server has none. (A page opened with touch: true is still a touch screen.)
const MOUSE = '--blink-settings=primaryPointerType=4,availablePointerTypes=4,primaryHoverType=2,availableHoverTypes=2';
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** apart: pages that are open at the same time get profiles of their own (for checks that run side by side). */
export async function launch({ apart = false } = {}) {
  if (!CHROME) throw new Error('No Chrome or Edge found; set CHROME_PATH.'); // a missing browser is a failure, not a pass
  const profile = mkdtempSync(join(tmpdir(), 'wui-'));
  const process_ = spawn(CHROME, ['--headless=new', '--mute-audio', '--hide-scrollbars', '--disable-gpu', MOUSE, '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  const portFile = join(profile, 'DevToolsActivePort');
  // A machine that starts Chrome for the first time can take well over ten seconds. Both lines must be written.
  let port, path;
  for (let i = 0; i < 1200 && !path; i++) {
    await sleep(50);
    if (existsSync(portFile)) [port, path] = readFileSync(portFile, 'utf8').split('\n');
  }
  if (!path) { process_.kill(); throw new Error('Chrome did not start within a minute.'); }
  const socket = new WebSocket(`ws://127.0.0.1:${port}${path.trim()}`);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const waiting = new Map();
  const pages = new Map();
  const free = [];
  let next = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      if (!waiting.has(message.id)) return; // answered after its time was up
      const { resolve, reject, method, timer } = waiting.get(message.id);
      waiting.delete(message.id);
      clearTimeout(timer);
      message.error ? reject(new Error(`${method}: ${message.error.message}`)) : resolve(message.result);
    } else pages.get(message.sessionId)?.(message);
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++next;
    // A call that is never answered must fail the check, not hang the run.
    const timer = setTimeout(() => { waiting.delete(id); reject(new Error(`${method}: no answer within two minutes`)); }, 120000);
    waiting.set(id, { resolve, reject, method, timer });
    socket.send(JSON.stringify({ id, method, params, sessionId }));
  });

  return {
    async page({ width = 1280, height = 900, script = true, scale = 1, touch = false } = {}) {
      // With apart, pages that are open at the same time never share a cookie, a store or a channel. A
      // closed page's profile is used again, emptied first, so its cache stays and the site is not asked for everything anew.
      const reused = apart ? free.pop() : null;
      const { browserContextId, visited } = reused ?? { ...apart && await send('Target.createBrowserContext', { disposeOnDetach: true }), visited: new Set() };
      const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const call = (method, params) => send(method, params, sessionId);
      const complaints = [];
      pages.set(sessionId, ({ method, params }) => {
        if (method === 'Page.frameNavigated' && /^https?:/.test(params.frame.url)) visited.add(new URL(params.frame.url).origin);
        if (method === 'Runtime.exceptionThrown') complaints.push(params.exceptionDetails.exception?.description || params.exceptionDetails.text);
        if (method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(params.type)) complaints.push(params.args.map((a) => a.value ?? a.description).join(' '));
        if (method === 'Log.entryAdded' && ['error', 'warning'].includes(params.entry.level)) complaints.push(`${params.entry.text} ${params.entry.url || ''}`);
      });
      for (const domain of ['Page', 'Runtime', 'Log']) await call(`${domain}.enable`);
      await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: touch });
      if (touch) await call('Emulation.setTouchEmulationEnabled', { enabled: true });
      await call('Emulation.setFocusEmulationEnabled', { enabled: true });
      if (!script) await call('Emulation.setScriptExecutionDisabled', { value: true });
      if (reused) {
        for (const origin of visited) await call('Storage.clearDataForOrigin', { origin, storageTypes: 'local_storage,indexeddb,cache_storage,service_workers' });
        await send('Storage.clearCookies', { browserContextId });
      }
      const js = async (expression) => {
        const { result, exceptionDetails } = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (exceptionDetails) throw new Error(`${expression.slice(0, 120)}: ${exceptionDetails.exception?.description || exceptionDetails.text}`);
        return result.value;
      };
      const page = {
        complaints, js, call,
        async open(url) {
          await call('Page.navigate', { url });
          // Loading is not what is checked here: the large pages take many seconds on a small machine without a graphics card.
          if (script) await page.until("location.href !== 'about:blank' && document.readyState === 'complete' && !!window.wui", 60000);
          await sleep(script ? 150 : 700);
        },
        /** Is the browser's own calendar icon drawn? It sits in the field's closed inner tree, which a page can't see. */
        async nativeIcon(selector) {
          const { root } = await call('DOM.getDocument', { depth: -1, pierce: true });
          const { nodeId } = await call('DOM.querySelector', { nodeId: root.nodeId, selector });
          const { node } = await call('DOM.describeNode', { nodeId, depth: -1, pierce: true });
          const find = (n) => (n.attributes?.includes('-webkit-calendar-picker-indicator') ? n : [...(n.shadowRoots || []), ...(n.children || [])].map(find).find(Boolean));
          const icon = find(node);
          if (!icon) throw new Error('The browser\'s icon was not found in ' + selector);
          return call('DOM.getBoxModel', { backendNodeId: icon.backendNodeId }).then(({ model }) => model.width > 0, () => false);
        },
        /** Puts HTML in place of an element, or first in <main>; from outside the page, as its Trusted Types refuse strings. */
        async html(markup, selector = null) {
          if (!selector) await js("document.querySelector('main').prepend(Object.assign(document.createElement('div'), { id: 'here' }))");
          const { root } = await call('DOM.getDocument', { depth: 0 });
          const { nodeId } = await call('DOM.querySelector', { nodeId: root.nodeId, selector: selector || '#here' });
          await call('DOM.setOuterHTML', { nodeId, outerHTML: markup });
        },
        async until(expression, ms = 6000) {
          for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) if (await js(expression).catch(() => false)) return;
          throw new Error(`Never true: ${expression}\n${complaints.join('\n')}`);
        },
        async key(key, { code = key, vk = { Enter: 13, Escape: 27, ArrowDown: 40, ArrowUp: 38, ArrowLeft: 37, ArrowRight: 39, Tab: 9, ' ': 32, PageDown: 34, F4: 115, Home: 36 }[key] ?? key.toUpperCase().charCodeAt(0), modifiers = 0 } = {}) {
          const text = key.length === 1 ? key : key === 'Enter' ? '\r' : undefined;
          await call('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, text, modifiers });
          await call('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers });
        },
        async click(selector) {
          const at = await js(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
          for (const type of ['mousePressed', 'mouseReleased']) await call('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', clickCount: 1 });
        },
        async shot(file, { full = false } = {}) {
          const size = full ? (await call('Page.getLayoutMetrics')).cssContentSize : null;
          const { data } = await call('Page.captureScreenshot', { captureBeyondViewport: full, clip: size ? { x: 0, y: 0, width: size.width, height: size.height, scale: 1 } : undefined });
          writeFileSync(file, Buffer.from(data, 'base64'));
        },
        async close() {
          await send('Target.closeTarget', { targetId }); // no leaving question is asked, unlike a navigation
          pages.delete(sessionId);
          if (apart) free.push({ browserContextId, visited });
        }
      };
      return page;
    },
    async close() {
      await send('Browser.close').catch(() => {});
      socket.close();
      await sleep(300);
      try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome still holds a file; it is in the temp folder */ }
    }
  };
}
