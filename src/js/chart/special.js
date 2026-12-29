/** Charts with a way of their own: scatter and bubbles, heat, treemap, funnel. */
import { svg } from '../shared/wrap.js';
import { dotPath, MANY_DOTS } from './dense.js';
import { numbers, numberText, valueText } from './scale.js';
import { px, reduce, symbol } from './shapes.js';

/** Points by two numbers; a third one is the size of a bubble (its area, not its width). */
export function scatter(chart, layers) {
  const { width, height, options, look } = chart;
  const all = chart.points.filter((point) => !chart.off.has(point.key));
  // Zoomed in, x runs from one end of what is shown to the other, and y fits the points that are there.
  const view = chart.window();
  const inside = view?.zoomed ? all.filter((point) => point.x >= view.low && point.x <= view.high) : all;
  const nice = numbers(...(view?.zoomed ? [view.low, view.high] : edges(all.map((point) => point.x))), Math.floor(width / 90));
  const xs = view?.zoomed ? { ...nice, low: view.low, high: view.high, marks: nice.marks.filter((mark) => mark >= view.low && mark <= view.high) } : nice;
  const ys = numbers(...edges((inside.length ? inside : all).map((point) => point.y)), Math.floor(height / 52));
  const [sayX, sayY] = [numberText(xs, options.unitX), numberText(ys, options.unit)];
  const left = Math.ceil(Math.max(...ys.marks.map((mark) => chart.measure(sayY(mark))))) + 10;
  const box = { left: look.rtl ? 18 : left, right: width - (look.rtl ? left : 18), top: 14, bottom: height - 26 };
  const X = (v) => px(look.rtl ? box.right - ((v - xs.low) / (xs.high - xs.low)) * (box.right - box.left) : box.left + ((v - xs.low) / (xs.high - xs.low)) * (box.right - box.left));
  const Y = (v) => px(box.bottom - ((v - ys.low) / (ys.high - ys.low)) * (box.bottom - box.top));
  for (const mark of ys.marks) {
    layers.grid.append(svg('line', { x1: box.left, x2: box.right, y1: Y(mark), y2: Y(mark), class: mark === 0 ? 'zero' : 'mark' }));
    layers.axis.append(svg('text', { x: look.rtl ? box.right + 8 : box.left - 8, y: Y(mark), dy: '0.34em', 'text-anchor': 'end' }, sayY(mark)));
  }
  for (const mark of xs.marks) {
    layers.grid.append(svg('line', { x1: X(mark), x2: X(mark), y1: box.top, y2: box.bottom, class: mark === 0 ? 'zero' : 'mark' }));
    layers.axis.append(svg('text', { x: X(mark), y: height - 8, 'text-anchor': 'middle' }, sayX(mark)));
  }
  const bubbles = options.type === 'bubble';
  const largest = reduce(all.map((point) => point.size || 0), Math.max)[0] || 1;
  const radius = (point) => (bubbles ? Math.max(3, Math.sqrt((point.size || 0) / largest) * Math.min(34, width / 16)) : 5);
  // The large ones first, so that small ones lie on top and can be reached.
  const order = bubbles ? [...inside].sort((a, b) => (b.size || 0) - (a.size || 0)) : inside;
  const dense = !bubbles && order.length > MANY_DOTS;
  const [atX, atY] = [new Float64Array(order.length), new Float64Array(order.length)];
  order.forEach((point, i) => { atX[i] = X(point.x); atY[i] = Y(point.y); });
  if (dense) {
    const groups = new Map();
    order.forEach((point, i) => (groups.get(point.slot) || groups.set(point.slot, []).get(point.slot)).push(i));
    // The group with the fewest last, on top: it would be the first to disappear under the others.
    for (const [slot, list] of [...groups].sort((a, b) => b[1].length - a[1].length)) layers.marks.append(svg('g', { class: `wui-c${slot} dense` }, svg('path', { d: dotPath(atX, atY, list), class: 'dots' })));
  } else order.forEach((point, i) => {
    const grown = chart.progress(i / Math.max(1, order.length));
    const group = svg('g', { class: `wui-c${point.slot}${bubbles ? ' bubble' : ''}`, 'data-i': i });
    group.append(bubbles ? svg('circle', { cx: X(point.x), cy: Y(point.y), r: px(radius(point) * grown), class: 'dot' }) : symbol(options.points === 'each' ? point.slot - 1 : options.points || 'circle', X(point.x), Y(point.y), radius(point) * grown));
    layers.marks.append(group);
  });
  let words; // made when somebody reads a point: it looks at every value
  const say = () => (words ||= [valueText(all.map((p) => p.x), options.unitX), valueText(all.map((p) => p.y), options.unit), valueText(all.map((p) => p.size))]);
  const { x, y, size } = chart.columns;
  return {
    n: order.length, box,
    unit: (part) => xs.low + part * (xs.high - xs.low),
    nearest: (px_, py) => {
      let [best, least] = [null, 34];
      for (let i = 0; i < order.length; i++) {
        const [dx, dy] = [atX[i] - px_, atY[i] - py];
        if (!bubbles && (dx > least || dx < -least || dy > least || dy < -least)) continue;
        const far = Math.sqrt(dx * dx + dy * dy) - (bubbles ? radius(order[i]) : 0);
        if (far < least) [best, least] = [i, far];
      }
      return best;
    },
    anchor: (i) => ({ x: X(order[i].x) + radius(order[i]), y: Y(order[i].y) }),
    hover: (i) => [svg('circle', { cx: X(order[i].x), cy: Y(order[i].y), r: radius(order[i]) + 3, class: 'ring' })],
    head: (i) => order[i].label || order[i].name || '',
    rows: (i) => [{ slot: order[i].slot, name: x, text: say()[0](order[i].x) }, { name: y, text: say()[1](order[i].y) }, ...(size ? [{ name: size, text: say()[2](order[i].size) }] : [])]
  };
}
/** Around the data with a little air; not forced to zero, as places have no length. */
export function edges(values) {
  const [low, high] = [reduce(values, Math.min)[0], reduce(values, Math.max)[0]];
  const air = (high - low) * 0.04 || 1;
  return [low >= 0 && low < (high - low) * 0.5 ? 0 : low - air, high + air];
}

