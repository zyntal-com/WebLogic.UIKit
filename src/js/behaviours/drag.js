/**
 * data-wui="drag" on a list: its items can be pulled to another place, or into another list of the same data-group. What is
 * pulled follows the pointer as it looks, and the lists make room for it.
 *
 *   <ul data-wui="drag" data-list="open" data-group="orders" data-save="/orders/move">
 *     <li data-id="1048" data-kind="order" data-data='{"total":12400}'>…</li>
 *
 * Letting go sends "wui:drop" from the list it lands in, with detail { id, kind, data, from, to, index, before, order }.
 * preventDefault() puts it back. With data-save the same goes to the server as JSON, and a refusal puts it back too.
 * Until the server has answered, the item cannot be pulled again: only then is it known where it is.
 * Choices: data-accepts="order file" (kinds), data-max="5", data-copy (the first list keeps its item), data-zone (takes the
 * item without keeping it, such as a bin), data-handle=".grip" (only this part pulls), data-locked (nothing leaves).
 * Lists may stand in the items of other lists: a press is taken by the innermost one, and an item never goes into a list inside itself.
 * Keyboard: Space picks up, arrows move, Space or Enter lets go, Escape puts back.
 */
import { h } from '../shared/dom.js';
import { t } from '../shared/text.js';
import { classes, hold } from '../shared/wrap.js';
import { notify } from '../shared/notify.js';

const HOLD = 250; // a finger that rests this long means the item, not the page
const lists = new Set();
let status = null;

const items = (list) => [...list.children].filter((child) => child.dataset.id !== undefined && child.dataset.ghost === undefined);
const listName = (list) => list.dataset.list ?? list.id;
const say = (text) => {
  if (!status?.isConnected) document.body.append(status = h('p', { class: 'wui-sr', role: 'status' }));
  status.textContent = text;
};
const nameOf = (item) => item.getAttribute('aria-label') || item.textContent.trim().replace(/\s+/g, ' ').slice(0, 60);

function takes(list, item, from) {
  if (item.contains(list)) return false;
  if (list === from) return true;
  if ((list.dataset.group || '') !== (from.dataset.group || '')) return false;
  const kinds = list.dataset.accepts?.split(' ');
  if (kinds && !kinds.includes(item.dataset.kind || '')) return false;
  return !list.dataset.max || items(list).filter((one) => one !== item).length < Number(list.dataset.max);
}

