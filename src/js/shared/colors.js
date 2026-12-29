/**
 * data-wui-colors: a colour that follows the value, such as blue to red for heat. On a control, a meter, a reading, a number or
 * any element with a value, whatever draws it.
 *
 *   <input type="range" data-wui="dial" min="10" max="30" data-wui-colors="heat">
 *   <output data-wui="reading" data-value="21.4" data-min="10" data-max="30" data-wui-colors="heat">Living room</output>
 *   <table data-wui-colors="load" data-items="td[data-value]">
 *
 * heat      cold blue to hot red             cool   the other way
 * good      red (low) to green (high)        load   green (low) to red (high)
 * water     pale to deep blue                spectrum  the rainbow
 * or your own stops, by name (cold mild warm hot success warning danger info accent second neutral):
 *   "cold success hot"          spread evenly
 *   "18:cold 21:success 26:hot" at these values
 * The range comes from the control's min and max, or data-min and data-max (0 to 100). data-items colours every match inside
 * by its own value (data-value or its text). The colour is never the only thing that says it: the value stands there too.
 */
const NAMED = {
  heat: 'cold mild warm hot', cool: 'hot warm mild cold', good: 'danger warning success', load: 'success warning danger',
  water: 'mist cold deep', spectrum: 'hot warm sun success cold violet'
};
const COLOUR = /^(cold|mild|warm|hot|sun|violet|mist|deep|success|warning|danger|info|accent|second|neutral)$/;
const BOXES = '.wui-dial, .wui-fader, .wui-gauge, .wui-level, .wui-knob, .wui-bars, .wui-zones, .wui-mover, .wui-tile, .wui-counter';
const paintColour = (word) => (word === 'neutral' ? 'var(--wui-muted)' : `var(--wui-${word})`);

/** The stops as [share 0 to 1, colour]; positions given as values are placed in the range. */
export function stops(text, min = 0, max = 100) {
  const words = ((Object.hasOwn(NAMED, text) ? NAMED[text] : text) || '').split(/\s+/).filter(Boolean);
  const list = words.map((word) => {
    const [a, b] = word.split(':');
    return b === undefined ? [null, a] : [(Number(a) - min) / (max - min || 1), b];
  }).filter(([, colour]) => COLOUR.test(colour));
  return list.map(([share, colour], i) => [share ?? (list.length > 1 ? i / (list.length - 1) : 0), paintColour(colour)]);
}

/** The colour at a share of the way, mixed from the two stops around it. */
export function colourAt(list, share) {
  if (list.length === 0) return null;
  const after = list.findIndex(([at]) => at >= share);
  if (after === 0) return list[0][1];
  if (after < 0) return list.at(-1)[1];
  const [[a, from], [b, to]] = [list[after - 1], list[after]];
  return `color-mix(in oklab, ${from}, ${to} ${Math.round(((share - a) / (b - a || 1)) * 100)}%)`;
}

const number = (text) => {
  if (text === undefined || text === null || text === '') return null;
  const value = typeof text === 'number' ? text : Number(String(text).replace(/[^\d.,-]/g, '').replace(/,(?=\d{3}\b)/g, '').replace(',', '.'));
  return Number.isFinite(value) && /\d/.test(String(text)) ? value : null;
};

function read(element) {
  const control = element.matches('input, select, meter, progress') ? element : element.querySelector(':scope input[type="range"], :scope input[type="number"], :scope > meter, :scope > progress');
  const value = control ? control.value : element.dataset.wuiValue ?? element.dataset.value ?? element.textContent;
  const bound = (name, fallback) => number(element.dataset[name] ?? control?.getAttribute(name) ?? undefined) ?? fallback;
  return { control, value: number(value), min: bound('min', 0), max: bound('max', control?.matches('progress') ? 1 : 100) };
}

function paint(element) {
  if (element.dataset.wui === 'chart') return; // a chart colours its own marks by it
  const spec = element.dataset.wuiColors;
  if (element.dataset.items) {
    for (const item of element.querySelectorAll(element.dataset.items)) {
      const value = number(item.dataset.value ?? item.textContent);
      const [min, max] = [number(element.dataset.min) ?? 0, number(element.dataset.max) ?? 100];
      wear(item, spec, value, min, max, false);
    }
    return;
  }
  const { control, value, min, max } = read(element);
  wear(control?.closest(BOXES) || element, spec, value, min, max, true);
}

function wear(target, spec, value, min, max, whole) {
  const list = stops(spec, min, max);
  const colour = value === null ? null : colourAt(list, Math.min(1, Math.max(0, (value - min) / (max - min || 1))));
  if (colour === null || list.length === 0) {
    target.classList.remove('wui-colored');
    target.style.removeProperty('--wui-tone');
    return;
  }
  if (!target.classList.contains('wui-colored')) target.classList.add('wui-colored');
  if (target.style.getPropertyValue('--wui-tone') !== colour) target.style.setProperty('--wui-tone', colour);
  if (!whole) return;
  const all = list.map(([share, one]) => `${one} ${Math.round(share * 100)}%`).join(', ');
  if (target.style.getPropertyValue('--wui-scale-colors') !== all) target.style.setProperty('--wui-scale-colors', all);
  // Bars each have their own place on the scale.
  target.querySelectorAll('.wui-bars-row > i').forEach((bar, i, bars) => bar.style.setProperty('--wui-tone', colourAt(list, (i + 1) / bars.length)));
}

let frame = 0;
const waiting = new Set();
function later(element) {
  if (!element) return;
  waiting.add(element);
  frame ||= (document.hidden ? setTimeout : requestAnimationFrame)(() => {
    frame = 0;
    const now = [...waiting];
    waiting.clear();
    for (const one of now) {
      if (!one.isConnected) continue;
      // One wrong data-items selector is that element's trouble, not the others'.
      try {
        paint(one);
      } catch (error) {
        console.warn('data-wui-colors:', error.message, one);
      }
    }
  });
}
const around = (node) => (node?.nodeType === 1 ? node : node?.parentElement)?.closest('[data-wui-colors]');
/** Drawing moves a control into a box of its own, so the one that asked may stand inside the drawn thing. */
const within = (node) => node.querySelectorAll?.('[data-wui-colors]').forEach(later);

/** Starts once, from wui.js. */
export function start() {
  for (const type of ['input', 'change', 'wui:refresh']) {
    document.addEventListener(type, ({ target }) => {
      later(around(target));
      within(target);
    }, true);
  }
  new MutationObserver((changes) => {
    for (const change of changes) {
      later(around(change.target));
      if (change.type === 'childList') change.addedNodes.forEach((node) => node.nodeType === 1 && (later(around(node)), within(node)));
    }
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-wui-colors', 'data-value', 'data-wui-value', 'value', 'min', 'max', 'data-min', 'data-max', 'data-wui-ready'] });
  within(document);
}
