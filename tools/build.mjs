// Builds src/ into kit/themes/weblogic-ui/assets/wui/{version}/. Only people who change the kit need it: npm install, npm run build.
import { build } from 'esbuild';
import { compile } from 'sass';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { embedIcons, iconNames } from './icons.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const assets = join(root, 'kit/themes/weblogic-ui/assets/wui');
const out = join(assets, version);

const NOTICE = `/*! WebLogic.UIKit ${version} | MIT | Copyright (c) 2026 Zyntal.com */\n`;
const listed = [...readFileSync(join(root, 'src/scss/_settings.scss'), 'utf8').match(/\$icons: \((.*)\)/)[1].matchAll(/"([a-z]+)"/g)].map((m) => m[1]);
if (String(listed) !== String(iconNames())) throw new Error('src/scss/_settings.scss and src/icons do not list the same icons.');

rmSync(assets, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const [file, style] of [['wui.css', 'expanded'], ['wui.min.css', 'compressed']]) {
  let { css } = compile(join(root, 'src/scss/wui.scss'), { style });
  // The file sites load carries its icons: no icon appears a moment too late. (WebLogic's policy allows data: images.)
  css = embedIcons(css);
  if (/!important/.test(css.replace(/display:\s*none\s*!important/g, ''))) throw new Error('!important is only for [hidden]: in a layer it would beat the site.');
  writeFileSync(join(out, file), NOTICE + css.replace(/^@charset [^;]*;\s*/, '') + '\n');
}
// One script and one stylesheet, each readable and small. The icons are inside the stylesheet.
for (const [file, minify] of [['wui.js', false], ['wui.min.js', true]]) {
  await build({ entryPoints: [join(root, 'src/js/wui.js')], outfile: join(out, file), bundle: true, minify, format: 'iife', target: 'es2022', charset: 'utf8', legalComments: 'none', banner: { js: NOTICE.trim() } });
}
writeFileSync(join(root, 'kit/ui-kits/weblogic-ui.uikit.json'), readFileSync(join(root, 'src/weblogic-ui.uikit.json'), 'utf8').replaceAll('{version}', version));

const size = (file) => `${(gzipSync(readFileSync(join(out, file))).length / 1024).toFixed(1)} KB`;
console.log(`wui ${version}: wui.min.css ${size('wui.min.css')}, wui.min.js ${size('wui.min.js')} (gzip)`);
await import('./icon-page.mjs');
