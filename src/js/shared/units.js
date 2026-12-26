/**
 * Numbers with the unit that fits them, in the page's language: say(84200000, 'rate') is "84.2 Mbit/s". Kinds: bits, bytes,
 * rate (bits a second), byterate (bytes a second), duration (seconds: "3 min 20 sec"), count ("12.4K") and share (0 to 1: "99.87%").
 * parts() gives number and unit apart; { trim: true } leaves out zeros at the end, as on a scale.
 */
import { language } from './text.js';

const STEPS = ['', 'k', 'M', 'G', 'T', 'P'];
const UNITS = { bits: 'bit', bytes: 'B', rate: 'bit/s', byterate: 'B/s' };
const TIMES = [['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]];

// Making a formatter is slow, using one is not; a page needs a handful.
const made = new Map();
function format(value, options) {
  const key = language() + JSON.stringify(options);
  if (!made.has(key)) made.set(key, new Intl.NumberFormat(language(), options));
  return made.get(key).format(value);
}
const unit = (value, name, digits = 0) => format(value, { style: 'unit', unit: name, unitDisplay: 'short', maximumFractionDigits: digits });

function sized(value, name, trim) {
  let [step, size] = [0, Math.abs(value)];
  // 999.96 k would be written as 1,000 k: then it is the next unit's turn.
  while (step < STEPS.length - 1 && Number(size.toFixed(size < 100 && step ? 1 : 0)) >= 1000) [step, size] = [step + 1, size / 1000];
  const digits = step && Number(size.toFixed(1)) < 100 ? 1 : 0;
  return { number: format(Math.sign(value) * size, { minimumFractionDigits: trim ? 0 : digits, maximumFractionDigits: digits }), unit: STEPS[step] + UNITS[name] };
}

function duration(seconds) {
  const size = Math.abs(seconds);
  const sign = seconds < 0 ? '−' : '';
  if (size === 0) return unit(0, 'second');
  if (size < 0.9995) return sign + unit(size * 1000, 'millisecond', size < 0.00995 ? 1 : 0);
  if (size < 9.95) return sign + unit(size, 'second', 1);
  // Two units at most, rounded first, so that it never says "1 min 60 sec".
  const at = TIMES.findIndex(([, one], i) => { const small = TIMES[i + 1]?.[1] ?? 1; return Math.round(size / small) * small >= one; });
  const [[name, one], next] = [TIMES[at], TIMES[at + 1]];
  if (!next) return sign + unit(Math.round(size), name);
  const all = Math.round(size / next[1]) * next[1];
  const rest = Math.round((all % one) / next[1]);
  return sign + unit(Math.floor(all / one), name) + (rest ? ` ${unit(rest, next[0])}` : '');
}

/** { number, unit }; the unit is empty where the language writes both together. */
export function parts(value, kind, { trim = false } = {}) {
  const number = value === null || value === '' ? NaN : Number(value);
  if (!Number.isFinite(number)) return { number: '–', unit: '' };
  if (Object.hasOwn(UNITS, kind)) return sized(number, kind, trim);
  if (kind === 'duration') return { number: duration(number), unit: '' };
  // Never "100%" when something is missing.
  if (kind === 'share') return { number: format(Math.floor(number * 10000 + 1e-6) / 10000, { style: 'percent', maximumFractionDigits: 2 }), unit: '' };
  if (kind === 'count') return { number: format(number, { notation: 'compact', maximumFractionDigits: 1 }), unit: '' };
  return { number: format(number, { maximumFractionDigits: 2 }), unit: '' };
}
export function say(value, kind, options) {
  const { number, unit: name } = parts(value, kind, options);
  return name ? `${number}\u00a0${name}` : number;
}