/** The others glide to their new places. */
function glide(affected, change) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return change();
  const all = [...new Set(affected)].flatMap((list) => [...list.children]);
  const before = new Map(all.map((one) => [one, one.getBoundingClientRect()]));
  change();
  for (const [one, old] of before) {
    const now = one.getBoundingClientRect();
    if (now.width && old.width && (Math.abs(now.x - old.x) > 1 || Math.abs(now.y - old.y) > 1)) one.animate([{ transform: `translate(${old.x - now.x}px, ${old.y - now.y}px)` }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
  }
}

const data = (item) => {
  try {
    return item.dataset.data ? JSON.parse(item.dataset.data) : null;
  } catch {
    return item.dataset.data; // plain text is fine as well
  }
};

/** Through WebLogic's client when the page has it, otherwise plainly. A refusal throws. */
async function post(address, detail, key) {
  const http = globalThis.WebLogic?.http;
  if (http) return (await http.request(address, { method: 'POST', json: detail, key })).data;
  const reply = await fetch(address, { method: 'POST', body: JSON.stringify(detail), headers: { 'Content-Type': 'application/json', Accept: 'application/json' } });
  const data = await reply.json().catch(() => null);
  if (!reply.ok) throw Object.assign(new Error(data?.detail || ''), { data });
  return data;
}

/** One pull, by pointer or keys: knows where the item came from and how to put it back. */
class Pull {
  constructor(item, from) {
    this.item = item;
    this.from = from;
    this.next = item.nextSibling;
    this.at = items(from).indexOf(item);
    this.over = from;
    this.stay = null; // with data-copy: what remains in the first list
    item.dataset.moving = '';
    hold(from, true);
    lists.forEach((list) => { if (list !== from && takes(list, item, from)) list.dataset.open = ''; });
  }

  /** Puts the item into list before `before` (null: last). A zone only lights up. */
  put(list, before) {
    const { item } = this;
    if (list.dataset.zone !== undefined || (list === this.over && before === item) || (list === this.over && before === item.nextElementSibling && item.parentElement === list)) {
      this.over = list;
      return;
    }
    glide([list, item.parentElement], () => {
      if (this.from.dataset.copy !== undefined && list !== this.from && !this.stay) {
        this.stay = item.cloneNode(true);
        delete this.stay.dataset.moving;
        this.from.insertBefore(this.stay, this.next);
      } else if (list === this.from && this.stay) {
        this.stay.remove();
        this.stay = null;
      }
      if (list.moveBefore && item.isConnected) list.moveBefore(item, before);
      else list.insertBefore(item, before);
    });
    this.over = list;
  }

  back() {
    this.stay?.remove();
    this.stay = null;
    glide([this.from, this.item.parentElement].filter(Boolean), () => this.from.insertBefore(this.item, this.next?.parentElement === this.from ? this.next : null));
  }

  finish() {
    delete this.item.dataset.moving;
    lists.forEach((list) => {
      delete list.dataset.open;
      delete list.dataset.over;
    });
    hold(this.from, false);
  }

  async drop() {
    const { item, from, over: to } = this;
    this.finish();
    const zone = to.dataset.zone !== undefined;
    const index = zone ? -1 : items(to).indexOf(item);
    if (to === from && index === this.at) return;
    const detail = {
      id: item.dataset.id, kind: item.dataset.kind || null, data: data(item), from: listName(from), to: listName(to), index,
      before: zone ? null : items(to)[index + 1]?.dataset.id ?? null, order: zone ? [] : items(to).map((one) => one.dataset.id), copy: from.dataset.copy !== undefined && to !== from
    };
    if (zone) this.back();
    if (!to.dispatchEvent(new CustomEvent('wui:drop', { bubbles: true, cancelable: true, detail: { ...detail, item } }))) return this.back();
    say(`${nameOf(item)}: ${to.getAttribute('aria-label') || detail.to}${zone ? '' : `, ${index + 1} / ${detail.order.length}`}`);
    const address = to.dataset.save || from.dataset.save;
    if (!address) return;
    item.dataset.saving = '';
    try {
      const answer = await post(address, detail, `drag:${address}`);
      if (answer?.ok === false) throw Object.assign(new Error(answer.message), { data: answer });
      if (answer?.message) notify(answer.message, { tone: 'success' });
      if (zone && answer?.remove) item.remove();
    } catch (error) {
      if (error?.name === 'AbortError') return;
      this.back();
      // The item is back where it was: whatever the page worked out from 'wui:drop' can be worked out again.
      to.dispatchEvent(new CustomEvent('wui:dropfailed', { bubbles: true, detail: { ...detail, item, error } }));
      notify(error?.problem?.detail || error?.problem?.title || error?.data?.message || t('notMoved'), { tone: 'danger' });
    } finally {
      delete item.dataset.saving;
    }
  }
}

/** Where in a list the pointer is: before the first item whose middle it has not passed. */
function placeIn(list, x, y, moving) {
  const others = items(list).filter((one) => one !== moving);
  const boxes = others.map((one) => one.getBoundingClientRect());
  const rows = boxes.some((box, i) => i && Math.abs(box.y - boxes[i - 1].y) < 4); // side by side
  const rtl = getComputedStyle(list).direction === 'rtl';
  return others.find((_, i) => {
    const box = boxes[i];
    if (!rows) return y < box.y + box.height / 2;
    return y < box.y || (y < box.bottom && (rtl ? x > box.x + box.width / 2 : x < box.x + box.width / 2));
  }) ?? null;
}

function byPointer(list, item, event) {
  const stop = new AbortController();
  const on = (target, type, handler, more = {}) => target.addEventListener(type, handler, { signal: stop.signal, ...more });
  const finger = event.pointerType !== 'mouse';
  const start = [event.clientX, event.clientY];
  let [x, y] = start;
  let pull = null;
  let ghost = null;
  let frame = 0;
  let timer = finger ? setTimeout(begin, HOLD) : 0;

  function begin() {
    if (!item.isConnected || !item.dispatchEvent(new CustomEvent('wui:drag', { bubbles: true, cancelable: true, detail: { id: item.dataset.id, from: listName(list) } }))) return stop.abort();
    const box = item.getBoundingClientRect();
    ghost = item.cloneNode(true);
    ghost.removeAttribute('id');
    ghost.querySelectorAll('[id], [name]').forEach((one) => { one.removeAttribute('id'); one.removeAttribute('name'); });
    ghost.querySelectorAll('[data-wui]').forEach((one) => delete one.dataset.wui);
    const shell = h(list.localName, { class: list.className, 'data-ghost': true, popover: 'manual', 'aria-hidden': 'true' }, ghost);
    // Next to the list, so it has the same theme and light or dark.
    list.after(shell);
    shell.showPopover();
    shell.style.setProperty('width', `${box.width}px`);
    ghost = shell;
    ghost.offset = [start[0] - box.x, start[1] - box.y];
    pull = new Pull(item, list);
    navigator.vibrate?.(12);
    follow();
  }
  /** Puts the item where the hand is now. */
  function settle() {
    ghost.style.setProperty('transform', `translate(${x - ghost.offset[0]}px, ${y - ghost.offset[1]}px) rotate(1.5deg)`);
    const over = document.elementsFromPoint(x, y).map((one) => one.closest?.('[data-wui="drag"]')).find((one) => one && lists.has(one) && !ghost.contains(one) && !item.contains(one));
    lists.forEach((one) => { if (one !== over) delete one.dataset.over; });
    if (over && takes(over, item, list)) {
      over.dataset.over = '';
      const parent = item.parentElement;
      pull.put(over, placeIn(over, x, y, item));
      if (parent !== item.parentElement) say(over.getAttribute('aria-label') || listName(over));
    } else if (pull.over.dataset.zone !== undefined) pull.over = item.parentElement;
  }
  function follow() {
    if (!pull) return;
    settle();
    // Near an edge the page comes along.
    const edge = 56;
    const by = y < edge ? y - edge : y > innerHeight - edge ? y - innerHeight + edge : 0;
    if (by) scrollBy(0, by / 4);
    frame = requestAnimationFrame(follow);
  }
  const end = (keep) => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    stop.abort();
    if (!pull) return;
    if (keep) settle(); // the last picture may be older than the hand
    ghost.remove();
    if (keep) pull.drop();
    else {
      pull.back();
      pull.finish();
    }
    addEventListener('click', (click) => { click.preventDefault(); click.stopPropagation(); }, { capture: true, once: true, signal: AbortSignal.timeout(50) }); // letting go is not a click
  };
  on(window, 'pointermove', (move) => {
    if (move.pointerId !== event.pointerId) return;
    [x, y] = [move.clientX, move.clientY];
    if (pull) return;
    const far = Math.hypot(x - start[0], y - start[1]);
    if (finger && far > 10) end(false); // the finger scrolls
    else if (!finger && far > 5) begin();
  });
  on(window, 'touchmove', (move) => pull && move.cancelable && move.preventDefault(), { passive: false });
  on(window, 'pointerup', (up) => {
    if (up.pointerId !== event.pointerId) return;
    [x, y] = [up.clientX, up.clientY];
    end(true);
  });
  on(window, 'pointercancel', () => end(false));
  on(window, 'keydown', (key) => key.key === 'Escape' && end(false));
  on(window, 'contextmenu', (menu) => finger && menu.preventDefault());
}

