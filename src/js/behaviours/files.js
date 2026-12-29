/**
 * data-wui="files" on a file field: a place to drop files, a list of what was chosen with previews, and each can be taken
 * out again. A field that WebLogic marks for uploads in parts ([WebFile(InParts = true)]) starts sending at once: several
 * parts at a time, with progress, pausing, and going on by itself after a lost connection. The checks here only save time;
 * the server makes them all again.
 * A few files are sent at a time, and no more than the server keeps waiting for one visitor: the rest wait their turn
 * until earlier ones are sent with their form or taken out.
 */
import { h } from '../shared/dom.js';
import { inParts, partsUploads, preview, size } from '../shared/parts.js';
import { t } from '../shared/text.js';
import { wrap } from '../shared/wrap.js';

export function start(element) {
  // A field that asks for the picture editor or the dropzone is theirs: WebLogic's forms put this box around every file field.
  if (['dropzone', 'editor'].includes(element.querySelector('input[type="file"]')?.dataset.wui)) return;
  const made = wrap(element, 'input[type="file"]', 'wui-files-field');
  if (!made) return;
  const { box, control: input } = made;
  const list = h('ul', { class: 'wui-files', 'aria-label': input.labels?.[0]?.textContent.trim() });
  const status = h('p', { class: 'wui-sr', role: 'status' });
  input.after(list, status);
  const parts = inParts(input) ? partsUploads(input, { say: (words) => { status.textContent = words; } }) : null;

  // ── Without parts: the field keeps the files, the list only shows them ──
  function showChosen() {
    list.replaceChildren(...[...input.files].map((file) => {
      const row = h('li', { class: 'wui-icon-file' }, h('span', {}, file.name), h('small', { class: 'wui-muted' }, size(file.size)),
        h('button', { type: 'button', class: 'wui-close', 'aria-label': `${t('remove')}: ${file.name}`, on: { click: () => takeOut(file) } }));
      preview(file).then((picture) => picture && row.isConnected && row.prepend(picture.canvas));
      return row;
    }));
  }
  function takeOut(gone) {
    const rest = new DataTransfer();
    [...input.files].filter((file) => file !== gone).forEach((file) => rest.items.add(file));
    input.files = rest.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.focus();
  }

  // ── In parts ──
  function add(chosen) {
    const most = Number(input.dataset.wlMaxFiles) || Infinity;
    const same = (one, file) => one.file.name === file.name && one.file.size === file.size && one.file.lastModified === file.lastModified;
    const onItsWay = (one) => ['checking', 'queued', 'sending', 'waiting', 'paused'].includes(one.state);
    if (most === 1) [...parts.uploads].filter((one) => !(onItsWay(one) && same(one, chosen[0]))).forEach((one) => one.cancel({ quiet: true }));
    for (const file of chosen) {
      // Chosen again: it takes the old one's place, so a file the server lost or refused is not held against the form twice.
      const old = [...parts.uploads].find((one) => same(one, file));
      if (old && onItsWay(old)) continue;
      old?.cancel({ quiet: true });
      list.append(parts.add(file).row);
    }
    input.value = ''; // they go in parts, not once more with the form
  }

  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  on(input, 'change', () => {
    if (!parts) showChosen();
    else if (input.files.length) add([...input.files]);
  });
  on(input, 'dragenter', () => input.classList.add('wui-dropping'));
  for (const type of ['dragleave', 'drop']) on(input, type, () => input.classList.remove('wui-dropping'));
  if (!parts) {
    showChosen();
    if (input.form) on(input.form, 'reset', () => setTimeout(showChosen));
  }
  return () => {
    stop.abort();
    parts?.destroy();
    list.remove();
    status.remove();
    made.unwrap();
  };
}
