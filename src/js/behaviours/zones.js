/**
 * data-wui="zones" on <meter min="0" max="11" value="6" data-zones="0:Low:success; 3:Moderate:warning; 6:High:danger">: a scale in
 * named parts, with a mark at the value and the name of its part, such as UV, air quality or sound.
 */
import { h, keepDrawn } from '../shared/dom.js';
import { zoneOf, zones } from '../shared/shown.js';
import { language } from '../shared/text.js';
import { nameOf, wrap } from '../shared/wrap.js';

export function start(element) {
  const made = wrap(element, 'meter', 'wui-zones');
  if (!made) return;
  const { box, control: meter } = made;
  const all = zones(meter.dataset.zones || element.dataset.zones);
  const top = h('div', { class: 'wui-zones-top', 'aria-hidden': 'true' });
  const mark = h('i', { class: 'mark' });
  const inside = (value) => Math.min(meter.max, Math.max(meter.min, value));
  const bar = h('div', { class: 'wui-zones-bar', 'aria-hidden': 'true' }, all.map((zone, i) => {
    const part = h('span', { class: `wui-${zone.tone}`, title: zone.name });
    part.style.setProperty('flex-grow', String((inside(all[i + 1]?.from ?? meter.max) - (i ? inside(zone.from) : meter.min)) / (meter.max - meter.min || 1)));
    return part;
  }), mark);
  box.append(top, bar);
  const draw = () => {
    const zone = zoneOf(all, meter.value);
    const text = meter.value.toLocaleString(language(), { maximumFractionDigits: Number(meter.dataset.decimals ?? 1) }) + (meter.dataset.unit || '');
    top.replaceChildren(h('span', {}, nameOf(meter)), h('strong', {}, text), h('span', { class: `wui-badge wui-${zone?.tone || 'neutral'}` }, zone?.name || ''));
    mark.style.setProperty('inset-inline-start', `${((meter.value - meter.min) / (meter.max - meter.min || 1)) * 100}%`);
    bar.querySelectorAll('span').forEach((part, i) => part.toggleAttribute('data-here', all[i] === zone));
    meter.textContent = `${text} ${zone?.name || ''}`;
    meter.setAttribute('aria-valuetext', meter.textContent);
  };
  const stop = new AbortController();
  keepDrawn(element, null, draw, stop.signal);
  const observer = new MutationObserver(draw);
  observer.observe(meter, { attributes: true, attributeFilter: ['value', 'min', 'max'] });
  return () => {
    stop.abort();
    observer.disconnect();
    top.remove();
    bar.remove();
    made.unwrap();
  };
}
