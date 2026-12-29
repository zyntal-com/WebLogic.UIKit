/**
 * What the rich text editor does to its text, without execCommand. A *line* is a run of text and inline elements that
 * stands together: a paragraph, a heading, the words of a list item or a table cell. A place is { i, o }: line number
 * and how far into it, a <br> or a picture counting as one. A line is read as *runs* ({ t } or { a }: an element with no
 * inside, both with their marks m), changed as a list, and written back; neighbours that look alike become one.
 * The selection is { from, to }. Every command gets one and returns the new one.
 */
import { BLOCK } from './richhtml.js';

const BLOCKS = [...BLOCK].join(',');
const HOLDS = /^(P|H[1-6]|LI|TD|TH|DT|DD|SUMMARY|FIGCAPTION|CAPTION|PRE|BLOCKQUOTE)$/;
const TEXTUAL = 'p, h1, h2, h3, h4, h5, h6, div, pre, blockquote';
const LISTS = 'ul, ol';
export const MARKS = { strong: ['strong', 'b'], em: ['em', 'i'], u: ['u'], s: ['s', 'del'], code: ['code'], mark: ['mark'], sub: ['sub'], sup: ['sup'], a: ['a'] };
const OTHER = { sub: 'sup', sup: 'sub' };

const make = (tag, ...children) => {
  const node = document.createElement(tag);
  node.append(...children);
  return node;
};
const br = () => make('br');
const paragraph = () => make('p', br());
const isBlock = (node) => node.nodeType === 1 && (BLOCK.has(node.localName) || node.querySelector(BLOCKS) !== null);

// ── Lines and places ──
export function lines(root) {
  const out = [];
  const walk = (element) => {
    let group = [];
    let blocks = false;
    const flush = () => {
      if (group.length) out.push({ parent: element, nodes: group });
      group = [];
    };
    for (const child of element.childNodes) {
      if (!isBlock(child)) group.push(child);
      else {
        flush();
        blocks = true;
        walk(child);
      }
    }
    flush();
    if (!blocks && !element.firstChild && element !== root && HOLDS.test(element.tagName)) out.push({ parent: element, nodes: [] });
  };
  walk(root);
  return out;
}

function read(nodes) {
  const out = [];
  const walk = (node, marks) => {
    if (node.nodeType === 3) {
      if (node.data) out.push({ t: node.data, m: marks });
    } else if (node.localName === 'br' || node.localName === 'img') out.push({ a: node, m: marks });
    else if (node.nodeType === 1) node.childNodes.forEach((child) => walk(child, [...marks, node]));
  };
  nodes.forEach((node) => walk(node, []));
  if (out.at(-1)?.a?.localName === 'br') out.pop(); // the one that keeps an empty last line open
  return out;
}
export const runs = (line) => read(line.nodes);

const size = (run) => (run.a ? 1 : run.t.length);
export const length = (list) => list.reduce((sum, run) => sum + size(run), 0);

export function slice(list, from, to = Infinity) {
  const out = [];
  let at = 0;
  for (const run of list) {
    const start = Math.max(from - at, 0);
    const end = Math.min(to - at, size(run));
    if (end > start) out.push(run.a ? run : { t: run.t.slice(start, end), m: run.m });
    at += size(run);
  }
  return out;
}

const key = (mark) => `${mark.localName} ${[...mark.attributes].map((one) => `${one.name}=${one.value}`).sort().join(' ')}`;

function build(list) {
  const out = document.createDocumentFragment();
  const open = [];
  for (const run of list) {
    let same = 0;
    while (same < open.length && same < run.m.length && open[same].key === key(run.m[same])) same++;
    open.length = same;
    for (const mark of run.m.slice(same)) {
      const node = mark.cloneNode(false);
      (open.at(-1)?.node ?? out).append(node);
      open.push({ key: key(mark), node });
    }
    const into = open.at(-1)?.node ?? out;
    if (run.a) into.append(run.a);
    else if (into.lastChild?.nodeType === 3) into.lastChild.appendData(run.t);
    else into.append(run.t);
  }
  if (!list.length || list.at(-1).a?.localName === 'br') out.append(br());
  return out;
}

