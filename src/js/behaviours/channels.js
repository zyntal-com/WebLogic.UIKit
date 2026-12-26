/**
 * data-wui="channels" on a table of Wi-Fi networks: name, channel, width in MHz, strength in dBm. Each becomes a hill over the
 * channels it covers, for 2.4 and 5 GHz; the table is one press away.
 *   <table data-wui="channels" aria-label="Wi-Fi around us">
 *     <thead><tr><th>Network</th><th>Channel</th><th>Width</th><th>Signal</th></tr></thead>
 *     <tbody><tr data-own><td>Harbour</td><td>36</td><td>80</td><td data-wui-live="wifi.harbour">-48</td></tr></tbody>
 *   </table>
 * data-own marks your own networks. The picture follows the table: live values in its cells, and rows that come and go. Each band
 * says which channel is least crowded, counted from how much of it the others cover and how strong they are.
 */
import { h } from '../shared/dom.js';
import { tableTool } from '../shared/overview.js';
import { language, t } from '../shared/text.js';
import { classes, svg, wrap } from '../shared/wrap.js';

const LOW = -95; // weaker than this nobody hears it
const HIGH = -45; // the top of the scale; it rises for stronger ones and stays there, so that it does not jump
const TALL = 200; // px of a drawing at normal text size
/** Places along the picture. 5 GHz has gaps in its numbers; a place is 20 MHz wide there, and 5 MHz at 2.4 GHz. */
const PARTS = [[36, 64, 0], [100, 144, 9], [149, 177, 22]];
const BANDS = {
  2.4: { from: -1.4, to: 15.4, mhz: 5, places: Array.from({ length: 13 }, (_, i) => i + 1), at: (channel) => channel, try: () => [1, 6, 11].map((channel) => ({ channel, from: channel - 2, to: channel + 2 })),
    span: (channel, width) => (width >= 40 ? (channel < 8 ? [channel - 2, channel + 6] : [channel - 6, channel + 2]) : [channel - 2, channel + 2]) },
  5: { from: -0.9, to: 26.9, mhz: 20, places: PARTS.flatMap(([from, to]) => Array.from({ length: (Math.min(to, 165) - from) / 4 + 1 }, (_, i) => from + i * 4)), at: (channel) => { const [from, , place] = PARTS.findLast(([start]) => start <= channel) || PARTS[0]; return place + (channel - from) / 4; },
    // Wide channels stand on fixed blocks: 40 MHz is 36+40, 80 MHz is 36 to 48.
    span(channel, width) {
      const [from, , place] = PARTS.findLast(([start]) => start <= channel) || PARTS[0];
      const many = Math.max(1, Math.round(width / 20));
      const block = place + Math.floor((channel - from) / 4 / many) * many;
      return [block - 0.5, block + many - 0.5];
    },
    try(width) {
      const many = Math.max(1, Math.round(Math.min(width, 80) / 20));
      return [[36, 64], [100, 144], [149, 161]].flatMap(([from, to]) => Array.from({ length: Math.floor(((to - from) / 4 + 1) / many) }, (_, i) => from + i * many * 4)).map((channel) => { const [a, b] = this.span(channel, many * 20); return { channel, from: a, to: b, radar: channel > 48 && channel < 149 }; });
    } }
};
const HILL = 'M-1 0C-.72 0-.78-1-.36-1L.36-1C.78-1 .72 0 1 0';
const strength = (dbm, high = -30) => Math.min(1, Math.max(0.04, (dbm - LOW) / (high - LOW)));

