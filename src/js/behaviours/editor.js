/**
 * data-wui="editor": cut, turn, colour, draw on and hide parts of a picture, then save it. All of it happens in the browser.
 *
 * On a file field: choosing a picture opens it here; "Use picture" puts the result back in the field, which goes with its form.
 *
 *   <input type="file" data-wui="editor" name="photo" accept="image/*">
 *
 * On an element with a picture (data-src, or the <img> inside it), saved by itself:
 *
 *   <figure data-wui="editor" data-src="/shop/quay.jpg" data-save="/pictures/7"><img src="/shop/quay.jpg" alt="The quay"></figure>
 *
 * data-open="dialog" shows the picture and a button, and edits in a window. data-shape="circle | 1:1 | 4:3 | 3:2 | 16:9"
 * starts with that cut (with data-shape-only the visitor cannot choose another), data-max is the longest side of what is
 * saved (2400), data-type="image/webp | image/png | image/jpeg", data-quality (0.86), data-name the field name when posting.
 *
 * "wui:editor" { blob, file, width, height } fires on save and can be cancelled: then nothing is posted or put in the field.
 * A WebLogic field with [WebFile(InParts = true)] sends the used picture in parts, as data-wui="files" does.
 *
 * From script: const result = await wui.editor(file) resolves with { blob, file, width, height, state } or null.
 *
 * Keys, with the focus in the editor: Ctrl+Z and Ctrl+Y undo and redo, + - 0 zoom, hold O to see the original.
 * On the picture: arrows move the view, and with a drawing tool they move a point: Enter starts and ends a mark.
 */