/** A table of cells: the stronger the colour, the larger the value. One hue only, from pale to full. */
export function heat(chart, layers) {
  const { width, height, options, look } = chart;
  const { x, series } = chart.data;
  const flat = series.flatMap((one) => one.values).filter((v) => v !== null);
  const [low, high] = [Math.min(0, reduce(flat, Math.min)[0]), reduce(flat, Math.max)[0]];
  const left = Math.min(width * 0.3, Math.max(...series.map((one) => chart.measure(one.name)))) + 10;
  const box = { left: look.rtl ? 4 : left, right: width - (look.rtl ? left : 4), top: 4, bottom: height - 26 };
  const [w, tall] = [(box.right - box.left) / x.values.length, (box.bottom - box.top) / series.length];
  const at = (i) => (look.rtl ? box.right - (i + 1) * w : box.left + i * w);
  const say = valueText(flat, options.unit);
  const cells = [];
  series.forEach((one, s) => {
    layers.axis.append(svg('text', { x: look.rtl ? box.right + 6 : box.left - 6, y: px(box.top + (s + 0.5) * tall), dy: '0.35em', 'text-anchor': 'end' }, chart.fit(one.name, left - 10)));
    one.values.forEach((value, i) => {
      const share = value === null ? null : Math.round(8 + ((value - low) / (high - low || 1)) * 92); // per cent of the full colour
      const cell = svg('rect', { x: px(at(i) + 1), y: px(box.top + s * tall + 1), width: px(Math.max(1, w - 2)), height: px(Math.max(1, tall - 2)), class: share === null ? 'cell none' : 'cell', 'data-i': cells.length });
      const own = chart.valueColour(value, low, high);
      if (own) cell.style.setProperty('fill', own);
      else if (share !== null) cell.style.setProperty('--share', `${Math.round(share * chart.progress(i / x.values.length))}%`);
      layers.marks.append(cell);
      if (value !== null && w > chart.measure(say(value)) + 8 && tall > 20) layers.labels.append(chart.inside(svg('text', { x: px(at(i) + w / 2), y: px(box.top + (s + 0.5) * tall), dy: '0.35em', 'text-anchor': 'middle' }, say(value)), 1, share, own));
      cells.push({ i, one, value, x: at(i) + w / 2, y: box.top + (s + 0.5) * tall });
    });
  });
  const every = Math.max(1, Math.ceil((Math.max(...x.values.map((v) => chart.measure(chart.xText(v)))) + 8) / w));
  x.values.forEach((value, i) => i % every === 0 && layers.axis.append(svg('text', { x: px(at(i) + w / 2), y: height - 8, 'text-anchor': 'middle' }, chart.xText(value))));
  return {
    n: cells.length,
    across: x.values.length,
    nearest: (px_, py) => {
      const [i, s] = [Math.floor((look.rtl ? box.right - px_ : px_ - box.left) / w), Math.floor((py - box.top) / tall)];
      return i < 0 || s < 0 || i >= x.values.length || s >= series.length ? null : s * x.values.length + i;
    },
    anchor: (i) => cells[i],
    hover: (i) => [svg('rect', { x: px(cells[i].x - w / 2), y: px(cells[i].y - tall / 2), width: px(w), height: px(tall), class: 'ring' })],
    head: (i) => chart.xText(x.values[cells[i].i]),
    rows: (i) => [{ slot: 1, name: cells[i].one.name, text: say(cells[i].value) }]
  };
}

