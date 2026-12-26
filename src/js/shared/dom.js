/** Small DOM helpers. Text only ever becomes text; nothing here parses HTML. */
export function h(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === null || value === undefined || value === false) continue;
    if (name === 'on') for (const [type, handler] of Object.entries(value)) node.addEventListener(type, handler);
    else node.setAttribute(name, value === true ? '' : String(value));
  }
  node.append(...children.flat(3).filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

let count = 0;
export const id = (prefix) => `wui-${prefix}-${++count}`;

/** Sets a control's value the way a person would: listeners and WebLogic's validation hear about it. */
export function change(control, value) {
  if (control.value === value) return;
  control.value = value;
  control.dispatchEvent(new Event('input', { bubbles: true }));
  control.dispatchEvent(new Event('change', { bubbles: true }));
}

/**
 * Puts a popover next to its button; call the returned function when another button opens the same popover.
 * Browsers without anchor positioning keep the panel at the bottom of the screen.
 */
export function anchor(button, panel) {
  if (!CSS.supports('position-area: block-end')) return () => {};
  const name = button.style.getPropertyValue('anchor-name') || '--' + id('anchor');
  button.style.setProperty('anchor-name', name);
  const place = () => panel.style.setProperty('position-anchor', name);
  place();
  return place;
}

/** Notes on which side of its parent a level has opened, so deeper ones go on that way (see _menus.scss). */
export function noteSide(list, parent) {
  const [here, there] = [list.getBoundingClientRect(), parent.getBoundingClientRect()];
  const left = here.x + here.width / 2 < there.x + there.width / 2;
  if (left !== (getComputedStyle(list).direction === 'rtl')) list.dataset.side = 'start';
  else delete list.dataset.side;
}

/** What a pull goes over, also when the hand is faster than the browser's events: visit(x, y) every few pixels of the way. */
export function follow(visit) {
  let last = null;
  return {
    begin: ({ clientX, clientY }) => { last = [clientX, clientY]; },
    move({ clientX, clientY }) {
      const [x, y] = last || [clientX, clientY];
      const steps = Math.max(1, Math.ceil(Math.hypot(clientX - x, clientY - y) / 8));
      for (let i = 1; i <= steps; i++) visit(x + ((clientX - x) * i) / steps, y + ((clientY - y) * i) / steps);
      last = [clientX, clientY];
    }
  };
}

/** Closes a popover once the focus has gone on to something else on the page. */
export function closeOnLeave(panel, button, signal) {
  panel.addEventListener('focusout', ({ relatedTarget }) => {
    if (relatedTarget && !panel.contains(relatedTarget) && relatedTarget !== button && panel.matches(':popover-open')) panel.hidePopover();
  }, { signal });
}

/** Draws now, after the form's reset and after wui.refresh(). */
export function keepDrawn(element, control, draw, signal) {
  element.addEventListener('wui:refresh', () => draw(), { signal });
  control?.form?.addEventListener('reset', () => setTimeout(draw), { signal });
  draw();
}

/** Runs when a control becomes disabled, read-only or gets other limits. */
export function watchState(control, run, signal) {
  const observer = new MutationObserver(run);
  observer.observe(control, { attributes: true, attributeFilter: ['disabled', 'readonly', 'min', 'max', 'step', 'required', 'aria-invalid', 'aria-describedby'] });
  // A fieldset around it switches it off as well.
  for (let set = control.closest('fieldset'); set; set = set.parentElement.closest('fieldset')) observer.observe(set, { attributes: true, attributeFilter: ['disabled'] });
  signal.addEventListener('abort', () => observer.disconnect());
}
export const locked = (control) => control.matches(':disabled') || control.readOnly === true;

/** The element a "#name" link points to; the address may be percent-encoded. */
export function target(link) {
  const name = link.hash.slice(1);
  try {
    return document.getElementById(decodeURIComponent(name));
  } catch {
    return document.getElementById(name);
  }
}

/** Moves the focus through items with the arrow keys, Home and End. Returns true when the key was used. */
export function rove(event, items, { horizontal = false } = {}) {
  const rtl = horizontal && getComputedStyle(event.currentTarget).direction === 'rtl';
  const [next, previous] = horizontal ? (rtl ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft']) : ['ArrowDown', 'ArrowUp'];
  const at = items.indexOf(document.activeElement);
  const to = { [next]: (at + 1) % items.length, [previous]: (at - 1 + items.length) % items.length, Home: 0, End: items.length - 1 }[event.key];
  if (to === undefined || items.length === 0) return false;
  event.preventDefault();
  items[to].focus();
  return true;
}
