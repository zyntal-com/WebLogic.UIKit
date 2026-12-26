/**
 * data-wui="ports" on <ol data-name="switch" data-rows="2"><li data-state="up" data-speed="1000" data-poe="6.2">Till 1</li>…</ol>:
 * the front of a switch, one socket for each <li>, in blocks of six. data-state: up, down, off, error. data-speed in Mbit/s,
 * data-poe in watts, data-load in percent (the light blinks faster), data-kind="fibre" is a slot for a module, data-port="F1" its own
 * number, data-about more words for the line below. data-power="120" on the list is what it can give over its cables.
 * Live: switch.3.state, switch.3.load, switch.3.speed, switch.3.poe. Choosing one sends "wui:choose" with detail { name, what: "3", label, state }.
 */
import { h } from '../shared/dom.js';
import { badge, fact, front, number, STATES } from '../shared/front.js';
import { language, t } from '../shared/text.js';
import { svg } from '../shared/wrap.js';

const digits = (value, most = 1) => value.toLocaleString(language(), { maximumFractionDigits: most });
const long = (speed) => (speed >= 1000 ? `${digits(speed / 1000)} Gbit/s` : `${digits(speed)} Mbit/s`);
const short = (speed) => (speed >= 1000 ? `${digits(speed / 1000)}G` : digits(speed)); // "100" as people say it; the unit is in the line below
const word = (state) => t({ up: 'pUp', down: 'pDown', off: 'pOff', error: 'pError', warning: 'pWarning', unknown: 'unknown' }[state]);
const lines = (from, step, count, rest) => Array.from({ length: count }, (_, i) => `M${(from + i * step).toFixed(2)} ${rest}`).join('');

// A socket: the metal around it, the opening with its notch, eight contacts; and the plug, or the cap of one that is switched off.
const copper = () => svg('svg', { viewBox: '0 0 40 32', 'aria-hidden': 'true' },
  svg('rect', { x: 0.75, y: 0.75, width: 38.5, height: 30.5, rx: 2, class: 'metal' }),
  svg('path', { d: 'M5 28.500V11.500H11.500V7.500H15V4H25V7.500H28.500V11.500H35V28.500Z', class: 'hole' }),
  svg('path', { d: lines(9.8, 2.914, 8, '28V21.500'), class: 'contacts' }),
  svg('g', { class: 'plug' }, svg('path', { d: 'M7 28V13.500H33V28Z', class: 'body' }), svg('path', { d: 'M15.500 13.500V8.500a1.500 1.500 0 011.500-1.500h6a1.500 1.500 0 011.500 1.500V13.500Z', class: 'clip' }), svg('path', { d: 'M13 28V19.500a2 2 0 012-2h10a2 2 0 012 2V28Z', class: 'cable' }), svg('path', { d: 'M16 21H24M16 24.500H24', class: 'rib' })),
  svg('g', { class: 'cap' }, svg('path', { d: 'M7 28V13.500H15.500V8.500H24.500V13.500H33V28Z', class: 'body' }), svg('path', { d: 'M14 23.500L26 16', class: 'rib' })));
const fibre = () => svg('svg', { viewBox: '0 0 52 32', 'aria-hidden': 'true' },
  svg('rect', { x: 0.75, y: 2.75, width: 50.5, height: 26.5, rx: 1.5, class: 'metal' }),
  svg('rect', { x: 4.5, y: 6.5, width: 43, height: 19, rx: 1, class: 'hole' }),
  svg('path', { d: 'M10 25V21.500H42V25M4.500 10H8M44 10H47.500', class: 'contacts' }),
  svg('g', { class: 'plug' }, svg('rect', { x: 6.5, y: 8, width: 39, height: 16, rx: 1, class: 'body' }), svg('rect', { x: 11, y: 10, width: 13, height: 12, rx: 1.5, class: 'cable' }), svg('rect', { x: 28, y: 10, width: 13, height: 12, rx: 1.5, class: 'cable' }), svg('circle', { cx: 17.5, cy: 16, r: 2.75, class: 'core' }), svg('circle', { cx: 34.5, cy: 16, r: 2.75, class: 'core' })),
  svg('g', { class: 'cap' }, svg('rect', { x: 6.5, y: 8, width: 39, height: 16, rx: 1, class: 'body' }), svg('path', { d: 'M20 20L32 12', class: 'rib' })));