function write(line, list) {
  const next = line.nodes.length ? line.nodes.at(-1).nextSibling : [...line.parent.childNodes].find(isBlock) ?? null;
  line.nodes.forEach((node) => node.remove());
  const built = build(list);
  line.nodes = [...built.childNodes];
  line.parent.insertBefore(built, next);
}

const indexOf = (node) => Array.prototype.indexOf.call(node.parentNode.childNodes, node);

function bounds(line) {
  const range = document.createRange();
  if (line.nodes.length) {
    range.setStart(line.parent, indexOf(line.nodes[0]));
    range.setEnd(line.parent, indexOf(line.nodes.at(-1)) + 1);
  } else {
    const block = [...line.parent.childNodes].findIndex(isBlock);
    range.setStart(line.parent, block < 0 ? line.parent.childNodes.length : block);
    range.collapse(true);
  }
  return range;
}

function count(node) {
  if (node.nodeType === 3) return node.length;
  if (node.localName === 'br' || node.localName === 'img') return 1;
  return [...node.childNodes].reduce((sum, child) => sum + count(child), 0);
}

/** The place of a point of the DOM. end: a point between two lines belongs to the one before. */
export function place(all, node, offset, end = false) {
  for (let i = 0; i < all.length; i++) {
    const range = bounds(all[i]);
    const side = range.comparePoint(node, offset);
    if (side < 0) return end && i > 0 ? { i: i - 1, o: length(runs(all[i - 1])) } : { i, o: 0 };
    if (side === 0) {
      range.setEnd(node, offset);
      return { i, o: Math.min(count(range.cloneContents()), length(runs(all[i]))) };
    }
  }
  const last = all.length - 1;
  return { i: Math.max(last, 0), o: last < 0 ? 0 : length(runs(all[last])) };
}

function point(line, o) {
  const leaves = [];
  const walk = (node) => (node.nodeType === 3 || node.localName === 'br' || node.localName === 'img' ? leaves.push(node) : node.childNodes.forEach(walk));
  line.nodes.forEach(walk);
  for (const leaf of leaves) {
    if (leaf.nodeType === 3) {
      if (o <= leaf.length) return [leaf, o];
      o -= leaf.length;
    } else if (o === 0) return [leaf.parentNode, indexOf(leaf)];
    else o--;
  }
  if (!leaves.length) return [line.parent, line.nodes.length ? indexOf(line.nodes[0]) : bounds(line).startOffset];
  const last = leaves.at(-1);
  return last.nodeType === 3 ? [last, last.length] : [last.parentNode, indexOf(last) + 1];
}

export function select(root, { from, to }) {
  const all = lines(root);
  if (!all.length) return;
  const at = ({ i, o }) => point(all[Math.min(i, all.length - 1)], o);
  getSelection().setBaseAndExtent(...at(from), ...at(to));
}

const caret = (i, o) => ({ from: { i, o }, to: { i, o } });
export const collapsed = ({ from, to }) => from.i === to.i && from.o === to.o;
const caretIn = (root, element, end = false) => {
  const all = lines(root);
  let i = -1;
  all.forEach((line, at) => {
    if (element.contains(line.parent) && (end || i < 0)) i = at;
  });
  return caret(Math.max(i, 0), end && i >= 0 ? length(runs(all[i])) : 0);
};
/** The lines of a selection; one that only reaches the start of the next line does not mean that line. */
function span(all, { from, to }) {
  const last = to.o === 0 && to.i > from.i ? to.i - 1 : to.i;
  return all.slice(from.i, last + 1);
}

/** Every selected piece of text outside code blocks: { line, list, a, b }. */
function pieces(all, { from, to }) {
  return all.slice(from.i, to.i + 1).map((line, n) => {
    const list = runs(line);
    const i = from.i + n;
    return { line, list, a: i === from.i ? from.o : 0, b: i === to.i ? to.o : length(list) };
  }).filter((one) => one.b > one.a && !one.line.parent.closest('pre'));
}
const change = ({ line, list, a, b }, run) => write(line, [...slice(list, 0, a), ...slice(list, a, b).map(run), ...slice(list, b)]);

/** The marks of the text a caret would go on writing. */
export function marksAt(root, { from }) {
  const line = lines(root)[from.i];
  if (!line) return [];
  const list = runs(line);
  return slice(list, Math.max(from.o - 1, 0), Math.max(from.o, 1))[0]?.m ?? [];
}

