/**
 * data-wui="arrange" around groups: people arrange the page themselves. Each group is a <section data-title="Today" id="today"> with a
 * board of widgets (data-wui="board") or a list (data-wui="drag") in it.
 *
 *   <div data-wui="arrange" data-name="overview" data-save="/layout" data-layout="{json from the server}">…</div>
 *
 * "Edit layout" unlocks it: pull things to another place or group; add, rename, move and remove groups; bring closed widgets back.
 * Undo takes one step back, Cancel all of them, Default shows the page as it was made. Nothing is kept before Save.
 * data-save       the layout goes there as JSON: { name, groups: [{ id, title, items: [{ id, collapsed, wide, closed }] }] }
 * data-remember   keeps it in this browser instead (or as well)
 * data-layout     what was saved, in the same shape; data-default is the default when it is not the HTML itself
 * data-auto       no button: always open, and saved every time something is let go
 * data-fixed      the groups stay as they are; only what is in them can be moved
 * <div data-wui-arrange-tools="id"> somewhere else on the page takes the buttons. Sends "wui:arranged" with detail { name, groups }.
 */
import { h } from '../shared/dom.js';
import { notify } from '../shared/notify.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';

const LIST = '[data-wui="board"], [data-wui="drag"]';
const parse = (text) => {
  try {
    const layout = JSON.parse(text);
    return Array.isArray(layout?.groups) ? layout : null;
  } catch {
    return null;
  }
};

