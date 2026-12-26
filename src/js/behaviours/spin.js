/**
 * data-wui="spin": turn a thing round by pulling across a series of pictures of it.
 *
 *   <div data-wui="spin" aria-label="Oak stool" data-frames="/stool/{nn}.jpg" data-count="36">
 *     <img src="/stool/01.jpg" alt="Oak stool">
 *   </div>
 *
 * The pictures are numbered from 1; {n} is the number, {nn} two digits, {nnn} three. Or write them all as <img> inside, in order.
 * Pull across (a full width is one turn), use the buttons or the arrow keys (Page Up and Down: an eighth, Home: the front); the
 * play button turns it until pressed again. data-reverse turns the other way. Without the script the picture or pictures stand
 * there as they are. Event: "wui:spin" { frame, degrees } (frame from 0).
 */
import { h } from '../shared/dom.js';
import { rtl, safeSrc, watchSeen } from '../shared/pictures.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';

function addresses(holder) {
  const pattern = holder.dataset.frames || '';
  const count = Math.min(360, Number(holder.dataset.count) || 0);
  const list = /\{n+\}/.test(pattern) && count > 1
    ? Array.from({ length: count }, (_, i) => pattern.replace(/\{(n+)\}/, (_all, n) => String(i + 1).padStart(n.length, '0')))
    : [...holder.querySelectorAll(':scope > img')].map((img) => img.getAttribute('src'));
  return list.map(safeSrc).filter(Boolean);
}

export function start(holder) {
  const first = holder.querySelector(':scope > img');
  const list = addresses(holder);
  if (!first || list.length < 2) return;
  const undo = classes(holder, 'wui-spin');
  const stop = new AbortController();
  const { signal } = stop;
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal });
  const src = first.getAttribute('src');
  const turnWay = () => (('reverse' in holder.dataset) !== rtl(holder) ? -1 : 1);
  let at = 0;
  let timer = 0;
  let playing = false;
  let seen = false;
  const name = holder.getAttribute('aria-label') || first.alt || t('picTurn');

  const stage = h('div', { class: 'wui-spin-stage', tabindex: '0', role: 'slider', 'aria-label': name, 'aria-description': t('picTurnHelp'), 'aria-valuemin': '0', 'aria-valuemax': '359' });
  const hint = h('span', { class: 'wui-spin-hint wui-icon-rotate', 'aria-hidden': 'true' }, '360°');
  const progress = h('progress', { class: 'wui-progress', max: String(list.length), value: '0', 'aria-label': t('loading') });
  const button = (icon, label, run) => h('button', { type: 'button', class: `wui-button wui-plain wui-neutral wui-square wui-icon-${icon}`, 'aria-label': label, on: { click: run } });
  const play = button('play', t('play'), () => turning(!playing));
  play.setAttribute('aria-pressed', 'false');
  const bar = h('div', { class: 'wui-spin-bar' }, button('left', t('leftKey'), () => { turning(false); go(at - turnWay()); }), play, button('right', t('rightKey'), () => { turning(false); go(at + turnWay()); }));
  first.before(stage);
  stage.append(first, hint, progress);
  stage.after(bar);

  // All of them are fetched before the first pull, so that it turns without blinking.
  let ready = 0;
  const frames = list.map((address) => {
    const picture = new Image();
    picture.onload = picture.onerror = () => {
      progress.value = ++ready;
      progress.hidden = ready === list.length;
    };
    picture.src = address;
    return picture;
  });

  function go(index) {
    at = ((index % list.length) + list.length) % list.length;
    const degrees = Math.round((at * 360) / list.length);
    if (!frames[at].complete || frames[at].naturalWidth) first.setAttribute('src', list[at]);
    stage.setAttribute('aria-valuenow', degrees);
    stage.setAttribute('aria-valuetext', `${degrees}°`);
    holder.dispatchEvent(new CustomEvent('wui:spin', { bubbles: true, detail: { frame: at, degrees } }));
  }
  function plan() {
    clearInterval(timer);
    // One turn takes about six seconds, however many pictures there are.
    if (playing && seen) timer = setInterval(() => go(at + 1), Math.max(60, 6000 / list.length));
  }
  function turning(value) {
    playing = value;
    play.className = play.className.replace(/wui-icon-\w+/, `wui-icon-${value ? 'pause' : 'play'}`);
    play.setAttribute('aria-label', t(value ? 'pause' : 'play'));
    play.setAttribute('aria-pressed', String(value));
    plan();
  }

  let drag = null;
  on(stage, 'pointerdown', (event) => {
    if (event.button !== 0) return;
    turning(false);
    drag = { id: event.pointerId, x: event.clientX, at };
    stage.setPointerCapture(event.pointerId);
    stage.dataset.pulled = '';
  });
  on(stage, 'pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    const by = Math.round(((event.clientX - drag.x) / stage.clientWidth) * list.length);
    const next = (((drag.at + by * turnWay()) % list.length) + list.length) % list.length;
    if (next === at) return;
    hint.hidden = true;
    go(next);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) on(stage, type, () => { drag = null; delete stage.dataset.pulled; });
  on(stage, 'dragstart', (event) => event.preventDefault());
  on(holder, 'keydown', (event) => {
    const eighth = Math.max(1, Math.round(list.length / 8));
    const way = turnWay();
    const next = { ArrowLeft: at - way, ArrowRight: at + way, ArrowUp: at + 1, ArrowDown: at - 1, PageUp: at + eighth, PageDown: at - eighth, Home: 0, End: list.length - 1 }[event.key];
    if (next === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    turning(false);
    hint.hidden = true;
    go(next);
  });
  watchSeen(holder, (value) => { seen = value; plan(); }, signal);
  go(0);
  return () => {
    stop.abort();
    clearInterval(timer);
    frames.forEach((picture) => { picture.onload = picture.onerror = null; });
    first.setAttribute('src', src);
    if (stage.contains(first)) stage.before(first);
    stage.remove();
    bar.remove();
    undo();
  };
}
