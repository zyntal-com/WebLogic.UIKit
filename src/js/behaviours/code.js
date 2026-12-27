/**
 * data-wui="code" on <input class="wui-code" maxlength="6">: one box for each character, over the one real field, so pasting,
 * the phone's suggestion, screen readers and posting work as always. data-groups="3" (or "2,4") puts a dash between
 * groups (data-separator="/" writes a sign of your own there), data-joined joins the boxes, data-mask hides what is written,
 * data-chars="digits" (the default), "alphanumeric", "letters" or "any" says what may be typed. A pasted code is cleaned
 * before it is cut to length; wui:paste (detail.text may be changed, or refused) comes first. A box that is pressed is
 * written over. wui:complete tells when every box is filled.
 */
import { forget, keep } from '../shared/component.js';
import { h, keepDrawn, watchState } from '../shared/dom.js';
import { wrap } from '../shared/wrap.js';

const REFUSED = { digits: /[^0-9]/g, alphanumeric: /[^\p{L}0-9]/gu, letters: /[^\p{L}]/gu, any: /\s/g };
const LONGEST = 32; // boxes; a length from a setting never freezes the page

export function start(element) {
  const made = wrap(element, 'input', 'wui-otp');
  if (!made) return;
  const input = made.control;
  const length = Math.min(LONGEST, input.maxLength > 0 ? input.maxLength : 6);
  const kind = Object.hasOwn(REFUSED, element.dataset.chars) ? element.dataset.chars : 'digits';
  const clean = (text) => text.replace(REFUSED[kind], '');
  const added = [['inputmode', kind === 'digits' ? 'numeric' : 'text'], ['autocomplete', 'one-time-code']].filter(([name]) => !input.hasAttribute(name));
  added.forEach(([name, value]) => input.setAttribute(name, value));
  const sizes = (element.dataset.groups || '').split(',').map(Number).filter((n) => n > 0);
  const boxes = Array.from({ length }, () => h('span', { class: 'wui-otp-box' }));
  const cells = h('div', { class: 'wui-otp-cells', 'aria-hidden': 'true' });
  // One group size repeats; several are taken in turn.
  let group = 0;
  let left = sizes[0] ?? length;
  boxes.forEach((box, i) => {
    cells.append(box);
    if (--left === 0 && i < length - 1) {
      cells.append(element.dataset.separator ? h('span', { class: 'wui-otp-sign' }, element.dataset.separator) : h('span', { class: 'wui-otp-dash' }));
      group++;
      left = sizes[group] ?? sizes.at(-1) ?? length;
    }
  });
  cells.classList.toggle('wui-otp-joined', 'joined' in element.dataset);
  made.box.append(cells);
  const type = input.type;
  if ('mask' in element.dataset) input.type = 'password';
  const stop = new AbortController();
  const on = (target, event, handler, capture = false) => target.addEventListener(event, handler, { signal: stop.signal, capture });
  let whole = false;

  function draw() {
    const value = input.value;
    const focused = document.activeElement === input;
    const [from, to] = [input.selectionStart ?? value.length, input.selectionEnd ?? value.length];
    boxes.forEach((box, i) => {
      box.textContent = i < value.length ? ('mask' in element.dataset ? '•' : value[i]) : '';
      box.classList.toggle('wui-active', focused && (to > from ? i >= from && i < to : i === Math.min(from, length - 1)));
    });
    cells.toggleAttribute('data-invalid', input.getAttribute('aria-invalid') === 'true');
    cells.toggleAttribute('data-disabled', input.matches(':disabled'));
    const now = value.length === length;
    if (now && !whole) input.dispatchEvent(new CustomEvent('wui:complete', { bubbles: true, detail: { value } }));
    whole = now;
  }

  on(input, 'input', () => {
    const kept = clean(input.value).slice(0, length);
    if (kept !== input.value) input.value = kept;
    draw();
  }, true);
  /** Cleaned first, cut second: "123-456" is six digits, not five. It goes where the selection is. */
  function insert(text) {
    if (input.readOnly || input.matches(':disabled')) return;
    const detail = { text };
    if (!input.dispatchEvent(new CustomEvent('wui:paste', { bubbles: true, cancelable: true, detail }))) return;
    const kept = clean(String(detail.text));
    if (!kept) return;
    const whole_ = kept.length >= length; // a whole code takes the place of what was there
    const [from, to] = whole_ ? [0, input.value.length] : [input.selectionStart ?? input.value.length, input.selectionEnd ?? input.value.length];
    const next = (input.value.slice(0, from) + kept + input.value.slice(to === from && input.value.length === length ? from + kept.length : to)).slice(0, length);
    input.value = next;
    const at = Math.min(next.length, from + kept.length);
    input.setSelectionRange(at, at);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  on(input, 'paste', (event) => {
    event.preventDefault();
    insert(event.clipboardData?.getData('text/plain') ?? '');
  });
  on(input, 'drop', (event) => {
    event.preventDefault();
    insert(event.dataTransfer?.getData('text/plain') ?? '');
  });
  on(input, 'beforeinput', (event) => {
    if (event.inputType === 'insertText' && event.data?.length > 1) {
      event.preventDefault();
      insert(event.data);
    }
  });
  // A full field takes nothing more, so a paste or a key over a full one replaces from the caret.
  on(input, 'beforeinput', (event) => {
    if (event.inputType === 'insertText' && input.value.length === length && input.selectionStart === input.selectionEnd && input.selectionStart < length) input.setSelectionRange(input.selectionStart, input.selectionStart + 1);
  });
  on(input, 'pointerdown', (event) => {
    if (input.matches(':disabled')) return;
    // The nearest box, so a press on the gap between two counts as well.
    const away = boxes.map((box) => {
      const rect = box.getBoundingClientRect();
      return Math.abs(event.clientX - rect.left - rect.width / 2);
    });
    const at = away.indexOf(Math.min(...away));
    event.preventDefault();
    input.focus();
    const from = Math.min(at, input.value.length);
    input.setSelectionRange(from, Math.min(from + 1, input.value.length));
    draw();
  });
  for (const event of ['focus', 'blur', 'keyup', 'select', 'selectionchange']) on(input, event, draw);
  watchState(input, draw, stop.signal);
  keepDrawn(element, input, draw, stop.signal);
  const setValue = (value) => {
    input.value = clean(String(value ?? '')).slice(0, length);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };
  keep(element, 'code', {
    element,
    getValue: () => input.value,
    setValue,
    clear: () => setValue(''),
    focus: () => input.focus(),
    update: draw
  });
  return () => {
    forget(element, 'code');
    stop.abort();
    added.forEach(([name]) => input.removeAttribute(name));
    cells.remove();
    input.type = type;
    made.unwrap();
  };
}
