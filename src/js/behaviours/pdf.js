/**
 * data-wui="pdf" on a link to a PDF of this site: a card with its name and size, Open and Download, and under it the browser's
 * own viewer where that really works. Without the script it is the link.
 *
 *   <a data-wui="pdf" href="/files/price-list.pdf">Price list 2027</a>
 *
 * data-height="30" is the viewer's height in rem, data-view="card" never shows the viewer, data-file="prices.pdf" names the
 * download. The viewer needs all of: a browser that shows PDFs inside a page (most phones do not), frame-src 'self' on this
 * page, and a PDF answer that may be framed (WebLogic sends X-Frame-Options: DENY and frame-ancestors 'none' unless the
 * PDF's route says otherwise; see docs/guide/documents.md). Where one of them is missing, the card says so in plain words.
 * Event: "wui:pdf" { shown, why } when it is known; why is '', 'card', 'browser', 'headers', 'type', 'missing' or 'elsewhere'.
 */
import { h } from '../shared/dom.js';
import { language, t } from '../shared/text.js';

const fileSize = (bytes) => {
  const [value, unit] = bytes < 1e6 ? [Math.max(1, bytes / 1e3), 'kilobyte'] : [bytes / 1e6, 'megabyte'];
  return new Intl.NumberFormat(language(), { style: 'unit', unit, maximumFractionDigits: unit === 'kilobyte' ? 0 : 1 }).format(value);
};

/** May this answer be shown in a frame of this site? What the browser will decide, from the same headers. */
function framable(headers) {
  const policies = (headers.get('content-security-policy') || '').split(',');
  const rules = policies.map((policy) => policy.split(';').map((one) => one.trim().split(/\s+/)).find(([name]) => name.toLowerCase() === 'frame-ancestors')).filter(Boolean);
  if (rules.length) return rules.every(([, ...sources]) => sources.some((one) => one === "'self'" || one === '*' || one === location.origin));
  const old = (headers.get('x-frame-options') || '').trim().toUpperCase();
  return old === '' || old === 'SAMEORIGIN';
}

/** Phones and tablets from Apple draw only the first page of a PDF in a frame, and it cannot be scrolled. */
const onePageOnly = () => CSS.supports('-webkit-touch-callout: none') && matchMedia('(pointer: coarse)').matches;

export function start(link) {
  if (link.localName !== 'a' || !link.hasAttribute('href')) return;
  const url = new URL(link.href, document.baseURI);
  if (!['http:', 'https:'].includes(url.protocol)) return;
  const here = url.origin === location.origin;
  const name = link.textContent.trim() || decodeURIComponent(url.pathname.split('/').pop()) || 'PDF';
  const file = link.dataset.file || (url.pathname.toLowerCase().endsWith('.pdf') ? url.pathname.split('/').pop() : `${name}.pdf`);
  const stop = new AbortController();

  const meta = h('small', { class: 'wui-muted' }, 'PDF');
  const open = h('a', { class: 'wui-button wui-line wui-neutral wui-small wui-icon-external', href: url.href, target: '_blank', rel: 'noopener', 'aria-label': `${t('openIt')}: ${name}` }, t('openIt'));
  const keep = here && h('a', { class: 'wui-button wui-small wui-icon-download', href: url.href, download: file, 'aria-label': `${t('pdfDownload')}: ${name}` }, t('pdfDownload'));
  const why = h('p', { class: 'wui-pdf-why wui-muted', role: 'status' });
  const does = h('span', { class: 'wui-pdf-do' }, open, keep || null);
  const box = h('div', { class: 'wui-pdf' });
  const title = h('span', { class: 'wui-pdf-name' });
  box.append(h('div', { class: 'wui-pdf-head' }, h('span', { class: 'wui-pdf-sign wui-icon-file', 'aria-hidden': 'true' }), title, does), why);
  link.before(box);
  title.append(link, meta);
  let frame = null;

  function tell(reason, words = '') {
    why.textContent = words;
    box.dataset.view = reason || 'here';
    link.dispatchEvent(new CustomEvent('wui:pdf', { bubbles: true, detail: { shown: reason === '', why: reason } }));
  }

  function show() {
    const height = Number(link.dataset.height);
    frame = h('iframe', { class: 'wui-pdf-view', title: name });
    if (height > 0) frame.style.setProperty('--wui-pdf-height', `${Math.min(200, height)}rem`);
    // The page's own policy cannot be read; the browser says so when it refuses the frame.
    document.addEventListener('securitypolicyviolation', (event) => {
      if (!['frame-src', 'child-src', 'default-src'].includes(event.effectiveDirective) || !url.href.startsWith(event.blockedURI)) return;
      frame?.remove();
      frame = null;
      tell('headers', t('pdfNoFrame'));
    }, { signal: stop.signal });
    frame.src = url.href;
    box.append(frame);
    tell('');
  }

  async function look() {
    if (!here) return tell('elsewhere', t('pdfElsewhere'));
    const asked = new AbortController();
    let answer;
    try {
      answer = await fetch(url, { signal: AbortSignal.any([stop.signal, asked.signal]), headers: { Accept: 'application/pdf' } });
    } catch {
      return stop.signal.aborted ? undefined : tell('missing', t('pdfMissing'));
    }
    const { headers } = answer;
    asked.abort(); // the headers are all that is needed
    if (stop.signal.aborted) return;
    const pdf = /^application\/pdf\b/i.test(headers.get('content-type') || '');
    if (!answer.ok || !pdf) {
      does.hidden = true;
      return tell(answer.ok ? 'type' : 'missing', t(answer.ok ? 'pdfNotPdf' : 'pdfMissing'));
    }
    const bytes = Number(headers.get('content-length'));
    if (bytes > 0 && !headers.get('content-encoding')) meta.textContent = `PDF · ${fileSize(bytes)}`;
    if (link.dataset.view === 'card') return tell('card');
    if (navigator.pdfViewerEnabled !== true || onePageOnly()) return tell('browser', t('pdfNoViewer'));
    if (!framable(headers)) return tell('headers', t('pdfNoFrame'));
    show();
  }
  look();

  return () => {
    stop.abort();
    frame?.remove();
    if (title.contains(link)) box.replaceWith(link);
    else box.remove();
  };
}
