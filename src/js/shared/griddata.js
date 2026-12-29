/**
 * The rows of a data grid without the page around them: reading values, searching and sorting. Made for 100,000 rows:
 * each column's sort order is worked out once, when it is first asked for, and search text once, when somebody searches.
 */
import { language } from './text.js';

/** record.a.b for "a.b"; an array is read by number. */
export function get(record, path) {
  if (record === null || typeof record !== 'object') return undefined;
  if (Object.hasOwn(record, path)) return record[path];
  return path.split('.').reduce((at, part) => (at !== null && typeof at === 'object' && Object.hasOwn(at, part) ? at[part] : undefined), record);
}

/** A copy of the record with "a.b" set; the parts on the way are copied too. */
export function put(record, path, value) {
  const parts = Object.hasOwn(record, path) ? [path] : path.split('.');
  if (parts.some((part) => ['__proto__', 'constructor', 'prototype'].includes(part))) return record;
  const copy = (one) => (Array.isArray(one) ? [...one] : { ...one });
  const made = copy(record);
  let at = made;
  for (const part of parts.slice(0, -1)) at = at[part] = copy(at[part] ?? {});
  at[parts.at(-1)] = value;
  return made;
}

/** A value as words, whatever it is: an object in a cell must not stop the whole table. */
export const plain = (value) => (value !== null && typeof value === 'object' ? JSON.stringify(value) : String(value ?? ''));

