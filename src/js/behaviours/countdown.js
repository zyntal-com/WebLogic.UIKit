/**
 * data-wui="countdown" on <output data-until="2026-12-26T18:00:00">, or data-seconds="90": a ring that empties and the time left.
 * data-control adds start, pause and reset (it then waits to be started). A live value is the seconds that are left. Sends "wui:ended" once.
 */
import { h } from '../shared/dom.js';
import { numberOf } from '../shared/shown.js';
import { t } from '../shared/text.js';
import { fillArc, svg } from '../shared/wrap.js';

const text = (seconds) => {
  const s = Math.max(0, Math.ceil(seconds));
  const [hours, minutes] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60)];
  return `${hours ? `${hours}:${String(minutes).padStart(2, '0')}` : minutes}:${String(s % 60).padStart(2, '0')}`;
};

export function start(element) {
  const { dataset } = element;
  const name = element.textContent.trim();
  const control = 'control' in dataset;
  const before = [...element.childNodes];
  let whole = dataset.until ? Math.max(1, (new Date(dataset.until) - new Date(dataset.from || Date.now())) / 1000) : Number(dataset.seconds || 60);
  if (!(whole > 0)) return console.warn('wui: a countdown needs data-seconds, or a date and time in data-until.', element);
  element.classList.add('wui-countdown');
  element.setAttribute('role', 'timer');
  dataset.wuiDraws = '';
  let end = dataset.until ? new Date(dataset.until).getTime() : Date.now() + whole * 1000;
  let left = control ? whole : null; // stands still at this many seconds
  let ended = false;
  let timer = 0;
  const fill = svg('circle', { cx: 50, cy: 50, r: 42, pathLength: 100, class: 'wui-dial-fill' });
  const ring = svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }, svg('circle', { cx: 50, cy: 50, r: 42, class: 'wui-dial-track' }), fill);
  const time = h('strong', {});
  const toggle = h('button', { type: 'button', class: 'wui-tool', on: { click: () => (left === null ? pause() : go(true)) } });
  const again = h('button', { type: 'button', class: 'wui-tool wui-icon-previous', 'aria-label': `${t('startOver')}: ${name}`, on: { click: () => { pause(); left = whole; ended = false; draw(); } } });
  element.replaceChildren(ring, h('span', { class: 'wui-dial-middle' }, name && h('small', {}, name), time, control && h('span', {}, toggle, again)));

  const rest = () => left ?? (end - Date.now()) / 1000;
  function draw() {
    const now = Math.max(0, rest());
    time.textContent = text(now);
    fillArc(fill, now / whole);
    element.classList.toggle('wui-danger', now <= Math.min(10, whole * 0.2) && !ended && left === null);
    toggle.className = `wui-tool wui-icon-${left === null ? 'pause' : 'play'}`;
    toggle.setAttribute('aria-label', `${t(left === null ? 'pause' : 'begin')}: ${name}`);
    if (now > 0 || ended || left !== null) return;
    ended = true;
    clearInterval(timer);
    left = 0;
    element.dispatchEvent(new CustomEvent('wui:ended', { bubbles: true, detail: { name: dataset.name || element.id } }));
  }
  function run() {
    clearInterval(timer);
    timer = setInterval(draw, 250); // the end is kept as a time of day, so a sleeping page is right when it wakes
    draw();
  }
  function go(again = false) {
    if (again && left <= 0) left = whole;
    end = Date.now() + left * 1000;
    left = null;
    ended = false;
    run();
  }
  function pause() {
    if (left !== null) return;
    left = Math.max(0, rest());
    clearInterval(timer);
    draw();
  }
  const news = new MutationObserver(() => {
    const seconds = numberOf(dataset.wuiValue);
    if (seconds === null) return;
    whole = Math.max(whole, seconds);
    left = seconds;
    go();
  });
  news.observe(element, { attributes: true, attributeFilter: ['data-wui-value'] });
  if (control) draw();
  else run();
  return () => {
    clearInterval(timer);
    news.disconnect();
    delete dataset.wuiDraws;
    element.classList.remove('wui-countdown', 'wui-danger');
    element.removeAttribute('role');
    element.replaceChildren(...before);
  };
}
