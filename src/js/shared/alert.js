/** Dismissing an alert or a chip: wui:hide (can be refused), wui:hidden; it leaves the page, or is only hidden with data-wui-keep. */
import { fire, got, keep, forget, settled } from './component.js';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/** Who gets the focus when the thing that had it goes: the next one in the page, else the one before. */
function heir(element) {
  const all = [...document.querySelectorAll(FOCUSABLE)].filter((one) => !element.contains(one) && one.checkVisibility());
  return all.find((one) => element.compareDocumentPosition(one) & Node.DOCUMENT_POSITION_FOLLOWING) ?? all.at(-1) ?? null;
}

export function alert(element, options = {}) {
  const had = got(element, 'alert');
  if (had) return had;
  const stays = () => options.keep ?? element.hasAttribute('data-wui-keep');
  let going = false;
  const shown = () => !going && element.isConnected && !element.hidden;
  const kind = element.classList.contains('wui-chip') ? 'chip' : 'alert';

  function hide() {
    if (!shown() || !fire(element, 'hide', { kind }, true)) return Promise.resolve(false);
    going = true;
    const next = element.contains(document.activeElement) ? heir(element) : null;
    next?.focus();
    element.classList.add('wui-leaving');
    return settled(element).then(() => {
      going = false;
      if (stays()) {
        element.hidden = true;
        element.classList.remove('wui-leaving');
        fire(element, 'hidden', { kind });
      } else {
        fire(element, 'hidden', { kind }); // while it is still in the page, so the event reaches the document
        element.remove();
        forget(element, 'alert');
      }
      return true;
    });
  }
  function show() {
    if (shown() || !element.isConnected || !fire(element, 'show', { kind }, true)) return Promise.resolve(false);
    element.hidden = false;
    fire(element, 'shown', { kind });
    return Promise.resolve(true);
  }
  return keep(element, 'alert', {
    element,
    get isShown() { return shown(); },
    show,
    hide,
    toggle: () => (shown() ? hide() : show()),
    dispose: () => forget(element, 'alert')
  });
}
