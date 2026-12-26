/** Charts with two axes: lines, areas, bars, and what is made of them. */
import { t } from '../shared/text.js';
import { svg } from '../shared/wrap.js';
import { dates, likeYears, logs, numbers, numberText, slotDates, valueText } from './scale.js';
import { bar, path, px, reduce, symbol } from './shapes.js';

const isBar = (kind) => kind === 'bar';

export function cartesian(chart, layers) {
  const { width, height, look, options } = chart;
  const { x } = chart.data;
  const shown = chart.shown;
  const live = chart.moving(shown); // the values on their way, while an animation runs
  const { type, stack, unit = '', goals = [], bands = [] } = options;
  const touching = options.touching || type === 'histogram';
  const kindOf = (one) => options.kinds?.[one.key] || { waterfall: 'bar', histogram: 'bar', range: 'line' }[type] || type;
  const lying = options.lying && shown.every((one) => isBar(kindOf(one)));
  const log = options.scale === 'log';
  const barred = shown.some((one) => isBar(kindOf(one)));

  const candles = shown.some((one) => kindOf(one) === 'candle');

  // ── How high ──
  // On a scale of tens there is no place for zero and less: a gap, not a point on the lowest line.
  const missing = (s, i) => { const value = shown[s].values[i]; return value === null || (log && value <= 0); };
  const pile = (list) => {
    const n = x.values.length;
    const [up, down] = [new Array(n).fill(0), new Array(n).fill(0)];
    return list.map((one, s) => one.values.map((value, i) => {
      if (missing(s, i)) return null;
      if (one.from) return [one.from[i], value];
      if (!stack || (stack === 'bars' && !isBar(kindOf(one)))) return [0, value];
      const heap = value < 0 ? down : up;
      const from = heap[i];
      heap[i] += value;
      return [from, heap[i]];
    }));
  };
  const goalPairs = pile(shown);
  const pairs = live === shown ? goalPairs : pile(live);
  const tops = [];
  const feet = type === 'area' || barred || stack;
  shown.forEach((one, s) => goalPairs[s].forEach((pair) => pair && (one.from || feet ? tops.push(pair[0], pair[1]) : tops.push(pair[1]))));
  for (const one of shown) for (const ends of [one.high, one.low]) ends?.forEach((value) => value !== null && tops.push(value)); // the wicks of candles
  for (const goal of goals) tops.push(goal.value);
  let [low, high] = [reduce(tops, Math.min)[0], reduce(tops, Math.max)[0]];
  // Lines may start above zero, but only when zero is far away; bars and areas never do: their length is the value.
  if (!feet && low >= 0 && low < high * 0.6 && !log && !shown.some((one) => one.from)) low = 0;
  if (options.min !== undefined && !feet) low = Math.min(options.min, reduce(tops, Math.min)[0]);
  if (options.max !== undefined) tops.push((high = Math.max(high, options.max)));
  const along = lying ? width : height;
  const scale = log ? logs(tops.filter((v) => v > 0), { feet }) : numbers(low, high, Math.max(2, Math.floor(along / (lying ? 90 : 52))));
  const number = numberText(scale, unit);

  // ── Room for the words ──
  const words = chart.xText;
  const wide = (texts) => Math.max(0, ...texts.map((text) => chart.measure(text)));
  const left = Math.ceil(lying ? Math.min(width * 0.35, wide(x.values.map(words))) : wide(scale.marks.map(number))) + 10;
  const free = lying ? Math.ceil(chart.measure(number(scale.marks.at(-1))) / 2) + 4 : 14; // half of the last mark stands outside
  const box = { left: look.rtl ? free : left, right: width - (look.rtl ? left : free), top: 12, bottom: height - 26 };
  const sizeX = box.right - box.left;
  const share = log ? (v) => (v <= scale.low ? 0 : (Math.log10(v) - Math.log10(scale.low)) / (Math.log10(scale.high) - Math.log10(scale.low))) : (v) => (v - scale.low) / (scale.high - scale.low);
  const value = lying ? (v) => px(look.rtl ? box.right - share(v) * sizeX : box.left + share(v) * sizeX) : (v) => px(box.bottom - share(v) * (box.bottom - box.top));

  // ── Along the bottom (or down the side, when bars lie) ──
  const n = x.values.length;
  const slot = (lying ? box.bottom - box.top : sizeX) / n;
  const [first, last] = [x.values[0], x.values[n - 1]];
  const inSlots = barred || candles || x.kind === 'name' || first === last;
  const place = (i) => {
    const part = inSlots ? (i + 0.5) / n : (x.values[i] - first) / (last - first);
    return px(lying ? box.top + part * (box.bottom - box.top) : look.rtl ? box.right - part * sizeX : box.left + part * sizeX);
  };
  for (const mark of scale.marks) {
    const at = value(mark);
    layers.grid.append(lying ? svg('line', { x1: at, x2: at, y1: box.top, y2: box.bottom, class: mark === 0 ? 'zero' : 'mark' }) : svg('line', { x1: box.left, x2: box.right, y1: at, y2: at, class: mark === 0 ? 'zero' : 'mark' }));
    layers.axis.append(lying ? svg('text', { x: at, y: height - 8, 'text-anchor': 'middle' }, number(mark)) : svg('text', { x: look.rtl ? box.right + 8 : box.left - 8, y: at, dy: '0.34em', 'text-anchor': 'end' }, number(mark)));
  }
  if (lying) x.values.forEach((one, i) => layers.axis.append(svg('text', { x: look.rtl ? box.right + 8 : box.left - 8, y: place(i), dy: '0.34em', 'text-anchor': 'end' }, chart.fit(words(one), left - 10))));
  else if (x.kind !== 'name' && !inSlots) {
    const marks = x.kind === 'date' ? dates(x.values, Math.max(2, Math.floor(sizeX / 80))) : numbersAlong(x.values, Math.floor(sizeX / 80));
    for (const mark of marks.marks) {
      const part = (mark - first) / (last - first);
      underneath(chart, layers.axis, look.rtl ? box.right - part * sizeX : box.left + part * sizeX, marks.text(mark));
    }
  } else {
    // Names or slots: as many as fit without touching, always the same distance apart.
    const short = x.kind === 'date' ? slotDates(x.values) : words;
    const texts = x.values.map((one) => chart.fit(short(one), Math.max(slot * 0.96, 64)));
    const every = Math.max(1, Math.ceil((wide(texts) + 12) / slot));
    texts.forEach((text, i) => i % every === 0 && underneath(chart, layers.axis, place(i), text));
  }

  // ── Bands and goals ──
  for (const band of bands) {
    const [from, to] = [band.from ?? scale.low, band.to ?? scale.high].map((v) => Math.min(scale.high, Math.max(scale.low, v)));
    if (from >= to) continue; // all of it lies outside the picture
    const [a, b] = [value(from), value(to)];
    layers.bands.append(lying ? svg('rect', { x: Math.min(a, b), width: Math.abs(b - a), y: box.top, height: box.bottom - box.top, class: `wui-${band.tone || 'success'}` }) : svg('rect', { x: box.left, width: sizeX, y: Math.min(a, b), height: Math.abs(b - a), class: `wui-${band.tone || 'success'}` }));
  }
  for (const goal of goals) {
    if (log && goal.value <= 0) continue;
    const at = value(goal.value);
    const text = `${goal.name ? `${goal.name} ` : ''}${valueText([goal.value], unit)(goal.value)}`;
    layers.goals.append(lying ? svg('line', { x1: at, x2: at, y1: box.top, y2: box.bottom }) : svg('line', { x1: box.left, x2: box.right, y1: at, y2: at }),
      lying ? svg('text', { x: at + (look.rtl ? -4 : 4), y: box.top + 9 }, text) : svg('text', { x: look.rtl ? box.left : box.right, y: at - 5, 'text-anchor': 'end' }, text));
  }

  // ── The data: bars first, lines over them ──
  const order = shown.map((one, s) => s).sort((a, b) => isBar(kindOf(shown[b])) - isBar(kindOf(shown[a])));
  const lanes = order.filter((s) => isBar(kindOf(shown[s])));
  if (lanes.length) drawBars(layers.marks, lanes.map((s) => shown[s]), lanes.map((s) => pairs[s]), { place, value, slot, look, lying, stack, touching, chart });
  for (const s of order) {
    const kind = kindOf(shown[s]);
    if (kind === 'candle') drawRanges(layers.marks, shown[s], pairs[s], { place, value, slot, kind });
    else if (!isBar(kind)) drawLine(layers.marks, shown[s], pairs[s], { place, value, chart, area: kind === 'area', stack, box });
  }
  const ends = shown.map((one, s) => {
    const i = goalPairs[s].findLastIndex(Boolean);
    return i < 0 ? null : { one, x: place(i), y: value(goalPairs[s][i][1]) };
  }).filter(Boolean);
  if (!barred && !stack) nameEnds(chart, layers.labels, ends, box);
  if (options.animate === 'pulse') for (const { one, x: cx, y: cy } of ends) layers.marks.append(svg('circle', { cx, cy, r: 5, class: `pulse wui-c${one.slot}` }));

  const say = chart.words(shown);
  return {
    n, box,
    nearest: (px_, py) => {
      const point = lying ? py : px_;
      let [a, b] = [0, n - 1];
      const way = Math.sign(place(b) - place(a)) || 1;
      while (b - a > 1) { // the places are in order, so halves are enough
        const middle = (a + b) >> 1;
        if ((place(middle) - point) * way < 0) a = middle;
        else b = middle;
      }
      return Math.abs(place(a) - point) <= Math.abs(place(b) - point) ? a : b;
    },
    anchor: (i) => (lying ? { x: box.left + 26, y: place(i) } : { x: place(i), y: box.top - 14 }),
    hover: (i) => {
      const dots = shown.map((one, s) => !isBar(kindOf(one)) && kindOf(one) !== 'candle' && goalPairs[s][i] && svg('circle', { cx: place(i), cy: value(goalPairs[s][i][1]), r: 5, class: `wui-c${one.slot}` })).filter(Boolean);
      return [barred ? null : svg('line', { x1: place(i), x2: place(i), y1: box.top, y2: box.bottom }), ...dots].filter(Boolean);
    },
    head: (i) => words(x.values[i]),
    rows: (i) => {
      const rows = shown.map((one) => ({ slot: one.slot, name: one.name, value: one.values[i], text: chart.said(one, i, say) }));
      if (!barred || stack) rows.sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity)); // as they stand in the picture
      if (stack && shown.length > 1) rows.push({ total: true, name: t('total'), text: say(shown.reduce((sum, one) => sum + (one.values[i] || 0), 0)) });
      return rows;
    }
  };
}

