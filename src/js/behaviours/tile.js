/**
 * data-wui="tile" on <label><input type="checkbox"> Hall lamp</label>: a device as a tile that lights up. data-icon="bulb",
 * data-words="On/Off". Other things in the label (a fader, a value) stay under the name.
 * data-settings="id" puts a gear on the tile that opens that <dialog>, such as the device's own settings.
 */
import { h } from '../shared/dom.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';

export function start(label) {
  const input = label.querySelector('input');
  if (!input) return;
  const [on, off] = (label.dataset.words || 'On/Off').split('/');
  const undo = classes(label, 'wui-tile');
  const icon = h('span', { class: `wui-tile-icon wui-icon-${label.dataset.icon || 'power'}`, 'aria-hidden': 'true' });
  const state = h('small', { 'data-on': on, 'data-off': off, 'aria-hidden': 'true' });
  input.setAttribute('role', 'switch');
  label.prepend(icon);
  // The name becomes an element of its own, so the state can stand under it.
  const name = h('span', {}, ...[...label.childNodes].filter((node) => node.nodeType === 3));
  input.after(name, state);
  let frame = null;
  const window_ = label.dataset.settings;
  if (window_) {
    // Beside the label, not in it: a press on the gear must not switch the device.
    frame = h('div', { class: 'wui-tile-box' });
    label.before(frame);
    frame.append(label, h('button', { type: 'button', class: 'wui-tool wui-icon-settings', commandfor: window_, command: 'show-modal', 'aria-label': `${t('settingsName')}: ${name.textContent.trim()}` }));
  }
  return () => {
    // A tile somebody took out stays out: only our frame goes then.
    if (frame?.contains(label)) frame.replaceWith(label);
    else frame?.remove();
    undo();
    icon.remove();
    state.remove();
    name.replaceWith(...name.childNodes);
  };
}
