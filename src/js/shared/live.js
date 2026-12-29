/**
 * Values that change from outside. An element with data-wui-live="name" follows the value of that name, whoever sends it:
 * WebLogic's realtime (events of type "wui.live"), wui.live.from(address), another tab, or wui.live.set(name, value).
 * Values are text, numbers and true/false; they are never read as HTML. Nothing here fires "change", so a value that came
 * from the server is not saved to it again.
 */
import { link } from './link.js';
import { language } from './text.js';
import { say } from './units.js';
import { hold } from './wrap.js';

const TONES = ['primary', 'second', 'success', 'warning', 'danger', 'info', 'neutral'];
const values = new Map();
const listeners = new Map();
const seen = new WeakMap();
const changed = new Set();
/** element -> value that came while somebody was using it */
const waiting = new Map();
/** name -> what the outside said last; not what somebody here only asked for */
const known = new Map();
/** name -> how often the outside has spoken */
const news = new Map();
/** elements that keep what somebody typed, in the next frame */
const spared = new Set();
const guards = new Map();
/** name -> who wants each value, also several within one frame: lines of a log, answers of a ping */
const every = new Map();
let frame = 0;

const simple = (value) => value === null || ['string', 'number', 'boolean'].includes(typeof value);
const yes = (value) => value === true || value === 1 || ['true', 'on', '1', 'yes'].includes(String(value).toLowerCase());

export const get = (name) => values.get(name);

/** set('a.b', 1), or set({ 'a.b': 1, 'a.c': 2 }). */
export function set(name, value, { local = false, spare = null } = {}) {
  if (spare) spared.add(spare);
  const several = typeof name === 'object' && name !== null;
  const entries = several ? Object.entries(name) : [[name, value]];
  const here = (several ? value?.local : local) === true;
  for (const [key, next] of entries) {
    if (!simple(next)) continue;
    if (!here) {
      if (guards.get(key)?.(next) === false) continue;
      known.set(key, next);
      news.set(key, (news.get(key) || 0) + 1);
      every.get(key)?.forEach((listener) => safely(() => listener(next)));
    }
    values.set(key, next);
    changed.add(key);
  }
  // Many values a second still draw once per frame; a page nobody sees does not draw, so it must not wait for a frame.
  if (changed.size && !frame) frame = document.hidden ? setTimeout(flush) : requestAnimationFrame(flush);
}

export const truth = (name) => known.get(name);
/** While something is asked for, check(value) decides which news of it to believe; null ends that. */
export const guard = (name, check) => void (check ? guards.set(name, check) : guards.delete(name));

/** Calls back with every new value; '*' for all names. Returns the way to stop. */
export function on(name, listener) {
  if (!listeners.has(name)) listeners.set(name, new Set());
  listeners.get(name).add(listener);
  return () => listeners.get(name).delete(listener);
}

export function each(name, listener) {
  if (!every.has(name)) every.set(name, new Set());
  every.get(name).add(listener);
  return () => every.get(name).delete(listener);
}

function flush() {
  frame = 0;
  const names = new Set(changed);
  changed.clear();
  const skip = new Set(spared);
  spared.clear();
  for (const element of document.querySelectorAll('[data-wui-live]')) if (names.has(element.dataset.wuiLive) && !skip.has(element)) safely(() => show(element, values.get(element.dataset.wuiLive)));
  for (const name of names) for (const key of [name, '*']) listeners.get(key)?.forEach((listener) => safely(() => listener(values.get(name), name)));
}
/** One value that cannot be shown must not stop the others. */
function safely(run) {
  try {
    run();
  } catch (error) {
    console.error('wui: a live value could not be shown.', error);
  }
}

const isText = (element) => element.matches('textarea, input:not([type="range"], [type="checkbox"], [type="radio"], [type="color"], [type="button"])');
const inUse = (element) => Boolean(element.closest('[data-wui-busy]')) || (isText(element) && element === document.activeElement);

export function show(element, value) {
  if (inUse(element)) {
    waiting.set(element, value);
    return;
  }
  waiting.delete(element);
  seen.set(element, Date.now());
  element.classList.remove('wui-stale');
  const before = element.dataset.wuiValue;
  element.dataset.wuiValue = String(value);
  write(element, value);
  tone(element, value);
  if ('wuiFlash' in element.dataset && before !== undefined && before !== String(value) && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    element.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 500 });
  }
}

