/**
 * data-wui="recorder" on a file field: record from the microphone, listen back, and keep or send the recording.
 *
 *   <input type="file" data-wui="recorder" name="memo" accept="audio/*" capture>
 *
 * Without the script it is an ordinary file field (a phone offers its own recorder). With it: a level meter and a waveform while
 * recording, pause, stop, listen back, record again. The recording is put in the field, so it goes with its form; with
 * data-save="/address" a "Send" button posts it as multipart under the field's name instead. A file can always be chosen instead.
 *
 * data-max is the longest recording in seconds (600), data-name the file's name without ending ("recording"),
 * data-wl-max-bytes (set by WebLogic) stops it in time. The site must allow the microphone:
 * Permissions-Policy: microphone=(self). Events: "wui:recording" { file, seconds } when one is ready (file null when removed),
 * and "wui:sent" { file } after data-save.
 */
import { h, id } from '../shared/dom.js';
import { barsPath, clock, decodeSound, peaksOf, wave } from '../shared/media.js';
import { notify } from '../shared/notify.js';
import { t } from '../shared/text.js';
import { classes, svg } from '../shared/wrap.js';

const BARS = 80;
const TYPES = [['audio/webm;codecs=opus', 'webm'], ['audio/ogg;codecs=opus', 'ogg'], ['audio/mp4', 'm4a'], ['audio/webm', 'webm']];

/** Why this page cannot record, as a key of words, or ''. */
function missing() {
  if (!globalThis.isSecureContext) return 'recInsecure';
  if (!navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder) return 'recNoSupport';
  const policy = document.permissionsPolicy || document.featurePolicy; // Chrome and Edge can say it before asking
  if (policy && !policy.allowsFeature('microphone')) return 'recPolicy';
  return '';
}

