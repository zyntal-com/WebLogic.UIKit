/**
 * data-wui="player" on a <video> or <audio>: our own controls around the browser's player. The element stays the player.
 *
 *   <video data-wui="player" src="/film.webm" controls preload="metadata">
 *     <track kind="subtitles" src="/film.en.vtt" srclang="en" label="English" default>
 *     <track kind="chapters" src="/film.chapters.vtt">
 *   </video>
 *   <audio data-wui="player" src="/talk.mp3" controls></audio>
 *
 * Without the script these are the browser's own players. With it: play, a timeline with chapter marks, volume, speed, chapters,
 * subtitles, picture in picture and full screen where the browser has them, and for audio a waveform drawn from the file.
 *
 * A playlist is a list of ordinary links, named by data-playlist="id"; a link may bring data-subtitles, data-lang, data-chapters
 * and data-poster:
 *
 *   <audio data-wui="player" data-playlist="songs" controls></audio>
 *   <ol id="songs"><li><a href="/one.mp3">One</a></li><li><a href="/two.mp3">Two</a></li></ol>
 *
 * data-wave="off" draws no waveform; data-wave-max is the largest file, in MB, that is read to draw one (20).
 * Keys while the player has the focus: space or k play, left/right 5 s, j/l 10 s, up/down volume, m mute, f full screen,
 * c subtitles, < > speed, 0-9 jump to a tenth, Home/End, n/p next and previous.
 * Events: the element's own (play, pause, ended…) and "wui:track" { index, src } when the playlist moves on.
 */
import { h, id } from '../shared/dom.js';
import { clock, decodeSound, peaksOf, wave, webAddress } from '../shared/media.js';
import { fromDisk } from '../shared/url.js';
import { language, t } from '../shared/text.js';
import { wrap } from '../shared/wrap.js';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const BARS = 140;

