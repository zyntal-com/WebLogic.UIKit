/** data-wui="carousel" around .wui-slides: buttons and dots for a strip that can always be scrolled by hand. Never moves by itself. */
import { h } from '../shared/dom.js';
import { t } from '../shared/text.js';

export function start(holder) {
  const strip = holder.querySelector('.wui-slides');
  const slides = strip ? [...strip.children] : [];
  if (slides.length < 2) return;
  const go = (index) => {
    const slide = slides[Math.max(0, Math.min(slides.length - 1, index))];
    strip.scrollBy({ left: slide.getBoundingClientRect().left - strip.getBoundingClientRect().left });
  };
  const step = (icon, label, by) => h('button', { type: 'button', class: `wui-button wui-plain wui-neutral wui-square wui-small wui-icon-${icon}`, 'aria-label': label, on: { click: () => go(at + by) } });
  const dots = slides.map((_, i) => h('button', { type: 'button', class: 'wui-slide-dot', 'aria-label': `${i + 1} / ${slides.length}`, on: { click: () => go(i) } }));
  const bar = h('div', { class: 'wui-slide-bar' }, step('left', t('back'), -1), dots, step('right', t('forward'), 1));
  let at = 0;
  const visible = new Set();
  const seen = new IntersectionObserver((entries) => {
    for (const entry of entries) (entry.isIntersecting ? visible.add(entry.target) : visible.delete(entry.target));
    at = Math.max(0, slides.findIndex((slide) => visible.has(slide)));
    dots.forEach((dot, i) => (i === at ? dot.setAttribute('aria-current', 'true') : dot.removeAttribute('aria-current')));
  }, { root: strip, threshold: 0.6 });
  slides.forEach((slide) => seen.observe(slide));
  strip.tabIndex = 0;
  holder.append(bar);
  return () => {
    seen.disconnect();
    bar.remove();
  };
}
