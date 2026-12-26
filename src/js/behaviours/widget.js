/**
 * data-wui="widget" on a section: a frame with a head. <section data-wui="widget" id="climate" data-title="Climate"
 * data-icon="thermometer">…</section>. data-tools picks the buttons: "fold wide full close" (all, unless you say so).
 * data-collapsed, data-wide (data-wide="all": the whole row) and hidden are its state; every change sends "wui:layout".
 */
import { h } from '../shared/dom.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';
import { notify } from '../shared/notify.js';

export function start(widget) {
  const undo = classes(widget, 'wui-card', 'wui-widget');
  const tools = (widget.dataset.tools ?? 'fold wide full close').split(' ');
  const title = widget.dataset.title || '';
  widget.id ||= `widget-${title.toLowerCase().replace(/\W+/g, '-')}`;
  const body = h('div', { class: 'wui-card-body', id: `${widget.id}-body` }, ...widget.childNodes);
  const tool = (name, icon, run) => h('button', { type: 'button', class: `wui-tool wui-icon-${icon}`, 'data-tool': name, on: { click: run } });
  const buttons = {
    fold: tool('fold', 'chevron', () => state('collapsed', !('collapsed' in widget.dataset))),
    wide: tool('wide', 'wide', () => state('wide', !('wide' in widget.dataset))),
    full: tool('full', 'expand', () => full(widget.popover !== 'manual')),
    close: tool('close', 'close', () => close())
  };
  const heading = h(widget.dataset.level ? `h${widget.dataset.level}` : 'h2', { class: widget.dataset.icon ? `wui-icon-${widget.dataset.icon}` : null, id: `${widget.id}-title` }, title);
  const head = h('div', { class: 'wui-card-head' }, heading, h('div', { class: 'wui-tools' }, Object.entries(buttons).filter(([name]) => tools.includes(name)).map(([, button]) => button)));
  widget.append(head, body);
  widget.setAttribute('aria-labelledby', heading.id);

  const say = () => widget.dispatchEvent(new CustomEvent('wui:layout', { bubbles: true, detail: { id: widget.id } }));
  const widest = widget.dataset.wide || ''; // "all" comes back as "all"
  function state(name, on) {
    if (on) widget.dataset[name] = name === 'wide' ? widest : '';
    else delete widget.dataset[name];
    say();
  }
  function draw() {
    const folded = 'collapsed' in widget.dataset && widget.popover !== 'manual';
    body.hidden = folded;
    const names = { fold: t(folded ? 'unfold' : 'fold'), wide: t('wide' in widget.dataset ? 'narrow' : 'wide'), full: t(widget.popover === 'manual' ? 'leaveFull' : 'full'), close: t('close') };
    for (const [name, button] of Object.entries(buttons)) button.setAttribute('aria-label', `${names[name]}: ${title}`);
    buttons.fold.setAttribute('aria-expanded', String(!folded));
    buttons.fold.setAttribute('aria-controls', body.id);
    buttons.wide.setAttribute('aria-pressed', String('wide' in widget.dataset));
    buttons.full.classList.toggle('wui-icon-shrink', widget.popover === 'manual');
    buttons.full.classList.toggle('wui-icon-expand', widget.popover !== 'manual');
  }
  /** In the browser's top layer: above everything, and nothing on the page has to move. */
  function full(on) {
    if (on) {
      widget.popover = 'manual';
      widget.showPopover();
    } else {
      widget.hidePopover();
      widget.removeAttribute('popover');
    }
    draw();
    buttons.full.focus();
  }
  function close() {
    if (widget.popover === 'manual') full(false);
    const next = widget.nextElementSibling?.querySelector('button, input, select') || widget.closest('[data-wui="board"]');
    widget.hidden = true;
    say();
    next?.focus?.();
    notify(`${title}: ${t('closed')}`, { tone: 'neutral', action: { text: t('undo'), run: () => open() } });
  }
  function open() {
    widget.hidden = false;
    say();
    buttons.close.focus();
  }
  const stop = new AbortController();
  widget.addEventListener('wui:open', open, { signal: stop.signal });
  widget.addEventListener('keydown', (event) => event.key === 'Escape' && widget.popover === 'manual' && full(false), { signal: stop.signal });
  document.addEventListener('focusin', ({ target }) => widget.popover === 'manual' && !widget.contains(target) && !target.closest('dialog, [popover]') && full(false), { signal: stop.signal });
  const observer = new MutationObserver(draw);
  observer.observe(widget, { attributes: true, attributeFilter: ['data-collapsed', 'data-wide'] });
  draw();
  return () => {
    stop.abort();
    observer.disconnect();
    undo();
    widget.append(...body.childNodes);
    head.remove();
    body.remove();
  };
}
