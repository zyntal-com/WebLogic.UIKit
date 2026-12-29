/**
 * data-wui="guide" around a form: one question at a time, as a conversation. The form stays an ordinary form (WebLogic's
 * {form:…} as it is): its rules, its errors and its sending are its own. Templates say how to ask:
 *
 *   <div data-wui="guide" data-remember="welcome">
 *     <template data-step="hello"><h2>Welcome aboard</h2><p>Six short questions.</p></template>
 *     <template data-for="FirstName"><h2>What should we call you?</h2></template>
 *     <template data-for="ShopName" data-check="/welcome/check"><h2>Hello <b data-answer="FirstName"></b>! And your shop?</h2></template>
 *     <template data-for="Postcode City" data-lookup="/welcome/postcode">…</template>
 *     <template data-for="Cooling" data-when="Sells=food">…</template>
 *     {form:welcome}
 *   </div>
 *
 * data-check    asks the server while somebody types (?field=&value=): { ok, message, suggestions }
 * data-lookup   sends the step's first field and fills others with the answer: { values: { City: "…" }, message }
 * data-when     asks only when an earlier answer fits: "Sells=food|drink", "Members>10", "Sells!=food"
 * data-booking  a calendar with free times from the server (see booking.js), with data-hold and data-live
 * On a <dialog> it is a window over the page, which goes out of focus behind it: <dialog data-wui="guide" id="setup">, opened like any
 * dialog (<button commandfor="setup" command="show-modal">). Written as <dialog open> it comes by itself; data-once="setup" does that only the
 * first time in this browser, data-must takes the way out away, and data-look="bare" lets the questions float without a box.
 *
 * Fields without a template get a step of their own. The last step shows all answers, each with a way back to it.
 * What is written is kept in this browser until it is sent (data-remember), never passwords.
 */
import { h, id } from '../shared/dom.js';
import { askServer, calm } from '../shared/ask.js';
import { celebrate } from '../shared/celebrate.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';

// A password that is being shown is a text field for that moment: it is known by where it stands, not only by its type.
const PRIVATE = 'input[type="password"], [data-wui="password"] input, input[data-wui="password"], [autocomplete$="password"], [autocomplete^="cc-"], [autocomplete="one-time-code"]';
const SECRET = `${PRIVATE}, input[type="file"], input[type="hidden"]`;