export function start(input) {
  if (input.type !== 'file') return;
  const { save } = input.dataset;
  const most = Math.max(1, Number(input.dataset.max) || 600);
  const mostBytes = Number(input.dataset.wlMaxBytes) || 0;
  const base = (input.dataset.name || 'recording').replace(/[^\p{L}\p{N}_ -]/gu, '') || 'recording';
  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  const label = input.getAttribute('aria-label') || input.labels?.[0]?.textContent.trim() || t('recorder');

  let state = 'idle'; // idle, asking, recording, paused, ready
  let gone = false;
  let stream = null;
  let recorder = null;
  let listening = null; // the audio context of the meter
  let timer = 0;
  let spent = 0; // ms recorded before the last pause
  let since = 0;
  let heard = false;
  let history = [];
  let taken = null; // the File
  let sound = null; // its samples, for listening back
  let playing = null; // { context, source, from }
  let position = 0;
  let turn = 0; // which recording is being worked on

  input.id ||= id('recorder');
  const button = (icon, text, run, more = 'wui-line wui-neutral') => h('button', { type: 'button', class: `wui-button ${more} wui-icon-${icon}`, on: { click: run } }, h('span', {}, text));
  const words = (element, text) => { element.firstChild.textContent = text; };
  const icon = (element, to) => { element.className = element.className.replace(/wui-icon-\S+/, `wui-icon-${to}`); };

  const time = h('output', { class: 'wui-recorder-time wui-number', dir: 'ltr', role: 'timer', 'aria-label': t('recTime') }, '0:00');
  const sign = h('span', { class: 'wui-recorder-state' });
  const said = h('p', { class: 'wui-sr', role: 'status' });
  const note = h('p', { class: 'wui-recorder-note', role: 'status', hidden: true });
  // While recording: the latest moments run past. Afterwards: the whole recording, and a slider over it.
  const rest = barsPath(Array(BARS).fill(0));
  const running = svg('path', { d: rest });
  const live = svg('svg', { viewBox: `0 0 ${BARS} 100`, preserveAspectRatio: 'none', 'aria-hidden': 'true', class: 'wui-wave wui-recorder-live' }, running);
  const whole = wave(BARS);
  const seek = h('input', { type: 'range', class: 'wui-media-seek', min: '0', max: '1000', step: '1', value: '0', 'aria-label': t('seek') });
  const review = h('div', { class: 'wui-media-line wui-media-waved', hidden: true }, whole.picture, seek);
  const level = h('div', { class: 'wui-recorder-level', 'aria-hidden': 'true' }, h('i', {}));
  const screen = h('div', { class: 'wui-recorder-screen' }, live, review);

  const record = button('mic', t('recStart'), () => begin(), 'wui-danger wui-recorder-record');
  const pause = button('pause', t('pause'), () => hold());
  const finish = button('stop', t('recStop'), () => end(), 'wui-danger');
  const listen = button('play', t('recListen'), () => (playing ? quiet() : listenBack()), '');
  const again = button('mic', t('recAgain'), () => { drop(); begin(); });
  const away = button('trash', t('remove'), () => { drop(); said.textContent = t('recRemoved'); record.focus(); }, 'wui-plain wui-neutral');
  const send = save ? button('upload', t('sendIt'), () => post(), 'wui-success') : null;
  const choose = button('folder', t('recChoose'), () => input.click(), 'wui-plain wui-neutral');
  const reload = button('refresh', t('recReload'), () => location.reload(), 'wui-line wui-neutral');
  const tools = h('div', { class: 'wui-recorder-tools' }, record, pause, finish, listen, send, again, away, reload, choose);

  const box = h('div', { class: 'wui-recorder', role: 'group', 'aria-label': label });
  input.before(box);
  box.append(h('div', { class: 'wui-recorder-head' }, sign, time), screen, level, note, tools, said, input);
  const undo = classes(input, 'wui-recorder-field');
  input.tabIndex = -1;

  function say(key, tone = '') {
    note.textContent = key ? t(key) : '';
    note.hidden = !key;
    note.className = `wui-recorder-note${tone ? ` wui-${tone}` : ''}`;
  }
  function draw() {
    const can = missing();
    const busy = state === 'recording' || state === 'paused';
    box.dataset.state = state;
    record.hidden = state !== 'idle' && state !== 'asking';
    record.disabled = state === 'asking' || Boolean(can) || input.disabled;
    record.setAttribute('aria-busy', String(state === 'asking'));
    pause.hidden = finish.hidden = !busy;
    words(pause, t(state === 'paused' ? 'goOn' : 'pause'));
    icon(pause, state === 'paused' ? 'record' : 'pause');
    listen.hidden = state !== 'ready' || !sound;
    again.hidden = state !== 'ready' || Boolean(can);
    away.hidden = state !== 'ready';
    if (send) send.hidden = state !== 'ready' || !taken;
    choose.hidden = busy || state === 'asking' || state === 'ready';
    reload.hidden = true;
    review.hidden = state !== 'ready' || !sound;
    live.style.display = review.hidden ? '' : 'none';
    level.hidden = !busy;
    sign.textContent = { asking: t('recAsking'), recording: t('recOn'), paused: t('paused'), ready: t('ready'), idle: '' }[state];
    listenDraw();
  }

  /** Everything that holds the microphone or makes sound is let go of. */
  function release() {
    clearInterval(timer);
    timer = 0;
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    listening?.close().catch(() => {});
    listening = null;
  }
  const length = () => (spent + (state === 'recording' ? performance.now() - since : 0)) / 1000;

  async function begin() {
    if (state !== 'idle' || missing()) return;
    const mine = ++turn;
    state = 'asking';
    say('');
    draw();
    let given;
    try {
      given = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      if (gone || mine !== turn) return;
      state = 'idle';
      draw();
      const key = { NotAllowedError: 'recDenied', SecurityError: 'recDenied', NotFoundError: 'recNoMic', OverconstrainedError: 'recNoMic', NotReadableError: 'recBusy' }[error?.name] || 'recFailed';
      say(key, 'warning');
      // A page reached without loading it keeps the first page's permissions: loading it again may be all it takes.
      const [entry] = performance.getEntriesByType('navigation');
      reload.hidden = !(key === 'recDenied' && entry && entry.name.split('#')[0] !== location.href.split('#')[0]);
      return;
    }
    // Allowed after the field left the page, or somebody went another way meanwhile.
    if (gone || mine !== turn) return void given.getTracks().forEach((track) => track.stop());
    stream = given;
    const type = TYPES.find(([mime]) => MediaRecorder.isTypeSupported(mime));
    try {
      recorder = new MediaRecorder(stream, type ? { mimeType: type[0] } : {});
      const chunks = [];
      let bytes = 0;
      recorder.addEventListener('dataavailable', ({ data }) => {
        if (!data.size) return;
        chunks.push(data);
        bytes += data.size;
        if (mostBytes && bytes > mostBytes * 0.95 && state !== 'ready') end();
      });
      const own = recorder;
      recorder.addEventListener('stop', () => {
        if (gone || mine !== turn) return;
        const mime = (own.mimeType || type?.[0] || 'audio/webm').split(';')[0];
        const ending = mime.includes('ogg') ? 'ogg' : mime.includes('mp4') ? 'm4a' : 'webm';
        keep(new File(chunks, `${base}.${ending}`, { type: mime }), mine, spent / 1000);
      });
      recorder.addEventListener('error', () => { say('recFailed', 'danger'); end(); });
      recorder.start(500);
    } catch {
      release();
      state = 'idle';
      draw();
      return say('recFailed', 'danger');
    }
    // The microphone can be unplugged, or taken back in the browser's address bar.
    stream.getAudioTracks()[0]?.addEventListener('ended', () => { if (mine === turn && (state === 'recording' || state === 'paused')) { say('recLost', 'warning'); end(); } });
    spent = 0;
    since = performance.now();
    heard = false;
    history = [];
    running.setAttribute('d', rest);
    state = 'recording';
    said.textContent = t('recStarted');
    draw();
    pause.focus({ preventScroll: true });
    meter();
  }

  function meter() {
    let samples = null;
    let analyser = null;
    try {
      listening = new (globalThis.AudioContext || globalThis.webkitAudioContext)();
      listening.resume().catch(() => {});
      analyser = listening.createAnalyser();
      analyser.fftSize = 1024;
      listening.createMediaStreamSource(stream).connect(analyser);
      samples = new Float32Array(analyser.fftSize);
    } catch { /* no meter: the recording goes on */ }
    timer = setInterval(() => {
      const seconds = length();
      time.textContent = clock(seconds);
      if (seconds >= most) {
        say('recMax', 'info');
        return end();
      }
      if (state !== 'recording' || !analyser) return;
      analyser.getFloatTimeDomainData(samples);
      let peak = 0;
      for (const value of samples) peak = Math.max(peak, Math.abs(value));
      // Loudness as the ear hears it, roughly: quiet speech still shows.
      const shown = Math.min(1, Math.sqrt(peak));
      level.style.setProperty('--wui-level', shown.toFixed(3));
      history = [...history, shown].slice(-BARS);
      running.setAttribute('d', barsPath([...Array(BARS - history.length).fill(0), ...history]));
      if (peak > 0.01) {
        heard = true;
        if (note.textContent === t('recSilent')) say('');
      } else if (!heard && seconds > 3) say('recSilent', 'warning');
    }, 90);
  }

  function hold() {
    if (state === 'recording') {
      recorder.pause();
      spent += performance.now() - since;
      state = 'paused';
      level.style.setProperty('--wui-level', '0');
      said.textContent = t('paused');
    } else if (state === 'paused') {
      recorder.resume();
      since = performance.now();
      state = 'recording';
      said.textContent = t('recStarted');
    }
    draw();
  }

  function end() {
    if (state !== 'recording' && state !== 'paused') return;
    if (state === 'recording') spent += performance.now() - since;
    state = 'ready';
    if (recorder.state !== 'inactive') recorder.stop(); // the file comes with its "stop" event
    release();
  }

  /** A recording, or a file somebody chose: into the field, onto the screen. */
  async function keep(file, mine, seconds = 0) {
    if (file.size === 0) {
      drop();
      return say('recEmpty', 'warning');
    }
    taken = file;
    try {
      const holder = new DataTransfer();
      holder.items.add(file);
      input.files = holder.files;
    } catch { /* very old browsers: it can still be sent with data-save */ }
    state = 'ready';
    sound = null;
    position = 0;
    draw();
    let found = null;
    try {
      found = await decodeSound(await file.arrayBuffer());
    } catch { /* this browser cannot read its own file back */ }
    if (gone || mine !== turn) return;
    sound = found;
    if (sound) whole.draw(peaksOf(sound, BARS));
    else say('recNoPlayback', 'warning');
    time.textContent = clock(sound?.duration ?? (seconds || NaN));
    said.textContent = `${t('recReady')} ${time.textContent}${save ? '' : `. ${t('recInForm')}`}`;
    draw();
    (sound ? listen : again).focus({ preventScroll: true });
    input.dispatchEvent(new CustomEvent('wui:recording', { bubbles: true, detail: { file, seconds: sound?.duration ?? seconds } }));
  }

  function drop() {
    turn++;
    quiet();
    const had = Boolean(taken);
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    release();
    taken = sound = null;
    position = 0;
    state = 'idle';
    input.value = '';
    time.textContent = '0:00';
    running.setAttribute('d', rest);
    say(missing(), 'warning');
    draw();
    if (had) input.dispatchEvent(new CustomEvent('wui:recording', { bubbles: true, detail: { file: null, seconds: 0 } }));
  }

  // ── Listening back, through Web Audio: a site's media-src need not allow blob: ──
  const played = () => (playing ? Math.min(sound.duration, position + playing.context.currentTime - playing.from) : position);
  function listenDraw() {
    words(listen, t(playing ? 'pause' : 'recListen'));
    icon(listen, playing ? 'pause' : 'play');
    if (!sound) return;
    const share = played() / sound.duration;
    seek.value = String(Math.round(share * 1000));
    seek.setAttribute('aria-valuetext', `${clock(played())} ${t('of')} ${clock(sound.duration)}`);
    review.style.setProperty('--wui-at', share.toFixed(4));
    time.textContent = clock(playing || position ? played() : sound.duration);
  }
  function listenBack() {
    if (!sound) return;
    const context = new (globalThis.AudioContext || globalThis.webkitAudioContext)();
    const source = context.createBufferSource();
    source.buffer = sound;
    source.connect(context.destination);
    if (position >= sound.duration - 0.05) position = 0;
    playing = { context, source, from: context.currentTime, timer: setInterval(listenDraw, 90) };
    source.addEventListener('ended', () => {
      if (playing?.source !== source) return;
      quiet();
      position = 0;
      listenDraw();
    });
    source.start(0, position);
    listenDraw();
  }
  /** Stops playing back, remembering where. */
  function quiet() {
    if (!playing) return;
    position = played();
    const { context, source, timer: ticking } = playing;
    playing = null;
    clearInterval(ticking);
    source.stop();
    context.close().catch(() => {});
    if (sound) listenDraw();
  }

  async function post() {
    if (!taken || !save) return;
    const file = taken;
    const body = new FormData();
    body.set(input.name || 'recording', file);
    send.setAttribute('aria-busy', 'true');
    send.disabled = true;
    try {
      const http = globalThis.WebLogic?.http;
      if (http) await http.request(save, { method: 'POST', form: body, timeout: 120000 });
      else if (!(await fetch(save, { method: 'POST', body })).ok) throw new Error('');
      if (gone) return;
      input.value = ''; // it is on the server now: not once more with a form
      notify(t('recSent'), { tone: 'success' });
      input.dispatchEvent(new CustomEvent('wui:sent', { bubbles: true, detail: { file } }));
      if (taken === file) drop();
    } catch (error) {
      notify(error?.problem?.detail || error?.problem?.title || t('notSent'), { tone: 'danger' }); // it is still here
    } finally {
      send.removeAttribute('aria-busy');
      send.disabled = false;
    }
  }

  on(input, 'change', () => {
    const [file] = input.files;
    if (!file) return;
    quiet();
    release();
    say('');
    // Refused here only to save the trip; the server checks again.
    const wrong = file.type && !/^(audio|video)\//.test(file.type) ? 'fileType' : mostBytes && file.size > mostBytes ? 'fileSize' : '';
    if (wrong) {
      drop();
      say(wrong, 'warning');
      return;
    }
    keep(file, ++turn);
  });
  on(seek, 'input', () => {
    const was = Boolean(playing);
    quiet();
    position = (Number(seek.value) / 1000) * sound.duration;
    if (was) listenBack();
    else listenDraw();
  });
  if (input.form) on(input.form, 'reset', () => setTimeout(drop));
  if (input.form) on(input.form, 'wl:form-success', drop);
  // Nobody is left to hear it: the microphone is let go of when the page is put away.
  on(window, 'pagehide', () => { end(); quiet(); });

  say(missing(), 'warning');
  draw();
  return () => {
    gone = true;
    turn++;
    stop.abort();
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    release();
    quiet();
    undo();
    input.removeAttribute('tabindex');
    if (box.contains(input)) box.replaceWith(input);
    else box.remove();
  };
}
