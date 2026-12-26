/** A picture's address from outside: this site's, another over http(s), or a data: picture. Anything else gives ''. */
export function pictureUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value, document.baseURI);
    return url.protocol === 'http:' || url.protocol === 'https:' || /^data:image\//i.test(url.href) ? url.href : '';
  } catch {
    return '';
  }
}

/** A page opened straight from disk has no server, so it may carry its own files as data: addresses. Never on a site. */
export const fromDisk = (address) => location.protocol === 'file:' && /^data:(image|audio|video|text|application\/pdf)[/;,]/i.test(address);
