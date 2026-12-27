/** Shows and hides anything with the class wui-collapse, downwards or (wui-across) sideways. */
import { fire, got, keep, forget, targets } from './component.js';
import { id } from './dom.js';

const still = matchMedia('(prefers-reduced-motion: reduce)');
const TRIGGERS = '[data-wui="collapse"]';

/** Every trigger says whether something it points at is open. */
export function mark(triggers = document.querySelectorAll(TRIGGERS)) {
  for (const trigger of triggers) {
    const panels = targets(trigger).filter((one) => one.matches('.wui-collapse'));
    if (!panels.length) continue;
    panels.forEach((panel) => { panel.id ||= id('collapse'); });
    trigger.setAttribute('aria-controls', panels.map((panel) => panel.id).join(' '));
    trigger.setAttribute('aria-expanded', String(panels.some((panel) => got(panel, 'collapse')?.isShown ?? panel.classList.contains('wui-open'))));
  }
}

export function collapse(panel, options = {}) {
  const had = got(panel, 'collapse');
  if (had) return had;
  let open = panel.classList.contains('wui-open');
  let moving = null;

  function move(show) {
    const side = panel.classList.contains('wui-across') ? 'width' : 'height';
    const now = panel.classList.contains('wui-open') ? panel.getBoundingClientRect()[side] : 0;
    moving?.cancel();
    panel.classList.add('wui-open');
    const full = panel.getBoundingClientRect()[side];
    const instant = still.matches || panel.classList.contains('wui-instant') || !panel.getClientRects().length;
    const end = () => {
      panel.classList.remove('wui-moving');
      if (!show) panel.classList.remove('wui-open');
      fire(panel, show ? 'shown' : 'hidden', { kind: 'collapse' });
      return true;
    };
    if (instant) {
      moving = null;
      return Promise.resolve(end());
    }
    panel.classList.add('wui-moving');
    const run = panel.animate({ [side]: [`${now}px`, `${show ? full : 0}px`] }, { duration: 220, easing: 'ease', fill: 'forwards' });
    moving = run;
    return run.finished.then(() => {
      moving = null;
      const done = end();
      run.cancel(); // after the class is gone, so it never jumps back
      return done;
    }, () => false); // turned round on the way
  }

  function set(show) {
    if (open === show || !fire(panel, show ? 'show' : 'hide', { kind: 'collapse' }, true)) return Promise.resolve(false);
    const group = show && (options.group ?? panel.dataset.wuiGroup);
    if (group) {
      for (const other of document.querySelector(group)?.querySelectorAll('.wui-collapse.wui-open') ?? []) {
        if (other !== panel && !other.contains(panel) && !panel.contains(other) && other.dataset.wuiGroup === panel.dataset.wuiGroup) collapse(other).hide();
      }
    }
    open = show;
    const done = move(show);
    mark();
    return done;
  }

  return keep(panel, 'collapse', {
    element: panel,
    get isShown() { return open; },
    show: () => set(true),
    hide: () => set(false),
    toggle: () => set(!open),
    dispose() {
      moving?.cancel();
      panel.classList.remove('wui-moving');
      panel.classList.toggle('wui-open', open);
      forget(panel, 'collapse');
    }
  });
}

/** data-wui-hash on a collapse: the address "#its-id" opens it. */
function fromAddress() {
  const at = document.getElementById(location.hash.slice(1));
  const panel = at?.closest('.wui-collapse[data-wui-hash]');
  if (panel) collapse(panel).show();
}
addEventListener('hashchange', fromAddress);
document.addEventListener('wui:ready', fromAddress);
