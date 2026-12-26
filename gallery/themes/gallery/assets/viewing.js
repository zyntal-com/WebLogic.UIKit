// The pictures page: what "Order prints" does with what was selected.
(() => {
  let chosen = 0;
  document.addEventListener('wui:select', ({ detail }) => { chosen = detail.count; });
  document.addEventListener('click', ({ target }) => {
    if (target.closest?.('[data-prints]')) wui.notify(`${chosen} ${chosen === 1 ? 'print is' : 'prints are'} in the basket.`, { tone: 'success' });
  });
})();
