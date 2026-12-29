/**
 * data-wui="dropzone" on a file field: a place for several pictures. Drop them, paste them, choose them or take them with
 * the camera; see them, edit, reorder and remove them before they are sent.
 *
 *   <input type="file" data-wui="dropzone" name="photos" accept="image/*" multiple>
 *
 * The pictures are turned upright and made smaller in the browser (data-max, the longest side, 2400), which also drops
 * where and when they were taken. Without data-save the field holds them in the shown order and they go with its form.
 * With data-save="/address" a button posts them there in one multipart request, under the field's name, first one first.
 * data-max-files="8" sets how many; data-type and data-quality as for data-wui="editor". "Edit" opens that editor, and
 * editing again goes on from the chosen original. The first picture is marked as the main one (data-main="off" for none).
 *
 * A WebLogic field with [WebFile(InParts = true)] sends each picture in parts as soon as it is ready, as data-wui="files"
 * does: progress, pausing, going on after a lost connection, and the field's limits.
 *
 * Events: "wui:dropzone" { files } after every change, "wui:sent" { files } when data-save has taken them.
 */
import { h } from '../shared/dom.js';
import { notify } from '../shared/notify.js';
import { inParts, partsUploads } from '../shared/parts.js';
import { encode, loadPicture, renamed, resized, seeThrough, square } from '../shared/photo.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';
import { bytes, openEditor } from './editor.js';

const word = (key) => t(`ed_${key}`);
const pictures = (list) => [...(list || [])].filter((file) => file.type.startsWith('image/'));