let keys = null; // the pull that the keyboard has going

function byKeys(event, item, list) {
  if (!keys) {
    if (event.key !== ' ') return;
    event.preventDefault();
    if (!item.dispatchEvent(new CustomEvent('wui:drag', { bubbles: true, cancelable: true, detail: { id: item.dataset.id, from: listName(list) } }))) return;
    keys = new Pull(item, list);
    say(`${nameOf(item)}: ${t('pickedUp')}`);
    return;
  }
  const list_ = item.parentElement;
  const all = items(list_);
  const at = all.indexOf(item);
  const keep = keys;
  if (event.key === ' ' || event.key === 'Enter') {
    keys = null;
    keep.drop();
  } else if (event.key === 'Escape') {
    keys = null;
    keep.back();
    keep.finish();
    say(t('putBack'));
  } else if (event.key === 'ArrowUp' && at > 0) keep.put(list_, all[at - 1]);
  else if (event.key === 'ArrowDown' && at < all.length - 1) keep.put(list_, all[at + 1].nextElementSibling);
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    const others = [...lists].filter((one) => one.dataset.zone === undefined && takes(one, item, keep.from)).sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    const by = (event.key === 'ArrowRight') === (getComputedStyle(list_).direction !== 'rtl') ? 1 : -1;
    const next = others[others.indexOf(list_) + by];
    if (next) keep.put(next, items(next)[Math.min(at, items(next).length)] ?? null);
  } else return;
  event.preventDefault();
  item.focus();
  if (keys) say(`${item.parentElement.getAttribute('aria-label') || listName(item.parentElement)}, ${items(item.parentElement).indexOf(item) + 1} / ${items(item.parentElement).length}`);
}

