/**
 * Where the nodes of a network map stand. Pure arithmetic, no DOM: place(roots, { way, em, width, stack }) sets on every node
 * x, y and w, and in `line` the numbers of the link to its parent (see path()), `hooked` when it shares a trunk with others; it returns the size of the whole.
 * A node is { w, h, r, kids: [nodes that show], hub: has others behind it }; r is the radius of its round mark in a ring.
 *   down  root at the top; many devices in one place hang in a column under their switch
 *   side  root at the start, a column for each step
 *   ring  the first node that branches in the middle, the others on rings around it
 *   list  one row for each, indented: fits every phone
 */
const { max, min, PI, cos, sin } = Math;

/** One shape for every link, so any layout can glide into any other: a curve, a straight piece and a last bend. */
export const path = (l) => {
  const n = l.map((v) => Math.round(v * 10) / 10);
  return `M${n[0]},${n[1]}C${n[2]},${n[3]} ${n[4]},${n[5]} ${n[6]},${n[7]}L${n[8]},${n[9]}Q${n[10]},${n[11]} ${n[12]},${n[13]}`;
};
/** The two halves of a hook: what brothers and sisters share, and the last bend to one of them. */
export const trunkOf = (l) => {
  const n = l.map((v) => Math.round(v * 10) / 10);
  return `M${n[0]},${n[1]}C${n[2]},${n[3]} ${n[4]},${n[5]} ${n[6]},${n[7]}L${n[8]},${n[9]}`;
};
export const armOf = (l) => {
  const n = l.map((v) => Math.round(v * 10) / 10);
  return `M${n[8]},${n[9]}Q${n[10]},${n[11]} ${n[12]},${n[13]}`;
};
const curve = (ax, ay, cx, cy, dx, dy, bx, by) => [ax, ay, cx, cy, dx, dy, bx, by, bx, by, bx, by, bx, by];
/** From above into a column: down along the spine, then a bend to the side of the card. */
function hook(ax, ay, spine, top, bx, by, bend) {
  const turn = max(top, by - bend);
  const middle = (ay + top) / 2;
  return [ax, ay, ax, middle, spine, middle, spine, top, spine, turn, spine, by, bx, by];
}

function down(roots, { em, stack }) {
  const [gap, rowGap, spine, arm, step] = [1.75 * em, 2.75 * em, 1.5 * em, 1.25 * em, 0.55 * em];
  const rows = [];
  const measure = (node, depth) => {
    rows[depth] = max(rows[depth] || 0, node.h);
    const leaves = node.kids.filter((kid) => !kid.hub);
    const column = leaves.length >= stack ? { leaves, w: max(...leaves.map((leaf) => leaf.w)) } : null;
    column?.leaves.forEach((leaf) => { leaf.w = column.w; });
    node.units = [];
    for (const kid of node.kids) {
      if (column && !kid.hub) {
        if (!node.units.includes(column)) node.units.push(column);
      } else {
        measure(kid, depth + 1);
        node.units.push(kid);
      }
    }
    if (column) column.span = spine + arm + column.w;
    node.inner = node.units.reduce((sum, unit) => sum + unit.span, 0) + gap * max(0, node.units.length - 1);
    node.span = max(node.w, node.inner);
  };
  roots.forEach((root) => measure(root, 0));
  const tops = rows.reduce((list, height) => [...list, list.at(-1) + height + rowGap], [0]);
  const place = (node, from, depth) => {
    node.y = tops[depth];
    const alone = node.units.length === 1 && node.units[0].leaves;
    let at = from + (alone ? 0 : (node.span - node.inner) / 2);
    const middles = [];
    for (const unit of node.units) {
      if (!unit.leaves) middles.push(place(unit, at, depth + 1));
      else middles.push(at + spine);
      unit.at = at;
      at += unit.span + gap;
    }
    const middle = !middles.length || alone ? from + node.w / 2 : (middles[0] + middles.at(-1)) / 2;
    node.x = min(max(middle - node.w / 2, from), from + node.span - node.w);
    const foot = node.y + node.h;
    for (const unit of node.units) {
      const start = alone ? node.x + spine : node.x + node.w / 2;
      if (unit.leaves) {
        let y = tops[depth + 1] - (alone ? rowGap * 0.15 : 0);
        for (const leaf of unit.leaves) {
          Object.assign(leaf, { hooked: true, x: unit.at + spine + arm, y, line: hook(start, foot, unit.at + spine, tops[depth + 1] - rowGap * 0.3, unit.at + spine + arm, y + leaf.h / 2, 0.8 * em) });
          y += leaf.h + step;
        }
      } else {
        const [x, half] = [unit.x + unit.w / 2, (foot + unit.y) / 2];
        unit.line = curve(start, foot, start, half, x, half, x, unit.y);
      }
    }
    return node.x + node.w / 2;
  };
  let from = 0;
  for (const root of roots) {
    place(root, from, 0);
    from += root.span + gap;
  }
}

