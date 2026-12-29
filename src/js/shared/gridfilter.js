/**
 * The column filters and totals of a data grid, without the page around them. A filter is kept as the text a server is sent
 * (f.name=…): plain words, "100..500", "2026-01-01..2026-12-31" or "open,paid". See "The server contract" in the guide.
 */
import { number, plain, time } from './griddata.js';
import { language } from './text.js';

/** A longer text is cut here, as the server does. */
export const MOST_TEXT = 100;
const NUMBER = /^-?\d+(\.\d+)?$/;
const DAY = /^\d{4}-\d\d-\d\d$/;

export function kindOf(column) {
  const asked = column.th.dataset.filter;
  if (['text', 'number', 'date', 'choices'].includes(asked)) return asked;
  if (['number', 'money', 'progress'].includes(column.type)) return 'number';
  if (column.type === 'date') return 'date';
  if (['badge', 'icon'].includes(column.type)) return 'choices';
  return 'text';
}

// Never through the middle of a character made of two halves.
const cut = (text) => (text.length <= MOST_TEXT ? text : text.slice(0, /[\ud800-\udbff]/.test(text[MOST_TEXT - 1]) ? MOST_TEXT - 1 : MOST_TEXT));

export const ends = (text) => {
  const at = text.indexOf('..');
  return at < 0 ? ['', ''] : [text.slice(0, at), text.slice(at + 2)];
};

/** The filter text if it can be used, else ''. `listed` holds the only values of a column of choices, when there is such a list. */
export function cleanFilter(kind, text, listed = null) {
  const value = String(text ?? '');
  if (kind === 'choices') return [...new Set(value.split(',').filter((one) => one !== '' && one.length <= MOST_TEXT && (!listed || listed.has(one))))].slice(0, 100).join(',');
  if (kind === 'text') return cut(value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim());
  const [from, to] = ends(value);
  const fits = (one) => one === '' || (kind === 'number' ? NUMBER.test(one) : DAY.test(one) && !Number.isNaN(Date.parse(one)));
  return (from || to) && fits(from) && fits(to) ? `${from}..${to}` : '';
}

/** What a person typed in a number field ("12.400,50" in Danish) as the server reads it, or ''. */
export function typedNumber(text) {
  const n = number(text);
  const written = Number.isFinite(n) ? String(n) : '';
  return NUMBER.test(written) ? written : '';
}

/** The day of a value: "2026-12-24" of a day or of a full time, in this browser's time when the value says no other. */
export function dayOf(value) {
  const text = String(value ?? '');
  if (/^\d{4}-\d\d-\d\d/.test(text)) return text.slice(0, 10);
  const at = new Date(time(value));
  return Number.isNaN(at.getTime()) ? '' : `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
}

const empty = (value) => value === undefined || value === null || value === '';

/** (item) => whether it passes. read gives the raw value, words what a person sees; label the words of a listed choice. */
export function matcher(column, kind, filter, read, words) {
  if (kind === 'text') {
    const wanted = filter.toLocaleLowerCase(language());
    return (item) => words(item, column).toLocaleLowerCase(language()).includes(wanted);
  }
  if (kind === 'choices') {
    const wanted = new Set(filter.split(','));
    // A table written by hand shows the label where a list has the value: both count.
    for (const one of [...wanted]) if (column.looks.get(one)?.label) wanted.add(column.looks.get(one).label);
    return (item) => wanted.has(plain(read(item, column)));
  }
  const [from, to] = ends(filter);
  if (kind === 'date') {
    return (item) => {
      const value = read(item, column);
      const day = empty(value) ? '' : dayOf(value);
      return day !== '' && (!from || day >= from) && (!to || day <= to);
    };
  }
  const [low, high] = [from === '' ? -Infinity : Number(from), to === '' ? Infinity : Number(to)];
  return (item) => {
    const value = read(item, column);
    const n = empty(value) ? NaN : number(value);
    return n >= low && n <= high;
  };
}

/** sum, avg, min, max or count of one column over the items; null when there is nothing to add up. */
export function total(items, column, way, read) {
  let count = 0;
  let sum = 0;
  let low = Infinity;
  let high = -Infinity;
  for (const item of items) {
    const value = read(item, column);
    if (empty(value)) continue;
    if (way === 'count') {
      count++;
      continue;
    }
    const n = number(value);
    if (!Number.isFinite(n)) continue;
    count++;
    sum += n;
    low = Math.min(low, n);
    high = Math.max(high, n);
  }
  if (way === 'count') return count;
  if (!count) return null;
  return { sum, avg: sum / count, min: low, max: high }[way];
}

// ── Which columns are shown, where, and how wide ──
export const NARROWEST = 48;
export const WIDEST = 800;
export const width = (n) => Math.min(WIDEST, Math.max(NARROWEST, Math.round(n)));
const side = (text) => ({ start: 'start', left: 'start', end: 'end', right: 'end' })[text] || '';

/** The layout the head asks for. A layout is a list of { field, hidden, pin: ''|'start'|'end', width: 0 = its own }. */
export const firstLayout = (columns) => columns.map(({ field, th }) => ({ field, hidden: 'hidden' in th.dataset, pin: side(th.dataset.pin), width: th.dataset.width ? width(parseInt(th.dataset.width, 10) || 0) : 0 }));

export const writeLayout = (layout) => layout.map((one) => `${one.hidden ? '-' : ''}${one.field}${one.pin ? `:${one.pin[0]}` : ''}${one.width ? `:w${one.width}` : ''}`).join(',');

/** Text from a browser's storage or a link: only known columns, each once; what is not named keeps its first place. */
export function readLayout(text, first) {
  const known = new Map(first.map((one) => [one.field, one]));
  const list = [];
  for (const part of String(text || '').split(',')) {
    const [name, ...more] = part.split(':');
    const hidden = name.startsWith('-') && !known.has(name);
    const field = hidden ? name.slice(1) : name;
    if (!known.has(field) || list.some((one) => one.field === field)) continue;
    const wide = more.find((one) => /^w\d{1,4}$/.test(one));
    list.push({ field, hidden, pin: side(more.includes('s') ? 'start' : more.includes('e') ? 'end' : ''), width: wide ? width(Number(wide.slice(1))) : 0 });
  }
  first.forEach((one, at) => { if (!list.some((other) => other.field === one.field)) list.splice(at, 0, { ...one }); });
  // Something must be left to look at.
  if (list.length && list.every((one) => one.hidden)) list[0].hidden = false;
  return list;
}

/** As the columns stand: those pinned to the start, the others, those pinned to the end. */
export const inOrder = (layout) => ['start', '', 'end'].flatMap((pin) => layout.filter((one) => one.pin === pin));
