/**
 * data-wui="range" around a slider: draws the filled part of the track and shows the value in <output>.
 * data-format="{} %" writes the value in words of your own (also read aloud), data-bubble shows it over the thumb, and a
 * <datalist> named by the slider's list attribute draws ticks with the options' labels. wui:changed, detail { value }.
 */
import { forget, keep } from '../shared/component.js';
import { change, h, keepDrawn } from '../shared/dom.js';
import { language } from '../shared/text.js';

export function start(holder) {
  const input = holder.matches('input') ? holder : holder.querySelector('input[type="range"]');
  if (!input) return;
  input.classList.add('wui-range');
  const output = holder.querySelector('output');
  const format = holder.dataset.format;
  const written = (value) => (format ? format.replace('{}', Number(value).toLocaleString(language())) : String(value));
  const share = (value) => {
    const [min, max] = [Number(input.min || 0), Number(input.max || 100)];
    return max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0;
  };
  const marks = input.list ? [...input.list.options].filter((option) => Number.isFinite(Number(option.value))) : [];
  const bubble = 'bubble' in holder.dataset ? h('span', { class: 'wui-range-value', dir: 'auto', 'aria-hidden': 'true' }) : null;
  let box = null;
  if (bubble || marks.length) {
    box = h('div', { class: `wui-range-box${bubble ? ' wui-has-bubble' : ''}` });
    input.replaceWith(box);
    box.append(input);
    if (bubble) box.append(bubble);
    if (marks.length) {
      box.append(h('div', { class: 'wui-range-ticks', 'aria-hidden': 'true' }, marks.map((option) => {
        const tick = h('span', {}, option.label !== option.value ? option.label : '');
        tick.style.setProperty('--wui-at', String(share(Number(option.value))));
        return tick;
      })));
    }
  }
  let last = input.value;
  const draw = () => {
    input.style.setProperty('--wui-fill', String(share(input.value)));
    box?.style.setProperty('--wui-at', String(share(input.value)));
    const text = written(input.value);
    if (output) output.textContent = text;
    if (bubble) bubble.textContent = text;
    if (format) input.setAttribute('aria-valuetext', text);
    if (last !== input.value) {
      last = input.value;
      input.dispatchEvent(new CustomEvent('wui:changed', { bubbles: true, detail: { value: Number(input.value) } }));
    }
  };
  const stop = new AbortController();
  input.addEventListener('input', draw, { signal: stop.signal });
  keepDrawn(holder, input, draw, stop.signal);
  keep(holder, 'range', {
    element: holder,
    get value() { return Number(input.value); },
    set(value) {
      change(input, String(value));
      draw();
    },
    update: draw
  });
  return () => {
    forget(holder, 'range');
    stop.abort();
    input.style.removeProperty('--wui-fill');
    if (format) input.removeAttribute('aria-valuetext');
    if (box?.contains(input)) box.replaceWith(input);
    else box?.remove();
  };
}
