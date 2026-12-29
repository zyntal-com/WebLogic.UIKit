/**
 * data-wui="knob" on a number field: a wheel without an end. Each notch (15 degrees) is one step; min and max stop it when the
 * field has them. Sends "wui:turn" with detail.what "right" or "left" for things that only care about the direction, also
 * for a value changed by the arrow keys or typed.
 */
import { h, keepDrawn, locked, watchState } from '../shared/dom.js';
import { report } from '../shared/report.js';
import { language } from '../shared/text.js';
import { hold, nameOf, point, svg, wrap } from '../shared/wrap.js';

const NOTCH = 15;

export function start(element) {
  const made = wrap(element, 'input[type="number"]', 'wui-knob');
  if (!made) return;
  const { box, control: input } = made;
  const wheel = svg('g', { class: 'wheel' }, svg('circle', { cx: 50, cy: 50, r: 34, class: 'body' }), ...Array.from({ length: 24 }, (_, i) => { const [a, b] = [point(i * 15, 33), point(i * 15, 29)]; return svg('path', { d: `M${a}L${b}`, class: 'rib' }); }), svg('circle', { cx: 50, cy: 24, r: 3, class: 'dot' }));
  const view = svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }, svg('circle', { cx: 50, cy: 50, r: 44, class: 'ring' }), wheel);
  const text = h('div', { class: 'wui-knob-text', 'aria-hidden': 'true' }, h('strong', {}), h('small', {}, nameOf(input)));
  box.append(view, text);
  let turned = 0;
  let from = null;
  let rest = 0;
  let before = '';
  let said = input.value; // the value the last turn was told about, or the one before somebody's edit
  let typed = null; // what somebody's edit has made of it, until its "change"
  const show = () => wheel.style.setProperty('transform', `rotate(${turned}deg)`);
  function step(by) {
    const old = input.value;
    if (input.step === 'any') input.value = String((Number(old) || 0) + by);
    else input.stepUp(by);
    if (input.value === old) return false;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    turn(by);
    return true;
  }
  function turn(by) {
    said = input.value;
    report(input, 'turn', by > 0 ? 'right' : 'left', { value: Number(input.value) });
  }
  const angle = (event) => {
    const at = view.getBoundingClientRect();
    return (Math.atan2(event.clientX - at.x - at.width / 2, -(event.clientY - at.y - at.height / 2)) * 180) / Math.PI;
  };
  const draw = () => {
    text.firstChild.textContent = input.value === '' ? '–' : Number(input.value).toLocaleString(language()) + (input.dataset.unit || '');
    box.toggleAttribute('data-off', locked(input));
  };
  const stop = new AbortController();
  const on = (target, type, handler, more = {}) => target.addEventListener(type, handler, { signal: stop.signal, ...more });
  const change = () => input.dispatchEvent(new Event('change', { bubbles: true }));
  on(view, 'pointerdown', (event) => {
    if (event.button !== 0 || locked(input)) return;
    event.preventDefault();
    input.focus({ preventScroll: true });
    from = angle(event);
    rest = 0;
    before = input.value;
    view.setPointerCapture(event.pointerId);
    hold(box, true);
  });
  on(view, 'pointermove', (event) => {
    if (from === null) return;
    const now = angle(event);
    rest += ((now - from + 540) % 360) - 180;
    from = now;
    while (Math.abs(rest) >= NOTCH - 0.01) {
      const by = Math.sign(rest);
      rest -= by * NOTCH;
      if (step(by)) turned += by * NOTCH;
      show();
    }
  });
  on(view, 'lostpointercapture', () => {
    from = null;
    if (input.value !== before) change();
    hold(box, false);
  });
  // The wheel of a mouse turns it too, but only once it has been chosen: a page must not get stuck on it.
  let calm = 0;
  on(view, 'wheel', (event) => {
    if (document.activeElement !== input || locked(input)) return;
    event.preventDefault();
    const by = event.deltaY < 0 ? 1 : -1;
    if (step(by)) turned += by * NOTCH;
    show();
    clearTimeout(calm);
    calm = setTimeout(change, 300);
  }, { passive: false });
  on(input, 'input', draw);
  // The keys and typing are the browser's own: only its "change" tells of them, and a script's is not a turn.
  on(input, 'focus', () => (said = input.value));
  // A script or a form's reset may have set it since: just before a key or a press, that is where a turn starts from.
  const mark = () => {
    if (input.value !== typed) said = input.value;
  };
  on(input, 'keydown', mark);
  on(input, 'pointerdown', mark);
  on(input, 'input', (event) => {
    if (event.isTrusted) typed = input.value;
  });
  on(input, 'change', (event) => {
    typed = null;
    if (!event.isTrusted || input.value === '') return;
    const by = Number(input.value) - Number(said);
    if (by) turn(by);
  });
  watchState(input, draw, stop.signal);
  keepDrawn(element, input, draw, stop.signal);
  return () => {
    stop.abort();
    clearTimeout(calm);
    view.remove();
    text.remove();
    made.unwrap();
  };
}
