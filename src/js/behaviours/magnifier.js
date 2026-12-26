/**
 * data-wui="magnifier": a loupe over a picture.
 *
 *   <figure data-wui="magnifier" data-zoom="3">
 *     <img src="/chart.jpg" alt="Chart of the harbour" data-large="/chart-large.jpg">
 *   </figure>
 *
 * data-zoom is how much it magnifies (2.5, from 1.5 to 8); data-large is a sharper picture for the loupe, fetched when first used.
 * A mouse just points. A finger: tap the picture, then pull; tap again to put the loupe away. Keys: the button turns it on, arrows
 * move (with Shift in larger steps), plus and minus change the zoom, Escape puts it away.
 */
import { h } from '../shared/dom.js';
import { safeSrc } from '../shared/pictures.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';

export function start(holder) {
  const image = holder.querySelector('img');
  if (!image) return;
  const parent = image.parentElement;
  const undo = classes(holder, 'wui-magnifier');
  const stop = new AbortController();
  const { signal } = stop;
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal });
  let zoom = Math.max(1.5, Math.min(8, Number(holder.dataset.zoom) || 2.5));
  let at = [0.5, 0.5];
  let held = false; // on by tap or keys, not only by a passing mouse
  const stage = h('div', { class: 'wui-magnifier-stage' });
  const large = h('img', { alt: '', draggable: 'false' });
  const lens = h('div', { class: 'wui-lens', 'aria-hidden': 'true', hidden: true }, large);
  const button = h('button', { type: 'button', class: 'wui-pic-button wui-icon-zoomin', 'aria-pressed': 'false', 'aria-label': t('picLoupe'), 'aria-description': t('picLoupeHelp') });
  const status = h('span', { class: 'wui-sr', role: 'status' });
  image.before(stage);
  stage.append(image, lens, button, status);

  function place(finger = false) {
    const box = image.getBoundingClientRect();
    const own = stage.getBoundingClientRect();
    if (!box.width) return;
    const size = lens.offsetWidth || 160;
    const [x, y] = [at[0] * box.width, at[1] * box.height];
    // Above the finger, so that the finger does not hide what it looks at.
    const up = finger ? (y > size * 0.8 ? size * 0.7 : -size * 0.7) : 0;
    lens.style.setProperty('transform', `translate(${box.x - own.x + x - size / 2}px, ${box.y - own.y + y - size / 2 - up}px)`);
    large.style.setProperty('width', `${box.width * zoom}px`);
    large.style.setProperty('height', `${box.height * zoom}px`);
    large.style.setProperty('transform', `translate(${size / 2 - x * zoom - 2}px, ${size / 2 - y * zoom - 2}px)`);
  }
  function show(on_, finger) {
    if (on_ && !large.getAttribute('src')) large.src = safeSrc(image.dataset.large) || image.currentSrc || image.src;
    lens.hidden = !on_;
    if (on_) place(finger);
  }
  function hold(value) {
    held = value;
    button.setAttribute('aria-pressed', String(value));
    button.className = `wui-pic-button wui-icon-${value ? 'zoomout' : 'zoomin'}`;
    stage.toggleAttribute('data-held', value);
    show(value);
  }
  const point = (event) => {
    const box = image.getBoundingClientRect();
    at = [(event.clientX - box.x) / box.width, (event.clientY - box.y) / box.height].map((value) => Math.max(0, Math.min(1, value)));
  };

  on(button, 'click', () => hold(!held));
  let down = null;
  on(stage, 'pointerdown', (event) => {
    if (button.contains(event.target) || event.button !== 0) return;
    down = [event.clientX, event.clientY, held];
    if (event.pointerType !== 'mouse' && held) {
      stage.setPointerCapture(event.pointerId);
      point(event);
      show(true, true);
    }
  });
  on(stage, 'pointermove', (event) => {
    if (button.contains(event.target)) return void (held || show(false));
    if (event.pointerType === 'mouse') {
      point(event);
      show(true);
    } else if (held && down) {
      point(event);
      show(true, true);
    }
  });
  on(stage, 'pointerup', (event) => {
    if (!down) return;
    const tap = Math.hypot(event.clientX - down[0], event.clientY - down[1]) < 8;
    const was = down[2];
    down = null;
    if (event.pointerType === 'mouse' || !tap) return;
    point(event);
    hold(!was);
  });
  on(stage, 'pointercancel', () => { down = null; });
  on(stage, 'pointerleave', (event) => event.pointerType === 'mouse' && !held && show(false));
  on(stage, 'keydown', (event) => {
    const step = (event.shiftKey ? 0.12 : 0.03);
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (event.key === 'Escape' && !lens.hidden) hold(false);
    else if (held && move) {
      at = at.map((value, i) => Math.max(0, Math.min(1, value + move[i] * step)));
      show(true);
    } else if (held && ['+', '=', '-'].includes(event.key)) {
      zoom = Math.max(1.5, Math.min(8, zoom + (event.key === '-' ? -0.5 : 0.5)));
      status.textContent = `${zoom}×`;
      place();
    } else return;
    event.preventDefault();
    event.stopPropagation();
  });
  on(stage, 'dragstart', (event) => event.preventDefault());
  const resize = new ResizeObserver(() => !lens.hidden && place());
  resize.observe(stage);
  return () => {
    stop.abort();
    resize.disconnect();
    if (stage.contains(image)) {
      if (stage.isConnected) stage.before(image);
      else parent.prepend(image);
    }
    stage.remove();
    undo();
  };
}
