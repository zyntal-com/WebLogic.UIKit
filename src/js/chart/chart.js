/**
 * One chart in a <figure>: draws what the data and the theme say, and answers to pointer and keys. Text is HTML text or
 * SVG text, never markup from the data.
 */
import { colourAt, stops } from '../shared/colors.js';
import { h } from '../shared/dom.js';
import { t } from '../shared/text.js';
import { svg } from '../shared/wrap.js';
import { shape, special, tidy, tidyRow } from './data.js';
import { cartesian } from './cartesian.js';
import { pie, polar, radar } from './round.js';
import { valueText, xWords } from './scale.js';
import { reduce } from './shapes.js';
import { funnel, heat, scatter, treemap } from './special.js';

const PAINTERS = { pie, doughnut: pie, polar, radar, scatter, bubble: scatter, heat, treemap, funnel };
/** Where every name along x has a colour of its own, and the legend lists names instead of series. */
const IN_PARTS = new Set(['pie', 'doughnut', 'polar', 'treemap']);
let last = 0;

/**
 * Another theme has other lines, letters and corners. One watcher for all charts, which holds them only loosely: the page
 * itself would keep a chart that watches it on its own, long after the chart has left the page.
 */
const everyone = new Set();
let themes = null;
function watchThemes(chart) {
  themes ||= new MutationObserver((changes) => {
    for (const one of everyone) {
      const other = one.deref();
      if (!other) everyone.delete(one);
      else if (changes.some(({ target }) => target.contains(other.figure))) other.later();
    }
  });
  for (const one of everyone) if (!one.deref()) everyone.delete(one);
  const me = new WeakRef(chart);
  everyone.add(me);
  for (const one of [document.documentElement, chart.figure.closest('[data-wui-theme]'), chart.figure.closest('[data-wui-size]')]) if (one) themes.observe(one, { attributes: true, attributeFilter: ['data-wui-theme', 'data-wui-scheme', 'data-wui-size', 'dir'] });
  return () => everyone.delete(me);
}

export class Chart {
  constructor(figure, options) {
    this.figure = figure;
    this.options = { type: 'line', height: 280, ...options };
    this.id = `wui-chart-${++last}`;
    this.off = new Set(); // keys of the series that are switched off
    this.at = null;
    figure.classList.add('wui-chart');
    this.own = figure.querySelector('figcaption'); // the site's: it goes back when the chart ends
    this.ownFirst = this.own === figure.firstElementChild;
    this.caption = this.own || h('figcaption', {});
    this.legend = h('div', { class: 'wui-chart-legend', role: 'group', 'aria-label': t('series') });
    this.tableButton = h('button', { type: 'button', class: 'wui-tool wui-icon-menu', 'aria-pressed': 'false', 'aria-label': t('asTable'), on: { click: () => this.showTable(this.table.hidden) } });
    this.head = h('div', { class: 'wui-chart-head' }, this.caption, h('div', { class: 'wui-tools' }, this.tableButton));
    this.svg = svg('svg', { 'aria-hidden': 'true' });
    this.tip = h('div', { class: 'wui-chart-tip', hidden: true });
    this.plot = h('div', { class: 'wui-chart-plot', tabindex: '0', role: 'group', 'aria-roledescription': t('chart') }, this.svg, this.tip);
    this.status = h('p', { class: 'wui-sr', role: 'status' });
    this.table = h('div', { class: 'wui-table-wrap wui-chart-table', hidden: true, tabindex: '0', role: 'region' });
    figure.append(this.head, this.legend, this.plot, this.table, this.status);
    this.stop = new AbortController();
    this.listen();
    this.sizes = new ResizeObserver(() => this.later());
    this.sizes.observe(this.plot);
    this.forget = watchThemes(this);
  }

  later() {
    this.frame ||= requestAnimationFrame(() => {
      this.frame = 0;
      if (this.figure.isConnected && !this.tween) this.draw();
    });
  }

  update(raw) {
    const first = !this.data;
    // From what is on the screen now, also in the middle of a movement.
    this.before = first ? null : new Map(this.moving(this.data.series).map((one) => [one.key, one.values]));
    this.leave();
    this.source = tidy(raw, this.options.type);
    this.build();
    if (first && !this.seen()) this.whenSeen(() => this.animate(true));
    else this.animate(first);
  }

