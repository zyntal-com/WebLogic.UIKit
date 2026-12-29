/**
 * data-wui="keypad" on a password or text field for a code: large keys under it. data-length="4" is a whole code: it is sent
 * (the field's "change", so forms and data-wui-send work) without another press. data-mix changes the places of the keys each time.
 * The field stays: a keyboard, a paste and a screen reader use it directly.
 */
import { h } from '../shared/dom.js';
import { t } from '../shared/text.js';
import { nameOf, wrap } from '../shared/wrap.js';

export function start(element) {
  const made = wrap(element, 'input', 'wui-keypad');
  if (!made) return;
  const { box, control: input } = made;
  const whole = Number(input.dataset.length || input.maxLength > 0 && input.maxLength || 0);
  const dots = h('div', { class: 'wui-keypad-dots', 'aria-hidden': 'true' });
  const keys = h('div', { class: 'wui-keypad-keys', role: 'group', 'aria-label': nameOf(input) });
  box.append(dots, keys);
  input.inputMode ||= 'numeric';
  input.autocomplete ||= 'off';
  let sent = '';

  const tell = (type) => input.dispatchEvent(new Event(type, { bubbles: true }));
  const put = (value) => {
    input.value = value;
    tell('input');
  };
  function press(what) {
    if (input.disabled || input.getAttribute('aria-busy') === 'true') return;
    if (what === 'back') put(input.value.slice(0, -1));
    else if (what === 'ok') finish();
    else if (!whole || input.value.length < whole) put(input.value + what);
  }
  function finish() {
    if (input.value === '' || input.value === sent) return;
    sent = input.value;
    tell('change');
    box.dispatchEvent(new CustomEvent('wui:code', { bubbles: true, detail: { name: input.name, value: input.value } }));
  }
  function build() {
    const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
    if ('mix' in input.dataset) {
      const chance = crypto.getRandomValues(new Uint32Array(10));
      digits.sort((a, b) => chance[a] - chance[b]);
    }
    const key = (value) => h('button', { type: 'button', on: { click: () => press(value) } }, value);
    keys.replaceChildren(...digits.slice(0, 9).map(key), h('button', { type: 'button', class: 'wui-icon-left', 'aria-label': t('deleteLast'), on: { click: () => press('back') } }), key(digits[9]),
      whole ? h('span') : h('button', { type: 'button', class: 'wui-icon-check wui-keypad-ok', 'aria-label': t('ok'), on: { click: () => press('ok') } }));
  }
  function draw() {
    const count = input.value.length;
    dots.replaceChildren(...Array.from({ length: Math.max(whole || 4, count) }, (_, i) => h('i', { 'data-on': i < count })));
    if (count === 0) sent = '';
    if (whole && count === whole) finish();
  }
  const empty = () => {
    input.value = '';
    sent = '';
    if ('mix' in input.dataset) build();
    draw();
  };
  const stop = new AbortController();
  const on = (type, handler) => input.addEventListener(type, handler, { signal: stop.signal });
  on('input', draw);
  on('wui:done', () => setTimeout(empty, 600));
  on('wui:failed', (event) => {
    if (event.detail.replaced) return; // an earlier code: what is typed since stays
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) dots.animate([0, -8, 8, -5, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 300 });
    empty();
  });
  input.form?.addEventListener('reset', () => setTimeout(empty), { signal: stop.signal });
  build();
  draw();
  return () => {
    stop.abort();
    dots.remove();
    keys.remove();
    made.unwrap();
  };
}
