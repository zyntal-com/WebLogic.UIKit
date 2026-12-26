/** data-wui="bars" on a slider with few steps (up to ten): rising bars to press or pull across, such as fan speed. data-words="Off,Low,Medium,High" names them. */
import { h, keepDrawn, locked, watchState } from '../shared/dom.js';
import { t } from '../shared/text.js';
import { hold, nameOf, wrap } from '../shared/wrap.js';

export function start(element) {
  const made = wrap(element, 'input[type="range"]', 'wui-bars');
  if (!made) return;
  const { box, control: input } = made;
  const [min, max, step] = [Number(input.min || 0), Number(input.max || 100), Number(input.step) || 1];
  const count = Math.min(10, Math.round((max - min) / step));
  const words = (input.dataset.words || '').split(',').map((one) => one.trim());
  const bars = h('div', { class: 'wui-bars-row', 'aria-hidden': 'true' }, Array.from({ length: count }, (_, i) => {
    const bar = h('i');
    bar.style.setProperty('--tall', String((i + 1) / count));
    return bar;
  }));
  const text = h('span', { class: 'wui-bars-text', 'aria-hidden': 'true' }, h('span', {}, nameOf(input)), h('strong', {}));
  box.append(text, bars);
  const at = () => Math.round((input.value - min) / step);
  const draw = () => {
    [...bars.children].forEach((bar, i) => bar.toggleAttribute('data-on', i < at()));
    const word = words[at()] || (at() === 0 && min === 0 ? t('sOff') : `${input.value}${input.dataset.unit || ''}`);
    text.lastChild.textContent = word;
    input.setAttribute('aria-valuetext', word);
    box.toggleAttribute('data-off', locked(input));
  };
  const put = (index) => {
    const old = input.value;
    input.value = String(min + Math.min(count, Math.max(0, index)) * step);
    if (input.value !== old) input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const place = (event) => {
    const row = bars.getBoundingClientRect();
    const share = (event.clientX - row.x) / row.width;
    return Math.ceil((getComputedStyle(bars).direction === 'rtl' ? 1 - share : share) * count);
  };
  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  let before = null;
  on(bars, 'pointerdown', (event) => {
    if (event.button !== 0 || locked(input)) return;
    event.preventDefault();
    input.focus({ preventScroll: true });
    before = input.value;
    bars.setPointerCapture(event.pointerId);
    hold(box, true);
    // The lowest bar again switches it off.
    const to = place(event);
    put(to === 1 && at() === 1 ? 0 : to);
  });
  on(bars, 'pointermove', (event) => before !== null && event.buttons && Math.abs(event.movementX) > 0 && put(place(event)));
  on(bars, 'lostpointercapture', () => {
    if (before !== null && input.value !== before) input.dispatchEvent(new Event('change', { bubbles: true }));
    before = null;
    hold(box, false);
  });
  on(input, 'input', draw);
  watchState(input, draw, stop.signal);
  keepDrawn(element, input, draw, stop.signal);
  return () => {
    stop.abort();
    bars.remove();
    text.remove();
    made.unwrap();
  };
}