export function start(element) {
  const made = wrap(element, 'table', 'wui-channels');
  if (!made) return;
  const { box, control: table } = made;
  const undo = classes(table, 'wui-table');
  const label = table.getAttribute('aria-label') || table.caption?.textContent.trim() || 'Wi-Fi';
  const stop = new AbortController();
  const drawn = new WeakMap(); // row -> its hill and name, so that a new strength moves them instead of drawing them again
  let nets = [];
  let here = null; // the row that is pointed at
  let slot = 0;
  let frame = 0;
  let high = HIGH;

  const views = ['2.4', '5'].map((name) => {
    const view = { name, band: BANDS[name] };
    view.best = h('span', { class: 'wui-badge wui-success wui-icon-check' });
    view.own = h('small', { class: 'wui-muted' });
    view.back = svg('g', { class: 'back' });
    view.hills = svg('g', {});
    view.words = svg('g', {});
    view.svg = svg('svg', { 'aria-hidden': 'true' }, view.back, view.hills, view.words);
    view.plot = h('div', { class: 'wui-channels-plot', tabindex: '0', role: 'group', 'data-band': name }, view.svg);
    view.node = h('div', { class: 'wui-channels-band' }, h('div', { class: 'wui-channels-top' }, h('strong', { class: 'wui-number', dir: 'ltr' }, `${Number(name).toLocaleString(language())} GHz`), view.best, view.own), view.plot);
    return view;
  });
  const now = h('div', { class: 'wui-channels-now', 'aria-hidden': 'true' });
  const status = h('p', { class: 'wui-sr', role: 'status' });
  const bands = h('div', { class: 'wui-channels-bands' }, views.map((view) => view.node));
  const behind = h('div', { class: 'wui-table-wrap wui-overview-table', hidden: true, tabindex: '0', role: 'region', 'aria-label': label });
  const tool = tableTool((on) => {
    bands.hidden = on;
    behind.hidden = !on;
    if (!on) draw();
  });
  const head = h('div', { class: 'wui-overview-head' }, now, tool);
  table.replaceWith(behind);
  behind.append(table);
  behind.style.setProperty('--own', JSON.stringify(` · ${t('wifiYours')}`));
  box.append(head, bands, behind, status);

  function read() {
    const value = (cell) => Number(cell?.dataset.wuiValue ?? cell?.textContent.replace('\u2212', '-').replace(/[^\d.-]/g, ''));
    nets = [...table.rows].filter((row) => row.cells.length > 2 && row.parentElement.localName !== 'thead' && row.querySelector('td')).map((row) => {
      const cells = [...row.cells];
      const [channel, width, dbm] = [value(cells[1]), cells.length > 3 ? value(cells[2]) || 20 : 20, value(cells.at(cells.length > 3 ? 3 : 2))];
      const band = channel >= 1 && channel <= 14 ? '2.4' : channel >= 36 && channel <= 177 ? '5' : null;
      return { row, name: cells[0].textContent.trim() || '–', channel, width, dbm, band, own: 'own' in row.dataset };
    }).filter((net) => net.band && Number.isFinite(net.dbm)).map((net) => ({ ...net, span: BANDS[net.band].span(net.channel, net.width) }));
    high = Math.min(-20, Math.max(high, ...nets.map((net) => Math.ceil(net.dbm / 5) * 5)));
    if (!nets.some((net) => net.row === here)) here = null;
  }

  /** How full a stretch is: the part others cover, each by its strength. Strong neighbours far above the noise count most. */
  const load = (from, to, others) => others.reduce((sum, net) => sum + (Math.max(0, Math.min(to, net.span[1]) - Math.max(from, net.span[0])) / (to - from)) * strength(net.dbm), 0);
  function advice({ name, band, best, own }) {
    const mine = nets.filter((net) => net.band === name && net.own);
    const others = nets.filter((net) => net.band === name && !net.own);
    // Between 50 and 144 a network has to give way to radar: only worth it when it is clearly quieter there.
    const all = band.try(mine[0]?.width ?? 80).map((one) => ({ ...one, load: load(one.from, one.to, others) + (one.radar ? 0.15 : 0) })).sort((a, b) => a.load - b.load);
    const usual = mine[0] && all.find((one) => mine[0].channel >= one.channel && one.from <= band.at(mine[0].channel) && one.to >= band.at(mine[0].channel));
    const good = usual && usual.load <= all[0].load + 0.02;
    const channel = good ? mine[0].channel : all[0].channel;
    best.textContent = `${t('wifiQuiet')}: ${channel}`;
    own.textContent = mine.length ? `${t('wifiYours')}: ${mine.map((net) => net.channel).join(', ')}` : '';
    return channel;
  }

  const describe = (net) => `${net.name}, ${t('wifiChannel')} ${net.channel}, ${net.width} MHz, ${net.dbm} dBm`;
  function detail() {
    const net = nets.find((one) => one.row === here) || nets.find((one) => one.own) || nets[0];
    if (!net) return now.replaceChildren(h('span', { class: 'wui-muted' }, t('nothingYet')));
    now.replaceChildren(h('strong', {}, net.name), ...(net.own ? [h('span', { class: 'wui-badge wui-primary' }, t('wifiYours'))] : []), h('span', {}, `${t('wifiChannel')} ${net.channel}`), h('span', { dir: 'ltr' }, `${net.width} MHz`), h('span', { dir: 'ltr' }, `${net.dbm.toLocaleString(language())} dBm`));
    for (const one of nets) for (const node of Object.values(drawn.get(one.row) || {})) if (node.toggleAttribute) node.toggleAttribute('data-here', one.row === here);
  }

  const pen = document.createElement('canvas').getContext('2d');
  function picture(view) {
    const { name, band, svg: paper, back, hills, words } = view;
    const mine = nets.filter((net) => net.band === name).sort((a, b) => a.own - b.own || a.dbm - b.dbm); // your own in front
    view.node.hidden = mine.length === 0;
    if (mine.length === 0) return;
    const wide = view.plot.clientWidth;
    if (!wide) return;
    const css = getComputedStyle(paper);
    const text = parseFloat(css.fontSize);
    pen.font = `650 ${text}px ${css.fontFamily}`;
    const measure = (word) => pen.measureText(word).width;
    const tall = Math.round((TALL * text) / 12);
    const base = tall - text * 2;
    const left = measure('-80') + 8;
    const top = text * 2; // room for a name over the strongest one
    const x = (place) => left + ((place - band.from) / (band.to - band.from)) * (wide - left);
    const y = (dbm) => base - strength(dbm, high) * (base - top);
    paper.setAttribute('viewBox', `0 0 ${wide} ${tall}`);
    paper.setAttribute('height', tall);

    const quiet = advice(view);
    const unit = x(1) - x(0);
    const every = [1, 2, 4].find((step) => step * unit > measure('100') + 9) || 4;
    const own = new Set(mine.filter((net) => net.own).map((net) => net.channel));
    const half = (channel) => measure(String(channel)) / 2 + 5;
    const special = [quiet, ...own].filter((one, i, list) => list.indexOf(one) === i && (i === 0 || Math.abs(x(band.at(one)) - x(band.at(list[0]))) > half(one) + half(list[0])));
    const marks = [];
    for (const dbm of [-40, -60, -80].filter((one) => one <= high)) marks.push(svg('path', { class: 'line', d: `M${left} ${y(dbm)}H${wide}` }), svg('text', { x: left - 6, y: y(dbm), dy: '.35em', 'text-anchor': 'end' }, String(dbm)));
    marks.push(svg('path', { class: 'ground', d: `M${left} ${base}H${wide}` }));
    band.places.forEach((channel) => {
      const place = x(band.at(channel));
      marks.push(svg('path', { class: 'tick', d: `M${place} ${base}v4` }));
      const first = name === '5' ? PARTS.find(([from, to]) => from <= channel && channel <= to)[0] : 1;
      const chosen = special.includes(channel);
      if (!chosen && (((channel - first) / (name === '5' ? 4 : 1)) % every || special.some((one) => Math.abs(x(band.at(one)) - place) < half(one) + half(channel)))) return;
      if (channel === quiet) marks.push(svg('rect', { class: 'quiet', x: place - half(channel), y: base + 5, width: half(channel) * 2, height: text * 1.4, rx: 4 }));
      marks.push(svg('text', { class: chosen ? (channel === quiet ? 'best' : 'mine') : 'number', x: place, y: base + 5 + text * 1.07, 'text-anchor': 'middle' }, String(channel)));
    });
    back.replaceChildren(...marks);

    // Hills, from the weakest to the strongest; the same ones as before only move.
    const wanted = [];
    const labels = [];
    for (const net of mine) {
      let parts = drawn.get(net.row);
      if (!parts) {
        parts = { hill: svg('path', { d: HILL }), pill: svg('rect', { rx: 4 }), word: svg('text', { 'text-anchor': 'middle' }), colour: (slot++ % 7) + 2 };
        drawn.set(net.row, parts);
      }
      const [from, to] = net.span.map(x);
      const middle = (from + to) / 2;
      parts.hill.setAttribute('class', net.own ? 'hill own' : `hill wui-c${parts.colour}`);
      parts.hill.style.transform = `translate(${middle.toFixed(1)}px, ${base}px) scale(${((to - from) / 2).toFixed(2)}, ${(base - y(net.dbm)).toFixed(2)})`;
      wanted.push(parts.hill);
      labels.push({ net, parts, middle, peak: y(net.dbm) });
    }
    if (wanted.some((node, i) => hills.children[i] !== node) || hills.children.length !== wanted.length) hills.replaceChildren(...wanted);

    // Names where there is room: your own first, then the strongest. One without room shows when it is pointed at.
    const taken = [];
    const put = [];
    for (const { net, parts, middle, peak } of labels.reverse()) {
      let word = net.name;
      const most = Math.min(wide * 0.45, text * 11);
      while (measure(word) > most && word.length > 2) word = `${word.slice(0, -2).trimEnd()}…`;
      const size = measure(word) + (net.own ? 12 : 4);
      const at = Math.min(wide - size / 2, Math.max(left + size / 2, middle));
      const line = text * 1.35;
      let bottom = null;
      for (const up of [0, 1, 2, 3]) {
        const y2 = peak - 5 - up * (line + 1);
        if (y2 - line < 0) break;
        if (taken.every((one) => at + size / 2 < one.from || at - size / 2 > one.to || y2 < one.top || y2 - line > one.bottom)) { bottom = y2; break; }
      }
      const seen = bottom !== null;
      bottom ??= Math.max(line, peak - 5);
      if (seen) taken.push({ from: at - size / 2, to: at + size / 2, top: bottom - line, bottom });
      if (parts.word.textContent !== word) parts.word.textContent = word;
      for (const node of [parts.word, parts.pill]) {
        node.toggleAttribute('data-crowded', !seen);
        node.style.transform = `translate(${at.toFixed(1)}px, ${bottom.toFixed(1)}px)`;
      }
      parts.word.setAttribute('y', (-line * 0.29).toFixed(1));
      parts.word.setAttribute('class', net.own ? 'name own' : 'name');
      parts.pill.setAttribute('class', net.own ? 'pill own' : 'pill');
      for (const [key, number] of Object.entries({ x: -size / 2, y: -line, width: size, height: line })) parts.pill.setAttribute(key, number.toFixed(1));
      put.unshift(parts.pill, parts.word);
    }
    if (put.some((node, i) => words.children[i] !== node) || words.children.length !== put.length) words.replaceChildren(...put);
    view.where = { x, base, high: y };
    view.plot.setAttribute('aria-label', `${label}, ${name} GHz: ${mine.length} ${t('wifiNetworks')}. ${view.best.textContent}. ${view.own.textContent}`);
  }
  function draw() {
    frame = 0;
    read();
    if (!bands.hidden) views.forEach(picture);
    detail();
  }
  const later = () => { frame ||= requestAnimationFrame(draw); };

  /** The hill under the pointer: the lowest one whose top is above it, so that small ones in front of large ones can be reached. */
  function under(view, event) {
    if (!view.where) return null;
    const place = view.svg.getBoundingClientRect();
    const [px, py] = [event.clientX - place.x, event.clientY - place.y];
    const all = nets.filter((net) => net.band === view.name).map((net) => ({ net, from: view.where.x(net.span[0]), to: view.where.x(net.span[1]), high: view.where.high(net.dbm) })).filter(({ from, to }) => px >= from && px <= to);
    return (all.filter(({ high }) => high <= py + 4).sort((a, b) => b.high - a.high)[0] || all.sort((a, b) => a.high - b.high)[0])?.net.row || null;
  }
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  const show = (row) => {
    if (row === here) return;
    here = row;
    detail();
  };
  for (const view of views) {
    for (const type of ['pointermove', 'pointerdown']) on(view.plot, type, (event) => show(under(view, event)));
    on(view.plot, 'pointerleave', (event) => event.pointerType === 'mouse' && show(null));
    on(view.plot, 'keydown', (event) => {
      const list = nets.filter((net) => net.band === view.name).sort((a, b) => a.span[0] + a.span[1] - b.span[0] - b.span[1] || b.dbm - a.dbm);
      const i = list.findIndex((net) => net.row === here);
      const to = { ArrowRight: i + 1, ArrowLeft: i < 0 ? list.length - 1 : i - 1, Home: 0, End: list.length - 1 }[event.key];
      if (to === undefined || list.length === 0) return;
      event.preventDefault();
      const net = list[Math.min(list.length - 1, Math.max(0, to))];
      show(net.row);
      status.textContent = describe(net);
    });
    on(view.plot, 'blur', () => show(null));
  }
  on(element, 'wui:refresh', draw);
  const changed = new MutationObserver(later);
  changed.observe(table, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['data-own', 'data-wui-value'] });
  const sizes = new ResizeObserver(later);
  sizes.observe(bands);
  draw();

  return () => {
    stop.abort();
    changed.disconnect();
    sizes.disconnect();
    cancelAnimationFrame(frame);
    if (behind.contains(table)) behind.replaceWith(table);
    else behind.remove();
    for (const part of [head, bands, status]) part.remove();
    undo();
    made.unwrap();
  };
}
