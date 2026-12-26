/**
 * data-wui="album": a shared album. A grid of pictures; one opens large with its comments beside it, and a comment can
 * belong to a spot on the picture.
 *
 *   <div data-wui="album" data-src="/albums/summer" data-live="album.summer" aria-label="Summer">
 *     <a href="/summer">Summer, 8 pictures</a>
 *   </div>
 *
 * data-src answers { title, me, pictures: [{ id, src, thumb, alt, title, by, at, comments, unread, thread }] }; `thread` is
 * the address of that picture's comments (without it: data-src/{id}/comments), with the same answers as data-wui="comments".
 * data-people="/names" is asked with ?q= for mentions. data-live: JSON { picture, comment } or { picture, removed }, or just
 * { picture } to have it read again. Code can do the same with a "wui:talk" event.
 * Keys: arrows go to the next picture, Escape closes; while a spot is chosen arrows move it (Shift faster), Enter places it.
 * Events: "wui:picture" { id }, "wui:comment" { picture, comment }, "wui:read" { picture, ids }.
 */
import { askServer, calm } from '../shared/ask.js';
import { h, id, rove } from '../shared/dom.js';
import * as live from '../shared/live.js';
import { language, t } from '../shared/text.js';
import { thread } from '../shared/thread.js';
import { pictureUrl } from '../shared/url.js';
import { classes } from '../shared/wrap.js';
import { parsed } from './comments.js';

const icon = (name) => h('i', { class: `wui-icon-${name}`, 'aria-hidden': 'true' });
const clamp = (n) => Math.min(1, Math.max(0, n));