const has = (marks, tag) => marks.some((mark) => MARKS[tag].includes(mark.localName));

/** Which marks all of the selection has. */
export function active(root, sel) {
  if (collapsed(sel)) {
    const marks = marksAt(root, sel);
    return Object.keys(MARKS).filter((tag) => has(marks, tag));
  }
  const chosen = pieces(lines(root), sel).flatMap(({ list, a, b }) => slice(list, a, b));
  return Object.keys(MARKS).filter((tag) => chosen.length && chosen.every((run) => has(run.m, tag)));
}

export function toggle(root, sel, tag) {
  const chosen = pieces(lines(root), sel);
  const on = chosen.every(({ list, a, b }) => slice(list, a, b).every((run) => has(run.m, tag)));
  const mark = make(tag);
  const without = (marks, name) => marks.filter((one) => !MARKS[name].includes(one.localName));
  for (const piece of chosen) {
    change(piece, (run) => {
      if (on) return { ...run, m: without(run.m, tag) };
      if (has(run.m, tag)) return run;
      return { ...run, m: [...(OTHER[tag] ? without(run.m, OTHER[tag]) : run.m), mark] };
    });
  }
  return sel;
}

// ── Links ──
const linkOf = (marks) => marks.find((mark) => mark.localName === 'a') ?? null;

/** A caret in a link means the whole link. */
function whole(root, sel) {
  if (!collapsed(sel)) return sel;
  const list = runs(lines(root)[sel.from.i]);
  const link = linkOf(marksAt(root, sel));
  if (!link) return sel;
  let at = 0;
  let from = Infinity;
  let to = 0;
  for (const run of list) {
    if (run.m.includes(link)) {
      from = Math.min(from, at);
      to = at + size(run);
    }
    at += size(run);
  }
  return { from: { i: sel.from.i, o: from }, to: { i: sel.from.i, o: to } };
}

export function linkAt(root, sel) {
  if (collapsed(sel)) return linkOf(marksAt(root, sel));
  return pieces(lines(root), sel).map(({ list, a, b }) => slice(list, a, b).map((run) => linkOf(run.m)).find(Boolean)).find(Boolean) ?? null;
}

export function link(root, sel, href, blank) {
  const mark = make('a');
  mark.setAttribute('href', href);
  if (blank) mark.setAttribute('target', '_blank');
  const range = whole(root, sel);
  if (collapsed(range)) return insert(root, range, [{ t: href.replace(/^mailto:/, ''), m: [mark, ...marksAt(root, range)] }]);
  for (const piece of pieces(lines(root), range)) change(piece, (run) => ({ ...run, m: [mark, ...run.m.filter((one) => one.localName !== 'a')] }));
  return range;
}

export function unlink(root, sel) {
  for (const piece of pieces(lines(root), whole(root, sel))) change(piece, (run) => ({ ...run, m: run.m.filter((one) => one.localName !== 'a') }));
  return sel;
}

/** Bold and the like go, and headings, quotes and code become paragraphs; links stay. */
export function clear(root, sel) {
  for (const piece of pieces(lines(root), sel)) change(piece, (run) => ({ ...run, m: run.m.filter((one) => one.localName === 'a') }));
  return block(root, sel, 'p');
}

// ── Blocks ──
export function blockOf(root, { from }) {
  const parent = lines(root)[from.i]?.parent;
  if (!parent) return '';
  if (parent.closest('pre')) return 'pre';
  if (parent.closest('blockquote')) return 'blockquote';
  return /^H[2-4]$/.test(parent.tagName) ? parent.localName : /^(P|DIV|LI)$/.test(parent.tagName) || parent === root ? 'p' : '';
}

function rename(element, tag) {
  if (element.localName === tag) return element;
  const next = make(tag, ...element.childNodes);
  for (const name of ['title', 'lang', 'dir']) if (element.hasAttribute(name)) next.setAttribute(name, element.getAttribute(name));
  element.replaceWith(next);
  return next;
}

/** Takes a block out of the quote it stands in; what was before and after stays quoted. */
function leaveQuote(element) {
  const quote = element.parentElement;
  const rest = quote.cloneNode(false);
  while (element.nextSibling) rest.append(element.nextSibling);
  quote.after(element);
  if (rest.firstChild) element.after(rest);
  if (!quote.firstChild) quote.remove();
}