export function start(box) {
  const form = box.querySelector('form');
  if (!form) return;
  const isWindow = box.localName === 'dialog';
  const undo = classes(box, 'wui-guide', isWindow && 'wui-dialog');
  const key = box.dataset.remember && `wui-guide-${box.dataset.remember}`;
  const controls = (name) => [...form.elements].filter((one) => one.name === name && one.type !== 'hidden');
  /** A repeater is one question, with all its lines and buttons. */
  const REPEATER = '[data-wl-repeater]';
  const outermost = (field) => {
    let whole = field;
    for (let up = field?.closest(REPEATER); up && form.contains(up); up = up.parentElement.closest(REPEATER)) whole = up;
    return whole;
  };
  const fieldOf = (name) => outermost(controls(name)[0]?.closest('[data-wl-field], .wui-field, fieldset') || form.querySelector(`[data-wl-repeater="${CSS.escape(name)}"]`)) || null;
  /** Files that were sent ahead have left their field; a hidden one holds their ticket. */
  const files = (name) => [...[...form.elements].filter((one) => one.name === `${name}__parts`), ...(controls(name)[0]?.files || [])];
  const summary = form.querySelector('[data-wl-form-summary]');
  const actions = form.querySelector('.wui-actions') || form.querySelector('[type="submit"]')?.parentElement;

  let gone = new Set(); // names of questions that are not asked: what they once said does not count
  /** An answer in words, for the texts and the last step. */
  function said(name) {
    const all = controls(name);
    const field = fieldOf(name);
    if (field?.matches(REPEATER)) return [...field.querySelectorAll('[data-wl-repeater-item]')].map((item) => [...item.querySelectorAll('input, select, textarea')].filter((one) => one.name && !one.matches(SECRET) && !['checkbox', 'radio'].includes(one.type) && one.value).map((one) => (one.localName === 'select' ? one.selectedOptions[0]?.label : one.value)).join(' · ')).filter(Boolean).join('\n');
    if (all.length === 0 || gone.has(name)) return '';
    if (all[0].matches(PRIVATE)) return all[0].value && '••••••';
    if (all[0].type === 'file') return [...field.querySelectorAll('.wui-files li:not(.wui-danger) > span:first-child')].map((one) => one.textContent).join(', ') || [...all[0].files].map((one) => one.name).join(', ');
    const label = (one) => one.closest('label')?.textContent.trim() || one.labels?.[0]?.textContent.replace('*', '').trim() || one.value;
    if (all[0].type === 'radio' || (all[0].type === 'checkbox' && all.length > 1)) return all.filter((one) => one.checked).map(label).join(', ');
    if (all[0].type === 'checkbox') return t(all[0].checked ? 'yes' : 'no');
    if (all[0].localName === 'select') return [...all[0].selectedOptions].filter((one) => one.value).map((one) => one.label).join(', ');
    if (all[0].type === 'date' && all[0].value) return new Date(`${all[0].value}T12:00`).toLocaleDateString(document.documentElement.lang || undefined, { dateStyle: 'full' });
    return all[0].value;
  }
  const raw = (name) => (gone.has(name) ? [] : controls(name)).filter((one) => !['radio', 'checkbox'].includes(one.type) || one.checked).flatMap((one) => (one.localName === 'select' ? [...one.selectedOptions].map((option) => option.value) : one.value));
  function fits(rule) {
    const [, name, sign, wanted] = /^\s*([\w.[\]-]+)\s*(!=|>=|<=|=|>|<)\s*(.*?)\s*$/.exec(rule) || [];
    if (!name) return true;
    const values = raw(name);
    if (sign === '=' || sign === '!=') return wanted.split('|').some((one) => values.includes(one)) === (sign === '=');
    if (!values[0]) return false;
    const [a, b] = [Number(values[0]), Number(wanted)];
    return sign === '>' ? a > b : sign === '<' ? a < b : sign === '>=' ? a >= b : a <= b;
  }

  // ── The steps: from the templates, then whatever they left ──
  const steps = [];
  const used = new Set();
  const undoSteps = [];
  const stage = h('div', { class: 'wui-guide-steps' });
  form.prepend(stage);
  function step({ template, names = [], node }) {
    const fields = names.map(fieldOf).filter((one) => one && !used.has(one));
    fields.forEach((one) => used.add(one));
    const words = template ? template.content.cloneNode(true) : null;
    const holder = h('div', { class: 'wui-guide-fields' });
    for (const field of fields) {
      const mark = document.createComment('');
      field.before(mark);
      undoSteps.push(() => mark.replaceWith(field));
      holder.append(field);
      if (words?.querySelector('h1, h2, h3') && fields.length === 1) field.classList.add('wui-guide-asked');
    }
    const section = h('section', { class: 'wui-guide-step', id: id('step'), tabindex: '-1', hidden: true }, words && h('div', { class: 'wui-guide-words' }, words), holder, node);
    const heading = section.querySelector('h1, h2, h3');
    if (heading) {
      heading.id ||= id('question');
      section.setAttribute('aria-labelledby', heading.id);
    }
    stage.append(section);
    const [asked] = fields.length === 1 && !fields[0].matches(REPEATER) ? controls(names[0]) : [];
    if (heading && asked) asked.setAttribute('aria-describedby', `${heading.id} ${asked.getAttribute('aria-describedby') || ''}`.trim());
    const one = { section, names, fields, holder, when: template?.dataset.when, ...template?.dataset };
    steps.push(one);
    return one;
  }
  const templates = [...box.querySelectorAll(':scope > template')];
  for (const template of templates) step({ template, names: (template.dataset.for || '').split(' ').filter(Boolean) });
  for (const inner of [...form.querySelectorAll('[data-wl-field], .wui-field')]) {
    const field = outermost(inner);
    if ([...used].some((one) => one === field || one.contains(field) || field.contains(one)) || field.closest('[hidden]')) continue;
    const name = field.dataset.wlRepeater || field.querySelector('[name]')?.name;
    if (name) step({ names: [name] });
  }
  const answers = h('dl', { class: 'wui-guide-answers' });
  const last = step({ node: h('div', {}, h('h2', {}, box.dataset.last || t('allRight')), answers) });
  if (summary) last.section.append(summary);

  // ── The frame: how far, back, on ──
  const bar = h('progress', { class: 'wui-progress', max: '1', value: '0', 'aria-label': t('howFar') });
  const back = h('button', { type: 'button', class: 'wui-button wui-plain wui-neutral wui-icon-left', on: { click: () => go(-1) } }, t('goBack'));
  const next = h('button', { type: 'button', class: 'wui-button', on: { click: () => go(1) } }, t('goNext'));
  const hint = h('small', { class: 'wui-muted wui-guide-hint' }, t('enterHint'));
  const again = h('button', { type: 'button', class: 'wui-button wui-plain wui-neutral wui-small', hidden: true, on: { click: forget } }, t('startOver'));
  const status = h('p', { class: 'wui-sr', role: 'status' });
  const foot = h('div', { class: 'wui-guide-foot' }, back, next, hint, again);
  box.prepend(bar);
  stage.after(foot, status);
  if (actions) actions.hidden = true;

  let at = 0;
  /** In order: a question that is not asked has no answer for the ones after it. */
  function open() {
    gone = new Set();
    return steps.filter((one) => {
      const asked = !one.when || one.when.split('&').every(fits);
      if (!asked) one.names.forEach((name) => gone.add(name));
      return asked;
    });
  }
  /** Fields of steps that are not asked are not sent either. */
  function skip() {
    const asked = new Set(open());
    for (const one of steps) for (const field of one.fields) for (const control of field.querySelectorAll('input, select, textarea')) {
      if (!asked.has(one) && !control.disabled) { control.disabled = true; control.dataset.skipped = ''; }
      else if (asked.has(one) && 'skipped' in control.dataset) { control.disabled = false; delete control.dataset.skipped; }
    }
  }

  function show(index, { way = 1, quiet = false } = {}) {
    skip();
    const all = open();
    at = Math.min(all.length - 1, Math.max(0, index));
    const now = all[at];
    for (const one of steps) {
      one.section.hidden = one !== now;
      delete one.section.dataset.way;
    }
    now.section.dataset.way = way < 0 ? 'back' : 'on';
    // Texts that use what was said before.
    now.section.querySelectorAll('[data-answer]').forEach((one) => {
      const several = controls(one.dataset.answer).length > 1; // of several choices the first is enough
      const text = said(one.dataset.answer);
      one.textContent = (several ? text.split(', ')[0] : text) || one.dataset.else || '';
    });
    const end = now === last;
    if (end) review();
    bar.value = all.length > 1 ? at / (all.length - 1) : 1;
    back.hidden = at === 0;
    next.textContent = end ? box.dataset.send || actions?.querySelector('[type="submit"]')?.textContent.trim() || t('sendIt') : at === 0 && now.fields.length === 0 ? box.dataset.begin || t('begin') : t('goNext');
    hint.hidden = end || now.fields.length === 0;
    now.arrive?.();
    if (isWindow) box.setAttribute('aria-labelledby', now.section.getAttribute('aria-labelledby') || now.section.id);
    if (quiet) return;
    const first = now.holder.querySelector('[data-day][tabindex="0"]') || [...now.holder.querySelectorAll('input, select, textarea, button')].find((one) => !one.disabled && one.checkVisibility() && one.tabIndex >= 0 && one.type !== 'hidden' && !one.closest('[inert]') && !now.booking);
    (first && matchMedia('(pointer: fine)').matches ? first : now.section).focus({ preventScroll: true });
    if (isWindow) stage.scrollTop = 0;
    else if (box.getBoundingClientRect().top < 0) box.scrollIntoView({ block: 'start' });
    status.textContent = `${at + 1} / ${all.length}`;
    save();
  }

  function review() {
    answers.replaceChildren(...open().flatMap((one, i) => one.names.map((name) => {
      const text = said(name);
      const field = fieldOf(name);
      const label = field?.querySelector('label, legend')?.textContent.replace('*', '').trim() || name;
      return text === '' && one.names.length > 1 ? null : h('div', {}, h('dt', {}, label), h('dd', {}, text || '–'), h('button', { type: 'button', class: 'wui-button wui-plain wui-small', 'aria-label': `${t('change')}: ${label}`, on: { click: () => { returning = true; show(i, { way: -1 }); } } }, t('change')));
    })).filter(Boolean));
  }
  let returning = false; // came from the last step to change one answer: go back to it afterwards

  // ── Asking the server ──
  for (const one of steps) {
    const [first] = one.names;
    if (!first) continue;
    const control = controls(first)[0];
    if (!control) continue;
    if (one.check || one.lookup) {
      const note = h('p', { class: 'wui-guide-note', role: 'status' });
      const offers = h('div', { class: 'wui-chips', hidden: true });
      one.holder.append(note, offers);
      const tell = one.tell = (state, text = '', suggestions = []) => {
        one.state = state;
        note.dataset.state = state;
        note.textContent = text;
        offers.hidden = suggestions.length === 0;
        offers.replaceChildren(...suggestions.slice(0, 5).map((text_) => h('button', { type: 'button', class: 'wui-chip', on: { click: () => {
          control.value = String(text_);
          control.dispatchEvent(new Event('input', { bubbles: true }));
          control.focus();
        } } }, String(text_))));
      };
      const ask = async (signal, value) => {
        try {
          const answer = one.check ? await askServer(one.check, { field: first, value }, { signal, keep: 20 }) : await askServer(one.lookup, { [first]: value }, { signal, keep: 300 });
          if (signal.aborted) return;
          if (answer.values) for (const [name, found] of Object.entries(answer.values)) {
            const target = controls(name)[0] || controls([...form.elements].find((one) => one.name?.toLowerCase() === name.toLowerCase())?.name)[0]; // JSON often has small first letters
            if (!target || target === control || ('typed' in target.dataset && target.value)) continue; // what somebody wrote is not written over
            target.value = String(found);
            target.dispatchEvent(new Event('change', { bubbles: true }));
          }
          tell(answer.ok === false ? 'no' : 'yes', answer.message, answer.suggestions);
        } catch (error) {
          if (signal.aborted || error?.name === 'AbortError') return;
          tell('unknown', ''); // the server decides when the form is sent; a lost question must not stop anybody
        } finally {
          if (!signal.aborted) one.answered?.();
        }
      };
      const later = calm(ask);
      one.begin = () => {
        const value = control.value.trim();
        if (value === '' || !control.checkValidity()) {
          later.cancel();
          return tell('idle');
        }
        tell('asking', t('checking'));
        later(value);
      };
      control.addEventListener('input', one.begin);
      control.addEventListener('change', () => one.state === undefined && one.begin());
    }
    for (const name of one.names) controls(name)[0]?.addEventListener('input', (event) => event.isTrusted && (event.target.dataset.typed = ''));
    if (one.booking) {
      one.holder.dataset.src = one.booking;
      if (one.hold) one.holder.dataset.hold = one.hold;
      if (one.live) one.holder.dataset.live = one.live;
      one.arrive = () => { one.holder.dataset.wui = 'booking'; }; // asked for when it is needed, so the times are fresh
    }
  }

  // ── Going on ──
  function problems(one) {
    const errors = {};
    for (const name of one.names) {
      if (fieldOf(name)?.matches(REPEATER)) {
        for (const control of fieldOf(name).querySelectorAll('input, select, textarea')) {
          if (control.name && !control.disabled && !control.validity.valid) errors[control.name] = control.validationMessage;
        }
        continue;
      }
      const all = controls(name).filter((control) => !control.disabled);
      if (all.length === 0) continue;
      const required = all[0].required || all[0].getAttribute('aria-required') === 'true' || Boolean(fieldOf(name)?.querySelector('.wui-required'));
      const label = fieldOf(name)?.querySelector('label, legend')?.textContent.replace('*', '').trim() || name;
      const isFile = all[0].type === 'file';
      const nothing = isFile ? files(name).length === 0 && !fieldOf(name).querySelector('.wui-files li:not(.wui-danger)') : raw(name).every((value) => value === '');
      if (required && nothing) errors[name] = `${label}: ${t('needed')}`;
      else if (!all[0].validity.valid && !isFile) errors[name] = all[0].validationMessage;
    }
    return errors;
  }
  function complain(errors) {
    const wl = globalThis.WebLogic;
    for (const [name, text] of Object.entries(errors)) {
      if (wl?.ui?.fieldError) wl.ui.fieldError(form, name, text);
      else controls(name)[0].setAttribute('aria-invalid', String(Boolean(text)));
    }
  }
  async function go(way) {
    const all = open();
    const now = all[at];
    if (way < 0) return show(at - 1, { way });
    if (now === last) return form.requestSubmit(actions?.querySelector('[type="submit"]') || undefined);
    const errors = problems(now);
    complain(Object.fromEntries(now.names.map((name) => [name, errors[name] || null])));
    if (Object.keys(errors).length) {
      const wrong = controls(Object.keys(errors)[0])[0];
      (wrong.closest('[inert]') ? now.holder.querySelector('[data-day][tabindex="0"]') : wrong)?.focus();
      return shake(now);
    }
    // Not past a question the server has not answered; but not longer than a moment either.
    if (now.state === undefined && now.begin && controls(now.names[0])[0].value) now.begin();
    if (now.state === 'asking') {
      next.setAttribute('aria-busy', 'true');
      await Promise.race([new Promise((resolve) => { now.answered = resolve; }), new Promise((resolve) => setTimeout(resolve, 4000))]);
      next.removeAttribute('aria-busy');
    }
    if (now.state === 'no') {
      controls(now.names[0])[0].focus();
      return shake(now);
    }
    if (open()[at] !== now) return;
    if (returning) {
      returning = false;
      const rest = open();
      const missing = rest.findIndex((one) => Object.keys(problems(one)).length); // the change may have opened a new question
      return show(missing >= 0 ? missing : rest.length - 1);
    }
    show(at + 1);
  }
  function shake(one) {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) one.holder.animate([0, -7, 6, -4, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 260 });
  }

  const stop = new AbortController();
  const on = (target, type, handler, more = {}) => target.addEventListener(type, handler, { signal: stop.signal, ...more });
  on(form, 'keydown', (event) => {
    if (event.key !== 'Enter' || event.defaultPrevented || event.isComposing || event.target.closest('button, textarea, a, [role="combobox"][aria-expanded="true"]')) return;
    event.preventDefault();
    go(1);
  });
  // One choice is an answer: go on by itself, but only for a pointer. With the keys people look through the choices first.
  on(form, 'click', (event) => {
    const now = open()[at];
    if (event.detail && event.target.matches('input[type="radio"]') && now?.names.length === 1 && now.fields.length) setTimeout(() => open()[at] === now && go(1), 350);
  });
  on(form, 'change', () => { skip(); save(); });
  // Refused by the server: to the first question with an error.
  const refused = new MutationObserver(() => {
    const wrong = form.querySelector('[aria-invalid="true"]');
    const index = wrong && open().findIndex((one) => one.section.contains(wrong));
    if (index >= 0 && open()[at] === last) {
      returning = true;
      show(index, { way: -1 });
    }
  });
  refused.observe(form, { subtree: true, attributes: true, attributeFilter: ['aria-invalid'] });
  let sent = false;
  // Sent is done with: what the page changes afterwards (a calendar that loads again and finds the time taken, by this very
  // form) must not be kept anew. Somebody who writes again is.
  let kept = true;
  on(form, 'input', (event) => event.isTrusted && (kept = true));
  // Without WebLogic's client the page is simply sent: what was kept has done its work.
  on(form, 'submit', (event) => !event.defaultPrevented && !globalThis.WebLogic && forgetKept());
  on(form, 'wl:form-success', () => {
    sent = true;
    kept = false;
    forgetKept();
    celebrate(next);
    if (isWindow) setTimeout(() => box.close('sent'), 1200);
  });

  // ── As a window ──
  if (isWindow) {
    const must = 'must' in box.dataset;
    const once = box.dataset.once && `wui-seen-${box.dataset.once}`;
    const seen = () => {
      try {
        return Boolean(once && localStorage.getItem(once));
      } catch {
        return false;
      }
    };
    const leave = h('button', { type: 'button', class: 'wui-close wui-guide-leave', 'aria-label': t('close'), hidden: must, on: { click: () => box.close() } });
    box.prepend(leave);
    undoSteps.push(() => leave.remove());
    if (must) {
      on(box, 'cancel', (event) => event.target === box && event.preventDefault());
      // On the document: just after opening the keyboard is not in the window yet. A list that is open inside may still close.
      on(document, 'keydown', (event) => event.key === 'Escape' && box.open && !box.querySelector(':popover-open') && event.preventDefault(), { capture: true });
    }
    on(box, 'close', (event) => {
      if (event.target !== box || box.open) return; // open: only made modal, below
      if (must && !sent) return void box.showModal(); // browsers let a second Escape through
      try {
        if (once) localStorage.setItem(once, '1');
      } catch { /* private window */ }
    });
    on(box, 'toggle', (event) => event.target === box && event.newState === 'open' && show(at)); // brings the focus to the question
    if (box.open) {
      box.close();
      if (!seen()) {
        box.showModal();
        setTimeout(() => show(at)); // when this has started
      }
    }
  }

  // ── Kept until it is sent ──
  function save() {
    if (!key || !kept) return;
    const values = {};
    for (const one of form.elements) {
      if (!one.name || one.matches(SECRET) || one.name.startsWith('__')) continue;
      if (one.type === 'radio' || one.type === 'checkbox') { values[one.name] ||= []; if (one.checked) values[one.name].push(one.value); } else if (one.localName === 'select') values[one.name] = [...one.selectedOptions].map((option) => option.value);
      else values[one.name] = [one.value]; // also an emptied one: it must not come back filled
    }
    try {
      localStorage.setItem(key, JSON.stringify({ at, values, day: Date.now() }));
    } catch { /* private window */ }
  }
  function forgetKept() {
    try {
      if (key) localStorage.removeItem(key);
    } catch { /* private window */ }
  }
  function forget() {
    forgetKept();
    form.reset();
    steps.forEach((one) => {
      one.tell?.('idle');
      one.state = undefined;
    });
    again.hidden = true;
    returning = false;
    show(0, { way: -1 });
  }
  function restore() {
    let kept = null;
    try {
      kept = key && JSON.parse(localStorage.getItem(key));
    } catch { /* nothing kept */ }
    if (!kept || !kept.values || Date.now() - kept.day > 14 * 864e5) return 0;
    for (const [name, values] of Object.entries(kept.values)) for (const one of controls(name)) {
      if (one.type === 'radio' || one.type === 'checkbox') one.checked = values.includes(one.value);
      else if (one.localName === 'select') for (const option of one.options) option.selected = values.includes(option.value);
      else one.value = values[0] ?? '';
      one.dispatchEvent(new Event('wui:refresh', { bubbles: true }));
      if (one.value) one.dataset.typed = '';
    }
    return Number(kept.at) || 0;
  }
  const from = restore();
  again.hidden = from === 0;
  show(from, { quiet: true });
  return () => {
    stop.abort();
    refused.disconnect();
    undoSteps.reverse().forEach((put) => put());
    if (summary) form.prepend(summary);
    for (const one of form.querySelectorAll('[data-skipped]')) { one.disabled = false; delete one.dataset.skipped; }
    [bar, stage, foot, status].forEach((one) => one.remove());
    if (actions) actions.hidden = false;
    undo();
  };
}
