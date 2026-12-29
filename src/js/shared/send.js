/**
 * Asking for a change, and showing honestly how it goes. data-wui-send="/address" on a control or a button:
 *   pending  the control shows what was asked for, greyed, with a spinner; every element of the same name shows it too
 *   done     the answer's value is shown (the server may have made something else of it)
 *   failed   back to what is really so, with a message; or data-wui-failed="keep": it stays, marked, with "Try again"
 * While it is pending an old value that comes in late cannot turn it back: only an answer ends the wait.
 * One change of a name is on its way at a time: a newer one is sent when the one before it has been answered, so answers
 * cannot cross and a refusal goes back to what the server really has. Of those still waiting, only the newest is sent.
 * A refusal of one that was replaced after it was sent is still told (wui:failed with replaced), but puts nothing back.
 *
 *   data-wui-wait="live"       the address only takes the order; it is done when the live value arrives (a real device)
 *   data-wui-timeout="10"      seconds before it counts as failed
 *   data-wui-ask="open"        what a plain button asks for (true, numbers and words)
 *   data-wui-done="Saved"      say so when it is done; {value} is the new value. Without it a done change is quiet
 *   data-wui-send="link:/ws"   over a WebSocket (see link.js); "name:…" for a way of your own, wui.way('name', async …)
 *
 * From code: await wui.send('lamp', true, { to: '/home' }). Events: wui:pending, wui:done, wui:failed.
 */
import { h } from './dom.js';
import { link } from './link.js';
import { guard, on, read, set, show, truth } from './live.js';
import { notify } from './notify.js';
import { t } from './text.js';

const ways = new Map();
const going = new Map(); // name -> the newest question: { value, before, latest, asked, elements, replace, answered }
const clearing = new Map(); // name -> what stops the mark from being taken away

/** A way of your own: carry(changes, { signal, address }) gives { value?, values?, message? } or throws. */
export const way = (name, carry) => void ways.set(name, carry);