/** A code block's lines as paragraphs of their own; the places are moved along. */
function splitPre(all, i, sel) {
  const groups = [[]];
  const breaks = [];
  let at = 0;
  for (const run of runs(all[i])) {
    const text = run.a ? (run.a.localName === 'br' ? '\n' : '') : run.t;
    text.split('\n').forEach((part, n) => {
      if (n) {
        groups.push([]);
        breaks.push(at);
        at++;
      }
      if (part) groups.at(-1).push({ t: part, m: [] });
      at += part.length;
    });
  }
  const pre = all[i].parent.closest('pre');
  pre.replaceWith(...groups.map((list) => make('p', build(list))));
  for (const end of [sel.from, sel.to]) {
    if (end.i > i) end.i += groups.length - 1;
    else if (end.i === i) {
      const n = breaks.filter((one) => one < end.o).length;
      end.i += n;
      if (n) end.o -= breaks[n - 1] + 1;
    }
  }
}

/** Neighbouring paragraphs and headings become one code block. */
function joinPre(all, targets, sel) {
  const groups = [];
  for (const line of targets) {
    const last = groups.at(-1);
    if (last && last.at(-1).parent.nextElementSibling === line.parent) last.push(line);
    else groups.push([line]);
  }
  for (const group of groups.reverse()) {
    const first = all.findIndex((line) => line.parent === group[0].parent);
    const texts = group.map((line) => runs(line).map((run) => (run.a ? (run.a.localName === 'br' ? '\n' : '') : run.t)).join(''));
    for (const end of [sel.from, sel.to]) {
      if (end.i >= first + group.length) end.i -= group.length - 1;
      else if (end.i >= first) {
        end.o += texts.slice(0, end.i - first).reduce((sum, text) => sum + text.length + 1, 0);
        end.i = first;
      }
    }
    const pre = make('pre', texts.join('\n'));
    group[0].parent.before(pre);
    group.forEach((line) => line.parent.remove());
  }
}

export function block(root, sel, type) {
  sel = { from: { ...sel.from }, to: { ...sel.to } };
  const items = () => [...new Set(span(lines(root), sel).map((line) => line.parent.closest('li')).filter(Boolean))];
  for (let list = items(); list.length; list = items()) list.forEach(outdentItem);
  let all = lines(root);
  if (type !== 'pre') {
    const code = span(all, sel).filter((line) => line.parent.closest('pre'));
    for (const line of code.reverse()) splitPre(all, all.indexOf(line), sel);
    all = lines(root);
  }
  // One that holds other blocks as well (a list, a table) cannot become a heading.
  const targets = span(all, sel).filter((line) => line.parent !== root && line.parent.matches(TEXTUAL) && !line.parent.closest('pre') && ![...line.parent.childNodes].some(isBlock));
  if (type === 'pre') {
    for (const { parent } of targets) if (parent.parentElement.localName === 'blockquote' && parent.parentElement !== root) leaveQuote(parent); // one style at a time
    joinPre(all, targets.filter((line) => !line.nodes.some((node) => node.nodeName === 'IMG' || node.querySelector?.('img'))), sel);
  } else if (type === 'blockquote') {
    for (const { parent } of targets) {
      if (parent.closest('blockquote')) continue;
      const quoted = rename(parent, parent.localName === 'pre' ? 'pre' : 'p'); // a heading in a quote is its words
      const before = quoted.previousElementSibling;
      if (before?.localName === 'blockquote' && before.firstElementChild) before.append(quoted);
      else {
        const quote = make('blockquote');
        quoted.replaceWith(quote);
        quote.append(quoted);
      }
    }
  } else {
    for (const { parent } of targets) {
      if (!parent.isConnected) continue;
      if (parent.parentElement.localName === 'blockquote' && root.contains(parent.parentElement)) leaveQuote(parent);
      rename(parent, type);
    }
  }
  return sel;
}

