/** data-wui="menu" on a button with popovertarget: roles, arrow keys and focus for a popover of commands. */
import { anchor, rove } from '../shared/dom.js';

export function start(button) {
  const menu = document.getElementById(button.getAttribute('popovertarget'));
  if (!menu) return;
  const items = () => [...menu.querySelectorAll('button, a[href]')].filter((item) => !item.disabled);
  menu.setAttribute('role', 'menu');
  menu.querySelectorAll('button, a[href]').forEach((item) => {
    item.setAttribute('role', 'menuitem');
    item.tabIndex = -1;
  });
  button.setAttribute('aria-haspopup', 'menu');
  const place = anchor(button, menu); // several buttons may share one menu

  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  on(menu, 'toggle', (event) => event.newState === 'open' && !menu.contains(document.activeElement) && items()[0]?.focus());
  on(menu, 'keydown', (event) => {
    if (rove(event, items())) return;
    if (event.key === 'Tab') menu.hidePopover();
    else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) {
      const list = items();
      const from = list.indexOf(document.activeElement) + 1;
      const letter = event.key.toLowerCase();
      [...list.slice(from), ...list.slice(0, from)].find((item) => item.textContent.trim().toLowerCase().startsWith(letter))?.focus();
    }
  });
  on(menu, 'click', (event) => event.target.closest('[role="menuitem"]') && menu.hidePopover());
  on(button, 'keydown', (event) => {
    if (event.key !== 'ArrowDown') return;
    event.preventDefault();
    place();
    menu.showPopover();
  });
  on(button, 'click', place);
  return () => stop.abort();
}