export function start(box) {
  const undoLook = classes(box, 'wui-arrange');
  const { save, auto, fixed } = { save: box.dataset.save, auto: 'auto' in box.dataset, fixed: 'fixed' in box.dataset };
  const name = box.dataset.name || box.id || '';
  const key = box.dataset.remember && `wui-arrange-${box.dataset.remember}`;
  const groups = () => [...box.children].filter((one) => one.matches('section[data-title]'));
  const listOf = (group) => group.querySelector(LIST);
  const itemsOf = (list) => [...list.children].filter((one) => (list.dataset.wui === 'board' ? one.dataset.wui === 'widget' : one.dataset.id !== undefined && one.dataset.ghost === undefined));
  const idOf = (item) => item.id || item.dataset.id || (item.id = `widget-${(item.dataset.title || '').toLowerCase().replace(/\W+/g, '-')}`);
  const stop = new AbortController();
  const on = (target, type, handler, more = {}) => target.addEventListener(type, handler, { signal: stop.signal, ...more });
  const kept = new Map(); // every group there ever was, so a removed one can come back

  // ── The layout, read from the page and put onto it ──
  const read = () => ({ name, groups: groups().map((group) => ({ id: group.id, title: group.dataset.title, items: itemsOf(listOf(group)).map((item) => ({ id: idOf(item), collapsed: 'collapsed' in item.dataset, wide: 'wide' in item.dataset, closed: item.hidden })) })) });
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function apply(layout) {
    const all = new Map(groups().flatMap((group) => itemsOf(listOf(group)).map((item) => [idOf(item), item])));
    const placed = new Set();
    const used = [];
    // Kept or sent by somebody else: whatever is not a group or an item is passed over.
    for (const one of layout.groups) {
      const { id, title, items } = one || {};
      if (typeof id !== 'string' || used.some((group) => group.id === id)) continue;
      const group = kept.get(id) || make(id);
      used.push(group);
      box.append(group);
      rename(group, String(title ?? group.dataset.title));
      const list = listOf(group);
      for (const { id: which, collapsed, wide, closed } of (Array.isArray(items) ? items : []).filter(Boolean)) {
        const item = all.get(which);
        if (!item || placed.has(which)) continue;
        placed.add(which);
        if (list.moveBefore && item.isConnected && list.isConnected) list.moveBefore(item, null);
        else list.append(item);
        for (const [mark, is] of [['data-collapsed', collapsed], ['data-wide', wide]]) if (is !== undefined && is !== item.hasAttribute(mark)) item.toggleAttribute(mark, is === true);
        if (closed !== undefined) item.hidden = closed === true;
      }
    }
    if (used.length === 0) return;
    // Something newer than the layout stays in its group, or goes to the first one when that is gone.
    for (const group of groups()) {
      if (used.includes(group)) continue;
      const rest = itemsOf(listOf(group)).filter((item) => !placed.has(idOf(item)));
      if (rest.length && !layout.removed?.includes(group.id)) {
        box.append(group);
        continue;
      }
      listOf(used[0]).append(...rest);
      group.remove();
    }
  }

  // ── Groups ──
  let editing = false;
  function make(id) {
    const like = listOf(groups()[0] || kept.values().next().value);
    const list = h(like.localName, { 'data-wui': like.dataset.wui, class: [...like.classList].filter((one) => one !== 'wui-board' && one !== 'wui-drag').join(' ') || null, 'data-group': like.dataset.group, 'data-list': id, 'data-handle': like.dataset.handle });
    const group = h('section', { id, 'data-title': t('layoutGroup') }, list);
    dress(group);
    return group;
  }
  const heads = new Map();
  function dress(group) {
    if (heads.has(group)) return;
    group.id ||= `group-${kept.size + 1}`;
    kept.set(group.id, group);
    const list = listOf(group);
    if (list.dataset.wui === 'drag') {
      list.dataset.group ||= box.id || name || 'arrange';
      list.dataset.list ||= group.id;
    }
    const heading = h('h2', { id: `${group.id}-name` }, group.dataset.title);
    const field = h('input', { class: 'wui-input', value: group.dataset.title, maxlength: '60', 'aria-label': t('layoutName') });
    const tool = (icon, word, run) => h('button', { type: 'button', class: `wui-tool wui-icon-${icon}`, 'data-word': word, on: { click: run } });
    const step = (by) => () => {
      const all = groups();
      const other = all[all.indexOf(group) + by];
      if (!other) return;
      if (by < 0) other.before(group);
      else other.after(group);
      note();
      const arrow = group.querySelector(`.wui-arrange-edit [data-word="${by < 0 ? 'layoutUp' : 'layoutDown'}"]`);
      (arrow.disabled ? group.querySelector(`.wui-arrange-edit [data-word="${by < 0 ? 'layoutDown' : 'layoutUp'}"]`) : arrow).focus(); // at the end it is greyed
    };
    const edit = h('div', { class: 'wui-arrange-edit' }, field, tool('up', 'layoutUp', step(-1)), tool('down', 'layoutDown', step(1)), tool('trash', 'layoutRemove', () => remove(group)));
    field.addEventListener('input', () => rename(group, field.value, true));
    field.addEventListener('change', () => note());
    const head = h('header', { class: 'wui-arrange-head' }, heading, edit);
    group.prepend(head);
    group.setAttribute('aria-labelledby', heading.id);
    heads.set(group, { head, heading, field, edit });
  }
  function rename(group, title, typed = false) {
    const { heading, field, edit } = heads.get(group);
    group.dataset.title = title.trim() || t('layoutGroup');
    heading.textContent = group.dataset.title;
    if (!typed) field.value = group.dataset.title;
    edit.querySelectorAll('[data-word]').forEach((one) => one.setAttribute('aria-label', `${t(one.dataset.word)}: ${group.dataset.title}`));
  }
  function add() {
    let n = kept.size + 1;
    while (kept.has(`group-${n}`) || document.getElementById(`group-${n}`)) n++;
    const group = make(`group-${n}`);
    box.append(group);
    draw();
    note();
    heads.get(group).field.select();
  }
  function remove(group) {
    const all = groups();
    const at = all.indexOf(group);
    const next = all[at - 1] || all[at + 1];
    if (!next) return;
    listOf(next).append(...itemsOf(listOf(group))); // what was in it is not lost
    group.remove();
    draw();
    note();
    heads.get(next).field.focus();
  }

  // ── Steps, saving, going back ──
  let steps = [];
  let saved = null;
  let busy = false;
  let timer = 0;
  /** Something has changed: one more step to undo; or, with data-auto, save it when things have come to rest. */
  function note() {
    if (!editing && !auto) {
      // Folded while looking: kept in this browser, so it is there next time.
      if (key) try { localStorage.setItem(key, JSON.stringify(read())); } catch { /* private window */ }
      saved = read();
      return;
    }
    const now = read();
    if (same(now, steps.at(-1))) return draw();
    steps.push(now);
    if (steps.length > 100) steps.splice(1, 1);
    draw();
    if (!auto) return;
    clearTimeout(timer);
    timer = setTimeout(keep, 400);
  }
  function undo() {
    if (steps.length < 2) return;
    steps.pop();
    apply(steps.at(-1));
    draw();
  }
  async function keep() {
    const layout = read();
    if (busy) {
      clearTimeout(timer);
      if (auto) timer = setTimeout(keep, 300); // the newest is sent when the one before has arrived
      return;
    }
    busy = true;
    draw();
    try {
      if (save) await post(layout);
      if (key) localStorage.setItem(key, JSON.stringify(layout));
      saved = layout;
      box.dispatchEvent(new CustomEvent('wui:arranged', { bubbles: true, detail: layout }));
      if (!auto) {
        notify(t('layoutSaved'), { tone: 'success' });
        edit(false);
      }
    } catch (error) {
      notify(error?.problem?.detail || error?.problem?.title || error?.message || t('notDone'), { tone: 'danger' }); // still open, nothing is lost
    } finally {
      busy = false;
      draw();
    }
  }
  async function post(layout) {
    const http = globalThis.WebLogic?.http;
    if (http) return http.request(save, { method: 'POST', json: layout, key: `arrange:${save}` });
    const answer = await fetch(save, { method: 'POST', body: JSON.stringify(layout), headers: { 'Content-Type': 'application/json', Accept: 'application/json' } });
    if (!answer.ok) throw new Error((await answer.json().catch(() => null))?.detail || '');
    return answer;
  }
  function edit(on) {
    editing = on;
    if (on) steps = [read()];
    draw();
    (on ? buttons.keep : buttons.edit).focus({ preventScroll: true });
  }

  // ── The buttons ──
  const button = (look, icon, text, run) => h('button', { type: 'button', class: `wui-button wui-small ${look} wui-icon-${icon}`, on: { click: run } }, text);
  const buttons = {
    edit: button('wui-line', 'grid', t('layoutEdit'), () => edit(true)),
    keep: button('', 'save', t('layoutSave'), keep),
    undo: button('wui-line', 'undo', t('undo'), undo),
    add: button('wui-line', 'plus', t('layoutAdd'), add),
    first: button('wui-line', 'history', t('layoutDefault'), () => { apply(standard); draw(); note(); }),
    leave: button('wui-plain wui-neutral', 'close', t('layoutCancel'), () => { apply(steps[0]); edit(false); })
  };
  const shelf = h('div', { class: 'wui-arrange-shelf' });
  const bar = h('div', { class: 'wui-arrange-bar', role: 'group', 'aria-label': t('layoutEdit') }, h('div', { class: 'wui-row' }, Object.values(buttons)), shelf);
  const place = box.id && document.querySelector(`[data-wui-arrange-tools="${CSS.escape(box.id)}"]`);
  if (place) place.append(bar);
  else box.prepend(bar);

  function draw() {
    const open = editing || auto;
    box.toggleAttribute('data-editing', editing);
    bar.hidden = auto;
    for (const [which, one] of Object.entries(buttons)) one.hidden = which === 'edit' ? editing : !editing || (which === 'add' && fixed);
    buttons.undo.disabled = steps.length < 2 || busy;
    buttons.keep.setAttribute('aria-busy', String(busy));
    const all = groups();
    all.forEach((group, i) => {
      const { heading, edit: tools } = heads.get(group);
      const list = listOf(group);
      list.toggleAttribute('data-locked', !open);
      list.dataset.empty = t('layoutEmpty');
      heading.classList.toggle('wui-sr', editing && !fixed);
      tools.hidden = !editing || fixed;
      const [, up, down, away] = tools.children;
      up.disabled = i === 0;
      down.disabled = i === all.length - 1;
      away.disabled = all.length === 1;
      // While somebody arranges, what is in a widget does not react.
      if (list.dataset.wui === 'board') for (const item of itemsOf(list)) item.querySelector(':scope > .wui-card-body')?.toggleAttribute('inert', editing);
    });
    const closed = editing ? all.flatMap((group) => itemsOf(listOf(group))).filter((item) => item.hidden) : [];
    shelf.replaceChildren(...closed.map((item) => h('button', { type: 'button', class: 'wui-chip wui-icon-plus', on: { click: () => item.dispatchEvent(new Event('wui:open')) } }, item.dataset.title || idOf(item))));
    built.takeRecords(); // our own drawing is no news
  }

  // The frames of widgets are built by their own script, a moment later.
  const built = new MutationObserver(() => editing && draw());
  groups().forEach(dress);
  const standard = parse(box.dataset.default) || read();
  let from = parse(box.dataset.layout);
  try {
    from ||= key ? parse(localStorage.getItem(key)) : null;
  } catch { /* private window */ }
  if (from) apply(from);
  saved = read();
  steps = [saved];
  draw();

  for (const type of ['wui:board', 'wui:drop']) on(box, type, () => setTimeout(note));
  on(box, 'keydown', (event) => {
    if (!editing || event.key.toLowerCase() !== 'z' || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.target.matches('input, textarea')) return;
    event.preventDefault();
    undo();
  });
  on(window, 'beforeunload', (event) => editing && steps.length > 1 && event.preventDefault());
  built.observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  return () => {
    stop.abort();
    built.disconnect();
    clearTimeout(timer);
    for (const [group, { head }] of heads) {
      head.remove();
      const list = listOf(group);
      list?.removeAttribute('data-locked');
      group.querySelectorAll('[inert]').forEach((one) => one.removeAttribute('inert'));
    }
    bar.remove();
    delete box.dataset.editing;
    undoLook();
  };
}
