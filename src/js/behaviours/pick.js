/**
 * data-wui="pick" around a <select>: our own list with search and, for multiple, ticks. The real select stays in the form
 * and keeps the value; every choice is written to it, so posting, validation and instant save work as always.
 * data-chips shows what is chosen as chips that can be removed, data-create lets a new value be written (the server must
 * accept it), data-max="3" limits how many; an option may have data-icon and data-note, and <hr> draws a line. Search ignores accents (data-exact does not). data-separator="," lets typed or pasted text bring
 * several values, data-create-on-blur keeps what was typed when the list closes, data-search="false" has no search field.
 * In the chips the arrows move, Shift and Ctrl+A mark several, Delete takes them away.
 * wui:show, wui:shown, wui:hide, wui:hidden; wui:add and wui:remove with { value } (can be refused), wui:select with
 * { value } and wui:change with { value: [...] }.
 */
import { fire, forget, keep, settled } from '../shared/component.js';
import { anchor, closeOnLeave, h, id, keepDrawn, watchState } from '../shared/dom.js';
import { t } from '../shared/text.js';

const off = (option) => option.disabled || (option.parentElement.localName === 'optgroup' && option.parentElement.disabled);
import { wrap } from '../shared/wrap.js';

export function start(element) {
  const made = wrap(element, 'select', 'wui-pick');
  if (!made) return;
  const holder = made.box;
  const select = made.control;
  const listId = id('list');
  const name = select.labels?.[0]?.firstChild?.textContent?.trim() || select.getAttribute('aria-label') || '';
  const text = h('span', {});
  const status = h('div', { class: 'wui-sr', role: 'status' });
  const list = h('ul', { id: listId, class: 'wui-list', role: 'listbox', tabindex: '-1', 'aria-label': name, 'aria-multiselectable': select.multiple ? 'true' : null });
  const search = h('input', { type: 'text', class: 'wui-input', role: 'combobox', 'aria-label': `${t('search')}: ${name}`, 'aria-controls': listId, 'aria-expanded': 'true', 'aria-autocomplete': 'list', autocomplete: 'off', placeholder: t('search') });
  const panel = h('div', { popover: 'auto', id: id('pick') }, h('div', { class: 'wui-pick-search' }, search), list, status);
  const button = h('button', { type: 'button', class: 'wui-input', popovertarget: panel.id, 'aria-haspopup': 'listbox' }, text);
  const chips = 'chips' in element.dataset && select.multiple ? h('ul', { class: 'wui-pick-chips', 'aria-label': `${t('chosen')}: ${name}` }) : null;
  const create = 'create' in element.dataset;
  const most = Number(element.dataset.max) || Infinity;
  const fold = (words) => ('exact' in element.dataset ? words : words.normalize('NFD').replace(/\p{M}/gu, '')).toLocaleLowerCase();
  const apart = element.dataset.separator || '';
  const searching = element.dataset.search !== 'false';
  if (!searching) search.parentElement.hidden = true;
  if (chips) {
    holder.classList.add('wui-pick-boxed');
    holder.append(chips);
  }
  holder.append(button, panel);
  anchor(button, panel);
  const full = () => select.multiple && select.selectedOptions.length >= most;
  const tab = select.tabIndex;
  select.tabIndex = -1; // one stop with the keyboard, one control for screen readers: our button
  select.setAttribute('aria-hidden', 'true');

  let shown = []; // [option, item]
  let active = -1;

  /** The empty choice is a real one in a field that may be left empty. */
  const offered = (option) => !option.hidden && (option.value !== '' || (!select.multiple && !select.required && !off(option)));

  function label() {
    const chosen = [...select.selectedOptions].filter((option) => option.value !== '').map((option) => option.label);
    text.textContent = chips ? t('choose') : chosen.length === 0 ? (select.options[0]?.value === '' ? select.options[0].label : t('choose'))
      : chosen.length > 2 ? `${chosen.length} ${t('selected')}` : chosen.join(', ');
    button.setAttribute('aria-label', `${name}: ${chips && chosen.length ? chosen.join(', ') : text.textContent}`);
    button.disabled = select.matches(':disabled');
    chips?.replaceChildren(...[...select.selectedOptions].filter((option) => option.value !== '').map((option) => h('li', { class: 'wui-chip wui-primary' }, option.label,
      h('button', { type: 'button', class: 'wui-close', 'aria-label': `${t('remove')} ${option.label}`, disabled: button.disabled || off(option), on: { click: () => remove(option) } }))));
    marked.clear();
    holder.toggleAttribute('data-invalid', select.getAttribute('aria-invalid') === 'true');
    for (const attribute of ['aria-invalid', 'aria-describedby']) {
      const value = select.getAttribute(attribute);
      if (value === null) button.removeAttribute(attribute);
      else button.setAttribute(attribute, value);
    }
    shown.forEach(([option, item]) => item.setAttribute('aria-selected', String(!!option?.selected)));
  }

  const values = () => [...select.selectedOptions].map((option) => option.value).filter((value) => value !== '');
  let handing = false;
  function tell() {
    // A filter form of WebLogic (data-wl-filter) loads the page again on this change and gives the focus back to what
    // had it, found by name: that has to be the select, not our button.
    const hand = holder.contains(document.activeElement) && select.form?.hasAttribute('data-wl-filter');
    if (hand) {
      handing = true;
      select.focus({ preventScroll: true });
    }
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
    if (hand) {
      handing = false;
      button.focus({ preventScroll: true });
    }
    fire(element, 'change', { kind: 'pick', value: values() });
  }
  /** Chosen or not, asked first. False when it was refused or nothing changed. */
  function set(option, on) {
    if (option.selected === on) return false;
    if (!fire(element, on ? 'add' : 'remove', { kind: 'pick', value: option.value, option }, true)) return false;
    option.selected = on;
    if (on) fire(element, 'select', { kind: 'pick', value: option.value, option });
    return true;
  }
  /** A value by itself: one that is there, else (where new ones are allowed) a new one. */
  function take(words) {
    const wanted = String(words).trim();
    if (!wanted) return false;
    let option = [...select.options].find((one) => one.value === wanted || fold(one.label) === fold(wanted));
    if (option && (off(option) || option.selected)) return false;
    if (full()) return false;
    const made = !option;
    if (made) {
      if (!create) return false;
      option = new Option(wanted, wanted);
      option.dataset.wuiNew = '';
      option.selected = false;
      select.append(option);
    }
    if (set(option, true)) return true;
    if (made) option.remove();
    return false;
  }

  function remove(option) {
    const at = [...select.selectedOptions].indexOf(option);
    if (!set(option, false)) return;
    tell();
    label();
    (chips?.querySelectorAll('button')[Math.max(0, at - 1)] ?? button).focus();
  }

  function draw() {
    const term = fold(search.value.trim());
    let group = null;
    const rows = [];
    shown = [];
    for (const option of select.querySelectorAll('option, hr')) {
      if (option.localName === 'hr') {
        if (!term && rows.length) rows.push(h('li', { class: 'wui-option-rule', role: 'presentation' }));
        continue;
      }
      if (!offered(option) || !fold(option.label).includes(term)) continue;
      const parent = option.parentElement;
      if (parent.localName === 'optgroup' && parent !== group) rows.push(h('li', { class: 'wui-option-group', role: 'presentation' }, parent.label));
      group = parent;
      const item = h('li', { id: `${listId}-${option.index}`, class: 'wui-option', role: 'option', 'data-value': option.value, 'aria-selected': String(option.selected), 'aria-disabled': off(option) || (full() && !option.selected) ? 'true' : null },
        option.dataset.icon ? h('span', { class: `wui-option-icon wui-icon-${option.dataset.icon}`, 'aria-hidden': 'true' }) : null,
        option.dataset.note ? h('span', { class: 'wui-option-text' }, option.label, h('small', {}, option.dataset.note)) : option.label || t('choose'));
      rows.push(item);
      shown.push([option, item]);
    }
    const typed = search.value.trim();
    if (create && typed && !full() && ![...select.options].some((option) => option.label.toLocaleLowerCase() === typed.toLocaleLowerCase() || option.value.toLocaleLowerCase() === typed.toLocaleLowerCase())) {
      const item = h('li', { id: `${listId}-new`, class: 'wui-option', role: 'option', 'data-value': '', 'data-new': true, 'aria-selected': 'false' }, t('addNew').replace('{}', () => typed));
      rows.push(item);
      shown.push([null, item]);
    }
    if (rows.length === 0) rows.push(h('li', { class: 'wui-option wui-muted', role: 'option', 'aria-disabled': 'true' }, t('nothing')));
    list.replaceChildren(...rows);
    if (term) status.textContent = shown.length ? `${shown.length} ${t('found')}` : t('nothing');
    if (full()) status.textContent = t('atMost').replace('{}', () => String(most));
    highlight(term ? 0 : Math.max(0, shown.findIndex(([option]) => option?.selected)));
  }

  function highlight(index) {
    active = shown.length ? (index + shown.length) % shown.length : -1;
    shown.forEach(([, item], i) => item.classList.toggle('wui-active', i === active));
    const at = searching ? search : list;
    if (active < 0) return at.removeAttribute('aria-activedescendant');
    at.setAttribute('aria-activedescendant', shown[active][1].id);
    shown[active][1].scrollIntoView({ block: 'nearest' });
  }

  function choose(index) {
    const row = shown[index];
    if (!row) return;
    const [option] = row;
    if (!option) {
      // A value of the visitor's own: it joins the select, so it is posted like the others.
      if (!take(search.value)) return;
      search.value = '';
    } else if (off(option) || (full() && !option.selected)) return;
    else {
      highlight(index);
      if (!set(option, select.multiple ? !option.selected : true) && select.multiple) return;
    }
    tell();
    label();
    if (!select.multiple) panel.hidePopover();
    else if (row[0] === null || full()) draw();
  }

  /** Several at once; what finds no place stays in the field. */
  function several(words) {
    const left = words.filter((one) => one.trim() && !take(one));
    search.value = left.join(apart);
    tell();
    label();
    if (panel.matches(':popover-open')) draw();
  }
  const parts = (words) => words.split(apart).flatMap((one) => one.split(/\r?\n/));

  // ── The chips, with the keyboard ──
  const marked = new Set();
  let from = 0;
  const crosses = () => [...(chips?.querySelectorAll('button') ?? [])];
  function mark(a, b) {
    marked.clear();
    crosses().forEach((cross, i) => {
      const on = a !== null && i >= Math.min(a, b) && i <= Math.max(a, b);
      cross.parentElement.classList.toggle('wui-selected', on);
      if (on) marked.add(i);
    });
  }
  function chipKey(event) {
    const all = crosses();
    const at = all.indexOf(event.target);
    if (at < 0) return;
    const rtl = getComputedStyle(holder).direction === 'rtl';
    const step = event.key === (rtl ? 'ArrowRight' : 'ArrowLeft') ? -1 : event.key === (rtl ? 'ArrowLeft' : 'ArrowRight') ? 1 : 0;
    if (step) {
      const to = at + step;
      if (to >= all.length) return (event.preventDefault(), mark(null), button.focus());
      if (to < 0) return event.preventDefault();
      if (event.shiftKey) {
        if (!marked.size) from = at;
        mark(from, to);
      } else mark(null);
      all[to].focus();
    } else if (event.key.toLowerCase() === 'a' && (event.ctrlKey || event.metaKey)) mark(0, all.length - 1);
    else if (event.key === 'Delete' || event.key === 'Backspace') {
      const chosen = [...select.selectedOptions].filter((option) => option.value !== '');
      const goes = (marked.size ? [...marked] : [at]).map((i) => chosen[i]).filter((option) => option && !off(option));
      if (goes.filter((option) => set(option, false)).length) {
        tell();
        label();
        (crosses()[Math.max(0, at - 1)] ?? button).focus();
      }
    } else if (event.key === 'Escape') mark(null);
    else return;
    event.preventDefault();
  }

  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  on(panel, 'beforetoggle', (event) => {
    const opening = event.newState === 'open';
    // A press elsewhere closes it whatever anybody says; opening can be refused.
    if (!fire(element, opening ? 'show' : 'hide', { kind: 'pick', panel }, opening)) return event.preventDefault();
    if (!opening) {
      if ('createOnBlur' in element.dataset && search.value.trim() && take(search.value)) {
        search.value = '';
        tell();
        label();
      }
      return;
    }
    panel.style.setProperty('min-width', `${button.offsetWidth}px`);
    search.value = '';
    status.textContent = '';
    draw();
  });
  on(panel, 'toggle', (event) => {
    const opened = event.newState === 'open';
    if (opened) (searching ? search : list).focus();
    else if (button.isConnected && document.activeElement === document.body) button.focus();
    settled(panel).then(() => fire(element, opened ? 'shown' : 'hidden', { kind: 'pick', panel }));
  });
  on(search, 'input', () => {
    if (apart && search.value.includes(apart)) {
      const words = parts(search.value);
      const rest = words.pop();
      several(words);
      search.value = [search.value, rest].filter(Boolean).join(apart);
    }
    draw();
  });
  on(search, 'paste', (event) => {
    const words = event.clipboardData?.getData('text/plain') ?? '';
    if (!apart || (!words.includes(apart) && !/\n/.test(words.trim()))) return;
    event.preventDefault();
    several(parts(search.value + words));
  });
  on(searching ? search : list, 'keydown', (event) => {
    if (event.key === 'ArrowDown') highlight(active + 1);
    else if (event.key === 'ArrowUp') highlight(active - 1);
    else if (event.key === 'Enter' || (!searching && event.key === ' ')) choose(active);
    else if (event.key === 'Backspace' && chips && !search.value && select.selectedOptions.length) {
      if (set(select.selectedOptions[select.selectedOptions.length - 1], false)) {
        tell();
        label();
        draw();
      }
    }
    else return;
    event.preventDefault();
  });
  on(list, 'pointerdown', (event) => event.pointerType === 'mouse' && event.target !== list && event.preventDefault()); // the focus stays in the search field
  on(list, 'click', (event) => choose(shown.findIndex(([, item]) => item === event.target.closest('[data-value]'))));
  on(button, 'keydown', (event) => {
    if (event.key === 'Backspace' && chips && select.selectedOptions.length) {
      if (set(select.selectedOptions[select.selectedOptions.length - 1], false)) {
        tell();
        label();
      }
      return;
    }
    if (chips && crosses().length && event.key === (getComputedStyle(holder).direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft')) {
      event.preventDefault();
      return crosses().at(-1).focus();
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    panel.showPopover();
  });
  if (chips) on(chips, 'keydown', chipKey);
  on(select, 'change', label);
  on(select, 'focus', () => handing || button.focus()); // the label, and WebLogic when the field is wrong
  if (document.activeElement === select) button.focus({ preventScroll: true }); // focused before we were here
  closeOnLeave(panel, button, stop.signal);
  watchState(select, label, stop.signal);
  const options = new MutationObserver(() => (panel.matches(':popover-open') ? draw() : undefined, label()));
  options.observe(select, { childList: true, subtree: true });
  const fieldset = select.closest('fieldset');
  if (fieldset) watchState(fieldset, label, stop.signal);
  keepDrawn(element, select, label, stop.signal);
  const done = (changed) => {
    if (changed) {
      tell();
      label();
      if (panel.matches(':popover-open')) draw();
    }
    return changed;
  };
  keep(element, 'pick', {
    element,
    get isShown() { return panel.matches(':popover-open'); },
    show() {
      if (button.disabled || panel.matches(':popover-open')) return false;
      panel.showPopover();
      return panel.matches(':popover-open');
    },
    hide() {
      if (!panel.matches(':popover-open')) return false;
      panel.hidePopover();
      return true;
    },
    toggle() {
      return panel.matches(':popover-open') ? this.hide() : this.show();
    },
    update: () => {
      label();
      if (panel.matches(':popover-open')) draw();
    },
    focus: () => button.focus(),
    getValues: values,
    add(value, words) {
      // A label of its own for a value that is not there yet.
      if (words !== undefined && ![...select.options].some((one) => one.value === String(value))) {
        const option = new Option(String(words), String(value));
        option.dataset.wuiNew = '';
        select.append(option);
        if (select.multiple) option.selected = false;
      }
      return done(take(value));
    },
    remove(value) {
      const option = [...select.selectedOptions].find((one) => one.value === String(value));
      return done(!!option && set(option, false));
    },
    clear() {
      const gone = [...select.selectedOptions].filter((option) => option.value !== '' && !off(option)).filter((option) => set(option, false));
      if (gone.length && !select.multiple) select.selectedIndex = select.options[0]?.value === '' ? 0 : -1;
      return done(gone.length > 0);
    }
  });
  return () => {
    forget(element, 'pick');
    stop.abort();
    options.disconnect();
    button.remove();
    panel.remove();
    chips?.remove();
    holder.classList.remove('wui-pick-boxed');
    select.tabIndex = tab;
    select.removeAttribute('aria-hidden');
    made.unwrap();
  };
}
