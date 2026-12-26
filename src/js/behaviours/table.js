/** data-wui="table" on a table with a checkbox per row: "all" in the head, Shift for a range, and a count in [data-wui-count]. */
import { keepDrawn } from '../shared/dom.js';

export function start(table) {
  const all = table.querySelector('thead input[type="checkbox"]');
  // Only what the person can see and change: nobody should delete a row that was filtered away.
  const rows = () => [...table.querySelectorAll('tbody > tr:not([hidden]) > :first-child input[type="checkbox"]')].filter((box) => !box.matches(':disabled'));
  const count = document.querySelector(`[data-wui-count="${CSS.escape(table.id)}"]`);
  let last = null;
  let shift = false;
  const show = () => {
    const boxes = rows();
    const on = boxes.filter((box) => box.checked).length;
    if (all) {
      all.checked = on > 0 && on === boxes.length;
      all.indeterminate = on > 0 && on < boxes.length;
    }
    if (count) count.textContent = String(on);
    table.dispatchEvent(new CustomEvent('wui:selection', { bubbles: true, detail: { count: on } }));
  };
  const stop = new AbortController();
  const on = (type, handler) => table.addEventListener(type, handler, { signal: stop.signal });
  on('click', (event) => { shift = event.shiftKey; });
  on('change', ({ target }) => {
    const boxes = rows();
    if (target === all) boxes.forEach((box) => { box.checked = all.checked; });
    else if (!boxes.includes(target)) return; // another control in the table
    else {
      if (shift && boxes.includes(last)) {
        const [from, to] = [boxes.indexOf(last), boxes.indexOf(target)].sort((a, b) => a - b);
        boxes.slice(from, to + 1).forEach((box) => { box.checked = target.checked; });
      }
      last = target;
    }
    shift = false;
    show();
  });
  const observer = new MutationObserver(show);
  observer.observe(table, { childList: true, subtree: true });
  keepDrawn(table, all || rows()[0], show, stop.signal);
  return () => {
    stop.abort();
    observer.disconnect();
  };
}
