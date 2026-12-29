/**
 * The shape of a data grid's rows: groups with their counts and sums, and tree rows under their parents. It works out which
 * rows are seen and in what order; behaviours/grid.js draws them. See docs/guide/data.md.
 */
import { h } from './dom.js';
import { total } from './gridfilter.js';
import { get, number, plain } from './griddata.js';
import { t } from './text.js';

const WAYS = { sum: 'gridSum', avg: 'gridAverage', min: 'gridMin', max: 'gridMax', count: 'gridCount' };

export function gridRows(grid) {
  const { data, shown, state, say, valueOf, wordsOf, remote, parentField, keyField } = grid;
  const byField = new Map(shown.map((column) => [column.field, column]));
  const closed = new Set(); // groups a person folded
  const turned = new Set(); // tree rows a person opened or closed, against how they start
  const openAll = 'treeOpen' in data;
  const summed = shown.filter((column) => Object.hasOwn(WAYS, column.th.dataset.total ?? ''));
  const parentOf = (item) => plain(get(item.record, parentField));

  const groupColumn = () => (state.group ? byField.get(state.group) : null);
  const groupKey = (item, column) => plain(valueOf(item, column));

  /** The rows of one level lie together: the group is sorted first, in the way the person sorted it, if they did. */
  function sortFor(sort) {
    const column = groupColumn();
    if (!column) return sort;
    const own = sort.find((one) => one.column === column);
    return [{ column, desc: own?.desc ?? false }, ...sort.filter((one) => one !== own)];
  }

  function groupsOf(view, column) {
    const groups = new Map();
    for (const item of view) {
      const key = groupKey(item, column);
      let group = groups.get(key);
      if (!group) groups.set(key, (group = { key, words: wordsOf(item, column) || '–', items: [] }));
      group.items.push(item);
      item.group = group;
    }
    for (const group of groups.values()) {
      // A server knows the whole group; the browser has only what is on the page.
      const told = remote ? state.groups?.[group.key] : null;
      group.open = !closed.has(group.key);
      group.count = Number(told?.count ?? group.items.length);
      group.totals = summed.map((column_) => {
        const way = column_.th.dataset.total;
        const value = told ? number(told.totals?.[column_.field]) : total(group.items, column_, way, valueOf);
        return { column: column_, way, value };
      }).filter((one) => one.value !== null && Number.isFinite(one.value));
    }
    return groups;
  }

  /** The rows of a group that is folded leave one mark behind, so that its head is still on a page. */
  function grouped(view, column) {
    const units = [];
    for (const group of groupsOf(view, column).values()) {
      if (group.open) units.push(...group.items);
      else units.push({ marker: true, group, key: `group:${group.key}` });
    }
    return units;
  }

  /** Parents before their children, both in the order of the view. While searching or filtering, the way to a match shows. */
  function tree(view, all, narrowed) {
    const byKey = new Map(all.map((item) => [item.key, item]));
    let list = view;
    if (narrowed) {
      const keep = new Set(view);
      for (const item of view) {
        for (let up = byKey.get(parentOf(item)); up && !keep.has(up); up = byKey.get(parentOf(up))) keep.add(up);
      }
      // In the order they have among themselves: matches sorted as asked, the others as the list has them.
      list = [...view, ...[...keep].filter((item) => !view.includes(item)).sort((a, b) => a.at - b.at)];
    }
    const here = new Set(list);
    const children = new Map();
    const roots = [];
    for (const item of list) {
      const parent = byKey.get(parentOf(item));
      if (parent && parent !== item && here.has(parent)) {
        if (!children.has(parent)) children.set(parent, []);
        children.get(parent).push(item);
      } else roots.push(item);
    }
    const units = [];
    const seen = new Set();
    const walk = (siblings, level) => siblings.forEach((item, at) => {
      if (seen.has(item)) return;
      seen.add(item);
      const under = children.get(item) || [];
      Object.assign(item, { level, posinset: at + 1, setsize: siblings.length, kids: under.length, open: narrowed || openAll !== turned.has(item.key) });
      units.push(item);
      if (item.open) walk(under, level + 1);
      else under.forEach(function hide(one) { if (!seen.has(one)) { seen.add(one); (children.get(one) || []).forEach(hide); } });
    });
    walk(roots, 1);
    // Rows that are each other's parents have no root: they are shown rather than lost.
    for (const item of list) if (!seen.has(item)) walk([item], 1);
    return units;
  }

  function headRow(group, width) {
    const column = groupColumn();
    const parts = group.totals.map(({ column: one, way, value }) => h('span', {}, `${one.label}, ${t(WAYS[way]).toLocaleLowerCase()}: ${grid.shownValue(one, value, way)}`));
    const button = h('button', { type: 'button', class: `wui-button wui-plain wui-neutral wui-small wui-icon-chevron`, 'data-go': 'group', 'data-group': group.key, 'aria-expanded': String(group.open) },
      h('span', {}, `${column.label}: `, h('bdi', {}, group.words)));
    return h('tr', { class: 'wui-data-group', role: 'row' }, h('td', { colspan: width, role: grid.navigates ? 'gridcell' : 'cell' }, h('div', {}, button, h('span', { class: 'wui-muted' }, say('gridGroupRows', { n: group.count })), parts)));
  }

  /** The indent, the arrow and the state of a tree row. */
  function treeRow(item, tr, td, name) {
    tr.setAttribute('aria-level', item.level);
    tr.setAttribute('aria-posinset', item.posinset);
    tr.setAttribute('aria-setsize', item.setsize);
    if (item.kids) tr.setAttribute('aria-expanded', String(item.open));
    else tr.removeAttribute('aria-expanded');
    td.classList.add('wui-data-node');
    td.style.setProperty('--wui-level', item.level - 1);
    let twist = td.querySelector(':scope > .wui-data-twist');
    if (!twist) td.prepend((twist = h('button', { type: 'button', 'data-go': 'twist', tabindex: '-1' })));
    twist.className = item.kids ? 'wui-data-twist wui-button wui-plain wui-neutral wui-square wui-small wui-icon-chevron' : 'wui-data-twist';
    twist.disabled = !item.kids;
    if (item.kids) {
      twist.setAttribute('aria-expanded', String(item.open));
      twist.setAttribute('aria-label', `${t(item.open ? 'gridCollapse' : 'gridExpand')}: ${name}`);
    } else {
      twist.removeAttribute('aria-expanded');
      twist.removeAttribute('aria-label');
    }
  }

  return {
    groupColumn,
    sortFor,
    /** What is seen, in order: items, and a mark for each folded group. */
    shape(view, all, narrowed) {
      if (parentField) return tree(view, all, narrowed);
      const column = groupColumn();
      return column ? grouped(view, column) : view;
    },
    headRow,
    treeRow,
    hasChildren: (item, all) => Boolean(parentField) && all.some((one) => parentOf(one) === String(get(item.record, keyField) ?? item.key)),
    parentOf: (item) => (parentField ? parentOf(item) : ''),
    foldGroup(key) {
      if (!closed.delete(key)) closed.add(key);
    },
    twist(key, open) {
      const is = openAll !== turned.has(key);
      if (open === is) return false;
      if (!turned.delete(key)) turned.add(key);
      return true;
    }
  };
}