// ── Lists ──
function outdentItem(item) {
  const list = item.parentElement;
  const rest = [];
  for (let next = item.nextElementSibling; next; next = next.nextElementSibling) rest.push(next);
  if (rest.length) {
    let sub = item.lastElementChild;
    if (!sub?.matches(list.localName)) item.append((sub = make(list.localName)));
    sub.append(...rest);
  }
  const outer = list.parentElement;
  if (outer.localName === 'li') outer.after(item);
  else {
    // Out of the list altogether: its words become a paragraph, what hung under it follows.
    const out = [];
    let loose = null;
    for (const child of [...item.childNodes]) {
      if (isBlock(child)) {
        out.push(child);
        loose = null;
      } else {
        if (!loose) out.push((loose = make('p')));
        loose.append(child);
      }
    }
    if (!out.length) out.push(paragraph());
    list.after(...out);
    item.remove();
  }
  if (!list.firstElementChild) list.remove();
}

function indentItem(item) {
  const before = item.previousElementSibling;
  if (!before) return;
  let sub = before.lastElementChild;
  if (!sub?.matches(LISTS)) before.append((sub = make(item.parentElement.localName)));
  sub.append(item);
}

const itemsOf = (root, sel) => [...new Set(span(lines(root), sel).map((line) => line.parent.closest('li')).filter(Boolean))];

export const canIndent = (root, sel) => itemsOf(root, sel).some((item) => item.previousElementSibling);
export const inList = (root, sel) => lines(root)[sel.from.i]?.parent.closest('li') ?? null;

export function indent(root, sel, deeper) {
  const items = itemsOf(root, sel);
  // Items under a chosen item go along with it.
  const top = items.filter((item) => !items.some((other) => other !== item && other.contains(item)));
  top.forEach(deeper ? indentItem : outdentItem);
  return sel;
}

export function list(root, sel, tag) {
  const targets = span(lines(root), sel);
  const items = itemsOf(root, sel);
  if (items.length && targets.every((line) => line.parent.closest('li'))) {
    if (items.every((item) => item.parentElement.localName === tag)) {
      for (let left = items; left.length; left = itemsOf(root, sel)) left.forEach(outdentItem);
    } else for (const old of new Set(items.map((item) => item.parentElement))) rename(old, tag);
    return sel;
  }
  for (const old of new Set(items.map((item) => item.parentElement))) if (old.localName !== tag) rename(old, tag);
  for (const { parent } of targets) {
    if (parent === root || parent.closest('li, pre') || !parent.matches(TEXTUAL)) continue;
    const item = make('li', ...parent.childNodes);
    if (parent.localName === 'blockquote') parent.append(item);
    else parent.replaceWith(item);
    let into = item.previousElementSibling;
    if (into?.localName !== tag) {
      into = make(tag);
      item.before(into);
    }
    into.append(item);
    const after = into.nextElementSibling;
    if (after?.localName === tag) {
      into.append(...after.children);
      after.remove();
    }
  }
  return sel;
}

// ── Writing and taking away ──
const cell = (line) => line.parent.closest('td, th, caption');
const between = (root, first, second, selector) => [...root.querySelectorAll(selector)].filter((one) =>
  !one.contains(first.parent) && !one.contains(second.parent)
  && first.parent.compareDocumentPosition(one) & Node.DOCUMENT_POSITION_FOLLOWING
  && second.parent.compareDocumentPosition(one) & Node.DOCUMENT_POSITION_PRECEDING);

function removeLine(root, line) {
  line.nodes.forEach((node) => node.remove());
  let element = line.parent;
  while (element !== root) {
    const parent = element.parentElement;
    if (element.matches('li') && element.children.length && [...element.children].every((child) => child.matches(LISTS))) {
      // Its words are gone: what hung under it moves up.
      const before = element.previousElementSibling;
      if (before) {
        before.append(...element.children);
        element.remove();
      } else element.replaceWith(...[...element.children].flatMap((sub) => [...sub.children]));
      return;
    }
    if (element.firstElementChild || element.textContent) return;
    if (element.matches('td, th')) return void element.append(br());
    element.remove();
    element = parent;
  }
}

