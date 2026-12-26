/** Notifications: wui.notify('Saved', { tone: 'success', action: { text: 'Undo', run() {} } }). They wait while pointed at or focused. */
import { h } from './dom.js';
import { t } from './text.js';

const TONES = new Set(['success', 'info', 'warning', 'danger', 'primary', 'neutral']);

/** Inside an open dialog the rest of the page cannot be reached, so messages go into the dialog and leave it when it closes. */
function region() {
  const dialog = [...document.querySelectorAll('dialog:modal')].at(-1);
  const home = dialog || document.body;
  let node = [...home.children].find((child) => child.matches('.wui-toasts[data-wui-region]'));
  if (!node) {
    node = h('div', { class: 'wui-toasts', role: 'status', 'aria-live': 'polite', 'data-wui-region': true });
    home.append(node);
    dialog?.addEventListener('close', () => {
      const left = [...node.children];
      node.remove();
      if (left.length) region().append(...left);
    }, { once: true });
  }
  return node;
}

export function notify(message, { tone = 'info', duration = 6000, action = null } = {}) {
  let timer;
  let before = null; // where the focus was, to give it back
  const close = () => {
    clearTimeout(timer);
    if (toast.contains(document.activeElement)) (before?.isConnected ? before : document.querySelector('main a[href], main button'))?.focus();
    toast.classList.remove('wui-shown');
    setTimeout(() => toast.remove(), 300);
  };
  const toast = h('div', { class: `wui-toast wui-${tone === 'error' ? 'danger' : TONES.has(tone) ? tone : 'info'}`, 'aria-atomic': 'true' },
    h('div', {}, String(message)),
    action && h('button', { type: 'button', class: 'wui-button wui-small wui-line', on: { click: () => { action.run?.(); close(); } } }, action.text),
    h('button', { type: 'button', class: 'wui-close', 'aria-label': t('close'), on: { click: close } }));
  const wait = () => {
    clearTimeout(timer);
    if (duration > 0) timer = setTimeout(() => (toast.matches(':hover, :focus-within') ? wait() : close()), duration);
  };
  toast.addEventListener('focusin', ({ relatedTarget }) => {
    if (relatedTarget && !toast.contains(relatedTarget)) before = relatedTarget;
  });
  for (const type of ['pointerenter', 'focusin']) toast.addEventListener(type, () => clearTimeout(timer));
  for (const type of ['pointerleave', 'focusout']) toast.addEventListener(type, wait);
  region().append(toast);
  toast.getBoundingClientRect();
  toast.classList.add('wui-shown');
  wait();
  return toast;
}