/** Marks along a line of numbers: whole ones when the data are whole, as there is no year 2020.5. */
function numbersAlong(values, count) {
  const [first, last] = [values[0], values.at(-1)];
  const whole = values.every(Number.isInteger);
  const scale = numbers(first, last, whole ? Math.min(count, last - first) : count);
  const marks = scale.marks.filter((v) => v >= first && v <= last && (!whole || Number.isInteger(v)));
  return { marks, text: numberText({ marks, step: whole ? 1 : scale.step }, '', { years: likeYears(values) }) };
}

function underneath(chart, layer, x, text) {
  const { width, height } = chart;
  const half = chart.measure(text) / 2;
  const near = layer.lastUnder;
  const at = Math.min(width - half - 2, Math.max(half + 2, x));
  if (near !== undefined && Math.abs(at - near.at) < half + near.half + 8) return; // two that would touch: the first stays
  layer.lastUnder = { at, half };
  layer.append(svg('text', { x: px(at), y: height - 8, 'text-anchor': 'middle' }, text));
}

function drawLine(layer, one, pairs, { place, value, chart, area, stack, box }) {
  const { options, look } = chart;
  const curve = options.curve || look.curve;
  // Every stretch without a gap is a line of its own; data-gaps="bridge" joins them with a dashed one.
  const runs = [];
  pairs.forEach((pair, i) => {
    if (!pair) return;
    if (i && pairs[i - 1] && runs.length) runs.at(-1).push(i);
    else runs.push([i]);
  });
  const group = svg('g', { class: `wui-c${one.slot}` });
  if (options.gaps === 'bridge') runs.slice(1).forEach((run, r) => {
    const [a, b] = [runs[r].at(-1), run[0]];
    group.append(svg('path', { d: `M${place(a)},${value(pairs[a][1])}L${place(b)},${value(pairs[b][1])}`, class: 'line bridge' }));
  });
  for (const run of runs) {
    const points = run.map((i) => [place(i), value(pairs[i][1])]);
    if (points.length > 1) {
      const line = path(points, curve);
      if (area || one.from) {
        const floor = run.map((i) => [place(i), value(pairs[i][0])]).reverse();
        group.append(svg('path', { d: `${line}L${floor[0]}${path(floor, curve).replace(/^M[^A-Z]*/, '')}Z`, class: stack ? 'fill solid' : one.from ? 'fill between' : 'fill' }));
      }
      group.append(svg('path', { d: line, class: options.dashed?.includes(one.key) ? 'line dashed' : 'line' }));
    }
    if (points.length === 1 || options.points) for (const [x, y] of points) group.append(symbol(options.points === true || !options.points ? 'circle' : options.points === 'each' ? one.slot - 1 : options.points, x, y, 4.5));
  }
  // Drawn from the left, as if by hand.
  if (chart.tween && options.animate === 'draw') {
    const id = `${chart.id}-${one.slot}`;
    const wide = (box.right - box.left + 8) * chart.progress(0);
    group.append(svg('clipPath', { id }, svg('rect', { x: look.rtl ? box.right + 4 - wide : box.left - 4, y: 0, width: Math.max(0, wide), height: chart.height })));
    group.setAttribute('clip-path', `url(#${id})`);
  }
  layer.append(group);
}

