/**
 * Windows and drawers (<dialog class="wui-dialog">): events before and after, outside clicks and Escape as the
 * page asks (closedby="any" | "none"), non-modal ones (data-wui-modal="false"), a locked page behind, and swipes.
 */
import { fire, find, got, keep, forget, settled } from './component.js';

const OURS = 'dialog.wui-dialog';
const showing = new WeakSet();
const closing = new WeakSet();
const openers = new WeakMap();
const kindOf = (dialog) => (dialog.classList.contains('wui-drawer') ? 'drawer' : 'dialog');
const modalOf = (dialog) => dialog.dataset.wuiModal !== 'false';

function nudge(dialog) {
  if (!('wuiStatic' in dialog.dataset) && dialog.getAttribute('closedby') !== 'none') return;
  dialog.classList.remove('wui-nudge');
  dialog.getBoundingClientRect();
  dialog.classList.add('wui-nudge');
}
function refused(dialog, by) {
  fire(dialog, 'hide-prevented', { kind: kindOf(dialog), by });
  nudge(dialog);
}

export function overlay(dialog) {
  const had = got(dialog, kindOf(dialog));
  if (had) return had;
  const kind = kindOf(dialog);

  function show(trigger = null) {
    if (dialog.open || !dialog.isConnected || !fire(dialog, 'show', { kind, trigger }, true)) return Promise.resolve(false);
    const root = document.documentElement;
    const bar = innerWidth > root.clientWidth; // the scroll bar keeps its room while the page is locked
    showing.add(dialog);
    const before = trigger ?? document.activeElement;
    openers.set(dialog, before);
    // Another drawer that is open goes first; one this drawer is inside stays.
    if (kind === 'drawer' && modalOf(dialog)) for (const other of document.querySelectorAll(`${OURS}.wui-drawer:modal`)) if (other !== dialog && !other.contains(dialog) && !(trigger && other.contains(trigger))) overlay(other).hide();
    if (modalOf(dialog)) {
      if (bar && !('wuiScroll' in dialog.dataset)) root.style.setProperty('scrollbar-gutter', 'stable');
      dialog.showModal();
    } else dialog.show();
    return settled(dialog).then(() => {
      showing.delete(dialog);
      fire(dialog, 'shown', { kind, trigger });
      return true;
    });
  }

  function hide(value) {
    if (!dialog.open || !fire(dialog, 'hide', { kind }, true)) return Promise.resolve(false);
    closing.add(dialog);
    const inside = dialog.contains(document.activeElement);
    dialog.close(value);
    const opener = openers.get(dialog);
    if (inside && opener?.isConnected && opener.checkVisibility()) opener.focus({ preventScroll: true });
    return settled(dialog).then(() => {
      fire(dialog, 'hidden', { kind });
      return true;
    });
  }

  return keep(dialog, kind, {
    element: dialog,
    get isShown() { return dialog.open; },
    show,
    hide,
    toggle: (trigger) => (dialog.open ? hide() : show(trigger)),
    dispose: () => forget(dialog, kind),
    openedBy: (opener) => openers.set(dialog, opener),
    opener: () => openers.get(dialog)
  });
}

// ── Buttons: commandfor with show-modal, close, --show, --hide and --toggle ──
document.addEventListener('click', (event) => {
  const button = event.target.closest?.('button[commandfor]');
  if (!button || event.defaultPrevented || button.disabled) return;
  const dialog = document.getElementById(button.getAttribute('commandfor'));
  if (!dialog?.matches(OURS)) return;
  const command = button.getAttribute('command');
  const known = { 'show-modal': 'show', '--show': 'show', close: 'hide', 'request-close': 'hide', '--hide': 'hide', '--toggle': 'toggle' };
  if (!Object.hasOwn(known, command)) return;
  const does = known[command];
  event.preventDefault(); // so the browser does not do it a second time, without the events
  const one = overlay(dialog);
  if (does === 'hide') return void one.hide(button.value || undefined);
  const from = button.closest(OURS);
  // One drawer at a time: a drawer opened from a drawer takes its place. Windows stack unless data-wui-swap says otherwise.
  const drawers = from && kindOf(from) === 'drawer' && kindOf(dialog) === 'drawer';
  const swap = does === 'show' && ('wuiSwap' in button.dataset || drawers) && from?.open && from !== dialog;
  if (!swap) return void one[does](button);
  const back = overlay(from).opener();
  one.show(button);
  if (dialog.open) {
    one.openedBy(back);
    overlay(from).hide();
  }
});

// A form that closes its window asks first as well.
document.addEventListener('submit', (event) => {
  const form = event.target;
  const dialog = form.closest?.(OURS);
  if (!dialog || (event.submitter?.getAttribute('formmethod') || form.method) !== 'dialog' || event.defaultPrevented) return;
  if (!fire(dialog, 'hide', { kind: kindOf(dialog) }, true)) event.preventDefault();
});

