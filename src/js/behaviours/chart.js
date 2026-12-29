/**
 * data-wui="chart" on a <figure> or a <table>. Data from data-src (JSON or CSV of this site), a
 * <script type="application/json"> inside, a <table> inside, or wui.chart(element, { data }).
 *   data-type="line | area | bar | range | waterfall | histogram | candle | pie | doughnut | polar | radar | scatter |
 *   bubble | heat | treemap | funnel", data-kinds="goal:line" for bars and lines together, data-stack, data-lying,
 *   data-curve="straight | round | steps", data-points="circle | square | … | each", data-gaps="bridge", data-scale="log",
 *   data-animate="grow | wave | drop | draw | fade | pulse | none", data-legend="top | bottom | side | none",
 *   data-zoom (look closer along x: Ctrl and wheel, pinch, drag, keys), data-sync="name" (one crosshair for those charts),
 *   data-x="month", data-y="sales cost", data-names="sales:Sales; cost:Costs",
 *   data-unit=" kr.", data-height="280", data-goal="400:Goal; 250:Last year", data-bands="0-20:danger; 20-60:success"
 */
import { h } from '../shared/dom.js';
import * as live from '../shared/live.js';
import { language, t } from '../shared/text.js';
import { Chart } from '../chart/chart.js';
import { isDate } from '../chart/data.js';

const charts = new WeakMap();
/** table -> the figure around it, for a table that comes back with its figure */
const frames = new WeakMap();
const list = (text) => (text || '').split(text?.includes(';') ? ';' : ' ').map((one) => one.trim()).filter(Boolean);
const split = (one) => /^([^:]*):?(.*)$/s.exec(one).slice(1).map((part) => part.trim());

function read({ dataset: d }) {
  const options = { type: d.type || 'line', stack: 'stack' in d, lying: 'lying' in d };
  if (d.stack === 'bars') options.stack = 'bars'; // only the bars in a pile, lines on their own
  if (d.kinds) options.kinds = Object.fromEntries(list(d.kinds).map(split)); // "goal:line sales:bar"
  for (const name of ['curve', 'gaps', 'scale', 'animate', 'legend', 'group', 'size', 'label', 'middle']) if (d[name]) options[name] = d[name];
  for (const name of ['min', 'max', 'bins', 'duration']) if (d[name]) options[name] = Number(d[name]);
  if (d.wuiColors) options.colors = d.wuiColors;
  options.zoom = 'zoom' in d;
  options.sync = d.sync || undefined;
  if ('points' in d) options.points = d.points || true;
  if (d.dashed) options.dashed = list(d.dashed);
  if ('half' in d) options.half = true;
  if ('empty' in d) options.empty = true;
  if (d.unitX) options.unitX = d.unitX;
  if (d.x) options.x = d.x;
  else if (d.live) options.x = options.type === 'histogram' ? list(d.live)[0] : 'time'; // not to be guessed from the first few values
  if (d.y) options.y = list(d.y);
  if (d.names) options.names = Object.fromEntries(list(d.names).map(split));
  if (d.unit) options.unit = d.unit;
  if (d.height) options.height = Number(d.height);
  if (d.goal) options.goals = d.goal.split(';').map(split).map(([value, name]) => ({ value: Number(value), name }));
  if (d.bands) options.bands = list(d.bands).map((one) => /^(-?[\d.]*)-(-?[\d.]*):?(.*)$/.exec(one)).filter(Boolean).map(([, from, to, tone]) => ({ from: from === '' ? undefined : Number(from), to: to === '' ? undefined : Number(to), tone }));
  return options;
}

/** Where the next live value stands: at this moment, said in the way the rows already there say it. */
function nextPlace(chart, name = 'time') {
  const key = chart.data?.x.key;
  const before = chart.source?.rows.at(-1)?.[key];
  if (before === undefined || before === null || key === undefined) return { [name]: Date.now() };
  return { [key]: isDate(before) ? Date.now() : typeof before === 'number' ? before + 1 : new Date().toLocaleTimeString(language(), chart.clock) };
}

async function fetchData(address, signal) {
  const url = new URL(address, document.baseURI);
  const answer = await fetch(url, { signal, headers: { Accept: 'application/json, text/csv' } });
  if (!answer.ok) throw new Error(String(answer.status));
  return (answer.headers.get('Content-Type') || '').includes('json') ? answer.json() : answer.text();
}

export function start(element) {
  // On a table: the figure comes around it, and the table is what "show as table" shows.
  const before = frames.get(element);
  const back = before?.contains(element);
  const own = back ? before : element.localName === 'table' ? h('figure', {}, element.caption && h('figcaption', {}, element.caption.textContent)) : null;
  const figure = own || element;
  const table = own ? element : element.querySelector('table');
  const inside = element.querySelector('script[type="application/json"]');
  if (own && !back) element.replaceWith(own);
  if (own) frames.set(element, own);
  const chart = new Chart(figure, read(element));
  charts.set(element, chart);
  if (table) table.hidden = true;
  if (own) own.append(element);
  const stop = new AbortController();
  let latest = null;
  const load = async () => {
    // Only the last one that was asked for counts: an older answer can come later than a newer one.
    latest?.abort();
    const mine = (latest = new AbortController());
    try {
      if (table) chart.update(table);
      else if (inside) chart.update(JSON.parse(inside.textContent));
      else if (element.dataset.src) {
        chart.busy(true); // the old picture stays, a little paler, until the new one is there
        const data = await fetchData(element.dataset.src, mine.signal);
        if (!mine.signal.aborted) chart.update(data);
      }
    } catch (error) {
      if (mine.signal.aborted) return;
      console.warn('wui: the chart has no data.', error);
      chart.problem(t('noChart'));
    } finally {
      if (mine === latest) chart.busy(false);
    }
  };
  stop.signal.addEventListener('abort', () => latest?.abort());
  load();
  element.addEventListener('wui:refresh', load, { signal: stop.signal });
  const changed = new MutationObserver(() => {
    Object.assign(chart.options, read(element));
    load();
  });
  // A live value (data-wui-live) becomes the next point of a chart that has data-live.
  if (element.dataset.live) {
    const names = list(element.dataset.live);
    const offs = names.map((name) => live.on(name, () => {
      chart.waits ||= setTimeout(() => {
        chart.waits = 0;
        if (stop.signal.aborted) return;
        chart.push({ ...nextPlace(chart, element.dataset.x), ...Object.fromEntries(names.map((one) => [one, live.get(one) ?? null])) }, { keep: Number(element.dataset.keep) || undefined });
      });
    }));
    stop.signal.addEventListener('abort', () => offs.forEach((off) => off()));
  }
  changed.observe(element, { attributes: true, attributeFilter: ['data-src', 'data-type', 'data-stack', 'data-lying', 'data-x', 'data-y', 'data-goal', 'data-bands', 'data-unit', 'data-wui-colors', 'data-zoom', 'data-sync'] });
  return () => {
    stop.abort();
    changed.disconnect();
    chart.destroy();
    charts.delete(element);
    if (table) table.hidden = false;
    if (own?.parentNode) own.replaceWith(element);
  };
}

/** wui.chart(figure, { type, data, x, y, … }): returns the chart; chart.update(data) draws again. */
export function make(element, { data, ...options } = {}) {
  let chart = charts.get(element);
  if (!chart || chart.stop.signal.aborted) charts.set(element, (chart = new Chart(element, options)));
  else Object.assign(chart.options, options);
  if (data !== undefined) chart.update(data);
  return chart;
}
