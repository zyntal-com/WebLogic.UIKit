/** Which behaviours exist, and the life of each: load, start once, clean up when the element leaves the page. */
const LOAD = {
  accordion: () => import('../behaviours/accordion.js'),
  dismiss: () => import('../behaviours/dismiss.js'),
  expand: () => import('../behaviours/expand.js'),
  collapse: () => import('../behaviours/collapse.js'),
  drawer: () => import('../behaviours/drawer.js'),
  popover: () => import('../behaviours/popover.js'),
  toast: () => import('../behaviours/toast.js'),
  toggler: () => import('../behaviours/toggler.js'),
  between: () => import('../behaviours/between.js'),
  booking: () => import('../behaviours/booking.js'),
  guide: () => import('../behaviours/guide.js'),
  arrange: () => import('../behaviours/arrange.js'),
  bell: () => import('../behaviours/bell.js'),
  board: () => import('../behaviours/board.js'),
  calendar: () => import('../behaviours/calendar.js'),
  code: () => import('../behaviours/code.js'),
  carousel: () => import('../behaviours/carousel.js'),
  command: () => import('../behaviours/command.js'),
  compare: () => import('../behaviours/compare.js'),
  context: () => import('../behaviours/context.js'),
  copy: () => import('../behaviours/copy.js'),
  counter: () => import('../behaviours/counter.js'),
  drag: () => import('../behaviours/drag.js'),
  chart: () => import('../behaviours/chart.js'),
  dial: () => import('../behaviours/dial.js'),
  dropdown: () => import('../behaviours/dropdown.js'),
  nav: () => import('../behaviours/nav.js'),
  fader: () => import('../behaviours/fader.js'),
  files: () => import('../behaviours/files.js'),
  fit: () => import('../behaviours/fit.js'),
  gauge: () => import('../behaviours/gauge.js'),
  menu: () => import('../behaviours/menu.js'),
  paint: () => import('../behaviours/paint.js'),
  password: () => import('../behaviours/password.js'),
  pick: () => import('../behaviours/pick.js'),
  portrait: () => import('../behaviours/portrait.js'),
  range: () => import('../behaviours/range.js'),
  settings: () => import('../behaviours/settings.js'),
  sheet: () => import('../behaviours/sheet.js'),
  slide: () => import('../behaviours/slide.js'),
  spark: () => import('../behaviours/spark.js'),
  spy: () => import('../behaviours/spy.js'),
  sure: () => import('../behaviours/sure.js'),
  table: () => import('../behaviours/table.js'),
  tabs: () => import('../behaviours/tabs.js'),
  tally: () => import('../behaviours/tally.js'),
  tile: () => import('../behaviours/tile.js'),
  tip: () => import('../behaviours/tip.js'),
  toolbar: () => import('../behaviours/toolbar.js'),
  unlock: () => import('../behaviours/unlock.js'),
  widget: () => import('../behaviours/widget.js'),
  hue: () => import('../behaviours/dial.js'),
  level: () => import('../behaviours/gauge.js'),
  ago: () => import('../behaviours/ago.js'),
  bars: () => import('../behaviours/bars.js'),
  battery: () => import('../behaviours/small.js'),
  compass: () => import('../behaviours/compass.js'),
  countdown: () => import('../behaviours/countdown.js'),
  full: () => import('../behaviours/full.js'),
  idle: () => import('../behaviours/idle.js'),
  feed: () => import('../behaviours/feed.js'),
  keypad: () => import('../behaviours/keypad.js'),
  knob: () => import('../behaviours/knob.js'),
  limits: () => import('../behaviours/limits.js'),
  main: () => import('../behaviours/main.js'),
  mixer: () => import('../behaviours/mixer.js'),
  mover: () => import('../behaviours/mover.js'),
  odometer: () => import('../behaviours/odometer.js'),
  pad: () => import('../behaviours/pad.js'),
  pins: () => import('../behaviours/pins.js'),
  press: () => import('../behaviours/press.js'),
  reading: () => import('../behaviours/reading.js'),
  run: () => import('../behaviours/press.js'),
  signal: () => import('../behaviours/small.js'),
  state: () => import('../behaviours/state.js'),
  transport: () => import('../behaviours/pad.js'),
  week: () => import('../behaviours/week.js'),
  zones: () => import('../behaviours/zones.js'),
  addresses: () => import('../behaviours/addresses.js'),
  channels: () => import('../behaviours/channels.js'),
  log: () => import('../behaviours/log.js'),
  netmap: () => import('../behaviours/netmap.js'),
  ping: () => import('../behaviours/ping.js'),
  ports: () => import('../behaviours/ports.js'),
  rack: () => import('../behaviours/rack.js'),
  traffic: () => import('../behaviours/traffic.js'),
  uptime: () => import('../behaviours/uptime.js'),
  filter: () => import('../behaviours/filter.js'),
  dropzone: () => import('../behaviours/dropzone.js'),
  editor: () => import('../behaviours/editor.js'),
  explorer: () => import('../behaviours/explorer.js'),
  camwall: () => import('../behaviours/camwall.js'),
  collage: () => import('../behaviours/collage.js'),
  faces: () => import('../behaviours/faces.js'),
  frame: () => import('../behaviours/frame.js'),
  hero: () => import('../behaviours/hero.js'),
  hotspots: () => import('../behaviours/hotspots.js'),
  magnifier: () => import('../behaviours/magnifier.js'),
  memories: () => import('../behaviours/memories.js'),
  spin: () => import('../behaviours/spin.js'),
  gallery: () => import('../behaviours/gallery.js'),
  slider: () => import('../behaviours/slider.js'),
  album: () => import('../behaviours/album.js'),
  comments: () => import('../behaviours/comments.js'),
  barcode: () => import('../behaviours/barcode.js'),
  qr: () => import('../behaviours/qr.js'),
  scanner: () => import('../behaviours/scanner.js'),
  markdown: () => import('../behaviours/markdown.js'),
  pdf: () => import('../behaviours/pdf.js'),
  signature: () => import('../behaviours/signature.js'),
  player: () => import('../behaviours/player.js'),
  recorder: () => import('../behaviours/recorder.js'),
  grid: () => import('../behaviours/grid.js'),
  richtext: () => import('../behaviours/richtext.js')
};
/** Elements that get a behaviour without asking for it with data-wui; data-wui="none" (or another name) says otherwise. */
const RICH = 'textarea[data-wl-richtext]';
const BAR = '.wui-toolbar';
const nameFor = (element) => element.dataset.wui ?? (element.matches(RICH) ? 'richtext' : element.matches(BAR) ? 'toolbar' : undefined);
const own = new Map();
/** element -> { name, stop } ; stop is null while its file is loading. */
const live = new Map();

