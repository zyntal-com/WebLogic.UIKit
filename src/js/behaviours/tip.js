/** data-wui="tip" with a title: our tooltip in place of the browser's, also for the keyboard. Escape closes it. */
import { anchor, h, id } from '../shared/dom.js';

export function start(element) {
  const text = element.getAttribute('title');
  if (!text) return;
  const tip = h('div', { popover: 'manual', id: id('tip'), class: 'wui-tip', role: 'tooltip' }, text);
  element.removeAttribute('title');
  const described = element.getAttribute('aria-describedby');
  element.setAttribute('aria-describedby', `${described || ''} ${tip.id}`.trim());
  element.after(tip);
  anchor(element, tip);
  let timer = 0;
  const show = (wait) => {
    clearTimeout(timer);
    timer = setTimeout(() => tip.isConnected && !tip.matches(':popover-open') && tip.showPopover(), wait);
  };
  const hide = () => {
    clearTimeout(timer);
    if (tip.matches(':popover-open')) tip.hidePopover();
  };
  const leave = () => {
    clearTimeout(timer);
    timer = setTimeout(hide, 200); // time to move the pointer onto the text
  };
  const stop = new AbortController();
  const on = (target, type, handler, capture = false) => target.addEventListener(type, handler, { signal: stop.signal, capture });
  on(element, 'pointerenter', () => show(300));
  on(element, 'focus', () => element.matches(':focus-visible') && show(0));
  on(element, 'pointerleave', leave);
  on(tip, 'pointerenter', () => clearTimeout(timer));
  on(tip, 'pointerleave', leave);
  for (const type of ['blur', 'click']) on(element, type, hide);
  on(document, 'keydown', (event) => {
    if (event.key !== 'Escape' || !tip.matches(':popover-open')) return;
    event.preventDefault(); // a dialog behind it stays open
    hide();
  }, true);
  return () => {
    stop.abort();
    clearTimeout(timer);
    tip.remove();
    element.setAttribute('title', text);
    if (described) element.setAttribute('aria-describedby', described);
    else element.removeAttribute('aria-describedby');
  };
}
