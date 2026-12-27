/** data-wui="collapse" on a button or link: opens and closes what data-wui-target (or the href) points at. */
import { collapse, mark } from '../shared/collapse.js';
import { targets } from '../shared/component.js';

export function start(trigger) {
  if (trigger.localName === 'a') trigger.setAttribute('role', 'button');
  mark([trigger]);
  const stop = new AbortController();
  trigger.addEventListener('click', (event) => {
    event.preventDefault();
    const panels = targets(trigger).filter((one) => one.matches('.wui-collapse'));
    // With several: all go the same way.
    const show = !panels.some((panel) => collapse(panel).isShown);
    panels.forEach((panel) => collapse(panel)[show ? 'show' : 'hide']());
  }, { signal: stop.signal });
  // A link says button, so Space presses it too.
  if (trigger.localName === 'a') trigger.addEventListener('keydown', (event) => {
    if (event.key !== ' ') return;
    event.preventDefault();
    trigger.click();
  }, { signal: stop.signal });
  return () => {
    stop.abort();
    for (const name of ['aria-controls', 'aria-expanded', ...(trigger.localName === 'a' ? ['role'] : [])]) trigger.removeAttribute(name);
  };
}
