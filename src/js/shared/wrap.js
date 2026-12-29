/**
 * Lets data-wui stand on the control itself: <input type="range" data-wui="dial">. The script makes the box around it.
 * Written around a box (<div data-wui="…"><input></div>, as WebLogic's forms do) it uses that box.
 */
import { h } from './dom.js';

export function wrap(element, selector, className) {
  if (!element.matches(selector)) {
    const control = element.querySelector(selector);
    if (!control) return null;
    const added = className.split(' ').filter((name) => !element.classList.contains(name));
    element.classList.add(...added);
    return { box: element, control, unwrap: () => element.classList.remove(...added) };
  }
  const box = h('div', { class: className, 'data-wui-size': element.dataset.wuiSize });
  element.replaceWith(box);
  box.append(element);
  return { box, control: element, unwrap() {
    if (box.contains(element)) box.replaceWith(element);
    // Somebody took the control out, or put another one in its place: that stays, and only our box goes.
    else box.replaceWith(...box.childNodes);
  } };
}

/** Adds a class for as long as the behaviour lives; returns the undo. */
export function classes(element, ...names) {
  const added = names.filter((name) => name && !element.classList.contains(name));
  element.classList.add(...added);
  return () => element.classList.remove(...added);
}

/** A label's words, without what is only for the eye (the * of a required field). */
const words = (label) => label && [...label.childNodes].filter((one) => !(one.nodeType === 1 && one.getAttribute('aria-hidden') === 'true')).map((one) => one.textContent).join('').trim();
/** What a control is called, for the parts the script adds. */
export const nameOf = (control) => control.getAttribute('aria-label') || words(control.labels?.[0]) || control.name || '';

/** While somebody holds a control, live values wait. */
export function hold(element, on) {
  if (on) element.dataset.wuiBusy = '';
  else {
    delete element.dataset.wuiBusy;
    element.dispatchEvent(new CustomEvent('wui:release', { bubbles: true }));
  }
}

const SVG = 'http://www.w3.org/2000/svg';
export function svg(tag, attributes, ...children) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  node.append(...children);
  return node;
}

/** A point on a circle in a 100 × 100 picture; 0 degrees is at the top, clockwise. */
export const point = (degrees, radius) => {
  const angle = ((degrees - 90) * Math.PI) / 180;
  return [50 + radius * Math.cos(angle), 50 + radius * Math.sin(angle)].map((n) => Number(n.toFixed(2)));
};

/** An open ring of `sweep` degrees with the gap at the bottom; its length counts as 100. */
export function arc(sweep, radius, className) {
  const [from, to] = [point(-sweep / 2, radius), point(sweep / 2, radius)];
  return svg('path', { d: `M${from} A${radius} ${radius} 0 ${sweep > 180 ? 1 : 0} 1 ${to}`, pathLength: 100, class: className });
}
export const fillArc = (path, share) => path.setAttribute('stroke-dasharray', `${(share * 100).toFixed(2)} 200`);
