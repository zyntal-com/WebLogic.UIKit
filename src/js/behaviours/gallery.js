/**
 * data-wui="gallery" on a list of pictures, each a link to the large one. Without the script it is a tidy grid of links.
 *
 *   <ul data-wui="gallery" data-look="justified" aria-label="Summer range">
 *     <li><a href="/pictures/lamp.jpg"><img src="/pictures/lamp-small.jpg" alt="Brass lamp" width="400" height="300"></a></li>
 *   </ul>
 *
 * data-look="grid" (default), "masonry" or "justified" (rows of equal height); --wui-shot sets the size, such as data-size="s | l".
 * A picture opens large (zoom, swipe, slideshow, download; see shared/lightbox.js). The caption is data-caption on the <li>, a
 * <figcaption>, or the alt text. data-seconds="6" is the slideshow's pace.
 * data-select="chosen" adds a "Select" button and a box on every picture (name="chosen", value the <li>'s data-id); a finger
 * resting on a picture starts it too, Shift takes a range, Space ticks the focused one, Escape leaves. data-actions="some-id"
 * shows that element only while something is selected. data-more="/address" adds "Show more": the answer is
 * { "items": [{ "id", "src", "thumb", "alt", "caption", "width", "height" }], "more": "/next/address" }.
 * Events: "wui:open" { index, src } (preventDefault() keeps the window closed), "wui:select" { values, count }, "wui:more".
 */
import { askServer } from '../shared/ask.js';
import { h } from '../shared/dom.js';
import { lightbox } from '../shared/lightbox.js';
import { notify } from '../shared/notify.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';
import { pictureUrl } from '../shared/url.js';

const HOLD = 500;

