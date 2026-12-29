/**
 * .wui-ok and .wui-bad under a field are read with its control while they are shown, and only then: the CSS decides when
 * that is, and aria-describedby follows it. (A hidden element that is described would be read all the same.)
 */
import { id } from './dom.js';

const CONTROL = 'input:not([type="hidden"]), select, textarea';

export function start() {
  // Live lists: nothing is looked at on a page without such messages.
  const lists = [document.getElementsByClassName('wui-ok'), document.getElementsByClassName('wui-bad')];
  let due = false;

  function tell() {
    due = false;
    for (const message of [...lists[0], ...lists[1]]) {
      const field = message.closest('.wui-field');
      if (!field) continue;
      const shown = getComputedStyle(message).display !== 'none';
      if (shown) message.id ||= id('message');
      if (!message.id) continue;
      for (const control of field.querySelectorAll(CONTROL)) {
        const all = (control.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
        if (all.includes(message.id) === shown) continue;
        const next = shown ? [...all, message.id] : all.filter((one) => one !== message.id);
        if (next.length) control.setAttribute('aria-describedby', next.join(' '));
        else control.removeAttribute('aria-describedby');
      }
    }
  }
  // After the event: :user-valid and :user-invalid have changed by then.
  const soon = () => {
    if (due || !(lists[0].length || lists[1].length)) return;
    due = true;
    setTimeout(tell);
  };

  for (const type of ['input', 'change', 'focusin', 'focusout', 'invalid', 'submit', 'reset']) document.addEventListener(type, soon, true);
  // .wui-valid, .wui-show-valid and aria-invalid set by a script, and fields put on the page.
  new MutationObserver(soon).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'aria-invalid'] });
  soon();
}
