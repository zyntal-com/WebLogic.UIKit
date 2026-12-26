/**
 * QR codes (ISO/IEC 18004), byte mode with UTF-8, versions 1 to 40, levels L M Q H.
 *
 *   const { size, dark, version, mask } = qrcode('https://example.com', 'M');   // dark(x, y) without the quiet zone
 *
 * Returns null when the text does not fit. No ECI is written: readers take the bytes as UTF-8.
 */

// Per version 1 … 40: correction codewords in each block, and the number of blocks (tables 7 to 11 of the standard).
const CORRECTION = {
  L: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  M: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  Q: [13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  H: [17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]
};
const BLOCKS = {
  L: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  Q: [1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  H: [1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]
};
const LEVEL_BITS = { L: 1, M: 0, Q: 3, H: 2 };
const MASKS = [
  (x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => ((x * y) % 2) + ((x * y) % 3),
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2
];

/** Multiplication in GF(256) with the polynomial x^8 + x^4 + x^3 + x^2 + 1. */
function times(a, b) {
  let product = 0;
  for (let i = 7; i >= 0; i--) {
    product = (product << 1) ^ ((product >>> 7) * 0x11d);
    product ^= ((b >>> i) & 1) * a;
  }
  return product;
}

/** The Reed-Solomon remainder of data for `degree` correction codewords. */
function correction(data, degree) {
  const divisor = new Array(degree).fill(0); // highest power first, without the leading 1
  divisor[degree - 1] = 1;
  for (let i = 0, root = 1; i < degree; i++, root = times(root, 2)) {
    for (let j = 0; j < degree; j++) divisor[j] = times(divisor[j], root) ^ (divisor[j + 1] ?? 0);
  }
  const rest = new Array(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ rest.shift();
    rest.push(0);
    divisor.forEach((value, i) => (rest[i] ^= times(value, factor)));
  }
  return rest;
}

/** Codewords of a version: the modules that are left when the fixed patterns are taken away. */
function codewords(version) {
  let modules = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const marks = Math.floor(version / 7) + 2;
    modules -= (25 * marks - 10) * marks - 55;
    if (version >= 7) modules -= 36;
  }
  return Math.floor(modules / 8);
}
const room = (version, level) => codewords(version) - CORRECTION[level][version - 1] * BLOCKS[level][version - 1];

/** The data with its blocks' correction codewords, woven together. */
function message(bytes, version, level) {
  const bits = [];
  const put = (value, length) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  put(4, 4); // byte mode
  put(bytes.length, version < 10 ? 8 : 16);
  bytes.forEach((byte) => put(byte, 8));
  const space = room(version, level) * 8;
  put(0, Math.min(4, space - bits.length));
  put(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < space; pad ^= 0xec ^ 0x11) put(pad, 8);
  const data = Array.from({ length: space / 8 }, (_, i) => Number.parseInt(bits.slice(i * 8, i * 8 + 8).join(''), 2));

  const [count, degree, total] = [BLOCKS[level][version - 1], CORRECTION[level][version - 1], codewords(version)];
  const short = count - (total % count);
  const length = Math.floor(total / count) - degree;
  const blocks = [];
  for (let i = 0, at = 0; i < count; i++) {
    const block = data.slice(at, (at += length + (i < short ? 0 : 1)));
    blocks.push({ data: block, check: correction(block, degree) });
  }
  const out = [];
  for (let i = 0; i <= length; i++) for (const block of blocks) if (i < block.data.length) out.push(block.data[i]);
  for (let i = 0; i < degree; i++) for (const block of blocks) out.push(block.check[i]);
  return out;
}

/** The patterns every code of this version has; `fixed` marks where no data goes. */
function frame(version) {
  const size = version * 4 + 17;
  const grid = new Uint8Array(size * size);
  const fixed = new Uint8Array(size * size);
  const set = (x, y, dark) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    grid[y * size + x] = dark ? 1 : 0;
    fixed[y * size + x] = 1;
  };
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const ring = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, ring !== 2 && ring !== 4);
      }
    }
  }
  if (version > 1) {
    const count = Math.floor(version / 7) + 2;
    const step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
    const marks = [6];
    for (let at = size - 7; marks.length < count; at -= step) marks.splice(1, 0, at);
    const last = marks.length - 1;
    marks.forEach((cx, i) => marks.forEach((cy, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return; // the finders are there
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
  }
  if (version >= 7) {
    let rest = version;
    for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25);
    const bits = (version << 12) | rest;
    for (let i = 0; i < 18; i++) {
      const [a, b] = [size - 11 + (i % 3), Math.floor(i / 3)];
      set(a, b, (bits >>> i) & 1);
      set(b, a, (bits >>> i) & 1);
    }
  }
  format(set, size, 0); // keeps the place; written again with the mask
  return { size, grid, fixed, set };
}

/** The 15 bits that say level and mask, written twice. */
function format(set, size, data) {
  let rest = data;
  for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
  const bits = ((data << 10) | rest) ^ 0x5412;
  const bit = (i) => (bits >>> i) & 1;
  for (let i = 0; i <= 5; i++) set(8, i, bit(i));
  set(8, 7, bit(6));
  set(8, 8, bit(7));
  set(7, 8, bit(8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
  set(8, size - 8, 1);
}

/** How hard a picture is to read; the standard's four rules. Less is better. */
function penalty(grid, size) {
  let score = 0;
  let dark = 0;
  for (const across of [true, false]) {
    for (let a = 0; a < size; a++) {
      let run = 0;
      let color = -1;
      let window = 0; // the last 11 modules; the quiet zone counts as light
      for (let b = 0; b < size + 4; b++) {
        const value = b < size ? grid[across ? a * size + b : b * size + a] : 0;
        window = ((window << 1) | value) & 0x7ff;
        if (b >= 6 && (window === 0x05d || window === 0x5d0)) score += 40;
        if (b >= size) continue;
        if (value === color) {
          if (++run === 5) score += 3;
          else if (run > 5) score++;
        } else [color, run] = [value, 1];
      }
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const value = grid[y * size + x];
      dark += value;
      if (x < size - 1 && y < size - 1 && value === grid[y * size + x + 1] && value === grid[(y + 1) * size + x] && value === grid[(y + 1) * size + x + 1]) score += 3;
    }
  }
  return score + Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5) * 10;
}

export function qrcode(text, level = 'M') {
  if (!Object.hasOwn(CORRECTION, level)) level = 'M';
  const bytes = new TextEncoder().encode(text);
  let version = 1;
  while (version <= 40 && 4 + (version < 10 ? 8 : 16) + bytes.length * 8 > room(version, level) * 8) version++;
  if (version > 40) return null;

  const { size, grid, fixed, set } = frame(version);
  const data = message(bytes, version, level);
  // Two columns at a time from the right, up and down in turn; the timing column is stepped over.
  let bit = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let i = 0; i < size; i++) {
      const y = upward ? size - 1 - i : i;
      for (const x of [right, right - 1]) {
        if (fixed[y * size + x] || bit >= data.length * 8) continue;
        grid[y * size + x] = (data[bit >>> 3] >>> (7 - (bit & 7))) & 1;
        bit++;
      }
    }
  }
  const apply = (mask) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y * size + x] && MASKS[mask](x, y) === 0) grid[y * size + x] ^= 1;
    format(set, size, (LEVEL_BITS[level] << 3) | mask);
  };
  let best = 0;
  let least = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    apply(mask);
    const score = penalty(grid, size);
    if (score < least) [best, least] = [mask, score];
    apply(mask); // the same again takes it off
  }
  apply(best);
  return { size, version, level, mask: best, dark: (x, y) => grid[y * size + x] === 1 };
}
