/** Starts the gallery (or another WebLogic site) on a free port with its own data folder. */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sleep } from './browser.mjs';

const gallery = fileURLToPath(new URL('../gallery', import.meta.url));

export async function startSite({ folder = gallery, dll = 'bin/Debug/net11.0/Gallery.dll', env = {} } = {}) {
  const port = await new Promise((resolve) => { const s = createServer().listen(0, () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
  const data = mkdtempSync(join(tmpdir(), 'wui-site-'));
  const url = `http://localhost:${port}`;
  let output = '';
  const site = spawn('dotnet', [dll], { cwd: folder, env: { ...process.env, ASPNETCORE_URLS: url, ASPNETCORE_ENVIRONMENT: 'Development', GALLERY_DATA: data, DEMO_DATA_DIR: data, DEMO_PUBLIC_URL: url, ...env } });
  site.stdout.on('data', (d) => { output += d; });
  site.stderr.on('data', (d) => { output += d; });
  for (let i = 0; i < 200; i++) {
    if (site.exitCode !== null) throw new Error('The gallery stopped:\n' + output.slice(-3000));
    const status = await fetch(url).then((r) => r.status, () => 0);
    if (status >= 400) {
      site.kill();
      throw new Error(`The gallery answered ${status}: ${/(?:Exception|critical)[^\n]*/.exec(output)?.[0] || output.slice(-1500)}`);
    }
    if (status) return { url, data, stop: async () => { site.kill(); await sleep(300); try { rmSync(data, { recursive: true, force: true }); } catch { /* temp folder */ } } };
    await sleep(100);
  }
  site.kill();
  throw new Error('The gallery did not answer:\n' + output.slice(-3000));
}
