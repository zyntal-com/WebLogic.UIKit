// The server of the pages "From the server" and "Partial pages", played here: it reads the same question a real one gets.
const customers = ['Aarhus Cykler', 'Birk & Søn', 'Café Nord', 'Delta Print', 'Fjord Outdoor', 'Havnens Fisk', 'Lund Møbler', 'Nordlys Energi', 'Skovgaard', 'Vestkysten Brød', '<b>Ebbe</b> & Co'];
const cities = ['Aarhus', 'Odense', 'Aalborg', 'Esbjerg', 'Randers', 'Kolding', 'Vejle'];
const statuses = [['open', 'Open', 'info'], ['paid', 'Paid', 'success'], ['late', 'Overdue', 'danger'], ['draft', 'Draft', 'warning']];
const orders = Array.from({ length: 1248 }, (_, n) => ({
  id: 2248 - n, customer: customers[(n * 7 + Math.floor(n / 11)) % customers.length], city: cities[(n * 5) % cities.length], status: statuses[(n * 3 + Math.floor(n / 5)) % 4][0],
  amount: 250 + ((n * 7919) % 48000) + (n % 4) * 0.25, date: new Date(Date.UTC(2026, 11, 24) - Math.floor(n / 4) * 864e5).toISOString().slice(0, 10)
}));
const sortable = ['id', 'customer', 'city', 'status', 'amount', 'date'];

// The column filters: words, "from..to", or choices with commas.
function passes(value, filter, name) {
  if (!filter) return true;
  if (name === 'status') return filter.split(',').includes(value);
  if (name === 'customer' || name === 'city') return value.toLocaleLowerCase().includes(filter.toLocaleLowerCase());
  const [from, to] = filter.split('..');
  const read = name === 'date' ? String : Number;
  return (!from || read(value) >= read(from)) && (!to || read(value) <= read(to));
}

function find(query) {
  const words = (query.get('q') || '').toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const sort = (query.get('sort') || '').split(',').map((part) => [part.replace(/^-/, ''), part.startsWith('-') ? -1 : 1]).filter(([name]) => sortable.includes(name));
  const list = orders.filter((o) => words.every((word) => `${o.id} ${o.customer} ${o.city} ${o.status}`.toLocaleLowerCase().includes(word)) && sortable.every((name) => passes(o[name], query.get(`f.${name}`), name)))
    .sort((a, b) => sort.reduce((found, [name, way]) => found || way * (typeof a[name] === 'number' ? a[name] - b[name] : a[name].localeCompare(b[name])), 0) || b.id - a.id);
  const pageSize = Math.min(100, Math.max(1, Number(query.get('size')) || 25));
  const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
  const page = Math.min(totalPages, Math.max(1, Number(query.get('page')) || 1));
  return { items: list.slice((page - 1) * pageSize, page * pageSize), pagination: { page, pageSize, totalItems: list.length, totalPages }, totals: { amount: list.reduce((sum, o) => sum + o.amount, 0) } };
}

const later = (body, type) => new Promise((resolve) => setTimeout(() => resolve(new Response(body, { headers: { 'Content-Type': type } })), 250));
wui.answerFor('/grid/orders', (url) => later(JSON.stringify(find(url.searchParams)), 'application/json'));

// The editable stock of "Editing, groups and trees": the same questions and answers as the gallery's Stock.cs.
const stock = ['Oak stool', 'Signal lamp', 'Manila rope', 'Long table', 'Deck chair', 'Lantern', 'Sisal rope', 'Side table', 'Rocking chair', 'Desk lamp', 'Anchor line', 'Work bench']
  .map((name, n) => ({ id: n + 1, name, category: ['chairs', 'lamps', 'rope', 'tables'][n % 4], price: 120 + ((n * 137) % 900) + 0.5, quantity: 3 + ((n * 7) % 40) }));
