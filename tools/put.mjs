// npm run put -- <site folder> : copies the built kit into a WebLogic site. Only the kit's own files are replaced.
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const kit = fileURLToPath(new URL('../kit', import.meta.url));
const site = process.argv[2] && resolve(process.argv[2]);
if (!site || !existsSync(site)) throw new Error('Say which site: npm run put -- ../MySite');
const theme = join(site, 'themes/weblogic-ui');
rmSync(theme, { recursive: true, force: true }); // the kit's folder; a site's own changes belong in its own theme
mkdirSync(join(site, 'ui-kits'), { recursive: true });
cpSync(join(kit, 'themes/weblogic-ui'), theme, { recursive: true });
cpSync(join(kit, 'ui-kits/weblogic-ui.uikit.json'), join(site, 'ui-kits/weblogic-ui.uikit.json'));
console.log(`The kit is in ${site}: themes/weblogic-ui and ui-kits/weblogic-ui.uikit.json`);
