/** data-wui="tabs" on .wui-tabs with <a href="#section">: links to sections without a script, real tabs with it. */
import { tabs } from '../shared/tabs.js';

export function start(list) {
  const made = tabs(list);
  return made ? () => made.dispose() : undefined;
}
