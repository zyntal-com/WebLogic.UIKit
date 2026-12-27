/**
 * What the parts that open and close have in common: one instance per element and kind, events before and after
 * (wui:show, wui:shown, wui:hide, wui:hidden), and promises that resolve when the movement is over.
 */
const made = new WeakMap();

export const got = (element, kind) => made.get(element)?.get(kind) ?? null;

export function keep(element, kind, instance) {
  if (!made.has(element)) made.set(element, new Map());
  made.get(element).set(kind, instance);
  return instance;
}
export const forget = (element, kind) => made.get(element)?.delete(kind);

/** False when a listener said preventDefault() to an event that can be cancelled. */
export const fire = (element, name, detail, cancelable = false) => element.dispatchEvent(new CustomEvent(`wui:${name}`, { bubbles: true, cancelable, detail }));

/** When the element's own movements (not those without an end) are over. */
export const settled = (element) => Promise.all(element.getAnimations().filter((one) => one.effect?.getComputedTiming().iterations !== Infinity)
  .map((one) => one.finished.catch(() => {}))).then(() => {});

/** An element from itself, an id, '#id' or a selector. */
export function find(target) {
  if (typeof target !== 'string') return target ?? null;
  return document.getElementById(target.replace(/^#/, '')) ?? document.querySelector(target);
}

/** Every element a trigger points at: data-wui-target, or a link's "#name". */
export function targets(trigger) {
  const selector = trigger.dataset.wuiTarget || (trigger.localName === 'a' && trigger.hash) || '';
  try {
    return selector ? [...document.querySelectorAll(selector)] : [];
  } catch {
    console.warn(`wui: "${selector}" is not a selector.`, trigger);
    return [];
  }
}
