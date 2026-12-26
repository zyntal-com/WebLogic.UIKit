/**
 * The light plate a code is drawn on, and the same drawing as a file.
 *
 *   const picture = { width, height, rects: [[x, y, w, h]], texts: [{ x, y, size, text, anchor, length }] };
 *   plate(picture, 'QR code: …')                        // an <svg>; its colours come from _codes.scss
 *   saveButtons(() => picture, 'ticket', signal)        // the "SVG" and "PNG" buttons
 */
import { h } from './dom.js';
import { t } from './text.js';
import { svg } from './wrap.js';

const path = (rects) => rects.map(([x, y, w, height]) => `M${x} ${y}h${w}v${height}h${-w}z`).join('');

export function plate(picture, label) {
  const { width, height, rects, texts = [] } = picture;
  return svg('svg', { viewBox: `0 0 ${width} ${height}`, class: 'wui-symbol-plate', role: 'img', 'aria-label': label },
    svg('rect', { class: 'wui-symbol-paper', width, height }),
    svg('path', { class: 'wui-symbol-ink', d: path(rects) }),
    ...texts.map(({ x, y, size, text, anchor = 'middle', length }) => svg('text', {
      class: 'wui-symbol-ink', x, y, 'font-size': size, 'text-anchor': anchor, 'font-family': 'monospace',
      ...(length ? { textLength: length, lengthAdjust: 'spacingAndGlyphs' } : {})
    }, text)));
}

// A file is printed and read by machines: there it is plain black on white, whatever the theme.
const [PAPER, INK] = ['#fff', '#000'];

function asSvg(picture) {
  const node = plate(picture, '');
  node.removeAttribute('role');
  node.removeAttribute('aria-label');
  node.setAttribute('width', picture.width * 8);
  node.setAttribute('height', picture.height * 8);
  node.setAttribute('shape-rendering', 'crispEdges');
  node.querySelector('rect').setAttribute('fill', PAPER);
  node.querySelectorAll('path, text').forEach((one) => one.setAttribute('fill', INK));
  return new Blob([new XMLSerializer().serializeToString(node)], { type: 'image/svg+xml' });
}

function asPng({ width, height, rects, texts = [] }) {
  const scale = 8;
  const canvas = h('canvas', { width: width * scale, height: height * scale });
  const context = canvas.getContext('2d');
  context.fillStyle = PAPER;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = INK;
  for (const [x, y, w, tall] of rects) context.fillRect(x * scale, y * scale, w * scale, tall * scale);
  for (const { x, y, size, text, anchor = 'middle', length } of texts) {
    context.font = `${size * scale}px monospace`;
    context.textAlign = anchor === 'middle' ? 'center' : anchor;
    context.fillText(text, x * scale, y * scale, length ? length * scale : undefined);
  }
  return new Promise((done) => canvas.toBlob(done, 'image/png'));
}

function save(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = h('a', { href: url, download: name, hidden: true });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function saveButtons(picture, name, signal) {
  const file = (name || 'code').replace(/[^\p{L}\p{N}._ -]+/gu, '-').slice(0, 80);
  const button = (kind, make) => {
    const made = h('button', { type: 'button', class: 'wui-button wui-line wui-neutral wui-small wui-icon-download', 'aria-label': `${t('codeSave')} ${kind}` }, kind);
    made.addEventListener('click', async () => picture() && save(await make(picture()), `${file}.${kind.toLowerCase()}`), { signal });
    return made;
  };
  return h('div', { class: 'wui-symbol-save' }, button('SVG', asSvg), button('PNG', asPng));
}
