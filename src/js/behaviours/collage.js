/**
 * data-wui="collage": two to six pictures in a pleasing arrangement; press one to see it large.
 *
 *   <div data-wui="collage" aria-label="The workshop">
 *     <img src="/w/bench.jpg" alt="The bench">
 *     <a href="/w/lamps-large.jpg"><img src="/w/lamps.jpg" alt="Lamps" data-caption="New in May"></a>
 *   </div>
 *
 * The arrangement follows from how many there are; data-look="row" keeps them side by side. A link around a picture (or
 * data-large) is the large one, and without the script it simply opens. With more than six, the sixth says "+3" and the rest
 * are reached in the large view. There: arrows, swipe and the buttons go through them, Escape closes. The stylesheet arranges
 * them without the script too. Event: "wui:picture" { index, src, alt }.
 */
import { h } from '../shared/dom.js';
import { arrow, day, safeSrc, swipe } from '../shared/pictures.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';

export function start(collage) {
  const undo = classes(collage, 'wui-collage');
  const stop = new AbortController();
  const { signal } = stop;
  const made = [];
  let dialog = null;
  let at = 0;

  for (const child of [...collage.children]) {
    if (child.localName !== 'img') continue;
    const button = h('button', { type: 'button' });
    child.before(button);
    button.append(child);
    made.push({ button, image: child });
  }
  const cells = () => [...collage.children].filter((one) => one !== dialog && one.querySelector('img'));
  const pictures = () => cells().map((cell) => {
    const image = cell.querySelector('img');
    const link = cell.localName === 'a' ? cell.getAttribute('href') : null;
    return { cell, image, src: safeSrc(image.dataset.large) || safeSrc(link) || safeSrc(image.getAttribute('src')), alt: image.alt, caption: image.dataset.caption || image.alt, date: day(image.dataset.date) };
  });

  function dress() {
    const all = cells();
    collage.dataset.count = Math.min(6, all.length);
    all.forEach((cell, i) => {
      cell.hidden = i > 5;
      const rest = i === 5 && all.length > 6 ? `+${all.length - 6}` : null;
      if (rest) cell.dataset.more = rest;
      else delete cell.dataset.more;
      cell.setAttribute('aria-label', `${t('picLarger')}: ${cell.querySelector('img').alt}${rest ? ` (${rest})` : ''}`);
    });
  }

  function show(index) {
    const list = pictures();
    at = ((index % list.length) + list.length) % list.length;
    const one = list[at];
    dialog.querySelector('img').src = one.src;
    dialog.querySelector('img').alt = one.alt;
    dialog.querySelector('.wui-viewer-text').textContent = [one.caption, one.date].filter(Boolean).join(' · ');
    dialog.querySelector('.wui-viewer-count').textContent = `${at + 1} / ${list.length}`;
    collage.dispatchEvent(new CustomEvent('wui:picture', { bubbles: true, detail: { index: at, src: one.src, alt: one.alt } }));
  }
  function open(index) {
    const button = (icon, label, run, more = '') => h('button', { type: 'button', class: `wui-pic-button wui-icon-${icon} ${more}`, 'aria-label': label, on: { click: run } });
    const many = cells().length > 1;
    const stage = h('div', { class: 'wui-viewer-stage' }, h('img', { alt: '' }),
      many && button('left', t('back'), () => show(at - 1), 'wui-viewer-back'), many && button('right', t('forward'), () => show(at + 1), 'wui-viewer-next'));
    const close = button('close', t('close'), () => dialog.close(), 'wui-viewer-close');
    dialog = h('dialog', { class: 'wui-viewer', 'aria-label': collage.getAttribute('aria-label') || t('picturesName') }, stage,
      h('p', { class: 'wui-viewer-foot', 'aria-live': 'polite' }, h('span', { class: 'wui-viewer-text' }), h('span', { class: 'wui-viewer-count wui-number' })), close);
    const own = dialog;
    own.addEventListener('click', (event) => event.target === own && own.close());
    own.addEventListener('keydown', (event) => {
      const by = arrow(event, own);
      if (!by) return;
      event.preventDefault();
      show(at + by);
    });
    own.addEventListener('close', () => {
      const back = cells()[Math.min(at, 5)];
      own.remove();
      if (dialog === own) dialog = null;
      back?.focus();
    });
    swipe(stage, (by) => show(at + by), signal);
    collage.append(own);
    show(index);
    own.showModal();
    close.focus();
  }

  collage.addEventListener('click', (event) => {
    if (dialog?.contains(event.target) || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const index = cells().findIndex((cell) => cell.contains(event.target));
    if (index < 0) return;
    event.preventDefault();
    open(index);
  }, { signal });
  collage.addEventListener('wui:refresh', dress, { signal });
  dress();
  return () => {
    stop.abort();
    dialog?.close();
    dialog?.remove();
    for (const cell of cells()) {
      cell.hidden = false;
      cell.removeAttribute('aria-label');
      delete cell.dataset.more;
    }
    for (const { button, image } of made) {
      if (button.contains(image) && collage.contains(button)) button.before(image);
      button.remove();
    }
    delete collage.dataset.count;
    undo();
  };
}
