/**
 * data-wui="rack" on <ol data-name="cabinet" data-units="12"><li data-at="1" data-size="2" data-icon="battery" data-value="100 %">Battery</li>…</ol>:
 * a cabinet, unit 1 at the bottom, as printed on real ones. data-at is the lowest unit of a device, data-size how many it takes; two
 * at the same place stand side by side. data-state: up, warning, error, down, off. data-temperature is judged by data-zones on the list
 * ("0:Normal:success; 35:Warm:warning; 45:Hot:danger"). data-front draws ports, disks, vents or a screen on it; data-about tells more.
 * Live: cabinet.KEY.state, .value and .temperature, where KEY is data-key or data-at. Choosing one sends "wui:choose" with detail { name, what: KEY, label, state }.
 */
import { h } from '../shared/dom.js';
import { badge, fact, front, nameOfItem, number, STATES } from '../shared/front.js';
import { zoneOf, zones } from '../shared/shown.js';
import { language, t } from '../shared/text.js';

const FRONTS = ['ports', 'disks', 'vents', 'screen'];
const word = (state) => t({ up: 'rUp', warning: 'rWarning', error: 'pError', down: 'rDown', off: 'pOff', unknown: 'unknown' }[state]);
const whole = (text, least, other) => Math.max(least, Math.round(number(text) ?? other));
const units = (count) => `${count} U`;

