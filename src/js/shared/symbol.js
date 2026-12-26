/**
 * What data-wui="qr" and data-wui="barcode" share: where their value comes from, the box around the element, and drawing
 * again when the value changes. draw(value) returns { picture, label, width } or { problem }.
 */
import { h } from './dom.js';
import { plate, saveButtons } from './plate.js';
import { t } from './text.js';

const FIELD = 'input, textarea, select';

export function symbol(element, kind, draw) {
  const field = element.matches(FIELD) ? element : null;
  const stop = new AbortController();
  const box = h('div', { class: `wui-symbol wui-symbol-${kind}`, 'data-wui-size': element.dataset.wuiSize });
  element.before(box);
  const place = h('div', { class: 'wui-symbol-place' });
  const problem = h('p', { class: 'wui-error', role: 'status', hidden: true });
  box.append(place, problem, element);
  let picture = null;
  let drawn = null;
  if (element.dataset.download !== undefined) box.append(saveButtons(() => picture, element.dataset.download || element.id || kind, stop.signal));

  const value = () => (element.dataset.text ?? (field ? field.value : element.matches('a[href]') ? element.getAttribute('href') : element.textContent.trim()));

  function update() {
    const now = value();
    const key = JSON.stringify([now, { ...element.dataset, wuiReady: undefined, wuiValue: undefined }]);
    if (key === drawn) return;
    drawn = key;
    const made = now === '' ? { problem: t('codeEmpty') } : draw(now);
    picture = made.picture || null;
    problem.textContent = made.problem || '';
    problem.hidden = !made.problem;
    place.hidden = !picture;
    place.replaceChildren(...(picture ? [plate(picture, made.label)] : []));
    box.querySelector(':scope > .wui-symbol-save')?.toggleAttribute('hidden', !picture);
    if (picture) box.style.setProperty('--wui-symbol-width', `${made.width}px`);
    element.dispatchEvent(new CustomEvent(`wui:${kind}`, { bubbles: true, detail: { value: now, problem: made.problem || null, ...made.detail } }));
  }

  element.addEventListener('input', update, { signal: stop.signal });
  element.addEventListener('change', update, { signal: stop.signal });
  element.addEventListener('wui:refresh', update, { signal: stop.signal });
  field?.form?.addEventListener('reset', () => setTimeout(update), { signal: stop.signal });
  const observer = new MutationObserver(update);
  // Narrower than it was drawn for: see _codes.scss.
  const size = new ResizeObserver(([{ contentRect }]) => place.toggleAttribute('data-shrunk', contentRect.width < Number.parseFloat(box.style.getPropertyValue('--wui-symbol-width')) - 0.5));
  size.observe(place);
  observer.observe(element, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['href', 'data-text', 'data-level', 'data-quiet', 'data-size', 'data-type', 'data-height'] });
  update();

  return () => {
    stop.abort();
    observer.disconnect();
    size.disconnect();
    if (box.contains(element)) box.replaceWith(element);
    else box.remove(); // the element was taken out, or another put in its place
  };
}
