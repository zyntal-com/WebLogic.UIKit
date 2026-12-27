/** data-wui="carousel" around .wui-slides. It moves by itself only with data-wui-autoplay, and then has a pause button. */
import { carousel } from '../shared/carousel.js';

export function start(holder) {
  const made = carousel(holder);
  return made ? () => made.dispose() : undefined;
}
