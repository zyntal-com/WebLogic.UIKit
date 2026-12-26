/**
 * data-wui="files" on a file field: a place to drop files, a list of what was chosen with previews, and each can be taken
 * out again. A field that WebLogic marks for uploads in parts ([WebFile(InParts = true)]) starts sending at once: several
 * parts at a time, with progress, pausing, and going on by itself after a lost connection. The checks here only save time;
 * the server makes them all again.
 */
import { h } from '../shared/dom.js';
import { language, t } from '../shared/text.js';
import { wrap } from '../shared/wrap.js';

const LANES = 3;
const SLOWEST = 8; // bytes per millisecond a part may take, so 64 kbit/s; the first 30 seconds are extra
const size = (bytes) => {
  const [value, unit] = bytes < 1e6 ? [bytes / 1e3, 'kilobyte'] : bytes < 1e9 ? [bytes / 1e6, 'megabyte'] : [bytes / 1e9, 'gigabyte'];
  return new Intl.NumberFormat(language(), { style: 'unit', unit, maximumFractionDigits: 1 }).format(value);
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** What the first bytes say, for the kinds that are easy to tell. */
const SIGNS = [[[0x89, 0x50, 0x4e, 0x47], 'png'], [[0xff, 0xd8, 0xff], 'jpg jpeg'], [[0x47, 0x49, 0x46, 0x38], 'gif'], [[0x25, 0x50, 0x44, 0x46, 0x2d], 'pdf'], [[0x50, 0x4b, 3, 4], 'zip docx xlsx pptx odt'], [[0x4d, 0x5a], 'exe'], [[0x7f, 0x45, 0x4c, 0x46], 'elf']];
const KNOWN = new Set(SIGNS.flatMap(([, names]) => names.split(' ')));

/** Refused here, with a reason, or null. */
async function problemWith(file, input, picture) {
  const ending = file.name.split('.').pop().toLowerCase();
  const accept = input.accept.toLowerCase().split(',').map((one) => one.trim()).filter(Boolean);
  if (accept.length && !accept.some((one) => (one.startsWith('.') ? file.name.toLowerCase().endsWith(one) : one.endsWith('/*') ? file.type.startsWith(one.slice(0, -1)) : file.type === one))) return t('fileType');
  const most = Number(input.dataset.wlMaxBytes);
  if (most && file.size > most) return `${t('fileSize')} ${size(most)}`;
  if (file.size === 0) return t('fileEmpty');
  const first = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const real = SIGNS.find(([sign]) => sign.every((byte, i) => first[i] === byte))?.[1].split(' ');
  if (real ? !real.includes(ending) : KNOWN.has(ending)) return t('fileContent');
  const [width, height] = [Number(input.dataset.wlMaxWidth) || Infinity, Number(input.dataset.wlMaxHeight) || Infinity];
  if (picture && (picture.width > width || picture.height > height)) return `${t('pictureSize')} ${width} × ${height}`;
  return null;
}

/** A small picture, drawn here: nothing of the file is put on the page itself. */
async function preview(file) {
  if (!/^image\/(png|jpeg|gif|webp|bmp)$/.test(file.type) || file.size > 40e6) return null;
  try {
    const picture = await createImageBitmap(file);
    const canvas = h('canvas', { width: 80, height: 80, 'aria-hidden': 'true' });
    const side = Math.min(picture.width, picture.height);
    canvas.getContext('2d').drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, 80, 80);
    const found = { canvas, width: picture.width, height: picture.height };
    picture.close();
    return found;
  } catch {
    return null; // not a picture the browser can read; the checks will tell
  }
}

