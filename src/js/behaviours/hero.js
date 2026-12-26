/**
 * data-wui="hero": a banner with a picture, a title and buttons, readable in every theme.
 *
 *   <header data-wui="hero">
 *     <img src="/harbour.jpg" alt="" data-focus="70% 40%">
 *     <h2>Spring in the harbour</h2>
 *     <p>New oak stools from the old pier.</p>
 *     <p><a class="wui-button" href="/stools">See them</a> <a class="wui-button wui-line" href="/visit">Visit us</a></p>
 *   </header>
 *
 * The stylesheet does the look, also without the script: the words stand on the page's own surface, fading into the picture, and
 * under it on a narrow screen. data-look="panel" puts them on a card over the picture. The script adds: data-focus, the part of a
 * picture to keep in view, and with several pictures a dot for each. It never changes them by itself.
 * Event: "wui:picture" { index, src, alt }.
 */
import { h } from '../shared/dom.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';

export function start(hero) {
  const undo = classes(hero, 'wui-hero');
  const pictures = [...hero.querySelectorAll(':scope > img')];
  for (const image of pictures) if (image.dataset.focus) image.style.setProperty('object-position', image.dataset.focus);
  let dots = null;
  let last = null; // what stands last before the dots: the stylesheet gives it the banner's foot
  if (pictures.length > 1) {
    const show = (index, tell) => {
      pictures.forEach((image, i) => {
        image.toggleAttribute('data-shown', i === index);
        image.toggleAttribute('data-away', i !== index);
        if (i !== index) image.setAttribute('aria-hidden', 'true');
        else image.removeAttribute('aria-hidden');
      });
      [...dots.children].forEach((dot, i) => dot.setAttribute('aria-pressed', String(i === index)));
      if (tell) hero.dispatchEvent(new CustomEvent('wui:picture', { bubbles: true, detail: { index, src: pictures[index].getAttribute('src'), alt: pictures[index].alt } }));
    };
    dots = h('div', { class: 'wui-hero-dots', role: 'group', 'aria-label': t('picturesName') },
      pictures.map((image, i) => h('button', { type: 'button', 'aria-label': image.alt || `${i + 1} / ${pictures.length}`, on: { click: () => show(i, true) } })));
    last = hero.lastElementChild;
    if (last?.localName !== 'img') last?.classList.add('wui-hero-last');
    hero.append(dots);
    show(0);
  }
  return () => {
    dots?.remove();
    last?.classList.remove('wui-hero-last');
    for (const image of pictures) {
      image.style.removeProperty('object-position');
      image.removeAttribute('data-shown');
      image.removeAttribute('data-away');
      image.removeAttribute('aria-hidden');
    }
    undo();
  };
}
