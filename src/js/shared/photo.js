/**
 * Reading and writing pictures in the browser, for the editor and the dropzone. Nothing of a file is ever put on the page:
 * it is decoded to a canvas, turned upright as the camera says (EXIF) and made small enough for a phone to handle.
 *
 *   const canvas = await loadPicture(file);            // or an address on this site
 *   const blob = await encode(resized(canvas, 1600), 'image/jpeg', 0.86);
 */
import { h } from './dom.js';

/** Phones refuse canvases much larger than this. */
const SIDE = 4096;
const AREA = 16e6;

/** An address that may be drawn: this site's own, or a picture in a data: address. Null otherwise. */
export function safePicture(address) {
  try {
    const url = new URL(address, document.baseURI);
    if (url.protocol === 'data:') return /^data:image\//i.test(url.href) ? url.href : null;
    return /^https?:$/.test(url.protocol) && url.origin === location.origin ? url.href : null;
  } catch {
    return null;
  }
}

export function blank(width, height) {
  return h('canvas', { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) });
}

function paint(picture, width, height) {
  const canvas = blank(width, height);
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** A copy whose longest side is at most `side`; halved step by step, so a large photo stays sharp. */
export function resized(picture, side) {
  const width = picture.width;
  const height = picture.height;
  const scale = Math.min(1, side / Math.max(width, height));
  let from = picture;
  while (from.width * 0.5 > width * scale) from = paint(from, from.width / 2, from.height / 2);
  return paint(from, width * scale, height * scale);
}

/** A file, a Blob or an address, as an upright canvas no larger than a phone can work with. */
export async function loadPicture(source) {
  let picture;
  if (typeof source === 'string') {
    const address = safePicture(source);
    if (!address) throw new Error('wui: that address is not a picture of this site.');
    picture = new Image();
    picture.src = address;
    await picture.decode();
  } else picture = await createImageBitmap(source, { imageOrientation: 'from-image' });
  const width = picture.naturalWidth || picture.width;
  const height = picture.naturalHeight || picture.height;
  if (!width || !height) throw new Error('wui: the picture has no size.');
  const scale = Math.min(1, SIDE / Math.max(width, height), Math.sqrt(AREA / (width * height)));
  const canvas = paint(picture, width * scale, height * scale);
  picture.close?.();
  return canvas;
}

export const encode = (canvas, type = 'image/jpeg', quality = 0.86) => new Promise((done, fail) => canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('wui: the picture could not be written.'))), type, quality));

/** Has it any see-through pixel? Then JPEG would turn that black. */
export function seeThrough(canvas) {
  const small = resized(canvas, 96);
  const { data } = small.getContext('2d').getImageData(0, 0, small.width, small.height);
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return true;
  return false;
}

/** The middle square, for a thumbnail. */
export function square(picture, side) {
  const canvas = blank(side, side);
  const least = Math.min(picture.width, picture.height);
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.drawImage(picture, (picture.width - least) / 2, (picture.height - least) / 2, least, least, 0, 0, side, side);
  return canvas;
}

export const ending = (type) => ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' })[type] || 'jpg';
export const renamed = (name, type) => `${(name || 'picture').replace(/\.[^.]*$/, '') || 'picture'}.${ending(type)}`;
