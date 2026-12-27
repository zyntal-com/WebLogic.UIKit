/** data-wui="accordion" on a .wui-accordion: events and wui.use for it. Without it the accordion works just the same. */
import { accordion } from '../shared/accordion.js';

export function start(element) {
  const made = accordion(element);
  return () => made.dispose();
}
