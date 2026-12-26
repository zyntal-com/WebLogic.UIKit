/**
 * data-wui="pins" around a picture and elements with data-x and data-y (percent): the elements stand on the picture, such as
 * a floor plan. data-edit lets people pull them; "wui:placed" tells { id, x, y }, and arrow keys move a pin by one percent.
 */
import { classes } from '../shared/wrap.js';

export function start(box) {
  const undo = classes(box, 'wui-pins');
  const pins = () => [...box.querySelectorAll(':scope > [data-x]')];
  const place = () => pins().forEach((pin) => {
    pin.style.setProperty('left', `${pin.dataset.x}%`);
    pin.style.setProperty('top', `${pin.dataset.y}%`);
  });
  const put = (pin, x, y) => {
    pin.dataset.x = Math.min(100, Math.max(0, x)).toFixed(1);
    pin.dataset.y = Math.min(100, Math.max(0, y)).toFixed(1);
    place();
  };
  const tell = (pin) => pin.dispatchEvent(new CustomEvent('wui:placed', { bubbles: true, detail: { id: pin.id || pin.dataset.id, x: Number(pin.dataset.x), y: Number(pin.dataset.y) } }));
  const editing = () => 'edit' in box.dataset;
  const stop = new AbortController();
  const on = (type, handler, more = {}) => box.addEventListener(type, handler, { signal: stop.signal, ...more });
  let held = null;
  let moved = false;
  on('pointerdown', (event) => {
    const pin = editing() && pins().find((one) => one.contains(event.target));
    if (!pin || event.button !== 0) return;
    event.preventDefault();
    held = pin;
    moved = false;
    box.setPointerCapture(event.pointerId);
  });
  on('pointermove', (event) => {
    if (!held) return;
    const at = box.getBoundingClientRect();
    moved = true;
    put(held, ((event.clientX - at.x) / at.width) * 100, ((event.clientY - at.y) / at.height) * 100);
  });
  on('lostpointercapture', () => {
    if (held && moved) tell(held);
    held = null;
  });
  on('click', (event) => editing() && moved && (event.preventDefault(), event.stopPropagation(), moved = false), { capture: true });
  on('keydown', (event) => {
    const pin = editing() && pins().find((one) => one.contains(event.target));
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!pin || !by) return;
    event.preventDefault();
    put(pin, Number(pin.dataset.x) + by[0], Number(pin.dataset.y) + by[1]);
    tell(pin);
  });
  const observer = new MutationObserver(place);
  observer.observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-x', 'data-y'] });
  place();
  return () => {
    stop.abort();
    observer.disconnect();
    undo();
  };
}
