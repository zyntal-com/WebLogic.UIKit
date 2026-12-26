// node checks/shots.mjs <folder> [path without its first slash] [theme,theme] : pictures of a page in light and dark.
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
import { startSite } from './site.mjs';

const [folder, path = '', themes = 'plainsong,ledger,linocut'] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });
const [site, browser] = await Promise.all([startSite(), launch()]);
try {
  await Promise.all(themes.split(',').flatMap((theme) => ['light', 'dark'].map(async (scheme) => {
    const page = await browser.page({ width: 1360, height: 1000 });
    await page.open(`${site.url}/${path}?theme=${theme}&scheme=${scheme}`);
    await page.shot(`${folder}/${theme}-${scheme}.png`, { full: true });
    if (page.complaints.length) console.log(theme, scheme, page.complaints);
  })));
} finally {
  await browser.close();
  await site.stop();
}
