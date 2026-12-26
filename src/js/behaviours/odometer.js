/** data-wui="odometer" on <output data-value="12345.6" data-digits="6" data-decimals="1" data-unit="kWh">Electricity</output>: a counter whose digits roll. */
import { h } from '../shared/dom.js';
import { numberOf, shows } from '../shared/shown.js';
import { language } from '../shared/text.js';

export function start(element) {
  const decimals = Number(element.dataset.decimals ?? 0);
  const digits = Number(element.dataset.digits ?? 6);
  let wheels = [];
  return shows(element, 'wui-odometer', (text, before, { name, box }) => {
    const value = numberOf(text);
    element.toggleAttribute('data-unknown', value === null);
    element.toggleAttribute('data-minus', value < 0);
    const [whole, rest = ''] = Math.abs(value ?? 0).toFixed(decimals).split('.');
    const all = [...whole.padStart(digits, '0'), ...rest];
    if (wheels.length !== all.length) {
      wheels = all.map((_, i) => h('span', { class: i >= all.length - decimals ? 'rest' : null }, h('span', {}, Array.from('0123456789', (d) => h('b', {}, d)))));
      const row = h('span', { class: 'wui-odometer-digits', 'aria-hidden': 'true' }, wheels);
      box.replaceChildren(h('span', {}, name), row, h('small', { 'aria-hidden': 'true' }, element.dataset.unit || ''), h('span', { class: 'wui-sr' }));
    }
    all.forEach((digit, i) => wheels[i].firstChild.style.setProperty('translate', `0 ${-digit * 10}%`));
    box.lastChild.textContent = value === null ? '–' : `${value.toLocaleString(language(), { minimumFractionDigits: decimals, maximumFractionDigits: decimals })} ${element.dataset.unit || ''}`;
  });
}