function write(element, value) {
  const to = element.dataset.wuiLiveTo;
  if ('wuiDraws' in element.dataset) return; // it draws data-wui-value itself
  if (to === 'hidden' || to === 'disabled') element.toggleAttribute(to, yes(value));
  else if (to && (/^(data|aria)-[a-z-]+$/.test(to) || to === 'title')) element.setAttribute(to, String(value));
  else if (element.type === 'checkbox') element.checked = yes(value);
  else if (element.type === 'radio') element.checked = element.value === String(value);
  else if (element.matches('select[multiple]')) for (const option of element.options) option.selected = String(value).split(',').includes(option.value);
  else if (element.matches('meter, progress')) {
    // "unavailable" is no measurement: the last one stays, marked as old.
    if (value === null || value === '' || !Number.isFinite(Number(value))) return void element.classList.add('wui-stale');
    element.value = Number(value);
  } else if (element.matches('input, select, textarea')) element.value = value ?? '';
  else if (element.hasAttribute('aria-pressed')) element.setAttribute('aria-pressed', String(yes(value)));
  else if (element.matches('[data-wui="spark"]')) {
    const list = (element.dataset.values || '').split(',').filter(Boolean);
    element.dataset.values = [...list, Number(value)].slice(-(Number(element.dataset.keep) || Math.max(list.length, 20))).join(',');
  } else return words(element, value);
  // Whoever drew something around it draws it again.
  for (let box = element; box; box = box.parentElement?.closest('[data-wui-ready]')) box.dispatchEvent(new Event('wui:refresh'));
}

/** Text: words for values (data-wui-words="true:On false:Off"), or a number with data-decimals and data-unit,
 * or with data-format="bytes | bits | rate | byterate | duration | count | share" in the unit that fits. */
export function words(element, value) {
  const word = pairs(element.dataset.wuiWords).find(([key]) => key === String(value));
  if (word) element.textContent = word[1];
  else if (element.dataset.format && value !== null && Number.isFinite(Number(value))) element.textContent = say(Number(value), element.dataset.format);
  else if (typeof value === 'number') {
    const digits = Number(element.dataset.decimals ?? (Number.isInteger(value) ? 0 : 1));
    element.textContent = value.toLocaleString(language(), { minimumFractionDigits: digits, maximumFractionDigits: digits }) + (element.dataset.unit || '');
  } else element.textContent = value === null ? '–' : String(value) + (element.dataset.unit || '');
}

/** "true:On false:Off" or, with spaces in the words, "true:Is on; false:Is off". */
const pairs = (text) => (text || '').split(text?.includes(';') ? ';' : /\s+/).map((pair) => pair.trim().split(/:(.*)/s).slice(0, 2)).filter(([key, word]) => key && word);

/** data-wui-tones: "0:info 18:success 25:warning" for numbers (from that value up), "open:danger" for words. */
export function tone(element, value) {
  const rules = pairs(element.dataset.wuiTones);
  if (rules.length === 0) return;
  let chosen = rules.find(([key]) => key === String(value))?.[1];
  if (!chosen && Number.isFinite(Number(value))) chosen = rules.filter(([key]) => Number(key) <= Number(value)).sort(([a], [b]) => b - a)[0]?.[1];
  element.classList.remove(...TONES.map((name) => `wui-${name}`));
  if (TONES.includes(chosen)) element.classList.add(`wui-${chosen}`);
}

export function read(element) {
  if (element.type === 'checkbox') return element.checked;
  if (element.localName === 'button' && element.hasAttribute('aria-pressed')) return element.getAttribute('aria-pressed') === 'true';
  if (element.matches('select[multiple]')) return [...element.selectedOptions].map((option) => option.value).join(',');
  return ['range', 'number'].includes(element.type) && element.value !== '' ? Number(element.value) : element.value;
}

function release() {
  setTimeout(() => {
    for (const [element, value] of [...waiting]) {
      if (!element.isConnected) waiting.delete(element);
      else if (!inUse(element)) show(element, value);
    }
  });
}

/**
 * WebLogic's own instant save (data-wl-save). It puts a refused control back to the last value *it* saved, which may be
 * older than what has come from outside since, and it says nothing about the others of the same name. So: after a refusal
 * everything of that name shows what the outside said last, or else what the server last accepted.
 */
