// The kit's icons, and putting them inside a stylesheet.
import { readFileSync, readdirSync } from 'node:fs';

const folder = new URL('../src/icons/', import.meta.url);
export const iconNames = () => readdirSync(folder).filter((file) => file.endsWith('.svg')).map((file) => file.slice(0, -4)).sort();

const dataUrl = (name) => 'data:image/svg+xml,' + readFileSync(new URL(name + '.svg', folder), 'utf8').trim().replaceAll('"', "'").replaceAll('#', '%23').replaceAll('<', '%3C').replaceAll('>', '%3E');

/** Each icon once, as a custom property; every place that shows it refers to that. */
export function embedIcons(css) {
  const used = new Set();
  const body = css.replace(/^\uFEFF/, '').replace(/^@charset [^;]*;\s*/, '').replace(/url\("?icons\/([a-z]+)\.svg"?\)/g, (_, name) => {
    used.add(name);
    return `var(--wui-i-${name})`;
  });
  const order = body.indexOf('@layer');
  const end = body.indexOf(';', order) + 1; // after the line, which gives the layers their order
  return `${body.slice(0, end)}@layer wui.tokens{:root{${[...used].map((name) => `--wui-i-${name}:url("${dataUrl(name)}")`).join(';')}}}${body.slice(end)}`;
}
