/**
 * Markdown to DOM nodes: render(text, { prefix, top, images }) → { nodes, headings }. Nothing is ever read as HTML: tags in the
 * text are shown as text, and only http, https, mailto and tel addresses become links.
 * Knows headings, paragraphs, line breaks, lists (also nested, numbered and task boxes), tables, block and inline code, quotes,
 * rules, links, images, bold, italic and struck text. Footnotes, reference links and HTML are not read.
 * prefix starts the ids of headings, top is the level "#" becomes (1), images "any" also loads pictures from other sites.
 */
import { h } from './dom.js';
import { t } from './text.js';

const MOST = 200_000; // characters that are read as Markdown; what comes after is shown as it is
const DEEP = 8;
const COLUMNS = 50; // of a table; a wider one is shown as text
const CELLS = 5000; // of all tables together: a short text could otherwise make millions of elements
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–', euro: '€', deg: '°', times: '×', larr: '←', rarr: '→' };

const decode = (text) => text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (all, one) => {
  if (one[0] !== '#') return Object.hasOwn(NAMED, one) ? NAMED[one] : all;
  const code = one[1] === 'x' || one[1] === 'X' ? parseInt(one.slice(2), 16) : Number(one.slice(1));
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
});

/** The address if a link may go there, otherwise null. */
export function address(href, protocols = ['http:', 'https:', 'mailto:', 'tel:']) {
  try {
    const url = new URL(href, document.baseURI);
    return protocols.includes(url.protocol) ? url : null;
  } catch {
    return null;
  }
}

// ── Inline ──
const PUNCTUATION = /[\p{P}\p{S}]/u;
const SPACE = /\s/;
const ESCAPABLE = /[!-/:-@[-`{-~]/;

/** Where every [ has its ], in one pass. */
function brackets(text) {
  const ends = new Map();
  const open = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === '[') open.push(i);
    else if (text[i] === ']' && open.length) ends.set(open.pop(), i);
  }
  return ends;
}

/** "(address "title")" from `at`; null when it is not one. */
function destination(text, at) {
  if (text[at] !== '(') return null;
  let depth = 0;
  let quote = '';
  const last = Math.min(text.length, at + 1000);
  for (let i = at; i < last; i++) {
    const c = text[i];
    if (c === '\\') i++;
    else if (c === '\n' && !quote) return null;
    else if (quote) quote = c === quote ? '' : quote;
    else if (c === '"' && SPACE.test(text[i - 1])) quote = c;
    else if (c === '(') depth++;
    else if (c === ')' && --depth === 0) {
      const inside = text.slice(at + 1, i).trim();
      const found = /^(<[^<>]*>|\S*)(?:\s+"(.*)")?$/s.exec(inside);
      return found && { href: decode(found[1].replace(/^<|>$/g, '').replace(/\\(?=[!-/:-@[-`{-~])/g, '')), title: found[2] && decode(found[2]), end: i + 1 };
    }
  }
  return null;
}

function anchorFor(url, title, options, children) {
  const away = url.origin !== location.origin && /^https?:$/.test(url.protocol);
  return h('a', { href: url.href, title, rel: away ? 'noopener noreferrer nofollow ugc' : null }, children);
}

function picture(url, alt, title, options) {
  // The site's policy allows pictures of its own only; data-images="any" is for sites that allow more in img-src.
  if (!url || (url.origin !== location.origin && options.images !== 'any')) {
    return url ? anchorFor(url, title, options, [alt || url.href]) : document.createTextNode(alt);
  }
  const img = h('img', { src: url.href, alt, title, loading: 'lazy', decoding: 'async' });
  img.addEventListener('error', () => img.replaceWith(h('span', { class: 'wui-md-missing' }, alt || url.pathname)), { once: true });
  return img;
}

