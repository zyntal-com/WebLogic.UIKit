/**
 * data-wui="full" on a full-screen page: the few things such a page does by itself.
 *   [data-screen-back]      a button that goes back; shown only when there is somewhere to go back to
 *   [data-screen-reload]    loads the page again (a link with href="" does that without the script, too)
 *   [data-when-ready]       waits until a countdown on the page has ended
 *   [data-offline] / [data-online]   the second one takes the first one's place when the connection returns
 * and, without an attribute: a form that is on its way is not sent a second time (its button spins), and after the server
 * has refused a form, the cursor stands in the first field that has to be written again, which names the message.
 */
export function start(page) {
  const stop = new AbortController();
  const { signal } = stop;
  const all = (selector) => page.querySelectorAll(selector);

  for (const button of all('[data-screen-back]')) button.hidden = history.length < 2;

  const waiting = page.querySelector('[data-wui="countdown"]') ? [...all('[data-when-ready]')] : [];
  const wait = (on) => waiting.forEach((one) => (on ? one.setAttribute('aria-disabled', 'true') : one.removeAttribute('aria-disabled')));
  wait(true);
  page.addEventListener('wui:ended', () => wait(false), { signal });

  // Sent once. The button is marked busy, not disabled: it keeps the focus and its name and value are still posted.
  const busy = (form, on) => {
    if (on) form.dataset.sending = '';
    else delete form.dataset.sending;
    for (const button of form.querySelectorAll('button[type="submit"]')) {
      if (on) button.setAttribute('aria-busy', 'true');
      else button.removeAttribute('aria-busy');
    }
  };
  page.addEventListener('submit', (event) => {
    const form = event.target;
    if (form.method !== 'post') return;
    if ('sending' in form.dataset) return event.preventDefault();
    busy(form, true);
    setTimeout(() => { if (event.defaultPrevented) busy(form, false); }); // somebody else answers it
  }, { signal });
  const rest = () => all('form[data-sending]').forEach((form) => busy(form, false));
  addEventListener('pageshow', rest, { signal }); // back from the browser's cache: ready again

  let ready = null;
  const alert = page.querySelector('.wui-alert.wui-danger[role="alert"]');
  const form = alert?.parentElement.querySelector('form');
  if (form) {
    const fields = [...form.querySelectorAll('input:not([type="hidden"], [type="checkbox"], [readonly])')];
    const field = fields.find((one) => !one.value) ?? fields[0];
    if (field) {
      alert.id ||= 'wui-full-error';
      field.setAttribute('aria-describedby', `${alert.id} ${field.getAttribute('aria-describedby') ?? ''}`.trim());
      field.focus();
      // A password field is moved into its frame once its own behaviour starts, and loses the cursor there.
      if (field.dataset.wui) {
        ready = new MutationObserver(() => {
          if (!('wuiReady' in field.dataset)) return;
          ready.disconnect();
          if (document.activeElement === document.body) field.focus();
        });
        ready.observe(field, { attributes: true, attributeFilter: ['data-wui-ready'] });
      }
    }
  }

  page.addEventListener('click', (event) => {
    if (event.target.closest('[aria-disabled="true"]')) event.preventDefault();
    else if (event.target.closest('[data-screen-back]')) history.back();
    else if (event.target.closest('[data-screen-reload]')) {
      event.preventDefault();
      location.reload();
    }
  }, { signal });

  // The page stays what the server said until the browser says otherwise: a preview of it is read with a connection.
  const online = (yes) => {
    for (const one of all('[data-online]')) one.hidden = !yes;
    for (const one of all('[data-offline]')) one.hidden = yes;
  };
  addEventListener('online', () => online(true), { signal });
  addEventListener('offline', () => online(false), { signal });

  return () => {
    stop.abort();
    wait(false);
    rest();
    ready?.disconnect();
  };
}
