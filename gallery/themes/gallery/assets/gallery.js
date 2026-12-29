// The gallery's own page script: remembers the look, and a few demo buttons. Runs before the page is drawn.
(() => {
  const root = document.documentElement;
  const asked = new URLSearchParams(location.search);
  const looks = { theme: 'wuiTheme', scheme: 'wuiScheme', size: 'wuiSize' };
  for (const [name, key] of Object.entries(looks)) {
    const kept = asked.has(name) ? null : localStorage.getItem('gallery-' + name);
    if (kept) root.dataset[key] = kept;
  }
  const mark = () => {
    for (const [name, key] of Object.entries(looks)) {
      const select = document.querySelector(`[data-gallery-${name}]`);
      if (select) select.value = root.dataset[key];
    }
  };
  document.addEventListener('DOMContentLoaded', mark);
  document.addEventListener('wl:ready', ({ detail: wl }) => wl.on('navigate:end', () => {
    for (const [name, key] of Object.entries(looks)) {
      const kept = localStorage.getItem('gallery-' + name);
      if (kept) root.dataset[key] = kept;
    }
    mark();
  }));
  document.addEventListener('change', ({ target }) => {
    for (const [name, key] of Object.entries(looks)) {
      if (!target.matches(`[data-gallery-${name}]`)) continue;
      localStorage.setItem('gallery-' + name, target.value);
      if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(() => { root.dataset[key] = target.value; });
      else root.dataset[key] = target.value;
    }
  });
  let count = 0;
  document.addEventListener('click', ({ target }) => {
    if (target.closest?.('[data-demo="celebrate"]')) wui.celebrate(target);
    if (target.closest?.('[data-demo="print"]')) print();
    if (!target.closest?.('[data-demo="notify"]')) return;
    const tone = ['success', 'info', 'warning', 'danger'][count++ % 4];
    wui.notify({ success: 'The order is saved.', info: 'Two people are looking at this.', warning: 'The stock is low.', danger: 'The printer does not answer.' }[tone], { tone, action: tone === 'success' ? { text: 'Undo' } : null });
  });
  document.addEventListener('wui:drop', ({ detail }) => {
    const { item, ...sent } = detail;
    const place = document.querySelector('#drag-sent');
    if (!place || !item.closest('#drag-a, #drag-b')) return;
    place.textContent = JSON.stringify(sent, null, 1);
    if (sent.to === 'bin') item.remove();
  });

  // Notifications: what a server would push.
  {
    const news = [['New order 1049', 'Lund Møbler, 2 oak tables', 'bag', 'success'], ['Payment is late', 'Invoice 87 is 4 days over', 'warning', 'warning'], ['Anna wrote to you', 'Can we move the delivery?', 'chat', 'info'], ['Stock is low', 'Signal lamps: 2 left', 'box', 'danger']];
    let n = 0;
    document.addEventListener('click', ({ target }) => {
      if (!target.closest?.('[data-demo="newnote"]')) return;
      const [title, text, icon, tone] = news[n++ % news.length];
      wui.live.set('demo.notes', JSON.stringify({ id: `live-${n}`, title, text, icon, tone, at: new Date().toISOString() }));
      wui.live.set('demo.count', 3 + n);
    });
  }

  // Charts: a made-up wind, and movements once more.
  {
    let wind = 7;
    setInterval(() => {
      if (!window.wui || document.hidden || !document.querySelector('#t-live')?.checkVisibility()) return;
      wind = Math.max(1, wind + (Math.random() - 0.5) * 1.6);
      wui.live.set({ 'demo.wind': Number(wind.toFixed(1)), 'demo.gust': Number((wind + 1 + Math.random() * 3).toFixed(1)) });
    }, 700);
    document.addEventListener('click', ({ target }) => {
      if (!target.closest?.('[data-demo="replay"]')) return;
      document.querySelectorAll('#moves figure').forEach(async (figure) => (await wui.chart(figure)).animate(true));
    });
  }
})();
