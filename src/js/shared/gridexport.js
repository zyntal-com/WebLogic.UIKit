/**
 * The rows of a data grid as a file, for the clipboard, or on paper. A cell is always { text } or { value }: nothing that
 * came from data may start a formula in a spreadsheet.
 */
import { h } from './dom.js';

const NUMBER = /^-?\d+(\.\d+)?$/;

/**
 * A cell that starts like a formula gets an apostrophe in front, which a spreadsheet shows as plain text. A plain number
 * such as -5 stays a number.
 */
export function harmless(value) {
  const text = String(value ?? '');
  return !NUMBER.test(text) && /^(\s*[=+\-@＝＋－＠]|[\t\r])/.test(text) ? `'${text}` : text;
}

/** Comma-separated (or with another sign), every field quoted, lines ended as the format says. */
export const csv = (rows, separator = ',') => rows.map((row) => row.map((value) => `"${harmless(value).replaceAll('"', '""')}"`).join(separator)).join('\r\n') + '\r\n';

// Pasted text in quotes is taken as what stands between them, which may be a formula.
const pasted = (text) => (/^\s*"/.test(text) ? `'${text}` : harmless(text));

/** Tab-separated, as a spreadsheet takes it from the clipboard. */
export const tsv = (rows) => rows.map((row) => row.map((value) => pasted(String(value ?? '').replace(/[\t\r\n]+/g, ' '))).join('\t')).join('\n');

export function download(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = h('a', { href: url, download: name, hidden: true });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Puts a sheet with only these rows on the page, prints, and takes it away again. */
export function print(title, head, rows) {
  document.querySelector('body > .wui-data-print')?.remove();
  const sheet = h('div', { class: 'wui wui-data-print' }, h('table', { class: 'wui-table' },
    title && h('caption', {}, title),
    h('thead', {}, h('tr', {}, head.map((label) => h('th', { scope: 'col' }, label)))),
    h('tbody', {}, rows.map((row) => h('tr', {}, row.map((value) => h('td', {}, value)))))));
  document.body.append(sheet);
  addEventListener('afterprint', () => sheet.remove(), { once: true });
  window.print();
  return sheet;
}
