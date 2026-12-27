/** data-wui="toast" on a button: shows the toast data-wui-target points at. */
import { targets } from '../shared/component.js';
import { toast } from '../shared/toast.js';

export function start(button) {
  const stop = new AbortController();
  button.addEventListener('click', () => targets(button).forEach((one) => toast(one).show()), { signal: stop.signal });
  return () => stop.abort();
}
