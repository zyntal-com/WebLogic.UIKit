/**
 * Links to sections (or buttons with data-wui-target) that become real tabs. Each tab has an instance (wui.use(tab).show()) and sends wui:show (can be
 * refused), wui:hide (can be refused), wui:shown and wui:hidden, with detail.related for the other tab.
 */
import { fire, got, keep, forget, settled } from './component.js';
import { rove, target } from './dom.js';

/** A link names its section after #; a button names it in data-wui-target. */
const section = (tab) => (tab.localName === 'a' ? target(tab) : document.getElementById((tab.dataset.wuiTarget || '').replace(/^#/, '')));

export function tabs(list) {
  const had = got(list, 'tabs');
  if (had) return had;
  const all = [...list.querySelectorAll('a[href^="#"], button[data-wui-target]')].filter(section);
  if (all.length === 0) return null;
  /** The tab whose section is, or holds, what the address points to. */
  const holding = (hash) => {
    const place = hash.length > 1 && target({ hash });
    return place && all.find((tab) => section(tab)?.contains(place));
  };
  let current = holding(location.hash) || all[0];
  const fade = list.classList.contains('wui-tabs-fade');
  const draw = () => all.forEach((tab) => {
    const on = tab === current;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    const panel = section(tab); // looked up each time: the server may have replaced it
    if (!panel) return;
    tab.id ||= `${panel.id}-tab`;
    tab.setAttribute('aria-controls', panel.id);
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    panel.classList.toggle('wui-tab-fade', fade);
    if (panel.hidden === on) panel.hidden = !on;
  });
  function select(tab) {
    const from = current;
    if (tab === from) return Promise.resolve(false);
    if (!fire(from, 'hide', { kind: 'tab', related: tab }, true) || !fire(tab, 'show', { kind: 'tab', related: from }, true)) return Promise.resolve(false);
    current = tab;
    draw();
    fire(from, 'hidden', { kind: 'tab', related: tab });
    const panel = section(tab);
    return (panel ? settled(panel) : Promise.resolve()).then(() => {
      fire(tab, 'shown', { kind: 'tab', related: from });
      return true;
    });
  }
  list.setAttribute('role', 'tablist');
  all.forEach((tab) => tab.setAttribute('role', 'tab'));
  draw();
  const replaced = new MutationObserver(draw);
  new Set(all.map((tab) => section(tab).parentElement)).forEach((parent) => replaced.observe(parent, { childList: true }));

  const stop = new AbortController();
  const signal = stop.signal;
  function follow(hash) {
    const tab = holding(hash);
    if (!tab) return;
    select(tab);
    if (current === tab) target({ hash }).scrollIntoView({ block: 'nearest' });
  }
  addEventListener('hashchange', () => follow(location.hash), { signal });
  // The same address a second time is no change of it.
  document.addEventListener('click', (event) => {
    const link = event.target.closest?.('a[href^="#"]');
    if (link && !list.contains(link) && !event.defaultPrevented) follow(link.hash);
  }, { signal });
  list.addEventListener('click', (event) => {
    const tab = event.target.closest('[role="tab"]');
    if (!tab) return;
    event.preventDefault();
    select(tab);
  }, { signal });
  list.addEventListener('keydown', (event) => rove(event, all, { horizontal: !list.classList.contains('wui-tabs-standing') }) && select(document.activeElement), { signal });

  all.forEach((tab) => keep(tab, 'tab', {
    element: tab,
    get isShown() { return current === tab; },
    show: () => select(tab),
    dispose: () => forget(tab, 'tab')
  }));
  return keep(list, 'tabs', {
    element: list,
    get current() { return current; },
    dispose() {
      stop.abort();
      replaced.disconnect();
      all.forEach((tab) => forget(tab, 'tab'));
      forget(list, 'tabs');
    }
  });
}

/** The instance of one tab; its row is started if it has not been. */
export function tab(element) {
  const list = element.closest('[data-wui="tabs"]');
  if (list) tabs(list);
  return got(element, 'tab');
}
