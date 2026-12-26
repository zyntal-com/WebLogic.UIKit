/**
 * data-wui="barcode": a bar code, Code 128 or EAN-13, drawn here as SVG with its number under it.
 *
 *   <span data-wui="barcode">PARCEL-004711</span>
 *   <span data-wui="barcode" data-type="ean13" data-download="rope">570123456789</span>
 *
 * The value is data-text, else a field's value, else the element's text. EAN-13 takes 12 digits and adds the check digit,
 * or 13 whose check digit must be right. data-size is the width of the narrowest bar in pixels (2), data-height the bars'
 * height in those units (44), data-label="false" leaves the number out, data-download="name" adds "SVG" and "PNG".
 * Without the script the number stands there. Event: "wui:barcode" { value, problem, code }.
 */
import { symbol } from '../shared/symbol.js';
import { code128, ean13 } from '../shared/barcode.js';
import { t } from '../shared/text.js';

const bars = (modules, from, height) => [...modules.matchAll(/1+/g)].map((run) => [from + run.index, height(run.index)[0], run[0].length, height(run.index)[1]]);

export function start(element) {
  element.classList.add('wui-symbol-source'); // the number is drawn under the bars: not twice on the screen
  const end = symbol(element, 'barcode', (value) => {
    const ean = element.dataset.type === 'ean13';
    const made = (ean ? ean13 : code128)(value);
    if (!made) return { problem: t(ean ? 'codeBadEan' : 'codeBadChars') };
    const { modules } = made;
    const tall = Math.min(200, Math.max(12, Number(element.dataset.height) || 44));
    const label = element.dataset.label !== 'false';
    const top = 3;
    // EAN's guard bars reach down between the digits, and it wants more light before it than after.
    const [before, after] = ean ? [11, 7] : [10, 10];
    const guard = (i) => ean && (i < 3 || (i >= 45 && i < 50) || i >= 92);
    const width = modules.length + before + after;
    const texts = !label ? [] : ean
      ? [{ x: before - 2, y: top + tall + 8, size: 9, text: made.value[0], anchor: 'end' },
          { x: before + 24, y: top + tall + 8, size: 9, text: made.value.slice(1, 7), length: 38 },
          { x: before + 71, y: top + tall + 8, size: 9, text: made.value.slice(7), length: 38 }]
      : [{ x: width / 2, y: top + tall + 10, size: 9, text: made.value, ...(made.value.length * 5.4 > modules.length ? { length: modules.length } : {}) }];
    return {
      picture: { width, height: top + tall + (label ? (ean ? 11 : 14) : 3), rects: bars(modules, before, (i) => [top, tall + (label && guard(i) ? 5 : 0)]), texts },
      label: `${t('codeBar')} ${made.value}`,
      width: width * Math.min(8, Math.max(1, Number(element.dataset.size) || 2)),
      detail: { code: made.value }
    };
  });
  return () => {
    end();
    element.classList.remove('wui-symbol-source');
  };
}
