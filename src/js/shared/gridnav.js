/**
 * The keys of a data grid that is an ARIA grid (cells that are edited, or tree rows): one Tab stop, arrows from cell to cell,
 * Enter or F2 into a cell, Escape out of it.
 */
const WIDGETS = 'button:not([disabled]), a[href], input:not([type="hidden"]):not([disabled]), select, textarea, [tabindex]';

export function gridNav(grid) {
  const { table, signal } = grid;
  let at = { key: null, column: 0 }; // the row and the place in it that Tab comes to
  let inside = null; // the cell somebody went into

  const rows = () => [...table.tHead.rows, ...[...table.tBodies[0].rows].filter((tr) => !tr.matches('.wui-data-ghost, .wui-data-detail'))].filter((tr) => tr.getClientRects().length);
  const cellsOf = (tr) => [...tr.cells].filter((td) => td.getClientRects().length);
  const widgets = (cell) => [...cell.querySelectorAll(WIDGETS)].filter((one) => !one.closest('.wui-data-edit') && !one.matches('.wui-data-twist'));
  /** A cell with one control in it gives that control the focus; any other cell takes it itself. */
  const target = (cell) => {
    const found = widgets(cell);
    return found.length === 1 && !grid.editable(cell) ? found[0] : cell;
  };
  const keyOf = (tr) => (tr.parentElement === table.tHead ? '#head' : grid.itemOf(tr)?.key ?? `#${tr.querySelector('[data-group]')?.dataset.group ?? ''}`);

  function place(cell, focus) {
    const tr = cell.parentElement;
    at = { key: keyOf(tr), column: cellsOf(tr).indexOf(cell) };
    for (const one of table.querySelectorAll('tr > [tabindex="0"], tr > * [tabindex="0"]')) if (!one.closest('.wui-data-edit')) one.tabIndex = -1;
    const to = target(cell);
    to.tabIndex = 0;
    if (focus) to.focus();
  }

  /** After a drawing: every cell is out of the Tab order but the one that was current. */
  function refresh(focus) {
    inside = null;
    const list = rows();
    for (const tr of list) {
      for (const cell of tr.cells) {
        cell.tabIndex = -1;
        for (const one of widgets(cell)) one.tabIndex = -1;
      }
    }
    if (!list.length) return;
    const tr = list.find((one) => keyOf(one) === at.key) || list.find((one) => one.parentElement !== table.tHead) || list[0];
    const cells = cellsOf(tr);
    const cell = cells[Math.min(Math.max(0, at.column), cells.length - 1)];
    if (cell) place(cell, focus);
  }

  table.addEventListener('focusin', ({ target: from }) => {
    const cell = from.closest('th, td');
    if (!cell || cell.closest('table') !== table || cell.closest('.wui-data-detail, tfoot')) return;
    if (inside && inside !== cell) refresh(false);
    place(cell, false);
  }, { signal });

  table.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.target.closest('.wui-data-edit, .wui-data-detail')) return;
    const cell = event.target.closest('th, td');
    if (!cell || cell.closest('table') !== table) return;
    const { key } = event;
    if (inside) {
      if (key === 'Escape') {
        event.preventDefault();
        refresh(false);
        place(cell, true);
      }
      return;
    }
    // A field somebody types in keeps its own keys.
    if (event.target.matches('input:not([type="checkbox"]), select, textarea')) return;
    const list = rows();
    const tr = cell.parentElement;
    const row = list.indexOf(tr);
    const cells = cellsOf(tr);
    const column = cells.indexOf(cell);
    const rtl = getComputedStyle(table).direction === 'rtl';
    const across = key === 'ArrowLeft' ? (rtl ? 1 : -1) : key === 'ArrowRight' ? (rtl ? -1 : 1) : 0;
    const item = grid.itemOf(tr);
    // In a tree the arrows open and close the row on its own cell.
    if (across && item && cell.classList.contains('wui-data-node') && item.kids && item.open !== across > 0) {
      event.preventDefault();
      return grid.twist(item, across > 0);
    }
    let to = null;
    if (across) to = cells[column + across];
    else if (key === 'ArrowUp' || key === 'ArrowDown') {
      const next = list[row + (key === 'ArrowUp' ? -1 : 1)];
      if (next) to = cellsOf(next)[Math.min(column, cellsOf(next).length - 1)];
    } else if (key === 'Home' || key === 'End') {
      const next = event.ctrlKey || event.metaKey ? list[key === 'Home' ? 0 : list.length - 1] : tr;
      to = cellsOf(next).at(key === 'Home' ? 0 : -1);
    } else if ((key === 'Enter' || key === 'F2') && event.target === cell) {
      event.preventDefault();
      if (grid.editable(cell)) return grid.edit(cell);
      const found = widgets(cell);
      if (!found.length) return;
      inside = cell;
      for (const one of found) one.tabIndex = 0;
      return found[0].focus();
    } else if (key === 'F2' && grid.editable(cell)) {
      event.preventDefault();
      return grid.edit(cell);
    } else return;
    event.preventDefault();
    if (to) place(to, true);
  }, { signal });

  return { refresh, place };
}