  /** From the rows to what is drawn; the same way for new data and for one more row. */
  build() {
    const { data, points = null, columns } = special(this.source, this.options) || { data: shape(this.source, this.options) };
    Object.assign(this, { data, points, columns });
    data.series.forEach((one, i) => { one.slot ??= one.rest ? 0 : i + 1; }); // the colour belongs to the series, not to its place among those shown
    this.allParts = data.x.values.map((name, i) => ({ i, key: `part:${name}`, name: this.xText(name), slot: data.others === i ? 0 : (i % 8) + 1 }));
    // When only what was switched off is left, nobody could switch it on again: there are no names for a single series.
    const keys = new Set(this.groups.map((one) => one.key));
    if ([...keys].every((key) => this.off.has(key))) keys.forEach((key) => this.off.delete(key));
    if (this.tableButton.hidden) this.status.textContent = ''; // it said that there was no data
    this.tableButton.hidden = false;
    this.names();
    if (!this.table.hidden) this.fillTable();
  }

  /** One more point at the end, and the oldest one out: for values that keep coming. */
  push(row, { keep } = {}) {
    this.source ||= tidy([]);
    const { rows } = this.source;
    const place = (rows.at(-1)?.['#'] ?? rows.length) + 1;
    // Without a word about it 60 stay, or as many as there were from the start.
    this.source = { ...this.source, rows: [...rows, tidyRow(row, place, this.options.type)].slice(-(keep || Math.max(60, rows.length))) };
    this.build();
    this.later();
  }

