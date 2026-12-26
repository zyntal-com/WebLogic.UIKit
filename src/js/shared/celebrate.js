/** A small burst from an element, for something that went well. Nothing for people who asked for less motion. */
import { h } from './dom.js';

export function celebrate(target = document.body) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = target.getBoundingClientRect();
  const layer = h('div', { class: 'wui-burst', 'aria-hidden': 'true', popover: 'manual' });
  document.body.append(layer);
  layer.showPopover();
  const [x, y] = [box.x + box.width / 2, Math.min(innerHeight - 20, box.y + box.height / 2)];
  const tones = ['primary', 'second', 'success', 'warning', 'info'];
  const flights = Array.from({ length: 36 }, (_, i) => {
    const bit = h('i', { class: `wui-${tones[i % tones.length]}` });
    layer.append(bit);
    const angle = (i / 36) * Math.PI * 2;
    const far = 80 + Math.random() * 140;
    return bit.animate([
      { transform: `translate(${x}px, ${y}px) scale(1)`, opacity: 1 },
      { transform: `translate(${x + Math.cos(angle) * far}px, ${y + Math.sin(angle) * far + 60}px) rotate(${Math.random() * 540}deg) scale(0.4)`, opacity: 0 }
    ], { duration: 700 + Math.random() * 500, easing: 'cubic-bezier(0.1, 0.7, 0.4, 1)', fill: 'forwards' }).finished;
  });
  Promise.allSettled(flights).then(() => layer.remove());
}