export function start(element) {
  const { src, people, live: name } = element.dataset;
  if (!src) return;
  const stop = new AbortController();
  const { signal } = stop;
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal });
  const tell = (type, detail) => element.dispatchEvent(new CustomEvent(`wui:${type}`, { bubbles: true, detail }));
  const before = [...element.childNodes];
  const label = element.getAttribute('aria-label') || t('albumName');
  const undo = classes(element, 'wui-album');
  const status = h('p', { class: 'wui-talk-status', role: 'status' }, t('loading'));
  const grid = h('ul', { class: 'wui-album-grid', 'aria-label': label });

  const heading = h('h2', { id: id('picture'), dir: 'auto' });
  const counter = h('span', { class: 'wui-album-counter', dir: 'auto' });
  const closer = h('button', { type: 'button', class: 'wui-close', 'aria-label': t('close') });
  const image = h('img', { class: 'wui-album-picture', alt: '' });
  const pins = h('div', { class: 'wui-album-pins' });
  const cursor = h('span', { class: 'wui-album-pin wui-album-cursor', 'aria-hidden': 'true', hidden: true }, icon('plus'));
  const frame = h('div', { class: 'wui-album-frame' }, image, pins, cursor);
  const help = h('p', { class: 'wui-album-help', role: 'status' });
  const arrow = (way, words) => h('button', { type: 'button', class: `wui-album-step wui-album-${way}`, 'aria-label': words }, icon(way === 'back' ? 'left' : 'right'));
  const back = arrow('back', t('previousOne'));
  const next = arrow('next', t('nextOne'));
  const caption = h('p', { class: 'wui-album-caption', dir: 'auto' });
  const stage = h('div', { class: 'wui-album-stage' }, frame, back, next, help);
  const side = h('div', { class: 'wui-album-side' });
  const view = h('dialog', { class: 'wui-album-view', 'aria-labelledby': heading.id },
    h('div', { class: 'wui-album-head' }, heading, counter, closer),
    h('div', { class: 'wui-album-main' }, h('div', { class: 'wui-album-left' }, stage, caption), side));
  element.replaceChildren(status, grid, view);

  let me = null;
  let pictures = [];
  let at = -1;
  let talk = null;
  let points = [];
  let spot = null; // the spot chosen for the comment being written
  let picking = false;
  let aim = { x: 0.5, y: 0.5 };
  const drafts = new Map();
  const counted = new Map(); // picture id -> comments already counted from live news

  const current = () => pictures[at];
  const count = (n) => `${n} ${t(n === 1 ? 'talkOne' : 'talkMany')}`;

  function badge(picture) {
    const { tile } = picture;
    tile.setAttribute('aria-label', [picture.title || picture.alt, picture.comments ? count(picture.comments) : '', picture.unread ? `${picture.unread} ${t('noteNew')}` : ''].filter(Boolean).join(', '));
    tile.toggleAttribute('data-unread', picture.unread > 0);
    const marks = tile.querySelector('.wui-album-marks');
    marks.replaceChildren(...[
      picture.unread > 0 && h('span', { class: 'wui-album-new' }, `${picture.unread} ${t('noteNew')}`),
      picture.comments > 0 && h('span', { class: 'wui-album-count' }, icon('comments'), String(picture.comments))
    ].filter(Boolean));
  }

  function tiles() {
    grid.replaceChildren(...pictures.map((picture, i) => {
      picture.tile = h('button', { type: 'button', class: 'wui-album-tile', 'data-at': i, 'aria-haspopup': 'dialog' },
        h('img', { src: picture.thumb, alt: '', loading: 'lazy', decoding: 'async' }), h('span', { class: 'wui-album-marks', 'aria-hidden': 'true' }));
      badge(picture);
      return h('li', {}, picture.tile);
    }));
    status.textContent = pictures.length ? '' : t('albumEmpty');
  }

  async function load() {
    try {
      const data = await askServer(src, {}, { signal });
      if (signal.aborted) return;
      if (!Array.isArray(data?.pictures)) throw new Error('wui: an album has pictures.');
      me = data.me || null;
      const open = current()?.id;
      const kept = grid.contains(document.activeElement) ? Number(document.activeElement.dataset.at) : null;
      pictures = data.pictures.filter((one) => one && one.id !== undefined && pictureUrl(one.src)).map((one) => {
        const key = String(one.id);
        const own = new URL(src, document.baseURI);
        return {
          id: key,
          src: pictureUrl(one.src),
          thumb: pictureUrl(one.thumb) || pictureUrl(one.src),
          alt: String(one.alt ?? ''),
          title: String(one.title ?? ''),
          by: String(one.by ?? ''),
          at: one.at || '',
          comments: Math.max(0, Number(one.comments) || 0),
          unread: Math.max(0, Number(one.unread) || 0),
          thread: typeof one.thread === 'string' && one.thread ? one.thread : `${own.pathname.replace(/\/$/, '')}/${encodeURIComponent(key)}/comments${own.search}`
        };
      });
      counted.clear();
      tiles();
      if (kept !== null) pictures[Math.min(kept, pictures.length - 1)]?.tile.focus();
      if (view.open) {
        at = pictures.findIndex((one) => one.id === open);
        if (at < 0) view.close();
      }
    } catch {
      if (!signal.aborted) status.textContent = t('notLoaded');
    }
  }
  const reload = calm(() => load(), 500);

  // ── Spots on the picture ──
  function drawPins() {
    pins.replaceChildren(...points.map((one) => {
      const pin = h('button', { type: 'button', class: 'wui-album-pin', 'data-comment': one.id, 'aria-label': `${t('talkShowSpot')} ${one.n}, ${one.name}` }, h('span', {}, String(one.n)));
      pin.style.setProperty('--x', `${one.x * 100}%`);
      pin.style.setProperty('--y', `${one.y * 100}%`);
      return pin;
    }));
    if (spot) {
      const mark = h('span', { class: 'wui-album-pin wui-album-draft', 'aria-hidden': 'true' }, icon('pin'));
      mark.style.setProperty('--x', `${spot.x * 100}%`);
      mark.style.setProperty('--y', `${spot.y * 100}%`);
      pins.append(mark);
    }
  }
  function drawCursor() {
    cursor.style.setProperty('--x', `${aim.x * 100}%`);
    cursor.style.setProperty('--y', `${aim.y * 100}%`);
  }
  function pickSpot(yes) {
    picking = yes;
    frame.toggleAttribute('data-picking', yes);
    cursor.hidden = !yes;
    help.textContent = yes ? t('talkSpotHelp') : '';
    if (yes) {
      aim = spot || { x: 0.5, y: 0.5 };
      drawCursor();
      frame.tabIndex = 0;
      frame.setAttribute('role', 'application');
      frame.setAttribute('aria-label', t('talkSpotHelp'));
      frame.focus();
    } else {
      frame.removeAttribute('tabindex');
      frame.removeAttribute('role');
      frame.removeAttribute('aria-label');
    }
  }
  function setSpot(next) {
    spot = next;
    talk?.point(next);
    drawPins();
  }
  function placed(point) {
    pickSpot(false);
    setSpot(point);
    talk?.write();
  }

  // ── The large view ──
  function show(index) {
    at = (index + pictures.length) % pictures.length;
    const picture = current();
    talk?.stop();
    pickSpot(false);
    spot = null;
    points = [];
    drawPins();
    heading.textContent = picture.title || picture.alt || label;
    counter.textContent = `${(at + 1).toLocaleString(language())} ${t('albumOf')} ${pictures.length.toLocaleString(language())}`;
    caption.textContent = picture.by;
    frame.classList.remove('wui-album-broken');
    image.src = picture.src;
    image.alt = picture.alt || picture.title;
    back.hidden = next.hidden = pictures.length < 2;
    side.replaceChildren();
    const host = h('div', {});
    side.append(h('h3', { class: 'wui-talk-title' }, t('talkComments')), host);
    talk = thread(host, {
      src: picture.thread,
      people,
      drafts,
      signal,
      spot: { toggle: () => (picking || spot ? (pickSpot(false), setSpot(null)) : pickSpot(true)), clear: () => { pickSpot(false); setSpot(null); } },
      show(key) {
        hot(key, true);
        stage.scrollIntoView({ block: 'nearest' });
        pins.querySelector(`[data-comment="${CSS.escape(key)}"]`)?.focus();
      },
      hot,
      changed({ total, unread, points: list }) {
        points = list;
        drawPins();
        picture.comments = total;
        picture.unread = unread;
        badge(picture);
      },
      posted: (comment) => tell('comment', { picture: picture.id, comment }),
      read: (ids) => tell('read', { picture: picture.id, ids })
    });
    tell('picture', { id: picture.id });
  }
  function hot(key, yes) {
    pins.querySelector(`[data-comment="${CSS.escape(key)}"]`)?.toggleAttribute('data-hot', yes);
  }
  const step = (by) => show(at + by);

  on(grid, 'click', ({ target }) => {
    const tile = target.closest('[data-at]');
    if (!tile) return;
    view.showModal();
    show(Number(tile.dataset.at));
    closer.focus();
  });
  on(grid, 'keydown', (event) => rove(event, pictures.map((one) => one.tile), { horizontal: true }));
  on(view, 'close', () => {
    talk?.stop();
    talk = null;
    pickSpot(false);
    spot = null;
    image.removeAttribute('src');
    current()?.tile.focus();
  });
  on(closer, 'click', () => view.close());
  on(back, 'click', () => step(-1));
  on(next, 'click', () => step(1));
  on(image, 'error', () => {
    if (!image.getAttribute('src')) return;
    frame.classList.add('wui-album-broken');
    help.textContent = t('albumNoPicture');
  });
  on(pins, 'click', ({ target }) => {
    const pin = target.closest('button[data-comment]');
    if (pin && !picking) talk?.focus(pin.dataset.comment);
  });
  on(frame, 'click', (event) => {
    if (!picking) return;
    const box = image.getBoundingClientRect();
    placed({ x: clamp((event.clientX - box.left) / box.width), y: clamp((event.clientY - box.top) / box.height) });
  });
  on(view, 'keydown', (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (picking) {
      const far = event.shiftKey ? 0.1 : 0.02;
      const move = { ArrowLeft: [-far, 0], ArrowRight: [far, 0], ArrowUp: [0, -far], ArrowDown: [0, far] }[event.key];
      if (move && event.target === frame) {
        aim = { x: clamp(aim.x + move[0]), y: clamp(aim.y + move[1]) };
        drawCursor();
      } else if ((event.key === 'Enter' || event.key === ' ') && event.target === frame) placed(aim);
      else if (event.key === 'Escape') {
        pickSpot(false);
        talk?.write();
      } else return;
      event.preventDefault();
      return;
    }
    if (event.target.closest('textarea, input, [popover], [role="listbox"]') || pictures.length < 2) return;
    const rtl = getComputedStyle(view).direction === 'rtl';
    const by = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1 }[event.key];
    if (!by) return;
    event.preventDefault();
    const held = document.activeElement;
    step(by);
    if (!held?.isConnected) closer.focus();
  });
  // A finger across the picture turns the page.
  let swipe = null;
  on(stage, 'pointerdown', (event) => { swipe = event.pointerType === 'mouse' || picking || pictures.length < 2 ? null : [event.clientX, event.clientY]; });
  on(stage, 'pointercancel', () => { swipe = null; });
  on(stage, 'pointerup', (event) => {
    if (!swipe) return;
    const [dx, dy] = [event.clientX - swipe[0], event.clientY - swipe[1]];
    swipe = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    step((dx < 0) !== (getComputedStyle(view).direction === 'rtl') ? 1 : -1);
  });

  // ── News from outside ──
  function receive(message) {
    const picture = pictures.find((one) => one.id === String(message?.picture));
    if (!picture) return reload();
    if (view.open && picture === current()) return talk?.receive(message); // the thread counts it itself
    const { comment, removed } = message;
    if (!comment && removed === undefined) return reload();
    const seen = counted.get(picture.id) || new Set();
    counted.set(picture.id, seen);
    if (removed !== undefined) {
      picture.comments = Math.max(0, picture.comments - 1);
      seen.delete(String(removed));
    } else if (comment.edited || seen.has(String(comment.id))) return; // counted before
    else {
      seen.add(String(comment.id));
      picture.comments++;
      if (!me || String(comment.by?.id) !== String(me.id)) picture.unread++;
    }
    badge(picture);
  }
  on(element, 'wui:talk', ({ detail }) => receive(detail));
  const quiet = name ? live.each(name, (value) => receive(parsed(value))) : () => {};
  load();

  return () => {
    stop.abort();
    quiet();
    reload.cancel();
    talk?.stop();
    if (view.open) view.close();
    element.replaceChildren(...before);
    undo();
  };
}
