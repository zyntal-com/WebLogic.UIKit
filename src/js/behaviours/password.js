/**
 * data-wui="password" around a password field: a button that shows it, and with data-strength how hard it is to guess
 * (four bars, or data-strength="bar" for one). data-min="12" asks for a length, data-rules lists what is met,
 * data-words="a|b|c|d" words the four levels, data-target="#id" puts the meter elsewhere. Events: wui:score (change
 * detail.score to judge it yourself) and wui:strength when the level changes, with detail { score, level }. data-thresholds
 * ="7,10.5,14.5" moves the levels, and a scorer of your own goes in wui.use(element).scorer = (password) => 0…4.
 * data-input="#field" puts only the meter here and reads a field that stays as it is.
 */
import { forget, keep } from '../shared/component.js';
import { h, keepDrawn } from '../shared/dom.js';
import { wrap } from '../shared/wrap.js';
import { t } from '../shared/text.js';

/** 0 to 4. A hint only; the server decides what it accepts. Length counts most; repeats and runs count for little. */
export function score(text, limits = [7, 10.5, 14.5]) {
  if (!text) return 0;
  const useful = new Set(text).size + Math.max(0, text.length - new Set(text).size) * 0.25;
  const kinds = [/\p{Ll}/u, /\p{Lu}/u, /\d/, /[^\p{L}\d]/u].filter((kind) => kind.test(text)).length;
  const points = useful + (kinds - 1) * 1.5 - (/(?:0123|1234|2345|abcd|qwer|password|kode)/i.test(text) ? 6 : 0);
  return points < limits[0] ? 1 : points < limits[1] ? 2 : points < limits[2] ? 3 : 4;
}
export function start(element) {
  const apart = element.dataset.input ? document.querySelector(element.dataset.input) : null;
  if (element.dataset.input && !apart) return;
  const made = apart ? null : wrap(element, 'input', 'wui-adorn');
  if (!apart && !made) return;
  const holder = made?.box ?? element;
  const input = apart ?? made.control;
  const stop = new AbortController();
  const show = h('button', {
    type: 'button', class: 'wui-button wui-plain wui-neutral wui-square wui-icon-eye', 'aria-label': t('show'), 'aria-pressed': 'false',
    on: { click: () => {
      const visible = input.type === 'password';
      input.type = visible ? 'text' : 'password';
      show.setAttribute('aria-pressed', String(visible));
    } }
  });
  if (!apart) input.after(show);
  let meter = null;
  let rules = null;
  const least = Number(element.dataset.min) || 0;
  const words = element.dataset.words?.split('|') ?? null;
  const one = element.dataset.strength === 'bar';
  const given = (element.dataset.thresholds || '').split(',').map(Number);
  const limits = given.length === 3 && given.every(Number.isFinite) ? given : undefined;
  const LEVELS = ['', 'weak', 'fair', 'good', 'strong'];
  let scorer = null;
  let level = null;
  /** The level of a password: 0 to 4, with its name. */
  const judged = (password) => {
    const short = least > 0 && password.length > 0 && password.length < least;
    const detail = { password, score: short ? 1 : scorer ? scorer(password) : score(password, limits) };
    input.dispatchEvent(new CustomEvent('wui:score', { bubbles: true, detail }));
    const value = Math.min(4, Math.max(0, Math.round(detail.score) || 0));
    return { score: value, level: LEVELS[value], short };
  };
  const asked = [
    [t('ruleLength').replace('{}', String(least || 8)), (text) => text.length >= (least || 8)],
    [t('ruleCase'), (text) => /\p{Ll}/u.test(text) && /\p{Lu}/u.test(text)],
    [t('ruleNumber'), (text) => /\d/.test(text)],
    [t('ruleSymbol'), (text) => /[^\p{L}\d]/u.test(text)]
  ];
  const draw = () => {
    const password = input.value;
    const { score: value, short } = judged(password);
    if (!meter) return;
    meter.dataset.score = value;
    meter.className = `wui-strength${one ? ' wui-strength-bar' : ''} wui-${['neutral', 'danger', 'warning', 'info', 'success'][value]}`;
    const word = value ? words?.[value - 1] ?? t(LEVELS[value]) : '';
    const text = short ? t('tooShort').replace('{}', () => String(least)) : word;
    if (meter.lastChild.textContent !== text) meter.lastChild.textContent = text;
    rules?.forEach(([item, test, state]) => {
      const met = test(password);
      item.classList.toggle('wui-met', met);
      state.textContent = `: ${t(met ? 'met' : 'notMet')}`;
    });
    if (level !== value) {
      level = value;
      input.dispatchEvent(new CustomEvent('wui:strength', { bubbles: true, detail: { score: value, level: LEVELS[value], length: password.length } }));
    }
  };
  if ('strength' in element.dataset || apart) {
    meter = h('div', { class: 'wui-strength' }, one ? h('i') : [h('i'), h('i'), h('i'), h('i')], h('span', { role: 'status' }));
    const target = element.dataset.target && document.querySelector(element.dataset.target);
    if (target) target.append(meter);
    else if (apart) element.append(meter);
    // In a group with a unit beside the field the meter goes under the group, not into its row.
    else (holder.parentElement.classList.contains('wui-group') ? holder.parentElement : holder).after(meter);
    input.addEventListener('input', draw, { signal: stop.signal });
  }
  let checklist = null;
  if ('rules' in element.dataset && meter) {
    rules = asked.map(([label, test]) => {
      const state = h('span', { class: 'wui-sr' });
      return [h('li', {}, label, state), test, state];
    });
    checklist = h('ul', { class: 'wui-rules' }, rules.map(([item]) => item));
    meter.after(checklist);
  }
  if (meter) keepDrawn(element, input, draw, stop.signal);
  const hide = () => { input.type = 'password'; }; // so the browser never keeps it among typed texts
  if (!apart) input.form?.addEventListener('submit', hide, { signal: stop.signal });
  keep(element, 'password', {
    element,
    getStrength: () => { const { score: value, level: name } = judged(input.value); return { score: value, level: name }; },
    evaluate: (password) => { const { score: value, level: name } = judged(String(password)); return { score: value, level: name }; },
    update: draw,
    set scorer(next) { scorer = typeof next === 'function' ? next : null; if (meter) draw(); }
  });
  return () => {
    forget(element, 'password');
    stop.abort();
    show.remove();
    meter?.remove();
    checklist?.remove();
    made?.unwrap();
  };
}
