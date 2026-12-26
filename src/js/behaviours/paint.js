/** data-wui="paint" around checkboxes: press one and pull over the others to do the same to them, such as the hours of a day. */
import { follow } from '../shared/dom.js';

export function start(holder) {
  const stop = new AbortController();
  const on = (target, type, handler, more = {}) => target.addEventListener(type, handler, { signal: stop.signal, ...more });
  let value = null;
  let used = false;
  const changed = new Set();
  const boxAt = (x, y) => document.elementFromPoint(x, y)?.closest('label')?.querySelector('input[type="checkbox"]');
  const mark = (box) => {
    if (!box || !holder.contains(box) || box.matches(':disabled') || box.checked === value) return;
    box.checked = value;
    if (!changed.delete(box)) changed.add(box); // there and back again is no change
    box.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const way = follow((x, y) => mark(boxAt(x, y)));
  on(holder, 'pointerdown', (event) => {
    const box = boxAt(event.clientX, event.clientY);
    if (event.button !== 0 || !box || !holder.contains(box) || box.matches(':disabled')) return;
    event.preventDefault();
    value = !box.checked;
    used = true;
    box.focus({ preventScroll: true });
    mark(box);
    way.begin(event);
    holder.setPointerCapture(event.pointerId);
  });
  for (const type of ['pointermove', 'pointerup']) on(holder, type, (event) => value !== null && way.move(event));
  on(holder, 'lostpointercapture', () => {
    value = null;
    const all = [...changed];
    changed.clear();
    all.forEach((box) => box.dispatchEvent(new Event('change', { bubbles: true }))); // when all are done, from those that did
  });
  on(holder, 'click', (event) => {
    if (used && event.detail) event.preventDefault(); // the press has done it; the keyboard's click (detail 0) goes through
    used = false;
  }, { capture: true });
  return () => stop.abort();
}
