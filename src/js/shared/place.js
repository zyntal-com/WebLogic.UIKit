/**
 * Where a panel stands next to its button: "bottom-start", and from a width on something else:
 * "bottom md:end lg:end-start". The stylesheet does the placing; this picks the word and notes the side it got.
 */
const WIDTHS = { sm: '36rem', md: '48rem', lg: '64rem', xl: '80rem', '2xl': '96rem' };

export function place(panel, { placement, offset }) {
  let chosen = '';
  let best = -1;
  for (const word of String(placement ?? '').split(/\s+/).filter(Boolean)) {
    const [at, value] = word.includes(':') ? word.split(':') : ['', word];
    const rank = at ? Object.keys(WIDTHS).indexOf(at) + 1 : 0;
    if (rank >= best && (!at || (Object.hasOwn(WIDTHS, at) && matchMedia(`(width >= ${WIDTHS[at]})`).matches))) {
      chosen = value;
      best = rank;
    }
  }
  if (chosen) panel.dataset.wuiPlace = chosen;
  else delete panel.dataset.wuiPlace;
  if (offset !== null && offset !== undefined && offset !== '') {
    const [away, along = 0] = String(offset).split(',').map(Number);
    panel.style.setProperty('--wui-offset', `${away || 0}px`);
    panel.style.setProperty('--wui-skid', `${along || 0}px`);
  }
}

/** A panel taller than the room on either side of its button stands in the middle of the screen and scrolls inside. */
export function keepInView(panel, button) {
  panel.classList.remove('wui-overflows');
  // A button that is scrolled out of sight takes its panel with it; that is not a lack of room.
  const by = button?.getBoundingClientRect();
  if (by && (by.bottom < 0 || by.top > innerHeight)) return;
  const box = panel.getBoundingClientRect();
  if (box.height && (box.top < -1 || box.bottom > innerHeight + 1 || box.left < -1 || box.right > document.documentElement.clientWidth + 1)) panel.classList.add('wui-overflows');
}

/** Which side of the button the panel came to stand on, and where along it an arrow points. */
export function noteWhere(panel, button) {
  const [a, b] = [panel.getBoundingClientRect(), button.getBoundingClientRect()];
  const side = a.top >= b.bottom - 1 ? 'bottom' : a.bottom <= b.top + 1 ? 'top' : a.right <= b.left + 1 ? 'left' : a.left >= b.right - 1 ? 'right' : '';
  if (!side) return void delete panel.dataset.wuiSide;
  panel.dataset.wuiSide = side;
  const across = side === 'top' || side === 'bottom';
  const middle = across ? b.left + b.width / 2 - a.left : b.top + b.height / 2 - a.top;
  panel.style.setProperty('--wui-arrow-at', `${Math.round(Math.min(Math.max(middle, 14), (across ? a.width : a.height) - 14))}px`);
}
