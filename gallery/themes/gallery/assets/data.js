// The pages of "Data": made-up lists a file or a server would give, rows that arrive, and what the buttons do.
(() => {
  const answer = (data) => Promise.resolve(new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } }));
  const names = ['Anna Holm', 'Bo Kjær', 'Cecilie Friis', 'David Lund', 'Emma Bak', 'Freja Møller', 'Gustav Ravn', 'Hanne Toft', 'Ida Juhl', 'Jonas Aagaard'];
  const places = ['Aarhus', 'Odense', 'Aalborg', 'Esbjerg', 'Randers', 'Kolding', 'Vejle'];
  const day = (n) => new Date(Date.UTC(2027, 0, 4) + n * 864e5).toISOString().slice(0, 10);
  const picture = (hue) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="56" height="40"><rect width="56" height="40" fill="hsl(${hue} 45% 62%)"/><circle cx="41" cy="11" r="6" fill="hsl(${hue + 40} 80% 85%)"/><path d="M0 40 18 19 30 31 40 24 56 40z" fill="hsl(${hue} 40% 32%)"/></svg>`);
  const jobs = ['Oak table', 'Signal lamp', 'Rowing boat', 'Ship clock', 'Rope ladder', 'Brass bell', 'Sail repair', 'Deck chairs', 'Lantern', 'Compass box', 'Life ring', 'Flag set', '<img src=x onerror=alert(1)>', 'Tool chest'];
  const states = ['work', 'ready', 'waiting', 'work', 'stuck', 'ready'];
  const lists = {
    cells: () => jobs.map((job, i) => ({ id: i + 1, job, picture: picture((i * 47) % 320), owner: names[(i * 3) % names.length], face: '', state: states[i % states.length], done: (i * 37 + 20) % 101, load: (i * 23 + 15) % 100, price: 480 + ((i * 2711) % 9000), rush: i % 4 === 1, due: day(i * 2) })),
    people: () => Array.from({ length: 140 }, (_, i) => ({ id: i + 1, name: `${names[i % names.length].split(' ')[0]} ${names[(i * 7 + 3) % names.length].split(' ')[1]}`, city: places[(i * 3) % places.length], since: day(-((i * 97) % 2900) - 30) })),
    // Numbers from a fixed recipe, so every run sorts the same 100,000 rows.
    big: () => Array.from({ length: 100000 }, (_, i) => ({ id: i + 1, station: `${places[(i * 13) % places.length]} ${(i * 7919) % 500}`, value: ((i * 48271) % 100003) / 100, at: new Date(Date.UTC(2026, 0, 1) + ((i * 104729) % 100000) * 3e5).toISOString() }))
  };
  const ready = () => {
    for (const [name, make] of Object.entries(lists)) {
      let made;
      wui.answerFor(`/grid/${name}`, () => answer((made ??= make())));
    }
  };
  if (window.wui) ready();
  else document.addEventListener('wui:ready', ready, { once: true });

  let order = 3108;
  document.addEventListener('click', ({ target }) => {
    const button = target.closest?.('[data-grid-demo]');
    if (!button) return;
    if (button.dataset.gridDemo === 'arrive') {
      order++;
      wui.live.set('demo.orders', JSON.stringify([{ id: order, customer: names[order % names.length], status: 'open', amount: 400 + ((order * 733) % 9000), due: '2026-12-28T16:00' }, { id: 3102, status: 'packed' }]));
    }
    if (button.dataset.gridDemo === 'big') {
      const place = document.querySelector('[data-grid-demo-place]');
      const note = document.querySelector('[data-grid-demo-time]');
      const from = performance.now();
      const first = (event) => {
        if (event.detail.total !== 100000) return;
        place.removeEventListener('wui:grid', first);
        note.textContent = `100,000 rows made, read and shown in ${Math.round(performance.now() - from)} ms. Sort and search to see how long each takes.`;
        button.disabled = true;
        place.addEventListener('wui:grid', () => requestAnimationFrame(() => {
          const table = place.querySelector('table');
          if (table.dataset.wuiMs) note.textContent = `The last sort, search or page took ${table.dataset.wuiMs} ms.`;
        }));
      };
      place.addEventListener('wui:grid', first);
      place.replaceChildren(document.querySelector('[data-grid-demo-big]').content.cloneNode(true));
    }
  });
  // What a server would do with what was chosen.
  document.addEventListener('wui:action', ({ detail }) => {
    const what = { paid: 'marked as paid', delete: 'deleted', edit: 'opened to edit', send: 'sent again', open: 'opened' }[detail.action] || detail.action;
    wui.notify(`${detail.keys.length === 1 ? `Row ${detail.keys[0]}` : `${detail.keys.length} rows`}: ${what}.`, { tone: detail.action === 'delete' ? 'danger' : 'success' });
  });
})();
