/** Small questions to this site's server while somebody is typing: the last one counts, and answers are remembered for a while. */
const kept = new Map();

/** GET address?name=value… as JSON; with `html` a page's own HTML may come as well, as { html }. The same question within `keep` seconds is answered from memory. */
export async function askServer(address, values, { signal, keep = 0, html = false } = {}) {
  const url = new URL(address, document.baseURI);
  if (url.origin !== location.origin && location.origin !== 'null') throw new Error('wui: questions go to this site only.');
  for (const [name, value] of Object.entries(values)) url.searchParams.set(name, value);
  const old = kept.get(url.href);
  if (old && old.until > Date.now()) return old.data;
  const answer = await (ways.get(url.pathname) || fetch)(url, { signal, headers: { Accept: html ? 'application/json, text/html;q=0.9' : 'application/json', 'X-Requested-With': 'WebLogic' } });
  if (!answer.ok) throw Object.assign(new Error(String(answer.status)), { status: answer.status });
  const data = html && /text\/html/.test(answer.headers.get('content-type') || '') ? { html: await answer.text() } : await answer.json();
  if (keep) kept.set(url.href, { data, until: Date.now() + keep * 1000 });
  if (kept.size > 200) kept.delete(kept.keys().next().value);
  return data;
}

/** For pages without a server, such as a demo: answer(url, request) gives a Response for this path. */
const ways = new Map();
export const answerFor = (path, answer) => void ways.set(new URL(path, document.baseURI).pathname, answer);

/** A change, POSTed as JSON to this site: through WebLogic's client, which carries its token, when the page has it. A refusal throws with `status` and `data`. */
export async function sendChange(address, body, { signal } = {}) {
  const url = new URL(address, document.baseURI);
  if (url.origin !== location.origin && location.origin !== 'null') throw new Error('wui: changes go to this site only.');
  const own = ways.get(url.pathname);
  const http = !own && globalThis.WebLogic?.http;
  if (http) return (await http.request(url.href, { method: 'POST', json: body, signal })).data;
  const answer = await (own || fetch)(url, { method: 'POST', body: JSON.stringify(body), signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Requested-With': 'WebLogic' } });
  const data = await answer.json().catch(() => null);
  if (!answer.ok) throw Object.assign(new Error(String(answer.status)), { status: answer.status, data });
  return data;
}

/** Waits until nobody has typed for a moment; a newer call cancels the older one. */
export function calm(run, ms = 350) {
  let timer = 0;
  let stop = null;
  const call = (...values) => {
    clearTimeout(timer);
    stop?.abort();
    stop = new AbortController();
    const { signal } = stop;
    timer = setTimeout(() => run(signal, ...values), ms);
  };
  call.cancel = () => {
    clearTimeout(timer);
    stop?.abort();
  };
  return call;
}
