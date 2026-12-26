/** data-wui="command" on a dialog with a search field and links: Ctrl+K (or ⌘K) opens it, typing filters, Enter goes there. */
import { h, id } from '../shared/dom.js';
import { t } from '../shared/text.js';

export function start(dialog) {
  const search = dialog.querySelector('input');
  const list = dialog.querySelector('ul');
  if (!search || !list) return;
  const items = [...list.querySelectorAll('a, button')];
  items.forEach((item) => {
    item.id ||= id('command');
    item.tabIndex = -1;
    item.setAttribute('role', 'option');
    item.parentElement.setAttribute('role', 'presentation');
  });
  list.id ||= id('commands');
  list.setAttribute('role', 'listbox');
  for (const [name, value] of Object.entries({ role: 'combobox', 'aria-controls': list.id, 'aria-expanded': 'true', 'aria-autocomplete': 'list', autocomplete: 'off' })) search.setAttribute(name, value);

  const status = h('p', { class: 'wui-command-status', role: 'status' });
  list.after(status);
  let active = null;
  const shown = () => items.filter((item) => !item.parentElement.hidden);
  const mark = (item) => {
    active = item || null;
    items.forEach((other) => {
      other.setAttribute('aria-selected', String(other === active));
      other.classList.toggle('wui-active', other === active);
    });
    if (active) search.setAttribute('aria-activedescendant', active.id);
    else search.removeAttribute('aria-activedescendant');
    active?.scrollIntoView({ block: 'nearest' });
  };
  // Every word has to be there, in any order.
  const filter = () => {
    const words = search.value.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    items.forEach((item) => { item.parentElement.hidden = !words.every((word) => item.textContent.toLocaleLowerCase().includes(word)); });
    const left = shown();
    status.textContent = words.length === 0 ? '' : left.length ? `${left.length} ${t('found')}` : t('nothing');
    mark(left[0]);
  };
  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  on(search, 'input', filter);
  on(search, 'keydown', (event) => {
    const list = shown();
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (by && list.length) mark(list[(list.indexOf(active) + by + list.length) % list.length]);
    else if (event.key === 'Enter') active?.click();
    else return;
    event.preventDefault();
  });
  on(list, 'click', (event) => event.target.closest('[role="option"]') && dialog.close());
  on(document, 'keydown', (event) => {
    if (event.key?.toLowerCase() !== (dialog.dataset.wuiKey || 'k') || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (dialog.open) dialog.close();
    else dialog.showModal();
  });
  // Emptied when it closes: news of the opening comes a moment later, and would take the first letters of a fast typist.
  on(dialog, 'close', () => {
    search.value = '';
    filter();
  });
  filter();
  return () => {
    stop.abort();
    status.remove();
  };
}