export function start(element) {
  const list = element.matches('ol, ul') ? element : element.querySelector('ol, ul');
  if (!list) return undefined;
  const parts = () => zones(list.dataset.zones || `0:${t('sNormal')}:success; 35:${t('warm')}:warning; 45:${t('hot')}:danger`);
  const degrees = (value) => value.toLocaleString(language(), { maximumFractionDigits: 0 }) + (list.dataset.unit ?? ' °C');
  const heat = ({ li }) => { const value = number(li.dataset.temperature); return value === null ? null : { value, text: degrees(value), zone: zoneOf(parts(), value) }; };
  let height = 0;
  let free = 0;

  function build(items, panel) {
    height = whole(list.dataset.units, 1, 12);
    for (const item of items) {
      item.at = whole(item.li.dataset.at, 1, 1);
      item.size = whole(item.li.dataset.size, 1, 1);
      height = Math.max(height, item.at + item.size - 1); // nothing sticks out at the top
    }
    height = Math.min(height, 60);
    items = items.filter((item) => item.at + item.size - 1 <= height).sort((a, b) => b.at + b.size - a.at - a.size);
    // Those that share units stand side by side.
    const taken = new Array(height + 1).fill(0);
    const place = (node, at, size) => node.style.setProperty('grid-row', `${height - at - size + 2} / span ${size}`);
    for (let i = 0; i < items.length;) {
      const lanes = [];
      let low = items[i].at;
      for (; i < items.length && (lanes.length === 0 || items[i].at + items[i].size > low); i++) {
        const item = items[i];
        low = Math.min(low, item.at);
        let lane = lanes.findIndex((bottom) => bottom >= item.at + item.size);
        if (lane < 0) lane = lanes.length;
        lanes[lane] = item.at;
        item.lane = lane;
        item.lanes = lanes;
        for (let unit = item.at; unit < item.at + item.size; unit++) taken[unit] = 1;
      }
    }
    const holes = [];
    for (let unit = 1; unit <= height; unit++) {
      if (taken[unit]) continue;
      const from = unit;
      while (unit < height && !taken[unit + 1]) unit++;
      const node = h('span', { class: 'wui-rack-free', 'aria-hidden': 'true' }, `${units(unit - from + 1)} ${t('free')}`);
      place(node, from, unit - from + 1);
      holes.push(node);
    }
    free = taken.filter((one, unit) => unit && !one).length;
    for (const item of items) {
      const { icon, front: face } = item.li.dataset;
      item.light = h('i', { class: 'light' });
      item.text = h('strong', {});
      item.word = item.size > 1 ? h('small', {}) : null;
      item.value = h('bdi', { class: 'value' });
      item.heat = h('bdi', { class: 'heat' });
      item.node = h('button', { type: 'button', role: 'option', class: 'wui-rack-device', 'data-tall': item.size > 1, 'data-half': item.lanes.length > 1 }, item.light, icon && /^[a-z]+$/.test(icon) && h('i', { class: `icon wui-icon-${icon}` }), h('span', { class: 'name' }, item.text, item.word),
        FRONTS.includes(face) && item.lanes.length === 1 && h('i', { class: 'face', 'data-front': face }), h('span', { class: 'numbers' }, item.value, item.heat));
      place(item.node, item.at, item.size);
      item.node.style.setProperty('--lanes', String(item.lanes.length));
      item.node.style.setProperty('--lane', String(item.lane));
    }
    const post = (side) => Array.from({ length: height }, (_, i) => { const mark = h('span', { class: `wui-rack-unit ${side}`, 'aria-hidden': 'true' }, String(i + 1)); place(mark, i + 1, 1); return mark; });
    panel.style.setProperty('--units', String(height));
    panel.replaceChildren(...post('first'), ...post('last'), ...holes, ...items.map((item) => item.node));
    return items;
  }

  const put = (node, text) => node && node.textContent !== text && (node.textContent = text);
  function draw(item) {
    const seen = heat(item);
    item.light.className = `light wui-${STATES[item.state][0]} wui-icon-${STATES[item.state][1]}`;
    put(item.text, item.name);
    put(item.word, word(item.state));
    put(item.value, item.li.dataset.value ?? '');
    put(item.heat, seen?.text ?? '');
    const warm = seen && seen.zone.from !== parts()[0]?.from;
    item.heat.className = `heat${warm ? ` wui-${seen.zone.tone} wui-icon-thermometer` : ''}`;
  }
  const place = ({ at, size }) => (size > 1 ? `${at}–${at + size - 1}` : String(at));

  return front(element, {
    className: 'wui-rack', values: ['state', 'value', 'temperature'], hint: t('chooseDevice'),
    keyOf: (li, i) => li.dataset.key ?? li.dataset.at ?? i + 1,
    build, draw,
    // Not the values: they change all the time, and are read in the line below.
    label: (item) => { const seen = heat(item); return [nameOfItem(item.li), word(item.state), `${t('unitAt')} ${place(item)}`, seen && seen.zone.from !== parts()[0]?.from && seen.zone.name].filter(Boolean).join(', '); },
    about: (item) => {
      const seen = heat(item);
      return [
        h('div', { class: 'wui-front-head' }, h('span', { class: 'wui-front-key' }, place(item)), h('span', { class: 'wui-front-name' }, h('strong', {}, item.name), item.li.dataset.about && h('small', { class: 'wui-muted' }, item.li.dataset.about)), badge(item.state, word(item.state))),
        h('div', { class: 'wui-front-facts' }, fact(t('height'), units(item.size)), item.li.dataset.value && fact(item.li.dataset.valueName || t('value'), item.li.dataset.value), seen && fact(t('temperature'), seen.text, h('span', { class: `wui-badge wui-${seen.zone.tone}` }, seen.zone.name)))
      ];
    },
    sum: (items) => {
      const bad = ['error', 'warning', 'down'].map((state) => [state, items.filter((item) => item.state === state).length]).filter(([, count]) => count);
      const hot = Math.max(...items.map((item) => heat(item)?.value ?? -Infinity));
      return [
        h('span', {}, h('i', { class: 'wui-icon-server', 'aria-hidden': 'true' }), h('strong', {}, String(items.length)), ` ${t('devices')}`),
        ...bad.map(([state, count]) => h('span', { class: `wui-${STATES[state][0]}` }, h('i', { class: `wui-icon-${STATES[state][1]}`, 'aria-hidden': 'true' }), h('strong', {}, String(count)), ` ${word(state)}`)),
        h('span', {}, h('i', { class: 'wui-icon-minus', 'aria-hidden': 'true' }), h('strong', {}, h('bdi', {}, units(free))), ` ${t('free')}`),
        Number.isFinite(hot) && h('span', {}, h('i', { class: 'wui-icon-thermometer', 'aria-hidden': 'true' }), `${t('warmest')} `, h('strong', {}, h('bdi', {}, degrees(hot))))
      ].filter(Boolean);
    }
  });
}
