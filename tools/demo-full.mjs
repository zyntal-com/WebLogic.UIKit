// The full-screen pages for the one-file demo: the gallery's own templates, with the model filled in as a preview would.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const MODEL = { status_code: 418, reason: 'I’m a teapot', wait: 45, done: 70, back_at: '07:00' };
const OWN = { suspended: { reason: 'The same spam was sent to many members.', until: 'next Friday' } };

/** The template commands these pages use: {if:model:x}…{else}…{/if} (never nested) and {model:x}. */
function render(text, model) {
  return text
    .replace(/\{if:model:(\w+)\}((?:(?!\{if:)[\s\S])*?)\{\/if\}/g, (_, name, inside) => {
      const [yes, no = ''] = inside.split('{else}');
      return model[name.toLowerCase()] ? yes : no;
    })
    .replace(/\{model:(\w+)(?:\|[^}]*)?\}/g, (_, name) => model[name.toLowerCase()] ?? '');
}

/** { '/screens': [view, markup], '/screen/sign-in': [...], … } */
export function fullPages(theme) {
  const read = (path) => readFileSync(join(theme, path), 'utf8').replace(/\r\n/g, '\n').replace(/^\{layout:[^}]*\}\n/, '');
  const pages = { '/screens': ['screens', read('templates/screens.html')] };
  const add = (name, path, model) => { pages['/screen/' + name] = ['screen-' + name, render(read(path), model)]; };
  for (const file of readdirSync(join(theme, 'templates'))) {
    const name = /^screen-(.+)\.html$/.exec(file)?.[1];
    if (name) add(name, 'templates/' + file, name === 'locked' ? { wait: 900 } : {});
  }
  for (const file of readdirSync(join(theme, 'errors'))) {
    const name = file.replace(/\.html$/, '');
    const shown = /^\d+$/.test(name) ? 'error-' + name : name === 'error' ? 'error-other' : name;
    add(shown, 'errors/' + file, { ...MODEL, ...OWN[name] });
  }
  return pages;
}
