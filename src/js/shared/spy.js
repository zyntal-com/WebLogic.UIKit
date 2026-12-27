/**
 * Marks the link to the section being read (aria-current), and in a nested list the links above it (data-wui-within).
 * Sends wui:activate with detail { link, section }.
 */
import { fire, find, got, keep, forget } from './component.js';
import { target } from './dom.js';

const still = matchMedia('(prefers-reduced-motion: reduce)');

export function spy(nav, options = {}) {
  const had = got(nav, 'spy');
  if (had) return had;
  const data = nav.dataset;
  const root = find(options.root ?? data.wuiRoot ?? null);
  // data-wui-top-margin="12%" or "96px": the section whose top is last above that line is current. data-wui-offset in
  // pixels only says how much at the top does not count; in percent it is such a line.
  const offset = String(options.offset ?? data.wuiOffset ?? '').trim();
  const line = String(options.topMargin ?? data.wuiTopMargin ?? (offset.endsWith('%') ? offset : '')).trim();
  const margin = options.rootMargin ?? data.wuiMargin ?? (offset ? `-${parseInt(offset, 10) || 0}px 0px -60%` : '-10% 0px -60%');
  const threshold = Number(options.threshold ?? data.wuiThreshold ?? 0);
  const smooth = options.smooth ?? data.wuiSmooth !== undefined;
  let links = new Map();
  let observer = null;
  let current = null;
  const visible = new Set();

  function mark(section) {
    const link = links.get(section);
    if (!link || link === current) return;
    current = link;
    const above = new Set();
    for (let li = link.closest('li')?.parentElement?.closest('li'); li && nav.contains(li); li = li.parentElement.closest('li')) {
      const parent = li.querySelector(':scope > a');
      if (parent) above.add(parent);
    }
    for (const one of links.values()) {
      if (one === link) one.setAttribute('aria-current', 'location');
      else one.removeAttribute('aria-current');
      one.toggleAttribute('data-wui-within', above.has(one));
    }
    fire(nav, 'activate', { kind: 'spy', link, section });
  }
  /** How far down the line stands, in pixels from the top of the window or the box. */
  function lineAt() {
    const box = root ? root.getBoundingClientRect() : { top: 0, height: innerHeight };
    const value = parseFloat(line) || 0;
    return box.top + (line.endsWith('%') ? (box.height * value) / 100 : value);
  }
  function follow() {
    if (atEnd()) return;
    const at = lineAt() + 1;
    let found = null;
    for (const section of links.keys()) if (section.checkVisibility() && section.getBoundingClientRect().top <= at) found = section;
    mark(found ?? links.keys().next().value);
  }
  function refresh() {
    observer?.disconnect();
    visible.clear();
    current = null;
    links = new Map([...nav.querySelectorAll('a[href^="#"]')].map((link) => [target(link), link]));
    links.delete(null);
    links.delete(undefined);
    if (line) return void follow();
    try {
      observer = new IntersectionObserver(see, { root, rootMargin: margin, threshold });
    } catch {
      console.warn(`wui: "${margin}" is not a margin.`, nav);
      observer = new IntersectionObserver(see, { root });
    }
    links.forEach((_, section) => observer.observe(section));
  }
  function see(entries) {
    entries.forEach((entry) => (entry.isIntersecting ? visible.add(entry.target) : visible.delete(entry.target)));
    // In the order of the page; of a section and one inside it, the inner one.
    const now = [...links.keys()].filter((section) => visible.has(section)).sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    const first = now.find((section) => !now.some((other) => other !== section && section.contains(other)));
    if (!atEnd() && first) mark(first);
  }
  /** At the very end the last sections never reach the top: then the last one is the one being read. */
  function atEnd() {
    const box = root ?? document.scrollingElement;
    const last = [...links.keys()].at(-1);
    if (!last?.checkVisibility() || box.scrollTop <= 0 || box.scrollTop + box.clientHeight < box.scrollHeight - 2) return false;
    mark(last);
    return true;
  }
  refresh();
  const stop = new AbortController();
  let atBottom = false;
  (root ?? window).addEventListener('scroll', () => {
    if (line) return void follow();
    const was = atBottom;
    atBottom = atEnd();
    // Back up from the end: what is in view counts again.
    if (was && !atBottom) refresh();
  }, { passive: true, signal: stop.signal });
  if (smooth) nav.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    const section = link && target(link);
    if (!section) return;
    event.preventDefault();
    section.scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth', block: 'start' });
    if (!section.hasAttribute('tabindex')) section.tabIndex = -1; // the keyboard goes on from there
    section.focus({ preventScroll: true });
    history.pushState(history.state, '', link.hash);
  }, { signal: stop.signal });
  if (line) addEventListener('resize', follow, { signal: stop.signal });
  const changed = new MutationObserver(refresh);
  changed.observe(nav, { childList: true, subtree: true });

  return keep(nav, 'spy', {
    element: nav,
    get current() { return current; },
    refresh,
    dispose() {
      observer?.disconnect();
      changed.disconnect();
      stop.abort();
      forget(nav, 'spy');
    }
  });
}
