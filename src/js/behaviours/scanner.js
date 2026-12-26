/**
 * data-wui="scanner" on a text field: read a QR code or bar code into it with the camera or from a picture.
 *
 *   <input class="wui-input" data-wui="scanner" name="code" aria-label="Product code">
 *
 * The field is always there to type in. Where the browser can read codes itself (BarcodeDetector) the script adds a camera
 * button and a picture button; where it cannot, it says so. data-formats="ean_13 code_128 qr_code" narrows what is looked
 * for, data-continuous keeps the camera on after a find, data-picture="/address" (this site only) sends a chosen picture
 * to the server where the browser cannot read it; the server answers { "value": "…" }.
 * The camera needs https and the header Permissions-Policy: camera=(self); it is released when closed, found, hidden or
 * removed. What was read is only text in the field: the server must check it like anything typed.
 * Events: "input" and "change" as for typing, then "wui:scan" { value, format }.
 */
import { change, h, id } from '../shared/dom.js';
import { t } from '../shared/text.js';
import { nameOf, wrap } from '../shared/wrap.js';

let current = null; // one camera at a time: closes the one that is open

/** The browser's own reader for the wanted kinds of code, or null. */
async function reader(wanted) {
  try {
    const known = await globalThis.BarcodeDetector.getSupportedFormats();
    const formats = wanted.length ? wanted.filter((one) => known.includes(one)) : known;
    return formats.length ? new globalThis.BarcodeDetector({ formats }) : null;
  } catch {
    return null;
  }
}

/** Why there can be no camera on this page at all, as a word key; null when it is worth asking. */
function noCamera() {
  if (!globalThis.isSecureContext) return 'scanInsecure';
  if (!navigator.mediaDevices?.getUserMedia) return 'scanNoCamera';
  if (document.featurePolicy && !document.featurePolicy.allowsFeature('camera')) return 'scanBlocked';
  return null;
}
const REASONS = { NotAllowedError: 'scanDenied', SecurityError: 'scanDenied', NotFoundError: 'scanNoCamera', OverconstrainedError: 'scanNoCamera', NotReadableError: 'scanBusy', AbortError: 'scanBusy' };

