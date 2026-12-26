/**
 * data-wui="markdown": Markdown text shown as a document, and on a textarea an editor with a toolbar and a live preview.
 *
 *   <pre data-wui="markdown" data-toc>## Opening hours …</pre>
 *   <div data-wui="markdown" data-src="/handbook.md" data-toc></div>
 *   <textarea data-wui="markdown" name="body" rows="14" aria-label="Description"></textarea>
 *
 * Without the script the text is readable as it was written, and the textarea is a textarea. data-toc adds a table of contents
 * (data-toc="2" only one level of headings), data-top="2" makes "#" an <h2>, data-src fetches a text file of this site,
 * data-images="any" also loads pictures from other sites (the site's img-src must allow them), data-view="write | preview |
 * both" is how the editor starts. The textarea keeps the Markdown and posts it; HTML in it is only ever shown as text, and the
 * server has to treat it as text too. Keys in the editor: Ctrl+B, Ctrl+I, Ctrl+K, and Enter goes on with a list.
 * After code has changed the text: wui.refresh(). Events: "wui:markdown" { headings } after each drawing.
 */
import { h, id, locked, rove, watchState } from '../shared/dom.js';
import { render } from '../shared/markdown.js';
import { t } from '../shared/text.js';
import { nameOf } from '../shared/wrap.js';

function contents(headings, depth, open) {
  if (headings.length < 2) return null;
  const top = Math.min(...headings.map((one) => one.level));
  const links = headings.filter((one) => one.level < top + depth).map((one) => h('li', { 'data-level': one.level - top + 1 }, h('a', { href: `#${one.id}` }, one.text)));
  return h('nav', { class: 'wui-md-toc', 'aria-label': t('mdContents') }, h('details', { open }, h('summary', {}, t('mdContents')), h('ul', {}, links)));
}

/** The document: nodes into `into`, with the contents beside it when asked for. */
function draw(source, into, text, prefix) {
  const { toc, top, images } = source.dataset;
  const { nodes, headings } = render(text, { prefix, top: Number(top) || 1, images });
  const body = h('div', { class: 'wui-md-body' }, nodes);
  const nav = toc === undefined ? null : contents(headings, Number(toc) || 3, into.clientWidth === 0 || into.clientWidth >= 736); // folded where it would stand above the text
  into.classList.toggle('wui-md-with-toc', Boolean(nav));
  into.replaceChildren(...(nav ? [h('div', { class: 'wui-md-columns' }, nav, body)] : [body]));
  source.dispatchEvent(new CustomEvent('wui:markdown', { bubbles: true, detail: { headings } }));
}

function view(source) {
  const prefix = id('md');
  const out = h('div', { class: 'wui-md', 'data-wui-size': source.dataset.wuiSize });
  const stop = new AbortController();
  let fetched = null;
  const paint = () => draw(source, out, fetched ?? source.textContent.replace(/^\n+/, '').replace(/^([ \t]+)(?=\S)[^]*$/, (all, pad) => all.split('\n').map((line) => (line.startsWith(pad) ? line.slice(pad.length) : line)).join('\n')), prefix);
  source.after(out);
  async function load() {
    const url = new URL(source.dataset.src, document.baseURI);
    out.setAttribute('aria-busy', 'true');
    out.replaceChildren(h('p', { class: 'wui-muted', role: 'status' }, t('loading')));
    try {
      if (url.origin !== location.origin) throw new Error('wui: text is fetched from this site only.');
      const answer = await fetch(url, { signal: stop.signal, headers: { Accept: 'text/markdown, text/plain' } });
      if (!answer.ok || /text\/html/i.test(answer.headers.get('content-type') || '')) throw new Error(String(answer.status));
      fetched = await answer.text();
      paint();
    } catch {
      if (!stop.signal.aborted) out.replaceChildren(h('p', { class: 'wui-muted', role: 'status' }, t('notLoaded')));
    }
    out.removeAttribute('aria-busy');
  }
  const hid = source.hidden;
  source.hidden = true;
  source.addEventListener('wui:refresh', () => (source.dataset.src ? load() : paint()), { signal: stop.signal });
  if (source.dataset.src) load();
  else paint();
  return () => {
    stop.abort();
    out.remove();
    source.hidden = hid;
  };
}