// Escape, and an outside click where the browser does that by itself.
document.addEventListener('cancel', (event) => {
  const dialog = event.target;
  if (!(dialog instanceof HTMLDialogElement) || !dialog.matches(OURS) || event.defaultPrevented) return;
  if (dialog.getAttribute('closedby') === 'none') {
    event.preventDefault();
    refused(dialog, 'keyboard');
  } else if (!fire(dialog, 'hide', { kind: kindOf(dialog) }, true)) event.preventDefault();
}, true);

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  const dialog = event.target.closest?.(OURS) ?? [...document.querySelectorAll(`${OURS}:modal`)].at(-1);
  if (!dialog?.open || dialog.querySelector(':popover-open')) return;
  if (dialog.getAttribute('closedby') === 'none') {
    event.preventDefault();
    refused(dialog, 'keyboard');
  } else if (!dialog.matches(':modal') && !modalOf(dialog)) {
    event.preventDefault();
    overlay(dialog).hide();
  }
});

// ── Clicks outside a modal window ──
const outside = (dialog, { clientX: x, clientY: y }) => {
  const box = dialog.getBoundingClientRect();
  return x < box.left || x > box.right || y < box.top || y > box.bottom;
};
let pressed = null;
document.addEventListener('pointerdown', (event) => {
  const dialog = event.target;
  pressed = dialog instanceof HTMLDialogElement && dialog.matches(`${OURS}:modal`) && outside(dialog, event) ? dialog : null;
}, true);
document.addEventListener('click', (event) => {
  const dialog = pressed;
  pressed = null;
  if (!dialog || event.target !== dialog || !outside(dialog, event)) return;
  if (dialog.getAttribute('closedby') !== 'any') refused(dialog, 'backdrop');
  else if (!('closedBy' in dialog)) overlay(dialog).hide();
});

// ── Opened or closed by other code, or by the browser itself ──
document.addEventListener('close', (event) => {
  const dialog = event.target;
  if (!(dialog instanceof HTMLDialogElement) || !dialog.matches(OURS)) return;
  if (!document.querySelector('dialog:modal')) document.documentElement.style.removeProperty('scrollbar-gutter');
  dialog.classList.remove('wui-nudge');
  if (closing.delete(dialog)) return;
  // After a swap the browser would give the focus back to a button in a window that is gone.
  const opener = openers.get(dialog);
  const at = document.activeElement;
  if ((at === document.body || dialog.contains(at) || !at.checkVisibility({ visibilityProperty: true })) && opener?.isConnected && opener.checkVisibility()) opener.focus({ preventScroll: true });
  settled(dialog).then(() => fire(dialog, 'hidden', { kind: kindOf(dialog) }));
}, true);
document.addEventListener('toggle', (event) => {
  const dialog = event.target;
  if (!(dialog instanceof HTMLDialogElement) || !dialog.matches(OURS) || event.newState !== 'open' || showing.has(dialog)) return;
  settled(dialog).then(() => fire(dialog, 'shown', { kind: kindOf(dialog), trigger: null }));
}, true);

// ── A drawer is pushed back by its heading ──
document.addEventListener('pointerdown', (event) => {
  const head = event.target.closest?.('.wui-drawer .wui-dialog-head');
  const drawer = head?.closest('.wui-drawer');
  if (!drawer?.open || event.button !== 0 || drawer.dataset.wuiSwipe === 'false' || drawer.matches('.wui-sheet, .wui-drawer-full') || event.target.closest('button, a, input, select, textarea')) return;
  const rtl = getComputedStyle(drawer).direction === 'rtl';
  const down = drawer.matches('.wui-drawer-top, .wui-drawer-bottom');
  const away = drawer.matches('.wui-drawer-top') ? -1 : drawer.matches('.wui-drawer-bottom') ? 1 : (drawer.matches('.wui-drawer-start') ? -1 : 1) * (rtl ? -1 : 1);
  const at = (e) => (down ? e.clientY : e.clientX);
  const from = at(event);
  let far = 0;
  const stop = new AbortController();
  head.setPointerCapture(event.pointerId);
  head.addEventListener('pointermove', (e) => {
    far = Math.max(0, (at(e) - from) * away);
    drawer.style.setProperty('translate', down ? `0 ${far * away}px` : `${far * away}px 0`);
  }, { signal: stop.signal });
  for (const type of ['pointerup', 'pointercancel']) head.addEventListener(type, () => {
    stop.abort();
    const enough = type === 'pointerup' && far > (down ? drawer.offsetHeight : drawer.offsetWidth) * 0.3;
    drawer.style.removeProperty('translate');
    if (enough) overlay(drawer).hide();
  }, { signal: stop.signal });
});

export const dialogs = Object.freeze({
  open(target) {
    const dialog = find(target);
    if (dialog) overlay(dialog).show();
    return dialog;
  },
  close: (target, value) => {
    const dialog = find(target);
    if (dialog) overlay(dialog).hide(value);
  }
});
