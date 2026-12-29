/**
 * data-wui="calendar" around <input type="date">: a button with our own month. The field stays a real date field: people can
 * type in it, and the browser formats and checks it. On touch screens, and in browsers whose own calendar cannot be kept
 * closed, the button opens the system's picker instead.
 *
 * Around two date fields it chooses a range (each posts its own name). data-multiple on a text field chooses several days,
 * written as "2027-01-02, 2027-01-05". data-inline shows the calendar on the page, data-months="2" several months,
 * data-first="0" (Sunday) to "6" the first weekday, data-off and data-off-days days that cannot be chosen, data-actions
 * the buttons Today and Clear. Under 36rem one month is shown, whatever was asked.
 * data-range on one text field chooses a range in it, written "2027-01-02 – 2027-01-09". data-locale="da-DK" words this
 * field, data-display="#id" shows what is chosen there as words (data-format: full, long, medium or short),
 * data-wui-placement says where it opens, data-theme and data-scheme give the panel a look of its own, and data-own uses
 * our calendar where the system's picker would come instead. wui:show, wui:shown, wui:hide, wui:hidden, and wui:change
 * with detail { dates }.
 */
import { fire, forget, keep, settled } from '../shared/component.js';
import { keepInView } from '../shared/place.js';
import { anchor, change, closeOnLeave, h, id, keepDrawn, locked, watchState } from '../shared/dom.js';
import { language, t } from '../shared/text.js';
import { wrap } from '../shared/wrap.js';

