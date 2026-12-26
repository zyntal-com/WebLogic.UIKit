// The /albums page: somebody else writes now and then, so that news coming from outside can be seen.
(() => {
  async function knock(of) {
    const json = { of };
    const data = globalThis.WebLogic?.http ? (await WebLogic.http.request('/albums/knock', { method: 'POST', json, headers: { Accept: 'application/json' } })).data
      : await (await fetch('/albums/knock', { method: 'POST', body: JSON.stringify(json), headers: { 'Content-Type': 'application/json' } })).json(); // the demo, with no server
    if (data?.name) wui.live.set(data.name, data.value);
  }
  document.addEventListener('click', ({ target }) => {
    const button = target.closest('[data-knock]');
    if (button) knock(button.dataset.knock);
  });
  document.addEventListener('wui:comment', ({ detail }) => {
    if (!detail.comment.edited && document.querySelector('#albums')) setTimeout(knock, 2500, detail.picture || 'news');
  });
})();
