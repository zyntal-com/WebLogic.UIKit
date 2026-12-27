/** A row of links where the ones without room move into a "More" menu, and come back. Sends wui:fit with detail { hidden, visible }.
 * data-wui-collapse="lg" (sm to 2xl) puts every link in the menu while the window is narrower than that breakpoint; a number
 * of pixels, while the row itself is.
 * data-wui-icon is a name from the kit's icons or "#id" of an <svg> or <template> of your own (options.icon may be an
 * element), data-wui-icon-place="end" puts it after the words, data-wui-placement places the menu. */
import { fire, got, keep, forget } from './component.js';
import { anchor, h, id } from './dom.js';
import { t } from './text.js';

const WIDTHS = { sm: '36rem', md: '48rem', lg: '64rem', xl: '80rem', '2xl': '96rem' };

export function fit(list, options = {}) {
  const had = got(list, 'fit');
  if (had) return had;
  const data = list.dataset;
  const items = [...list.children];
  const stays = Math.max(0, Number(options.keep ?? data.wuiKeep ?? 1) || 0);
  const least = Math.max(1, Number(options.threshold ?? data.wuiThreshold ?? 1) || 1);
  const collapse = String(options.collapse ?? data.wuiCollapse ?? '');
  const narrow = Object.hasOwn(WIDTHS, collapse) ? matchMedia(`(width < ${WIDTHS[collapse]})`) : null;
  const icon = options.icon ?? data.wuiIcon;
  const label = options.label ?? data.wuiLabel ?? t('more');
  const first = (options.place ?? data.wuiPlace) === 'start';

  const menu = h('div', { popover: 'auto', id: id('more'), class: 'wui-menu' });
  const named = typeof icon === 'string' && /^[a-z-]+$/.test(icon);
  const source = typeof icon === 'string' ? (icon.startsWith('#') ? document.getElementById(icon.slice(1)) : null) : icon;
  const drawing = source instanceof HTMLTemplateElement ? source.content.cloneNode(true) : source?.cloneNode(true) ?? null;
  if (drawing instanceof Element) {
    drawing.removeAttribute('id');
    drawing.setAttribute('aria-hidden', 'true');
  }
  const atEnd = (options.iconPlacement ?? data.wuiIconPlace) === 'end';
  const own = drawing ? h('span', { class: 'wui-nav-more-icon', 'aria-hidden': 'true' }, drawing) : null;
  const after = named && atEnd;
  const toggle = h('button', { type: 'button', class: `wui-button wui-plain wui-neutral${named && !after ? ` wui-icon-${icon}` : ''}`, popovertarget: menu.id, 'aria-label': label ? null : t('more') },
    own && !atEnd ? own : null, label, own && atEnd ? own : null, after ? h('span', { class: `wui-nav-more-icon wui-icon-${icon}`, 'aria-hidden': 'true' }) : null);
  const placement = options.menuPlacement ?? data.wuiPlacement;
  if (placement) menu.dataset.wuiPlace = placement;
  const more = h('li', { class: 'wui-nav-more' }, toggle);
  anchor(toggle, menu);
  list.classList.add('wui-nav-fit');
  list.after(menu);
  let width = -1;
  let hidden = 0;

  function update() {
    const focused = document.activeElement;
    const had = list.contains(focused) || menu.contains(focused);
    list.append(...items);
    more.remove();
    list.classList.remove('wui-nav-wraps');
    const all = narrow ? narrow.matches : list.clientWidth < (Number(collapse) || 0);
    if (all || list.scrollWidth > list.clientWidth) {
      if (first) list.prepend(more);
      else list.append(more);
      // From the end, those that may go; an item with data-wui-keep never does.
      const goes = items.filter((item, i) => i >= stays && !item.hasAttribute('data-wui-keep')).reverse();
      let moved = 0;
      for (const item of goes) {
        if (!all && moved >= least && list.scrollWidth <= list.clientWidth) break;
        menu.prepend(item);
        moved++;
      }
      if (!moved) more.remove();
      // What must stay does not fit in one line: it takes a second one instead of running off the screen.
      if (list.scrollWidth > list.clientWidth) list.classList.add('wui-nav-wraps');
    }
    if (had && document.activeElement !== focused) (menu.contains(focused) || !focused.isConnected ? toggle : focused).focus();
    const now = menu.children.length;
    if (now !== hidden) {
      hidden = now;
      fire(list, 'fit', { kind: 'fit', hidden, visible: items.length - hidden });
    }
  }
  const observer = new ResizeObserver(() => {
    if (list.clientWidth === width) return;
    width = list.clientWidth;
    update();
  });
  observer.observe(list);
  const stop = new AbortController();
  narrow?.addEventListener('change', update, { signal: stop.signal });
    return keep(list, 'fit', {
    element: list,
    get hidden() { return hidden; },
    update,
    dispose() {
      observer.disconnect();
      stop.abort();
      list.classList.remove('wui-nav-wraps');
      list.append(...items);
      more.remove();
      menu.remove();
      forget(list, 'fit');
    }
  });
}
