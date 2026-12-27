/**
 * Popovers and tooltips. Options come from data-wui-* on the button, or from wui.use(button, 'popover', {...}).
 * Text only ever becomes text; for markup give an element, or data-wui-template="#id".
 */
import { find, fire, got, keep, forget } from './component.js';
import { h, id } from './dom.js';
import { floating } from './floating.js';

function options_(button, kind, given) {
  const data = button.dataset;
  const delay = given.delay ?? data.wuiDelay ?? (kind === 'tooltip' ? '300,200' : '0,150');
  const [show, hide = show] = typeof delay === 'object' ? [delay.show ?? 0, delay.hide ?? 0] : String(delay).split(',').map(Number);
  return {
    title: given.title ?? data.wuiTitle ?? (kind === 'tooltip' ? button.getAttribute('title') : null),
    content: given.content ?? data.wuiContent ?? null,
    template: given.template ?? data.wuiTemplate ?? null,
    placement: given.placement ?? data.wuiPlacement ?? (kind === 'tooltip' ? 'top' : 'bottom'),
    offset: given.offset ?? data.wuiOffset ?? (kind === 'tooltip' ? 6 : 10),
    custom: given.custom ?? data.wuiCustom ?? '',
    triggers: new Set(String(given.trigger ?? data.wuiTrigger ?? (kind === 'tooltip' ? 'hover focus' : 'click')).split(/\s+/)),
    show: show || 0,
    hide: hide || 0
  };
}

function hint(button, kind, given = {}) {
  const had = got(button, kind);
  if (had) return had;
  const options = options_(button, kind, given);
  const { triggers } = options;
  const tip = kind === 'tooltip';
  const title = button.getAttribute('title');
  const own = !tip && button.getAttribute('popovertarget');
  const existing = own ? document.getElementById(own) : null;
  const panel = existing ?? h('div', { id: id(tip ? 'tip' : 'popover'), class: tip ? 'wui-tip' : 'wui-popover wui-pointed', popover: 'manual' });
  const head = tip || existing ? null : h('h3', { class: 'wui-popover-head', id: `${panel.id}-head` });
  const body = tip || existing ? panel : h('div', { class: 'wui-popover-body' });
  if (head) panel.append(head, body);
  if (options.custom) panel.classList.add(...options.custom.split(/\s+/).filter(Boolean));

  const value = (one) => (typeof one === 'function' ? one.call(button, button) : one);
  const template = () => {
    try {
      return find(options.template);
    } catch {
      console.warn(`wui: "${options.template}" is not a selector.`, button);
      return null;
    }
  };
  // What a selector finds is copied, never moved: the page keeps its own, also when this is taken down again.
  const source = options.content === null && options.template ? template() : null;
  let parts = { title: options.title, content: options.content ?? source };
  const node = (one) => {
    const made = value(one);
    if (made === null || made === undefined || made === '') return [];
    if (made instanceof HTMLTemplateElement) return [made.content.cloneNode(true)];
    if (made === source && made instanceof Element) return [...made.cloneNode(true).childNodes];
    return [made instanceof Node ? made : String(made)];
  };
  let empty = false;
  function draw() {
    if (existing) return;
    const [name, content] = [node(parts.title), node(parts.content)];
    if (tip) {
      body.replaceChildren(...(content.length ? content : name));
      empty = !content.length && !name.length;
    } else {
      head.replaceChildren(...name);
      head.hidden = !name.length;
      body.replaceChildren(...content);
      empty = !name.length && !content.length;
      if (name.length) panel.setAttribute('aria-labelledby', head.id);
      else panel.setAttribute('aria-label', button.getAttribute('aria-label') || button.textContent.trim());
    }
  }
  draw();

  const before = ['aria-describedby', 'aria-haspopup', 'aria-controls', 'aria-expanded'].map((name) => [name, button.getAttribute(name)]);
  if (title !== null && tip) button.removeAttribute('title');
  if (tip) {
    panel.setAttribute('role', 'tooltip');
    button.setAttribute('aria-describedby', `${button.getAttribute('aria-describedby') || ''} ${panel.id}`.trim());
  } else {
    panel.setAttribute('role', 'dialog');
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', panel.id);
    button.setAttribute('aria-expanded', 'false');
  }
  if (!existing) button.after(panel);

  let enabled = true;
  let inserted = false;
  let timer = 0;
  const float = floating(button, panel, { kind, placement: options.placement, offset: options.offset, autoClose: 'true', expanded: !tip });
  const show = () => {
    clearTimeout(timer);
    if (!enabled || empty) return Promise.resolve(false);
    if (!inserted) {
      inserted = true;
      fire(button, 'inserted', { kind, trigger: button, panel });
    }
    return float.show();
  };
  const hide = () => {
    clearTimeout(timer);
    return float.hide();
  };
  const later = (does, wait) => {
    clearTimeout(timer);
    timer = setTimeout(does, wait);
  };

  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  if (triggers.has('click')) {
    on(button, 'click', (event) => {
      event.preventDefault();
      if (float.isShown) hide();
      else show();
    });
  } else {
    on(button, 'click', (event) => {
      if (existing) event.preventDefault();
      // "focus" alone: a press opens it and the next press elsewhere closes it (Safari gives no focus by itself).
      if (triggers.has('focus') && !triggers.has('hover')) {
        button.focus({ preventScroll: true });
        show();
      } else if (tip) hide();
    });
  }
  if (triggers.has('hover')) {
    on(button, 'pointerenter', (event) => event.pointerType !== 'touch' && later(show, options.show));
    on(button, 'pointerleave', () => later(hide, options.hide)); // time to move the pointer onto the text
    on(panel, 'pointerenter', () => clearTimeout(timer));
    on(panel, 'pointerleave', () => later(hide, options.hide));
  }
  // Who points with the keys gets what the pointer gets.
  if (triggers.has('focus') || triggers.has('hover')) {
    on(button, 'focus', () => button.matches(':focus-visible') && show());
    on(button, 'blur', (event) => !panel.contains(event.relatedTarget) && hide());
  }

  return keep(button, kind, {
    element: button,
    panel,
    get isShown() { return float.isShown; },
    show,
    hide,
    toggle: () => (float.isShown ? hide() : show()),
    update: () => float.update(),
    enable: () => { enabled = true; },
    disable: () => { enabled = false; hide(); },
    toggleEnabled: () => { enabled = !enabled; if (!enabled) hide(); },
    setContent(next) {
      parts = { ...parts, ...next };
      draw();
      if (empty) hide();
      else float.update();
    },
    dispose() {
      clearTimeout(timer);
      stop.abort();
      float.destroy();
      if (!existing) panel.remove();
      if (title !== null && tip) button.setAttribute('title', title);
      for (const [name, was] of before) {
        if (was === null) button.removeAttribute(name);
        else button.setAttribute(name, was);
      }
      forget(button, kind);
    }
  });
}

export const popover = (button, options) => hint(button, 'popover', options);
export const tooltip = (button, options) => hint(button, 'tooltip', options);
