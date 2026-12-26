/**
 * data-wui="slide" on a <select> with up to five options: all of them side by side, with a marker that is tapped or dragged
 * across. <option data-icon="sun" data-tone="warning">. The select keeps the value.
 */
import { h, keepDrawn, locked, rove, watchState } from '../shared/dom.js';
import { hold, nameOf, wrap } from '../shared/wrap.js';

export function start(element) {
  const made = wrap(element, 'select', 'wui-slide-choice');
  if (!made) return;
  const { box, control: select } = made;
  let options = [];
  let buttons = [];
  const marker = h('i', { 'aria-hidden': 'true' });
  const group = h('div', { role: 'radiogroup', 'aria-label': nameOf(select) }, marker);
  box.append(group);
  function build() {
    options = [...select.options];
    if (options.length > 5) console.warn('wui: a sliding choice is for up to five options; use data-wui="pick" for more.', select);
    buttons = options.map((option) => h('button', { type: 'button', role: 'radio', class: option.dataset.icon ? `wui-icon-${option.dataset.icon}` : null }, h('span', {}, option.label)));
    group.replaceChildren(marker, ...buttons);
    box.style.setProperty('--count', String(options.length));
  }
  build();
  const tab = select.tabIndex;
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');

  function choose(index) {
    if (index === select.selectedIndex || options[index]?.disabled || locked(select)) return draw();
    select.selectedIndex = index;
    draw();
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function draw() {
    const at = Math.max(0, select.selectedIndex);
    // The select is out of sight, so its errors and rules are said by what stands in for it.
    for (const name of ['aria-invalid', 'aria-describedby']) select.hasAttribute(name) ? group.setAttribute(name, select.getAttribute(name)) : group.removeAttribute(name);
    if (select.required) group.setAttribute('aria-required', 'true');
    else group.removeAttribute('aria-required');
    box.style.setProperty('--at', String(at));
    marker.className = options[at]?.dataset.tone ? `wui-${options[at].dataset.tone}` : '';
    buttons.forEach((button, i) => {
      button.setAttribute('aria-checked', String(i === select.selectedIndex));
      button.tabIndex = i === at ? 0 : -1;
      button.disabled = locked(select) || options[i].disabled;
    });
  }

  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  const place = (event) => {
    const at = group.getBoundingClientRect();
    const share = (event.clientX - at.x) / at.width;
    return (getComputedStyle(group).direction === 'rtl' ? 1 - share : share) * options.length - 0.5;
  };
  let from = null;
  let dragged = false;
  on(group, 'pointerdown', (event) => {
    if (event.button !== 0 || locked(select)) return;
    from = event.clientX;
    dragged = false;
  });
  on(group, 'pointermove', (event) => {
    if (from === null) return;
    if (event.buttons === 0) { // let go somewhere else
      from = null;
      return;
    }
    if (!dragged && Math.abs(event.clientX - from) < 6) return;
    if (!dragged) {
      dragged = true;
      group.setPointerCapture(event.pointerId);
      hold(box, true);
    }
    box.style.setProperty('--at', String(Math.min(options.length - 1, Math.max(0, place(event)))));
  });
  const end = (event) => {
    if (from === null) return;
    from = null;
    if (!dragged) return;
    hold(box, false);
    if (event.type === 'pointerup') choose(Math.min(options.length - 1, Math.max(0, Math.round(place(event)))));
    else draw();
  };
  on(group, 'pointerup', end);
  on(group, 'pointercancel', end);
  on(group, 'click', (event) => {
    if (dragged) dragged = false; // the drag has chosen already
    else if (event.target.closest('button')) choose(buttons.indexOf(event.target.closest('button')));
  });
  on(group, 'keydown', (event) => {
    const open = buttons.filter((one) => !one.disabled);
    if (rove(event, open, { horizontal: true }) || rove(event, open)) choose(buttons.indexOf(document.activeElement));
  });
  on(select, 'focus', () => buttons[Math.max(0, select.selectedIndex)]?.focus());
  on(select, 'change', draw);
  watchState(select, draw, stop.signal);
  const other = new MutationObserver(() => { build(); draw(); });
  other.observe(select, { childList: true, subtree: true });
  keepDrawn(element, select, draw, stop.signal);
  return () => {
    stop.abort();
    other.disconnect();
    group.remove();
    select.tabIndex = tab;
    select.removeAttribute('aria-hidden');
    made.unwrap();
  };
}
