/**
 * data-wui="netmap" on a nested list: who hangs on whom in a network, drawn as a map. The list stays: its entries become the nodes.
 *   <ul data-wui="netmap" aria-label="Network">
 *     <li data-id="net" data-kind="internet" data-value="up">Internet
 *       <ul><li data-id="router" data-kind="router" data-note="192.168.1.1" data-load="40">Router …</ul></ul>
 * On the list: data-way="down | side | list", data-look="ring", data-fold="12" (branches with more than that start folded; 0: never),
 *   data-live="shop." (put before every live name), data-chosen="id".
 * On an entry: data-id, data-kind (internet, router, switch, wifi, server, disk, desktop, laptop, phone, printer, till, camera, tv …),
 *   data-icon, data-note (a second line, such as the address), data-value="up | slow | down", data-load="0…100",
 *   data-also="id id" (a second cable), data-folded. A link inside an entry is offered under the map when the entry is chosen.
 * data-states="asleep:Asleep:away:neutral; weak:Weak:warning:warning" (value:word:icon:tone, as data-wui="state") gives values of
 *   your own: the tone decides how it is drawn (success as up, warning as slow, danger as down, neutral or info as unknown).
 * Live: "ID.state" and "ID.load" (percent, null for unknown). Events: "wui:choose" { id, name, state, load, path }, id null for none;
 *   with a value of your own, its word as well.
 * From data: <div data-wui="netmap" data-src="/network.json">, a <script type="application/json"> inside, or a "wui:data" event
 *   with detail { nodes: [{ id, name, kind, icon, note, state, load, root }], links: [{ from, to, load, state }] }.
 */
import { askServer } from '../shared/ask.js';
import { h } from '../shared/dom.js';
import * as live from '../shared/live.js';
import { armOf, path, place, trunkOf } from '../shared/netlayout.js';
import { t } from '../shared/text.js';
import { svg, wrap } from '../shared/wrap.js';

const KINDS = { internet: 'globe', router: 'router', switch: 'switch', wifi: 'wifi', server: 'server', disk: 'disk', desktop: 'monitor', laptop: 'laptop', phone: 'phone', printer: 'print', till: 'till', camera: 'camera', tv: 'tv', speaker: 'volume', meter: 'meter', plug: 'plug', house: 'home', cloud: 'cloud' };
const STATES = { up: ['netUp', 'check', 'success'], slow: ['netSlow', 'warning', 'warning'], down: ['netDown', 'close', 'danger'], unknown: ['unknown', 'info', 'neutral'] };
const SAME = { up: 'up', true: 'up', on: 'up', online: 'up', ok: 'up', 1: 'up', slow: 'slow', warning: 'slow', weak: 'slow', down: 'down', false: 'down', off: 'down', offline: 'down', 0: 'down' };
const stateOf = (value) => (value === undefined || value === '' ? '' : SAME[String(value).toLowerCase()] || 'unknown');
const TONES = { success: 'up', warning: 'slow', danger: 'down', neutral: 'unknown', info: 'unknown' };
/** The page's own values: "value:word:icon:tone; ...". Word, icon and tone may be left out. */
const ownStates = (text) => new Map(String(text || '').split(';').map((one) => one.split(':').map((part) => part.trim())).filter(([value]) => value)
  .map(([value, word = value, icon = '', tone = '']) => [value.toLowerCase(), { word: word || value, icon, tone: Object.hasOwn(TONES, tone) ? tone : '' }]));
const loadOf = (value) => (value === undefined || value === null || value === '' || !Number.isFinite(Number(value)) ? null : Math.min(100, Math.max(0, Number(value))));
const DOTS = 22.1; // one dot and the space after it, as in _map.scss
const LEAST = 0.76; // smaller than this, names are no longer comfortable: then it becomes a list

const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** { nodes, links } as the same nested list a person would write; what is not part of the tree becomes data-also. */
function listOf(data) {
  const nodes = new Map((Array.isArray(data?.nodes) ? data.nodes : []).filter((node) => node?.id !== undefined).map((node) => [String(node.id), node]));
  const near = new Map([...nodes.keys()].map((id) => [id, []]));
  const links = (Array.isArray(data?.links) ? data.links : []).map((link) => ({ ...link, from: String(link?.from), to: String(link?.to) })).filter(({ from, to }) => from !== to && nodes.has(from) && nodes.has(to));
  for (const link of links) {
    near.get(link.from).push([link.to, link]);
    near.get(link.to).push([link.from, link]);
  }
  const heads = new Set(links.map(({ to }) => to));
  const all = [...nodes.values()];
  const first = all.find((node) => node.root) || all.find((node) => node.kind === 'internet') || all.find((node) => !heads.has(String(node.id))) || all[0];
  const items = new Map();
  const list = h('ul');
  const used = new Set();
  const add = (id, link, parent) => {
    const node = nodes.get(id);
    const item = h('li', { 'data-id': id, 'data-kind': node.kind, 'data-icon': node.icon, 'data-note': node.note, 'data-value': node.state ?? link?.state, 'data-load': link?.load ?? node.load }, String(node.name ?? id));
    items.set(id, item);
    if (!parent) list.append(item);
    else (parent.querySelector(':scope > ul') || parent.appendChild(h('ul'))).append(item);
  };
  // Nearest first, so everybody hangs on the shortest way to the start.
  for (const start of [first, ...all]) {
    if (!start || items.has(String(start.id))) continue;
    add(String(start.id), null, null);
    const queue = [String(start.id)];
    for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
      for (const [next, link] of near.get(id)) {
        if (items.has(next)) continue;
        used.add(link);
        add(next, link, items.get(id));
        queue.push(next);
      }
    }
  }
  for (const link of links) {
    if (used.has(link)) continue;
    const item = items.get(link.from);
    item.dataset.also = `${item.dataset.also || ''} ${link.to}`.trim();
  }
  return list;
}