/** Adds a behaviour of the site's own: start(element) may return a clean-up function. */
export function define(name, start) {
  own.set(name, start);
  scan(document);
}

export async function load(name) {
  return own.get(name) || (Object.hasOwn(LOAD, name) ? (await LOAD[name]()).start : null);
}

async function begin(element) {
  const name = nameFor(element);
  if (!name || name === 'none' || live.has(element)) return;
  const entry = { name, stop: null };
  live.set(element, entry);
  try {
    const start = await load(name);
    // The page may have moved on while the file was loading.
    if (live.get(element) !== entry) return;
    if (!start || !element.isConnected) {
      live.delete(element);
      return;
    }
    const stop = start(element);
    entry.stop = typeof stop === 'function' ? stop : () => {};
    element.dataset.wuiReady = ''; // only now does CSS switch to the look that needs the script
  } catch (error) {
    live.delete(element);
    console.error(`wui: ${name} could not start; the plain control stays.`, error);
  }
}

function end(element) {
  const entry = live.get(element);
  if (!entry) return;
  live.delete(element);
  delete element.dataset.wuiReady;
  try {
    entry.stop?.();
  } catch (error) {
    console.error(`wui: ${entry.name} could not clean up.`, error); // the others still have to
  }
}

export function scan(root) {
  if (root.dataset) begin(root);
  root.querySelectorAll?.(`[data-wui], ${RICH}, ${BAR}`).forEach(begin);
}

/** After code has changed values or attributes itself: every behaviour in root draws again. */
export function refresh(root = document) {
  for (const element of live.keys()) if (root.contains(element)) element.dispatchEvent(new Event('wui:refresh'));
}

/** A module of the kit's own, loaded when it is first asked for. */
export const module_ = (name) => LOAD[name]();

export const running = () => live.size;

let observer = null;

export function start(root) {
  if (observer) return;
  observer = new MutationObserver((changes) => {
    const added = new Set();
    let removed = false;
    for (const change of changes) {
      // An updater that changes elements in place: the element is the same, its behaviour is not.
      if (change.type === 'attributes') {
        if (live.get(change.target)?.name !== nameFor(change.target)) {
          end(change.target);
          added.add(change.target);
        }
        continue;
      }
      change.addedNodes.forEach((node) => node.nodeType === 1 && added.add(node));
      removed ||= change.removedNodes.length > 0;
    }
    // Moving an element removes and adds it: what is connected again was never gone.
    if (removed) for (const element of [...live.keys()]) if (!element.isConnected) end(element);
    added.forEach((node) => node.isConnected && scan(node));
  });
  observer.observe(root.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-wui', 'data-wl-richtext'] });
  scan(root);
}
