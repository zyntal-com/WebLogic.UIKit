/**
 * data-wui="portrait" on a file field: a person's picture, round, pressed to choose another.
 *
 *   <input type="file" data-wui="portrait" name="picture" accept="image/*" data-src="/me.jpg" data-name="Anna Berg"
 *          data-save="/account/picture" data-show="me">
 *
 * What is chosen is cut to a square from the middle and made small (data-size, 320 px) in the browser, shown at once and sent to
 * data-save as multipart under the field's name; data-remove="/address" adds "Remove", which is posted there. Without data-save the
 * field keeps the small picture and it goes with its form. Every element with data-wui-portrait="me" (data-show) takes the new
 * picture, such as the avatar in the top bar. Without a picture the first letters of data-name stand there.
 * Event: "wui:portrait" { url } (empty when removed).
 */
import { h, id } from '../shared/dom.js';
import { notify } from '../shared/notify.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';

const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => [...word][0]).join('').toUpperCase();

/** Puts a picture, or the letters, into an avatar. */
function fill(avatar, url, name) {
  const picture = url ? h('img', { src: url, alt: '' }) : null;
  avatar.replaceChildren(picture || initials(name));
}

/** The middle square, small: a photo from a phone is far too large for a circle. */
async function square(file, size) {
  const picture = await createImageBitmap(file);
  const side = Math.min(picture.width, picture.height);
  const canvas = h('canvas', { width: Math.min(size, side), height: Math.min(size, side) });
  canvas.getContext('2d').drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  picture.close();
  return { url: canvas.toDataURL('image/jpeg', 0.88), blob: await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.88)) };
}

export function start(input) {
  if (input.type !== 'file') return;
  const { save, remove, name = '' } = input.dataset;
  const size = Math.min(1024, Math.max(64, Number(input.dataset.size) || 320));
  const stop = new AbortController();
  const first = input.dataset.src || '';
  let url = first;

  input.id ||= id('portrait');
  const box = h('div', { class: 'wui-portrait' });
  input.before(box);
  const face = h('span', { class: 'wui-avatar', 'aria-hidden': 'true' });
  const circle = h('label', { class: 'wui-portrait-circle', for: input.id }, face, h('i', { class: 'wui-icon-camera', 'aria-hidden': 'true' }), h('span', { class: 'wui-sr' }, t('pictureChange')));
  const away = h('button', { type: 'button', class: 'wui-button wui-plain wui-neutral wui-small' }, t('remove'));
  box.append(circle, input, ...(remove || !save ? [away] : []));

  function show() {
    fill(face, url, name);
    // Inside a form without data-save only a picture chosen just now can be taken back: the form cannot tell of another.
    away.hidden = !url || (!save && url === first);
    if (!input.dataset.show) return;
    for (const other of document.querySelectorAll(`[data-wui-portrait="${CSS.escape(input.dataset.show)}"]`)) fill(other, url, name);
  }
  const tell = () => input.dispatchEvent(new CustomEvent('wui:portrait', { bubbles: true, detail: { url } }));
  async function send(address, body) {
    const http = globalThis.WebLogic?.http;
    if (http) return http.request(address, { method: 'POST', ...(body ? { form: body } : {}), timeout: 120000 });
    const reply = await fetch(address, { method: 'POST', body });
    if (!reply.ok) throw new Error('');
    return reply;
  }

  async function choose() {
    const [file] = input.files;
    if (!file) return;
    const before = url;
    box.setAttribute('aria-busy', 'true');
    try {
      if (!file.type.startsWith('image/')) throw new Error(t('fileType'));
      const small = await square(file, size).catch(() => { throw new Error(t('fileType')); });
      url = small.url;
      show();
      const chosen = new File([small.blob], 'picture.jpg', { type: 'image/jpeg' });
      if (!save) {
        const holder = new DataTransfer(); // the form sends the small one, not the photo
        holder.items.add(chosen);
        input.files = holder.files;
      } else {
        const body = new FormData();
        body.set(input.name || 'picture', chosen);
        await send(save, body);
        input.value = '';
        notify(t('pictureSaved'), { tone: 'success' });
      }
      tell();
    } catch (error) {
      url = before;
      input.value = '';
      show();
      notify(error?.problem?.detail || error?.message || t('notDone'), { tone: 'danger' });
    } finally {
      box.removeAttribute('aria-busy');
    }
  }

  input.addEventListener('change', choose, { signal: stop.signal });
  input.form?.addEventListener('reset', () => {
    if (save) return;
    url = first;
    setTimeout(show);
  }, { signal: stop.signal });
  away.addEventListener('click', async () => {
    const before = url;
    url = save ? '' : first;
    input.value = '';
    show();
    try {
      if (remove) await send(remove);
      tell();
    } catch {
      url = before;
      show();
      notify(t('notDone'), { tone: 'danger' });
    }
  }, { signal: stop.signal });
  const undo = classes(input, 'wui-portrait-field');
  show();
  return () => {
    stop.abort();
    undo();
    if (box.contains(input)) box.replaceWith(input);
    else box.remove(); // the field was taken out, or another put in its place
  };
}
