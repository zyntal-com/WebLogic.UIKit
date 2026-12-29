/**
 * What a data grid offers beyond sorting and pages, each only when the page asks for it: a filter per column, columns a
 * person shows, moves, pins and widens, totals in the foot, export, and saved views. The grid (behaviours/grid.js) owns the
 * rows; this draws around them. See docs/guide/data.md.
 */
import { copyText } from './clipboard.js';
import { anchor, h, id as newId } from './dom.js';
import { calm } from './ask.js';
import { csv, download, print, tsv } from './gridexport.js';
import { cell, pairs } from './gridcells.js';
import { cleanFilter, ends, firstLayout, inOrder, kindOf, matcher, NARROWEST, readLayout, total, typedNumber, WIDEST, width as within, writeLayout } from './gridfilter.js';
import { get, number, plain, readSort, writeSort } from './griddata.js';
import { language, t } from './text.js';

const WAYS = { sum: 'gridSum', avg: 'gridAverage', min: 'gridMin', max: 'gridMax', count: 'gridCount' };
const FORMATS = ['csv', 'json', 'copy', 'print'];
const MOST_VIEWS = 30;

export function gridTools(grid) {
  const { element, data, box, table, head, body, bar, scroller, shown, columns, state, signal, icon, say, remote, prefix } = grid;
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal });
  const byField = new Map(shown.map((column) => [column.field, column]));
  // Columns can only be moved and hidden when each has a name of its own, and the head is one row.
  const arrangeable = byField.size === shown.length && table.tHead.rows.length === 1;
  const showing = (layout) => layout.map((one) => (one.field === grid.must ? { ...one, hidden: false } : one));
  const first = showing(firstLayout(shown));
  state.layout = first.map((one) => ({ ...one }));
  state.filters = new Map();

  const all = 'filter' in data;
  const filterable = shown.filter((column) => column.th.dataset.filter !== 'false' && ('filter' in column.th.dataset || (all && column.searchable)));
  const kinds = new Map(filterable.map((column) => [column.field, kindOf(column)]));
  const listed = new Map(filterable.map((column) => {
    const own = column.th.dataset.choices ? pairs(column.th.dataset.choices) : column.looks;
    // In data-choices the second word is what is shown; in data-format it is the colour or the icon, the third the label.
    const words = [...own].map(([value, look]) => [value, column.th.dataset.choices ? look.look || value : look.label || value]);
    return [column.field, words.length ? new Map(words) : null];
  }));
  const clean = (field, text) => cleanFilter(kinds.get(field), text, listed.get(field));
  const totals = table.tHead.rows.length === 1 ? shown.filter((column) => Object.hasOwn(WAYS, column.th.dataset.total ?? '')) : [];

  const nodes = []; // everything added, to take away again
  const button = (label, name, attributes = {}) => h('button', { type: 'button', class: `wui-button wui-line wui-icon-${name}`, ...attributes }, h('span', {}, label));
  const small = (label, name, attributes = {}) => h('button', { type: 'button', class: `wui-button wui-line wui-square wui-small wui-icon-${name}`, 'aria-label': label, title: label, ...attributes });
  const panel = (kind, label) => h('div', { class: `wui-menu wui-data-panel wui-data-${kind}`, popover: '', id: newId(kind), role: 'group', 'aria-label': label });
  const buttons = [];
  /** A button in the bar with its panel, filled when it opens. */
  function tool(kind, label, name, fill) {
    const place = panel(kind, label);
    const opener = button(label, name, { popovertarget: place.id, 'data-tool': kind });
    anchor(opener, place);
    on(place, 'beforetoggle', (event) => { if (event.newState === 'open') fill(place); });
    on(place, 'toggle', (event) => { if (event.newState === 'open') place.querySelector('input, button')?.focus(); });
    buttons.push(opener);
    box.append(place);
    nodes.push(place);
    return { place, opener };
  }
  const told = h('span', { class: 'wui-data-told', role: 'status' });
  let quiet = 0;
  const tell = (text) => {
    told.textContent = text;
    clearTimeout(quiet);
    if (text) quiet = setTimeout(() => { told.textContent = ''; }, 4000);
  };

  // ── Filters ──
  const chips = h('div', { class: 'wui-data-chips', role: 'group', 'aria-label': t('gridFilters'), hidden: true });
  const later = calm(() => grid.ask(), remote ? 300 : 120);
  const filters = filterable.length ? tool('filters', t('gridFilter'), icon('filter', 'filter'), fillFilters) : null;
  if (filters) {
    filters.opener.append(h('span', { class: 'wui-data-count', hidden: true }));
    nodes.push(chips);
  }

  function choicesOf(column) {
    if (listed.get(column.field)) return [...listed.get(column.field)];
    if (remote) return [];
    const found = new Set();
    for (const item of grid.items()) {
      const value = plain(grid.valueOf(item, column));
      if (value !== '' && !value.includes(',')) found.add(value);
      if (found.size >= 100) break;
    }
    const collator = new Intl.Collator(language(), { numeric: true });
    return [...found].sort(collator.compare).map((value) => [value, value]);
  }
  function fillFilters(place) {
    place.replaceChildren(...filterable.map((column) => {
      const kind = kinds.get(column.field);
      const kept = state.filters.get(column.field) ?? '';
      const label = column.label;
      let fields;
      if (kind === 'choices') {
        const chosen = new Set(kept.split(','));
        const options = choicesOf(column);
        // A server's column with no list of its own: typed as words separated by commas.
        fields = options.length
          ? h('div', { class: 'wui-data-choices' }, options.map(([value, words]) => h('label', {}, h('input', { type: 'checkbox', class: 'wui-box', value, checked: chosen.has(value) }), h('span', {}, words))))
          : h('input', { type: 'search', class: 'wui-input', 'aria-label': label, value: kept, maxlength: 100, autocomplete: 'off' });
      } else if (kind === 'text') fields = h('input', { type: 'search', class: 'wui-input', 'aria-label': label, value: kept, maxlength: 100, autocomplete: 'off' });
      else {
        const values = ends(kept);
        fields = h('div', { class: 'wui-data-range' }, ['gridFrom', 'gridTo'].map((word, end) => h('label', {}, h('span', {}, t(word)),
          h('input', { class: 'wui-input', type: kind === 'date' ? 'date' : 'text', inputmode: kind === 'number' ? 'decimal' : null, 'aria-label': `${label}, ${t(word)}`, value: values[end], autocomplete: 'off', 'data-end': end }))));
      }
      return h('fieldset', { 'data-field': column.field }, h('legend', {}, label), fields);
    }), h('button', { type: 'button', class: 'wui-button wui-plain wui-small', 'data-tool': 'unfilter' }, t('gridClearFilters')));
  }
  /** Reads one column's fields into the state; true when that changed what is asked. */
  function readField(set) {
    const { field } = set.dataset;
    const kind = kinds.get(field);
    const boxes = [...set.querySelectorAll('input[type="checkbox"]')];
    let text;
    if (boxes.length) text = boxes.filter((one) => one.checked).map((one) => one.value).join(',');
    else if (kind === 'number' || kind === 'date') {
      const values = [...set.querySelectorAll('[data-end]')].map((input) => {
        const value = kind === 'number' ? typedNumber(input.value) : input.value;
        if (input.value.trim() !== '' && value === '') input.setAttribute('aria-invalid', 'true');
        else input.removeAttribute('aria-invalid');
        return value;
      });
      text = values.join('..');
    } else text = set.querySelector('input').value;
    const next = clean(field, text);
    if (next === (state.filters.get(field) ?? '')) return false;
    if (next) state.filters.set(field, next);
    else state.filters.delete(field);
    return true;
  }
  function unfilter(field) {
    later.cancel();
    if (field === undefined) state.filters.clear();
    else state.filters.delete(field);
    grid.ask();
  }
  if (filters) {
    const typed = ({ target }) => {
      const set = target.closest('fieldset[data-field]');
      if (!set) return;
      const now = target.type === 'checkbox' || target.type === 'date';
      if (!readField(set)) return;
      if (now) {
        later.cancel();
        grid.ask();
      } else later();
    };
    on(filters.place, 'input', typed);
    on(filters.place, 'change', typed);
    on(filters.place, 'keydown', (event) => {
      if (event.key !== 'Enter' || event.target.localName !== 'input') return;
      event.preventDefault(); // a grid inside a form must not send it
      later.cancel();
      grid.ask();
    });
    on(filters.place, 'click', (event) => {
      if (!event.target.closest('[data-tool="unfilter"]')) return;
      unfilter();
      fillFilters(filters.place);
      filters.place.querySelector('input')?.focus();
    });
    on(chips, 'click', (event) => {
      const chip = event.target.closest('button');
      if (!chip) return;
      const at = [...chips.children].indexOf(chip);
      unfilter(chip.dataset.field);
      (chips.children[Math.min(at, chips.children.length - 1)] ?? filters.opener).focus();
    });
  }
  const localNumber = (text) => (text === '' ? '' : Number(text).toLocaleString(language(), { maximumFractionDigits: 20 }));
  function said(field, value) {
    const kind = kinds.get(field);
    if (kind === 'choices') return value.split(',').map((one) => listed.get(field)?.get(one) ?? one).join(', ');
    if (kind === 'text') return value;
    const [from, to] = ends(value).map((one) => (kind === 'number' ? localNumber(one) : one));
    return from && to ? `${from} – ${to}` : from ? `${t('gridFrom')} ${from}` : `${t('gridTo')} ${to}`;
  }
  let drawnChips = '';
  function drawChips() {
    if (!filters) return;
    const count = filters.opener.querySelector('.wui-data-count');
    count.hidden = !state.filters.size;
    count.textContent = String(state.filters.size);
    chips.hidden = !state.filters.size;
    const now = JSON.stringify([...state.filters]);
    if (now === drawnChips) return;
    drawnChips = now;
    chips.replaceChildren(...[...state.filters].map(([field, value]) => {
      const words = `${byField.get(field).label}: ${said(field, value)}`;
      return h('button', { type: 'button', class: 'wui-button wui-soft wui-small wui-data-chip wui-icon-close', 'data-field': field, 'aria-label': `${t('gridRemoveFilter')}: ${words}` }, h('span', {}, words));
    }));
  }

  // ── Columns ──
  const handles = new Map();
  const layoutOf = (column) => state.layout.find((one) => one.field === column.field);
  const visible = () => (arrangeable ? inOrder(state.layout).filter((one) => !one.hidden).map((one) => byField.get(one.field)) : shown);
  const hidden = () => (arrangeable ? state.layout.filter((one) => one.hidden).length : 0);
  const columnsTool = 'columns' in data && arrangeable ? tool('columns', t('gridColumns'), icon('columns', 'columns'), fillColumns) : null;

  function fillColumns(place) {
    const held = place.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    const order = inOrder(state.layout);
    const left = order.filter((one) => !one.hidden).length;
    place.replaceChildren(...order.map((one, at) => {
      const column = byField.get(one.field);
      const label = column.label || t('gridActions');
      const key = (what) => `${what} ${one.field}`;
      const act = (what, words, name, attributes) => small(`${label}: ${words}`, name, { 'data-key': key(what), 'data-act': what, 'data-field': one.field, ...attributes });
      return h('div', { class: 'wui-data-columnrow', role: 'group', 'aria-label': label },
        h('label', {}, h('input', { type: 'checkbox', class: 'wui-box', checked: !one.hidden, disabled: !one.hidden && (left < 2 || one.field === grid.must), 'data-key': key('show'), 'data-field': one.field }), h('span', {}, label)),
        act('earlier', t('gridEarlier'), 'up', { 'aria-disabled': order[at - 1]?.pin === one.pin ? null : 'true' }),
        act('later', t('gridLater'), 'down', { 'aria-disabled': order[at + 1]?.pin === one.pin ? null : 'true' }),
        act('start', t('gridPinStart'), 'alignstart', { 'aria-pressed': String(one.pin === 'start') }),
        act('end', t('gridPinEnd'), 'alignend', { 'aria-pressed': String(one.pin === 'end') }));
    }), h('button', { type: 'button', class: 'wui-button wui-plain wui-small', 'data-act': 'reset', 'data-key': 'reset' }, t('gridReset')));
    if (held) place.querySelector(`[data-key="${CSS.escape(held)}"]`)?.focus();
  }
  function arranged() {
    grid.rearranged();
    if (columnsTool?.place.matches(':popover-open')) fillColumns(columnsTool.place);
  }
  if (columnsTool) {
    on(columnsTool.place, 'change', ({ target }) => {
      const one = state.layout.find((other) => other.field === target.dataset.field);
      if (!one) return;
      one.hidden = !target.checked;
      arranged();
    });
    on(columnsTool.place, 'click', (event) => {
      const go = event.target.closest('button[data-act]');
      if (!go || go.getAttribute('aria-disabled') === 'true') return;
      const { act, field } = go.dataset;
      const at = state.layout.findIndex((one) => one.field === field);
      const one = state.layout[at];
      if (act === 'reset') state.layout = first.map((other) => ({ ...other }));
      else if (act === 'start' || act === 'end') one.pin = one.pin === act ? '' : act;
      else {
        const order = inOrder(state.layout);
        const other = state.layout.indexOf(order[order.indexOf(one) + (act === 'earlier' ? -1 : 1)]);
        [state.layout[at], state.layout[other]] = [state.layout[other], one];
      }
      arranged();
    });
    for (const column of shown) {
      if (column.type === 'actions') continue;
      const handle = h('span', { class: 'wui-data-resize', role: 'separator', 'aria-orientation': 'vertical', tabindex: '0', 'aria-label': `${t('gridWidth')}: ${column.label}`, 'aria-valuemin': NARROWEST, 'aria-valuemax': WIDEST, 'aria-valuenow': NARROWEST });
      column.th.append(handle);
      handles.set(handle, column);
    }
  }
  const rtl = () => getComputedStyle(table).direction === 'rtl';
  const widthOf = (column) => layoutOf(column).width || column.th.offsetWidth;
  function widen(column, to) {
    layoutOf(column).width = to && within(to);
    place();
    measure(column);
  }
  function measure(column) {
    for (const [handle, one] of handles) if (one === column) handle.setAttribute('aria-valuenow', String(within(widthOf(one))));
  }
  let pull = null;
  on(head, 'focusin', ({ target }) => { if (handles.has(target)) measure(handles.get(target)); });
  on(head, 'pointerdown', (event) => {
    const column = handles.get(event.target);
    if (!column || event.button) return;
    event.preventDefault();
    event.target.setPointerCapture(event.pointerId);
    pull = { column, x: event.clientX, from: widthOf(column), way: rtl() ? -1 : 1 };
  });
  on(head, 'pointermove', (event) => { if (pull) widen(pull.column, pull.from + (event.clientX - pull.x) * pull.way); });
  for (const type of ['pointerup', 'pointercancel']) {
    on(head, type, () => {
      if (!pull) return;
      pull = null;
      grid.keep();
    });
  }
  on(head, 'dblclick', ({ target }) => {
    if (!handles.has(target)) return;
    widen(handles.get(target), 0);
    grid.keep();
  });
  on(head, 'keydown', (event) => {
    const column = handles.get(event.target);
    if (!column) return;
    const step = { ArrowLeft: -16, ArrowRight: 16 }[event.key];
    if (step) widen(column, widthOf(column) + step * (rtl() ? -1 : 1));
    else if (event.key === 'Home') widen(column, 0);
    else return;
    event.preventDefault();
    grid.keep();
  });

  // ── Totals ──
  let foot = null;
  let footRow = null;
  const footCells = [];
  const madeFoot = totals.length && !table.tFoot;
  if (totals.length) {
    foot = table.tFoot ?? table.appendChild(h('tfoot', { role: 'rowgroup' }));
    footRow = h('tr', { class: 'wui-data-totals', role: 'row' }, [...head.cells].map((th) => {
      const column = shown.find((one) => one.th === th);
      const td = h('td', { role: 'cell', class: column && ['number', 'money'].includes(column.type) ? 'wui-end' : null, 'data-label': column?.label || null });
      if (column) footCells[column.index] = td;
      return td;
    }));
    foot.append(footRow);
  }
  function drawTotals(view) {
    if (!footRow) return;
    let any = false;
    for (const column of shown) {
      const way = column.th.dataset.total;
      const td = footCells[column.index];
      let content = null;
      if (totals.includes(column)) {
        // With a server the browser has one page: only the server knows the totals.
        const value = remote ? number(get(state.totals ?? {}, column.field)) : total(view, column, way, grid.valueOf);
        if (value !== null && Number.isFinite(value) && (remote || view.length)) {
          const as = way === 'count' ? { ...column, type: 'number', format: '0' } : { ...column, type: column.type === 'money' ? 'money' : 'number' };
          content = [h('small', {}, t(WAYS[way])), ' ', cell({ ...as, colors: null, field: 'total' }, { total: value })];
          any = true;
        }
      }
      td.replaceChildren(...(content ?? []));
    }
    const word = visible().find((column) => !totals.includes(column));
    if (word && any) footCells[word.index].append(h('strong', {}, t('gridTotal')));
    footRow.hidden = !any;
  }

  // ── Putting the cells where the layout says ──
  let touched = false;
  const rowsNow = () => [
    { tr: head, at: (column) => column.th },
    ...[...body.rows].map((tr) => ({ tr, item: grid.itemOf(tr) })).filter(({ tr, item }) => item && item.tr === tr).map(({ tr, item }) => ({ tr, at: (column) => item.cells[column.index] })),
    ...(footRow ? [{ tr: footRow, at: (column) => footCells[column.index] }] : [])
  ];
  function place() {
    if (!touched && writeLayout(state.layout) === writeLayout(first) && state.layout.every((one) => !one.pin && !one.width && !one.hidden)) return;
    if (!arrangeable) return;
    touched = true;
    const order = inOrder(state.layout).map((one) => ({ one, column: byField.get(one.field) }));
    const rows = rowsNow();
    for (const { tr, at } of rows) {
      const mine = order.map(({ column }) => at(column)).filter(Boolean);
      const others = [...tr.cells].filter((td) => !mine.includes(td));
      const want = [...others.filter((td) => !td.classList.contains('wui-data-end-cell')), ...mine, ...others.filter((td) => td.classList.contains('wui-data-end-cell'))];
      if (want.some((td, i) => tr.cells[i] !== td)) tr.append(...want);
      for (const { one, column } of order) {
        const td = at(column);
        if (!td) continue;
        td.classList.toggle('wui-data-off', one.hidden);
        td.classList.toggle('wui-data-sized', Boolean(one.width));
        for (const side of ['width', 'minWidth', 'maxWidth']) td.style[side] = one.width ? `${one.width}px` : '';
      }
    }
    // When every column has a width, the table is as wide as they are together, not stretched to its place.
    table.classList.toggle('wui-data-allsized', order.every(({ one }) => one.hidden || one.width));
    for (const note of body.querySelectorAll(':scope > .wui-data-note > td, :scope > .wui-data-detail > td, :scope > .wui-data-group > td')) note.colSpan = grid.width();
    pin(rows);
  }
  /** Pinned columns stay at their side while the others are scrolled. */
  function pin(rows = rowsNow()) {
    for (const { tr } of rows) {
      for (const td of tr.cells) {
        td.classList.remove('wui-data-pin', 'wui-data-pin-last', 'wui-data-pin-first');
        td.style.insetInlineStart = td.style.insetInlineEnd = '';
      }
    }
    const cells = [...head.cells];
    const where = (side) => cells.flatMap((th, i) => (shown.some((column) => column.th === th && layoutOf(column).pin === side && !layoutOf(column).hidden) ? [i] : []));
    const [start, end] = [where('start'), where('end')];
    // The checkbox and the arrow before the columns stay along with those at the start.
    if (start.length) start.unshift(...cells.flatMap((th, i) => (i < start[0] && !shown.some((column) => column.th === th) && th.offsetWidth ? [i] : [])));
    const widths = (list) => list.map((i) => cells[i].offsetWidth);
    const [startWidths, endWidths] = [widths(start), widths(end)];
    // Pins that would cover most of a narrow place are let go.
    if ([...startWidths, ...endWidths].reduce((sum, one) => sum + one, 0) > scroller.clientWidth * 0.7) return;
    const apply = (list, sizes, side, edge) => {
      let at = 0;
      list.forEach((i, n) => {
        for (const { tr } of rows) {
          const td = tr.cells[i];
          if (!td) continue;
          td.classList.add('wui-data-pin');
          td.style[side] = `${at}px`;
          if (n === list.length - 1) td.classList.add(edge);
        }
        at += sizes[n];
      });
    };
    apply(start, startWidths, 'insetInlineStart', 'wui-data-pin-last');
    apply([...end].reverse(), [...endWidths].reverse(), 'insetInlineEnd', 'wui-data-pin-first');
  }

  // ── Export ──
  const formats = 'export' in data ? (data.export.trim() ? data.export.split(/[\s,]+/).filter((one) => FORMATS.includes(one)) : FORMATS) : [];
  const WORDS = { csv: ['gridCsv', 'download'], json: ['gridJson', 'braces'], copy: ['gridCopy', 'copy'], print: ['gridPrint', 'print'] };
  const exporter = formats.length ? tool('export', t('gridExport'), icon('export', 'download'), (place) => {
    place.replaceChildren(...formats.map((format) => h('button', { type: 'button', class: `wui-button wui-plain wui-neutral wui-icon-${WORDS[format][1]}`, 'data-format': format }, t(WORDS[format][0]))));
  }) : null;
  const exported = () => visible().filter((column) => !['actions', 'picture'].includes(column.type));
  const raw = (item, column) => {
    if (['badge', 'icon'].includes(column.type)) return grid.wordsOf(item, column);
    const value = item.record ? get(item.record, column.field) : grid.valueOf(item, column);
    if (!item.record && ['number', 'money', 'progress'].includes(column.type) && /^-?\d+(\.\d+)?$/.test(value)) return Number(value);
    return value ?? '';
  };
  const printed = (item, column) => {
    if (['badge', 'icon'].includes(column.type)) return grid.wordsOf(item, column);
    // An avatar's initials and a progress bar's own words are not part of what it says.
    if (item.record && column.type === 'avatar') return plain(raw(item, column));
    let made = item.record && cell(column, item.record);
    if (made && column.type === 'progress') made = made.querySelector('.wui-number') ?? made;
    const text = made ? made.textContent : item.cells[column.index]?.textContent.trim();
    return text || String(raw(item, column));
  };
  let busy = false;
  async function send(format) {
    if (busy) return;
    busy = true;
    try {
      if (remote) tell(t('loading'));
      const { list, cut } = await grid.gather();
      if (signal.aborted) return;
      const chosen = exported();
      const labels = chosen.map((column) => column.label);
      const rows = () => list.map((item) => chosen.map((column) => plain(raw(item, column))));
      const file = `${(data.exportName || grid.name).replace(/[^\p{L}\p{N}_-]+/gu, '-')}.${format}`;
      // A mark at the start, so that a spreadsheet reads æ, ø and å.
      if (format === 'csv') download(file, 'text/csv;charset=utf-8', '\ufeff' + csv([labels, ...rows()], data.csvSeparator === ';' ? ';' : ','));
      else if (format === 'json') download(file, 'application/json', JSON.stringify(list.map((item) => Object.fromEntries(chosen.map((column) => [column.field, raw(item, column)]))), null, 2));
      else if (format === 'print') print(grid.caption, labels, list.map((item) => chosen.map((column) => printed(item, column))));
      let done = '';
      if (format === 'copy') {
        try {
          await copyText(tsv([labels, ...rows()]));
          done = t('copied');
        } catch {
          done = t('notCopied');
        }
      }
      tell(cut ? say('gridOnlyFirst', { n: list.length }) : done);
    } catch (error) {
      if (signal.aborted) return;
      console.warn('wui: the rows could not be loaded.', error);
      tell(t('notLoaded'));
    } finally {
      busy = false;
    }
  }
  if (exporter) {
    on(exporter.place, 'click', (event) => {
      const go = event.target.closest('button[data-format]');
      if (!go) return;
      exporter.place.hidePopover();
      exporter.opener.focus();
      send(go.dataset.format);
    });
  }

  // ── Views ──
  /** Everything that says how the table is looked at, as one text: for a link and for a saved view. */
  function writeView() {
    const view = new URLSearchParams();
    if (state.q) view.set('q', state.q);
    view.set('sort', writeSort(state.sort));
    view.set('size', String(state.size));
    if (state.group) view.set('group', state.group);
    if (arrangeable) view.set('cols', writeLayout(state.layout));
    for (const [field, value] of state.filters) view.set(`f.${field}`, value);
    return view.toString();
  }
  function readFilters(query, start = '') {
    state.filters.clear();
    for (const column of filterable) {
      const value = clean(column.field, query.get(`${start}f.${column.field}`) ?? '');
      if (value) state.filters.set(column.field, value);
    }
  }
  /** A view from a link or from storage: only what is known is taken. */
  function readView(text) {
    const view = new URLSearchParams(String(text).slice(0, 8000));
    grid.restore(view);
    readFilters(view);
    readKept(view.get('cols'));
  }
  /** Columns from a link or from storage: only where there is a Columns button to bring a hidden one back. */
  function readKept(cols) {
    state.layout = columnsTool ? showing(readLayout(cols, first)) : first.map((one) => ({ ...one }));
  }
  const link = (view) => {
    const url = new URL(location.href);
    for (const key of [...url.searchParams.keys()]) {
      if (['q', 'sort', 'size', 'page', 'view'].some((name) => key === prefix + name) || key.startsWith(`${prefix}f.`)) url.searchParams.delete(key);
    }
    url.searchParams.set(`${prefix}view`, view);
    return url.href;
  };
  const store = 'views' in data ? `wui-grid-views-${data.views || data.remember || grid.name}` : null;
  let memory = [];
  const saved = () => {
    try {
      const kept = JSON.parse(localStorage.getItem(store) || '[]');
      return Array.isArray(kept) ? kept.filter((one) => typeof one?.name === 'string' && typeof one.view === 'string').slice(0, MOST_VIEWS) : [];
    } catch {
      return memory; // no storage: the views last as long as the page
    }
  };
  const save = (list) => {
    memory = list;
    try { localStorage.setItem(store, JSON.stringify(list)); } catch { /* private window */ }
  };
  const views = store ? tool('views', t('gridViews'), icon('views', 'bookmark'), fillViews) : null;
  function fillViews(place) {
    const list = saved();
    const input = h('input', { type: 'text', class: 'wui-input', 'aria-label': t('gridViewName'), placeholder: t('gridViewName'), maxlength: 60, autocomplete: 'off' });
    place.replaceChildren(
      ...(list.length ? list.map((one, at) => h('div', { class: 'wui-data-viewrow', role: 'group', 'aria-label': one.name },
        h('button', { type: 'button', class: 'wui-button wui-plain wui-neutral', 'data-view': 'open', 'data-at': at }, h('bdi', {}, one.name)),
        small(`${t('gridCopyLink')}: ${one.name}`, 'link', { 'data-view': 'link', 'data-at': at }),
        small(`${t('gridDeleteView')}: ${one.name}`, 'trash', { 'data-view': 'delete', 'data-at': at })))
        : [h('p', { class: 'wui-muted' }, t('gridNoViews'))]),
      h('div', { class: 'wui-data-viewsave' }, input, h('button', { type: 'button', class: 'wui-button wui-small', 'data-view': 'save' }, t('gridSaveView'))),
      h('button', { type: 'button', class: 'wui-button wui-plain wui-small wui-icon-link', 'data-view': 'here' }, t('gridCopyLink')));
  }
  async function copyLink(view) {
    try {
      await copyText(link(view));
      tell(t('copied'));
    } catch {
      tell(t('notCopied'));
    }
  }
  function saveView() {
    const input = views.place.querySelector('input');
    const name = input.value.trim().slice(0, 60);
    if (!name) return input.focus();
    // The same name again replaces the view.
    save([...saved().filter((one) => one.name !== name), { name, view: writeView() }].slice(-MOST_VIEWS));
    fillViews(views.place);
    views.place.querySelector('input').focus();
  }
  if (views) {
    on(views.place, 'click', (event) => {
      const go = event.target.closest('button[data-view]');
      if (!go) return;
      const list = saved();
      const one = list[go.dataset.at];
      switch (go.dataset.view) {
        case 'save': saveView(); break;
        case 'here': copyLink(writeView()); break;
        case 'link': if (one) copyLink(one.view); break;
        case 'delete':
          save(list.filter((_, at) => at !== Number(go.dataset.at)));
          fillViews(views.place);
          views.place.querySelector('input').focus();
          break;
        case 'open':
          if (!one) return;
          views.place.hidePopover();
          views.opener.focus();
          later.cancel();
          readView(one.view);
          grid.show();
          break;
      }
    });
    on(views.place, 'keydown', (event) => {
      if (event.key !== 'Enter' || event.target.localName !== 'input') return;
      event.preventDefault();
      saveView();
    });
  }

  // ── In the bar ──
  if (buttons.length) {
    const tools = h('div', { class: 'wui-data-tools' }, grid.sortButton, buttons, told);
    bar.append(tools);
    nodes.push(tools);
    if (filters) bar.after(chips);
  }

  return {
    filterable, hidden, visible, readFilters, readKept, readView, writeView,
    /** The tests the filters put to a row. */
    tests: () => [...state.filters].map(([field, value]) => matcher(byField.get(field), kinds.get(field), value, grid.valueOf, grid.wordsOf)),
    draw(view) {
      drawChips();
      drawTotals(view);
      place();
    },
    fit: () => { if (touched) pin(); },
    destroy(items) {
      later.cancel();
      clearTimeout(quiet);
      document.querySelector('body > .wui-data-print')?.remove();
      if (touched) {
        for (const item of items) {
          if (!item.tr) continue;
          item.tr.append(...item.cells.filter(Boolean));
          for (const td of item.tr.cells) {
            td.classList.remove('wui-data-off', 'wui-data-sized', 'wui-data-pin', 'wui-data-pin-first', 'wui-data-pin-last');
            td.removeAttribute('style');
          }
        }
        for (const column of shown) {
          column.th.classList.remove('wui-data-off', 'wui-data-sized', 'wui-data-pin', 'wui-data-pin-first', 'wui-data-pin-last');
          for (const side of ['width', 'minWidth', 'maxWidth', 'insetInlineStart', 'insetInlineEnd']) column.th.style[side] = '';
          if (!column.th.style.length) column.th.removeAttribute('style');
        }
      }
      table.classList.remove('wui-data-allsized');
      for (const handle of handles.keys()) handle.remove();
      footRow?.remove();
      if (madeFoot) foot.remove();
      nodes.forEach((node) => node.remove());
    }
  };
}
