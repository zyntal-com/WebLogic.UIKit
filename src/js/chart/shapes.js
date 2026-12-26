/** Shapes as SVG paths. */
import { svg } from '../shared/wrap.js';

export const px = (n) => Number(n.toFixed(1));

/** Math.min(...many) breaks at some ten thousand; this does not. */
export const reduce = (values, pick) => (values.length ? [values.reduce((a, b) => pick(a, b))] : [0]);

export function path(points, curve) {
  if (curve === 'steps') return points.reduce((d, [x, y], i) => d + (i ? `H${px((points[i - 1][0] + x) / 2)}V${y}H${x}` : `M${x},${y}`), '');
  if (curve !== 'round' || points.length < 3) return `M${points.map((point) => point.join(',')).join('L')}`;
  // Rounded without ever going over a value: the slope is flat where the data turns.
  const slope = points.map((point, i) => {
    if (!i || i === points.length - 1) return 0;
    const [a, b] = [points[i - 1], points[i + 1]];
    const [before, after] = [(point[1] - a[1]) / (point[0] - a[0] || 1), (b[1] - point[1]) / (b[0] - point[0] || 1)];
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  return points.slice(1).reduce((d, [x, y], i) => {
    const [fromX, fromY] = points[i];
    const third = (x - fromX) / 3;
    return `${d}C${px(fromX + third)},${px(fromY + slope[i] * third)} ${px(x - third)},${px(y - slope[i + 1] * third)} ${x},${y}`;
  }, `M${points[0].join(',')}`);
}

/** A bar from a (its foot) to b (its end), rounded only at the end. */
export function bar(across, thick, a, b, round, lying) {
  const r = Math.min(round, thick / 2, Math.abs(b - a));
  const way = Math.sign(b - a) || 1;
  const [x1, x2] = [px(across), px(across + thick)];
  if (lying) return `M${a},${x1}H${px(b - way * r)}Q${b},${x1} ${b},${px(x1 + r)}V${px(x2 - r)}Q${b},${x2} ${px(b - way * r)},${x2}H${a}Z`;
  return `M${x1},${a}V${px(b - way * r)}Q${x1},${b} ${px(x1 + r)},${b}H${px(x2 - r)}Q${x2},${b} ${x2},${px(b - way * r)}V${a}Z`;
}

/** A slice from angle a to b (0 is at the top, clockwise, in turns), between two radii. */
export function slice(cx, cy, inner, outer, a, b) {
  const at = (turn, r) => `${px(cx + r * Math.sin(turn * 2 * Math.PI))},${px(cy - r * Math.cos(turn * 2 * Math.PI))}`;
  if (b - a >= 0.9999) {
    const ring = (r, way) => `M${at(0, r)}A${r},${r} 0 1 ${way} ${at(0.5, r)}A${r},${r} 0 1 ${way} ${at(1, r)}`;
    return ring(outer, 1) + (inner > 0 ? ring(inner, 0) : '');
  }
  const large = b - a > 0.5 ? 1 : 0;
  return `M${at(a, outer)}A${px(outer)},${px(outer)} 0 ${large} 1 ${at(b, outer)}` + (inner > 0 ? `L${at(b, inner)}A${px(inner)},${px(inner)} 0 ${large} 0 ${at(a, inner)}Z` : `L${px(cx)},${px(cy)}Z`);
}

const SHAPES = ['circle', 'square', 'triangle', 'diamond', 'cross', 'star', 'plus', 'line'];
/** A mark for a point; a number picks one, so series differ by shape as well as by colour. */
export function symbol(kind, x, y, r) {
  const name = typeof kind === 'number' ? SHAPES[kind % SHAPES.length] : kind;
  const p = (list) => svg('path', { d: `M${list.map(([a, b]) => `${px(x + a * r)},${px(y + b * r)}`).join('L')}Z`, class: 'dot' });
  if (name === 'square') return p([[-0.9, -0.9], [0.9, -0.9], [0.9, 0.9], [-0.9, 0.9]]);
  if (name === 'triangle') return p([[0, -1.2], [1.1, 0.8], [-1.1, 0.8]]);
  if (name === 'diamond') return p([[0, -1.3], [1.3, 0], [0, 1.3], [-1.3, 0]]);
  if (name === 'star') return p(Array.from({ length: 10 }, (_, i) => [Math.sin((i * Math.PI) / 5) * (i % 2 ? 0.55 : 1.35), -Math.cos((i * Math.PI) / 5) * (i % 2 ? 0.55 : 1.35)]));
  const strokes = { cross: 'M-1,-1L1,1M1,-1L-1,1', plus: 'M0,-1.2L0,1.2M-1.2,0L1.2,0', line: 'M-1.2,0L1.2,0' }[name];
  if (strokes) return svg('path', { d: strokes.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, a, b) => `${px(x + a * r)},${px(y + b * r)}`), class: 'dot open' });
  return svg('circle', { cx: x, cy: y, r, class: 'dot' });
}
