/**
 * data-wui="pick" around a <select>: our own list with search and, for multiple, ticks. The real select stays in the form
 * and keeps the value; every choice is written to it, so posting, validation and instant save work as always.
 */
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
  holder.append(button, panel);
  anchor(button, panel);
  const tab = select.tabIndex;
  select.tabIndex = -1; // one stop with the keyboard, one control for screen readers: our button
  select.setAttribute('aria-hidden', 'true');

  let shown = []; // [option, item]
  let active = -1;

  /** The empty choice is a real one in a field that may be left empty. */
  const offered = (option) => !option.hidden && (option.value !== '' || (!select.multiple && !select.required && !off(option)));

  function label() {
    const chosen = [...select.selectedOptions].filter((option) => option.value !== '').map((option) => option.label);
    text.textContent = chosen.length === 0 ? (select.options[0]?.value === '' ? select.options[0].label : t('choose'))
      : chosen.length > 2 ? `${chosen.length} ${t('selected')}` : chosen.join(', ');
    button.setAttribute('aria-label', `${name}: ${text.textContent}`);
    button.disabled = select.matches(':disabled');
    for (const attribute of ['aria-invalid', 'aria-describedby']) {
      const value = select.getAttribute(attribute);
      if (value === null) button.removeAttribute(attribute);
      else button.setAttribute(attribute, value);
    }
    shown.forEach(([option, item]) => item.setAttribute('aria-selected', String(option.selected)));
  }

  function draw() {
    const term = search.value.trim().toLocaleLowerCase();
    let group = null;
    const rows = [];
    shown = [];
    for (const option of select.options) {
      if (!offered(option) || !option.label.toLocaleLowerCase().includes(term)) continue;
      const parent = option.parentElement;
      if (parent.localName === 'optgroup' && parent !== group) rows.push(h('li', { class: 'wui-option-group', role: 'presentation' }, parent.label));
      group = parent;
      const item = h('li', { id: `${listId}-${option.index}`, class: 'wui-option', role: 'option', 'data-value': option.value, 'aria-selected': String(option.selected), 'aria-disabled': off(option) ? 'true' : null }, option.label || t('choose'));
      rows.push(item);
      shown.push([option, item]);
    }
    if (rows.length === 0) rows.push(h('li', { class: 'wui-option wui-muted', role: 'option', 'aria-disabled': 'true' }, t('nothing')));
    list.replaceChildren(...rows);
    if (term) status.textContent = shown.length ? `${shown.length} ${t('found')}` : t('nothing');
    highlight(term ? 0 : Math.max(0, shown.findIndex(([option]) => option.selected)));
  }

  function highlight(index) {
    active = shown.length ? (index + shown.length) % shown.length : -1;
    shown.forEach(([, item], i) => item.classList.toggle('wui-active', i === active));
    if (active < 0) return search.removeAttribute('aria-activedescendant');
    search.setAttribute('aria-activedescendant', shown[active][1].id);
    shown[active][1].scrollIntoView({ block: 'nearest' });
  }

  function choose(index) {
    const option = shown[index]?.[0];
    if (!option || off(option)) return;
    highlight(index);
    option.selected = select.multiple ? !option.selected : true;
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
    label();
    if (!select.multiple) panel.hidePopover();
  }

  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  on(panel, 'beforetoggle', (event) => {
    if (event.newState !== 'open') return;
    panel.style.setProperty('min-width', `${button.offsetWidth}px`);
    search.value = '';
    status.textContent = '';
    draw();
  });
  on(panel, 'toggle', (event) => (event.newState === 'open' ? search.focus() : button.isConnected && document.activeElement === document.body && button.focus()));
  on(search, 'input', draw);
  on(search, 'keydown', (event) => {
    if (event.key === 'ArrowDown') highlight(active + 1);
    else if (event.key === 'ArrowUp') highlight(active - 1);
    else if (event.key === 'Enter') choose(active);
    else return;
    event.preventDefault();
  });
  on(list, 'pointerdown', (event) => event.pointerType === 'mouse' && event.target !== list && event.preventDefault()); // the focus stays in the search field
  on(list, 'click', (event) => choose(shown.findIndex(([, item]) => item === event.target.closest('[data-value]'))));
  on(button, 'keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    panel.showPopover();
  });
  on(select, 'change', label);
  on(select, 'focus', () => button.focus()); // the label, and WebLogic when the field is wrong
  closeOnLeave(panel, button, stop.signal);
  watchState(select, label, stop.signal);
  const options = new MutationObserver(() => (panel.matches(':popover-open') ? draw() : undefined, label()));
  options.observe(select, { childList: true, subtree: true });
  const fieldset = select.closest('fieldset');
  if (fieldset) watchState(fieldset, label, stop.signal);
  keepDrawn(element, select, label, stop.signal);
  return () => {
    stop.abort();
    options.disconnect();
    button.remove();
    panel.remove();
    select.tabIndex = tab;
    select.removeAttribute('aria-hidden');
    made.unwrap();
  };
}