export function remove(root, sel) {
  if (collapsed(sel)) return sel;
  const { from, to } = sel;
  const all = lines(root);
  const first = all[from.i];
  const last = all[to.i];
  if (from.i === to.i) {
    const list = runs(first);
    write(first, [...slice(list, 0, from.o), ...slice(list, to.o)]);
  } else if (from.i === 0 && from.o === 0 && to.i === all.length - 1 && to.o === length(runs(last))) {
    root.replaceChildren(paragraph());
  } else if (cell(first) !== cell(last)) {
    // Across cells nothing is joined: what was chosen goes, the table stays.
    for (let i = to.i; i >= from.i; i--) {
      const list = runs(all[i]);
      if (i > from.i && i < to.i && !cell(all[i])) removeLine(root, all[i]);
      else write(all[i], [...slice(list, 0, i === from.i ? from.o : 0), ...slice(list, i === to.i ? to.o : Infinity)]);
    }
  } else {
    let rest = slice(runs(last), to.o);
    const code = first.parent.closest('pre');
    if (code) rest = rest.filter((run) => !run.a || run.a.localName === 'br').map((run) => ({ t: run.a ? '\n' : run.t, m: [] }));
    else if (last.parent.closest('pre')) {
      rest = rest.flatMap((run) => (run.a ? [run] : run.t.split('\n').flatMap((t, n) => [...(n ? [{ a: br(), m: [] }] : []), ...(t ? [{ t, m: run.m }] : [])])));
    }
    between(root, first, last, 'hr, table, details, figure').forEach((one) => one.remove());
    write(first, [...slice(runs(first), 0, from.o), ...rest]);
    for (let i = to.i; i > from.i; i--) if (all[i].parent.isConnected) removeLine(root, all[i]);
  }
  return caret(from.i, from.o);
}

export function insert(root, sel, list) {
  sel = remove(root, sel);
  const line = lines(root)[sel.from.i];
  const old = runs(line);
  write(line, [...slice(old, 0, sel.from.o), ...list, ...slice(old, sel.from.o)]);
  return caret(sel.from.i, sel.from.o + length(list));
}

/** Typed text: with the marks of what it replaces or follows, plus and minus the ones asked for. */
export function type(root, sel, text, pending = {}) {
  let marks = collapsed(sel) ? marksAt(root, sel) : pieces(lines(root), sel).flatMap(({ list, a, b }) => slice(list, a, b))[0]?.m ?? marksAt(root, sel);
  // Text after the last letter of a link is not part of the link.
  const at = linkOf(marks);
  if (at && collapsed(sel)) {
    const list = runs(lines(root)[sel.from.i]);
    if (!slice(list, sel.from.o, sel.from.o + 1)[0]?.m.includes(at)) marks = marks.filter((one) => one !== at);
  }
  for (const [tag, on] of Object.entries(pending)) {
    if (on !== has(marks, tag)) marks = on ? [...marks, make(tag)] : marks.filter((one) => !MARKS[tag].includes(one.localName));
  }
  if (lines(root)[sel.from.i]?.parent.closest('pre')) marks = marks.filter((one) => one.localName === 'code');
  return insert(root, sel, text ? [{ t: text, m: marks }] : []);
}

export function lineBreak(root, sel) {
  sel = remove(root, sel);
  if (lines(root)[sel.from.i].parent.closest('pre')) return type(root, sel, '\n');
  return insert(root, sel, [{ a: br(), m: marksAt(root, sel) }]);
}

