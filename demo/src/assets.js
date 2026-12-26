// The demo's pictures, sounds and files travel inside the page. The templates say "asset:name"; here, before the kit
// starts, that becomes the data itself. Sounds, subtitles, PDF files and camera pictures are made here.
const assets = JSON.parse(document.querySelector('#assets').textContent);
const text = (type, content) => `data:${type},${encodeURIComponent(content)}`;

function base64(bytes) {
  let all = '';
  for (let i = 0; i < bytes.length; i += 0x8000) all += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(all);
}

/** A small tune as a WAV file: soft sine notes, mono, 16 bits. */
export function tune(notes, beat, rate = 11025) {
  const per = Math.floor(rate * beat);
  const samples = per * notes.length + Math.floor(rate / 2);
  const view = new DataView(new ArrayBuffer(44 + samples * 2));
  const word = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF'); view.setUint32(4, 36 + samples * 2, true); word(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); word(36, 'data'); view.setUint32(40, samples * 2, true);
  for (let i = 0; i < samples; i++) {
    let value = 0;
    for (let n = Math.max(0, Math.floor(i / per) - 3); n <= Math.min(notes.length - 1, Math.floor(i / per)); n++) {
      const t = (i - n * per) / rate;
      const hz = 330 * 2 ** (notes[n] / 12);
      value += Math.min(1, t * 80) * Math.exp(-t * 4.2) * (n % 4 === 0 ? 1 : 0.7) * Math.sin(2 * Math.PI * hz * t);
    }
    view.setInt16(44 + i * 2, Math.max(-32768, Math.min(32767, value * 9000)), true);
  }
  return 'data:audio/wav;base64,' + base64(new Uint8Array(view.buffer));
}

/** One page with one line. */
export function pdf(line) {
  const content = `BT /F1 20 Tf 60 760 Td (${line}) Tj ET`;
  const objects = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>',
    `<</Length ${content.length}>>stream\n${content}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  let out = '%PDF-1.4\n';
  const at = objects.map((object, i) => { const from = out.length; out += `${i + 1} 0 obj${object}endobj\n`; return from; });
  const table = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${table}\n%%EOF`;
  return 'data:application/pdf;base64,' + btoa(out);
}

const cues = (lines) => 'WEBVTT\n\n' + lines.map(([from, to, words]) => `00:${from}.000 --> 00:${to}.000\n${words}\n`).join('\n');
const film = (a, b, c) => cues([['01', '05', a], ['07', '11', b], ['13', '17', c]]);
const scenes = {
  door: "<path fill='#d9c7a8' d='M0 0h320v240H0z'/><path fill='#2f4b57' d='M100 40h120v170H100z'/><path fill='#9fd0e3' d='M114 54h92v80h-92z'/><circle cx='204' cy='148' r='6' fill='#f1cf6b'/><path fill='#8d6e57' d='M0 210h320v30H0z'/><ellipse cx='70' cy='196' rx='16' ry='22' fill='#c4553f'/><circle cx='70' cy='166' r='11' fill='#5a3b35'/>",
  stock: "<path fill='#3b4650' d='M0 0h320v240H0z'/><path fill='#6a5240' d='M20 70h280v8H20zM20 140h280v8H20zM20 210h280v8H20z'/><path fill='#c9a36a' d='M36 30h54v40H36zM100 40h70v30h-70zM190 24h46v46h-46zM40 100h80v40H40zM140 108h50v32h-50zM220 96h60v44h-60zM60 176h60v34H60zM180 168h90v42h-90z'/>",
  quay: "<path fill='#8fc7e6' d='M0 0h320v150H0z'/><path fill='#2f6f86' d='M0 150h320v90H0z'/><path fill='#7a5a44' d='M0 140h320v14H0z'/><path fill='#b8453a' d='M60 180h80l-14 20H74z'/><path fill='#fbf6ea' d='M102 112v64h34z'/>"
};

const made = {
  cam: (name) => (scenes[name] ? text('image/svg+xml', `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 240' width='320' height='240'>${scenes[name]}</svg>`) : ''),
  tune: (n) => tune(...[[[0, 4, 7, 12, 7, 4, 2, 5, 9, 14, 9, 5, 4, 7, 11, 16], 0.34], [[-3, 0, 4, 9, 4, 0, -5, -1, 2, 7, 2, -1], 0.42], [[7, 7, 12, 7, 16, 14, 12, 9, 9, 14, 9, 17, 16, 14], 0.22]][n - 1]),
  vtt: (name) => text('text/vtt;charset=utf-8', {
    en: film("A harbour, drawn by the kit's own tools.", 'The boat sets out past the lighthouse.', 'Evening: the lamp is lit.'),
    da: film('En havn, tegnet af sættets eget værktøj.', 'Båden sejler ud forbi fyret.', 'Aften: lampen er tændt.'),
    chapters: cues([['00', '06', 'The harbour'], ['06', '12', 'Setting out'], ['12', '18', 'Evening']])
  }[name]),
  pdf: (name) => pdf(name === 'terms' ? 'Harbour - terms of sale' : 'Harbour - price list 2027'),
  asset: (name) => assets[name]
};

/** The data behind "asset:name" and the like; other text stays as it is. */
export function resolve(value) {
  const found = /^(asset|cam|tune|vtt|pdf):(.*)$/.exec(value);
  return found ? made[found[1]](found[2]) ?? '' : value;
}

// src and href wait as data-lazy-src and data-lazy-href (tools/demo.mjs); data-src and data-pictures are read by the kit.
for (const element of document.querySelectorAll('#main [data-lazy-src], #main [data-lazy-href], #main [data-src], #main [data-pictures]')) {
  for (const from of ['data-lazy-src', 'data-lazy-href', 'data-src', 'data-pictures']) {
    const value = element.getAttribute(from);
    if (value === null || !/^(asset|cam|tune|vtt|pdf):/.test(value)) continue;
    const to = from.replace('data-lazy-', '');
    const data = value.split(' ').map(resolve).join(' ');
    element.removeAttribute(from);
    if (data) element.setAttribute(to, data);
  }
}
