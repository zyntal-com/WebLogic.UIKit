/**
 * Zoom and pan along x, for charts with two axes and for points. The part that is shown is kept as two values of x (times,
 * numbers or names), not as places in the data, so it stays where it is when rows come and go. The drawing counts in
 * units of x: the values themselves where time or numbers run freely, and places (0 to n) where each value has a slot.
 */
import { momentOf } from './data.js';

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const TYPES = new Set(['line', 'area', 'bar', 'range', 'waterfall', 'histogram', 'candle']);
export const inPoints = (type) => type === 'scatter' || type === 'bubble';

/** Bars, candles and names stand in slots of their own; lines over time or numbers run freely. */
function slotted({ x, series }, { type, kinds }) {
  const kindOf = (one) => kinds?.[one.key] || { waterfall: 'bar', histogram: 'bar', range: 'line' }[type] || type;
  return series.some((one) => ['bar', 'candle'].includes(kindOf(one))) || x.kind === 'name' || x.values[0] === x.values.at(-1);
}

/** The typical distance between neighbours: the middle one, as one long night must not decide it. */
const spaced = new WeakMap(); // sorting 100,000 steps at every turn of the wheel would be felt
export function spacing(values) {
  if (spaced.has(values)) return spaced.get(values);
  const steps = [];
  for (let i = 1; i < values.length; i++) if (values[i] > values[i - 1]) steps.push(values[i] - values[i - 1]);
  steps.sort((a, b) => a - b);
  spaced.set(values, steps[steps.length >> 1] || 0);
  return spaced.get(values);
}

/** Where a value is among others that are in order, as a place: 2.5 is half way from the third to the fourth. */
function placeAmong(values, value) {
  const n = values.length;
  if (!(value > values[0])) return 0;
  if (value >= values[n - 1]) return n - 1;
  let [a, b] = [0, n - 1];
  while (b - a > 1) {
    const middle = (a + b) >> 1;
    if (values[middle] <= value) a = middle;
    else b = middle;
  }
  return a + (value - values[a]) / (values[b] - values[a] || 1);
}

/** The place of a name that may be there more than once: the one nearest to `near` at or after `from`, else the first. */
export function nameAt(values, name, near, from = 0) {
  if (near === undefined) return values.indexOf(name, from);
  const middle = clamp(near, from, values.length - 1);
  for (let far = 0; far < values.length; far++) {
    if (middle - far >= from && values[middle - far] === name) return middle - far;
    if (values[middle + far] === name) return middle + far;
  }
  return -1;
}

/**
 * Between units and values of x. low and high are all there is; extra is the width of a slot, which the last value shown
 * has to its right; least is the narrowest part that the person at the chart can zoom in to.
 */
function axis(chart) {
  const { data, options } = chart;
  if (inPoints(options.type)) {
    const [low, high] = chart.edges();
    return { kind: 'number', values: [low, high], slots: false, extra: 0, low, high, least: (high - low) / 50, pos: Number, val: Number };
  }
  const { kind, values } = data.x;
  const n = values.length;
  const slots = slotted(data, options);
  if (!slots) {
    // Where finer rows are drawn, their distance says how close one may come, though most of the data is coarser.
    const step = chart.fine && data === chart.whole ? chart.fine.air : spacing(values);
    return { kind, values, slots, extra: 0, low: values[0], high: values[n - 1], least: Math.min(values[n - 1] - values[0], step * 3), pos: Number, val: Number };
  }
  const names = kind === 'name';
  return {
    kind, values, slots, extra: 1, low: 0, high: n, least: Math.min(3, n),
    pos: (value) => placeAmong(values, value),
    val: (unit) => {
      if (names) return values[clamp(Math.round(unit), 0, n - 1)];
      const at = clamp(unit, 0, n - 1);
      const i = Math.min(n - 2, Math.floor(at));
      return i < 0 ? values[0] : values[i] + (at - i) * (values[i + 1] - values[i]);
    }
  };
}

/** Can this chart be zoomed at all: its kind, and enough to look closer at. */
export function canZoom({ data, points, options }) {
  if (!data) return false;
  if (inPoints(options.type)) return points?.length > 2;
  return TYPES.has(options.type) && !options.lying && data.x.values.length > 2;
}

/** What is shown now, in units: { axis, low, high, zoomed }, or null for a chart that has no zoom. */
export function windowOf(chart) {
  if (!canZoom(chart)) return null;
  const a = axis(chart);
  const whole = { axis: a, low: a.low, high: a.high, zoomed: false };
  const view = chart.view;
  if (!view) return whole;
  let [from, to] = [view.from, view.to].map((value) => (a.kind === 'name' ? String(value) : momentOf(value)));
  if (a.kind !== 'name') {
    // Nothing of what was looked at is left (other data, or the rows have moved on): show it all again.
    if (!(to >= a.values[0]) || !(from <= a.values.at(-1))) return whole;
  } else if (!a.values.includes(from) && !a.values.includes(to)) return whole;
  let low, last;
  if (a.kind === 'name') {
    // A view made by hand remembers where it was (at, span); one from code means the first `from` and the first `to` after it.
    low = Math.max(0, nameAt(a.values, from, view.at));
    last = nameAt(a.values, to, view.span === undefined ? undefined : low + view.span, low);
  } else [low, last] = [a.pos(from), a.pos(to)];
  const width = Math.min(last + a.extra - low, a.high - a.low);
  if (!(width > 0) || width >= a.high - a.low) return whole;
  const start = clamp(low, a.low, a.high - width);
  return { axis: a, low: start, high: start + width, zoomed: true };
}