export function enter(root, sel) {
  sel = remove(root, sel);
  const { i, o } = sel.from;
  const line = lines(root)[i];
  const parent = line.parent;
  const list = runs(line);
  const all = length(list);
  const [left, right] = [slice(list, 0, o), slice(list, o)];
  const pre = parent.closest('pre');
  if (pre) {
    // Enter on an empty last line leaves the block.
    if (o === all && list.at(-1)?.t?.endsWith('\n')) {
      write(line, slice(list, 0, all - 1));
      const next = paragraph();
      pre.after(next);
      return caretIn(root, next);
    }
    return type(root, sel, '\n');
  }
  const item = parent.localName === 'li' ? parent : parent.parentElement?.localName === 'li' ? parent.parentElement : null;
  /** A new element after this one gets the right half, and whatever followed it. */
  const split = (element, next) => {
    write(line, left);
    element.after(next);
    if (element === parent) {
      const following = [];
      for (let node = line.nodes.at(-1).nextSibling; node; node = node.nextSibling) following.push(node);
      next.append(build(right), ...following);
      if (right.length === 0 && following.some(isBlock) && next.firstChild.nodeName !== 'BR') next.prepend(br());
    } else next.append(build(right));
  };
  if (item) {
    if (all === 0 && !item.querySelector(':scope > ul, :scope > ol')) {
      outdentItem(item);
      return caret(i, 0);
    }
    const next = item.cloneNode(false);
    next.removeAttribute('value');
    if (parent === item) split(item, next);
    else {
      const inner = parent.cloneNode(false);
      write(line, left);
      inner.append(build(right));
      next.append(inner);
      while (parent.nextSibling) next.append(parent.nextSibling);
      item.after(next);
    }
    return caretIn(root, next);
  }
  if (parent.matches('td, th, caption, figcaption')) return lineBreak(root, sel);
  if (parent.matches('summary')) {
    parent.parentElement.setAttribute('open', '');
    const next = make('p');
    split(parent, next);
    return caretIn(root, next);
  }
  if (parent.matches('h1, h2, h3, h4, h5, h6')) {
    if (o === 0 && all > 0) {
      parent.before(paragraph());
      return caret(i + 1, 0);
    }
    const next = o === all ? make('p') : parent.cloneNode(false);
    split(parent, next);
    return caretIn(root, next);
  }
  if (parent !== root && parent.matches('p, div, dt, dd')) {
    if (all === 0 && parent.parentElement.localName === 'blockquote' && parent.parentElement !== root) {
      leaveQuote(parent);
      return caret(i, 0);
    }
    const next = parent.localName === 'dt' && o === all ? make('dd') : parent.cloneNode(false);
    split(parent, next);
    return caretIn(root, next);
  }
  // Words that stand loose in a quote or the like get a paragraph first.
  const wrapper = make('p');
  parent.insertBefore(wrapper, line.nodes[0] ?? null);
  wrapper.append(...line.nodes);
  if (!wrapper.firstChild) wrapper.append(br());
  return enter(root, sel);
}

/** Backspace at the start of a line. */
export function joinBefore(root, sel) {
  const { i } = sel.from;
  const all = lines(root);
  const line = all[i];
  const parent = line.parent;
  const item = parent.closest('li');
  if (item && all.findIndex((one) => item.contains(one.parent)) === i) {
    outdentItem(item);
    return caret(i, 0);
  }
  if (i === 0) return /^(H[1-6]|PRE|BLOCKQUOTE)$/.test(parent.tagName) || parent.closest('blockquote') ? block(root, sel, 'p') : sel;
  const before = all[i - 1];
  const rules = between(root, before, line, 'hr');
  if (rules.length) {
    rules.at(-1).remove();
    return sel;
  }
  const end = length(runs(before));
  const empty = length(runs(line)) === 0;
  if (empty && !cell(line)) {
    removeLine(root, line);
    return caret(i - 1, end);
  }
  if (cell(before) !== cell(line)) return sel;
  if (end === 0 && before.parent.matches(TEXTUAL)) {
    removeLine(root, before);
    return caret(i - 1, 0);
  }
  return remove(root, { from: { i: i - 1, o: end }, to: { i, o: 0 } });
}

/** What one press of Backspace (back) or Delete takes, inside a line: a letter with all its marks, or a word. */
export function reach(root, { from }, back, word) {
  const text = runs(lines(root)[from.i]).map((run) => (run.a ? '\ufffc' : run.t)).join('');
  let at = from.o;
  if (word) {
    const [before, after] = [text.slice(0, at), text.slice(at)];
    at = back ? at - /\S*\s*$/.exec(before)[0].length : at + /^\s*\S*/.exec(after)[0].length;
  } else {
    for (const { index, segment } of new Intl.Segmenter().segment(text)) {
      if (back ? index < from.o : index <= from.o) at = back ? index : index + segment.length;
    }
  }
  const to = { i: from.i, o: at };
  return back ? { from: to, to: from } : { from, to };
}

/** Delete at the end of a line. */
export function joinAfter(root, sel) {
  const { i, o } = sel.from;
  const all = lines(root);
  const line = all[i];
  const after = all[i + 1];
  if (!after) return sel;
  const rules = between(root, line, after, 'hr');
  if (rules.length) {
    rules[0].remove();
    return sel;
  }
  if (o === 0 && !cell(line)) {
    removeLine(root, line);
    return caret(i, 0);
  }
  if (cell(after) !== cell(line)) return sel;
  return remove(root, { from: { i, o }, to: { i: i + 1, o: 0 } });
}

