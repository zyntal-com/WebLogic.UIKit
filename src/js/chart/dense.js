/**
 * Very many points, drawn as few. A picture 900 pixels wide cannot show 100,000 points, so a line keeps the first, the
 * last, the lowest and the highest of every column of screen pixels, and a scatter one dot for every small square that
 * has any. It stays SVG: the theme's colours, sharp on any screen, and nothing to draw again when the look changes.
 * Only the picture is thinned; the box at the pointer, the keys and the table read the data itself.
 */

/** Columns of screen pixels in `width` CSS pixels; finer than two to one nobody sees. */
const columns = (width) => width * Math.min(2, globalThis.devicePixelRatio || 1);

/** More than two points to a column of pixels: they would only be drawn on top of each other. */
export const crowded = (count, width) => count > 2 * columns(width);

export const columnWidth = () => 1 / Math.min(2, globalThis.devicePixelRatio || 1);

/**
 * Of the places in `list` (in order along x), those to draw. at(i) is where i stands, in pixels; each of `heights` tells
 * how high i is there, or undefined where it has no value. The lowest and highest are kept for each of them.
 */
export function thin(list, at, heights) {
  const step = columnWidth();
  const keep = [];
  let from = 0;
  for (let k = 1, column = list.length && Math.floor(at(list[0]) / step); k <= list.length; k++) {
    const next = k < list.length ? Math.floor(at(list[k]) / step) : NaN;
    if (next === column) continue;
    const picked = [from, k - 1];
    for (const height of heights) {
      let [low, high, least, most] = [from, from, Infinity, -Infinity];
      for (let j = from; j < k; j++) {
        const value = height(list[j]);
        if (value === undefined) continue;
        if (value < least) [low, least] = [j, value];
        if (value > most) [high, most] = [j, value];
      }
      picked.push(low, high);
    }
    picked.sort((a, b) => a - b).forEach((j, n) => (n === 0 || j !== picked[n - 1]) && keep.push(list[j]));
    [from, column] = [k, next];
  }
  return keep;
}

/** The side of a square in which many dots are one, in CSS pixels; a dot is wider, so no hole shows between them. */
export const CELL = 3;
/** From here on, a scatter is drawn as dots in one path for each group instead of an element for each point. */
export const MANY_DOTS = 2000;

/** One path of dots: the first point of every square that has one, so that a point far from all others is always there. */
export function dotPath(xs, ys, list) {
  const taken = new Set();
  let d = '';
  for (const i of list) {
    const square = Math.floor(xs[i] / CELL) * 65536 + Math.floor(ys[i] / CELL);
    if (taken.has(square)) continue;
    taken.add(square);
    d += `M${xs[i].toFixed(1)},${ys[i].toFixed(1)}h0`;
  }
  return d;
}
