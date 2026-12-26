// The server of the pages "From the server" and "Partial pages", played here: it reads the same question a real one gets.
const customers = ['Aarhus Cykler', 'Birk & Søn', 'Café Nord', 'Delta Print', 'Fjord Outdoor', 'Havnens Fisk', 'Lund Møbler', 'Nordlys Energi', 'Skovgaard', 'Vestkysten Brød', '<b>Ebbe</b> & Co'];
const cities = ['Aarhus', 'Odense', 'Aalborg', 'Esbjerg', 'Randers', 'Kolding', 'Vejle'];
const statuses = [['open', 'Open', 'info'], ['paid', 'Paid', 'success'], ['late', 'Overdue', 'danger'], ['draft', 'Draft', 'warning']];
const orders = Array.from({ length: 1248 }, (_, n) => ({
  id: 2248 - n, customer: customers[(n * 7 + Math.floor(n / 11)) % customers.length], city: cities[(n * 5) % cities.length], status: statuses[(n * 3 + Math.floor(n / 5)) % 4][0],
  amount: 250 + ((n * 7919) % 48000) + (n % 4) * 0.25, date: new Date(Date.UTC(2026, 11, 24) - Math.floor(n / 4) * 864e5).toISOString().slice(0, 10)
}));
const sortable = ['id', 'customer', 'city', 'status', 'amount', 'date'];

function find(query) {
  const words = (query.get('q') || '').toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const sort = (query.get('sort') || '').split(',').map((part) => [part.replace(/^-/, ''), part.startsWith('-') ? -1 : 1]).filter(([name]) => sortable.includes(name));
  const list = orders.filter((o) => words.every((word) => `${o.id} ${o.customer} ${o.city} ${o.status}`.toLocaleLowerCase().includes(word)))
    .sort((a, b) => sort.reduce((found, [name, way]) => found || way * (typeof a[name] === 'number' ? a[name] - b[name] : a[name].localeCompare(b[name])), 0) || b.id - a.id);
  const pageSize = Math.min(100, Math.max(1, Number(query.get('size')) || 25));
  const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
  const page = Math.min(totalPages, Math.max(1, Number(query.get('page')) || 1));
  return { items: list.slice((page - 1) * pageSize, page * pageSize), pagination: { page, pageSize, totalItems: list.length, totalPages } };
}

const later = (body, type) => new Promise((resolve) => setTimeout(() => resolve(new Response(body, { headers: { 'Content-Type': type } })), 250));
wui.answerFor('/grid/orders', (url) => later(JSON.stringify(find(url.searchParams)), 'application/json'));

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

