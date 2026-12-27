/** data-wui="popover" on a button: data-wui-title and data-wui-content, a template, or the popover it points at. */
import { popover } from '../shared/popover.js';

export function start(button) {
  const made = popover(button);
  return () => made.dispose();
}
