/** A toast, written in the page or made by wui.notify(): show and hide with events, hidden by itself after a while. */
import { fire, got, keep, forget, settled } from './component.js';

export function toast(element, options = {}) {
  const had = got(element, 'toast');
  if (had) return had;
  const autohide = options.autohide ?? element.dataset.wuiAutohide !== 'false';
  const delay = Number(options.delay ?? element.dataset.wuiDelay ?? 6000);
  let shown = element.classList.contains('wui-shown');
  let timer = 0;
  let before = null; // where the focus was, to give it back
  const wait = () => {
    clearTimeout(timer);
    if (shown && autohide && delay > 0) timer = setTimeout(() => (element.matches(':hover, :focus-within') ? wait() : hide()), delay);
  };

  function show() {
    if (shown || !fire(element, 'show', { kind: 'toast' }, true)) return Promise.resolve(false);
    const home = element.closest('.wui-toasts');
    if (home && !home.hasAttribute('role')) {
      home.setAttribute('role', 'status');
      home.setAttribute('aria-live', 'polite');
    }
    element.hidden = false;
    element.getBoundingClientRect();
    element.classList.add('wui-shown');
    shown = true;
    wait();
    return settled(element).then(() => {
      fire(element, 'shown', { kind: 'toast' });
      return true;
    });
  }
  function hide() {
    if (!shown || !fire(element, 'hide', { kind: 'toast' }, true)) return Promise.resolve(false);
    clearTimeout(timer);
    shown = false;
    if (element.contains(document.activeElement)) (before?.isConnected ? before : document.querySelector('main a[href], main button'))?.focus();
    element.classList.remove('wui-shown');
    return settled(element).then(() => {
      if (shown) return false;
      fire(element, 'hidden', { kind: 'toast' });
      if (options.remove) element.remove();
      else element.hidden = true;
      return true;
    });
  }

  const stop = new AbortController();
  const on = (type, handler) => element.addEventListener(type, handler, { signal: stop.signal });
  on('focusin', ({ relatedTarget }) => {
    if (relatedTarget && !element.contains(relatedTarget)) before = relatedTarget;
  });
  for (const type of ['pointerenter', 'focusin']) on(type, () => clearTimeout(timer));
  for (const type of ['pointerleave', 'focusout']) on(type, wait);
  on('click', (event) => event.target.closest('.wui-close, [data-wui-dismiss]') && hide());

  return keep(element, 'toast', {
    element,
    get isShown() { return shown; },
    show,
    hide,
    toggle: () => (shown ? hide() : show()),
    dispose() {
      clearTimeout(timer);
      stop.abort();
      // Nothing is left that could close it, so it goes now.
      if (shown) {
        shown = false;
        element.classList.remove('wui-shown');
        if (options.remove) element.remove();
        else element.hidden = true;
      }
      forget(element, 'toast');
    }
  });
}
