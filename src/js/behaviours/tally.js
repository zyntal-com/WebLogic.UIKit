/** data-wui="tally" on a number: it rolls to its new value whenever the text changes, also from a live value. */
import { language } from '../shared/text.js';

/**
 * The number a text is, written as the page's language writes numbers and with nothing but the unit beside it; otherwise NaN:
 * "–", "offline", "12:05" or "5 of 8" are words.
 */
function number(text, unit) {
  const parts = new Intl.NumberFormat(language()).formatToParts(-12345.5);
  const sign = (type) => parts.find((one) => one.type === type).value;
  const literal = (part) => (/^\s$/.test(part) ? '\\s' : part.replace(/[.*+?^${}()|[\]\\]/, '\\$&'));
  const [group, decimal] = [literal(sign('group')), literal(sign('decimal'))];
  let rest = text.replace(/[\u061c\u200e\u200f]/g, '').trim(); // marks of the writing direction
  if (unit.trim() && rest.endsWith(unit.trim())) rest = rest.slice(0, -unit.trim().length).trim();
  const found = rest.match(new RegExp(`^([-+\u2212]?)([1-9]\\d{0,2}(?:${group}\\d\\d)*${group}\\d{3}|\\d+)(?:${decimal}(\\d+))?$`));
  if (!found) return NaN;
  const [, minus, whole, fraction = '0'] = found;
  return (minus && minus !== '+' ? -1 : 1) * Number(`${whole.replace(/\D/g, '')}.${fraction}`);
}

export function start(element) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const unit = element.dataset.unit || '';
  const parse = () => {
    if (element.dataset.wuiValue !== undefined) return Number(element.dataset.wuiValue);
    return number(element.textContent, unit);
  };
  let shown = 0;
  let frame = 0;
  let due = null; // draws the number a roll is still on its way to
  const halt = () => {
    cancelAnimationFrame(frame);
    due = null;
  };
  const write = (value, digits) => {
    element.textContent = value.toLocaleString(language(), { minimumFractionDigits: digits, maximumFractionDigits: digits }) + unit;
    observer.takeRecords(); // our own drawing is not news
  };
  const roll = () => {
    const goal = parse();
    if (!Number.isFinite(goal)) return halt(); // the words stay
    if (goal === shown) return;
    halt();
    const digits = Number(element.dataset.decimals ?? (String(goal).split('.')[1] || '').length);
    const [from, begin] = [shown, performance.now()];
    shown = goal;
    if (calm.matches || document.hidden) return write(goal, digits);
    due = () => write(goal, digits);
    const next = (now) => {
      const part = Math.min(1, (now - begin) / 700);
      write(from + (goal - from) * (1 - (1 - part) ** 3), digits);
      if (part < 1) frame = requestAnimationFrame(next);
      else due = null;
    };
    frame = requestAnimationFrame(next);
  };
  const observer = new MutationObserver((records) => {
    // A script wrote the text: that counts now, not an older live value.
    if (records.every((one) => one.type !== 'attributes')) {
      delete element.dataset.wuiValue;
      observer.takeRecords();
    }
    roll();
  });
  observer.observe(element, { attributes: true, attributeFilter: ['data-wui-value'], childList: true, characterData: true, subtree: true });
  roll();
  return () => {
    cancelAnimationFrame(frame);
    const rewritten = observer.takeRecords().some((one) => one.type !== 'attributes');
    observer.disconnect();
    if (!rewritten) due?.(); // only a roll cut short is finished; anything else on screen stays
  };
}
