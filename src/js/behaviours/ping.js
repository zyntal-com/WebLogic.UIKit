/**
 * data-wui="ping" on <figure data-live="ping.dns" data-values="12,13,,14">Name server</figure>: how long the latest answers took, in
 * milliseconds, the newest at the right, with lowest, average, highest, jitter (how much one differs from the next) and lost ones.
 * An empty value, or null as the live value, is an answer that never came. data-slow="100" marks what took that long.
 * data-keep="60" answers stay. data-look="dots" draws dots.
 */
import { h } from '../shared/dom.js';
import * as live from '../shared/live.js';
import { figure, look, watch } from '../shared/picture.js';
import { t } from '../shared/text.js';
import { say } from '../shared/units.js';
import { numbers } from '../chart/scale.js';

const ms = (value) => (value === null ? '–' : say(value / 1000, 'duration'));
const one = (value) => {
  const number = value === null || String(value).trim() === '' ? NaN : Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
};

export function start(element) {
  const { name, caption, undo } = figure(element, 'wui-ping');
  const keep = Math.min(500, Math.max(2, Number(element.dataset.keep) || 60));
  const slow = Number(element.dataset.slow) || Infinity;
  const stop = new AbortController();
  const { signal } = stop;
  let values = [];
  let shown = []; // what is drawn; it waits while somebody reads it
  let frame = 0;

  const latest = h('strong', {});
  const top = h('small', { class: 'wui-ping-top', 'aria-hidden': 'true' });
  const bars = Array.from({ length: keep }, () => h('i'));
  const row = h('div', { class: 'wui-ping-row', 'aria-hidden': 'true' }, bars);
  const plot = h('div', { class: 'wui-over-plot' }, top, row);
  const facts = ['Lowest', 'Average', 'Highest', 'Jitter', 'Lost'].map((key) => ({ word: t(`flow${key}`), value: h('dd', {}) }));
  element.replaceChildren(h('div', { class: 'wui-over-head' }, caption, latest), plot, h('dl', { class: 'wui-ping-facts' }, facts.map(({ word, value }) => h('div', {}, h('dt', {}, word), value))));

  const toneOf = (value) => (value === null ? 'danger' : value >= slow ? 'warning' : null);
  function draw() {
    frame = 0;
    if (looking.on) return;
    shown = values.slice();
    const came = shown.filter((value) => value !== null);
    const high = came.length ? Math.max(...came) : 0;
    const { high: most } = numbers(0, Math.max(high, 1) * 1.02, 2);
    top.textContent = came.length ? ms(most) : '';
    bars.forEach((bar, i) => {
      const at = i - keep + shown.length; // the newest stands at the right, also when there are few
      const value = shown[at];
      const look_ = at < 0 ? 'none' : value === null ? 'lost' : value >= slow ? 'slow' : '';
      if (bar.dataset.is !== look_) bar.dataset.is = look_;
      bar.style.setProperty('--tall', at < 0 || value === null ? '1' : (value / most).toFixed(3));
    });
    const now = shown.at(-1);
    latest.className = now === undefined ? '' : `wui-${toneOf(now) || 'neutral'}${now === null ? ' wui-icon-warning' : ''}`;
    latest.textContent = now === undefined ? '–' : now === null ? t('flowNoAnswer') : ms(now);
    let [far, pairs] = [0, 0];
    shown.forEach((value, i) => {
      if (!i || value === null || shown[i - 1] === null) return;
      far += Math.abs(value - shown[i - 1]);
      pairs++;
    });
    const lost = shown.length - came.length;
    const say_ = [came.length ? Math.min(...came) : null, came.length ? came.reduce((a, b) => a + b, 0) / came.length : null, came.length ? high : null, pairs ? far / pairs : null].map(ms);
    [...say_, shown.length ? say(lost / shown.length, 'share') : '–'].forEach((text, i) => { if (facts[i].value.textContent !== text) facts[i].value.textContent = text; });
    facts[4].value.className = lost ? 'wui-danger wui-icon-warning' : '';
  }
  const later = () => { if (!frame && !document.hidden) frame = requestAnimationFrame(draw); };

  const looking = look(plot, {
    name,
    count: () => shown.length,
    at: (share) => Math.max(0, Math.min(keep - 1, Math.floor(share * keep)) - keep + shown.length),
    place: (i) => (keep - shown.length + i + 0.5) / keep,
    tell(i) {
      bars.forEach((bar, k) => bar.toggleAttribute('data-here', k === keep - shown.length + i));
      const back = shown.length - 1 - i;
      return { title: back ? t('flowBefore').replace('{n}', String(back)) : t('flowNewest'), lines: [[`wui-${toneOf(shown[i]) || 'neutral'}`, null, shown[i] === null ? t('flowNoAnswer') : ms(shown[i])]] };
    },
    end() {
      row.querySelector('[data-here]')?.removeAttribute('data-here');
      draw();
    }
  }, signal);

  const fill = () => {
    const text = element.dataset.values || '';
    values = text.trim() ? text.split(',').map(one).slice(-keep) : [];
    looking.hide();
    draw();
  };
  const off = element.dataset.live ? live.on(element.dataset.live, (value) => {
    values.push(one(value));
    if (values.length > keep) values.shift();
    later();
  }) : () => {};
  watch(element, ['data-values'], fill, signal);
  element.addEventListener('wui:refresh', () => draw(), { signal });
  document.addEventListener('visibilitychange', later, { signal });
  fill();
  return () => {
    stop.abort();
    cancelAnimationFrame(frame);
    off();
    looking.stop();
    undo();
  };
}
