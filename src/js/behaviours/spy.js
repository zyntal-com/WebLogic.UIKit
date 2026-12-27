/** data-wui="spy" on a list of links to sections: marks the section being read. */
import { spy } from '../shared/spy.js';

export function start(nav) {
  const made = spy(nav);
  return () => made.dispose();
}