import { h, id, rove } from '../shared/dom.js';
import { inParts, partsUploads } from '../shared/parts.js';
import { encode, loadPicture, renamed, resized, safePicture, seeThrough, square } from '../shared/photo.js';
import { LOOKS, fresh, frameSize, largest, mirrored, moved, overlay, pulled, render, round, tune, turned } from '../shared/retouch.js';
import { notify } from '../shared/notify.js';
import { toolbar } from '../shared/toolbar.js';
import { language, t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';

const SHAPES = [['free', 0], ['1:1', 1], ['4:3', 4 / 3], ['3:2', 3 / 2], ['16:9', 16 / 9], ['circle', 1]];
const TOOLS = [['crop', 'crop'], ['turn', 'rotate'], ['light', 'sun'], ['looks', 'sparkle'], ['draw', 'edit'], ['size', 'save']];
const DRAWS = [['pen', 'edit'], ['arrow', 'upright'], ['box', 'frame'], ['text', 'text'], ['blur', 'drop'], ['pixel', 'grid']];
// Colours that become part of the picture, so they are the same in every theme.
const INKS = [['red', '#e5352b'], ['yellow', '#ffc21c'], ['green', '#1f9d57'], ['blue', '#1c6fe0'], ['white', '#ffffff'], ['black', '#161616']];
const SLIDERS = ['light', 'contrast', 'colour', 'warmth'];
const SIZES = [2400, 1600, 1080, 640];
const PREVIEW = 1400;

const word = (key) => t(`ed_${key}`);
const number = (value, digits = 0) => value.toLocaleString(language(), { maximumFractionDigits: digits });
export const bytes = (size) => new Intl.NumberFormat(language(), { style: 'unit', unit: size < 1e6 ? 'kilobyte' : 'megabyte', maximumFractionDigits: size < 1e6 ? 0 : 1 }).format(size < 1e6 ? Math.max(1, size / 1e3) : size / 1e6);
const copy = (state) => ({ ...state, crop: { ...state.crop }, marks: [...state.marks] });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const button = (icon, label, run, more = {}) => h('button', { type: 'button', class: `wui-tool wui-icon-${icon}`, 'aria-label': label, title: label, on: { click: run }, ...more });
const text = (label, run, more = {}) => h('button', { type: 'button', class: 'wui-button', on: { click: run }, ...more }, label);
const chip = (label, run, more = {}) => h('button', { type: 'button', class: 'wui-editor-chip', 'aria-pressed': 'false', on: { click: run }, ...more }, label);
const group = (label, ...children) => h('div', { class: 'wui-editor-group', role: 'group', 'aria-label': label }, h('span', { class: 'wui-editor-caption', 'aria-hidden': 'true' }, label), h('div', { class: 'wui-editor-chips' }, ...children));

function slider(label, min, max, step, unit, input, commit) {
  const name = id('slider');
  const out = h('output', { for: name, dir: 'ltr' });
  const range = h('input', { type: 'range', id: name, class: 'wui-editor-range', min, max, step, value: 0 });
  const show = (value) => {
    range.value = value;
    out.textContent = `${value > 0 && min < 0 ? '+' : ''}${number(Number(value), 1)}${unit}`;
    // The filled part runs from nothing (the middle, when the slider goes both ways) to the handle.
    const [from, to] = [(Math.max(min, 0) - min) / (max - min), (value - min) / (max - min)];
    range.style.setProperty('--from', Math.min(from, to).toFixed(4));
    range.style.setProperty('--to', Math.max(from, to).toFixed(4));
  };
  range.addEventListener('input', () => { show(Number(range.value)); input(Number(range.value)); });
  range.addEventListener('change', commit);
  range.addEventListener('dblclick', () => { show(0); input(0); commit(); });
  return { show, row: h('div', { class: 'wui-editor-slider' }, h('label', { for: name }, label), out, range) };
}

/**
 * The editor itself. host: { label, shape, shapeOnly, max, type, quality, name, saveLabel, done(result), cancel?() }.
 * Returns { root, open(source, name, state), destroy(), dirty() }.
 */
function build(host) {
  const stop = new AbortController();
  const on = (target, type, handler, more = {}) => target.addEventListener(type, handler, { signal: stop.signal, ...more });
  let source = null; // the whole picture
  let small = null; // a lighter copy for the screen
  let fileName = '';
  let see = false; // see-through: PNG, not JPEG
  let state = fresh();
  let start = fresh();
  let saved = fresh(); // the state the last commit left
  let past = [];
  let future = [];
  let tool = 'crop';
  let pen = 'pen';
  let ink = INKS[0][1];
  let weight = 2;
  let words = '';
  let side = host.max;
  let zoom = 1;
  let pan = [0, 0];
  let comparing = false;
  let shown = null; // { canvas, matrix } of what is on the screen
  let base = null; // the same without marks, kept while only marks change
  let baseKey = '';
  let place = null; // where the shown picture lies on the stage: { x, y, scale }
  let draft = null; // a mark being made
  let cursor = null; // the point the keyboard draws with, in source pixels
  let frame = 0;
  let thumbsKey = '';
  let sizeTimer = 0;
  let busy = false;
  let asked = false;
  let alive = true;

  const picture = h('canvas', { class: 'wui-editor-picture', 'aria-hidden': 'true' });
  const marker = h('span', { class: 'wui-editor-cursor', hidden: true, 'aria-hidden': 'true' });
  const cut = h('div', { class: 'wui-editor-crop', hidden: true, tabindex: 0, role: 'group', 'aria-label': word('cutMove') },
    h('i', { class: 'wui-editor-thirds', 'aria-hidden': 'true' }),
    ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((at) => h('button', { type: 'button', class: 'wui-editor-handle', 'data-at': at, 'aria-label': `${word('cutEdge')} ${word(`at_${at}`)}` })));
  const wait = h('p', { class: 'wui-editor-wait' }, t('loading'));
  const stage = h('div', { class: 'wui-editor-stage', tabindex: 0, role: 'group', 'aria-label': word('picture') }, picture, cut, marker, wait);
  const status = h('p', { class: 'wui-sr', role: 'status' });
  const say = (value) => { status.textContent = value; };
  const facts = h('p', { class: 'wui-editor-facts', 'aria-hidden': 'true' });

  // ── The bar ──
  const undoButton = button('undo', t('undo'), () => step(-1));
  const redoButton = button('redo', word('redo'), () => step(1));
  const compare = button('eye', word('compare'), () => {}, { 'aria-pressed': 'false' });
  const reset = button('refresh', word('reset'), () => { change(copy(start)); say(word('reset')); });
  const zoomOut = button('zoomout', t('netZoomOut'), () => zoomTo(zoom / 1.4));
  const zoomIn = button('zoomin', t('netZoomIn'), () => zoomTo(zoom * 1.4));
  const zoomFit = h('button', { type: 'button', class: 'wui-editor-zoom', 'aria-label': t('netFit'), title: t('netFit'), on: { click: () => zoomTo(1) } });
  const saveButton = text(host.saveLabel, () => finish());
  const cancel = host.cancel && text(t('layoutCancel'), () => leave(), { class: 'wui-button wui-line wui-neutral' });
  const bar = h('div', { class: 'wui-editor-bar', role: 'toolbar', 'aria-label': word('tools') },
    h('div', { class: 'wui-editor-cluster' }, undoButton, redoButton, reset, compare),
    h('div', { class: 'wui-editor-cluster wui-editor-zooms' }, zoomOut, zoomFit, zoomIn),
    h('div', { class: 'wui-editor-cluster wui-editor-end' }, cancel, saveButton));

  // ── Cut ──
  const shapeChips = SHAPES.map(([name]) => chip(name === 'free' || name === 'circle' ? word(name) : name, () => shapeTo(name), { 'data-shape': name }));
  const tallChip = chip(word('tall'), () => shapeTo(state.shape, !state.tall), { class: 'wui-editor-chip wui-icon-swap' });
  const cutPanel = [group(word('shape'), shapeChips), h('div', { class: 'wui-editor-chips' }, tallChip), h('p', { class: 'wui-editor-hint' }, word('cutHint'))];

  // ── Turn ──
  const straight = slider(word('straighten'), -30, 30, 0.5, '°', (value) => live({ angle: value }), commit);
  const turnPanel = [
    h('div', { class: 'wui-editor-actions' },
      h('button', { type: 'button', class: 'wui-editor-action', on: { click: () => change(turned(state, -1)) } }, h('i', { class: 'wui-icon-undo', 'aria-hidden': 'true' }), word('left')),
      h('button', { type: 'button', class: 'wui-editor-action', on: { click: () => change(turned(state, 1)) } }, h('i', { class: 'wui-icon-redo', 'aria-hidden': 'true' }), word('right')),
      h('button', { type: 'button', class: 'wui-editor-action', on: { click: () => change(mirrored(state, false)) } }, h('i', { class: 'wui-icon-mirror', 'aria-hidden': 'true' }), word('mirror')),
      h('button', { type: 'button', class: 'wui-editor-action', on: { click: () => change(mirrored(state, true)) } }, h('i', { class: 'wui-icon-updown', 'aria-hidden': 'true' }), word('upside'))),
    straight.row
  ];

  // ── Light and colour ──
  const sliders = Object.fromEntries(SLIDERS.map((name) => [name, slider(word(name), -100, 100, 1, '', (value) => live({ [name]: value }), commit)]));
  const lightPanel = [...SLIDERS.map((name) => sliders[name].row), h('p', { class: 'wui-editor-hint' }, word('twice'))];

  // ── Looks ──
  const looks = Object.keys(LOOKS).map((name) => h('button', { type: 'button', class: 'wui-editor-look', 'aria-pressed': 'false', 'data-look-name': name, on: { click: () => change({ ...state, look: name }) } }, h('canvas', { width: 96, height: 96, 'aria-hidden': 'true' }), h('span', {}, word(`look_${name}`))));
  const looksPanel = [h('div', { class: 'wui-editor-looks', role: 'group', 'aria-label': word('looks') }, looks)];

  // ── Draw ──
  const pens = DRAWS.map(([name, icon]) => h('button', { type: 'button', class: 'wui-editor-action', 'aria-pressed': 'false', 'data-draw': name, on: { click: () => { pen = name; sync(); } } }, h('i', { class: `wui-icon-${icon}`, 'aria-hidden': 'true' }), word(name)));
  const inks = INKS.map(([name, value]) => {
    const one = h('button', { type: 'button', class: 'wui-editor-ink', 'aria-pressed': 'false', 'aria-label': word(name), title: word(name), on: { click: () => { ink = value; sync(); } } });
    one.style.setProperty('--ink', value);
    one.dataset.ink = value;
    return one;
  });
  const weights = [1, 2, 4].map((value, i) => chip(word(['thin', 'medium', 'thick'][i]), () => { weight = value; sync(); }, { 'data-weight': value }));
  const wordsField = h('input', { class: 'wui-input', type: 'text', maxlength: 80, placeholder: word('words'), 'aria-label': word('words') });
  wordsField.addEventListener('input', () => { words = wordsField.value; });
  const inkGroup = group(word('ink'), inks);
  const weightGroup = group(word('weight'), weights);
  const drawHint = h('p', { class: 'wui-editor-hint' });
  const clear = text(word('clear'), () => change({ ...state, marks: [] }), { class: 'wui-button wui-line wui-small wui-icon-trash' });
  const drawPanel = [h('div', { class: 'wui-editor-actions wui-editor-pens', role: 'group', 'aria-label': word('draw') }, pens), wordsField, inkGroup, weightGroup, drawHint, h('div', {}, clear)];

  // ── Size ──
  const sizes = h('div', { class: 'wui-editor-chips' });
  const estimate = h('p', { class: 'wui-editor-estimate', role: 'status', dir: 'auto' });
  const sizePanel = [h('div', { class: 'wui-editor-group', role: 'group', 'aria-label': word('size') }, h('span', { class: 'wui-editor-caption', 'aria-hidden': 'true' }, word('size')), sizes), estimate, h('p', { class: 'wui-editor-hint' }, word('private'))];

  const panels = { crop: cutPanel, turn: turnPanel, light: lightPanel, looks: looksPanel, draw: drawPanel, size: sizePanel };
  const tabs = [];
  const panes = [];
  for (const [name, icon] of TOOLS) {
    if (name === 'crop' && host.shapeOnly && host.shape === 'circle') panels.crop = [h('p', { class: 'wui-editor-hint' }, word('cutHint'))];
    const tab = h('button', { type: 'button', role: 'tab', id: id('tab'), class: 'wui-editor-tab', 'data-tool': name, on: { click: () => choose(name) } }, h('i', { class: `wui-icon-${icon}`, 'aria-hidden': 'true' }), h('span', {}, word(name)));
    const pane = h('div', { role: 'tabpanel', id: id('pane'), class: 'wui-editor-pane', 'aria-labelledby': tab.id, 'data-pane': name }, panels[name]);
    tab.setAttribute('aria-controls', pane.id);
    tabs.push(tab);
    panes.push(pane);
  }
  const rail = h('div', { class: 'wui-editor-tabs', role: 'tablist', 'aria-label': word('tools') }, tabs);
  const body = h('div', { class: 'wui-editor-body' }, h('div', { class: 'wui-editor-view' }, stage, facts), h('div', { class: 'wui-editor-side' }, rail, h('div', { class: 'wui-editor-panes' }, panes)));
  const root = h('div', { class: 'wui-editor', role: 'group', 'aria-label': host.label || word('name'), 'aria-busy': 'true' }, bar, body, status);
  // What happens in here is not a change of the form around it.
  for (const type of ['input', 'change']) on(root, type, (event) => event.stopPropagation());

  // ── State ──
  const ready = () => Boolean(source) && alive;
  function live(patch) {
    state = { ...state, ...patch };
    asked = false;
    draw();
  }
  function commit() {
    if (same(state, saved)) return;
    past.push(saved);
    if (past.length > 100) past.shift();
    future = [];
    saved = copy(state);
    sync();
  }
  function change(next) {
    if (!ready()) return;
    state = next;
    asked = false;
    commit();
    sync();
    draw();
  }
  function step(by) {
    const [from, to] = by < 0 ? [past, future] : [future, past];
    if (!from.length) return;
    to.push(saved);
    saved = from.pop();
    state = copy(saved);
    draft = null;
    sync();
    draw();
    say(by < 0 ? t('undo') : word('redo'));
  }
  /** Width / height of the cut, in parts of the frame. */
  function ratio(shape = state.shape, tall = state.tall) {
    const value = SHAPES.find(([name]) => name === shape)?.[1];
    if (!value) return 0;
    const [width, height] = frameSize(source, state);
    return ((tall ? 1 / value : value) * height) / width;
  }
  function shapeTo(shape, tall = state.tall) {
    if (!ready()) return;
    change({ ...state, shape, tall, crop: shape === 'free' ? state.crop : largest(ratio(shape, tall)) });
  }

  /** Everything the controls show. */
  function sync() {
    undoButton.disabled = !past.length;
    redoButton.disabled = !future.length;
    reset.disabled = same(state, start);
    for (const one of shapeChips) {
      one.setAttribute('aria-pressed', String(one.dataset.shape === state.shape));
      one.hidden = host.shapeOnly && one.dataset.shape !== state.shape;
    }
    tallChip.setAttribute('aria-pressed', String(state.tall));
    tallChip.hidden = host.shapeOnly || ['free', '1:1', 'circle'].includes(state.shape);
    straight.show(state.angle);
    for (const name of SLIDERS) sliders[name].show(state[name]);
    for (const one of looks) one.setAttribute('aria-pressed', String(one.dataset.lookName === state.look));
    for (const one of pens) one.setAttribute('aria-pressed', String(one.dataset.draw === pen));
    for (const one of inks) one.setAttribute('aria-pressed', String(one.dataset.ink === ink));
    for (const one of weights) one.setAttribute('aria-pressed', String(Number(one.dataset.weight) === weight));
    const covers = pen === 'blur' || pen === 'pixel';
    inkGroup.hidden = covers;
    weightGroup.hidden = covers || pen === 'text';
    wordsField.hidden = pen !== 'text';
    drawHint.textContent = word(covers ? 'hideHint' : pen === 'text' ? 'textHint' : 'drawHint');
    clear.disabled = !state.marks.length;
    stage.dataset.mode = tool;
    stage.toggleAttribute('data-zoomed', zoom > 1);
    zoomFit.textContent = `${number(zoom * 100)}%`;
    zoomOut.disabled = zoom <= 1;
    zoomIn.disabled = zoom >= 8;
  }
  function choose(name, focus = false) {
    tool = name;
    draft = null;
    cursor = null;
    TOOLS.forEach(([one], i) => {
      tabs[i].setAttribute('aria-selected', String(one === name));
      tabs[i].tabIndex = one === name ? 0 : -1;
      panes[i].hidden = one !== name;
      if (one === name && focus) tabs[i].focus();
    });
    zoom = 1;
    pan = [0, 0];
    sync();
    draw();
  }

  // ── Drawing the screen ──
  function draw() {
    if (!frame && alive) frame = requestAnimationFrame(paint);
  }
  function paint() {
    frame = 0;
    if (!ready()) return;
    const whole = tool === 'crop';
    const marks = draft ? [...state.marks, draft] : state.marks;
    if (comparing) shown = render(source, state, { side: PREVIEW, whole, colours: false, marks: false, small });
    else {
      const key = JSON.stringify([whole, state.turn, state.flipX, state.flipY, state.angle, whole ? 0 : [state.crop, state.shape], state.look, ...SLIDERS.map((name) => state[name])]);
      if (key !== baseKey) {
        base = render(source, state, { side: PREVIEW, whole, marks: false, small });
        baseKey = key;
      }
      const canvas = h('canvas', { width: base.canvas.width, height: base.canvas.height });
      canvas.getContext('2d', { willReadFrequently: true }).drawImage(base.canvas, 0, 0);
      overlay(canvas, marks, base.matrix);
      if (!whole && state.shape === 'circle') round(canvas);
      shown = { canvas, matrix: base.matrix };
    }
    lay();
    thumbs();
    estimateSoon();
    const [width, height] = output();
    facts.textContent = `${number(width)} × ${number(height)}`;
    saveButton.disabled = busy;
  }
  /** Puts the shown picture on the stage: fitted, then zoomed and moved. */
  function lay() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height || !shown) return;
    const density = Math.min(2, devicePixelRatio || 1);
    if (picture.width !== Math.round(width * density) || picture.height !== Math.round(height * density)) {
      picture.width = Math.round(width * density);
      picture.height = Math.round(height * density);
    }
    const { canvas } = shown;
    stage.style.setProperty('--tall', (canvas.height / canvas.width).toFixed(3));
    const margin = tool === 'crop' ? 18 : 8;
    const fit = Math.min((width - margin * 2) / canvas.width, (height - margin * 2) / canvas.height);
    const scale = fit * zoom;
    const [w, hh] = [canvas.width * scale, canvas.height * scale];
    const reach = [Math.max(0, (w - width) / 2 + margin), Math.max(0, (hh - height) / 2 + margin)];
    pan = pan.map((value, i) => Math.max(-reach[i], Math.min(reach[i], value)));
    place = { x: (width - w) / 2 + pan[0], y: (height - hh) / 2 + pan[1], w, h: hh, scale };
    const context = picture.getContext('2d');
    context.setTransform(density, 0, 0, density, 0, 0);
    context.clearRect(0, 0, width, height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(canvas, place.x, place.y, w, hh);
    cut.hidden = tool !== 'crop' || comparing;
    if (!cut.hidden) {
      const { crop } = state;
      for (const [name, value] of [['left', place.x + crop.x * w], ['top', place.y + crop.y * hh], ['width', crop.w * w], ['height', crop.h * hh]]) cut.style.setProperty(name, `${value}px`);
      cut.toggleAttribute('data-circle', state.shape === 'circle');
    }
    marker.hidden = !cursor || tool !== 'draw';
    if (!marker.hidden) {
      const at = shown.matrix.transformPoint(cursor);
      marker.style.setProperty('left', `${place.x + at.x * scale}px`);
      marker.style.setProperty('top', `${place.y + at.y * scale}px`);
    }
  }
  function thumbs() {
    if (tool !== 'looks') return;
    const key = JSON.stringify([state.turn, state.flipX, state.flipY, state.angle, state.crop, ...SLIDERS.map((name) => state[name])]);
    if (key === thumbsKey) return;
    thumbsKey = key;
    const one = square(render(source, { ...state, look: 'plain', light: 0, contrast: 0, colour: 0, warmth: 0, shape: 'free' }, { side: 240, marks: false, small }).canvas, 96);
    for (const look of looks) {
      const canvas = look.firstChild;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(one, 0, 0);
      tune(canvas, { ...state, look: look.dataset.lookName });
    }
  }

  // ── Size and saving ──
  function type() {
    if (host.type) return host.type;
    return see || state.shape === 'circle' ? 'image/png' : 'image/jpeg';
  }
  /** Width and height of what would be saved. */
  function output(limit = side) {
    const [width, height] = frameSize(source, state);
    const [w, hh] = [state.crop.w * width, state.crop.h * height];
    const scale = Math.min(1, limit / Math.max(w, hh));
    return [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(hh * scale))];
  }
  function result() {
    return render(source, state, { side }).canvas;
  }
  function estimateSoon() {
    clearTimeout(sizeTimer);
    if (tool !== 'size') return;
    const [width, height] = frameSize(source, state);
    const full = Math.round(Math.min(host.max, Math.max(state.crop.w * width, state.crop.h * height)));
    const offer = [full, ...SIZES.filter((one) => one < full)];
    if (!offer.includes(side)) side = offer.includes(host.max) ? host.max : full;
    if (sizes.dataset.offer !== String(offer)) {
      sizes.dataset.offer = String(offer);
      sizes.replaceChildren(...offer.map((one, i) => chip(i ? number(one) : word('full'), () => { side = one; asked = false; draw(); }, { 'data-side': one })));
    }
    for (const one of sizes.children) one.setAttribute('aria-pressed', String(Number(one.dataset.side) === Math.min(side, full)));
    sizeTimer = setTimeout(async () => {
      if (!ready() || document.hidden) return;
      const canvas = result();
      const blob = await encode(canvas, type(), host.quality);
      if (alive) estimate.textContent = `${number(canvas.width)} × ${number(canvas.height)} · ${word('about')} ${bytes(blob.size)} · ${type().split('/')[1].toUpperCase()}`;
    }, 300);
  }
  async function finish() {
    if (!ready() || busy) return false;
    busy = true;
    saveButton.setAttribute('aria-busy', 'true');
    saveButton.disabled = true;
    try {
      const canvas = result();
      const blob = await encode(canvas, type(), host.quality);
      const file = new File([blob], renamed(fileName, blob.type), { type: blob.type });
      const taken = await host.done({ blob, file, width: canvas.width, height: canvas.height, state: copy(state) });
      if (taken !== false) start = copy(state);
      return taken !== false;
    } catch (error) {
      notify(error?.problem?.detail || error?.message || t('notDone'), { tone: 'danger' });
      return false;
    } finally {
      busy = false;
      saveButton.removeAttribute('aria-busy');
      saveButton.disabled = false;
    }
  }
  function leave() {
    if (!same(state, start) && !asked) {
      asked = true;
      notify(word('discard'), { tone: 'warning' });
      say(word('discard'));
      return;
    }
    host.cancel();
  }

  // ── Zoom ──
  function zoomTo(value, around) {
    const next = Math.max(1, Math.min(8, value));
    if (place && around) {
      const k = next / zoom;
      const [cx, cy] = [stage.clientWidth / 2, stage.clientHeight / 2];
      pan = [around[0] - cx - (around[0] - cx - pan[0]) * k, around[1] - cy - (around[1] - cy - pan[1]) * k];
    }
    zoom = next;
    if (zoom === 1) pan = [0, 0];
    sync();
    draw();
  }

  // ── Marks ──
  const unit = () => Math.max(source.width, source.height) / 400;
  const inPicture = (event) => {
    const box = stage.getBoundingClientRect();
    return [event.clientX - box.x, event.clientY - box.y];
  };
  /** A point of the stage in the pixels of the source; inside the shown picture. */
  function toSource([x, y]) {
    const cx = Math.max(0, Math.min(shown.canvas.width, (x - place.x) / place.scale));
    const cy = Math.max(0, Math.min(shown.canvas.height, (y - place.y) / place.scale));
    const at = shown.matrix.inverse().transformPoint({ x: cx, y: cy });
    return [at.x, at.y];
  }
  /** The four corners of an area dragged on the screen, upright there. */
  function corners(a, b) {
    const [p, q] = [a, b].map(([x, y]) => shown.matrix.transformPoint({ x, y }));
    const back = shown.matrix.inverse();
    return [[p.x, p.y], [q.x, p.y], [q.x, q.y], [p.x, q.y]].map(([x, y]) => {
      const at = back.transformPoint({ x, y });
      return [at.x, at.y];
    });
  }
  function begin(at) {
    if (pen === 'text') {
      if (!words.trim()) {
        wordsField.focus();
        say(word('textHint'));
        return null;
      }
      change({ ...state, marks: [...state.marks, { kind: 'text', ink, size: unit() * 16, text: words.trim(), points: [at] }] });
      return null;
    }
    const mark = { kind: pen, ink, width: unit() * weight * 1.3 };
    if (pen === 'pen') mark.points = [at];
    else if (pen === 'arrow') mark.points = [at, at];
    else mark.points = corners(at, at);
    mark.from = at;
    return mark;
  }
  function stretchTo(at) {
    if (draft.kind === 'pen') draft.points = [...draft.points, at];
    else if (draft.kind === 'arrow') draft.points = [draft.from, at];
    else draft.points = corners(draft.from, at);
    draft.to = at;
    draw();
  }
  function end() {
    if (!draft) return;
    const { from, to, ...mark } = draft;
    draft = null;
    const far = to && Math.hypot(to[0] - from[0], to[1] - from[1]) > unit() * 2;
    if (far || mark.kind === 'pen') {
      change({ ...state, marks: [...state.marks, mark] });
      say(`${word(mark.kind)}: ${word('added')}`);
    } else draw();
  }

  // ── Pointers on the stage ──
  const pointers = new Map();
  let gesture = null;
  on(stage, 'pointerdown', (event) => {
    if (!ready() || !place || (event.pointerType === 'mouse' && event.button > 1)) return;
    stage.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, inPicture(event));
    if (pointers.size === 2) {
      draft = null;
      const [a, b] = [...pointers.values()];
      gesture = { kind: 'pinch', apart: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, zoom };
      draw();
      return;
    }
    const at = inPicture(event);
    const handle = event.target.closest('.wui-editor-handle');
    if (tool === 'crop' && (handle || event.target.closest('.wui-editor-crop')) && event.button === 0) {
      event.preventDefault();
      (handle || cut).focus({ preventScroll: true });
      gesture = { kind: 'cut', at, handle: handle?.dataset.at, crop: state.crop };
    } else if (tool === 'draw' && event.button === 0) {
      event.preventDefault();
      cursor = null;
      draft = begin(toSource(at));
      gesture = { kind: 'draw' };
      draw();
    } else gesture = { kind: 'pan', at, pan };
  });
  on(stage, 'pointermove', (event) => {
    if (!pointers.has(event.pointerId)) return;
    const at = inPicture(event);
    pointers.set(event.pointerId, at);
    if (!gesture) return;
    if (gesture.kind === 'pinch' && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      zoomTo((gesture.zoom * Math.hypot(a[0] - b[0], a[1] - b[1])) / gesture.apart, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    } else if (gesture.kind === 'cut') {
      const [dx, dy] = [(at[0] - gesture.at[0]) / place.w, (at[1] - gesture.at[1]) / place.h];
      live({ crop: gesture.handle ? pulled(gesture.crop, gesture.handle, dx, dy, ratio()) : moved(gesture.crop, dx, dy) });
    } else if (gesture.kind === 'draw' && draft) stretchTo(toSource(at));
    else if (gesture.kind === 'pan' && zoom > 1) {
      pan = [gesture.pan[0] + at[0] - gesture.at[0], gesture.pan[1] + at[1] - gesture.at[1]];
      draw();
    }
  });
  const lift = (event) => {
    if (!pointers.delete(event.pointerId) || !gesture) return;
    if (gesture.kind === 'cut') commit();
    else if (gesture.kind === 'draw') end();
    gesture = null;
  };
  on(stage, 'pointerup', lift);
  on(stage, 'pointercancel', (event) => {
    draft = null;
    lift(event);
    draw();
  });
  on(stage, 'wheel', (event) => {
    if (!ready() || !(event.ctrlKey || zoom > 1 || host.cancel)) return; // otherwise the page scrolls
    event.preventDefault();
    zoomTo(zoom * Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0015)), inPicture(event));
  }, { passive: false });

  // ── Keys ──
  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  on(cut, 'keydown', (event) => {
    const way = ARROWS[event.key];
    if (!way || !ready()) return;
    event.preventDefault();
    event.stopPropagation();
    const size = event.shiftKey ? 0.1 : 0.01;
    const handle = event.target.dataset.at;
    change({ ...state, crop: handle ? pulled(state.crop, handle, way[0] * size, way[1] * size, ratio()) : moved(state.crop, way[0] * size, way[1] * size) });
    const [width, height] = output(Infinity);
    say(`${number(width)} × ${number(height)}`);
  });
  on(stage, 'keydown', (event) => {
    if (!ready() || !place || event.target !== stage) return;
    const way = ARROWS[event.key];
    if (tool === 'draw') {
      const centre = () => toSource([place.x + place.w / 2, place.y + place.h / 2]);
      if (way) {
        event.preventDefault();
        cursor ||= { x: centre()[0], y: centre()[1] };
        const at = shown.matrix.transformPoint(cursor);
        const size = (event.shiftKey ? 0.1 : 0.02) * Math.max(shown.canvas.width, shown.canvas.height);
        const next = toSource([place.x + (at.x + way[0] * size) * place.scale, place.y + (at.y + way[1] * size) * place.scale]);
        cursor = { x: next[0], y: next[1] };
        if (draft) stretchTo(next);
        draw();
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (draft) end();
        else {
          const at = cursor ? [cursor.x, cursor.y] : centre();
          cursor = { x: at[0], y: at[1] };
          draft = begin(at);
          if (draft) say(word('started'));
        }
        draw();
      } else if (event.key === 'Escape' && draft) {
        event.preventDefault();
        event.stopPropagation();
        draft = null;
        draw();
      }
    } else if (way && zoom > 1) {
      event.preventDefault();
      pan = [pan[0] - way[0] * 40, pan[1] - way[1] * 40];
      draw();
    }
  });
  const hold = (is) => {
    if (comparing === is || !ready()) return;
    comparing = is;
    compare.setAttribute('aria-pressed', String(is));
    say(is ? word('before') : word('after'));
    draw();
  };
  on(compare, 'pointerdown', () => hold(true));
  for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'blur']) on(compare, type, () => hold(false));
  on(compare, 'keydown', (event) => (event.key === ' ' || event.key === 'Enter') && (event.preventDefault(), hold(true)));
  on(compare, 'keyup', () => hold(false));
  on(compare, 'contextmenu', (event) => event.preventDefault());
  on(root, 'keydown', (event) => {
    if (event.key === 'Enter' && event.target === wordsField) return void event.preventDefault(); // not the form's Enter
    if (event.target.matches('input[type="text"]')) return;
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && (key === 'z' || key === 'y')) {
      event.preventDefault();
      step(key === 'y' || event.shiftKey ? 1 : -1);
    } else if (event.ctrlKey || event.metaKey || event.altKey) return;
    else if (key === '+' || key === '=') zoomTo(zoom * 1.4);
    else if (key === '-') zoomTo(zoom / 1.4);
    else if (key === '0') zoomTo(1);
    else if (key === 'o' && !event.repeat) hold(true);
  });
  on(root, 'keyup', (event) => event.key.toLowerCase() === 'o' && hold(false));
  on(rail, 'keydown', (event) => rove(event, tabs, { horizontal: true }) && choose(document.activeElement.dataset.tool));

  const unrove = toolbar(bar);
  const resize = new ResizeObserver(() => { if (ready()) draw(); });
  resize.observe(stage);

  async function open(what, name = '', kept = null) {
    root.setAttribute('aria-busy', 'true');
    wait.hidden = false;
    wait.textContent = t('loading');
    source = null;
    try {
      const loaded = await loadPicture(what);
      if (!alive || loaded === null) return false;
      source = loaded;
    } catch (error) {
      wait.textContent = word('unreadable');
      root.removeAttribute('aria-busy');
      throw error;
    }
    small = Math.max(source.width, source.height) > PREVIEW * 1.25 ? resized(source, PREVIEW * 1.25) : source;
    fileName = name;
    see = /png|webp|gif|svg/.test(what?.type ?? String(what)) && seeThrough(small);
    state = fresh();
    if (host.shape && SHAPES.some(([one]) => one === host.shape)) {
      state.shape = host.shape;
      state.crop = largest(ratio(host.shape, false));
    }
    start = copy(state);
    if (kept) state = copy(kept);
    saved = copy(state);
    past = [];
    future = [];
    side = host.max;
    baseKey = thumbsKey = '';
    wait.hidden = true;
    root.removeAttribute('aria-busy');
    choose(tool);
    return true;
  }
  sync();
  choose('crop');

  return {
    root,
    open,
    leave,
    finish,
    destroy() {
      alive = false;
      stop.abort();
      unrove();
      resize.disconnect();
      cancelAnimationFrame(frame);
      clearTimeout(sizeTimer);
      source = small = base = shown = null;
      root.remove();
    }
  };
}

