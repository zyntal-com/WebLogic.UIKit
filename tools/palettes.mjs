// node tools/palettes.mjs : finds 8 chart colours per theme for light and dark, and writes src/scss/core/_charts.scss.
// Hard rules: neighbours stay apart for normal, red-blind and green-blind sight; the first three all stay apart from each
// other; every colour has 3:1 against the theme's own surface. What is left is taste: start at the theme's accent, keep its
// strength of colour, and leave the hues of warnings for last.
import { readFileSync, writeFileSync } from 'node:fs';

const themes = JSON.parse('[' + /^\$themes: \(([\s\S]*?)\)/m.exec(readFileSync(new URL('../src/scss/_settings.scss', import.meta.url), 'utf8'))[1] + ']');
const read = (name) => readFileSync(new URL(`../src/scss/${name}`, import.meta.url), 'utf8');
const pair = (text, key) => new RegExp(`^\\s*${key}: \\((#\\w{6}), (#\\w{6})\\)`, 'm').exec(text)?.slice(1);
const base = read('core/_theme.scss');

const linear = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
const hexOf = (rgb) => '#' + rgb.map((v) => Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255).toString(16).padStart(2, '0')).join('');
const light = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const lab = ([r, g, b]) => {
  const [l, m, s] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(Math.cbrt);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const fromLch = (L, C, H) => {
  const [a, b] = [C * Math.cos((H * Math.PI) / 180), C * Math.sin((H * Math.PI) / 180)];
  const [l, m, s] = [L + 0.3963377774 * a + 0.2158037573 * b, L - 0.1055613458 * a - 0.0638541728 * b, L - 0.0894841775 * a - 1.291485548 * b].map((v) => v ** 3);
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
};
/** Machado, Oliveira and Fernandes 2009, complete red and green blindness, on linear light. */
const BLIND = [[[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]], [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]]];
const seen = (rgb, m) => m.map((row) => Math.min(1, Math.max(0, row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2])));
const far = (a, b) => 100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

let seed = 7;
const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const inGamut = (rgb) => rgb.every((v) => v >= 0 && v <= 1);

/** A colour at this hue with the wanted strength, as strong as the screen allows. */
function colour(L, C, H) {
  for (let c = C; c >= 0.102; c -= 0.004) {
    const rgb = fromLch(L, c, H);
    if (inGamut(rgb)) {
      const hex = hexOf(rgb);
      const real = linear(hex);
      return { hex, L, C: c, H, rgb: real, views: [lab(real), ...BLIND.map((m) => lab(seen(real, m)))] };
    }
  }
  return null;
}

/** How good a row of 8 is; below 0 it breaks a rule. */
function score(row, surface, start) {
  let worst = Infinity;
  const rule = (value, least) => { worst = Math.min(worst, (value - least) / least); };
  row.forEach((one, i) => {
    rule(contrast(one.rgb, surface), 3.05);
    for (let j = 0; j < i; j++) {
      const near = i - j === 1 || i < 3;
      if (near) {
        rule(far(one.views[0], row[j].views[0]), 17);
        rule(Math.min(far(one.views[1], row[j].views[1]), far(one.views[2], row[j].views[2])), 9);
      } else rule(far(one.views[0], row[j].views[0]), 8.5); // further apart they may be alike, never the same
    }
  });
  const turn = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  const alarm = row.slice(0, 4).reduce((sum, one) => sum + Math.max(0, 22 - turn(one.H, 25)) / 22, 0); // red late
  if (start === null) return worst;
  return worst < 0 ? worst * 10 : Math.min(worst, 0.35) - turn(row[0].H, start) / 90 - alarm * 0.3;
}

function search(accent, surface, dark, hues) {
  const [, a, b] = lab(linear(accent));
  // The night set has the same hues as the day set: a series keeps its colour when somebody turns the light off.
  const start = hues ? hues[0] : ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  const strong = Math.min(0.19, Math.max(0.115, Math.hypot(a, b) * 1.05));
  const [low, high] = dark ? [0.52, 0.697] : [0.44, 0.665];
  const make = (H, L) => { for (let i = 0; i < 40; i++) { const one = colour(L ?? low + random() * (high - low), strong, H); if (one) return one; } return null; };
  let best = null;
  for (let round = 0; round < 8; round++) {
    let row = hues ? hues.map((H) => make(H)) : Array.from({ length: 8 }, (_, i) => make(start + i * 137.5 + (random() - 0.5) * 20));
    if (row.some((one) => !one)) continue;
    let now = score(row, surface, start);
    for (let step = 0, heat = 0.5; step < 9000; step++, heat *= 0.9993) {
      const next = [...row];
      const i = Math.floor(random() * 8);
      if (!hues && random() < 0.25) {
        const j = 1 + Math.floor(random() * 7);
        if (i === 0) continue;
        [next[i], next[j]] = [next[j], next[i]];
      } else {
        const swing = hues ? 26 : 34;
        const H = i === 0 && !hues ? start + (random() - 0.5) * 16 : (hues ? hues[i] : next[i].H) + (random() - 0.5) * swing;
        const one = make((H + 360) % 360, Math.min(high, Math.max(low, next[i].L + (random() - 0.5) * 0.12)));
        if (!one) continue;
        next[i] = one;
      }
      const value = score(next, surface, start);
      if (value > now || random() < Math.exp((value - now) / Math.max(heat * 0.2, 1e-4))) [row, now] = [next, value];
      if (!best || now > best.value) best = { row, value: now };
    }
    if (best?.value > 0.05) break;
  }
  return best;
}

// Themes that have their colours keep them; --all looks for new ones for every theme.
const kept = process.argv.includes('--all') ? {} : Object.fromEntries([...read('core/_charts.scss').matchAll(/^  "(\w+)": (.*?),?$/gm)].map(([, name, row]) => [name, row]));
const lines = [];
const report = {};
for (const theme of themes) {
  if (kept[theme]) {
    lines.push(`  "${theme}": ${kept[theme]}`);
    continue;
  }
  const text = theme === 'plainsong' ? base : read(`themes/_${theme}.scss`);
  const [accent, surface] = ['accent', 'surface'].map((key) => pair(text, key) || pair(base, key));
  let day = null;
  let night = null;
  for (let attempt = 0; attempt < 30 && !(night?.value > 0.12); attempt++) {
    const one = search(accent[0], linear(surface[0]), false);
    if (score(one.row, linear(surface[0]), null) < 0) continue;
    const two = search(accent[1], linear(surface[1]), true, one.row.map((c) => c.H));
    if (score(two.row, linear(surface[1]), null) >= 0 && (!night || two.value > night.value)) [day, night] = [one, two];
  }
  if (!night) throw new Error(`${theme}: no colours keep the rules`);
  report[theme] = { light: day.row.map((one) => one.hex), dark: night.row.map((one) => one.hex), surface };
  lines.push(`  "${theme}": (${day.row.map((one, i) => `(${one.hex}, ${night.row[i].hex})`).join(', ')})`);
  console.log(theme.padEnd(11), day.value.toFixed(2), night.value.toFixed(2));
}
writeFileSync(new URL('../src/scss/core/_charts.scss', import.meta.url), `// Written by tools/palettes.mjs: eight colours for chart series per theme, each (light, dark). Do not edit by hand:\n// the order and the shades are what keeps neighbours apart for colour-blind readers.\n$palettes: (\n${lines.join(',\n')}\n);\n`);
if (process.argv[2] && process.argv[2] !== '--all') writeFileSync(process.argv[2], JSON.stringify(report));
