/**
 * data-wui="nav" on a list of links, with lists inside lists (up to five levels): a menu in one of these looks:
 *   bar    links side by side, each with a panel that drops down (the default)
 *   mega   the same, but a panel is wide and shows two levels at once
 *   side   standing, opens and closes in place
 *   fly    standing, the next level opens beside it
 *   drill  one level at a time, sliding, with a way back
 *   rail   icons only, the rest flies out
 * <ul data-wui="nav" data-look="bar"><li><a href="/shop">Shop</a><ul><li>…</li></ul></li></ul>. An entry without an address
 * is written as <span> or <button>. On a narrow screen bar, mega, fly and rail become drill behind one button; data-narrow="side" chooses
 * another, data-narrow="off" none. The current page (aria-current="page") opens the way to itself.
 * <li><strong>Shop</strong><ul>…</ul></li> is a group: a name over entries that are always there, at any level. data-fold on the
 * <strong> lets people fold it (data-fold="closed": from the start), kept in this browser when the menu has an id.
 * data-more (or data-more="Other") on a bar or mega menu: what has no room on one line moves into a last entry, "More",
 * from the end. The first entry stays, and every one with data-wui-keep on its <li>.
 * A <div> in an entry instead of a list is a panel with content of any kind, such as news with pictures; data-panel="/menu/news"
 * on the entry fetches it the first time it is opened. It is as wide as the menu, or data-size="small" as its button needs.
 * Without a script the lists are simply all there.
 */
import { anchor, h, id, noteSide } from '../shared/dom.js';
import { fill, fillPanel, prepare } from '../shared/menudata.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';

const DEEPEST = 5;
const NARROW = '(width < 48rem)';
const LEVEL = '[data-level]';
const FOCUS = 'a[href], button:not(:disabled), input:not(:disabled, [type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]';
const isPanel = (level) => level.localName === 'div';
const groupOf = (item) => { const inner = item.querySelector(':scope > ul'); return inner?.previousElementSibling?.matches('strong, .wui-menu-group-name') ? inner : null; };
const child = (item) => (groupOf(item) ? null : [...item.children].find((one) => one.localName === 'ul' || one.localName === 'div'));
const label = (item) => [...item.children].find((one) => one.matches('a, button, span'));