  // Nobody sees a movement below the edge of the window: it waits until the chart comes into sight.
  seen() {
    const box = this.plot.getBoundingClientRect();
    return box.top < innerHeight && box.bottom > 0;
  }
  whenSeen(run) {
    this.watching?.disconnect();
    this.watching = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      this.watching.disconnect();
      run();
    }, { threshold: 0.15 });
    this.watching.observe(this.plot);
    const { animate } = this.options;
    if (animate === 'none' || matchMedia('(prefers-reduced-motion: reduce)').matches) this.draw();
  }

  get shown() {
    return this.data.series.filter((one) => !this.off.has(one.key));
  }

  /** What has a name and a colour of its own: groups of points, parts, or series. */
  get groups() {
    return this.points ? [...new Map(this.points.map((point) => [point.key, point])).values()] : IN_PARTS.has(this.options.type) ? this.allParts : this.data.series;
  }

  /** The names of the series, or of the parts, which also switch them off and on. */
  names() {
    const { type, legend } = this.options;
    const { groups } = this;
    this.legend.hidden = groups.length < 2 || legend === 'none' || type === 'heat' || type === 'funnel' || type === 'candle';
    this.figure.dataset.legend = legend || 'top';
    const line = ['line', 'radar'].includes(type);
    // Values that keep coming change no names: a button somebody stands on must not be replaced.
    const now = JSON.stringify([type, this.options.kinds, groups.map((one) => [one.key, one.name, one.slot, this.off.has(one.key)])]);
    if (now === this.named) return;
    this.named = now;
    this.legend.replaceChildren(...groups.map((one) => h('button', {
      type: 'button', class: `wui-c${one.slot}`, 'aria-pressed': String(!this.off.has(one.key)),
      on: { click: ({ currentTarget }) => {
        if (this.off.has(one.key)) this.off.delete(one.key);
        else if (groups.filter((other) => !this.off.has(other.key)).length > 1) this.off.add(one.key); // an empty chart tells nothing
        this.named = null;
        currentTarget.setAttribute('aria-pressed', String(!this.off.has(one.key)));
        this.leave();
        this.draw();
      } }
    }, h('i', { 'data-kind': line || this.options.kinds?.[one.key] === 'line' ? 'line' : 'box', 'aria-hidden': 'true' }), one.name)));
  }

  /** What the theme says, in numbers. */
  style() {
    const css = getComputedStyle(this.plot);
    const of = (name, other) => css.getPropertyValue(`--wui-chart-${name}`).trim() || other;
    return { font: `${css.fontWeight} 12px ${css.fontFamily}`, line: parseFloat(of('line', '2')), round: parseFloat(of('round', '4')), curve: of('curve', 'straight'), rtl: css.direction === 'rtl', colours: [css.colorScheme, css.color, ...['surface', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8'].map((name) => css.getPropertyValue(`--wui-${name}`))].join() };
  }

  measure(text) {
    this.pen ||= document.createElement('canvas').getContext('2d');
    this.pen.font = this.look.font;
    return this.pen.measureText(text).width;
  }

  // ── Moving ──
  /** Starts a movement from what is on the screen (or from nothing) to the new values. */
  animate(first) {
    const { animate = 'grow', duration } = this.options;
    cancelAnimationFrame(this.tweening);
    this.tween = null;
    const many = this.data.series.length * this.data.x.values.length;
    if (animate === 'none' || many > 1500 || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return this.draw();
    if (!first && !this.before) return this.draw();
    const time = duration || (animate === 'draw' ? 1400 : animate === 'drop' ? 900 : 650);
    const begin = performance.now();
    const next = (now) => {
      const at = Math.min(1, Math.max(0, (now - begin) / (time * (animate === 'wave' ? 1.8 : 1)))); // a frame can carry a time from before the start
      this.tween = at < 1 ? { at, first, kind: animate } : null;
      this.draw();
      if (at < 1) this.tweening = requestAnimationFrame(next);
      else this.before = null;
    };
    next(begin);
  }

  /** How far something is, 0 to 1; `share` says how late it starts, for movements that run through the chart. */
  progress(share = 0) {
    if (!this.tween) return 1;
    let { at, kind } = this.tween;
    if (kind === 'wave') at = Math.min(1, Math.max(0, at * 1.8 - share * 0.8));
    if (kind === 'drop') { // falls, and springs back a little
      const n = 7.5625;
      return at < 1 / 2.75 ? n * at * at : at < 2 / 2.75 ? n * (at -= 1.5 / 2.75) * at + 0.75 : at < 2.5 / 2.75 ? n * (at -= 2.25 / 2.75) * at + 0.9375 : n * (at -= 2.625 / 2.75) * at + 0.984375;
    }
    return 1 - (1 - at) ** 3;
  }

  /** The series with their values on the way from the old ones to the new. */
  moving(series) {
    if (!this.tween || (this.tween.first && ['draw', 'fade'].includes(this.tween.kind))) return series;
    const n = this.data.x.values.length;
    const top = this.tween.kind === 'drop' ? Math.max(0, ...series.flatMap((one) => one.values.map((v) => v || 0))) * 1.05 : 0;
    return series.map((one) => {
      const old = this.before?.get(one.key);
      const way = (value, i, from) => (value === null ? null : from + (value - from) * this.progress(i / n));
      return { ...one, values: one.values.map((value, i) => way(value, i, old?.[i] ?? top)), ...(one.from && { from: one.from.map((value, i) => way(value, i, value)) }) };
    });
  }

  draw() {
    if (!this.data) return;
    const width = this.plot.clientWidth;
    if (!width) return;
    this.width = width;
    this.height = Number(this.options.height);
    this.look = this.style();
    this.svg.setAttribute('viewBox', `0 0 ${width} ${this.height}`);
    this.svg.setAttribute('width', width);
    this.svg.setAttribute('height', this.height);
    if (!this.tween) this.plot.setAttribute('aria-label', this.summary());
    const layers = Object.fromEntries(['bands', 'grid', 'axis', 'marks', 'goals', 'hover', 'labels'].map((name) => [name, svg('g', { class: `wui-chart-${name}` })]));
    const nothing = this.points ? this.points.length === 0 : this.data.x.values.length === 0 || this.shown.every((one) => one.values.every((value) => value === null));
    if (nothing) {
      this.svg.replaceChildren(svg('text', { x: width / 2, y: this.height / 2, 'text-anchor': 'middle', class: 'wui-chart-none' }, t('noData')));
      this.geometry = null;
      this.plot.setAttribute('aria-label', `${this.caption.textContent.trim()}. ${t('noData')}`);
      return;
    }
    const paint = PAINTERS[this.options.type] || cartesian;
    this.geometry = { ...paint(this, layers), layer: layers.hover };
    if (this.tween?.kind === 'fade') layers.marks.setAttribute('opacity', this.progress());
    this.svg.replaceChildren(...Object.values(layers));
    if (this.at !== null && !this.tween) this.point(Math.min(this.at, this.geometry.n - 1), { quiet: true });
  }

  /** The parts of a round chart that are switched on. */
  get parts() {
    return this.allParts.filter((part) => !this.off.has(part.key));
  }

  get xText() {
    const { x } = this.data;
    if (this.reads?.x !== x) this.reads = { x, say: xWords(x) }; // finding the right words looks at every value: once is enough
    return this.reads.say;
  }

  /**
   * Dark or light letters on a colour, whichever is read better: a series' own, or `share` per cent of it on the ground, as
   * the cells of a heat map have. Right between the two neither reaches 4.5 to 1; only full black does.
   */
  inside(text, slot, share = 100, colour = null) {
    this.inks ||= new Map();
    const key = `${slot}/${share}/${colour}/${this.look.colours}`;
    if (!this.inks.has(key)) {
      const probe = h('i', { class: `wui-c${slot}` });
      probe.style.setProperty('color', colour || (share < 100 ? `color-mix(in oklab, var(--c) ${share}%, var(--wui-surface))` : 'var(--c)')); // as in the stylesheet
      this.plot.append(probe);
      const pen = new OffscreenCanvas(1, 1).getContext('2d');
      pen.fillStyle = getComputedStyle(probe).color;
      pen.fillRect(0, 0, 1, 1);
      probe.remove();
      const [r, g, b] = [...pen.getImageData(0, 0, 1, 1).data].map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      const ground = 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
      const [light, dark] = [1.05 / ground, ground / 0.0588]; // against #fff and #10181c
      this.inks.set(key, { name: light > dark ? 'light' : 'dark', black: Math.max(light, dark) < 4.6 });
    }
    const { name, black } = this.inks.get(key);
    text.classList.add('inside', black ? 'dark' : name);
    if (black) text.style.setProperty('fill', '#000');
    return text;
  }

  /** data-wui-colors: the colour of a value between the lowest and highest shown, or null. */
  valueColour(value, low, high) {
    if (!this.options.colors || value === null) return null;
    const [min, max] = [this.options.min ?? low, this.options.max ?? high];
    return colourAt(stops(this.options.colors, min, max), Math.min(1, Math.max(0, (value - min) / (max - min || 1))));
  }

  /** Shortens a name that is too long; the whole one is in the tooltip and the table. */
  fit(text, room) {
    if (this.measure(text) <= room) return text;
    let short = text;
    while (short.length > 1 && this.measure(`${short}…`) > room) short = short.slice(0, -1);
    return `${short.trimEnd()}…`;
  }

  // ── Reading ──
  summary() {
    const { x, series } = this.data;
    const say = this.words(series);
    const parts = series.slice(0, 4).map((one) => {
      const real = [...one.values, ...(one.low || []), ...(one.high || [])].filter((value) => value !== null);
      return real.length ? `${one.name}: ${say(reduce(real, Math.min)[0])} – ${say(reduce(real, Math.max)[0])}` : one.name;
    });
    return `${this.caption.textContent.trim()}. ${x.values.length && !this.points ? `${this.xText(x.values[0])} – ${this.xText(x.values.at(-1))}. ` : ''}${parts.join('. ')}. ${t('chartHelp')}`;
  }

  /** The words for all numbers of these series, with the decimals they need together. */
  words(series) {
    return valueText(series.flatMap((one) => [one.values, one.from, one.low, one.high, one.steps].filter(Boolean).flat()), this.options.unit);
  }

  /** What is said of one value, the same in the tooltip and in the table. */
  said(one, i, say) {
    if (one.values[i] === null) return say(null);
    return one.text ? one.text(i, say) : one.from ? `${say(one.from[i])} – ${say(one.values[i])}` : say(one.values[i]);
  }

  /** Shows what is at place i, for the pointer and for the keys. */
  point(i, { quiet = false } = {}) {
    const g = this.geometry;
    if (!g || i === null) return;
    this.at = i;
    g.layer.replaceChildren(...g.hover(i));
    this.svg.querySelectorAll('[data-i]').forEach((one) => one.classList.toggle('there', Number(one.dataset.i) === i));
    const head = g.head(i);
    const rows = g.rows(i);
    this.tip.replaceChildren(...[head && h('p', {}, head), h('ul', {}, rows.map((row) => h('li', { class: row.total ? 'total' : null }, h('i', { class: row.slot === undefined ? null : `wui-c${row.slot}` }), h('strong', {}, row.text), h('span', {}, row.name))))].filter(Boolean));
    this.tip.hidden = false;
    const { x, y } = g.anchor(i);
    const [w, tall, room] = [this.tip.offsetWidth, this.tip.offsetHeight, this.plot.clientWidth];
    this.tip.style.setProperty('left', `${Math.max(0, Math.min(room - w, x + 14 + w > room ? x - w - 14 : x + 14))}px`);
    this.tip.style.setProperty('top', `${Math.min(Math.max(0, y + 14), Math.max(0, this.height - tall))}px`);
    if (!quiet) this.figure.dispatchEvent(new CustomEvent('wui:point', { bubbles: true, detail: { index: i, name: head, rows: rows.map(({ name, text, value }) => ({ name, text, value })) } }));
  }

  leave() {
    this.at = null;
    this.tip.hidden = true;
    this.geometry?.layer.replaceChildren();
    this.svg.querySelectorAll('.there').forEach((one) => one.classList.remove('there'));
  }

  listen() {
    const on = (type, handler) => this.plot.addEventListener(type, handler, { signal: this.stop.signal });
    const nearest = (event) => {
      if (!this.geometry || this.tween) return null;
      const frame = this.svg.getBoundingClientRect();
      return this.geometry.nearest(event.clientX - frame.x, event.clientY - frame.y);
    };
    on('pointermove', (event) => {
      const i = nearest(event);
      if (i === null) this.at !== null && document.activeElement !== this.plot && this.leave();
      else if (i !== this.at) this.point(i);
    });
    on('pointerdown', (event) => {
      const i = nearest(event);
      if (i !== null) this.point(i);
    });
    on('pointerleave', (event) => event.pointerType === 'mouse' && document.activeElement !== this.plot && this.leave());
    on('blur', () => this.leave());
    on('keydown', (event) => {
      const g = this.geometry;
      if (!g) return;
      const rtl = this.look.rtl ? -1 : 1;
      const row = g.across || 1; // cells: up and down go to the next row
      const page = Math.max(1, Math.round(g.n / 10));
      const by = { ArrowRight: rtl, ArrowLeft: -rtl, ArrowDown: row, ArrowUp: -row, PageDown: page, PageUp: -page }[event.key];
      if (event.key === 'Escape' && this.at !== null) return this.leave();
      const to = event.key === 'Home' ? 0 : event.key === 'End' ? g.n - 1 : by ? (this.at ?? (by > 0 ? -1 : g.n)) + by : null;
      if (to === null) return;
      event.preventDefault();
      this.point(Math.min(g.n - 1, Math.max(0, to)));
      this.status.textContent = [g.head(this.at), ...g.rows(this.at).map((one) => `${one.name} ${one.text}`)].filter(Boolean).join(', ');
    });
  }

  // ── The same as a table ──
  showTable(on) {
    if (on && !this.data) return; // still on its way
    this.table.hidden = !on;
    this.plot.hidden = on;
    this.tableButton.setAttribute('aria-pressed', String(on));
    this.tableButton.setAttribute('aria-label', t(on ? 'asChart' : 'asTable'));
    this.tableButton.classList.toggle('wui-icon-menu', !on);
    this.tableButton.classList.toggle('wui-icon-chart', on);
    if (on) this.fillTable();
    else this.later();
  }

  fillTable() {
    if (!this.data) return;
    const { x, series } = this.data;
    const say = this.words(series);
    const cell = (text, number = true) => h('td', { class: number ? 'wui-end wui-number' : null }, text);
    const [head, rows] = this.points
      ? [[this.columns.group, this.columns.x, this.columns.y, this.columns.size].filter(Boolean), this.points.map((point) => [this.columns.group && cell(point.name, false), cell(String(point.x)), cell(String(point.y)), this.columns.size && cell(String(point.size))].filter(Boolean))]
      : [[x.name, ...series.map((one) => one.name)], x.values.map((value, i) => [h('th', { scope: 'row' }, this.xText(value)), ...series.map((one) => cell(this.said(one, i, say)))])];
    this.table.setAttribute('aria-label', this.caption.textContent.trim());
    this.table.replaceChildren(h('table', { class: 'wui-table' }, h('thead', {}, h('tr', {}, head.map((text, i) => h('th', { scope: 'col', class: i ? 'wui-end' : null }, text)))), h('tbody', {}, rows.map((row) => h('tr', {}, row)))));
  }

  busy(on) {
    this.figure.toggleAttribute('data-wui-busy', on);
    this.plot.setAttribute('aria-busy', String(on));
  }

  problem(text) {
    // Nothing of the old values may stay, not for the eye, the keys or a screen reader.
    cancelAnimationFrame(this.tweening);
    this.watching?.disconnect();
    this.leave();
    this.showTable(false);
    Object.assign(this, { data: null, source: null, geometry: null, tween: null, before: null });
    this.legend.hidden = true;
    this.tableButton.hidden = true;
    const { width, rtl } = { width: this.plot.clientWidth, rtl: getComputedStyle(this.plot).direction === 'rtl' };
    this.svg.replaceChildren(svg('text', { x: rtl ? width - 12 : 12, y: 24, class: 'wui-chart-none' }, text));
    this.plot.setAttribute('aria-label', `${this.caption.textContent.trim()}. ${text}`);
    this.status.textContent = text;
  }

  destroy() {
    this.stop.abort();
    this.sizes.disconnect();
    this.watching?.disconnect();
    this.forget();
    cancelAnimationFrame(this.tweening);
    cancelAnimationFrame(this.frame);
    if (this.own) this.figure[this.ownFirst ? 'prepend' : 'append'](this.own);
    for (const one of [this.head, this.legend, this.plot, this.table, this.status]) one.remove();
    this.figure.classList.remove('wui-chart');
  }
}