/** Rectangles whose areas are the values, as close to squares as they get. */
export function treemap(chart, layers) {
  const { width, height, options, look } = chart;
  const [one] = chart.data.series;
  const parts = chart.parts.map((part) => ({ ...part, value: Math.max(0, one.values[part.i] || 0) })).filter((part) => part.value > 0).sort((a, b) => b.value - a.value);
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const say = valueText(one.values, options.unit);
  let [x, y, w, tall] = [0, 0, width, height];
  let rest = [...parts];
  let left = total;
  const worst = (row, side) => { // how far from a square the worst one in this row is
    const area = (row.reduce((sum, part) => sum + part.value, 0) / left) * w * tall;
    const deep = area / side;
    return Math.max(...row.map((part) => { const long = ((part.value / left) * w * tall) / deep; return Math.max(long / deep, deep / long); }));
  };
  while (rest.length) {
    const side = Math.min(w, tall);
    let count = 1;
    while (count < rest.length && worst(rest.slice(0, count + 1), side) <= worst(rest.slice(0, count), side)) count++;
    const row = rest.splice(0, count);
    const sum = row.reduce((all, part) => all + part.value, 0);
    const deep = ((sum / left) * w * tall) / side;
    let along = 0;
    for (const part of row) {
      const long = (part.value / sum) * side;
      Object.assign(part, w >= tall ? { x, y: y + along, w: deep, h: long } : { x: x + along, y, w: long, h: deep });
      along += long;
    }
    if (w >= tall) [x, w] = [x + deep, w - deep];
    else [y, tall] = [y + deep, tall - deep];
    left -= sum;
  }
  parts.forEach((part, k) => {
    const p = chart.progress(k / parts.length);
    layers.marks.append(svg('rect', { x: px(part.x + 1 + ((1 - p) * part.w) / 2), y: px(part.y + 1 + ((1 - p) * part.h) / 2), width: px(Math.max(0, (part.w - 2) * p)), height: px(Math.max(0, (part.h - 2) * p)), class: `slice wui-c${part.slot}`, 'data-i': k }));
    if (part.w <= 48 || part.h <= 24) return;
    const x = px(look.rtl ? part.x + part.w - 9 : part.x + 9); // text begins at the right in a page that runs that way
    const text = say(part.value);
    layers.labels.append(chart.inside(svg('text', { x, y: px(part.y + 19) }, chart.fit(part.name, part.w - 18)), part.slot));
    if (part.h > 44 && chart.measure(text) <= part.w - 18) layers.labels.append(chart.inside(svg('text', { x, y: px(part.y + 36), class: 'thin' }, text), part.slot));
  });
  return {
    n: parts.length,
    nearest: (px_, py) => { const hit = parts.findIndex((part) => px_ >= part.x && px_ < part.x + part.w && py >= part.y && py < part.y + part.h); return hit < 0 ? null : hit; },
    anchor: (i) => ({ x: parts[i].x + parts[i].w / 2, y: parts[i].y + parts[i].h / 2 }), hover: () => [], head: () => '',
    rows: (i) => [{ slot: parts[i].slot, name: parts[i].name, text: `${say(parts[i].value)}  (${((parts[i].value / total) * 100).toFixed(1)}%)` }]
  };
}

