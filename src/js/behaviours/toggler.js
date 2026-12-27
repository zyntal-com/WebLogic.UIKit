/** data-wui="toggler": switches a class or an attribute on what data-wui-target points at, or on itself. */
import { toggler } from '../shared/toggler.js';

export function start(trigger) {
  const made = toggler(trigger);
  const stop = new AbortController();
  trigger.addEventListener('click', () => made.toggle(), { signal: stop.signal });
  return () => {
    stop.abort();
    made.dispose();
  };
}
