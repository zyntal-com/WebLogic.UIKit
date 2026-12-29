/**
 * data-wui="camwall": several camera pictures that fetch themselves again, one large when pressed.
 *
 *   <div data-wui="camwall" data-seconds="5" aria-label="Cameras">
 *     <img src="/cam/door" alt="Front door">
 *     <img src="/cam/stock" alt="Stock room" data-seconds="30">
 *   </div>
 *
 * Every data-seconds (5; 0: never) the picture is asked for again, with "?wui=time" added so no cache answers. "Live" is shown only
 * while new pictures really arrive. When one does not (the server should answer an error for a camera that has no fresh picture),
 * the last one stays, greyed, with the time it came; a camera that never gave one says "No picture". Nothing is fetched while the
 * wall cannot be seen. Escape makes the large one small again.
 * Event: "wui:camera" { name, state } with state "live", "old" or "none".
 */
import { h } from '../shared/dom.js';
import { safeSrc, watchSeen } from '../shared/pictures.js';
import { clock, language, t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';

export function start(wall) {
  const undo = classes(wall, 'wui-camwall');
  const stop = new AbortController();
  const { signal } = stop;
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal });
  const stamp = () => new Intl.DateTimeFormat(language(), { hour: '2-digit', minute: '2-digit', second: '2-digit', ...clock(wall) }).format(new Date());
  let seen = false;

  const cameras = [...wall.querySelectorAll(':scope > img')].map((img) => {
    const address = img.getAttribute('src') || '';
    const every = Number(img.dataset.seconds ?? wall.dataset.seconds ?? 5);
    const badge = h('span', { class: 'wui-cam-state' });
    const when = h('span', { class: 'wui-cam-time wui-number' });
    const empty = h('span', { class: 'wui-pic-none wui-icon-camera', hidden: true }, t('picNone'));
    const button = h('button', { type: 'button', class: 'wui-cam-picture', 'aria-pressed': 'false' });
    const tile = h('figure', { class: 'wui-cam' }, button, h('figcaption', {}, h('span', { class: 'wui-cam-name' }, img.alt), when, badge));
    img.before(tile);
    button.append(img, empty);
    const camera = { img, address, tile, button, badge, when, empty, every: every > 0 ? Math.max(1, every) : 0, state: '', last: '', timer: 0, loading: null };
    button.addEventListener('click', () => large(tile.dataset.large === undefined ? camera : null), { signal });
    on(img, 'error', () => !camera.last && set(camera, 'none'));
    on(img, 'load', () => { if (!camera.last) set(camera, 'first'); });
    return camera;
  });

  function set(camera, state) {
    if (state === 'first' || state === 'live') camera.last = stamp();
    const shown = state === 'first' ? (camera.every ? 'live' : 'still') : state;
    const changed = shown !== camera.state;
    camera.state = shown;
    camera.tile.dataset.state = shown;
    camera.empty.hidden = shown !== 'none';
    camera.img.toggleAttribute('data-gone', shown === 'none');
    camera.badge.textContent = { live: t('picLive'), old: t('picOld'), none: t('picOff'), still: '', waiting: '' }[shown];
    camera.badge.hidden = shown === 'still' || shown === 'waiting';
    camera.when.textContent = camera.last;
    camera.button.setAttribute('aria-label', `${camera.img.alt}: ${{ live: t('picLive'), old: `${t('picSince')} ${camera.last}`, none: t('picNone'), still: camera.last, waiting: camera.last }[shown]}. ${t(camera.tile.dataset.large === undefined ? 'picLarger' : 'picSmaller')}`);
    if (changed && shown !== 'waiting') wall.dispatchEvent(new CustomEvent('wui:camera', { bubbles: true, detail: { name: camera.img.alt, state: shown } }));
  }

  /** The next picture is fetched out of sight and shown only when it is there, so nothing flickers. */
  function fetchNew(camera) {
    clearTimeout(camera.timer);
    if (!camera.every || !seen || camera.loading || !camera.img.isConnected || !safeSrc(camera.address)) return;
    const address = new URL(camera.address, document.baseURI);
    if (address.protocol === 'data:') return;
    address.searchParams.set('wui', Date.now());
    const next = (camera.loading = new Image());
    const done = (ok) => {
      if (camera.loading !== next) return;
      camera.loading = null;
      clearTimeout(limit);
      next.onload = next.onerror = null;
      if (ok) {
        camera.img.src = next.src;
        set(camera, 'live');
      } else set(camera, camera.last ? 'old' : 'none');
      if (seen) camera.timer = setTimeout(() => fetchNew(camera), camera.every * 1000);
    };
    const limit = setTimeout(() => done(false), Math.max(10, camera.every * 3) * 1000);
    next.onload = () => done(next.naturalWidth > 0);
    next.onerror = () => done(false);
    next.src = address.href;
  }
  function rest(camera) {
    clearTimeout(camera.timer);
    if (camera.loading) camera.loading.onload = camera.loading.onerror = null;
    camera.loading = null;
    // What was live a while ago is not claimed to be live now; nor is anything wrong with it.
    if (camera.state === 'live') set(camera, 'waiting');
  }
  function large(one) {
    for (const camera of cameras) {
      camera.tile.toggleAttribute('data-large', camera === one);
      camera.button.setAttribute('aria-pressed', String(camera === one));
      set(camera, camera.state);
    }
    wall.toggleAttribute('data-one', Boolean(one));
    one?.tile.scrollIntoView({ block: 'nearest' });
  }

  for (const camera of cameras) {
    const { img } = camera;
    if (!safeSrc(camera.address)) img.removeAttribute('src');
    if (!camera.address || (img.complete && !img.naturalWidth)) set(camera, 'none');
    else if (img.complete) set(camera, 'first');
    else {
      camera.tile.dataset.state = 'loading';
      camera.badge.textContent = t('loading');
      camera.button.setAttribute('aria-label', `${img.alt}: ${t('loading')}`);
    }
  }
  on(wall, 'keydown', (event) => {
    if (event.key !== 'Escape' || !wall.hasAttribute('data-one')) return;
    event.preventDefault();
    event.stopPropagation();
    const was = cameras.find((camera) => camera.tile.dataset.large !== undefined);
    large(null);
    was?.button.focus();
  });
  on(wall, 'wui:refresh', () => cameras.forEach(fetchNew));
  watchSeen(wall, (value) => {
    seen = value;
    // Coming back, everything is asked for at once; until the answer is there nothing claims to be live.
    cameras.forEach((camera) => (value ? fetchNew(camera) : rest(camera)));
  }, signal);
  return () => {
    stop.abort();
    for (const camera of cameras) {
      clearTimeout(camera.timer);
      if (camera.loading) camera.loading.onload = camera.loading.onerror = null;
      camera.img.removeAttribute('data-gone');
      if (camera.address) camera.img.setAttribute('src', camera.address);
      if (camera.button.contains(camera.img) && wall.contains(camera.tile)) camera.tile.before(camera.img);
      camera.tile.remove();
    }
    wall.removeAttribute('data-one');
    undo();
  };
}
