/** data-wui="tabs" on .wui-tabs with <a href="#section">: links to sections without a script, real tabs with it. */
import { rove, target } from '../shared/dom.js';

export function start(list) {
  const tabs = [...list.querySelectorAll('a[href^="#"]')].filter(target);
  if (tabs.length === 0) return;
  /** The tab whose section is, or holds, what the address points to. */
  const holding = (hash) => {
    const place = hash.length > 1 && target({ hash });
    return place && tabs.find((tab) => target(tab)?.contains(place));
  };
  let current = holding(location.hash) || tabs[0];
  const draw = () => tabs.forEach((tab) => {
    const on = tab === current;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    const panel = target(tab); // looked up each time: the server may have replaced it
    if (!panel) return;
    tab.id ||= `${panel.id}-tab`;
    tab.setAttribute('aria-controls', panel.id);
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    if (panel.hidden === on) panel.hidden = !on;
  });
  const select = (tab) => {
    current = tab;
    draw();
  };
  list.setAttribute('role', 'tablist');
  tabs.forEach((tab) => tab.setAttribute('role', 'tab'));
  draw();
  const replaced = new MutationObserver(draw);
  new Set(tabs.map((tab) => target(tab).parentElement)).forEach((parent) => replaced.observe(parent, { childList: true }));

  const stop = new AbortController();
  function follow(hash) {
    const tab = holding(hash);
    if (!tab) return;
    select(tab);
    target({ hash }).scrollIntoView({ block: 'nearest' });
  }
  addEventListener('hashchange', () => follow(location.hash), { signal: stop.signal });
  // The same address a second time is no change of it.
  document.addEventListener('click', (event) => {
    const link = event.target.closest?.('a[href^="#"]');
    if (link && !list.contains(link) && !event.defaultPrevented) follow(link.hash);
  }, { signal: stop.signal });
  list.addEventListener('click', (event) => {
    const tab = event.target.closest('[role="tab"]');
    if (!tab) return;
    event.preventDefault();
    select(tab);
  }, { signal: stop.signal });
  list.addEventListener('keydown', (event) => rove(event, tabs, { horizontal: !list.classList.contains('wui-tabs-standing') }) && select(document.activeElement), { signal: stop.signal });
  return () => {
    stop.abort();
    replaced.disconnect();
  };
}
