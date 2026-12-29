/**
 * What a cell of a data grid looks like, by its column's data-type. Everything from the data is put in as text or as a
 * checked address; nothing is ever read as HTML.
 */
import { colourAt, stops } from './colors.js';
import { h } from './dom.js';
import { get, number, plain, time } from './griddata.js';
import { language, t } from './text.js';
import { say } from './units.js';

const TONES = ['primary', 'second', 'success', 'warning', 'danger', 'info', 'neutral'];
const UNITS = ['bits', 'bytes', 'rate', 'byterate', 'duration', 'count', 'share'];
const DATES = {
  date: { dateStyle: 'medium' },
  short: { day: 'numeric', month: 'short' },
  long: { dateStyle: 'long' },
  time: { timeStyle: 'short' },
  datetime: { dateStyle: 'medium', timeStyle: 'short' }
};

/** An address the page may go to. */
export function safe(address, { picture = false } = {}) {
  const text = String(address ?? '').trim();
  if (!text) return null;
  if (picture && /^data:image\//i.test(text)) return text;
  try {
    const { protocol } = new URL(text, document.baseURI);
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(protocol) || (protocol === 'file:' && location.protocol === 'file:') ? text : null;
  } catch {
    return null;
  }
}
/** "/orders/{id}" with the record's values, each made harmless for an address. */
export const fill = (pattern, record) => safe(pattern.replace(/\{([\w.]+)\}/g, (_, name) => encodeURIComponent(String(get(record, name) ?? ''))));

/** data-format="paid:success:Paid, late:danger" (icons: "true:check:Yes:success") -> what each value looks like. */
export function pairs(text) {
  return new Map(String(text || '').split(',').map((part) => part.trim().split(':').map((word) => word.trim())).filter(([value]) => value).map(([value, look, label, tone]) => [value, { look, label, tone }]));
}

const formatters = new Map();
function formatter(kind, options) {
  const key = language() + kind + JSON.stringify(options);
  let made = formatters.get(key);
  if (!made) formatters.set(key, (made = new Intl[kind](language(), options)));
  return made;
}

function numeric(column, value) {
  const n = number(value);
  if (!Number.isFinite(n)) return String(value);
  if (column.type === 'money') {
    const code = /^[A-Z]{3}$/.test(column.format) ? column.format : null;
    return formatter('NumberFormat', code ? { style: 'currency', currency: code } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
  }
  if (UNITS.includes(column.format)) return say(n, column.format);
  if (/^\d$/.test(column.format)) return formatter('NumberFormat', { minimumFractionDigits: +column.format, maximumFractionDigits: +column.format }).format(n);
  return formatter('NumberFormat', { maximumFractionDigits: 2 }).format(n);
}

// A Date holds no more than this; past it toISOString throws.
const dated = (at) => Math.abs(at) <= 8.64e15;

function date(column, value) {
  const at = time(value);
  if (!dated(at)) return null;
  // A day without a clock is that day everywhere.
  const day = /^\d{4}-\d\d-\d\d$/.test(String(value));
  return { iso: day ? String(value) : new Date(at).toISOString(), words: formatter('DateTimeFormat', { ...(DATES[column.format] || DATES.date), ...(day ? { timeZone: 'UTC' } : column.clock) }).format(at) };
}

/** The value as words: for names of buttons, and for searching what a person can see. */
export function words(column, value) {
  if (value === undefined || value === null || value === '') return '';
  if (column.type === 'badge' || column.type === 'icon') return column.looks.get(String(value))?.label ?? String(value);
  return plain(value);
}

const initials = (name) => String(name).split(/\s+/).filter(Boolean).map((part) => [...part][0]).filter((_, i, all) => i === 0 || i === all.length - 1).join('').toUpperCase();

function colour(column, value) {
  const n = number(value);
  if (!column.colors || !Number.isFinite(n)) return null;
  const list = stops(column.colors, column.min, column.max);
  return colourAt(list, Math.min(1, Math.max(0, (n - column.min) / (column.max - column.min || 1))));
}
function wear(node, tone) {
  if (!tone) return node;
  node.classList.add('wui-colored');
  node.style.setProperty('--wui-tone', tone);
  return node;
}

/** The content of one cell. `record` is the whole row, for links and pictures. */
export function cell(column, record) {
  let value = get(record, column.field);
  if (value !== null && typeof value === 'object') value = plain(value);
  if (column.type === 'actions') {
    const name = words(column.first, get(record, column.first.field));
    return h('button', { type: 'button', class: 'wui-button wui-plain wui-neutral wui-square wui-small wui-data-more', 'data-go': 'actions', 'aria-haspopup': 'menu', 'aria-label': `${t('gridActions')}: ${name}` }, h('i', { class: `wui-icon-${column.icon}`, 'aria-hidden': 'true' }));
  }
  if (value === undefined || value === null || value === '') return h('span', { class: 'wui-muted' }, '–');
  switch (column.type) {
    case 'number':
    case 'money': {
      const tone = colour(column, value);
      return wear(h('span', { class: tone ? 'wui-badge wui-number' : 'wui-number' }, numeric(column, value)), tone);
    }
    case 'date': {
      if (column.format === 'ago' && dated(time(value))) return h('time', { 'data-wui': 'ago', datetime: new Date(time(value)).toISOString() });
      const made = date(column, value);
      return made ? h('time', { datetime: made.iso }, made.words) : String(value);
    }
    case 'badge': {
      const look = column.looks.get(String(value));
      const tone = colour(column, value);
      return wear(h('span', { class: `wui-badge wui-${TONES.includes(look?.look) ? look.look : 'neutral'}` }, look?.label || String(value)), tone);
    }
    case 'icon': {
      const look = column.looks.get(String(value));
      const [name, label, tone] = [look?.look || String(value), look?.label || String(value), TONES.find((one) => one === look?.tone)];
      return h('span', { class: `wui-data-mark ${/^[a-z]+$/.test(name) ? `wui-icon-${name}` : ''}${tone ? ` wui-${tone}` : ''}`, role: 'img', 'aria-label': label, title: label });
    }
    case 'avatar': {
      const src = column.image && safe(get(record, column.image), { picture: true });
      return h('span', { class: 'wui-data-person' }, h('span', { class: 'wui-avatar', 'aria-hidden': 'true' }, src ? h('img', { src, alt: '', loading: 'lazy', decoding: 'async' }) : initials(value)), h('span', {}, String(value)));
    }
    case 'picture': {
      const src = safe(value, { picture: true });
      return src ? h('img', { class: 'wui-data-picture', src, alt: column.alt ? String(get(record, column.alt) ?? '') : '', loading: 'lazy', decoding: 'async', width: 56, height: 40 }) : h('span', { class: 'wui-muted' }, '–');
    }
    case 'progress': {
      const n = Math.min(column.max, Math.max(column.min, number(value) || 0));
      const share = (n - column.min) / (column.max - column.min || 1);
      const words_ = formatter('NumberFormat', { style: 'percent', maximumFractionDigits: 0 }).format(share);
      return wear(h('span', { class: 'wui-data-progress' }, h('progress', { class: 'wui-progress', value: n - column.min, max: column.max - column.min, 'aria-label': column.label }, words_), h('span', { class: 'wui-number' }, words_)), colour(column, value));
    }
    case 'link': {
      const href = column.href ? fill(column.href, record) : safe(value);
      const text = String((column.text && get(record, column.text)) ?? value);
      return href ? h('a', { href }, text) : text;
    }
    default: {
      const tone = colour(column, value);
      return wear(h(tone ? 'span' : 'bdi', { class: tone ? 'wui-badge' : null }, String(value)), tone);
    }
  }
}
