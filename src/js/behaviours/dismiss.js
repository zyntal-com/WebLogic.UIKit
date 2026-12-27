/** data-wui="dismiss" on a button inside a .wui-alert or .wui-chip (or data-wui-target): takes it away. */
import { alert } from '../shared/alert.js';
import { targets } from '../shared/component.js';

export function start(button) {
  const stop = new AbortController();
  button.addEventListener('click', (event) => {
    event.preventDefault();
    const list = button.dataset.wuiTarget ? targets(button) : [button.closest('.wui-alert, .wui-chip')];
    // The frame of the page is not a message: a selector that reaches it does nothing.
    list.filter((one) => one && !one.matches('html, head, body, main, script, style, link, meta') && !one.querySelector('main')).forEach((one) => alert(one).hide());
  }, { signal: stop.signal });
  return () => stop.abort();
}
