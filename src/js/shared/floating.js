/**
 * A panel next to a button (menus, popovers, tooltips): placed, opened and closed with events before and after.
 * The panel is a manual popover, so that every way of closing it can be refused.
 */
import { fire, settled } from './component.js';
import { anchor } from './dom.js';
import { keepInView, noteWhere, place } from './place.js';

const open = []; // the latest one answers Escape

export function floating(button, panel, { kind, placement = null, offset = null, autoClose = 'true', expanded = true, onShow, onHide }) {
  const before = panel.getAttribute('popover');
  panel.popover = 'manual';
  const at = anchor(button, panel);
  let shown = false;
  let watch = null;
  const detail = () => ({ kind, trigger: button, panel });
  const closesOutside = () => autoClose === 'true' || autoClose === 'outside';
  /** Inside: the panel, its button, and whatever was opened from within the panel. */
  const within = (node) => panel.contains(node) || button.contains(node) || open.some((other) => other.panel !== panel && panel.contains(other.button) && other.panel.contains(node));
  const self = {
    button,
    panel,
    get isShown() { return shown; },
    show() {
      if (shown || !panel.isConnected || !fire(button, 'show', detail(), true)) return Promise.resolve(false);
      place(panel, { placement, offset });
      at();
      if (!panel.matches(':popover-open')) panel.showPopover();
      shown = true;
      open.push(self);
      if (expanded) button.setAttribute('aria-expanded', 'true');
      panel.classList.remove('wui-overflows');
      noteWhere(panel, button);
      listen();
      onShow?.();
      return settled(panel).then(() => {
        if (shown) {
          keepInView(panel, button);
          noteWhere(panel, button);
        }
        fire(button, 'shown', detail());
        return true;
      });
    },
    hide() {
      if (!shown || !fire(button, 'hide', detail(), true)) return Promise.resolve(false);
      const inside = panel.contains(document.activeElement);
      down();
      if (panel.matches(':popover-open')) panel.hidePopover();
      if (inside) button.focus({ preventScroll: true });
      return settled(panel).then(() => {
        fire(button, 'hidden', detail());
        return true;
      });
    },
    toggle: () => (shown ? self.hide() : self.show()),
    update() {
      if (!shown) return;
      place(panel, { placement, offset });
      noteWhere(panel, button);
    },
    destroy() {
      down();
      if (panel.matches(':popover-open')) panel.hidePopover();
      panel.removeEventListener('toggle', gone);
      if (before === null) panel.removeAttribute('popover');
      else panel.setAttribute('popover', before);
      delete panel.dataset.wuiPlace;
      delete panel.dataset.wuiSide;
    }
  };

  function down() {
    if (!shown) return;
    shown = false;
    open.splice(open.indexOf(self), 1);
    watch?.abort();
    if (expanded) button.setAttribute('aria-expanded', 'false');
    onHide?.();
  }
  /** Closed by somebody else: the browser, or the site's own code. */
  function gone(event) {
    if (event.target !== panel || event.newState !== 'closed' || !shown || panel.matches(':popover-open')) return;
    down();
    fire(button, 'hidden', detail());
  }
  panel.addEventListener('toggle', gone);

  function listen() {
    watch = new AbortController();
    const { signal } = watch;
    const outside = (event) => closesOutside() && !within(event.target) && self.hide();
    document.addEventListener('pointerdown', outside, { capture: true, signal });
    document.addEventListener('focusin', outside, { signal });
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented || open.at(-1) !== self) return;
      // A submenu inside goes first; its own keys do that.
      if (panel.querySelector(':popover-open') && panel.contains(event.target) && event.target.closest('[popover]') !== panel) return;
      event.preventDefault(); // a window behind it stays open
      self.hide();
    }, { capture: true, signal });
    let frame = 0;
    const move = () => {
      cancelAnimationFrame(frame);
      // Two frames: the browser may move the panel to another side after the first.
      frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => shown && self.update()); });
    };
    addEventListener('resize', move, { signal });
    addEventListener('scroll', move, { capture: true, passive: true, signal });
  }
  return self;
}