const deleted = new Map();
let next = 100;
const json = (body, status = 200) => Promise.resolve(new Response(body === null ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
const sums = (list) => ({ price: list.reduce((sum, i) => sum + i.price, 0), quantity: list.reduce((sum, i) => sum + i.quantity, 0) });
wui.answerFor('/grid/stock', (url) => {
  const query = url.searchParams;
  const words = (query.get('q') || '').toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const group = query.get('group') === 'category' ? 'category' : '';
  const sort = (query.get('sort') || '').split(',').filter(Boolean).map((part) => [part.replace(/^-/, ''), part.startsWith('-') ? -1 : 1]);
  if (group) sort.unshift(sort.find(([name]) => name === group) ?? [group, 1]);
  const found = stock.filter((i) => words.every((word) => `${i.name} ${i.category}`.toLocaleLowerCase().includes(word)) && ['name', 'category', 'price', 'quantity'].every((name) => {
    const filter = query.get(`f.${name}`);
    if (!filter) return true;
    if (name === 'name') return i.name.toLocaleLowerCase().includes(filter.toLocaleLowerCase());
    if (name === 'category') return filter.split(',').includes(i.category);
    const [from, to] = filter.split('..');
    return (!from || i[name] >= Number(from)) && (!to || i[name] <= Number(to));
  })).sort((a, b) => sort.reduce((way, [name, turn]) => way || turn * (typeof a[name] === 'number' ? a[name] - b[name] : String(a[name]).localeCompare(String(b[name]))), 0) || b.id - a.id);
  const pageSize = Math.min(100, Math.max(1, Number(query.get('size')) || 25));
  const page = Math.min(Math.max(1, Math.ceil(found.length / pageSize)), Math.max(1, Number(query.get('page')) || 1));
  const groups = group ? Object.fromEntries(['chairs', 'lamps', 'rope', 'tables'].map((name) => [name, found.filter((i) => i.category === name)]).map(([name, list]) => [name, { count: list.length, totals: sums(list) }])) : null;
  return json({ items: found.slice((page - 1) * pageSize, page * pageSize), pagination: { page, pageSize, totalItems: found.length }, totals: sums(found), groups });
});
wui.answerFor('/grid/stock/save', (url, request) => {
  const { action, key, values = {}, was } = JSON.parse(request.body);
  const at = stock.findIndex((i) => String(i.id) === key);
  if (action === 'delete' && at >= 0) {
    deleted.set(key, stock.splice(at, 1)[0]);
    return json(null, 204);
  }
  if (action === 'restore' && deleted.has(key)) {
    const item = deleted.get(key);
    deleted.delete(key);
    stock.push(item);
    return json({ item });
  }
  if (action !== 'create' && !(action === 'update' && at >= 0)) return json({ detail: 'The row is not there any more.' }, 404);
  if (action === 'update' && was && Object.entries(was).some(([field, value]) => stock[at][field] !== value)) return json({ detail: 'Somebody else changed this row first.', item: stock[at] }, 409);
  const item = { ...(action === 'create' ? { id: next + 1, name: '', category: '', price: 0, quantity: 0 } : stock[at]), ...values };
  const errors = {};
  if (typeof item.name !== 'string' || !item.name || item.name.length > 60) errors.name = ['A name of 1 to 60 characters is needed.'];
  else if (stock.some((i) => i.id !== item.id && i.name.toLocaleLowerCase() === item.name.toLocaleLowerCase())) errors.name = ['There is already an item with this name.'];
  if (!['chairs', 'lamps', 'rope', 'tables'].includes(item.category)) errors.category = ['Choose a category.'];
  if (!(item.price >= 1 && item.price <= 100000)) errors.price = ['The price is between 1 and 100,000.'];
  if (!(Number.isInteger(item.quantity) && item.quantity >= 0 && item.quantity <= 9999)) errors.quantity = ['A whole number from 0 to 9999.'];
  if (Object.keys(errors).length) return json({ errors }, 400);
  if (action === 'create') {
    next++;
    stock.push(item);
  } else stock[at] = item;
  return json({ item });
});

// Rows as HTML, as the server's template writes them.
const safe = (text) => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
wui.answerFor('/grid/rows', (url) => {
  const { items, pagination } = find(url.searchParams);
  const rows = items.map((o) => {
    const [, label, tone] = statuses.find(([name]) => name === o.status);
    return `<tr data-key="${o.id}"><td class="wui-number">${o.id}</td><td>${safe(o.customer)}</td><td>${o.city}</td><td><span class="wui-badge wui-${tone}">${label}</span></td><td class="wui-end wui-number">${o.amount.toLocaleString('en', { minimumFractionDigits: 2 })}</td><td><time datetime="${o.date}">${new Date(o.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</time></td></tr>`;
  }).join('');
  return later(`<tbody data-total="${pagination.totalItems}" data-page="${pagination.page}">${rows}</tbody>`, 'text/html');
});
// A real site has WebLogic (or a browser with setHTML) to take HTML apart. This file from disk has no policy to keep to.
if (!globalThis.WebLogic && !Element.prototype.setHTML) {
  Element.prototype.setHTML = function (html) {
    this.replaceChildren(...new DOMParser().parseFromString(`<table>${html}</table>`, 'text/html').querySelector('table').childNodes);
  };
}

