/**
 * What the picture editor does to a picture, with no page around it. A "state" is plain data, so undo is a list of states:
 *
 *   const state = fresh();  state.turn = 1;  state.light = 20;
 *   const canvas = render(source, state, { side: 1600 }).canvas;
 *
 * Marks (pen, arrow, box, text, blur, pixel) are kept in the pixels of the source, so they stay on their spot when the
 * picture is turned, flipped or cut. Colour work is plain arithmetic on the pixels: the same in every browser.
 */
import { blank } from './photo.js';

export const fresh = () => ({ turn: 0, flipX: false, flipY: false, angle: 0, crop: { x: 0, y: 0, w: 1, h: 1 }, shape: 'free', tall: false, look: 'plain', light: 0, contrast: 0, colour: 0, warmth: 0, marks: [] });

/** The kit's own looks. Numbers as on the sliders, and: lift (pale blacks), mono, sepia, gain (red, green, blue). */
export const LOOKS = {
  plain: {},
  quay: { colour: 12, contrast: 10, warmth: -22 },
  early: { light: 14, warmth: 26, contrast: -8, lift: 14 },
  salt: { light: 14, colour: -38, lift: 28, contrast: -12 },
  dusk: { light: -22, contrast: 14, gain: [1.04, 0.95, 1.08] },
  market: { colour: 38, contrast: 14, warmth: 8 },
  ledger: { sepia: 0.85, lift: 16, contrast: -6 },
  charcoal: { mono: true, contrast: 12, lift: 6 },
  tar: { mono: true, contrast: 52, light: -8 }
};

export const frameSize = (source, state) => (state.turn % 2 ? [source.height, source.width] : [source.width, source.height]);

/** From source pixels to the turned, straightened and flipped frame. Straightening enlarges just enough to leave no corners empty. */
export function frameMatrix(source, state) {
  const [width, height] = frameSize(source, state);
  const angle = (Math.abs(state.angle) * Math.PI) / 180;
  const cover = Math.cos(angle) + Math.sin(angle) * Math.max(width / height, height / width);
  return new DOMMatrix().translate(width / 2, height / 2).rotate(state.angle).scale(cover).scale(state.flipX ? -1 : 1, state.flipY ? -1 : 1).rotate(state.turn * 90).translate(-source.width / 2, -source.height / 2);
}