export function start(element) {
  const made = wrap(element, 'input, textarea', 'wui-scan');
  if (!made) return;
  const { box, control } = made;
  const stop = new AbortController();
  const { signal } = stop;
  const { dataset } = control;
  const continuous = dataset.continuous !== undefined;
  const address = dataset.picture && new URL(dataset.picture, document.baseURI);
  const server = address && address.origin === location.origin ? address.href : null;
  const added = [];
  let detector = null;
  let stream = null;
  let turn = 0; // whatever belongs to an older turn has been closed
  let timer = 0;
  let last = { value: null, at: 0 };

  const note = h('p', { class: 'wui-scan-note', id: id('scan'), role: 'status' });
  const video = h('video', { muted: true, playsinline: true, autoplay: true, 'aria-label': t('scanPreview') });
  video.muted = true;
  const stopButton = h('button', { type: 'button', class: 'wui-button wui-line wui-neutral wui-icon-close' }, t('scanStop'));
  const panel = h('div', { class: 'wui-scan-panel', hidden: true },
    h('div', { class: 'wui-scan-view' }, video, h('span', { class: 'wui-scan-frame', 'aria-hidden': 'true' })), stopButton);
  const tools = h('span', { class: 'wui-scan-tools' });
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
  const button = (icon, key, extra = {}) => h('button', { type: 'button', class: `wui-button wui-line wui-square wui-icon-${icon}`, 'aria-label': `${t(key)}${nameOf(control) ? `: ${nameOf(control)}` : ''}`, title: t(key), ...extra });
  const cameraButton = button('camera', 'scan', { 'aria-expanded': 'false' });
  const pictureButton = button('image', 'scanPicture');
  const say = (text, tone = '') => {
    note.textContent = text;
    note.dataset.tone = tone;
  };
  const locked = () => control.matches(':disabled') || control.readOnly;
  const shown = () => box.checkVisibility({ visibilityProperty: true });

  function release(one) {
    one?.getTracks().forEach((track) => track.stop());
  }
  function close({ focus = false } = {}) {
    turn++;
    clearTimeout(timer);
    release(stream);
    stream = null;
    video.srcObject = null;
    panel.hidden = true;
    cameraButton.setAttribute('aria-expanded', 'false');
    if (current === close) current = null;
    if (focus) cameraButton.focus();
  }

  function take(value, format) {
    value = String(value);
    change(control, value);
    say(`${t('scanFound')} ${value.length > 80 ? `${value.slice(0, 80)}…` : value}`, 'success');
    control.dispatchEvent(new CustomEvent('wui:scan', { bubbles: true, detail: { value, format } }));
  }

  async function look(mine) {
    if (mine !== turn) return;
    if (!shown() || !control.isConnected) return close();
    try {
      const [found] = video.readyState >= 2 ? await detector.detect(video) : [];
      if (mine !== turn) return;
      // The same code stays in front of the camera: once is enough.
      if (found?.rawValue && (found.rawValue !== last.value || Date.now() - last.at > 3000)) {
        last = { value: found.rawValue, at: Date.now() };
        if (!continuous) {
          const held = box.contains(document.activeElement);
          close();
          if (held) control.focus();
          return take(found.rawValue, found.format);
        }
        take(found.rawValue, found.format);
      } else if (found?.rawValue === last.value) last.at = Date.now();
    } catch {
      // a frame that could not be read; the next one comes
    }
    if (mine === turn) timer = setTimeout(look, 150, mine);
  }

  async function open() {
    if (locked()) return;
    current?.();
    close();
    const mine = turn;
    current = close;
    last = { value: null, at: 0 };
    panel.hidden = false;
    cameraButton.setAttribute('aria-expanded', 'true');
    say(t('scanOpening'));
    let got;
    try {
      got = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } });
    } catch (error) {
      if (mine !== turn) return;
      close({ focus: true });
      say(t(REASONS[error.name] || 'scanNoCamera'), 'danger');
      return;
    }
    // Closed, hidden or removed while the browser was asking: the camera goes straight back.
    if (mine !== turn || !control.isConnected || !shown() || document.hidden) {
      release(got);
      if (mine === turn) close();
      return;
    }
    stream = got;
    got.getTracks().forEach((track) => track.addEventListener('ended', () => mine === turn && (close(), say(t('scanBusy'), 'danger')), { signal }));
    video.srcObject = got;
    video.play()?.catch(() => {});
    say(t('scanLooking'));
    if (box.contains(document.activeElement)) stopButton.focus();
    look(mine);
  }

  async function fromPicture() {
    const [chosen] = file.files;
    file.value = '';
    if (!chosen) return;
    close();
    box.setAttribute('aria-busy', 'true');
    say(t('scanReading'));
    try {
      let found;
      if (detector) {
        const bitmap = await createImageBitmap(chosen);
        [found] = await detector.detect(bitmap).finally(() => bitmap.close());
      } else {
        const form = new FormData();
        form.append('picture', chosen);
        const http = globalThis.WebLogic?.http;
        let data;
        if (http) ({ data } = await http.request(server, { method: 'POST', form, timeout: 60000, signal, headers: { Accept: 'application/json' } }));
        else {
          const reply = await fetch(server, { method: 'POST', body: form, signal, headers: { Accept: 'application/json' } });
          if (!reply.ok) throw new Error(String(reply.status));
          data = await reply.json();
        }
        if (typeof data?.value === 'string') found = { rawValue: data.value, format: String(data.format || '') };
      }
      if (signal.aborted) return;
      if (found?.rawValue) take(found.rawValue, found.format);
      else say(t('scanNothing'), 'danger');
    } catch (error) {
      if (!signal.aborted) say(error?.problem?.detail || t('scanNothing'), 'danger');
    } finally {
      box.removeAttribute('aria-busy');
    }
  }

  cameraButton.addEventListener('click', () => (current === close ? close() : open()), { signal });
  stopButton.addEventListener('click', () => {
    close({ focus: true });
    say('');
  }, { signal });
  pictureButton.addEventListener('click', () => !locked() && file.click(), { signal });
  file.addEventListener('change', (event) => {
    event.stopPropagation(); // not a change of the form's
    fromPicture();
  }, { signal });
  box.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || current !== close) return;
    event.preventDefault(); // a dialog around it stays open
    event.stopPropagation();
    close({ focus: true });
    say('');
  }, { signal });
  document.addEventListener('visibilitychange', () => document.hidden && current === close && (close(), say('')), { signal });
  addEventListener('pagehide', () => close(), { signal });
  control.form?.addEventListener('submit', () => close(), { signal });
  control.form?.addEventListener('reset', () => {
    close();
    say('');
  }, { signal });

  const before = control.getAttribute('aria-describedby');
  (async () => {
    detector = globalThis.BarcodeDetector ? await reader((dataset.formats || '').split(/[\s,]+/).filter(Boolean)) : null;
    if (signal.aborted) return;
    const blocked = detector && noCamera();
    if (detector && !blocked) added.push(cameraButton);
    if (detector || server) added.push(pictureButton);
    if (added.length) control.after(tools);
    tools.append(...added);
    box.append(file, note, panel);
    control.setAttribute('aria-describedby', [before, note.id].filter(Boolean).join(' '));
    if (!detector) say(t(server ? 'scanServerReads' : 'scanNoReader'), 'info');
    else if (blocked) say(t(blocked), 'info');
    box.dataset.wuiScan = detector ? 'reads' : 'types';
  })();

  return () => {
    stop.abort();
    close();
    for (const part of [tools, file, note, panel]) part.remove();
    if (before) control.setAttribute('aria-describedby', before);
    else control.removeAttribute('aria-describedby');
    delete box.dataset.wuiScan;
    box.removeAttribute('aria-busy');
    made.unwrap();
  };
}
