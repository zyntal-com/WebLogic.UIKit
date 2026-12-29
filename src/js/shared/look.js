/** The page's theme, scheme and size. What the visitor chose in the browser is kept when WebLogic changes the page. */
const own = new Set();

export function chosen(attribute, value) {
  own.add(attribute);
  document.documentElement.setAttribute(attribute, value);
}

const LOOK = ['data-wui-theme', 'data-wui-scheme', 'data-wui-size'];
/** What the server last sent, so only that is taken away when the next page has none. */
const sent = new Map(LOOK.map((attribute) => [attribute, document.documentElement.getAttribute(attribute)]));

/** Takes over the look of a page the server sent. */
export function follow(next) {
  if (!next) return;
  const root = document.documentElement;
  for (const attribute of LOOK) {
    const value = next.documentElement.getAttribute(attribute);
    if (own.has(attribute)) continue;
    if (value) root.setAttribute(attribute, value);
    else if (sent.get(attribute) && root.getAttribute(attribute) === sent.get(attribute)) root.removeAttribute(attribute);
    sent.set(attribute, value);
  }
}
