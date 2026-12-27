/**
 * An accordion as one thing: show() opens every part, hide() closes them. Each part sends wui:show and wui:hide (both can be
 * refused) and wui:shown and wui:hidden, whether a person or code opened it. The parts are plain <details>.
 */
import { fire, got, keep, forget, settled } from './component.js';

export function accordion(element) {
  const had = got(element, 'accordion');
  if (had) return had;
  const parts = () => [...element.querySelectorAll('details')];
  const stop = new AbortController();
  const detail = { kind: 'accordion' };

  // A person pressing a heading is asked about first.
  element.addEventListener('click', (event) => {
    const summary = event.target.closest('summary');
    const part = summary?.parentElement;
    if (!part || event.defaultPrevented || !element.contains(part)) return;
    if (!fire(part, part.open ? 'hide' : 'show', detail, true)) event.preventDefault();
  }, { signal: stop.signal });
  element.addEventListener('toggle', (event) => {
    const part = event.target;
    if (part.localName !== 'details') return;
    const open = part.open;
    requestAnimationFrame(() => settled(part).then(() => part.open === open && fire(part, open ? 'shown' : 'hidden', detail)));
  }, { capture: true, signal: stop.signal });

  function set(open) {
    let changed = false;
    for (const part of parts()) {
      if (part.open === open || !fire(part, open ? 'show' : 'hide', detail, true)) continue;
      // "Keep one open" (the name attribute) cannot hold them all: opening all takes the name away until they close again.
      if (open && part.name) {
        part.dataset.wuiName = part.name;
        part.removeAttribute('name');
      }
      part.open = open;
      if (!open && part.dataset.wuiName) part.name = part.dataset.wuiName;
      changed = true;
    }
    return new Promise((resolve) => requestAnimationFrame(() => Promise.all(parts().map(settled)).then(() => resolve(changed))));
  }
  const shown = () => parts().length > 0 && parts().every((part) => part.open);

  return keep(element, 'accordion', {
    element,
    get isShown() { return shown(); },
    show: () => set(true),
    hide: () => set(false),
    toggle: () => set(!shown()),
    dispose() {
      stop.abort();
      forget(element, 'accordion');
    }
  });
}
