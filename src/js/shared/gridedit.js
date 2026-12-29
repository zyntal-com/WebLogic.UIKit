/**
 * Changing the rows of a data grid: in the cell or in a window, adding, deleting and undoing. One question to the server at
 * a time; what it says is wrong is shown at the field. The contract is in docs/guide/data.md, "Saving".
 */
import { h, id as newId } from './dom.js';
import { sendChange } from './ask.js';
import { dayOf } from './gridfilter.js';
import { pairs } from './gridcells.js';
import { get, number, plain, put } from './griddata.js';
import { language, t } from './text.js';

const MOST_UNDO = 20;

export function gridEdit(grid) {
  const { element, data, box, table, shown, signal, say, announce, keyField, parentField, cellMode } = grid;
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal });
  const undoes = data.undo !== 'off';

  const editable = (column) => !['actions', 'picture'].includes(column.type) && column.th.dataset.edit !== 'false' && column.field !== keyField && column.label !== '';
  const fields = shown.filter(editable);
  const kindOf = (column) => {
    const asked = column.th.dataset.editor;
    if (['text', 'textarea', 'number', 'date', 'select', 'checkbox'].includes(asked)) return asked;
    if (['number', 'money', 'progress'].includes(column.type)) return 'number';
    return column.type === 'date' ? 'date' : ['badge', 'icon'].includes(column.type) ? 'select' : 'text';
  };
  const locked = (item) => Boolean(item.record?._readonly);
  const empty = (value) => value === undefined || value === null || value === '';

  // ── A field and what is in it ──
  const holding = (input) => (input.type === 'checkbox' ? input.checked : input.value);
  /** Says whether the field still is as it was filled: then the value behind it, whatever its form, is left as it is. */
  const starts = new WeakMap();
  const untouched = (input) => starts.has(input) && !input.validity?.badInput && holding(input) === starts.get(input);
  /** Another day for a value that had a clock too: the time and the zone stay. */
  function onDay(was, day) {
    if (typeof was === 'string') return day + (/^\d{4}-\d\d-\d\d([T ].*)$/.exec(was)?.[1] ?? '');
    if (typeof was !== 'number') return day;
    const at = new Date(was);
    const [year, month, date] = day.split('-').map(Number);
    at.setFullYear(year, month - 1, date);
    return at.getTime();
  }
  function choicesOf(column) {
    const own = column.th.dataset.choices ? pairs(column.th.dataset.choices) : column.looks;
    if (own.size) return [...own].map(([value, look]) => [value, (column.th.dataset.choices ? look.look : look.label) || value]);
    const found = new Set(grid.all().map((item) => plain(get(item.record, column.field))).filter(Boolean));
    return [...found].slice(0, 200).sort(new Intl.Collator(language(), { numeric: true }).compare).map((value) => [value, value]);
  }
  function control(column, value) {
    const input = field(column, value);
    starts.set(input, holding(input));
    return input;
  }
  function field(column, value) {
    const kind = kindOf(column);
    const common = { 'aria-required': 'required' in column.th.dataset ? 'true' : null };
    if (kind === 'checkbox') return h('input', { ...common, type: 'checkbox', class: 'wui-box', checked: value === true || value === 'true' });
    if (kind === 'select') {
      const list = choicesOf(column);
      const now = plain(value);
      if (now && !list.some(([one]) => one === now)) list.unshift([now, now]);
      const select = h('select', { ...common, class: 'wui-input' }, 'required' in column.th.dataset && now ? null : h('option', { value: '' }, '–'), list.map(([one, words]) => h('option', { value: one }, words)));
      select.value = now;
      return select;
    }
    const length = column.th.dataset.maxlength || null;
    if (kind === 'textarea') return h('textarea', { ...common, class: 'wui-input', rows: 3, maxlength: length }, plain(value));
    if (kind === 'date') return h('input', { ...common, type: 'date', class: 'wui-input', value: empty(value) ? '' : dayOf(value) });
    const shownAs = kind === 'number' && !empty(value) && Number.isFinite(number(value)) ? number(value).toLocaleString(language(), { useGrouping: false, maximumFractionDigits: 20 }) : plain(value);
    return h('input', { ...common, type: 'text', class: 'wui-input', inputmode: kind === 'number' ? 'decimal' : null, maxlength: length, autocomplete: 'off', value: shownAs });
  }
  /** What the field now says, or what is wrong with it. */
  function read(column, input, was) {
    const kind = kindOf(column);
    if (kind === 'checkbox') return { value: input.checked };
    const text = input.value.trim();
    if (text === '') return 'required' in column.th.dataset || input.validity?.badInput ? { error: t('gridRequired') } : { value: was === '' || was === undefined ? was : kind === 'number' || kind === 'date' ? null : '' };
    if (kind === 'number') {
      const value = number(text);
      return Number.isFinite(value) && /\d/.test(text) && !/[^\d\s.,'\u00a0\u202f+\-−]/.test(text) ? { value } : { error: t('gridNotNumber') };
    }
    if (kind === 'date') return { value: onDay(was, text) };
    // Words that did not change keep their own kind: a number in a text column stays a number.
    return { value: was !== undefined && was !== null && text === plain(was) ? was : text };
  }
  const same = (a, b) => a === b || (empty(a) && empty(b));

  // ── Asking the server ──
  let line = Promise.resolve();
  const queued = (work) => (line = line.then(work, work));

  async function send(change) {
    if (!element.dispatchEvent(new CustomEvent('wui:change', { bubbles: true, cancelable: true, detail: change }))) return { ok: false, message: t('gridNotSaved'), errors: {} };
    if (!data.save) return { ok: true };
    let answer;
    let status = 0;
    try {
      answer = await sendChange(data.save, change, { signal });
      if (answer?.ok !== false) return { ok: true, item: answer?.item };
    } catch (error) {
      // A refusal is part of the work; only what nobody foresaw is worth a line in the console.
      if (![400, 409, 422].includes(error.status)) console.warn('wui: the change was not saved.', error.status ?? error.message);
      status = error.status ?? 0;
      answer = error.data ?? null;
    }
    const errors = {};
    for (const [name, list] of Object.entries(answer?.errors && typeof answer.errors === 'object' ? answer.errors : {})) {
      const messages = [list].flat().filter((one) => typeof one === 'string' && one);
      if (messages.length) errors[name.replace(/^(values|item)\./i, '').toLowerCase()] = messages.join(' ');
    }
    const message = (typeof answer?.detail === 'string' && answer.detail) || (typeof answer?.summary === 'string' && answer.summary) || (Object.keys(errors).length ? Object.values(errors).join(' ') : status ? t('gridNotSaved') : t('noAnswer'));
    return { ok: false, errors, message, item: status === 409 ? answer?.item : null };
  }

  /** Puts an accepted change into the rows the grid has. */
  function apply(change, item) {
    const { action, key } = change;
    if (action === 'delete') grid.remove(key);
    else if (action === 'create' || action === 'restore') grid.insert(item ? { ...change.values, ...item } : { ...change.values, [keyField]: key }, change.before);
    else if (action === 'update') {
      let record = grid.find(key)?.record;
      if (!record) return;
      if (item) record = { ...record, ...item };
      else for (const [field, value] of Object.entries(change.values)) record = put(record, field, value);
      grid.update(key, record);
    }
  }

  // ── Undo ──
  const past = [];
  const undo = undoes ? h('button', { type: 'button', class: 'wui-button wui-line wui-icon-undo', 'data-edit': 'undo', hidden: true }, h('span', {}, t('undo'))) : null;
  const remember = (name, changes) => {
    if (!undoes) return;
    past.push({ name, changes });
    if (past.length > MOST_UNDO) past.shift();
    showUndo();
  };
  function showUndo() {
    if (!undo) return;
    undo.hidden = !past.length;
    if (past.length) undo.setAttribute('aria-label', `${t('undo')}: ${past.at(-1).name}`);
  }
  function takeBack() {
    return queued(async () => {
      const entry = past.pop();
      if (!entry) return;
      showUndo();
      for (const [at, change] of entry.changes.entries()) {
        const answer = await send(change);
        if (signal.aborted) return;
        if (!answer.ok) {
          // What was not taken back can be tried again.
          past.push({ name: entry.name, changes: entry.changes.slice(at) });
          showUndo();
          grid.done();
          return announce(`${t('gridNotSaved')} ${answer.message}`, true);
        }
        if (change.action === 'move') grid.move(change.key, change.before);
        else apply(change, answer.item);
      }
      announce(`${t('gridUndone')}: ${entry.name}`);
      grid.done();
      if (!past.length) grid.focusRow(entry.changes.at(-1).key);
    });
  }

  // ── In the cell ──
  let edit = null; // { key, column, holder, input, message, was, busy }

  const cellOf = () => grid.find(edit.key)?.cells?.[edit.column.index];
  const nameOf = (column, key) => `${column.label}, ${grid.find(key) ? grid.rowName(grid.find(key)) : key}`;
  /** Puts the open field back into its cell, after the rows were drawn or changed. */
  function mount() {
    if (!edit) return;
    const td = cellOf();
    if (!td?.isConnected) {
      if (untouched(edit.input)) return void close();
      // What was typed waits for its row to come back.
      if (!edit.away && !edit.busy) announce(`${t('gridNotSaved')} ${edit.name}`, true);
      edit.away = true;
      return;
    }
    edit.away = false;
    if (edit.holder.parentNode !== td) td.replaceChildren(edit.holder);
    td.classList.add('wui-data-editing');
  }
  function close() {
    if (!edit) return null;
    const { key, column, holder } = edit;
    edit = null;
    const item = grid.find(key);
    const td = item?.cells?.[column.index] ?? holder.parentElement;
    holder.remove();
    if (!td) return null;
    td.classList.remove('wui-data-editing');
    if (item) grid.fill(td, column, item);
    grid.nav();
    return td;
  }
  function fail(text) {
    edit.message.textContent = text;
    edit.input.setAttribute('aria-invalid', 'true');
    edit.input.setAttribute('aria-describedby', edit.message.id);
    announce(`${edit.column.label}: ${text}`);
  }
  async function open(td) {
    let item = grid.itemOf(td.parentElement);
    const column = shown.find((one) => item?.cells?.[one.index] === td);
    if (!item || !column || !editable(column) || locked(item)) return;
    if (edit) {
      if (edit.key === item.key && edit.column === column) return edit.input.focus();
      if (edit.away && !edit.busy) {
        // Another field is wanted while the typed one is out of sight: it is given up, and said so.
        announce(`${t('gridNotSaved')} ${edit.name}`, true);
        close();
      } else {
        // A field that could not be saved keeps what was typed, and the person.
        if (!(await commit())) return void edit?.input.focus();
        if (edit) return;
        item = grid.find(item.key);
        if (!item) return;
      }
    }
    const was = get(item.record, column.field);
    const input = control(column, was);
    input.setAttribute('aria-label', say('gridEditing', { column: column.label, name: grid.rowName(item) }));
    const message = h('span', { class: 'wui-data-error', id: newId('error') });
    const holder = h('span', { class: 'wui-data-edit' }, input, message);
    edit = { key: item.key, column, holder, input, message, was, busy: false, name: nameOf(column, item.key) };
    // Typed anew, it is no longer known to be wrong, and leaving the field saves it again.
    for (const type of ['input', 'change']) input.addEventListener(type, () => input.removeAttribute('aria-invalid'));
    mount();
    input.focus();
    input.select?.();
  }
  /** Saves what is in the open field. True when the field is closed afterwards. */
  async function commit() {
    if (!edit) return true;
    const mine = edit;
    if (mine.busy) return mine.sending;
    if (untouched(mine.input)) {
      close();
      return true;
    }
    const { value, error } = read(mine.column, mine.input, mine.was);
    if (error) {
      fail(error);
      return false;
    }
    if (same(value, mine.was)) {
      close();
      return true;
    }
    mine.busy = true;
    mine.sending = save(mine, value);
    return mine.sending;
  }
  async function save(mine, value) {
    mine.holder.setAttribute('aria-busy', 'true');
    mine.input.readOnly = true;
    const { key, column } = mine;
    const name = nameOf(column, key);
    const change = { action: 'update', key, values: { [column.field]: value }, was: { [column.field]: mine.was ?? null } };
    const answer = await queued(() => send(change));
    if (signal.aborted) return true;
    mine.busy = false;
    mine.holder.removeAttribute('aria-busy');
    mine.input.readOnly = false;
    if (!answer.ok) {
      // Somebody else changed the row: what it is now is taken, and what was typed stays to be saved again or given up.
      if (answer.item) {
        apply({ action: 'update', key, values: {} }, answer.item);
        mine.was = get(answer.item, column.field);
        starts.delete(mine.input); // typing the old value again is a change now
        grid.done();
      }
      const message = answer.errors[column.field.toLowerCase()] || answer.message;
      if (edit === mine) fail(message);
      // Where the field cannot be seen, it is said where it can.
      if (edit !== mine || !mine.holder.isConnected) announce(`${name}: ${message}`, true);
      return false;
    }
    const focused = mine.holder.contains(document.activeElement);
    if (edit === mine) edit = null;
    mine.holder.parentElement?.classList.remove('wui-data-editing');
    mine.holder.remove();
    apply(change, answer.item);
    remember(name, [{ action: 'update', key, values: change.was, was: change.values }]);
    announce(`${t('gridSaved')}: ${name}`);
    grid.done();
    if (focused) grid.focusCell(key, column);
    return true;
  }
  /** The next field to edit after this one, along the rows. */
  function beside(key, column, way) {
    const list = grid.shownItems().filter((item) => !item.marker && !locked(item));
    const columns = grid.visible().filter(editable);
    let row = list.findIndex((item) => item.key === key);
    let at = columns.indexOf(column) + way;
    if (at < 0 || at >= columns.length) {
      row += way;
      at = way > 0 ? 0 : columns.length - 1;
    }
    return list[row] ? { key: list[row].key, column: columns[at] } : null;
  }

  if (cellMode) {
    on(table, 'keydown', async (event) => {
      if (!edit || !event.target.closest('.wui-data-edit')) return;
      const { key, column, input } = edit;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation(); // a window around the grid stays open
        if (edit.busy) return;
        close();
        grid.focusCell(key, column);
      } else if (event.key === 'Enter' && (input.localName !== 'textarea' || event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        if (await commit()) grid.focusCell(key, column);
      } else if (event.key === 'Tab') {
        const to = beside(key, column, event.shiftKey ? -1 : 1);
        if (!to) return;
        event.preventDefault();
        if (!(await commit())) return;
        const td = grid.focusCell(to.key, to.column);
        if (td) open(td);
      }
    });
    on(table, 'change', ({ target }) => { if (edit && target === edit.input && target.type === 'checkbox') commit(); });
    on(table, 'focusout', (event) => {
      if (!edit || grid.drawing() || !edit.holder.contains(event.target) || edit.holder.contains(event.relatedTarget)) return;
      // Looked at a moment later: the focus may only be passing, as when the rows are drawn anew.
      const mine = edit;
      setTimeout(() => { if (edit === mine && !mine.holder.contains(document.activeElement) && !mine.input.hasAttribute('aria-invalid')) commit(); });
    });
    // A mouse opens a field with two presses; a finger or a pen with one, on the cell that was already chosen or not.
    let touched = false;
    on(table, 'pointerdown', (event) => { touched = event.pointerType !== 'mouse' && event.pointerType !== ''; });
    const pressed = (event) => {
      const td = event.target.closest('td');
      if (!td || td.closest('table') !== table || event.target.closest('button, a, input, select, textarea, label')) return;
      if (event.type === 'dblclick' || touched) open(td);
    };
    on(table, 'dblclick', pressed);
    on(table, 'click', (event) => { if (touched) pressed(event); });
  }

  // ── In a window ──
  let dialog = null;
  function windowFor(titleText, body, confirm, danger = false) {
    dialog?.remove();
    const heading = h('h2', { id: newId('window') }, titleText);
    const cancel = h('button', { type: 'button', class: 'wui-button wui-line wui-neutral', 'data-window': 'cancel' }, t('gridCancel'));
    const ok = h('button', { type: 'button', class: `wui-button${danger ? ' wui-danger' : ''}`, 'data-window': 'ok' }, confirm);
    const mine = h('dialog', { class: 'wui-dialog wui-data-editor', 'aria-labelledby': heading.id },
      h('div', { class: 'wui-dialog-head' }, heading, h('button', { type: 'button', class: 'wui-close', 'data-window': 'cancel', 'aria-label': t('close') })),
      h('div', { class: 'wui-dialog-body wui-form' }, body),
      h('div', { class: 'wui-dialog-foot' }, cancel, ok));
    dialog = mine;
    box.append(mine);
    mine.addEventListener('close', () => {
      mine.remove();
      if (dialog === mine) dialog = null;
    });
    // While the answer is awaited the window stays: what was typed must not go before it is known to be kept.
    const busy = () => mine.hasAttribute('aria-busy');
    mine.addEventListener('click', (event) => { if (!busy() && event.target.closest('[data-window="cancel"]')) mine.close(); });
    mine.addEventListener('cancel', (event) => { if (busy()) event.preventDefault(); });
    mine.addEventListener('keydown', (event) => { if (busy() && event.key === 'Escape') event.preventDefault(); });
    // Nothing in here belongs to a form or a grid around it.
    for (const type of ['change', 'input']) mine.addEventListener(type, (event) => event.stopPropagation());
    mine.showModal();
    return { mine, ok };
  }

  /** A row in a window: an item to change, or none to add, under a parent in a tree. */
  function form(item, parent = null) {
    const summary = h('p', { class: 'wui-data-error', role: 'alert' });
    const rows = fields.map((column) => {
      const was = item ? get(item.record, column.field) : undefined;
      const input = control(column, was);
      input.id = newId('field');
      const message = h('span', { class: 'wui-data-error', id: `${input.id}-error` });
      const label = h('label', { class: 'wui-label', for: input.id }, column.label);
      const place = kindOf(column) === 'checkbox'
        ? h('div', { class: 'wui-field' }, h('label', { class: 'wui-check' }, input, column.label), message)
        : h('div', { class: 'wui-field' }, label, input, message);
      return { column, input, message, was, place };
    });
    const name = item ? grid.rowName(item) : '';
    const { mine, ok } = windowFor(item ? `${t('gridEdit')}: ${name}` : t('gridNewRow'), [summary, rows.map((row) => row.place)], t('gridSave'));
    const show = (row, text) => {
      row.message.textContent = text;
      if (text) {
        row.input.setAttribute('aria-invalid', 'true');
        row.input.setAttribute('aria-describedby', row.message.id);
      } else {
        row.input.removeAttribute('aria-invalid');
        row.input.removeAttribute('aria-describedby');
      }
    };
    const firstWrong = () => mine.querySelector('[aria-invalid="true"]')?.focus();
    /** A browser may close a window all the same (Escape twice): a refusal brings it back with what was typed. */
    function reopen() {
      if (mine.open) return;
      dialog?.remove();
      dialog = mine;
      box.append(mine);
      mine.showModal();
    }
    const waits = (yes) => {
      mine.toggleAttribute('aria-busy', yes);
      for (const one of [ok, ...mine.querySelectorAll('[data-window="cancel"]')]) {
        if (yes) one.setAttribute('aria-disabled', 'true');
        else one.removeAttribute('aria-disabled');
      }
    };
    async function save() {
      if (mine.hasAttribute('aria-busy')) return;
      summary.textContent = '';
      let values = {};
      const was = {};
      let wrong = false;
      for (const row of rows) {
        if (item && untouched(row.input)) {
          show(row, '');
          continue;
        }
        const { value, error } = read(row.column, row.input, row.was);
        show(row, error || '');
        if (error) wrong = true;
        else if (!item) { if (!empty(value)) values[row.column.field] = value; }
        else if (!same(value, row.was)) {
          values[row.column.field] = value;
          was[row.column.field] = row.was ?? null;
        }
      }
      if (wrong) return firstWrong();
      if (item && !Object.keys(values).length) return mine.close();
      let change;
      if (item) change = { action: 'update', key: item.key, values, was };
      else {
        if (parent !== null) values = { ...values, [parentField]: parent };
        change = { action: 'create', values, ...(parentField && { parent }) };
      }
      waits(true);
      const answer = await queued(() => send(change));
      waits(false);
      if (signal.aborted) return;
      if (!answer.ok) {
        reopen();
        const left = { ...answer.errors };
        for (const row of rows) {
          const key = row.column.field.toLowerCase();
          show(row, left[key] || '');
          delete left[key];
        }
        summary.textContent = Object.keys(left).length ? Object.values(left).join(' ') : Object.keys(answer.errors).length ? '' : answer.message;
        if (answer.item && item) {
          apply({ action: 'update', key: item.key, values: {} }, answer.item);
          for (const row of rows) {
            row.was = get(answer.item, row.column.field);
            // Fields nobody touched show the row as it now is; typed ones are compared with it from here on.
            if (untouched(row.input)) {
              const fresh = control(row.column, row.was);
              if (row.input.type === 'checkbox') row.input.checked = fresh.checked;
              else {
                if (row.input.localName === 'select' && ![...row.input.options].some((one) => one.value === fresh.value)) row.input.append(h('option', { value: fresh.value }, fresh.value));
                row.input.value = fresh.value;
              }
              starts.set(row.input, holding(row.input));
            } else starts.delete(row.input);
          }
          grid.done();
        }
        return firstWrong();
      }
      let key = item?.key;
      if (!item) {
        key = plain(get(answer.item, keyField) ?? (data.save ? '' : grid.newKey()));
        if (!key) console.warn('wui: the answer to "create" must carry the new row with its key.');
        change = { ...change, key, values: { ...values, [keyField]: get(answer.item, keyField) ?? key } };
      }
      mine.close();
      apply(change, answer.item);
      const called = `${item ? name : (grid.find(key) ? grid.rowName(grid.find(key)) : key)}`;
      if (item) remember(called, [{ action: 'update', key, values: was, was: change.values }]);
      else if (key) remember(called, [{ action: 'delete', key }]);
      announce(`${t(item ? 'gridSaved' : 'gridAdded')}: ${called}`);
      grid.done();
      grid.focusRow(key);
    }
    ok.addEventListener('click', save);
    mine.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || !event.target.matches('input')) return;
      event.preventDefault();
      save();
    });
    rows[0]?.input.focus();
  }

  // ── Deleting ──
  function remove(items) {
    const list = items.filter((item) => item && !locked(item));
    if (!list.length) return;
    if (list.some((item) => grid.hasChildren(item))) return announce(t('gridHasChildren'), true);
    const name = list.length === 1 ? grid.rowName(list[0]) : say('gridGroupRows', { n: list.length });
    const go = () => queued(async () => {
      const back = [];
      let failed = null;
      // Where the focus goes when the row is gone.
      const near = grid.neighbour(list);
      for (const item of list) {
        const change = { action: 'delete', key: item.key };
        const before = grid.after(item.key);
        const record = item.record;
        const answer = await send(change);
        if (signal.aborted) return;
        if (!answer.ok) {
          failed = `${grid.rowName(item)}: ${answer.message}`;
          continue;
        }
        if (edit?.key === item.key) close();
        apply(change);
        back.unshift({ action: 'restore', key: item.key, values: record, before });
      }
      if (back.length) remember(name, back);
      grid.done();
      announce(failed ?? `${t('gridDeleted')}: ${name}`, Boolean(failed));
      if (back.length) grid.focusRow(near);
    });
    if (undoes) return go();
    // Without undo it is asked first.
    const { mine, ok } = windowFor(t('gridDelete'), h('p', {}, say('gridSureDelete', { name })), t('gridDelete'), true);
    ok.addEventListener('click', () => {
      mine.close();
      go();
    });
    ok.focus();
  }

  /** A row that was dragged: kept where it is now, or put back. */
  function moved(change, was, prior, name) {
    return queued(async () => {
      const answer = await send(change);
      if (signal.aborted) return;
      if (!answer.ok) {
        grid.move(change.key, was);
        announce(`${t('notMoved')}. ${answer.message}`, true);
      } else {
        remember(name, [{ ...change, before: was, after: prior }]);
      }
      grid.done();
      grid.focusRow(change.key);
    });
  }

  if (undo) {
    on(undo, 'click', takeBack);
    on(box, 'keydown', (event) => {
      if (event.defaultPrevented || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.key.toLowerCase() !== 'z' || !past.length) return;
      if (event.target.closest('input:not([type="checkbox"]), textarea, select, dialog')) return;
      event.preventDefault();
      takeBack();
    });
  }

  return {
    undo, editable, locked,
    /** Whether this cell of the body can be opened to edit. */
    editableCell(td) {
      const item = grid.itemOf(td.parentElement);
      const column = shown.find((one) => item?.cells?.[one.index] === td);
      return Boolean(cellMode && column && editable(column) && !locked(item));
    },
    open, mount, form, remove, moved,
    editing: () => Boolean(edit),
    destroy() {
      if (edit) close();
      dialog?.remove();
      undo?.remove();
    }
  };
}