export function start(list) {
  const undo = classes(list, 'wui-menubar');
  const wide = list.dataset.look || 'bar';
  const narrow = list.dataset.narrow || (wide === 'side' ? 'side' : 'drill');
  const query = matchMedia(NARROW);
  const name = list.getAttribute('aria-label') || t('menu');
  const made = [];
  let look = '';
  let stop = new AbortController();
  let current = list; // drill: the level that shows
  const own = Boolean(list.id); // an id of its own, so folded groups can be remembered

  // ── Building: every entry with a list inside gets a button that opens it ──
  function build(level, parent) {
    parent.dataset.level = level;
    dressItems(level, parent);
  }
  function dressItems(level, parent) {
    prepare(parent);
    for (const item of parent.children) {
      if (groupOf(item)) {
        dressGroup(item);
        dressItems(level, groupOf(item));
        continue;
      }
      const inner = child(item);
      const own = label(item);
      if (!own) continue;
      own.classList.add('wui-menu-entry');
      if (!inner) continue;
      if (level >= DEEPEST) {
        console.warn(`wui: a menu has at most ${DEEPEST} levels.`, inner);
        inner.hidden = true;
        continue;
      }
      inner.id ||= id('submenu');
      const text = own.textContent.trim();
      let button = own;
      if (own.matches('a[href]')) {
        // The link stays a link; the button beside it opens.
        button = h('button', { type: 'button', class: 'wui-menu-more', 'aria-label': `${t('more')}: ${text}` });
        own.after(button);
        item.classList.add('wui-menu-split');
        made.push(() => { button.remove(); item.classList.remove('wui-menu-split'); });
      } else if (own.localName === 'span') {
        button = h('button', { type: 'button', class: own.className }, ...own.childNodes);
        own.replaceWith(button);
        made.push(() => { own.append(...button.childNodes); button.replaceWith(own); });
      }
      button.classList.add('wui-menu-opens');
      button.setAttribute('aria-controls', inner.id);
      const back = h(isPanel(inner) ? 'div' : 'li', { class: 'wui-menu-back' }, h('button', { type: 'button', class: 'wui-menu-entry wui-icon-left', on: { click: () => out(inner) } }, text));
      inner.prepend(back);
      made.push(() => back.remove());
      if (isPanel(inner)) {
        inner.classList.add('wui-menu-panel');
        inner.dataset.level = level + 1;
      } else build(level + 1, inner);
    }
  }

  /** The name says which entries belong together; folding it is a button's work. */
  function dressGroup(item) {
    const inner = groupOf(item);
    const heading = item.firstElementChild;
    if (inner.classList.contains('wui-menu-group')) return;
    inner.classList.add('wui-menu-group');
    inner.id ||= id('group');
    heading.id ||= id('name');
    inner.setAttribute('aria-labelledby', heading.id);
    heading.classList.add('wui-menu-group-name');
    made.push(() => { inner.classList.remove('wui-menu-group'); heading.classList.remove('wui-menu-group-name'); inner.hidden = false; });
    if (heading.dataset.fold === undefined) return;
    const key = own && `wui-menu-${list.id}-${heading.textContent.trim()}`;
    let shut = heading.dataset.fold === 'closed';
    try {
      if (key && localStorage.getItem(key)) shut = localStorage.getItem(key) === 'closed';
    } catch { /* private window */ }
    if (inner.querySelector('[aria-current="page"]')) shut = false; // where we are is never hidden
    const button = h('button', { type: 'button', class: 'wui-menu-entry', id: heading.id, 'aria-controls': inner.id }, ...heading.childNodes);
    const line = h('div', { class: 'wui-menu-group-name' }, button);
    heading.replaceWith(line);
    const draw = () => {
      inner.hidden = shut;
      button.setAttribute('aria-expanded', String(!shut));
      if (look === 'drill' && current !== list) list.style.setProperty('--wui-tall', `${current.scrollHeight}px`);
    };
    button.addEventListener('click', () => {
      shut = !shut;
      draw();
      try {
        if (key) localStorage.setItem(key, shut ? 'closed' : 'open');
      } catch { /* private window */ }
    });
    draw();
    made.push(() => { heading.append(...button.childNodes); line.replaceWith(heading); });
  }

  /** A level that is fetched when it is opened; what comes is built like the rest, and may fetch further. */
  async function fetchLevel(inner, focus) {
    if (!inner.dataset.src) return;
    const came = isPanel(inner) ? await fillPanel(inner, () => fetchLevel(inner, true)) : await fill(inner, () => { build(Number(inner.dataset.level), inner); inner.querySelectorAll(LEVEL).forEach(dressLevel); }, () => fetchLevel(inner, true));
    const here = document.activeElement; // now, not when it was asked for: people move on
    if (came && focus && (inner.contains(here) || here === opener(inner) || here === document.body)) entries(inner).find((one) => !one.closest('.wui-menu-back'))?.focus({ preventScroll: true });
    if (look === 'drill' && current === inner) list.style.setProperty('--wui-tall', `${inner.scrollHeight}px`);
  }

  const opener = (inner) => list.querySelector(`[aria-controls="${inner.id}"]`);
  const isOpen = (inner) => (inner.popover ? inner.matches(':popover-open') : inner.dataset.open !== undefined);
  const flies = () => look === 'bar' || look === 'mega' || look === 'fly' || look === 'rail';
  /** In a wide panel the second level stands open. */
  const always = (inner) => look === 'mega' && Number(inner.dataset.level) === 3;

  function show(inner, on, { focus = false } = {}) {
    if (always(inner)) return;
    const button = opener(inner);
    if (flies()) {
      if (on && !isOpen(inner)) {
        // Only one way at a time.
        for (const other of inner.parentElement.closest(LEVEL).querySelectorAll(LEVEL)) if (other !== inner && isOpen(other) && !inner.contains(other) && !other.contains(inner)) show(other, false);
        // A panel is as wide as the whole menu, so it hangs under that and not under its button.
        anchor(isPanel(inner) && (look === 'bar' || look === 'mega') && inner.dataset.level === '2' && inner.dataset.size !== 'small' ? list : button, inner);
        inner.showPopover();
        if (look === 'fly' || look === 'rail' || inner.dataset.level > 2) noteSide(inner, inner.parentElement.closest(LEVEL));
      } else if (!on && isOpen(inner)) {
        inner.querySelectorAll(LEVEL).forEach((deeper) => isOpen(deeper) && show(deeper, false));
        inner.hidePopover();
      }
    } else if (on) inner.dataset.open = '';
    else delete inner.dataset.open;
    button.setAttribute('aria-expanded', String(on));
    if (on && look === 'mega') inner.querySelectorAll('[data-level="3"][data-src]').forEach((deeper) => fetchLevel(deeper, false));
    if (on && inner.dataset.src) fetchLevel(inner, focus);
    else if (on && focus) entries(inner)[0]?.focus();
  }
  const entries = (level) => (isPanel(level) ? [...level.querySelectorAll(FOCUS)].filter((one) => look === 'drill' || !one.closest('.wui-menu-back')) : [...level.children].flatMap((item) => {
    if (groupOf(item)) return [item.querySelector(':scope > .wui-menu-group-name > button'), ...(groupOf(item).hidden ? [] : entries(groupOf(item)))].filter(Boolean);
    const inner = child(item);
    if (item.classList.contains('wui-menu-back')) return look === 'drill' ? [item.firstChild] : [];
    return [label(item), item.querySelector(':scope > .wui-menu-more'), ...(inner && always(inner) ? entries(inner) : [])].filter(Boolean);
  }));
  const closeAll = () => list.querySelectorAll(LEVEL).forEach((inner) => isOpen(inner) && show(inner, false));

  // ── Drill: one level fills the menu ──
  function home() {
    current = list;
    delete list.dataset.deep;
    list.style.removeProperty('--wui-tall');
  }
  function into(inner) {
    show(inner, true, { focus: true });
    current = inner;
    list.dataset.deep = Number(inner.dataset.level) - 1;
    list.style.setProperty('--wui-tall', `${inner.scrollHeight}px`);
    entries(inner)[0]?.focus({ preventScroll: true });
  }
  function out(inner) {
    const parent = inner.parentElement.closest(LEVEL);
    show(inner, false);
    current = parent;
    list.dataset.deep = Number(parent.dataset.level) - 1;
    if (parent === list) list.style.removeProperty('--wui-tall');
    else list.style.setProperty('--wui-tall', `${parent.scrollHeight}px`);
    opener(inner).focus({ preventScroll: true });
  }

  // ── data-more: a bar on one line, the rest behind "More" ──
  let over = null;
  if (list.dataset.more !== undefined) {
    const inner = h('ul', { id: id('submenu'), 'data-level': '2' });
    const word = list.dataset.more || t('more');
    const button = h('button', { type: 'button', class: 'wui-menu-entry wui-menu-opens', 'aria-controls': inner.id }, word);
    const back = h('li', { class: 'wui-menu-back' }, h('button', { type: 'button', class: 'wui-menu-entry wui-icon-left', on: { click: () => out(inner) } }, word));
    inner.append(back);
    over = { item: h('li', { class: 'wui-menu-over' }, button, inner), inner, button, back, order: [] };
  }
  /** An entry that goes a level down takes its own lists with it. */
  const deeper = (item, by) => item.querySelectorAll('[data-level]').forEach((one) => { one.dataset.level = Number(one.dataset.level) + by; });
  function unspill() {
    if (!over?.item.isConnected) return;
    for (const item of [...over.inner.children]) if (item !== over.back) deeper(item, -1);
    // Every one back where it was, also those around one that stayed; what the page has added since is not moved.
    let next = over.item;
    for (const item of over.order.toReversed()) {
      if (item.parentNode === over.inner) list.insertBefore(item, next);
      if (item.parentNode === list) next = item;
    }
    over.item.remove();
  }
  function spill() {
    unspill();
    list.classList.remove('wui-menubar-wraps');
    if (over && (look === 'bar' || look === 'mega') && list.scrollWidth > list.clientWidth) {
      over.order = [...list.children];
      list.append(over.item);
      dressLevel(over.inner); // closed, so that it takes no room while the rest is measured
      const goes = [...list.children].filter((item, i) => i > 0 && item !== over.item && !item.hasAttribute('data-wui-keep')).reverse();
      for (const item of goes) {
        if (list.scrollWidth <= list.clientWidth) break;
        over.back.after(item);
        deeper(item, 1);
      }
      if (over.inner.children.length === 1) over.item.remove();
      // What must stay does not fit in one line: it takes a second one instead of running off the screen.
      if (list.scrollWidth > list.clientWidth) list.classList.add('wui-menubar-wraps');
    }
    list.querySelectorAll(LEVEL).forEach(dressLevel);
  }
  // The first entry never moves: its size tells of a theme or a size with other letters and paddings.
  const sample = over && label(list.querySelector(':scope > li') ?? list);
  // A parent that is only as wide as its content does not grow with the window, nor then does the list: all around it count.
  const around = [];
  for (let up = over && list.parentElement; up; up = up.parentElement) around.push(up);
  const room = () => {
    const style = getComputedStyle(list);
    return [list, ...around].map((one) => one.clientWidth).concat(sample?.offsetWidth, sample?.offsetHeight, style.fontSize, style.fontFamily, look).join('|');
  };
  // Entries the page adds or takes away.
  const changed = over && new MutationObserver(() => list.dataset.level && (look === 'bar' || look === 'mega') && refit(true));
  /** Only when the room or the size of the entries changed. */
  let measured = '';
  function refit(anyway) {
    if (room() === measured && !anyway) return;
    const here = document.activeElement;
    const had = list.contains(here);
    closeAll();
    spill();
    measured = room(); // as it is now: what spilling itself made narrower is no news
    changed.takeRecords(); // nor is what it moved
    if (!had) return;
    if (here.checkVisibility()) here.focus({ preventScroll: true });
    else if (over.item.isConnected) over.button.focus({ preventScroll: true });
  }

  // ── A narrow screen: one button in front of it all ──
  const toggle = h('button', { type: 'button', class: 'wui-button wui-line wui-icon-menu wui-menu-toggle', 'aria-expanded': 'false', on: { click: () => fold(list.dataset.folded === undefined) } }, name);
  list.before(toggle);
  list.id ||= id('nav');
  toggle.setAttribute('aria-controls', list.id);
  function fold(on) {
    if (on) list.dataset.folded = '';
    else delete list.dataset.folded;
    toggle.setAttribute('aria-expanded', String(!on));
  }

  function dressLevel(inner) {
    if (flies() && !always(inner)) inner.popover = 'manual';
    else inner.removeAttribute('popover');
    const button = opener(inner);
    button?.setAttribute('aria-expanded', String(always(inner)));
    if (button) button.disabled = always(inner);
    delete inner.dataset.open;
  }

  function dress() {
    closeAll();
    unspill();
    stop.abort();
    stop = new AbortController();
    const small = query.matches && narrow !== 'off';
    look = small ? narrow : wide;
    list.dataset.shown = look;
    home();
    toggle.hidden = !small || wide === 'side' && narrow === 'side';
    fold(!toggle.hidden);
    list.querySelectorAll(LEVEL).forEach(dressLevel);
    if (over) refit(true);
    if (look === 'rail') for (const item of list.querySelectorAll(':scope > li, :scope > li > .wui-menu-group > li')) if (!groupOf(item)) label(item)?.setAttribute('title', label(item).textContent.trim());
    listen();
    // Where we are now is open from the start, in the looks that stay open.
    if (look === 'side') {
      for (let up = list.querySelector('[aria-current="page"]')?.closest(LEVEL); up && up !== list; up = up.parentElement.closest(LEVEL)) show(up, true);
    }
  }

  function listen() {
    const on = (target, type, handler, more = {}) => target.addEventListener(type, handler, { signal: stop.signal, ...more });
    const innerOf = (target) => {
      const button = target.closest?.('.wui-menu-opens');
      return button && list.contains(button) ? document.getElementById(button.getAttribute('aria-controls')) : null;
    };
    let pointed = null;
    on(list, 'click', (event) => {
      const inner = innerOf(event.target);
      if (!inner) {
        if (event.target.closest('a[href]') && look !== 'side') {
          closeAll();
          if (look === 'drill') home();
          if (!toggle.hidden) fold(true);
        }
        return;
      }
      if (look === 'drill') into(inner);
      else if (event.detail && pointed === inner && isOpen(inner)) pointed = null; // pointing has just opened it; the click means the same
      else show(inner, !isOpen(inner), { focus: event.detail === 0 });
    });

    if (flies()) {
      // A mouse opens by pointing, after a moment, so crossing the menu does not set it off; leaving waits longer,
      // so a slanted way to the next level does not lose it.
      let timer = 0;
      on(list, 'pointerover', (event) => {
        if (event.pointerType !== 'mouse') return;
        clearTimeout(timer);
        if (isPanel(event.target.closest(LEVEL))) return; // inside a panel nothing opens or closes
        const item = event.target.closest('li');
        const inner = item && child(item);
        timer = setTimeout(() => {
          if (inner) {
            if (!isOpen(inner)) pointed = inner;
            return show(inner, true);
          }
          const level = event.target.closest(LEVEL);
          if (level) for (const other of level.querySelectorAll(LEVEL)) if (isOpen(other) && other.parentElement.closest(LEVEL) === level) show(other, false);
        }, list.querySelector(':popover-open') ? 180 : 90);
      });
      on(list, 'pointerleave', (event) => {
        if (event.pointerType !== 'mouse') return;
        clearTimeout(timer);
        timer = setTimeout(closeAll, 350);
      });
      on(document, 'pointerdown', (event) => !list.contains(event.target) && closeAll());
      on(list, 'focusout', ({ relatedTarget }) => relatedTarget && !list.contains(relatedTarget) && closeAll());
    }

    on(list, 'keydown', (event) => {
      const here = document.activeElement;
      const level = here.closest(LEVEL);
      if (!list.contains(here) || !level) return;
      const rtl = getComputedStyle(list).direction === 'rtl';
      const [deeper, back] = rtl ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
      const lying = level === list && (look === 'bar' || look === 'mega');
      const panel = isPanel(level);
      if (panel && event.key !== 'Escape' && (here.matches('input, select, textarea') || here.closest('[data-wui-ready]') !== list)) return; // its own keys
      const root = look === 'mega' && level.dataset.level === '3' && !panel ? level.parentElement.closest(LEVEL) : level;
      const all = entries(root).filter((one) => !one.disabled);
      const step = (by) => all[(all.indexOf(here) + by + all.length) % all.length]?.focus();
      const inner = panel ? null : innerOf(here) || (here.closest('li') && child(here.closest('li')));
      const opens = inner && !always(inner);
      const { key } = event;
      if (key === 'Escape') {
        if (look === 'drill') {
          if (current === list) return;
          out(current);
        } else {
          const open = here.closest('[data-level]:not([data-level="1"])');
          const closing = open && look === 'mega' && open.dataset.level === '3' ? open.parentElement.closest(LEVEL) : open;
          if (!closing || !isOpen(closing)) return;
          show(closing, false);
          opener(closing).focus();
        }
        event.stopPropagation();
      } else if (key === (lying ? deeper : 'ArrowDown') || (panel && key === deeper)) step(1);
      else if (key === (lying ? back : 'ArrowUp') || (panel && key === back)) step(-1);
      else if (key === 'Home') all[0]?.focus();
      else if (key === 'End') all.at(-1)?.focus();
      else if (opens && key === (lying ? 'ArrowDown' : deeper)) look === 'drill' ? into(inner) : show(inner, true, { focus: true });
      else if (!lying && key === back && root !== list) {
        if (look === 'drill') out(root);
        else {
          show(root, false);
          opener(root).focus();
        }
      } else if (!panel && key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && key !== ' ') {
        const rest = [...all.slice(all.indexOf(here) + 1), ...all];
        rest.find((one) => one.textContent.trim().toLowerCase().startsWith(key.toLowerCase()))?.focus();
        return;
      } else return;
      event.preventDefault();
    });
  }

  build(1, list);
  dress();
  query.addEventListener('change', dress);
  // Another page without a reload may move aria-current.
  const moved = new MutationObserver(() => look === 'side' && dress());
  moved.observe(list, { attributes: true, subtree: true, attributeFilter: ['aria-current'] });
  const sized = over && new ResizeObserver(() => requestAnimationFrame(() => list.dataset.level && refit()));
  if (sized) for (const one of [list, ...around]) sized.observe(one);
  if (sample) sized.observe(sample);
  changed?.observe(list, { childList: true });
  if (over) document.fonts?.ready.then(() => list.isConnected && list.dataset.level && refit(true));
  return () => {
    query.removeEventListener('change', dress);
    moved.disconnect();
    sized?.disconnect();
    changed?.disconnect();
    closeAll();
    unspill();
    stop.abort();
    list.querySelectorAll(LEVEL).forEach((inner) => {
      inner.removeAttribute('popover');
      inner.classList.remove('wui-menu-panel');
      delete inner.dataset.level;
    });
    delete list.dataset.level;
    toggle.remove();
    made.reverse().forEach((take) => take());
    undo();
  };
}
