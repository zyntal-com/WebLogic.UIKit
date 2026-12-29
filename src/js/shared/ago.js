/** "3 minutes ago" that stays true. One clock for all of them. */
import { clock, language } from './text.js';

const all = new Map();
let timer = 0;
const STEPS = [[60, 'second'], [3600, 'minute', 60], [86400, 'hour', 3600], [604800, 'day', 86400], [2629800, 'week', 604800], [31557600, 'month', 2629800], [Infinity, 'year', 31557600]];

function words(at) {
  const seconds = (at - Date.now()) / 1000;
  const [, unit, size = 1] = STEPS.find(([limit]) => Math.abs(seconds) < limit);
  const format = new Intl.RelativeTimeFormat(language(), { numeric: 'auto' });
  return unit === 'second' ? format.format(Math.abs(seconds) < 10 ? 0 : Math.round(seconds / 10) * 10, 'second') : format.format(Math.round(seconds / size), unit);
}
function tick() {
  all.forEach((at, node) => { const text = words(at); if (node.textContent !== text) node.textContent = text; });
}

export function ago(node) {
  return {
    set(text) {
      const at = text ? new Date(text).getTime() : NaN;
      if (Number.isNaN(at)) {
        all.delete(node);
        node.textContent = '';
        return;
      }
      node.dateTime = new Date(at).toISOString();
      node.title = new Date(at).toLocaleString(language(), clock(node));
      all.set(node, at);
      node.textContent = words(at);
      timer ||= setInterval(tick, 5000);
    },
    stop() {
      all.delete(node);
      if (all.size === 0) {
        clearInterval(timer);
        timer = 0;
      }
    }
  };
}
