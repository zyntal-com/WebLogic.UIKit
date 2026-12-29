/**
 * data-wui="uptime" on <figure data-values="1,1,0.98,0,,1">Webshop</figure>: a bar for each day (data-per="hour", "minute", "week",
 * "month"), the newest last: 1 was fine, 0.98 was out for 2 percent of it, 0 was out, empty was not measured. With words of your own
 * as JSON: [1, { "share": 0.98, "text": "Power cut" }]. The newest bar is now, or data-end="2026-12-26".
 * data-live="name" adds a bar for each value; data-now-live="name" changes the newest. data-keep="90" bars stay.
 */
import { h } from '../shared/dom.js';
import * as live from '../shared/live.js';
import { figure, look, watch } from '../shared/picture.js';
import { clock, language, t } from '../shared/text.js';
import { say } from '../shared/units.js';

/** The beginning of the minute, hour, day … that is `by` after the one of `date`. */
const PERIODS = {
  minute: [60, (d, by) => d.setMinutes(d.getMinutes() + by, 0, 0)],
  hour: [3600, (d, by) => d.setHours(d.getHours() + by, 0, 0, 0)],
  day: [86400, (d, by) => { d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + by); }],
  week: [604800, (d, by) => { d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + by * 7); }],
  month: [2629800, (d, by) => { d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() + by, 1); }]
};
const TITLE = { minute: { hour: '2-digit', minute: '2-digit' }, hour: { weekday: 'short', hour: '2-digit', minute: '2-digit' }, day: { weekday: 'long', day: 'numeric', month: 'long' }, week: { day: 'numeric', month: 'long' }, month: { month: 'long', year: 'numeric' } };

function one(value) {
  if (value !== null && typeof value === 'object') return { ...one(value.share ?? null), text: value.text };
  const number = typeof value === 'boolean' ? Number(value) : value === null || String(value).trim() === '' ? NaN : Number(value);
  // 98.5 can only be percent.
  return { share: Number.isFinite(number) ? Math.min(1, Math.max(0, number > 1 ? number / 100 : number)) : null };
}
function read(text = '') {
  if (!text.trim().startsWith('[')) return text.trim() ? text.split(',').map(one) : [];
  try {
    return JSON.parse(text).map(one);
  } catch (error) {
    console.warn('wui: data-values of an uptime could not be read.', error);
    return [];
  }
}
const toneOf = ({ share }) => (share === null ? 'neutral' : share >= 1 ? 'success' : share >= 0.95 ? 'warning' : 'danger');

