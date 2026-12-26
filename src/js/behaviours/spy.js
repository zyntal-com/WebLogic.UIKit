/** data-wui="spy" on a list of links to sections: marks the section being read. */
import { target } from '../shared/dom.js';

export function start(nav) {
  const links = new Map([...nav.querySelectorAll('a[href^="#"]')].map((link) => [target(link), link]));
  links.delete(null);
  const visible = new Set();
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => (entry.isIntersecting ? visible.add(entry.target) : visible.delete(entry.target)));
    const current = [...links.keys()].find((section) => visible.has(section));
    if (current) links.forEach((link, section) => (section === current ? link.setAttribute('aria-current', 'location') : link.removeAttribute('aria-current')));
  }, { rootMargin: '-10% 0px -60%' });
  links.forEach((_, section) => observer.observe(section));
  return () => observer.disconnect();
}
