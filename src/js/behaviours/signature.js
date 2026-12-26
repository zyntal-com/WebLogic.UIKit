/**
 * data-wui="signature" on a text field: sign with a mouse, a finger or a pen, or type the name instead.
 *
 *   <input class="wui-input" data-wui="signature" name="signature" aria-label="Your signature" required maxlength="20000">
 *
 * Without the script it is a field for the name. With it the field holds the drawing as SVG path data ("M12 80 Q… L…", in a box
 * of 600 × 240) or the typed name, and two fields beside it say which and give a picture: name__kind is "drawn" or "typed",
 * name__picture is a PNG as a data: address (black on white; data-picture="none" leaves it out). data-mode="type" starts
 * with typing. Undo takes back the last line, also after Clear (Delete and Ctrl+Z too). The server must check all three: it
 * cannot know that the picture shows the path, or who drew it. Event: "wui:signature" { kind, value }.
 */
import { change, h, id, locked, watchState } from '../shared/dom.js';
import { t } from '../shared/text.js';
import { nameOf, svg } from '../shared/wrap.js';

const WIDE = 600;
const HIGH = 240;
const PATH = /^(?:M\d{1,3} \d{1,3}(?: [QL]?\d{1,3} \d{1,3})*)+$/;

/** A stroke as path data: a smooth curve through the middles between the points. */
function path(points) {
  const [first, ...rest] = points;
  let d = `M${first[0]} ${first[1]}`;
  for (let i = 0; i < rest.length - 1; i++) {
    const [x, y] = rest[i];
    const [nx, ny] = rest[i + 1];
    d += ` Q${x} ${y} ${Math.round((x + nx) / 2)} ${Math.round((y + ny) / 2)}`;
  }
  const end = rest.at(-1) || first;
  return `${d} L${end[0]} ${end[1]}`;
}
const thin = (points, gap) => points.filter((point, i) => i === 0 || i === points.length - 1 || Math.hypot(point[0] - points[i - 1][0], point[1] - points[i - 1][1]) >= gap);

function paper(draw) {
  const canvas = h('canvas', { width: WIDE, height: HIGH });
  const pen = canvas.getContext('2d');
  // The picture is a document of its own, not a part of the page: always dark ink on white, whatever the theme.
  pen.fillStyle = 'white';
  pen.fillRect(0, 0, WIDE, HIGH);
  pen.strokeStyle = pen.fillStyle = 'black';
  pen.lineWidth = 3.5;
  pen.lineCap = pen.lineJoin = 'round';
  draw(pen);
  return canvas.toDataURL('image/png');
}

