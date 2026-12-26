/**
 * data-wui="dropdown" on a button that is followed by a list: the list becomes its menu, with menus inside it up to five
 * levels. <button data-wui="dropdown">Export</button><ul><li><button>PDF</button></li><li><span>Other</span><ul>…</ul></li></ul>.
 * <li><hr></li> divides, <li><strong>Heading</strong></li> names a group, data-icon and data-keys="Ctrl S" stand on an entry,
 * and an entry with aria-checked can be switched on and off (role="menuitemradio" for one of several).
 */
import { anchor, h, id, noteSide } from '../shared/dom.js';
import { fill, prepare } from '../shared/menudata.js';
import { t } from '../shared/text.js';

const DEEPEST = 5;
const child = (item) => [...item.children].find((one) => one.localName === 'ul');

export function start(button) {
  const root = button.nextElementSibling;
  if (root?.localName !== 'ul') return;
  if (button.dataset.src && root.children.length === 0) root.dataset.src = button.dataset.src;
  const undo = [];
  const levels = [];

  function build(list, opener, level) {
    prepare(list);
    list.id ||= id('menu');
    list.classList.add('wui-menu', 'wui-dropdown');
    list.popover = level === 1 ? 'auto' : 'manual';
    list.setAttribute('role', 'menu');
    list.setAttribute('aria-label', opener.textContent.trim());
    list.dataset.level = level;
    if (!levels.includes(list)) levels.push(list);
    opener.setAttribute('aria-haspopup', 'menu');
    opener.setAttribute('aria-expanded', 'false');
    opener.setAttribute('aria-controls', list.id);
    for (const item of list.children) {
      item.setAttribute('role', 'none');
      let entry = [...item.children].find((one) => one.matches('a, button, span'));
      const inner = child(item);
      if (!entry) continue; // a line or a heading
      if (entry.localName === 'span') {
        const made = h('button', { type: 'button' }, ...entry.childNodes);
        for (const { name, value } of entry.attributes) made.setAttribute(name, value);
        entry.replaceWith(made);
        const old = entry;
        undo.push(() => { old.append(...made.childNodes); made.replaceWith(old); });
        entry = made;
      }
      if (!entry.hasAttribute('role')) entry.setAttribute('role', entry.hasAttribute('aria-checked') ? 'menuitemcheckbox' : 'menuitem');
      entry.tabIndex = -1;
      if (entry.dataset.icon) entry.classList.add(`wui-icon-${entry.dataset.icon}`);
      if (entry.dataset.keys) {
        const keys = h('kbd', { 'aria-hidden': 'true' }, entry.dataset.keys);
        entry.append(keys);
        entry.setAttribute('aria-keyshortcuts', entry.dataset.keys.replaceAll(' ', '+').replace('Ctrl', 'Control'));
        undo.push(() => keys.remove());
      }
      if (inner && level < DEEPEST) build(inner, entry, level + 1);
      else if (inner) {
        console.warn(`wui: a menu has at most ${DEEPEST} levels.`, inner);
        inner.hidden = true;
      }
    }
  }
  build(root, button, 1);

  const isOpen = (list) => list.matches(':popover-open');
  const openerOf = (list) => (list === root ? button : list.parentElement.querySelector(':scope > [aria-controls]'));
  const items = (list) => [...list.querySelectorAll(':scope > li > :is(a, button)')].filter((one) => !one.disabled);
  function open(list, focus = 0) {
    if (!isOpen(list)) {
      if (list !== root) for (const other of list.parentElement.parentElement.querySelectorAll('ul')) if (other !== list && !list.contains(other) && isOpen(other)) other.hidePopover();
      anchor(openerOf(list), list);
      list.showPopover();
      if (list !== root) noteSide(list, list.parentElement.closest('ul'));
    }
    openerOf(list).setAttribute('aria-expanded', 'true');
    if (list.dataset.src) {
      fill(list, () => build(list, openerOf(list), Number(list.dataset.level)), () => open(list)).then((came) => {
        if (!came) return;
        openerOf(list).setAttribute('aria-expanded', String(isOpen(list)));
        const here = document.activeElement; // somebody may have gone on meanwhile
        if (focus !== null && isOpen(list) && (list.contains(here) || here === openerOf(list) || here === document.body)) items(list).at(focus)?.focus();
      });
    } else if (focus !== null) items(list).at(focus)?.focus();
  }
  function close(list) {
    list.querySelectorAll('ul').forEach((inner) => isOpen(inner) && inner.hidePopover());
    if (isOpen(list)) list.hidePopover();
    openerOf(list).setAttribute('aria-expanded', 'false');
  }

  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  on(button, 'click', () => (isOpen(root) ? close(root) : open(root)));
  on(button, 'pointerdown', () => { if (isOpen(root)) addEventListener('click', (event) => button.contains(event.target) && (event.stopImmediatePropagation(), close(root)), { capture: true, once: true }); });
  on(button, 'keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    open(root, event.key === 'ArrowDown' ? 0 : -1);
  });
  on(root, 'toggle', (event) => {
    if (event.target !== root || event.newState !== 'closed') return;
    levels.slice(1).forEach((list) => isOpen(list) && list.hidePopover());
    [button, ...levels.slice(1).map(openerOf)].forEach((one) => one.setAttribute('aria-expanded', 'false'));
    if (root.contains(document.activeElement) || document.activeElement === document.body) button.focus();
  });
  on(root, 'click', (event) => {
    const entry = event.target.closest('a, button');
    if (!entry || !root.contains(entry)) return;
    const inner = child(entry.parentElement);
    if (inner) return open(inner, event.detail === 0 ? 0 : null);
    if (entry.getAttribute('role') === 'menuitemcheckbox') entry.setAttribute('aria-checked', String(entry.getAttribute('aria-checked') !== 'true'));
    else if (entry.getAttribute('role') === 'menuitemradio') items(entry.closest('ul')).filter((one) => one.getAttribute('role') === 'menuitemradio').forEach((one) => one.setAttribute('aria-checked', String(one === entry)));
    else {
      close(root);
      button.focus();
    }
    entry.dispatchEvent(new CustomEvent('wui:choose', { bubbles: true, detail: { value: entry.value || entry.dataset.value || entry.firstChild.textContent.trim(), checked: entry.getAttribute('aria-checked') } }));
  });
  let timer = 0;
  on(root, 'pointerover', (event) => {
    if (event.pointerType !== 'mouse') return;
    const entry = event.target.closest('a, button');
    if (!entry) return;
    entry.focus({ preventScroll: true });
    clearTimeout(timer);
    timer = setTimeout(() => {
      const inner = child(entry.parentElement);
      if (inner) open(inner, null);
      else entry.closest('ul').querySelectorAll(':scope > li > ul').forEach((other) => isOpen(other) && close(other));
    }, 160);
  });
  on(root, 'keydown', (event) => {
    const here = event.target.closest('a, button');
    const list = here?.closest('ul');
    if (!list) return;
    const all = items(list);
    const at = all.indexOf(here);
    const rtl = getComputedStyle(list).direction === 'rtl';
    const inner = child(here.parentElement);
    const { key } = event;
    if (key === 'ArrowDown') all[(at + 1) % all.length].focus();
    else if (key === 'ArrowUp') all[(at - 1 + all.length) % all.length].focus();
    else if (key === 'Home') all[0].focus();
    else if (key === 'End') all.at(-1).focus();
    else if (key === (rtl ? 'ArrowLeft' : 'ArrowRight') && inner) open(inner);
    else if ((key === (rtl ? 'ArrowRight' : 'ArrowLeft') || key === 'Escape') && list !== root) {
      close(list);
      openerOf(list).focus();
      event.stopPropagation();
    } else if (key === 'Tab') return close(root);
    else if (key.length === 1 && key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      [...all.slice(at + 1), ...all].find((one) => one.textContent.trim().toLowerCase().startsWith(key.toLowerCase()))?.focus();
      return;
    } else return;
    event.preventDefault();
  });
  return () => {
    stop.abort();
    clearTimeout(timer);
    undo.reverse().forEach((take) => take());
    levels.forEach((list) => {
      list.removeAttribute('popover');
      list.removeAttribute('role');
      list.classList.remove('wui-menu', 'wui-dropdown');
    });
    for (const name of ['aria-haspopup', 'aria-expanded', 'aria-controls']) button.removeAttribute(name);
  };
}