export function inline(text, options = {}, depth = 0, linked = false) {
  if (depth > DEEP) return [document.createTextNode(text)];
  const out = []; // nodes, strings and the runs of * _ ~ that may still open something
  const openers = { '*': [], _: [], '~': [] };
  const ends = brackets(text);
  const ticks = new Map(); // length of a run of ` -> where such runs are
  for (const found of text.matchAll(/`+/g)) (ticks.get(found[0].length) || ticks.set(found[0].length, []).get(found[0].length)).push(found.index);
  const used = new Map();
  let plain = '';
  const flush = () => {
    if (plain) out.push(plain);
    plain = '';
  };
  const add = (node) => {
    flush();
    out.push(node);
  };
  for (let i = 0; i < text.length;) {
    const c = text[i];
    if (c === '\\' && text[i + 1] === '\n') {
      add(h('br'));
      i += 2;
    } else if (c === '\\' && ESCAPABLE.test(text[i + 1] || '')) {
      plain += text[i + 1];
      i += 2;
    } else if (c === '\n') {
      if (plain.endsWith('  ')) {
        plain = plain.trimEnd();
        add(h('br'));
      } else plain = `${plain.trimEnd()}\n`;
      i++;
    } else if (c === '`') {
      let n = 1;
      while (text[i + n] === '`') n++;
      const list = ticks.get(n) || [];
      let next = used.get(n) || 0;
      while (next < list.length && list[next] <= i) next++;
      used.set(n, next);
      if (next < list.length) {
        let code = text.slice(i + n, list[next]).replace(/\n/g, ' ');
        if (code.startsWith(' ') && code.endsWith(' ') && code.trim()) code = code.slice(1, -1);
        add(h('code', {}, code));
        i = list[next] + n;
      } else {
        plain += '`'.repeat(n);
        i += n;
      }
    } else if (c === '&') {
      const found = /^&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/i.exec(text.slice(i, i + 12));
      plain += found ? decode(found[0]) : c;
      i += found ? found[0].length : 1;
    } else if (c === '[' || (c === '!' && text[i + 1] === '[')) {
      const image = c === '!';
      const from = image ? i + 1 : i;
      const to = ends.get(from);
      const target = to !== undefined && (image || !linked) ? destination(text, to + 1) : null;
      if (target) {
        const label = text.slice(from + 1, to);
        if (image) add(picture(address(target.href, ['http:', 'https:']), label.replace(/[*_`~\\]/g, ''), target.title, options));
        else {
          const hash = target.href.startsWith('#') && options.anchors;
          const url = hash ? null : address(target.href);
          const children = inline(label, options, depth + 1, true);
          if (hash) add(h('a', { href: `#${options.prefix}-${target.href.slice(1)}`, title: target.title }, children));
          else if (url) add(anchorFor(url, target.title, options, children));
          else children.forEach(add); // an address that may not be followed: only its words
        }
        i = target.end;
      } else {
        plain += c;
        i++;
      }
    } else if (c === '<') {
      const found = /^<((?:https?:\/\/|mailto:)[^\s<>]{1,2000})>/i.exec(text.slice(i, i + 2012));
      const url = found && !linked && address(found[1]);
      if (url) add(anchorFor(url, null, options, [found[1].replace(/^mailto:/i, '')]));
      else plain += found ? found[0] : c;
      i += found ? found[0].length : 1;
    } else if (c === 'h' && !linked && (text.startsWith('https://', i) || text.startsWith('http://', i)) && !/[\p{L}\p{N}]/u.test(text[i - 1] || ' ')) {
      let found = /^[^\s<>"]{1,2000}/.exec(text.slice(i, i + 2000))[0].replace(/[.,:;!?*_~']+$/, '');
      while (found.endsWith(')') && found.split('(').length < found.split(')').length) found = found.slice(0, -1);
      const url = address(found);
      if (url && url.hostname) add(anchorFor(url, null, options, [found]));
      else plain += found;
      i += found.length;
    } else if (c === '*' || c === '_' || c === '~') {
      let n = 1;
      while (text[i + n] === c) n++;
      const length = n;
      const before = text[i - 1] ?? ' ';
      const after = text[i + n] ?? ' ';
      const left = !SPACE.test(after) && (!PUNCTUATION.test(after) || SPACE.test(before) || PUNCTUATION.test(before));
      const right = !SPACE.test(before) && (!PUNCTUATION.test(before) || SPACE.test(after) || PUNCTUATION.test(after));
      const opens = c === '_' ? left && (!right || PUNCTUATION.test(before)) : left;
      const closes = c === '_' ? right && (!left || PUNCTUATION.test(after)) : right;
      flush();
      const stack = openers[c];
      while (closes && stack.length && n > 0) {
        const opener = stack[stack.length - 1];
        const k = c === '~' ? 2 : Math.min(2, opener.n, n);
        if (opener.n < k || n < k || out.length - 1 === opener.at) break;
        const children = out.splice(opener.at + 1).map(node);
        out.push(h(c === '~' ? 'del' : k === 2 ? 'strong' : 'em', {}, children));
        for (const other of Object.values(openers)) while (other.length && other[other.length - 1].at > opener.at) other.pop();
        opener.n -= k;
        n -= k;
        if (opener.n === 0) stack.pop();
      }
      if (n > 0) {
        const run = { c, n, at: out.length };
        out.push(run);
        if (opens && (c !== '~' || n === 2)) stack.push(run);
      }
      i += length;
    } else {
      plain += c;
      i++;
    }
  }
  flush();
  return out.map(node);
}
const node = (one) => (typeof one === 'string' ? document.createTextNode(one) : one.c ? document.createTextNode(one.c.repeat(one.n)) : one);

// ── Blocks ──
// The look-aheads keep a long run of marks from being tried in every length.
const FENCE = /^( {0,3})(`{3,}(?!`)|~{3,}(?!~))([^`]*)$/;
const HEADING = /^ {0,3}(#{1,6})(?:\s+(.*))?$/;
const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const QUOTE = /^ {0,3}> ?/;
const ITEM = /^( {0,3})([-+*]|\d{1,9}[.)])(?:( {1,4})(?! )|\s*$|( ))(.*)$/;
const indent = (line) => line.length - line.trimStart().length;

/** The cells of a table's line; \| is a bar in the text. */
function cells(line) {
  const parts = line.trim().replace(/\\\|/g, '\u0001').split('|');
  if (parts[0] === '') parts.shift();
  if (parts.length && parts[parts.length - 1] === '') parts.pop();
  return parts.map((part) => part.trim().replace(/\u0001/g, '|'));
}
const divider = (line) => line?.includes('-') && cells(line).every((cell) => /^:?-+:?$/.test(cell));

function copyButton(code) {
  const button = h('button', { type: 'button', class: 'wui-md-copy wui-tool wui-icon-copy', 'aria-label': t('mdCopy') });
  button.addEventListener('click', async () => {
    let done = true;
    await navigator.clipboard.writeText(code).catch(() => { done = false; });
    button.classList.toggle('wui-icon-check', done);
    button.classList.toggle('wui-icon-copy', !done);
    button.setAttribute('aria-label', t(done ? 'copied' : 'notCopied'));
    setTimeout(() => {
      button.classList.replace('wui-icon-check', 'wui-icon-copy');
      button.setAttribute('aria-label', t('mdCopy'));
    }, 2000);
  });
  return button;
}

function blocks(lines, options, depth) {
  if (depth > DEEP) return [h('p', {}, lines.join('\n'))];
  const out = [];
  let i = 0;
  const starts = (line) => FENCE.test(line) || HEADING.test(line) || RULE.test(line) || QUOTE.test(line) || /^ {0,3}(?:[-+*]|1[.)]) +\S/.test(line);
  while (i < lines.length) {
    const line = lines[i];
    let found;
    if (!line.trim()) {
      i++;
    } else if ((found = FENCE.exec(line))) {
      const [, pad, fence, info] = found;
      const kind = info.trim().split(/\s/, 1)[0];
      const code = [];
      for (i++; i < lines.length; i++) {
        const end = lines[i].trim();
        if (indent(lines[i]) < 4 && end.startsWith(fence) && end === fence[0].repeat(end.length)) break;
        code.push(lines[i].slice(Math.min(pad.length, indent(lines[i]))));
      }
      i++;
      out.push(codeBlock(code.join('\n'), kind, options));
    } else if (indent(line) >= 4) {
      const code = [];
      while (i < lines.length && (indent(lines[i]) >= 4 || !lines[i].trim())) code.push(lines[i++].slice(4));
      out.push(codeBlock(code.join('\n').trimEnd(), '', options));
    } else if ((found = HEADING.exec(line))) {
      const text = (found[2] || '').replace(/(^|\s)#+\s*$/, '').trim();
      const level = Math.min(6, found[1].length + options.top - 1);
      const element = h(`h${level}`, {}, inline(text, options));
      const slug = element.textContent.toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s+/g, '-') || 'section';
      let id = slug;
      for (let n = 1; options.ids.has(id); n++) id = `${slug}-${n}`;
      options.ids.add(id);
      element.id = `${options.prefix}-${id}`;
      options.headings.push({ level: found[1].length, text: element.textContent, id: element.id });
      out.push(element);
      i++;
    } else if (RULE.test(line)) {
      out.push(h('hr'));
      i++;
    } else if (QUOTE.test(line)) {
      const inner = [];
      while (i < lines.length && lines[i].trim() && (QUOTE.test(lines[i]) || !starts(lines[i]))) inner.push(lines[i++].replace(QUOTE, ''));
      out.push(h('blockquote', {}, blocks(inner, options, depth + 1)));
    } else if (ITEM.test(line)) {
      i = list(lines, i, out, options, depth);
    } else if (line.includes('|') && divider(lines[i + 1]) && fits(cells(line).length, cells(lines[i + 1]).length, options)) {
      const align = cells(lines[i + 1]).map((cell) => (cell.endsWith(':') ? (cell.startsWith(':') ? 'center' : 'end') : null));
      const row = (tag, values) => h('tr', {}, align.map((side, n) => h(tag, { 'data-align': side, scope: tag === 'th' ? 'col' : null }, inline(values[n] || '', options))));
      const head = row('th', cells(line));
      options.cells -= align.length;
      const rows = [];
      const more = () => i < lines.length && lines[i].trim() && lines[i].includes('|');
      for (i += 2; more() && options.cells >= align.length; i++, options.cells -= align.length) rows.push(row('td', cells(lines[i])));
      const rest = [];
      while (more()) rest.push(lines[i++]);
      out.push(h('div', { class: 'wui-table-wrap', tabindex: '0', role: 'group', 'aria-label': head.textContent }, h('table', { class: 'wui-table' }, h('thead', {}, head), h('tbody', {}, rows))));
      if (rest.length) out.push(h('pre', { tabindex: '0' }, rest.join('\n')));
    } else {
      const text = [line];
      for (i++; i < lines.length && lines[i].trim() && !starts(lines[i]) && !(lines[i].includes('|') && divider(lines[i + 1])); i++) text.push(lines[i]);
      out.push(h('p', {}, inline(text.map((one) => one.trimStart()).join('\n').trimEnd(), options)));
    }
  }
  return out;
}

const fits = (head, under, options) => head === under && head <= COLUMNS && head <= options.cells;

function codeBlock(code, kind, options) {
  const pre = h('pre', { tabindex: '0' }, h('code', { 'data-language': /^[\w+#-]{1,20}$/.test(kind) ? kind : null }, code));
  return h('div', { class: 'wui-md-code' }, pre, navigator.clipboard && options.copy !== false ? copyButton(code) : null);
}

function list(lines, i, out, options, depth) {
  const first = ITEM.exec(lines[i]);
  const ordered = /\d/.test(first[2]);
  const mark = first[2].at(-1);
  const items = [];
  let loose = false;
  let gap = false;
  while (i < lines.length) {
    const found = ITEM.exec(lines[i]);
    if (!found || RULE.test(lines[i]) || /\d/.test(found[2]) !== ordered || found[2].at(-1) !== mark) break;
    if (gap) loose = true;
    gap = false;
    const width = found[1].length + found[2].length + (found[3]?.length || 1);
    const body = [found[5]];
    for (i++; i < lines.length; i++) {
      const line = lines[i];
      if (!line.trim()) {
        gap = true;
        body.push('');
      } else if (indent(line) >= Math.min(width, found[1].length + 2)) {
        // Belongs to this item: its own text, or a list inside it.
        if (gap && indent(line) >= width && !ITEM.test(line.slice(width))) loose = true;
        gap = false;
        body.push(line.slice(Math.min(width, indent(line))));
      } else if (!gap && !starts(line)) body.push(line.trimStart());
      else break;
    }
    items.push(body);
  }
  const element = h(ordered ? 'ol' : 'ul', { start: ordered && Number.parseInt(first[2], 10) !== 1 ? Number.parseInt(first[2], 10) : null });
  for (const body of items) {
    const task = /^\[([ xX])\](?:\s+|$)/.exec(body[0]);
    if (task) body[0] = body[0].slice(task[0].length);
    let children = blocks(body, options, depth + 1);
    if (!loose) children = children.flatMap((child) => (child.localName === 'p' ? [...child.childNodes] : [child]));
    const item = h('li', {}, children);
    if (task) {
      const done = task[1] !== ' ';
      const box = h('input', { type: 'checkbox', class: 'wui-box', disabled: true, checked: done, 'aria-label': t(done ? 'mdDone' : 'mdNotDone') });
      item.classList.add('wui-md-task');
      (children[0]?.localName === 'p' ? children[0] : item).prepend(box);
    }
    element.append(item);
  }
  out.push(element);
  return i;
}
const starts = (line) => FENCE.test(line) || HEADING.test(line) || RULE.test(line) || QUOTE.test(line) || ITEM.test(line);

export function render(text, { prefix = 'md', top = 1, images = 'own', anchors = true, copy = true } = {}) {
  const options = { prefix, top: Math.min(6, Math.max(1, top)), images, anchors, copy, ids: new Set(), headings: [], cells: CELLS };
  const clean = String(text).replace(/\r\n?/g, '\n').replace(/\t/g, '    ').replace(/[\u0000\u0001]/g, '');
  const nodes = blocks(clean.slice(0, MOST).split('\n'), options, 0);
  if (clean.length > MOST) nodes.push(h('pre', {}, clean.slice(MOST)));
  return { nodes, headings: options.headings };
}
