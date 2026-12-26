/** data-wui="compass" on <output data-value="225" data-speed="7.4" data-unit=" m/s">Wind</output>: where it comes from, and how strong (data-speed-live="name" follows a live value). */
import { h } from '../shared/dom.js';
import * as live from '../shared/live.js';
import { numberOf, shows } from '../shared/shown.js';
import { language, t } from '../shared/text.js';
import { point, svg } from '../shared/wrap.js';

export function start(element) {
  const names = t('compass').split(' ');
  let turned = null;
  const needle = svg('path', { d: 'M50,16L58,44L50,38L42,44Z', class: 'needle' });
  const marks = Array.from({ length: 24 }, (_, i) => { const [a, b] = [point(i * 15, 46), point(i * 15, i % 6 ? 43 : 40)]; return svg('path', { d: `M${a}L${b}`, class: i % 6 ? 'mark' : 'mark main' }); });
  const words = [0, 2, 4, 6].map((i) => { const [x, y] = point(i * 45, 32); return svg('text', { x, y, dy: '0.35em', 'text-anchor': 'middle' }, names[i]); });
  const rose = svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }, svg('circle', { cx: 50, cy: 50, r: 47, class: 'ring' }), ...marks, ...words, svg('g', { class: 'turns' }, needle));
  const speed = h('strong', {});
  const from = h('small', {});
  const undo = shows(element, 'wui-compass', (text, before, { name, box }) => {
    const given = numberOf(text);
    const value = (((given ?? 0) % 360) + 360) % 360;
    needle.toggleAttribute('hidden', given === null);
    // The short way round: from 350 to 10 is 20 degrees, not 340 back.
    turned = turned === null ? value : turned + ((((value - turned) % 360) + 540) % 360) - 180;
    rose.lastChild.style.setProperty('transform', `rotate(${turned}deg)`);
    from.textContent = given === null ? t('unknown') : `${names[Math.round(value / 45) % 8]} · ${Math.round(value)}°`;
    if (!rose.isConnected || !box.contains(rose)) box.replaceChildren(rose, h('span', { class: 'wui-compass-text' }, h('span', {}, name), speed, from));
    const now = numberOf(element.dataset.speed);
    speed.textContent = element.dataset.speed === undefined ? '' : now === null ? '–' : now.toLocaleString(language(), { maximumFractionDigits: 1 }) + (element.dataset.unit || '');
  });
  const stop = element.dataset.speedLive ? live.on(element.dataset.speedLive, (value) => { element.dataset.speed = String(value); element.dispatchEvent(new Event('wui:refresh')); }) : () => {};
  return () => {
    stop();
    undo();
  };
}
