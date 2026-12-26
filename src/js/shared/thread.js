/**
 * A thread of comments, used by data-wui="comments" and data-wui="album".
 *
 *   const talk = thread(host, { src: '/comments/42', drafts: new Map(), signal });
 *   talk.receive({ comment });   // one that came live;  { removed: id } takes one away;  anything else reads the list again
 *   talk.stop();                 // every timer, clock and observer ends
 *
 * The server's answers are only ever shown as text. It decides who may read, write, change and delete: what it says in
 * `may` and `by.id` only chooses which buttons are drawn.
 */
import { ago } from './ago.js';
import { askServer, calm } from './ask.js';
import { anchor, h, id } from './dom.js';
import { notify } from './notify.js';
import { pictureUrl } from './url.js';
import { language, t } from './text.js';

/** The reactions there are, each with one of the kit's icons. A server may offer fewer with `reactions`. */
const REACTIONS = { like: ['like', 'talkLike'], love: ['heart', 'talkLove'], smile: ['smile', 'talkSmile'], party: ['party', 'talkParty'], sad: ['sad', 'talkSad'] };
const SEEN_AFTER = 1500; // ms a new comment has to be on the screen before it counts as read

const known = (value) => typeof value === 'string' || typeof value === 'number';
export const initials = (name) => String(name).split(/\s+/).filter(Boolean).slice(0, 2).map((word) => [...word][0]).join('').toUpperCase();

/** The thread's own address with more on the end; only this site is ever written to. */
function below(src, ...parts) {
  const url = new URL(src, document.baseURI);
  if (url.origin !== location.origin) throw new Error('wui: comments are written to this site only.');
  url.pathname = [url.pathname.replace(/\/$/, ''), ...parts.map(encodeURIComponent)].join('/');
  return url.pathname + url.search;
}

async function post(address, json) {
  const headers = { Accept: 'application/json' };
  const http = globalThis.WebLogic?.http;
  if (http) return (await http.request(address, { method: 'POST', json, headers })).data;
  const answer = await fetch(address, { method: 'POST', body: JSON.stringify(json), headers: { ...headers, 'Content-Type': 'application/json' } });
  if (!answer.ok) throw new Error('');
  return answer.status === 204 ? null : answer.json();
}

const refused = (error) => notify(error?.problem?.detail || error?.problem?.title || t('notSent'), { tone: 'danger' });
const icon = (name) => h('i', { class: `wui-icon-${name}`, 'aria-hidden': 'true' });
const action = (key, name, words, more = {}) => h('button', { type: 'button', class: 'wui-comment-do', 'data-key': key, 'data-do': key, ...more }, name && icon(name), words && h('span', {}, words));

/** The text with the names that are mentioned set apart. Only text nodes and spans are made. */
function mentioned(text, names) {
  const sorted = [...new Set(names.filter(Boolean))].sort((a, b) => b.length - a.length);
  const parts = [];
  let from = 0;
  for (let at = text.indexOf('@'); at >= 0; at = text.indexOf('@', at + 1)) {
    const name = sorted.find((one) => text.startsWith(one, at + 1) && !/[\p{L}\p{N}]/u.test(text.charAt(at + 1 + one.length)));
    if (!name || at < from) continue;
    parts.push(text.slice(from, at), h('span', { class: 'wui-mention' }, `@${name}`));
    from = at + 1 + name.length;
  }
  parts.push(text.slice(from));
  return parts;
}

/**
 * The field somebody writes in, with names offered after "@".
 * send(text, mentions) may throw: the text then stays. cancel is left out for the field that is always there.
 */