/** Steps where some leave at each: how many are left, and which share came through. */
export function funnel(chart, layers) {
  const { width, height, options, look } = chart;
  const [one] = chart.data.series;
  const [live] = chart.moving([one]);
  const parts = chart.data.x.values.map((name, i) => ({ name: chart.xText(name), i }));
  const most = reduce(one.values.map((v) => v || 0), Math.max)[0] || 1;
  const say = valueText(one.values, options.unit);
  const side = Math.min(width * 0.35, Math.max(...parts.map((part) => chart.measure(part.name)))) + 14;
  const room = width - side - 70;
  const tall = (height - 8) / parts.length;
  const centre = look.rtl ? width - side - room / 2 : side + room / 2;
  const wide = (i) => (Math.max(0, live.values[i] || 0) / most) * room;
  parts.forEach(({ name, i }) => {
    const [a, b] = [wide(i), i + 1 < parts.length ? wide(i + 1) : wide(i) * 0.82];
    const [top, foot] = [4 + i * tall, 4 + (i + 1) * tall - 3];
    const shape = svg('path', { d: `M${px(centre - a / 2)},${px(top)}H${px(centre + a / 2)}L${px(centre + (a + (b - a) * 0.86) / 2)},${px(foot)}H${px(centre - (a + (b - a) * 0.86) / 2)}Z`, class: 'cell', 'data-i': i });
    const share = Math.round(100 - (i / Math.max(1, parts.length - 1)) * 45);
    shape.style.setProperty('--share', `${share}%`); // one hue, as the steps have an order
    layers.marks.append(shape);
    layers.axis.append(svg('text', { x: look.rtl ? width - side + 10 : side - 10, y: px((top + foot) / 2), dy: '0.35em', 'text-anchor': 'end' }, chart.fit(name, side - 14)));
    const text = say(one.values[i]);
    if (a > chart.measure(text) + 16) layers.labels.append(chart.inside(svg('text', { x: centre, y: px((top + foot) / 2), dy: '0.35em', 'text-anchor': 'middle' }, text), 1, share));
    if (i && one.values[i - 1]) layers.labels.append(svg('text', { x: look.rtl ? 0 : width, y: px(top), dy: '0.35em', 'text-anchor': 'end', class: 'small' }, `${Math.round((one.values[i] / one.values[i - 1]) * 100)}%`));
  });
  return {
    n: parts.length, down: true,
    nearest: (_, y) => Math.min(parts.length - 1, Math.max(0, Math.floor((y - 4) / tall))),
    anchor: (i) => ({ x: centre, y: 4 + (i + 0.5) * tall }), hover: () => [], head: (i) => parts[i].name,
    rows: (i) => [{ slot: 1, name: one.name, text: say(one.values[i]) }]
  };
}