const settings = (element) => ({
  shape: element?.dataset.shape,
  shapeOnly: element?.dataset.shapeOnly !== undefined,
  max: Math.min(4096, Math.max(64, Number(element?.dataset.max) || 2400)),
  type: /^image\/(jpeg|png|webp)$/.test(element?.dataset.type) ? element.dataset.type : '',
  quality: Math.min(1, Math.max(0.3, Number(element?.dataset.quality) || 0.86))
});

/**
 * The editor in a window over the page. source: a file or an address of this site. Resolves with
 * { blob, file, width, height, state } when saved, null when closed. options: the settings above, and near (where the window
 * is put, so it has the same theme), title, name, state (of an earlier edit, to go on with it), signal.
 */
export function openEditor(source, options = {}) {
  return new Promise((done) => {
    const label = options.title || word('name');
    const dialog = h('dialog', { class: 'wui-dialog wui-editor-dialog', 'aria-label': label, tabindex: -1 });
    let result = null;
    const editor = build({ ...settings(), ...options, label, saveLabel: options.saveLabel || word('use'), cancel: () => dialog.close(), done: (value) => { result = value; dialog.close(); } });
    dialog.append(editor.root);
    (options.near?.isConnected ? options.near.parentElement : document.body).append(dialog);
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      editor.leave();
    });
    // A second Escape gets past "cancel" in some browsers.
    dialog.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      editor.leave();
    });
    dialog.addEventListener('close', () => {
      editor.destroy();
      dialog.remove();
      done(result);
    }, { once: true });
    options.signal?.addEventListener('abort', () => dialog.close(), { once: true });
    dialog.showModal();
    dialog.focus(); // not the first button: Enter there would do something
    editor.open(source, options.name ?? source?.name ?? '', options.state).catch(() => notify(word('unreadable'), { tone: 'danger' }));
  });
}

