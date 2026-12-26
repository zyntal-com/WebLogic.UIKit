/**
 * data-wui="settings" on a <dialog>: a person's settings in a window over the blurred page, with a tab for each section.
 *
 *   <dialog data-wui="settings" id="account" aria-label="Settings">
 *     <section data-title="Profile" data-icon="user" id="profile"><form data-save="/account/profile">…</form></section>
 *     <section data-title="Privacy" data-icon="shield" id="privacy">…</section>
 *   </dialog>
 *   <button commandfor="account" command="show-modal">Settings</button>
 *   <button commandfor="account" command="show-modal" data-tab="privacy">Privacy</button>
 *
 * The tabs are built from the sections. A <form data-save="/address"> is watched: "Save" and "Undo" appear when something in it
 * differs, Save sends it as JSON (a box is true or false), and closing with unsaved changes asks first.
 * A control with data-look="theme | scheme | size" changes the look at once. Controls that save by themselves (data-wl-save,
 * data-wui-send) and fields with data-unwatched are left alone. Events: "wui:settings" { name, values } after a save.
 */
import { h, id, rove } from '../shared/dom.js';
import { chosen } from '../shared/look.js';
import { notify } from '../shared/notify.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';

// Hidden fields go along (an id, say); the form's own "__" fields are WebLogic's and are not ours to send.
const fields = (form) => [...form.elements].filter((one) => one.name && !one.name.startsWith('__') && one.type !== 'file' && !one.matches('[data-look], [data-unwatched], [data-wl-save], [data-wui-send], button, [type="submit"]'));
const changed = (one) => (one.type === 'checkbox' || one.type === 'radio' ? one.checked !== one.defaultChecked : one.localName === 'select' ? [...one.options].some((o) => o.selected !== o.defaultSelected) && !(![...one.options].some((o) => o.defaultSelected) && one.selectedIndex === 0) : one.value !== one.defaultValue);
const secret = (one) => one.type === 'password' || one.closest('[data-wui="password"]') !== null || /password$/.test(one.autocomplete || '');

/** What is sent: a box is true or false, several boxes of one name are the list of the ticked ones. */
function valuesOf(list) {
  const boxes = {};
  for (const one of list) if (one.type === 'checkbox') boxes[one.name] = (boxes[one.name] || 0) + 1;
  const values = {};
  for (const one of list) {
    if (one.type === 'checkbox' && boxes[one.name] > 1) {
      values[one.name] ||= [];
      if (one.checked) values[one.name].push(one.value);
    } else if (one.type === 'checkbox') values[one.name] = one.checked;
    else if (one.type === 'radio') {
      if (one.checked) values[one.name] = one.value;
    } else values[one.name] = one.multiple ? [...one.selectedOptions].map((o) => o.value).join(',') : one.value;
  }
  return values;
}
/** How each field stood at the moment of sending: what is typed afterwards is not saved yet. */
const picture = (list) => list.map((one) => ({ one, checked: one.checked, value: one.value, selected: one.localName === 'select' ? [...one.options].map((o) => o.selected) : null }));

/** What was sent is what is saved: from here on only a difference from that counts. A password is not kept at all. */
function keep(sent) {
  for (const { one, checked, value, selected } of sent) {
    if (secret(one)) {
      if (one.value === value) one.value = '';
      one.defaultValue = '';
    } else if (one.type === 'checkbox' || one.type === 'radio') one.defaultChecked = checked;
    else if (selected) [...one.options].forEach((option, i) => { option.defaultSelected = selected[i]; });
    else one.defaultValue = value;
  }
}

