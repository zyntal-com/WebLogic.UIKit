/**
 * data-wui="grid": a table that sorts, searches, pages and chooses rows. The rows are the table's own, a JSON list, or come
 * from a server a page at a time (as JSON or as <tr> HTML). Without the script it stays the table it is. See docs/guide/data.md.
 */
import { askServer, calm } from '../shared/ask.js';
import { gridEdit } from '../shared/gridedit.js';
import { gridMove } from '../shared/gridmove.js';
import { gridNav } from '../shared/gridnav.js';
import { gridRows } from '../shared/gridrows.js';
import { anchor, h, id as newId, rove } from '../shared/dom.js';
import { cell, fill, pairs, words } from '../shared/gridcells.js';
import { get, pageList, plain, readSort, store as makeStore, writeSort } from '../shared/griddata.js';
import { firstLayout, writeLayout } from '../shared/gridfilter.js';
import { gridTools } from '../shared/gridtools.js';
import { each } from '../shared/live.js';
import { clock, language, t } from '../shared/text.js';
import { wrap } from '../shared/wrap.js';

const say = (key, values = {}) => t(key).replace(/\{(\w+)\}/g, (_, name) => (typeof values[name] === 'number' ? values[name].toLocaleString(language()) : String(values[name] ?? '')));

export function start(element) {
  const table = element.matches('table') ? element : element.querySelector('table');
  const head = table?.tHead?.rows[table.tHead.rows.length - 1];
  if (!head) return;
  const data = element.dataset;
  const own = element.querySelector('script[type="application/json"]');
  const mode = data.mode === 'server' || data.mode === 'html' ? data.mode : data.src || own ? 'json' : 'rows';
  const remote = mode === 'server' || mode === 'html';
  const paging = ['pages', 'more', 'scroll', 'none'].includes(data.paging) ? data.paging : 'pages';
  const grows = paging === 'more' || paging === 'scroll';
  const keyField = data.key || 'id';
  // Editing, groups, tree rows and moving need the rows as data: a list, or a server that answers JSON.
  const records = mode === 'json' || mode === 'server';
  if (!records && ['edit', 'add', 'delete', 'group', 'grouping', 'tree', 'reorder'].some((one) => one in data)) console.warn('wui: editing, groups, trees and moving rows need a JSON list or data-mode="server".');
  const editMode = records && 'edit' in data ? (data.edit === 'window' ? 'window' : 'cell') : '';
  const adds = records && 'add' in data;
  const deletes = records && 'delete' in data;
  const parentField = mode === 'json' && data.tree ? data.tree : '';
  const reorders = records && 'reorder' in data;
  const navigates = editMode === 'cell' || Boolean(parentField);
  const cellRole = navigates ? 'gridcell' : 'cell';
  const stop = new AbortController();
  const { signal } = stop;
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal });
  const icon = (name, fallback) => {
    const asked = data['icon' + name[0].toUpperCase() + name.slice(1)];
    return /^[a-z]+$/.test(asked || '') ? asked : fallback;
  };
  const button = (label, name, attributes = {}) => h('button', { type: 'button', class: `wui-button wui-line wui-square wui-small wui-icon-${name}`, 'aria-label': label, title: label, ...attributes });

  const wrapped = wrap(element, 'table', 'wui-data');
  const { box } = wrapped;
  if (!table.id) table.id = newId('grid');
  const name = element.id || table.id;
  const hadClass = table.classList.contains('wui-table');
  table.classList.add('wui-table');

  // ── Columns, as the head describes them ──
  const headCells = [...head.cells];
  const columns = headCells.map((th, index) => {
    const d = th.dataset;
    const actions = th.querySelector('template');
    const type = d.type || (actions ? 'actions' : '');
    const label = d.label || th.textContent.trim();
    const chooser = Boolean(th.querySelector('input[type="checkbox"]'));
    return {
      th, index, type, label, chooser, actions,
      field: d.field || String(index - (headCells[0]?.querySelector('input[type="checkbox"]') ? 1 : 0)),
      format: d.format || '',
      clock: clock(table),
      looks: pairs(d.format),
      sortable: !chooser && !['actions', 'picture'].includes(type) && d.sort !== 'false' && label !== '',
      searchable: !chooser && !['actions', 'picture', 'progress'].includes(type) && d.search !== 'false',
      less: 'less' in d,
      colors: d.wuiColors,
      min: Number(d.min ?? 0),
      max: Number(d.max ?? (/^\d+$/.test(d.format || '') && type === 'progress' ? d.format : 100)),
      href: d.href, image: d.image, alt: d.alt, text: d.text,
      icon: icon('actions', 'more')
    };
  });
  const shown = columns.filter((column) => !column.chooser);
  const title = shown.find((column) => 'title' in column.th.dataset) || shown.find((column) => !['actions', 'picture', 'icon'].includes(column.type)) || shown[0];
  shown.forEach((column) => { column.first = title; });
  const fields = new Set(shown.map((column) => column.field));
  const detail = columns.some((column) => column.less);
  const chooser = columns.find((column) => column.chooser);
  const picks = Boolean(chooser) || 'select' in data;

  // ── The rows we know ──
  const isNote = (tr) => head.cells.length > 1 && tr.cells.length === 1 && tr.cells[0].colSpan > 1;
  const rows = [...(table.tBodies[0]?.rows || [])].filter((tr) => !isNote(tr));
  const body = table.tBodies[0] || table.appendChild(h('tbody'));
  let original = [...body.childNodes];
  const byRow = new WeakMap();
  const valueOf = (item, column) => {
    if (item.record) return get(item.record, column.field);
    const from = item.cells[column.index];
    if (!from) return '';
    return from.dataset.value ?? from.querySelector('time[datetime]')?.getAttribute('datetime') ?? from.textContent.trim();
  };
  const wordsOf = (item, column) => {
    if (item.record) return words(column, get(item.record, column.field)) + (column.text ? ' ' + plain(get(item.record, column.text)) : '');
    return item.cells[column.index]?.textContent.trim() ?? '';
  };
  const store = makeStore(valueOf, wordsOf);
  store.columns = shown;

  const rowTemplate = table.querySelector(':scope > template[data-row-detail]');
  const expands = detail || Boolean(rowTemplate);
  const chosen = new Set();
  const picked = new Map(); // key -> the chosen row as it was last seen, for one that a server's other page holds
  const open = new Set();
  const flash = new Set();
  const state = { q: '', sort: [], page: 1, size: 10, total: 0, phase: 'ready', matches: 0, group: records && !parentField && fields.has(data.group) ? data.group : '' };
  const firstGroup = state.group;
  let drawing = false;
  let editor = null;
  let nav = null;
  let mover = null;
  let serial = 0;
  let items = []; // the ones on the screen
  let added = []; // cells this script added to rows of the page
  let extra = 0; // columns this script added

  // ── Looks and settings ──
  const sizes = (data.sizes ?? '10 25 50 100').split(/[\s,]+/).map((size) => (size === 'all' && !remote ? 0 : parseInt(size, 10))).filter((size) => size >= 0);
  state.size = paging === 'none' && !remote ? 0 : Math.max(0, parseInt(data.pageSize ?? sizes.find((size) => size > 0) ?? 10, 10) || 0);
  if (remote && !state.size) state.size = 25;
  const initialSort = () => headCells.flatMap((th, i) => (['ascending', 'descending'].includes(th.getAttribute('aria-sort')) && columns[i].sortable ? [{ field: columns[i].field, desc: th.getAttribute('aria-sort') === 'descending' }] : []));
  state.sort = data.sort ? readSort(data.sort) : initialSort();
  const headBefore = headCells.map((th) => [th.getAttribute('aria-sort'), [...th.childNodes]]);
  const firstSize = state.size;
  const firstSort = writeSort(state.sort);

  const storage = data.remember ? `wui-grid-${data.remember}` : null;
  const known = (list) => list.filter((one) => columns.some((column) => column.field === one.field && column.sortable));
  let keptLayout = null;
  const takeSize = (value) => {
    const size = parseInt(value, 10);
    if (sizes.includes(size) && paging !== 'none') state.size = size;
  };
  if (storage) {
    try {
      const kept = JSON.parse(localStorage.getItem(storage) || 'null');
      if (kept) {
        if (typeof kept.sort === 'string') state.sort = known(readSort(kept.sort));
        takeSize(kept.size);
        if (typeof kept.cols === 'string') keptLayout = kept.cols;
      }
    } catch { /* no storage, or something else under the name */ }
  }
  const inAddress = data.url === 'history' || data.url === 'replace' || data.url === '';
  const prefix = data.urlPrefix || '';
  const fromAddress = () => {
    const query = new URLSearchParams(location.search);
    if (query.has(prefix + 'sort')) state.sort = known(readSort(query.get(prefix + 'sort')));
    state.q = data.search === 'off' ? '' : (query.get(prefix + 'q') || '').slice(0, 200);
    state.page = Math.max(1, parseInt(query.get(prefix + 'page'), 10) || 1);
    if (query.has(prefix + 'size')) takeSize(query.get(prefix + 'size'));
    tools?.readFilters(query, prefix);
  };

  function keep(push, remember = true) {
    if (storage && remember) {
      const cols = writeLayout(state.layout);
      try { localStorage.setItem(storage, JSON.stringify({ sort: writeSort(state.sort), size: state.size, ...(cols !== writeLayout(firstLayout(shown)) && { cols }) })); } catch { /* private window */ }
    }
    if (!inAddress) return;
    const url = new URL(location.href);
    const put = (key, value, usual) => (value === usual ? url.searchParams.delete(prefix + key) : url.searchParams.set(prefix + key, value));
    put('q', state.q, '');
    put('sort', writeSort(state.sort), firstSort);
    put('size', String(state.size), String(firstSize));
    put('page', String(grows ? 1 : state.page), '1');
    for (const column of tools.filterable) put(`f.${column.field}`, state.filters.get(column.field) ?? '', '');
    if (url.href === location.href) return;
    try {
      // What is there already stays: WebLogic's own page changes know their entries by it.
      if (push && data.url === 'history') history.pushState({ ...history.state, wuiGrid: name }, '', url);
      else history.replaceState(history.state, '', url);
    } catch { /* a page opened from disk may refuse */ }
  }

  // ── What the script adds around the table ──
  const caption = table.caption?.textContent.trim() || data.name || table.getAttribute('aria-label') || '';
  const search = data.search === 'off' ? null : h('input', { type: 'search', class: 'wui-input', 'aria-label': t('search') + (caption ? `: ${caption}` : ''), placeholder: t('search'), 'aria-controls': table.id, value: state.q, maxlength: 200, autocomplete: 'off' });
  const sortable = columns.filter((column) => column.sortable);
  const sortMenu = h('div', { class: 'wui-menu wui-data-sortmenu', popover: '', id: newId('sort'), role: 'group', 'aria-label': t('gridSort') });
  const sortButton = sortable.length ? h('button', { type: 'button', class: `wui-button wui-line wui-icon-${icon('sort', 'sort')}`, popovertarget: sortMenu.id }, h('span', {}, t('gridSort')), h('span', { class: 'wui-data-count', hidden: true })) : null;
  const bar = h('div', { class: 'wui-data-bar' }, search && h('span', { class: `wui-data-search wui-icon-${icon('search', 'search')}` }, search), sortButton);
  const chosenText = h('strong', { role: 'status' });
  const chooseAll = h('button', { type: 'button', class: 'wui-button wui-plain wui-small', 'data-go': 'all', hidden: true });
  const chooseNone = h('button', { type: 'button', class: 'wui-button wui-plain wui-neutral wui-small', 'data-go': 'none' }, t('gridClear'));
  const selection = h('div', { class: 'wui-data-selection', hidden: true }, chosenText, chooseAll, chooseNone);
  const bulk = document.querySelector(`[data-wui-bulk="${CSS.escape(name)}"]`);
  const bulkPlace = bulk && document.createComment('bulk');
  if (bulk) {
    bulk.replaceWith(bulkPlace);
    bulk.classList.add('wui-data-bulk');
    bulk.hidden = false;
    selection.append(bulk);
  }
  const scroller = h('div', { class: 'wui-data-scroll' });
  table.before(scroller);
  scroller.append(table);
  const info = h('p', { class: 'wui-data-info', role: 'status', tabindex: '-1' });
  const sizeSelect = paging !== 'none' && sizes.length > 1 ? h('select', { class: 'wui-input' }, [...new Set([...sizes, state.size])].sort((a, b) => (a || Infinity) - (b || Infinity)).map((size) => h('option', { value: size }, size ? size.toLocaleString(language()) : t('gridAll')))) : null;
  if (sizeSelect) sizeSelect.value = String(state.size);
  const pager = h('nav', { class: 'wui-data-pages', 'aria-label': t('gridPages') + (caption ? `: ${caption}` : '') });
  const more = grows ? h('button', { type: 'button', class: `wui-button wui-line wui-icon-${icon('more', 'down')}`, 'data-go': 'more', hidden: true }, t('gridMore')) : null;
  const foot = h('div', { class: 'wui-data-foot' }, info, sizeSelect && h('label', { class: 'wui-data-size' }, h('span', {}, t('gridPerPage')), sizeSelect), paging === 'pages' ? pager : more);
  const sentinel = h('div', { class: 'wui-data-sentinel', 'aria-hidden': 'true' });
  const actionMenu = h('div', { class: 'wui-menu', popover: '', id: newId('actions'), role: 'menu' });
  box.prepend(bar, selection);
  scroller.after(foot, sentinel, sortMenu, actionMenu);
  if (sortButton) anchor(sortButton, sortMenu);

  // ── The head ──
  table.setAttribute('role', parentField ? 'treegrid' : navigates ? 'grid' : 'table');
  table.tHead.setAttribute('role', 'rowgroup');
  body.setAttribute('role', 'rowgroup');
  head.setAttribute('role', 'row');
  headCells.forEach((th) => th.setAttribute('role', 'columnheader'));
  for (const column of sortable) {
    let control = column.th.querySelector(':scope > a, :scope > button');
    if (!control) {
      control = h('button', { type: 'button' });
      control.append(...column.th.childNodes);
      column.th.append(control);
    }
    control.classList.add('wui-data-sort');
    column.control = control;
    column.rank = h('span', { class: 'wui-data-rank' });
    control.append(column.rank);
  }
  for (const column of columns) {
    if (column.less) column.th.classList.add('wui-data-less');
    if (['number', 'money'].includes(column.type)) column.th.classList.add('wui-end');
    if (column.type === 'actions' && !column.th.querySelector('.wui-sr')) column.th.append(h('span', { class: 'wui-sr' }, column.label || t('gridActions')));
  }
  let all = chooser?.th.querySelector('input[type="checkbox"]');
  const addHead = (th) => {
    head.prepend(th);
    added.push(th);
    extra++;
  };
  if (picks && !all) {
    all = h('input', { type: 'checkbox', class: 'wui-box', 'aria-label': t('gridSelectPage') });
    addHead(h('th', { scope: 'col', class: 'wui-data-pick', role: 'columnheader' }, all));
  } else chooser?.th.classList.add('wui-data-pick');
  // On a phone the head shows only this box, so it says what it does.
  const allWords = picks ? h('span', { class: 'wui-data-pickall', 'aria-hidden': 'true' }, t('gridSelectPage')) : null;
  if (allWords) all.after(allWords);
  if (expands) addHead(h('th', { scope: 'col', class: 'wui-data-toggle', role: 'columnheader' }, h('span', { class: 'wui-sr' }, t('gridDetails'))));
  if (reorders) addHead(h('th', { scope: 'col', class: 'wui-data-drag', role: 'columnheader' }, h('span', { class: 'wui-sr' }, t('move'))));
  // Buttons of the grid's own for each row, unless the page's row menu already has them.
  const offered = (action) => columns.some((column) => column.actions?.content.querySelector(`[data-action="${action}"]`));
  const rowButtons = [editMode === 'window' && !offered('edit') && 'edit', adds && parentField && !offered('addchild') && 'addchild', deletes && !offered('delete') && 'delete'].filter(Boolean);
  if (rowButtons.length) {
    const th = h('th', { scope: 'col', class: 'wui-data-end-cell wui-data-actions', role: 'columnheader' }, h('span', { class: 'wui-sr' }, t('gridActions')));
    head.append(th);
    added.push(th);
    extra++;
  }
  box.classList.add(detail ? 'wui-data-detailed' : 'wui-data-cards');
  box.classList.toggle('wui-data-expands', Boolean(rowTemplate));
  box.classList.toggle('wui-data-editable', editMode === 'cell');
  const width = () => columns.length + extra - (tools?.hidden() ?? 0);

  // ── Groups and tree rows ──
  const shape = gridRows({
    data, shown, state, say, valueOf, wordsOf, remote, parentField, keyField, navigates,
    shownValue: (column, value, way) => cell({ ...column, type: way === 'count' ? 'number' : column.type === 'money' ? 'money' : 'number', format: way === 'count' ? '0' : column.format, colors: null, field: 'total' }, { total: value }).textContent
  });
  const groupable = records && !parentField ? String(data.grouping || '').split(/[\s,]+/).filter((field) => fields.has(field)) : [];
  const groupSelect = groupable.length ? h('select', { class: 'wui-input' }, h('option', { value: '' }, t('gridNoGroup')), [...new Set([...groupable, state.group].filter(Boolean))].map((field) => h('option', { value: field }, shown.find((column) => column.field === field).label))) : null;
  if (groupSelect) {
    groupSelect.value = state.group;
    bar.append(h('label', { class: 'wui-data-groupby' }, h('span', {}, t('gridGroupBy')), groupSelect));
  }

  // ── Filters, columns, totals, export and views ──
  let tools = null;
  tools = gridTools({
    element, data, box, table, head, body, bar, scroller, sortButton, shown, columns, state, signal, icon, say, remote, prefix, name, caption,
    // The arrows of a tree live in its title column, so that one is never hidden.
    must: parentField ? title.field : null,
    valueOf, wordsOf, width, gather,
    items: () => store.all,
    itemOf: (tr) => byRow.get(tr),
    ask: () => ask(),
    keep: () => keep(false),
    // Another layout: the rows under their row are written anew, in the new order.
    rearranged: () => {
      for (const item of store.all) item.detail = null;
      draw();
      keep(false);
    },
    // A saved view starts from what the page itself says.
    restore: (view) => {
      state.q = data.search === 'off' ? '' : (view.get('q') || '').slice(0, 200);
      state.sort = view.has('sort') ? known(readSort(view.get('sort'))) : readSort(firstSort);
      state.size = firstSize;
      if (view.has('size')) takeSize(view.get('size'));
      const group = view.get('group') || '';
      state.group = groupable.includes(group) ? group : firstGroup;
      if (groupSelect) groupSelect.value = state.group;
    },
    show: () => {
      for (const item of store.all) item.detail = null;
      if (search) search.value = state.q;
      if (sizeSelect) sizeSelect.value = String(state.size);
      ask({ push: true });
    }
  });
  if (keptLayout !== null) tools.readKept(keptLayout);
  if (inAddress) fromAddress();
  // A link to a view: it wins over what this browser remembered and over the rest of the address.
  const linked = (inAddress || 'views' in data) && new URLSearchParams(location.search).get(prefix + 'view');
  if (linked) {
    tools.readView(linked);
    if (inAddress) {
      const url = new URL(location.href);
      url.searchParams.delete(prefix + 'view');
      try { history.replaceState(history.state, '', url); } catch { /* from disk */ }
      keep(false, false);
    }
  }
  if (search) search.value = state.q;
  if (sizeSelect) sizeSelect.value = String(state.size);

  // ── Rows ──
  const classOf = (column) => [column.less && 'wui-data-less', ['number', 'money'].includes(column.type) && 'wui-end', column.type === 'actions' && 'wui-data-actions', column === title && 'wui-data-title', `wui-data-is-${column.type || 'text'}`].filter(Boolean).join(' ');
  const actionButton = (column, item) => cell({ ...column, type: 'actions', first: title }, item.record || { [title.field]: wordsOf(item, title) });
  const rowName = (item) => wordsOf(item, title) || item.key;

  // The field somebody is typing in is never written over: the cell gets the row's value when the field is closed.
  const typing_ = (td) => Boolean(td?.firstElementChild?.classList.contains('wui-data-edit'));
  function fillCell(td, column, record) {
    if (!typing_(td)) td.replaceChildren(cell(column, record));
  }

  /** The row of an item, made the first time it is shown. */
  function rowFor(item) {
    if (item.tr && item.ready) return item.tr;
    let tr = item.tr;
    if (!tr) {
      tr = h('tr', { 'data-key': item.key }, columns.filter((column) => !column.chooser).map((column) => {
        const td = h('td', { class: classOf(column) });
        fillCell(td, column, item.record);
        if (editMode === 'cell') td.toggleAttribute('data-editable', Boolean(editor?.editable(column)) && !editor.locked(item));
        return td;
      }));
      item.cells = [];
      [...tr.cells].forEach((td, i) => { item.cells[shown[i].index] = td; });
      if (chooser) {
        const box_ = h('input', { type: 'checkbox', class: 'wui-box' });
        const td = h('td', {}, box_);
        tr.prepend(td);
        item.cells[chooser.index] = td;
        item.box = box_;
      }
      item.tr = tr;
    }
    tr.setAttribute('role', 'row');
    for (const column of shown) {
      const td = item.cells[column.index];
      if (!td) continue;
      td.setAttribute('role', cellRole);
      if (editMode === 'cell') {
        if (td.hasAttribute('data-editable')) td.removeAttribute('aria-readonly');
        else td.setAttribute('aria-readonly', 'true');
      }
      if (column.label && column.type !== 'actions') td.dataset.label = column.label;
      if (!item.record) {
        for (const one of classOf(column).split(' ')) if (one !== 'wui-data-is-text' && !td.classList.contains(one)) { td.classList.add(one); (item.marked ??= []).push([td, one]); }
        if (column.actions && !td.firstElementChild && !td.textContent.trim()) {
          const opener = actionButton(column, item);
          td.append(opener);
          added.push(opener);
        }
      }
    }
    if (chooser) {
      item.box ??= item.cells[chooser.index]?.querySelector('input[type="checkbox"]');
      const td = item.cells[chooser.index];
      td?.classList.add('wui-data-pick');
      td?.setAttribute('role', cellRole);
    }
    if (picks && !item.box) {
      item.box = h('input', { type: 'checkbox', class: 'wui-box' });
      const td = h('td', { class: 'wui-data-pick', role: cellRole }, item.box);
      tr.prepend(td);
      added.push(td);
      item.ownBox = true;
    }
    if (item.box && (item.record || item.ownBox)) {
      item.box.setAttribute('aria-label', say('gridSelect', { name: rowName(item) }));
      if (data.name) Object.assign(item.box, { name: data.name, value: item.key });
    }
    if (expands) {
      item.toggle ??= h('button', { type: 'button', class: `wui-button wui-plain wui-neutral wui-square wui-small wui-icon-${icon('detail', 'chevron')}`, 'data-go': 'detail', 'aria-expanded': 'false' });
      item.toggle.setAttribute('aria-label', `${t('gridDetails')}: ${rowName(item)}`);
      const td = h('td', { class: 'wui-data-toggle', role: cellRole }, item.toggle);
      tr.prepend(td);
      added.push(td);
    }
    if (reorders) {
      item.handle ??= h('button', { type: 'button', class: `wui-button wui-plain wui-neutral wui-square wui-small wui-data-handle wui-icon-${icon('move', 'grip')}`, 'aria-pressed': 'false' });
      item.handle.setAttribute('aria-label', `${t('move')}: ${rowName(item)}`);
      const td = h('td', { class: 'wui-data-drag', role: cellRole }, item.handle);
      tr.prepend(td);
      added.push(td);
    }
    if (rowButtons.length && !tr.querySelector(':scope > .wui-data-end-cell') && !editor.locked(item)) {
      const words_ = { edit: ['gridEdit', 'edit'], addchild: ['gridAddChild', 'plus'], delete: ['gridDelete', 'trash'] };
      const td = h('td', { class: 'wui-data-end-cell wui-data-actions', role: cellRole }, rowButtons.map((one) => button(`${t(words_[one][0])}: ${rowName(item)}`, icon(words_[one][1], words_[one][1]), { 'data-go': one })));
      tr.append(td);
      added.push(td);
    } else if (rowButtons.length && !tr.querySelector(':scope > .wui-data-end-cell')) {
      const td = h('td', { class: 'wui-data-end-cell wui-data-actions', role: cellRole });
      tr.append(td);
      added.push(td);
    }
    byRow.set(tr, item);
    item.ready = true;
    return tr;
  }

  /** What the page wrote for the details of a row, with the row's values put where data-field asks for them. */
  function ownDetail(item) {
    const place = h('div', { class: 'wui-data-own' }, rowTemplate.content.cloneNode(true));
    for (const node of place.querySelectorAll('[data-field]')) {
      const column = shown.find((one) => one.field === node.dataset.field);
      if (item.record) node.replaceChildren(column ? cell(column, item.record) : plain(get(item.record, node.dataset.field) ?? ''));
      else node.textContent = column ? wordsOf(item, column) : '';
    }
    return place;
  }

  function detailFor(item) {
    if (item.detail?.firstChild.colSpan === width()) return item.detail;
    const list = h('dl');
    for (const column of tools.visible()) {
      if (!column.less) continue;
      let content;
      if (item.record) content = cell(column, item.record);
      else {
        content = [...(item.cells[column.index]?.childNodes || [])].map((node) => node.cloneNode(true));
        // A copy must not answer to the same name, or a form would send it twice.
        for (const node of content) if (node.nodeType === 1) [node, ...node.querySelectorAll('[id], [name]')].forEach((one) => { one.removeAttribute('id'); one.removeAttribute('name'); });
      }
      list.append(h('div', {}, h('dt', {}, column.label), h('dd', {}, content)));
    }
    const own = rowTemplate ? ownDetail(item) : null;
    item.detail = h('tr', { class: 'wui-data-detail', id: `${table.id}-detail-${serial++}`, role: 'row' }, h('td', { colspan: width(), role: cellRole }, list.childElementCount ? list : null, own));
    byRow.set(item.detail, item); // a button down there belongs to the same row
    if (own) element.dispatchEvent(new CustomEvent('wui:detail', { bubbles: true, detail: { key: item.key, row: item.record ?? item.tr, place: own } }));
    return item.detail;
  }

  const note = (...content) => h('tr', { class: 'wui-data-note', role: 'row' }, h('td', { colspan: width(), role: cellRole }, h('div', {}, content)));

  // ── Drawing ──
  const observer = new MutationObserver(outside);
  let drawn = '';

  function setRows(list) {
    const now = [...body.children];
    const appends = now.length > 0 && now.length <= list.length && now.every((tr, i) => tr === list[i]);
    if (appends) body.append(...list.slice(now.length));
    else body.replaceChildren(...list);
    observer.takeRecords();
  }

  /** All the rows that match, in order. */
  const sorted = () => store.view(state.q, shape.sortFor(state.sort.map((one) => ({ column: columns.find((column) => column.field === one.field), desc: one.desc })).filter((one) => one.column)), tools.tests());

  function draw() {
    drawing = true;
    try {
      drawNow();
    } finally {
      drawing = false;
    }
  }
  /** Rows can only be dragged into an order that is their own: not sorted, searched, filtered or grouped. */
  const movable = () => !state.sort.length && !state.q && !state.filters.size && !state.group;

  function drawNow() {
    absorb(observer.takeRecords());
    const held = body.contains(document.activeElement) || pager.contains(document.activeElement) ? document.activeElement : null;
    let total = state.total;
    if (state.phase === 'loading' && !items.length) {
      setRows(Array.from({ length: Math.min(state.size || 8, 8) }, () => h('tr', { class: 'wui-data-ghost', 'aria-hidden': 'true' }, Array.from({ length: width() }, () => h('td', {}, h('span', { class: 'wui-skeleton' }))))));
      tools.draw([]);
      say_(t('loading'));
      pager.replaceChildren();
      if (more) more.hidden = true;
      return;
    }
    if (remote) {
      items = state.group ? shape.shape(store.all, store.all, false) : store.all;
      state.matches = state.total;
    } else {
      const found = sorted();
      const view = shape.shape(found, store.all, Boolean(state.q || state.filters.size));
      total = state.total = view.length;
      state.matches = found.length;
      const pages = state.size ? Math.max(1, Math.ceil(total / state.size)) : 1;
      state.page = Math.min(state.page, pages);
      items = !state.size ? view : grows ? view.slice(0, state.page * state.size) : view.slice((state.page - 1) * state.size, state.page * state.size);
      state.view = found;
    }
    const list = [];
    let group = null;
    for (const item of items) {
      if (state.group && item.group !== group) list.push(shape.headRow((group = item.group), width()));
      if (item.marker) continue;
      const tr = rowFor(item);
      if (parentField) shape.treeRow(item, tr, item.cells[title.index], rowName(item));
      if (item.handle) {
        item.handle.setAttribute('aria-disabled', String(!movable()));
        item.handle.title = movable() ? t('move') : t('gridNoMove');
      }
      if (item.box) item.box.checked = chosen.has(item.key);
      tr.classList.toggle('wui-data-on', chosen.has(item.key));
      if (flash.has(item.key)) tr.classList.add('wui-data-new');
      list.push(tr);
      if (item.toggle) {
        const opened = open.has(item.key);
        item.toggle.setAttribute('aria-expanded', String(opened));
        if (opened) {
          const more_ = detailFor(item);
          item.toggle.setAttribute('aria-controls', more_.id);
          list.push(more_);
        } else item.toggle.removeAttribute('aria-controls');
      }
    }
    flash.clear();
    if (state.phase === 'error') {
      const retry = h('button', { type: 'button', class: 'wui-button wui-line wui-small', 'data-go': 'retry' }, t('again'));
      const message = note(h('span', { class: 'wui-icon-warning' }, t('notLoaded')), retry);
      setRows(items.length ? [...list, message] : [message]);
    } else if (!list.length) {
      const narrowed = state.q || state.filters.size;
      setRows([note(h('span', {}, narrowed ? t('nothing') : data.empty || t('noData')), state.q && h('button', { type: 'button', class: 'wui-button wui-line wui-small', 'data-go': 'unsearch' }, t('gridClearSearch')), state.filters.size > 0 && h('button', { type: 'button', class: 'wui-button wui-line wui-small', 'data-go': 'unfilter' }, t('gridClearFilters')))]);
    } else setRows(list);
    tools.draw(state.view ?? []);

    const pages = state.size ? Math.max(1, Math.ceil(total / state.size)) : 1;
    const from = grows || !state.size ? 1 : (state.page - 1) * state.size + 1;
    say_(state.phase === 'error' ? t('notLoaded') : !total ? (state.q || state.filters.size ? t('nothing') : data.empty || t('noData'))
      : grows ? say('gridShown', { to: items.length, total }) : say('gridRange', { from, to: from + items.length - 1, total }));
    info.classList.toggle('wui-sr', state.phase === 'error' || !total);
    if (paging === 'pages') drawPager(pages);
    if (more) {
      more.hidden = items.length >= total || state.phase === 'error';
      more.setAttribute('aria-disabled', String(state.phase === 'loading'));
    }
    if (sizeSelect) sizeSelect.parentElement.hidden = total <= Math.min(...sizes.filter(Boolean), state.size || Infinity);
    drawSort();
    drawChoice();
    // The button that was pressed may have been drawn anew, or have nothing more to do.
    editor?.mount();
    if (held && held.isConnected && document.activeElement !== held) held.focus({ preventScroll: true });
    nav?.refresh(false);
    fit();
    element.dispatchEvent(new CustomEvent('wui:grid', { bubbles: true, detail: { total: state.matches, page: state.page, size: state.size, shown: items.filter((item) => !item.marker).length, sort: writeSort(state.sort), q: state.q, filters: Object.fromEntries(state.filters) } }));
  }

  function say_(text) {
    if (text !== drawn) info.textContent = drawn = text;
  }

  function drawPager(pages) {
    pager.hidden = pages < 2;
    if (pages < 2) return pager.replaceChildren();
    const to = (label, name, page, off) => h('li', {}, button(label, name, { 'data-go': 'page', 'data-page': page, 'data-step': name, 'aria-disabled': off ? 'true' : null }));
    const number = (page) => h('li', { class: 'wui-data-number' }, page === null ? h('span', { 'aria-hidden': 'true' }, '…') : h('button', { type: 'button', 'data-go': 'page', 'data-page': page, 'aria-label': say('gridPage', { n: page }), 'aria-current': page === state.page ? 'page' : null }, page.toLocaleString(language())));
    const focused = pager.contains(document.activeElement) ? document.activeElement.dataset : null;
    pager.replaceChildren(h('ul', { class: 'wui-pager' },
      to(t('gridFirst'), icon('first', 'previous'), 1, state.page === 1), to(t('gridPrevious'), icon('previous', 'left'), Math.max(1, state.page - 1), state.page === 1),
      pageList(state.page, pages).map(number),
      h('li', { class: 'wui-data-of', 'aria-hidden': 'true' }, `${state.page.toLocaleString(language())} / ${pages.toLocaleString(language())}`),
      to(t('gridNext'), icon('next', 'right'), Math.min(pages, state.page + 1), state.page === pages), to(t('gridLast'), icon('last', 'next'), pages, state.page === pages)));
    if (focused) (pager.querySelector(focused.step ? `[data-step="${focused.step}"]` : `[data-page="${focused.page}"]:not([data-step])`) || pager.querySelector('[aria-current]'))?.focus({ preventScroll: true });
  }

  function drawSort() {
    for (const column of sortable) {
      const at = state.sort.findIndex((one) => one.field === column.field);
      const sorted = state.sort[at];
      if (at === 0) column.th.setAttribute('aria-sort', sorted.desc ? 'descending' : 'ascending');
      else column.th.removeAttribute('aria-sort');
      column.th.toggleAttribute('data-sorted', at >= 0);
      column.th.dataset.way = sorted ? (sorted.desc ? 'down' : 'up') : '';
      const several = state.sort.length > 1 && at >= 0;
      column.rank.replaceChildren(...(several ? [h('span', { 'aria-hidden': 'true' }, String(at + 1)), h('span', { class: 'wui-sr' }, `, ${t(sorted.desc ? 'gridDescending' : 'gridAscending')}, ${say('gridSortRank', { n: at + 1 })}`)] : []));
    }
    if (!sortButton) return;
    const count = sortButton.querySelector('.wui-data-count');
    count.hidden = !state.sort.length;
    count.textContent = String(state.sort.length);
    if (sortMenu.matches(':popover-open')) drawSortMenu();
  }

  function drawSortMenu() {
    const focused = sortMenu.contains(document.activeElement) ? document.activeElement.dataset.sortKey : null;
    sortMenu.replaceChildren(...sortable.map((column) => {
      const at = state.sort.findIndex((one) => one.field === column.field);
      const way = (desc) => {
        const word = t(desc ? 'gridDescending' : 'gridAscending');
        return button(`${column.label}, ${word}`, icon(desc ? 'descending' : 'ascending', desc ? 'down' : 'up'), { 'data-sort-key': `${column.field} ${desc}`, 'data-field': column.field, 'data-desc': String(desc), 'aria-pressed': String(at >= 0 && state.sort[at].desc === desc) });
      };
      return h('div', { class: 'wui-data-sortrow', role: 'group', 'aria-label': column.label }, h('span', {}, column.label), h('b', { 'aria-hidden': 'true' }, at >= 0 && state.sort.length > 1 ? String(at + 1) : ''), way(false), way(true));
    }), h('button', { type: 'button', class: 'wui-button wui-plain wui-small', 'data-go': 'unsort', 'aria-disabled': state.sort.length ? null : 'true' }, t('gridSortNone')));
    if (focused) sortMenu.querySelector(`[data-sort-key="${CSS.escape(focused)}"]`)?.focus();
  }

  // ── Choosing ──
  const choosable = () => items.filter((item) => item.box && !item.box.matches(':disabled'));
  function drawChoice() {
    if (!picks) return;
    for (const item of items) if (chosen.has(item.key)) picked.set(item.key, item);
    for (const key of picked.keys()) if (!chosen.has(key)) picked.delete(key);
    const page = choosable();
    const here = page.filter((item) => chosen.has(item.key)).length;
    all.disabled = page.length === 0;
    all.checked = here > 0 && here === page.length;
    all.indeterminate = here > 0 && here < page.length;
    const count = chosen.size;
    selection.hidden = count === 0;
    const text = count ? say('gridSelected', { n: count }) : '';
    if (chosenText.textContent !== text) chosenText.textContent = text;
    // All that match can only be chosen when all of them are here.
    chooseAll.hidden = remote || count >= state.matches || state.matches <= page.length;
    chooseAll.textContent = say('gridSelectAll', { n: state.matches });
    for (const place of document.querySelectorAll(`[data-wui-count="${CSS.escape(name)}"]`)) place.textContent = count.toLocaleString(language());
    // A chosen row on another page still goes with the form it belongs to.
    box.querySelectorAll(':scope > input[type="hidden"][data-kept]').forEach((input) => input.remove());
    // Remembered, so they still go along when a search leaves no row on the screen.
    const first = choosable()[0]?.box;
    if (first?.name) sent = { field: first.name, form: first.getAttribute('form') };
    if (sent) {
      const { field, form } = sent;
      const visible = new Set(choosable().map((item) => item.key));
      for (const key of chosen) if (!visible.has(key)) box.append(h('input', { type: 'hidden', name: field, value: values.get(key) ?? key, form, 'data-kept': true }));
    }
  }
  const values = new Map(); // key -> the value its checkbox sends
  let sent = null;
  const told = () => element.dispatchEvent(new CustomEvent('wui:selection', { bubbles: true, detail: { count: chosen.size, keys: [...chosen] } }));
  function choose(item, yes) {
    if (yes) chosen.add(item.key);
    else chosen.delete(item.key);
    if (item.box?.name) values.set(item.key, item.box.value);
    item.tr?.classList.toggle('wui-data-on', yes);
    if (item.box) item.box.checked = yes;
  }
  const rowData = (item) => item.record ?? item.tr;
  const act = (action, keys, list, bulkAction) => element.dispatchEvent(new CustomEvent('wui:action', { bubbles: true, detail: { action, keys, rows: list, bulk: bulkAction } }));

  // ── Where the rows come from ──
  let asking = null;
  let turn = 0;
  let loaded = !(mode === 'json') && !remote;
  const early = []; // live values that came before the rows

  // Without a key, a place in the list says which row it is only while the whole list is here.
  const itemFor = (record, at) => ({ key: String(get(record, keyField) ?? (Array.isArray(record) ? record[0] : remote ? `row-${serial++}` : at)), record });
  const records_ = (list) => list.filter((record) => record !== null && typeof record === 'object');

  /** <tr> rows the server wrote, taken apart by WebLogic (or the browser) so that nothing in them runs. */
  function parse(html) {
    let place = globalThis.WebLogic?.dom?.parseHtml?.(html);
    if (!place) {
      place = document.createElement('table');
      if (!place.setHTML) throw new Error('wui: rows as HTML need WebLogic, or a browser with setHTML.');
      place.setHTML(html, { sanitizer: { removeElements: ['script'] } });
    }
    const holder = place.querySelector('tbody[data-total]');
    if (!holder) throw new Error('wui: rows as HTML come in <tbody data-total="…">.');
    return { holder, rows: [...holder.querySelectorAll(':scope > tr')].filter((tr) => !isNote(tr)).map((tr) => ({ key: tr.dataset.key ?? tr.querySelector('input[type="checkbox"]')?.value ?? `row-${serial++}`, tr, cells: htmlCells(tr) })) };
  }
  /** Which cell belongs to which column: server rows have what the head has, without the script's own cells. */
  function htmlCells(tr) {
    const cells = [];
    const list = [...tr.cells];
    const offset = picks && !chooser && list.length === columns.length + 1 ? 1 : 0;
    columns.forEach((column, i) => { cells[column.index] = list[i + offset]; });
    return cells;
  }

  /** One page as the server gives it. */
  async function fetchPage(number, size, stopping) {
    const values = { page: number, size, sort: writeSort(state.sort), q: state.q };
    for (const [field, value] of state.filters) values[`f.${field}`] = value;
    if (state.group) values.group = state.group;
    const answer = await askServer(data.src, values, { signal: stopping, html: mode === 'html' });
    if (mode === 'html') {
      const { holder, rows: list } = parse(answer.html);
      let totals = null;
      try { totals = JSON.parse(holder.dataset.totals || 'null'); } catch { /* no totals then */ }
      return { list, total: Number(holder.dataset.total ?? NaN), page: Number(holder.dataset.page), totals };
    }
    const records = Array.isArray(answer) ? answer : answer.items;
    if (!Array.isArray(records)) throw new Error('wui: a page of rows is { items: [...] }.');
    const paged = answer.pagination || answer;
    return { list: records_(records).map(itemFor), total: Number(paged.totalItems ?? paged.total ?? records.length), page: Number(paged.page), size: Number(paged.pageSize), totals: answer.totals, groups: answer.groups };
  }

  /** Every row that matches, for a file or paper. A server is asked page by page, up to data-export-max rows. */
  async function gather() {
    const most = Math.max(1, parseInt(data.exportMax, 10) || 10000);
    if (!remote) {
      const view = sorted();
      return { list: view.slice(0, most), cut: view.length > most };
    }
    let list = [];
    let total = Infinity;
    const seen = new Set();
    for (let page = 1; list.length < Math.min(total, most); page++) {
      const answer = await fetchPage(page, 100, signal);
      // A server that repeats itself is not asked for ever.
      const fresh = answer.list.filter((item) => !seen.has(item.key));
      if (!fresh.length) break;
      fresh.forEach((item) => seen.add(item.key));
      list = list.concat(fresh);
      total = Number.isFinite(answer.total) ? answer.total : list.length;
    }
    return { list: list.slice(0, most), cut: total > most };
  }

  async function load({ append = false, quiet = false, push = false } = {}) {
    if (!remote) return;
    asking?.abort();
    asking = new AbortController();
    const mine = ++turn;
    state.phase = 'loading';
    box.toggleAttribute('data-busy', !quiet);
    table.setAttribute('aria-busy', 'true');
    if (!append && !items.length) draw();
    else if (append && more) more.setAttribute('aria-disabled', 'true');
    if (!quiet) say_(t('loading'));
    try {
      // Rows that are reloaded quietly while they grow come back all together.
      const whole = grows && !append && state.page > 1;
      const need = whole ? state.page * state.size : state.size;
      const once = (number, size) => fetchPage(number, size, asking.signal);
      let { list, total, page, size, totals, groups } = await once(whole ? 1 : state.page, need);
      if (mine !== turn || signal.aborted) return;
      state.totals = totals;
      state.groups = groups;
      total = Number.isFinite(total) && total >= 0 ? total : list.length;
      if (whole) {
        // The server gives no more than its largest page at a time: ask on until all that was shown is here again.
        const most = list.length;
        for (let next_ = 2; most > 0 && list.length < Math.min(need, total); next_++) {
          const further = (await once(next_, most)).list;
          if (mine !== turn || signal.aborted) return;
          if (!further.length) break;
          list = list.concat(further);
        }
        list = list.slice(0, need);
      } else if (size >= 1 && size < state.size) state.size = size; // a smaller largest than the choice: count pages by it
      state.total = total;
      if (!whole && page >= 1) state.page = page;
      if (!grows) state.page = Math.min(state.page, Math.max(1, Math.ceil(total / state.size)));
      if (append) {
        const had = new Set(store.all.map((item) => item.key));
        const fresh = list.filter((item) => !had.has(item.key));
        store.load([...store.all, ...fresh]);
        // Nothing new: stop, or an endless list would ask for ever.
        if (!fresh.length) state.total = store.all.length;
      } else store.load(list);
      state.phase = 'ready';
      loaded = true;
      done();
      keep(push);
    } catch (error) {
      if (mine !== turn || signal.aborted || error.name === 'AbortError') return;
      console.warn('wui: the rows could not be loaded.', error);
      // A reload nobody asked for that fails leaves what is on the screen.
      if (quiet && store.all.length) state.phase = 'ready';
      else {
        if (append) state.page--;
        else store.load([]);
        items = store.all;
        state.phase = 'error';
      }
      done();
    }
  }
  function done() {
    box.removeAttribute('data-busy');
    table.removeAttribute('aria-busy');
    if (!store.all.length) items = [];
    draw();
    if (paging === 'scroll') watchAgain();
  }

  let reading = 0;
  async function read() {
    const mine = ++reading;
    state.phase = 'loading';
    table.setAttribute('aria-busy', 'true');
    items = [];
    draw();
    try {
      const answer = data.src ? await askServer(data.src, {}, { signal }) : JSON.parse(own.textContent);
      if (signal.aborted || mine !== reading) return;
      const records = Array.isArray(answer) ? answer : answer.items || answer.rows;
      if (!Array.isArray(records)) throw new Error('wui: the data of a grid is a list, or { items: [...] }.');
      store.load(records_(records).map(itemFor));
      state.phase = 'ready';
      loaded = true;
      early.splice(0).forEach(take);
    } catch (error) {
      if (signal.aborted || mine !== reading) return;
      console.warn('wui: the rows could not be loaded.', error);
      state.phase = 'error';
    }
    done();
  }

  /** Something the person asked for: from the first page again, unless it is another page. */
  function ask({ page = 1, push = false } = {}) {
    // Whatever was typed goes along now, so nothing is left to ask later.
    typed.cancel();
    typing = false;
    state.page = page;
    if (remote) {
      if (grows) body.scrollTop = 0;
      return void load({ push });
    }
    const started = performance.now();
    draw();
    element.dataset.wuiMs = (performance.now() - started).toFixed(1);
    keep(push);
    if (paging === 'scroll') watchAgain();
  }

  function next() {
    if (typing || state.phase === 'loading' || items.length >= state.total) return;
    state.page++;
    if (remote) return void load({ append: true });
    draw();
    keep(false);
    if (paging === 'scroll') watchAgain();
  }
  let watcher = null;
  function watchAgain() {
    // Looked at again, so that a list that does not yet fill the screen goes on by itself.
    watcher?.unobserve(sentinel);
    if (state.phase !== 'error') watcher?.observe(sentinel);
  }
  if (paging === 'scroll' && 'IntersectionObserver' in window) {
    watcher = new IntersectionObserver((entries) => { if (loaded && entries.some((entry) => entry.isIntersecting) && box.checkVisibility()) next(); }, { rootMargin: '0px 0px 240px 0px' });
  }

  // ── Changing, adding, deleting and moving ──
  const find = (key) => store.all.find((item) => item.key === key);
  const chosenRow = (key) => find(key) ?? picked.get(key);
  function twist(item, yes) {
    if (!shape.twist(item.key, yes)) return;
    const held = document.activeElement;
    draw();
    if (held?.isConnected) held.focus({ preventScroll: true });
  }
  /** "edit", "addchild" and "delete" are the grid's own where it may; any other action is the page's. */
  function handled(action, list) {
    const found = list.filter(Boolean);
    if (action === 'edit' && editMode && found.length === 1) {
      if (!editor.locked(found[0])) editor.form(found[0]);
    } else if (action === 'addchild' && adds && parentField && found.length === 1) {
      twist(found[0], true);
      editor.form(null, found[0].record[keyField] ?? found[0].key);
    } else if (action === 'delete' && deletes) editor.remove(found);
    else return false;
    return true;
  }
  const announcer = h('p', { class: 'wui-data-said', role: 'status' });
  let hush = 0;
  /** Said to screen readers; seen too when something went wrong. */
  function announce(text, wrong = false) {
    announcer.textContent = text;
    announcer.classList.toggle('wui-data-wrong', wrong);
    announcer.classList.toggle('wui-sr', !wrong);
    clearTimeout(hush);
    hush = setTimeout(() => { announcer.textContent = ''; announcer.className = 'wui-data-said wui-sr'; }, wrong ? 8000 : 4000);
  }
  /** After rows were changed: drawn anew, and a server asked what the page now holds. */
  function changedRows() {
    draw();
    if (remote) load({ quiet: true });
  }
  const cellOf = (key, column) => find(key)?.cells?.[column.index];
  if (editMode || adds || deletes || reorders) {
    announcer.className = 'wui-data-said wui-sr';
    selection.after(announcer);
  }
  if (editMode || adds || deletes || reorders) {
    editor = gridEdit({
      element, data, box, table, shown, signal, say, announce, keyField, title, parentField, rowName, find,
      cellMode: editMode === 'cell',
      itemOf: (tr) => byRow.get(tr),
      all: () => store.all,
      shownItems: () => items,
      visible: () => tools.visible(),
      nav: () => nav?.refresh(false),
      drawing: () => drawing,
      fill: (td, column, item) => fillCell(td, column, item.record),
      newKey: () => `new-${serial++}`,
      update(key, record) {
        const item = find(key);
        item.record = record;
        item.detail = null;
        for (const column of shown) if (item.cells?.[column.index]) fillCell(item.cells[column.index], column, record);
        store.forget();
      },
      insert(record, before) {
        const item = itemFor(record, store.all.length);
        // No position given is a new row, first; null is a row that had nothing after it.
        store.place(item, before === undefined ? store.all[0]?.key : before);
        flash.add(item.key);
      },
      remove(key) {
        // A chosen row on another page of a server is not here, but is chosen no more.
        picked.delete(key);
        if (find(key)) store.merge([{ key, remove: true }]);
        open.delete(key);
        if (chosen.delete(key)) told();
      },
      move(key, before) {
        const item = find(key);
        if (item) store.place(item, before);
      },
      done: changedRows,
      after(key) {
        const at = store.all.findIndex((item) => item.key === key);
        return at < 0 ? null : store.all[at + 1]?.key ?? null;
      },
      neighbour(gone) {
        const list = items.filter((item) => !item.marker);
        const at = list.indexOf(gone[0]);
        return (list.slice(at + 1).find((item) => !gone.includes(item)) ?? list.slice(0, Math.max(0, at)).reverse().find((item) => !gone.includes(item)))?.key;
      },
      hasChildren: (item) => shape.hasChildren(item, store.all),
      parentOf: (item) => shape.parentOf(item),
      focusCell(key, column) {
        const td = cellOf(key, column);
        if (td?.isConnected) nav?.place(td, true);
        return td?.isConnected ? td : null;
      },
      focusRow(key) {
        const item = find(key);
        const td = item?.cells?.[title.index];
        if (!td?.isConnected) return info.focus({ preventScroll: true });
        if (nav) return nav.place(td, true);
        (item.tr.querySelector('.wui-data-handle, [data-go="edit"], [data-go="delete"], [data-go="actions"], input, a, button') ?? info).focus({ preventScroll: true });
      }
    });
    const tools_ = [];
    if (adds) {
      const add = h('button', { type: 'button', class: `wui-button wui-line wui-icon-${icon('add', 'plus')}`, 'data-edit': 'add' }, h('span', {}, t('gridAdd')));
      on(add, 'click', () => editor.form(null));
      tools_.push(add);
    }
    if (editor.undo) tools_.push(editor.undo);
    if (deletes && picks) {
      const many = h('button', { type: 'button', class: 'wui-button wui-line wui-danger wui-small wui-icon-trash', 'data-edit': 'delete' }, h('span', {}, t('gridDelete')));
      on(many, 'click', () => editor.remove([...chosen].map(chosenRow)));
      selection.append(many);
      added.push(many);
    }
    if (tools_.length) {
      const place = h('div', { class: 'wui-data-changes' }, tools_);
      bar.append(place);
      added.push(place);
    }
  }
  if (navigates) {
    nav = gridNav({ table, signal, itemOf: (tr) => byRow.get(tr), twist, editable: (td) => Boolean(editor?.editableCell(td)), edit: (td) => editor.open(td) });
  }
  if (reorders) {
    mover = gridMove({
      box, table, signal, say, announce, rowName,
      itemOf: (tr) => byRow.get(tr),
      parentOf: (item) => (item ? shape.parentOf(item) : ''),
      drawing: () => drawing,
      redraw: draw,
      moved: (item, { before, after }, handle) => moveRow(item, before, after, handle)
    });
  }
  function moveRow(item, before, after, handle) {
    const all = store.all;
    const from = all.indexOf(item);
    const was = all[from + 1]?.key ?? null;
    // The row that was above it: what says where it stood when nothing on the page followed it.
    const prior = all.slice(0, from).reverse().find((one) => shape.parentOf(one) === shape.parentOf(item))?.key ?? null;
    // Dropped last on the page: before whatever follows the row now above it.
    const to = before ? before.key : all.slice(all.indexOf(after) + 1).find((one) => one !== item && shape.parentOf(one) === shape.parentOf(item))?.key ?? null;
    store.place(item, to);
    draw();
    handle.focus({ preventScroll: true });
    editor.moved({ action: 'move', key: item.key, before: to, after: after?.key ?? null, ...(parentField && { parent: shape.parentOf(item) || null }) }, was, prior, rowName(item));
  }

  // ── Rows that change from outside ──
  function changed(record) {
    const key = String(get(record, keyField) ?? '');
    if (key === '') return null;
    return {
      key,
      remove: record._remove === true,
      apply(item) {
        // The cell somebody stands in gets new content; they stay in it.
        const focused = item.cells?.find((td) => td?.contains(document.activeElement));
        item.detail = null;
        if (item.record) {
          item.record = { ...item.record, ...record };
          for (const column of shown) if (item.tr) fillCell(item.cells[column.index], column, item.record);
        } else {
          const row = item.tr || item.row;
          for (const column of shown) if (Object.hasOwn(record, column.field) && item.cells[column.index]) { item.cells[column.index].removeAttribute('data-value'); fillCell(item.cells[column.index], column, record); }
          if (row) row.dataset.key = key;
        }
        item.ready = false;
        strip(item);
        if (!typing_(focused)) focused?.querySelector('button, a[href], input')?.focus({ preventScroll: true });
        flash.add(key);
      },
      make() {
        flash.add(key);
        return { key, record };
      }
    };
  }
  /** Takes the script's own cells off a row, so that it can be put together again. */
  function strip(item) {
    item.tr?.querySelectorAll(':scope > .wui-data-toggle, :scope > .wui-data-drag, :scope > .wui-data-end-cell').forEach((td) => td.remove());
    item.tr?.classList.remove('wui-data-new');
  }
  const waiting = [];
  function take(record) {
    const change = changed(record);
    if (!change) return;
    waiting.push(change);
    if (waiting.length > 1) return;
    const merge = () => {
      if (signal.aborted) return;
      const gone = waiting.filter((one) => one.remove && chosen.has(one.key));
      store.merge(waiting.splice(0));
      gone.forEach((one) => chosen.delete(one.key));
      draw();
      if (gone.length) told();
    };
    const frame = () => (document.hidden ? setTimeout(merge) : requestAnimationFrame(merge));
    // A very long list is sorted again for every batch: take them a few times a second.
    if (store.all.length > 20000) setTimeout(frame, 500);
    else frame();
  }
  // At most one reload every 400 ms, however often news comes, and never on top of one that is under way.
  let later = 0;
  const again = () => {
    later ||= setTimeout(() => {
      later = 0;
      if (state.phase === 'loading') again();
      else load({ quiet: true });
    }, 400);
  };
  let unlive = null;
  if (data.live) {
    unlive = each(data.live, (value) => {
      let records = value;
      if (typeof value === 'string') {
        try { records = JSON.parse(value); } catch { return console.warn(`wui: the live value ${data.live} is not JSON.`); }
      }
      if (remote) return again();
      for (const record of Array.isArray(records) ? records : [records]) {
        if (record === null || typeof record !== 'object') continue;
        if (loaded) take(record);
        else early.push(record);
      }
    });
  }

  /** Rows the page itself adds to or takes out of an ordinary table. */
  function outside(mutations) {
    if (absorb(mutations)) draw();
  }
  function absorb(mutations) {
    if (!mutations.length) return false;
    let touched = false;
    const list = new Set(store.all);
    for (const mutation of mutations) {
      for (const node of mutation.removedNodes) {
        const item = byRow.get(node);
        if (item && !node.isConnected && list.delete(item)) {
          original = original.filter((one) => one !== node);
          touched = true;
        }
      }
      for (const node of mutation.addedNodes) {
        if (node.nodeName !== 'TR' || byRow.has(node) || node.className.startsWith('wui-data-')) continue;
        const item = { key: node.dataset.key ?? node.querySelector('input[type="checkbox"]')?.value ?? `new-${serial++}`, tr: node, cells: htmlCells(node) };
        byRow.set(node, item);
        list.add(item);
        original.push(node);
        touched = true;
      }
    }
    if (touched) store.load([...list]);
    return touched;
  }

  // ── What the person does ──
  const clearSearch = () => {
    if (search) search.value = '';
    state.q = '';
    ask();
    search?.focus();
  };
  let typing = false;
  const typed = calm(() => ask(), remote ? 300 : 120);
  if (search) {
    on(search, 'input', () => {
      if (search.value.trim() === state.q) return;
      state.q = search.value.trim();
      // The old question is of no use any more.
      asking?.abort();
      typing = remote;
      typed();
    });
    on(search, 'keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      ask();
    });
  }
  function sortBy(field, several, desc) {
    const at = state.sort.findIndex((one) => one.field === field);
    const was = state.sort[at];
    let list = several ? [...state.sort] : [];
    if (desc !== undefined) {
      // From the menu: press a direction to add it, press it again to take it away.
      list = [...state.sort];
      if (was && was.desc === desc) list.splice(at, 1);
      else if (was) list[at] = { field, desc };
      else list.push({ field, desc });
    } else if (several) {
      if (!was) list.push({ field, desc: false });
      else if (!was.desc) list[at] = { field, desc: true };
      else list.splice(at, 1);
    } else if (!was || state.sort.length > 1) list = [{ field, desc: false }];
    else if (!was.desc) list = [{ field, desc: true }];
    state.sort = list;
    ask();
  }

  let lastBox = null;
  let shift = false;
  on(box, 'click', (event) => {
    shift = event.shiftKey;
    const sorter = event.target.closest('.wui-data-sort');
    if (sorter && head.contains(sorter)) {
      event.preventDefault();
      return sortBy(columns.find((column) => column.control === sorter).field, event.shiftKey);
    }
    const inSort = event.target.closest('button[data-field]');
    if (inSort && sortMenu.contains(inSort)) return sortBy(inSort.dataset.field, true, inSort.dataset.desc === 'true');
    const go = event.target.closest('[data-go]');
    if (!go || go.getAttribute('aria-disabled') === 'true') return;
    if (go.closest('.wui-data') !== box && !actionMenu.contains(go)) return; // a grid inside this one minds its own
    const item = byRow.get(go.closest('tr'));
    switch (go.dataset.go) {
      case 'page': {
        const page = Number(go.dataset.page);
        if (page === state.page) return;
        ask({ page, push: true });
        if (box.getBoundingClientRect().top < 0) box.scrollIntoView({ block: 'start' });
        break;
      }
      case 'more':
        next();
        if (more.hidden) info.focus({ preventScroll: true });
        break;
      case 'unsearch': clearSearch(); break;
      case 'unfilter':
        state.filters.clear();
        ask();
        info.focus({ preventScroll: true });
        break;
      case 'unsort':
        state.sort = [];
        ask();
        sortMenu.querySelector('[data-go="unsort"]')?.focus();
        break;
      case 'retry':
        info.focus({ preventScroll: true });
        if (remote) load();
        else read();
        break;
      case 'all':
        for (const one of state.view || []) {
          const its = one.box || one.tr?.querySelector('input[type="checkbox"]');
          if (its?.matches(':disabled')) continue;
          chosen.add(one.key);
          if (its?.name) values.set(one.key, its.value);
        }
        draw();
        told();
        chooseNone.focus();
        break;
      case 'none': chosen.clear(); values.clear(); draw(); told(); all?.focus(); break;
      case 'detail': {
        if (!item) return;
        if (!open.delete(item.key)) open.add(item.key);
        draw();
        item.toggle.focus();
        break;
      }
      case 'actions': if (item) showActions(go, item); break;
      case 'edit': case 'addchild': case 'delete': if (item) handled(go.dataset.go, [item]); break;
      case 'group': {
        shape.foldGroup(go.dataset.group);
        draw();
        const again = body.querySelector(`[data-go="group"][data-group="${CSS.escape(go.dataset.group)}"]`);
        again?.focus();
        break;
      }
      case 'twist': if (item) twist(item, !item.open); break;
    }
  });
  if (bulk) {
    on(bulk, 'click', (event) => {
      const target = event.target.closest('[data-action]');
      if (!target) return;
      const byKey = new Map(store.all.map((item) => [item.key, item]));
      const keys = [...chosen];
      if (handled(target.dataset.action, keys.map(chosenRow))) return;
      act(target.dataset.action, keys, keys.map((key) => byKey.get(key)).filter(Boolean).map(rowData), true);
    });
  }
  on(box, 'change', ({ target }) => {
    if (groupSelect && target === groupSelect) {
      state.group = groupSelect.value;
      return ask();
    }
    if (target === sizeSelect) {
      state.size = Number(sizeSelect.value);
      return ask();
    }
    if (!picks) return;
    if (target === all) choosable().forEach((item) => choose(item, all.checked));
    else {
      const item = byRow.get(target.closest('tr'));
      if (!item || item.box !== target) return;
      const page = choosable();
      const [from, to] = [page.indexOf(lastBox), page.indexOf(item)];
      if (shift && from >= 0) page.slice(Math.min(from, to), Math.max(from, to) + 1).forEach((one) => choose(one, target.checked));
      choose(item, target.checked);
      lastBox = item;
    }
    shift = false;
    drawChoice();
    told();
  });

  // A form that is reset has its first choices again, also on the other pages.
  on(document, 'reset', ({ target }) => {
    if (!picks || !(target.contains(box) || (sent?.form && target.id === sent.form))) return;
    setTimeout(() => {
      chosen.clear();
      for (const item of store.all) if ((item.box || item.tr?.querySelector('input[type="checkbox"]'))?.defaultChecked) chosen.add(item.key);
      draw();
      told();
    });
  });

  let actionFor = null;
  function showActions(opener, item) {
    const column = columns.find((one) => one.actions);
    const list = [...column.actions.content.querySelectorAll('button, a')].map((source) => {
      const copy = source.cloneNode(true);
      copy.setAttribute('role', 'menuitem');
      copy.tabIndex = -1;
      if (copy.localName === 'button') copy.type = 'button';
      if (copy.dataset.href) {
        const href = fill(copy.dataset.href, item.record || { [keyField]: item.key });
        if (href) copy.setAttribute('href', href);
      }
      return copy;
    });
    actionMenu.replaceChildren(...list);
    actionMenu.setAttribute('aria-label', opener.getAttribute('aria-label'));
    actionFor = { item, opener };
    anchor(opener, actionMenu);
    actionMenu.showPopover();
    list[0]?.focus();
  }
  on(actionMenu, 'keydown', (event) => {
    if (rove(event, [...actionMenu.children])) return;
    if (event.key === 'Tab' || event.key === 'Escape') {
      event.preventDefault();
      actionMenu.hidePopover();
      actionFor?.opener.focus();
    }
  });
  on(actionMenu, 'click', (event) => {
    const chosen_ = event.target.closest('[role="menuitem"]');
    if (!chosen_ || !actionFor) return;
    const { item, opener } = actionFor;
    actionMenu.hidePopover();
    (opener.isConnected ? opener : item.tr?.querySelector('.wui-data-more'))?.focus();
    if (chosen_.dataset.action && handled(chosen_.dataset.action, [item])) return;
    if (chosen_.dataset.action) act(chosen_.dataset.action, [item.key], [rowData(item)], false);
  });
  // Filled before it shows, so it is never seen (or pressed) empty.
  on(sortMenu, 'beforetoggle', (event) => { if (event.newState === 'open') drawSortMenu(); });
  on(sortMenu, 'toggle', (event) => {
    if (event.newState !== 'open') return;
    sortMenu.querySelector('button')?.focus();
  });
  on(window, 'popstate', () => {
    if (data.url !== 'history') return;
    // A list that grows keeps no page in the address: a link to a place on the page must not fold it up.
    const view = () => JSON.stringify([state.q, state.sort, grows ? 0 : state.page, state.size, [...state.filters]]);
    const before = view();
    const had = state.page;
    state.sort = readSort(firstSort);
    state.size = firstSize;
    state.filters.clear();
    fromAddress();
    if (before === view()) {
      state.page = had;
      return;
    }
    typed.cancel();
    typing = false;
    if (search) search.value = state.q;
    if (sizeSelect) sizeSelect.value = String(state.size);
    if (remote) load();
    else draw();
  });
  on(element, 'wui:refresh', () => {
    if (remote) return void load({ quiet: true });
    store.forget();
    draw();
  });
  // element.dispatchEvent(new Event('wui:reload')) fetches the list again.
  on(element, 'wui:reload', () => {
    if (remote) load({ quiet: true });
    else if (data.src) read();
  });

  // A table that is wider than its place can be scrolled with the keys too.
  function fit() {
    const wide = scroller.scrollWidth > scroller.clientWidth + 1;
    if (wide) {
      scroller.tabIndex = 0;
      scroller.setAttribute('role', 'region');
      scroller.setAttribute('aria-label', caption || t('gridTable'));
    } else for (const attribute of ['tabindex', 'role', 'aria-label']) scroller.removeAttribute(attribute);
  }
  const sized = new ResizeObserver(() => {
    fit();
    tools.fit();
  });
  sized.observe(scroller);

  // ── Begin ──
  if (mode === 'rows') {
    const list = rows.map((tr, i) => {
      const chosenBox = chooser && tr.cells[chooser.index]?.querySelector('input[type="checkbox"]');
      const item = { key: tr.dataset.key ?? (chosenBox && chosenBox.value !== 'on' ? chosenBox.value : `row-${i}`), tr, cells: [...tr.cells] };
      if (chosenBox?.checked) {
        chosen.add(item.key);
        if (chosenBox.name) values.set(item.key, chosenBox.value);
      }
      byRow.set(tr, item);
      return item;
    });
    store.load(list);
    draw();
    observer.observe(body, { childList: true });
    if (paging === 'scroll') watchAgain();
  } else if (mode === 'json') read();
  else load();

  return () => {
    editor?.destroy();
    clearTimeout(hush);
    announcer.remove();
    stop.abort();
    asking?.abort();
    typed.cancel();
    clearTimeout(later);
    observer.disconnect();
    watcher?.disconnect();
    sized.disconnect();
    unlive?.();
    // The table as it was.
    for (const item of store.all) {
      strip(item);
      item.tr?.classList.remove('wui-data-on');
      item.marked?.forEach(([node, one]) => node.classList.remove(one));
    }
    added.forEach((node) => node.remove());
    added = [];
    for (const item of store.all) {
      item.tr?.querySelectorAll('.wui-data-twist').forEach((node) => node.remove());
      item.cells?.forEach((td) => { td?.classList.remove('wui-data-node'); td?.removeAttribute('tabindex'); });
    }
    body.querySelectorAll(':scope > .wui-data-group').forEach((tr) => tr.remove());
    if (navigates) for (const th of headCells) th.removeAttribute('tabindex');
    tools.destroy(store.all);
    allWords?.remove();
    body.replaceChildren(...original);
    headCells.forEach((th, i) => {
      const [sorted, nodes] = headBefore[i];
      columns[i].rank?.remove();
      columns[i].control?.classList.remove('wui-data-sort');
      th.replaceChildren(...nodes);
      th.classList.remove('wui-data-less', 'wui-data-pick');
      delete th.dataset.way;
      delete th.dataset.sorted;
      if (sorted) th.setAttribute('aria-sort', sorted);
      else th.removeAttribute('aria-sort');
    });
    head.append(...headCells);
    if (bulk) {
      bulk.hidden = true;
      bulk.classList.remove('wui-data-bulk');
      bulkPlace.replaceWith(bulk);
    }
    box.querySelectorAll(':scope > input[type="hidden"][data-kept]').forEach((input) => input.remove());
    scroller.replaceWith(table);
    for (const node of [bar, selection, foot, sentinel, sortMenu, actionMenu]) node.remove();
    box.classList.remove('wui-data-detailed', 'wui-data-cards', 'wui-data-expands', 'wui-data-editable');
    groupSelect?.parentElement.remove();
    if (!hadClass) table.classList.remove('wui-table');
    wrapped.unwrap();
  };
}
