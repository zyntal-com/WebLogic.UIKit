/**
 * data-wui="mover" on a slider from closed (min) to open (max): open, stop and close, with a picture that moves along.
 * data-shape="shutter | blind | curtain | awning | window | door | garage | gate | screen | valve". data-now="40" is where it really is
 * while it is still on its way to the value. Stop sends "wui:stop", and data-stop="/address" to the server.
 * A blind's slats are a slider of their own: data-slats="name of the other slider".
 */
import { change, h, keepDrawn, locked, watchState } from '../shared/dom.js';
import { report } from '../shared/report.js';
import { t } from '../shared/text.js';
import { nameOf, svg, wrap } from '../shared/wrap.js';

const rect = (x, y, width, height, more = {}) => svg('rect', { x, y, width, height, ...more });
const line = (x1, y1, x2, y2) => svg('path', { d: `M${x1},${y1}L${x2},${y2}` });
const g = (name, ...children) => svg('g', { class: name }, ...children);
const range = (n, make) => Array.from({ length: n }, (_, i) => make(i));

/** Each picture is 120 × 90; what moves gets its place from the open share, 0 to 1. */
const PICTURES = {
  shutter: () => ({ parts: [rect(14, 10, 92, 72, { class: 'sky' }), line(60, 10, 60, 82), g('moves', ...range(9, (i) => rect(14, 10 + i * 8, 92, 7, { class: 'solid' })))], move: (el, open) => el.setAttribute('transform', `translate(0 ${-open * 72})`), clip: [14, 10, 92, 72] }),
  screen: () => ({ parts: [rect(10, 6, 100, 6, { class: 'solid' }), g('moves', rect(18, 12, 84, 62, { class: 'paper' }), rect(16, 72, 88, 4, { class: 'solid' }))], move: (el, open) => el.setAttribute('transform', `translate(0 ${-(open) * 64})`), clip: [10, 12, 100, 70] }),
  blind: () => ({ parts: [rect(14, 10, 92, 72, { class: 'sky' }), g('moves', ...range(9, (i) => rect(14, 10 + i * 8, 92, 5, { class: 'solid slat' }))), rect(12, 6, 96, 5, { class: 'solid' })], move: (el, open, tilt) => [...el.children].forEach((slat, i) => { slat.setAttribute('y', 11 + i * 8 * (1 - open)); slat.setAttribute('height', 1.5 + Math.abs(tilt - 0.5) * 11 * (open > 0.9 ? 0.3 : 1)); }), clip: [12, 6, 96, 76] }),
  curtain: () => ({ parts: [rect(14, 10, 92, 72, { class: 'sky' }), g('moves', ...range(2, (side) => g('half', ...range(4, (i) => rect(side ? 60 + i * 11.5 : 14 + i * 11.5, 10, 10.5, 72, { class: 'solid' }))))), rect(8, 5, 104, 4, { class: 'solid' })], move: (el, open) => [...el.children].forEach((half, side) => half.setAttribute('transform', side ? `translate(${106 * open * 0.8} 0) scale(${1 - open * 0.8} 1)` : `translate(${14 * open * 0.8} 0) scale(${1 - open * 0.8} 1)`)) }),
  awning: () => ({ parts: [rect(8, 10, 104, 7, { class: 'solid' }), rect(30, 40, 60, 42, { class: 'sky' }), g('moves', svg('path', { class: 'solid striped' }))], move: (el, open) => el.firstChild.setAttribute('d', `M12,17H108L${108 + 6 * open},${19 + 26 * open}H${12 - 6 * open}Z`) }),
  window: () => ({ parts: [rect(14, 10, 92, 72, { class: 'frame' }), rect(20, 16, 80, 60, { class: 'sky' }), g('moves', svg('path', { class: 'pane' }))], move: (el, open) => el.firstChild.setAttribute('d', `M20,16L${100 - 34 * open},${16 + 12 * open}V${76 - 12 * open}L20,76Z`) }),
  door: () => ({ parts: [rect(36, 8, 48, 76, { class: 'frame' }), rect(40, 12, 40, 72, { class: 'dark' }), g('moves', svg('path', { class: 'solid' }))], move: (el, open) => el.firstChild.setAttribute('d', `M40,12L${80 - 28 * open},${12 + 7 * open}V${84 + 5 * open}L40,84Z`) }),
  garage: () => ({ parts: [svg('path', { d: 'M8,34L60,6L112,34V84H8Z', class: 'frame' }), rect(20, 38, 80, 46, { class: 'dark' }), g('moves', ...range(5, (i) => rect(20, 38 + i * 9.2, 80, 8.2, { class: 'solid' })))], move: (el, open) => el.setAttribute('transform', `translate(0 ${-open * 46})`), clip: [20, 38, 80, 46] }),
  gate: () => ({ parts: [rect(6, 26, 8, 58, { class: 'solid' }), rect(106, 26, 8, 58, { class: 'solid' }), g('moves', ...range(9, (i) => rect(16 + i * 10, 34, 5, 46, { class: 'solid' })), rect(14, 42, 92, 4, { class: 'solid' }), rect(14, 68, 92, 4, { class: 'solid' }))], move: (el, open) => el.setAttribute('transform', `translate(${open * 90} 0)`), clip: [14, 20, 92, 66] }),
  valve: () => ({ parts: [rect(4, 38, 112, 18, { class: 'frame' }), svg('path', { d: 'M8,47H112', class: 'water' }), svg('circle', { cx: 60, cy: 47, r: 20, class: 'solid' }), g('moves', rect(57, 18, 6, 58, { class: 'handle' }))], move: (el, open) => el.setAttribute('transform', `rotate(${90 * open} 60 47)`) })
};
let last = 0;

