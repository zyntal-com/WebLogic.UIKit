/**
 * data-wui="slider" around pictures or any slides (each child is one; in a list each <li>). Without the script it is a strip that
 * scrolls sideways.
 *
 *   <div data-wui="slider" data-look="slide" aria-label="New in the shop">
 *     <img src="/quay.jpg" alt="The new quay">
 *     <figure><img src="/lamp.jpg" alt=""><figcaption>Brass lamps are back</figcaption></figure>
 *   </div>
 *
 * data-look: "slide" (default), "fade", "cards" (in depth, the neighbours at the sides), "zoom" (slowly closer) or "stories"
 * (bars at the top; tap the side to go on, hold to wait). data-thumbs: small pictures below instead of dots. data-vertical: up and
 * down. data-ratio="4/3": the shape of pictures. data-once: it stops at the ends. data-open: a picture opens large.
 * It moves by itself only with data-autoplay="5" (seconds); then there is a pause button, and it waits while pointed at, while it
 * has the focus, off screen, in a hidden tab, and never starts for someone who asked for less movement.
 * Keys: arrows, Home and End. Event: "wui:slide" { index }.
 */
import { h } from '../shared/dom.js';
import { lightbox } from '../shared/lightbox.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';
import { pictureUrl } from '../shared/url.js';

const LOOKS = new Set(['slide', 'fade', 'cards', 'zoom', 'stories']);

