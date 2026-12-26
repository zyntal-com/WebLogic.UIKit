/**
 * data-wui="limits" around two sliders (low, high): a dial with two handles and the span between them, such as "heat below,
 * cool above". data-gap="2" keeps them apart, data-now on the first marks what is measured.
 */
import { keepDrawn, h, watchState, locked } from '../shared/dom.js';
import { language } from '../shared/text.js';
import { arc, hold, nameOf, point, svg } from '../shared/wrap.js';

export function start(box) {
  const [low, high] = box.querySelectorAll('input[type="range"]');
  if (!high) return;
  box.classList.add('wui-dial', 'wui-limits');
  const [min, max] = [Number(low.min || 0), Number(low.max || 100)];
  const gap = Number(box.dataset.gap || low.step || 1);
  const share = (value) => (value - min) / (max - min || 1);
  const track = arc(270, 42, 'wui-dial-track');
  const span = arc(270, 42, 'wui-dial-fill');
  const now = svg('circle', { r: 2, class: 'wui-dial-now' });
  const knobs = [low, high].map((_, i) => svg('circle', { r: 6.5, class: `wui-dial-knob ${i ? 'high' : 'low'}` }));
  const ring = svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }, track, span, now, ...knobs);
  const words = [low, high].map((input) => h('div', { class: 'wui-limit' }, h('small', {}, nameOf(input)), h('strong', {})));
  const middle = h('div', { class: 'wui-dial-middle', 'aria-hidden': 'true' }, words);
  box.append(ring, middle);
  const place = (knob, value, radius = 42) => {
    const [x, y] = point(share(value) * 270 - 135, radius);
    knob.setAttribute('cx', x);
    knob.setAttribute('cy', y);
  };
  const say = (input) => Number(input.value).toLocaleString(language(), { minimumFractionDigits: (input.step.split('.')[1] || '').length }) + (box.dataset.unit || input.dataset.unit || '');
  /** The one that moves pushes the other along; neither can pass. */
  function keepApart(moved) {
    if (high.value - low.value >= gap) return;
    if (moved === high) {
      low.value = String(high.value - gap);
      if (high.value - low.value < gap) high.value = String(Number(low.value) + gap);
    } else {
      high.value = String(Number(low.value) + gap);
      if (high.value - low.value < gap) low.value = String(high.value - gap);
    }
  }
  function draw() {
    const [a, b] = [share(low.value) * 100, share(high.value) * 100];
    span.setAttribute('stroke-dasharray', `0 ${a.toFixed(2)} ${(b - a).toFixed(2)} 200`);
    place(knobs[0], low.value);
    place(knobs[1], high.value);
    [low, high].forEach((input, i) => {
      words[i].lastChild.textContent = say(input);
      input.setAttribute('aria-valuetext', say(input));
    });
    const measured = low.dataset.now;
    now.toggleAttribute('hidden', !measured);
    if (measured) place(now, Number(measured), 33);
    box.toggleAttribute('data-off', locked(low));
  }
  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  for (const input of [low, high]) on(input, 'input', () => { keepApart(input); draw(); });
  let held = null;
  let before = '';
  const turn = (event) => {
    const at = ring.getBoundingClientRect();
    const angle = (Math.atan2(event.clientX - at.x - at.width / 2, -(event.clientY - at.y - at.height / 2)) * 180) / Math.PI;
    return Math.min(1, Math.max(0, (angle + 135) / 270));
  };
  const both = () => `${low.value}|${high.value}`;
  const move = (event) => {
    const next = turn(event);
    if (Math.abs(next - share(held.value)) > 0.5) return; // across the gap at the bottom
    const old = held.value;
    held.value = String(min + next * (max - min));
    if (held.value !== old) held.dispatchEvent(new Event('input', { bubbles: true }));
  };
  on(ring, 'pointerdown', (event) => {
    const at = ring.getBoundingClientRect();
    if (event.button !== 0 || locked(low) || Math.hypot(event.clientX - at.x - at.width / 2, event.clientY - at.y - at.height / 2) < at.width * 0.3) return;
    event.preventDefault();
    const where = turn(event);
    held = Math.abs(where - share(low.value)) <= Math.abs(where - share(high.value)) ? low : high;
    before = both();
    held.focus({ preventScroll: true });
    ring.setPointerCapture(event.pointerId);
    hold(box, true);
    move(event);
  });
  on(ring, 'pointermove', (event) => held && ring.hasPointerCapture(event.pointerId) && move(event));
  on(ring, 'lostpointercapture', () => {
    const [a, b] = before.split('|');
    // Both may have moved: each one tells.
    if (low.value !== a) low.dispatchEvent(new Event('change', { bubbles: true }));
    if (high.value !== b) high.dispatchEvent(new Event('change', { bubbles: true }));
    held = null;
    hold(box, false);
  });
  watchState(low, draw, stop.signal);
  const measured = new MutationObserver(draw);
  measured.observe(low, { attributes: true, attributeFilter: ['data-now'] });
  keepDrawn(low, low, draw, stop.signal);
  keepDrawn(high, high, draw, stop.signal);
  keepDrawn(box, null, draw, stop.signal);
  return () => {
    stop.abort();
    measured.disconnect();
    ring.remove();
    middle.remove();
    box.classList.remove('wui-dial', 'wui-limits');
  };
}