// ── The editor ──
/** Puts text where the selection is, so that the browser's own undo still works. */
function insert(area, text, from = area.selectionStart, to = area.selectionEnd) {
  area.focus();
  area.setSelectionRange(from, to);
  const before = area.value;
  if (!document.execCommand?.(text ? 'insertText' : 'delete', false, text) || (area.value === before && before.slice(from, to) !== text)) {
    area.setRangeText(text, from, to, 'end');
    area.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

/** **bold** around the selection, or away again. */
function around(area, mark, sample) {
  const { selectionStart: from, selectionEnd: to, value } = area;
  const chosen = value.slice(from, to);
  const wrapped = value.slice(from - mark.length, from) === mark && value.slice(to, to + mark.length) === mark;
  // One * beside another is bold, not italic.
  if (wrapped && !(mark === '*' && value[from - 2] === '*' && value[from - 3] !== '*')) {
    insert(area, chosen, from - mark.length, to + mark.length);
    area.setSelectionRange(from - mark.length, to - mark.length);
  } else {
    const text = chosen || sample;
    insert(area, mark + text + mark);
    area.setSelectionRange(from + mark.length, from + mark.length + text.length);
  }
}

/** "- " and the like before every line of the selection, or away again. */
function prefix(area, make, has) {
  const { selectionStart, selectionEnd, value } = area;
  const from = value.lastIndexOf('\n', selectionStart - 1) + 1;
  const after = value.indexOf('\n', Math.max(selectionStart, selectionEnd - 1));
  const to = after < 0 ? value.length : after;
  const lines = value.slice(from, to).split('\n');
  const all = lines.every((line) => has.test(line));
  const next = lines.map((line, i) => (all ? line.replace(has, '') : make(i) + line.replace(/^(?:[-+*] (?:\[[ xX]\] )?|\d+[.)] |> |#{1,6} )/, ''))).join('\n');
  insert(area, next, from, to);
  if (lines.length > 1) area.setSelectionRange(from, from + next.length);
}

function block(area, text, select) {
  const { selectionStart: from, value } = area;
  const lead = from === 0 || value.slice(0, from).endsWith('\n\n') ? '' : value[from - 1] === '\n' ? '\n' : '\n\n';
  insert(area, `${lead}${text}\n`);
  const at = area.value.indexOf(select, from);
  if (at >= 0) area.setSelectionRange(at, at + select.length);
}

const TOOLS = [
  ['mdHeading', 'heading', (a) => prefix(a, () => '## ', /^#{1,6} /)],
  ['mdBold', 'bold', (a) => around(a, '**', t('mdText')), 'b'],
  ['mdItalic', 'italic', (a) => around(a, '*', t('mdText')), 'i'],
  ['mdStrike', 'strike', (a) => around(a, '~~', t('mdText'))],
  null,
  ['mdList', 'list', (a) => prefix(a, () => '- ', /^[-+*] (?!\[[ xX]\] )/)],
  ['mdNumbered', 'numbered', (a) => prefix(a, (i) => `${i + 1}. `, /^\d+[.)] /)],
  ['mdTasks', 'checkbox', (a) => prefix(a, () => '- [ ] ', /^[-+*] \[[ xX]\] /)],
  ['mdQuote', 'quote', (a) => prefix(a, () => '> ', /^> ?/)],
  null,
  ['mdLink', 'link', (a) => {
    const chosen = a.value.slice(a.selectionStart, a.selectionEnd) || t('mdText');
    const from = a.selectionStart;
    insert(a, `[${chosen}](https://)`);
    a.setSelectionRange(from + chosen.length + 3, from + chosen.length + 11);
  }, 'k'],
  ['mdCode', 'code', (a) => (a.value.slice(a.selectionStart, a.selectionEnd).includes('\n') ? block(a, `\`\`\`\n${a.value.slice(a.selectionStart, a.selectionEnd)}\n\`\`\``, '```') : around(a, '`', 'code'))],
  ['mdTable', 'table', (a) => block(a, `| ${t('mdColumn')} 1 | ${t('mdColumn')} 2 |\n| --- | --- |\n|  |  |`, `${t('mdColumn')} 1`)]
];

/** Enter in a list begins the next item; on an empty one it ends the list. */
function goOn(event, area) {
  if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || area.selectionStart !== area.selectionEnd || area.readOnly) return;
  const at = area.selectionStart;
  const from = area.value.lastIndexOf('\n', at - 1) + 1;
  const found = /^(\s*)(?:([-+*]) (\[[ xX]\] )?|(\d{1,9})([.)]) |(>) ?)/.exec(area.value.slice(from, at));
  if (!found) return;
  event.preventDefault();
  if (from + found[0].length === at) return insert(area, '', from, at);
  const [, pad, bullet, task, number, dot, quote] = found;
  insert(area, `\n${pad}${quote ? '> ' : number ? `${Number(number) + 1}${dot} ` : `${bullet} ${task ? '[ ] ' : ''}`}`);
}

function editor(area) {
  const prefixId = id('md');
  const stop = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal: stop.signal });
  area.id ||= id('markdown');
  const name = nameOf(area);

  const tools = [];
  const toolbar = h('div', { class: 'wui-md-tools', role: 'toolbar', 'aria-label': t('mdTools'), 'aria-controls': area.id }, TOOLS.map((tool) => {
    if (!tool) return h('span', { class: 'wui-md-gap', 'aria-hidden': 'true' });
    const [word, icon, run, key] = tool;
    const label = key ? `${t(word)} (Ctrl+${key.toUpperCase()})` : t(word);
    const button = h('button', { type: 'button', class: `wui-tool wui-icon-${icon}`, 'aria-label': label, title: label, tabindex: tools.length ? '-1' : '0' });
    button.addEventListener('mousedown', (event) => event.preventDefault()); // the selection stays
    button.addEventListener('click', () => { if (!locked(area)) run(area); });
    tools.push(button);
    return button;
  }));
  const modes = ['write', 'preview', 'both'].map((mode) => h('button', { type: 'button', 'data-mode': mode, on: { click: () => choose(mode) } }, t({ write: 'mdWrite', preview: 'mdPreview', both: 'mdBoth' }[mode])));
  const bar = h('div', { class: 'wui-md-bar' }, toolbar, h('div', { class: 'wui-md-modes', role: 'group', 'aria-label': t('mdView') }, modes));
  const preview = h('div', { class: 'wui-md wui-md-preview', role: 'region', 'aria-label': `${t('mdPreview')}: ${name}`, tabindex: '0' });
  const panes = h('div', { class: 'wui-md-panes' });
  const box = h('div', { class: 'wui-md-editor', 'data-wui-size': area.dataset.wuiSize });
  area.before(box);
  panes.append(area, preview);
  box.append(bar, panes);

  let timer = 0;
  let drawn = null;
  function paint() {
    clearTimeout(timer);
    if (preview.checkVisibility() === false || drawn === area.value) return;
    drawn = area.value;
    if (!drawn.trim()) preview.replaceChildren(h('p', { class: 'wui-muted' }, t('mdEmpty')));
    else draw(area, preview, drawn, prefixId);
  }
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(paint, 150);
  };
  function choose(mode) {
    box.dataset.view = mode;
    for (const button of modes) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    for (const tool of tools) tool.disabled = mode === 'preview' || locked(area);
    paint();
  }

  on(area, 'input', later);
  on(area, 'change', later);
  on(area, 'wui:refresh', () => { drawn = null; paint(); });
  on(area, 'invalid', () => choose('write')); // a hidden field cannot be pointed at
  on(area, 'keydown', (event) => {
    const key = event.key.toLowerCase();
    const tool = (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && TOOLS.find((one) => one?.[3] === key);
    if (tool && !locked(area)) {
      event.preventDefault();
      tool[2](area);
    } else goOn(event, area);
  });
  on(toolbar, 'keydown', (event) => {
    if (!rove(event, tools.filter((one) => !one.disabled), { horizontal: true })) return;
    for (const tool of tools) tool.tabIndex = tool === document.activeElement ? 0 : -1;
  });
  if (area.form) on(area.form, 'reset', () => setTimeout(() => { drawn = null; paint(); }));
  // The second pane appears when there is room for it, and then has to be filled.
  const room = new ResizeObserver(() => paint());
  room.observe(box);
  watchState(area, () => choose(box.dataset.view), stop.signal);
  choose(['write', 'preview', 'both'].includes(area.dataset.view) ? area.dataset.view : 'both');
  return () => {
    stop.abort();
    room.disconnect();
    clearTimeout(timer);
    if (box.contains(area)) box.replaceWith(area);
    else box.remove();
  };
}

export const start = (element) => (element.localName === 'textarea' ? editor(element) : view(element));
