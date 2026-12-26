/**
 * data-wui="hotspots": numbered points on a picture, each opens a note.
 *
 *   <figure data-wui="hotspots">
 *     <img src="/shop.jpg" alt="The shop window">
 *     <ol>
 *       <li data-at="22 45"><strong>Oak stool</strong> 450 kr. <a href="/stool">Look closer</a></li>
 *       <li data-at="70 30"><strong>Signal lamp</strong> From the old pier.</li>
 *     </ol>
 *   </figure>
 *
 * data-at is "across down" in percent of the picture. Without the script the picture stands above the numbered list. On a narrow
 * picture the note opens under it. Press a point, arrow keys go from point to point, Escape closes.
 * Event: "wui:hotspot" { index, name }, index -1 when closed.
 */
import { h, id } from '../shared/dom.js';
import { arrow } from '../shared/pictures.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';

export function start(figure) {
  const image = figure.querySelector(':scope > img');
  const list = figure.querySelector(':scope > ol, :scope > ul');
  if (!image || !list) return;
  const undo = classes(figure, 'wui-hotspots');
  const stop = new AbortController();
  const { signal } = stop;
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal });
  const stage = h('div', { class: 'wui-hotspots-stage' });
  image.before(stage);
  stage.append(image);
  let open = -1;

  const places = (note) => (note.dataset.at || '').trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
  const spots = [...list.children].filter((note) => places(note).length === 2).map((note, i) => {
    const [x, y] = places(note).map((value) => Math.max(0, Math.min(100, value)));
    const name = (note.querySelector('strong, h2, h3, h4') || note).textContent.trim().replace(/\s+/g, ' ').slice(0, 60);
    const had = note.id;
    note.id ||= id('note');
    const dot = h('button', { type: 'button', class: 'wui-hotspot', 'aria-expanded': 'false', 'aria-controls': note.id, 'aria-label': `${i + 1}: ${name}`, on: { click: () => show(open === i ? -1 : i, true) } }, String(i + 1));
    const close = h('button', { type: 'button', class: 'wui-close', 'aria-label': `${t('close')}: ${name}`, on: { click: () => { show(-1); dot.focus(); } } });
    for (const target of [dot, note]) {
      target.style.setProperty('--x', x);
      target.style.setProperty('--y', y);
    }
    note.dataset.side = `${x > 50 ? 'start' : 'end'} ${y > 50 ? 'up' : 'down'}`;
    note.dataset.number = i + 1;
    note.tabIndex = -1;
    note.append(close);
    stage.append(dot);
    return { note, dot, close, name, had };
  });
  classes(list, 'wui-hotspots-notes');

  function show(index, focus = false) {
    open = index;
    spots.forEach(({ note, dot }, i) => {
      note.toggleAttribute('data-open', i === index);
      dot.setAttribute('aria-expanded', String(i === index));
    });
    figure.toggleAttribute('data-open', index >= 0);
    if (focus && index >= 0) spots[index].note.focus({ preventScroll: false });
    figure.dispatchEvent(new CustomEvent('wui:hotspot', { bubbles: true, detail: { index, name: spots[index]?.name || '' } }));
  }
  on(figure, 'keydown', (event) => {
    if (event.key === 'Escape' && open >= 0) {
      const { dot } = spots[open];
      show(-1);
      dot.focus();
    } else {
      const at = spots.findIndex(({ dot }) => dot === event.target);
      const by = arrow(event, figure) || ({ ArrowDown: 1, ArrowUp: -1 })[event.key];
      if (at < 0 || !by) return;
      spots[(at + by + spots.length) % spots.length].dot.focus();
    }
    event.preventDefault();
    event.stopPropagation();
  });
  on(document, 'pointerdown', ({ target }) => open >= 0 && !figure.contains(target) && show(-1));
  return () => {
    stop.abort();
    for (const { note, dot, close, had } of spots) {
      dot.remove();
      close.remove();
      for (const name of ['data-open', 'data-side', 'data-number', 'tabindex']) note.removeAttribute(name);
      note.style.removeProperty('--x');
      note.style.removeProperty('--y');
      if (!had) note.removeAttribute('id');
    }
    list.classList.remove('wui-hotspots-notes');
    if (stage.contains(image)) stage.before(image);
    stage.remove();
    figure.removeAttribute('data-open');
    undo();
  };
}