const marks = new Map();
/** A number as people write it in the page's language: "12.400,50 kr." in Danish is 12400.5. NaN when there is none. */
export function number(value) {
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return Number(value);
  const text = String(value ?? '').trim();
  if (text === '') return NaN;
  if (/^-?\d+(\.\d+)?$/.test(text) && !/^-?\d{1,3}\.\d{3}$/.test(text)) return Number(text);
  let decimal = marks.get(language());
  if (!decimal) marks.set(language(), (decimal = new Intl.NumberFormat(language()).format(1.5).charAt(1) || '.'));
  const found = /[-−]?\d(?:[\d.,'\u00a0\u202f ]*\d)?/.exec(text);
  if (!found) return NaN;
  const digits = found[0].replace('−', '-').replace(decimal === ',' ? /[.'\u00a0\u202f ]/g : /[,'\u00a0\u202f ]/g, '').replace(',', '.');
  return Number(digits);
}

export const time = (value) => (typeof value === 'number' ? value : Date.parse(value));

const NUMERIC = new Set(['number', 'money', 'progress']);
const empty = (value) => value === undefined || value === null || value === '';

/**
 * A store of items. read(item, column) gives the raw value; words(item, column) what a person sees of it.
 * add/remove/change forget what was worked out.
 */
export function store(read, words) {
  let items = [];
  const ranks = new Map(); // field -> Float64Array by item.at; NaN is "nothing there"
  let haystack = null;
  let columns = [];

  const forget = () => {
    ranks.clear();
    haystack = null;
  };
  const number_ = () => items.forEach((item, at) => { item.at = at; });

  function rank(column) {
    let made = ranks.get(column.field);
    if (made) return made;
    made = new Float64Array(items.length);
    const raw = items.map((item) => read(item, column));
    let kind = NUMERIC.has(column.type) ? 'number' : column.type === 'date' ? 'date' : 'text';
    // A column of an ordinary table that says nothing about itself: numbers are still sorted as numbers.
    if (!column.type && raw.every((value) => empty(value) || /^[-−]?[\d.,\s\u00a0]+(\s?(%|kr\.?|€|\$))?$/.test(plain(value)))) kind = 'number';
    if (kind === 'text') {
      // Sorting the different words once is far less work than comparing 100,000 rows with each other.
      const all = raw.map((value) => (empty(value) ? '' : plain(value)));
      const collator = new Intl.Collator(language(), { numeric: true, sensitivity: 'base' });
      const order = new Map([...new Set(all)].sort(collator.compare).map((word, i) => [word, i]));
      all.forEach((word, at) => { made[at] = word === '' ? NaN : order.get(word); });
    } else {
      const as = kind === 'date' ? time : number;
      raw.forEach((value, at) => { made[at] = empty(value) ? NaN : as(value); });
    }
    ranks.set(column.field, made);
    return made;
  }

  function searchText() {
    haystack ??= items.map((item) => {
      let text = '';
      for (const column of columns) if (column.searchable) text += words(item, column) + '\u0001';
      return text.toLocaleLowerCase(language());
    });
    return haystack;
  }

  return {
    get all() { return items; },
    set columns(list) {
      columns = list;
      forget();
    },
    load(list) {
      items = list;
      number_();
      forget();
    },
    /** Rows that arrive later: the same key changes the row, a new one comes first. Returns true when something changed. */
    merge(changes) {
      const byKey = new Map(items.map((item) => [item.key, item]));
      const added = [];
      const gone = new Set();
      for (const { key, remove, apply, make } of changes) {
        const old = byKey.get(key);
        if (remove) {
          if (old) gone.add(old);
        } else if (old) {
          apply(old);
          gone.delete(old);
        } else {
          const item = make();
          byKey.set(key, item);
          added.push(item);
        }
      }
      if (gone.size || added.length) items = [...added, ...items].filter((item) => !gone.has(item));
      number_();
      forget();
      return true;
    },
    forget,
    /** Puts an item before the one with this key, or last; one that is there already moves. */
    place(item, before) {
      const list = items.filter((one) => one !== item && one.key !== item.key);
      const at = before === null || before === undefined ? -1 : list.findIndex((one) => one.key === before);
      list.splice(at < 0 ? list.length : at, 0, item);
      items = list;
      number_();
      forget();
    },
    /** The items that match, in order. sort is [{ column, desc }]; every test must say yes. */
    view(query, sort, tests = []) {
      const words_ = query.toLocaleLowerCase(language()).split(/\s+/).filter(Boolean);
      let list = items;
      if (words_.length) {
        const text = searchText();
        list = items.filter((item) => words_.every((word) => text[item.at].includes(word)));
      }
      if (tests.length) list = list.filter((item) => tests.every((passes) => passes(item)));
      if (!sort.length) return list;
      const keys = sort.map(({ column, desc }) => [rank(column), desc ? -1 : 1]);
      return (list === items ? [...list] : list).sort((a, b) => {
        for (const [ranked, way] of keys) {
          const [x, y] = [ranked[a.at], ranked[b.at]];
          if (x === y) continue;
          // Nothing there comes last, whichever way the column is sorted.
          if (Number.isNaN(x)) {
            if (Number.isNaN(y)) continue;
            return 1;
          }
          if (Number.isNaN(y)) return -1;
          return x < y ? -way : way;
        }
        return a.at - b.at;
      });
    }
  };
}

/** The numbers to show: 1 … 4 5 6 … 20, always the same count of places so the buttons do not move. */
export function pageList(page, pages, around = 1) {
  const places = around * 2 + 5;
  if (pages <= places) return Array.from({ length: pages }, (_, i) => i + 1);
  const from = Math.max(2, Math.min(page - around, pages - 2 - around * 2));
  const to = Math.min(pages - 1, Math.max(page + around, 3 + around * 2));
  const list = [1];
  if (from > 2) list.push(from === 3 ? 2 : null);
  for (let i = from; i <= to; i++) list.push(i);
  if (to < pages - 1) list.push(to === pages - 2 ? pages - 1 : null);
  list.push(pages);
  return list;
}

/** "amount,-date" for [{ field: 'amount' }, { field: 'date', desc: true }], and back. */
export const writeSort = (sort) => sort.map(({ field, desc }) => (desc ? '-' : '') + field).join(',');
export const readSort = (text) => String(text || '').split(',').filter(Boolean).map((part) => ({ field: part.replace(/^-/, ''), desc: part.startsWith('-') })).filter((one, i, all) => all.findIndex((other) => other.field === one.field) === i);