export function start(element) {
  const inside = element.querySelector('script[type="application/json"]');
  const fresh = element.localName !== 'ul' && !element.querySelector('ul') ? element.appendChild(h('ul')) : null;
  const made = wrap(element, 'ul', 'wui-map');
  const { box } = made;
  let list = made.control;
  const settings = element.dataset;
  const stop = new AbortController();
  const { signal } = stop;

  // ── What is drawn ──
  const lines = svg('svg', { 'aria-hidden': 'true' });
  const world = h('div', { class: 'wui-map-world' }, lines);
  const port = h('div', { class: 'wui-map-port', role: 'group', 'aria-label': element.getAttribute('aria-label') || list.getAttribute('aria-label') }, world);
  const tool = (icon, word, run) => h('button', { type: 'button', class: `wui-tool wui-icon-${icon}`, 'aria-label': t(word), title: t(word), on: { click: run } });
  const zooms = [tool('minus', 'netZoomOut', () => zoom(1 / 1.35)), tool('plus', 'netZoomIn', () => zoom(1.35)), tool('fit', 'netFit', () => fit(true))];
  const swap = tool('menu', 'netAsList', () => {
    choice = port.dataset.look === 'list' ? (look() === 'list' ? 'down' : look()) : 'list';
    arrange(true);
  });
  const said = h('p', { class: 'wui-map-said' });
  const told = h('span', { class: 'wui-sr', role: 'status' });
  const foot = h('div', { class: 'wui-map-foot' }, said, h('div', { class: 'wui-tools' }, zooms, swap), told);
  list.after(port, foot);
  world.append(list);

  const nodes = new Map();
  let roots = [];
  let chosen = null;
  let choice = null; // what somebody asked for with the button; it wins over the width
  const folds = new Map(); // id -> folded, as somebody left it
  const look = () => (settings.look === 'ring' ? 'ring' : ['side', 'list'].includes(settings.way) ? settings.way : 'down');

  // ── From the list to nodes ──
  const name = settings.live || '';
  function wire() {
    const [track, dots] = [svg('path', { class: 'track' }), svg('path', { class: 'dots' })];
    return { track, dots, box: svg('g', { class: 'wui-map-link' }, track, dots), load: 0, run: null };
  }
  function read(item, parent, i) {
    const own = [...item.childNodes].filter((node) => node.localName !== 'ul');
    const words = own.map((node) => node.textContent).join(' ').replace(/\s+/g, ' ').trim();
    let id = item.dataset.id || `${parent?.id ?? 'n'}-${i}`;
    while (nodes.has(id)) id += '\''; // the same name twice: both are drawn
    const node = { id, item, own, before: [...item.childNodes], parent, name: words, kids: [], all: [], w: 0, h: 0, r: 0, now: null, link: own.map((one) => (one.localName === 'a' ? one : one.querySelector?.('a'))).find(Boolean) };
    nodes.set(id, node);
    const branch = item.querySelector(':scope > ul');
    node.all = branch ? [...branch.children].filter((one) => one.localName === 'li').map((one, k) => read(one, node, k)) : [];
    node.hub = node.all.length > 0;
    node.branch = branch;
    const icon = item.dataset.icon || KINDS[item.dataset.kind] || (node.hub ? 'switch' : 'monitor');
    node.sign = h('i', { class: /^[a-z]+$/.test(icon) ? `wui-icon-${icon}` : null, 'aria-hidden': 'true' });
    node.word = h('b', {});
    node.note = h('span', {}, item.dataset.note || '');
    node.percent = h('span', { class: 'wui-map-load' });
    node.card = h('button', { type: 'button', class: 'wui-map-node', tabindex: '-1', 'aria-pressed': 'false', 'data-kind': item.dataset.kind, 'data-hub': node.hub }, node.sign, h('span', { class: 'wui-map-name' }, words), h('small', {}, node.word, node.note), node.percent);
    node.fold = node.all.length > 1 ? h('button', { type: 'button', class: 'wui-map-fold', tabindex: '-1' }) : null;
    // The way in is the card and, on the one that has the focus, its fold button.
    item.replaceChildren(node.card, ...(node.fold ? [node.fold] : []), ...(branch ? [branch] : []));
    const many = Number(settings.fold ?? 12);
    node.folded = Boolean(node.fold) && (folds.get(id) ?? ('folded' in item.dataset || (many > 0 && node.all.length > many)));
    if (parent) node.wire = wire();
    // Devices in a column share a trunk: one line as thick as the busiest of them, and a short arm to each.
    if (node.hub) {
      node.trunk = wire();
      node.trunk.box.classList.add('trunk');
    }
    ({ state: node.state, own: node.custom } = valueOf(live.get(`${name}${id}.state`) ?? item.dataset.value));
    node.load = loadOf(live.get(`${name}${id}.load`) ?? item.dataset.load);
    return node;
  }
  function release() {
    for (const node of nodes.values()) {
      node.wire?.run?.cancel();
      node.trunk?.run?.cancel();
      const mine = node.card.parentNode === node.item;
      node.fold?.remove();
      node.card.remove();
      if (mine && (!node.branch || node.branch.parentNode === node.item)) node.item.replaceChildren(...node.before);
      else if (mine) node.item.prepend(...node.own);
      if (node.branch) node.branch.hidden = false;
    }
    nodes.clear();
  }
  const halo = svg('path', { class: 'wui-map-way' });
  const circles = svg('g', { class: 'wui-map-rings' });
  let extras = [];
  function build() {
    const focus = [...nodes.values()].find((node) => node.card === document.activeElement)?.id;
    const old = new Map([...nodes].map(([id, node]) => [id, node.now]));
    release();
    roots = [...list.children].filter((one) => one.localName === 'li').map((one, i) => read(one, null, i));
    extras = [];
    for (const node of nodes.values()) {
      node.now = old.get(node.id) || null;
      for (const id of (node.item.dataset.also || '').split(/\s+/)) {
        const other = nodes.get(id);
        if (!other || other === node) continue;
        extras.push({ from: node, to: other, line: svg('path', { class: 'wui-map-also' }) });
        node.card.append(h('span', { class: 'wui-sr' }, `, ${t('netAlso')} ${other.name}`));
      }
    }
    lines.replaceChildren(circles, halo, ...extras.map(({ line }) => line), ...[...nodes.values()].flatMap((node) => [node.trunk?.box, node.wire?.box]).filter(Boolean));
    port.classList.toggle('wui-map-empty', nodes.size === 0);
    port.dataset.empty = t('noData');
    nodes.forEach(paint);
    const first = nodes.get(focus) || roots[0];
    if (first) reach(first);
    choose(nodes.get(chosen?.id) || nodes.get(settings.chosen) || null, true);
    arrange();
    if (focus !== undefined) nodes.get(focus)?.card.focus({ preventScroll: true });
    sizes.disconnect();
    sizes.observe(port);
    if (first) sizes.observe(roots[0].card);
    watch.takeRecords();
  }

  // ── One node's state and load ──
  /** What a value means: one of the four states the map draws, and the page's own words for it when it has them. */
  function valueOf(value) {
    const own = (value !== undefined && value !== '' && ownStates(settings.states).get(String(value).toLowerCase())) || null;
    const state = own?.tone ? TONES[own.tone] : stateOf(value);
    return { state, own };
  }
  /** Word, icon, tone and state of a node, or null when it says nothing. */
  function shownAs(node) {
    if (!node.state) return null;
    const [word, icon, tone] = STATES[node.state];
    const own = node.custom;
    return { state: node.state, word: own ? own.word : t(word), icon: own?.icon || icon, tone: own?.tone || tone, own: Boolean(own) };
  }
  function paint(node) {
    const shown = shownAs(node);
    const tone = shown?.tone;
    node.card.classList.remove(...Object.keys(TONES).map((one) => `wui-${one}`));
    if (tone && node.state !== 'up') node.card.classList.add(`wui-${tone}`);
    if (node.state) node.card.dataset.state = node.state;
    else delete node.card.dataset.state;
    // A quiet network stays quiet: "up" is only written where there is no second line, the others always.
    node.word.className = shown ? (node.state !== 'up' || shown.own || !node.note.textContent ? `wui-icon-${shown.icon}` : 'wui-sr') : '';
    node.word.textContent = shown?.word || '';
    if (node.wire) {
      const { box: g } = node.wire;
      g.dataset.state = node.state;
      g.classList.toggle('wui-warning', node.state === 'slow');
      g.classList.toggle('wui-danger', node.state === 'down');
      g.classList.toggle('wui-neutral', node.state === 'unknown');
    }
    flow(node);
  }
  function flow(node) {
    const text = node.load === null ? '' : `${Math.round(node.load)}%`;
    if (node.percent.textContent !== text) node.percent.textContent = text;
    if (!node.wire) return;
    carry(node.wire, node.state === 'down' ? 0 : node.load || 0);
    if (node.hooked) share(node.parent);
  }
  const share = (node) => carry(node.trunk, Math.max(0, ...node.kids.map((kid) => (kid.hooked ? kid.wire.load : 0))));
  function carry(one, load) {
    one.load = load;
    one.box.style.setProperty('--load', (load / 100).toFixed(2));
    one.box.toggleAttribute('data-flows', load > 0);
    run(one);
  }
  // The dots: a dash that wanders. The speed follows the load without a jump.
  let seen = false;
  const moving = () => seen && !document.hidden && !calm.matches;
  function run(one) {
    if (!one.load || !one.shown || !moving()) return void one.run?.pause();
    one.run ||= one.dots.animate([{ strokeDashoffset: DOTS }, { strokeDashoffset: 0 }], { duration: 1300, iterations: Infinity });
    one.run.updatePlaybackRate(0.35 + one.load / 55);
    if (one.run.playState !== 'running') one.run.play();
  }
  const runAll = () => nodes.forEach((node) => [node.wire, node.trunk].forEach((one) => one && run(one)));

  // ── Words under the map ──
  const rate = h('span', { class: 'wui-map-rate' });
  const below = (node) => node.all.reduce((sum, kid) => [...sum, kid, ...below(kid)], []);
  /** By word, up first and unknown last: [{ state, word, icon, tone, own, sum }]. */
  function count(list_) {
    const sums = new Map();
    for (const node of list_) {
      const shown = shownAs(node);
      if (!shown) continue;
      const key = JSON.stringify([shown.state, shown.word]);
      if (!sums.has(key)) sums.set(key, { ...shown, sum: 0 });
      sums.get(key).sum++;
    }
    const order = Object.keys(STATES);
    return [...sums.values()].sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state));
  }
  const toned = (shown, words) => h('span', { class: `wui-map-count wui-${shown.tone} wui-icon-${shown.icon}` }, words);
  function summary() {
    for (const node of nodes.values()) {
      if (!node.fold) continue;
      const bad = node.folded ? count(below(node)).filter(({ state }) => state === 'down' || state === 'slow') : [];
      const worst = bad.at(-1);
      node.fold.className = `wui-map-fold${worst ? ` wui-${worst.tone} wui-icon-${worst.icon}` : ''}${node.folded ? '' : ' wui-icon-minus'}`;
      node.fold.textContent = node.folded ? `+${below(node).length}` : '';
      node.fold.setAttribute('aria-expanded', String(!node.folded));
      node.fold.setAttribute('aria-label', [`${t(node.folded ? 'unfold' : 'fold')}: ${node.name}`, `${below(node).length} ${t('netDevices')}`, ...bad.map(({ sum, word }) => `${sum} ${word}`)].join(', '));
    }
    if (!chosen) {
      // The page's own words are written as the page wrote them.
      said.replaceChildren(...count([...nodes.values()]).map((one) => toned(one, `${one.sum} ${one.own ? one.word : one.word.toLocaleLowerCase()}`)));
      return;
    }
    said.replaceChildren(
      h('span', { class: 'wui-map-path' }, way(chosen).map((node, i, all) => h(i === all.length - 1 ? 'strong' : 'span', {}, node.name))),
      chosen.state && toned(shownAs(chosen), shownAs(chosen).word), ...[chosen.item.dataset.note && h('span', {}, chosen.item.dataset.note), rate, chosen.link?.href && h('a', { href: chosen.link.href, target: chosen.link.target || null, rel: chosen.link.rel || null }, t('openIt'))].filter(Boolean));
    said.querySelectorAll(':scope > :empty:not(.wui-map-rate)').forEach((one) => one.remove());
    sayRate();
  }
  function sayRate() {
    const text = chosen && chosen.load !== null ? `${Math.round(chosen.load)}% ${t('netLoad')}` : '';
    if (rate.textContent !== text) rate.textContent = text;
  }
  // News is told in one go, at most every few seconds; loads are never told.
  let news = new Map();
  let newsTimer = 0;
  function tell(node) {
    news.set(node, shownAs(node)?.word || t('unknown'));
    newsTimer ||= setTimeout(() => {
      newsTimer = 0;
      const list_ = [...news].filter(([one]) => nodes.get(one.id) === one);
      news = new Map();
      told.textContent = list_.length > 3 ? count(nodes.values()).map(({ sum, word }) => `${sum} ${word}`).join(', ') : list_.map(([one, word]) => `${one.name}: ${word}`).join(', ');
    }, 2500);
  }

  // ── Choosing ──
  const way = (node) => (node ? [...way(node.parent), node] : []);
  function mark() {
    const on = new Set(way(chosen));
    const kept = new Set(chosen ? below(chosen) : []);
    for (const node of nodes.values()) {
      const part = !chosen ? '' : node === chosen ? 'self' : on.has(node) ? 'way' : kept.has(node) ? 'below' : 'other';
      node.card.dataset.part = part;
      node.card.setAttribute('aria-pressed', String(node === chosen));
      if (node.fold) node.fold.dataset.part = part;
      if (node.wire) node.wire.box.dataset.part = part;
      if (node.trunk) node.trunk.box.dataset.part = on.has(node) && node !== chosen ? 'way' : part;
    }
    box.toggleAttribute('data-choosing', Boolean(chosen));
  }
  function choose(node, quiet = false) {
    const before = chosen;
    chosen = node;
    let opened = false;
    for (let one = node?.parent; one; one = one.parent) {
      if (!one.folded) continue;
      one.folded = false;
      folds.set(one.id, false);
      opened = true;
    }
    mark();
    if (opened && !quiet) arrange(true);
    drawWay();
    summary();
    if (quiet) return;
    if (node) reveal(node);
    if (before === node) return;
    if (node) told.textContent = way(node).map((one) => one.name).join(', ');
    element.dispatchEvent(new CustomEvent('wui:choose', { bubbles: true, detail: node ? { id: node.id, name: node.name, state: node.state, ...(node.custom && { word: node.custom.word }), load: node.load, path: way(node).map((one) => one.id) } : { id: null, path: [] } }));
  }
  const drawWay = () => halo.setAttribute('d', way(chosen).filter((node) => node.now?.length > 2).map((node) => path(node.now.slice(2))).join(''));

  // ── Where everything stands ──
  const visible = () => {
    const all = [];
    const walk = (node) => {
      all.push(node);
      node.kids.forEach(walk);
    };
    roots.forEach(walk);
    return all;
  };
  let size = { width: 0, height: 0, rings: [] };
  const view = { x: 0, y: 0, k: 1 };
  let least = LEAST;
  let width = 0;

  function measure(kind, stack) {
    port.dataset.look = kind;
    const style = getComputedStyle(world);
    const options = (em) => ({ way: kind, em, stack, width: width - 2 * pad(), rtl: style.direction === 'rtl' });
    const em = parseFloat(style.fontSize);
    const all = visible();
    for (const node of all) node.card.style.removeProperty('width');
    if (kind === 'list') {
      // A name may take two lines at the width its card will have; the first round tells that width.
      place(roots, options(em));
      for (const node of all) node.card.style.setProperty('width', `${node.w}px`);
    }
    for (const node of all) [node.w, node.h, node.r] = [node.card.offsetWidth + 1, node.card.offsetHeight, node.sign.offsetHeight / 2];
    return place(roots, options(em));
  }
  const pad = () => (width < 480 ? 7 : 20);
  const room = (natural) => (width - 2 * pad()) / natural.width;

  let cancel = () => {};
  /** Glides from 0 to 1; at once when nobody sees it or somebody asked for calm. */
  function glide(step) {
    cancel();
    if (calm.matches || document.hidden || !seen) return step(1);
    const from = performance.now();
    let frame = requestAnimationFrame(function next(now) {
      const share = Math.min(1, Math.max(0, now - from) / 280);
      step(1 - (1 - share) ** 3);
      if (share < 1) frame = requestAnimationFrame(next);
    });
    cancel = () => {
      cancelAnimationFrame(frame);
      cancel = () => {};
      step(1);
    };
  }

  function show(one, on_) {
    if (!one) return;
    one.shown = Boolean(on_);
    one.box.style.setProperty('display', on_ ? 'inline' : 'none');
  }
  function arrange(smooth = false) {
    cancel();
    width = port.clientWidth;
    if (!width || !nodes.size) return;
    port.toggleAttribute('data-narrow', width < 420);
    for (const node of nodes.values()) {
      node.kids = node.folded ? [] : node.all;
      if (node.branch) node.branch.hidden = node.folded;
    }
    const wanted = choice || look();
    least = choice ? 0.3 : LEAST;
    size = measure(wanted, 3);
    if (wanted === 'down' && room(size) < 1) {
      const other = measure(wanted, 2);
      size = other.width < size.width ? other : measure(wanted, 3);
    }
    if (!choice && wanted !== 'list' && room(size) < LEAST) size = measure('list');
    const kind = port.dataset.look;
    const flat = kind === 'list';
    zooms.forEach((button) => { button.hidden = flat; });
    swap.className = `wui-tool wui-icon-${flat ? 'network' : 'menu'}`;
    swap.title = t(flat ? 'netAsMap' : 'netAsList');
    swap.setAttribute('aria-label', swap.title);
    swap.hidden = flat && !choice && look() === 'list';
    lines.setAttribute('width', size.width);
    lines.setAttribute('height', size.height);
    circles.replaceChildren(...size.rings.map((ring) => svg('ellipse', ring)));
    const shown = visible();
    const there = new Set(shown);
    for (const node of nodes.values()) {
      show(node.wire, there.has(node) && node.line);
      show(node.trunk, there.has(node) && node.kids.some((kid) => kid.hooked));
      if (node.trunk) share(node);
      if (!there.has(node)) node.now = null;
    }
    for (const { from, to, line } of extras) line.style.setProperty('display', !flat && there.has(from) && there.has(to) ? 'inline' : 'none');
    // Those that were not there come out of the one they hang on.
    const from = new Map(shown.map((node) => {
      node.card.style.setProperty('width', `${node.w}px`);
      const goal = [node.x, node.y, ...(node.line || [])];
      const origin = node.parent?.now || (node.parent && [node.parent.x, node.parent.y]);
      const start = node.now || (origin && smooth ? [origin[0], origin[1], ...(node.line || []).map((_, i) => node.line[i % 2])] : goal);
      return [node, [goal, start.length === goal.length ? start : goal]];
    }));
    const height = tall(kind);
    const goal = home(height);
    const start = { ...view };
    port.style.setProperty('height', `${height}px`);
    const step = (share) => {
      const mix = (a, b) => a + (b - a) * share;
      for (const [node, [to, at]] of from) {
        node.now = share === 1 ? to : to.map((v, i) => mix(at[i], v));
        draw(node, kind);
      }
      drawWay();
      for (const { from: a, to: b, line } of extras) if (a.now && b.now) line.setAttribute('d', beside(a, b));
      if (goal) look_({ x: mix(start.x, goal.x), y: mix(start.y, goal.y), k: mix(start.k, goal.k) });
    };
    if (smooth) glide(step);
    else step(1);
    runAll();
    summary();
  }
  function draw(node, kind) {
    const [x, y, ...line] = node.now;
    node.card.style.setProperty('transform', `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`);
    if (line.length) {
      const d = node.hooked ? armOf(line) : path(line);
      node.wire.track.setAttribute('d', d);
      node.wire.dots.setAttribute('d', d);
      if (node.hooked && node.parent.kids.findLast((kid) => kid.hooked) === node) for (const part of [node.parent.trunk.track, node.parent.trunk.dots]) part.setAttribute('d', trunkOf(line));
    }
    if (!node.fold) return;
    // On the line that leaves the card; in a ring at the edge of its circle.
    const rtl = port.dataset.rtl === '';
    const first = node.kids[0]?.now;
    let at = { down: [first?.length > 2 ? first[2] : x + node.w / 2, y + node.h + 13], side: [rtl ? x - 13 : x + node.w + 13, y + node.h / 2], ring: [x + node.w / 2 + node.r * 0.78, y + node.r * 0.3], list: [rtl ? x : x + node.w, y + node.h / 2] }[kind];
    if (node.folded && kind === 'down') at = [x + node.w / 2, y + node.h + 13];
    node.fold.style.setProperty('transform', `translate(${at[0].toFixed(1)}px,${at[1].toFixed(1)}px) translate(${kind === 'list' ? (rtl ? '12%' : '-112%') : '-50%'},-50%)`);
  }
  const middle = (node) => [node.now[0] + node.w / 2, port.dataset.look === 'ring' ? node.now[1] + node.r : node.now[1] + node.h / 2];
  function beside(a, b) {
    const [[ax, ay], [bx, by]] = [middle(a), middle(b)];
    // Neighbours in a row or a column: around what stands between them, not behind it.
    const kind = port.dataset.look;
    const em = (size.height && a.h / 3) || 15;
    if (kind === 'side' && Math.abs(a.now[0] - b.now[0]) < 2) {
      const [x, out, low] = port.dataset.rtl === '' ? [ax - a.w / 2, -3 * em, a.h / 4] : [ax + a.w / 2, 3 * em, a.h / 4];
      return `M${x},${ay + low}C${x + out},${ay + low} ${x + out},${by - low} ${x},${by - low}`;
    }
    if (kind === 'down' && a.now[1] === b.now[1]) return `M${ax},${ay - a.h / 2}C${ax},${ay - a.h / 2 - 2.4 * em} ${bx},${by - b.h / 2 - 2.4 * em} ${bx},${by - b.h / 2}`;
    const [mx, my] = [(ax + bx) / 2 + (by - ay) * 0.18, (ay + by) / 2 - (bx - ax) * 0.18];
    return `M${ax.toFixed(1)},${ay.toFixed(1)}Q${mx.toFixed(1)},${my.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)}`;
  }

  // ── Looking: moving and zooming ──
  function tall(kind) {
    const all = size.height * Math.min(1, Math.max(least, room(size))) + 2 * pad();
    return kind === 'list' ? all : Math.max(Math.min(all, Math.max(360, innerHeight * 0.82)), choice ? 300 : 0);
  }
  const everything = (height = port.clientHeight) => Math.min(1, room(size), (height - 2 * pad()) / size.height);
  const middleOf = (k, height) => ({ k, x: (width - size.width * k) / 2, y: (height - size.height * k) / 2 });
  /** Where a map begins: all of it, or, when names would be too small, the root with what fits around it. */
  function home(height) {
    if (port.dataset.look === 'list') return { x: pad(), y: pad(), k: 1 };
    const k = Math.max(least, everything(height));
    const goal = middleOf(k, height);
    const root = roots[0];
    if (size.height * k > height - pad()) goal.y = port.dataset.look === 'down' ? pad() : height / 2 - (root.y + root.h / 2) * k;
    if (size.width * k > width) goal.x = port.dataset.look === 'side' ? (port.dataset.rtl === '' ? width - pad() - size.width * k : pad()) : width / 2 - (root.x + root.w / 2) * k;
    return inside_(goal, height);
  }
  /** Nobody can lose the map: small ones stay in the middle, large ones keep to their edges. */
  function inside_(goal, height = port.clientHeight) {
    const keep = (at, whole, all) => (whole <= all ? (all - whole) / 2 : Math.min(pad(), Math.max(all - whole - pad(), at)));
    return { k: goal.k, x: keep(goal.x, size.width * goal.k, width), y: keep(goal.y, size.height * goal.k, height) };
  }
  function look_(goal) {
    Object.assign(view, goal);
    world.style.setProperty('transform', `translate(${view.x.toFixed(1)}px,${view.y.toFixed(1)}px) scale(${view.k.toFixed(3)})`);
    for (const [key, value] of [['--x', `${view.x.toFixed(1)}px`], ['--y', `${view.y.toFixed(1)}px`], ['--k', view.k.toFixed(3)]]) port.style.setProperty(key, value);
    port.toggleAttribute('data-large', port.dataset.look !== 'list' && (size.width * view.k > width + 1 || size.height * view.k > port.clientHeight + 1));
  }
  function glideTo(goal) {
    const start = { ...view };
    glide((share) => look_({ x: start.x + (goal.x - start.x) * share, y: start.y + (goal.y - start.y) * share, k: start.k + (goal.k - start.k) * share }));
  }
  const limits = () => [Math.min(everything(), LEAST), 2.5];
  function zoomed(by, x = width / 2, y = port.clientHeight / 2) {
    const k = Math.min(limits()[1], Math.max(limits()[0], view.k * by));
    return inside_({ k, x: x - ((x - view.x) / view.k) * k, y: y - ((y - view.y) / view.k) * k });
  }
  function zoom(by) {
    cancel();
    const at = chosen && chosen.now ? middle(chosen).map((v, i) => v * view.k + (i ? view.y : view.x)) : [];
    glideTo(zoomed(by, ...at));
  }
  function fit() {
    cancel();
    glideTo(inside_(middleOf(everything(), port.clientHeight)));
  }
  /** Moves the map just enough to show a node. */
  function reveal(node) {
    if (port.dataset.look === 'list' || !node.now) return;
    cancel();
    const [left, top] = [view.x + node.now[0] * view.k, view.y + node.now[1] * view.k];
    const off = (from, length, all) => (from < pad() ? pad() - from : from + length > all - pad() ? all - pad() - from - length : 0);
    const [dx, dy] = [off(left, node.w * view.k, width), off(top, node.h * view.k, port.clientHeight)];
    if (dx || dy) glideTo(inside_({ k: view.k, x: view.x + dx, y: view.y + dy }));
  }

  // ── Hands and keys ──
  const on = (target, type, handler, more = {}) => target.addEventListener(type, handler, { signal, ...more });
  const nodeOf = (target) => [...nodes.values()].find((node) => node.card === target.closest?.('.wui-map-node') || (node.fold && node.fold === target.closest?.('.wui-map-fold')));
  let current = null;
  function reach(node) {
    if (current) [current.card, current.fold].forEach((one) => one?.setAttribute('tabindex', '-1'));
    current = node;
    [node.card, node.fold].forEach((one) => one?.setAttribute('tabindex', '0'));
  }
  function fold(node) {
    node.folded = !node.folded;
    folds.set(node.id, node.folded);
    if (node.folded && chosen && way(chosen).includes(node) && chosen !== node) choose(node);
    arrange(true);
    reveal(node);
  }
  let dragged = false;
  on(world, 'click', (event) => {
    if (dragged) return;
    const node = nodeOf(event.target);
    if (!node) return void (chosen && event.target.closest('.wui-map-port') && choose(null));
    reach(node);
    if (event.target.closest('.wui-map-fold')) fold(node);
    else choose(node === chosen ? null : node);
  });
  on(port, 'click', (event) => {
    if (!dragged && chosen && event.target === port) choose(null);
  });
  on(world, 'focusin', ({ target }) => {
    const node = nodeOf(target);
    if (!node) return;
    reach(node);
    if (target.matches(':focus-visible')) {
      box.dataset.active = '';
      reveal(node);
    }
  });
  on(box, 'focusout', ({ relatedTarget }) => relatedTarget && !box.contains(relatedTarget) && delete box.dataset.active);
  on(document, 'pointerdown', ({ target }) => port.contains(target) || delete box.dataset.active);

  /** The nearest in that direction; what stands to the side counts as further away. */
  function next(from, [dx, dy]) {
    const [x, y] = middle(from);
    let best = null;
    for (const node of visible()) {
      if (node === from || !node.now) continue;
      const [nx, ny] = middle(node);
      const ahead = (nx - x) * dx + (ny - y) * dy;
      const aside = Math.abs((nx - x) * dy) + Math.abs((ny - y) * dx);
      if (ahead < 4 || aside > ahead * 4) continue;
      const far = ahead + aside * 2;
      if (!best || far < best.far) best = { node, far };
    }
    return best?.node;
  }
  on(world, 'keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const node = nodeOf(event.target);
    const by = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[event.key];
    const flat = port.dataset.look === 'list';
    let to;
    if (by && node) {
      const all = visible();
      if (flat && by[1]) to = all[all.indexOf(node) + by[1]];
      else if (flat) {
        // As in every list with branches: towards the inside opens, outwards closes or goes to the parent.
        const inward = by[0] === (port.dataset.rtl === '' ? -1 : 1);
        if (inward === node.folded && node.fold) fold(node);
        else to = inward ? node.kids[0] : node.parent;
      } else to = next(node, by);
    } else if (event.key === 'Home') [to] = roots;
    else if (event.key === 'End') to = visible().at(-1);
    else if (event.key === 'Escape' && chosen) choose(null);
    else if (!flat && ['+', '=', '-', '0'].includes(event.key)) event.key === '0' ? fit() : zoom(event.key === '-' ? 1 / 1.35 : 1.35);
    else return;
    event.preventDefault();
    if (!to) return;
    reach(to);
    to.card.focus({ preventScroll: true });
    if (flat) to.card.scrollIntoView({ block: 'nearest' });
  });

  // The wheel belongs to the page until somebody has pressed or reached the map; at its limits the page gets it back.
  on(port, 'wheel', (event) => {
    if (!('active' in box.dataset) || port.dataset.look === 'list') return;
    const at = port.getBoundingClientRect();
    const goal = zoomed(Math.exp(-event.deltaY * (event.deltaMode ? 0.05 : event.ctrlKey ? 0.01 : 0.0016)), event.clientX - at.x, event.clientY - at.y);
    if (Math.abs(goal.k - view.k) < 0.001) return;
    event.preventDefault();
    cancel();
    look_(goal);
  }, { passive: false });
  const fingers = new Map();
  let grip = null;
  const gripNow = () => {
    const at = port.getBoundingClientRect();
    const all = [...fingers.values()];
    const x = all.reduce((sum, one) => sum + one[0], 0) / all.length - at.x;
    const y = all.reduce((sum, one) => sum + one[1], 0) / all.length - at.y;
    return { x, y, wide: all.length > 1 ? Math.hypot(all[0][0] - all[1][0], all[0][1] - all[1][1]) : 0 };
  };
  on(port, 'pointerdown', (event) => {
    box.dataset.active = '';
    if (event.button !== 0 || port.dataset.look === 'list') return void (dragged = false);
    if (!fingers.size) dragged = false;
    fingers.set(event.pointerId, [event.clientX, event.clientY]);
    grip = gripNow();
  });
  on(port, 'pointermove', (event) => {
    if (!fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, [event.clientX, event.clientY]);
    const now = gripNow();
    if (!dragged) {
      if (Math.hypot(now.x - grip.x, now.y - grip.y) < 5 && Math.abs(now.wide - grip.wide) < 5) return;
      dragged = true;
      cancel();
      port.dataset.held = '';
      for (const id of fingers.keys()) port.setPointerCapture(id);
    }
    const by = grip.wide && now.wide ? now.wide / grip.wide : 1;
    const goal = zoomed(by, grip.x, grip.y);
    look_(inside_({ k: goal.k, x: goal.x + now.x - grip.x, y: goal.y + now.y - grip.y }));
    grip = now;
  });
  const letGo = (event) => {
    if (!fingers.delete(event.pointerId)) return;
    if (fingers.size) grip = gripNow();
    else delete port.dataset.held;
  };
  for (const type of ['pointerup', 'pointercancel']) on(document, type, letGo);
  // Two fingers are for the map, one is for the page.
  on(port, 'touchmove', (event) => event.touches.length > 1 && port.dataset.look !== 'list' && event.cancelable && event.preventDefault(), { passive: false });

  // ── News from outside ──
  function hear(node, key, value) {
    if (key === 'load') {
      const load = loadOf(value);
      if (load === node.load) return;
      node.load = load;
      flow(node);
      if (node === chosen) sayRate();
      return;
    }
    const { state, own } = valueOf(value ?? 'unknown');
    if (state === node.state && own?.word === node.custom?.word && own?.icon === node.custom?.icon && own?.tone === node.custom?.tone) return;
    node.state = state;
    node.custom = own;
    paint(node);
    tell(node);
    counting ||= requestAnimationFrame(() => {
      counting = 0;
      if (!signal.aborted) summary();
    });
  }
  let counting = 0;
  const deaf = live.on('*', (value, key) => {
    const cut = key.lastIndexOf('.');
    const what = key.slice(cut + 1);
    if ((what !== 'load' && what !== 'state') || !key.startsWith(name)) return;
    const node = nodes.get(key.slice(name.length, cut));
    if (node) hear(node, what, value);
  });

  let asking = null;
  async function load() {
    asking?.abort();
    if (inside && !settings.src) return take(JSON.parse(inside.textContent));
    if (!settings.src) return build();
    const mine = (asking = new AbortController());
    port.setAttribute('aria-busy', 'true');
    try {
      const data = await askServer(settings.src, {}, { signal: mine.signal });
      if (!mine.signal.aborted) take(data);
    } catch (error) {
      if (mine.signal.aborted) return;
      console.warn('wui: the network could not be loaded.', error);
      port.dataset.empty = t('notLoaded');
      port.classList.toggle('wui-map-empty', nodes.size === 0);
      told.textContent = t('notLoaded');
    } finally {
      if (mine === asking) port.removeAttribute('aria-busy');
    }
  }
  function take(data) {
    const next_ = listOf(data);
    list.replaceChildren(...next_.childNodes);
    build();
  }

  // Entries that come, go or are changed by code or by an updater.
  const watch = new MutationObserver((changes) => {
    const entry = (node) => node.localName === 'li' || node.localName === 'ul';
    if (changes.some((one) => one.type === 'childList' && [...one.addedNodes, ...one.removedNodes].some(entry)) || [...nodes.values()].some((node) => node.card.parentNode !== node.item)) return build();
    for (const { type, target, attributeName } of changes) {
      const node = type === 'attributes' && [...nodes.values()].find((one) => one.item === target);
      if (!node) continue;
      if (attributeName === 'data-value') hear(node, 'state', target.dataset.value ?? '');
      else if (attributeName === 'data-load') hear(node, 'load', target.dataset.load);
      else if (attributeName === 'data-note') { node.note.textContent = target.dataset.note || ''; paint(node); arrange(); } else return build();
    }
  });
  const asked = new MutationObserver((changes) => {
    if (changes.some((one) => one.attributeName === 'data-src')) load();
    if (changes.some((one) => one.attributeName === 'data-chosen')) choose(nodes.get(settings.chosen) || null);
    if (changes.some((one) => one.attributeName === 'data-states')) build();
    if (changes.some((one) => ['data-way', 'data-look'].includes(one.attributeName))) {
      choice = null;
      arrange(true);
    }
  });
  asked.observe(element, { attributes: true, attributeFilter: ['data-src', 'data-way', 'data-look', 'data-chosen', 'data-states'] });

  // Another width, a tab that opens, or a theme with other sizes: laid out again, once.
  let last = '';
  const sizes = new ResizeObserver(() => {
    const style = getComputedStyle(world);
    port.toggleAttribute('data-rtl', style.direction === 'rtl');
    const key = [port.clientWidth, style.fontSize, style.fontFamily, style.getPropertyValue('--wui-control'), style.direction, roots[0]?.card.offsetHeight, foot.offsetHeight > 0].join('|');
    if (key === last || !port.clientWidth) return;
    last = key;
    arrange();
  });
  const sight = new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    runAll();
  });
  port.toggleAttribute('data-rtl', getComputedStyle(world).direction === 'rtl');
  load();
  watch.observe(list, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-value', 'data-load', 'data-note', 'data-id', 'data-kind', 'data-icon', 'data-also'] });
  sizes.observe(port);
  sight.observe(port);
  on(document, 'visibilitychange', runAll);
  on(calm, 'change', runAll);
  on(element, 'wui:refresh', () => load());
  on(element, 'wui:data', ({ detail }) => take(detail));
  document.fonts?.ready.then(() => signal.aborted || arrange());

  return () => {
    stop.abort();
    asking?.abort();
    deaf();
    cancel();
    clearTimeout(newsTimer);
    cancelAnimationFrame(counting);
    for (const one of [watch, asked, sizes, sight]) one.disconnect();
    release();
    if (fresh) fresh.remove();
    else port.before(list);
    port.remove();
    foot.remove();
    delete box.dataset.active;
    delete box.dataset.choosing;
    made.unwrap();
  };
}
