/** Notifications: wui.notify('Saved', { tone: 'success', action: { text: 'Undo', run() {} } }). They wait while pointed at or focused. */
import { h } from './dom.js';
import { t } from './text.js';
import { toast as made } from './toast.js';

const TONES = new Set(['success', 'info', 'warning', 'danger', 'primary', 'neutral']);

/** Inside an open dialog the rest of the page cannot be reached, so messages go into the dialog and leave it when it closes. */
function region(place) {
  const dialog = [...document.querySelectorAll('dialog:modal')].at(-1);
  const home = dialog || document.body;
  let node = [...home.children].find((child) => child.matches('.wui-toasts[data-wui-region]') && (child.dataset.wuiPlace || '') === place);
  if (!node) {
    node = h('div', { class: 'wui-toasts', role: 'status', 'aria-live': 'polite', 'data-wui-region': true, 'data-wui-place': place || null });
    home.append(node);
    dialog?.addEventListener('close', () => {
      const left = [...node.children];
      node.remove();
      if (left.length) region(place).append(...left);
    }, { once: true });
  }
  return node;
}

export function notify(message, { tone = 'info', duration = 6000, action = null, title = '', place = '' } = {}) {
  const text = h('div', {}, title && h('strong', { class: 'wui-toast-title' }, String(title)), String(message));
  const toast = h('div', { class: `wui-toast wui-${tone === 'error' ? 'danger' : TONES.has(tone) ? tone : 'info'}`, 'aria-atomic': 'true' },
    text,
    action && h('button', { type: 'button', class: 'wui-button wui-small wui-line', on: { click: () => { action.run?.(); one.hide(); } } }, action.text),
    h('button', { type: 'button', class: 'wui-close', 'aria-label': t('close') }));
  const one = made(toast, { delay: duration, remove: true });
  region(place).append(toast);
  one.show().then(() => {});
  if (!one.isShown) toast.remove(); // a listener said no
  return toast;
}