export function start(track) {
  const slides = [...track.children];
  const n = slides.length;
  if (n < 2) return;
  const look = LOOKS.has(track.dataset.look) ? track.dataset.look : 'slide';
  const stories = look === 'stories';
  const vertical = track.dataset.vertical !== undefined && !stories;
  const loop = track.dataset.once === undefined;
  const seconds = Math.max(1, Number(track.dataset.autoplay) || 5);
  const auto = track.dataset.autoplay !== undefined;
  const stop = new AbortController();
  const on = (target, type, handler, more = {}) => target.addEventListener(type, handler, { signal: stop.signal, ...more });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  let at = Math.max(0, Math.min(n - 1, Number(track.dataset.at) || 0));
  let wanted = auto && !reduced.matches;
  let pointed = false;
  let focused = false;
  let held = false;
  let seen = true;
  let view = null;
  let clock = null;
  let clockAt = -1;
  const places = new Array(n).fill(null);

  // What the slides had, to give back.
  const had = slides.map((one) => ({ role: one.getAttribute('role'), label: one.getAttribute('aria-label'), description: one.getAttribute('aria-roledescription') }));
  const hadTab = track.getAttribute('tabindex');
  const name = track.getAttribute('aria-label') || t('viewCarousel');

  const box = h('div', { class: `wui-slider wui-slider-${look}${vertical ? ' wui-slider-vertical' : ''}`, role: 'region', 'aria-roledescription': t('viewCarousel'), 'aria-label': name, 'data-wui-size': track.dataset.wuiSize });
  const ratio = /^\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*$/.exec(track.dataset.ratio || '');
  if (ratio) box.style.setProperty('--view-ratio', `${ratio[1]} / ${ratio[2]}`);
  box.style.setProperty('--hold', `${seconds + 2}s`);
  track.replaceWith(box);
  const stage = h('div', { class: 'wui-slider-stage' }, track);
  box.append(stage);
  const undo = classes(track, 'wui-slider-track');
  track.tabIndex = 0;
  slides.forEach((one, i) => {
    one.setAttribute('role', 'group');
    one.setAttribute('aria-roledescription', t('viewSlide'));
    if (!had[i].label) one.setAttribute('aria-label', `${i + 1} / ${n}`);
    one.classList.add('wui-slider-item');
  });

  const button = (icon, label, run, extra) => h('button', { type: 'button', class: `wui-button wui-neutral wui-square wui-icon-${icon} ${extra}`, 'aria-label': label, title: label, on: { click: run } });
  const previous = stories ? null : button(vertical ? 'up' : 'left', t('previousOne'), () => go(-1), 'wui-slider-step wui-slider-previous');
  const next = stories ? null : button(vertical ? 'down' : 'right', t('nextOne'), () => go(1), 'wui-slider-step wui-slider-next');
  if (previous) stage.append(previous, next);
  const play = auto || stories ? button('pause', t('pause'), () => {
    wanted = !wanted;
    // Asked for: it goes although the pointer and the focus are still here.
    if (wanted) pointed = focused = false;
    update();
  }, 'wui-slider-play wui-plain wui-small') : null;

  const thumbs = track.dataset.thumbs !== undefined && !stories;
  const nameAt = (i) => slides[i].dataset.title || slides[i].querySelector('img')?.alt || `${i + 1}`;
  const marks = slides.map((slide, i) => {
    const source = thumbs ? pictureUrl((slide.matches('img') ? slide : slide.querySelector('img'))?.getAttribute('src')) : '';
    return h('button', { type: 'button', class: source || thumbs ? 'wui-slider-thumb' : 'wui-slider-dot', 'aria-label': `${i + 1} / ${n}: ${nameAt(i)}`, on: { click: () => show(i, i > at ? 1 : -1) } },
      thumbs ? (source ? h('img', { src: source, alt: '', loading: 'lazy' }) : String(i + 1)) : null, h('i', { 'aria-hidden': 'true' }));
  });
  const row = h('div', { class: thumbs ? 'wui-slider-thumbs' : 'wui-slider-dots' }, marks);
  const bar = h('div', { class: 'wui-slider-bar' }, play, row);
  if (stories) stage.append(bar);
  else box.append(bar);

  const distance = (i, current, dir) => {
    if (!loop) return i - current;
    let d = (((i - current) % n) + n) % n;
    if (d * 2 > n || (d * 2 === n && dir > 0)) d -= n;
    return d;
  };
  const far = look === 'cards' ? 2 : 1;
  function position(i, d) {
    const slide = slides[i];
    places[i] = d;
    slide.style.setProperty('--d', String(d));
    slide.style.setProperty('--a', String(Math.abs(d)));
    slide.toggleAttribute('data-far', Math.abs(d) > far);
  }
  /** Every slide gets its distance from the one shown; one that goes round is put on the other side first, unseen. */
  function arrange(dir, steps) {
    const to = slides.map((_, i) => distance(i, at, dir));
    const jump = [];
    to.forEach((d, i) => {
      if (places[i] !== null && places[i] !== d + steps) jump.push(i);
    });
    if (jump.length) {
      for (const i of jump) {
        slides[i].dataset.still = '';
        position(i, to[i] + steps);
      }
      track.getBoundingClientRect();
      for (const i of jump) delete slides[i].dataset.still;
    }
    to.forEach((d, i) => position(i, d));
    slides.forEach((one, i) => {
      one.inert = i !== at;
      one.toggleAttribute('data-front', i === at);
    });
  }

  function show(index, dir = 1) {
    const to = loop ? ((index % n) + n) % n : Math.max(0, Math.min(n - 1, index));
    if (to === at) return update();
    const steps = loop ? distance(to, at, dir) : to - at;
    at = to;
    arrange(Math.sign(steps) || dir, steps);
    clock?.cancel();
    clock = null;
    update();
    track.dispatchEvent(new CustomEvent('wui:slide', { bubbles: true, detail: { index: at } }));
  }
  function go(by) {
    const hadFocus = slides[at].contains(document.activeElement);
    show(at + by, by);
    if (hadFocus) track.focus({ preventScroll: true });
  }

  const running = () => wanted && !pointed && !focused && !held && !view && seen && !document.hidden;
  function update() {
    marks.forEach((mark, i) => {
      if (i === at) mark.setAttribute('aria-current', 'true');
      else mark.removeAttribute('aria-current');
      mark.toggleAttribute('data-past', i < at);
    });
    if (thumbs && marks[at].isConnected) {
      const [outer, inner] = [row.getBoundingClientRect(), marks[at].getBoundingClientRect()];
      if (inner.left < outer.left || inner.right > outer.right) row.scrollTo({ left: row.scrollLeft + inner.left - outer.left - (outer.width - inner.width) / 2, behavior: reduced.matches ? 'auto' : 'smooth' });
    }
    if (previous) {
      previous.disabled = !loop && at === 0;
      next.disabled = !loop && at === n - 1;
    }
    if (play) {
      play.classList.toggle('wui-icon-pause', wanted);
      play.classList.toggle('wui-icon-play', !wanted);
      const label = t(wanted ? 'pause' : 'play');
      play.setAttribute('aria-label', label);
      play.title = label;
    }
    track.setAttribute('aria-live', running() ? 'off' : 'polite');
    box.toggleAttribute('data-waiting', (auto || stories) && !running());
    box.toggleAttribute('data-playing', wanted);
    if (!wanted) {
      clock?.cancel();
      clock = null;
      return;
    }
    if (clock && clockAt !== at) {
      clock.cancel();
      clock = null;
    }
    if (!clock) {
      clockAt = at;
      clock = marks[at].querySelector('i').animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: seconds * 1000, fill: 'forwards' });
      clock.onfinish = () => {
        if (!loop && at === n - 1) {
          wanted = false;
          update();
        } else show(at + 1, 1);
      };
    }
    if (running()) clock.play();
    else clock.pause();
  }

  // Pulling by hand.
  let drag = null;
  let swallow = false;
  const sign = () => (!vertical && getComputedStyle(box).direction === 'rtl' ? -1 : 1);
  on(stage, 'pointerdown', (event) => {
    swallow = false;
    if (event.button !== 0 || event.target.closest('button, input, select, textarea, video, .wui-slider-bar')) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp, going: false, by: 0 };
    if (stories) {
      held = true;
      update();
    }
  });
  on(window, 'pointermove', (event) => {
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    const along = vertical ? dy : dx;
    const across = vertical ? dx : dy;
    if (!drag.going) {
      if (Math.abs(along) < 8 || Math.abs(along) < Math.abs(across)) return;
      drag.going = true;
      held = true;
      box.dataset.pulling = '';
      update();
    }
    const size = vertical ? track.clientHeight : track.clientWidth;
    const by = Math.max(-1, Math.min(1, (along * sign()) / size));
    // With two slides the other one comes from the side the hand makes room on.
    if (n === 2 && loop && by && Math.sign(by) !== Math.sign(drag.by)) position(1 - at, by < 0 ? 1 : -1);
    drag.by = by;
    box.style.setProperty('--drag', String(!loop && ((at === 0 && by > 0) || (at === n - 1 && by < 0)) ? by / 4 : by));
  });
  const release = (event) => {
    if (event.pointerId !== drag?.id) return;
    const was = drag;
    drag = null;
    held = false;
    delete box.dataset.pulling;
    box.getBoundingClientRect();
    box.style.removeProperty('--drag');
    if (!was.going) {
      // Stories: a short tap goes on, on the first third back.
      if (stories && event.type === 'pointerup' && event.timeStamp - was.at < 350 && !event.target.closest?.('a, button')) {
        const area = stage.getBoundingClientRect();
        const share = (event.clientX - area.x) / area.width;
        go((sign() > 0 ? share < 0.33 : share > 0.67) ? -1 : 1);
      } else {
        if (stories && event.timeStamp - was.at >= 350) swallow = true;
        update();
      }
      return;
    }
    swallow = true;
    const fast = Math.abs(was.by) / Math.max(1, event.timeStamp - was.at) > 0.0008;
    if (event.type === 'pointerup' && (Math.abs(was.by) > 0.2 || fast)) go(was.by < 0 ? 1 : -1);
    else update();
  };
  on(window, 'pointerup', release);
  on(window, 'pointercancel', release);
  on(stage, 'dragstart', (event) => event.preventDefault());
  on(stage, 'click', (event) => {
    if (swallow) {
      swallow = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (look === 'cards' && event.target === track) { // a neighbour: inert, so the click lands on the strip
      const area = slides[at].getBoundingClientRect();
      if (event.clientX < area.left) go(-sign());
      else if (event.clientX > area.right) go(sign());
      return;
    }
    const picture = event.target.closest('.wui-slider-item img');
    if (track.dataset.open === undefined || !picture || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const shown = slides.map((slide, i) => {
      const image = slide.matches('img') ? slide : slide.querySelector('img');
      if (!image) return null;
      const src = pictureUrl(image.closest('a[href]')?.getAttribute('href')) || pictureUrl(image.getAttribute('src'));
      return src ? { i, src, thumb: pictureUrl(image.getAttribute('src')), alt: image.alt, caption: slide.querySelector('figcaption')?.textContent.trim() || image.alt } : null;
    }).filter(Boolean);
    view = lightbox({
      items: shown, at: shown.findIndex((one) => one.i === at), home: box, seconds,
      closed: (index) => {
        view = null;
        show(shown[index].i);
        if (box.isConnected) track.focus({ preventScroll: true });
      }
    });
    update();
  }, { capture: true });

  on(box, 'keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest('input, select, textarea')) return;
    const rtl = sign();
    const [back, forth] = vertical ? ['ArrowUp', 'ArrowDown'] : rtl > 0 ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
    if (event.key === back) go(-1);
    else if (event.key === forth) go(1);
    else if (event.key === 'Home') show(0, -1);
    else if (event.key === 'End') show(n - 1, 1);
    else if ((event.key === 'Enter' || event.key === ' ') && event.target === track) {
      const picture = slides[at].matches('img') ? slides[at] : slides[at].querySelector('img');
      if (track.dataset.open !== undefined && picture) picture.click();
      else if (play) play.click();
      else return;
    } else return;
    event.preventDefault();
    if (marks.includes(document.activeElement)) marks[at].focus();
  });

  on(box, 'pointerenter', (event) => {
    if (event.pointerType !== 'mouse') return;
    pointed = true;
    update();
  });
  on(box, 'pointerleave', () => {
    if (!pointed) return;
    pointed = false;
    update();
  });
  on(box, 'focusin', ({ target }) => {
    if (target === play || !target.matches(':focus-visible')) return;
    focused = true;
    update();
  });
  on(box, 'focusout', ({ relatedTarget }) => {
    if (!focused || box.contains(relatedTarget)) return;
    focused = false;
    update();
  });
  on(document, 'visibilitychange', () => update());
  on(reduced, 'change', () => {
    if (reduced.matches) wanted = false;
    update();
  });
  const visible = new IntersectionObserver(([one]) => {
    seen = one.isIntersecting;
    update();
  }, { threshold: 0.35 });
  visible.observe(box);

  arrange(1, 0);
  if (stories) wanted = auto && !reduced.matches;
  update();

  return () => {
    stop.abort();
    visible.disconnect();
    clock?.cancel();
    view?.close();
    undo();
    slides.forEach((one, i) => {
      one.inert = false;
      one.classList.remove('wui-slider-item');
      one.removeAttribute('data-front');
      one.removeAttribute('data-far');
      one.style.removeProperty('--d');
      one.style.removeProperty('--a');
      for (const [attribute, value] of [['role', had[i].role], ['aria-label', had[i].label], ['aria-roledescription', had[i].description]]) {
        if (value === null) one.removeAttribute(attribute);
        else one.setAttribute(attribute, value);
      }
    });
    track.removeAttribute('aria-live');
    if (hadTab === null) track.removeAttribute('tabindex');
    if (stage.contains(track)) box.replaceWith(track);
    else box.replaceWith(...stage.querySelectorAll(':scope > :not(button, .wui-slider-bar)'));
  };
}
