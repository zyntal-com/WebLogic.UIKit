/**
 * The HTML of the rich text editor, without the DOM: a tokenizer, the allowlist, a serializer and the address check.
 * parse(html) → { nodes, lost }: a node is a string or { tag, attrs, children }. Nothing is ever handed to the browser's
 * parser, so a page with Trusted Types has nothing to complain about. The allowlist is that of WebLogic's sanitiser
 * (WebHtmlSanitizerOptions); parse(html, { paste: true }) is stricter, for what somebody else's program wrote.
 * The server still has to sanitise: what arrives there is only what somebody sent.
 */
const words = (text) => new Set(text.split(' '));

export const BLOCK = words('p h1 h2 h3 h4 h5 h6 blockquote pre hr ul ol li dl dt dd table thead tbody tfoot tr th td caption details summary div figure figcaption');
const INLINE = words('br code em strong b i u s del ins mark sub sup small span a img abbr kbd q cite');
const VOID = words('area base basefont bgsound br col embed frame hr img input keygen link meta param source track wbr');
const RAW = words('script style textarea title xmp iframe noembed noframes noscript plaintext');
const DROPPED = words('script style template iframe frame frameset object embed applet noscript svg math textarea select option title head xmp noembed noframes plaintext');

const GLOBAL = words('title lang dir');
const EXTRA = {
  a: words('href target'), img: words('src alt width height loading'), td: words('colspan rowspan'), th: words('colspan rowspan scope'),
  ol: words('start reversed type'), li: words('value'), blockquote: words('cite'), q: words('cite'), details: words('open')
};
// What is taken from a paste: the things themselves, nothing about their look or language.
const PASTED = { a: words('href'), img: words('src alt width height'), td: EXTRA.td, th: EXTRA.th, ol: words('start'), li: words('value') };
const NUMBERS = words('width height colspan rowspan start value');
const DEPTH = 64;

const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–',
  lsquo: '‘', rsquo: '’', sbquo: '‚', ldquo: '“', rdquo: '”', bdquo: '„', laquo: '«', raquo: '»', middot: '·', bull: '•', euro: '€',
  pound: '£', yen: '¥', cent: '¢', sect: '§', para: '¶', deg: '°', plusmn: '±', times: '×', divide: '÷', frac12: '½', frac14: '¼',
  frac34: '¾', larr: '←', rarr: '→', uarr: '↑', darr: '↓', shy: '\u00ad', ensp: '\u2002', emsp: '\u2003', thinsp: '\u2009', zwj: '\u200d',
  zwnj: '\u200c', iexcl: '¡', iquest: '¿', szlig: 'ß', aelig: 'æ', AElig: 'Æ', oslash: 'ø', Oslash: 'Ø', aring: 'å', Aring: 'Å',
  auml: 'ä', Auml: 'Ä', ouml: 'ö', Ouml: 'Ö', uuml: 'ü', Uuml: 'Ü', eacute: 'é', Eacute: 'É', egrave: 'è', agrave: 'à', aacute: 'á',
  iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', ccedil: 'ç'
};

/** Entities to characters. unknown is told of the names it does not know; those stay as they are written. */
export const decode = (text, unknown) => text.replace(/&(#[xX][0-9a-fA-F]{1,8}|#\d{1,9}|[a-zA-Z][a-zA-Z0-9]{1,30});/g, (all, one) => {
  if (one[0] !== '#') {
    if (Object.hasOwn(NAMED, one)) return NAMED[one];
    unknown?.(all);
    return all;
  }
  const code = /^#[xX]/.test(one) ? parseInt(one.slice(2), 16) : Number(one.slice(1));
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '\ufffd';
});