export function start(element) {
  const made = wrap(element, 'input[type="file"]', 'wui-files-field');
  if (!made) return;
  const { box, control: input } = made;
  const list = h('ul', { class: 'wui-files', 'aria-label': input.labels?.[0]?.textContent.trim() });
  const status = h('p', { class: 'wui-sr', role: 'status' });
  input.after(list, status);
  const parts = Boolean(input.dataset.wlUpload) && Boolean(globalThis.WebLogic || globalThis.WebLogicPending);
  const uploads = new Set();
  let sendWhenReady = null;

  // ── Without parts: the field keeps the files, the list only shows them ──
  function showChosen() {
    list.replaceChildren(...[...input.files].map((file) => {
      const row = h('li', { class: 'wui-icon-file' }, h('span', {}, file.name), h('small', { class: 'wui-muted' }, size(file.size)),
        h('button', { type: 'button', class: 'wui-close', 'aria-label': `${t('remove')}: ${file.name}`, on: { click: () => takeOut(file) } }));
      preview(file).then((picture) => picture && row.isConnected && row.prepend(picture.canvas));
      return row;
    }));
  }
  function takeOut(gone) {
    const rest = new DataTransfer();
    [...input.files].filter((file) => file !== gone).forEach((file) => rest.items.add(file));
    input.files = rest.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.focus();
  }

  // ── In parts ──
  class Upload {
    constructor(file) {
      this.file = file;
      this.sent = new Map(); // part -> bytes
      this.state = 'checking';
      this.bar = h('progress', { class: 'wui-progress', max: '100', value: '0', 'aria-label': file.name });
      this.note = h('small', { class: 'wui-muted' }, size(file.size));
      this.lanes = LANES;
      this.pauseButton = h('button', { type: 'button', class: 'wui-tool wui-icon-pause', on: { click: () => (this.state === 'sending' ? this.pause() : this.go()) } });
      this.row = h('li', { class: 'wui-icon-file' }, h('span', {}, file.name), this.note, this.pauseButton,
        h('button', { type: 'button', class: 'wui-close', 'aria-label': `${t('remove')}: ${file.name}`, on: { click: () => this.cancel() } }), this.bar);
      this.draw();
    }

    draw() {
      const { state } = this;
      const bytes = [...this.sent.values()].reduce((sum, one) => sum + one, 0);
      this.bar.value = (bytes / this.file.size) * 100;
      this.bar.hidden = state === 'refused';
      this.row.dataset.state = state;
      this.row.classList.toggle('wui-danger', state === 'refused');
      this.row.classList.toggle('wui-success', state === 'done');
      this.row.classList.toggle('wui-warning', state === 'waiting' || state === 'paused');
      this.pauseButton.hidden = !['sending', 'paused', 'waiting'].includes(state);
      this.pauseButton.classList.toggle('wui-icon-play', state !== 'sending');
      this.pauseButton.classList.toggle('wui-icon-pause', state === 'sending');
      this.pauseButton.setAttribute('aria-label', `${t(state === 'sending' ? 'pause' : 'goOn')}: ${this.file.name}`);
      this.note.textContent = { sending: `${Math.floor(this.bar.value)}% · ${size(this.file.size)}`, paused: t('paused'), waiting: this.problem || t('offline'), done: `${size(this.file.size)} · ${t('ready')}` }[state] || this.problem || size(this.file.size);
    }

    set(state, problem) {
      this.state = state;
      this.problem = problem;
      this.draw();
      if (state === 'done' || state === 'refused') status.textContent = `${this.file.name}: ${problem || t('ready')}`;
      ready();
    }

    async begin() {
      const picture = await preview(this.file);
      if (picture) this.row.prepend(picture.canvas);
      const problem = await problemWith(this.file, input, picture);
      if (this.state !== 'checking') return;
      if (problem) return this.set('refused', problem);
      this.go();
    }

    pause() {
      this.stop?.abort();
      this.set('paused');
    }

    /** Asks for room. Not stopped half way: the server may have made it already, and its answer is needed to go on or to cancel. */
    room() {
      this.asking ??= globalThis.WebLogic.http.request(input.dataset.wlUpload, { method: 'POST', json: { name: this.file.name, size: this.file.size }, headers: { Accept: 'application/json' } })
        .then(({ data }) => { Object.assign(this, { ticket: data.ticket, partBytes: data.partBytes, count: data.parts }); })
        .finally(() => { this.asking = null; });
      return this.asking;
    }

    /** Sends what the server does not have yet. again: the server had forgotten the upload, so this is a new one. */
    async go({ again = false } = {}) {
      const { http } = globalThis.WebLogic;
      this.stop?.abort(); // the one before may still be waiting for the connection
      this.hidden?.remove();
      this.set('sending');
      const stop = (this.stop = new AbortController());
      const signal = stop.signal;
      const ask = (url, options = {}) => http.request(url, { signal, ...options, headers: { Accept: 'application/json', ...(this.ticket && { 'X-WebLogic-Upload': this.ticket }) } });
      try {
        if (!this.ticket) {
          await this.patiently(() => this.room(), signal);
        } else {
          // Going on: the server knows best what it has.
          const { data } = await this.patiently(() => ask('/_weblogic/forms/upload-parts'), signal);
          this.sent = new Map(data.received.map((i) => [i, this.lengthOf(i)]));
        }
        if (signal.aborted) return;
        const left = Array.from({ length: this.count }, (_, i) => i).filter((i) => !this.sent.has(i));
        const send = async (i, lane = 0) => {
          const form = new FormData();
          form.append('part', this.file.slice(i * this.partBytes, (i + 1) * this.partBytes), 'part');
          const timeout = 30000 + this.lengthOf(i) / SLOWEST;
          // Several parts share a slow line until none is through in time: then one after the other.
          const slow = () => { this.lanes = 1; return lane > 0; };
          if (await this.patiently(() => ask(`/_weblogic/forms/upload-parts/${i}`, { method: 'POST', form, timeout }), signal, slow) === null) return void left.unshift(i);
          this.sent.set(i, this.lengthOf(i));
          this.draw();
        };
        // The first part alone: if the content is wrong, nothing more is sent.
        if (left[0] === 0) await send(left.shift());
        while (left.length && !signal.aborted) {
          await Promise.all(Array.from({ length: this.lanes }, async (_, lane) => { while (left.length && lane < this.lanes && !signal.aborted) await send(left.shift(), lane); }));
        }
        if (signal.aborted) return;
        this.hidden = h('input', { type: 'hidden', name: `${input.dataset.name}__parts`, value: this.ticket });
        this.row.append(this.hidden);
        this.set('done');
      } catch (error) {
        if (signal.aborted) return;
        stop.abort();
        if (error?.status === 410) {
          this.ticket = null;
          this.sent.clear();
          if (!again) return this.go({ again: true });
        }
        this.set('refused', error?.problem?.detail || error?.problem?.title || t('notSent'));
      }
    }

    lengthOf(i) {
      return Math.min(this.partBytes, this.file.size - i * this.partBytes);
    }

    /**
     * Tries again for as long as the connection or the server is the problem: what has arrived stays there, and the visitor
     * can take the file out. Only a refusal is final. Null when a try took too long and leave() says to leave it.
     */
    async patiently(run, signal, leave = () => false) {
      for (let attempt = 1; ; attempt++) {
        try {
          return await run();
        } catch (error) {
          const passing = !error?.status || error.status === 408 || error.status === 429 || error.status >= 500;
          if (signal.aborted || !passing) throw error;
          if (error.name === 'TimeoutError' && leave()) return null;
          this.state = 'waiting';
          this.problem = error.status === 429 || error.status === 503 ? error.problem?.detail || error.problem?.title : null; // it says itself what is wrong
          this.draw();
          if (navigator.onLine) await wait(Math.min(15000, 600 * 2 ** Math.min(attempt, 5)) * (0.7 + Math.random() * 0.6));
          else await Promise.race([new Promise((resolve) => addEventListener('online', resolve, { once: true, signal })), new Promise((resolve) => signal.addEventListener('abort', resolve, { once: true }))]);
          if (signal.aborted) throw error;
          this.state = 'sending';
          this.problem = null;
          this.draw();
        }
      }
    }

    cancel({ quiet = false } = {}) {
      this.stop?.abort();
      this.state = 'gone'; // it may still be looked at, and must not start then
      const forget = () => this.ticket && globalThis.WebLogic.http.request('/_weblogic/forms/upload-parts/cancel', { method: 'POST', headers: { 'X-WebLogic-Upload': this.ticket } }).catch(() => {});
      if (this.asking) this.asking.then(forget, () => {});
      else forget();
      uploads.delete(this);
      this.row.remove();
      if (quiet) return;
      ready();
      input.focus();
    }
  }

  function add(files) {
    const most = Number(input.dataset.wlMaxFiles) || Infinity;
    const total = Number(input.dataset.wlMaxTotal) || Infinity;
    if (most === 1) [...uploads].forEach((one) => one.cancel({ quiet: true }));
    for (const file of files) {
      const upload = new Upload(file);
      const good = [...uploads].filter((one) => one.state !== 'refused');
      uploads.add(upload);
      list.append(upload.row);
      if (good.length >= most) upload.set('refused', `${t('fileCount')} ${most}`);
      else if (good.reduce((sum, one) => sum + one.file.size, file.size) > total) upload.set('refused', `${t('fileTotal')} ${size(total)}`);
      else upload.begin();
    }
    input.value = ''; // they go in parts, not once more with the form
  }

  /** The form was sent while files were on their way: it goes when they have arrived. */
  function ready() {
    if (!sendWhenReady || [...uploads].some((one) => ['checking', 'sending', 'waiting'].includes(one.state))) return;
    const send = sendWhenReady;
    sendWhenReady = null;
    if ([...uploads].every((one) => one.state === 'done')) send();
  }

  const stop = new AbortController();
  const on = (target, type, handler, capture = false) => target.addEventListener(type, handler, { signal: stop.signal, capture });
  on(input, 'change', () => {
    if (!parts) showChosen();
    else if (input.files.length) add([...input.files]);
  });
  on(input, 'dragenter', () => input.classList.add('wui-dropping'));
  for (const type of ['dragleave', 'drop']) on(input, type, () => input.classList.remove('wui-dropping'));
  if (parts) {
    input.dataset.name = input.name;
    const { form } = input;
    if (form) {
      // Which button it was: its name, value and address belong to what is sent later.
      let button = null;
      on(form, 'submit', (event) => { button = event.submitter; }, true);
      on(form, 'wl:form-submit', (event) => {
        const pressed = button;
        button = null;
        if (![...uploads].some((one) => ['checking', 'sending', 'waiting', 'paused'].includes(one.state))) return;
        event.preventDefault();
        [...uploads].filter((one) => one.state === 'paused').forEach((one) => one.go());
        sendWhenReady = () => form.requestSubmit(pressed?.isConnected && pressed.form === form ? pressed : null);
        status.textContent = t('formWaits');
      });
      on(form, 'wl:form-success', () => {
        uploads.forEach((one) => one.row.remove());
        uploads.clear();
      });
    }
    on(window, 'beforeunload', (event) => [...uploads].some((one) => ['sending', 'waiting'].includes(one.state)) && event.preventDefault());
  } else showChosen();
  if (input.form) on(input.form, 'reset', () => setTimeout(() => (parts ? [...uploads].forEach((one) => one.cancel({ quiet: true })) : showChosen())));
  return () => {
    stop.abort();
    uploads.forEach((one) => one.stop?.abort());
    list.remove();
    status.remove();
    made.unwrap();
  };
}
