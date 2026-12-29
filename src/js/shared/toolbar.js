/**
 * A toolbar is one stop for Tab; the arrow keys, Home and End move within it (turned round right to left).
 * Controls that need the arrows themselves (text fields, lists, sliders, radio buttons) keep their own stop.
 */
import { rove } from './dom.js';

const CONTROLS = 'button, a[href], input, select, textarea, [tabindex]';
const ARROWS_THEIR_OWN = 'textarea, select, [contenteditable="true"], input:not([type="checkbox"], [type="button"], [type="submit"], [type="reset"], [type="file"], [type="color"])';
// Menus, lists and windows inside a bar move in their own way.
const APART = '[popover], dialog, [role="menu"], [role="listbox"], [role="tablist"], [role="grid"]';

export function toolbar(bar) {
  const stop = new AbortController();
  const on = (type, handler) => bar.addEventListener(type, handler, { signal: stop.signal });
  const inner = (one) => {
    const apart = one.closest(APART);
    return apart && apart !== bar && bar.contains(apart);
  };
  // data-wui-rove marks what the bar manages: something that was out of the Tab order before stays so.
  const items = () => [...bar.querySelectorAll(CONTROLS)].filter((one) => !one.matches(ARROWS_THEIR_OWN) && !inner(one) && (one.getAttribute('tabindex') !== '-1' || 'wuiRove' in one.dataset));
  const usable = () => items().filter((one) => !one.matches(':disabled') && one.checkVisibility({ visibilityProperty: true }));
  let at = null; // the one Tab arrives at
  const before = new WeakMap(); // the tabindex each had of its own

  function settle() {
    const all = items();
    const open = usable();
    if (!open.includes(at)) at = open.find((one) => one === document.activeElement) ?? open[0] ?? all[0] ?? null;
    for (const one of all) {
      if (!('wuiRove' in one.dataset)) before.set(one, one.getAttribute('tabindex'));
      one.dataset.wuiRove = '';
      const index = one === at ? '0' : '-1';
      if (one.getAttribute('tabindex') !== index) one.setAttribute('tabindex', index);
    }
  }

  on('focusin', ({ target }) => {
    if (!items().includes(target)) return;
    at = target;
    settle();
  });
  on('keydown', (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const open = usable();
    if (open.includes(event.target)) rove(event, open, { horizontal: true });
  });

  const role = bar.getAttribute('role');
  if (!role || role === 'group') bar.setAttribute('role', 'toolbar');
  const changes = new MutationObserver(settle);
  changes.observe(bar, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled', 'hidden', 'class', 'style'] }); // settle() writes neither of the last two
  const size = new ResizeObserver(settle); // a bar that was hidden when it was made
  size.observe(bar);
  settle();

  return () => {
    stop.abort();
    changes.disconnect();
    size.disconnect();
    for (const one of bar.querySelectorAll('[data-wui-rove]')) {
      delete one.dataset.wuiRove;
      const own = before.get(one) ?? null;
      if (own === null) one.removeAttribute('tabindex');
      else one.setAttribute('tabindex', own);
    }
    if (role) bar.setAttribute('role', role);
    else bar.removeAttribute('role');
  };
}
