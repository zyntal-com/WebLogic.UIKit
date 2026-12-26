/** data-wui="gauge" on a <meter>: a half-open ring with the number inside. Colours come from data-wui-tones, or from the meter's low and high. */
import { h, keepDrawn } from '../shared/dom.js';
import { language } from '../shared/text.js';
import { tone } from '../shared/live.js';
import { arc, fillArc, nameOf, svg, wrap } from '../shared/wrap.js';

export function start(element) {
  const made = wrap(element, 'meter', element.dataset.wui === 'level' ? 'wui-level' : 'wui-gauge');
  if (!made) return;
  const { box, control: meter } = made;
  const round = element.dataset.wui !== 'level';
  const fill = arc(240, 42, 'wui-dial-fill');
  const ring = round ? svg('svg', { viewBox: '0 0 100 84', 'aria-hidden': 'true' }, arc(240, 42, 'wui-dial-track'), fill) : h('i', { 'aria-hidden': 'true' });
  const number = h('strong', {});
  const text = h('div', { class: 'wui-gauge-text', 'aria-hidden': 'true' }, number, h('small', {}, nameOf(meter)));
  box.append(ring, text);
  const draw = () => {
    const share = (meter.value - meter.min) / (meter.max - meter.min || 1);
    if (round) fillArc(fill, share);
    else box.style.setProperty('--wui-fill', String(share));
    const digits = Number(meter.dataset.decimals ?? 0);
    number.textContent = meter.value.toLocaleString(language(), { minimumFractionDigits: digits, maximumFractionDigits: digits }) + (meter.dataset.unit || '');
    meter.textContent = number.textContent;
    box.dataset.wuiTones = meter.dataset.wuiTones || [meter.hasAttribute('low') && `${meter.min}:${meter.optimum > meter.high ? 'danger' : 'info'} ${meter.low}:success`, meter.hasAttribute('high') && `${meter.high}:${meter.optimum > meter.high ? 'success' : 'danger'}`].filter(Boolean).join(' ');
    tone(box, meter.value);
  };
  const stop = new AbortController();
  keepDrawn(element, null, draw, stop.signal);
  const observer = new MutationObserver(draw);
  observer.observe(meter, { attributes: true, attributeFilter: ['value', 'min', 'max'] });
  return () => {
    stop.abort();
    observer.disconnect();
    ring.remove();
    text.remove();
    made.unwrap();
  };
}
