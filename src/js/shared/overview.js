/** What overviews share: a legend with counts that also filters, and the button that shows the table instead of the picture. */
import { h } from './dom.js';
import { t } from './text.js';

/**
 * filters('Levels', [{ key, word, icon, tone, mark }], changed): none pressed shows everything; pressed ones show only those.
 * `mark` is a small sample drawn by CSS (data-state) where an icon does not say it.
 */
export function filters(label, items, changed) {
  const only = new Set();
  const parts = new Map(items.map(({ key, word, icon, tone, mark }) => {
    const count = h('b', {}, '0');
    const button = h('button', { type: 'button', class: `wui-filter wui-${tone}`, 'aria-pressed': 'false', on: { click: () => {
      if (!only.delete(key)) only.add(key);
      button.setAttribute('aria-pressed', String(only.has(key)));
      changed();
    } } }, h('i', mark ? { 'data-state': key, 'aria-hidden': 'true' } : { class: `wui-icon-${icon}`, 'aria-hidden': 'true' }), h('span', {}, word), count);
    return [key, { button, count, last: 0 }];
  }));
  return {
    node: h('div', { class: 'wui-filters', role: 'group', 'aria-label': label }, [...parts.values()].map(({ button }) => button)),
    get active() { return only.size > 0; },
    has: (key) => only.size === 0 || only.has(key),
    count(key, value) {
      const part = parts.get(key);
      if (part.last === value) return;
      part.last = value;
      part.count.textContent = String(value);
    }
  };
}

/** A tool that is pressed while the table is shown; show(on) does the rest. */
export function tableTool(show) {
  const button = h('button', { type: 'button', class: 'wui-tool wui-icon-menu', 'aria-pressed': 'false', 'aria-label': t('asTable'), title: t('asTable'), on: { click: () => {
    const on = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(on));
    show(on);
  } } });
  return button;
}
