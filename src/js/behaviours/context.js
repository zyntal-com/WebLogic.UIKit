/** data-wui="context" data-menu="id": the menu opens where the right mouse button is pressed; the menu key and Shift+F10 work too. */
import { rove } from '../shared/dom.js';
import { classes } from '../shared/wrap.js';

const users = new WeakMap(); // several elements may share one menu: the last one takes its look away

export function start(element) {
  const menu = document.getElementById(element.dataset.menu);
  if (!menu) return;
  menu.popover = 'auto';
  const shared = users.get(menu) || { count: 0, undo: classes(menu, 'wui-menu', 'wui-context') };
  shared.count++;
  users.set(menu, shared);
  menu.setAttribute('role', 'menu');
  const items = () => [...menu.querySelectorAll('button:not(:disabled), a[href]')];
  items().forEach((item) => item.setAttribute('role', 'menuitem'));
  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  let before = null;
  on(element, 'contextmenu', (event) => {
    event.preventDefault();
    before = document.activeElement;
    const box = element.getBoundingClientRect();
    const [x, y] = event.clientX || event.clientY ? [event.clientX, event.clientY] : [box.x + 12, box.y + 12];
    if (!menu.matches(':popover-open')) menu.showPopover();
    menu.style.setProperty('left', `${Math.min(x, innerWidth - menu.offsetWidth - 8)}px`);
    menu.style.setProperty('top', `${Math.min(y, innerHeight - menu.offsetHeight - 8)}px`);
    items()[0]?.focus();
  });
  on(menu, 'keydown', (event) => rove(event, items()));
  on(menu, 'click', (event) => event.target.closest('[role="menuitem"]') && menu.hidePopover());
  on(menu, 'toggle', (event) => event.newState === 'closed' && (menu.contains(document.activeElement) || document.activeElement === document.body) && before?.focus());
  return () => {
    stop.abort();
    if (--shared.count > 0) return;
    users.delete(menu);
    shared.undo();
  };
}
