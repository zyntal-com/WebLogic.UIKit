/**
 * data-wui="board" around widgets: sort them by the handle in their head (mouse, finger, or arrow keys on the handle).
 * Every change sends "wui:board" with detail.layout, [{ id, collapsed, wide, closed }] in order; data-save="/address" posts that list to
 * the server when something is let go, data-remember="name" keeps it in this browser. data-locked: nothing can be moved. Inside
 * data-wui="arrange" widgets can also be pulled to the other boards there. A <div data-wui-shelf="board's id"> gets a button for every closed widget.
 */
import { h } from '../shared/dom.js';
import { notify } from '../shared/notify.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';

async function post(address, layout) {
  const http = globalThis.WebLogic?.http;
  if (http) return http.request(address, { method: 'POST', json: layout, key: `board:${address}` });
  const reply = await fetch(address, { method: 'POST', body: JSON.stringify(layout), headers: { 'Content-Type': 'application/json' } });
  if (!reply.ok) throw new Error('');
  return reply;
}

export function start(board) {
  const undo = classes(board, 'wui-board');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const key = board.dataset.remember && `wui-board-${board.dataset.remember}`;
  const status = h('p', { class: 'wui-sr', role: 'status' });
  board.after(status);
  const widgetsOf = (one) => [...one.children].filter((child) => child.dataset.wui === 'widget');
  const widgets = () => widgetsOf(board);
  /** This board and the others it exchanges widgets with. */
  const boards = () => { const around = board.closest('[data-wui="arrange"]'); return around ? [...around.querySelectorAll('[data-wui="board"]')] : [board]; };
  const title = (widget) => widget.dataset.title || '';
  const layout = () => widgets().map((widget) => ({ id: widget.id, collapsed: 'collapsed' in widget.dataset, wide: 'wide' in widget.dataset, closed: widget.hidden }));

  if (key) restore();
  function restore() {
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(key));
    } catch { /* nothing kept, or not allowed to look */ }
    if (!Array.isArray(saved)) return;
    for (const { id, collapsed, wide, closed } of saved) {
      const widget = widgets().find((one) => one.id === id);
      if (!widget) continue;
      widget.toggleAttribute('data-collapsed', collapsed === true);
      if (wide !== ('wide' in widget.dataset)) widget.toggleAttribute('data-wide', wide === true);
      widget.hidden = closed === true;
      board.append(widget); // in the kept order; new widgets come first
    }
  }
  function changed() {
    shelf();
    if (key) try { localStorage.setItem(key, JSON.stringify(layout())); } catch { /* private window */ }
    board.dispatchEvent(new CustomEvent('wui:board', { bubbles: true, detail: { layout: layout() } }));
    if (board.dataset.save) post(board.dataset.save, layout()).catch((error) => error?.name !== 'AbortError' && notify(error?.problem?.detail || t('notDone'), { tone: 'warning' }));
  }
  function shelf() {
    for (const place of document.querySelectorAll(`[data-wui-shelf="${CSS.escape(board.id)}"]`)) {
      place.replaceChildren(...widgets().filter((widget) => widget.hidden).map((widget) => h('button', { type: 'button', class: 'wui-button wui-line wui-small wui-icon-plus', on: { click: () => widget.dispatchEvent(new Event('wui:open')) } }, title(widget))));
    }
  }

  /** Moves without a jump: from where they were to where they are. */
  function move(change) {
    const before = new Map(boards().flatMap(widgetsOf).map((widget) => [widget, widget.getBoundingClientRect()]));
    change();
    if (calm.matches) return;
    for (const [widget, old] of before) {
      const now = widget.getBoundingClientRect();
      if (now.x !== old.x || now.y !== old.y) widget.animate([{ transform: `translate(${old.x - now.x}px, ${old.y - now.y}px)` }, { transform: 'none' }], { duration: 180, easing: 'ease-out' });
    }
  }
  const put = (widget, before, to = widget.parentElement) => (to.moveBefore && widget.isConnected ? to.moveBefore(widget, before) : to.insertBefore(widget, before));

  const handles = new Map();
  function dress() {
    for (const widget of widgets()) {
      const tools = widget.querySelector('.wui-tools');
      if (!tools || tools.contains(handles.get(widget))) continue;
      const handle = h('button', { type: 'button', class: 'wui-tool wui-icon-grip', 'data-tool': 'move', 'aria-label': `${t('move')}: ${title(widget)}` });
      tools.prepend(handle);
      handles.set(widget, handle);
      handle.addEventListener('pointerdown', (event) => event.button === 0 && !('locked' in board.dataset) && drag(event, widget));
      handle.addEventListener('keydown', (event) => {
        const side = getComputedStyle(board).direction === 'rtl' ? -1 : 1;
        const by = { ArrowLeft: -side, ArrowUp: -1, ArrowRight: side, ArrowDown: 1 }[event.key];
        if (!by || 'locked' in board.dataset) return;
        event.preventDefault();
        const list = widgets().filter((one) => !one.hidden);
        const to = list.indexOf(widget) + by;
        if (to < 0 || to >= list.length) {
          // Past the end: on into the next board of the same page.
          const all = boards();
          const next = all[all.indexOf(board) + Math.sign(by)];
          if (!next) return;
          move(() => put(widget, by < 0 ? null : next.firstChild, next));
          changed();
          next.dispatchEvent(new Event('wui:layout'));
          setTimeout(() => widget.querySelector('[data-tool="move"]')?.focus(), 30); // the other board has given it a handle of its own
          return;
        }
        move(() => put(widget, by < 0 ? list[to] : list[to].nextSibling));
        handle.focus();
        status.textContent = `${title(widget)}: ${to + 1} / ${list.length}`;
        changed();
      });
    }
  }
  function drag(event, widget) {
    event.preventDefault();
    const drop = new AbortController();
    const where = () => boards().map((one) => widgetsOf(one).map(({ id }) => id).join()).join('|');
    const first = where();
    const home = widget.parentElement;
    widget.dataset.moving = '';
    // Packed, the place on the screen and the order are not the same thing. So: pull it well into another one, and it takes
    // that one's place in the order. The same one counts again only after leaving it, and a hand that rests changes nothing.
    let done = null;
    let at = [event.clientX, event.clientY];
    // At the edge of the screen the page comes along, faster the closer.
    let hand = event.clientY;
    const EDGE = 70;
    const scroll = () => {
      if (drop.signal.aborted) return;
      const by = hand < EDGE ? hand - EDGE : hand > innerHeight - EDGE ? hand - innerHeight + EDGE : 0;
      if (by) scrollBy({ top: by / 5, behavior: 'instant' });
      requestAnimationFrame(scroll);
    };
    requestAnimationFrame(scroll);
    const all = boards();
    addEventListener('pointermove', ({ clientX, clientY }) => {
      hand = clientY;
      const over = document.elementsFromPoint(clientX, clientY).find((one) => one.dataset?.wui === 'widget' && one.parentElement?.dataset.wui === 'board' && all.includes(one.parentElement));
      if (!over) {
        // The free place of another board, also of an empty one: at its end.
        const free = document.elementsFromPoint(clientX, clientY).find((one) => all.includes(one));
        if (free && free !== widget.parentElement) move(() => put(widget, null, free));
      }
      if (!over || over === widget) {
        done = null;
        return;
      }
      if (over === done || Math.hypot(clientX - at[0], clientY - at[1]) < 24) return;
      const there = over.getBoundingClientRect();
      const deep = (value, from, size) => value > from + size * 0.15 && value < from + size * 0.85;
      if (!deep(clientX, there.x, there.width) || !deep(clientY, there.y, there.height)) return;
      const list = widgetsOf(over.parentElement);
      const later = over.parentElement === widget.parentElement && list.indexOf(over) > list.indexOf(widget);
      done = over;
      at = [clientX, clientY];
      move(() => put(widget, later ? over.nextSibling : over, over.parentElement));
    }, { signal: drop.signal });
    for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, () => {
      drop.abort();
      delete widget.dataset.moving;
      if (where() === first) return;
      changed();
      const now = widget.parentElement;
      if (now !== home) now.dispatchEvent(new Event('wui:layout'));
    }, { signal: drop.signal });
  }

  // ── No holes: every widget says how many thin rows it needs ──
  const tall = new Map();
  const pack = (widget, height) => {
    const gap = parseFloat(getComputedStyle(board).columnGap) || 0;
    const rows = height ? Math.ceil((height + gap) / 4) : 0;
    if (tall.get(widget) === rows) return;
    tall.set(widget, rows);
    if (rows) widget.style.setProperty('grid-row-end', `span ${rows}`);
    else widget.style.removeProperty('grid-row-end');
  };
  const sizes = new ResizeObserver((changes) => {
    changes.forEach(({ target, borderBoxSize }) => target.popover !== 'manual' && pack(target, borderBoxSize[0].blockSize));
    // Thin rows only once the heights are known: before that the widgets would lie on top of each other.
    board.toggleAttribute('data-packed', [...tall.values()].some(Boolean));
  });
  function measure() {
    for (const widget of widgets()) if (!tall.has(widget)) {
      tall.set(widget, null);
      sizes.observe(widget);
    }
    for (const widget of [...tall.keys()]) if (widget.parentElement !== board) {
      sizes.unobserve(widget);
      handles.get(widget)?.remove();
      handles.delete(widget);
      widget.style.removeProperty('grid-row-end');
      tall.delete(widget);
    }
  }
  const observer = new MutationObserver(() => {
    dress();
    measure();
  }); // the frames are built by their own script, a moment later
  observer.observe(board, { childList: true, subtree: true });
  board.addEventListener('wui:layout', changed);
  dress();
  measure();
  shelf();
  return () => {
    sizes.disconnect();
    delete board.dataset.packed;
    tall.forEach((_, widget) => widget.style.removeProperty('grid-row-end'));
    observer.disconnect();
    board.removeEventListener('wui:layout', changed);
    handles.forEach((handle) => handle.remove());
    status.remove();
    undo();
  };
}
