/**
 * Any of the usual shapes of data to one: { x: { kind, values }, series: [{ key, name, values }] }. A value that is not
 * there is null and stays a gap; it is never drawn as zero.
 *   [{ month: '2026-01', sales: 12 }]   { month: [...], sales: [...] }   [12, 14, 9]   CSV text   a <table>
 * First tidy() makes rows of all of them, so that one more row can always be added; then special() or shape() reads the rows.
 */
import { language, t } from '../shared/text.js';
import { numbers, xWords } from './scale.js';

/** The most series that keep colours of their own. */
export const MOST = 8;
const PARTS = new Set(['pie', 'doughnut', 'polar', 'treemap']);
const DATE = /^\d{4}-\d\d(-\d\d)?([T ]\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:?\d\d)?)?$/;

/** A moment: a Date, '2026-01-31 10:00', or milliseconds as Date.now() gives them. */
export const isDate = (one) => one instanceof Date || (typeof one === 'number' ? one > 1e11 : DATE.test(String(one)));

// ── Numbers written as text ──
// '1,234' is a thousand in one country and a little more than one in another. These can be read in one way only:
const COMMA = /^[+-]?(\d{1,3}(\.\d{3})+,\d+|\d{1,3}(\.\d{3}){2,}|0*,\d+|\d{4,},\d+|\d{1,3},(\d{1,2}|\d{4,}))$/;
const POINT = /^[+-]?(\d{1,3}(,\d{3})+\.\d+|\d{1,3}(,\d{3}){2,}|0*\.\d+|\d{4,}\.\d+|\d{1,3}\.(\d{1,2}|\d{4,}))$/;
/** Without the spaces and apostrophes between thousands, and with a minus sign that JavaScript knows. */
const tight = (text) => text.trim().replace('\u2212', '-').replace(/[\s'\u2019](?=\d{3}\b)/g, '');

/** mark is the decimal sign: '.' or ','; ';' is a comma too, but then '1.234' has a decimal point. */
function number(value, mark = '.') {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  let text = tight(String(value ?? ''));
  if (text === '') return null;
  if (mark === '.' && /^[+-]?[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(text)) text = text.replaceAll(',', '');
  else if (mark === ',' && /^[+-]?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(text)) text = text.replaceAll('.', '').replace(',', '.');
  else if (mark !== '.') text = text.replace(',', '.');
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

const commaIn = (tag) => new Intl.NumberFormat(tag).format(1.5).includes(',');

/** (row, key) => number or null. The column itself says which decimal sign it has; where it does not, its source does. */
function reader({ rows, mark = '.', isCsv, plain }) {
  const marks = new Map();
  const proof = (keys) => {
    let [comma, point] = [false, false];
    for (const row of rows) for (const key of keys) {
      if (typeof row[key] !== 'string') continue;
      const text = tight(row[key]);
      comma ||= COMMA.test(text);
      point ||= POINT.test(text);
    }
    return comma === point ? null : comma ? ',' : '.';
  };
  const markOf = (key) => {
    if (!marks.has(key)) marks.set(key, proof([key]) || (isCsv && proof(Object.keys(rows[0]))) || (plain?.has(key) ? '.' : mark));
    return marks.get(key);
  };
  return (row, key) => (typeof row[key] === 'string' ? number(row[key], markOf(key)) : number(row[key]));
}

const warned = new Set();
/** '12 kr.' and '45%' are no numbers here; whoever wrote them should hear why the chart is empty. */
function complain(rows, key, read) {
  const texts = rows.map((row) => row[key]).filter((one) => typeof one === 'string' && one.trim() !== '');
  if (warned.has(key) || texts.length === 0 || !texts.every((one) => /^\s*[+\-\u2212]?\d[\d.,\s]*\D{0,4}$/.test(one))) return;
  const row = rows.find((one) => typeof one[key] === 'string' && one[key].trim() !== '' && read(one, key) === null);
  if (!row) return;
  warned.add(key);
  console.warn(`wui: the column '${key}' of a chart looks like numbers, but '${row[key]}' cannot be read as one. Send plain numbers, and the unit in data-unit.`);
}

/** '2026-01-31' means that day here, not midnight in Greenwich. */
const date = (value) => {
  const text = String(value);
  if (/^\d{4}-\d\d$/.test(text)) return new Date(+text.slice(0, 4), +text.slice(5) - 1, 1).getTime();
  if (/^\d{4}-\d\d-\d\d$/.test(text)) return new Date(+text.slice(0, 4), +text.slice(5, 7) - 1, +text.slice(8)).getTime();
  return new Date(text.replace(' ', 'T')).getTime();
};

/** A value of x as a number: a time in milliseconds (also from a Date or '2026-01-31'), or the number itself. */
export const momentOf = (value) => (value instanceof Date ? value.getTime() : typeof value === 'number' ? value : DATE.test(String(value)) ? date(value) : Number(value));

const separatorOf = (text) => [';', '\t', ','].map((one) => [one, text.split('\n', 1)[0].split(one).length]).sort((a, b) => b[1] - a[1])[0][0];

function csv(text) {
  const separator = separatorOf(text);
  const rows = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === separator || c === '\n') {
      rows.at(-1).push(cell.trim());
      cell = '';
      if (c === '\n') rows.push([]);
    } else cell += c;
  }
  rows.at(-1).push(cell.trim());
  const [head, ...body] = rows.filter((row) => row.some(Boolean));
  return body.map((row) => Object.fromEntries(head.map((name, i) => [name, row[i] ?? ''])));
}

function fromTable(table) {
  const [head, ...body] = [...table.rows];
  const names = head ? [...head.cells].map((cell) => cell.textContent.trim()) : [];
  const plain = new Set(); // columns with data-value: written for a script, so never with a decimal comma
  const rows = body.filter((row) => row.closest('tfoot') === null).map((row) => Object.fromEntries([...row.cells].map((cell, i) => {
    if (cell.dataset.value !== undefined) plain.add(names[i]);
    return [names[i], cell.dataset.value ?? cell.textContent.trim()];
  })));
  return { rows, plain, mark: commaIn(table.closest('[lang]')?.lang || language()) ? ',' : '.' };
}

const inPoints = (type) => type === 'scatter' || type === 'bubble';
/** One row as an object, whatever it came as; `place` counts values that have nothing but their order. */
export function tidyRow(row, place, type) {
  if (Array.isArray(row)) return inPoints(type) ? { x: row[0], y: row[1], ...(row.length > 2 && { size: row[2] }) } : Object.fromEntries(row.map((value, i) => [i === 0 ? 'x' : `y${i}`, value]));
  return typeof row === 'object' && row !== null ? row : { '#': place, value: row };
}

/** Rows of objects from any of the shapes above, and what is known about how their numbers are written. */
export function tidy(raw, type) {
  if (raw instanceof Element) return fromTable(raw);
  if (typeof raw === 'string') {
    const separator = separatorOf(raw);
    const comma = commaIn(language());
    // Files have semicolons where the comma is taken: it is the decimal sign. Is '1.234' a thousand? As the page's language has it.
    return { rows: csv(raw), isCsv: true, mark: separator === ';' ? (comma ? ',' : ';') : separator === '\t' && comma ? ',' : '.' };
  }
  if (raw && !Array.isArray(raw) && typeof raw === 'object') {
    if (Array.isArray(raw.data) || Array.isArray(raw.rows)) raw = Array.isArray(raw.data) ? raw.data : raw.rows;
    else {
      const keys = Object.keys(raw).filter((key) => Array.isArray(raw[key]));
      raw = (raw[keys[0]] || []).map((_, i) => Object.fromEntries(keys.map((key) => [key, raw[key][i]])));
    }
  }
  if (!Array.isArray(raw)) throw new Error('wui: a chart needs rows, columns, numbers, CSV or a table.');
  return { rows: raw.map((row, i) => tidyRow(row, i + 1, type)) };
}

const isEmpty = (value) => value === null || value === undefined || value === '';
const keysOf = (rows) => {
  const keys = new Set();
  for (const row of rows) for (const key in row) keys.add(key);
  return [...keys];
};
/** Columns with at least one number and nothing that is not one. */
const numeric = (rows, keys, read) => keys.filter((key) => rows.some((row) => read(row, key) !== null) && rows.every((row) => isEmpty(row[key]) || read(row, key) !== null));

/** A column may be called anything, also "constructor". */
const own = (names, key) => (Object.hasOwn(names, key) && names[key]) || key;

/** settings: { x: 'month', y: ['sales', 'cost'], names: { sales: 'Sales' } }; left out, the first column is x and the numbers are y. */
export function shape(source, { x, y, names = {}, type } = {}) {
  const { rows } = source;
  const read = reader(source);
  const keys = keysOf(rows);
  // Without a word about it, x is the first column that is not a number: { quarter, 2025, 2026 } arrives with the years
  // first, as objects put keys that look like numbers in front. A column with nothing in it yet says nothing about itself.
  const isNumbers = new Set(numeric(rows, keys, read));
  const xKey = x && (keys.includes(x) || !keys.length) ? x : keys.find((key) => !isNumbers.has(key) && rows.some((row) => !isEmpty(row[key]))) ?? keys[0];
  const yKeys = y?.length ? y : keys.filter((key) => key !== xKey && rows.some((row) => read(row, key) !== null));
  for (const key of y?.length ? y : keys) if (key !== xKey) complain(rows, key, read);
  const texts = rows.map((row) => row[xKey]);
  const filled = texts.filter((one) => !isEmpty(one));
  const kind = filled.length && filled.every(isDate) ? 'date' : filled.length && filled.every((one) => typeof one === 'number') ? 'number' : 'name';
  let values = texts.map((one) => (kind === 'date' ? (typeof one === 'number' ? one : one instanceof Date ? one.getTime() : date(one)) : kind === 'number' ? one : String(one ?? '')));
  let series = yKeys.map((key) => ({ key, name: own(names, key), values: rows.map((row) => read(row, key)) }));
  if (kind !== 'name') { // time only runs one way
    const order = values.map((_, i) => i).filter((i) => Number.isFinite(values[i])).sort((a, b) => values[a] - values[b]);
    values = order.map((i) => values[i]);
    series = series.map((one) => ({ ...one, values: order.map((i) => one.values[i]) }));
  }
  const others = PARTS.has(type) && kind === 'name' && values.length > MOST;
  if (others) { // more parts than colours: the smallest become one
    const [one] = series;
    const order = values.map((_, i) => i).sort((a, b) => (one.values[b] || 0) - (one.values[a] || 0));
    const [keep, rest] = [order.slice(0, MOST - 1), order.slice(MOST - 1)];
    values = [...keep.map((i) => values[i]), `${t('others')} (${rest.length})`];
    series = series.map((each) => ({ ...each, values: [...keep.map((i) => each.values[i]), rest.reduce((sum, i) => sum + (each.values[i] || 0), 0)] }));
  }
  if (series.length > MOST && type !== 'heat') {
    // A ninth colour nobody could tell from the others: the smallest go together.
    const size = (one) => one.values.reduce((sum, value) => sum + Math.abs(value || 0), 0);
    const large = new Set([...series].sort((a, b) => size(b) - size(a)).slice(0, MOST - 1));
    const rest = series.filter((one) => !large.has(one));
    series = [...series.filter((one) => large.has(one)), { key: '…', name: `${t('others')} (${rest.length})`, rest: true, values: values.map((_, i) => rest.reduce((sum, one) => (one.values[i] === null ? sum : (sum || 0) + one.values[i]), null)) }];
  }
  return { others: others ? MOST - 1 : undefined, x: { key: xKey, name: own(names, xKey), kind, values }, series };
}

/** Shapes that need more than one number for a place. Null when the type is none of them. */
export function special(source, options) {
  const { type } = options;
  const { rows } = source;
  const empty = { data: { x: { name: '', kind: 'name', values: [] }, series: [] } };

  if (inPoints(type)) {
    const read = reader(source);
    const keys = keysOf(rows);
    const numbers_ = numeric(rows, keys, read);
    const x = options.x && keys.includes(options.x) ? options.x : numbers_[0];
    const y = options.y?.[0] || numbers_.find((key) => key !== x);
    const size = options.size || (type === 'bubble' ? numbers_.find((key) => key !== x && key !== y) : undefined);
    const words = keys.filter((key) => !numbers_.includes(key) && rows.some((row) => !isEmpty(row[key])));
    const group = options.group || words[0];
    const label = options.label || words.find((key) => key !== group);
    const groups = [...new Set(rows.map((row) => String(row[group] ?? '')))];
    const names = options.names || {};
    const points = rows.map((row) => {
      const name = group ? String(row[group] ?? '') : y;
      const slot = groups.indexOf(String(row[group] ?? '')) + 1;
      return { x: read(row, x), y: read(row, y), size: size ? Math.max(0, read(row, size) ?? 0) : undefined, name: own(names, name), key: name, slot: slot > MOST ? 0 : Math.max(1, slot), label: label && String(row[label] ?? '') };
    }).filter((point) => point.x !== null && point.y !== null);
    const columns = { x: own(names, x), y: own(names, y), size: size && own(names, size), group: group && own(names, group) };
    return { points, columns, data: { x: { name: columns.x, kind: 'number', values: points.map((point) => point.x) }, series: [{ key: y, name: columns.y, values: points.map((point) => point.y) }] } };
  }

  if (type === 'candle') {
    const keys = keysOf(rows);
    const [open, high, low, close] = ['open', 'high', 'low', 'close'].map((name) => keys.find((key) => key.toLowerCase() === name));
    if (!open || !close) return empty;
    const data = shape(source, { ...options, y: [open, close, low, high].filter(Boolean) });
    const of = (key) => data.series.find((one) => key && one.key === key)?.values || data.x.values.map(() => null);
    const [o, c, lo, hi] = [open, close, low, high].map(of);
    data.series = [{
      key: 'close', name: options.names?.close || close, values: c.map((value, i) => (o[i] === null ? null : value)), from: o, high: hi, low: lo,
      text: (i, say) => `${say(o[i])} → ${say(c[i])}${lo[i] === null || hi[i] === null ? '' : `  (${say(lo[i])} – ${say(hi[i])})`}`
    }];
    return { data };
  }

  if (type === 'histogram') {
    const read = reader(source);
    const keys = keysOf(rows);
    const key = keys.includes(options.x) ? options.x : keys.find((one) => one !== '#' && rows.some((row) => read(row, one) !== null));
    const values = rows.map((row) => read(row, key)).filter((value) => value !== null).sort((a, b) => a - b);
    if (values.length === 0) return empty;
    const [low, high] = [values[0], values.at(-1)];
    // As many bins as tell the shape without its noise (Freedman and Diaconis), on round numbers.
    const spread = values[Math.floor(values.length * 0.75)] - values[Math.floor(values.length * 0.25)];
    const want = options.bins || Math.min(40, Math.max(5, Math.round((high - low) / ((2 * spread) / Math.cbrt(values.length) || 1)) || 1));
    const { marks, step } = numbers(low, high, want);
    const bins = marks.slice(0, -1).map((from, i) => ({ from, count: values.filter((value) => value >= from && (value < marks[i + 1] || (i === marks.length - 2 && value <= marks[i + 1]))).length }));
    const say = (value) => String(Number(value.toPrecision(8)));
    return { data: { x: { name: options.names?.[key] || key || '', kind: 'name', values: bins.map((bin) => `${say(bin.from)}–${say(bin.from + step)}`) }, series: [{ key: 'count', name: t('count'), values: bins.map((bin) => bin.count) }] } };
  }

  if (type === 'waterfall') {
    const data = shape(source, options);
    const [one] = data.series;
    if (!one) return { data };
    const plus = (a, b) => Number((a + b).toPrecision(12)); // 0.1 and 0.2 make 0.3
    let sum = 0;
    const from = [];
    const values = one.values.map((value) => {
      from.push(sum);
      sum = plus(sum, value || 0);
      return value === null ? null : sum;
    });
    // The total stands among the names, so they all have to be text: it is no date and no number.
    data.x = { ...data.x, kind: 'name', values: [...data.x.values.map(xWords(data.x, options.clock)), t('total')] };
    const steps = [...one.values, sum];
    data.series = [{
      ...one, from: [...from, 0], values: [...values, sum], steps, slots: [...one.values.map((value) => (value < 0 ? 2 : 1)), 0],
      text: (i, say) => (i < steps.length - 1 && steps[i] > 0 ? '+' : '') + say(steps[i])
    }];
    return { data };
  }

  if (type === 'range') { // two columns, or [from, to] in one: floating bars, or a band with data-kind="line"
    const pairs = rows.map((row) => (Object.values(row).some(Array.isArray) ? Object.fromEntries(Object.entries(row).flatMap(([key, value]) => (Array.isArray(value) ? [[`${key} `, value[0]], [key, value[1]]] : [[key, value]]))) : row));
    const data = shape({ ...source, rows: pairs }, options);
    const [low, high, ...rest] = data.series;
    if (!high) return { data }; // one column only is no range
    data.series = [{ ...high, name: options.names?.[high.key] || high.name, from: low.values, values: high.values.map((value, i) => (low.values[i] === null ? null : value)) }, ...rest];
    return { data };
  }
  return null;
}