function instantSaves() {
  const sentAt = new WeakMap(); // control -> how often the outside had spoken when it was sent
  const listen = (type, run) => document.addEventListener(type, (event) => {
    const { target, detail } = event;
    const name = target.dataset?.wuiLive;
    // A plain button sends a value, it does not have one.
    if (name && (target.localName !== 'button' || target.hasAttribute('aria-pressed'))) run(name, target, detail, event);
  });
  const back = (name, target, confirmed) => set(name, known.has(name) ? known.get(name) : confirmed, { spare: isText(target) ? target : null });
  listen('wl:save', (name, target, { value, confirmed }, event) => {
    sentAt.set(target, news.get(name));
    setTimeout(() => {
      if (event.defaultPrevented) back(name, target, confirmed); // the page said no: it is never sent
      else if (target.hasAttribute('data-wl-confirm')) set(name, value, { local: true });
    });
  });
  listen('wl:save-success', (name, target, { confirmed }) => {
    if (news.get(name) === sentAt.get(target)) known.set(name, confirmed);
  });
  // Typed text is kept by WebLogic, marked as not saved; everything else goes back.
  listen('wl:save-error', (name, target, { confirmed }) => setTimeout(() => back(name, target, confirmed)));
  // "No" to data-wl-confirm ends without a word, with the control at what was last saved, not at what is so now.
  // WebLogic takes its question away when it is answered: that is when to look.
  const asking = ({ target }) => {
    const control = target.closest?.('[data-wl-save][data-wl-confirm][data-wui-live]');
    if (!control || isText(control)) return;
    const gone = new MutationObserver((changes) => {
      if (!changes.some((change) => [...change.removedNodes].some((node) => node.localName === 'dialog'))) return;
      gone.disconnect();
      const name = control.dataset.wuiLive;
      setTimeout(() => known.has(name) && control.getAttribute('aria-busy') !== 'true' && set(name, known.get(name)));
    });
    gone.observe(document.body, { childList: true });
  };
  document.addEventListener('change', asking);
  document.addEventListener('click', asking);
}

/** Starts once, from wui.js. */
export function start() {
  // What somebody does here shows at once wherever the same name is used on the page.
  for (const type of ['input', 'change']) {
    document.addEventListener(type, ({ target }) => {
      const name = target.dataset?.wuiLive;
      if (!name || (target.type === 'radio' && !target.checked)) return;
      // WebLogic asks first, or will not send it at all: nothing has changed yet (wl:save below says when it has).
      if (target.matches('[data-wl-save]') && (target.hasAttribute('data-wl-confirm') || target.validity?.valid === false)) return;
      waiting.delete(target); // theirs is newer
      seen.set(target, Date.now());
      set(name, read(target), { local: true });
    });
  }
  // A slider somebody is pulling is not pulled out of their hand.
  document.addEventListener('pointerdown', ({ target }) => {
    if (!target.matches?.('input[type="range"][data-wui-live]')) return;
    hold(target, true);
    const end = new AbortController();
    for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, () => { end.abort(); hold(target, false); }, { signal: end.signal });
  });
  for (const type of ['wui:release', 'focusout']) document.addEventListener(type, release);
  instantSaves();
  setInterval(() => {
    if (document.hidden) return; // nobody is looking; the next tick on return marks what is old
    for (const element of document.querySelectorAll('[data-wui-stale]')) {
      if (!seen.has(element)) seen.set(element, Date.now());
      element.classList.toggle('wui-stale', Date.now() - seen.get(element) > Number(element.dataset.wuiStale) * 1000);
    }
  }, 1000);
}

/**
 * Listens to a source of values; returns the way to stop. Messages are JSON: { "name": value, … }.
 * type: 'websocket' (default for ws: and wss:), 'events' (server-sent events, the default), 'poll' (asks every `every`
 * seconds), 'tab' (other tabs of this site). `map` turns another shape of message into names and values.
 */
export function from(address, { type, every = 10, map = (data) => data } = {}) {
  const url = new URL(address, document.baseURI);
  const kind = type || (/^wss?:$/.test(url.protocol) ? 'websocket' : 'events');
  const take = (text) => {
    try {
      const data = map(typeof text === 'string' ? JSON.parse(text) : text);
      if (data && typeof data === 'object') set(data);
    } catch (error) {
      console.warn('wui: a live message could not be read.', error);
    }
  };
  let stopped = false;
  let timer = 0;
  let source = null;
  if (kind === 'tab') {
    source = new BroadcastChannel(address);
    source.onmessage = ({ data }) => take(data);
  } else if (kind === 'events') {
    source = new EventSource(url); // comes back by itself
    source.onmessage = ({ data }) => take(data);
  } else if (kind === 'poll') {
    const ask = async () => {
      if (!document.hidden) await fetch(url, { headers: { Accept: 'application/json' } }).then((answer) => (answer.ok ? answer.json() : null)).then((data) => data && take(data)).catch(() => {});
      if (!stopped) timer = setTimeout(ask, Math.max(1, every) * 1000);
    };
    ask();
  } else if (kind === 'websocket') {
    const line = link(address);
    const end = line.listen(take);
    source = { close: () => { end(); line.close(); } };
  } else throw new Error(`wui: there is no kind of source called '${kind}'.`);
  return () => {
    stopped = true;
    clearTimeout(timer);
    source?.close();
  };
}
