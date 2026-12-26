// The demo has no server: what the picture, album, file and media pages ask for is answered here, and kept only until the
// page is loaded again. The gallery's C# files are the real thing, with the checks a site needs.
import { pdf, resolve, tune } from './assets.js';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
const nothing = () => new Response(null, { status: 204 });
const refuse = (detail, status = 400) => json({ detail }, status);
const pathOf = (url) => url.pathname.replace(/^\/[A-Za-z]:(?=\/)/, '');
const asset = (name) => resolve('asset:' + name);
const ago = (minutes) => new Date(Date.now() - minutes * 6e4).toISOString();

// ── Galleries and picture widgets ──
const picture = (name, alt, width, height) => ({ id: name, src: asset(`view-${name}.svg`), thumb: asset(`view-${name}.svg`), alt, caption: alt, width, height });
const more = (page) => (page === '2'
  ? { items: [picture('bowls', 'Three glazed bowls', 1000, 1000), picture('chair', 'Rope chair in the window', 800, 1000), picture('table', 'Oak table with olive branches', 1400, 875)], more: '' }
  : { items: [picture('plant', 'Large plant in a clay pot', 900, 1200), picture('rope', 'Coils of rope', 1200, 900), picture('candles', 'Hand-dipped candles', 800, 1000)], more: '/viewing/more?page=2' });
const newsletter = () => [
  { src: asset('pic-lamps.svg'), alt: 'Four lamps over a shelf', caption: 'Lamps from old signals', date: '2026-05-03' },
  { src: asset('pic-noon.svg'), alt: 'The harbour at noon', caption: 'The new quay opens', date: '2026-05-20' }
];

// ── Albums and comments ──
const PEOPLE = { anna: 'Anna Berg', bo: 'Bo Kjær', ida: 'Ida Lund', jens: 'Jens Ørum', sofie: 'Sofie Dahl' };
const ME = 'anna';
const PHOTOS = [
  ['p1', 'harbour', 'The quay in the morning', 'anna', 'Coloured houses along a quay with two sailing boats'],
  ['p2', 'regatta', 'Regatta Saturday', 'bo', 'Three sailing boats on blue water in front of green hills'],
  ['p3', 'lighthouse', 'The lighthouse at dusk', 'ida', 'A lighthouse shining over the sea in the evening'],
  ['p4', 'market', 'The stall on the square', 'anna', 'A market stall with a striped awning and crates of fruit'],
  ['p5', 'sunset', 'End of the pier', 'jens', 'Somebody fishing from a pier at sunset'],
  ['p6', 'dunes', 'Kite weather', 'sofie', 'A child flying a kite over sand dunes']
];
const threads = {};
let next = 100;
const comment = (thread, by, words, minutes, extra = {}) => {
  const one = { id: String(++next), by, text: words, at: ago(minutes), read: true, reactions: {}, ...extra };
  (threads[thread] ??= []).push(one);
  return one;
};
const first = comment('p1', 'bo', 'The blue boat is back! Is that the one from last summer?', 2880, { point: { x: 0.79, y: 0.87 }, reactions: { like: ['ida', 'jens'] } });
comment('p1', ME, 'Yes, @Jens Ørum painted it over the winter.', 2820, { replyTo: first.id });
comment('p1', 'ida', 'Who lives in the yellow house? The windows are lovely.', 180, { read: false, point: { x: 0.31, y: 0.45 }, reactions: { love: ['sofie'] } });
comment('p1', 'jens', '@Anna Berg can we use this one for the poster?', 20, { read: false });
comment('p2', 'sofie', 'We came second. Second!', 1440, { read: false, reactions: { party: ['bo', ME] } });
comment('p3', ME, 'Stood here in the cold for an hour. Worth it.', 540);
comment('p5', 'bo', 'Did you catch anything?', 5760);
const dog = comment('news', 'ida', 'Good news! Can we bring the dog?', 300, { reactions: { smile: ['bo'] } });
comment('news', 'bo', '@Ida Lund the dog is the guest of honour.', 240, { read: false, replyTo: dog.id });
comment('news', ME, 'I will bring the long table.', 60);

