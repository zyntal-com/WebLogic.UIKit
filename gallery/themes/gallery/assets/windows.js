// The page "Windows and panels": what a site's own script does with wui.use and the events.
(() => {
  document.addEventListener('click', ({ target }) => {
    if (target.closest?.('[data-demo="api"]')) wui.use('#a-panel').toggle();
    if (target.closest?.('[data-demo="tab"]')) wui.use('#v-second', 'tab').show(); // on "Cards, lists and navigation"
  });
  document.addEventListener('wui:hide', (event) => {
    if (event.target.id === 'a-panel' && document.querySelector('#a-keep')?.checked) event.preventDefault();
  });
  const seen = [];
  for (const name of ['show', 'shown', 'hide', 'hidden', 'hide-prevented', 'toggle', 'toggled']) {
    // After the other listeners, so a refusal is known.
    addEventListener(`wui:${name}`, (event) => {
      const log = document.querySelector('#a-log');
      if (!log?.checkVisibility()) return;
      seen.push(`wui:${name} ${event.detail?.kind ?? ''}${event.defaultPrevented ? ' (refused)' : ''}`);
      log.textContent = seen.slice(-5).join('\n');
    });
  }
})();
