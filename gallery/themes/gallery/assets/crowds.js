// Very many points for the two charts that show them. They are made here when the charts come near the window: so many
// rows in the page itself would be heavy to send.
(() => {
  let seed = 7;
  const noise = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rows = () => {
    const begin = new Date(2026, 10, 1).getTime();
    return Array.from({ length: 50000 }, (_, i) => {
      const level = Math.sin(i / 119) * 0.9 + Math.sin(i / 5200) * 0.5 + noise() * 0.3;
      return { time: begin + i * 6e4, level: Number((2 + level + (i % 9973 === 4000 ? 1.8 : 0)).toFixed(2)) }; // now and then a single high wave
    });
  };
  const boats = () => Array.from({ length: 20000 }, (_, i) => {
    const length = 5 + (noise() + noise() + noise()) * 8;
    const sailing = i % 8 === 0;
    return { kind: sailing ? 'Sail' : 'Motor', length: Number(length.toFixed(2)), price: Math.round(length * (sailing ? 14 : 9) + noise() * noise() * 160) };
  });
  const start = () => {
    for (const [selector, make] of [['#many-line', rows], ['#many-dots', boats]]) {
      const figure = document.querySelector(selector);
      if (!figure) continue;
      const seen = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        seen.disconnect();
        wui.chart(figure).then((chart) => chart.update(make()));
      }, { rootMargin: '300px' });
      seen.observe(figure);
    }
  };
  if (document.readyState === 'complete') start();
  else addEventListener('load', start);
})();
