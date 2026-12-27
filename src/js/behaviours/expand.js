/** data-wui="expand" on a button: opens all parts of the accordion data-wui-target points at, or closes them all. */
import { accordion } from '../shared/accordion.js';
import { targets } from '../shared/component.js';
import { id } from '../shared/dom.js';

export function start(button) {
  const list = () => targets(button);
  const all = () => list().length > 0 && list().every((one) => accordion(one).isShown);
  const stop = new AbortController();
  const mark = () => button.setAttribute('aria-expanded', String(all()));
  button.setAttribute('aria-controls', list().map((one) => (one.id ||= id('accordion'))).join(' '));
  mark();
  list().forEach((one) => {
    accordion(one);
    one.addEventListener('toggle', mark, { capture: true, signal: stop.signal });
  });
  button.addEventListener('click', () => {
    const open = !all();
    list().forEach((one) => accordion(one)[open ? 'show' : 'hide']().then(mark));
  }, { signal: stop.signal });
  return () => {
    stop.abort();
    button.removeAttribute('aria-expanded');
    button.removeAttribute('aria-controls');
  };
}
