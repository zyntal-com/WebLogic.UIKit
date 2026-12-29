/**
 * data-wui="richtext", and every <textarea data-wl-richtext> (WebLogic's forms for [DataType(DataType.Html)]) that has no
 * data-wui of its own: a rich text editor. data-wui="none" leaves the textarea as it is.
 *
 *   <textarea class="wui-input" data-wui="richtext" name="body" aria-label="Description">&lt;p&gt;Hello&lt;/p&gt;</textarea>
 *
 * The textarea stays where it is and keeps the HTML; it is only hidden from sight and the editor stands before it. It is
 * written only after somebody has edited, then "input" fires, and "change" when the focus leaves the editor. An empty
 * text is "", so "required" works; minlength and maxlength are counted on the HTML. Without the script this is a textarea
 * with HTML in it. HTML with parts the editor would lose (classes, styles, frames) opens as source.
 * Keys: Ctrl+B, I, U, K, Z, Y and Shift+Z, Ctrl+Shift+7 and 8 for lists, Ctrl+Shift+V pastes plain text, Tab indents in
 * a list (Escape, then Tab leaves; that Escape does not close a dialog around it), Alt+F10 goes to the toolbar, Escape comes back.
 * After code has changed the textarea: wui.refresh(). The server must still sanitise what is posted.
 */
import { h, id, locked, rove, watchState } from '../shared/dom.js';
import * as edit from '../shared/richedit.js';
import { empty, house, keeps, linkAddress, parse, plain, serialize, tidy } from '../shared/richhtml.js';
import { t } from '../shared/text.js';
import { nameOf } from '../shared/wrap.js';

const MOST = 200_000; // characters of one paste
const BURST = 500; // ms: typing without a longer pause is one step of undo
const STEPS = 100;

// [word, icon, what it does, key] ; null is a gap. A name of a mark is switched on and off.
const TOOLS = [
  ['rt_bold', 'bold', 'strong', 'B'], ['rt_italic', 'italic', 'em', 'I'], ['rt_underline', 'underline', 'u', 'U'], ['rt_strike', 'strike', 's'],
  ['rt_code', 'code', 'code'], ['rt_mark', 'marker', 'mark'], ['rt_sub', 'subscript', 'sub'], ['rt_sup', 'superscript', 'sup'], null,
  ['rt_ul', 'list', 'ul'], ['rt_ol', 'numbered', 'ol'], ['rt_outdent', 'outdent', 'outdent'], ['rt_indent', 'indent', 'indent'], null,
  ['rt_link', 'link', 'link', 'K'], ['rt_unlink', 'unlink', 'unlink'], ['rt_hr', 'minus', 'hr'], ['rt_clear', 'unformat', 'clear'], null,
  ['rt_undo', 'undo', 'undo', 'Z'], ['rt_redo', 'redo', 'redo', 'Y'], ['rt_source', 'braces', 'source']
];
const STYLES = [['p', 'rt_p'], ['h2', 'rt_h2'], ['h3', 'rt_h3'], ['h4', 'rt_h4'], ['blockquote', 'rt_quote'], ['pre', 'rt_pre']];

/** Elements from the plain tree: nothing is ever read as HTML. */
function make(node) {
  if (typeof node === 'string') return document.createTextNode(node);
  const element = document.createElement(node.tag);
  for (const [name, value] of Object.entries(node.attrs)) element.setAttribute(name, value);
  element.append(...node.children.map(make));
  return element;
}

/** And back again, with nothing but what the allowlist has. */
function tree(element) {
  return [...element.childNodes].flatMap((node) => {
    if (node.nodeType === 3) return node.data ? [node.data] : [];
    if (node.nodeType !== 1) return [];
    const tag = node.localName;
    const attrs = Object.fromEntries([...node.attributes].filter((one) => keeps(tag, one.name, one.value)).map((one) => [one.name, one.value]));
    return [{ tag, attrs, children: tree(node) }];
  });
}

