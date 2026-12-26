/**
 * A tree of folders that asks for a folder's folders when it is opened. Used by the explorer beside its files and in its
 * "Move to" window:
 *
 *   const tree = folderTree({ label: 'Folders', rootName: 'Files', read: (path) => promise, open: (path) => {} });
 *   box.append(tree.element);
 *   tree.fill('/', [{ name: 'Pictures' }]);   tree.show('/Pictures');
 *
 * read(path) resolves to the folders of that path. Arrows, Home, End and letters move; right opens, left closes, Enter chooses.
 */
import { h } from './dom.js';

/** A path as "/a/b"; "." and ".." never get through. The server checks again. */
export const tidy = (path) => '/' + String(path ?? '').split('/').filter((part) => part && part !== '.' && part !== '..').join('/');
export const join = (path, name) => (path === '/' ? `/${name}` : `${path}/${name}`);
export const parentOf = (path) => tidy(path.split('/').slice(0, -1).join('/'));
export const lastOf = (path) => path.split('/').filter(Boolean).at(-1) ?? '';
/** A name that can be part of a path. */
export const goodName = (name) => typeof name === 'string' && name.trim() !== '' && name.length <= 200 && name !== '.' && name !== '..' && !/[\\/\u0000-\u001f\u007f]/.test(name);

