/**
 * For elements that show a value and are not controls: <output data-wui="…" data-value="21.4">Living room</output>. The text
 * is the name; the value comes from data-value, or live (data-wui-live). shows(element, draw) calls draw(value) at once and at every change.
 */
import { h } from './dom.js';

export function shows(element, className, draw) {
  const name = element.dataset.name ?? element.textContent.trim();
  const before = [...element.childNodes];
  const added = className.split(' ').filter((one) => !element.classList.contains(one));
  element.classList.add(...added);
  element.dataset.wuiDraws = ''; // live values are handed to us instead of being written as text
  const read = () => element.dataset.wuiValue ?? element.dataset.value ?? '';
  const parts = { name, box: h('span', { class: 'wui-shown' }) };
  // <output> is read out at every change; a sensor would never stop talking.
  const quiet = !element.hasAttribute('role');
  if (quiet) element.setAttribute('role', 'group');
  element.replaceChildren(parts.box);
  let last;
  const run = (force) => {
    const value = read();
    if (force !== true && value === last) return;
    draw(value, last, parts);
    last = value;
  };
  run(true);
  const observer = new MutationObserver(() => run());
  observer.observe(element, { attributes: true, attributeFilter: ['data-value', 'data-wui-value'] });
  const again = () => run(true);
  element.addEventListener('wui:refresh', again);
  return () => {
    observer.disconnect();
    element.removeEventListener('wui:refresh', again);
    delete element.dataset.wuiDraws;
    if (quiet) element.removeAttribute('role');
    element.classList.remove(...added);
    element.replaceChildren(...before);
  };
}

/** "0:Low:success; 3:High:danger" as [{ from, name, tone }]. */
/** A number, or null for nothing, "unavailable" and the like. */
export const numberOf = (text) => (text === '' || text === null || text === undefined || !Number.isFinite(Number(text)) ? null : Number(text));

export const zones = (text) => (text || '').split(';').map((one) => one.split(':').map((part) => part.trim())).filter(([from]) => from !== '').map(([from, name = '', tone = 'neutral']) => ({ from: Number(from), name, tone })).sort((a, b) => a.from - b.from);
export const zoneOf = (list, value) => list.filter((zone) => zone.from <= value).at(-1) || list[0];
