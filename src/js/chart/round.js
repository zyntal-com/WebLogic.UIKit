/** Round charts: pie, doughnut (also rings in rings), polar and radar. */
import { t } from '../shared/text.js';
import { svg } from '../shared/wrap.js';
import { numbers, numberText, valueText } from './scale.js';
import { px, reduce, slice } from './shapes.js';

/** Parts of a whole; each series is a ring, each name along x a part with a colour of its own. */
export function pie(chart, layers) {
  const { width, height, options, look } = chart;
  const parts = chart.parts; // [{ i, name, slot }] without those that are switched off
  const series = chart.data.series;
  const live = chart.moving(series);
  const half = options.half; // a half circle
  const [cx, cy] = [width / 2, half ? height - 14 : height / 2];
  const outer = Math.min(width / 2, half ? height - 24 : height / 2) - 10;
  const hole = options.type === 'doughnut' ? 0.58 : 0;
  const ring = (outer * (1 - hole)) / series.length;
  const say = valueText(series.flatMap((one) => one.values), options.unit);
  const places = [];
  const totals = series.map((one) => parts.reduce((sum, part) => sum + Math.max(0, one.values[part.i] || 0), 0));
  live.forEach((one, s) => {
    const sum = parts.reduce((all, part) => all + Math.max(0, one.values[part.i] || 0), 0);
    // While it opens, the whole circle has not been filled yet.
    const filled = chart.tween?.first ? chart.progress(0) : 1;
    let from = half ? -0.25 : 0;
    const [r2, r1] = [outer - s * ring, outer - (s + 1) * ring + (s < series.length - 1 ? 3 : 0)];
    parts.forEach((part, k) => {
      const value = Math.max(0, one.values[part.i] || 0);
      const to = from + (sum ? (value / sum) * (half ? 0.5 : 1) * filled : 0);
      const middle = (from + to) / 2;
      if (value > 0 && to > from) {
        layers.marks.append(svg('path', { d: slice(cx, cy, r1, r2, from, to), class: `slice wui-c${part.slot}`, 'data-i': s * parts.length + k }));
        // The share stands inside when there is room for it.
        const room = (to - from) * 2 * Math.PI * ((r1 + r2) / 2);
        const text = `${Math.round((value / sum) * 100)}%`;
        if (room > chart.measure(text) + 14 && r2 - r1 > 22) layers.labels.append(chart.inside(svg('text', { x: px(cx + ((r1 + r2) / 2) * (hole || s ? 1 : 1.18) * Math.sin(middle * 2 * Math.PI)), y: px(cy - ((r1 + r2) / 2) * (hole || s ? 1 : 1.18) * Math.cos(middle * 2 * Math.PI)), dy: '0.35em', 'text-anchor': 'middle' }, text), part.slot));
      }
      places.push({ s, part, value: one.values[part.i], x: cx + ((r1 + r2) / 2) * Math.sin(middle * 2 * Math.PI), y: cy - ((r1 + r2) / 2) * Math.cos(middle * 2 * Math.PI), from, to, r1, r2 });
      from = to;
    });
  });
  if (hole && series.length === 1) layers.labels.append(svg('text', { x: cx, y: half ? cy - 8 : cy - 2, 'text-anchor': 'middle', class: 'big' }, say(totals[0])), svg('text', { x: cx, y: half ? cy + 8 : cy + 18, 'text-anchor': 'middle', class: 'small' }, options.middle || t('total')));
  return {
    n: places.length,
    nearest: (x, y) => {
      const [dx, dy] = [x - cx, y - cy];
      const r = Math.hypot(dx, dy);
      let turn = Math.atan2(dx, -dy) / (2 * Math.PI);
      if (!half && turn < 0) turn += 1;
      const hit = places.findIndex((one) => turn >= one.from && turn <= one.to && r >= one.r1 && r <= one.r2 + 6);
      return hit < 0 ? null : hit;
    },
    anchor: (i) => places[i],
    hover: () => [],
    head: (i) => (series.length > 1 ? series[places[i].s].name : ''),
    rows: (i) => [{ slot: places[i].part.slot, name: places[i].part.name, text: `${say(places[i].value)}  (${totals[places[i].s] ? ((Math.max(0, places[i].value) / totals[places[i].s]) * 100).toFixed(1) : 0}%)` }]
  };
}

