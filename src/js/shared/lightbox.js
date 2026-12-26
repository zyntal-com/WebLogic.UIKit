/**
 * The window that shows pictures large, for data-wui="gallery" and data-wui="slider" data-open:
 *
 *   const view = lightbox({ items: [{ src, thumb, alt, caption }], at: 0, home: element, seconds: 4, closed(index) {} });
 *
 * Zoom by wheel, pinch, double click or tap, + - 0; pan by pulling or arrows when zoomed; swipe or arrows to the next; pull down
 * to close; R turns, F fills the screen, space plays the slideshow. The browser's back button closes it. view.close() closes.
 * Addresses must have been checked (pictureUrl) before they come here; names and captions are shown as text.
 */
import { h, id } from './dom.js';
import { t } from './text.js';

const MOST = 6;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let waitingBack = 0; // popstates that are our own going back

export function lightbox({ items, at = 0, home = document.body, seconds = 4, closed }) {
  if (!items.length) return null;
  const stop = new AbortController();
  const on = (target, type, handler, more = {}) => target.addEventListener(type, handler, { signal: stop.signal, ...more });
  const n = items.length;
  let index = Math.max(0, Math.min(n - 1, at));
  let scale = 1;
  let x = 0;
  let y = 0;
  let turn = 0;
  let playing = false;
  let clock = null; // the slideshow's animation: no timers, and nothing runs while the page is hidden
  let moving = false;
  const token = id('view');

  const button = (icon, label, run, extra = '') => h('button', { type: 'button', class: `wui-button wui-plain wui-neutral wui-square wui-icon-${icon}${extra}`, 'aria-label': label, title: label, on: { click: run } });
  const count = h('p', { class: 'wui-view-count', dir: 'ltr', role: 'status', 'aria-live': 'polite' });
  const less = button('zoomout', t('netZoomOut'), () => zoom(scale / 1.5));
  const more = button('zoomin', t('netZoomIn'), () => zoom(scale * 1.5));
  const rotate = button('rotate', t('viewTurn'), () => spin());
  const play = n > 1 ? button('play', t('viewSlideshow'), () => run(!playing)) : null;
  const down = h('a', { class: 'wui-button wui-plain wui-neutral wui-square wui-icon-download', 'aria-label': t('viewDownload'), title: t('viewDownload'), download: true });
  const full = document.fullscreenEnabled ? button('expand', t('full'), () => fill()) : null;
  const shut = button('close', t('close'), () => close());
  const progress = h('i', { class: 'wui-view-progress', 'aria-hidden': 'true', hidden: true });
  const top = h('header', { class: 'wui-view-top' }, count, h('div', { class: 'wui-view-tools' }, less, more, rotate, play, down, full, shut), progress);
  const track = h('div', { class: 'wui-view-track' });
  const previous = n > 1 ? button('left', t('previousOne'), () => go(-1), ' wui-view-step wui-view-previous') : null;
  const next = n > 1 ? button('right', t('nextOne'), () => go(1), ' wui-view-step wui-view-next') : null;
  const stage = h('div', { class: 'wui-view-stage', tabindex: '0', 'aria-label': t('viewPicture') }, track);
  const caption = h('p', { class: 'wui-view-caption' });
  const thumbs = n > 1 ? items.map((item, i) => h('button', { type: 'button', class: 'wui-view-thumb', 'aria-label': item.alt || item.caption || `${i + 1} / ${n}`, on: { click: () => show(i) } }, h('img', { src: item.thumb || item.src, alt: '', loading: 'lazy', decoding: 'async' }))) : [];
  const strip = n > 1 ? h('div', { class: 'wui-view-strip', role: 'group', 'aria-label': t('viewStrip') }, thumbs) : null;
  const dialog = h('dialog', { class: 'wui-view', tabindex: '-1', 'data-wui-scheme': 'dark', 'aria-label': t('viewPicture') }, top, h('div', { class: 'wui-view-middle' }, stage, previous, next), h('div', { class: 'wui-view-foot' }, caption, strip));
  const theme = home.closest?.('[data-wui-theme]')?.getAttribute('data-wui-theme');
  if (theme) dialog.setAttribute('data-wui-theme', theme);

  /** One picture in a cell: the small one under the large one until that has arrived. */
  const cells = new Map();
  function cell(i, key = String(i)) {
    let made = cells.get(key);
    if (made) return made;
    const item = items[i];
    const large = h('img', { class: 'wui-view-large', src: item.src, alt: item.alt || '', draggable: 'false', decoding: 'async' });
    const small = item.thumb && item.thumb !== item.src ? h('img', { class: 'wui-view-small', src: item.thumb, alt: '', draggable: 'false' }) : null;
    const box = h('div', { class: 'wui-view-picture' }, small, large);
    made = { node: h('div', { class: 'wui-view-cell', 'data-state': 'loading' }, box), box, large };
    const done = (state) => () => {
      made.node.dataset.state = state;
      if (state === 'failed' && !made.node.querySelector('p')) made.node.append(h('p', { class: 'wui-view-failed' }, t('notLoaded')));
    };
    large.addEventListener('load', done('loaded'));
    large.addEventListener('error', done('failed'));
    cells.set(key, made);
    return made;
  }

  function draw() {
    const around = n > 1 ? [(index - 1 + n) % n, index, (index + 1) % n] : [index];
    const nodes = around.map((i, place) => {
      // With two pictures the same one is on both sides, so it needs a second cell.
      const one = cell(i, n === 2 && place === 2 ? 'twin' : String(i));
      one.node.dataset.place = String(n > 1 ? place - 1 : 0);
      one.node.inert = n > 1 && place !== 1;
      return one.node;
    });
    track.replaceChildren(...nodes);
    for (const [key, made] of [...cells]) if (!nodes.includes(made.node)) cells.delete(key);
    const item = items[index];
    count.textContent = n > 1 ? `${index + 1} / ${n}` : '';
    caption.textContent = item.caption || item.alt || '';
    down.href = item.src;
    down.setAttribute('download', fileName(item));
    thumbs.forEach((thumb, i) => (i === index ? thumb.setAttribute('aria-current', 'true') : thumb.removeAttribute('aria-current')));
    const thumb = thumbs[index];
    if (thumb && dialog.open) strip.scrollTo({ left: strip.scrollLeft + thumb.getBoundingClientRect().left - strip.getBoundingClientRect().left - (strip.clientWidth - thumb.offsetWidth) / 2 });
    reset();
  }
  const fileName = (item) => {
    const last = new URL(item.src, document.baseURI);
    return last.protocol === 'data:' ? 'picture' : decodeURIComponent(last.pathname.split('/').pop() || 'picture');
  };

  function show(i) {
    if (moving) return;
    index = (i + n) % n;
    draw();
    if (playing) tick();
  }
  /** To the neighbour, sliding from where the hand left it. */
  async function go(by, from = 0) {
    if (moving || n < 2) return;
    const rtl = getComputedStyle(dialog).direction === 'rtl' ? -1 : 1;
    if (!still()) {
      moving = true;
      await track.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${-by * rtl * 100}%)` }], { duration: 260, easing: 'cubic-bezier(.2,.7,.3,1)' }).finished.catch(() => {});
      moving = false;
      if (stop.signal.aborted) return;
    }
    track.style.removeProperty('transform');
    show(index + by);
  }

  /** The room the picture takes when not zoomed, and how far it may be moved. */
  function room() {
    const now = cells.get(String(index));
    const area = stage.getBoundingClientRect();
    const image = now?.large;
    const [w, h_] = [image?.naturalWidth || 4, image?.naturalHeight || 3];
    const fit = Math.min(area.width / w, area.height / h_);
    let [wide, high] = [w * fit, h_ * fit];
    let turned = 1;
    if (turn % 180) {
      turned = Math.min(area.width / high, area.height / wide);
      [wide, high] = [high * turned, wide * turned];
    }
    return { area, wide, high, turned };
  }
  function place() {
    const now = cells.get(String(index));
    if (!now) return;
    const { area, wide, high, turned } = room();
    const most = (size, space) => Math.max(0, (size * scale - space) / 2);
    x = Math.max(-most(wide, area.width), Math.min(most(wide, area.width), x));
    y = Math.max(-most(high, area.height), Math.min(most(high, area.height), y));
    now.box.style.setProperty('transform', `translate(${x}px, ${y}px) scale(${scale * turned}) rotate(${turn}deg)`);
    stage.toggleAttribute('data-zoomed', scale > 1);
    less.disabled = scale <= 1;
    more.disabled = scale >= MOST;
  }
  /** Zooms so that the point under (px, py) stays where it is. */
  function zoom(to, px = null, py = null) {
    const next_ = Math.max(1, Math.min(MOST, to));
    const area = stage.getBoundingClientRect();
    const cx = px === null ? 0 : px - area.x - area.width / 2;
    const cy = py === null ? 0 : py - area.y - area.height / 2;
    x = cx - ((cx - x) * next_) / scale;
    y = cy - ((cy - y) * next_) / scale;
    scale = next_;
    if (scale === 1) x = y = 0;
    else run(false);
    place();
  }
  function reset() {
    scale = 1;
    x = y = turn = 0;
    for (const one of cells.values()) one.box.style.removeProperty('transform');
    place();
  }
  function spin() {
    turn = (turn + 90) % 360;
    scale = 1;
    x = y = 0;
    place();
  }

  function tick() {
    clock?.cancel();
    clock = progress.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: seconds * 1000, fill: 'forwards' });
    clock.onfinish = () => go(1);
    if (document.hidden) clock.pause();
  }
  function run(yes) {
    if (!play || yes === playing) return;
    playing = yes;
    play.classList.toggle('wui-icon-play', !yes);
    play.classList.toggle('wui-icon-pause', yes);
    const label = yes ? t('pause') : t('viewSlideshow');
    play.setAttribute('aria-label', label);
    play.title = label;
    progress.hidden = !yes;
    count.setAttribute('aria-live', yes ? 'off' : 'polite');
    if (yes) {
      reset();
      tick();
    } else clock?.cancel();
  }
  async function fill() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await dialog.requestFullscreen();
    } catch { /* the browser said no; the window is as large as the page anyway */ }
  }

  // Hands: one pointer pulls, two pinch.
  const hands = new Map();
  let start = null;
  let tapped = 0;
  let wait = 0;
  on(stage, 'pointerdown', (event) => {
    if (event.button !== 0 || moving) return;
    stage.setPointerCapture(event.pointerId);
    hands.set(event.pointerId, [event.clientX, event.clientY]);
    if (hands.size === 1) start = { px: event.clientX, py: event.clientY, x, y, at: event.timeStamp, kind: null, target: event.target };
    else if (start) start.kind = 'pinch';
  });
  on(stage, 'pointermove', (event) => {
    const old = hands.get(event.pointerId);
    if (!old || !start) return;
    if (hands.size === 2) {
      const other = [...hands].find(([key]) => key !== event.pointerId)[1];
      const before = Math.hypot(old[0] - other[0], old[1] - other[1]);
      const after = Math.hypot(event.clientX - other[0], event.clientY - other[1]);
      x += (event.clientX - old[0]) / 2;
      y += (event.clientY - old[1]) / 2;
      hands.set(event.pointerId, [event.clientX, event.clientY]);
      if (before > 0) zoom((scale * after) / before, (event.clientX + other[0]) / 2, (event.clientY + other[1]) / 2);
      return;
    }
    hands.set(event.pointerId, [event.clientX, event.clientY]);
    const dx = event.clientX - start.px;
    const dy = event.clientY - start.py;
    if (!start.kind && Math.hypot(dx, dy) > 8) {
      start.kind = scale > 1 ? 'pan' : Math.abs(dx) > Math.abs(dy) ? 'swipe' : dy > 0 && event.pointerType !== 'mouse' ? 'away' : 'none';
      if (start.kind === 'swipe') clock?.pause();
    }
    if (start.kind === 'pan') {
      x = start.x + dx;
      y = start.y + dy;
      place();
    } else if (start.kind === 'swipe' && n > 1) track.style.setProperty('transform', `translateX(${dx}px)`);
    else if (start.kind === 'away') {
      track.style.setProperty('transform', `translateY(${Math.max(0, dy)}px)`);
      dialog.style.setProperty('--away', String(Math.max(0.3, 1 - dy / 500)));
    }
  });
  const lift = (event) => {
    if (!hands.delete(event.pointerId) || !start || hands.size) return;
    const was = start;
    start = null;
    const dx = event.clientX - was.px;
    const dy = event.clientY - was.py;
    const fast = Math.abs(dx) / Math.max(1, event.timeStamp - was.at) > 0.4;
    dialog.style.removeProperty('--away');
    if (playing) clock?.play();
    if (event.type === 'pointercancel') return void track.style.removeProperty('transform');
    if (was.kind === 'swipe') {
      const rtl = getComputedStyle(dialog).direction === 'rtl' ? -1 : 1;
      if (n > 1 && (Math.abs(dx) > stage.clientWidth / 5 || (fast && Math.abs(dx) > 30))) go(dx * rtl < 0 ? 1 : -1, dx);
      else track.style.removeProperty('transform');
      return;
    }
    if (was.kind === 'away') {
      if (dy > 110) return close();
      return void track.style.removeProperty('transform');
    }
    if (was.kind) return;
    // A tap or a click.
    const { area, wide, high } = room();
    const inside = Math.abs(event.clientX - area.x - area.width / 2 - x) <= (wide * scale) / 2 && Math.abs(event.clientY - area.y - area.height / 2 - y) <= (high * scale) / 2;
    if (event.pointerType === 'mouse') {
      if (!inside) return close();
      zoom(scale > 1 ? 1 : 2.5, event.clientX, event.clientY);
    } else if (event.timeStamp - tapped < 300) {
      clearTimeout(wait);
      tapped = 0;
      zoom(scale > 1 ? 1 : 2.5, event.clientX, event.clientY);
    } else {
      tapped = event.timeStamp;
      wait = setTimeout(() => dialog.toggleAttribute('data-bare'), 300); // one tap: only the picture
    }
  };
  on(stage, 'pointerup', lift);
  on(stage, 'pointercancel', lift);
  on(dialog, 'wheel', (event) => {
    if (strip?.contains(event.target)) return;
    event.preventDefault();
    zoom(scale * Math.exp(-event.deltaY * (event.deltaMode ? 0.05 : 0.002)), event.clientX, event.clientY);
  }, { passive: false });
  on(dialog, 'keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const rtl = getComputedStyle(dialog).direction === 'rtl' ? -1 : 1;
    const side = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    const step = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[event.key];
    if (scale > 1 && step) {
      x += step[0];
      y += step[1];
      place();
    } else if (side) go(side * rtl);
    else if (event.key === 'Home') show(0);
    else if (event.key === 'End') show(n - 1);
    else if (event.key === '+' || event.key === '=') zoom(scale * 1.5);
    else if (event.key === '-') zoom(scale / 1.5);
    else if (event.key === '0') reset();
    else if (event.key.toLowerCase() === 'r') spin();
    else if (event.key.toLowerCase() === 'f' && full) fill();
    else if (event.key === ' ' && !event.target.closest('button, a')) run(!playing);
    else return;
    event.preventDefault();
    dialog.removeAttribute('data-bare');
  });
  on(dialog, 'focusin', ({ target }) => target !== stage && dialog.removeAttribute('data-bare'));
  on(document, 'visibilitychange', () => playing && clock && (document.hidden ? clock.pause() : clock.play()));
  on(document, 'fullscreenchange', () => {
    if (!full) return;
    const is = document.fullscreenElement === dialog;
    full.classList.toggle('wui-icon-expand', !is);
    full.classList.toggle('wui-icon-shrink', is);
    full.setAttribute('aria-label', t(is ? 'leaveFull' : 'full'));
    full.title = t(is ? 'leaveFull' : 'full');
  });
  on(window, 'resize', () => place());
  on(track, 'load', () => place(), { capture: true });

  let done = false;
  function close(fromBack = false) {
    if (done) return;
    done = true;
    run(false);
    clearTimeout(wait);
    stop.abort();
    if (document.fullscreenElement === dialog) document.exitFullscreen().catch(() => {});
    dialog.close();
    dialog.remove();
    if (!fromBack && history.state?.wuiView === token) {
      waitingBack++;
      addEventListener('popstate', () => { waitingBack--; }, { once: true });
      history.back();
    }
    closed?.(index);
  }
  on(dialog, 'cancel', (event) => {
    event.preventDefault();
    close();
  });
  on(dialog, 'close', () => close());
  on(window, 'popstate', () => !waitingBack && close(true));
  history.pushState({ wuiView: token }, '');

  document.body.append(dialog);
  dialog.showModal();
  draw();
  dialog.focus();
  return { close, dialog, get index() { return index; } };
}
