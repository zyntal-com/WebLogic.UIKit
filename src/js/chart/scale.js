/** Scales and their round marks: numbers, dates, and names. */
import { language } from '../shared/text.js';

/** Round steps around low and high: 1, 2, 2.5 or 5 times a power of ten. */
export function numbers(low, high, count) {
  // 0.3 and 0.1 + 0.2 are the same value for people, and too close for any mark to lie between them.
  if (!(high - low > Math.max(Math.abs(low), Math.abs(high)) * 1e-9)) [low, high] = low === 0 ? [0, 1] : [Math.min(0, low), Math.max(0, high)];
  const rough = (high - low) / Math.max(1, count);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].find((one) => one * power >= rough * 0.999) * power;
  const from = Math.floor(low / step + 1e-9) * step;
  const to = Math.ceil(high / step - 1e-9) * step;
  const marks = [];
  for (let i = 0; from + i * step <= to + step / 2; i++) marks.push(Number((from + i * step).toPrecision(12)));
  return { marks, low: marks[0], high: marks.at(-1), step };
}

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Steps people read time in; months and years are counted on the calendar. */
const STEPS = [[SECOND, 1], [SECOND, 5], [SECOND, 15], [SECOND, 30], [MINUTE, 1], [MINUTE, 5], [MINUTE, 15], [MINUTE, 30], [HOUR, 1], [HOUR, 3], [HOUR, 6], [HOUR, 12], [DAY, 1], [DAY, 2], [DAY, 7], [DAY, 14], ['month', 1], ['month', 3], ['month', 6], ['year', 1], ['year', 2], ['year', 5], ['year', 10], ['year', 25], ['year', 100]];
const sizeOf = ([unit, n]) => (unit === 'month' ? 30.4 * DAY : unit === 'year' ? 365.25 * DAY : unit) * n;

/** Does any of them have a time of day, or are they whole days? */
const hasClock = (values) => values.some((value) => { const d = new Date(value); return d.getHours() || d.getMinutes() || d.getSeconds(); });

/** Marks on whole hours, days, months of the reader's own time; no hours when the data are whole days. */
export function dates(values, count, [low, high] = [values[0], values.at(-1)], clock = {}) {
  const steps = hasClock(values) ? STEPS : STEPS.filter((one) => sizeOf(one) >= DAY);
  const step = steps.find((one) => (high - low) / sizeOf(one) <= count) || STEPS.at(-1);
  const [unit, n] = step;
  const at = new Date(low);
  const marks = [];
  if (unit === 'year') at.setFullYear(Math.ceil((at.getFullYear() + (at.getMonth() || at.getDate() > 1 ? 1 : 0)) / n) * n, 0, 1);
  else if (unit === 'month') at.setMonth(Math.ceil((at.getMonth() + (at.getDate() > 1 || at.getHours() ? 1 : 0)) / n) * n, 1);
  else if (unit === DAY) {
    if (at.getHours() || at.getMinutes() || at.getSeconds()) at.setDate(at.getDate() + 1);
    if (n >= 7) at.setDate(at.getDate() + ((8 - at.getDay()) % 7)); // weeks begin on Mondays
  }
  if (typeof unit !== 'number' || unit === DAY) at.setHours(0, 0, 0, 0);
  else {
    const midnight = new Date(low).setHours(0, 0, 0, 0);
    at.setTime(midnight + Math.ceil((low - midnight) / (unit * n)) * unit * n);
  }
  for (let guard = 0; at <= high && guard < 200; guard++) {
    if (at >= low) marks.push(at.getTime());
    if (unit === 'year') at.setFullYear(at.getFullYear() + n);
    else if (unit === 'month') at.setMonth(at.getMonth() + n);
    else if (unit === DAY) at.setDate(at.getDate() + n); // a day in March has 23 hours
    else at.setTime(at.getTime() + unit * n);
  }
  const format = unit === 'year' ? { year: 'numeric' } : unit === 'month' ? { month: 'short', ...(high - low > 330 * DAY && { year: '2-digit' }) } : unit === DAY ? { day: 'numeric', month: 'short' } : unit === SECOND ? { hour: '2-digit', minute: '2-digit', second: '2-digit' } : high - low >= DAY ? { weekday: 'short', hour: '2-digit', minute: '2-digit' } : { hour: '2-digit', minute: '2-digit' };
  const words = new Intl.DateTimeFormat(language(), { ...format, ...clock });
  return { marks, text: (value) => words.format(value) };
}

/** Under bars and other places of their own: what tells these very dates apart, however far they lie from each other. */
export function slotDates(values, clock = {}) {
  const all = values.map((value) => new Date(value));
  const same = (part) => all.every((one) => one[part]() === all[0][part]());
  const year = !same('getFullYear') && { year: '2-digit' };
  const oneDay = !year && same('getMonth') && same('getDate');
  let format;
  if (hasClock(values)) {
    const close = values.length > 1 && (values.at(-1) - values[0]) / (values.length - 1) < MINUTE;
    format = { ...(!oneDay && { day: 'numeric', month: 'short', ...year }), hour: '2-digit', minute: '2-digit', ...(close && { second: '2-digit' }) };
  } else if (all.some((one) => one.getDate() !== 1)) format = { day: 'numeric', month: 'short', ...year };
  else format = year && all.every((one) => one.getMonth() === 0) ? { year: 'numeric' } : { month: 'short', ...year };
  const words = new Intl.DateTimeFormat(language(), { ...format, ...clock });
  return (value) => words.format(value);
}

