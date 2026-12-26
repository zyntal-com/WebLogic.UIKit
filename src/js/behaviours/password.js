/** data-wui="password" around a password field: a button that shows it, and with data-strength how hard it is to guess. */
import { h, keepDrawn } from '../shared/dom.js';
import { t } from '../shared/text.js';

/** 0 to 4. A hint only; the server decides what it accepts. Length counts most; repeats and runs count for little. */
export function score(text) {
  if (!text) return 0;
  const useful = new Set(text).size + Math.max(0, text.length - new Set(text).size) * 0.25;
  const kinds = [/\p{Ll}/u, /\p{Lu}/u, /\d/, /[^\p{L}\d]/u].filter((kind) => kind.test(text)).length;
  const points = useful + (kinds - 1) * 1.5 - (/(?:0123|1234|2345|abcd|qwer|password|kode)/i.test(text) ? 6 : 0);
  return points < 7 ? 1 : points < 10.5 ? 2 : points < 14.5 ? 3 : 4;
}
import { wrap } from '../shared/wrap.js';

export function start(element) {
  const made = wrap(element, 'input', 'wui-adorn');
  if (!made) return;
  const holder = made.box;
  const input = made.control;
  const stop = new AbortController();
  const show = h('button', {
    type: 'button', class: 'wui-button wui-plain wui-neutral wui-square wui-icon-eye', 'aria-label': t('show'), 'aria-pressed': 'false',
    on: { click: () => {
      const visible = input.type === 'password';
      input.type = visible ? 'text' : 'password';
      show.setAttribute('aria-pressed', String(visible));
    } }
  });
  input.after(show);
  let meter = null;
  const draw = () => {
    const value = score(input.value);
    meter.dataset.score = value;
    meter.className = `wui-strength wui-${['neutral', 'danger', 'warning', 'info', 'success'][value]}`;
    meter.lastChild.textContent = value ? t(['', 'weak', 'fair', 'good', 'strong'][value]) : '';
  };
  if ('strength' in element.dataset) {
    meter = h('div', { class: 'wui-strength' }, h('i'), h('i'), h('i'), h('i'), h('span', { role: 'status' }));
    holder.after(meter);
    input.addEventListener('input', draw, { signal: stop.signal });
    keepDrawn(element, input, draw, stop.signal);
  }
  const hide = () => { input.type = 'password'; }; // so the browser never keeps it among typed texts
  input.form?.addEventListener('submit', hide, { signal: stop.signal });
  return () => {
    stop.abort();
    show.remove();
    meter?.remove();
    made.unwrap();
  };
}
