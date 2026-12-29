/**
 * data-wui="tabs" on .wui-tabs with <a href="#section">: links to sections without a script, real tabs with it.
 * With links to other pages they stay links: the one with aria-current is brought into view (the row moves, never the
 * page), and data-wui-more="left right" names the edges where the row goes on, which fade.
 */
import { tabs } from '../shared/tabs.js';

function links(list) {
  let shown = '';
  let current = null;
  /** Which edges cut something off; counted from where the tabs stand, so a right-to-left row needs nothing of its own. */
  function mark() {
    const box = list.getBoundingClientRect();
    const boxes = [...list.children].map((one) => one.getBoundingClientRect()).filter((one) => one.width);
    const more = [boxes.some((one) => one.left < box.left - 1) && 'left', boxes.some((one) => one.right > box.right + 1) && 'right'].filter(Boolean).join(' ');
    if (!more) delete list.dataset.wuiMore;
    else if (list.dataset.wuiMore !== more) list.dataset.wuiMore = more;
  }
  /** Only when the row or the current tab has changed, so a row somebody has moved stays where it is. */
  function draw() {
    const now = list.querySelector('[aria-current]:not([aria-current="false"])');
    const size = `${list.clientWidth} ${list.scrollWidth}`;
    if (now && list.clientWidth && (now !== current || size !== shown)) {
      const [tab, box] = [now.getBoundingClientRect(), list.getBoundingClientRect()];
      list.scrollBy({ left: tab.x + tab.width / 2 - box.x - box.width / 2, behavior: 'instant' });
    }
    [current, shown] = [now, size];
    mark();
  }
  const stop = new AbortController();
  list.addEventListener('scroll', mark, { signal: stop.signal, passive: true });
  const sized = new ResizeObserver(draw); // also when a font has come, or a closed window around it opens
  const watch = () => [list, ...list.children].forEach((one) => sized.observe(one));
  const changed = new MutationObserver(() => { watch(); draw(); });
  changed.observe(list, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-current'] });
  watch();
  draw();
  return () => {
    stop.abort();
    sized.disconnect();
    changed.disconnect();
    delete list.dataset.wuiMore;
  };
}

export function start(list) {
  const made = tabs(list);
  return made ? () => made.dispose() : links(list);
}