export function start(list) {
  const stop = new AbortController();
  const on = (target, type, handler, more = {}) => target.addEventListener(type, handler, { signal: stop.signal, ...more });
  const undo = [classes(list, 'wui-gallery')];
  const select = list.dataset.select;
  const dressed = new Map(); // item -> what to take back
  let selecting = false;
  let view = null;
  let last = null; // for Shift
  let held = false;

  const items = () => [...list.children].filter((one) => one.querySelector('img'));
  const boxOf = (item) => item.querySelector('input[type="checkbox"]');
  const captionOf = (item) => item.dataset.caption ?? item.querySelector('figcaption')?.textContent.trim() ?? item.querySelector('img').alt;
  const entry = (item) => {
    const image = item.querySelector('img');
    const link = item.querySelector('a[href]');
    const thumb = pictureUrl(image.getAttribute('src'));
    return { item, src: pictureUrl(link?.getAttribute('href')) || thumb, thumb, alt: image.alt, caption: captionOf(item) };
  };

  // Masonry: short rows, and every picture takes as many as it is high; the order stays left to right.
  const sizes = new ResizeObserver((entries) => {
    if (list.dataset.look !== 'masonry') return;
    for (const { target, borderBoxSize } of entries) {
      const item = target.parentElement;
      const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
      if (item) item.style.setProperty('grid-row-end', `span ${Math.max(1, Math.ceil((borderBoxSize[0].blockSize + gap) / 2))}`);
    }
  });

  function dress(item) {
    if (dressed.has(item)) return;
    const image = item.querySelector('img');
    const back = [];
    const set = (element, name, value) => {
      if (element.hasAttribute(name)) return;
      element.setAttribute(name, value);
      back.push(() => element.removeAttribute(name));
    };
    set(image, 'loading', 'lazy');
    set(image, 'decoding', 'async');
    const measure = () => {
      const w = Number(image.getAttribute('width')) || image.naturalWidth;
      const hi = Number(image.getAttribute('height')) || image.naturalHeight;
      if (w > 0 && hi > 0) item.style.setProperty('--ratio', (w / hi).toFixed(4));
    };
    const state = () => {
      item.dataset.state = !image.complete ? 'loading' : image.naturalWidth ? 'loaded' : 'failed';
      measure();
    };
    image.addEventListener('load', state);
    image.addEventListener('error', state);
    state();
    back.push(() => {
      image.removeEventListener('load', state);
      image.removeEventListener('error', state);
      delete item.dataset.state;
      delete item.dataset.picked;
      item.style.removeProperty('--ratio');
      item.style.removeProperty('grid-row-end');
    });
    let link = item.querySelector('a[href]');
    if (link) {
      if (!image.alt && !link.hasAttribute('aria-label')) set(link, 'aria-label', captionOf(item) || `${t('viewPicture')} ${items().indexOf(item) + 1}`);
    } else {
      link = h('button', { type: 'button', class: 'wui-gallery-open', 'aria-label': image.alt || t('viewPicture') });
      item.append(link);
      back.push(() => link.remove());
    }
    const content = link.contains(image) ? link : image;
    sizes.observe(content);
    back.push(() => sizes.unobserve(content));
    if (select !== undefined && !boxOf(item)) {
      const box = h('input', { type: 'checkbox', class: 'wui-gallery-check', name: select || null, value: item.dataset.id ?? image.getAttribute('src'), 'aria-label': `${t('viewSelect')}: ${captionOf(item) || items().indexOf(item) + 1}` });
      item.append(box);
      back.push(() => box.remove());
    }
    dressed.set(item, () => back.forEach((run) => run()));
  }

  // Selecting.
  const count = h('span', { class: 'wui-gallery-count', role: 'status' });
  const toggle = h('button', { type: 'button', class: 'wui-button wui-line wui-neutral wui-small wui-icon-check', 'aria-pressed': 'false', on: { click: () => mode(!selecting) } }, t('viewSelect'));
  const all = h('button', { type: 'button', class: 'wui-button wui-plain wui-small', hidden: true, on: { click: () => { const every = items().every((one) => boxOf(one)?.checked); items().forEach((one) => tick(one, !every)); told(); } } }, t('viewAll'));
  const bar = select === undefined ? null : h('div', { class: 'wui-gallery-bar' }, toggle, count, all);
  if (bar) list.before(bar);
  const actions = list.dataset.actions ? document.getElementById(list.dataset.actions) : null;
  const actionsWere = actions?.hidden;

  const picked = () => items().filter((one) => boxOf(one)?.checked);
  function draw() {
    const chosen = picked();
    for (const one of items()) {
      if (boxOf(one)?.checked) one.dataset.picked = '';
      else delete one.dataset.picked;
    }
    if (selecting) list.dataset.selecting = '';
    else delete list.dataset.selecting;
    if (bar) {
      toggle.setAttribute('aria-pressed', String(selecting));
      toggle.textContent = t(selecting ? 'viewDone' : 'viewSelect');
      all.hidden = !selecting;
      count.textContent = selecting ? `${chosen.length} ${t('selected')}` : '';
    }
    if (actions) actions.hidden = !chosen.length;
  }
  const values = () => picked().map((one) => boxOf(one).value);
  const told = () => {
    draw();
    list.dispatchEvent(new CustomEvent('wui:select', { bubbles: true, detail: { values: values(), count: picked().length } }));
  };
  function tick(item, yes) {
    const box = boxOf(item);
    if (box) box.checked = yes;
  }
  function mode(yes) {
    if (select === undefined || yes === selecting) return;
    selecting = yes;
    last = null;
    if (!yes && picked().length) {
      picked().forEach((one) => tick(one, false));
      told();
    } else draw();
  }
  /** One ticked or unticked; with Shift everything from the last one to here. */
  function pick(item, range) {
    const yes = !boxOf(item).checked;
    const every = items();
    if (range && every.includes(last)) {
      const [from, to] = [every.indexOf(last), every.indexOf(item)].sort((a, b) => a - b);
      every.slice(from, to + 1).forEach((one) => tick(one, yes));
    } else tick(item, yes);
    last = item;
    selecting = true;
    told();
  }

  function open(item) {
    const shown = items().map(entry).filter((one) => one.src);
    const at = shown.findIndex((one) => one.item === item);
    if (at < 0) return;
    if (!list.dispatchEvent(new CustomEvent('wui:open', { bubbles: true, cancelable: true, detail: { index: at, src: shown[at].src } }))) return;
    view = lightbox({
      items: shown, at, home: list, seconds: Math.max(1, Number(list.dataset.seconds) || 4),
      closed: (index) => {
        view = null;
        const back = shown[index].item;
        if (back.isConnected) back.querySelector('a[href], .wui-gallery-open')?.focus();
      }
    });
  }

  const itemOf = (target) => items().find((one) => one.contains(target));
  on(list, 'click', (event) => {
    const item = itemOf(event.target);
    if (!item) return;
    if (held) { // letting go after a rest is not a click
      held = false;
      return event.preventDefault();
    }
    if (event.target.matches('input[type="checkbox"]')) {
      if (event.shiftKey && items().includes(last)) {
        const yes = event.target.checked;
        event.target.checked = !yes;
        pick(item, true);
      } else {
        last = item;
        selecting = true;
        told();
      }
      return;
    }
    if (!event.target.closest('a[href], .wui-gallery-open')) return;
    if (selecting) {
      event.preventDefault();
      return pick(item, event.shiftKey);
    }
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return; // a new tab, a download
    event.preventDefault();
    open(item);
  });

  let timer = 0;
  let from = null;
  const rest = () => clearTimeout(timer);
  on(list, 'pointerdown', (event) => {
    held = false;
    const item = itemOf(event.target);
    if (select === undefined || !item || event.pointerType === 'mouse' || selecting) return;
    from = [event.clientX, event.clientY];
    timer = setTimeout(() => {
      held = true;
      if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(12);
      pick(item, false);
    }, HOLD);
  });
  on(list, 'pointermove', (event) => from && Math.hypot(event.clientX - from[0], event.clientY - from[1]) > 10 && rest());
  on(list, 'pointerup', rest);
  on(list, 'pointercancel', rest);
  on(list, 'contextmenu', (event) => held && event.preventDefault());
  on(list, 'dragstart', (event) => selecting && event.preventDefault());

  on(list, 'keydown', (event) => {
    const item = itemOf(event.target);
    if (!item || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === ' ' && select !== undefined && !event.target.matches('input')) {
      event.preventDefault();
      return pick(item, event.shiftKey);
    }
    if (event.key === 'Escape' && selecting) {
      event.preventDefault();
      return mode(false);
    }
    // The arrows go to the picture beside, above or below.
    const every = items();
    const rtl = getComputedStyle(list).direction === 'rtl';
    let to = null;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') to = every[every.indexOf(item) + ((event.key === 'ArrowRight') !== rtl ? 1 : -1)];
    else if (event.key === 'Home') to = every[0];
    else if (event.key === 'End') to = every.at(-1);
    else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      const here = item.getBoundingClientRect();
      const up = event.key === 'ArrowUp';
      const middle = (box) => box.x + box.width / 2;
      to = every.map((one) => [one, one.getBoundingClientRect()])
        .filter(([one, box]) => one !== item && (up ? box.y < here.y - 4 : box.y > here.y + 4) && box.x < here.right && box.right > here.x)
        .sort(([, a], [, b]) => Math.abs(a.y - here.y) - Math.abs(b.y - here.y) || Math.abs(middle(a) - middle(here)) - Math.abs(middle(b) - middle(here)))[0]?.[0];
    } else return;
    event.preventDefault();
    to?.querySelector('a[href], .wui-gallery-open')?.focus();
  });

  // More pictures from the server. Everything it says is text, and every address is checked.
  let address = list.dataset.more;
  const moreButton = address ? h('button', { type: 'button', class: 'wui-button wui-line wui-neutral', on: { click: () => load() } }, t('viewMore')) : null;
  const moreBar = moreButton && h('div', { class: 'wui-gallery-more' }, moreButton);
  if (moreBar) list.after(moreBar);
  const added = [];
  async function load() {
    moreButton.setAttribute('aria-busy', 'true');
    moreButton.disabled = true;
    try {
      const data = await askServer(address, {}, { signal: stop.signal });
      const made = [];
      for (const one of Array.isArray(data?.items) ? data.items : []) {
        const src = pictureUrl(String(one.thumb || one.src || ''));
        const large = pictureUrl(String(one.src || ''));
        if (!src || !large) continue;
        const number = (value) => (Number(value) > 0 ? Math.round(Number(value)) : null);
        made.push(h(list.localName === 'ul' || list.localName === 'ol' ? 'li' : 'figure', { 'data-id': one.id ?? null, 'data-caption': one.caption ?? null },
          h('a', { href: large }, h('img', { src, alt: String(one.alt ?? ''), width: number(one.width), height: number(one.height), loading: 'lazy' }))));
      }
      list.append(...made);
      added.push(...made);
      made.forEach(dress);
      draw();
      address = typeof data?.more === 'string' ? data.more : '';
      if (document.activeElement === moreButton || document.activeElement === document.body) made[0]?.querySelector('a').focus({ preventScroll: true });
      list.dispatchEvent(new CustomEvent('wui:more', { bubbles: true, detail: { added: made.length } }));
      if (!address) moreBar.hidden = true;
    } catch (error) {
      if (error?.name !== 'AbortError') notify(t('notLoaded'), { tone: 'danger' });
    } finally {
      moreButton.removeAttribute('aria-busy');
      moreButton.disabled = false;
    }
  }

  const changes = new MutationObserver(() => {
    for (const [item, back] of dressed) if (item.parentElement !== list) {
      back();
      dressed.delete(item);
    }
    items().forEach(dress);
    draw();
  });
  changes.observe(list, { childList: true });
  const look = new MutationObserver(() => {
    for (const item of items()) item.style.removeProperty('grid-row-end');
    for (const item of items()) {
      const content = item.querySelector('a') || item.querySelector('img');
      sizes.unobserve(content);
      sizes.observe(content);
    }
  });
  look.observe(list, { attributes: true, attributeFilter: ['data-look'] });
  on(list, 'wui:refresh', () => draw());
  if (list.closest('form')) on(list.closest('form'), 'reset', () => setTimeout(() => { selecting = false; draw(); }));
  items().forEach(dress);
  selecting = picked().length > 0;
  draw();

  return () => {
    stop.abort();
    clearTimeout(timer);
    view?.close();
    changes.disconnect();
    look.disconnect();
    sizes.disconnect();
    dressed.forEach((back) => back());
    dressed.clear();
    bar?.remove();
    moreBar?.remove();
    if (actions) actions.hidden = actionsWere;
    delete list.dataset.selecting;
    undo.forEach((run) => run());
  };
}
