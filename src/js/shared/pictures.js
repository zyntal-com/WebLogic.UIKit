/** What the picture behaviours share: checked addresses, pictures from data, dates, a swipe and "is anybody looking". */
import { askServer } from './ask.js';
import { language } from './text.js';

/** The address when a picture may be fetched from it (http, https or data:image), otherwise ''. */
export function safeSrc(src) {
  if (typeof src !== 'string' || !src.trim()) return '';
  try {
    const url = new URL(src, document.baseURI);
    return ['http:', 'https:', 'file:'].includes(url.protocol) || /^data:image\//i.test(url.href) ? src : '';
  } catch {
    return '';
  }
}

/** A list of pictures from outside, or { pictures: […] }: only text, and only addresses that pass. */
export function pictureList(data) {
  const list = Array.isArray(data) ? data : Array.isArray(data?.pictures) ? data.pictures : [];
  return list.filter((one) => one && safeSrc(one.src)).map((one) => ({
    src: safeSrc(one.src), alt: String(one.alt ?? ''), caption: String(one.caption ?? ''), date: String(one.date ?? '')
  }));
}

/** data-src="/pictures.json" and "wui:data" with { pictures }: take(list) with every new list. */
export function fromData(element, take, signal) {
  element.addEventListener('wui:data', ({ detail }) => take(pictureList(detail)), { signal });
  const address = element.dataset.src;
  if (!address) return;
  askServer(address, {}, { signal }).then((data) => take(pictureList(data))).catch((error) => {
    if (error.name !== 'AbortError') take([], error);
  });
}

/** "2026-05-02" as "May 2, 2026" in the page's language; other text stays as it is. */
export function day(text) {
  if (!/^\d{4}-\d{2}-\d{2}/.test(text || '')) return text || '';
  const at = new Date(`${text.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(at.getTime()) ? text : new Intl.DateTimeFormat(language(), { dateStyle: 'long', timeZone: 'UTC' }).format(at);
}

export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const rtl = (element) => getComputedStyle(element).direction === 'rtl';

/** run(true) while the element can be seen and the tab is shown, run(false) otherwise: nothing ticks for nobody. */
export function watchSeen(element, run, signal) {
  let inView = false;
  let last = false;
  const tell = () => {
    const now = inView && !document.hidden && !signal.aborted;
    if (now === last) return;
    last = now;
    run(now);
  };
  const observer = new IntersectionObserver((entries) => {
    inView = entries.at(-1).isIntersecting;
    tell();
  });
  observer.observe(element);
  document.addEventListener('visibilitychange', tell, { signal });
  signal.addEventListener('abort', () => {
    observer.disconnect();
    if (last) run(false);
    last = false;
  });
}

/** A sideways swipe, by finger, pen or mouse: done(1) towards the next one (as the reading goes), done(-1) back. */
export function swipe(target, done, signal) {
  let start = null;
  target.addEventListener('pointerdown', (event) => {
    start = event.button === 0 && !event.target.closest('button, a') ? [event.clientX, event.clientY] : null;
  }, { signal });
  target.addEventListener('pointerup', (event) => {
    if (!start) return;
    const [x, y] = [event.clientX - start[0], event.clientY - start[1]];
    start = null;
    if (Math.abs(x) > 40 && Math.abs(x) > Math.abs(y) * 1.4) done((x < 0) === !rtl(target) ? 1 : -1);
  }, { signal });
  target.addEventListener('pointercancel', () => { start = null; }, { signal });
  target.addEventListener('dragstart', (event) => event.preventDefault(), { signal });
}

/** The arrow keys as a step, right to left included; 0 for other keys. */
export const arrow = (event, element) => ({ ArrowRight: rtl(element) ? -1 : 1, ArrowLeft: rtl(element) ? 1 : -1 })[event.key] || 0;
