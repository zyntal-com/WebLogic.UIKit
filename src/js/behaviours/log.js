/**
 * data-wui="log" on a list: a console that follows the end until somebody scrolls up, with levels to filter, search, pause and copy.
 *   <ol data-wui="log" data-live="router.log" data-keep="500" aria-label="Router">
 *     <li data-level="warning"><time datetime="2026-12-26T14:02:11">14:02:11</time> <b>wan</b> Slow answer</li>
 *   </ol>
 * New lines: the live value data-live, or a "wui:log" event on the list with the same in its detail. A line is
 * { time, level, from, text }, or text such as "error: No answer"; a live value is that as JSON, one or many in an array.
 * No line is lost however many come between two frames. Levels: debug, info, warning, error, and the names and numbers other
 * systems use for them. data-rows="14" is its height in lines. Fast lines are not read out; the list is there to be read.
 */
import { copyText } from '../shared/clipboard.js';
import { h } from '../shared/dom.js';
import * as live from '../shared/live.js';
import { notify } from '../shared/notify.js';
import { filters } from '../shared/overview.js';
import { language, t } from '../shared/text.js';
import { wrap } from '../shared/wrap.js';

const LEVELS = { error: ['close', 'danger', 'logError'], warning: ['warning', 'warning', 'logWarning'], info: ['info', 'info', 'logInfo'], debug: ['more', 'neutral', 'logDebug'] };
const NAMES = new Map(Object.entries({ error: 'error err danger fatal critical crit alert emergency emerg panic 0 1 2 3', warning: 'warning warn 4', info: 'info information notice success ok 5 6', debug: 'debug trace verbose 7' }).flatMap(([level, names]) => names.split(' ').map((name) => [name, level])));
const LONGEST = 4000;

