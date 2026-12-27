/** Where the kit meets WebLogic's client: its messages use our notifications, and a page change brings the page's theme. */
import { markCurrent } from './current.js';
import { set } from './live.js';
import { follow } from './look.js';
import { notify } from './notify.js';
import { refresh } from './registry.js';

if (globalThis.WebLogic) connect(globalThis.WebLogic);
else (globalThis.WebLogicPending ??= []).push(connect);

function connect(wl) {
  wl.ui.use({ toast: (message, variant, options) => notify(message, { tone: variant, duration: options?.duration ?? 6000 }) }, 'weblogic-ui');
  wl.realtime?.subscribe('wui.live', ({ data }) => data && typeof data === 'object' && set(data));
  wl.on('form:error', ({ form }) => form?.dispatchEvent(new CustomEvent('wui:form-refused')));
  wl.on('navigate:end', ({ document: next }) => {
    follow(next);
    markCurrent();
  });
}

// A refused instant save puts the old value back without an event of the control's own.
for (const type of ['wl:save-error', 'wl:save-success']) document.addEventListener(type, () => setTimeout(refresh));

// Buttons for dialogs work without a script where the browser knows commandfor; this is for the others.
if (!('commandForElement' in HTMLButtonElement.prototype)) {
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented) return; // the kit's own windows are already answered (overlay.js)
    const button = event.target.closest?.('button[commandfor]');
    const target = button && document.getElementById(button.getAttribute('commandfor'));
    if (!(target instanceof HTMLDialogElement)) return;
    if (button.getAttribute('command') === 'show-modal') target.showModal();
    else if (button.getAttribute('command') === 'close') target.close();
  });
}
