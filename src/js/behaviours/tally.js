/** data-wui="tally" on a number: it rolls to its new value whenever the text changes, also from a live value. */
import { language } from '../shared/text.js';

export function start(element) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const unit = element.dataset.unit || '';
  const parse = () => Number(element.dataset.wuiValue ?? element.textContent.replace(unit, '').replace(/[^\d.-]/g, ''));
  let shown = 0;
  let frame = 0;
  const write = (value, digits) => { element.textContent = value.toLocaleString(language(), { minimumFractionDigits: digits, maximumFractionDigits: digits }) + unit; };
  const roll = () => {
    const goal = parse();
    if (!Number.isFinite(goal) || goal === shown) return;
    cancelAnimationFrame(frame);
    const digits = Number(element.dataset.decimals ?? (String(goal).split('.')[1] || '').length);
    const [from, begin] = [shown, performance.now()];
    shown = goal;
    if (calm.matches || document.hidden) return write(goal, digits);
    const next = (now) => {
      const part = Math.min(1, (now - begin) / 700);
      write(from + (goal - from) * (1 - (1 - part) ** 3), digits);
      if (part < 1) frame = requestAnimationFrame(next);
    };
    frame = requestAnimationFrame(next);
  };
  const observer = new MutationObserver(roll);
  observer.observe(element, { attributes: true, attributeFilter: ['data-wui-value'] });
  roll();
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    write(shown, Number(element.dataset.decimals ?? 0));
  };
}