export function start(element) {
  const made = wrap(element, 'video, audio', 'wui-media');
  if (!made) return;
  const { box, control: media } = made;
  const video = media.localName === 'video';
  const stop = new AbortController();
  const on = (target, type, handler, options = {}) => target.addEventListener(type, handler, { signal: stop.signal, ...options });
  const native = media.getAttribute('controls');
  const given = { src: media.getAttribute('src'), poster: media.getAttribute('poster') };
  const ownTracks = [...media.querySelectorAll(':scope > track')];
  const added = [];
  const name = media.getAttribute('aria-label') || media.getAttribute('title') || '';
  const list = media.dataset.playlist ? document.getElementById(media.dataset.playlist) : null;
  const links = () => (list ? [...list.querySelectorAll('a[href]')].filter((link) => webAddress(link.href)) : []);
  let at = -1;
  let wanted = 'off'; // the subtitle track, as its number in media.textTracks
  let waveFor = '';
  let waveStop = null;
  let changed = false;

  const button = (icon, label, run, more = {}) => h('button', { type: 'button', class: `wui-tool wui-icon-${icon}`, 'aria-label': label, title: label, on: { click: run }, ...more });
  const icon = (element_, to) => { element_.className = element_.className.replace(/wui-icon-\S+/, `wui-icon-${to}`); };
  const named = (element_, label) => { element_.setAttribute('aria-label', label); element_.title = label; };

  // ── The parts ──
  const note = h('p', { class: 'wui-media-note', role: 'status', hidden: true });
  const cue = h('div', { class: 'wui-media-cue', dir: 'auto', hidden: true });
  const big = video ? h('button', { type: 'button', class: 'wui-media-big wui-icon-play', 'aria-label': t('play'), tabindex: '-1', on: { click: () => toggle() } }) : null;
  const picture = !video && media.dataset.wave !== 'off' ? wave(BARS) : null;
  const marks = h('div', { class: 'wui-media-marks', 'aria-hidden': 'true' });
  const seek = h('input', { type: 'range', class: 'wui-media-seek', min: '0', max: '1000', step: '1', value: '0', 'aria-label': t('seek'), disabled: true });
  const line = h('div', { class: `wui-media-line${picture ? ' wui-media-waved' : ''}` }, picture?.picture, marks, seek);
  const play = button('play', t('play'), () => toggle(), { 'aria-keyshortcuts': 'k Space' });
  play.classList.add('wui-media-play');
  const before = list ? button('previous', t('previousOne'), () => step(-1), { 'aria-keyshortcuts': 'p' }) : null;
  const after = list ? button('next', t('nextOne'), () => step(1), { 'aria-keyshortcuts': 'n' }) : null;
  const now = h('span', {}, '0:00');
  const length = h('span', {}, clock(NaN));
  const time = h('span', { class: 'wui-media-time wui-number', dir: 'ltr' }, now, ' / ', length);
  const title = h('span', { class: 'wui-media-title', dir: 'auto' });
  const mute = button('volume', t('mute'), () => { media.muted = !media.muted; if (!media.muted && media.volume === 0) media.volume = 0.5; }, { 'aria-keyshortcuts': 'm' });
  const loud = h('input', { type: 'range', class: 'wui-media-volume', min: '0', max: '1', step: '0.05', 'aria-label': t('volume') });
  // iOS lets only its own buttons set the volume: there the slider would do nothing, so there is none.
  const probe = media.volume;
  media.volume = probe === 0.5 ? 0.4 : 0.5;
  const canSetVolume = media.volume !== probe;
  media.volume = probe;
  loud.hidden = !canSetVolume;

  const choice = (className, label, onChange) => {
    const select = h('select', { dir: className === 'wui-media-rate' ? 'ltr' : null, 'aria-label': label, title: label, on: { change: () => onChange(select.value) } });
    return { select, box: h('label', { class: `wui-media-pick ${className}`, hidden: true }, select) };
  };
  const speed = choice('wui-media-rate', t('playSpeed'), (value) => { media.playbackRate = Number(value); });
  const number = (value) => `${value.toLocaleString(language())}×`;
  speed.select.append(...SPEEDS.map((value) => h('option', { value }, number(value))));
  speed.box.hidden = false;
  const chapters = choice('wui-icon-list', t('chapters'), (value) => { const found = chapterCues()[Number(value)]; if (found) media.currentTime = found.startTime; });
  const subtitles = choice('wui-icon-captions', t('subtitles'), (value) => { wanted = value; modes(); });
  const pip = video && document.pictureInPictureEnabled && !media.disablePictureInPicture
    ? button('pip', t('pip'), async () => {
      try {
        if (document.pictureInPictureElement === media) await document.exitPictureInPicture();
        else await media.requestPictureInPicture();
      } catch {
        say(t('notDone'));
      }
    }, { 'aria-pressed': 'false' })
    : null;
  // An iPhone has full screen for the video alone, with its own controls.
  const phoneFull = video && !document.fullscreenEnabled && typeof media.webkitEnterFullscreen === 'function';
  const full = video && (document.fullscreenEnabled || phoneFull) ? button('expand', t('full'), () => fullscreen(), { 'aria-keyshortcuts': 'f' }) : null;

  const row = h('div', { class: 'wui-media-row' }, before, play, after, time, title,
    h('span', { class: 'wui-media-sound' }, mute, loud),
    h('span', { class: 'wui-media-more' }, chapters.box, subtitles.box, speed.box, pip, full));
  const stage = video ? h('div', { class: 'wui-media-stage' }) : null;
  const bar = h('div', { class: 'wui-media-bar' }, line, row);
  media.before(...[stage].filter(Boolean));
  if (video) {
    stage.append(media, cue, big);
    stage.after(note, bar);
  } else media.after(cue, note, bar);
  media.removeAttribute('controls');
  media.setAttribute('playsinline', '');
  box.classList.toggle('wui-media-video', video);
  box.classList.toggle('wui-media-audio', !video);
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', name ? `${t(video ? 'videoPlayer' : 'audioPlayer')}: ${name}` : t(video ? 'videoPlayer' : 'audioPlayer'));
  box.tabIndex = 0;

  // ── What it shows ──
  function say(text) {
    note.textContent = text || '';
    note.hidden = !text;
  }
  const duration = () => (Number.isFinite(media.duration) && media.duration > 0 ? media.duration : 0);
  function drawTime() {
    const whole = duration();
    const share = whole ? media.currentTime / whole : 0;
    now.textContent = clock(media.currentTime);
    length.textContent = clock(whole || NaN);
    seek.disabled = !whole;
    seek.value = String(Math.round(share * 1000));
    seek.setAttribute('aria-valuetext', `${clock(media.currentTime)} ${t('of')} ${clock(whole || NaN)}`);
    line.style.setProperty('--wui-at', share.toFixed(4));
    const cues = chapterCues();
    if (cues.length) {
      let current = 0;
      cues.forEach((one, i) => { if (media.currentTime >= one.startTime - 0.05) current = i; });
      chapters.select.value = String(current);
    }
  }
  function drawState() {
    const stopped = media.paused || media.ended;
    icon(play, stopped ? 'play' : 'pause');
    named(play, t(stopped ? 'play' : 'pause'));
    box.classList.toggle('wui-media-on', !stopped);
    if (big) big.hidden = !stopped || Boolean(note.textContent);
  }
  function drawSound() {
    const quiet = media.muted || media.volume === 0;
    icon(mute, quiet ? 'mute' : 'volume');
    named(mute, t(quiet ? 'unmute' : 'mute'));
    loud.value = String(media.muted ? 0 : media.volume);
    loud.style.setProperty('--wui-at', loud.value);
    loud.setAttribute('aria-valuetext', `${Math.round(Number(loud.value) * 100)}%`);
  }
  function drawSpeed() {
    const rate = String(media.playbackRate);
    if (![...speed.select.options].some((option) => option.value === rate)) speed.select.append(h('option', { value: rate }, number(media.playbackRate)));
    speed.select.value = rate;
  }

  // ── Subtitles and chapters ──
  const tracks = () => [...media.textTracks];
  const captions = () => tracks().map((track, i) => ({ track, i })).filter(({ track }) => track.kind === 'subtitles' || track.kind === 'captions');
  function chapterCues() {
    const track = tracks().find((one) => one.kind === 'chapters');
    return track?.cues ? [...track.cues] : [];
  }
  /** The text of a cue, without its marks: getCueAsHTML makes nodes, no string is ever read as HTML. */
  const textOf = (one) => (typeof one.getCueAsHTML === 'function' ? one.getCueAsHTML().textContent : String(one.text ?? ''));
  function drawCue() {
    const track = wanted === 'off' ? null : media.textTracks[Number(wanted)];
    const inPicture = document.pictureInPictureElement === media;
    const text = track && !inPicture ? [...(track.activeCues || [])].map(textOf).join('\n') : '';
    cue.textContent = text;
    cue.hidden = !text;
  }
  /** Ours are drawn by us ("hidden" still gives the cues); in picture in picture only the browser can draw them. */
  function modes() {
    const inPicture = document.pictureInPictureElement === media;
    tracks().forEach((track, i) => {
      const to = track.kind === 'chapters' ? 'hidden' : track.kind === 'subtitles' || track.kind === 'captions' ? (String(i) === wanted ? (inPicture ? 'showing' : 'hidden') : 'disabled') : null;
      if (to && track.mode !== to) track.mode = to;
    });
    drawCue();
  }
  function drawMenus() {
    const found = captions();
    subtitles.select.replaceChildren(h('option', { value: 'off' }, t('subtitlesOff')), ...found.map(({ track, i }) => h('option', { value: i }, track.label || track.language || `${t('subtitles')} ${i + 1}`)));
    if (!found.some(({ i }) => String(i) === wanted)) wanted = 'off';
    subtitles.select.value = wanted;
    subtitles.box.hidden = !found.length;
    subtitles.box.classList.toggle('wui-media-chosen', wanted !== 'off');
    const cues = chapterCues();
    chapters.select.replaceChildren(...cues.map((one, i) => h('option', { value: i }, `${clock(one.startTime)}  ${textOf(one)}`)));
    chapters.box.hidden = !cues.length;
    const whole = duration();
    marks.replaceChildren(...(whole ? cues.filter((one) => one.startTime > 0 && one.startTime < whole).map((one) => {
      const mark = h('i', {});
      mark.style.setProperty('--wui-mark', (one.startTime / whole).toFixed(4));
      return mark;
    }) : []));
    drawTime();
  }
  /** Watches the track elements there are now, and picks the one marked "default". */
  function readTracks() {
    wanted = 'off';
    for (const element_ of media.querySelectorAll(':scope > track')) {
      on(element_, 'load', drawMenus);
      if (element_.track) {
        const index = tracks().indexOf(element_.track);
        if (element_.default && (element_.kind === 'subtitles' || element_.kind === 'captions') && wanted === 'off') wanted = String(index);
        element_.track.addEventListener('cuechange', drawCue, { signal: stop.signal });
      }
    }
    modes();
    drawMenus();
  }

  // ── Waveform ──
  async function drawWave() {
    const address = media.currentSrc || media.src;
    if (!picture || !address || waveFor === address) return;
    waveFor = address;
    waveStop?.abort();
    waveStop = new AbortController();
    const { signal } = waveStop;
    picture.draw([]);
    line.classList.add('wui-media-flat');
    const most = (Number(media.dataset.waveMax) || 20) * 1e6;
    try {
      const url = new URL(address, document.baseURI);
      if (url.origin !== location.origin && !fromDisk(url.href)) return;
      const reply = await fetch(url, { signal });
      if (!reply.ok || Number(reply.headers.get('content-length')) > most) return void reply.body?.cancel();
      const bytes = await reply.arrayBuffer();
      if (bytes.byteLength > most) return;
      const sound = await decodeSound(bytes);
      if (signal.aborted) return;
      picture.draw(peaksOf(sound, BARS));
      line.classList.remove('wui-media-flat');
    } catch {
      /* no picture of the sound: the timeline works all the same */
    }
  }
  const lazy = () => media.preload === 'none';

  // ── Doing ──
  function toggle() {
    say('');
    if (media.paused || media.ended) media.play().catch((error) => error?.name === 'NotSupportedError' && failed());
    else media.pause();
  }
  const jump = (to) => { if (duration()) media.currentTime = Math.min(duration(), Math.max(0, to)); };
  function fullscreen() {
    if (phoneFull) return void media.webkitEnterFullscreen();
    if (document.fullscreenElement === box) document.exitFullscreen();
    else box.requestFullscreen().catch(() => say(t('notDone')));
  }
  function mark(address) {
    links().forEach((link, i) => {
      if (link.href === address) {
        at = i;
        link.setAttribute('aria-current', 'true');
      } else link.removeAttribute('aria-current');
    });
    const current = links()[at];
    title.textContent = current ? current.textContent.trim() : name;
    if (before) before.disabled = at <= 0;
    if (after) after.disabled = at < 0 || at >= links().length - 1;
  }
  /** Another entry of the playlist takes the element over, with its own subtitles and chapters. */
  function load(link, { run = true } = {}) {
    const address = webAddress(link.href);
    if (!address) return;
    changed = true;
    say('');
    for (const one of [...added.splice(0), ...ownTracks]) {
      one.track.mode = 'disabled';
      one.remove();
    }
    const { subtitles: words, chapters: parts, lang, poster } = link.dataset;
    const track = (kind, src, more = {}) => {
      if (!src || !webAddress(src)) return;
      const element_ = h('track', { kind, src: webAddress(src), ...more });
      added.push(element_);
      media.append(element_);
    };
    track('subtitles', words, { srclang: lang || language(), label: (lang || language()).toUpperCase(), default: true });
    track('chapters', parts);
    if (video) {
      if (poster && webAddress(poster)) media.poster = webAddress(poster);
      else media.removeAttribute('poster');
    }
    media.src = address;
    waveFor = '';
    readTracks();
    mark(address);
    drawTime();
    element.dispatchEvent(new CustomEvent('wui:track', { bubbles: true, detail: { index: at, src: address } }));
    if (run) media.play().catch(() => {});
    if (run || !lazy()) drawWave();
  }
  function step(by) {
    const next = links()[at + by];
    if (next) load(next);
  }
  function failed() {
    const address = media.currentSrc || media.src;
    if (!address) return;
    const outside = new URL(address, document.baseURI).origin !== location.origin;
    say(t(outside ? 'mediaOutside' : 'mediaFailed'));
    const link = webAddress(address);
    if (link) note.append(' ', h('a', { href: link, download: '' }, t('download')));
    drawState();
  }

  // ── Listening ──
  for (const type of ['play', 'pause', 'ended', 'playing', 'emptied']) on(media, type, drawState);
  on(media, 'play', () => {
    drawWave();
    // One player at a time: two voices at once help nobody.
    for (const other of document.querySelectorAll('.wui-media video, .wui-media audio')) if (other !== media) other.pause();
  });
  for (const type of ['timeupdate', 'seeked', 'emptied']) on(media, type, drawTime);
  on(media, 'durationchange', drawMenus);
  on(media, 'loadedmetadata', () => {
    say('');
    drawMenus();
    // A recording made in a browser often does not say how long it is until somebody has looked at its end.
    if (media.duration === Infinity) {
      on(media, 'timeupdate', () => { if (Number.isFinite(media.duration)) media.currentTime = 0; }, { once: true });
      media.currentTime = 1e7;
    }
    if (!lazy()) drawWave();
  });
  on(media, 'volumechange', drawSound);
  on(media, 'ratechange', drawSpeed);
  on(media, 'error', failed, { capture: true });
  on(media, 'ended', () => { if (list && at >= 0) step(1); });
  on(media, 'enterpictureinpicture', () => { pip?.setAttribute('aria-pressed', 'true'); modes(); });
  on(media, 'leavepictureinpicture', () => { pip?.setAttribute('aria-pressed', 'false'); modes(); });
  on(media.textTracks, 'change', () => modes());
  on(document, 'securitypolicyviolation', (event) => {
    if (event.violatedDirective.startsWith('media-src') && (media.currentSrc || media.src).startsWith(event.blockedURI)) say(t('mediaOutside'));
  });
  on(document, 'fullscreenchange', () => {
    if (!full) return;
    const isFull = document.fullscreenElement === box;
    icon(full, isFull ? 'shrink' : 'expand');
    named(full, t(isFull ? 'leaveFull' : 'full'));
  });
  on(subtitles.select, 'change', () => subtitles.box.classList.toggle('wui-media-chosen', wanted !== 'off'));
  on(seek, 'input', () => {
    jump((Number(seek.value) / 1000) * duration());
    line.style.setProperty('--wui-at', (Number(seek.value) / 1000).toFixed(4));
  });
  on(loud, 'input', () => {
    media.volume = Number(loud.value);
    media.muted = media.volume === 0;
  });
  if (video) {
    on(media, 'click', () => { box.focus({ preventScroll: true }); toggle(); });
    on(media, 'dblclick', () => full && fullscreen());
  }
  on(box, 'keydown', (event) => {
    const { key, target } = event;
    if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
    if (target.matches('select, textarea')) return;
    if ((key === ' ' || key === 'Enter') && target.matches('button, a')) return;
    if (target.type === 'range' && /^(Arrow|Home|End|Page)/.test(key)) return;
    const rtl = getComputedStyle(box).direction === 'rtl';
    const speeds = SPEEDS.indexOf(media.playbackRate);
    const actions = {
      ' ': toggle, k: toggle, j: () => jump(media.currentTime - 10), l: () => jump(media.currentTime + 10),
      ArrowLeft: () => jump(media.currentTime + (rtl ? 5 : -5)), ArrowRight: () => jump(media.currentTime + (rtl ? -5 : 5)),
      ArrowUp: () => { media.muted = false; media.volume = Math.min(1, media.volume + 0.1); }, ArrowDown: () => { media.volume = Math.max(0, media.volume - 0.1); },
      Home: () => jump(0), End: () => jump(duration()), m: () => mute.click(), f: () => full?.click(),
      c: () => {
        const first = captions()[0];
        if (!first) return;
        wanted = wanted === 'off' ? String(first.i) : 'off';
        modes();
        drawMenus();
      },
      '<': () => { media.playbackRate = SPEEDS[Math.max(0, (speeds < 0 ? 2 : speeds) - 1)]; }, '>': () => { media.playbackRate = SPEEDS[Math.min(SPEEDS.length - 1, (speeds < 0 ? 2 : speeds) + 1)]; },
      n: () => list && step(1), p: () => list && step(-1)
    };
    const act = actions[key] || (/^[0-9]$/.test(key) ? () => jump((duration() * Number(key)) / 10) : null);
    if (!act) return;
    event.preventDefault();
    act();
  });
  if (list) {
    list.classList.add('wui-playlist');
    on(list, 'click', (event) => {
      const link = event.target.closest('a[href]');
      if (!link || event.button || event.ctrlKey || event.metaKey || event.shiftKey || !webAddress(link.href)) return;
      event.preventDefault();
      if (link.getAttribute('aria-current') === 'true') toggle();
      else load(link);
    });
  }

  // ── Starting ──
  readTracks();
  if (list && !media.getAttribute('src') && !media.querySelector('source') && links()[0]) load(links()[0], { run: false });
  else mark(media.currentSrc || media.src);
  drawState();
  drawSound();
  drawSpeed();
  drawTime();
  if (media.error || media.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) failed();
  else if (media.readyState >= 1 && !lazy()) drawWave();

  return () => {
    stop.abort();
    waveStop?.abort();
    if (document.pictureInPictureElement === media) document.exitPictureInPicture().catch(() => {});
    if (document.fullscreenElement === box) document.exitFullscreen().catch(() => {});
    if (!box.isConnected) media.pause();
    for (const link of links()) link.removeAttribute('aria-current');
    list?.classList.remove('wui-playlist');
    added.forEach((one) => one.remove());
    if (changed) {
      media.pause();
      media.append(...ownTracks);
      for (const [attribute, value] of Object.entries(given)) {
        if (value === null) media.removeAttribute(attribute);
        else media.setAttribute(attribute, value);
      }
      media.load();
    }
    if (native !== null) media.setAttribute('controls', native);
    cue.remove();
    note.remove();
    bar.remove();
    big?.remove();
    if (stage) stage.replaceWith(...(stage.contains(media) ? [media] : []));
    box.classList.remove('wui-media-video', 'wui-media-audio', 'wui-media-on');
    for (const attribute of ['role', 'aria-label', 'tabindex']) box.removeAttribute(attribute);
    made.unwrap();
  };
}
