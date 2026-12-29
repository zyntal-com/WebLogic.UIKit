/**
 * data-wui="traffic" on <figure data-live="wan.down wan.up">Internet line</figure>: two directions on one moving picture, down
 * above the middle line and up below it, on the same scale, the newest at the right. The two live names bring bits a second
 * (data-unit="byte": bytes a second, shown as MB/s). data-seconds="60" is how much of the past is shown.
 * data-values="84e6/12e6, 90e6/11e6" is what was before, oldest first, one for every data-every="1" seconds.
 * It stands still while somebody points at it; without news for a while the numbers fade.
 */
import { h } from '../shared/dom.js';
import * as live from '../shared/live.js';
import { figure, look, watch } from '../shared/picture.js';
import { clock, language, t } from '../shared/text.js';
import { parts, say } from '../shared/units.js';
import { svg } from '../shared/wrap.js';
import { numbers } from '../chart/scale.js';
import { path } from '../chart/shapes.js';

const SIDES = ['down', 'up'];
const SIZE = 1000; // the picture is 1000 × 1000 and stretched
let count = 0;

export function start(element) {
  const { name, caption, undo } = figure(element, 'wui-traffic');
  const kind = element.dataset.unit === 'byte' ? 'byterate' : 'rate';
  const span = Math.max(5, Number(element.dataset.seconds) || 60) * 1000;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const stop = new AbortController();
  const { signal } = stop;
  /** What came: { at, down, up }. Never more than some hundred, however fast they come. */
  let seen = [];
  const now = { down: null, up: null };
  let every = Math.max(0.05, Number(element.dataset.every) || 1) * 1000;
  let [lag, scale, base] = [0, null, 0];
  let [moving, sliding, timer, quiet, drawn] = [null, null, 0, 0, 0];
  let [visible, held] = [true, false];

  const pause = h('button', { type: 'button', class: 'wui-tool wui-icon-pause' });
  const shown = Object.fromEntries(SIDES.map((side) => [side, { number: h('strong', {}, '–'), unit: h('span', {}), peak: h('span', {}) }]));
  const lines = h('div', { class: 'wui-traffic-scale', 'aria-hidden': 'true' });
  const fills = `wui-traffic-${++count}`;
  const drawing = Object.fromEntries(SIDES.map((side) => [side, { area: svg('path', { class: 'area', fill: `url(#${fills}-${side})` }), line: svg('path', { class: 'line' }) }]));
  const shapes = svg('g', {}, ...SIDES.map((side) => svg('g', { class: side }, drawing[side].area, drawing[side].line)));
  const picture = svg('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' },
    svg('defs', {}, ...SIDES.map((side) => svg('linearGradient', { id: `${fills}-${side}`, class: side, gradientUnits: 'userSpaceOnUse', x1: 0, x2: 0, y1: side === 'down' ? -SIZE * 0.8 : SIZE * 0.8, y2: 0 }, svg('stop', { offset: 0 }), svg('stop', { offset: 1, class: 'low' })))), shapes);
  const dots = SIDES.map((side) => h('b', { class: side, hidden: true }));
  const plot = h('div', { class: 'wui-over-plot' }, lines, h('div', { class: 'wui-traffic-moving' }, picture), ...dots);
  const word = { down: t('flowDown'), up: t('flowUp') };
  element.replaceChildren(h('div', { class: 'wui-over-head' }, caption, pause),
    h('div', { class: 'wui-traffic-now' }, SIDES.map((side) => h('div', { class: side }, h('span', { class: `wui-icon-${side}` }, word[side]), h('div', {}, shown[side].number, ' ', shown[side].unit), h('small', {}, `${t('flowPeak')} `, shown[side].peak)))),
    plot, h('div', { class: 'wui-over-foot', 'aria-hidden': 'true' }, h('span', {}, before(span / 1000)), h('span', {}, t('flowNow'))));

  const gap = () => Math.max(3000, every * 3.5);
  function take(at, values) {
    const last = seen.at(-1);
    if (last && at - last.at < span / 400) for (const side of SIDES) last[side] = Math.max(last[side], values[side]); // a peak is not lost
    else {
      seen.push({ at, ...values });
      const steps = seen.slice(-8).map((one, i, all) => (i ? one.at - all[i - 1].at : 0)).slice(1).sort((a, b) => a - b);
      if (steps.length > 2) every = steps[steps.length >> 1];
      const from = at - span - 8000;
      if (seen[0].at < from) seen = seen.filter((one) => one.at >= from);
    }
  }

  /** The time at the right edge of the picture. */
  const edge = () => base + (moving && !calm.matches ? Number(moving.currentTime) || 0 : 0);
  /** The first and last value that can be seen. */
  const within = () => {
    const to = edge() + 1;
    const from = seen.findIndex((one) => one.at >= to - span);
    return from < 0 ? [0, -1] : [from, seen.findLastIndex((one) => one.at <= to)];
  };

  function rescale(list) {
    const [down, up] = SIDES.map((side) => list.reduce((most, one) => Math.max(most, one[side]), 0));
    const { step } = numbers(0, Math.max(1000, (down + up) * 1.05), 6);
    const steps = [down, up].map((most) => Math.max(1, Math.ceil((most * 1.04) / step - 1e-9)));
    if (scale && scale.step === step && String(scale.steps) === String(steps)) return;
    const old = scale;
    const total = (steps[0] + steps[1]) * step;
    scale = { step, steps, total, middle: (steps[0] * step) / total };
    // Written as text only at the ends; the lines between them are all as far apart.
    const marks = [];
    for (let i = -steps[1]; i <= steps[0]; i++) {
      const mark = h('i', { class: i ? null : 'middle' }, (i === steps[0] || i === -steps[1]) && h('small', {}, say(Math.abs(i) * step, kind, { trim: true })));
      mark.style.setProperty('top', `${((steps[0] - i) / (steps[0] + steps[1])) * 100}%`);
      marks.push(mark);
    }
    lines.replaceChildren(...marks);
    const to = `translateY(${scale.middle * SIZE}px)`;
    shapes.style.setProperty('transform', to);
    sliding?.cancel();
    if (old && !calm.matches) sliding = shapes.animate([{ transform: `translateY(${old.middle * SIZE}px) scaleY(${total / old.total})` }, { transform: `${to} scaleY(1)` }], { duration: 450, easing: 'ease-out' });
  }

  function draw() {
    drawn = performance.now();
    if (held) return;
    const clock = Date.now();
    const newest = seen.at(-1)?.at ?? 0;
    const old = clock - newest > gap();
    element.toggleAttribute('data-quiet', old);
    clearTimeout(quiet);
    if (!old) quiet = setTimeout(later, gap() - (clock - newest) + 50);
    const list = seen.filter((one) => one.at >= clock - span - 4000);
    for (const side of SIDES) {
      const { number, unit } = parts(now[side], kind);
      put(shown[side].number, number);
      put(shown[side].unit, unit);
      put(shown[side].peak, list.length ? say(list.reduce((most, one) => Math.max(most, one[side]), 0), kind) : '–');
    }
    if (looking.on) return; // somebody reads the picture; the numbers go on
    rescale(list);
    // The edge follows a little behind, so that a new value slides in instead of jumping.
    const wanted = calm.matches ? 0 : Math.min(3000, every * 1.3 + 150);
    if (Math.abs(wanted - lag) > lag * 0.5 || !wanted) lag = wanted;
    const frame = Number(document.timeline.currentTime) || performance.now();
    base = clock - (performance.now() - frame) - lag;
    const curve = getComputedStyle(element).getPropertyValue('--wui-chart-curve').trim();
    // Where nothing came for a while there is a hole, not a line.
    const runs = [];
    list.forEach((one, i) => (i && one.at - list[i - 1].at <= gap() ? runs.at(-1).push(one) : runs.push([one])));
    const across = (at) => Number((SIZE - ((base - at) / span) * SIZE).toFixed(1));
    for (const [way, side] of [[-1, 'down'], [1, 'up']]) {
      const pieces = runs.map((run) => {
        const points = run.map((one) => [across(one.at), Number(((way * one[side] * SIZE) / scale.total).toFixed(1))]);
        points.push([across(run.at(-1).at + (run === runs.at(-1) ? gap() : every)), points.at(-1)[1]]);
        return [path(points, curve), points[0][0], points.at(-1)[0]];
      });
      drawing[side].line.setAttribute('d', pieces.map(([line]) => line).join(''));
      drawing[side].area.setAttribute('d', pieces.map(([line, from, to]) => `${line}L${to},0L${from},0Z`).join(''));
    }
    moving?.cancel();
    moving = null;
    if (calm.matches) sliding?.cancel();
    if (calm.matches || !list.length) return;
    // Moved by the browser itself, not by a script in every frame.
    moving = picture.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-100%)' }], { duration: span, fill: 'forwards' });
    moving.startTime = frame;
  }
  function later() {
    if (timer || document.hidden || !visible) return;
    timer = setTimeout(() => { timer = 0; draw(); }, Math.max(0, 200 - (performance.now() - drawn)));
  }
  const freeze = (on) => {
    if (on) moving?.pause();
    else if (!held && !looking.on) draw();
  };

  const looking = look(plot, {
    name: `${name}, ${before(span / 1000)} – ${t('flowNow')}`,
    count: () => { const [from, to] = within(); return to - from + 1; },
    at(share) {
      const [from, to] = within();
      const wanted = edge() - (1 - share) * span;
      let best = from;
      for (let i = from; i <= to; i++) if (Math.abs(seen[i].at - wanted) < Math.abs(seen[best].at - wanted)) best = i;
      return best - from;
    },
    place: (i) => 1 - (edge() - seen[within()[0] + i].at) / span,
    tell(i) {
      const one = seen[within()[0] + i];
      SIDES.forEach((side, k) => {
        dots[k].hidden = false;
        dots[k].style.setProperty('--at', `${(1 - (edge() - one.at) / span) * 100}%`);
        dots[k].style.setProperty('top', `${(scale.middle + ((k ? 1 : -1) * one[side]) / scale.total) * 100}%`);
      });
      return { title: new Date(one.at).toLocaleTimeString(language(), clock(element)), lines: SIDES.map((side) => [`${side} wui-icon-${side}`, word[side], say(one[side], kind)]) };
    },
    begin: () => freeze(true),
    end() {
      dots.forEach((dot) => { dot.hidden = true; });
      freeze(false);
    }
  }, signal);

  const label = () => {
    pause.classList.toggle('wui-icon-pause', !held);
    pause.classList.toggle('wui-icon-play', held);
    pause.setAttribute('aria-label', `${t(held ? 'goOn' : 'pause')}: ${name}`);
    element.toggleAttribute('data-held', held);
  };
  pause.addEventListener('click', () => {
    held = !held;
    label();
    freeze(held);
  });

  function past() {
    const text = (element.dataset.values || '').trim();
    if (!text) return;
    const clock = Date.now();
    const list = text.split(',').map((one) => one.split('/').map(Number));
    seen = list.map(([down, up = 0], i) => ({ at: clock - (list.length - 1 - i) * every, down: down || 0, up: up || 0 })).slice(-400);
    [now.down, now.up] = [seen.at(-1).down, seen.at(-1).up];
  }

  let together = false;
  const offs = (element.dataset.live || '').split(/\s+/).filter(Boolean).slice(0, 2).map((key, i) => live.on(key, (value) => {
    const number = value === null || value === '' ? NaN : Number(value);
    if (!Number.isFinite(number)) return;
    now[SIDES[i]] = Math.max(0, number);
    if (together) return;
    together = true; // both directions of one message are one moment
    queueMicrotask(() => {
      together = false;
      if (signal.aborted) return;
      take(Date.now(), { down: now.down ?? 0, up: now.up ?? 0 });
      later();
    });
  }));
  const watcher = new IntersectionObserver((entries) => {
    visible = entries.at(-1).isIntersecting;
    if (visible) later();
    else moving?.pause();
  });
  watcher.observe(plot);
  document.addEventListener('visibilitychange', () => later(), { signal });
  calm.addEventListener('change', () => draw(), { signal });
  element.addEventListener('wui:refresh', () => draw(), { signal });
  watch(element, ['data-values'], () => { past(); draw(); }, signal);
  label();
  past();
  draw();
  return () => {
    stop.abort();
    offs.forEach((off) => off());
    watcher.disconnect();
    clearTimeout(timer);
    clearTimeout(quiet);
    moving?.cancel();
    sliding?.cancel();
    looking.stop();
    undo();
  };
}

const put = (node, text) => { if (node.textContent !== text) node.textContent = text; };
/** "1 minute ago", "90 seconds ago". */
const before = (seconds) => {
  const [size, unit] = seconds % 3600 === 0 ? [3600, 'hour'] : seconds % 60 === 0 ? [60, 'minute'] : [1, 'second'];
  return new Intl.RelativeTimeFormat(language()).format(-seconds / size, unit);
};
