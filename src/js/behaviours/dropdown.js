/**
 * data-wui="dropdown" on a button that is followed by a list: the list becomes its menu, with menus inside it up to five
 * levels. <button data-wui="dropdown">Export</button><ul><li><button>PDF</button></li><li><span>Other</span><ul>…</ul></li></ul>.
 * <li><hr></li> divides, <li><strong>Heading</strong></li> names a group, data-icon and data-keys="Ctrl S" stand on an entry,
 * and an entry with aria-checked can be switched on and off (role="menuitemradio" for one of several).
 * <span>Title<small>More about it</small></span> in an entry is a two-line entry. data-wui-placement, data-wui-offset and
 * data-wui-autoclose on the button set it up. data-wui-submenu="click" opens levels by press only, data-wui-submenu-delay
 * how long the pointer rests (160 ms). Under 36rem a level takes its parent's place, with a way back.
 */
import { forget, keep } from '../shared/component.js';
import { anchor, h, id, noteSide } from '../shared/dom.js';
import { floating } from '../shared/floating.js';
import { fill, prepare } from '../shared/menudata.js';
import { t } from '../shared/text.js';

const DEEPEST = 5;
const child = (item) => [...item.children].find((one) => one.localName === 'ul');
/** An entry's own words, without the line about it and its keys. */
const titleOf = (entry) => (entry.querySelector('small')?.parentElement.firstChild ?? entry.firstChild).textContent.trim();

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
    list.popover = 'manual';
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
      const more = entry.querySelector('small');
      if (more) {
        more.id ||= id('about');
        entry.setAttribute('aria-label', titleOf(entry));
        entry.setAttribute('aria-describedby', more.id);
      }
      if (inner && level < DEEPEST) build(inner, entry, level + 1);
      else if (inner) {
        console.warn(`wui: a menu has at most ${DEEPEST} levels.`, inner);
        inner.hidden = true;
      }
    }
  }
  build(root, button, 1);
  const autoClose = button.dataset.wuiAutoclose ?? 'true';
  const float = floating(button, root, {
    kind: 'menu', placement: button.dataset.wuiPlacement ?? (button.closest('.wui-menu') ? 'end-start' : undefined), offset: button.dataset.wuiOffset, autoClose,
    onHide() {
      levels.slice(1).forEach((list) => list.matches(':popover-open') && list.hidePopover());
      levels.forEach((list) => {
        list.querySelector(':scope > .wui-menu-back-item')?.remove();
        list.classList.remove('wui-menu-over', 'wui-menu-under');
      });
      levels.slice(1).forEach((list) => list.parentElement.querySelector(':scope > [aria-controls]')?.setAttribute('aria-expanded', 'false'));
    }
  });

  const isOpen = (list) => list.matches(':popover-open');
  const narrow = matchMedia('(width < 36rem)');
  const byHover = button.dataset.wuiSubmenu !== 'click';
  const delay = Number(button.dataset.wuiSubmenuDelay ?? 160) || 0;
  /** Over its parent, which steps aside; the way back is its first entry. */
  function over(list) {
    const back = h('button', { type: 'button', class: 'wui-menu-back', role: 'menuitem', tabindex: '-1' }, t('goBack'));
    list.prepend(h('li', { role: 'none', class: 'wui-menu-back-item' }, back));
    list.classList.add('wui-menu-over');
    anchor(button, list);
    list.parentElement.closest('ul').classList.add('wui-menu-under');
  }
  function uncover(list) {
    if (!list.classList.contains('wui-menu-over')) return;
    list.querySelector(':scope > .wui-menu-back-item')?.remove();
    list.classList.remove('wui-menu-over');
    list.parentElement.closest('ul')?.classList.remove('wui-menu-under');
  }
  const openerOf = (list) => (list === root ? button : list.parentElement.querySelector(':scope > [aria-controls]'));
  const items = (list) => [...list.querySelectorAll(':scope > li > :is(a, button)')].filter((one) => !one.disabled);
  function open(list, focus = 0) {
    if (list === root && !isOpen(root)) {
      float.show();
      if (!float.isShown) return;
    }
    if (!isOpen(list)) {
      if (list !== root) for (const other of list.parentElement.parentElement.querySelectorAll('ul')) if (other !== list && !list.contains(other) && isOpen(other)) other.hidePopover();
      if (list !== root && narrow.matches) over(list);
      else anchor(openerOf(list), list);
      list.showPopover();
      if (list !== root && !narrow.matches) noteSide(list, list.parentElement.closest('ul'));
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
    if (list === root) return void float.hide();
    list.querySelectorAll('ul').forEach((inner) => {
      if (isOpen(inner)) inner.hidePopover();
      uncover(inner);
    });
    if (isOpen(list)) list.hidePopover();
    uncover(list);
    openerOf(list).setAttribute('aria-expanded', 'false');
  }

  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  on(button, 'click', () => (isOpen(root) ? close(root) : open(root)));
  on(button, 'keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    open(root, event.key === 'ArrowDown' ? 0 : -1);
  });
  on(root, 'click', (event) => {
    const entry = event.target.closest('a, button');
    if (!entry || !root.contains(entry)) return;
    if (entry.getAttribute('aria-disabled') === 'true') return void event.preventDefault();
    if (entry.classList.contains('wui-menu-back')) {
      const list = entry.closest('ul');
      close(list);
      return openerOf(list).focus();
    }
    const inner = child(entry.parentElement);
    if (inner) return open(inner, event.detail === 0 || narrow.matches ? 0 : null);
    if (entry.getAttribute('role') === 'menuitemcheckbox') entry.setAttribute('aria-checked', String(entry.getAttribute('aria-checked') !== 'true'));
    else if (entry.getAttribute('role') === 'menuitemradio') items(entry.closest('ul')).filter((one) => one.getAttribute('role') === 'menuitemradio').forEach((one) => one.setAttribute('aria-checked', String(one === entry)));
    else if (autoClose === 'true' || autoClose === 'inside') {
      close(root);
      button.focus();
    }
    entry.dispatchEvent(new CustomEvent('wui:choose', { bubbles: true, detail: { value: entry.value || entry.dataset.value || titleOf(entry), checked: entry.getAttribute('aria-checked') } }));
  });
  let timer = 0;
  on(root, 'pointerover', (event) => {
    if (event.pointerType !== 'mouse') return;
    const entry = event.target.closest('a, button');
    if (!entry) return;
    entry.focus({ preventScroll: true });
    clearTimeout(timer);
    if (!byHover || narrow.matches) return;
    timer = setTimeout(() => {
      const inner = child(entry.parentElement);
      if (inner && entry.getAttribute('aria-disabled') !== 'true') open(inner, null);
      else entry.closest('ul').querySelectorAll(':scope > li > ul').forEach((other) => isOpen(other) && close(other));
    }, delay);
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
  keep(button, 'menu', float);
  return () => {
    float.destroy();
    forget(button, 'menu');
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
