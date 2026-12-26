/** data-wui="fit" on a row of links: the ones without room move into a "More" menu, and come back when there is room. */
import { anchor, h, id } from '../shared/dom.js';
import { t } from '../shared/text.js';

export function start(list) {
  const items = [...list.children];
  const menu = h('div', { popover: 'auto', id: id('more'), class: 'wui-menu' });
  const more = h('li', {}, h('button', { type: 'button', class: 'wui-button wui-plain wui-neutral', popovertarget: menu.id }, t('more')));
  anchor(more.firstChild, menu);
  list.classList.add('wui-nav-fit');
  list.after(menu);
  let last = -1;
  const fit = () => {
    const focused = document.activeElement;
    const had = list.contains(focused) || menu.contains(focused);
    list.append(...items);
    more.remove();
    if (list.scrollWidth > list.clientWidth) {
      list.append(more);
      for (let i = items.length - 1; i > 0 && list.scrollWidth > list.clientWidth; i--) menu.prepend(items[i]);
    }
    if (had && document.activeElement !== focused) (menu.contains(focused) || !focused.isConnected ? more.firstChild : focused).focus();
  };
  const observer = new ResizeObserver(() => {
    if (list.clientWidth === last) return;
    last = list.clientWidth;
    fit();
  });
  observer.observe(list);
  return () => {
    observer.disconnect();
    list.append(...items);
    more.remove();
    menu.remove();
  };
}
