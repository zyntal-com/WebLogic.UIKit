/** data-wui="fader" on a slider: a thick one to push, with data-icon inside; data-tall stands up; data-look="warm" for light from warm to cold. */
import { h, keepDrawn } from '../shared/dom.js';
import { hold, wrap } from '../shared/wrap.js';

export function start(element) {
  const made = wrap(element, 'input[type="range"]', 'wui-fader');
  if (!made) return;
  const { box, control: input } = made;
  const { icon, look, unit = '' } = input.dataset;
  box.classList.toggle('wui-fader-tall', 'tall' in input.dataset);
  box.classList.toggle('wui-fader-warm', look === 'warm');
  const text = h('span', { class: icon ? `wui-icon-${icon}` : null, 'aria-hidden': 'true' });
  box.append(text);
  const draw = () => {
    const [min, max] = [Number(input.min || 0), Number(input.max || 100)];
    box.style.setProperty('--wui-fill', String((input.value - min) / (max - min || 1)));
    text.textContent = look === 'warm' ? '' : `${input.value}${unit}`;
    input.setAttribute('aria-valuetext', `${input.value}${unit}`);
  };
  const stop = new AbortController();
  const on = (type, handler) => input.addEventListener(type, handler, { signal: stop.signal });
  on('input', draw);
  on('pointerdown', () => hold(box, true));
  for (const type of ['pointerup', 'pointercancel', 'blur']) on(type, () => hold(box, false));
  keepDrawn(element, input, draw, stop.signal);
  return () => {
    stop.abort();
    text.remove();
    made.unwrap();
  };
}