/** A date as it is said in the tooltip: with a time only when the data has times. */
export function wholeDate(values, clock = {}) {
  const timed = hasClock(values);
  const quick = timed && values.length > 1 && values.at(-1) - values[0] < 6 * HOUR;
  const format = quick ? { hour: '2-digit', minute: '2-digit', second: '2-digit' } : timed ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' };
  const words = new Intl.DateTimeFormat(language(), { ...format, ...clock });
  return (value) => words.format(value);
}

/** How many decimals a number really has: 2.5 has one, 1e-7 has seven. The dust of 0.1 + 0.2 does not count. */
function decimals(value) {
  if (Number.isInteger(value)) return 0;
  const [body, power = 0] = String(Number(value.toPrecision(12))).split('e');
  return Math.max(0, (body.split('.')[1] || '').length - power);
}
const largestOf = (values) => values.reduce((most, value) => Math.max(most, Math.abs(value || 0)), 0);
const style = (options) => { const words = new Intl.NumberFormat(language(), options); return (value) => words.format(value); };
/** For what is very small: 4E-8 instead of a row of zeros. */
const tiny = () => { const [say, zero] = [style({ notation: 'scientific', maximumFractionDigits: 4 }), style({})]; return (value) => (value === 0 ? zero(0) : say(value)); };

/** Whole numbers with four digits are most often years, and nobody writes 2,026. */
export const likeYears = (values) => values.length > 0 && values.every((value) => Number.isInteger(value) && value >= 1000 && value < 3000);

/** Numbers on an axis, one style for all its marks: in full under 10,000, short from there when that is still the truth. */
export function numberText({ marks, step, tens }, unit = '', { years = false } = {}) {
  const largest = largestOf(marks);
  const [short, exact] = [2, 12].map((digits) => style({ notation: 'compact', maximumFractionDigits: digits }));
  let say;
  if (largest >= 10000 && marks.every((mark) => short(mark) === exact(mark))) say = short; // '1M' for 1,000,500 is no short form
  else if (largest < 1e-4 && largest > 0) say = tiny();
  else {
    // As many decimals as the step really has: 2.5 must not become 3.
    const digits = Math.min(12, decimals(step));
    say = style({ minimumFractionDigits: tens ? 0 : digits, maximumFractionDigits: digits, useGrouping: !years });
  }
  return (value) => say(value) + unit;
}

/** Values in full, as in the tooltip and the table: the same decimals for all, and more for one that would lose itself. */
export function valueText(values, unit = '', { years = false } = {}) {
  const real = values.filter(Number.isFinite);
  const largest = largestOf(real);
  const power = (value) => Math.floor(Math.log10(value));
  // Three decimals do for most; values that differ less than that need more to be told apart.
  const spread = real.reduce((a, b) => Math.max(a, b), -Infinity) - real.reduce((a, b) => Math.min(a, b), Infinity);
  const most = spread > largest * 1e-9 ? Math.min(12, Math.max(3, 2 - power(spread))) : 3;
  let digits = 0;
  for (const value of real) if ((digits = Math.max(digits, decimals(value))) >= most) break;
  digits = Math.min(digits, most);
  const say = style({ maximumFractionDigits: digits, minimumFractionDigits: digits, useGrouping: !years });
  const small = tiny();
  const finer = new Map();
  return (value) => {
    if (value === null || value === undefined) return '–';
    const size = Math.abs(value);
    if (size < largest * 1e-12) return say(0) + unit; // dust again
    const own = size && size < 1 ? Math.min(decimals(value), 2 - power(size)) : 0;
    if (own > 6) return small(value) + unit;
    if (own <= digits) return say(value) + unit;
    if (!finer.has(own)) finer.set(own, style({ maximumFractionDigits: own }));
    return finer.get(own)(value) + unit;
  };
}

/** The values along x as people read them. */
export const xWords = ({ kind, values }, clock) => (kind === 'date' ? wholeDate(values, clock) : kind === 'number' ? valueText(values, '', { years: likeYears(values) }) : String);

/** Tens, hundreds, thousands: every step is ten times the one before. Only for values above zero. */
export function logs(values, { feet = false } = {}) {
  const [least, most] = values.length ? [values.reduce((a, b) => Math.min(a, b)), values.reduce((a, b) => Math.max(a, b))] : [1, 1];
  const power = Math.log10(least);
  let from = Math.floor(power + 1e-9);
  if (feet && Math.abs(power - from) < 1e-9) from--; // a bar that begins at its own value would have no height
  const to = Math.max(from + 1, Math.ceil(Math.log10(most) - 1e-9));
  const marks = Array.from({ length: to - from + 1 }, (_, i) => Number((10 ** (from + i)).toPrecision(12)));
  return { marks, low: marks[0], high: marks.at(-1), step: marks[0], tens: true };
}
