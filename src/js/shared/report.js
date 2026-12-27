/**
 * Elements that report what somebody did, not a value that stays: a press, a key of a pad, a turn. The event goes up the page;
 * with data-to="/address" it is also sent, as { name: what }, and a refusal is told.
 */
import { send } from './send.js';
import { notify } from './notify.js';
import { t } from './text.js';

export function report(element, type, what, detail = {}) {
  const name = element.dataset.name || element.getAttribute('name') || element.id || type;
  const event = new CustomEvent(`wui:${type}`, { bubbles: true, cancelable: true, detail: { name, what, ...detail } });
  if (!element.dispatchEvent(event) || !element.dataset.to) return;
  send(name, what, { to: element.dataset.to, each: true }).catch((error) => error?.name !== 'AbortError' && notify(error?.reason || t('notDone'), { tone: 'danger' }));
}
