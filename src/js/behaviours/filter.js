/**
 * data-wui="filter" on a search field with data-of="id": shows only the entries of that element whose text, or data-words, has
 * every word that is typed. Entries are its children, or data-items="selector". Something with data-filter-group goes when none of its
 * entries is left. How many are left is said beside the field and read out; Escape empties the field. In a .wui-adorn,
 * data-count="inside" puts the count in the field itself.
 */
import { h } from '../shared/dom.js';
import { t } from '../shared/text.js';

// Letters without a mark to take off are written out, so "sonderborg" finds Sønderborg.
const SPELLED = { ø: 'o', æ: 'ae', ß: 'ss', ł: 'l', đ: 'd' };
const plain = (text) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[øæßłđ]/g, (letter) => SPELLED[letter]);

export function start(input) {
  const list = document.getElementById(input.dataset.of);
  if (!list) return;
  const entries = () => (input.dataset.items ? [...list.querySelectorAll(input.dataset.items)] : [...list.children]);
  const status = h('span', { class: 'wui-muted wui-filter-count', role: 'status' });
  const nothing = h('p', { class: 'wui-muted', hidden: true }, t('nothing'));
  const around = input.closest('.wui-adorn, .wui-group');
  // data-count="inside": the count stays in the field's frame, so the field is still one cell of a grid.
  (input.dataset.count === 'inside' && around?.matches('.wui-adorn') ? input : around || input).after(status);
  list.after(nothing);
  function draw() {
    const words = plain(input.value).split(/\s+/).filter(Boolean);
    const all = entries();
    let left = 0;
    for (const one of all) {
      const text = plain(`${one.textContent} ${one.dataset.words || ''}`);
      const fits = words.every((word) => text.includes(word));
      one.hidden = !fits;
      left += fits;
    }
    for (const group of list.querySelectorAll('[data-filter-group]')) group.hidden = !all.some((one) => !one.hidden && group.contains(one));
    status.textContent = words.length ? `${left} / ${all.length}` : `${all.length}`;
    nothing.hidden = left > 0;
  }
  const stop = new AbortController();
  input.addEventListener('input', draw, { signal: stop.signal });
  input.addEventListener('wui:refresh', draw, { signal: stop.signal });
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || input.value === '') return;
    event.preventDefault();
    input.value = '';
    draw();
  }, { signal: stop.signal });
  draw();
  return () => {
    stop.abort();
    entries().forEach((one) => { one.hidden = false; });
    list.querySelectorAll('[data-filter-group]').forEach((group) => { group.hidden = false; });
    status.remove();
    nothing.remove();
  };
}
