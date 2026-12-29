/** data-wui="copy" on a button with data-text, or data-from="id" of an element to take the text from.
 * Around several things with data-text, a press on one copies that one. */
import { copyText } from '../shared/clipboard.js';
import { t } from '../shared/text.js';
import { notify } from '../shared/notify.js';

export function start(element) {
  const click = async (event) => {
    const button = element.localName === 'button' ? element : event.target.closest('[data-text]');
    if (!button) return;
    const source = button.dataset.from && document.getElementById(button.dataset.from);
    try {
      await copyText(button.dataset.text ?? (source?.matches('input, textarea, select, output') ? source.value : source?.textContent) ?? '');
      notify(element === button ? t('copied') : `${t('copied')}: ${button.dataset.text}`, { tone: 'success', duration: 2500 });
    } catch {
      notify(t('notCopied'), { tone: 'warning' });
    }
  };
  element.addEventListener('click', click);
  return () => element.removeEventListener('click', click);
}
