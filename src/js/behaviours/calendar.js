/**
 * data-wui="calendar" around <input type="date">: a button with our own month. The field stays a real date field: people can
 * type in it, and the browser formats and checks it. On touch screens, and in browsers whose own calendar cannot be kept
 * closed, the button opens the system's picker instead.
 */
import { anchor, change, closeOnLeave, h, id, locked, watchState } from '../shared/dom.js';
import { language, t } from '../shared/text.js';
import { wrap } from '../shared/wrap.js';

const iso = (date) => `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const parse = (text) => {
  const match = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text || '');
  return match ? new Date(+match[1], +match[2] - 1, +match[3]) : null;
};
/** Only engines whose picker icon can be hidden; Firefox opens its own calendar whatever we do. */
const ownCalendar = () => CSS.supports('selector(::-webkit-calendar-picker-indicator)') && !matchMedia('(pointer: coarse)').matches;

export function start(element) {
  const made = wrap(element, 'input[type="date"]', 'wui-date');
  if (!made) return;
  const holder = made.box;
  const input = made.control;
  if (!ownCalendar()) return; // the browser's icon and calendar stay

  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  const name = input.labels?.[0]?.firstChild?.textContent?.trim() || input.getAttribute('aria-label') || '';
  const called = name ? `${t('open')}: ${name}` : t('open');
  const title = h('span', { 'aria-live': 'polite' });
  const body = h('tbody', {});
  const move = (icon, label, months) => h('button', { type: 'button', class: `wui-button wui-plain wui-square wui-small wui-icon-${icon}`, 'aria-label': label, on: { click: () => show(within(new Date(month.getFullYear(), month.getMonth() + months, 1))) } });
  const first = new Intl.Locale(language());
  const firstDay = ((first.getWeekInfo?.() ?? first.weekInfo)?.firstDay ?? 1) % 7;
  const days = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + firstDay + i));
  const table = h('table', {}, h('thead', {}, h('tr', {}, days.map((day) => h('th', { scope: 'col', abbr: day.toLocaleDateString(language(), { weekday: 'long' }) }, day.toLocaleDateString(language(), { weekday: 'short' }))))), body);
  const panel = h('div', { popover: 'auto', id: id('calendar'), class: 'wui-calendar', role: 'dialog', 'aria-label': called },
    h('div', { class: 'wui-calendar-head' }, move('left', t('previous'), -1), title, move('right', t('next'), 1)), table);
  const button = h('button', { type: 'button', class: 'wui-date-button', popovertarget: panel.id, 'aria-label': called });
  holder.append(button, panel);
  anchor(button, panel);

  /** Never a day that cannot be chosen: the focus would have nowhere to go. */
  function within(date) {
    const day = iso(date);
    if (input.min !== '' && day < input.min) return parse(input.min) || date;
    if (input.max !== '' && day > input.max) return parse(input.max) || date;
    return date;
  }

  let month = new Date();
  function show(date, focus = false) {
    month = new Date(date.getFullYear(), date.getMonth(), 1);
    title.textContent = month.toLocaleDateString(language(), { month: 'long', year: 'numeric' });
    const [chosen, today] = [input.value, iso(new Date())];
    const offset = (month.getDay() - firstDay + 7) % 7;
    const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const cells = [...Array(offset).fill(null), ...Array.from({ length }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
    const target = iso(date);
    const rows = [];
    for (let i = 0; i < cells.length; i += 7) {
      rows.push(h('tr', {}, cells.slice(i, i + 7).map((day) => h('td', {}, day && h('button', {
        type: 'button', 'data-day': iso(day), tabindex: iso(day) === target ? '0' : '-1',
        'aria-label': day.toLocaleDateString(language(), { dateStyle: 'full' }), 'aria-current': iso(day) === today ? 'date' : null,
        'aria-pressed': String(iso(day) === chosen), disabled: (input.min !== '' && iso(day) < input.min) || (input.max !== '' && iso(day) > input.max)
      }, String(day.getDate()))))));
    }
    body.replaceChildren(...rows);
    if (focus) body.querySelector(`[data-day="${target}"]`)?.focus();
  }

  on(panel, 'beforetoggle', (event) => event.newState === 'open' && show(within(parse(input.value) || new Date())));
  on(panel, 'toggle', (event) => (event.newState === 'open' ? body.querySelector('[tabindex="0"]')?.focus() : document.activeElement === document.body && button.focus()));
  on(body, 'click', (event) => {
    const day = event.target.closest('[data-day]');
    if (!day) return;
    change(input, day.dataset.day);
    panel.hidePopover();
    button.focus();
  });
  on(body, 'keydown', (event) => {
    const from = parse(event.target.dataset?.day);
    if (!from) return;
    const side = getComputedStyle(panel).direction === 'rtl' ? -1 : 1;
    const step = { ArrowRight: side, ArrowLeft: -side, ArrowDown: 7, ArrowUp: -7, Home: -((from.getDay() - firstDay + 7) % 7), End: 6 - ((from.getDay() - firstDay + 7) % 7) }[event.key];
    const months = { PageDown: event.shiftKey ? 12 : 1, PageUp: event.shiftKey ? -12 : -1 }[event.key];
    if (step === undefined && months === undefined) return;
    event.preventDefault();
    if (step !== undefined) from.setDate(from.getDate() + step);
    else {
      const day = from.getDate();
      from.setDate(1);
      from.setMonth(from.getMonth() + months);
      from.setDate(Math.min(day, new Date(from.getFullYear(), from.getMonth() + 1, 0).getDate()));
    }
    show(within(from), true);
  });
  // The keys that open the browser's own calendar open ours.
  on(input, 'keydown', (event) => {
    if (event.key !== 'F4' && !(event.key === 'ArrowDown' && event.altKey) && event.key !== ' ') return;
    event.preventDefault();
    if (!locked(input)) panel.showPopover();
  });
  const state = () => { button.disabled = locked(input); };
  watchState(input, state, stop.signal);
  const fieldset = input.closest('fieldset');
  if (fieldset) watchState(fieldset, state, stop.signal);
  state();
  closeOnLeave(panel, button, stop.signal);
  return () => {
    stop.abort();
    button.remove();
    panel.remove();
    made.unwrap();
  };
}
