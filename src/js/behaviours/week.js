/**
 * data-wui="week" on a text field: seven days of 24 hours to paint. The field keeps the plan as text, "1:6-9,16-22; 2:6-9" (day 1 is
 * Monday; 6-9 is from 6:00 to 9:00), so it is saved like any other field. A press on a day's name paints the whole day like the first cell.
 */
import { change, follow, h, keepDrawn, locked } from '../shared/dom.js';
import { language, t } from '../shared/text.js';
import { hold, nameOf, wrap } from '../shared/wrap.js';

export function start(element) {
  const made = wrap(element, 'input', 'wui-week');
  if (!made) return;
  const { box, control: input } = made;
  const names = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i));
  const word = (day, weekday) => day.toLocaleDateString(language(), { weekday });
  let plan = new Set(); // day * 24 + hour
  const cells = Array.from({ length: 168 }, (_, i) => h('button', { type: 'button', tabindex: i ? '-1' : '0', 'data-at': i, 'aria-label': `${word(names[Math.floor(i / 24)], 'long')} ${i % 24}:00` }));
  const grid = h('div', { class: 'wui-week-grid', role: 'group', 'aria-label': nameOf(input) }, h('span'), Array.from({ length: 24 }, (_, hour) => h('small', { 'aria-hidden': 'true' }, hour % 3 ? '' : String(hour))),
    names.map((day, d) => [h('button', { type: 'button', class: 'day', 'data-day': d, 'aria-label': `${word(day, 'long')}: ${t('wholeDay')}` }, word(day, 'short')), ...cells.slice(d * 24, d * 24 + 24)]));
  box.append(grid);

  function parse() {
    plan = new Set();
    for (const part of input.value.split(';')) {
      const [day, hours = ''] = part.split(':');
      if (!(day >= 1 && day <= 7)) continue;
      for (const span of hours.split(',')) {
        const [from, to] = span.split('-').map(Number);
        for (let hour = from; hour < Math.min(24, to); hour++) if (hour >= 0) plan.add((day - 1) * 24 + hour);
      }
    }
  }
  function text() {
    return names.map((_, d) => {
      const spans = [];
      for (let hour = 0; hour < 24; hour++) {
        if (!plan.has(d * 24 + hour)) continue;
        const from = hour;
        while (hour < 24 && plan.has(d * 24 + hour)) hour++;
        spans.push(`${from}-${hour}`);
      }
      return spans.length ? `${d + 1}:${spans.join(',')}` : '';
    }).filter(Boolean).join('; ');
  }
  const paint = () => cells.forEach((cell, i) => cell.setAttribute('aria-pressed', String(plan.has(i))));
  const draw = () => {
    parse();
    paint();
    grid.toggleAttribute('data-off', locked(input));
  };
  const save = () => change(input, text());
  const stop = new AbortController();
  const on = (type, handler) => grid.addEventListener(type, handler, { signal: stop.signal });
  let value = null;
  const set = (cell) => {
    if (!cell || !grid.contains(cell)) return;
    if (value) plan.add(Number(cell.dataset.at));
    else plan.delete(Number(cell.dataset.at));
    cell.setAttribute('aria-pressed', String(value));
  };
  const way = follow((x, y) => set(document.elementFromPoint(x, y)?.closest?.('[data-at]')));
  on('pointerdown', (event) => {
    const cell = event.target.closest('[data-at]');
    if (!cell || event.button !== 0 || locked(input)) return;
    event.preventDefault();
    value = !plan.has(Number(cell.dataset.at));
    cell.focus({ preventScroll: true });
    set(cell);
    way.begin(event);
    grid.setPointerCapture(event.pointerId);
    hold(box, true);
  });
  for (const type of ['pointermove', 'pointerup']) on(type, (event) => value !== null && way.move(event));
  on('lostpointercapture', () => {
    if (value === null) return;
    value = null;
    hold(box, false);
    save();
  });
  on('click', (event) => {
    if (locked(input)) return;
    const day = event.target.closest('[data-day]');
    if (day) {
      const first = Number(day.dataset.day) * 24;
      const full = Array.from({ length: 24 }, (_, i) => first + i).every((i) => plan.has(i));
      for (let i = first; i < first + 24; i++) full ? plan.delete(i) : plan.add(i);
    } else if (event.detail === 0 && event.target.closest('[data-at]')) {
      const i = Number(event.target.closest('[data-at]').dataset.at);
      if (plan.has(i)) plan.delete(i);
      else plan.add(i);
    } else return;
    paint();
    save();
  });
  on('keydown', (event) => {
    const cell = event.target.closest('[data-at]');
    const style = getComputedStyle(grid);
    const [hour, day] = style.gridAutoFlow.includes('column') ? ['ArrowDown', 'ArrowRight'] : ['ArrowRight', 'ArrowDown']; // narrow: the hours go down
    const key = style.direction === 'rtl' ? { ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft' }[event.key] || event.key : event.key;
    const back = { ArrowRight: 'ArrowLeft', ArrowDown: 'ArrowUp' };
    const by = { [hour]: 1, [back[hour]]: -1, [day]: 24, [back[day]]: -24 }[key];
    if (!cell || !by) return;
    const next = cells[Number(cell.dataset.at) + by];
    event.preventDefault();
    if (!next) return;
    cell.tabIndex = -1;
    next.tabIndex = 0;
    next.focus();
  });
  input.addEventListener('change', draw, { signal: stop.signal });
  keepDrawn(element, input, draw, stop.signal);
  return () => {
    stop.abort();
    grid.remove();
    made.unwrap();
  };
}