export function start(element) {
  const { name, caption, undo } = figure(element, 'wui-uptime');
  const per = Object.hasOwn(PERIODS, element.dataset.per) ? element.dataset.per : 'day';
  const [seconds, shift] = PERIODS[per];
  const stop = new AbortController();
  const { signal } = stop;
  let bars = [];
  let keep = 0;
  let added = 0;

  const share = h('strong', {});
  const last = h('span', {});
  const first = h('span', {});
  const state = h('i', { role: 'img' });
  const row = h('ol', { class: 'wui-uptime-row' });
  const plot = h('div', { class: 'wui-over-plot' }, row);
  element.replaceChildren(h('div', { class: 'wui-over-head' }, state, caption, share), plot,
    h('div', { class: 'wui-over-foot' }, first, last, h('span', {}, relative(0))));

  function relative(by) {
    return new Intl.RelativeTimeFormat(language(), { numeric: 'auto' }).format(by, per);
  }
  const from = (date, by) => { const d = new Date(date); shift(d, by); return d; };
  const now = () => (element.dataset.end ? from(new Date(element.dataset.end).getTime() || Date.now(), added) : from(Date.now(), 0));
  const begins = (i) => from(now(), i - bars.length + 1);
  /** How long it was out; of the running day only what has passed counts. */
  const out = (i) => {
    const [begin, end] = [begins(i).getTime(), begins(i + 1).getTime()];
    const passed = Date.now() > begin && Date.now() < end ? Date.now() - begin : end - begin;
    const lost = ((1 - bars[i].share) * passed) / 1000;
    return say(lost > 120 ? Math.round(lost / 60) * 60 : Math.max(1, lost), 'duration'); // a share does not know the seconds
  };
  const words = (i) => {
    const bar = bars[i];
    if (bar.share === null) return [t('flowUnknown')];
    if (bar.share === 1) return [t('flowFine')];
    return [bar.share ? say(bar.share, 'share') : t('flowOut'), `${t('flowOutFor')} ${out(i)}`];
  };
  const title = (i) => begins(i).toLocaleString(language(), { ...TITLE[per], ...clock(element) });

  function dress(item, i) {
    const bar = bars[i];
    item.className = `wui-${toneOf(bar)}`;
    item.toggleAttribute('data-none', bar.share === null);
    item.toggleAttribute('data-out', bar.share !== null && bar.share < 1);
    item.style.setProperty('--up', String(bar.share ?? 0));
    item.firstChild.textContent = `${title(i)}: ${[...words(i), bar.text].filter(Boolean).join(', ')}`;
  }
  const make = () => h('li', {}, h('span', { class: 'wui-sr' }));

  /** Only what is new is made; the others get their place in time again. */
  function draw() {
    if (looking.on) return;
    while (row.children.length > bars.length) row.firstChild.remove();
    while (row.children.length < bars.length) row.append(make());
    [...row.children].forEach(dress);
    element.style.setProperty('--count', String(bars.length));
    const known = bars.filter((bar) => bar.share !== null);
    share.textContent = known.length ? say(known.reduce((sum, bar) => sum + bar.share, 0) / known.length, 'share') : '–';
    const at = bars.findLastIndex((bar) => bar.share !== null && bar.share < 1);
    const far = at < 0 ? 0 : Math.round((begins(at) - from(Date.now(), 0)) / 1000 / seconds);
    last.textContent = !known.length ? t('nothingYet') : at < 0 ? t('flowNoOutage') : `${t('flowLastOutage')} ${relative(Math.min(0, far))}`;
    first.textContent = bars.length > 1 ? relative(1 - bars.length) : '';
    const newest = bars.at(-1) || one(null);
    const tone = toneOf(newest);
    state.className = `wui-${tone} wui-icon-${{ success: 'check', warning: 'warning', danger: 'close', neutral: 'minus' }[tone]}`;
    state.setAttribute('aria-label', bars.length ? words(bars.length - 1)[0] : t('flowUnknown'));
  }

  const looking = look(plot, {
    name,
    count: () => row.children.length,
    at: (share_) => Math.min(row.children.length - 1, Math.floor(share_ * row.children.length)),
    place: (i) => (i + 0.5) / row.children.length,
    tell(i) {
      [...row.children].forEach((item, k) => item.toggleAttribute('data-here', k === i));
      const [head, more] = words(i);
      return { title: title(i), lines: [[`wui-${toneOf(bars[i])}`, null, head], ...[more, bars[i].text].filter(Boolean).map((text) => [null, text])] };
    },
    end() {
      row.querySelector('[data-here]')?.removeAttribute('data-here');
      if (waiting.length) add();
      else draw();
    }
  }, signal);

  // While somebody reads a bar the others stay where they are.
  let waiting = [];
  function add(value) {
    if (value) waiting.push(value);
    if (looking.on) return void (waiting = waiting.slice(-keep));
    for (const bar of waiting) {
      bars.push(bar);
      added++;
      row.append(make());
    }
    waiting = [];
    bars = bars.slice(-keep);
    while (row.children.length > bars.length) row.firstChild.remove();
    draw();
  }
  const fill = () => {
    bars = read(element.dataset.values);
    keep = Math.max(1, Number(element.dataset.keep) || Math.max(30, bars.length));
    bars = bars.slice(-keep);
    [waiting, added] = [[], 0];
    looking.hide();
    draw();
  };
  const offs = [
    element.dataset.live && live.on(element.dataset.live, (value) => add(one(value))),
    element.dataset.nowLive && live.on(element.dataset.nowLive, (value) => {
      const next = one(value);
      if (!bars.length) return add(next);
      bars[bars.length - 1] = { text: bars.at(-1).text, ...next };
      draw();
    })
  ].filter(Boolean);
  watch(element, ['data-values', 'data-end', 'data-keep'], fill, signal);
  element.addEventListener('wui:refresh', () => draw(), { signal });
  document.addEventListener('visibilitychange', () => document.hidden || draw(), { signal }); // it may be another day
  fill();
  return () => {
    stop.abort();
    offs.forEach((off) => off());
    looking.stop();
    element.style.removeProperty('--count');
    undo();
  };
}
