/**
 * data-wui="explorer": the files and folders of a site, fed by its server.
 *
 *   <div data-wui="explorer" data-src="/files" id="files">
 *     <a href="/files/all">All files</a>   <!-- shown when there is no script -->
 *   </div>
 *
 * GET data-src?path=/Pictures answers
 *   { "path": "/Pictures", "can": ["upload", "folder", "rename", "move", "delete"],
 *     "folders": [{ "name": "Shop", "folders": 0, "modified": "…" }],
 *     "files": [{ "name": "lamp.svg", "kind": "image", "size": 1800, "modified": "…", "url": "/…", "thumb": "/…" }] }
 * Without "can" it only shows. Changes are sent to data-src + "/folder", "/rename", "/move", "/delete" as JSON and to
 * "/upload" as a form; the server checks everything again (docs/guide/folders.md).
 *
 * Attributes: data-view="list", data-path="/Pictures" (where to start), data-title (the root's name), data-live="name"
 * (reads again when that live value changes), data-refresh="30" (seconds), data-link="key" (the folder in the address as
 * #key=/…; the id when not given), data-accept=".png,.pdf", data-max-bytes="2000000", data-preview="off".
 * Events: wui:open (cancelable, { path, file }), wui:folder ({ path }), wui:changed ({ action, … }).
 */
import { copyText } from '../shared/clipboard.js';
import { h, id } from '../shared/dom.js';
import { askServer } from '../shared/ask.js';
import { fromDisk } from '../shared/url.js';
import * as live from '../shared/live.js';
import { notify } from '../shared/notify.js';
import { language, t } from '../shared/text.js';
import { toolbar } from '../shared/toolbar.js';
import { classes, svg } from '../shared/wrap.js';
import { folderTree, goodName, join, lastOf, parentOf, tidy } from '../shared/foldertree.js';

const KINDS = {
  image: 'png jpg jpeg gif webp svg avif bmp', text: 'txt md csv log json xml yml yaml ini', audio: 'mp3 wav ogg m4a flac',
  video: 'mp4 webm ogv mov', pdf: 'pdf', archive: 'zip tar gz 7z rar', sheet: 'xlsx xls ods', document: 'docx doc odt rtf'
};
const ICONS = { folder: 'folder', image: 'image', text: 'text', audio: 'music', video: 'video', pdf: 'file', archive: 'zip', sheet: 'table', document: 'file', other: 'file' };
const HOLD = 420;
const PREVIEW_BYTES = 20000;