function build(items, panel, rows) {
  const groups = [];
  items.forEach((item, i) => {
    item.fibre = item.li.dataset.kind === 'fibre';
    let group = groups.at(-1);
    if (!group || group.fibre !== item.fibre || group.items.length === rows * 6) groups.push(group = { fibre: item.fibre, items: [] });
    item.row = group.items.length % rows;
    // The lower ones of a pair stand on their head, as in a real switch.
    const turned = item.row % 2 === 1;
    item.number = h('b', {}, item.key);
    item.speed = h('small', {});
    item.power = h('i', { class: 'power wui-icon-bolt' });
    item.busy = h('i', { class: 'busy' });
    item.busy.style.setProperty('--late', `${-((i * 7) % 11) / 10}s`);
    item.node = h('button', { type: 'button', role: 'option', class: 'wui-port', 'data-turned': turned }, h('span', { class: 'text' }, item.number, item.speed), h('span', { class: 'lights' }, h('i', { class: 'link' }), item.power, item.busy), item.fibre ? fibre() : copper());
    group.items.push(item);
  });
  const wide = groups.reduce((sum, group) => sum + Math.ceil(group.items.length / rows) * (group.fibre ? 1.3 : 1), 0);
  panel.style.setProperty('--rows', String(rows));
  panel.style.setProperty('--wide', String(wide));
  panel.style.setProperty('--gaps', String(groups.length - 1));
  panel.replaceChildren(...groups.map((group) => h('div', { class: 'wui-ports-group', role: 'presentation', 'data-kind': group.fibre ? 'fibre' : null }, group.items.map((item) => item.node))));
}

function draw({ li, node, state, speed, power, busy }) {
  const [rate, watt] = [number(li.dataset.speed), number(li.dataset.poe)];
  const runs = state === 'up' || state === 'warning';
  const text = runs && rate ? short(rate) : '';
  if (speed.textContent !== text) speed.textContent = text;
  power.toggleAttribute('data-on', runs && watt > 0);
  // Four steps are enough to see; a new pace for each percent would make the blinking stumble.
  const load = runs ? number(li.dataset.load) || 0 : 0;
  const pace = String(load < 1 ? 0 : load < 15 ? 1 : load < 50 ? 2 : load < 80 ? 3 : 4);
  if (busy.dataset.pace !== pace) busy.dataset.pace = pace;
  node.toggleAttribute('data-runs', runs);
}

const label = ({ li, key, name, state }) => {
  const [rate, watt] = [number(li.dataset.speed), number(li.dataset.poe)];
  const runs = state === 'up' || state === 'warning';
  return [`${t('port')} ${key}`, name, word(state), runs && rate > 0 && long(rate), runs && watt > 0 && `${digits(watt)} W`].filter(Boolean).join(', ');
};

function about({ li, key, name, state }) {
  const [rate, watt, load] = [number(li.dataset.speed), number(li.dataset.poe), number(li.dataset.load)];
  const runs = state === 'up' || state === 'warning';
  const bar = h('i', { class: 'wui-front-bar', 'aria-hidden': 'true' }, h('b'));
  bar.firstChild.style.setProperty('width', `${Math.min(100, Math.max(0, load || 0))}%`);
  return [
    h('div', { class: 'wui-front-head' }, h('span', { class: 'wui-front-key' }, key), h('span', { class: 'wui-front-name' }, h('strong', {}, name || `${t('port')} ${key}`), li.dataset.about && h('small', { class: 'wui-muted' }, li.dataset.about)), badge(state, word(state))),
    h('div', { class: 'wui-front-facts' }, runs && rate > 0 && fact(t('speed'), long(rate)), runs && watt > 0 && fact(t('overCable'), `${digits(watt)} W`), runs && load !== null && fact(t('load'), `${digits(load, 0)} %`, bar))
  ];
}

function sum(items, budget) {
  const parts = ['up', 'warning', 'error', 'down', 'off', 'unknown'].map((state) => [state, items.filter((item) => item.state === state).length]).filter(([, count]) => count)
    .map(([state, count]) => h('span', { class: `wui-${STATES[state][0]}` }, h('i', { class: `wui-icon-${STATES[state][1]}`, 'aria-hidden': 'true' }), h('strong', {}, String(count)), ` ${word(state)}`));
  const watt = items.reduce((all, { li, state }) => all + (state === 'up' || state === 'warning' ? number(li.dataset.poe) || 0 : 0), 0);
  if (watt || budget) parts.push(h('span', {}, h('i', { class: 'wui-icon-bolt', 'aria-hidden': 'true' }), h('bdi', {}, h('strong', {}, digits(watt)), budget ? ` / ${digits(budget)} W` : ' W')));
  return parts;
}

export function start(element) {
  const list = element.matches('ol, ul') ? element : element.querySelector('ol, ul');
  return front(element, {
    className: 'wui-ports', values: ['state', 'load', 'speed', 'poe'], hint: t('choosePort'),
    keyOf: (li, i) => li.dataset.port ?? i + 1,
    build: (items, panel) => build(items, panel, Math.min(4, Math.max(1, Math.round(number(list.dataset.rows) ?? 2)))),
    draw, label, about, sum: (items) => sum(items, number(list.dataset.power))
  });
}