function editor(area) {
  const stop = new AbortController();
  const on = (target, type, handler, capture) => target.addEventListener(type, handler, { signal: stop.signal, capture });
  const before = { tabindex: area.getAttribute('tabindex'), hidden: area.getAttribute('aria-hidden') };
  const rich = { view: 'visual', forced: false, written: area.value, atFocus: area.value };
  const undone = [];
  const redone = [];
  let kept = null; // the last selection in the text, for when the focus is on the toolbar
  let pending = {}; // marks asked for with a caret: for what is typed next
  let typedAt = 0;
  let typedKind = '';
  let composing = false;
  let leaving = false; // Escape was pressed: the next Tab goes on
  let plainNext = false;
  let flagged = false; // the browser has found the field invalid
  let mine = ''; // our own message of invalidity
  let linking = null;
  let warned = null;

  area.id ||= id('rich');
  const label = area.labels?.[0];
  if (label) label.id ||= id('rich-label');

  // ── The parts ──
  const tools = [];
  const select = h('select', { class: 'wui-rich-block', 'aria-label': t('rt_block'), tabindex: '0' },
    STYLES.map(([value, word]) => h('option', { value }, t(word))), h('option', { value: '', hidden: true }, '—'));
  tools.push(select);
  const buttons = TOOLS.map((tool) => {
    if (!tool) return h('span', { class: 'wui-rich-gap', 'aria-hidden': 'true' });
    const [word, icon, does, key] = tool;
    const title = key ? `${t(word)} (Ctrl+${key})` : t(word);
    const button = h('button', { type: 'button', class: `wui-tool wui-icon-${icon}`, 'data-do': does, 'aria-label': title, title, tabindex: '-1' });
    button.addEventListener('mousedown', (event) => event.preventDefault()); // the selection stays
    button.addEventListener('click', () => act(does));
    tools.push(button);
    return button;
  });
  const bar = h('div', { class: 'wui-rich-bar', role: 'toolbar', 'aria-label': t('rt_tools') }, select, buttons);
  const address = h('input', { class: 'wui-input', type: 'text', inputmode: 'url', autocomplete: 'off', spellcheck: 'false', 'aria-label': t('rt_address'), placeholder: t('rt_address') });
  const newTab = h('input', { class: 'wui-box', type: 'checkbox' });
  const unset = h('button', { type: 'button', class: 'wui-button wui-line wui-small', on: { click: () => { closeLink(true); act('unlink'); } } }, t('rt_remove'));
  const panel = h('div', { class: 'wui-rich-link', role: 'group', 'aria-label': t('rt_link'), hidden: true }, address,
    h('label', { class: 'wui-rich-tab' }, newTab, h('span', {}, t('rt_newTab'))),
    h('button', { type: 'button', class: 'wui-button wui-small', on: { click: () => applyLink() } }, t('rt_apply')), unset,
    h('button', { type: 'button', class: 'wui-tool wui-icon-close', 'aria-label': t('close'), on: { click: () => closeLink(true) } }));
  const note = h('p', { class: 'wui-rich-note', id: id('rich-note'), role: 'status', hidden: true });
  const surface = h('div', { class: 'wui-rich-surface', role: 'textbox', 'aria-multiline': 'true', 'aria-labelledby': label?.id, 'aria-label': label ? null : nameOf(area), tabindex: '0' });
  const box = h('div', { class: 'wui-rich', 'data-wui-size': area.dataset.wuiSize, 'data-view': 'visual' }, bar, panel, note, surface);
  area.before(box);
  area.classList.add('wui-rich-area');

  const off = () => locked(area);
  const say = (type) => area.dispatchEvent(new Event(type, { bubbles: true }));
  const tell = (text) => {
    note.textContent = text;
    note.hidden = !text;
  };

  // ── The value ──
  function validate() {
    const size = area.value.length;
    const problem = size && area.minLength > 0 && size < area.minLength ? t('tooShort').replace('{}', area.minLength)
      : area.maxLength >= 0 && size > area.maxLength ? t('rt_tooLong').replace('{}', area.maxLength) : '';
    if (problem || mine) area.setCustomValidity(problem);
    mine = problem;
    if (flagged && area.validity.valid) {
      flagged = false;
      tell('');
      mirror();
    }
  }
  function sync() {
    const nodes = tree(surface);
    const html = empty(nodes) ? '' : serialize(nodes);
    if (html === area.value) return;
    area.value = html;
    rich.written = area.value;
    validate();
    say('input');
  }

  // ── What the textarea says about itself ──
  function mirror() {
    const bad = flagged || area.getAttribute('aria-invalid') === 'true' || area.classList.contains('is-invalid');
    if (bad) surface.setAttribute('aria-invalid', 'true');
    else surface.removeAttribute('aria-invalid');
    box.classList.toggle('is-invalid', bad);
    const described = [area.getAttribute('aria-describedby'), note.id].filter(Boolean).join(' ');
    surface.setAttribute('aria-describedby', described);
    surface.setAttribute('aria-required', String(area.required));
    // The direction and language of the field are those of its text.
    for (const name of ['dir', 'lang']) {
      if (area.hasAttribute(name)) surface.setAttribute(name, area.getAttribute(name));
      else surface.removeAttribute(name);
    }
  }
  function lock() {
    const locks = off();
    surface.contentEditable = locks ? 'false' : 'true';
    surface.tabIndex = area.matches(':disabled') ? -1 : 0;
    surface.setAttribute('aria-readonly', String(area.readOnly));
    surface.setAttribute('aria-disabled', String(area.matches(':disabled')));
    for (const tool of tools) tool.disabled = tool.dataset.do === 'source' ? area.matches(':disabled') : locks || rich.view === 'source';
    if (locks) closeLink(false);
    const enabled = tools.filter((tool) => !tool.disabled);
    if (!enabled.some((tool) => tool.tabIndex === 0) && enabled.length) enabled[0].tabIndex = 0;
  }

  // ── Views ──
  function show(view) {
    rich.view = view;
    box.dataset.view = view;
    surface.hidden = view === 'source';
    area.classList.toggle('wui-rich-area', view === 'visual');
    for (const [name, value] of [['tabindex', before.tabindex ?? (view === 'visual' ? '-1' : null)], ['aria-hidden', before.hidden ?? (view === 'visual' ? 'true' : null)]]) {
      if (value === null) area.removeAttribute(name);
      else area.setAttribute(name, value);
    }
    box.querySelector('[data-do="source"]').setAttribute('aria-pressed', String(view === 'source'));
    if (view === 'source') closeLink(false);
    lock();
  }
  function render(nodes) {
    surface.replaceChildren(...tidy(nodes).map(make));
    edit.normalise(surface);
  }
  function load() {
    const { nodes, lost } = parse(area.value);
    rich.written = area.value;
    undone.length = redone.length = 0;
    pending = {};
    kept = null;
    if (lost.length) {
      // Nothing is built from it until somebody asks for the visual view.
      surface.replaceChildren();
      rich.forced = true;
      warned = null;
      show('source');
      tell(t('rt_lossy').replace('{}', lost.slice(0, 5).join(', ')));
    } else {
      render(nodes);
      show(rich.forced ? 'visual' : rich.view);
      rich.forced = false;
      tell('');
    }
    validate();
  }
  const reload = () => {
    if (area.value !== rich.written) load();
  };
  function switchView() {
    if (rich.view === 'visual') {
      // What was edited here is told now: the textarea does not know of a change it did not make itself.
      if (area.value !== rich.atFocus) say('change');
      rich.atFocus = area.value;
      rich.forced = false;
      show('source');
      area.focus();
      return;
    }
    const { nodes, lost } = parse(area.value);
    if (lost.length && warned !== area.value) {
      warned = area.value;
      tell(t('rt_confirm').replace('{}', lost.slice(0, 5).join(', ')));
      return;
    }
    tell('');
    undone.length = redone.length = 0;
    kept = null;
    render(nodes);
    rich.written = rich.atFocus = area.value;
    rich.forced = false;
    show('visual');
    surface.focus();
  }

  // ── Selection and toolbar ──
  function read() {
    const selection = getSelection();
    if (!selection.rangeCount || !surface.contains(selection.anchorNode) || !surface.contains(selection.focusNode)) return null;
    const range = selection.getRangeAt(0);
    const all = edit.lines(surface);
    if (!all.length) return null;
    const from = edit.place(all, range.startContainer, range.startOffset);
    return { from, to: range.collapsed ? { ...from } : edit.place(all, range.endContainer, range.endOffset, true) };
  }
  const current = () => read() ?? kept ?? { from: { i: 0, o: 0 }, to: { i: 0, o: 0 } };
  function draw() {
    if (rich.view !== 'visual') return;
    const sel = current();
    if (!edit.lines(surface)[sel.to.i]) return;
    const marks = edit.active(surface, sel);
    const item = edit.inList(surface, sel);
    for (const button of buttons) {
      const does = button.dataset?.do;
      if (does in edit.MARKS) button.setAttribute('aria-pressed', String(pending[does] ?? marks.includes(does)));
      else if (does === 'ul' || does === 'ol') button.setAttribute('aria-pressed', String(item?.parentElement.localName === does));
      else if (does === 'link') button.setAttribute('aria-pressed', String(Boolean(edit.linkAt(surface, sel))));
    }
    select.value = edit.blockOf(surface, sel);
  }

  // ── Undo ──
  const snapshot = () => ({ content: surface.cloneNode(true), sel: structuredClone(current()), value: area.value });
  function remember(entry) {
    undone.push(entry);
    if (undone.length > STEPS) undone.shift();
    redone.length = 0;
  }
  function travel(from, to) {
    const entry = from.pop();
    if (!entry || off() || rich.view !== 'visual') return;
    to.push(snapshot());
    surface.replaceChildren(...entry.content.cloneNode(true).childNodes);
    kept = entry.sel;
    typedAt = 0;
    pending = {};
    if (document.activeElement === surface) edit.select(surface, entry.sel);
    if (area.value !== entry.value) {
      area.value = entry.value;
      rich.written = area.value;
      validate();
      say('input');
    }
    draw();
  }

  /** Every change of the kit's own goes through here: undo, the value and the selection follow. burst: a kind of typing. */
  function apply(command, burst = '') {
    if (off() || rich.view !== 'visual') return;
    const focused = document.activeElement;
    edit.normalise(surface);
    const sel = current();
    const entry = snapshot();
    const was = surface.innerHTML; // reading it is no sink
    const next = command(sel) ?? sel;
    edit.normalise(surface);
    if (surface.innerHTML !== was) {
      const now = performance.now();
      if (!burst || burst !== typedKind || now - typedAt > BURST) remember(entry);
      typedAt = burst ? now : 0;
      typedKind = burst;
      sync();
    }
    kept = next;
    edit.select(surface, next);
    if (focused && focused !== surface && box.contains(focused)) focused.focus();
    draw();
  }

  function act(does) {
    if (does === 'source') return switchView();
    if (does === 'undo') return travel(undone, redone);
    if (does === 'redo') return travel(redone, undone);
    if (does === 'link') return openLink();
    if (does in edit.MARKS && edit.collapsed(current())) {
      if (off()) return undefined;
      const sel = current();
      pending = { ...pending, [does]: !(pending[does] ?? edit.active(surface, sel).includes(does)) };
      kept = sel;
      if (document.activeElement === surface) edit.select(surface, sel);
      return draw();
    }
    return apply((sel) => {
      if (does in edit.MARKS) return edit.toggle(surface, sel, does);
      if (does === 'ul' || does === 'ol') return edit.list(surface, sel, does);
      if (does === 'indent' || does === 'outdent') return edit.indent(surface, sel, does === 'indent');
      if (does === 'unlink') return edit.unlink(surface, sel);
      if (does === 'hr') return edit.rule(surface, sel);
      return edit.clear(surface, sel);
    });
  }

  // ── Links ──
  function openLink() {
    if (off() || rich.view !== 'visual') return;
    linking = structuredClone(current());
    const link = edit.linkAt(surface, linking);
    address.value = link?.getAttribute('href') ?? '';
    address.removeAttribute('aria-invalid');
    newTab.checked = link?.getAttribute('target') === '_blank';
    unset.hidden = !link;
    panel.hidden = false;
    address.focus();
  }
  function closeLink(back) {
    if (panel.hidden) return;
    panel.hidden = true;
    tell('');
    if (!back) return;
    kept = linking;
    surface.focus();
    edit.select(surface, linking);
  }
  function applyLink() {
    const href = linkAddress(address.value);
    if (!href) {
      address.setAttribute('aria-invalid', 'true');
      tell(t('rt_badLink'));
      address.focus();
      return;
    }
    closeLink(true);
    apply((sel) => edit.link(surface, sel, href, newTab.checked));
  }

  // ── Paste and drop ──
  function take(data, textOnly) {
    if (off() || !data) return;
    let html = textOnly ? '' : data.getData('text/html');
    let text = data.getData('text/plain');
    const long = (html || text).length > MOST;
    [html, text] = [html.slice(0, MOST), text.slice(0, MOST)];
    if (!html && !text) return; // files are not text
    apply((sel) => {
      if (edit.blockOf(surface, sel) === 'pre') return edit.type(surface, sel, text.replace(/\r\n?/g, '\n'));
      let nodes = html ? house(tidy(parse(html, { paste: true }).nodes)) : [];
      if (!nodes.length) nodes = plain(text);
      return edit.paste(surface, sel, nodes.map(make));
    });
    tell(long ? t('rt_cut') : '');
  }

  // ── Typing ──
  const FORMATS = { formatBold: 'strong', formatItalic: 'em', formatUnderline: 'u', formatStrikeThrough: 's', formatSubscript: 'sub', formatSuperscript: 'sup', formatIndent: 'indent', formatOutdent: 'outdent', formatRemove: 'clear', insertUnorderedList: 'ul', insertOrderedList: 'ol', insertHorizontalRule: 'hr', insertLink: 'link', historyUndo: 'undo', historyRedo: 'redo' };

  function beforeInput(event) {
    const kind = event.inputType;
    const stopIt = () => event.preventDefault();
    if (off()) return stopIt();
    if (FORMATS[kind]) {
      stopIt();
      return act(FORMATS[kind]);
    }
    if (kind.startsWith('format')) return stopIt();
    if (kind === 'insertParagraph' || kind === 'insertLineBreak') {
      stopIt();
      return apply((sel) => (kind === 'insertParagraph' ? edit.enter : edit.lineBreak)(surface, sel));
    }
    if (/FromPaste|FromDrop|deleteByDrag/.test(kind)) return stopIt();
    if (event.isComposing || kind === 'insertCompositionText') return undefined;
    const sel = current();
    const line = edit.lines(surface)[sel.from.i];
    const some = !edit.collapsed(sel);
    if (kind.startsWith('delete')) {
      // The browser's own taking away leaves styled spans behind, so all of it is done here.
      stopIt();
      if (!line) return undefined;
      if (some) return apply(() => edit.remove(surface, sel));
      const back = !/Forward$/.test(kind);
      if (back && sel.from.o === 0) return apply(() => edit.joinBefore(surface, sel));
      if (!back && sel.from.o === edit.length(edit.runs(line))) return apply(() => edit.joinAfter(surface, sel));
      const word = /Word|Line/.test(kind);
      let range = null;
      const [target] = event.getTargetRanges();
      if (target) {
        const all = edit.lines(surface);
        const from = edit.place(all, target.startContainer, target.startOffset);
        const to = edit.place(all, target.endContainer, target.endOffset, true);
        if (from.i === sel.from.i && to.i === sel.from.i && from.o < to.o) range = { from, to };
      }
      return apply(() => edit.remove(surface, range ?? edit.reach(surface, sel, back, word)), 'delete');
    }
    const data = event.data ?? event.dataTransfer?.getData('text/plain') ?? '';
    const link = !some && edit.linkAt(surface, sel);
    const atEnd = link && line && !edit.slice(edit.runs(line), sel.from.o, sel.from.o + 1)[0]?.m.includes(link);
    const typing = ['insertText', 'insertReplacementText', 'insertFromYank', 'insertTranspose'].includes(kind);
    if (!typing) return stopIt();
    // Between elements the browser may invent markup of its own; inside a text it only adds letters.
    if (some || atEnd || Object.keys(pending).length || getSelection().anchorNode?.nodeType !== 3) {
      stopIt();
      const wanted = pending;
      pending = {};
      return apply(() => edit.type(surface, sel, data, wanted), some ? '' : 'insert');
    }
    // The browser does it: a step of undo for every burst.
    const now = performance.now();
    if (now - typedAt > BURST || typedKind !== 'insert') remember(snapshot());
    typedAt = now;
    typedKind = 'insert';
    return undefined;
  }

  function typed() {
    if (!composing) {
      const sel = read();
      if (edit.normalise(surface) && sel) edit.select(surface, sel);
    }
    sync();
  }

  function keys(event) {
    if (event.isComposing) return;
    const key = event.key.toLowerCase();
    const mod = (event.ctrlKey || event.metaKey) && !event.altKey;
    const done = (run) => {
      event.preventDefault();
      run();
    };
    if (key === 'escape') {
      // Where Tab would not leave, this Escape is for getting out of the list: a dialog around the editor stays open.
      const sel = current();
      const item = !leaving && !off() && edit.inList(surface, sel);
      if (item && (item.parentElement.parentElement.localName === 'li' || edit.canIndent(surface, sel))) {
        event.preventDefault();
        event.stopPropagation();
      }
      leaving = true;
    } else if (key === 'tab') {
      const sel = current();
      const item = !leaving && !mod && !event.altKey && !off() && edit.inList(surface, sel);
      leaving = false;
      // Only where there is somewhere to go; otherwise Tab leaves as everywhere.
      if (item && (event.shiftKey ? item.parentElement.parentElement.localName === 'li' : edit.canIndent(surface, sel))) done(() => act(event.shiftKey ? 'outdent' : 'indent'));
    } else if (key !== 'shift') leaving = false;
    if (!mod) return;
    const marks = { b: 'strong', i: 'em', u: 'u' };
    if (event.shiftKey && key === 'v') plainNext = true;
    else if (event.shiftKey && (event.code === 'Digit7' || event.code === 'Digit8')) done(() => act(event.code === 'Digit7' ? 'ol' : 'ul'));
    else if (key === 'z') done(() => act(event.shiftKey ? 'redo' : 'undo'));
    else if (event.shiftKey) return;
    else if (marks[key]) done(() => act(marks[key]));
    else if (key === 'k') {
      event.stopPropagation(); // the page's own command window stays closed
      done(openLink);
    } else if (key === 'y') done(() => act('redo'));
  }

  // ── Events ──
  on(surface, 'beforeinput', beforeInput);
  on(surface, 'input', typed);
  on(surface, 'keydown', keys);
  for (const type of ['pointerdown', 'focusout']) on(surface, type, () => { leaving = false; });
  on(surface, 'compositionstart', () => {
    const sel = current();
    if (sel.from.i !== sel.to.i) apply(() => edit.remove(surface, sel));
    remember(snapshot());
    composing = true;
  });
  on(surface, 'compositionend', () => {
    composing = false;
    typed();
  });
  on(surface, 'paste', (event) => {
    event.preventDefault();
    const textOnly = plainNext;
    plainNext = false;
    take(event.clipboardData, textOnly);
  });
  on(surface, 'dragstart', (event) => event.preventDefault());
  on(surface, 'dragover', (event) => event.preventDefault());
  on(surface, 'drop', (event) => {
    event.preventDefault();
    if (off()) return;
    const at = document.caretPositionFromPoint?.(event.clientX, event.clientY);
    const range = at ? null : document.caretRangeFromPoint?.(event.clientX, event.clientY);
    const [node, offset] = at ? [at.offsetNode, at.offset] : [range?.startContainer, range?.startOffset];
    surface.focus();
    if (node && surface.contains(node)) getSelection().collapse(node, offset);
    take(event.dataTransfer, false);
  });
  on(document, 'selectionchange', () => {
    if (rich.view !== 'visual' || composing) return;
    const sel = read();
    if (!sel) return;
    if (kept && (sel.from.i !== kept.from.i || sel.from.o !== kept.from.o || !edit.collapsed(sel))) pending = {};
    kept = sel;
    draw();
  });

  on(bar, 'keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      surface.focus();
      edit.select(surface, current());
    } else if (rove(event, tools.filter((tool) => !tool.disabled), { horizontal: true })) {
      for (const tool of tools) tool.tabIndex = tool === document.activeElement ? 0 : -1;
    }
  });
  let pointed = false;
  on(select, 'pointerdown', () => { pointed = true; });
  on(select, 'keydown', () => { pointed = false; });
  on(select, 'change', () => {
    const type = select.value;
    if (pointed) surface.focus();
    if (type) apply((sel) => edit.block(surface, sel, type));
  });
  on(box, 'keydown', (event) => {
    if (event.altKey && event.key === 'F10') {
      event.preventDefault();
      tools.find((tool) => tool.tabIndex === 0 && !tool.disabled)?.focus();
    }
  });
  on(panel, 'keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation(); // a dialog around it stays open
      closeLink(true);
    } else if (event.key === 'Enter' && event.target !== panel && event.target.localName === 'input') {
      event.preventDefault(); // the form is not sent
      applyLink();
    }
  });
  // The editor's own controls are not fields of the form.
  for (const type of ['input', 'change']) on(box, type, (event) => event.stopPropagation());

  on(area, 'focus', () => {
    reload();
    if (rich.view === 'visual') surface.focus();
  });
  // Going from the textarea into its own editor is not leaving the field.
  on(area, 'focusout', (event) => box.contains(event.relatedTarget) && event.stopPropagation(), true);
  on(area, 'input', () => {
    if (rich.view !== 'source') return;
    rich.written = area.value;
    warned = null;
    validate();
  });
  on(area, 'invalid', () => {
    flagged = true;
    tell(area.validationMessage);
    mirror();
  });
  on(box, 'focusin', (event) => {
    if (box.contains(event.relatedTarget) || event.relatedTarget === area) return;
    reload();
    rich.atFocus = area.value;
  });
  on(box, 'focusout', (event) => {
    if (box.contains(event.relatedTarget) || event.relatedTarget === area || rich.view !== 'visual') return;
    if (area.value !== rich.atFocus) say('change');
    rich.atFocus = area.value;
    area.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); // so that the field is checked as a plain one is
  });
  on(area, 'wui:refresh', () => {
    reload();
    lock();
    mirror();
  });
  if (area.form) on(area.form, 'reset', () => setTimeout(() => {
    if (stop.signal.aborted) return;
    flagged = false;
    reload();
    rich.atFocus = area.value;
    validate();
    mirror();
  }));

  watchState(area, () => {
    lock();
    mirror();
  }, stop.signal);
  const watcher = new MutationObserver(() => {
    validate();
    mirror();
  });
  watcher.observe(area, { attributes: true, attributeFilter: ['class', 'minlength', 'maxlength', 'dir', 'lang'] });

  load();
  mirror();
  if (document.activeElement === area) surface.focus();

  return () => {
    stop.abort();
    watcher.disconnect();
    box.remove();
    area.classList.remove('wui-rich-area');
    if (mine) area.setCustomValidity('');
    for (const [name, value] of [['tabindex', before.tabindex], ['aria-hidden', before.hidden]]) {
      if (value === null) area.removeAttribute(name);
      else area.setAttribute(name, value);
    }
  };
}

export function start(element) {
  const area = element.matches('textarea') ? element : element.querySelector('textarea');
  if (!area) return undefined;
  return editor(area);
}
