/**
 * data-wui="drawer" on a <dialog class="wui-dialog wui-drawer wui-drawer-lg">: from that width on it is an ordinary
 * part of the page, under it a drawer. The sizes are those of the grid: sm, md, lg, xl, 2xl.
 */
import { overlay } from '../shared/overlay.js';

const WIDTHS = { sm: '36rem', md: '48rem', lg: '64rem', xl: '80rem', '2xl': '96rem' };

export function start(dialog) {
  const at = Object.keys(WIDTHS).find((name) => dialog.classList.contains(`wui-drawer-${name}`));
  if (!at) return;
  const wide = matchMedia(`(width >= ${WIDTHS[at]})`);
  const role = dialog.getAttribute('role');
  const set = () => {
    if (wide.matches && dialog.open) overlay(dialog).hide();
    // As part of the page it is no window.
    if (wide.matches && !dialog.open) dialog.setAttribute('role', 'group');
    else if (role === null) dialog.removeAttribute('role');
    else dialog.setAttribute('role', role);
  };
  set();
  const stop = new AbortController();
  // Crossing the width is no opening or closing: without this it moves out of the page, which scrolls sideways meanwhile.
  const own = dialog.classList.contains('wui-instant');
  wide.addEventListener('change', () => {
    dialog.classList.add('wui-instant');
    set();
    requestAnimationFrame(() => requestAnimationFrame(() => dialog.classList.toggle('wui-instant', own)));
  }, { signal: stop.signal });
  return () => stop.abort();
}
