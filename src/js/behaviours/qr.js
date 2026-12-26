/**
 * data-wui="qr": a QR code of a link or a text, drawn here as SVG.
 *
 *   <a data-wui="qr" href="https://example.com/menu">Our menu</a>                the address of the link
 *   <p data-wui="qr" data-download="wifi" data-text="WIFI:T:WPA;S:Shop;P:secret;;">Guest network</p>
 *   <input data-wui="qr" value="https://example.com" aria-label="Address">       follows what is typed
 *
 * data-text, else a field's value, else a link's address (made complete), else the element's text. data-size is the width
 * in pixels (176), data-level L, M, Q or H (M), data-quiet the light edge in modules (4, which readers expect),
 * data-download="name" adds "SVG" and "PNG". Always dark on light, in every theme. Without the script the element stands.
 * Event: "wui:qr" { value, problem, version, level }.
 */
import { symbol } from '../shared/symbol.js';
import { qrcode } from '../shared/qrcode.js';
import { t } from '../shared/text.js';

const SCRIPT = /^\s*(javascript|data|vbscript|file|blob):/i;
const number = (given, otherwise, low, high) => (given === undefined || given === '' || !Number.isFinite(Number(given)) ? otherwise : Math.min(high, Math.max(low, Math.round(Number(given)))));

export function start(element) {
  return symbol(element, 'qr', (value) => {
    let text = value;
    const isLink = element.matches('a[href]') && element.dataset.text === undefined;
    // A code is scanned by someone who cannot see where it leads: nothing that runs or carries a file goes into one.
    if (SCRIPT.test(text)) return { problem: t('codeNotLink') };
    if (isLink) text = element.href;
    const found = qrcode(text, element.dataset.level?.toUpperCase());
    if (!found) return { problem: t('codeTooLong') };
    const quiet = number(element.dataset.quiet, 4, 1, 16);
    const rects = [];
    for (let y = 0; y < found.size; y++) {
      for (let x = 0; x < found.size; x++) {
        if (!found.dark(x, y)) continue;
        let end = x + 1;
        while (end < found.size && found.dark(end, y)) end++;
        rects.push([x + quiet, y + quiet, end - x, 1]);
        x = end;
      }
    }
    const side = found.size + quiet * 2;
    return {
      picture: { width: side, height: side, rects },
      label: `${t('codeQr')}: ${text.length > 200 ? `${text.slice(0, 200)}…` : text}`,
      width: number(element.dataset.size, 176, 64, 1024),
      detail: { version: found.version, level: found.level }
    };
  });
}
