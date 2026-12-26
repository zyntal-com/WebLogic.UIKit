// Something happens: what a server would push to the bells.
const news = [['New order 1049', 'Lund Møbler, 2 oak tables', 'bag', 'success'], ['Payment is late', 'Invoice 87 is 4 days over', 'warning', 'warning'], ['Anna wrote to you', 'Can we move the delivery?', 'chat', 'info']];
let n = 0;
document.addEventListener('click', ({ target }) => {
  if (!target.closest?.('[data-demo="newnote"]')) return;
  const [title, text, icon, tone] = news[n++ % news.length];
  wui.live.set('demo.notes', JSON.stringify({ id: `live-${n}`, title, text, icon, tone, at: new Date().toISOString() }));
  wui.live.set('demo.count', 3 + n);
});

// Settings have nowhere to go without a server: saving succeeds.
const real = globalThis.fetch.bind(globalThis);
globalThis.fetch = (address, options) => (String(address).startsWith('/account/') ? Promise.resolve(new Response(null, { status: 204 })) : real(address, options));
