/** data-wui="range" around a slider: draws the filled part of the track and shows the value in <output>. */
import { keepDrawn } from '../shared/dom.js';

export function start(holder) {
  const input = holder.matches('input') ? holder : holder.querySelector('input[type="range"]');
  if (!input) return;
  input.classList.add('wui-range');
  const output = holder.querySelector('output');
  const draw = () => {
    const [min, max] = [Number(input.min || 0), Number(input.max || 100)];
    input.style.setProperty('--wui-fill', String(max > min ? (input.value - min) / (max - min) : 0));
    if (output) output.textContent = input.value;
  };
  const stop = new AbortController();
  input.addEventListener('input', draw, { signal: stop.signal });
  keepDrawn(holder, input, draw, stop.signal);
  return () => {
    stop.abort();
    input.style.removeProperty('--wui-fill');
  };
}
