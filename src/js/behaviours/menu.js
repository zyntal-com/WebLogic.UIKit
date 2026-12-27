/**
 * data-wui="menu" on a button with popovertarget: roles, arrow keys and focus for a popover of commands.
 * data-wui-placement, data-wui-offset and data-wui-autoclose ("true", "false", "inside", "outside") set it up.
 * A popover with form fields is a small window, not a menu: it keeps its own keys.
 */
import { forget, got, keep } from '../shared/component.js';
import { rove } from '../shared/dom.js';
import { floating } from '../shared/floating.js';

export function start(button) {
  const menu = document.getElementById(button.getAttribute('popovertarget'));
  if (!menu) return;
  const form = !!menu.querySelector('input, select, textarea');
  const items = () => [...menu.querySelectorAll('button, a[href]')].filter((item) => !item.disabled);
  if (form) {
    menu.setAttribute('role', 'dialog');
    if (!menu.hasAttribute('aria-labelledby')) menu.setAttribute('aria-label', button.textContent.trim() || button.getAttribute('aria-label') || '');
  } else {
    menu.setAttribute('role', 'menu');
    menu.querySelectorAll('button, a[href]').forEach((item) => {
      item.setAttribute('role', item.hasAttribute('aria-checked') ? 'menuitemcheckbox' : 'menuitem');
      item.tabIndex = -1;
    });
  }
  button.setAttribute('aria-haspopup', form ? 'dialog' : 'menu');
  button.setAttribute('aria-expanded', 'false');
  const autoClose = button.dataset.wuiAutoclose ?? (form ? 'outside' : 'true');
  const float = floating(button, menu, {
    kind: 'menu', placement: button.dataset.wuiPlacement ?? (button.closest('.wui-menu') ? 'end-start' : undefined), offset: button.dataset.wuiOffset, autoClose,
    onShow: () => !menu.contains(document.activeElement) && (form ? menu.querySelector('input, select, textarea') : items()[0])?.focus()
  });
  keep(button, 'menu', float);

  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  on(menu, 'keydown', (event) => {
    if (!float.isShown || form || rove(event, items())) return;
    if (event.key === 'Tab') float.hide();
    else if (event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey) {
      const list = items();
      const from = list.indexOf(document.activeElement) + 1;
      const letter = event.key.toLowerCase();
      [...list.slice(from), ...list.slice(0, from)].find((item) => item.textContent.trim().toLowerCase().startsWith(letter))?.focus();
    }
  });
  on(menu, 'click', (event) => {
    const entry = event.target.closest('button, a[href]');
    if (!entry || !float.isShown) return;
    if (entry.getAttribute('aria-disabled') === 'true') return void event.preventDefault();
    if (autoClose === 'true' || autoClose === 'inside') float.hide();
  });
  on(button, 'keydown', (event) => {
    if (event.key !== 'ArrowDown') return;
    event.preventDefault();
    float.show();
  });
  on(button, 'click', (event) => {
    event.preventDefault(); // the browser would open it without asking the listeners
    float.toggle();
  });
  return () => {
    stop.abort();
    float.destroy();
    if (got(button, 'menu') === float) forget(button, 'menu');
    button.removeAttribute('aria-expanded');
  };
}
