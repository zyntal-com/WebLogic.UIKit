/** data-wui="ago" on <time datetime="…">: "3 minutes ago", kept up to date; the exact time is in its title. */
import { ago } from '../shared/ago.js';

export function start(time) {
  const text = time.textContent;
  const clock = ago(time);
  const read = () => clock.set(time.dataset.wuiValue || time.getAttribute('datetime'));
  time.dataset.wuiDraws = '';
  read();
  const observer = new MutationObserver(read);
  observer.observe(time, { attributes: true, attributeFilter: ['data-wui-value'] });
  return () => {
    observer.disconnect();
    clock.stop();
    time.textContent = text;
  };
}
