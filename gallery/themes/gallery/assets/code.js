// "Copy code" on the examples: point at one and take the HTML you would write for it, together with the windows and menus it
// opens. The kit builds elements once it starts, so their source is kept just before that: this file must run first.
(() => {
  const BLOCKS = '.wui-main .wui-card:not(.demo-tile *), .wui-main [data-wui="widget"], .wui-main .wui-tiles, .wui-main .wui-stack > .wui-row, .wui-main [data-wui="arrange"]';
  const source = new WeakMap();
  const byId = new Map();

  function keep(root) {
    for (const block of root.querySelectorAll(BLOCKS)) if (!source.has(block)) source.set(block, block.cloneNode(true));
    for (const one of root.querySelectorAll('dialog[id], [popover][id], template[id]')) if (!byId.has(one.id) || root !== document) byId.set(one.id, one.cloneNode(true));
  }
  function first() {
    keep(document);
    // A page that comes in part later is kept before the kit, which looks at it after us.
    new MutationObserver((changes) => {
      for (const { addedNodes } of changes) for (const node of addedNodes) if (node.nodeType === 1 && node.matches?.('.wui-main > *, .wui-main')) keep(node.parentElement);
    }).observe(document.querySelector('.wui-main') || document.body, { childList: true });
  }
  if (document.querySelector('.wui-main') && document.querySelector('.wui-top')) first();
  else document.addEventListener('readystatechange', () => document.readyState === 'interactive' && first(), { once: true });

  const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
  const INLINE = new Set(['a', 'b', 'br', 'code', 'i', 'kbd', 'small', 'span', 'strong', 'em']);
  const esc = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  /** What is only of this gallery, or of this one visit, is left out. */
  const dropped = (name) => /^(data-demo|data-wui-ready|data-gallery|nonce|data-wl-rules|data-wl-values)/.test(name);
  function open(node) {
    const parts = [...node.attributes].filter(({ name }) => !dropped(name)).map(({ name, value }) => {
      const short = value.startsWith('data:image/') || value.startsWith('/assets/') ? '/your-picture.jpg' : value; // the gallery's own pictures
      return short === '' ? name : `${name}="${esc(short).replace(/"/g, '&quot;')}"`;
    });
    return `<${node.localName}${parts.length ? ' ' : ''}${parts.join(' ')}>`;
  }
  const skip = (node) => node.nodeType === 8 || (node.nodeType === 1 && node.matches('input[type="hidden"][name^="__"], script, style'));
  function write(node, depth) {
    if (skip(node)) return [];
    const pad = '  '.repeat(depth);
    if (node.nodeType === 3) return node.textContent.trim() ? [pad + esc(node.textContent.trim().replace(/\s+/g, ' '))] : [];
    if (VOID.has(node.localName)) return [pad + open(node)];
    const children = node.localName === 'template' ? [...node.content.childNodes] : [...node.childNodes];
    const close = `</${node.localName}>`;
    // Text with a few small elements stays on one line.
    const flat = children.every((one) => one.nodeType === 3 || (one.nodeType === 1 && INLINE.has(one.localName) && !one.children.length));
    if (flat) {
      const inside = children.map((one) => (one.nodeType === 3 ? esc(one.textContent.replace(/\s+/g, ' ')) : open(one) + (VOID.has(one.localName) ? '' : `${esc(one.textContent)}</${one.localName}>`))).join('').trim();
      return [pad + open(node) + inside + close];
    }
    return [pad + open(node), ...children.flatMap((one) => write(one, depth + 1)), pad + close];
  }

  /** The example, then what it opens, then what it asks of a server. */
  function code(block) {
    const own = source.get(block) || block;
    const all = [own];
    const seen = new Set();
    for (let i = 0; i < all.length; i++) {
      for (const one of [all[i], ...all[i].querySelectorAll('*')]) {
        for (const name of ['commandfor', 'popovertarget', 'data-settings', 'data-menu', 'data-of']) {
          const id = one.getAttribute?.(name);
          if (!id || seen.has(id) || own.querySelector(`#${CSS.escape(id)}`)) continue;
          seen.add(id);
          if (byId.has(id)) all.push(byId.get(id));
        }
      }
    }
    const addresses = [...new Set(all.flatMap((part) => [part, ...part.querySelectorAll('*')]).flatMap((one) => ['data-src', 'data-save', 'data-read', 'data-send', 'data-wui-send', 'data-wl-save', 'data-check', 'data-lookup'].map((name) => one.getAttribute?.(name))).filter((value) => value?.startsWith('/')))];
    const note = addresses.length ? `<!-- Needs your server at: ${addresses.join(', ')} -->\n` : '';
    return note + all.map((part) => write(part, 0).join('\n')).join('\n\n') + '\n';
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const field = Object.assign(document.createElement('textarea'), { value: text });
      (document.querySelector('dialog[open]') || document.body).append(field);
      field.select();
      const done = document.execCommand('copy');
      field.remove();
      if (!done) throw new Error('not copied');
    }
  }
  const make = (tag, properties) => Object.assign(document.createElement(tag), properties);
  const bar = make('div', { className: 'code-bar wui-join', hidden: true });
  const take = make('button', { type: 'button', className: 'wui-button wui-small wui-icon-copy', textContent: 'Copy code' });
  const see = make('button', { type: 'button', className: 'wui-button wui-line wui-small wui-icon-code', textContent: 'View' });
  bar.append(take, see);
  const pre = make('pre', { tabIndex: 0 });
  const shut = make('button', { type: 'button', className: 'wui-close', ariaLabel: 'Close' });
  const again = make('button', { type: 'button', className: 'wui-button wui-icon-copy', textContent: 'Copy' });
  const head = make('div', { className: 'wui-dialog-head' });
  head.append(make('h2', { textContent: 'The code' }), shut);
  const body = make('div', { className: 'wui-dialog-body' });
  body.append(pre);
  const foot = make('div', { className: 'wui-dialog-foot' });
  foot.append(again);
  const view = make('dialog', { className: 'wui-dialog wui-divided code-view', ariaLabel: 'The code' });
  view.append(head, body, foot);

  let at = null;
  const place = () => {
    if (!at?.isConnected || !at.checkVisibility()) return void (bar.hidden = true);
    const box = at.getBoundingClientRect();
    bar.hidden = false;
    // Riding on the middle of the upper edge: titles stand at the start, tools at the end, controls further down.
    const under = Math.max(0, document.querySelector('.wui-top')?.getBoundingClientRect().bottom ?? 0);
    if (box.bottom < under + bar.offsetHeight || box.top > innerHeight) return void (bar.hidden = true);
    bar.style.setProperty('top', `${Math.max(under + 4, box.top - bar.offsetHeight + 8)}px`);
    bar.style.setProperty('left', `${Math.max(8, box.left + (box.width - bar.offsetWidth) / 2)}px`);
  };
  const point = (target) => {
    if (bar.contains(target)) return;
    const block = target.closest?.(BLOCKS);
    if (block === at) return;
    at = block && source.has(block) ? block : null;
    place();
  };
  const said = (text, tone) => globalThis.wui?.notify(text, { tone, duration: 2500 });
  const give = (text) => copy(text).then(() => said('The code is copied.', 'success'), () => said('Could not copy: use View and copy by hand.', 'warning'));
  take.addEventListener('click', () => at && give(code(at)));
  see.addEventListener('click', () => {
    if (!at) return;
    pre.textContent = code(at);
    view.showModal();
  });
  again.addEventListener('click', () => give(pre.textContent));
  shut.addEventListener('click', () => view.close());
  document.addEventListener('pointerover', (event) => !view.open && point(event.target));
  // With the keyboard the buttons come right after the example in the tab order.
  document.addEventListener('focusin', (event) => {
    if (view.open || bar.contains(event.target)) return;
    point(event.target);
    if (at && at.nextElementSibling !== bar) at.after(bar);
  });
  addEventListener('scroll', () => !bar.hidden && place(), { passive: true, capture: true });
  addEventListener('hashchange', () => { at = null; place(); });
  document.addEventListener('DOMContentLoaded', () => document.body.append(bar, view));
  if (document.body && document.readyState !== 'loading') document.body.append(bar, view);
  globalThis.galleryCode = code;
})();
