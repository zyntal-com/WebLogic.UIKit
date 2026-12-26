/** data-wui="between" around two sliders (from, to): the handles cannot pass each other. */
import { keepDrawn } from '../shared/dom.js';

export function start(holder) {
  const [from, to] = holder.querySelectorAll('input[type="range"]');
  if (!to) return;
  // The numbers stand in the field's label; with several pairs in one field, put them inside each pair instead.
  const inside = holder.querySelectorAll('output');
  const pairs = holder.parentElement.querySelectorAll(':scope > [data-wui="between"]').length;
  const outputs = inside.length || pairs > 1 ? inside : holder.parentElement.querySelectorAll('output');
  const stop = new AbortController();
  const draw = (event) => {
    if (+from.value > +to.value) {
      if (event?.target === from) from.value = to.value;
      else to.value = from.value;
    }
    const share = (input) => (input.value - input.min) / ((input.max || 100) - input.min || 1);
    holder.style.setProperty('--from', String(share(from)));
    holder.style.setProperty('--to', String(share(to)));
    from.style.zIndex = share(from) > 0.5 ? '1' : ''; // both at the end: the first one must still be reachable
    [from, to].forEach((input, i) => { if (outputs[i]) outputs[i].textContent = input.value; });
  };
  holder.addEventListener('input', draw, { signal: stop.signal });
  keepDrawn(holder, from, draw, stop.signal);
  return () => stop.abort();
}
