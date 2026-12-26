/**
 * data-wui="mixer" around sliders with data-channel="red | green | blue | white | warm | cold": each one shows what it does to
 * the colour, and a field in front shows the result. Works both ways with an <input type="color"> inside.
 */
import { h, keepDrawn } from '../shared/dom.js';
import { classes, nameOf } from '../shared/wrap.js';

const RGB = ['red', 'green', 'blue'];

export function start(box) {
  const undo = classes(box, 'wui-mixer');
  const sliders = [...box.querySelectorAll('input[type="range"][data-channel]')];
  if (sliders.length === 0) return;
  const picker = box.querySelector('input[type="color"]');
  const seen = h('div', { class: 'wui-mixer-seen', role: 'img' }, h('code', {}));
  const of = (channel) => sliders.find((one) => one.dataset.channel === channel);
  const share = (one) => (one ? (one.value - (one.min || 0)) / ((one.max || 100) - (one.min || 0) || 1) : 0);
  const rows = sliders.map((one) => {
    const row = h('div', { class: 'wui-mixer-row' }, h('span', {}, nameOf(one)), h('output', {}));
    one.before(row);
    one.classList.add('wui-mixer-slider');
    row.insertBefore(one, row.lastChild);
    return row;
  });
  box.prepend(seen);
  const hex = (values) => `#${values.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
  /** What the lamps make together: white light is added to the colour. */
  const together = (values) => {
    const [white, warm, cold] = ['white', 'warm', 'cold'].map((one) => share(of(one)));
    return values.map((v, i) => v + white * 0.9 + warm * [1, 0.72, 0.42][i] + cold * [0.75, 0.87, 1][i]);
  };
  const draw = () => {
    const base = RGB.map((one) => share(of(one)));
    const colour = hex(together(base));
    seen.style.setProperty('background', colour);
    seen.firstChild.textContent = colour;
    seen.setAttribute('aria-label', colour);
    const bright = together(base).reduce((sum, v, i) => sum + Math.min(1, v) * [0.3, 0.59, 0.11][i], 0);
    seen.dataset.ink = bright > 0.55 ? 'dark' : 'light';
    sliders.forEach((one, i) => {
      const channel = RGB.indexOf(one.dataset.channel);
      const ends = channel >= 0 ? [0, 1].map((v) => hex(base.map((old, k) => (k === channel ? v : old)))) : ['#101418', { white: '#ffffff', warm: '#ffb86b', cold: '#cfe3ff' }[one.dataset.channel]];
      one.style.setProperty('--from', ends[0]);
      one.style.setProperty('--to', ends[1]);
      rows[i].lastChild.textContent = one.value + (one.dataset.unit || '');
    });
    if (picker && document.activeElement !== picker) picker.value = hex(base);
  };
  const stop = new AbortController();
  box.addEventListener('input', (event) => {
    if (event.target === picker) RGB.forEach((channel, i) => {
      const one = of(channel);
      if (one) one.value = String(Number(one.min || 0) + (parseInt(picker.value.slice(1 + i * 2, 3 + i * 2), 16) / 255) * ((one.max || 100) - (one.min || 0)));
    });
    draw();
  }, { signal: stop.signal });
  picker?.addEventListener('change', () => RGB.forEach((channel) => of(channel)?.dispatchEvent(new Event('change', { bubbles: true }))), { signal: stop.signal });
  sliders.forEach((one) => keepDrawn(one, one, draw, stop.signal));
  keepDrawn(box, null, draw, stop.signal);
  return () => {
    stop.abort();
    rows.forEach((row, i) => row.replaceWith(sliders[i]));
    sliders.forEach((one) => one.classList.remove('wui-mixer-slider'));
    seen.remove();
    undo();
  };
}
