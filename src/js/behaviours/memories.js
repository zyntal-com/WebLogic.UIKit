/**
 * data-wui="memories": a stack of cards to flip through.
 *
 *   <div data-wui="memories" aria-label="Last summer">
 *     <figure><img src="/m/regatta.jpg" alt="Boats at the start"><figcaption>Regatta <time datetime="2026-06-14"></time></figcaption></figure>
 *     <figure>…</figure>
 *   </div>
 *
 * Or data-src="/memories.json" (or a "wui:data" event) with a list of { src, alt, caption?, date? }. An empty <time datetime> is
 * filled with the date in the page's language. Pull the top card aside, or use the buttons or arrow keys; Home starts over.
 * Without the script the cards stand in a grid. Event: "wui:picture" { index, src, alt }.
 */
import { h } from '../shared/dom.js';
import { arrow, day, fromData, rtl, safeSrc, still } from '../shared/pictures.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';

export function start(holder) {
  const undo = classes(holder, 'wui-memories');
  const stop = new AbortController();
  const { signal } = stop;
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal });
  const made = new Set();
  const times = new Set();
  let at = 0;
  const pile = h('div', { class: 'wui-memories-pile', tabindex: '0', role: 'group', 'aria-label': holder.getAttribute('aria-label') || t('picStack'), 'aria-description': t('picStackHelp') });
  const count = h('span', { class: 'wui-number wui-muted', role: 'status' });
  const button = (icon, label, by) => h('button', { type: 'button', class: `wui-button wui-plain wui-neutral wui-square wui-icon-${icon}`, 'aria-label': label, on: { click: () => turn(by) } });
  const bar = h('div', { class: 'wui-memories-bar' }, button('left', t('back'), -1), count, button('right', t('forward'), 1));
  const cards = () => [...pile.children].filter((one) => one.localName === 'figure');
  pile.append(...holder.querySelectorAll(':scope > figure'));
  holder.append(pile, bar);

  function draw() {
    const all = cards();
    at = all.length ? ((at % all.length) + all.length) % all.length : 0;
    all.forEach((card, i) => {
      const depth = (i - at + all.length) % all.length;
      card.style.setProperty('--depth', Math.min(depth, 3));
      card.style.setProperty('--tilt', `${depth ? (i % 2 ? 1 : -1) * (1.5 + (i % 3)) : 0}deg`);
      card.style.setProperty('z-index', all.length - depth);
      card.toggleAttribute('data-top', depth === 0);
      card.toggleAttribute('data-under', depth > 3);
      card.inert = depth !== 0;
    });
    count.textContent = all.length ? `${at + 1} / ${all.length}` : t('picNone');
    bar.querySelectorAll('button').forEach((one) => { one.hidden = all.length < 2; });
    for (const time of pile.querySelectorAll('time[datetime]')) {
      if (time.textContent && !times.has(time)) continue;
      times.add(time);
      time.textContent = day(time.getAttribute('datetime'));
    }
  }
  /** The card flies off to the side it goes to, then lies at the back. */
  function turn(by, from = 0) {
    const all = cards();
    if (all.length < 2) return;
    const leaving = by > 0 ? all[at] : null;
    at = (at + by + all.length) % all.length;
    draw();
    if (!still()) {
      const side = rtl(holder) ? 1 : -1;
      if (leaving) leaving.animate([{ transform: `translate(${from}px, 0)`, zIndex: all.length + 1 }, { transform: `translate(${side * 70}%, 4%) rotate(${side * 10}deg)`, zIndex: all.length + 1, offset: 0.45 }, {}], { duration: 420, easing: 'ease-out' });
      else all[at].animate([{ transform: `translate(${side * 70}%, 4%) rotate(${side * 10}deg)`, opacity: 0.4 }, {}], { duration: 320, easing: 'ease-out' });
    }
    const img = all[at].querySelector('img');
    holder.dispatchEvent(new CustomEvent('wui:picture', { bubbles: true, detail: { index: at, src: img?.getAttribute('src') || '', alt: img?.alt || '' } }));
  }

  let drag = null;
  on(pile, 'pointerdown', (event) => {
    const card = event.target.closest('figure[data-top]');
    if (!card || event.button !== 0 || event.target.closest('a, button') || cards().length < 2) return;
    drag = { card, x: event.clientX, id: event.pointerId, by: 0 };
    pile.setPointerCapture(event.pointerId);
  });
  on(pile, 'pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    drag.by = event.clientX - drag.x;
    drag.card.style.setProperty('translate', `${drag.by}px 0`);
    drag.card.style.setProperty('rotate', `${drag.by / 25}deg`);
    drag.card.dataset.pulled = '';
  });
  const release = (event) => {
    if (drag?.id !== event.pointerId) return;
    const { card, by } = drag;
    drag = null;
    delete card.dataset.pulled;
    card.style.removeProperty('translate');
    card.style.removeProperty('rotate');
    if (event.type === 'pointerup' && Math.abs(by) > 60) turn((by < 0) === !rtl(holder) ? 1 : -1, (by < 0) === !rtl(holder) ? by : 0);
  };
  on(pile, 'pointerup', release);
  on(pile, 'pointercancel', release);
  on(pile, 'dragstart', (event) => event.preventDefault());
  on(holder, 'keydown', (event) => {
    const by = arrow(event, holder);
    if (by) turn(by);
    else if (event.key === 'Home') { at = 0; draw(); }
    else return;
    event.preventDefault();
  });
  on(holder, 'wui:refresh', draw);
  fromData(holder, (list) => {
    made.forEach((card) => card.remove());
    made.clear();
    for (const one of list) {
      const card = h('figure', {}, h('img', { src: one.src, alt: one.alt, loading: 'lazy' }),
        h('figcaption', {}, h('span', {}, one.caption || one.alt), one.date && h('time', { datetime: one.date }, day(one.date))));
      made.add(card);
      pile.append(card);
    }
    at = 0;
    draw();
  }, signal);
  for (const img of pile.querySelectorAll('img')) if (!safeSrc(img.getAttribute('src'))) img.removeAttribute('src');
  draw();
  return () => {
    stop.abort();
    made.forEach((card) => card.remove());
    times.forEach((time) => { time.textContent = ''; });
    for (const card of cards()) {
      for (const name of ['--depth', '--tilt', 'z-index', 'translate', 'rotate']) card.style.removeProperty(name);
      for (const name of ['data-top', 'data-under', 'data-pulled', 'inert']) card.removeAttribute(name);
      holder.insertBefore(card, pile);
    }
    pile.remove();
    bar.remove();
    undo();
  };
}