const seen = (c, forMe = true) => ({
  id: c.id, by: { id: c.by, name: PEOPLE[c.by] }, text: c.text, at: c.at, edited: !!c.edited, deleted: !!c.deleted, replyTo: c.replyTo ?? null,
  point: c.point ?? null, mine: forMe ? c.by === ME : null, unread: forMe ? !c.read && c.by !== ME : null,
  mentions: Object.values(PEOPLE).filter((name) => c.text.includes('@' + name)),
  reactions: Object.entries(c.reactions).filter(([, who]) => who.length).map(([key, who]) => ({ key, count: who.length, mine: forMe ? who.includes(ME) : null }))
});
const album = () => ({
  title: 'Harbour days', me: { id: ME, name: PEOPLE[ME] },
  pictures: PHOTOS.map(([id, file, title, by, alt]) => ({
    id, src: asset(`album-${file}.svg`), title, alt, by: 'Picture by ' + PEOPLE[by], thread: '/talk/' + id,
    comments: (threads[id] ?? []).filter((c) => !c.deleted).length, unread: (threads[id] ?? []).filter((c) => !c.deleted && !c.read && c.by !== ME).length
  }))
});

function talk(method, parts, body) {
  const [name, id, action] = parts;
  const list = (threads[name] ??= []);
  if (method === 'GET') return json({ me: { id: ME, name: PEOPLE[ME] }, may: { comment: true }, people: Object.entries(PEOPLE).map(([key, n]) => ({ id: key, name: n })), comments: list.map((c) => seen(c)) });
  const words = String(body.text ?? '').trim();
  if (!id) {
    if (!words) return refuse('Write something.');
    const parent = list.find((c) => c.id === body.replyTo);
    const added = comment(name, ME, words.slice(0, 1000), 0, { replyTo: parent ? parent.replyTo ?? parent.id : null, point: parent ? null : body.point ?? null });
    return json(seen(added), 201);
  }
  if (id === 'read') { list.forEach((c) => { c.read ||= (body.ids ?? []).includes(c.id); }); return nothing(); }
  const one = list.find((c) => c.id === id && !c.deleted);
  if (!one) return refuse('That comment is gone.', 404);
  if (action === 'react') {
    const who = (one.reactions[body.key] ??= []).filter((p) => p !== ME);
    one.reactions[body.key] = body.on === true ? [...who, ME] : who;
    return json({ reactions: seen(one).reactions });
  }
  if (one.by !== ME) return refuse('That is not your comment.', 403);
  if (action === 'delete') {
    if (list.some((c) => c.replyTo === one.id)) Object.assign(one, { deleted: true, text: '', point: null, reactions: {} });
    else list.splice(list.indexOf(one), 1);
    return nothing();
  }
  Object.assign(one, { text: words.slice(0, 1000), edited: true });
  return json(seen(one));
}

function knock({ of }) {
  const lines = ['Oh, I like this one!', '@Anna Berg shall we print it for the shop?', 'Who took the boat out that day?', 'I remember that evening.'];
  const n = (threads[of] ?? []).length;
  const added = comment(of, n % 2 ? 'ida' : 'bo', lines[n % lines.length], 0, { read: false });
  return json({ name: of === 'news' ? 'talk.news' : 'album.harbour', value: JSON.stringify({ picture: of, comment: seen(added, false) }) });
}

