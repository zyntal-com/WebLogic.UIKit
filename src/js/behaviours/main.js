/** data-wui="main" on a checkbox with data-of="id": switches all checkboxes inside that element, and shows when only some are on. */
export function start(input) {
  const group = document.getElementById(input.dataset.of);
  if (!group) return;
  const all = () => [...group.querySelectorAll('input[type="checkbox"]')].filter((one) => one !== input && !one.matches(':disabled'));
  const draw = () => {
    const on = all().filter((one) => one.checked).length;
    input.checked = on > 0;
    input.indeterminate = on > 0 && on < all().length;
    input.dispatchEvent(new CustomEvent('wui:count', { bubbles: true, detail: { on, of: all().length } }));
  };
  const stop = new AbortController();
  input.addEventListener('change', () => {
    const { checked } = input;
    for (const one of all()) {
      if (one.checked === checked) continue;
      one.checked = checked;
      one.dispatchEvent(new Event('input', { bubbles: true }));
      one.dispatchEvent(new Event('change', { bubbles: true }));
    }
    draw();
  }, { signal: stop.signal });
  for (const type of ['change', 'wui:refresh']) group.addEventListener(type, () => setTimeout(draw), { signal: stop.signal, capture: true });
  const observer = new MutationObserver(draw);
  observer.observe(group, { childList: true, subtree: true });
  draw();
  return () => {
    stop.abort();
    observer.disconnect();
  };
}
