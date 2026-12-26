// Makes the gallery's own little film: node tools/media-film.mjs (needs a built gallery and Chrome).
// The pictures are drawn and the sound is computed here; the browser only encodes them, and the WebM file is put together
// below with its length and an index, so that a player can jump anywhere in it.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch } from '../checks/browser.mjs';
import { startSite } from '../checks/site.mjs';

async function film() {
  const [W, H, FPS, SECONDS, RATE] = [640, 360, 12, 18, 48000];
  const canvas = new OffscreenCanvas(W, H);
  const g = canvas.getContext('2d');
  const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(' ')})`;
  function draw(time) {
    const dusk = Math.min(1, Math.max(0, (time - 9) / 6));
    const sky = g.createLinearGradient(0, 0, 0, 230);
    sky.addColorStop(0, mix([70, 140, 205], [24, 28, 70], dusk));
    sky.addColorStop(1, mix([190, 225, 240], [240, 140, 90], dusk));
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.fillStyle = mix([255, 224, 130], [255, 150, 80], dusk);
    g.beginPath(); g.arc(470, 70 + dusk * 150, 30, 0, 7); g.fill();
    g.fillStyle = mix([255, 255, 255], [120, 90, 140], dusk);
    for (const [x, y, s] of [[80, 60, 1], [250, 40, 0.7], [560, 110, 0.8]]) {
      const at = (x + time * 9 * s) % (W + 120) - 60;
      for (const [dx, dy, r] of [[0, 0, 18], [20, -8, 22], [44, 0, 17]]) { g.beginPath(); g.arc(at + dx * s, y + dy * s, r * s, 0, 7); g.fill(); }
    }
    g.fillStyle = mix([80, 130, 95], [30, 40, 55], dusk);
    g.beginPath(); g.moveTo(0, 230); g.quadraticCurveTo(130, 130, 300, 230); g.fill();
    g.fillStyle = mix([30, 105, 150], [30, 35, 80], dusk); g.fillRect(0, 228, W, H - 228);
    g.strokeStyle = mix([150, 210, 230], [240, 160, 120], dusk); g.lineWidth = 2;
    for (let row = 0; row < 7; row++) for (let x = -40; x < W; x += 70) {
      const at = x + ((time * (10 + row * 4) + row * 31) % 70);
      g.beginPath(); g.moveTo(at, 242 + row * 17); g.quadraticCurveTo(at + 10, 237 + row * 17, at + 20, 242 + row * 17); g.stroke();
    }
    // The lighthouse.
    g.fillStyle = '#5b5f66'; g.fillRect(540, 225, 70, 18);
    g.fillStyle = '#f4f1ea'; g.beginPath(); g.moveTo(558, 228); g.lineTo(566, 130); g.lineTo(586, 130); g.lineTo(594, 228); g.fill();
    g.fillStyle = '#b8452f'; g.fillRect(562, 160, 29, 18); g.fillRect(559, 198, 35, 18); g.fillRect(563, 112, 26, 8);
    g.fillStyle = dusk > 0.5 ? '#ffe27a' : '#8fa7b8'; g.fillRect(567, 120, 18, 12);
    if (dusk > 0.5) {
      g.fillStyle = 'rgb(255 226 122 / 0.28)';
      const sweep = Math.sin(time * 1.7) * 40;
      g.beginPath(); g.moveTo(567, 126); g.lineTo(0, 60 + sweep); g.lineTo(0, 140 + sweep); g.fill();
    }
    // The boat.
    const x = 40 + Math.min(1, Math.max(0, (time - 3) / 14)) * 380;
    const y = 268 + Math.sin(time * 2.4) * 3;
    g.save(); g.translate(x, y); g.rotate(Math.sin(time * 2.4 + 1) * 0.03);
    g.fillStyle = '#8c2f22'; g.beginPath(); g.moveTo(0, 0); g.lineTo(130, 0); g.lineTo(108, 28); g.lineTo(20, 28); g.fill();
    g.fillStyle = '#f7f3e8'; g.beginPath(); g.moveTo(62, -8); g.lineTo(62, -108); g.lineTo(122, -8); g.fill();
    g.fillStyle = '#e8b04b'; g.beginPath(); g.moveTo(55, -8); g.lineTo(55, -86); g.lineTo(14, -8); g.fill();
    g.fillStyle = '#3b2f2a'; g.fillRect(57, -112, 4, 112);
    g.restore();
  }

  const video = [];
  const audio = [];
  let head = null;
  const fail = (error) => { throw error; };
  const pictures = new VideoEncoder({ output: (chunk) => video.push(chunk), error: fail });
  pictures.configure({ codec: 'vp09.00.10.08', width: W, height: H, framerate: FPS, bitrate: 260000 });
  for (let i = 0; i < FPS * SECONDS; i++) {
    draw(i / FPS);
    const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
    pictures.encode(frame, { keyFrame: i % (FPS * 2) === 0 });
    frame.close();
  }
  await pictures.flush();
  const sounds = new AudioEncoder({ output: (chunk, meta) => { audio.push(chunk); head ||= new Uint8Array(meta.decoderConfig.description.slice(0)); }, error: fail });
  sounds.configure({ codec: 'opus', sampleRate: RATE, numberOfChannels: 1, bitrate: 48000 });
  const samples = new Float32Array(RATE * SECONDS);
  const notes = [0, 4, 7, 12, 9, 7, 4, 2, 5, 9, 14, 12, 7, 11, 14, 19, 16, 12];
  for (let i = 0; i < samples.length; i++) {
    const t = i / RATE;
    const n = Math.floor(t);
    let value = 0;
    for (const [back, step] of [[0, 1], [1, 0.4]]) {
      if (n < back) continue;
      const since = t - n + back;
      value += step * Math.exp(-since * 3) * Math.min(1, since * 60) * Math.sin(2 * Math.PI * 262 * 2 ** (notes[(n - back) % notes.length] / 12) * since);
    }
    // The sea underneath, a slow swell.
    value += 0.5 * Math.sin(2 * Math.PI * 65 * t) * (0.5 + 0.5 * Math.sin(2 * Math.PI * t / 4.5));
    samples[i] = value * 0.22;
  }
  const data = new AudioData({ format: 'f32', sampleRate: RATE, numberOfFrames: samples.length, numberOfChannels: 1, timestamp: 0, data: samples });
  sounds.encode(data);
  data.close();
  await sounds.flush();

  // ── WebM ──
  const join = (...parts) => {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const part of parts) { out.set(part, at); at += part.length; }
    return out;
  };
  const bytes = (number, width) => Uint8Array.from({ length: width }, (_, i) => Math.floor(number / 256 ** (width - 1 - i)) % 256);
  const wide = (number) => { let w = 1; while (number >= 256 ** w) w++; return w; };
  const box = (id, ...content) => { const all = join(...content); return join(bytes(id, wide(id)), bytes(0x01, 1), bytes(all.length, 7), all); };
  const int = (id, number, width = Math.max(1, wide(number))) => box(id, bytes(number, width));
  const float = (id, number) => { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, number); return box(id, b); };
  const text = (id, value) => box(id, new TextEncoder().encode(value));

  const header = box(0x1a45dfa3, int(0x4286, 1), int(0x42f7, 1), int(0x42f2, 4), int(0x42f3, 8), text(0x4282, 'webm'), int(0x4287, 4), int(0x4285, 2));
  const info = box(0x1549a966, int(0x2ad7b1, 1000000), float(0x4489, SECONDS * 1000), text(0x4d80, 'media-film'), text(0x5741, 'media-film'));
  const tracks = box(0x1654ae6b,
    box(0xae, int(0xd7, 1), int(0x73c5, 1), int(0x83, 1), text(0x86, 'V_VP9'), box(0xe0, int(0xb0, W), int(0xba, H))),
    box(0xae, int(0xd7, 2), int(0x73c5, 2), int(0x83, 2), text(0x86, 'A_OPUS'), box(0x63a2, head), int(0x56bb, 80000000), box(0xe1, float(0xb5, RATE), int(0x9f, 1))));
  const all = [...video.map((chunk) => ({ chunk, track: 1 })), ...audio.map((chunk) => ({ chunk, track: 2 }))].sort((a, b) => a.chunk.timestamp - b.chunk.timestamp || a.track - b.track);
  const clusters = [];
  for (let start = 0; start < SECONDS * 1000; start += 2000) {
    const inside = all.filter(({ chunk }) => chunk.timestamp / 1000 >= start && (chunk.timestamp / 1000 < start + 2000 || start + 2000 >= SECONDS * 1000));
    clusters.push({ start, data: box(0x1f43b675, int(0xe7, start, 4), ...inside.map(({ chunk, track }) => {
      const body = new Uint8Array(chunk.byteLength);
      chunk.copyTo(body);
      const at = Math.round(chunk.timestamp / 1000) - start;
      return box(0xa3, join(Uint8Array.of(0x80 | track, (at >> 8) & 255, at & 255, chunk.type === 'key' ? 0x80 : 0), body));
    })) });
  }
  // The index stands before the pictures; its positions are all as wide, so its length is known before they are.
  const cues = (first) => {
    let at = first;
    return box(0x1c53bb6b, ...clusters.map(({ start, data }) => {
      const point = box(0xbb, int(0xb3, start, 4), box(0xb7, int(0xf7, 1), int(0xf1, at, 6)));
      at += data.length;
      return point;
    }));
  };
  const before = info.length + tracks.length + cues(0).length;
  const file = join(header, box(0x18538067, info, tracks, cues(before), ...clusters.map((c) => c.data)));
  let binary = '';
  for (let i = 0; i < file.length; i += 8192) binary += String.fromCharCode(...file.subarray(i, i + 8192));
  return btoa(binary);
}

const [site, browser] = await Promise.all([startSite(), launch()]);
try {
  const page = await browser.page();
  await page.open(`${site.url}/`);
  const base64 = await page.js(`(${film})()`);
  const to = fileURLToPath(new URL('../gallery/themes/gallery/assets/media-film.webm', import.meta.url));
  writeFileSync(to, Buffer.from(base64, 'base64'));
  console.log(`${to}: ${(base64.length * 0.75 / 1024).toFixed(0)} KB`);
} finally {
  await browser.close();
  await site.stop();
}
