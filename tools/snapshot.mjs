// node tools/snapshot.mjs <address> <file> : keeps a page's content as a template for the demo, without what only a server can answer.
import { writeFileSync } from 'node:fs';

const [address, file] = process.argv.slice(2);
const html = await fetch(address).then((answer) => answer.text());
const main = /<main[^>]*>([\s\S]*)<\/main>/.exec(html)[1];
writeFileSync(file, main.replace(/ data-wl-(?:save|action)="[^"]*"/g, '').replace(/ data-save="[^"]*"/, ' data-remember="demo"').replace(/\n\s*\n+/g, '\n').trim() + '\n');