// ── The file browser ──
const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', txt: 'text/plain', md: 'text/plain', csv: 'text/plain', pdf: 'application/pdf' };
const folder = () => ({ items: new Map(), modified: ago(0) });
const tree = folder();
const bytesOf = (address) => Math.round(address.length * (address.includes(';base64,') ? 0.75 : 0.7));
function put(path, url, days, size = bytesOf(url)) {
  const parts = path.split('/');
  let at = tree;
  for (const part of parts.slice(0, -1)) {
    if (!at.items.has(part)) at.items.set(part, Object.assign(folder(), { modified: ago(days * 1440) }));
    at = at.items.get(part);
  }
  at.items.set(parts.at(-1), { url, size, modified: ago(days * 1440 + parts.at(-1).length * 7) });
}
const words = (path, content, days) => put(path, 'data:text/plain;charset=utf-8,' + encodeURIComponent(content), days, new TextEncoder().encode(content).length);
for (const [path, name, days] of [['Pictures/Products/Harbour lamp.svg', 'view-lamp', 3], ['Pictures/Products/Oak table.svg', 'view-table', 5], ['Pictures/Products/Hemp rope, 20 m.svg', 'view-rope', 12],
  ['Pictures/Products/Stoneware bowls.svg', 'view-bowls', 20], ['Pictures/The shop/Shop front.svg', 'view-shop', 41], ['Pictures/The shop/Out on the fjord.svg', 'view-bay', 64],
  ['Pictures/Window display.svg', 'view-plant', 2], ['Marketing/Autumn poster.svg', 'view-night', 9], ['Marketing/Summer poster.svg', 'view-market', 160]]) put(path, asset(name + '.svg'), days);
words('Marketing/Newsletter draft.md', '# Harbour, October\n\nThe evenings are longer, so the lamps are back in the window.\n\n- Harbour lamp, 649 kr.\n- Hemp rope by the metre\n\nSee you on the quay.\n', 6);
words('Documents/Opening hours.txt', 'Monday to Friday   10 – 18\nSaturday           10 – 15\nSunday             closed\n', 30);
words('Documents/Price list.csv', 'Item;Price\nHarbour lamp;649\nOak table;3200\nHemp rope 20 m;189\n', 1);
words('Documents/Suppliers/Potter on Kirkegade.txt', 'Orders before the 10th arrive the same month.\nAsk for Mette.\n', 75);
put('Documents/Invoices/Invoice 1048.pdf', pdf('Harbour - invoice 1048 - 12,400 kr.'), 4);
put('Sounds/Door chime.wav', tune([15, 11], 0.45, 8000), 90);
put('Videos/Tide at the quay.webm', asset('harbour-tide.webm'), 15);
words('Read me.txt', 'These files live in this page. Change them as you like: loading it again brings them back.\n', 100);
put('Stock count.xlsx', 'data:text/plain,', 8, 18400);
tree.items.set('New deliveries', folder());

const find = (path) => String(path ?? '').split('/').filter(Boolean).reduce((at, part) => at?.items?.get(part), tree);
const good = (name) => typeof name === 'string' && name.trim() === name && name !== '' && name !== '.' && name !== '..' && !/[/\\]/.test(name);
const inside = (folder_, other) => [...(folder_.items?.values() ?? [])].some((one) => one === other || inside(one, other));

