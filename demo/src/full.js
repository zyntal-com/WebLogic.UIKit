// The full-screen pages in the one file: they take the whole window, and what the gallery's server answers is played here.
const views = [...document.querySelectorAll('#main > [data-view^="screen"]')];
export const FULL = Object.fromEntries(views.map((view) => [view.dataset.view, view.querySelector('h1')?.textContent.trim() ?? view.dataset.view]));

// The menu and the top bar step aside while such a page is shown.
const app = document.querySelector('.wui-app');
const pages = views.filter((view) => view.dataset.view.startsWith('screen-'));
const frame = () => app.toggleAttribute('data-demo-full', pages.some((view) => !view.hidden));
const watch = new MutationObserver(frame);
for (const view of pages) watch.observe(view, { attributeFilter: ['hidden'] });
frame();

function next(form) {
  const view = form.closest('[data-view]');
  const value = (name) => form.elements.namedItem(name)?.value ?? '';
  const [email, password] = [value('email'), value('password')];
  const name = view.dataset.view;
  const refuse = (text) => { globalThis.wui.notify(text, { tone: 'danger' }); return null; };
  if (email) for (const place of document.querySelectorAll('#main [data-screen-email]')) place.textContent = email;
  if (name === 'screen-new-password' && password !== value('repeat')) return refuse('The two passwords are not the same.');
  if (name === 'screen-two-step' && value('code') === '000000') return refuse('That code is not right. Wait for the next one.');
  if (name.startsWith('screen-sign-in') && password) {
    if (email.startsWith('locked@')) return 'screen-locked';
    if (password.length < 8 || password === 'wrong') return refuse('The e-mail or the password is not right.');
    if (email.startsWith('waiting@')) return 'screen-approval';
    if (email.startsWith('twostep@')) return 'screen-two-step';
  }
  if (name === 'screen-lock' && password.length < 8) return refuse('The password is not right.');
  const to = form.dataset.demoNext;
  if (name === 'screen-new-password') globalThis.wui.notify('Your new password is saved. Sign in with it.', { tone: 'success' });
  if (to === name) globalThis.wui.notify('This demo has no server: nothing was sent.', { tone: 'info' });
  return to;
}

// Before the demo's own handlers: these forms lead somewhere.
addEventListener('submit', (event) => {
  const form = event.target;
  if (!form.dataset.demoNext || !form.closest('#main > [data-view^="screen-"]')) return;
  event.preventDefault();
  event.stopPropagation();
  const to = next(form);
  if (!to) return;
  form.closest('dialog')?.close();
  if (location.hash !== '#' + to) location.hash = to;
}, true);

// A countdown starts again each time its page is opened.
addEventListener('hashchange', () => {
  for (const clock of document.querySelectorAll(`#main > [data-view="${CSS.escape(location.hash.slice(1))}"] [data-wui="countdown"]`)) clock.dataset.wuiValue = clock.dataset.seconds;
});