/** Every part has the same angle; the value is how far it reaches. */
export function polar(chart, layers) {
  const { width, height, options } = chart;
  const parts = chart.parts;
  const [one] = chart.data.series;
  const [live] = chart.moving([one]);
  const [cx, cy, outer] = [width / 2, height / 2, Math.min(width, height) / 2 - 12];
  const scale = numbers(0, reduce(parts.map((part) => one.values[part.i] || 0), Math.max)[0], 4);
  const say = valueText(one.values, options.unit);
  const number = numberText(scale);
  const places = parts.map((part, k) => {
    const r = (Math.max(0, live.values[part.i] || 0) / scale.high) * outer;
    const [a, b] = [k / parts.length, (k + 1) / parts.length];
    if (r > 0) layers.marks.append(svg('path', { d: slice(cx, cy, 0, r, a, b), class: `slice soft wui-c${part.slot}`, 'data-i': k }));
    const middle = (a + b) / 2;
    return { part, a, b, x: cx + r * 0.6 * Math.sin(middle * 2 * Math.PI), y: cy - r * 0.6 * Math.cos(middle * 2 * Math.PI) };
  });
  for (const mark of scale.marks.slice(1)) {
    layers.grid.append(svg('circle', { cx, cy, r: px((mark / scale.high) * outer), class: 'mark' }));
    layers.labels.append(svg('text', { x: cx, y: px(cy - (mark / scale.high) * outer), dy: '0.34em', 'text-anchor': 'middle', class: 'small' }, number(mark)));
  }
  return {
    n: places.length,
    nearest: (x, y) => {
      if (Math.hypot(x - cx, y - cy) > outer + 8) return null;
      const turn = (Math.atan2(x - cx, cy - y) / (2 * Math.PI) + 1) % 1;
      return Math.min(places.length - 1, Math.floor(turn * places.length));
    },
    anchor: (i) => places[i], hover: () => [], head: () => '',
    rows: (i) => [{ slot: places[i].part.slot, name: places[i].part.name, text: say(one.values[places[i].part.i]) }]
  };
}

/** One spoke for every name, one shape for every series. */
export function radar(chart, layers) {
  const { width, height, options, look } = chart;
  const shown = chart.shown;
  const live = chart.moving(shown);
  const names = chart.data.x.values.map(chart.xText);
  const n = names.length;
  const [cx, cy, outer] = [width / 2, height / 2 + 4, Math.min(width / 2 - 70, height / 2 - 26)];
  const scale = numbers(0, reduce(shown.flatMap((one) => one.values.map((v) => v || 0)), Math.max)[0], 4);
  const at = (i, value) => {
    const r = (value / scale.high) * outer;
    return [px(cx + r * Math.sin((i / n) * 2 * Math.PI)), px(cy - r * Math.cos((i / n) * 2 * Math.PI))];
  };
  const web = (value) => `M${names.map((_, i) => at(i, value).join(',')).join('L')}Z`;
  for (const mark of scale.marks.slice(1)) layers.grid.append(svg('path', { d: web(mark), class: 'mark' }));
  const number = numberText(scale);
  names.forEach((name, i) => {
    const [x, y] = at(i, scale.high);
    layers.grid.append(svg('line', { x1: cx, y1: cy, x2: x, y2: y, class: 'mark' }));
    const side = Math.sin((i / n) * 2 * Math.PI);
    layers.axis.append(svg('text', { x: px(x + side * 8), y: px(y - Math.cos((i / n) * 2 * Math.PI) * 10), dy: '0.35em', 'text-anchor': Math.abs(side) < 0.2 ? 'middle' : side > 0 === !look.rtl ? 'start' : 'end' }, chart.fit(name, 96)));
  });
  // The outermost ring goes without its number, as the first name stands there; in a small chart only some have one.
  const every = Math.ceil(13 / Math.max(1, outer / (scale.marks.length - 1)));
  scale.marks.forEach((mark, i) => {
    if (i && i % every === 0 && i < scale.marks.length - 1) layers.labels.append(svg('text', { x: cx + (look.rtl ? -4 : 4), y: at(0, mark)[1], dy: '0.34em', class: 'small' }, number(mark)));
  });
  live.forEach((one) => {
    const real = one.values.map((value, i) => [i, value]).filter(([, value]) => value !== null);
    layers.marks.append(svg('g', { class: `wui-c${one.slot}` }, svg('path', { d: `M${real.map(([i, value]) => at(i, Math.max(0, value)).join(',')).join('L')}Z`, class: options.empty ? 'line' : 'line web' }), ...real.map(([i, value]) => { const [x, y] = at(i, Math.max(0, value)); return svg('circle', { cx: x, cy: y, r: 3, class: 'dot' }); })));
  });
  const say = valueText(shown.flatMap((one) => one.values), options.unit);
  return {
    n,
    nearest: (x, y) => (Math.hypot(x - cx, y - cy) > outer + 30 ? null : Math.round((((Math.atan2(x - cx, cy - y) / (2 * Math.PI) + 1) % 1) * n)) % n),
    anchor: (i) => { const [x, y] = at(i, scale.high * 0.7); return { x, y }; },
    hover: (i) => { const [x, y] = at(i, scale.high); return [svg('line', { x1: cx, y1: cy, x2: x, y2: y }), ...shown.filter((one) => one.values[i] !== null).map((one) => { const [a, b] = at(i, Math.max(0, one.values[i])); return svg('circle', { cx: a, cy: b, r: 5, class: `wui-c${one.slot}` }); })]; },
    head: (i) => names[i],
    rows: (i) => shown.map((one) => ({ slot: one.slot, name: one.name, text: say(one.values[i]) }))
  };
}