function listing(url, below, can) {
  const path = '/' + (url.searchParams.get('path') ?? '').split('/').filter(Boolean).join('/');
  const at = find(below + path);
  if (!at?.items) return refuse('It is not there any more.', 404);
  const all = [...at.items].sort(([a], [b]) => a.localeCompare(b));
  return json({
    path, can,
    folders: all.filter(([, one]) => one.items).map(([name, one]) => ({ name, folders: [...one.items.values()].filter((v) => v.items).length, modified: one.modified })),
    files: all.filter(([, one]) => !one.items).map(([name, one]) => ({ name, size: one.size, modified: one.modified, url: one.url, thumb: /^data:image\//.test(one.url) ? one.url : null }))
  });
}

function change(action, { path, name, names, to }) {
  const from = find(path);
  if (!from?.items) return refuse('It is not there any more.', 404);
  if (action === 'folder') {
    if (!good(name)) return refuse('That name cannot be used.');
    if (from.items.has(name)) return refuse('That name is already in use.');
    from.items.set(name, folder());
  } else if (action === 'rename') {
    if (!from.items.has(name) || !good(to)) return refuse('That name cannot be used.');
    if (from.items.has(to) && to !== name) return refuse('That name is already in use.');
    const one = from.items.get(name);
    from.items.delete(name);
    from.items.set(to, one);
  } else if (action === 'move') {
    const target = find(to);
    if (!target?.items || target === from || names.some((n) => !from.items.has(n) || target.items.has(n) || from.items.get(n) === target || inside(from.items.get(n), target))) return refuse('It cannot be moved there.');
    for (const n of names) { target.items.set(n, from.items.get(n)); from.items.delete(n); }
  } else if (action === 'delete') names.forEach((n) => from.items.delete(n));
  return nothing();
}

async function upload(url, form) {
  const file = form.get('file');
  const into = find(url.searchParams.get('path'));
  const type = TYPES[file?.name.split('.').pop().toLowerCase()];
  if (!into?.items || !type || file.size > 1e6) return refuse('A picture, text or PDF file of at most 1 MB.');
  const data = await new Promise((done) => { const reader = new FileReader(); reader.onload = () => done(reader.result); reader.readAsDataURL(file); });
  let name = file.name;
  for (let n = 2; into.items.has(name); n++) name = file.name.replace(/(\.[^.]*)?$/, ` (${n})$1`);
  into.items.set(name, { url: `data:${type};base64,${data.slice(data.indexOf(',') + 1)}`, size: file.size, modified: ago(0) });
  return json({ name });
}

// ── Who answers what ──
const handbook = JSON.parse(document.querySelector('#handbook').textContent);
async function answer(url, method, body) {
  const path = pathOf(url);
  const sent = typeof body === 'string' ? JSON.parse(body) : {};
  if (path.startsWith('/screen/') || path.startsWith('/account/') || path.startsWith('/editor/') || path === '/media/recording') return nothing();
  if (path === '/viewing/more') return json(more(url.searchParams.get('page')));
  if (path === '/pictures.json') return json(newsletter());
  if (path === '/albums/harbour') return json(album());
  if (path === '/albums/knock') return knock(sent);
  if (path.startsWith('/talk/')) return talk(method, path.slice(6).split('/').map(decodeURIComponent), sent);
  if (path === '/folders/files') return listing(url, '', ['upload', 'folder', 'rename', 'move', 'delete']);
  if (path === '/folders/posters') return listing(url, '/Marketing', []);
  if (path === '/folders/files/upload') return upload(url, body);
  if (path.startsWith('/folders/files/')) return change(path.split('/').pop(), sent);
  if (path === '/documents/handbook.md') return new Response(handbook, { headers: { 'Content-Type': 'text/markdown' } });
  return null;
}

const MINE = /^\/(screen|account|editor|media|viewing|albums|talk|folders|documents)\/|^\/pictures\.json$/;
const mine = (address) => {
  if (typeof address !== 'string' && !(address instanceof URL)) return null;
  const url = new URL(address, document.baseURI);
  return url.protocol !== 'data:' && url.protocol !== 'blob:' && MINE.test(pathOf(url)) ? url : null;
};

const real = globalThis.fetch.bind(globalThis);
globalThis.fetch = async (address, options = {}) => {
  const url = mine(address);
  return (url && (await answer(url, options.method ?? 'GET', options.body))) || real(address, options);
};

// The file browser uploads with XMLHttpRequest, to show how far it has got.
const Real = globalThis.XMLHttpRequest;
globalThis.XMLHttpRequest = class extends Real {
  #url = null;
  #reply = null;
  open(method, address, ...rest) {
    this.#url = mine(address);
    if (!this.#url) super.open(method, address, ...rest);
  }
  setRequestHeader(name, value) { if (!this.#url) super.setRequestHeader(name, value); }
  send(body) {
    if (!this.#url) return super.send(body);
    answer(this.#url, 'POST', body).then(async (response) => {
      this.#reply = { status: response.status, text: await response.text() };
      this.onload?.();
    });
  }
  get status() { return this.#reply?.status ?? super.status; }
  get responseText() { return this.#reply?.text ?? super.responseText; }
};
