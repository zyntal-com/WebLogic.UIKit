/** wui.get and wui.use: one way to reach whatever opens and closes. */
import { accordion } from './accordion.js';
import { alert } from './alert.js';
import { carousel } from './carousel.js';
import { collapse } from './collapse.js';
import { find, got } from './component.js';
import { overlay } from './overlay.js';
import { fit } from './fit.js';
import { popover, tooltip } from './popover.js';
import { spy } from './spy.js';
import { tab } from './tabs.js';
import { toast } from './toast.js';
import { toggler } from './toggler.js';

function kindOf(element) {
  if (element.localName === 'dialog') return element.classList.contains('wui-drawer') ? 'drawer' : 'dialog';
  if (element.classList.contains('wui-collapse')) return 'collapse';
  if (element.classList.contains('wui-toast')) return 'toast';
  if (element.classList.contains('wui-alert') || element.classList.contains('wui-chip')) return 'alert';
  if (element.classList.contains('wui-accordion')) return 'accordion';
  if (element.classList.contains('wui-tab')) return 'tab';
  return { tip: 'tooltip', popover: 'popover', menu: 'menu', dropdown: 'menu', toggler: 'toggler', carousel: 'carousel', spy: 'spy', fit: 'fit', range: 'range', calendar: 'calendar', pick: 'pick', password: 'password', code: 'code' }[element.dataset.wui] ?? null;
}

export function get(target, kind) {
  const element = find(target);
  return element ? got(element, kind ?? kindOf(element)) : null;
}

/**
 * Some are built by their behaviour, which starts a moment after the page: until then their calls wait and answer with a
 * promise. A button that never gets one (nothing to open) answers undefined instead of waiting for ever.
 */
const LATER = {
  menu: ['show', 'hide', 'toggle', 'update'],
  range: ['update', 'set'],
  calendar: ['show', 'hide', 'toggle', 'update', 'getSelectedDates', 'setSelectedDates'],
  pick: ['show', 'hide', 'toggle', 'update', 'focus', 'getValues', 'add', 'remove', 'clear'],
  password: ['update', 'getStrength', 'evaluate'],
  code: ['update', 'getValue', 'setValue', 'clear', 'focus']
};
const BEHAVIOUR = { menu: ['menu', 'dropdown'], range: ['range'], calendar: ['calendar'], pick: ['pick'], password: ['password'], code: ['code'] };

function later(element, kind) {
  if (!BEHAVIOUR[kind].includes(element.dataset.wui)) return null;
  const when = () => new Promise((resolve) => {
    let tries = 0;
    const look = () => {
      const made = got(element, kind);
      if (made || !element.isConnected || element.dataset.wuiReady === '' || ++tries > 600) resolve(made);
      else requestAnimationFrame(look);
    };
    look();
  });
  const calls = Object.fromEntries(LATER[kind].map((name) => [name, (...given) => when().then((made) => made?.[name](...given))]));
  return Object.freeze({ element, get isShown() { return got(element, kind)?.isShown ?? false; }, ...calls });
}
const waiting = Object.fromEntries(Object.keys(LATER).map((kind) => [kind, (element) => later(element, kind)]));

const MAKE = { collapse, dialog: overlay, drawer: overlay, popover, tooltip, toast, toggler, accordion, alert, carousel, spy, fit, tab, ...waiting };

/** wui.use(element), wui.use(element, 'popover'), wui.use(element, 'popover', { content: 'Hello' }). */
export function use(target, kind, options) {
  const element = find(target);
  if (!element) return null;
  const name = kind ?? kindOf(element);
  if (!Object.hasOwn(MAKE, name)) return null;
  return got(element, name) ?? MAKE[name](element, options);
}