way('link', (changes, { signal, address }) => {
  const line = link(address);
  line.listen(set);
  return line.ask(changes, { signal });
});
way('http', async (changes, { signal, address }) => {
  const http = globalThis.WebLogic?.http;
  if (http) {
    const { data, response } = await http.request(address, { method: 'POST', json: changes, signal, headers: { Accept: 'application/json' } });
    if (response?.redirected) throw new Error(t('notDone')); // a sign-in page after a redirect is not a yes
    return data;
  }
  const answer = await fetch(address, { method: 'POST', body: JSON.stringify(changes), signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json' } });
  const data = await answer.json().catch(() => null);
  if (!answer.ok || answer.redirected) throw Object.assign(new Error(data?.detail || data?.title || ''), { status: answer.status });
  return data;
});

const same = (a, b) => String(a) === String(b);
/** What wears the state: the drawn control around the real one. */
const wearer = (element) => element.closest('.wui-tile, .wui-dial, .wui-fader, .wui-slide-choice, .wui-pick, .wui-counter, .wui-check, .wui-date') || element;

function mark(name, state, elements) {
  clearing.get(name)?.();
  clearing.delete(name);
  const all = new Set([...document.querySelectorAll('[data-wui-live]')].filter((one) => one.dataset.wuiLive === name));
  for (const element of elements) all.add(element);
  for (const one of all) {
    const worn = wearer(one);
    if (state) worn.dataset.wuiState = state;
    else delete worn.dataset.wuiState;
    if (state === 'pending') one.setAttribute('aria-busy', 'true');
    else one.removeAttribute('aria-busy');
  }
}

// A TypeError is what fetch throws when there was no answer: the browser's own words ("Failed to fetch") are not for people.
const why = (error) => error?.problem?.detail || error?.problem?.title || (error instanceof TypeError ? t('noAnswer') : error?.message) || t('notDone');

/** Fields that are written in: they get no toast, so that they are saved is read out here. */
const FIELDS = 'textarea, input:not([type]), input:is([type="text"], [type="number"], [type="email"], [type="tel"], [type="url"], [type="search"], [type="password"], [type="date"], [type="time"], [type="datetime-local"], [type="month"], [type="week"])';
/** A polite live region that is there before there is anything to say; in the dialog of the field, as the rest of the page is inert then. */
function teller(element) {
  const home = element.closest('dialog') || document.body;
  return [...home.children].find((one) => one.dataset.wuiSaid !== undefined) || home.appendChild(h('p', { class: 'wui-sr', role: 'status', 'data-wui-said': true }));
}

export const state = (name) => (going.has(name) ? 'pending' : 'idle');

/**
 * Sends a change and resolves with the value that is true afterwards. Asking again for the same name replaces the
 * question before; only the last one counts. With each: true every question is sent at once (presses, not values).
 */
export async function send(name, value, { to, wait = 'answer', timeout = 10, element = null, before = truth(name), each = false, refused = null } = {}) {
  const earlier = going.get(name);
  // Every control that asked wears the state and shows the outcome, also the ones asked before this one.
  const elements = new Set(earlier?.elements);
  if (element) elements.add(element);
  let replace;
  const replaced = new Promise((_, reject) => { replace = () => reject(new DOMException('Replaced', 'AbortError')); });
  replaced.catch(() => {});
  const own = { value, before: earlier ? earlier.before : before, latest: earlier?.latest, asked: earlier ? [...earlier.asked, earlier.value] : [], elements, replace };
  const mine = () => going.get(name) === own;
  earlier?.replace(); // whoever asked is told; what was sent is still answered
  going.set(name, own);
  mark(name, 'pending', elements);
  const tell = (type, detail) => (element || document).dispatchEvent(new CustomEvent(type, { bubbles: true, detail: { name, value, ...detail } }));
  tell('wui:pending');

  let confirm;
  const confirmed = new Promise((resolve) => { confirm = resolve; });
  // Late news of the old value, or of one asked for before this one, is not an answer. Anything else is what is really so now.
  guard(name, (incoming) => {
    if (!same(incoming, value) && (same(incoming, own.before) || own.asked.some((one) => same(incoming, one)))) {
      own.latest = incoming;
      return false;
    }
    own.before = incoming; // what to go back to, should this be refused
    own.latest = undefined;
    if (wait === 'live') confirm(incoming);
    return true;
  });
  const stop = new AbortController();
  const ended = new Promise((_, reject) => stop.signal.addEventListener('abort', () => reject(stop.signal.reason), { once: true }));
  ended.catch(() => {});
  let timer = 0;
  const request = (async () => {
    if (!each && earlier) {
      await earlier.answered;
      if (!mine()) return null; // replaced before its turn came: never sent
    }
    timer = setTimeout(() => stop.abort(new DOMException(t('noAnswer'), 'TimeoutError')), timeout * 1000);
    const [, kind = 'http', address = to] = /^(?!https?:|wss?:)([a-z]+):(.*)$/.exec(to) || [];
    if (!ways.has(kind)) throw new Error(`wui: there is no way called '${kind}'.`);
    const answer = (await Promise.race([ways.get(kind)({ [name]: value }, { signal: stop.signal, address }), ended])) || {};
    if (answer.ok === false) throw Object.assign(new Error(answer.message || ''), { answer });
    return answer;
  })();
  // The next one in line starts from what this one brought about.
  own.answered = request.then((answer) => {
    const newer = going.get(name);
    // An order for a real device that was only taken (wait: 'live') changes nothing yet.
    if (!answer || mine() || !newer || wait === 'live') return;
    newer.before = answer.value !== undefined ? answer.value : answer.values?.[name] !== undefined ? answer.values[name] : value;
    newer.latest = undefined;
  }, (error) => {
    if (mine()) return; // told below, where it is also put back
    const message = why(error);
    tell('wui:failed', { message, keep: false, replaced: true });
    refused?.(message);
  }).finally(() => !mine() && clearTimeout(timer));
  try {
    const answer = await Promise.race([request, replaced]);
    const now = answer.value !== undefined ? answer.value : answer.values?.[name] !== undefined ? answer.values[name] : wait === 'live' ? await Promise.race([confirmed, ended, replaced]) : value;
    if (!mine()) await replaced;
    guard(name, null);
    going.delete(name);
    set({ ...(answer.values || {}), [name]: now });
    for (const one of elements) put(one, name, now);
    finish('done');
    tell('wui:done', { value: now, message: answer.message });
    return { value: now, message: answer.message };
  } catch (error) {
    if (!mine()) throw error; // a newer question took over
    guard(name, null);
    going.delete(name);
    const message = why(error);
    const keep = element?.dataset.wuiFailed === 'keep';
    const back = own.latest !== undefined ? own.latest : own.before;
    if (!keep) {
      set(name, back);
      for (const one of elements) put(one, name, back);
    }
    finish('failed', keep);
    tell('wui:failed', { message, keep });
    throw Object.assign(error instanceof Error ? error : new Error(message), { reason: message });
  } finally {
    if (mine() || !going.has(name)) clearTimeout(timer);
  }

  function finish(how, stays = false) {
    mark(name, how, elements);
    if (stays) return void clearing.set(name, on(name, (now) => !same(now, value) && mark(name, null, elements))); // until something newer is shown
    const timer = setTimeout(() => mark(name, null, elements), how === 'done' ? 1200 : 4000);
    clearing.set(name, () => clearTimeout(timer));
  }
}

/** What somebody pressed or changed, as the value it asks for. */
function wanted(element) {
  if (element.localName !== 'button') return read(element);
  if (element.hasAttribute('aria-pressed')) return element.getAttribute('aria-pressed') !== 'true';
  const text = element.dataset.wuiAsk ?? 'true';
  return text === 'true' ? true : text === 'false' ? false : text !== '' && Number.isFinite(Number(text)) ? Number(text) : text;
}
const group = (element) => (element.type === 'radio' ? [...(element.form || document).querySelectorAll('input[type="radio"]')].filter((one) => one.name === element.name) : [element]);
/** What the page said when it came from the server. A plain button says nothing: there is nothing to go back to. */
function rendered(element) {
  if (element.type === 'checkbox') return element.defaultChecked;
  if (element.type === 'radio') return group(element).find((one) => one.defaultChecked)?.value ?? '';
  if (element.localName === 'select') {
    const all = [...element.options];
    const own = all.filter((option) => option.defaultSelected).map((option) => option.value);
    return element.multiple ? own.join(',') : own.at(-1) ?? all[0]?.value;
  }
  if (element.localName === 'button') return element.hasAttribute('aria-pressed') ? element.getAttribute('aria-pressed') === 'true' : undefined;
  return ['range', 'number'].includes(element.type) && element.defaultValue !== '' ? Number(element.defaultValue) : element.defaultValue;
}
/** The control that asked shows the outcome, also when it does not follow a live value. */
function put(element, name, value) {
  if (!element || value === undefined || (element.localName === 'button' && !element.hasAttribute('aria-pressed'))) return;
  for (const one of group(element)) if (one.dataset.wuiLive !== name) show(one, value);
}

async function ask(element, again) {
  const { wuiSend: to, wuiWait: wait, wuiTimeout, wuiDone } = element.dataset;
  const name = element.dataset.wuiName || element.dataset.wuiLive || element.name || element.id;
  if (!name) return console.warn('wui: data-wui-send needs a name.', element);
  const known = truth(name);
  const before = known === undefined ? rendered(element) : known;
  const value = again ? again.value : wanted(element);
  const label = () => element.getAttribute('aria-label') || element.labels?.[0]?.querySelector('span:not([aria-hidden])')?.textContent.trim() || element.labels?.[0]?.textContent.trim() || element.textContent.trim() || name;
  if (again || element.hasAttribute('aria-pressed')) {
    if (element.localName !== 'button' || element.hasAttribute('aria-pressed')) set(name, value, { local: true });
    put(element, name, value);
  }
  const said = element.matches(FIELDS) ? teller(element) : null;
  if (said) said.textContent = '';
  try {
    // No "Try again" for a replaced one: it would put the old value over the newer press.
    const refused = (message) => notify(`${label()}: ${message}`, { tone: 'danger' });
    const { value: now, message } = await send(name, value, { to, wait, timeout: Number(wuiTimeout) || undefined, element, before, refused });
    if (message || wuiDone) notify(message || wuiDone.replace('{value}', String(now)), { tone: 'success' });
    else if (said) said.textContent = `${label()}: ${t('valueSaved')}`;
  } catch (error) {
    if (error?.name === 'AbortError') return;
    notify(`${label()}: ${error.reason || t('notDone')}`, { tone: 'danger', action: { text: t('again'), run: () => ask(element, { value }) } });
  }
}

export function start() {
  document.addEventListener('change', ({ target }) => target.dataset?.wuiSend !== undefined && target.localName !== 'button' && ask(target));
  document.addEventListener('click', (event) => {
    const button = event.target.closest?.('button[data-wui-send]');
    if (!button || event.defaultPrevented) return;
    event.preventDefault();
    if (button.getAttribute('aria-busy') !== 'true') ask(button);
  });
  // Something that is on its way cannot be switched again until it has arrived; sliders and texts can, the last one counts.
  document.addEventListener('click', (event) => {
    if (event.target.matches?.('input[type="checkbox"][data-wui-send][aria-busy="true"]')) event.preventDefault();
  }, true);
}
