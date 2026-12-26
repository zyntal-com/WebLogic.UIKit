/** data-wui="counter" around a number field: − and + buttons that keep to its min, max and step. */
import { change, h, keepDrawn, locked, watchState } from '../shared/dom.js';
import { t } from '../shared/text.js';
import { wrap } from '../shared/wrap.js';

export function start(element) {
  const made = wrap(element, 'input[type="number"]', 'wui-group wui-counter');
  if (!made) return;
  const holder = made.box;
  const input = made.control;
  /** What the browser's own arrows would do; step="any" (decimals) counts by one. */
  const next = (by) => {
    const old = input.value;
    if (input.step === 'any') {
      const value = (Number(old) || 0) + by;
      return String(Math.min(input.max === '' ? Infinity : +input.max, Math.max(input.min === '' ? -Infinity : +input.min, value)));
    }
    input.stepUp(by);
    const value = input.value;
    input.value = old;
    return value;
  };
  const button = (icon, label, by) => h('button', {
    type: 'button', class: `wui-button wui-line wui-neutral wui-square wui-icon-${icon}`, 'aria-label': label, tabindex: '-1', // the arrow keys do the same
    on: { click: () => change(input, next(by)) }
  });
  const [less, more] = [button('minus', t('less'), -1), button('plus', t('plus'), 1)];
  input.before(less);
  input.after(more);
  const limits = () => {
    less.disabled = locked(input) || (input.min !== '' && input.value !== '' && +input.value <= +input.min);
    more.disabled = locked(input) || (input.max !== '' && +input.value >= +input.max);
  };
  const stop = new AbortController();
  input.addEventListener('input', limits, { signal: stop.signal });
  watchState(input, limits, stop.signal);
  keepDrawn(element, input, limits, stop.signal);
  return () => {
    stop.abort();
    less.remove();
    more.remove();
    made.unwrap();
  };
}
