/**
 * data-wui="idle" data-after="1500" data-warn="60" data-every="300": signs out a person who has walked away.
 * After data-after seconds without a key, a click or a scroll the window [data-idle-dialog] opens and [data-idle-left] counts
 * down data-warn seconds. Then the form [data-idle-leave] is sent. The server's own idle timeout is what protects the account;
 * this only warns before it, so keep data-after + data-warn shorter than that. While the person is active, and when they press
 * [data-idle-stay], the form [data-idle-keep] is posted in the background (at most every data-every seconds), so the server's
 * session stays too. Tabs of one site tell each other about activity. [data-idle-try] opens the window at once.
 * Events: "wui:idle" when the window opens, "wui:idle-out" before leaving (preventDefault keeps the page).
 */
export function start(element) {
  const number = (name, otherwise) => (Number(element.dataset[name]) > 0 ? Number(element.dataset[name]) : otherwise);
  const after = number('after', 1500);
  const warn = number('warn', 60);
  const every = number('every', 300);
  const dialog = element.querySelector('[data-idle-dialog]');
  const left = element.querySelector('[data-idle-left]');
  const leave = element.querySelector('form[data-idle-leave]');
  const keep = element.querySelector('form[data-idle-keep]');
  if (!dialog || !leave) return console.warn('wui: idle needs a [data-idle-dialog] and a form[data-idle-leave].', element);
  const stop = new AbortController();
  const { signal } = stop;
  const others = 'BroadcastChannel' in globalThis ? new BroadcastChannel('wui-idle') : null;

  let quietSince = Date.now();
  let ends = 0; // when the window is open: the moment of signing out, as a time of day, so a sleeping computer is right
  let kept = Date.now();
  let told = 0;

  function touch() {
    kept = Date.now();
    if (keep) fetch(keep.action, { method: 'POST', body: new URLSearchParams(new FormData(keep)), credentials: 'same-origin' })
      .then((answer) => { if (answer.status === 401 || answer.status === 403) out(); })
      .catch(() => {}); // no connection: the server decides when the session ends
  }
  function active() {
    if (ends) return; // once the window is open, only its buttons answer it
    quietSince = Date.now();
    if (quietSince - told > 5000) {
      told = quietSince;
      others?.postMessage('active');
    }
    if (quietSince - kept > every * 1000) touch();
  }
  function stay(tell = true) {
    ends = 0;
    quietSince = Date.now();
    if (dialog.open) dialog.close();
    if (!tell) return;
    others?.postMessage('stay');
    touch();
  }
  function ask() {
    ends = Date.now() + warn * 1000;
    if (left) left.textContent = String(warn);
    if (!dialog.open) dialog.showModal();
    element.dispatchEvent(new CustomEvent('wui:idle', { bubbles: true }));
  }
  function out() {
    clearInterval(timer);
    ends = 0;
    if (!element.dispatchEvent(new CustomEvent('wui:idle-out', { bubbles: true, cancelable: true }))) return;
    if (dialog.open) dialog.close();
    leave.requestSubmit();
  }
  const tick = () => {
    // A part of the page that is not shown (another view) is not being waited on.
    if (!element.checkVisibility()) { quietSince = Date.now(); return; }
    if (!ends) {
      if (Date.now() - quietSince >= after * 1000) ask();
      return;
    }
    const seconds = Math.max(0, Math.ceil((ends - Date.now()) / 1000));
    if (left) left.textContent = String(seconds);
    if (!seconds) out();
  };
  const timer = setInterval(tick, 250);

  for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll']) addEventListener(type, active, { signal, passive: true, capture: true });
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); stay(); }, { signal });
  element.addEventListener('click', ({ target }) => {
    if (target.closest('[data-idle-try]')) ask();
    else if (target.closest('[data-idle-stay]')) stay();
    else if (target.closest('[data-idle-go]')) out();
  }, { signal });
  // Word from another tab means the person is there: a tab whose own window is open says nothing.
  if (others) others.onmessage = () => stay(false);

  return () => {
    clearInterval(timer);
    stop.abort();
    others?.close();
    if (dialog.open) dialog.close();
  };
}
