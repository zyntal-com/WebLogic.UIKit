/**
 * data-wui="dial" on a slider: turned round. The slider stays: it has the value, the keys and the name. data-unit="°",
 * data-now="20.5" marks a measured value; data-wui="hue" is a full ring of colours, 0 to 360.
 */
import { h, keepDrawn, locked, watchState } from '../shared/dom.js';
import { language, t } from '../shared/text.js';
import { arc, fillArc, hold, nameOf, point, svg, wrap } from '../shared/wrap.js';

export function start(element) {
  const made = wrap(element, 'input[type="range"]', 'wui-dial');
  if (!made) return;
  const { box, control: input } = made;
  const hue = element.dataset.wui === 'hue';
  const sweep = hue ? 360 : 270;
  box.classList.toggle('wui-dial-hue', hue);
  const low = () => Number(input.min || 0);
  const high = () => Number(input.max || 100);
  const share = (value) => Math.min(1, Math.max(0, (value - low()) / (high() - low() || 1)));
  const degrees = (value) => (hue ? share(value) * 360 : share(value) * sweep - sweep / 2);

  const track = hue ? svg('circle', { cx: 50, cy: 50, r: 42, class: 'wui-dial-track' }) : arc(sweep, 42, 'wui-dial-track');
  const fill = arc(hue ? 1 : sweep, 42, 'wui-dial-fill');
  const now = svg('circle', { r: 2, class: 'wui-dial-now' });
  const knob = svg('circle', { r: 6.5, class: 'wui-dial-knob' });
  const ring = svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }, track, fill, now, knob);
  const number = h('strong', {});
  const button = (icon, label, by) => h('button', { type: 'button', tabindex: '-1', class: `wui-button wui-plain wui-neutral wui-square wui-small wui-icon-${icon}`, 'aria-label': `${label}: ${nameOf(input)}`, on: { click: () => move(by) } });
  const buttons = hue ? [] : [h('span', { class: 'wui-dial-steps' }, button('minus', t('less'), -1), button('plus', t('plus'), 1))];
  const middle = h('div', { class: 'wui-dial-middle' }, h('small', { 'aria-hidden': 'true' }, nameOf(input)), h('span', { 'aria-hidden': 'true' }, number), buttons);
  box.append(ring, middle);

  const tell = (type) => input.dispatchEvent(new Event(type, { bubbles: true }));
  function move(by) {
    const old = input.value;
    input.stepUp(by);
    if (input.value === old) return;
    tell('input');
    tell('change');
  }

  function draw() {
    const value = Number(input.value);
    const [x, y] = point(degrees(value), 42);
    knob.setAttribute('cx', x);
    knob.setAttribute('cy', y);
    if (hue) box.style.setProperty('--hue', String(value));
    else fillArc(fill, share(value));
    const measured = input.dataset.now;
    now.toggleAttribute('hidden', measured === undefined || measured === '');
    if (measured) {
      const [a, b] = point(degrees(Number(measured)), 33);
      now.setAttribute('cx', a);
      now.setAttribute('cy', b);
    }
    const digits = (input.step.split('.')[1] || '').length;
    number.textContent = hue ? '' : value.toLocaleString(language(), { minimumFractionDigits: digits }) + (input.dataset.unit || '');
    input.setAttribute('aria-valuetext', hue ? `${Math.round(value)}°` : number.textContent);
    box.toggleAttribute('data-off', locked(input));
    buttons[0]?.querySelectorAll('button').forEach((one) => { one.disabled = locked(input); });
  }

  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  let before = '';
  function turn(event) {
    const at = ring.getBoundingClientRect();
    const angle = (Math.atan2(event.clientX - at.x - at.width / 2, -(event.clientY - at.y - at.height / 2)) * 180) / Math.PI; // 0 at the top, -180 to 180
    let next = hue ? ((angle + 360) % 360) / 360 : Math.min(1, Math.max(0, (angle + sweep / 2) / sweep));
    // Across the gap at the bottom, a dial stops at its end; it does not jump to the other one.
    if (!hue && box.dataset.wuiBusy !== undefined && Math.abs(next - share(input.value)) > 0.5) next = Math.round(share(input.value));
    const old = input.value;
    input.value = String(low() + next * (high() - low()));
    if (input.value !== old) tell('input');
  }
  on(ring, 'pointerdown', (event) => {
    if (event.button !== 0 || locked(input)) return;
    const at = ring.getBoundingClientRect();
    if (Math.hypot(event.clientX - at.x - at.width / 2, event.clientY - at.y - at.height / 2) < at.width * 0.3) return; // the middle is not the ring
    event.preventDefault();
    input.focus({ preventScroll: true });
    before = input.value;
    ring.setPointerCapture(event.pointerId);
    turn(event);
    hold(box, true);
  });
  on(ring, 'pointermove', (event) => ring.hasPointerCapture(event.pointerId) && turn(event));
  on(ring, 'lostpointercapture', () => {
    if (input.value !== before) tell('change');
    hold(box, false);
  });
  on(input, 'input', draw);
  watchState(input, draw, stop.signal);
  const measured = new MutationObserver(draw);
  measured.observe(input, { attributes: true, attributeFilter: ['data-now', 'data-unit'] });
  keepDrawn(element, input, draw, stop.signal);
  return () => {
    stop.abort();
    measured.disconnect();
    ring.remove();
    middle.remove();
    made.unwrap();
  };
}