async function post(address, field, file) {
  const body = new FormData();
  body.set(field, file);
  const http = globalThis.WebLogic?.http;
  if (http) return http.request(address, { method: 'POST', form: body, timeout: 120000 });
  const reply = await fetch(address, { method: 'POST', body });
  if (!reply.ok) throw new Error('');
  return reply;
}

export function start(element) {
  const field = element.matches('input[type="file"]');
  const image = field ? null : element.querySelector('img');
  const address = element.dataset.src || image?.getAttribute('src');
  if (!field && !safePicture(address || '')) return;
  const stop = new AbortController();
  const inDialog = element.dataset.open === 'dialog';
  const { save } = element.dataset;
  const name = element.dataset.name || (field ? element.name : '') || 'picture';
  const made = [];
  const undo = [];
  let editor = null;
  let chosen = null; // the file the visitor chose, untouched
  let kept = null; // the state of the last edit
  let fileName = String(address || '').split(/[?#]/)[0].split('/').pop();

  // A field WebLogic wants in parts sends the picture as soon as it is used; data-save has its own request.
  const list = h('ul', { class: 'wui-files', 'aria-label': element.labels?.[0]?.textContent.trim() });
  const status = h('p', { class: 'wui-sr', role: 'status' });
  let sent = null; // its upload
  const parts = field && !save && inParts(element) ? partsUploads(element, {
    say: (words) => { status.textContent = words; },
    removed: (upload, how) => {
      if (upload !== sent) return;
      sent = null;
      clear();
      if (how === 'cancelled') element.focus();
    },
    reset: () => parts.empty()
  }) : null;
  /** Sends this picture in place of what was sent before. */
  function send(file) {
    sent?.cancel({ quiet: true });
    sent = parts.add(file);
    list.append(sent.row);
    element.value = ''; // it goes in parts, not once more with the form
  }
  function clear() {
    editor?.destroy();
    editor = null;
    chosen = kept = null;
    element.value = '';
    card.hidden = true;
  }

  /** Tells the page, then sends or keeps the result. False: somebody said no. */
  async function take(result) {
    if (!element.dispatchEvent(new CustomEvent('wui:editor', { bubbles: true, cancelable: true, detail: result }))) return false;
    if (save) {
      await post(save, name, result.file);
      notify(word('saved'), { tone: 'success' });
    }
    if (parts) send(result.file);
    else if (field) {
      const holder = new DataTransfer();
      if (!save) holder.items.add(result.file);
      element.files = holder.files; // without data-save the edited picture goes with the form
    }
    kept = result.state;
    show(result);
    return true;
  }

  // What stands on the page when the editor is not open: the picture as it was saved, and a button.
  const face = h('canvas', { class: 'wui-editor-face', role: 'img', hidden: true });
  const again = h('button', { type: 'button', class: 'wui-button wui-line wui-icon-edit' }, word('edit'));
  const note = h('small', { class: 'wui-muted', dir: 'auto' });
  const card = h('div', { class: 'wui-editor-card', hidden: true }, face, h('div', {}, note, again));
  function draw(picture, label) {
    const scale = Math.min(1, 720 / picture.width);
    face.width = picture.width * scale;
    face.height = picture.height * scale;
    face.getContext('2d').drawImage(picture, 0, 0, face.width, face.height);
    face.setAttribute('aria-label', label);
    face.hidden = false;
  }
  async function show(result) {
    if (!inDialog && !field) return;
    const picture = await createImageBitmap(result.blob);
    if (stop.signal.aborted) return;
    draw(picture, image?.alt || result.file.name);
    picture.close();
    note.textContent = `${number(result.width)} × ${number(result.height)} · ${bytes(result.blob.size)}`;
    card.hidden = false;
    if (image) image.hidden = true;
  }

  const options = () => ({ ...settings(element), label: element.getAttribute('aria-label') || (field ? element.labels?.[0]?.textContent.trim() : image?.alt) || word('name') });
  async function edit() {
    const source = chosen || address;
    const { label } = options();
    const result = await openEditor(source, { ...options(), title: label, near: element, name: fileName, state: kept, signal: stop.signal, saveLabel: save ? t('layoutSave') : word('use') });
    if (!result) {
      // Closed without using it: what was chosen goes along as it is, as it would without parts.
      if (parts && chosen && !kept && !sent && !stop.signal.aborted) send(chosen);
      return;
    }
    take(result).catch((error) => notify(error?.problem?.detail || t('notDone'), { tone: 'danger' }));
  }

  function inline() {
    const built = build({
      ...options(),
      saveLabel: save ? t('layoutSave') : word('use'),
      cancel: field ? () => close(true) : null,
      done: async (result) => {
        if (!(await take(result))) return false;
        if (field) close();
        return true;
      }
    });
    if (field) element.after(built.root);
    else element.insertBefore(built.root, element.querySelector(':scope > figcaption'));
    return built;
  }
  /** Puts the inline editor of a file field away. Cancelled before anything was used: nothing was chosen. */
  function close(cancelled = false) {
    editor?.destroy();
    editor = null;
    if (cancelled && !kept) {
      element.value = '';
      chosen = null;
    }
    if (!card.hidden) again.focus();
    else element.focus();
  }
  async function reopen(source, state) {
    editor?.destroy();
    const built = (editor = inline());
    try {
      await built.open(source, fileName, state);
      if (editor === built) built.root.scrollIntoView({ block: 'nearest' });
    } catch {
      if (editor !== built) return;
      built.destroy();
      editor = null;
      element.value = '';
      notify(word('unreadable'), { tone: 'danger' });
    }
  }

  if (field) {
    undo.push(classes(element, 'wui-input', 'wui-file', 'wui-editor-field'));
    element.after(card);
    made.push(card);
    if (parts) {
      card.after(list, status);
      made.push(list, status);
    }
    element.addEventListener('change', () => {
      const [file] = element.files;
      if (!file) return;
      parts?.replacing(); // the new one is not here yet, so a waiting form must not go
      sent?.cancel({ quiet: true });
      sent = null;
      chosen = file;
      kept = null;
      fileName = file.name;
      card.hidden = true;
      if (inDialog) edit(); // until it is used, the field holds what was chosen
      else reopen(file);
    }, { signal: stop.signal });
    again.addEventListener('click', () => (inDialog ? edit() : reopen(chosen, kept)), { signal: stop.signal });
    // Sending the form with the editor still open uses the picture as it is now: nothing hidden in it goes out unhidden.
    let sending = false;
    element.form?.addEventListener('submit', (event) => {
      if (!editor || sending) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const { submitter, target } = event;
      editor.finish().then((used) => {
        if (!used) return;
        sending = true;
        target.requestSubmit(submitter);
        sending = false;
      });
    }, { capture: true, signal: stop.signal });
    element.form?.addEventListener('reset', () => {
      editor?.destroy();
      editor = null;
      chosen = kept = null;
      card.hidden = true;
    }, { signal: stop.signal });
  } else {
    undo.push(classes(element, 'wui-editor-host'));
    if (inDialog) {
      again.classList.add('wui-editor-open');
      again.addEventListener('click', edit, { signal: stop.signal });
      card.hidden = false;
      element.insertBefore(card, element.querySelector(':scope > figcaption'));
      made.push(card);
      if (!image) loadPicture(address).then((picture) => !stop.signal.aborted && draw(picture, element.getAttribute('aria-label') || fileName), () => {});
    } else {
      const before = [...element.children].filter((child) => !child.matches('figcaption') && !child.hidden);
      const giveBack = () => before.forEach((child) => { child.hidden = false; });
      for (const child of before) child.hidden = true;
      undo.push(giveBack);
      editor = inline();
      editor.open(address, fileName).catch(() => {
        editor?.destroy();
        editor = null;
        giveBack();
        notify(word('unreadable'), { tone: 'danger' });
      });
    }
  }

  return () => {
    stop.abort();
    parts?.destroy();
    editor?.destroy();
    made.forEach((node) => node.remove());
    undo.forEach((run) => run());
    };
}
