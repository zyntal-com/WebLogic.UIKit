/** data-wui="compare": two pictures and a slider that moves the line between them. */
import { keepDrawn } from '../shared/dom.js';

export function start(holder) {
  const input = holder.querySelector('input[type="range"]');
  if (!input) return;
  const draw = () => holder.style.setProperty('--at', `${input.value}%`);
  const stop = new AbortController();
  input.addEventListener('input', draw, { signal: stop.signal });
  keepDrawn(holder, input, draw, stop.signal);
  return () => stop.abort();
}
