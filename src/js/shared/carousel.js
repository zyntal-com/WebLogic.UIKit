/**
 * The carousel: buttons, dots and, when asked for, moving by itself. The strip can always be scrolled by hand.
 * data-wui-ends="stop" (the default), "wrap" (jumps back) or "loop" (goes on round). Moving it yourself stops it moving
 * by itself for good. data-wui-pause="false": the pointer does not hold it. data-wui-controls="false": no bar of ours;
 * data-wui-slide="prev", "next" or a number (from 0) on your own buttons, inside it or with data-wui-target="#it".
 * data-wui-bar="top" puts our bar first.
 * Events: wui:slide before (can be refused) and wui:slid after, with detail { from, to, direction, relatedTarget }.
 */
import { fire, got, keep, forget } from './component.js';
import { h } from './dom.js';
import { t } from './text.js';

const still = matchMedia('(prefers-reduced-motion: reduce)');

export function carousel(holder, options = {}) {
  const had = got(holder, 'carousel');
  if (had) return had;
  const strip = holder.querySelector('.wui-slides');
  const slides = strip ? [...strip.children] : [];
  if (slides.length < 2) return null;
  const data = holder.dataset;
  const wait = Number(options.autoplay ?? (data.wuiAutoplay === '' || data.wuiAutoplay === 'true' ? 5000 : data.wuiAutoplay ?? 0)) || 0;
  const ends = options.ends ?? data.wuiEnds ?? (options.wrap ?? (data.wuiWrap !== undefined && data.wuiWrap !== 'false') ? 'wrap' : 'stop');
  const wrap = ends === 'wrap' || ends === 'loop';
  const loop = ends === 'loop';
  const holds = options.pause ?? data.wuiPause !== 'false';
  const controls = options.controls ?? data.wuiControls !== 'false';
  const keys = options.keys ?? data.wuiKeys !== 'false';
  const fade = holder.classList.contains('wui-carousel-fade');
  const stop = new AbortController();
  const signal = stop.signal;
  let at = 0;
  let byHand = true; // the strip says where we are, until code or a button has said
  let playing = wait > 0 && !still.matches;
  let timer = 0;
  let over = false;
  let inside = false;

  /** Moved by a person: it stays where they put it. */
  const mine = (run) => () => {
    stopPlaying();
    return run();
  };
  const button = (icon, label, run) => h('button', { type: 'button', class: `wui-button wui-plain wui-neutral wui-square wui-small wui-icon-${icon}`, 'aria-label': label, on: { click: run } });
  const back = button('left', t('back'), mine(() => prev()));
  const forward = button('right', t('forward'), mine(() => next()));
  const dots = slides.map((_, i) => h('button', { type: 'button', class: 'wui-slide-dot', 'aria-label': `${i + 1} / ${slides.length}`, on: { click: mine(() => to(i)) } }));
  const pause = wait > 0 ? button('pause', t('pause'), () => (playing ? stopPlaying() : play())) : null;
  const bar = h('div', { class: 'wui-slide-bar' }, pause, back, dots, forward);
  const theirs = () => [...document.querySelectorAll('[data-wui-slide]')].filter((one) => (one.dataset.wuiTarget ? document.querySelector(one.dataset.wuiTarget) === holder : one.closest('.wui-carousel') === holder));
  let looping = null; // ends a step round the end that is still going

  const labelled = slides.filter((slide) => !slide.hasAttribute('aria-label'));
  labelled.forEach((slide) => slide.setAttribute('aria-label', `${t('slide')} ${slides.indexOf(slide) + 1} / ${slides.length}`));
  const grouped = slides.filter((slide) => !slide.hasAttribute('role'));
  grouped.forEach((slide) => slide.setAttribute('role', 'group'));

  function draw() {
    dots.forEach((dot, i) => (i === at ? dot.setAttribute('aria-current', 'true') : dot.removeAttribute('aria-current')));
    theirs().filter((one) => /^\d+$/.test(one.dataset.wuiSlide)).forEach((one) => (Number(one.dataset.wuiSlide) === at ? one.setAttribute('aria-current', 'true') : one.removeAttribute('aria-current')));
    // The dot of the slide that is shown fills while its time runs.
    holder.toggleAttribute('data-playing', playing);
    // Never "disabled": the focus would be thrown off the button that was just pressed.
    back.setAttribute('aria-disabled', String(!wrap && at === 0));
    forward.setAttribute('aria-disabled', String(!wrap && at === slides.length - 1));
    if (fade) slides.forEach((slide, i) => {
      slide.toggleAttribute('data-on', i === at);
      slide.inert = i !== at;
    });
    if (pause) {
      pause.className = pause.className.replace(/wui-icon-\w+/, `wui-icon-${playing ? 'pause' : 'play'}`);
      pause.setAttribute('aria-label', t(playing ? 'pause' : 'play'));
    }
    // Read aloud when a person moves it, not while it moves by itself.
    strip.setAttribute('aria-live', playing ? 'off' : 'polite');
  }

  function tick() {
    clearTimeout(timer);
    if (!playing) return;
    const time = Number(slides[at].dataset.wuiInterval) || wait;
    holder.style.setProperty('--wui-wait', `${time}ms`);
    const dot = dots[at];
    if (holder.classList.contains('wui-carousel-progress')) {
      dot.removeAttribute('aria-current');
      dot.getBoundingClientRect();
      dot.setAttribute('aria-current', 'true');
    }
    timer = setTimeout(() => {
      // It waits while somebody points at it or is inside it, and while it is not seen.
      if ((over && holds) || inside || document.hidden || !holder.checkVisibility()) return tick();
      to(at === slides.length - 1 ? 0 : at + 1, true);
    }, time);
  }

  /** How far the strip has to go for this slide to stand where it belongs. */
  function off(slide) {
    const [a, b] = [slide.getBoundingClientRect(), strip.getBoundingClientRect()];
    if (holder.classList.contains('wui-carousel-center')) return a.left + a.width / 2 - b.left - b.width / 2;
    return getComputedStyle(strip).direction === 'rtl' ? a.right - b.right : a.left - b.left;
  }
  /** Scrolls until the slide is there; resolves when the movement is over. */
  function move(slide) {
    const by = off(slide);
    if (Math.abs(by) < 1) return Promise.resolve();
    return new Promise((resolve) => {
      let done = false;
      const end = () => {
        if (done) return;
        done = true;
        strip.removeEventListener('scrollend', end);
        resolve();
      };
      strip.addEventListener('scrollend', end);
      setTimeout(end, 900);
      strip.scrollBy({ left: by });
    });
  }
  /** Round the end: the slide that comes next is put after this one for the movement, then everything goes home. */
  function around(from, target, step) {
    looping?.();
    const moved = slides[target];
    const shift = () => strip.scrollBy({ left: off(slides[from]), behavior: 'instant' });
    strip.style.setProperty('scroll-snap-type', 'none');
    moved.style.order = step > 0 ? '1' : '-1';
    shift();
    let done = false;
    const home = () => {
      if (done) return;
      done = true;
      looping = null;
      moved.style.removeProperty('order');
      strip.scrollBy({ left: off(moved), behavior: 'instant' });
      strip.style.removeProperty('scroll-snap-type');
    };
    looping = home;
    return move(moved).then(home);
  }

  function to(index, itself = false, step = 0) {
    let target = Math.trunc(Number(index));
    if (!Number.isFinite(target)) return Promise.resolve(false);
    target = wrap || itself ? (target + slides.length) % slides.length : Math.max(0, Math.min(slides.length - 1, target));
    const from = at;
    const way = step || Math.sign(target - from) || 1;
    const rtl = getComputedStyle(strip).direction === 'rtl';
    const detail = { kind: 'carousel', from, to: target, direction: (way > 0) !== rtl ? 'left' : 'right', relatedTarget: slides[target] };
    if (target === from) {
      if (fade) return Promise.resolve(false);
    } else if (!fire(holder, 'slide', detail, true)) return Promise.resolve(false);
    at = target;
    byHand = false;
    draw();
    tick();
    const slid = () => {
      if (target !== from) fire(holder, 'slid', detail);
      return target !== from;
    };
    if (fade) return Promise.all(slides[target].getAnimations().map((one) => one.finished.catch(() => {}))).then(slid);
    const past = loop && target !== from && ((step > 0 || itself) && target < from ? 1 : step < 0 && target > from ? -1 : 0);
    if (past) return around(from, target, past).then(slid);
    looping?.();
    return move(slides[target]).then(slid);
  }
  const next = () => to(at + 1, false, 1);
  const prev = () => to(at - 1, false, -1);
  /** For a carousel that may be out of sight: only when it can be seen. */
  const nextWhenVisible = () => (!document.hidden && holder.checkVisibility({ visibilityProperty: true }) ? next() : Promise.resolve(false));
  function play() {
    if (!(wait > 0) || playing) return false;
    playing = true;
    draw();
    tick();
    return true;
  }
  function stopPlaying() {
    if (!playing) return false;
    playing = false;
    clearTimeout(timer);
    draw();
    return true;
  }

  const visible = new Set();
  const seen = new IntersectionObserver((entries) => {
    if (looping) return;
    for (const entry of entries) (entry.isIntersecting ? visible.add(entry.target) : visible.delete(entry.target));
    if (fade || !byHand) return;
    const first = slides.findIndex((slide) => visible.has(slide));
    if (first < 0 || first === at) return;
    const from = at;
    at = first;
    draw();
    tick();
    fire(holder, 'slid', { kind: 'carousel', from, to: at });
  }, { root: strip, threshold: 0.6 });
  slides.forEach((slide) => seen.observe(slide));

  for (const type of ['pointerdown', 'wheel', 'touchstart']) strip.addEventListener(type, () => { byHand = true; }, { signal, passive: true });
  if (!fade) strip.addEventListener('touchmove', () => stopPlaying(), { signal, passive: true });
  document.addEventListener('click', (event) => {
    const own = event.target.closest?.('[data-wui-slide]');
    if (!own || !theirs().includes(own)) return;
    event.preventDefault();
    const word = own.dataset.wuiSlide;
    stopPlaying();
    if (word === 'prev') prev();
    else if (word === 'next') next();
    else to(word);
  }, { signal });
  holder.addEventListener('pointerenter', () => { over = true; }, { signal });
  holder.addEventListener('pointerleave', () => { over = false; }, { signal });
  // Only the keyboard's focus holds it: after a click the focus stays on a button and would stop it for good.
  holder.addEventListener('focusin', (event) => { inside = event.target !== pause && event.target.matches(':focus-visible'); }, { signal });
  holder.addEventListener('focusout', ({ relatedTarget }) => { if (!holder.contains(relatedTarget)) inside = false; }, { signal });
  if (keys) strip.addEventListener('keydown', (event) => {
    if (event.target !== strip || !['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    stopPlaying();
    const rtl = getComputedStyle(strip).direction === 'rtl';
    const go = { ArrowRight: () => (rtl ? prev() : next()), ArrowLeft: () => (rtl ? next() : prev()), Home: () => to(0), End: () => to(slides.length - 1) }[event.key];
    if (!go) return;
    event.preventDefault();
    go();
  }, { signal });
  // A faded one has nothing to scroll: a finger's pull turns it.
  let pull = null;
  if (fade) {
    strip.addEventListener('pointerdown', (event) => { pull = event.clientX; }, { signal });
    strip.addEventListener('pointerup', (event) => {
      const by = pull === null ? 0 : event.clientX - pull;
      pull = null;
      if (Math.abs(by) < 40) return;
      stopPlaying();
      if ((by < 0) === (getComputedStyle(strip).direction !== 'rtl')) next();
      else prev();
    }, { signal });
  }

  strip.tabIndex = 0;
  if (controls) {
    if (data.wuiBar === 'top') holder.prepend(bar);
    else holder.append(bar);
  }
  draw();
  tick();

  return keep(holder, 'carousel', {
    element: holder,
    get index() { return at; },
    get isPlaying() { return playing; },
    to: (index) => to(index),
    next,
    prev,
    nextWhenVisible,
    play,
    pause: stopPlaying,
    dispose() {
      clearTimeout(timer);
      seen.disconnect();
      stop.abort();
      bar.remove();
      looping?.();
      holder.removeAttribute('data-playing');
      holder.style.removeProperty('--wui-wait');
      labelled.forEach((slide) => slide.removeAttribute('aria-label'));
      grouped.forEach((slide) => slide.removeAttribute('role'));
      slides.forEach((slide) => { slide.inert = false; slide.removeAttribute('data-on'); });
      strip.removeAttribute('aria-live');
      forget(holder, 'carousel');
    }
  });
}