/** True for an address the server's sanitiser keeps: http, https, mailto, tel or one without a scheme. */
export function safeUrl(url) {
  // Browsers skip white space and control characters inside a scheme.
  const compact = String(url).replace(/[\u0000-\u0020\u007f-\u009f\s]/g, '');
  const colon = compact.indexOf(':');
  const delimiter = compact.search(/[/\\?#]/);
  if (colon < 0 || (delimiter >= 0 && delimiter < colon)) return true;
  return /^(https?|mailto|tel)$/i.test(compact.slice(0, colon));
}

/** What somebody typed as a link's address, made whole; null when it cannot be a link. */
export function linkAddress(typed) {
  const text = String(typed).trim();
  if (!text || /[\s<>"]/.test(text)) return null;
  if (/^[^@/:?#]+@[^@/:?#]+\.[^@/:?#.]+$/.test(text)) return `mailto:${text}`;
  if (/^[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)*\.\p{L}{2,}(:\d+)?([/?#].*)?$/u.test(text)) return `https://${text}`;
  return safeUrl(text) ? text : null;
}

/** May this element carry this attribute with this value? */
export function keeps(tag, name, value, paste = false) {
  if (name === 'class') return !paste && value.split(/\s+/).filter(Boolean).every((one) => /^language-[\w-]+$/.test(one));
  if (!(paste ? PASTED[tag] : EXTRA[tag])?.has(name) && (paste || !GLOBAL.has(name))) return false;
  if (name === 'href' || name === 'src' || name === 'cite') return safeUrl(value);
  if (name === 'target') return value === '_blank';
  return !NUMBERS.has(name) || /^\d{1,5}$/.test(value);
}

// ── Tokens ──
const ATTRIBUTE = /[\s/]*(?:([^\s/>][^\s/>=]*)(?:\s*=\s*(?:"([^"]*)("|$)|'([^']*)('|$)|([^\s>]*)))?)?/y;

/** Text, start tags and end tags, read the way WebLogic's own tokenizer reads them; comments and doctypes are left out. */
function* tokenize(html, unknown) {
  let text = '';
  let i = 0;
  while (i < html.length) {
    const at = html.indexOf('<', i);
    if (at < 0) {
      text += html.slice(i);
      break;
    }
    text += html.slice(i, at);
    i = at;
    const next = html[i + 1] || '';
    let end = -1;
    let tag = null;
    if (html.startsWith('<!--', i)) {
      const found = /--!?>/g;
      found.lastIndex = i + 2;
      end = found.exec(html) ? found.lastIndex : html.length;
    } else if (next === '!' || next === '?') {
      const close = html.indexOf('>', i + 2);
      end = close < 0 ? html.length : close + 1;
    } else if (/[a-zA-Z]/.test(next) || (next === '/' && /[a-zA-Z]/.test(html[i + 2] || ''))) {
      const closing = next === '/';
      const name = /[^\s/>]*/y;
      name.lastIndex = i + (closing ? 2 : 1);
      tag = { name: name.exec(html)[0].toLowerCase(), closing, attrs: {} };
      let p = name.lastIndex;
      while (p < html.length && html[p] !== '>') {
        ATTRIBUTE.lastIndex = p;
        const found = ATTRIBUTE.exec(html);
        if (ATTRIBUTE.lastIndex === p) {
          p++;
          continue;
        }
        p = ATTRIBUTE.lastIndex;
        const [, key, double, , single, , bare] = found;
        const lower = key?.toLowerCase();
        if (lower && !Object.hasOwn(tag.attrs, lower)) Object.defineProperty(tag.attrs, lower, { value: decode(double ?? single ?? bare ?? '', unknown), enumerable: true });
      }
      end = p + 1;
    } else if (next === '/' && html[i + 2] === '>') end = i + 3;
    if (end < 0) {
      text += '<';
      i++;
      continue;
    }
    if (text) yield { text: decode(text, unknown) };
    text = '';
    i = end;
    if (!tag) continue;
    yield tag;
    // What stands in a script or a style is not HTML, up to its end tag.
    if (!tag.closing && RAW.has(tag.name)) {
      const close = new RegExp(`</${tag.name}(?=[\\s/>]|$)`, 'gi');
      close.lastIndex = i;
      const found = close.exec(html);
      const stop = found ? found.index : html.length;
      if (stop > i) yield { text: html.slice(i, stop) };
      i = stop;
    }
  }
  if (text) yield { text: decode(text, unknown) };
}

// ── Tree ──
// A start tag that ends an open element of the same sort, as a browser would: tag -> [what it ends, where to stop looking].
const ENDS = {
  li: [words('li'), words('ul ol')], dt: [words('dt dd'), words('dl')], dd: [words('dt dd'), words('dl')],
  tr: [words('tr'), words('table thead tbody tfoot')], td: [words('td th'), words('tr table')], th: [words('td th'), words('tr table')]
};
const ENDS_PARAGRAPH = [words('p'), words('li td th blockquote div details figure figcaption caption dd dt summary')];

/** The look that a paste says with a style, as elements; null keeps the element as it is. */
function said(tag, style = '') {
  const bold = /font-weight\s*:\s*(bold|[6-9]00)/i.test(style);
  const italic = /font-style\s*:\s*italic/i.test(style);
  if (tag === 'span' || tag === 'font') return [bold && 'strong', italic && 'em'].filter(Boolean);
  // Google Docs wraps everything it copies in a <b> that is not bold.
  if (tag === 'b') return /font-weight\s*:\s*(normal|[1-4]00)/i.test(style) ? [] : ['strong'];
  return tag === 'i' ? ['em'] : null;
}

export function parse(html, { paste = false } = {}) {
  const lost = new Set();
  const nodes = [];
  const open = []; // { name, into, depth }
  let dropping = null;
  const top = () => (open.length ? open[open.length - 1] : { into: nodes, depth: 0 });
  const append = (into, child) => {
    if (typeof child === 'string' && typeof into[into.length - 1] === 'string') into[into.length - 1] += child;
    else into.push(child);
  };
  const imply = (ends, stop) => {
    for (let i = open.length - 1; i >= 0 && !stop.has(open[i].name); i--) {
      if (ends.has(open[i].name)) {
        open.length = i;
        return;
      }
    }
  };
  for (const token of tokenize(String(html).replace(/\r\n?/g, '\n'), (entity) => lost.add(entity))) {
    if (dropping) {
      if (token.name === dropping.name) dropping.depth += token.closing ? -1 : 1;
      // The end of an element that was open before the dropped one ends that as well.
      else if (token.closing && open.some((one) => one.name === token.name)) dropping.depth = 0;
      if (dropping.depth > 0) continue;
      const own = token.name === dropping.name;
      dropping = null;
      if (own) continue;
    }
    if (token.text !== undefined) {
      append(top().into, token.text);
      continue;
    }
    const { name: tag, closing, attrs } = token;
    if (closing) {
      for (let i = open.length - 1; i >= 0; i--) {
        if (open[i].name === tag) {
          open.length = i;
          break;
        }
      }
      continue;
    }
    if (DROPPED.has(tag)) {
      lost.add(tag);
      if (!VOID.has(tag) && tag !== 'option') dropping = { name: tag, depth: 1 };
      continue;
    }
    if (BLOCK.has(tag)) imply(...ENDS_PARAGRAPH);
    if (Object.hasOwn(ENDS, tag)) imply(...ENDS[tag]); // a tag may be called <constructor>
    let { into, depth } = top();
    let as = paste && (tag === 'span' || tag === 'small') ? [] : BLOCK.has(tag) || INLINE.has(tag) ? [tag] : [];
    if (paste) as = said(tag, attrs.style) ?? as;
    else if (!BLOCK.has(tag) && !INLINE.has(tag)) lost.add(tag);
    for (const name of as) {
      if (depth >= DEPTH) {
        lost.add(tag);
        break;
      }
      const node = { tag: name, attrs: {}, children: [] };
      for (const [key, value] of Object.entries(attrs)) {
        if (keeps(name, key, value, paste)) node.attrs[key] = value;
        else if (!(name === 'a' && key === 'rel')) lost.add(key);
      }
      // A picture from the computer it was copied on, or one written into the address, is not taken.
      if (name === 'img' && paste && (!node.attrs.src || /^\s*(data|file|blob):/i.test(node.attrs.src))) continue;
      if (name === 'a' && paste && !node.attrs.href) continue; // a link that may not be one is only its words
      append(into, node);
      into = node.children;
      depth++;
    }
    if (!VOID.has(tag)) open.push({ name: tag, into, depth });
  }
  return { nodes, lost: [...lost] };
}

// ── Tidying ──
const isBlock = (node) => typeof node !== 'string' && (BLOCK.has(node.tag) || node.children.some(isBlock));

/** A run of text and inline elements: white space as a browser shows it, without what stands at its two ends. */
function collapse(run) {
  let spaced = true; // true at the start: leading white space goes
  let last = null;
  const walk = (list) => list.forEach((node, i) => {
    if (typeof node === 'string') {
      let text = node.replace(/[ \t\n\f\r]+/g, ' ');
      if (spaced && text.startsWith(' ')) text = text.slice(1);
      list[i] = text;
      if (text) {
        spaced = text.endsWith(' ');
        last = [list, i];
      }
    } else if (node.tag === 'br' || node.tag === 'img') {
      spaced = node.tag === 'br';
      last = null;
    } else walk(node.children);
  });
  walk(run);
  if (last) last[0][last[1]] = last[0][last[1]].replace(/ $/, '');
  const prune = (list) => list.filter((node) => (typeof node === 'string' ? node !== '' : VOID.has(node.tag) || (node.children = prune(node.children)).length > 0));
  return prune(run);
}

/**
 * The tree as the editor wants it: white space between blocks is gone, and text that stands loose is in a paragraph.
 * top: the outermost level.
 */
export function tidy(nodes, top = true) {
  const out = [];
  let run = [];
  const flush = () => {
    const kept = collapse(run);
    run = [];
    if (!kept.length) return;
    if (top) out.push({ tag: 'p', attrs: {}, children: kept });
    else out.push(...kept);
  };
  for (const node of nodes) {
    if (!isBlock(node)) run.push(node);
    else {
      flush();
      if (node.tag !== 'pre' && node.tag !== 'hr') node.children = tidy(node.children, false);
      // As a browser shows it: the line break straight after <pre> is not part of the text.
      if (node.tag === 'pre' && typeof node.children[0] === 'string') node.children[0] = node.children[0].replace(/^\n/, '');
      out.push(node);
    }
  }
  flush();
  return out;
}

// Parts of a list or a table, and what they need around them: [the parts, where they may stand, what is made for them].
// In this order, as a cell's new row needs a home of its own.
const HOMES = [['td th', 'tr', 'tr'], ['li', 'ul ol', 'ul'], ['dt dd', 'dl', 'dl'], ['tr', 'table thead tbody tfoot', 'tbody'], ['thead tbody tfoot caption', 'table', 'table']]
  .map(([parts, homes, made]) => [words(parts), words(homes), made]);

/** A piece copied from inside a list or a table comes without it: it gets one, so that what is saved is whole. */
export function house(nodes, parent = '') {
  let out = nodes.map((node) => (typeof node === 'string' ? node : { ...node, children: house(node.children, node.tag) }));
  for (const [parts, homes, made] of HOMES) {
    if (homes.has(parent)) continue;
    let home = null;
    out = out.flatMap((node) => {
      if (!parts.has(node.tag)) {
        home = null;
        return [node];
      }
      if (home) {
        home.children.push(node);
        return [];
      }
      home = { tag: made, attrs: {}, children: [node] };
      return [home];
    });
  }
  return out;
}

/** Plain text as paragraphs, a single line break as <br>. */
export const plain = (text) => String(text).replace(/\r\n?/g, '\n').replace(/^\n+|\n+$/g, '').split(/\n{2,}/).filter(Boolean)
  .map((part) => ({ tag: 'p', attrs: {}, children: part.split('\n').flatMap((line, i) => [...(i ? [{ tag: 'br', attrs: {}, children: [] }] : []), ...(line ? [line] : [])]) }));

/** Nothing in it that would be seen: such a text is "", so that "required" means something. */
export const empty = (nodes) => nodes.every((node) => (typeof node === 'string' ? !node.trim() : !['img', 'hr', 'table'].includes(node.tag) && empty(node.children)));

// ── Writing ──
const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\u00a0/g, '&nbsp;');

function write(node, pre) {
  if (typeof node === 'string') return escape(pre ? node : node.replace(/ {2}/g, ' \u00a0'));
  const { tag, attrs, children } = node;
  const start = `<${tag}${Object.entries(attrs).map(([name, value]) => ` ${name}="${escape(value).replace(/"/g, '&quot;')}"`).join('')}>`;
  if (VOID.has(tag)) return start;
  let inside = children.map((child) => write(child, pre || tag === 'pre')).join('');
  if (tag === 'pre' && inside.startsWith('\n')) inside = `\n${inside}`;
  // An inline element with nothing in it is only left over from an edit.
  return !inside && INLINE.has(tag) ? '' : `${start}${inside}</${tag}>`;
}

export function serialize(nodes) {
  return nodes.map((node) => write(node, false)).join('\n');
}