function side(roots, { em }) {
  const [gap, step] = [3.5 * em, 0.55 * em];
  const columns = [];
  const measure = (node, depth) => {
    columns[depth] = max(columns[depth] || 0, node.w);
    node.kids.forEach((kid) => measure(kid, depth + 1));
  };
  roots.forEach((root) => measure(root, 0));
  const lefts = columns.reduce((list, width) => [...list, list.at(-1) + width + gap], [0]);
  let y = 0;
  let last = null;
  const place = (node, depth, parent) => {
    node.w = columns[depth];
    node.x = lefts[depth];
    if (node.kids.length) {
      node.kids.forEach((kid) => place(kid, depth + 1, node));
      const [first, end] = [node.kids[0], node.kids.at(-1)];
      node.y = (first.y + first.h / 2 + end.y + end.h / 2) / 2 - node.h / 2;
    } else {
      if (last && last !== parent) y += step * 1.6; // a little air between families
      node.y = y;
      y += node.h + step;
      last = parent;
    }
    for (const kid of node.kids) {
      const [ax, ay, bx, by] = [node.x + node.w, node.y + node.h / 2, kid.x, kid.y + kid.h / 2];
      kid.line = curve(ax, ay, (ax + bx) / 2, ay, (ax + bx) / 2, by, bx, by);
    }
  };
  roots.forEach((root) => place(root, 0, null));
}

