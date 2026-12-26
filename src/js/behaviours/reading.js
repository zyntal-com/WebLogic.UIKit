/**
 * data-wui="reading" on <output data-value="21.4" data-unit="°C" data-icon="thermometer">Living room</output>: a measured value
 * with its direction and the lowest and highest since the page was opened. data-spark draws its way. data-other="°F:1.8:32" lets
 * people switch the unit (times 1.8, plus 32); the choice counts for every reading with the same units. data-wui-tones colours it.
 */
import { h } from '../shared/dom.js';
import { tone } from '../shared/live.js';
import { numberOf, shows } from '../shared/shown.js';
import { language, t } from '../shared/text.js';

const KEY = 'wui-units';
let other = null; // the units people have switched to
const chosen = () => {
  if (other) return other;
  try { other = new Set(JSON.parse(localStorage.getItem(KEY)) || []); } catch { other = new Set(); }
  return other;
};

export function start(element) {
  const { unit = '', icon, other: second } = element.dataset;
  const [unit2, times = 1, plus = 0] = second ? second.split(':').map((part, i) => (i ? Number(part) : part)) : [];
  const digits = Number(element.dataset.decimals ?? 1);
  const seen = [];
  const say = (value) => {
    const switched = unit2 && chosen().has(unit2);
    return [(switched ? value * times + plus : value).toLocaleString(language(), { minimumFractionDigits: digits, maximumFractionDigits: digits }), switched ? unit2 : unit];
  };
  // Made once: a value that comes while somebody presses the unit must not take the button away.
  const title = h('span', { class: icon ? `wui-icon-${icon}` : null });
  const figure = h('strong', {});
  const way = h('i', { role: 'img' });
  const span = h('small', { class: 'wui-muted' });
  const label = unit2 ? h('button', { type: 'button', class: 'wui-unit', on: { click: () => {
    if (chosen().has(unit2)) chosen().delete(unit2);
    else chosen().add(unit2);
    try { localStorage.setItem(KEY, JSON.stringify([...chosen()])); } catch { /* private window */ }
    document.querySelectorAll('[data-wui="reading"][data-wui-ready]').forEach((one) => one.dispatchEvent(new Event('wui:refresh')));
  } } }) : h('small', {});
  let line = null;
  if ('spark' in element.dataset) {
    line = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    line.setAttribute('data-wui', 'spark');
    line.setAttribute('aria-hidden', 'true');
  }
  return shows(element, 'wui-readout', (text, before, { name, box }) => {
    if (!box.contains(title)) {
      title.textContent = name;
      box.replaceChildren(title, h('div', {}, figure, label, way), span, ...(line ? [line] : []));
    }
    const value = numberOf(text);
    way.hidden = value === null;
    if (value === null) {
      figure.textContent = '–';
      label.textContent = unit;
      return;
    }
    if (before !== text || seen.length === 0) seen.push(value);
    if (seen.length > 60) seen.shift();
    const [number, own] = say(value);
    // Against some readings ago, so that noise does not make the arrow flicker.
    const old = seen.at(-Math.min(seen.length, 6));
    const goes = Math.abs(value - old) < 0.6 * 10 ** -digits ? 'steady' : value > old ? 'rising' : 'falling';
    figure.textContent = number;
    label.textContent = own;
    if (unit2) label.setAttribute('aria-label', `${t('unit')}: ${own}`);
    way.className = `wui-way ${goes}`;
    way.setAttribute('aria-label', t(goes));
    span.textContent = seen.length > 1 ? [Math.min(...seen), Math.max(...seen)].map((one) => say(one)[0]).join(' – ') : '';
    line?.setAttribute('data-values', seen.join(','));
    tone(element, value);
  });
}
