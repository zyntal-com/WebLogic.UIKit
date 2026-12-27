/**
 * Switches a class or an attribute on and off:
 * <button data-wui="toggler" data-wui-target="#list" data-wui-class="wui-table-banded">.
 */
import { fire, got, keep, forget, targets } from './component.js';
import { id } from './dom.js';

// Only what changes how something looks or what it says about itself: nothing that loads, sends, runs or unlocks.
const ALLOWED = /^(class|hidden|disabled|open|inert|readonly|aria-[a-z]+|data-(?!wui)[\w.-]+)$/;

export function toggler(trigger, options = {}) {
  const had = got(trigger, 'toggler');
  if (had) return had;
  const attribute = (options.attribute ?? trigger.dataset.wuiAttribute ?? 'class').toLowerCase();
  const value = options.value ?? trigger.dataset.wuiValue ?? (attribute === 'class' ? trigger.dataset.wuiClass : null) ?? null;
  const all = () => (trigger.dataset.wuiTarget ? targets(trigger) : [trigger]);
  const names = () => String(value ?? '').split(/\s+/).filter(Boolean);
  const flips = attribute.startsWith('aria-') && value === null; // aria-* says "true" or "false"
  const isOn = (one) => {
    if (attribute === 'class') return names().length > 0 && names().every((name) => one.classList.contains(name));
    return flips ? one.getAttribute(attribute) === 'true' : one.hasAttribute(attribute);
  };
  const pressed = trigger.hasAttribute('aria-pressed');
  function mark() {
    const list = all();
    if (trigger.dataset.wuiTarget && list.length) trigger.setAttribute('aria-controls', list.map((one) => (one.id ||= id('toggled'))).join(' '));
    if (pressed && list.length) trigger.setAttribute('aria-pressed', String(isOn(list[0])));
  }

  function toggle(force) {
    if (!ALLOWED.test(attribute)) {
      console.warn(`wui: a toggler never switches "${attribute}".`, trigger);
      return false;
    }
    if (attribute === 'class' && !names().length) return false;
    const list = all();
    const detail = { kind: 'toggler', targets: list, attribute, value };
    if (!list.length || !fire(trigger, 'toggle', detail, true)) return false;
    for (const one of list) {
      const on = force ?? !isOn(one);
      if (attribute === 'class') names().forEach((name) => one.classList.toggle(name, on));
      else if (flips) one.setAttribute(attribute, String(on));
      else if (on) one.setAttribute(attribute, value ?? '');
      else one.removeAttribute(attribute);
    }
    // A button that was itself switched off keeps its own state.
    mark();
    fire(trigger, 'toggled', detail);
    return true;
  }

  mark();
  return keep(trigger, 'toggler', { element: trigger, toggle, dispose: () => forget(trigger, 'toggler') });
}
