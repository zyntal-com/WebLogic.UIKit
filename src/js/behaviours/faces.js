/**
 * data-wui="faces" on a list of people: their pictures overlapping, "+5" for the rest; press to see everyone.
 *
 *   <ul data-wui="faces" data-max="4" aria-label="At work today">
 *     <li><img src="/anna.jpg" alt="">Anna Berg</li>
 *     <li>Bo Lind</li>
 *     <li><a href="/people/ida">Ida Holm</a></li>
 *   </ul>
 *
 * The text is the name; without a picture the first letters stand there. data-max is how many faces are shown (4); data-total is
 * how many there are when the list holds only some of them. Without the script it is the list of names.
 */
import { anchor, h, id } from '../shared/dom.js';
import { safeSrc } from '../shared/pictures.js';
import { t } from '../shared/text.js';
import { classes, wrap } from '../shared/wrap.js';

const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => [...word][0]).join('').toUpperCase();

export function start(list) {
  const made = wrap(list, 'ul, ol', 'wui-faces');
  if (!made) return;
  const { box, control } = made;
  const undo = classes(control, 'wui-faces-list');
  const max = Math.max(1, Number(list.dataset.max) || 4);
  const people = [...control.children].map((item) => {
    const picture = item.querySelector('img');
    const name = item.textContent.trim() || picture?.alt || '';
    const src = picture && safeSrc(picture.getAttribute('src'));
    const face = () => h('span', { class: 'wui-avatar', 'aria-hidden': 'true' }, src ? h('img', { src, alt: '' }) : initials(name));
    const own = face();
    item.prepend(own);
    return { item, picture, name, face, own };
  });
  const total = Math.max(people.length, Number(list.dataset.total) || 0);
  const shown = people.slice(0, max);
  const rest = total - shown.length;
  const label = control.getAttribute('aria-label') || t('picPeople');
  const button = h('button', { type: 'button', class: 'wui-faces-button', 'aria-label': `${label}: ${total}. ${t('picEveryone')}` },
    shown.map(({ name, face }) => Object.assign(face(), { title: name })), rest > 0 && h('span', { class: 'wui-avatar wui-faces-rest', 'aria-hidden': 'true' }, `+${rest}`));
  const had = control.id;
  control.id ||= id('faces');
  control.popover = 'auto';
  button.popoverTargetElement = control;
  box.prepend(button);
  anchor(button, control);
  return () => {
    if (control.matches(':popover-open')) control.hidePopover();
    control.removeAttribute('popover');
    control.style.removeProperty('position-anchor');
    if (!had) control.removeAttribute('id');
    for (const { own } of people) own.remove();
    button.remove();
    undo();
    made.unwrap();
  };
}