function composer({ label, value = '', button, people, peopleUrl, myself, send, cancel, extra, typed, signal }) {
  const field = h('textarea', { class: 'wui-input', rows: cancel ? 2 : 1, 'aria-label': label, placeholder: label, maxlength: 2000, autocomplete: 'off', dir: 'auto' });
  field.value = value;
  const list = h('ul', { class: 'wui-mentions', role: 'listbox', id: id('names'), 'aria-label': t('talkNames'), hidden: true });
  const said = h('span', { class: 'wui-sr', role: 'status' });
  const submit = h('button', { type: 'submit', class: 'wui-button wui-small' }, icon('send'), h('span', {}, button));
  const back = cancel && h('button', { type: 'button', class: 'wui-button wui-small wui-plain wui-neutral', on: { click: () => cancel() } }, t('talkCancel'));
  const form = h('form', { class: 'wui-talk-form' }, h('div', { class: 'wui-talk-field' }, field, list), said,
    h('div', { class: 'wui-talk-actions' }, extra, h('span', { class: 'wui-talk-send' }, back, submit)));
  field.setAttribute('aria-controls', list.id);
  field.setAttribute('aria-autocomplete', 'list');
  const chosen = new Map(); // name -> id, of those picked from the list
  let found = [];
  let at = 0;
  let from = -1;
  let busy = false;

  const close = () => {
    found = [];
    from = -1;
    list.hidden = true;
    list.replaceChildren();
    field.removeAttribute('aria-activedescendant');
    said.textContent = '';
  };
  const mark = () => {
    [...list.children].forEach((item, i) => item.setAttribute('aria-selected', String(i === at)));
    field.setAttribute('aria-activedescendant', list.children[at].id);
    list.children[at].scrollIntoView({ block: 'nearest' });
  };
  function offer(all, query) {
    const start = query.toLocaleLowerCase(language());
    found = all.filter((one) => one && one.name && known(one.id) && String(one.id) !== String(myself()) && ` ${one.name}`.toLocaleLowerCase(language()).includes(` ${start}`)).slice(0, 6);
    at = 0;
    if (!found.length) {
      list.hidden = true;
      list.replaceChildren();
      field.removeAttribute('aria-activedescendant');
      return;
    }
    list.replaceChildren(...found.map((one, i) => h('li', { role: 'option', id: `${list.id}-${i}`, 'data-at': i }, h('span', { class: 'wui-avatar wui-comment-face', 'aria-hidden': 'true' }, initials(one.name)), String(one.name))));
    list.hidden = false;
    said.textContent = `${found.length} ${t('found')}`;
    mark();
  }
  const ask = calm(async (abort, query) => {
    try {
      const answer = await askServer(peopleUrl, { q: query }, { signal: abort, keep: 30 });
      if (from >= 0) offer(Array.isArray(answer) ? answer : answer?.items || [], query);
    } catch { /* no names offered; what is typed stays */ }
  }, 200);
  function look() {
    const match = /(?:^|\s)@([^@\n]{0,30})$/.exec(field.value.slice(0, field.selectionStart));
    if (!match) return close();
    const query = match[1];
    from = field.selectionStart - query.length - 1;
    // A name already written in full, or a sentence that has gone on, is not asked about.
    if (query.startsWith(' ') || [...chosen.keys()].some((name) => query.startsWith(name))) return close();
    if (peopleUrl) ask(query);
    else offer(people(), query);
  }
  function pick(i) {
    const person = found[i];
    if (!person) return;
    const name = String(person.name);
    chosen.set(name, person.id);
    field.setRangeText(`@${name} `, from, field.selectionStart, 'end');
    ask.cancel();
    close();
    typed?.(field.value);
    field.focus();
  }

  field.addEventListener('input', () => { typed?.(field.value); look(); });
  field.addEventListener('click', look);
  field.addEventListener('blur', () => { ask.cancel(); close(); });
  list.addEventListener('pointerdown', (event) => event.preventDefault()); // the field keeps the focus
  list.addEventListener('click', ({ target }) => {
    const item = target.closest('[data-at]');
    if (item) pick(Number(item.dataset.at));
  });
  field.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (!list.hidden) {
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (step) {
        at = (at + step + found.length) % found.length;
        mark();
      } else if (event.key === 'Enter' || (event.key === 'Tab' && !event.shiftKey)) pick(at);
      else if (event.key === 'Escape') close();
      else return;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      form.requestSubmit();
    } else if (event.key === 'Escape' && cancel) {
      event.preventDefault(); // or the window around it closes as well
      event.stopPropagation();
      cancel();
    }
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = field.value.trim();
    if (!text) return void field.focus();
    if (busy) return;
    busy = true;
    form.setAttribute('aria-busy', 'true');
    submit.setAttribute('aria-disabled', 'true');
    try {
      await send(text, [...chosen].filter(([name]) => text.includes(`@${name}`)).map(([, person]) => person));
      if (field.value.trim() === text) field.value = '';
      typed?.(field.value);
      chosen.clear();
    } catch (error) {
      refused(error);
    } finally {
      busy = false;
      form.removeAttribute('aria-busy');
      submit.removeAttribute('aria-disabled');
    }
  });
  signal.addEventListener('abort', () => ask.cancel());
  return { form, field };
}