/** Candles (open, close, high, low) and plain ranges from low to high with a cap at each end. */
function drawRanges(layer, one, pairs, { place, value, slot, kind }) {
  const thick = Math.max(3, Math.min(18, slot * 0.6));
  pairs.forEach((pair, i) => {
    if (!pair) return;
    const x = place(i);
    const [open, close] = [value(pair[0]), value(pair[1])];
    const rose = pair[1] >= pair[0];
    const group = svg('g', { class: `candle wui-c${rose ? 1 : 2}${rose ? '' : ' fell'}`, 'data-i': i });
    if (kind === 'candle' && one.high && one.high[i] !== null && one.low[i] !== null) group.append(svg('line', { x1: x, x2: x, y1: value(one.high[i]), y2: value(one.low[i]) }));
    group.append(svg('rect', { x: px(x - thick / 2), width: px(thick), y: Math.min(open, close), height: Math.max(1.5, Math.abs(close - open)) }));
    layer.append(group);
  });
}

function drawBars(layer, shown, pairs, { place, value, slot, look, lying, stack, touching, chart }) {
  const lanes = stack ? 1 : shown.length;
  const thick = touching ? Math.max(1, slot - 1) : Math.max(1, Math.min(lanes === 1 ? 32 : 24, (slot * 0.76) / lanes - (lanes > 1 ? 2 : 0)));
  const base = value(chart.options.scale === 'log' ? 1e-9 : 0);
  const whole = lanes * thick + (lanes - 1) * 2;
  shown.forEach((one, s) => {
    const group = svg('g', { class: `wui-c${one.slot}` });
    pairs[s].forEach((pair, i) => {
      if (!pair || pair[0] === pair[1]) return;
      const lane = look.rtl && !lying ? lanes - 1 - s : s;
      const across = place(i) - whole / 2 + (stack ? 0 : lane * (thick + 2));
      // Only the end of the whole pile is rounded; the others leave a thin gap to the next.
      const later = stack && shown.some((_, k) => k > s && pairs[k][i] && Math.sign(pairs[k][i][1]) === Math.sign(pair[1]));
      const [a, b] = [pair[0] === 0 ? base : value(pair[0]), value(pair[1])];
      const gap = later && Math.abs(b - a) > 3 ? 2 : 0;
      const own = chart.valueColour(one.values[i] ?? pair[1], Math.min(0, ...one.values.filter((v) => v !== null)), Math.max(...one.values.filter((v) => v !== null)));
      group.append(svg('path', { d: bar(across, thick, a, b - Math.sign(b - a) * gap, later ? 0 : one.from ? 0 : look.round, lying), 'data-i': i, class: one.slots ? `wui-c${one.slots[i]}` : '' }));
      if (own) group.lastChild.style.setProperty('fill', own);
    });
    layer.append(group);
  });
}

/** Names at the ends of the lines when they do not crowd each other; the legend above always has them all. */
function nameEnds(chart, layer, all, box) {
  const { width, look } = chart;
  if (all.length < 2 || chart.shown.length > 4 || width < 520) return;
  const ends = [...all].sort((a, b) => a.y - b.y);
  if (ends.some((end, i) => i && end.y - ends[i - 1].y < 18)) return;
  for (const { one, x, y } of ends) layer.append(svg('text', { x: look.rtl ? Math.max(x, box.left) + 4 : Math.min(x, box.right) - 4, y: Math.max(y - 9, 11), 'text-anchor': 'end' }, one.name));
}
