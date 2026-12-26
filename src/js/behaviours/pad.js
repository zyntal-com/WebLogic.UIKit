/**
 * data-wui="pad" on an empty <div data-name="tv">: up, down, left, right and OK, as on a remote. data-keys="back home menu" adds
 * keys below. Holding a direction repeats it. Sends "wui:key" with detail.what, and to data-to. data-wui="transport" is previous, play and next;
 * its data-value="true" (or live value) says whether it plays.
 */
import { h } from '../shared/dom.js';
import { report } from '../shared/report.js';
import { t } from '../shared/text.js';
import { classes } from '../shared/wrap.js';

export function start(box) {
  const transport = box.dataset.wui === 'transport';
  const undo = classes(box, transport ? 'wui-transport' : 'wui-pad');
  if (!box.hasAttribute('role')) box.setAttribute('role', 'group');
  let timer = 0;
  let repeated = false;
  const stopIt = () => {
    clearTimeout(timer);
    timer = 0;
  };
  const press = (what) => report(box, 'key', what);
  const button = (what, icon, text, { repeat = false, word } = {}) => {
    const one = h('button', { type: 'button', 'data-what': what, class: icon ? `wui-icon-${icon}` : null, 'aria-label': word ? null : text }, word || null);
    one.addEventListener('click', () => {
      if (!repeated) press(one.dataset.what);
      repeated = false;
    });
    if (repeat) {
      one.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return;
        repeated = false;
        const again = () => {
          repeated = true;
          press(what);
          timer = setTimeout(again, 140);
        };
        stopIt();
        timer = setTimeout(again, 450);
      });
      for (const type of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) one.addEventListener(type, stopIt);
    }
    return one;
  };
  if (transport) {
    const play = button('play', 'play', t('play'));
    box.append(button('previous', 'previous', t('previousOne')), play, button('next', 'next', t('nextOne')));
    box.dataset.wuiDraws = '';
    const draw = () => {
      const on = ['true', '1', 'on'].includes(String(box.dataset.wuiValue ?? box.dataset.value));
      play.dataset.what = on ? 'pause' : 'play';
      play.className = `wui-icon-${on ? 'pause' : 'play'}`;
      play.setAttribute('aria-label', t(on ? 'pause' : 'play'));
    };
    draw();
    const observer = new MutationObserver(draw);
    observer.observe(box, { attributes: true, attributeFilter: ['data-value', 'data-wui-value'] });
    return () => {
      observer.disconnect();
      box.replaceChildren();
      undo();
    };
  }
  const cross = h('div', { class: 'wui-pad-cross' }, button('up', 'up', t('upKey'), { repeat: true }), button('left', 'left', t('leftKey'), { repeat: true }), button('ok', null, 'OK', { word: 'OK' }), button('right', 'right', t('rightKey'), { repeat: true }), button('down', 'down', t('downKey'), { repeat: true }));
  const more = (box.dataset.keys || '').split(' ').filter(Boolean);
  const icons = { back: 'left', home: 'home', menu: 'menu', power: 'power', mute: 'volume', play: 'play', pause: 'pause', next: 'next', previous: 'previous', search: 'search', settings: 'settings' };
  const row = more.length ? h('div', { class: 'wui-pad-row' }, more.map((key) => button(key, icons[key], t(`key_${key}`) || key, icons[key] ? {} : { word: key }))) : null;
  box.append(cross, ...(row ? [row] : []));
  const keys = (event) => {
    const what = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[event.key];
    if (!what || !cross.contains(event.target)) return;
    event.preventDefault();
    cross.querySelector(`[data-what="${what}"]`).focus();
    press(what);
  };
  box.addEventListener('keydown', keys);
  return () => {
    stopIt();
    box.removeEventListener('keydown', keys);
    box.replaceChildren();
    undo();
  };
}