export function start(input) {
  if (!['text', ''].includes(input.getAttribute('type') || '')) return;
  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  input.id ||= id('signature');
  const name = nameOf(input) || t('sigName');
  const most = input.maxLength > 0 ? input.maxLength : 20000;
  const before = { tabindex: input.getAttribute('tabindex'), autocomplete: input.getAttribute('autocomplete'), placeholder: input.getAttribute('placeholder') };

  const first = input.value;
  let strokes = PATH.test(first) ? first.match(/M[^M]*/g) : [];
  let typed = PATH.test(first) ? '' : first;
  let mode = input.dataset.mode === 'type' || (typed && !strokes.length) ? 'type' : 'draw';
  const history = [];
  let points = null;
  let pointer = null;
  let pen = false; // once a pen has been used, a resting hand does not draw

  const kind = input.name && h('input', { type: 'hidden', name: `${input.name}__kind` });
  const picture = input.name && input.dataset.picture !== 'none' && h('input', { type: 'hidden', name: `${input.name}__picture` });
  const tabs = ['draw', 'type'].map((one) => h('button', { type: 'button', class: `wui-icon-${one === 'draw' ? 'stylus' : 'keyboard'}`, 'data-mode': one, on: { click: () => choose(one, true) } }, t(one === 'draw' ? 'sigDraw' : 'sigType')));
  const undo = h('button', { type: 'button', class: 'wui-button wui-plain wui-neutral wui-small wui-icon-undo', on: { click: () => back() } }, t('undo'));
  const clear = h('button', { type: 'button', class: 'wui-button wui-plain wui-neutral wui-small wui-icon-trash', on: { click: () => empty() } }, t('sigClear'));
  const lines = svg('g', {});
  const drawing = svg('svg', { viewBox: `0 0 ${WIDE} ${HIGH}`, 'aria-hidden': 'true', focusable: 'false' }, lines);
  const hint = h('span', { class: 'wui-signature-hint', 'aria-hidden': 'true' }, t('sigHere'));
  const pad = h('div', { class: 'wui-signature-pad', role: 'img', tabindex: '0' }, drawing, hint);
  const typedShow = h('div', { class: 'wui-signature-typed', 'aria-hidden': 'true' });
  const status = h('span', { class: 'wui-sr', role: 'status' });
  const box = h('div', { class: 'wui-signature', role: 'group', 'aria-label': name, 'data-wui-size': input.dataset.wuiSize });
  input.before(box);
  box.append(h('div', { class: 'wui-signature-bar' }, h('div', { class: 'wui-signature-modes', role: 'group', 'aria-label': t('sigHow') }, tabs), h('span', {}, undo, clear)),
    pad, typedShow, input, ...[kind, picture].filter(Boolean), status);

  function image() {
    if (mode === 'draw') return strokes.length ? paper((ink) => strokes.forEach((d) => ink.stroke(new Path2D(d)))) : '';
    return typed.trim() ? paper((ink) => {
      ink.textAlign = 'center';
      ink.textBaseline = 'middle';
      let size = 80;
      do ink.font = `italic ${size}px "Segoe Script", "Snell Roundhand", "Dancing Script", cursive`;
      while (ink.measureText(typed.trim()).width > WIDE - 40 && (size -= 4) > 20);
      ink.fillText(typed.trim(), WIDE / 2, HIGH / 2, WIDE - 40);
    }) : '';
  }

  function paintLines() {
    lines.replaceChildren(...strokes.map((d) => svg('path', { d })));
  }
  function buttons() {
    const off = locked(input);
    undo.disabled = off || (mode === 'draw' ? !history.length : !typed);
    clear.disabled = off || (mode === 'draw' ? !strokes.length : !typed);
    for (const tab of tabs) tab.disabled = off;
    box.toggleAttribute('data-locked', off);
    box.toggleAttribute('data-empty', mode === 'draw' ? !strokes.length : !typed.trim());
    pad.setAttribute('aria-label', `${name}: ${t(strokes.length ? 'sigSigned' : 'sigPad')}`);
    typedShow.textContent = typed || t('sigPreview');
  }
  /** Writes the value into the real field and its two companions. */
  function save(tell = true) {
    const value = mode === 'draw' ? strokes.join('') : typed;
    if (kind) kind.value = value ? (mode === 'draw' ? 'drawn' : 'typed') : '';
    if (picture) picture.value = image();
    buttons();
    if (tell) {
      change(input, value);
      input.dispatchEvent(new CustomEvent('wui:signature', { bubbles: true, detail: { kind: value ? (mode === 'draw' ? 'drawn' : 'typed') : '', value } }));
    } else input.value = value;
  }

  function choose(next, focus = false) {
    if (locked(input) && focus) return;
    mode = next;
    box.dataset.mode = mode;
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.mode === mode));
    pad.hidden = mode !== 'draw';
    typedShow.hidden = mode !== 'type';
    // While drawing, the field only carries the value: it is out of the way of the keyboard and of screen readers.
    input.classList.toggle('wui-signature-value', mode === 'draw');
    if (mode === 'draw') {
      input.tabIndex = -1;
      input.setAttribute('aria-hidden', 'true');
      input.setAttribute('autocomplete', 'off');
    } else {
      if (before.tabindex === null) input.removeAttribute('tabindex');
      else input.tabIndex = Number(before.tabindex);
      input.removeAttribute('aria-hidden');
      input.setAttribute('autocomplete', before.autocomplete ?? 'name');
      input.placeholder = before.placeholder ?? t('sigPlaceholder');
    }
    save(focus);
    if (focus && mode === 'type') input.focus();
  }

  function back() {
    if (locked(input)) return;
    if (mode === 'type') return empty();
    if (!history.length) return;
    strokes = history.pop();
    paintLines();
    save();
    status.textContent = t('sigUndone');
    if (document.activeElement === document.body || undo.disabled) pad.focus();
  }
  function empty() {
    if (locked(input)) return;
    if (mode === 'type') typed = '';
    else if (strokes.length) {
      history.push(strokes);
      strokes = [];
      paintLines();
    }
    input.value = '';
    save();
    status.textContent = t('sigCleared');
    if (mode === 'type') input.focus();
    else if (document.activeElement === document.body || clear.disabled) pad.focus();
  }

  const at = (event) => {
    const spot = new DOMPoint(event.clientX, event.clientY).matrixTransform(drawing.getScreenCTM().inverse());
    return [Math.round(Math.min(WIDE, Math.max(0, spot.x))), Math.round(Math.min(HIGH, Math.max(0, spot.y)))];
  };
  on(pad, 'pointerdown', (event) => {
    pen ||= event.pointerType === 'pen';
    if (points || locked(input) || event.button !== 0 || (pen && event.pointerType === 'touch')) return;
    event.preventDefault();
    pad.focus({ preventScroll: true });
    pad.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    points = [at(event)];
    lines.append(svg('path', { d: path(points) }));
    box.removeAttribute('data-empty');
  });
  on(pad, 'pointermove', (event) => {
    if (!points || event.pointerId !== pointer) return;
    const moves = event.getCoalescedEvents?.() || [];
    for (const one of moves.length ? moves : [event]) {
      const next = at(one);
      const last = points.at(-1);
      if (Math.hypot(next[0] - last[0], next[1] - last[1]) >= 3) points.push(next);
    }
    lines.lastChild.setAttribute('d', path(points));
  });
  const lift = (event) => {
    if (!points || event.pointerId !== pointer) return;
    const done = points;
    points = null;
    // A very long signature is made coarser rather than cut off.
    const used = strokes.join('').length;
    let d = path(done);
    for (let gap = 6; used + d.length > most && gap <= 48; gap *= 2) d = path(thin(done, gap));
    if (used + d.length > most) {
      paintLines();
      status.textContent = t('sigFull');
      return buttons();
    }
    history.push(strokes);
    if (history.length > 200) history.shift();
    strokes = [...strokes, d];
    lines.lastChild.setAttribute('d', d);
    save();
    status.textContent = t('sigSigned');
  };
  on(pad, 'pointerup', lift);
  on(pad, 'pointercancel', lift);
  on(pad, 'lostpointercapture', lift);
  on(pad, 'keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      choose('type', true);
    } else if (event.key === 'Delete' || event.key === 'Backspace' || (event.key.toLowerCase() === 'z' && (event.ctrlKey || event.metaKey))) {
      event.preventDefault();
      back();
    }
  });
  on(input, 'input', () => {
    if (mode !== 'type') return;
    typed = input.value;
    if (kind) kind.value = typed ? 'typed' : '';
    if (picture) picture.value = image();
    buttons();
  });
  on(input, 'change', () => {
    if (mode === 'type') input.dispatchEvent(new CustomEvent('wui:signature', { bubbles: true, detail: { kind: typed ? 'typed' : '', value: typed } }));
  });
  on(input, 'focus', () => mode === 'draw' && pad.focus()); // its label, or the browser's "please fill in"
  on(input, 'wui:refresh', () => {
    const value = input.value;
    history.length = 0;
    if (!value) {
      strokes = [];
      typed = '';
    } else if (PATH.test(value)) strokes = value.match(/M[^M]*/g);
    else typed = value;
    paintLines();
    choose(value && !PATH.test(value) ? 'type' : value ? 'draw' : mode);
  });
  if (input.form) on(input.form, 'reset', () => setTimeout(() => {
    strokes = PATH.test(first) ? first.match(/M[^M]*/g) : [];
    typed = PATH.test(first) ? '' : first;
    history.length = 0;
    paintLines();
    choose(mode);
  }));
  watchState(input, () => buttons(), stop.signal);
  paintLines();
  choose(mode);
  return () => {
    stop.abort();
    input.classList.remove('wui-signature-value');
    input.removeAttribute('aria-hidden');
    for (const [key, value] of Object.entries(before)) {
      if (value === null) input.removeAttribute(key);
      else input.setAttribute(key, value);
    }
    if (box.contains(input)) box.replaceWith(input);
    else box.remove();
  };
}
