/**
 * data-current on a menu, or on anything around links: the link to the page that is shown gets aria-current="page", also after
 * WebLogic has loaded a page in part. A page below a link counts as well (/orders/1048 marks /orders); the closest one wins.
 */
const path = (url) => url.pathname.replace(/\/+$/, '') || '/';

export function markCurrent(root = document) {
  const here = path(location);
  for (const menu of root.querySelectorAll('[data-current]')) {
    const links = [...menu.querySelectorAll('a[href]')].filter((link) => link.origin === location.origin && !link.getAttribute('href').startsWith('#'));
    const fits = links.filter((link) => path(link) === here || (path(link) !== '/' && here.startsWith(`${path(link)}/`)));
    const closest = Math.max(0, ...fits.map((link) => path(link).length));
    for (const link of links) {
      const on = fits.includes(link) && path(link).length === closest;
      if (on && link.getAttribute('aria-current') !== 'page') link.setAttribute('aria-current', 'page');
      else if (!on && link.hasAttribute('aria-current')) link.removeAttribute('aria-current');
    }
  }
}
