/** data-wui="fit" on a row of links: the ones without room move into a "More" menu, and come back when there is room. */
import { fit } from '../shared/fit.js';

export function start(list) {
  const made = fit(list);
  return () => made.dispose();
}
