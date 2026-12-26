/**
 * For pictures of values over time, such as traffic, uptime and ping: figure() takes the place of what was written in the element
 * and gives it back; look() lets people go through the values with the pointer, a finger or the arrow keys, and shows each in a box.
 */
import { h, id } from './dom.js';
import { t } from './text.js';
import { classes } from './wrap.js';

/** The name is data-name, the figcaption, or all the text. */
export function figure(element, className) {
  const before = [...element.childNodes];
  const name = element.dataset.name ?? (element.querySelector('figcaption') || element).textContent.trim();
  const undo = classes(element, 'wui-over', className);
  const role = element.getAttribute('role');
  if (!role && !element.matches('figure')) element.setAttribute('role', 'group'); // an <output> would read out every number
  return {
    name,
    caption: h(element.matches('figure') ? 'figcaption' : 'span', { class: 'wui-over-name' }, name),
    undo() {
      undo();
      if (!role) element.removeAttribute('role');
      element.replaceChildren(...before);
    }
  };
}

/** Runs once for any number of changes of these attributes. */
export function watch(element, names, run, signal) {
  const observer = new MutationObserver(run);
  observer.observe(element, { attributes: true, attributeFilter: names });
  signal.addEventListener('abort', () => observer.disconnect());
}

/**
 * plot is the picture. count() values; at(share) is the value at that part of the width and place(i) the other way round;
 * tell(i) gives { title, lines: [[class, name, text]] }; begin() and end() tell when somebody starts and stops looking.
 */
export function look(plot, { name, count, at, place, tell, begin = () => {}, end = () => {} }, signal) {
  const tip = h('div', { class: 'wui-over-tip', hidden: true });
  const line = h('i', { class: 'wui-over-line', hidden: true });
  const status = h('p', { class: 'wui-sr', role: 'status' });
  const help = h('p', { class: 'wui-sr', id: id('help') }, t('chartHelp'));
  for (const [key, value] of Object.entries({ tabindex: '0', role: 'group', 'aria-label': name, 'aria-describedby': help.id })) plot.setAttribute(key, value);
  plot.append(line, tip);
  plot.after(status, help);
  let now = null;
  const show = (i, aloud = false) => {
    if (!count()) return;
    if (now === null) begin();
    now = Math.min(count() - 1, Math.max(0, i));
    const { title, lines } = tell(now);
    tip.replaceChildren(h('p', {}, title), ...lines.map(([tone, word, text]) => h('p', { class: tone }, word && h('span', {}, word), text && h('strong', {}, text))));
    if (plot.clientWidth > 380) plot.dataset.side = place(now) > 0.5 ? 'left' : 'right';
    else delete plot.dataset.side;
    const share = `${(place(now) * 100).toFixed(2)}%`;
    for (const part of [tip, line]) {
      part.style.setProperty('--at', share);
      part.hidden = false;
    }
    if (aloud) status.textContent = [title, ...lines.map(([, word, text]) => [word, text].filter(Boolean).join(' '))].join('. ');
  };
  const hide = () => {
    if (now === null) return;
    now = null;
    tip.hidden = line.hidden = true;
    status.textContent = '';
    end();
  };
  const on = (type, handler) => plot.addEventListener(type, handler, { signal });
  const point = (event) => {
    if (event.target.closest('button')) return;
    const box = plot.getBoundingClientRect();
    if (box.width) show(at(Math.min(1, Math.max(0, (event.clientX - box.x) / box.width))));
  };
  on('pointermove', point);
  on('pointerdown', point);
  on('pointerleave', (event) => event.pointerType !== 'touch' && hide()); // a finger that is lifted has not finished reading
  on('pointercancel', hide);
  on('blur', hide);
  document.addEventListener('pointerdown', (event) => plot.contains(event.target) || hide(), { signal });
  on('keydown', (event) => {
    if (event.target !== plot || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === 'Escape' && now !== null) {
      event.preventDefault();
      return hide();
    }
    const last = count() - 1;
    // Time goes from left to right in every language here, so the arrows do as well.
    const to = { ArrowLeft: now === null ? last : now - 1, ArrowRight: now === null ? last : now + 1, Home: 0, End: last }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    if (now === null) begin();
    now ??= last;
    show(event.key.startsWith('Arrow') ? to : event.key === 'Home' ? 0 : count() - 1, true);
  });
  return {
    get on() { return now !== null; },
    hide,
    again: () => now !== null && show(now),
    stop() {
      for (const part of [tip, line, status, help]) part.remove();
    }
  };
}