const iso = (date) => `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const parse = (text) => {
  const match = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text || '');
  if (!match) return null;
  const date = new Date(+match[1], +match[2] - 1, +match[3]);
  return iso(date) === text ? date : null;
};
const list = (text) => (text || '').split(/[\s,;–]+/).filter((word) => word && word !== '-');
/** Only engines whose picker icon can be hidden; Firefox opens its own calendar whatever we do. */
const ownCalendar = () => CSS.supports('selector(::-webkit-calendar-picker-indicator)') && !matchMedia('(pointer: coarse)').matches;
const shift = (date, months) => {
  const day = date.getDate();
  const to = new Date(date.getFullYear(), date.getMonth() + months, 1);
  to.setDate(Math.min(day, new Date(to.getFullYear(), to.getMonth() + 1, 0).getDate()));
  return to;
};

export function start(element) {
  const multiple = 'multiple' in element.dataset;
  const inline = 'inline' in element.dataset;
  const joined = !multiple && 'range' in element.dataset; // a range written in one text field
  const text = multiple || joined;
  const selector = text ? 'input' : 'input[type="date"]';
  const inputs = element.matches(selector) ? [element] : [...element.querySelectorAll(selector)].slice(0, text ? 1 : 2);
  if (!inputs.length) return;
  const range = joined || inputs.length === 2;
  const asked = Math.min(12, Math.max(1, Math.trunc(Number(element.dataset.months)) || 1));
  const narrow = matchMedia('(width < 36rem)');
  let months = narrow.matches ? 1 : asked;

  // Each field gets a box of its own, for its button.
  const undo = [];
  const boxes = inputs.map((input) => {
    if (input === element) {
      const made = wrap(element, selector, 'wui-date');
      undo.push(made.unwrap);
      return made.box;
    }
    let box = input.parentElement;
    if (!box.classList.contains('wui-date')) {
      if (box === element && !range) {
        box.classList.add('wui-date');
        undo.push(() => element.classList.remove('wui-date'));
      } else {
        box = h('div', { class: 'wui-date' });
        input.replaceWith(box);
        box.append(input);
        undo.push(() => box.replaceWith(...box.childNodes));
      }
    }
    return box;
  });
  if (!ownCalendar() && !inline && !text && asked === 1 && !('own' in element.dataset)) return () => undo.forEach((run) => run()); // the browser's icon and calendar stay

  const [input] = inputs;
  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  const nameOf = (field) => field.labels?.[0]?.firstChild?.textContent?.trim() || field.getAttribute('aria-label') || '';
  const called = (field) => (nameOf(field) ? `${t('open')}: ${nameOf(field)}` : t('open'));
  const offDates = new Set(list(element.dataset.off));
  const offDays = new Set(list(element.dataset.offDays).map(Number));
  let tongue = language();
  try {
    if (element.dataset.locale) tongue = Intl.getCanonicalLocales(element.dataset.locale)[0] ?? tongue;
  } catch {
    console.warn(`wui: "${element.dataset.locale}" is not a locale.`, element);
  }
  const locale = new Intl.Locale(tongue);
  const usual = Number((locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay ?? 1);
  const given = element.dataset.first ? Number(element.dataset.first) : NaN;
  const firstDay = (Number.isInteger(given) && given >= 0 ? given : usual) % 7;
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2023, 0, 1 + firstDay + i));

  const move = (icon, label, by) => h('button', { type: 'button', class: `wui-button wui-plain wui-square wui-small wui-icon-${icon}`, 'aria-label': label, on: { click: () => { cursor = within(shift(cursor, by)); view = first(cursor); draw(); } } });
  // Ours, not the form's: a form that acts on a change of its selects (data-wl-filter) must not hear of them.
  const monthChoice = h('select', { form: 'wui-none', class: 'wui-input wui-calendar-month', 'aria-label': t('month') },
    Array.from({ length: 12 }, (_, i) => h('option', { value: i }, new Date(2023, i, 1).toLocaleDateString(tongue, { month: 'long' }))));
  const yearChoice = h('select', { form: 'wui-none', class: 'wui-input wui-calendar-year', 'aria-label': t('year') });
  const status = h('div', { class: 'wui-sr', role: 'status' });
  const grids = h('div', { class: 'wui-calendar-months' });
  const actions = 'actions' in element.dataset && h('div', { class: 'wui-calendar-actions' },
    h('button', { type: 'button', class: 'wui-button wui-plain wui-small', 'data-today': true }, t('today')),
    h('button', { type: 'button', class: 'wui-button wui-plain wui-neutral wui-small', 'data-clear': true }, t('clear')));
  const panel = h('div', { id: id('calendar'), class: `wui-calendar${inline ? ' wui-calendar-inline' : ''}`, popover: inline ? null : 'auto', role: inline ? 'group' : 'dialog', 'aria-label': inline ? (nameOf(input) || t('open')) : called(input), 'data-wui-theme': element.dataset.theme || null, 'data-wui-scheme': element.dataset.scheme || null, 'data-wui-place': inline ? null : element.dataset.wuiPlacement || null },
    h('div', { class: 'wui-calendar-head' }, move('left', t('previous'), -1), h('div', { class: 'wui-calendar-title' }, monthChoice, yearChoice), move('right', t('next'), 1)),
    grids, actions, status);
  const buttons = inline ? [] : inputs.map((field, i) => {
    const button = h('button', { type: 'button', class: 'wui-date-button', popovertarget: panel.id, 'aria-label': called(field) });
    boxes[i].append(button);
    return button;
  });
  (range ? element : boxes[0]).append(panel);
  const places = buttons.map((button) => anchor(button, panel));
  let opener = 0; // the field whose button or key opened the calendar

  const values = () => {
    if (multiple) return list(input.value).filter(parse);
    if (!joined) return inputs.map((field) => field.value);
    const [a = '', b = ''] = list(input.value).filter(parse);
    return [a, b];
  };
  const min = () => input.min || '';
  const max = () => inputs.at(-1).max || '';
  const beyond = (day) => (min() !== '' && day < min()) || (max() !== '' && day > max());
  const off = (date) => offDays.has(date.getDay()) || offDates.has(iso(date));
  const first = (date) => new Date(date.getFullYear(), date.getMonth(), 1);

  /** Never a day outside the limits: the focus would have nowhere to go. */
  function within(date) {
    const day = iso(date);
    if (min() !== '' && day < min()) return parse(min()) || date;
    if (max() !== '' && day > max()) return parse(max()) || date;
    return date;
  }

  let cursor = new Date(); // the day the keys are on
  let view = first(cursor); // the first month shown

  function years() {
    const now = view.getFullYear();
    const from = parse(min())?.getFullYear() ?? Math.min(now, new Date().getFullYear()) - 100;
    const to = parse(max())?.getFullYear() ?? Math.max(now, new Date().getFullYear()) + 20;
    if (yearChoice.dataset.span !== `${from}-${to}`) {
      yearChoice.dataset.span = `${from}-${to}`;
      yearChoice.replaceChildren(...Array.from({ length: Math.max(1, to - from + 1) }, (_, i) => h('option', { value: from + i }, String(from + i))));
    }
  }

  function month(at) {
    const chosen = values();
    const set = new Set(chosen.filter(Boolean));
    const [today, target] = [iso(new Date()), iso(cursor)];
    const [from, to] = range ? chosen : ['', ''];
    const offset = (at.getDay() - firstDay + 7) % 7;
    const length = new Date(at.getFullYear(), at.getMonth() + 1, 0).getDate();
    const cells = [...Array(offset).fill(null), ...Array.from({ length }, (_, i) => new Date(at.getFullYear(), at.getMonth(), i + 1))];
    const rows = [];
    for (let i = 0; i < cells.length; i += 7) {
      rows.push(h('tr', {}, cells.slice(i, i + 7).map((day) => {
        if (!day) return h('td', {});
        const key = iso(day);
        return h('td', { class: range && from && to && key > from && key < to ? 'wui-between-days' : null }, h('button', {
          type: 'button', 'data-day': key, tabindex: key === target ? '0' : '-1',
          'aria-label': day.toLocaleDateString(tongue, { dateStyle: 'full' }), 'aria-current': key === today ? 'date' : null,
          'aria-pressed': String(set.has(key)), 'aria-disabled': off(day) ? 'true' : null, disabled: beyond(key)
        }, String(day.getDate())));
      })));
    }
    const title = at.toLocaleDateString(tongue, { month: 'long', year: 'numeric' });
    return h('div', { class: 'wui-calendar-one' },
      months > 1 ? h('div', { class: 'wui-calendar-name', 'aria-hidden': 'true' }, title) : null,
      h('table', { class: 'wui-days', 'aria-label': title },
        h('thead', {}, h('tr', {}, weekdays.map((day) => h('th', { scope: 'col', abbr: day.toLocaleDateString(tongue, { weekday: 'long' }) }, day.toLocaleDateString(tongue, { weekday: 'short' }))))),
        h('tbody', {}, rows)));
  }

  function draw(focus = false) {
    years();
    monthChoice.value = String(view.getMonth());
    yearChoice.value = String(view.getFullYear());
    grids.replaceChildren(...Array.from({ length: months }, (_, i) => month(shift(view, i))));
    if (focus) grids.querySelector(`[data-day="${iso(cursor)}"]`)?.focus();
  }

  /** The month of the day is brought into view. */
  function goto(date, focus) {
    cursor = date;
    const apart = (date.getFullYear() - view.getFullYear()) * 12 + date.getMonth() - view.getMonth();
    if (apart < 0) view = first(date);
    else if (apart >= months) view = shift(first(date), 1 - months);
    draw(focus);
  }

  /** What typing cannot be stopped from: a day that is off, or an end before the start. */
  function judge() {
    const chosen = values();
    inputs.forEach((field, i) => {
      const days = multiple ? chosen : [chosen[i]];
      const typed = text ? list(field.value) : [];
      const all = joined ? chosen : days;
      const wrong = typed.some((day) => !parse(day)) || (joined && typed.length > 2) || all.some((day) => parse(day) && (off(parse(day)) || (text && beyond(day))));
      const last = joined ? 0 : 1;
      field.setCustomValidity(wrong ? t('dayOff') : i === last && chosen[0] && chosen[1] && chosen[1] < chosen[0] && !multiple ? t('endFirst') : '');
    });
  }

  const done = () => {
    if (inline) return;
    panel.hidePopover();
    buttons[opener].focus();
  };

  function pick(day) {
    if (multiple) {
      const set = new Set(values());
      if (!set.delete(day)) set.add(day);
      change(input, [...set].sort().join(', '));
    } else if (range) {
      const [from, to] = values();
      const [a, b] = inputs;
      if (!from || to || day < from) {
        if (joined) change(a, day);
        else {
          change(a, day);
          change(b, '');
        }
        status.textContent = t('chooseEnd');
      } else {
        if (joined) change(a, `${from} – ${day}`);
        else change(b, day);
        judge();
        draw();
        return done();
      }
    } else {
      change(input, day);
      judge();
      return inline ? goto(parse(day), true) : done();
    }
    judge();
    goto(parse(day), true);
  }

  const start_ = (i) => within(parse(values()[i] || values()[0]) || new Date());
  if (!inline) {
    on(panel, 'beforetoggle', (event) => {
      // Opening can be refused; a press elsewhere closes it whatever anybody says.
      const opening = event.newState === 'open';
      if (!fire(element, opening ? 'show' : 'hide', { kind: 'calendar', panel }, opening)) return event.preventDefault();
      if (!opening) return;
      months = narrow.matches ? 1 : asked;
      const from = buttons.indexOf(event.source ?? document.activeElement);
      if (from >= 0) opener = from;
      places[opener]?.();
      status.textContent = '';
      cursor = start_(opener);
      view = first(cursor);
      draw();
    });
    on(panel, 'toggle', (event) => {
      if (event.newState === 'open') {
        keepInView(panel, buttons[opener]);
        grids.querySelector('[tabindex="0"]')?.focus();
      } else if (document.activeElement === document.body) buttons[opener].focus();
      settled(panel).then(() => fire(element, event.newState === 'open' ? 'shown' : 'hidden', { kind: 'calendar', panel }));
    });
    buttons.forEach((button, i) => {
      on(button, 'click', () => { opener = i; places[i](); });
      closeOnLeave(panel, button, stop.signal);
    });
  }
  on(monthChoice, 'change', (event) => { event.stopPropagation(); cursor = within(shift(cursor, Number(monthChoice.value) - view.getMonth())); view = first(cursor); draw(); });
  on(yearChoice, 'change', (event) => { event.stopPropagation(); cursor = within(shift(cursor, (Number(yearChoice.value) - view.getFullYear()) * 12)); view = first(cursor); draw(); });
  on(panel, 'input', (event) => event.stopPropagation()); // the two lists are ours, not the form's
  on(panel, 'click', (event) => {
    if (inputs.some(locked)) return;
    if (event.target.closest('[data-today]')) return goto(within(new Date()), true);
    if (event.target.closest('[data-clear]')) {
      inputs.forEach((field) => change(field, ''));
      judge();
      return draw();
    }
    const day = event.target.closest('[data-day]');
    if (day && day.getAttribute('aria-disabled') !== 'true') pick(day.dataset.day);
  });
  on(grids, 'keydown', (event) => {
    const from = parse(event.target.dataset?.day);
    if (!from) return;
    const side = getComputedStyle(panel).direction === 'rtl' ? -1 : 1;
    const step = { ArrowRight: side, ArrowLeft: -side, ArrowDown: 7, ArrowUp: -7, Home: -((from.getDay() - firstDay + 7) % 7), End: 6 - ((from.getDay() - firstDay + 7) % 7) }[event.key];
    const by = { PageDown: event.shiftKey ? 12 : 1, PageUp: event.shiftKey ? -12 : -1 }[event.key];
    if (step === undefined && by === undefined) return;
    event.preventDefault();
    let to = from;
    if (step !== undefined) to.setDate(to.getDate() + step);
    else to = shift(from, by);
    goto(within(to), true);
  });
  // The keys that open the browser's own calendar open ours. In a text field a space is typed.
  if (!inline) {
    inputs.forEach((field, i) => on(field, 'keydown', (event) => {
      if (event.key !== 'F4' && !(event.key === 'ArrowDown' && event.altKey) && !(event.key === ' ' && !multiple)) return;
      event.preventDefault();
      if (locked(field)) return;
      opener = i;
      places[i]();
      panel.showPopover({ source: buttons[i] });
    }));
  }
  /** What is chosen, shown as words where the page asked for it. */
  const display = element.dataset.display ? document.querySelector(element.dataset.display) : null;
  const blank = display ? [...display.childNodes] : [];
  const style_ = ['full', 'long', 'medium', 'short'].includes(element.dataset.format) ? element.dataset.format : 'medium';
  const show_ = () => {
    if (!display) return;
    const days = values().map(parse).filter(Boolean).map((day) => day.toLocaleDateString(tongue, { dateStyle: style_ }));
    if (days.length) display.textContent = days.join(range ? ' – ' : ', ');
    else display.replaceChildren(...blank);
  };
  let told = String(values().filter(Boolean));
  const announce = () => {
    show_();
    const dates = values().filter(Boolean);
    if (told === String(dates)) return;
    told = String(dates);
    fire(element, 'change', { kind: 'calendar', dates });
  };
  const state = () => {
    buttons.forEach((button, i) => { button.disabled = locked(inputs[i]); });
    if (inline) panel.inert = inputs.some(locked);
  };
  inputs.forEach((field) => {
    watchState(field, () => { state(); if (inline) draw(); }, stop.signal);
    on(field, 'change', () => { judge(); announce(); if (inline || panel.matches(':popover-open')) goto(within(parse(values()[0]) || cursor), panel.contains(document.activeElement)); });
    const fieldset = field.closest('fieldset');
    if (fieldset) watchState(fieldset, state, stop.signal);
  });
  state();
  judge();
  show_();
  if (inline) on(narrow, 'change', () => { months = narrow.matches ? 1 : asked; draw(); });
  if (inline && narrow.matches !== (months === 1)) months = narrow.matches ? 1 : asked;
  keep(element, 'calendar', {
    element,
    get isShown() { return inline || panel.matches(':popover-open'); },
    show() {
      if (inline || inputs.some(locked) || panel.matches(':popover-open')) return false;
      places[opener]?.();
      panel.showPopover({ source: buttons[opener] });
      return panel.matches(':popover-open');
    },
    hide() {
      if (inline || !panel.matches(':popover-open')) return false;
      panel.hidePopover();
      return true;
    },
    toggle() {
      return panel.matches(':popover-open') ? this.hide() : this.show();
    },
    getSelectedDates: () => values().filter(Boolean),
    setSelectedDates(dates) {
      const days = [dates].flat().map((one) => (one instanceof Date ? iso(one) : String(one ?? ''))).filter(parse).sort();
      if (multiple) change(input, days.join(', '));
      else if (joined) change(input, days.length > 1 ? `${days[0]} – ${days.at(-1)}` : days[0] ?? '');
      else inputs.forEach((field, i) => change(field, days[i] ?? ''));
      judge();
      if (days.length) goto(parse(days[0]), false);
      else draw();
    },
    update() {
      judge();
      show_();
      draw();
    }
  });
  if (inline) keepDrawn(element, input, () => { judge(); cursor = start_(0); view = first(cursor); draw(); }, stop.signal);
  return () => {
    forget(element, 'calendar');
    display?.replaceChildren(...blank);
    stop.abort();
    inputs.forEach((field) => field.setCustomValidity(''));
    buttons.forEach((button) => button.remove());
    panel.remove();
    undo.forEach((run) => run());
  };
}
