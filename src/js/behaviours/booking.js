/**
 * data-wui="booking" around a date field and a time field (an input or a select): a month where only days with free times
 * can be chosen, and the free times of the day as buttons. Everything comes from the server at data-src:
 *   ?month=2026-12      { "days": { "2026-12-28": 3 } }        how many times each day has left
 *   ?day=2026-12-28     { "times": ["09:00", "09:30"] }
 * With data-hold="/hold" a chosen time is asked for at once ({ day, time }); a refusal means somebody was faster.
 * data-live="bookings" loads again whenever that live value changes.
 */
import { change, h } from '../shared/dom.js';
import { askServer } from '../shared/ask.js';
import * as live from '../shared/live.js';
import { notify } from '../shared/notify.js';
import { language, t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';

const iso = (date) => `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const parse = (text) => new Date(+text.slice(0, 4), +text.slice(5, 7) - 1, +text.slice(8, 10) || 1);

export function start(box) {
  const date = box.querySelector('input[type="date"]');
  // Not the month and year lists of a calendar that has started on the date field.
  const time = [...box.querySelectorAll('input[type="time"], select')].find((one) => !one.closest('.wui-calendar'));
  const { src, hold } = box.dataset;
  if (!date || !time || !src) return;
  const undo = classes(box, 'wui-booking');
  // The fields keep the answer, out of sight: nobody should land in them with the Tab key.
  const covered = [date, time].map((one) => one.closest('.wui-field') || one).filter((one) => !one.inert);
  covered.forEach((one) => { one.inert = true; });
  let shown = ''; // the day whose times are there
  let month = parse(date.value || iso(new Date()));
  month.setDate(1);
  let days = {};
  let stop = new AbortController();
  const title = h('strong', { 'aria-live': 'polite' });
  const turn = (icon, text, by) => h('button', { type: 'button', class: `wui-button wui-plain wui-square wui-small wui-icon-${icon}`, 'aria-label': text, on: { click: () => { month = new Date(month.getFullYear(), month.getMonth() + by, 1); draw(); load(); } } });
  const back = turn('left', t('previous'), -1);
  const grid = h('div', { class: 'wui-booking-days', role: 'group' });
  const times = h('div', { class: 'wui-booking-times', role: 'radiogroup', 'aria-label': t('times') });
  const status = h('p', { class: 'wui-help', role: 'status' });
  const picture = h('div', { class: 'wui-booking-picture' }, h('div', { class: 'wui-calendar' }, h('div', { class: 'wui-calendar-head' }, back, title, turn('right', t('next'), 1)), grid), h('div', {}, times, status));
  box.append(picture);

  function draw(focus) {
    const words = language();
    title.textContent = month.toLocaleDateString(words, { month: 'long', year: 'numeric' });
    const today = new Date();
    back.disabled = month <= new Date(today.getFullYear(), today.getMonth(), 1);
    const first = ((new Intl.Locale(words).getWeekInfo?.()?.firstDay ?? 1) % 7);
    const names = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + first + i));
    const offset = (month.getDay() - first + 7) % 7;
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const all = Array.from({ length: count }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1));
    const chosen = date.value;
    const target = focus || (all.some((day) => iso(day) === chosen) ? chosen : iso(all.find((day) => days[iso(day)]) || all[0]));
    grid.replaceChildren(...names.map((day) => h('span', { 'aria-hidden': 'true' }, day.toLocaleDateString(words, { weekday: 'short' }))), ...Array.from({ length: offset }, () => h('i')),
      ...all.map((day) => {
        const key = iso(day);
        const left = days[key] || 0;
        return h('button', {
          type: 'button', 'data-day': key, tabindex: key === target ? '0' : '-1', 'aria-pressed': String(key === chosen), 'aria-disabled': left ? null : 'true',
          'data-left': left > 3 ? 'many' : left ? 'few' : null, 'aria-label': `${day.toLocaleDateString(words, { dateStyle: 'full' })}, ${left ? `${left} ${t('free')}` : t('full_')}`
        }, String(day.getDate()));
      }));
    if (focus) grid.querySelector(`[data-day="${focus}"]`)?.focus();
  }

  const failed = (error) => {
    if (error?.name === 'AbortError') return;
    status.textContent = t('notLoaded');
  };
  async function load() {
    stop.abort();
    stop = new AbortController();
    const key = iso(month).slice(0, 7);
    grid.setAttribute('aria-busy', 'true');
    try {
      const data = await askServer(src, { month: key }, { signal: stop.signal });
      if (iso(month).slice(0, 7) !== key) return;
      days = data.days || {};
      draw(grid.contains(document.activeElement) ? document.activeElement.dataset.day : undefined);
      if (date.value) await show(date.value);
      else status.textContent = t('chooseDay');
    } catch (error) {
      failed(error);
    } finally {
      grid.removeAttribute('aria-busy');
    }
  }
  async function show(day) {
    if (day !== shown) times.replaceChildren(); // another day's times must not be pressed while these are on their way
    shown = day;
    times.setAttribute('aria-busy', 'true');
    try {
      const { times: free = [] } = await askServer(src, { day }, { signal: stop.signal });
      if (date.value !== day) return;
      const own = time.value.slice(0, 5);
      if (own && !free.includes(own) && time.dataset.held === `${day} ${own}`) free.push(own); // ours, so nobody else sees it as free
      free.sort();
      times.replaceChildren(...free.map((one) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(one === own), tabindex: one === (free.includes(own) ? own : free[0]) ? '0' : '-1', 'data-time': one, class: 'wui-button wui-line wui-small' }, one)));
      status.textContent = free.length ? '' : t('noTimes');
      if (own && !free.includes(own)) {
        put('');
        status.textContent = t('timeGone');
      }
    } catch (error) {
      if (date.value === day) failed(error);
    } finally {
      if (shown === day) times.removeAttribute('aria-busy');
    }
  }
  function put(value) {
    if (time.localName === 'select' && value && ![...time.options].some((option) => option.value === value)) time.add(new Option(value, value));
    change(time, value);
  }
  async function take(button) {
    const chosen = button.dataset.time;
    const day = date.value;
    times.querySelectorAll('button').forEach((one) => one.setAttribute('aria-checked', String(one === button)));
    if (hold) {
      button.setAttribute('aria-busy', 'true');
      try {
        const http = globalThis.WebLogic?.http;
        if (http) await http.request(hold, { method: 'POST', json: { day, time: chosen }, key: 'wui-hold' });
        else await askServer(hold, { day, time: chosen });
        if (date.value !== day) return; // another day was chosen meanwhile
        time.dataset.held = `${day} ${chosen}`;
      } catch (error) {
        if (error?.name === 'AbortError' || date.value !== day) return;
        notify(error?.problem?.detail || t('timeGone'), { tone: 'warning' });
        put('');
        return show(day);
      } finally {
        button.removeAttribute('aria-busy');
      }
    }
    put(chosen);
    status.textContent = '';
  }

  const events = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: events.signal });
  on(grid, 'click', (event) => {
    const day = event.target.closest('[data-day]');
    if (!day || day.getAttribute('aria-disabled') === 'true') return;
    if (date.value !== day.dataset.day) put('');
    change(date, day.dataset.day);
    draw(day.dataset.day);
    show(day.dataset.day);
  });
  on(grid, 'keydown', (event) => {
    const from = event.target.dataset?.day;
    const side = getComputedStyle(grid).direction === 'rtl' ? -1 : 1;
    const by = { ArrowRight: side, ArrowLeft: -side, ArrowDown: 7, ArrowUp: -7 }[event.key];
    if (!from || !by) return;
    event.preventDefault();
    const to = parse(from);
    to.setDate(to.getDate() + by);
    if (to < new Date(new Date().setHours(0, 0, 0, 0))) return;
    if (to.getMonth() !== month.getMonth()) {
      month = new Date(to.getFullYear(), to.getMonth(), 1);
      draw(iso(to));
      load();
    } else {
      grid.querySelector('[tabindex="0"]').tabIndex = -1;
      const next = grid.querySelector(`[data-day="${iso(to)}"]`);
      next.tabIndex = 0;
      next.focus();
    }
  });
  on(times, 'click', (event) => event.target.closest('[data-time]') && take(event.target.closest('[data-time]')));
  on(times, 'keydown', (event) => {
    const all = [...times.children];
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!by || all.length === 0) return;
    event.preventDefault();
    all[(all.indexOf(document.activeElement) + by + all.length) % all.length].focus();
  });
  date.form?.addEventListener('reset', () => setTimeout(() => {
    times.replaceChildren();
    shown = '';
    draw();
    load();
  }), { signal: events.signal });
  // What is wrong with the hidden fields is said where people look.
  const wrong = new MutationObserver(() => {
    const text = [date, time].filter((one) => one.getAttribute('aria-invalid') === 'true').map((one) => one.closest('.wui-field')?.querySelector('.wui-error')?.textContent.trim()).filter(Boolean).join(' ');
    status.classList.toggle('wui-error', text !== '');
    if (text) status.textContent = text;
  });
  for (const one of [date, time]) wrong.observe(one, { attributes: true, attributeFilter: ['aria-invalid'] });
  const quiet = box.dataset.live ? live.on(box.dataset.live, () => load()) : () => {};
  draw();
  load();
  return () => {
    stop.abort();
    events.abort();
    quiet();
    wrong.disconnect();
    covered.forEach((one) => { one.inert = false; });
    picture.remove();
    undo();
  };
}
