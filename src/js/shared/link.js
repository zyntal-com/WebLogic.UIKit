/**
 * One WebSocket for both ways. In: { "name": value } are live values. Out: { id, set: { name: value } }, answered by
 * { id, ok, value | values, message }. It comes back by itself, and what was asked meanwhile is sent when it does.
 *   const house = wui.link('/house');
 *   <input type="checkbox" name="lamp" data-wui-send="link:/house" …>
 */
const links = new Map();
let last = 0;

export function link(address, { map = (data) => data, onvalues } = {}) {
  const url = new URL(address, document.baseURI);
  if (url.protocol.startsWith('http')) url.protocol = url.protocol.replace('http', 'ws');
  const known = links.get(url.href);
  if (known) return known;
  const asked = new Map(); // id -> { text, resolve, reject }
  const listeners = new Set(onvalues ? [onvalues] : []);
  let socket = null;
  let tries = 0;
  let timer = 0;
  let closed = false;

  function open() {
    socket = new WebSocket(url);
    socket.onopen = () => {
      tries = 0;
      asked.forEach(({ text }) => socket.send(text));
    };
    socket.onmessage = ({ data }) => {
      let message;
      try {
        message = map(JSON.parse(data));
      } catch (error) {
        return console.warn('wui: a message could not be read.', error);
      }
      if (!message || typeof message !== 'object') return;
      const waiting = message.id !== undefined && asked.get(message.id);
      if (waiting) {
        asked.delete(message.id);
        if (message.ok === false) waiting.reject(Object.assign(new Error(message.message || ''), { answer: message }));
        else waiting.resolve(message);
      } else if (message.id === undefined) listeners.forEach((listener) => listener(message));
    };
    socket.onclose = () => {
      if (!closed) timer = setTimeout(open, Math.min(30000, 500 * 2 ** tries++) * (0.7 + Math.random() * 0.6));
    };
  }
  open();
  const self = Object.freeze({
    /** Asks for changes; resolves with the answer. A signal that aborts forgets the question. */
    ask(changes, { signal } = {}) {
      const id = ++last;
      const text = JSON.stringify({ id, set: changes });
      return new Promise((resolve, reject) => {
        asked.set(id, { text, resolve, reject });
        signal?.addEventListener('abort', () => {
          asked.delete(id);
          reject(signal.reason);
        }, { once: true });
        if (socket.readyState === 1) socket.send(text);
      });
    },
    listen(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    get online() { return socket.readyState === 1; },
    close() {
      closed = true;
      clearTimeout(timer);
      links.delete(url.href);
      asked.forEach(({ reject }) => reject(new DOMException('Closed', 'AbortError')));
      asked.clear();
      socket.close();
    }
  });
  links.set(url.href, self);
  return self;
}
