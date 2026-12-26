/**
 * data-wui="frame": a photo frame that changes its pictures calmly, with caption and date.
 *
 *   <figure data-wui="frame" data-seconds="8">
 *     <img src="/p/quay.jpg" alt="The quay at dawn" data-caption="Early boats" data-date="2026-05-02">
 *     <img src="/p/shop.jpg" alt="The shop window">
 *   </figure>
 *
 * Or <figure data-wui="frame" data-src="/pictures.json"></figure>, a list of { src, alt, caption?, date? }; a "wui:data" event with
 * detail { pictures } gives a new list. data-seconds is how long each one stays (8; 0: only by hand), data-paused starts paused,
 * data-fit="contain" shows the whole picture, data-shape="4/3 | 1 | 3/4 | 16/9".
 * It waits while pointed at or focused, and while nobody can see it. With "reduce motion" it starts paused.
 * Arrows, swipe and the buttons go back and on, Space pauses. Event: "wui:picture" { index, src, alt }.
 */
import { h } from '../shared/dom.js';
import { arrow, day, fromData, safeSrc, still, swipe, watchSeen } from '../shared/pictures.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';

export function start(frame) {
  const undo = classes(frame, 'wui-frame');
  const stop = new AbortController();
  const { signal } = stop;
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal });
  const seconds = frame.dataset.seconds === undefined ? 8 : Math.max(0, Number(frame.dataset.seconds) || 0);
  const made = new Set(); // the <img> we made from data
  let at = 0;
  let timer = 0;
  let seen = false;
  let held = false;
  let paused = 'paused' in frame.dataset || still();
  const pictures = () => [...frame.querySelectorAll('img')];

  const stage = h('div', { class: 'wui-frame-stage', tabindex: '0', role: 'group', 'aria-roledescription': t('picFrame'), 'aria-label': frame.getAttribute('aria-label') || t('picFrame') });
  const title = h('span', { class: 'wui-frame-title' });
  const date = h('time', { class: 'wui-muted' });
  const count = h('span', { class: 'wui-frame-count wui-number wui-muted' });
  const caption = h('figcaption', { class: 'wui-frame-caption' }, h('span', {}, title, date), count);
  const button = (icon, label, run) => h('button', { type: 'button', class: `wui-pic-button wui-icon-${icon}`, 'aria-label': label, on: { click: run } });
  const toggle = button('pause', t('pause'), () => pause(!paused));
  const back = button('left', t('back'), () => go(at - 1, true));
  const next = button('right', t('forward'), () => go(at + 1, true));
  const bar = h('div', { class: 'wui-frame-tools' }, back, seconds > 0 && toggle, next);
  const none = h('p', { class: 'wui-pic-none wui-icon-image', hidden: true }, t('picNone'));

  const before = [...frame.childNodes];
  stage.append(...pictures(), none);
  // A caption the page wrote keeps its place in the page; ours takes it over while we live.
  const own = frame.querySelector(':scope > figcaption');
  if (own) own.hidden = true;
  frame.prepend(stage);
  stage.after(bar, caption);

  function draw() {
    const list = pictures();
    at = list.length ? ((at % list.length) + list.length) % list.length : 0;
    list.forEach((img, i) => {
      img.toggleAttribute('data-shown', i === at);
      if (i === at) img.removeAttribute('aria-hidden');
      else img.setAttribute('aria-hidden', 'true');
    });
    const now = list[at];
    title.textContent = now ? now.dataset.caption || own?.textContent.trim() || now.alt : '';
    date.textContent = day(now?.dataset.date);
    date.hidden = !date.textContent;
    if (now?.dataset.date) date.dateTime = now.dataset.date;
    count.textContent = list.length > 1 ? `${at + 1} / ${list.length}` : '';
    caption.hidden = !now;
    bar.hidden = list.length < 2;
    none.hidden = list.length > 0;
  }
  function go(index, byHand) {
    const list = pictures();
    if (!list.length) return;
    at = ((index % list.length) + list.length) % list.length;
    draw();
    // Only what somebody asked for is read out.
    caption.setAttribute('aria-live', byHand ? 'polite' : 'off');
    frame.dispatchEvent(new CustomEvent('wui:picture', { bubbles: true, detail: { index: at, src: list[at].getAttribute('src'), alt: list[at].alt } }));
    if (byHand) plan();
  }
  function plan() {
    clearTimeout(timer);
    const running = seconds > 0 && seen && !paused && !held && pictures().length > 1;
    frame.toggleAttribute('data-running', running);
    if (running) timer = setTimeout(() => { go(at + 1); plan(); }, Math.max(2, seconds) * 1000);
  }
  function pause(value) {
    paused = value;
    toggle.className = `wui-pic-button wui-icon-${paused ? 'play' : 'pause'}`;
    toggle.setAttribute('aria-label', t(paused ? 'play' : 'pause'));
    plan();
  }
  const hold = (value) => { held = value; plan(); };
  on(frame, 'pointerenter', (event) => event.pointerType === 'mouse' && hold(true));
  on(frame, 'pointerleave', (event) => event.pointerType === 'mouse' && hold(false));
  on(frame, 'focusin', () => frame.querySelector(':focus-visible') && hold(true));
  on(frame, 'focusout', ({ relatedTarget }) => !frame.contains(relatedTarget) && hold(false));
  on(frame, 'keydown', (event) => {
    const by = arrow(event, frame);
    if (by) go(at + by, true);
    else if (event.key === ' ' && event.target === stage && seconds) pause(!paused);
    else return;
    event.preventDefault();
  });
  on(frame, 'wui:refresh', () => { draw(); plan(); });
  swipe(stage, (by) => go(at + by, true), signal);
  watchSeen(frame, (value) => { seen = value; plan(); }, signal);
  fromData(frame, (list) => {
    made.forEach((img) => img.remove());
    made.clear();
    for (const one of list) {
      const img = h('img', { src: one.src, alt: one.alt, 'data-caption': one.caption || null, 'data-date': one.date || null, decoding: 'async' });
      made.add(img);
      none.before(img);
    }
    at = 0;
    draw();
    plan();
  }, signal);
  for (const img of pictures()) if (!safeSrc(img.getAttribute('src'))) img.removeAttribute('src');
  pause(paused);
  draw();
  return () => {
    stop.abort();
    clearTimeout(timer);
    made.forEach((img) => img.remove());
    for (const img of stage.querySelectorAll('img')) {
      img.removeAttribute('data-shown');
      img.removeAttribute('aria-hidden');
    }
    // What is still there goes back where it was; what somebody removed stays away.
    for (const node of before) if (node.parentNode === stage) frame.insertBefore(node, stage);
    for (const node of [...stage.childNodes]) if (node !== none) frame.insertBefore(node, stage);
    if (own) own.hidden = false;
    stage.remove();
    bar.remove();
    caption.remove();
    delete frame.dataset.running;
    undo();
  };
}