export function start(list) {
  const undo = classes(list, 'wui-drag');
  lists.add(list);
  const dress = () => items(list).forEach((item) => {
    if (list.dataset.locked !== undefined) {
      if (item.getAttribute('aria-description') === t('dragHelp')) {
        item.removeAttribute('tabindex');
        item.removeAttribute('aria-description');
      }
      return;
    }
    if (!item.hasAttribute('tabindex')) item.tabIndex = 0;
    item.setAttribute('aria-description', t('dragHelp'));
  });
  const stop = new AbortController();
  const on = (type, handler) => list.addEventListener(type, handler, { signal: stop.signal });
  const itemOf = (target) => items(list).find((item) => item.contains(target));
  on('pointerdown', (event) => {
    const item = itemOf(event.target);
    // A list around the one that has already taken this press leaves it be.
    if (event.wuiDrag || !item || event.button !== 0 || keys || item.dataset.saving !== undefined || list.dataset.locked !== undefined) return;
    const { handle } = list.dataset;
    if (handle ? !event.target.closest(handle) : event.target.closest('button, input, select, textarea, [contenteditable]')) return;
    if (event.pointerType === 'mouse' && !handle && event.target.closest('a')) event.preventDefault();
    event.wuiDrag = true;
    byPointer(list, item, event);
  });
  on('dragstart', (event) => event.preventDefault()); // the browser's own pulling of links and pictures
  on('keydown', (event) => {
    const item = itemOf(event.target);
    if (!item || event.target !== item || list.dataset.locked !== undefined) return;
    if (item.dataset.saving === undefined) byKeys(event, item, keys?.from || list);
    else if (event.key === ' ') event.preventDefault(); // nor does the page scroll
  });
  on('focusout', (event) => {
    if (!keys || event.target !== keys.item) return;
    setTimeout(() => { // moving in the page takes the focus for a moment
      if (!keys || document.activeElement === keys.item) return;
      const left = keys;
      keys = null;
      left.back();
      left.finish();
    });
  });
  const observer = new MutationObserver(dress);
  observer.observe(list, { childList: true, attributes: true, attributeFilter: ['data-locked'] });
  dress();
  return () => {
    stop.abort();
    observer.disconnect();
    lists.delete(list);
    undo();
  };
}
