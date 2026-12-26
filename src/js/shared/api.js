/** What a page's own code uses: globalThis.wui (also in the wui:ready event). */
import { answerFor } from './ask.js';
import { celebrate } from './celebrate.js';
import { create } from './create.js';
import * as live from './live.js';
import { define, module_, refresh, running, scan } from './registry.js';
import { link } from './link.js';
import { send, state, way } from './send.js';
import { notify } from './notify.js';
import { chosen } from './look.js';
import { setText } from './text.js';

const find = (target) => (typeof target === 'string' ? document.getElementById(target) : target);

export const api = Object.freeze({
  /** Adds a behaviour for data-wui="name". */
  define,
  /** Starts behaviours in root; only needed for a root the page does not contain. */
  scan,
  running,
  /** Call it after code has set values itself, such as select.value = 'x'. */
  refresh,
  notify,
  /** Elements from data, no HTML needed: wui.create({ type: 'dial', name: 'temperature', … }). */
  create,
  celebrate,
  /** A chart from code: const chart = await wui.chart(figure, { type: 'line', data }); chart.update(more). */
  chart: async (element, options) => (await module_('chart')).make(element, options),
  /** The picture editor in a window: const result = await wui.editor(file or address, { shape: '1:1' }); null when closed. */
  editor: async (source, options) => (await module_('editor')).openEditor(source, options),
  /** Asks for a change and shows how it goes: await wui.send('lamp', true, { to: '/home' }). */
  send,
  /** 'pending' while a change of that name is on its way, otherwise 'idle'. */
  state,
  /** A way of your own to carry changes, for data-wui-send="name:…". */
  way,
  /** One WebSocket for values in and changes out. */
  link,
  /** For pages without a server: answers what guides, menus and calendars ask for at this path. */
  answerFor,
  /** Values from outside, for every data-wui-live="name". */
  live: Object.freeze({ set: live.set, get: live.get, on: live.on, from: live.from }),
  text: setText,
  dialog: Object.freeze({
    open(target) {
      const dialog = find(target);
      if (dialog && !dialog.open) dialog.showModal();
      return dialog;
    },
    close: (target, value) => find(target)?.close(value)
  }),
  theme: Object.freeze({
    get: () => document.documentElement.dataset.wuiTheme || '',
    set: (name) => chosen('data-wui-theme', name),
    /** 'light', 'dark' or 'auto'. */
    scheme: (value) => chosen('data-wui-scheme', value),
    /** 'xs', 's', 'm', 'l' or 'xl', for the whole page; data-wui-size on an element is for that one. */
    size: (value) => chosen('data-wui-size', value)
  })
});