export function start(element) {
  const made = wrap(element, 'input[type="range"]', 'wui-mover');
  if (!made) return;
  const { box, control: input } = made;
  const shape = PICTURES[input.dataset.shape] ? input.dataset.shape : 'shutter';
  const picture = PICTURES[shape]();
  const id = `wui-mover-${++last}`;
  const moves = picture.parts.find((part) => part.classList.contains('moves'));
  const parts = picture.clip ? picture.parts.map((part) => (part === moves ? svg('g', { 'clip-path': `url(#${id})` }, part) : part)) : picture.parts;
  const view = svg('svg', { viewBox: '0 0 120 90', class: `wui-mover-picture is-${shape}`, 'aria-hidden': 'true' }, ...(picture.clip ? [svg('clipPath', { id }, rect(...picture.clip))] : []), ...parts);
  const name = nameOf(input);
  const text = h('span', { class: 'wui-mover-text', role: 'status' });
  const act = (icon, words, run) => h('button', { type: 'button', class: `wui-button wui-line wui-neutral wui-square wui-icon-${icon}`, 'aria-label': `${words}: ${name}`, on: { click: run } });
  const go = (value) => change(input, String(value));
  const sideways = ['curtain', 'gate', 'door', 'window', 'valve'].includes(shape);
  const [open, stopIt, close] = [act(sideways ? 'expand' : 'up', t('openIt'), () => go(input.max || 100)), act('stop', t('stopIt'), halt), act(sideways ? 'shrink' : 'down', t('closeIt'), () => go(input.min || 0))];
  const keys = h('div', { class: 'wui-mover-keys', role: 'group', 'aria-label': name }, open, stopIt, close);
  input.classList.add('wui-range');
  box.prepend(h('div', { class: 'wui-mover-top' }, view, h('div', {}, h('strong', {}, name), text), keys));
  const slats = input.dataset.slats && (input.form || document).querySelector(`[name="${CSS.escape(input.dataset.slats)}"]`);

  const share = (value) => Math.min(1, Math.max(0, (value - (input.min || 0)) / ((input.max || 100) - (input.min || 0) || 1)));
  let shown = null;
  let frame = 0;
  function halt() {
    // It stands where it is now.
    if (input.dataset.now) go(input.dataset.now);
    else if (frame) go(Math.round(Number(input.min || 0) + shown * ((input.max || 100) - (input.min || 0))));
    input.dataset.name ||= input.name;
    if (input.dataset.stop) input.dataset.to = input.dataset.stop;
    report(input, 'stop', 'stop');
  }
  /** Without news of where it is, the picture takes its own time to get there. */
  function glide(to) {
    cancelAnimationFrame(frame);
    if (shown === null || matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) return paint(to);
    const speed = 1 / Math.max(300, Number(input.dataset.seconds || 1.2) * 1000);
    let before = performance.now();
    const step = (now) => {
      const far = Math.max(0, now - before) * speed;
      before = now;
      const next = Math.abs(to - shown) <= far ? to : shown + Math.sign(to - shown) * far;
      paint(next);
      frame = next === to ? 0 : requestAnimationFrame(step);
      if (!frame) say();
    };
    frame = requestAnimationFrame(step);
  }
  function paint(value) {
    shown = value;
    picture.move(moves, value, slats ? (slats.value - (slats.min || 0)) / ((slats.max || 100) - (slats.min || 0) || 1) : 0.5);
    view.dataset.open = value > 0 ? '' : 'no';
  }
  function say() {
    const goal = share(input.value);
    const now = input.dataset.now ? share(input.dataset.now) : shown;
    const percent = `${Math.round(now * 100)}%`;
    text.textContent = Math.abs(goal - now) > 0.015 ? `${t(goal > now ? 'opening' : 'closing')} ${percent}` : now <= 0.005 ? t('sClosed') : now >= 0.995 ? t('sOpen') : `${percent} ${t('sOpen').toLowerCase()}`;
    box.dataset.moving = Math.abs(goal - now) > 0.015 ? '' : 'no';
    input.setAttribute('aria-valuetext', text.textContent);
  }
  function draw() {
    input.style.setProperty('--wui-fill', String(share(input.value)));
    glide(input.dataset.now ? share(input.dataset.now) : share(input.value));
    say();
    const off = locked(input);
    [open, stopIt, close].forEach((one) => { one.disabled = off; });
    if (!off) {
      open.disabled = share(input.value) === 1;
      close.disabled = share(input.value) === 0;
    }
  }
  const stop = new AbortController();
  input.addEventListener('input', draw, { signal: stop.signal });
  slats?.addEventListener('input', () => paint(shown ?? 0), { signal: stop.signal });
  watchState(input, draw, stop.signal);
  const news = new MutationObserver(draw);
  news.observe(input, { attributes: true, attributeFilter: ['data-now'] });
  keepDrawn(element, input, draw, stop.signal);
  return () => {
    stop.abort();
    news.disconnect();
    cancelAnimationFrame(frame);
    box.firstChild.remove();
    made.unwrap();
  };
}
