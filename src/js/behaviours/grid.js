/**
 * data-wui="grid": a table that sorts, searches, pages and chooses rows. The rows are the table's own, a JSON list, or come
 * from a server a page at a time (as JSON or as <tr> HTML). Without the script it stays the table it is. See docs/guide/data.md.
 */
import { askServer, calm } from '../shared/ask.js';
import { anchor, h, id as newId, rove } from '../shared/dom.js';
import { cell, fill, pairs, words } from '../shared/gridcells.js';
import { get, pageList, plain, readSort, store as makeStore, writeSort } from '../shared/griddata.js';
import { each } from '../shared/live.js';
import { language, t } from '../shared/text.js';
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

  const chosen = new Set();
  const open = new Set();
  const flash = new Set();
  const state = { q: '', sort: [], page: 1, size: 10, total: 0, phase: 'ready' };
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
  };
  if (inAddress) fromAddress();

  function keep(push) {
    if (storage) {
      try { localStorage.setItem(storage, JSON.stringify({ sort: writeSort(state.sort), size: state.size })); } catch { /* private window */ }
    }
    if (!inAddress) return;
    const url = new URL(location.href);
    const put = (key, value, usual) => (value === usual ? url.searchParams.delete(prefix + key) : url.searchParams.set(prefix + key, value));
    put('q', state.q, '');
    put('sort', writeSort(state.sort), firstSort);
    put('size', String(state.size), String(firstSize));
    put('page', String(grows ? 1 : state.page), '1');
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
  table.setAttribute('role', 'table');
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
  if (detail) addHead(h('th', { scope: 'col', class: 'wui-data-toggle', role: 'columnheader' }, h('span', { class: 'wui-sr' }, t('gridDetails'))));
  box.classList.add(detail ? 'wui-data-detailed' : 'wui-data-cards');
  const width = () => columns.length + extra;

  // ── Rows ──
  const classOf = (column) => [column.less && 'wui-data-less', ['number', 'money'].includes(column.type) && 'wui-end', column.type === 'actions' && 'wui-data-actions', column === title && 'wui-data-title', `wui-data-is-${column.type || 'text'}`].filter(Boolean).join(' ');
  const actionButton = (column, item) => cell({ ...column, type: 'actions', first: title }, item.record || { [title.field]: wordsOf(item, title) });
  const rowName = (item) => wordsOf(item, title) || item.key;

  function fillCell(td, column, record) {
    td.replaceChildren(cell(column, record));
  }

  /** The row of an item, made the first time it is shown. */
  function rowFor(item) {
    if (item.tr && item.ready) return item.tr;
    let tr = item.tr;
    if (!tr) {
      tr = h('tr', { 'data-key': item.key }, columns.filter((column) => !column.chooser).map((column) => {
        const td = h('td', { class: classOf(column) });
        fillCell(td, column, item.record);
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
      td.setAttribute('role', 'cell');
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
      td?.setAttribute('role', 'cell');
    }
    if (picks && !item.box) {
      item.box = h('input', { type: 'checkbox', class: 'wui-box' });
      const td = h('td', { class: 'wui-data-pick', role: 'cell' }, item.box);
      tr.prepend(td);
      added.push(td);
      item.ownBox = true;
    }
    if (item.box && (item.record || item.ownBox)) {
      item.box.setAttribute('aria-label', say('gridSelect', { name: rowName(item) }));
      if (data.name) Object.assign(item.box, { name: data.name, value: item.key });
    }
    if (detail) {
      item.toggle ??= h('button', { type: 'button', class: `wui-button wui-plain wui-neutral wui-square wui-small wui-icon-${icon('detail', 'chevron')}`, 'data-go': 'detail', 'aria-expanded': 'false' });
      item.toggle.setAttribute('aria-label', `${t('gridDetails')}: ${rowName(item)}`);
      const td = h('td', { class: 'wui-data-toggle', role: 'cell' }, item.toggle);
      tr.prepend(td);
      added.push(td);
    }
    byRow.set(tr, item);
    item.ready = true;
    return tr;
  }

  function detailFor(item) {
    if (item.detail?.firstChild.colSpan === width()) return item.detail;
    const list = h('dl');
    for (const column of shown) {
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
    item.detail = h('tr', { class: 'wui-data-detail', id: `${table.id}-detail-${serial++}`, role: 'row' }, h('td', { colspan: width(), role: 'cell' }, list));
    byRow.set(item.detail, item); // a button down there belongs to the same row
    return item.detail;
  }

  const note = (...content) => h('tr', { class: 'wui-data-note', role: 'row' }, h('td', { colspan: width(), role: 'cell' }, h('div', {}, content)));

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

  function draw() {
    absorb(observer.takeRecords());
    const held = body.contains(document.activeElement) || pager.contains(document.activeElement) ? document.activeElement : null;
    let total = state.total;
    if (state.phase === 'loading' && !items.length) {
      setRows(Array.from({ length: Math.min(state.size || 8, 8) }, () => h('tr', { class: 'wui-data-ghost', 'aria-hidden': 'true' }, Array.from({ length: width() }, () => h('td', {}, h('span', { class: 'wui-skeleton' }))))));
      say_(t('loading'));
      pager.replaceChildren();
      if (more) more.hidden = true;
      return;
    }
    if (remote) items = store.all;
    else {
      const view = store.view(state.q, state.sort.map((one) => ({ column: columns.find((column) => column.field === one.field), desc: one.desc })).filter((one) => one.column));
      total = state.total = view.length;
      const pages = state.size ? Math.max(1, Math.ceil(total / state.size)) : 1;
      state.page = Math.min(state.page, pages);
      items = !state.size ? view : grows ? view.slice(0, state.page * state.size) : view.slice((state.page - 1) * state.size, state.page * state.size);
      state.view = view;
    }
    const list = [];
    for (const item of items) {
      const tr = rowFor(item);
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
      setRows([note(h('span', {}, state.q ? t('nothing') : data.empty || t('noData')), state.q && h('button', { type: 'button', class: 'wui-button wui-line wui-small', 'data-go': 'unsearch' }, t('gridClearSearch')))]);
    } else setRows(list);

    const pages = state.size ? Math.max(1, Math.ceil(total / state.size)) : 1;
    const from = grows || !state.size ? 1 : (state.page - 1) * state.size + 1;
    say_(state.phase === 'error' ? t('notLoaded') : !total ? (state.q ? t('nothing') : data.empty || t('noData'))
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
    if (held && held.isConnected && document.activeElement !== held) held.focus({ preventScroll: true });
    fit();
    element.dispatchEvent(new CustomEvent('wui:grid', { bubbles: true, detail: { total, page: state.page, size: state.size, shown: items.length, sort: writeSort(state.sort), q: state.q } }));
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
    chooseAll.hidden = remote || count >= state.total || state.total <= page.length;
    chooseAll.textContent = say('gridSelectAll', { n: state.total });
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
      const once = async (number, size) => {
        const answer = await askServer(data.src, { page: number, size, sort: writeSort(state.sort), q: state.q }, { signal: asking.signal, html: mode === 'html' });
        if (mode === 'html') {
          const { holder, rows: list } = parse(answer.html);
          return { list, total: Number(holder.dataset.total ?? NaN), page: Number(holder.dataset.page) };
        }
        const records = Array.isArray(answer) ? answer : answer.items;
        if (!Array.isArray(records)) throw new Error('wui: a page of rows is { items: [...] }.');
        const paged = answer.pagination || answer;
        return { list: records_(records).map(itemFor), total: Number(paged.totalItems ?? paged.total ?? records.length), page: Number(paged.page), size: Number(paged.pageSize) };
      };
      let { list, total, page, size } = await once(whole ? 1 : state.page, need);
      if (mine !== turn || signal.aborted) return;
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
        focused?.querySelector('button, a[href], input')?.focus({ preventScroll: true });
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
    item.tr?.querySelectorAll(':scope > .wui-data-toggle').forEach((td) => td.remove());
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
    }
  });
  if (bulk) {
    on(bulk, 'click', (event) => {
      const target = event.target.closest('[data-action]');
      if (!target) return;
      const byKey = new Map(store.all.map((item) => [item.key, item]));
      const keys = [...chosen];
      act(target.dataset.action, keys, keys.map((key) => byKey.get(key)).filter(Boolean).map(rowData), true);
    });
  }
  on(box, 'change', ({ target }) => {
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
    const view = () => JSON.stringify([state.q, state.sort, grows ? 0 : state.page, state.size]);
    const before = view();
    const had = state.page;
    state.sort = readSort(firstSort);
    state.size = firstSize;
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
  const sized = new ResizeObserver(fit);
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
    if (bulk) {
      bulk.hidden = true;
      bulk.classList.remove('wui-data-bulk');
      bulkPlace.replaceWith(bulk);
    }
    box.querySelectorAll(':scope > input[type="hidden"][data-kept]').forEach((input) => input.remove());
    scroller.replaceWith(table);
    for (const node of [bar, selection, foot, sentinel, sortMenu, actionMenu]) node.remove();
    box.classList.remove('wui-data-detailed', 'wui-data-cards');
    if (!hadClass) table.classList.remove('wui-table');
    wrapped.unwrap();
  };
}
