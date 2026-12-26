/**
 * Pages from data: wui.create({ type: 'dial', name: 'temperature', label: 'Living room', min: 10, max: 28 }).
 * Makes the same short HTML a person would write; the behaviours build the rest. Everything given is text or a number,
 * never HTML.
 */
import { h } from './dom.js';

const INPUT = { dial: 'range', fader: 'range', range: 'range', hue: 'range', mover: 'range', bars: 'range', knob: 'number', keypad: 'password', counter: 'number', number: 'number', text: 'text', calendar: 'date', switch: 'checkbox', tile: 'checkbox', password: 'password' };

/** Settings that go on the control as attributes, and those that become data-*. */
const PLAIN = ['name', 'min', 'max', 'step', 'value', 'placeholder', 'required', 'disabled', 'low', 'high', 'optimum'];
const DATA = ['unit', 'icon', 'now', 'decimals', 'tall', 'tone', 'tools', 'values', 'keep', 'kind', 'states', 'since', 'shape', 'words', 'zones', 'speed', 'digits', 'charging', 'seconds', 'until', 'control', 'length', 'other', 'spark', 'to'];

function attributes(spec) {
  const result = {};
  for (const key of PLAIN) if (key in spec) result[key] = spec[key];
  for (const key of DATA) if (key in spec) result[`data-${key}`] = spec[key];
  if (spec.size) result['data-wui-size'] = spec.size;
  if (spec.colors) result['data-wui-colors'] = spec.colors;
  if (spec.id) result.id = spec.id;
  if (spec.save) result['data-wl-save'] = spec.save;
  if (spec.send) result['data-wui-send'] = spec.send;
  if (spec.wait) result['data-wui-wait'] = spec.wait;
  if (spec.done) result['data-wui-done'] = spec.done;
  if (spec.live) result['data-wui-live'] = spec.live === true ? spec.name : spec.live;
  if (spec.words) result['data-wui-words'] = spec.words;
  if (spec.tones) result['data-wui-tones'] = spec.tones;
  if (spec.stale) result['data-wui-stale'] = spec.stale;
  return result;
}

export function create(spec) {
  if (Array.isArray(spec)) return spec.map(create);
  const { type, label = '' } = spec;
  const own = attributes(spec);
  const inside = () => [spec.items || []].flat().map(create);
  switch (type) {
    case 'board':
      return h('div', { ...own, 'data-wui': 'board', 'data-remember': spec.remember }, inside());
    case 'widget':
      return h('section', { ...own, 'data-wui': 'widget', 'data-title': label, 'data-wide': spec.wide, 'data-collapsed': spec.collapsed, hidden: spec.closed }, inside());
    case 'row':
    case 'stack':
    case 'grid':
      return h('div', { ...own, class: `wui-${type}` }, inside());
    case 'slide':
    case 'pick':
    case 'select':
      return field(label, type, h('select', { ...own, class: 'wui-input', 'data-wui': type === 'select' ? null : type, 'aria-label': label, multiple: spec.multiple },
        (spec.options || []).map((option) => {
          const { value, text = value, icon, tone } = typeof option === 'object' ? option : { value: option };
          return h('option', { value, 'data-icon': icon, 'data-tone': tone, selected: String(value) === String(spec.value) }, String(text));
        })));
    case 'gauge':
    case 'level':
    case 'zones':
    case 'battery':
    case 'signal':
      return h('meter', { ...own, 'data-wui': type, 'aria-label': label });
    case 'spark': {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      for (const [name, value] of Object.entries({ ...own, class: 'wui-spark', 'data-wui': 'spark', role: 'img', 'aria-label': label })) line.setAttribute(name, String(value));
      return line;
    }
    case 'state':
    case 'reading':
    case 'compass':
    case 'odometer':
    case 'countdown':
      return h('output', { ...own, 'data-wui': type, 'data-value': spec.value, value: null }, label);
    case 'divider':
      return label ? h('div', { ...own, class: 'wui-divider' }, h('span', {}, label)) : h('hr', { ...own, class: 'wui-divider' });
    case 'value':
      return h('span', { ...own, class: spec.badge ? 'wui-badge' : 'wui-number' }, spec.value === undefined ? '–' : String(spec.value));
    case 'button':
      return h('button', { ...own, type: 'button', class: `wui-button${spec.look ? ` wui-${spec.look}` : ''}${spec.icon ? ` wui-icon-${spec.icon}` : ''}`, on: spec.run && { click: spec.run } }, label);
    case 'tile':
      return h('label', { 'data-wui': 'tile', 'data-icon': spec.icon }, h('input', { ...own, type: 'checkbox', checked: spec.value === true, value: null }), ` ${label}`);
    default: {
      if (!INPUT[type]) throw new Error(`wui.create: there is no '${type}'.`);
      const plain = type === 'text' || type === 'number' || type === 'switch';
      return field(label, type, h('input', { ...own, type: INPUT[type], class: type === 'switch' ? 'wui-box wui-switch' : 'wui-input', role: type === 'switch' ? 'switch' : null, checked: type === 'switch' && spec.value === true, 'data-wui': plain ? null : type, 'aria-label': label }));
    }
  }
}

const field = (label, type, control) => (type === 'switch' ? h('label', { class: 'wui-check' }, control, label) : control);
