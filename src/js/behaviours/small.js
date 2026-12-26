/**
 * Small pictures of a <meter>: data-wui="signal" (bars) and data-wui="battery" (with data-charging). The number stands beside it,
 * unless data-plain. Below the meter's low it warns, in words as well.
 */
import { h, keepDrawn } from '../shared/dom.js';
import { t } from '../shared/text.js';
import { nameOf, wrap } from '../shared/wrap.js';

export function start(element) {
  const battery = element.dataset.wui === 'battery';
  const made = wrap(element, 'meter', battery ? 'wui-battery' : 'wui-signal');
  if (!made) return;
  const { box, control: meter } = made;
  const picture = battery ? h('i', { 'aria-hidden': 'true' }, h('b')) : h('i', { 'aria-hidden': 'true' }, h('b'), h('b'), h('b'), h('b'));
  const text = h('span', { 'aria-hidden': 'true' });
  box.append(picture, text);
  const draw = () => {
    const share = Math.min(1, Math.max(0, (meter.value - meter.min) / (meter.max - meter.min || 1)));
    const weak = meter.hasAttribute('low') ? meter.value <= meter.low : share < 0.2;
    const charging = meter.dataset.charging !== undefined && meter.dataset.charging !== 'false';
    // A battery is a share of what it holds, whatever its meter counts in.
    const number = battery && meter.dataset.unit === undefined ? `${Math.round(share * 100)}%` : `${Math.round(meter.value)}${meter.dataset.unit ?? ''}`;
    box.classList.toggle('wui-danger', weak && !charging);
    box.classList.toggle('wui-success', battery && (!weak || charging));
    box.toggleAttribute('data-charging', charging);
    if (battery) picture.firstChild.style.setProperty('width', `${share * 100}%`);
    else [...picture.children].forEach((bar, i) => bar.toggleAttribute('data-on', share > i / 4 + (i ? 0.001 : -1) && meter.value > meter.min));
    text.textContent = 'plain' in meter.dataset ? '' : number;
    const words = `${nameOf(meter)} ${number}${charging ? `, ${t('charging')}` : weak ? `, ${t(battery ? 'batteryLow' : 'signalWeak')}` : ''}`.trim();
    box.title = words;
    meter.textContent = number;
    meter.setAttribute('aria-valuetext', words);
  };
  const stop = new AbortController();
  keepDrawn(element, null, draw, stop.signal);
  const observer = new MutationObserver(draw);
  observer.observe(meter, { attributes: true, attributeFilter: ['value', 'data-charging', 'low'] });
  return () => {
    stop.abort();
    observer.disconnect();
    picture.remove();
    text.remove();
    box.removeAttribute('title');
    made.unwrap();
  };
}
