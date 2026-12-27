/** data-wui="tip" with a title (or data-wui-title): our tooltip in place of the browser's, also for the keyboard. */
import { tooltip } from '../shared/popover.js';

export function start(element) {
  const made = tooltip(element);
  return () => made.dispose();
}