export function rule(root, sel) {
  sel = remove(root, sel);
  const { i, o } = sel.from;
  const line = lines(root)[i];
  const parent = line.parent;
  const hr = make('hr');
  if (parent.parentElement === root && parent.matches('p, div, h1, h2, h3, h4, h5, h6')) {
    const list = runs(line);
    if (o === 0) {
      parent.before(hr);
      return caretIn(root, parent);
    }
    const next = make('p', build(slice(list, o)));
    write(line, slice(list, 0, o));
    parent.after(hr, next);
    return caretIn(root, next);
  }
  let top = parent;
  while (top.parentElement !== root) top = top.parentElement;
  top.after(hr);
  if (!hr.nextElementSibling?.matches(TEXTUAL)) hr.after(paragraph());
  return caretIn(root, hr.nextElementSibling);
}

/** Puts in what was pasted: elements made from the pasted tree, paragraphs, lists and so on. */
export function paste(root, sel, elements) {
  if (!elements.length) return sel;
  sel = remove(root, sel);
  const { i, o } = sel.from;
  const line = lines(root)[i];
  const parent = line.parent;
  const inside = (element) => read([...element.childNodes]);
  const joined = () => {
    const holder = make('div', ...elements);
    return lines(holder).flatMap((one, n) => [...(n ? [{ a: br(), m: [] }] : []), ...runs(one)]);
  };
  if (parent.closest('pre')) {
    const text = joined().map((run) => (run.a ? (run.a.localName === 'br' ? '\n' : '') : run.t)).join('');
    return type(root, sel, text);
  }
  if (elements.length === 1 && elements[0].localName === 'p') return insert(root, sel, inside(elements[0]));
  const item = parent.localName === 'li' ? parent : null;
  if (item && elements.length === 1 && elements[0].matches(LISTS)) {
    const items = [...elements[0].children];
    item.after(...items);
    if (!length(runs(line)) && !item.querySelector(':scope > ul, :scope > ol')) item.remove();
    return caretIn(root, items.at(-1), true);
  }
  if (parent === root || !parent.matches('p, div, h1, h2, h3, h4, h5, h6') || parent.closest('li, td, th')) return insert(root, sel, joined());
  const list = runs(line);
  let left = slice(list, 0, o);
  const right = slice(list, o);
  const blocks = [...elements];
  if (blocks[0].localName === 'p') left = [...left, ...inside(blocks.shift())];
  write(line, left);
  let last = parent;
  for (const one of blocks) {
    last.after(one);
    last = one;
  }
  let end = null;
  if (last !== parent && last.localName === 'p') {
    const own = inside(last);
    end = length(own);
    if (right.length) last.replaceChildren(build([...own, ...right]));
  } else if (right.length) {
    const rest = parent.cloneNode(false);
    rest.append(build(right));
    last.after(rest);
  }
  const at = caretIn(root, last, true);
  if (end !== null) at.from.o = at.to.o = end;
  if (!left.length && blocks.length) {
    parent.remove();
    at.from.i = at.to.i = at.from.i - 1;
  }
  return at;
}

/** After the browser has typed or taken away: no loose text, and every empty block can be typed in. */
export function normalise(root) {
  let changed = false;
  let loose = null;
  for (const child of [...root.childNodes]) {
    if (isBlock(child)) loose = null;
    else {
      if (!loose) {
        loose = make('p');
        child.before(loose);
        changed = true;
      }
      loose.append(child);
    }
  }
  if (!lines(root).length) {
    // Nothing to stand in, also when there is only a rule: a paragraph.
    root.append(paragraph());
    changed = true;
  }
  for (const element of root.querySelectorAll(BLOCKS)) {
    if (!element.firstChild && HOLDS.test(element.tagName)) {
      element.append(br());
      changed = true;
    }
  }
  // Only the browser writes a style while editing (the editor loads none): its span goes, the words stay.
  for (const element of root.querySelectorAll('span[style], font')) {
    element.replaceWith(...element.childNodes);
    changed = true;
  }
  root.querySelectorAll('[style]').forEach((element) => element.removeAttribute('style'));
  return changed;
}
