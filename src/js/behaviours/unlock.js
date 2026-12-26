/**
 * data-wui="unlock" on a button: a handle that has to be pushed to the other end, for what must not happen by accident.
 * With the keyboard or a screen reader it asks for a second press instead (as data-wui="sure" does).
 */
import { h } from '../shared/dom.js';
import { t } from '../shared/text.js';
import { classes, hold } from '../shared/wrap.js';

export function start(button) {
  const undo = classes(button, 'wui-unlock');
  const handle = h('i', { class: `wui-icon-${button.dataset.icon || 'right'}`, 'aria-hidden': 'true' });
  const text = h('span', {}, ...button.childNodes);
  const question = h('span', { class: 'wui-sr', role: 'status' });
  button.append(handle, text, question);
  let pushed = false;
  let from = null;
  let asked = 0;
  const stop = new AbortController();
  const on = (type, handler, capture = false) => button.addEventListener(type, handler, { signal: stop.signal, capture });
  const back = () => {
    from = null;
    button.style.setProperty('--at', '0');
    delete button.dataset.moving;
    hold(button, false);
  };
  const share = (event) => {
    const way = button.clientWidth - handle.offsetWidth;
    const side = getComputedStyle(button).direction === 'rtl' ? -1 : 1;
    return Math.min(1, Math.max(0, ((event.clientX - from) * side) / (way || 1)));
  };
  on('pointerdown', (event) => {
    if (event.button !== 0 || button.disabled || !handle.contains(event.target)) return;
    from = event.clientX;
    button.dataset.moving = '';
    button.setPointerCapture(event.pointerId);
    hold(button, true);
  });
  on('pointermove', (event) => from !== null && button.style.setProperty('--at', String(share(event))));
  on('pointerup', (event) => {
    if (from === null) return;
    const done = share(event) > 0.92;
    back();
    if (!done) return;
    pushed = true;
    button.click();
    pushed = false;
  });
  on('pointercancel', back);
  on('click', (event) => {
    if (pushed) return;
    const now = performance.now();
    if (event.detail === 0 && asked && now - asked > 500 && now - asked < 5000) {
      asked = 0;
      question.textContent = '';
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.detail === 0 && !(asked && now - asked < 500)) {
      asked = now;
      question.textContent = t('sure');
      question.classList.remove('wui-sr');
      setTimeout(() => {
        question.textContent = '';
        question.classList.add('wui-sr');
      }, 5000);
    }
  }, true);
  return () => {
    stop.abort();
    undo();
    button.replaceChildren(...text.childNodes);
  };
}
