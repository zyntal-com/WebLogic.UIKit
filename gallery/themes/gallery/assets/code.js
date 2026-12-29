// "Copy code" on the examples: point at one and take the HTML you would write for it, together with the windows and menus it
// opens. The kit builds elements once it starts, so their source is kept just before that: this file must run first.
(() => {
  const BLOCKS = '.wui-full, .wui-main .wui-card:not(.demo-tile *), .wui-main [data-wui="widget"], .wui-main .wui-tiles, .wui-main .wui-stack > .wui-row, .wui-main [data-wui="arrange"], .wui-main [data-wui="hero"], .wui-main [data-demo-code]';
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
  const dropped = (name) => /^(data-demo|data-dash|data-wui-ready|data-wui-rove|data-gallery|nonce|data-wl-rules|data-wl-values)/.test(name);
  function open(node) {
    const parts = [...node.attributes].filter(({ name }) => !dropped(name) && !(name === 'tabindex' && node.hasAttribute('data-wui-rove'))).map(({ name, value }) => {
      // The gallery's own pictures and files; the demo writes them as "asset:name".
      const mine = /^(data:(image|audio|video|text|application)\/|\/assets\/|asset:)/.test(value);
      const short = mine ? value.split(' ').map((one) => '/your-' + (/\.(webm|mp4)$|^data:video/.test(one) ? 'film.webm' : /\.pdf$|^data:application\/pdf/.test(one) ? 'file.pdf' : /^data:audio/.test(one) ? 'sound.mp3' : /^data:text/.test(one) ? 'subtitles.vtt' : 'picture.jpg')).join(' ') : value;
      const as = name.replace(/^data-lazy-/, '');
      return short === '' ? as : `${as}="${esc(short).replace(/"/g, '&quot;')}"`;
    });
    return `<${node.localName}${parts.length ? ' ' : ''}${parts.join(' ')}>`;
  }
  const skip = (node) => node.nodeType === 8 || (node.nodeType === 1 && node.matches('input[type="hidden"][name^="__"], script, style, [data-demo-fill], [data-knock], [data-own]'));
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
        for (const name of ['commandfor', 'popovertarget', 'data-settings', 'data-menu', 'data-of', 'data-wui-target', 'data-wui-template']) {
          const id = one.getAttribute?.(name)?.replace(/^#/, '');
          if (!id || seen.has(id) || own.querySelector(`#${CSS.escape(id)}`)) continue;
          seen.add(id);
          if (byId.has(id)) all.push(byId.get(id));
        }
      }
    }
    const addresses = [...new Set(all.flatMap((part) => [part, ...part.querySelectorAll('*')]).flatMap((one) => ['data-src', 'data-save', 'data-read', 'data-send', 'data-wui-send', 'data-wl-save', 'data-check', 'data-lookup', 'data-more', 'data-picture'].map((name) => one.getAttribute?.(name))).filter((value) => value?.startsWith('/')))];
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

  const CONTROLS = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex]:not([tabindex="-1"]), [role="button"], [role="slider"], [role="tab"]';
  let at = null;
  const place = () => {
    if (!at?.isConnected || !bar.isConnected || !at.checkVisibility()) return void (bar.hidden = true);
    const box = at.getBoundingClientRect();
    bar.hidden = false;
    if (!bar.offsetHeight) return void (bar.hidden = true); // it is somewhere that is not drawn: there is no place to look for
    const under = Math.max(0, document.querySelector('.wui-top')?.getBoundingClientRect().bottom ?? 0);
    if (box.bottom < under + bar.offsetHeight || box.top > innerHeight) return void (bar.hidden = true);
    const [top, left] = spot(box, under);
    bar.style.setProperty('top', `${top}px`);
    bar.style.setProperty('left', `${left}px`);
  };
  /** Riding on the middle of the upper edge, unless a control is there: then the nearest place where none is. */
  // What a menu in a box of its own has scrolled out of sight is in nobody's way.
  const scrolledAway = (one) => {
    const nav = one.closest('.wui-side > nav');
    if (!nav) return false;
    const [a, b] = [one.getBoundingClientRect(), nav.getBoundingClientRect()];
    return a.bottom <= b.top || a.top >= b.bottom;
  };
  const spot = (box, under) => {
    const [wide, high] = [bar.offsetWidth, bar.offsetHeight];
    const busy = [...document.querySelectorAll(CONTROLS)].filter((one) => !bar.contains(one) && !one.contains(at) && one.checkVisibility() && !scrolledAway(one))
      .map((one) => one.getBoundingClientRect()).filter((r) => r.width && r.height);
    const tops = [box.top - high + 8, box.top - high - 2, box.bottom - 8, box.bottom + 2].map((y) => Math.max(under + 4, Math.min(y, innerHeight - high - 4)));
    for (let y = Math.max(under + 4, box.top + 8); y < Math.min(box.bottom, innerHeight) - high; y += high) tops.push(y);
    const room = box.width - wide;
    const lefts = [0.5, 0.7, 0.3, 1, 0, 0.85, 0.15].map((share) => Math.max(8, Math.min(box.left + room * share, innerWidth - wide - 8)));
    for (const y of tops) for (const x of lefts) {
      if (!busy.some((r) => r.left < x + wide && r.right > x && r.top < y + high && r.bottom > y)) return [y, x];
    }
    return [tops[0], lefts[0]];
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
    if (at && at.nextElementSibling !== bar) {
      at.after(bar);
      place();
    }
  });
  addEventListener('scroll', () => !bar.hidden && place(), { passive: true, capture: true });
  // Another view of a one-file page: the bar leaves the hidden one, where it would have no size.
  addEventListener('hashchange', () => { at = null; document.body.append(bar); place(); });
  document.addEventListener('DOMContentLoaded', () => document.body.append(bar, view));
  if (document.body && document.readyState !== 'loading') document.body.append(bar, view);
  globalThis.galleryCode = code;
})();