const extension = (name) => (name.includes('.') ? name.split('.').pop().toLowerCase() : '');
const kindOf = (file) => (Object.hasOwn(ICONS, file.kind) && file.kind !== 'folder' ? file.kind : Object.keys(KINDS).find((kind) => KINDS[kind].split(' ').includes(extension(file.name))) ?? 'other');
const kindName = (kind) => t(`fmKind_${kind}`);
const bytes = (size) => {
  if (!Number.isFinite(size)) return '';
  const [value, unit] = size < 1000 ? [size, 'byte'] : size < 1e6 ? [size / 1e3, 'kilobyte'] : size < 1e9 ? [size / 1e6, 'megabyte'] : [size / 1e9, 'gigabyte'];
  return new Intl.NumberFormat(language(), { style: 'unit', unit, unitDisplay: unit === 'byte' ? 'long' : 'short', maximumFractionDigits: unit === 'byte' || value >= 100 ? 0 : 1 }).format(value);
};
const day = (when) => {
  const date = new Date(when ?? '');
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(language(), date.getFullYear() === new Date().getFullYear() ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
};
const fill = (key, values) => Object.entries(values).reduce((text, [name, value]) => text.replace(`{${name}}`, value), t(key));
const count = (n, one, many) => fill(n === 1 ? one : many, { n: n.toLocaleString(language()) });

/** An address this page may use, or null. away: another https site is fine too (a link somebody presses). */
function safe(address, { away = false, picture = false } = {}) {
  if (typeof address !== 'string' || !address) return null;
  if (picture && /^data:image\/(png|jpeg|gif|webp|svg\+xml)[;,]/i.test(address)) return address;
  if (fromDisk(address)) return address;
  try {
    const url = new URL(address, document.baseURI);
    if (!/^https?:$/.test(url.protocol)) return null;
    return url.origin === location.origin || (away && url.protocol === 'https:') ? url.href : null;
  } catch {
    return null;
  }
}

/** A folder, or a sheet of paper with the file's ending on it. */
function art(entry) {
  if (entry.folder) {
    return svg('svg', { viewBox: '0 0 64 52', class: 'wui-art wui-art-folder', 'aria-hidden': 'true' },
      svg('path', { d: 'M4 9a5 5 0 0 1 5-5h14.500a5 5 0 0 1 4 2l3.500 5H55a5 5 0 0 1 5 5v27a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z', class: 'wui-art-back' }),
      svg('path', { d: 'M4 20a4 4 0 0 1 4-4h48a4 4 0 0 1 4 4v23a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z', class: 'wui-art-front' }));
  }
  const label = svg('text', { x: 24, y: 45, class: 'wui-art-ending', 'text-anchor': 'middle' });
  label.textContent = extension(entry.name).slice(0, 4).toUpperCase();
  return svg('svg', { viewBox: '0 0 48 60', class: `wui-art wui-art-${entry.kind}`, 'aria-hidden': 'true' },
    svg('path', { d: 'M9 3h21l13 13v36a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5z', class: 'wui-art-paper' }),
    svg('path', { d: 'M30 3v9a4 4 0 0 0 4 4h9z', class: 'wui-art-corner' }),
    svg('rect', { x: 4, y: 35, width: 39, height: 15, class: 'wui-art-band' }), label);
}

export function start(element) {
  const src = element.dataset.src;
  if (!src) return undefined;
  const undo = classes(element, 'wui-explorer');
  const stop = new AbortController();
  const { signal } = stop;
  const on = (target, type, handler, more = {}) => target.addEventListener(type, handler, { signal, ...more });
  const authorView = element.dataset.view;
  const rootName = element.dataset.title || t('fmFiles');
  const key = element.dataset.link ?? element.id;
  const store = `wui-explorer:${element.dataset.remember || element.id || src}`;
  let kept = {};
  try { kept = JSON.parse(localStorage.getItem(store)) || {}; } catch { /* private window */ }
  const look = {
    view: ['grid', 'list'].includes(kept.view) ? kept.view : element.dataset.view === 'list' ? 'list' : 'grid',
    sort: ['name', 'modified', 'size', 'kind'].includes(kept.sort) ? kept.sort : 'name',
    desc: kept.desc === true,
    size: Math.min(14, Math.max(6, Number(kept.size) || 8.5)),
    preview: kept.preview !== false && element.dataset.preview !== 'off'
  };
  const remember = () => { try { localStorage.setItem(store, JSON.stringify(look)); } catch { /* full or private */ } };

  let path = null;
  let entries = [];
  let shown = [];
  let can = new Set();
  let selected = new Set(); // names
  let active = null; // the name that has the keyboard
  let anchor = null;
  let query = '';
  let selecting = false; // a finger held something: taps now add
  let cut = null; // { path, names }
  let asking = null;
  let loadingTimer = 0;
  let pollTimer = 0;
  const options = new Map(); // name -> element
  const full = (entry) => join(path, entry.name);
  const chosen = () => shown.filter((entry) => selected.has(entry.name));
  const tell = (type, detail, cancelable = false) => element.dispatchEvent(new CustomEvent(type, { bubbles: true, cancelable, detail }));

  // ── The parts ──
  const button = (icon, label, run, more = {}) => h('button', { type: 'button', class: `wui-tool wui-icon-${icon}`, 'aria-label': label, title: label, ...more, on: { click: run } });
  const action = (icon, label, run) => h('button', { type: 'button', class: 'wui-button wui-small wui-soft wui-neutral', 'aria-label': label, title: label, on: { click: run } }, h('i', { class: `wui-icon-${icon}`, 'aria-hidden': 'true' }), h('span', {}, label));
  const drawerButton = button('sidebar', t('fmFolders'), () => drawer(!element.dataset.drawer), { 'aria-expanded': 'false', class: 'wui-tool wui-icon-sidebar wui-explorer-drawer' });
  const upButton = button('up', t('fmUp'), () => go(parentOf(path), { focusName: lastOf(path) }));
  const crumbs = h('ol', { class: 'wui-explorer-crumbs' });
  const search = h('input', { type: 'search', class: 'wui-input', autocomplete: 'off', on: { input: () => { query = search.value; draw(); announce(summary()); }, keydown: (event) => {
    if (event.key === 'ArrowDown' && shown.length) { event.preventDefault(); moveTo(0, event); }
    else if (event.key === 'Escape' && search.value) { event.preventDefault(); search.value = query = ''; draw(); }
  } } });
  const newButton = action('plus', t('fmNewFolder'), () => newFolder());
  const picker = h('input', { type: 'file', multiple: true, hidden: true, tabindex: '-1', accept: element.dataset.accept, on: { change: () => { upload([...picker.files], path); picker.value = ''; } } });
  const uploadButton = h('button', { type: 'button', class: 'wui-button wui-small', 'aria-label': t('fmUpload'), on: { click: () => picker.click() } }, h('i', { class: 'wui-icon-upload', 'aria-hidden': 'true' }), h('span', {}, t('fmUpload')));
  const sortBy = h('select', { class: 'wui-input wui-explorer-sort', 'aria-label': t('fmSortBy'), on: { change: () => { look.sort = sortBy.value; remember(); draw(); } } },
    ['name', 'modified', 'size', 'kind'].map((one) => h('option', { value: one }, t(`fmSort_${one}`))));
  const direction = button('down', t('fmDescending'), () => { look.desc = !look.desc; remember(); draw(); });
  const sizer = h('input', { type: 'range', class: 'wui-range wui-explorer-zoom', min: '6', max: '14', step: '0.5', value: look.size, 'aria-label': t('fmPictureSize'), on: { input: () => { look.size = Number(sizer.value); dress(); remember(); } } });
  const gridButton = button('grid', t('fmGrid'), () => view('grid'));
  const listButton = button('list', t('fmList'), () => view('list'));
  const infoButton = button('info', t('fmDetails'), () => { look.preview = !look.preview; remember(); dress(); describe(); });
  const bar = h('div', { class: 'wui-explorer-bar' }, drawerButton, upButton,
    h('nav', { class: 'wui-explorer-path', 'aria-label': t('fmWhere') }, crumbs),
    h('div', { class: 'wui-explorer-make' }, newButton, uploadButton, picker));
  const tools = h('div', { class: 'wui-explorer-tools' },
    h('div', { class: 'wui-explorer-search wui-icon-search' }, search),
    h('div', { class: 'wui-explorer-looks' }, sizer, sortBy, direction, h('span', { class: 'wui-explorer-switch', role: 'group', 'aria-label': t('fmView') }, gridButton, listButton), infoButton));

  const picked = h('strong', {});
  const acts = h('div', { class: 'wui-explorer-acts' });
  const selection = h('div', { class: 'wui-explorer-selection', role: 'toolbar', 'aria-label': t('fmSelection'), hidden: true },
    button('close', t('fmClear'), () => { select([]); selecting = false; dress(); focusActive(); }), picked, acts);

  const tree = folderTree({ label: t('fmFolders'), rootName, signal, read: (at) => ask(at).then((data) => data.folders), open: (at) => { drawer(false); go(at); } });
  const side = h('div', { class: 'wui-explorer-side' }, tree.element);
  const shade = h('div', { class: 'wui-explorer-shade', on: { click: () => drawer(false) } });
  const column = (sort, label) => h('button', { type: 'button', class: `wui-explorer-col-${sort}`, on: { click: () => {
    if (look.sort === sort) look.desc = !look.desc;
    else { look.sort = sort; look.desc = sort === 'modified' || sort === 'size'; }
    remember();
    draw();
  } } }, label);
  const columns = [column('name', t('fmSort_name')), column('modified', t('fmSort_modified')), column('kind', t('fmSort_kind')), column('size', t('fmSort_size'))];
  const heads = h('div', { class: 'wui-explorer-heads' }, columns);
  const list = h('div', { class: 'wui-explorer-list', role: 'listbox', 'aria-multiselectable': 'true', id: id('files') });
  const note = h('div', { class: 'wui-explorer-note', hidden: true });
  const dropHint = h('div', { class: 'wui-explorer-drop', 'aria-hidden': 'true' }, h('span', { class: 'wui-icon-upload' }, t('fmDropHere')));
  const scroller = h('div', { class: 'wui-explorer-scroll', 'data-drop-here': true }, heads, list, note);
  const main = h('div', { class: 'wui-explorer-main' }, scroller, dropHint);
  const pane = h('aside', { class: 'wui-explorer-pane', 'aria-label': t('fmDetails') });
  const body = h('div', { class: 'wui-explorer-body' }, side, shade, main, pane);
  const uploads = h('ul', { class: 'wui-explorer-uploads', 'aria-label': t('fmUploads') });
  const counts = h('span', {});
  const status = h('p', { class: 'wui-sr', role: 'status' });
  const foot = h('div', { class: 'wui-explorer-foot' }, counts);
  const menu = h('div', { class: 'wui-menu wui-context', popover: 'auto', role: 'menu' });
  const dialog = h('dialog', { class: 'wui-dialog wui-explorer-ask' });
  const viewer = h('dialog', { class: 'wui-dialog wui-explorer-viewer' });
  const parts = [bar, tools, selection, body, uploads, foot, status, menu, dialog, viewer];
  for (const part of parts) part.classList.add('wui-explorer-part');
  element.append(...parts);
  const unrove = toolbar(selection);

  const announce = (text) => { status.textContent = ''; status.textContent = text; };

  function drawer(open) {
    if (Boolean(element.dataset.drawer) === open) return;
    if (open) element.dataset.drawer = 'open';
    else delete element.dataset.drawer;
    drawerButton.setAttribute('aria-expanded', String(open));
    if (open) tree.focus();
    else if (side.contains(document.activeElement)) drawerButton.focus();
  }
  function view(to) {
    look.view = to;
    remember();
    dress();
    scrollToActive();
  }
  /** What the choices look like. */
  function dress() {
    element.dataset.view = look.view;
    element.toggleAttribute('data-preview-off', !look.preview);
    element.toggleAttribute('data-selecting', selecting);
    element.style.setProperty('--wui-thumb-size', `${look.size}rem`);
    gridButton.setAttribute('aria-pressed', String(look.view === 'grid'));
    listButton.setAttribute('aria-pressed', String(look.view === 'list'));
    infoButton.setAttribute('aria-pressed', String(look.preview));
    infoButton.hidden = element.dataset.preview === 'off';
    sizer.hidden = look.view !== 'grid';
    sortBy.value = look.sort;
    direction.classList.toggle('wui-icon-up', !look.desc);
    direction.classList.toggle('wui-icon-down', look.desc);
    direction.setAttribute('aria-pressed', String(look.desc));
    for (const one of columns) {
      const is = one.className.endsWith(look.sort);
      one.toggleAttribute('data-sorted', is);
      one.dataset.dir = look.desc ? 'desc' : 'asc';
      one.setAttribute('aria-label', `${t('fmSortBy')}: ${one.textContent}${is ? `, ${t(look.desc ? 'fmDescending' : 'fmAscending')}` : ''}`);
    }
  }

  // ── Reading ──
  async function ask(at, more = {}) {
    const data = await askServer(src, { path: at }, { signal, ...more });
    const read = (list_, folder) => (Array.isArray(list_) ? list_ : []).map((one) => (typeof one === 'string' ? { name: one } : one)).filter((one) => goodName(one?.name)).map((one) => ({ ...one, folder, kind: folder ? 'folder' : kindOf(one), size: folder ? NaN : Number(one.size ?? NaN) }));
    return { path: tidy(data?.path ?? at), folders: read(data?.folders, true), files: read(data?.files, false), can: new Set(Array.isArray(data?.can) ? data.can : []) };
  }

  /** Shows a folder. push: into the browser's history. quiet: the same one again, after a change or from outside. */
  async function go(to, { push = true, quiet = false, focusName = null, selectNames = null, takeFocus = false } = {}) {
    to = tidy(to);
    asking?.abort();
    const mine = (asking = new AbortController());
    const hadFocus = takeFocus || list.contains(document.activeElement);
    clearTimeout(loadingTimer);
    if (!quiet) loadingTimer = setTimeout(() => { main.setAttribute('aria-busy', 'true'); }, 180);
    let data;
    try {
      data = await ask(to, { signal: AbortSignal.any([signal, mine.signal]) });
    } catch (error) {
      if (mine.signal.aborted || signal.aborted) return;
      clearTimeout(loadingTimer);
      main.removeAttribute('aria-busy');
      if (quiet && error.status !== 404) return;
      if (error.status === 404 && to !== '/') {
        if (!quiet) notify(t('fmGone'), { tone: 'warning' });
        return go(parentOf(to), { push: false, takeFocus: hadFocus });
      }
      path = to;
      entries = [];
      can = new Set();
      crumbsDraw();
      draw(h('p', {}, t('notLoaded')), action('refresh', t('again'), () => go(to, { push: false })));
      return;
    }
    clearTimeout(loadingTimer);
    main.removeAttribute('aria-busy');
    const moved = data.path !== path;
    path = data.path;
    can = data.can;
    entries = [...data.folders, ...data.files];
    if (moved) {
      query = search.value = '';
      selected = new Set();
      active = anchor = null;
      selecting = false;
      scroller.scrollTop = 0;
    }
    if (selectNames) selected = new Set(selectNames);
    if (focusName) active = anchor = focusName;
    for (const name of selected) if (!entries.some((entry) => entry.name === name)) selected.delete(name);
    tree.fill(path, data.folders);
    crumbsDraw();
    draw();
    if (moved) tree.show(path);
    if (hadFocus) focusActive();
    if (moved && push) link();
    if (moved) {
      announce(`${lastOf(path) || rootName}: ${summary()}`);
      tell('wui:folder', { path });
    }
  }

  function crumbsDraw() {
    const names = path.split('/').filter(Boolean);
    let at = '/';
    const all = [['/', rootName], ...names.map((name) => [(at = join(at, name)), name])];
    crumbs.replaceChildren(...all.map(([to, name], i) => h('li', {}, h('button', { type: 'button', 'data-drop': to, 'aria-current': i === all.length - 1 ? 'page' : false, on: { click: () => go(to, { focusName: all[i + 1]?.[1] }) } }, h('bdi', {}, name)))));
    const nav = crumbs.parentElement;
    nav.scrollLeft = getComputedStyle(nav).direction === 'rtl' ? -nav.scrollWidth : nav.scrollWidth;
    search.placeholder = fill('fmSearchIn', { name: lastOf(path) || rootName });
    search.setAttribute('aria-label', search.placeholder);
    list.setAttribute('aria-label', lastOf(path) || rootName);
    upButton.disabled = path === '/';
  }

  const compare = () => {
    const names = new Intl.Collator(language(), { numeric: true, sensitivity: 'base' });
    const value = { name: () => 0, modified: (one) => Date.parse(one.modified) || 0, size: (one) => one.size || 0, kind: (one) => `${one.kind} ${extension(one.name)}` }[look.sort];
    const turn = look.desc ? -1 : 1;
    return (a, b) => {
      if (a.folder !== b.folder) return a.folder ? -1 : 1;
      // Folders have no size and are all one kind: by those they stay from A to Z.
      if (a.folder && (look.sort === 'size' || look.sort === 'kind')) return names.compare(a.name, b.name);
      const [x, y] = [value(a), value(b)];
      return turn * ((typeof x === 'string' ? names.compare(x, y) : x - y) || names.compare(a.name, b.name));
    };
  };

  function card(entry) {
    const picture = !entry.folder && safe(entry.thumb ?? (entry.kind === 'image' ? entry.url : null), { picture: true });
    const thumb = h('span', { class: 'wui-explorer-thumb' });
    if (picture) thumb.append(h('img', { src: picture, alt: '', loading: 'lazy', draggable: 'false', on: { error: () => thumb.replaceChildren(art(entry)) } }));
    else thumb.append(art(entry));
    const meta = [day(entry.modified), entry.folder ? '' : bytes(entry.size)].filter(Boolean);
    const node = h('div', { class: `wui-explorer-item${picture ? ' wui-explorer-pictured' : ''}`, role: 'option', id: id('file'), tabindex: '-1', title: entry.name, 'data-name': entry.name, 'data-kind': entry.kind, 'data-drop': entry.folder ? full(entry) : null,
      'aria-label': [entry.name, kindName(entry.kind), ...meta].join(', ') },
    thumb,
    h('span', { class: 'wui-explorer-name' }, h('bdi', {}, entry.name)),
    h('span', { class: 'wui-explorer-when' }, h('bdi', {}, day(entry.modified))),
    h('span', { class: 'wui-explorer-kind' }, kindName(entry.kind)),
    h('span', { class: 'wui-explorer-size' }, h('bdi', {}, entry.folder ? '' : bytes(entry.size))),
    h('span', { class: 'wui-explorer-small' }, h('bdi', {}, meta.at(-1) ?? '')),
    h('span', { class: 'wui-explorer-mark wui-icon-check', 'aria-hidden': 'true' }));
    return node;
  }

  /** The list again. message: instead of it, when it could not be read. */
  function draw(...message) {
    dress();
    const words = query.trim().toLocaleLowerCase(language());
    shown = entries.filter((entry) => !words || entry.name.toLocaleLowerCase(language()).includes(words)).sort(compare());
    // A file that is not shown is not picked: nobody deletes what they cannot see.
    for (const name of selected) if (!shown.some((entry) => entry.name === name)) selected.delete(name);
    if (!shown.some((entry) => entry.name === active)) active = shown[0]?.name ?? null;
    const hadFocus = list.contains(document.activeElement);
    options.clear();
    list.replaceChildren(...shown.map((entry) => {
      const node = card(entry);
      options.set(entry.name, node);
      return node;
    }));
    const empty = message.length ? message : shown.length ? [] : words
      ? [art({ folder: true }), h('p', {}, fill('fmNoMatch', { name: query.trim() })), action('close', t('fmClearSearch'), () => { query = search.value = ''; draw(); search.focus(); })]
      : [art({ folder: true }), h('p', {}, t('fmEmpty')), can.has('upload') ? h('p', { class: 'wui-muted' }, t('fmEmptyHint')) : null, can.has('upload') ? action('upload', t('fmUpload'), () => picker.click()) : null];
    note.replaceChildren(...empty.filter(Boolean));
    note.hidden = empty.length === 0;
    heads.hidden = shown.length === 0;
    list.tabIndex = shown.length ? -1 : 0;
    newButton.hidden = !can.has('folder');
    uploadButton.hidden = !can.has('upload');
    mark();
    if (hadFocus) focusActive();
  }

  function summary() {
    const folders = shown.filter((entry) => entry.folder).length;
    const files = shown.length - folders;
    return [folders ? count(folders, 'fmOneFolder', 'fmManyFolders') : '', files || !folders ? count(files, 'fmOneFile', 'fmManyFiles') : '', files ? bytes(shown.reduce((sum, one) => sum + (one.size || 0), 0)) : ''].filter(Boolean).join(' · ');
  }

  /** Which are picked, without building the list again. */
  function mark() {
    for (const [name, node] of options) {
      node.setAttribute('aria-selected', String(selected.has(name)));
      node.tabIndex = name === active ? 0 : -1;
      node.toggleAttribute('data-cut', cut?.path === path && cut.names.includes(name));
    }
    const some = chosen();
    selection.hidden = some.length === 0;
    if (some.length) {
      picked.textContent = fill('fmPicked', { n: some.length.toLocaleString(language()) });
      const files = some.filter((one) => !one.folder && safe(one.url, { away: true }));
      acts.replaceChildren(...[
        some.length === 1 && action('eye', t('openIt'), () => open(some[0])),
        files.length && action('download', t('fmDownload'), () => download(files)),
        can.has('rename') && some.length === 1 && action('edit', t('fmRename'), () => rename(some[0])),
        can.has('move') && action('move', t('fmMoveTo'), () => moveDialog()),
        can.has('delete') && action('trash', t('fmDelete'), () => remove())
      ].filter(Boolean));
    } else acts.replaceChildren();
    counts.textContent = [summary(), some.length ? picked.textContent : ''].filter(Boolean).join(' — ');
    describe();
  }

  function select(names, { add = false } = {}) {
    selected = new Set(add ? [...selected, ...names] : names);
    if (!selected.size) selecting = false;
    element.toggleAttribute('data-selecting', selecting);
    mark();
    tell('wui:select', { path, names: [...selected] });
  }
  const toggle = (name) => {
    if (!selected.delete(name)) selected.add(name);
    select([...selected]);
  };
  const range = (from, to) => {
    const at = [from, to].map((name) => Math.max(0, shown.findIndex((one) => one.name === name)));
    return shown.slice(Math.min(...at), Math.max(...at) + 1).map((one) => one.name);
  };
  function scrollToActive() {
    options.get(active)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function focusActive() {
    const node = options.get(active);
    if (node) node.focus();
    else list.focus();
  }
  /** The keyboard goes to the item at `to`; plain picks it, shift picks the way there, ctrl only goes. */
  function moveTo(to, event) {
    const entry = shown[Math.max(0, Math.min(shown.length - 1, to))];
    if (!entry) return;
    active = entry.name;
    if (event.shiftKey && event.type === 'keydown' && anchor) select(range(anchor, active));
    else if (event.ctrlKey || event.metaKey || selecting) mark();
    else {
      anchor = active;
      select([active]);
    }
    focusActive();
    scrollToActive();
  }

  // ── Opening, viewing and reading a file's inside ──
  function open(entry) {
    if (entry.folder) return void go(full(entry), { takeFocus: true });
    if (tell('wui:open', { path: full(entry), file: entry }, true)) view_(entry);
  }

  async function firstText(url, abort) {
    const answer = await fetch(url, { signal: AbortSignal.any([signal, abort]), headers: { Range: `bytes=0-${PREVIEW_BYTES}` } });
    if (!answer.ok) throw new Error(String(answer.status));
    const reader = answer.body.getReader();
    const decoder = new TextDecoder();
    let text = '';
    let size = 0;
    while (size < PREVIEW_BYTES) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      text += decoder.decode(value.subarray(0, PREVIEW_BYTES), { stream: true });
    }
    reader.cancel().catch(() => {});
    return text.slice(0, PREVIEW_BYTES) + (size >= PREVIEW_BYTES ? '\n…' : '');
  }

  /** The inside of a file, as far as a page can show it; onSize(text) gets a picture's size. */
  function inside(entry, abort, onSize) {
    const url = safe(entry.url);
    const picture = entry.kind === 'image' && safe(entry.url ?? entry.thumb, { picture: true });
    if (picture) return h('img', { class: 'wui-explorer-picture', src: picture, alt: entry.name, on: { load: ({ target }) => target.naturalWidth && onSize(`${target.naturalWidth} × ${target.naturalHeight}`) } });
    if (url && entry.kind === 'audio') return h('div', { class: 'wui-explorer-player' }, art(entry), h('audio', { controls: true, preload: 'metadata', src: url, 'aria-label': entry.name }));
    if (url && entry.kind === 'video') return h('video', { class: 'wui-explorer-picture', controls: true, preload: 'metadata', playsinline: true, src: url, 'aria-label': entry.name });
    if (url && entry.kind === 'text') {
      const pre = h('pre', { class: 'wui-explorer-text', tabindex: '0', 'aria-label': entry.name, dir: 'auto' }, t('loading'));
      firstText(url, abort).then((text) => { pre.textContent = text; }, () => { if (!abort.aborted) pre.textContent = t('notLoaded'); });
      return pre;
    }
    return h('div', { class: 'wui-explorer-plain' }, art(entry));
  }

  const facts = (entry, extra) => h('dl', { class: 'wui-explorer-facts' },
    [[t('fmSort_kind'), kindName(entry.kind)], entry.folder ? null : [t('fmSort_size'), bytes(entry.size)], [t('fmSort_modified'), day(entry.modified)], extra].filter((one) => one && one[1] !== '')
      .map(([name, value]) => h('div', {}, h('dt', {}, name), h('dd', {}, value instanceof Node ? value : h('bdi', {}, value)))));

  let paneAbort = null;
  let paneShows = '';
  /** The pane beside the list: only drawn when it can be seen, so nothing is fetched for a hidden one. */
  function describe() {
    const some = chosen();
    const one = some.length === 1 ? some[0] : null;
    const visible = pane.checkVisibility();
    const sign = visible ? `${path}|${some.map((entry) => `${entry.name}:${entry.modified}`).join('/')}|${some.length ? '' : summary()}` : '';
    if (sign === paneShows) return;
    paneShows = sign;
    paneAbort?.abort();
    paneAbort = new AbortController();
    if (!visible) return void pane.replaceChildren();
    if (!one) {
      const size = some.reduce((sum, entry) => sum + (entry.size || 0), 0);
      pane.replaceChildren(h('div', { class: 'wui-explorer-plain' }, art({ folder: true })),
        h('h3', {}, h('bdi', {}, some.length ? picked.textContent : lastOf(path ?? '') || rootName)),
        h('p', { class: 'wui-muted' }, some.length ? bytes(size) : summary()),
        h('p', { class: 'wui-muted' }, some.length ? '' : t('fmPickToSee')));
      return;
    }
    const size = h('bdi', {});
    const extra = one.kind === 'image' ? [t('fmPixels'), size] : null;
    const picture = one.folder ? h('div', { class: 'wui-explorer-plain' }, art(one)) : inside(one, paneAbort.signal, (text) => { size.textContent = text; });
    if (picture.matches('img')) picture.addEventListener('click', () => open(one));
    pane.replaceChildren(picture, h('h3', {}, h('bdi', {}, one.name)), facts(one, extra),
      h('div', { class: 'wui-row' }, action('eye', t('openIt'), () => open(one)), !one.folder && safe(one.url, { away: true }) ? action('download', t('fmDownload'), () => download([one])) : ''));
  }

  let viewAbort = null;
  let viewing = null;
  /** The large view, over the page; on a phone a sheet from below. */
  function view_(entry) {
    viewAbort?.abort();
    viewAbort = new AbortController();
    viewing = entry.name;
    const files = shown.filter((one) => !one.folder);
    const at = files.findIndex((one) => one.name === entry.name);
    const size = h('bdi', {});
    const hadFocus = viewer.contains(document.activeElement) ? document.activeElement.dataset.do : null;
    const tool = (icon, label, name, run, disabled) => button(icon, label, run, { 'data-do': name, disabled });
    const url = safe(entry.url, { away: true });
    viewer.setAttribute('aria-label', entry.name);
    viewer.replaceChildren(
      h('header', { class: 'wui-explorer-viewer-head' }, h('h2', {}, h('bdi', {}, entry.name)),
        files.length > 1 ? h('span', { class: 'wui-muted' }, `${at + 1} / ${files.length}`) : '',
        url ? tool('download', t('fmDownload'), 'download', () => download([entry])) : '',
        tool('close', t('close'), 'close', () => viewer.close())),
      h('div', { class: 'wui-explorer-stage' },
        files.length > 1 ? tool('left', t('previousOne'), 'previous', () => step(-1)) : '',
        h('div', {}, inside(entry, viewAbort.signal, (text) => { size.textContent = text; })),
        files.length > 1 ? tool('right', t('nextOne'), 'next', () => step(1)) : ''),
      h('footer', {}, facts(entry, entry.kind === 'image' ? [t('fmPixels'), size] : null),
        url && !['image', 'audio', 'video', 'text'].includes(entry.kind) ? h('a', { class: 'wui-button wui-small wui-line', href: url, target: '_blank', rel: 'noopener' }, t('fmNewTab')) : ''));
    if (!viewer.open) viewer.showModal();
    (viewer.querySelector(`[data-do="${hadFocus || 'close'}"]`) ?? viewer).focus();
  }
  function step(by) {
    const files = shown.filter((one) => !one.folder);
    const next = files[(files.findIndex((one) => one.name === viewing) + by + files.length) % files.length];
    if (!next) return;
    active = anchor = next.name;
    select([next.name]);
    scrollToActive();
    view_(next);
  }
  on(viewer, 'keydown', (event) => {
    if (event.target.closest('audio, video, pre') || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    event.preventDefault();
    step((event.key === 'ArrowRight') === (getComputedStyle(viewer).direction !== 'rtl') ? 1 : -1);
  });
  on(viewer, 'click', (event) => event.target === viewer && viewer.close());
  on(viewer, 'close', () => {
    viewAbort?.abort();
    viewer.replaceChildren(); // nothing keeps playing
    if (options.has(viewing)) focusActive();
  });
  let swipe = null;
  on(viewer, 'pointerdown', (event) => { swipe = event.pointerType === 'touch' && event.target.closest('.wui-explorer-stage img') ? [event.clientX, event.clientY] : null; });
  on(viewer, 'pointerup', (event) => {
    if (!swipe) return;
    const [dx, dy] = [event.clientX - swipe[0], event.clientY - swipe[1]];
    swipe = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) step((dx < 0) === (getComputedStyle(viewer).direction !== 'rtl') ? 1 : -1);
  });

  function download(files) {
    for (const file of files) {
      const url = safe(file.url, { away: true });
      if (!url) continue;
      const a = h('a', { href: url, download: file.name, rel: 'noopener', target: new URL(url).origin === location.origin ? null : '_blank', hidden: true });
      element.append(a);
      a.addEventListener('click', (event) => event.stopPropagation()); // not a page to go to
      a.click();
      a.remove();
    }
  }

  // ── Changing ──
  const address = (name) => {
    const url = new URL(src, document.baseURI);
    url.pathname = `${url.pathname.replace(/\/$/, '')}/${name}`;
    return url;
  };
  const token = async (again) => globalThis.WebLogic?.http?.csrfToken?.(again);
  const problem = (error) => error?.problem?.detail || error?.problem?.title || error?.message || t('notDone');

  async function post(name, body) {
    const url = address(name);
    if (url.origin !== location.origin) throw new Error(t('notDone'));
    let data;
    const http = globalThis.WebLogic?.http;
    if (http) data = (await http.request(url.href, { method: 'POST', json: body, headers: { Accept: 'application/json' } })).data;
    else {
      const answer = await fetch(url, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', Accept: 'application/json' } });
      data = await answer.json().catch(() => null);
      if (!answer.ok) throw new Error(data?.detail || data?.title || t('notDone'));
    }
    if (data?.ok === false) throw new Error(data.message || t('notDone'));
    return data;
  }

  /** Sends one change, says how it went and reads the folder again. */
  async function change(name, body, { message, then = {}, undo: back } = {}) {
    try {
      const data = await post(name, body);
      const text = data?.message || message;
      if (text) notify(text, { tone: 'success', action: back ? { text: t('undo'), run: back } : null });
      tell('wui:changed', { action: name, ...body });
      tree.stale();
      await go(path, { quiet: true, ...then });
      return true;
    } catch (error) {
      if (!signal.aborted) {
        notify(problem(error), { tone: 'danger' });
        await go(path, { quiet: true });
      }
      return false;
    }
  }

  /** A question in a window of its own. build(form) returns what OK does; it may return false to stay. */
  function question(title, { ok, danger = false }, build) {
    const form = h('form', { novalidate: true });
    const content = h('div', { class: 'wui-dialog-body' });
    const run = build(content);
    const okay = h('button', { type: 'submit', class: `wui-button${danger ? ' wui-danger' : ''}` }, ok);
    form.append(h('div', { class: 'wui-dialog-head' }, h('h2', {}, title)), content,
      h('div', { class: 'wui-dialog-foot' }, h('button', { type: 'button', class: 'wui-button wui-line wui-neutral', on: { click: () => dialog.close() } }, t('layoutCancel')), okay));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (run() !== false) dialog.close('ok');
    });
    dialog.setAttribute('aria-label', title);
    dialog.replaceChildren(form);
    dialog.showModal();
    (content.querySelector('input, [role="tree"] [tabindex="0"]') ?? (danger ? form.querySelector('.wui-line') : okay)).focus();
    content.querySelector('input')?.setSelectionRange(0, content.querySelector('input').dataset.stem ? Number(content.querySelector('input').dataset.stem) : 999);
  }
  on(dialog, 'close', () => { if (dialog.returnValue !== 'ok') focusActive(); });

  function nameQuestion(title, ok, value, stem, done) {
    question(title, { ok }, (content) => {
      const error = h('p', { class: 'wui-explorer-error', role: 'alert' });
      const input = h('input', { class: 'wui-input', value, required: true, maxlength: '200', autocomplete: 'off', spellcheck: 'false', 'data-stem': stem || null, on: { input: () => { error.textContent = ''; input.removeAttribute('aria-invalid'); } } });
      content.append(h('label', {}, t('fmSort_name'), input), error);
      return () => {
        const name = input.value.trim();
        const taken = name !== value && entries.some((one) => one.name.toLowerCase() === name.toLowerCase());
        if (!goodName(name) || taken) {
          error.textContent = t(taken ? 'fmTaken' : 'fmBadName');
          input.setAttribute('aria-invalid', 'true');
          input.focus();
          return false;
        }
        if (name !== value) done(name);
        return true;
      };
    });
  }
  function newFolder() {
    if (!can.has('folder')) return;
    nameQuestion(t('fmNewFolder'), t('fmCreate'), '', 0, (name) => change('folder', { path, name }, { then: { selectNames: [name], focusName: name, takeFocus: true } }));
  }
  function rename(entry) {
    if (!can.has('rename') || !entry) return;
    nameQuestion(t('fmRename'), t('fmRename'), entry.name, entry.folder ? 0 : entry.name.lastIndexOf('.') > 0 ? entry.name.lastIndexOf('.') : 0,
      (to) => change('rename', { path, name: entry.name, to }, { then: { selectNames: [to], focusName: to, takeFocus: true } }));
  }
  function remove() {
    const some = chosen();
    if (!can.has('delete') || !some.length) return;
    const folders = some.some((one) => one.folder);
    question(t('fmDelete'), { ok: t('fmDelete'), danger: true }, (content) => {
      content.append(h('p', {}, some.length === 1 ? fill('fmDeleteOne', { name: some[0].name }) : fill('fmDeleteMany', { n: some.length })),
        folders ? h('p', { class: 'wui-muted' }, t('fmDeleteFolders')) : '');
      return () => {
        const next = shown.slice(shown.findIndex((one) => one.name === some.at(-1).name) + 1).find((one) => !selected.has(one.name)) ?? shown.filter((one) => !selected.has(one.name)).at(-1);
        change('delete', { path, names: some.map((one) => one.name) }, { message: t('fmDeleted'), then: { focusName: next?.name, takeFocus: true } });
      };
    });
  }

  /** A folder cannot go into itself, and nothing moves to where it is. */
  const fits = (to, from, names) => to !== from && !names.some((name) => to === join(from, name) || to.startsWith(`${join(from, name)}/`));
  async function move(to, names = [...selected], from = path) {
    if (!can.has('move') || !names.length || !fits(to, from, names)) return;
    await change('move', { path: from, names, to }, {
      message: fill('fmMoved', { n: names.length, name: lastOf(to) || rootName }),
      undo: () => change('move', { path: to, names, to: from }, { then: { selectNames: names } }),
      then: { focusName: null, takeFocus: list.contains(document.activeElement) || document.activeElement === document.body }
    });
  }
  function moveDialog() {
    if (!can.has('move') || !selected.size) return;
    const names = [...selected];
    const from = path;
    question(t('fmMoveTo'), { ok: t('move') }, (content) => {
      let to = '/';
      const error = h('p', { class: 'wui-explorer-error', role: 'alert' });
      const own = folderTree({ label: t('fmMoveTo'), rootName, signal, read: (at) => ask(at).then((data) => data.folders), open: (at) => { to = at; error.textContent = ''; own.show(at); } });
      content.append(h('div', { class: 'wui-explorer-choose' }, own.element), error);
      ask('/').then((data) => { own.fill('/', data.folders); to = from; own.show(from).then(() => own.expand(from)).then(() => own.focus()); }, () => { error.textContent = t('notLoaded'); });
      return () => {
        if (!fits(to, from, names)) {
          error.textContent = t('fmCannotMove');
          return false;
        }
        move(to, names, from);
        return true;
      };
    });
  }

  function cutNow() {
    if (!can.has('move') || !selected.size) return;
    cut = { path, names: [...selected] };
    mark();
    announce(fill('fmCutDone', { n: cut.names.length }));
  }
  function paste(into = path) {
    if (!cut) return;
    const { path: from, names } = cut;
    if (!fits(into, from, names)) return void notify(t('fmCannotMove'), { tone: 'warning' });
    cut = null;
    move(into, names, from);
  }

  // ── Uploading ──
  const queue = [];
  const jobs = new Set();
  let sending = 0;
  const accepted = (file) => {
    const accept = (element.dataset.accept || '').toLowerCase().split(',').map((one) => one.trim()).filter(Boolean);
    return !accept.length || accept.some((one) => (one.startsWith('.') ? file.name.toLowerCase().endsWith(one) : one.endsWith('/*') ? file.type.startsWith(one.slice(0, -1)) : file.type === one));
  };
  function upload(files, to) {
    if (!can.has('upload')) return;
    const most = Number(element.dataset.maxBytes) || Infinity;
    for (const file of files) {
      const job = { file, to, xhr: null, gone: false };
      job.bar = h('progress', { class: 'wui-progress', max: '100', value: '0', 'aria-label': file.name });
      job.note = h('small', { class: 'wui-muted' }, bytes(file.size));
      job.row = h('li', {}, h('span', { class: 'wui-explorer-upname' }, h('bdi', {}, file.name)), job.note,
        h('button', { type: 'button', class: 'wui-close', 'aria-label': `${t('remove')}: ${file.name}`, on: { click: () => { stopJob(job); focusActive(); } } }), job.bar);
      uploads.append(job.row);
      jobs.add(job);
      const refusal = !accepted(file) ? t('fileType') : file.size > most ? `${t('fileSize')} ${bytes(most)}` : null;
      if (refusal) fail(job, refusal);
      else queue.push(job);
    }
    pump();
  }
  function stopJob(job) {
    job.gone = true;
    job.xhr?.abort();
    job.row.remove();
    jobs.delete(job);
    const at = queue.indexOf(job);
    if (at >= 0) queue.splice(at, 1);
  }
  function fail(job, text) {
    job.row.classList.add('wui-danger');
    job.note.textContent = text;
    job.bar.hidden = true;
    announce(`${job.file.name}: ${text}`);
  }
  const once = (job, csrf) => new Promise((resolve, reject) => {
    const url = address('upload');
    url.searchParams.set('path', job.to);
    if (url.origin !== location.origin) return void reject(new Error(t('notSent')));
    const xhr = (job.xhr = new XMLHttpRequest());
    xhr.open('POST', url);
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.setRequestHeader('X-Requested-With', 'WebLogic');
    if (csrf) xhr.setRequestHeader(globalThis.WebLogic?.config?.csrfHeader || 'X-CSRF-Token', csrf);
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      job.bar.value = (event.loaded / event.total) * 100;
      job.note.textContent = `${Math.floor(job.bar.value)}% · ${bytes(job.file.size)}`;
    };
    xhr.onload = () => {
      let data = null;
      try { data = JSON.parse(xhr.responseText); } catch { /* no content */ }
      // Not sent through WebLogic's client: it is told, so that a sign-in too old raises auth:reauthenticate here too.
      if (xhr.status === 401) globalThis.WebLogic?.http?.refused?.({ status: xhr.status, header: (name) => xhr.getResponseHeader(name), url: url.href });
      if (xhr.status >= 200 && xhr.status < 300 && data?.ok !== false) resolve(data);
      else reject(Object.assign(new Error(data?.detail || data?.message || data?.title || t('notSent')), { status: xhr.status }));
    };
    xhr.onerror = () => reject(new Error(t('notSent')));
    xhr.onabort = () => reject(new DOMException('', 'AbortError'));
    const form = new FormData();
    form.append('file', job.file, job.file.name);
    xhr.send(form);
  });
  async function pump() {
    while (sending < 2 && queue.length) {
      const job = queue.shift();
      sending++;
      (async () => {
        try {
          let data;
          try {
            data = await once(job, await token());
          } catch (error) {
            if (error.status !== 403 || job.gone) throw error;
            data = await once(job, await token(true)); // signed in or out meanwhile
          }
          job.bar.value = 100;
          job.row.classList.add('wui-success');
          job.note.textContent = `${bytes(job.file.size)} · ${t('ready')}`;
          announce(`${job.file.name}: ${t('ready')}`);
          tell('wui:changed', { action: 'upload', path: job.to, name: data?.name ?? job.file.name });
          if (job.to === path) await go(path, { quiet: true });
          // The finished line stays long enough to be read, unless somebody is on it.
          setTimeout(() => !job.row.contains(document.activeElement) && job.row.remove(), 3000);
        } catch (error) {
          if (error.name !== 'AbortError' && !job.gone) fail(job, error.message || t('notSent'));
        } finally {
          sending--;
          if (!signal.aborted) pump();
        }
      })();
    }
  }

  // Files from the computer.
  let depth = 0;
  const bringsFiles = (event) => can.has('upload') && event.dataTransfer?.types.includes('Files');
  const overFolder = (event) => event.target.closest?.('[data-drop]')?.dataset.drop;
  const light = (node) => {
    for (const one of element.querySelectorAll('[data-over]')) if (one !== node) delete one.dataset.over;
    if (node) node.dataset.over = '';
  };
  on(body, 'dragenter', (event) => { if (bringsFiles(event)) { event.preventDefault(); depth++; element.dataset.dropping = ''; } });
  on(body, 'dragover', (event) => { if (bringsFiles(event)) { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; light(event.target.closest('[data-drop]')); } });
  on(body, 'dragleave', (event) => { if (bringsFiles(event) && --depth <= 0) { depth = 0; delete element.dataset.dropping; light(null); } });
  on(body, 'drop', (event) => {
    if (!bringsFiles(event)) return;
    event.preventDefault();
    depth = 0;
    delete element.dataset.dropping;
    light(null);
    upload([...event.dataTransfer.files], overFolder(event) ?? path);
  });
  on(list, 'dragstart', (event) => event.preventDefault());

  // ── The menu ──
  function openMenu(x, y) {
    const some = chosen();
    const one = some.length === 1 ? some[0] : null;
    const item = (icon, label, run, danger) => h('button', { type: 'button', role: 'menuitem', tabindex: '-1', class: `wui-icon-${icon}${danger ? ' wui-danger' : ''}`, on: { click: () => { menu.hidePopover(); run(); } } }, label);
    const files = some.filter((entry) => !entry.folder && safe(entry.url, { away: true }));
    const items = some.length ? [
      one && item('eye', t('openIt'), () => open(one)),
      files.length && item('download', t('fmDownload'), () => download(files)),
      one && !one.folder && safe(one.url, { away: true }) && item('link', t('fmCopyLink'), () => copy(safe(one.url, { away: true }))),
      can.has('rename') && one && item('edit', t('fmRename'), () => rename(one)),
      can.has('move') && item('move', t('fmMoveTo'), () => moveDialog()),
      can.has('move') && item('cut', t('fmCut'), () => cutNow()),
      cut && one?.folder && item('paste', t('fmPasteInto'), () => paste(full(one))),
      can.has('delete') && h('hr'),
      can.has('delete') && item('trash', t('fmDelete'), () => remove(), true)
    ] : [
      can.has('folder') && item('plus', t('fmNewFolder'), () => newFolder()),
      can.has('upload') && item('upload', t('fmUpload'), () => picker.click()),
      cut && item('paste', t('fmPaste'), () => paste()),
      shown.length && item('check', t('fmSelectAll'), () => { select(shown.map((entry) => entry.name)); focusActive(); }),
      item('refresh', t('fmRefresh'), () => refresh())
    ];
    menu.setAttribute('aria-label', one?.name ?? (some.length ? picked.textContent : lastOf(path) || rootName));
    menu.replaceChildren(...items.filter(Boolean));
    if (menu.matches(':popover-open')) menu.hidePopover();
    menu.showPopover();
    menu.style.setProperty('left', `${Math.max(8, Math.min(x, document.documentElement.clientWidth - menu.offsetWidth - 8))}px`);
    menu.style.setProperty('top', `${Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8))}px`);
    menu.querySelector('button')?.focus();
  }
  on(menu, 'keydown', (event) => {
    const items = [...menu.querySelectorAll('button')];
    const at = items.indexOf(document.activeElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[event.key];
    if (to === undefined) {
      if (event.key === 'Tab') menu.hidePopover();
      return;
    }
    event.preventDefault();
    items[(to + items.length) % items.length]?.focus();
  });
  on(menu, 'toggle', (event) => { if (event.newState === 'closed' && (menu.contains(document.activeElement) || document.activeElement === document.body) && !dialog.open && !viewer.open) focusActive(); });
  async function copy(text) {
    try {
      await copyText(text);
      notify(t('copied'), { tone: 'success', duration: 2500 });
    } catch {
      notify(t('notCopied'), { tone: 'danger' });
    }
  }

  // ── Pointer: picking, opening and pulling ──
  let pointer = 'mouse';
  let dragged = false;
  let holding = null;
  const itemOf = (target) => target.closest?.('.wui-explorer-item');
  const entryOf = (node) => shown.find((entry) => entry.name === node?.dataset.name);

  on(list, 'click', (event) => {
    const node = itemOf(event.target);
    if (!node) {
      if (!selecting) select([]);
      return;
    }
    if (dragged) return;
    const { name } = node.dataset;
    const marked = event.target.closest('.wui-explorer-mark');
    active = name;
    if (event.shiftKey && anchor) select(range(anchor, name), { add: event.ctrlKey || event.metaKey });
    else if (event.ctrlKey || event.metaKey || marked || selecting) {
      anchor = name;
      toggle(name);
    } else if (pointer === 'touch' || event.detail === 0) {
      select([]);
      open(entryOf(node));
      return;
    } else {
      anchor = name;
      select([name]);
    }
    options.get(name)?.focus({ preventScroll: true });
  });
  on(list, 'dblclick', (event) => {
    const node = itemOf(event.target);
    if (node && pointer !== 'touch' && !selecting && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.target.closest('.wui-explorer-mark')) open(entryOf(node));
  });
  on(scroller, 'click', (event) => { if (event.target === scroller && !selecting) select([]); });
  on(scroller, 'contextmenu', (event) => {
    event.preventDefault();
    if (pointer === 'touch' && event.pointerType !== 'mouse') return; // holding picks; the bar above has the actions
    const node = itemOf(event.target);
    if (node) {
      active = node.dataset.name;
      if (!selected.has(active)) { anchor = active; select([active]); }
      else mark();
    } else select([]);
    openMenu(event.clientX, event.clientY);
  });

  on(list, 'pointerdown', (event) => {
    pointer = event.pointerType;
    dragged = false;
    const node = itemOf(event.target);
    if (!node || event.button !== 0 || holding) return;
    const finger = event.pointerType !== 'mouse';
    const origin = [event.clientX, event.clientY];
    let [x, y] = origin;
    let ghost = null;
    let held = false;
    let over = null;
    const end = new AbortController();
    const also = (target, type, handler, more = {}) => target.addEventListener(type, handler, { signal: end.signal, ...more });
    const timer = finger ? setTimeout(() => {
      held = true;
      dragged = true; // letting go is not a tap
      selecting = true;
      active = anchor = node.dataset.name;
      select([node.dataset.name], { add: true });
      if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(12); // a browser allows it only after a first tap
    }, HOLD) : 0;
    const finish = () => {
      clearTimeout(timer);
      end.abort();
      ghost?.remove();
      light(null);
      delete element.dataset.pulling;
      holding = null;
      setTimeout(() => { dragged = false; }, 40);
    };
    holding = finish;
    const pull = () => {
      if (!can.has('move')) return;
      const { name } = node.dataset;
      if (!selected.has(name)) { anchor = active = name; select([name]); }
      dragged = true;
      element.dataset.pulling = '';
      const names = [...selected];
      ghost = h('div', { class: 'wui-explorer-ghost', popover: 'manual', 'aria-hidden': 'true' }, h('i', { class: `wui-icon-${ICONS[entryOf(node).kind]}` }), h('span', {}, names.length === 1 ? names[0] : fill('fmPicked', { n: names.length })));
      element.append(ghost);
      ghost.showPopover();
    };
    const place = () => {
      ghost.style.setProperty('transform', `translate(${x + 14}px, ${y + 10}px)`);
      const target = document.elementFromPoint(x, y)?.closest('[data-drop]');
      over = target && element.contains(target) && fits(target.dataset.drop, path, [...selected]) ? target : null;
      light(over);
      const box = scroller.getBoundingClientRect();
      if (y < box.top + 40 && y > box.top - 40) scroller.scrollBy(0, -12);
      else if (y > box.bottom - 40 && y < box.bottom + 40) scroller.scrollBy(0, 12);
    };
    also(window, 'pointermove', (move_) => {
      if (move_.pointerId !== event.pointerId) return;
      [x, y] = [move_.clientX, move_.clientY];
      if (!ghost) {
        const far = Math.hypot(x - origin[0], y - origin[1]);
        if (finger && !held) { if (far > 10) finish(); return; } // the finger scrolls
        if (far > (finger ? 12 : 6)) pull();
      }
      if (ghost) place();
    });
    also(window, 'touchmove', (touch) => held && touch.cancelable && touch.preventDefault(), { passive: false });
    also(window, 'pointerup', (up) => {
      if (up.pointerId !== event.pointerId) return;
      const to = ghost && over?.dataset.drop;
      finish();
      if (to) move(to);
    });
    also(window, 'pointercancel', finish);
    also(window, 'keydown', (key_) => { if (key_.key === 'Escape' && ghost) { key_.preventDefault(); key_.stopPropagation(); finish(); dragged = true; } }, { capture: true });
  });

  // ── Keyboard ──
  let typed = '';
  let typedAt = 0;
  on(list, 'keydown', (event) => {
    const at = shown.findIndex((entry) => entry.name === active);
    const command = event.ctrlKey || event.metaKey;
    const rtl = getComputedStyle(list).direction === 'rtl';
    const nodes = [...options.values()];
    const columnsNow = look.view === 'list' ? 1 : Math.max(1, nodes.filter((node) => node.offsetTop === nodes[0]?.offsetTop).length);
    const page = columnsNow * Math.max(1, Math.floor(scroller.clientHeight / (nodes[0]?.offsetHeight || 40)) - 1);
    const by = { ArrowUp: -columnsNow, ArrowDown: columnsNow, PageUp: -page, PageDown: page, ...(look.view === 'grid' && { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1 }) }[event.key];
    pointer = 'keys';
    if (event.altKey && event.key === 'ArrowUp') go(parentOf(path), { focusName: lastOf(path), takeFocus: true });
    else if (by !== undefined) moveTo(at + by < 0 || at + by >= shown.length ? (Math.abs(by) === 1 || Math.abs(by) === page ? at + by : at) : at + by, event);
    else if (event.key === 'Home') moveTo(0, event);
    else if (event.key === 'End') moveTo(shown.length - 1, event);
    else if (event.key === 'Enter' && shown[at]) open(shown[at]);
    else if (event.key === ' ' && shown[at]) { anchor = active; toggle(active); }
    else if (event.key === 'Backspace' && path !== '/') go(parentOf(path), { focusName: lastOf(path), takeFocus: true });
    else if (command && event.key.toLowerCase() === 'a') select(shown.map((entry) => entry.name));
    else if (command && event.key.toLowerCase() === 'x') cutNow();
    else if (command && event.key.toLowerCase() === 'v') paste();
    else if (event.key === 'Delete') { if (!selected.size && active) select([active]); remove(); }
    else if (event.key === 'F2') rename(shown[at]);
    else if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      if (shown[at] && !selected.has(active)) select([active]);
      const box = (options.get(active) ?? list).getBoundingClientRect();
      openMenu(box.x + box.width / 2, box.y + Math.min(box.height / 2, 40));
    } else if (event.key === 'Escape') {
      if (!selected.size && !cut) return;
      cut = null;
      selecting = false;
      select([]);
      dress();
    } else if (event.key.length === 1 && !command) {
      typed = (Date.now() - typedAt < 700 ? typed : '') + event.key.toLowerCase();
      typedAt = Date.now();
      const from = typed.length === 1 ? at + 1 : Math.max(0, at);
      const found = [...shown.slice(from), ...shown.slice(0, from)].find((entry) => entry.name.toLowerCase().startsWith(typed));
      if (found) moveTo(shown.indexOf(found), { ...event, type: 'typed', ctrlKey: false, shiftKey: false });
    } else return;
    event.preventDefault();
  });
  on(element, 'keydown', (event) => { if (event.key === 'Escape' && element.dataset.drawer) { event.preventDefault(); drawer(false); } });

  // ── The address, and reading again ──
  function link() {
    if (!key) return;
    const params = new URLSearchParams(location.hash.slice(1));
    if (path === '/') params.delete(key);
    else params.set(key, path);
    const hash = params.toString().replaceAll('%2F', '/');
    history.pushState(history.state, '', `${location.pathname}${location.search}${hash ? `#${hash}` : ''}`);
  }
  const linked = () => (key ? new URLSearchParams(location.hash.slice(1)).get(key) : null);
  for (const type of ['popstate', 'hashchange']) on(window, type, () => {
    const to = tidy(linked() ?? element.dataset.path);
    if (path !== null && to !== path && element.isConnected) go(to, { push: false });
  });

  function refresh() {
    if (signal.aborted || path === null || dialog.open || holding || element.dataset.pulling !== undefined) return;
    tree.stale();
    go(path, { quiet: true });
  }
  const every = Number(element.dataset.refresh);
  const poll = () => {
    clearTimeout(pollTimer);
    if (every > 0 && !document.hidden) pollTimer = setTimeout(() => { if (element.checkVisibility()) refresh(); poll(); }, every * 1000);
  };
  on(document, 'visibilitychange', () => {
    if (!document.hidden && every > 0) refresh();
    poll();
  });
  poll();
  const unlive = element.dataset.live ? live.on(element.dataset.live, () => refresh()) : () => {};
  on(element, 'wui:refresh', () => refresh());
  const sizes = new ResizeObserver(() => {
    if (element.dataset.drawer && !drawerButton.checkVisibility()) drawer(false);
    if (path !== null) describe();
  });
  sizes.observe(element);

  dress();
  go(linked() ?? element.dataset.path ?? '/', { push: false });

  return () => {
    stop.abort();
    unrove();
    asking?.abort();
    paneAbort?.abort();
    viewAbort?.abort();
    holding?.();
    clearTimeout(loadingTimer);
    clearTimeout(pollTimer);
    jobs.forEach(stopJob);
    unlive();
    sizes.disconnect();
    for (const part of parts) part.remove();
    for (const name of ['view', 'drawer', 'dropping', 'pulling']) delete element.dataset[name];
    if (authorView !== undefined) element.dataset.view = authorView;
    element.removeAttribute('data-preview-off');
    element.removeAttribute('data-selecting');
    element.style.removeProperty('--wui-thumb-size');
    undo();
  };
}