export function start(input) {
  if (input.type !== 'file') return;
  const stop = new AbortController();
  const on = (target, type, handler, more = {}) => target.addEventListener(type, handler, { signal: stop.signal, ...more });
  const { save } = input.dataset;
  const name = input.name || 'pictures';
  // data-wl-max-files is the field's own limit, written by WebLogic with uploads in parts.
  const most = Math.min(input.multiple || input.dataset.maxFiles ? Number(input.dataset.maxFiles) || Infinity : 1, Number(input.dataset.wlMaxFiles) || Infinity);
  const side = Math.min(4096, Math.max(64, Number(input.dataset.max) || 2400));
  const forced = /^image\/(jpeg|png|webp)$/.test(input.dataset.type) ? input.dataset.type : '';
  const quality = Math.min(1, Math.max(0.3, Number(input.dataset.quality) || 0.86));
  const label = input.getAttribute('aria-label') || input.labels?.[0]?.textContent.trim() || word('pictures');
  let items = []; // { original, file, state, row }
  let adding = 0;
  let sending = false;

  const camera = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, tabindex: -1, 'aria-hidden': 'true' });
  const action = (icon, text, run, extra = '') => h('button', { type: 'button', class: `wui-button wui-line wui-icon-${icon} ${extra}`.trim(), on: { click: run } }, text);
  const choose = action('image', word('choose'), () => input.click());
  const shoot = action('camera', word('camera'), () => camera.click(), 'wui-dropzone-camera');
  const paste = navigator.clipboard?.read ? action('paste', word('paste'), () => fromClipboard()) : null;
  const rules = h('small', { class: 'wui-muted' }, [word('dropHint'), Number.isFinite(most) && most > 1 ? `${t('fileCount')} ${most}.` : ''].filter(Boolean).join(' '));
  const art = h('span', { class: 'wui-dropzone-art', 'aria-hidden': 'true' }, h('i'), h('i'), h('i', { class: 'wui-icon-image' }));
  const area = h('div', { class: 'wui-dropzone-area' }, art, h('div', { class: 'wui-dropzone-words' }, h('strong', {}, word('drop')), rules), h('div', { class: 'wui-dropzone-actions' }, choose, shoot, paste));
  const list = h('ol', { class: 'wui-dropzone-list', 'aria-label': label });
  const total = h('span', { class: 'wui-muted', dir: 'auto' });
  const clear = h('button', { type: 'button', class: 'wui-button wui-plain wui-neutral wui-small', on: { click: () => empty() } }, word('removeAll'));
  const send = save ? h('button', { type: 'button', class: 'wui-button wui-icon-upload', on: { click: () => post() } }) : null;
  const foot = h('div', { class: 'wui-dropzone-foot', hidden: true }, total, clear, send);
  const status = h('p', { class: 'wui-sr', role: 'status' });
  const box = h('div', { class: 'wui-dropzone', role: 'group', 'aria-label': label }, area, camera, list, foot, status);
  const undo = classes(input, 'wui-dropzone-field');
  input.after(box);
  const tabindex = input.getAttribute('tabindex');
  input.tabIndex = -1; // the button beside it does the same
  const say = (value) => { status.textContent = value; };
  // A field WebLogic wants in parts sends each picture as soon as it is ready; data-save has its own request.
  const parts = !save && inParts(input) ? partsUploads(input, {
    say,
    removed: (upload) => {
      items = items.filter((item) => item.upload !== upload);
      changed();
    },
    reset: () => clearAll()
  }) : null;

  /** Sends what the picture now is; what was sent of it before is forgotten. */
  function upload(item) {
    item.upload?.cancel({ quiet: true });
    item.upload = parts.add(item.file, ({ note, pauseButton, bar }) => {
      const line = h('div', { class: 'wui-dropzone-sending' }, note, pauseButton, bar);
      item.row.append(line);
      return line;
    });
  }
  /** Taken out: its upload goes with it, and a form that was waiting for it may go. */
  function forget(gone) {
    for (const item of gone) item.upload?.cancel({ quiet: true });
    parts?.ready();
  }
  function clearAll() {
    const gone = items;
    items = [];
    changed();
    forget(gone);
  }

  /** The field itself holds what will be sent, in order. */
  function hold() {
    if (parts) return void (input.value = ''); // the pictures are on the server, or on their way: tickets go with the form
    const holder = new DataTransfer();
    for (const item of items) holder.items.add(item.file);
    input.files = holder.files;
  }
  function draw() {
    if (!save) hold();
    else input.value = '';
    list.replaceChildren(...items.map((item) => item.row));
    items.forEach((item, i) => {
      const main = i === 0 && most > 1 && input.dataset.main !== 'off';
      item.row.toggleAttribute('data-main', main);
      item.badge.textContent = main ? word('main') : String(i + 1);
      item.row.setAttribute('aria-label', `${item.original.name}, ${i + 1} / ${items.length}`);
      item.earlier.disabled = i === 0;
      item.later.disabled = i === items.length - 1;
      item.earlier.hidden = item.later.hidden = most === 1;
    });
    foot.hidden = !items.length;
    const size = items.reduce((sum, item) => sum + item.file.size, 0);
    total.textContent = `${items.length} ${word(items.length === 1 ? 'picture1' : 'pictures')} · ${bytes(size)}`;
    if (send) {
      send.textContent = `${t('sendIt')} (${items.length})`;
      send.disabled = adding > 0 || sending;
    }
    box.toggleAttribute('data-full', items.length >= most);
  }
  function changed() {
    draw();
    input.dispatchEvent(new CustomEvent('wui:dropzone', { bubbles: true, detail: { files: items.map((item) => item.file) } }));
  }

  /** What goes out: upright, no larger than asked, without the camera's notes. A moving GIF stays as it is. */
  async function ready(file, canvas) {
    if (file.type === 'image/gif') return file;
    const small = resized(canvas, side);
    const type = forced || (file.type !== 'image/jpeg' && seeThrough(small) ? 'image/png' : 'image/jpeg');
    const blob = await encode(small, type, quality);
    return new File([blob], renamed(file.name, type), { type, lastModified: file.lastModified });
  }
  function thumb(item, canvas) {
    const small = square(resized(canvas, 640), 240);
    item.canvas.width = item.canvas.height = small.width;
    item.canvas.getContext('2d').drawImage(small, 0, 0);
  }
  function facts(item, width, height) {
    item.facts.textContent = `${width} × ${height} · ${bytes(item.file.size)}`;
  }

  function row(original) {
    const item = { original, file: original, state: null };
    const tool = (icon, text, run) => h('button', { type: 'button', class: `wui-tool wui-icon-${icon}`, 'aria-label': `${text}: ${original.name}`, title: text, on: { click: run } });
    item.canvas = h('canvas', { width: 240, height: 240, 'aria-hidden': 'true' });
    item.badge = h('span', { class: 'wui-dropzone-badge' });
    item.facts = h('small', { class: 'wui-muted', dir: 'auto' }, t('loading'));
    item.earlier = tool('left', word('earlier'), () => move(item, -1, item.earlier));
    item.later = tool('right', word('later'), () => move(item, 1, item.later));
    item.edit = tool('edit', word('edit'), () => edit(item));
    item.edit.hidden = original.type === 'image/gif';
    const remove = tool('trash', t('remove'), () => takeOut(item));
    item.row = h('li', { class: 'wui-dropzone-item', tabindex: 0, 'aria-busy': 'true' },
      h('div', { class: 'wui-dropzone-thumb' }, item.canvas, item.badge),
      h('span', { class: 'wui-dropzone-name' }, original.name), item.facts,
      h('div', { class: 'wui-dropzone-tools' }, item.earlier, item.later, item.edit, remove));
    return item;
  }

  async function add(files) {
    const found = pictures(files);
    if (found.length < [...files].length) notify(t('fileType'), { tone: 'warning' });
    if (most === 1 && found.length && items.length) {
      parts?.replacing(); // the new one is not ready yet, so a waiting form must not go
      for (const item of items) item.upload?.cancel({ quiet: true });
      items = [];
    }
    const room = most - items.length;
    if (found.length > room) notify(`${t('fileCount')} ${most}`, { tone: 'warning' });
    const fresh = found.slice(0, Math.max(0, room)).map(row);
    if (!fresh.length) return draw();
    items.push(...fresh);
    adding += fresh.length;
    draw();
    // One after the other: several large photos decoded at once can be more than a phone has.
    for (const item of fresh) {
      try {
        if (stop.signal.aborted) return;
        const canvas = await loadPicture(item.original);
        thumb(item, canvas);
        item.file = await ready(item.original, canvas);
        const scale = item.original.type === 'image/gif' ? 1 : Math.min(1, side / Math.max(canvas.width, canvas.height));
        facts(item, Math.round(canvas.width * scale), Math.round(canvas.height * scale));
        const limit = Number(input.dataset.wlMaxBytes);
        if (!parts && limit && item.file.size > limit) throw new Error(`${t('fileSize')} ${bytes(limit)}`);
      } catch (error) {
        items = items.filter((one) => one !== item);
        notify(`${item.original.name}: ${error.message.startsWith(t('fileSize')) ? error.message : word('unreadable')}`, { tone: 'danger' });
      }
      item.row.removeAttribute('aria-busy');
      adding--;
      if (stop.signal.aborted) return;
      if (parts && items.includes(item)) upload(item);
      changed();
    }
    say(`${fresh.length} ${word('added')}`);
  }

  function move(item, by, from) {
    const at = items.indexOf(item);
    const to = Math.max(0, Math.min(items.length - 1, at + by));
    if (to === at) return;
    items.splice(at, 1);
    items.splice(to, 0, item);
    changed();
    (from && !from.disabled ? from : item.row).focus();
    say(`${item.original.name}, ${to + 1} / ${items.length}`);
  }
  function takeOut(item) {
    const at = items.indexOf(item);
    items = items.filter((one) => one !== item);
    changed();
    forget([item]);
    (items[Math.min(at, items.length - 1)]?.row ?? choose).focus();
    say(`${t('remove')}: ${item.original.name}`);
  }
  function empty() {
    clearAll();
    choose.focus();
  }
  async function edit(item) {
    if (item.row.hasAttribute('aria-busy') || item.original.type === 'image/gif') return;
    const result = await openEditor(item.original, { near: input, title: item.original.name, name: item.original.name, state: item.state, max: side, type: forced, quality, signal: stop.signal });
    if (!result || !items.includes(item)) return;
    item.file = result.file;
    item.state = result.state;
    if (parts) upload(item);
    facts(item, result.width, result.height);
    createImageBitmap(result.blob).then((picture) => {
      thumb(item, picture);
      picture.close();
    });
    changed();
    item.edit.focus();
  }

  async function post() {
    if (sending || adding || !items.length) return;
    sending = true;
    send.setAttribute('aria-busy', 'true');
    send.disabled = true;
    const files = items.map((item) => item.file);
    try {
      const body = new FormData();
      for (const file of files) body.append(name, file);
      const http = globalThis.WebLogic?.http;
      if (http) await http.request(save, { method: 'POST', form: body, timeout: 300000 });
      else if (!(await fetch(save, { method: 'POST', body })).ok) throw new Error('');
      items = [];
      changed();
      notify(word('sent'), { tone: 'success' });
      input.dispatchEvent(new CustomEvent('wui:sent', { bubbles: true, detail: { files } }));
    } catch (error) {
      notify(error?.problem?.detail || error?.problem?.title || t('notSent'), { tone: 'danger' }); // they are all still here
    } finally {
      sending = false;
      send.removeAttribute('aria-busy');
      draw();
    }
  }

  async function fromClipboard() {
    try {
      const found = [];
      for (const entry of await navigator.clipboard.read()) {
        const type = entry.types.find((one) => one.startsWith('image/'));
        if (type) found.push(new File([await entry.getType(type)], `${word('pasted')}.${type.split('/')[1]}`, { type }));
      }
      if (found.length) add(found);
      else notify(word('noPaste'), { tone: 'warning' });
    } catch {
      notify(word('noPaste'), { tone: 'warning' }); // not allowed: Ctrl+V still works
    }
  }

  for (const field of [input, camera]) {
    on(field, 'change', (event) => {
      event.stopPropagation();
      const files = [...field.files];
      field.value = '';
      if (files.length) add(files);
      else draw();
    });
  }
  // Ctrl+V: for the field somebody is in or points at, otherwise for the first one on the page that can be seen.
  on(document, 'paste', (event) => {
    const files = pictures(event.clipboardData?.files);
    if (!files.length || event.defaultPrevented || document.querySelector('dialog:modal')) return;
    const fields = [...document.querySelectorAll('.wui-dropzone')].filter((one) => one.checkVisibility());
    const meant = fields.find((one) => one.matches(':hover, :focus-within')) || fields[0];
    if (meant !== box) return;
    event.preventDefault();
    add(files);
  });
  let over = 0;
  const files = (event) => event.dataTransfer?.types.includes('Files');
  on(box, 'dragenter', (event) => {
    if (!files(event)) return;
    event.preventDefault();
    over++;
    box.dataset.over = '';
  });
  on(box, 'dragover', (event) => files(event) && event.preventDefault());
  on(box, 'dragleave', (event) => files(event) && --over <= 0 && delete box.dataset.over);
  on(box, 'drop', (event) => {
    if (!files(event)) return;
    event.preventDefault();
    over = 0;
    delete box.dataset.over;
    add([...event.dataTransfer.files]);
  });

  // Keys on a picture: arrows go to the next one, with Alt they move it; Delete removes, Enter edits.
  on(list, 'keydown', (event) => {
    const item = items.find((one) => one.row === event.target);
    if (!item) return;
    const rtl = getComputedStyle(list).direction === 'rtl';
    const by = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1, ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (by && event.altKey) move(item, by);
    else if (by) items[items.indexOf(item) + by]?.row.focus();
    else if (event.key === 'Delete' || event.key === 'Backspace') takeOut(item);
    else if (event.key === 'Enter') edit(item);
    else return;
    event.preventDefault();
  });
  // Pulling a picture by its thumbnail.
  on(list, 'pointerdown', (event) => {
    const item = items.find((one) => one.row.contains(event.target));
    if (!item || !event.target.closest('.wui-dropzone-thumb') || event.button !== 0 || most === 1) return;
    event.preventDefault();
    const from = [event.clientX, event.clientY];
    const pull = new AbortController();
    let going = false;
    const done = () => {
      pull.abort();
      delete item.row.dataset.moving;
      if (going) changed();
    };
    addEventListener('pointermove', (move_) => {
      if (!going && Math.hypot(move_.clientX - from[0], move_.clientY - from[1]) < 8) return;
      going = true;
      item.row.dataset.moving = '';
      const under = document.elementFromPoint(move_.clientX, move_.clientY)?.closest('.wui-dropzone-item');
      const at = items.findIndex((one) => one.row === under);
      if (at < 0 || under === item.row) return;
      items.splice(items.indexOf(item), 1);
      items.splice(at, 0, item);
      under[at > [...list.children].indexOf(item.row) ? 'after' : 'before'](item.row);
    }, { signal: pull.signal });
    addEventListener('pointerup', done, { signal: pull.signal });
    addEventListener('pointercancel', done, { signal: pull.signal });
    stop.signal.addEventListener('abort', () => pull.abort(), { signal: pull.signal });
  });

  // A form that is sent while pictures are still being made ready waits for them.
  on(input.form ?? box, 'submit', (event) => {
    if (!adding) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const { submitter, target } = event;
    const wait = setInterval(() => {
      if (adding) return;
      clearInterval(wait);
      target.requestSubmit(submitter);
    }, 100);
    stop.signal.addEventListener('abort', () => clearInterval(wait));
  }, { capture: true });
  // In parts the uploads hear the reset, and know one that follows a save from somebody's own.
  if (input.form && !parts) on(input.form, 'reset', () => setTimeout(clearAll));
  draw();

  return () => {
    stop.abort();
    parts?.destroy();
    undo();
    if (tabindex === null) input.removeAttribute('tabindex');
    else input.setAttribute('tabindex', tabindex);
    box.remove();
  };
}