export function start(dialog) {
  const sections = [...dialog.querySelectorAll(':scope > section[data-title]')];
  if (!sections.length) return;
  const undo = classes(dialog, 'wui-dialog', 'wui-settings');
  const name = dialog.getAttribute('aria-label') || t('settingsName');
  if (!dialog.hasAttribute('aria-label')) dialog.setAttribute('aria-label', name);
  const forms = () => [...dialog.querySelectorAll('form[data-save]')];
  const dirty = () => forms().filter((form) => fields(form).some(changed));
  const stop = new AbortController();
  const on = (target, type, handler, more = {}) => target.addEventListener(type, handler, { signal: stop.signal, ...more });
  let current = sections[0];
  let asked = false;
  let busy = false; // while saving, nothing is dropped and nothing is sent twice
  /** A password that was being shown is hidden again. */
  const hide = () => dialog.querySelectorAll('[data-wui="password"] button[aria-pressed="true"]').forEach((one) => one.click());

  const tabs = sections.map((section) => {
    section.id ||= id('settings');
    const tab = h('button', { type: 'button', role: 'tab', id: `${section.id}-tab`, 'aria-controls': section.id, class: `wui-tab${section.dataset.icon ? ` wui-icon-${section.dataset.icon}` : ''}` }, section.dataset.title);
    tab.addEventListener('click', () => select(section));
    section.setAttribute('role', 'tabpanel');
    section.setAttribute('aria-labelledby', tab.id);
    return tab;
  });
  const list = h('div', { class: 'wui-tabs wui-tabs-standing', role: 'tablist', 'aria-label': name }, tabs);
  const title = h('h2', {});
  const head = h('header', { class: 'wui-settings-head' }, title, h('button', { type: 'button', class: 'wui-close', 'aria-label': t('close'), on: { click: () => close() } }));
  const status = h('span', { class: 'wui-muted', role: 'status' });
  const save = h('button', { type: 'button', class: 'wui-button', on: { click: () => store() } }, t('layoutSave'));
  const revert = h('button', { type: 'button', class: 'wui-button wui-line', on: { click: () => { forms().forEach((form) => form.reset()); asked = false; draw(); } } }, t('undo'));
  const foot = h('footer', { class: 'wui-settings-foot', hidden: true }, status, revert, save);
  const body = h('div', { class: 'wui-settings-body' }, sections);
  dialog.append(head, list, body, foot);

  function select(section, focus = false) {
    current = section;
    sections.forEach((one, i) => {
      one.hidden = one !== current;
      tabs[i].setAttribute('aria-selected', String(one === current));
      tabs[i].tabIndex = one === current ? 0 : -1;
    });
    // With the tabs at the side the heading names the tab; otherwise it names what the window is about.
    title.textContent = sections.length === 1 || dialog.matches('.wui-settings-top, .wui-settings-small, .wui-settings-side') ? name : current.dataset.title;
    body.scrollTop = 0;
    const tab = tabs[sections.indexOf(current)];
    if (focus) tab.focus();
    tab.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
  function draw() {
    const is = dirty().length > 0;
    foot.hidden = !is;
    if (!is) asked = false;
    status.textContent = is ? t(asked ? 'settingsAsk' : 'settingsUnsaved') : '';
    revert.textContent = t(asked ? 'settingsDiscard' : 'undo');
  }
  /** With unsaved changes the first try to leave only says so. */
  function close() {
    if (busy) return;
    if (dirty().length && !asked) {
      asked = true;
      draw();
      save.focus();
      return;
    }
    forms().forEach((form) => form.reset());
    hide();
    draw();
    dialog.close();
  }
  async function store() {
    if (busy) return;
    const waiting = dirty();
    const wrong = waiting.find((form) => !form.checkValidity());
    if (wrong) {
      select(wrong.closest('section[data-title]'));
      wrong.reportValidity();
      return;
    }
    busy = true;
    revert.disabled = true;
    save.setAttribute('aria-busy', 'true');
    try {
      for (const form of waiting) {
        const sent = picture(fields(form));
        const values = valuesOf(fields(form));
        const address = form.dataset.save;
        const http = globalThis.WebLogic?.http;
        if (http) await http.request(address, { method: 'POST', json: values, key: `settings:${address}` });
        else if (!(await fetch(address, { method: 'POST', body: JSON.stringify(values), headers: { 'Content-Type': 'application/json' } })).ok) throw new Error('');
        keep(sent);
        hide();
        form.dispatchEvent(new CustomEvent('wui:settings', { bubbles: true, detail: { name: form.closest('section').id, values } }));
      }
      notify(t('settingsSaved'), { tone: 'success' });
    } catch (error) {
      notify(error?.problem?.detail || error?.problem?.title || t('notDone'), { tone: 'danger' }); // still there, nothing is lost
    } finally {
      busy = false;
      revert.disabled = false;
      save.removeAttribute('aria-busy');
      draw();
    }
  }

  for (const type of ['input', 'change']) on(dialog, type, ({ target }) => {
    if (target.dataset.look) chosen(`data-wui-${target.dataset.look}`, target.value);
    asked = false;
    draw();
  });
  on(dialog, 'reset', () => setTimeout(draw));
  on(dialog, 'submit', (event) => {
    if (!event.target.matches('form[data-save]')) return;
    event.preventDefault(); // Enter in a field means Save
    if (dirty().length) store();
  });
  on(list, 'keydown', (event) => rove(event, tabs, { horizontal: getComputedStyle(list).display === 'flex' }) && select(sections[tabs.indexOf(document.activeElement)]));
  on(dialog, 'cancel', (event) => {
    if (event.target !== dialog) return;
    event.preventDefault();
    close();
  });
  on(dialog, 'keydown', (event) => {
    if (event.key !== 'Escape' || !dirty().length || dialog.querySelector(':popover-open')) return;
    event.preventDefault(); // browsers let a second Escape past "cancel"
    close();
  });
  // A button that opens the window may say which tab, and shows the look as it is now.
  on(document, 'click', (event) => {
    const opener = event.target.closest?.(`[commandfor="${CSS.escape(dialog.id)}"]`);
    if (!opener) return;
    const section = sections.find((one) => one.id === opener.dataset.tab);
    select(section || current);
    for (const one of dialog.querySelectorAll('[data-look]')) {
      const now = document.documentElement.getAttribute(`data-wui-${one.dataset.look}`);
      if (one.type === 'radio') one.checked = one.value === now;
      else if (now) one.value = now;
    }
    if (!dialog.open && !('commandForElement' in HTMLButtonElement.prototype)) dialog.showModal();
  }, { capture: true });
  select(current);
  draw();
  return () => {
    stop.abort();
    body.replaceWith(...sections);
    for (const one of sections) {
      one.hidden = false;
      one.removeAttribute('role');
      one.removeAttribute('aria-labelledby');
    }
    head.remove();
    list.remove();
    foot.remove();
    undo();
  };
}