/**
 * options: src, people (address for names), drafts (Map), signal, changed(summary), spot ({ toggle(), clear() }),
 * hot(id), show(id), posted(comment), read(ids).
 */
export function thread(host, options) {
  const { src, drafts = new Map(), changed, spot, hot, show, posted, read: told } = options;
  const stop = new AbortController();
  const signal = options.signal ? AbortSignal.any([options.signal, stop.signal]) : stop.signal;
  const entries = new Map(); // id -> { data, item, article, slot, replies, clock, sign, seen }
  const status = h('p', { class: 'wui-talk-status', role: 'status' });
  const list = h('ul', { class: 'wui-talk-list' });
  const foot = h('div', { class: 'wui-talk-foot' });
  const said = h('span', { class: 'wui-sr', role: 'status' });
  const picker = h('div', { class: 'wui-reaction-picker', popover: 'auto', id: id('react'), role: 'group', 'aria-label': t('talkReact') });
  host.classList.add('wui-talk');
  host.replaceChildren(status, list, foot, picker, said);

  let me = null;
  let may = false;
  let people = [];
  let offered = Object.keys(REACTIONS);
  let main = null;
  let open = null; // the reply or edit field: { owner, edit, form, field }
  let point = null;
  let chip = null;
  let ready = false;
  let asking = 0;
  let picking = null; // the comment the reaction picker belongs to
  const waiting = new Set(); // seen, to be told
  const timers = new Map();

  const summary = () => {
    const live = [...entries.values()].filter(({ data }) => !data.deleted);
    const spots = [...entries.values()].filter(({ data }) => !data.deleted && data.point && !data.replyTo);
    changed?.({
      total: live.length,
      unread: live.filter((entry) => entry.data.unread && !entry.seen).length,
      points: spots.map(({ data }, i) => ({ id: data.id, n: i + 1, x: data.point.x, y: data.point.y, name: data.by.name }))
    });
    return spots;
  };

  /** The server's comment, made safe to draw from. */
  function clean(one, before) {
    if (!one || typeof one !== 'object' || !known(one.id)) return null;
    const by = one.by && typeof one.by === 'object' ? one.by : {};
    const mine = typeof one.mine === 'boolean' ? one.mine : Boolean(me && known(by.id) && String(by.id) === String(me.id));
    const x = Number(one.point?.x);
    const y = Number(one.point?.y);
    const reactions = Array.isArray(one.reactions) ? one.reactions.filter((r) => r && Object.hasOwn(REACTIONS, r.key) && r.count > 0).map((r) => ({
      key: r.key,
      count: Number(r.count),
      // News that goes to everybody cannot say what is mine; then what is known stays.
      mine: typeof r.mine === 'boolean' ? r.mine : Boolean(before?.reactions.find((old) => old.key === r.key)?.mine)
    })) : before?.reactions || [];
    return {
      id: String(one.id),
      by: { id: by.id, name: String(by.name ?? ''), picture: pictureUrl(by.picture) },
      text: String(one.text ?? ''),
      at: one.at || '',
      edited: Boolean(one.edited),
      deleted: Boolean(one.deleted),
      replyTo: known(one.replyTo) ? String(one.replyTo) : null,
      point: one.point && x >= 0 && x <= 1 && y >= 0 && y <= 1 ? { x, y } : null,
      mine,
      unread: typeof one.unread === 'boolean' ? one.unread && !mine : before ? before.unread : !mine && ready,
      mentions: Array.isArray(one.mentions) ? one.mentions.map(String) : before?.mentions || [],
      reactions
    };
  }

  function draw(entry) {
    const { data, article } = entry;
    const spots = entry.spot || 0;
    const sign = JSON.stringify([data, me?.id, may, spots, entries.has(data.replyTo)]);
    if (sign === entry.sign) return;
    entry.sign = sign;
    const focused = article.contains(document.activeElement) ? document.activeElement.dataset.key || '' : null;
    entry.clock?.stop();
    article.classList.toggle('wui-comment-gone', data.deleted);
    article.toggleAttribute('data-unread', data.unread);
    if (data.deleted) {
      article.replaceChildren(h('p', { class: 'wui-comment-text' }, t('talkGone')));
    } else {
      const time = data.at ? h('time', {}) : null;
      entry.clock = time ? ago(time) : null;
      entry.clock?.set(data.at);
      const face = h('span', { class: 'wui-avatar wui-comment-face', 'aria-hidden': 'true' }, data.by.picture ? h('img', { src: data.by.picture, alt: '' }) : initials(data.by.name));
      const names = [...people.map((one) => one.name), ...data.mentions, ...(me ? [me.name] : [])];
      const chips = data.reactions.map((one) => {
        const [picture, word] = REACTIONS[one.key];
        return h('button', { type: 'button', class: 'wui-reaction', 'data-key': `react-${one.key}`, 'data-react': one.key, 'aria-pressed': String(one.mine), 'aria-disabled': me ? null : 'true', 'aria-label': `${t(word)}, ${one.count}${one.mine ? `, ${t('talkYours')}` : ''}`, title: t(word) },
          icon(picture), h('span', {}, String(one.count)));
      });
      const add = me && may && action('add', 'plus', '', { 'aria-label': t('talkReact'), title: t('talkReact'), 'aria-haspopup': 'true' });
      if (add) add.append(icon('smile'));
      article.replaceChildren(face,
        h('div', { class: 'wui-comment-head' }, h('strong', {}, h('bdi', {}, data.by.name)), time, data.edited && h('small', {}, t('talkEdited')),
          data.unread && h('span', { class: 'wui-comment-new' }, t('talkNew'))),
        h('p', { class: 'wui-comment-text', dir: 'auto' }, mentioned(data.text, names)),
        h('div', { class: 'wui-comment-foot' },
          spots > 0 && h('button', { type: 'button', class: 'wui-comment-spot', 'data-key': 'spot', 'data-do': 'spot', 'aria-label': `${t('talkShowSpot')} ${spots}` }, icon('pin'), h('span', {}, String(spots))),
          chips, add,
          me && may && action('reply', '', t('talkReply')),
          data.mine && may && action('edit', '', t('talkEdit')),
          data.mine && action('delete', '', t('talkDelete'), { 'data-wui': 'sure' })));
    }
    article.setAttribute('aria-label', data.deleted ? t('talkGone') : data.by.name);
    if (focused !== null) (article.querySelector(`[data-key="${CSS.escape(focused)}"]`) || article).focus();
  }

  function make(data) {
    const article = h('article', { class: 'wui-comment', tabindex: -1 });
    const slot = h('div', { class: 'wui-comment-slot' });
    const replies = h('ul', { class: 'wui-replies' });
    const item = h('li', { 'data-comment': data.id }, article, slot, replies);
    const entry = { data, item, article, slot, replies, clock: null, sign: '', seen: false, spot: 0 };
    entries.set(data.id, entry);
    return entry;
  }

  /** A reply to a reply stands under the same comment: one level. */
  function place(entry) {
    let parent = entry.data.replyTo && entries.get(entry.data.replyTo);
    if (parent?.data.replyTo) parent = entries.get(parent.data.replyTo);
    const to = parent && parent !== entry ? parent.replies : list;
    if (entry.item.parentElement !== to) to.append(entry.item);
  }

  function drop(key) {
    const entry = entries.get(key);
    if (!entry) return;
    const answered = [...entries.values()].some((other) => other !== entry && other.data.replyTo === key);
    if (open?.owner === key) closeField(false);
    if (answered) {
      entry.data = { ...entry.data, deleted: true, text: '', reactions: [], point: null, unread: false };
      return;
    }
    if (entry.item.contains(document.activeElement)) (main?.field || host.closest('dialog')?.querySelector('button'))?.focus();
    entry.clock?.stop();
    seer?.unobserve(entry.article);
    entry.item.remove();
    entries.delete(key);
    // The last reply to a deleted comment takes its place along.
    const parent = entry.data.replyTo && entries.get(entry.data.replyTo);
    if (parent?.data.deleted) drop(parent.data.id);
  }

  function render() {
    for (const entry of entries.values()) place(entry);
    entries.forEach((entry) => { entry.spot = 0; });
    summary().forEach(({ data }, i) => { entries.get(data.id).spot = i + 1; });
    for (const entry of entries.values()) {
      draw(entry);
      if (entry.data.unread && !entry.seen) seer?.observe(entry.article);
    }
    status.textContent = entries.size ? '' : t('talkNone');
  }

  function upsert(one) {
    const before = entries.get(String(one?.id));
    const data = clean(one, before?.data);
    if (!data) return null;
    if (before) before.data = data;
    else make(data);
    return before ? null : data;
  }

  // ── Read and unread ──
  const tell = calm(async () => {
    const ids = [...waiting];
    waiting.clear();
    if (!ids.length) return;
    told?.(ids);
    try {
      await post(below(src, 'read'), { ids });
    } catch { /* not noted: they come as new again */ }
  }, 400);
  const seer = 'IntersectionObserver' in globalThis ? new IntersectionObserver((changes) => {
    for (const { target, isIntersecting, intersectionRatio, intersectionRect } of changes) {
      clearTimeout(timers.get(target));
      timers.delete(target);
      // Most of it, or a good piece of one that is taller than the screen.
      if (!isIntersecting || (intersectionRatio < 0.6 && intersectionRect.height < 160)) continue;
      const wait = () => timers.set(target, setTimeout(() => {
        if (document.hidden) return wait();
        const key = target.parentElement?.dataset.comment;
        const entry = entries.get(key);
        seer.unobserve(target);
        timers.delete(target);
        if (!entry || entry.seen || !me) return;
        entry.seen = true;
        waiting.add(key);
        summary();
        tell();
      }, SEEN_AFTER));
      wait();
    }
  }, { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] }) : null;

  // ── Writing ──
  const fields = { people: () => people, peopleUrl: options.people, myself: () => me?.id, signal };
  function closeField(focus = true) {
    if (!open) return;
    const { owner, edit, form } = open;
    open = null;
    form.remove();
    const entry = entries.get(owner);
    if (entry) entry.article.hidden = false;
    if (focus) (entry?.article.querySelector(`[data-do="${edit ? 'edit' : 'reply'}"]`) || entry?.article)?.focus();
  }
  function openField(entry, edit) {
    closeField(false);
    const { data } = entry;
    const made = composer({
      ...fields,
      label: edit ? t('talkEditing') : `${t('talkReplyTo')} ${data.by.name}`,
      value: edit ? data.text : data.replyTo ? `@${data.by.name} ` : '',
      button: t(edit ? 'talkSave' : 'talkReply'),
      cancel: closeField,
      async send(text, mentions) {
        const answer = edit ? await post(below(src, data.id), { text, mentions }) : await post(src, { text, mentions, replyTo: data.replyTo || data.id });
        closeField(false);
        const came = answer?.comment || answer;
        upsert(came || { ...data, text, edited: true });
        render();
        entries.get(String(came?.id ?? data.id))?.article.focus();
        if (came) posted?.(came);
      }
    });
    open = { owner: data.id, edit, ...made };
    if (edit) entry.article.hidden = true;
    entry.slot.append(made.form);
    made.field.focus();
    made.field.setSelectionRange(made.field.value.length, made.field.value.length);
  }

  function drawChip() {
    if (!chip) return;
    chip.pin.setAttribute('aria-pressed', String(Boolean(point)));
    chip.away.hidden = !point;
    chip.words.textContent = point ? t('talkSpotted') : t('talkSpot');
  }

  function writing() {
    if (main) return;
    if (!me || !may) {
      foot.replaceChildren(h('p', { class: 'wui-muted' }, t(me ? 'talkClosed' : 'talkSignIn')));
      return;
    }
    let extra = null;
    if (spot) {
      const words = h('span', {});
      const pin = h('button', { type: 'button', class: 'wui-button wui-small wui-plain wui-neutral wui-talk-pin', on: { click: () => spot.toggle() } }, icon('pin'), words);
      const away = h('button', { type: 'button', class: 'wui-close', 'aria-label': t('talkNoSpot'), on: { click: () => { spot.clear(); pin.focus(); } } });
      chip = { pin, words, away };
      extra = h('span', { class: 'wui-talk-spot' }, pin, away);
      drawChip();
    }
    main = composer({
      ...fields,
      label: t('talkWrite'),
      value: drafts.get(src) || '',
      button: t('talkSend'),
      extra,
      typed: (text) => drafts.set(src, text),
      async send(text, mentions) {
        const answer = await post(src, { text, mentions, ...(point ? { point } : {}) });
        spot?.clear();
        const came = answer?.comment || answer;
        if (!came) return load();
        upsert(came);
        render();
        entries.get(String(came.id))?.item.scrollIntoView({ block: 'nearest' });
        posted?.(came);
      }
    });
    foot.replaceChildren(main.form);
  }

  async function react(entry, key, button) {
    if (!me || !may) return;
    const old = entry.data.reactions.find((one) => one.key === key);
    const on = !old?.mine;
    const before = entry.data.reactions;
    const next = before.filter((one) => one.key !== key);
    const count = (old?.count || 0) + (on ? 1 : -1);
    if (count > 0) next.splice(old ? before.indexOf(old) : next.length, 0, { key, count, mine: on });
    const focus = button && entry.article.contains(button);
    entry.data = { ...entry.data, reactions: next };
    draw(entry);
    if (focus || !button) (entry.article.querySelector(`[data-react="${key}"]`) || entry.article.querySelector('[data-do="add"]'))?.focus();
    try {
      const answer = await post(below(src, entry.data.id, 'react'), { key, on });
      if (answer?.reactions) upsert({ ...entry.data, reactions: answer.reactions });
    } catch (error) {
      entry.data = { ...entry.data, reactions: before };
      refused(error);
    }
    draw(entry);
  }

  list.addEventListener('click', async (event) => {
    const button = event.target.closest('button');
    const entry = button && entries.get(button.closest('[data-comment]')?.dataset.comment);
    if (!entry || !button.closest('.wui-comment')) return;
    if (button.dataset.react) return react(entry, button.dataset.react, button);
    const what = button.dataset.do;
    if (what === 'reply') openField(entry, false);
    else if (what === 'edit') openField(entry, true);
    else if (what === 'spot') show?.(entry.data.id);
    else if (what === 'add') {
      picking = entry.data.id;
      picker.replaceChildren(...offered.map((key) => h('button', { type: 'button', 'data-react': key, 'aria-pressed': String(Boolean(entry.data.reactions.find((one) => one.key === key)?.mine)), 'aria-label': t(REACTIONS[key][1]), title: t(REACTIONS[key][1]) }, icon(REACTIONS[key][0]))));
      anchor(button, picker);
      picker.showPopover();
      picker.firstElementChild?.focus();
    } else if (what === 'delete') {
      // data-wui="sure" lets only the second press through.
      try {
        await post(below(src, entry.data.id, 'delete'), {});
        drop(entry.data.id);
        render();
      } catch (error) {
        refused(error);
      }
    }
  }, { signal });
  picker.addEventListener('click', ({ target }) => {
    const button = target.closest('[data-react]');
    const entry = entries.get(picking);
    if (!button || !entry) return;
    picker.hidePopover();
    react(entry, button.dataset.react, null);
  }, { signal });
  picker.addEventListener('keydown', (event) => {
    const items = [...picker.children];
    const at = items.indexOf(document.activeElement);
    const rtl = getComputedStyle(picker).direction === 'rtl';
    const step = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }[event.key];
    if (step) items[(at + step + items.length) % items.length]?.focus();
    else if (event.key === 'Escape') {
      picker.hidePopover();
      entries.get(picking)?.article.querySelector('[data-do="add"]')?.focus();
    } else return;
    event.preventDefault();
    event.stopPropagation();
  }, { signal });
  if (hot) {
    for (const [type, on] of [['pointerover', true], ['focusin', true], ['pointerout', false], ['focusout', false]]) {
      list.addEventListener(type, ({ target }) => {
        const key = target.closest('[data-comment]')?.dataset.comment;
        if (entries.get(key)?.data.point) hot(key, on);
      }, { signal });
    }
  }

  async function load() {
    const mine = ++asking;
    if (!ready) status.textContent = t('loading');
    try {
      const data = await askServer(src, {}, { signal });
      if (mine !== asking || signal.aborted) return;
      if (!Array.isArray(data?.comments)) throw new Error('wui: comments are a list.');
      me = data.me && known(data.me.id) ? { id: data.me.id, name: String(data.me.name ?? '') } : null;
      may = data.may?.comment !== false;
      people = Array.isArray(data.people) ? data.people.filter((one) => one && one.name) : [];
      if (Array.isArray(data.reactions)) offered = data.reactions.filter((key) => Object.hasOwn(REACTIONS, key));
      const listed = new Set();
      const fresh = [];
      for (const one of data.comments) {
        const came = upsert(one);
        if (came) fresh.push(came);
        listed.add(String(one?.id));
      }
      for (const key of [...entries.keys()]) if (!listed.has(key)) drop(key);
      writing();
      render();
      if (ready) announce(fresh);
      ready = true;
    } catch (error) {
      if (signal.aborted || mine !== asking) return;
      status.textContent = t('notLoaded');
      if (!ready) status.append(' ', h('button', { type: 'button', class: 'wui-button wui-small wui-line', on: { click: load } }, t('again')));
      else console.warn('wui: the comments could not be read again.', error);
    }
  }
  const announce = (fresh) => {
    const theirs = fresh.filter((one) => !one.mine);
    if (theirs.length) said.textContent = `${t('talkArrived')} ${theirs.at(-1).by.name}`;
  };

  signal.addEventListener('abort', () => {
    seer?.disconnect();
    timers.forEach(clearTimeout);
    timers.clear();
    tell.cancel();
    // What was already seen is still told.
    if (waiting.size) post(below(src, 'read'), { ids: [...waiting] }).catch(() => {});
    entries.forEach((entry) => entry.clock?.stop());
  });
  load();

  return {
    load,
    receive(message) {
      if (message?.removed !== undefined) {
        drop(String(message.removed));
        render();
      } else if (message?.comment && ready) {
        const came = upsert(message.comment);
        render();
        if (came) announce([came]);
      } else load();
    },
    point(next) {
      point = next;
      drawChip();
    },
    focus(key) {
      const entry = entries.get(key);
      if (!entry) return;
      entry.article.focus({ preventScroll: true });
      entry.item.scrollIntoView({ block: 'nearest' });
    },
    write: () => main?.field.focus(),
    stop() {
      stop.abort();
      host.replaceChildren();
      host.classList.remove('wui-talk');
    }
  };
}