export function folderTree({ label, rootName, read, open, signal }) {
  const element = h('ul', { class: 'wui-dirs', role: 'tree', 'aria-label': label });
  const nodes = new Map(); // path -> node
  let current = '/';
  let typed = '';
  let typedAt = 0;

  function make(path, name) {
    const node = { path, loaded: false, loading: null };
    node.toggle = h('span', { class: 'wui-dirs-toggle wui-icon-chevron', 'aria-hidden': 'true' });
    node.row = h('span', { class: 'wui-dirs-row', 'data-drop': path }, node.toggle, h('span', { class: 'wui-dirs-name wui-icon-folder' }, h('bdi', {}, name)));
    node.group = h('ul', { role: 'group', hidden: true });
    node.li = h('li', { role: 'treeitem', 'aria-label': name, 'aria-expanded': 'false', 'aria-selected': 'false', tabindex: '-1', 'data-path': path }, node.row, node.group);
    nodes.set(path, node);
    return node;
  }

  const root = make('/', rootName);
  element.append(root.li);
  root.li.tabIndex = 0;

  function forget(path) {
    for (const [key, node] of nodes) {
      if (key === path || key.startsWith(`${path}/`)) {
        node.li.remove();
        nodes.delete(key);
      }
    }
  }

  /** The folders of a path are known: keep what is there, add what is new, drop what is gone. */
  function fill(path, folders) {
    const node = nodes.get(path);
    if (!node) return;
    node.loaded = true;
    const names = folders.map((one) => one.name);
    for (const child of [...node.group.children]) if (!names.includes(lastOf(child.dataset.path))) {
      const held = child.contains(document.activeElement);
      forget(child.dataset.path);
      if (held) node.li.focus();
    }
    let before = node.group.firstElementChild;
    for (const folder of folders) {
      const childPath = join(path, folder.name);
      const child = nodes.get(childPath) ?? make(childPath, folder.name);
      if (folder.folders === 0 || folder.folders === false) leaf(child);
      else if (!child.li.hasAttribute('aria-expanded') && (!child.loaded || folder.folders)) {
        child.loaded = false; // it was empty before
        child.li.setAttribute('aria-expanded', 'false');
      }
      if (child.li === before) before = before.nextElementSibling;
      else node.group.insertBefore(child.li, before);
    }
    if (folders.length === 0) leaf(node);
    else if (!node.li.hasAttribute('aria-expanded')) {
      node.li.setAttribute('aria-expanded', 'false');
      node.group.hidden = true;
    }
  }
  function leaf(node) {
    node.li.removeAttribute('aria-expanded');
    node.group.hidden = true;
    node.loaded = true;
  }

  function load(path) {
    const node = nodes.get(path);
    if (!node || node.loaded) return Promise.resolve();
    node.li.setAttribute('aria-busy', 'true');
    node.loading ??= read(path).then((folders) => fill(path, folders), () => {}).finally(() => {
      node.li.removeAttribute('aria-busy');
      node.loading = null;
    });
    return node.loading;
  }

  async function expand(path, on = true) {
    const node = nodes.get(path);
    if (!node?.li.hasAttribute('aria-expanded')) return;
    if (on) await load(path);
    if (!node.li.hasAttribute('aria-expanded')) return;
    node.li.setAttribute('aria-expanded', String(on));
    node.group.hidden = !on;
  }

  /** Opens the way to a folder and marks it. */
  async function show(path) {
    current = path;
    const parts = path.split('/').filter(Boolean);
    let at = '/';
    await expand(at);
    for (const part of parts) {
      await expand(at);
      at = join(at, part);
    }
    if (current !== path || !nodes.has(path)) return;
    for (const [key, node] of nodes) {
      const is = key === path;
      node.li.setAttribute('aria-selected', String(is));
      node.li.tabIndex = is ? 0 : -1;
    }
    const { row } = nodes.get(path);
    const box = element.parentElement;
    if (box && row.offsetParent && box.scrollHeight > box.clientHeight) {
      const [outer, inner] = [box.getBoundingClientRect(), row.getBoundingClientRect()];
      if (inner.top < outer.top || inner.bottom > outer.bottom) box.scrollTop += inner.top - outer.top - outer.height / 3;
    }
  }

  const visible = () => [...element.querySelectorAll('[role="treeitem"]')].filter((li) => !li.parentElement.closest('[hidden]'));
  const focus = (li) => {
    if (!li) return;
    for (const node of nodes.values()) node.li.tabIndex = node.li === li ? 0 : -1;
    li.focus();
  };

  element.addEventListener('click', (event) => {
    const row = event.target.closest('.wui-dirs-row');
    if (!row) return;
    const li = row.parentElement;
    const { path } = li.dataset;
    if (event.target.closest('.wui-dirs-toggle')) {
      expand(path, li.getAttribute('aria-expanded') !== 'true');
      return;
    }
    focus(li);
    expand(path);
    open(path);
  }, { signal });
  element.addEventListener('keydown', (event) => {
    const li = event.target.closest('[role="treeitem"]');
    if (!li || event.ctrlKey || event.metaKey || event.altKey) return;
    const list = visible();
    const at = list.indexOf(li);
    const rtl = getComputedStyle(element).direction === 'rtl';
    const [into, out] = rtl ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
    const open_ = li.getAttribute('aria-expanded');
    if (event.key === 'ArrowDown') focus(list[at + 1]);
    else if (event.key === 'ArrowUp') focus(list[at - 1]);
    else if (event.key === 'Home') focus(list[0]);
    else if (event.key === 'End') focus(list.at(-1));
    else if (event.key === into) {
      if (open_ === 'false') expand(li.dataset.path);
      else if (open_ === 'true') focus(list[at + 1]);
    } else if (event.key === out) {
      if (open_ === 'true') expand(li.dataset.path, false);
      else focus(li.parentElement.closest('[role="treeitem"]'));
    } else if (event.key === 'Enter' || event.key === ' ') {
      expand(li.dataset.path);
      open(li.dataset.path);
    } else if (event.key.length === 1) {
      typed = (Date.now() - typedAt < 700 ? typed : '') + event.key.toLowerCase();
      typedAt = Date.now();
      const from = typed.length === 1 ? at + 1 : at;
      focus([...list.slice(from), ...list.slice(0, from)].find((one) => one.getAttribute('aria-label').toLowerCase().startsWith(typed)));
    } else return;
    event.preventDefault();
    event.stopPropagation();
  }, { signal });

  /** What is known may be old: ask again when it is next opened, and now for what is open. */
  function stale() {
    for (const node of [...nodes.values()]) {
      if (!nodes.has(node.path) || !node.loaded || !node.li.hasAttribute('aria-expanded')) continue;
      if (node.li.getAttribute('aria-expanded') === 'true') read(node.path).then((folders) => fill(node.path, folders), () => {});
      else node.loaded = false;
    }
  }

  return { element, fill, show, expand, stale, forget, focus: () => focus(element.querySelector('[tabindex="0"]')) };
}
