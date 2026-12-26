/** The page's theme, scheme and size. What the visitor chose in the browser is kept when WebLogic changes the page. */
const own = new Set();

export function chosen(attribute, value) {
  own.add(attribute);
  document.documentElement.setAttribute(attribute, value);
}

/** Takes over the look of a page the server sent. */
export function follow(next) {
  for (const attribute of ['data-wui-theme', 'data-wui-scheme', 'data-wui-size']) {
    const value = next?.documentElement.getAttribute(attribute);
    if (value && !own.has(attribute)) document.documentElement.setAttribute(attribute, value);
  }
}