function ring(roots, { em }) {
  // A chain at the start (internet, router) would leave the middle to a node with one neighbour: the first that branches takes it.
  let centre = roots.length === 1 ? roots[0] : { kids: roots, w: 0, h: 0, r: 0, none: true };
  const before = [];
  while (centre.kids.length === 1 && centre.kids[0].kids.length) {
    before.unshift(centre);
    [centre] = centre.kids;
  }
  const all = [];
  const weigh = (node) => (node.weight = max(node.hub ? 1.35 : 1, node.kids.reduce((sum, kid) => sum + weigh(kid), 0)));
  weigh(centre);
  Object.assign(centre, { angle: 0, step: 0 });
  all.push(centre);
  const total = centre.kids.reduce((sum, kid) => sum + kid.weight, 0) || 1;
  const upstream = before.length ? max(1, total * 0.09) : 0;
  const share = (2 * PI) / (total + upstream);
  before.forEach((node, i) => all.push(Object.assign(node, { angle: -PI / 2, step: i + 1 })));
  const spread = (node, from, step) => {
    for (const kid of node.kids) {
      if (before.includes(kid)) continue;
      Object.assign(kid, { angle: from + (kid.weight * share) / 2, step });
      all.push(kid);
      spread(kid, from, step + 1);
      from += kid.weight * share;
    }
  };
  // Without anything upstream the first one stands at the top.
  spread(centre, before.length ? -PI / 2 + (upstream * share) / 2 : -PI / 2 - ((centre.kids[0]?.weight || 0) * share) / 2, 1);
  const wide = 1.35; // names are wider than high, so the rings are too
  const at = (angle, radius) => [wide * radius * cos(angle), radius * sin(angle)];
  const radii = [0];
  for (let i = 1; i <= max(...all.map((node) => node.step)); i++) radii.push(radii[i - 1] + 6.25 * em);
  const put = (node) => {
    const [x, y] = at(node.angle, radii[node.step]);
    node.x = x - node.w / 2;
    node.y = y - node.r;
  };
  for (let round = 0; round < 400; round++) {
    all.forEach(put);
    const order = [...all].sort((a, b) => a.x - b.x);
    let hit = 0;
    for (let i = 0; i < order.length && !hit; i++) {
      for (let k = i + 1; k < order.length && order[k].x < order[i].x + order[i].w + 0.35 * em; k++) {
        const [a, b] = [order[i], order[k]];
        if (a.y < b.y + b.h + 0.5 * em && b.y < a.y + a.h + 0.5 * em) {
          hit = max(a.step, b.step);
          break;
        }
      }
    }
    if (!hit) break;
    for (let i = hit; i < radii.length; i++) radii[i] += max(0.5 * em, radii[i] * 0.04);
  }
  const link = (a, b) => {
    const half = (radii[a.step] + radii[b.step]) / 2;
    return curve(...at(a.angle, radii[a.step]), ...at(a.step ? a.angle : b.angle, half), ...at(b.step ? b.angle : a.angle, half), ...at(b.angle, radii[b.step]));
  };
  const lines = (node) => node.kids.forEach((kid) => {
    kid.line = node.none ? null : link(node, kid);
    lines(kid);
  });
  lines(before.at(-1) || centre);
  return radii.slice(1).map((radius) => [wide * radius, radius]);
}

function list(roots, { em, width }) {
  const [spine, arm, step] = [1.3 * em, 0.55 * em, 0.45 * em];
  let y = 0;
  const place = (node, depth) => {
    Object.assign(node, { x: depth * (spine + arm), y });
    node.w = max(6 * em, width - node.x);
    y += node.h + step;
    for (const kid of node.kids) {
      // A chain (internet, router) goes straight down: an indent for nothing costs a phone its names.
      const chain = node.kids.length === 1 && kid.hub;
      place(kid, chain ? depth : depth + 1);
      const [x, foot] = [node.x + spine, node.y + node.h];
      kid.hooked = !chain;
      kid.line = chain ? curve(x, foot, x, foot, x, kid.y, x, kid.y) : hook(x, foot, x, foot, kid.x, kid.y + kid.h / 2, 0.7 * em);
    }
  };
  roots.forEach((root) => place(root, 0));
}

export function place(roots, options) {
  const all = [];
  const walk = (node) => {
    all.push(node);
    node.line = null;
    node.hooked = false;
    node.kids.forEach(walk);
  };
  roots.forEach(walk);
  if (!all.length) return { width: 0, height: 0, rings: [] };
  const rings = { down, side, ring, list }[options.way](roots, options) || [];
  const [left, top] = [min(...all.map((n) => n.x)), min(...all.map((n) => n.y))];
  const width = max(...all.map((n) => n.x + n.w)) - left;
  const height = max(...all.map((n) => n.y + n.h)) - top;
  // Everything from 0,0, and from right to left as in a mirror.
  const flip = (x) => (options.rtl ? width - (x - left) : x - left);
  for (const node of all) {
    node.x = options.rtl ? flip(node.x) - node.w : flip(node.x);
    node.y -= top;
    node.line &&= node.line.map((v, i) => (i % 2 ? v - top : flip(v)));
  }
  return { width, height, rings: rings.map(([rx, ry]) => ({ rx, ry, cx: flip(0), cy: -top })) };
}