function moment(value) {
  const at = new Date(typeof value === 'number' && value < 1e11 ? value * 1000 : value ?? Date.now()); // seconds or milliseconds
  return Number.isNaN(at.getTime()) ? new Date() : at;
}
// Colour codes of terminals are not text.
// eslint-disable-next-line no-control-regex
const clean = (text) => String(text ?? '').replace(/\u001b\[[\d;]*[A-Za-z]/g, '').slice(0, LONGEST);

/** Anything that may come in, as a list of { time, level, from, text }. */
function read(value) {
  if (Array.isArray(value)) return value.flatMap(read);
  if (value && typeof value === 'object') return [{ time: moment(value.time), level: NAMES.get(String(value.level ?? '').toLowerCase()) || 'info', from: clean(value.from), text: clean(value.text) }];
  const text = String(value ?? '').trim();
  if (/^[[{]/.test(text)) {
    try { return read(JSON.parse(text)); } catch { /* a line that only looks like JSON */ }
  }
  return text.split('\n').filter(Boolean).map((line) => {
    const [, word = '', rest] = /^(\w+):\s+(.+)$/s.exec(line) || [];
    const level = NAMES.get(word.toLowerCase());
    return { time: new Date(), level: level || 'info', from: '', text: clean(level ? rest : line) };
  });
}

function written(item) {
  const time = item.querySelector('time');
  const from = item.querySelector('b');
  const rest = [...item.childNodes].filter((node) => node !== time && node !== from).map((node) => node.textContent).join('').trim().replace(/\s+/g, ' ');
  return { ...read({ time: time?.dateTime || undefined, level: item.dataset.level, from: from?.textContent, text: rest })[0], said: time && !time.dateTime ? time.textContent : null };
}

export function start(element) {
  const made = wrap(element, 'ol, ul', 'wui-log');
  if (!made) return;
  const { box, control: list } = made;
  const before = [...list.childNodes];
  const hadTab = list.getAttribute('tabindex');
  const hadRole = list.getAttribute('role');
  const keep = Math.max(1, Number(element.dataset.keep) || 500);
  const clock = new Intl.DateTimeFormat(language(), { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const stop = new AbortController();
  const lines = []; // what is kept, oldest first: { time, level, from, text, row }
  const count = { error: 0, warning: 0, info: 0, debug: 0 };
  let waiting = [];
  let late = 0; // how many came while it was paused
  let fresh = 0; // how many came below what somebody is reading
  let shown = 0;
  let follow = true;
  let paused = false;
  let frame = 0;
  let find = null;

  const levels = filters(t('logLevels'), Object.entries(LEVELS).map(([key, [icon, tone, word]]) => ({ key, icon, tone, word: t(word) })), () => sift(false));
  const search = h('input', { type: 'search', class: 'wui-input', placeholder: t('search'), 'aria-label': t('search'), autocomplete: 'off', spellcheck: 'false' });
  const hits = h('span', { class: 'wui-log-hits', 'aria-hidden': 'true' });
  const late_ = h('b', { hidden: true });
  const pause = h('button', { type: 'button', class: 'wui-button wui-line wui-neutral wui-icon-pause', 'aria-label': t('pause'), title: t('pause') }, late_);
  const copy = h('button', { type: 'button', class: 'wui-button wui-line wui-neutral wui-icon-copy', 'aria-label': t('logCopy'), title: t('logCopy') });
  const top = h('div', { class: 'wui-log-top' }, levels.node, h('div', { class: 'wui-log-search wui-icon-search' }, search, hits), h('div', { class: 'wui-log-tools' }, pause, copy));
  const down = h('button', { type: 'button', class: 'wui-button wui-small wui-log-new wui-icon-down', hidden: true });
  const none = h('p', { class: 'wui-log-none', 'aria-hidden': 'true' });
  const status = h('p', { class: 'wui-sr', role: 'status' });
  const frameBox = h('div', { class: 'wui-log-frame' });
  list.replaceChildren();
  list.setAttribute('role', 'log');
  list.setAttribute('aria-live', 'off');
  if (hadTab === null) list.tabIndex = 0;
  if (element.dataset.rows) box.style.setProperty('--rows', String(Number(element.dataset.rows) || 12));
  list.replaceWith(frameBox);
  frameBox.append(list, none, down);
  box.append(top, frameBox, status);

  const fits = (line) => levels.has(line.level) && (!find || line.from.search(find) >= 0 || line.text.search(find) >= 0);
  /** Text with every hit marked; made of nodes, never of HTML. */
  function mark(node, text) {
    if (!find) return void (node.textContent = text);
    const parts = [];
    let at = 0;
    for (const { 0: hit, index } of text.matchAll(find)) {
      parts.push(text.slice(at, index), h('mark', {}, hit));
      at = index + hit.length;
    }
    node.replaceChildren(...parts, text.slice(at));
  }
  function make(line) {
    const [icon, tone, word] = LEVELS[line.level];
    const [from, text] = [h('b', {}), h('span', { class: 'text' })];
    line.row = h('li', { class: `wui-${tone}`, 'data-level': line.level }, h('time', { datetime: line.time.toISOString() }, line.said ?? clock.format(line.time)), h('i', { class: `wui-icon-${icon}` }, t(word)), from, text);
    mark(from, line.from);
    mark(text, line.text);
    line.row.hidden = !fits(line);
    return line.row;
  }

  function say() {
    for (const key in count) levels.count(key, count[key]);
    const sifted = Boolean(find) || levels.active;
    const number = (value) => value.toLocaleString(language());
    const put = (node, text) => { if (node.textContent !== text) node.textContent = text; };
    put(hits, sifted ? `${number(shown)} ${t('found')}` : '');
    put(late_, late ? number(late) : '');
    late_.hidden = !late;
    const label = paused ? `${t('goOn')}${late ? `, ${number(late)} ${t('logWaits')}` : ''}` : t('pause');
    if (pause.title !== label) {
      pause.title = label;
      pause.setAttribute('aria-label', label);
    }
    if (down.hidden !== (follow || shown === 0)) {
      const focused = down === document.activeElement;
      down.hidden = follow || shown === 0;
      if (focused && down.hidden) list.focus({ preventScroll: true });
    }
    put(down, fresh ? `${number(fresh)} ${t('logNew')}` : t('logEnd'));
    none.hidden = shown > 0;
    put(none, shown ? '' : t(sifted ? 'nothing' : 'nothingYet'));
  }

  const toEnd = () => { list.scrollTop = list.scrollHeight; };

  /** Puts in what has come since the last frame, all at once. */
  function flush() {
    frame = 0;
    if (paused) return say();
    const more = waiting.slice(-keep);
    waiting = [];
    const over = lines.splice(0, Math.max(0, lines.length + more.length - keep));
    if (over.length) {
      // What somebody is reading stays where it is, also when lines above it go.
      const tall = follow ? 0 : list.scrollHeight;
      for (const line of over) {
        count[line.level]--;
        if (!line.row.hidden) shown--;
        line.row.remove();
      }
      if (!follow) list.scrollTop -= tall - list.scrollHeight;
    }
    for (const line of more) {
      make(line);
      count[line.level]++;
      if (line.row.hidden) continue;
      shown++;
      if (!follow) fresh++;
    }
    list.append(...more.map((line) => line.row));
    lines.push(...more);
    fresh = Math.min(fresh, shown);
    if (follow) toEnd();
    say();
  }
  const later = () => { frame ||= requestAnimationFrame(flush); }; // a page nobody sees gets no frames: the lines wait
  function add(value) {
    let found;
    try { found = read(value); } catch { return; }
    waiting.push(...found.slice(-keep));
    if (paused) late += found.length;
    if (waiting.length > keep * 2) waiting = waiting.slice(-keep);
    later();
  }

  function sift(words) {
    shown = 0;
    fresh = 0;
    for (const line of lines) {
      line.row.hidden = !fits(line);
      if (!line.row.hidden) shown++;
      if (words) {
        mark(line.row.children[2], line.from);
        mark(line.row.children[3], line.text);
      }
    }
    if (follow) toEnd();
    say();
    status.textContent = find || levels.active ? `${shown} ${t('found')}` : '';
  }

  const on = (target, type, handler, options) => target.addEventListener(type, handler, { signal: stop.signal, ...options });
  let typing = 0;
  const look = () => {
    clearTimeout(typing);
    const text = search.value.trim();
    find = text ? new RegExp(text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&'), 'gi') : null;
    sift(true);
  };
  on(search, 'input', () => {
    clearTimeout(typing);
    typing = setTimeout(look, 120);
  });
  on(search, 'keydown', (event) => {
    if (event.key === 'Enter') event.preventDefault(); // it is not a field of a form around it
    if (event.key === 'Escape' && search.value) {
      event.preventDefault();
      event.stopPropagation();
      search.value = '';
      look();
    }
  });
  on(list, 'scroll', () => {
    if (list.clientHeight === 0) return; // folded away
    const end = list.scrollHeight - list.scrollTop - list.clientHeight < 12;
    if (end === follow) return;
    follow = end;
    fresh = 0;
    say();
  }, { passive: true });
  on(down, 'click', () => {
    follow = true;
    fresh = 0;
    list.focus({ preventScroll: true });
    toEnd();
    say();
  });
  on(pause, 'click', () => {
    paused = !paused;
    late = 0;
    box.toggleAttribute('data-paused', paused);
    pause.classList.toggle('wui-icon-pause', !paused);
    pause.classList.toggle('wui-icon-play', paused);
    status.textContent = paused ? t('paused') : '';
    if (paused) say();
    else flush();
  });
  on(copy, 'click', async () => {
    const text = lines.filter((line) => !line.row.hidden).map((line) => [line.time.toISOString(), line.level.toUpperCase(), line.from, line.text].filter(Boolean).join('  ')).join('\n');
    try {
      await copyText(text);
      notify(t('copied'), { tone: 'success', duration: 2500 });
    } catch {
      notify(t('notCopied'), { tone: 'warning' });
    }
  });
  on(element, 'wui:log', ({ detail }) => add(detail));
  const sizes = new ResizeObserver(() => follow && toEnd());
  sizes.observe(list);
  const off = element.dataset.live ? live.each(element.dataset.live, add) : () => {};

  waiting = before.filter((node) => node.localName === 'li').map(written);
  flush();

  return () => {
    stop.abort();
    off();
    sizes.disconnect();
    clearTimeout(typing);
    cancelAnimationFrame(frame);
    if (frameBox.contains(list)) {
      list.replaceChildren(...before);
      frameBox.replaceWith(list);
    } else frameBox.remove();
    for (const [name, had] of [['role', hadRole], ['tabindex', hadTab]]) if (had === null) list.removeAttribute(name); else list.setAttribute(name, had);
    list.removeAttribute('aria-live');
    top.remove();
    status.remove();
    box.style.removeProperty('--rows');
    box.removeAttribute('data-paused');
    made.unwrap();
  };
}
