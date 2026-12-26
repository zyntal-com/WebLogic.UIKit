/**
 * data-wui="press" on a button that knows how it was pressed: "single", "double", "triple", "hold" and, after a hold, "release".
 * Sends "wui:press" with detail.what, and { name: what } to data-to. data-wui="run" is on only while it is held: "start" and
 * "stop"; it stops by itself when the finger slips, the window loses focus or the page is left.
 */
import { report } from '../shared/report.js';
import { classes } from '../shared/wrap.js';

const HOLD = 550;
const NEXT = 320; // how long a second press may take

export function start(button) {
  const run = button.dataset.wui === 'run';
  const undo = classes(button, 'wui-press');
  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  let count = 0;
  let timer = 0;
  let held = false;
  let down = false;
  const tell = (what) => {
    button.dataset.what = what;
    report(button, run ? 'run' : 'press', what);
  };
  function begin() {
    if (down || button.disabled) return;
    down = true;
    button.dataset.down = '';
    clearTimeout(timer);
    if (run) return tell('start');
    held = false;
    timer = setTimeout(() => {
      held = true;
      count = 0;
      tell('hold');
    }, HOLD);
  }
  function end() {
    if (!down) return;
    down = false;
    delete button.dataset.down;
    clearTimeout(timer);
    if (run) return tell('stop');
    if (held) return tell('release');
    count = Math.min(3, count + 1);
    const settle = () => {
      const what = ['single', 'double', 'triple'][count - 1];
      count = 0;
      tell(what);
    };
    if (count === 3) settle();
    else timer = setTimeout(settle, NEXT);
  }
  on(button, 'pointerdown', (event) => {
    if (event.button !== 0) return;
    button.setPointerCapture(event.pointerId);
    begin();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) on(button, type, end);
  on(button, 'keydown', (event) => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    if (!event.repeat) begin();
  });
  on(button, 'keyup', (event) => (event.key === ' ' || event.key === 'Enter') && end());
  on(button, 'contextmenu', (event) => event.preventDefault()); // a long touch is a hold here
  // A click without a press comes from a screen reader: one press, or for "run" on and off in turn.
  on(button, 'click', (event) => {
    if (event.detail !== 0 || down) return;
    if (!run) return tell('single');
    if (button.dataset.what === 'start') tell('stop');
    else tell('start');
  });
  on(window, 'blur', end);
  on(window, 'pagehide', end);
  on(document, 'visibilitychange', () => document.hidden && end());
  return () => {
    end();
    clearTimeout(timer);
    stop.abort();
    undo();
  };
}