/** Changes the colours of a canvas in place. */
export function tune(canvas, state) {
  const look = LOOKS[state.look] || LOOKS.plain;
  const light = state.light + (look.light || 0);
  const contrast = Math.max(-100, Math.min(140, state.contrast + (look.contrast || 0)));
  const warmth = state.warmth + (look.warmth || 0);
  const sepia = look.sepia || 0;
  const saturation = look.mono ? 0 : (1 + state.colour / 100) * (1 + (look.colour || 0) / 100) * (1 - sepia);
  const lift = (look.lift || 0) / 255;
  const gamma = 2 ** (-light / 100);
  const steep = 1 + (contrast / 100) * (contrast > 0 ? 1 : 0.7);
  const gain = [1 + warmth * 0.0022, 1 + warmth * 0.0003, 1 - warmth * 0.0022].map((one, i) => one * (look.gain?.[i] ?? 1) * (1 + sepia * [0.08, -0.03, -0.24][i]));
  if (!light && !contrast && !warmth && !lift && !sepia && !look.gain && saturation === 1) return canvas;
  const tables = gain.map((factor) => {
    const table = new Uint8ClampedArray(256);
    for (let v = 0; v < 256; v++) {
      let out = Math.min(1, (v / 255) * factor) ** gamma;
      out = (out - 0.5) * steep + 0.5;
      table[v] = (lift + Math.max(0, Math.min(1, out)) * (1 - lift)) * 255;
    }
    return table;
  });
  const context = canvas.getContext('2d');
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = image;
  const [red, green, blue] = tables;
  const mixed = new Uint8ClampedArray(3);
  for (let i = 0; i < data.length; i += 4) {
    if (saturation === 1) {
      data[i] = red[data[i]];
      data[i + 1] = green[data[i + 1]];
      data[i + 2] = blue[data[i + 2]];
    } else {
      const grey = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
      mixed[0] = grey + (data[i] - grey) * saturation;
      mixed[1] = grey + (data[i + 1] - grey) * saturation;
      mixed[2] = grey + (data[i + 2] - grey) * saturation;
      data[i] = red[mixed[0]];
      data[i + 1] = green[mixed[1]];
      data[i + 2] = blue[mixed[2]];
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

/** Shrinks by halves, so every pixel counts: a hidden face must not be a sample of itself. */
function shrink(from, width, height) {
  let canvas = from;
  while (canvas.width > width * 2 || canvas.height > height * 2) canvas = stretch(canvas, Math.max(width, canvas.width / 2), Math.max(height, canvas.height / 2));
  return stretch(canvas, width, height);
}
function stretch(from, width, height, smooth = true) {
  const canvas = blank(width, height);
  const context = canvas.getContext('2d');
  context.imageSmoothingEnabled = smooth;
  context.imageSmoothingQuality = 'high';
  context.drawImage(from, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function trace(context, points, close) {
  context.beginPath();
  points.forEach(({ x, y }, i) => (i ? context.lineTo(x, y) : context.moveTo(x, y)));
  if (close) context.closePath();
}

/** Makes an area of the canvas unreadable: blocks, or a heavy blur. */
function hide(canvas, points, kind) {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const left = Math.max(0, Math.floor(Math.min(...xs)));
  const top = Math.max(0, Math.floor(Math.min(...ys)));
  const width = Math.min(canvas.width, Math.ceil(Math.max(...xs))) - left;
  const height = Math.min(canvas.height, Math.ceil(Math.max(...ys))) - top;
  if (width < 2 || height < 2) return;
  // At most some seven cells across the shorter side, however large the area is.
  const cell = Math.max(3, Math.min(width, height) / 7, Math.max(canvas.width, canvas.height) / 90);
  const part = blank(width, height);
  part.getContext('2d').drawImage(canvas, left, top, width, height, 0, 0, width, height);
  const tiny = shrink(part, Math.max(1, Math.ceil(width / cell)), Math.max(1, Math.ceil(height / cell)));
  let cover = tiny;
  if (kind === 'blur') while (cover.width * 2 < width) cover = stretch(cover, cover.width * 2, cover.height * 2);
  cover = stretch(cover, width, height, kind === 'blur');
  const context = canvas.getContext('2d');
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  trace(context, points, true);
  context.clip();
  context.drawImage(cover, left, top);
  context.restore();
}

const bright = (ink) => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(ink.slice(at, at + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 150;
};

function drawMark(context, mark, points, scale) {
  const width = Math.max(1, (mark.width || 1) * scale);
  context.save();
  context.lineCap = context.lineJoin = 'round';
  context.strokeStyle = context.fillStyle = mark.ink;
  context.lineWidth = width;
  if (mark.kind === 'text') {
    const size = Math.max(6, mark.size * scale);
    context.font = `700 ${size}px system-ui, "Segoe UI", sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.lineWidth = size / 6;
    context.strokeStyle = bright(mark.ink) ? '#1b1b1b' : '#ffffff';
    context.strokeText(mark.text, points[0].x, points[0].y);
    context.fillText(mark.text, points[0].x, points[0].y);
  } else if (mark.kind === 'arrow') {
    const [a, b] = points;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const head = Math.min(width * 4.5, Math.hypot(b.x - a.x, b.y - a.y));
    const back = (turn, far = head) => ({ x: b.x - far * Math.cos(angle + turn), y: b.y - far * Math.sin(angle + turn) });
    trace(context, [a, back(0, head * 0.8)]);
    context.stroke();
    trace(context, [b, back(0.45), back(-0.45)], true);
    context.fill();
  } else {
    if (points.length === 1) points = [points[0], { x: points[0].x + 0.1, y: points[0].y }];
    trace(context, points, mark.kind === 'box');
    context.stroke();
  }
  context.restore();
}

/**
 * The finished picture. side: the longest side wanted (never larger than the source allows). whole: ignore the cut, for the
 * cutting view. colours and marks: leave them out to compare with what was there before. Returns { canvas, matrix } where
 * matrix goes from source pixels to canvas pixels.
 */
export function render(source, state, { side = Infinity, whole = false, colours = true, marks = true, small = source } = {}) {
  const [width, height] = frameSize(source, state);
  const crop = whole ? { x: 0, y: 0, w: 1, h: 1 } : state.crop;
  const [cw, ch] = [crop.w * width, crop.h * height];
  const scale = Math.min(1, side / Math.max(cw, ch));
  const canvas = blank(cw * scale, ch * scale);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.imageSmoothingQuality = 'high';
  const matrix = new DOMMatrix().scale(canvas.width / cw, canvas.height / ch).translate(-crop.x * width, -crop.y * height).multiply(frameMatrix(source, state));
  // `small` is a lighter copy of the same picture, for drawing on the screen.
  context.setTransform(matrix.scale(source.width / small.width, source.height / small.height));
  context.drawImage(small, 0, 0);
  context.setTransform(1, 0, 0, 1, 0, 0);
  if (colours) tune(canvas, state);
  if (marks) overlay(canvas, state.marks, matrix);
  if (!whole && state.shape === 'circle') round(canvas);
  return { canvas, matrix };
}

/** Draws the marks on a canvas; hidden areas first, so a line can point at one. */
export function overlay(canvas, marks, matrix) {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const scale = Math.hypot(matrix.a, matrix.b);
  const hidden = (mark) => mark.kind === 'blur' || mark.kind === 'pixel';
  for (const mark of [...marks.filter(hidden), ...marks.filter((one) => !hidden(one))]) {
    const points = mark.points.map(([x, y]) => matrix.transformPoint({ x, y }));
    if (hidden(mark)) hide(canvas, points, mark.kind);
    else drawMark(context, mark, points, scale);
  }
}

export function round(canvas) {
  const context = canvas.getContext('2d');
  context.save();
  context.globalCompositeOperation = 'destination-in';
  context.beginPath();
  context.ellipse(canvas.width / 2, canvas.height / 2, canvas.width / 2, canvas.height / 2, 0, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

// ── Cutting: all numbers are parts of the frame, 0 to 1 ──

const LEAST = 0.05;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/** The largest cut of this shape, in the middle. ratio is width / height in parts of the frame; 0 is free. */
export function largest(ratio) {
  if (!ratio) return { x: 0, y: 0, w: 1, h: 1 };
  const w = Math.min(1, ratio);
  const h = w / ratio;
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
}

/** The cut moved as a whole. */
export const moved = (crop, dx, dy) => ({ ...crop, x: clamp(crop.x + dx, 0, 1 - crop.w), y: clamp(crop.y + dy, 0, 1 - crop.h) });

/** The cut pulled by a handle: at is some of "n", "s", "w", "e". With a ratio the shape is kept. */
export function pulled(crop, at, dx, dy, ratio) {
  let [left, top, right, bottom] = [crop.x, crop.y, crop.x + crop.w, crop.y + crop.h];
  if (at.includes('w')) left = clamp(left + dx, 0, right - LEAST);
  if (at.includes('e')) right = clamp(right + dx, left + LEAST, 1);
  if (at.includes('n')) top = clamp(top + dy, 0, bottom - LEAST);
  if (at.includes('s')) bottom = clamp(bottom + dy, top + LEAST, 1);
  if (ratio) {
    const horizontal = at.includes('w') || at.includes('e');
    const vertical = at.includes('n') || at.includes('s');
    let w = right - left;
    let h = bottom - top;
    if (horizontal && vertical) {
      if (Math.abs(w - crop.w) >= Math.abs(h - crop.h) * ratio) h = w / ratio;
      else w = h * ratio;
    } else if (horizontal) h = w / ratio;
    else w = h * ratio;
    // What stays where it is: the far side, or the middle of the other direction.
    const fixedX = at.includes('w') ? right : at.includes('e') ? left : (left + right) / 2;
    const fixedY = at.includes('n') ? bottom : at.includes('s') ? top : (top + bottom) / 2;
    const roomX = at.includes('w') ? fixedX : at.includes('e') ? 1 - fixedX : 2 * Math.min(fixedX, 1 - fixedX);
    const roomY = at.includes('n') ? fixedY : at.includes('s') ? 1 - fixedY : 2 * Math.min(fixedY, 1 - fixedY);
    const fit = Math.min(1, roomX / w, roomY / h);
    w *= fit;
    h *= fit;
    left = at.includes('w') ? fixedX - w : at.includes('e') ? fixedX : fixedX - w / 2;
    top = at.includes('n') ? fixedY - h : at.includes('s') ? fixedY : fixedY - h / 2;
    return { x: left, y: top, w, h };
  }
  return { x: left, y: top, w: right - left, h: bottom - top };
}

// ── Turning and mirroring: the cut goes with the picture, and the straightening keeps its direction on screen ──

export function turned(state, by) {
  const { x, y, w, h } = state.crop;
  const crop = by > 0 ? { x: 1 - y - h, y: x, w: h, h: w } : { x: y, y: 1 - x - w, w: h, h: w };
  return { ...state, turn: (state.turn + by + 4) % 4, flipX: state.flipY, flipY: state.flipX, crop, tall: state.shape === 'free' || state.shape === '1:1' || state.shape === 'circle' ? state.tall : !state.tall };
}

export function mirrored(state, upright) {
  const { crop } = state;
  return upright
    ? { ...state, flipY: !state.flipY, angle: -state.angle, crop: { ...crop, y: 1 - crop.y - crop.h } }
    : { ...state, flipX: !state.flipX, angle: -state.angle, crop: { ...crop, x: 1 - crop.x - crop.w } };
}