/** Times in whole milliseconds and numbers without the dust of sums: the same part is then told as the same two values. */
export const neat = (kind, value) => (kind === 'date' ? Math.round(value) : kind === 'number' ? Number(value.toPrecision(12)) : value);

/** The view that shows the units low to high, kept inside the data; null when that is all of it. */
export function viewOf(a, low, high, least = 0) {
  const all = a.high - a.low;
  let width = clamp(high - low, Math.min(least, all), all);
  if (!(width > 0) || width >= all * (1 - 1e-9)) return null;
  let start = clamp(low, a.low, a.high - width);
  const names = a.kind === 'name';
  if (names) [width, start] = [Math.max(1, Math.round(width)), Math.round(start)];
  if (width >= all) return null;
  if (names) start = Math.min(start, a.high - width);
  return { from: neat(a.kind, a.val(start)), to: neat(a.kind, a.val(start + width - a.extra)), ...(names && { at: start, span: width - 1 }) };
}

/**
 * Wheel with Ctrl or Command (and a pinch on a touch pad, which browsers send as that) zooms, Shift and wheel or a
 * sideways pull pans, two fingers pinch. A wheel alone is never taken: it scrolls the page.
 */
export function gestures(chart) {
  const { plot, stop: { signal } } = chart;
  const on = (type, handler, more) => plot.addEventListener(type, handler, { signal, ...more });
  const fingers = new Map();
  let start = null;
  /** How far across the picture a pointer is, 0 at the start of x, and how many units that is. */
  const across = (clientX) => {
    const { box } = chart.geometry;
    const x = clientX - chart.svg.getBoundingClientRect().x;
    return (chart.look.rtl ? box.right - x : x - box.left) / (box.right - box.left);
  };
  const begin = () => {
    const now = chart.geometry?.unit && chart.window();
    if (!now) return void (start = null);
    const all = [...fingers.values()];
    const at = all.map((one) => across(one.x));
    start = { low: now.low, width: now.high - now.low, x: all[0]?.x, y: all[0]?.y, at: (at[0] + (at[1] ?? at[0])) / 2, apart: all.length > 1 ? Math.max(0.08, Math.abs(at[0] - at[1])) : 0, moved: all.length > 1, zoomed: now.zoomed };
  };

  on('wheel', (event) => {
    const zooming = event.ctrlKey || event.metaKey;
    if ((!zooming && !event.shiftKey) || !chart.geometry?.unit) return;
    const now = chart.window();
    if (!now) return;
    const unit = event.deltaMode === 1 ? 16 : 1;
    if (zooming) {
      event.preventDefault();
      chart.zoomBy(clamp(Math.exp(event.deltaY * unit * 0.01), 0.8, 1.25), across(event.clientX));
    } else if (now.zoomed) {
      event.preventDefault();
      const { box } = chart.geometry;
      chart.panBy(((event.deltaX || event.deltaY) * unit * (chart.look.rtl ? -1 : 1)) / (box.right - box.left));
    }
  }, { passive: false });

  on('pointerdown', (event) => {
    if (event.button !== 0 || !chart.zoomable) return;
    if (event.isPrimary) fingers.clear(); // one that ended without a word
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (fingers.size > 1) {
      chart.leave();
      chart.gesture = true;
    }
    begin();
  });

  on('pointermove', (event) => {
    if (!fingers.has(event.pointerId) || !start) return;
    if (!event.buttons && event.pointerType === 'mouse') return end(event); // let go somewhere else
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const all = [...fingers.values()];
    if (all.length > 1) {
      const [a, b] = all.map((one) => across(one.x));
      const width = start.width * (start.apart / Math.max(0.02, Math.abs(a - b)));
      // What was between the fingers stays between them.
      chart.show(start.low + start.at * start.width - ((a + b) / 2) * width, width);
      return;
    }
    const [dx, dy] = [event.clientX - start.x, event.clientY - start.y];
    if (!start.moved) {
      if (!start.zoomed || Math.abs(dx) < 5 || Math.abs(dx) < Math.abs(dy)) return;
      start.moved = true;
      chart.gesture = true;
      chart.leave();
      plot.setPointerCapture(event.pointerId);
    }
    chart.show(start.low + (start.at - across(event.clientX)) * start.width, start.width);
  });

  function end(event) {
    if (!fingers.delete(event.pointerId)) return;
    if (fingers.size) return begin(); // one finger stays: it goes on from where the two ended
    start = null;
    chart.gesture = false;
  }
  // On the picture itself, which the browser holds the pointer to: a listener on the window would keep the chart in memory.
  for (const type of ['pointerup', 'pointercancel']) on(type, end);
  // Two fingers are a pinch: the page must not scroll away under them.
  on('touchmove', (event) => event.touches.length > 1 && chart.zoomable && event.preventDefault(), { passive: false });
}
