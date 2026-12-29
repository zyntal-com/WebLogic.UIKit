/**
 * Dragging the rows of a data grid into order, by mouse, finger or keys. The row that moves stays where it is in the page
 * and its neighbours step over it, so that the handle keeps the pointer and the focus.
 */
import { t } from './text.js';

export function gridMove(grid) {
  const { box, table, signal, say, announce } = grid;
  const on = (target, type, handler, capture = false) => target.addEventListener(type, handler, { signal, capture });
  let held = null; // { tr, item, start: the siblings as they were, pointer }

  const levelOf = (tr) => Number(tr.getAttribute('aria-level') || 1);
  const dataRows = () => [...table.tBodies[0].rows].filter((tr) => !tr.matches('.wui-data-detail, .wui-data-note, .wui-data-group, .wui-data-ghost'));
  /** A row with what belongs under it: its details, and in a tree its children. */
  function block(tr) {
    const list = [tr];
    for (let next = tr.nextElementSibling; next && (next.matches('.wui-data-detail') || levelOf(next) > levelOf(tr)); next = next.nextElementSibling) list.push(next);
    return list;
  }
  /** The rows it can change places with: all, or in a tree those with the same parent. */
  const siblings = (tr) => dataRows().filter((one) => levelOf(one) === levelOf(tr) && grid.parentOf(grid.itemOf(one)) === grid.parentOf(grid.itemOf(tr)));
  const where = () => {
    const list = siblings(held.tr);
    return { list, at: list.indexOf(held.tr) };
  };
  const told = (key) => {
    const { list, at } = where();
    announce(say(key, { name: grid.rowName(held.item), at: at + 1, of: list.length }));
  };

  function step(way) {
    const { list, at } = where();
    const other = list[at + way];
    if (!other) return false;
    const mine = block(held.tr);
    if (way < 0) mine.at(-1).after(...block(other));
    else mine[0].before(...block(other));
    return true;
  }
  function begin(handle, pointer) {
    const tr = handle.closest('tr');
    const item = grid.itemOf(tr);
    if (!item || handle.getAttribute('aria-disabled') === 'true') return false;
    held = { tr, item, handle, pointer, start: where_(tr) };
    handle.setAttribute('aria-pressed', 'true');
    tr.classList.add('wui-data-moving');
    return true;
  }
  const where_ = (tr) => siblings(tr).indexOf(tr);
  function end(keep) {
    if (!held) return;
    const { tr, item, handle, start } = held;
    const { list, at } = where();
    handle.setAttribute('aria-pressed', 'false');
    tr.classList.remove('wui-data-moving');
    const moved = keep && at !== start;
    const placed = moved ? { before: list[at + 1] ? grid.itemOf(list[at + 1]) : null, after: list[at - 1] ? grid.itemOf(list[at - 1]) : null } : null;
    if (keep) told('gridPlaced');
    held = null;
    if (moved) grid.moved(item, placed, handle);
    else if (at !== start) grid.redraw();
  }

  on(box, 'pointerdown', (event) => {
    const handle = event.target.closest('.wui-data-handle');
    if (!handle || handle.closest('table') !== table || event.button || held) return;
    event.preventDefault();
    handle.focus({ preventScroll: true });
    begin(handle, event.pointerId);
  });
  on(window, 'pointermove', (event) => {
    if (!held || event.pointerId !== held.pointer) return;
    // Past the middle of a neighbour changes places with it, as often as the pointer has passed.
    for (let again = true; again;) {
      const { list, at } = where();
      const before = list[at - 1];
      const after = list[at + 1];
      const middle = (tr) => {
        const rows = block(tr);
        return (rows[0].getBoundingClientRect().top + rows.at(-1).getBoundingClientRect().bottom) / 2;
      };
      again = before && event.clientY < middle(before) ? step(-1) : after && event.clientY > middle(after) ? step(1) : false;
    }
  });
  on(window, 'pointerup', (event) => { if (held && event.pointerId === held.pointer) end(true); });
  on(window, 'pointercancel', (event) => { if (held && event.pointerId === held.pointer) end(false); });
  // Before the grid's own keys, so that the arrows move the row and not the focus.
  on(box, 'keydown', (event) => {
    const handle = event.target.closest('.wui-data-handle');
    if (!handle || handle.closest('table') !== table) return;
    if (held) {
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        if (step(event.key === 'ArrowUp' ? -1 : 1)) told('gridPlaced');
        held.tr.scrollIntoView({ block: 'nearest' });
      } else if (event.key === 'Enter' || event.key === ' ') end(true);
      else if (event.key === 'Escape') {
        end(false);
        announce(t('putBack'));
      } else if (event.key === 'Tab') return end(false);
      else return;
      event.preventDefault();
      event.stopPropagation();
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      if (begin(handle, null)) told('gridPicked');
      else announce(t('gridNoMove'));
    }
  }, true);
  on(box, 'focusout', (event) => { if (held && held.pointer === null && event.target === held.handle && !grid.drawing()) end(false); });

  return { busy: () => Boolean(held) };
}
