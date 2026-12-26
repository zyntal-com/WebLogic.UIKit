/** data-wui="sheet" on a dialog: comes up from the bottom, and can be pulled down to close. */
import { h } from '../shared/dom.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';

export function start(dialog) {
  let pulled = false; // the browser sends a click after a pull as well
  const undo = classes(dialog, 'wui-dialog', 'wui-sheet');
  const grip = h('button', { type: 'button', class: 'wui-sheet-grip', 'aria-label': t('close'), on: { click: (event) => (pulled && event.detail ? (pulled = false) : dialog.close()) } });
  dialog.prepend(grip);
  let from = null;
  grip.addEventListener('pointerdown', (event) => {
    from = event.clientY;
    pulled = false;
    grip.setPointerCapture(event.pointerId);
  });
  grip.addEventListener('pointermove', (event) => {
    if (from === null) return;
    pulled ||= Math.abs(event.clientY - from) > 6;
    dialog.style.setProperty('translate', `0 ${Math.max(0, event.clientY - from)}px`);
  });
  for (const type of ['pointerup', 'pointercancel']) grip.addEventListener(type, (event) => {
    if (from === null) return;
    const far = event.clientY - from;
    from = null;
    dialog.style.removeProperty('translate');
    if (far > dialog.offsetHeight * 0.3) dialog.close();
  });
  return () => {
    undo();
    grip.remove();
  };
}
