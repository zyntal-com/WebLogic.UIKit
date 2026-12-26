/** data-wui="sure" on a button: the first press asks, a second within four seconds does it. Same for mouse, keys and screen readers. */
import { t } from '../shared/text.js';

/** A double-click is one press by accident, not two on purpose. */
const TOO_SOON = 500;

export function start(button) {
  let timer = 0;
  let asked = 0;
  let before = [];
  let name = null;
  const back = () => {
    if (!timer) return;
    clearTimeout(timer);
    timer = 0;
    delete button.dataset.wuiSure;
    button.replaceChildren(...before);
    if (name !== null) button.setAttribute('aria-label', name);
  };
  const refuse = (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  const click = (event) => {
    if (timer) {
      if (performance.now() - asked < TOO_SOON) refuse(event);
      else back();
      return;
    }
    refuse(event);
    before = [...button.childNodes];
    name = button.getAttribute('aria-label');
    const question = button.dataset.sure || t('sure');
    button.dataset.wuiSure = '';
    button.replaceChildren(question);
    if (name !== null) button.setAttribute('aria-label', `${name}: ${question}`);
    asked = performance.now();
    timer = setTimeout(back, 4000);
  };
  const held = (event) => event.repeat && (event.key === 'Enter' || event.key === ' ') && refuse(event);
  button.setAttribute('aria-live', 'polite');
  button.addEventListener('click', click, true);
  button.addEventListener('keydown', held, true);
  return () => {
    back();
    button.removeEventListener('click', click, true);
    button.removeEventListener('keydown', held, true);
  };
}
