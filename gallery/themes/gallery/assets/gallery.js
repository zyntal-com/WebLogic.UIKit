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
  // Zoom in the pair of charts: both show the same part, and a narrow one is filled with finer readings.
  let passing = false; // a range passed on to the other chart must not come back from it
  document.addEventListener('wui:range', ({ target, detail }) => {
    if (passing || !target.closest?.('#zoom-pair')) return;
    for (const figure of document.querySelectorAll('#zoom-pair figure')) {
      wui.chart(figure).then((chart) => {
        if (figure !== target) {
          passing = true;
          detail.zoomed ? chart.zoom(detail.from, detail.to) : chart.zoom();
          passing = false;
        }
        if (!detail.zoomed || detail.to - detail.from > 2 * 864e5) return chart.detail(null);
        // A server would be asked here; these are made up, one every ten minutes.
        const [name, base, sway, slow] = figure.id === 'z-temp' ? ['temperature', 8, 4, 1.5 / 37] : ['humidity', 70, -14, 6 / 29];
        const begin = new Date(2026, 11, 1).getTime();
        const rows = [];
        for (let at = Math.floor((detail.from - begin) / 6e5); at <= Math.ceil((detail.to - begin) / 6e5); at++) {
          const hour = at / 6;
          const value = base + sway * Math.sin(((hour - 9) / 24) * 2 * Math.PI) + slow * (figure.id === 'z-temp' ? 37 * Math.sin(hour / 37) : 29 * Math.sin(hour / 29));
          rows.push({ time: begin + at * 6e5, [name]: Number((value + Math.sin(hour * Math.PI) * 0.6).toFixed(1)) });
        }
        chart.detail(rows.filter((row) => row.time >= begin && row.time <= begin + 14 * 864e5));
      });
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
