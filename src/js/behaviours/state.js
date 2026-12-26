/**
 * data-wui="state" on <output data-kind="leak" data-value="false">Kitchen sink</output>: an icon, a word and a colour for each
 * state, never the colour alone. Known kinds: motion, contact, leak, smoke, gas, tamper, vibration, tilt, occupied, light, power, lock, alarm,
 * jam, online, button. Others with data-states="true:Running:play:success; false:Stopped:stop:neutral" (value:word:icon:tone).
 * data-since="2026-12-26T10:00" adds how long ago it changed; a live change sets it by itself. "danger" states are announced at once.
 */
import { h } from '../shared/dom.js';
import { shows } from '../shared/shown.js';
import { ago } from '../shared/ago.js';
import { t } from '../shared/text.js';

const KINDS = {
  motion: ['motion', 'sMotion:motion:warning', 'sQuiet:motion:neutral'], contact: ['door', 'sOpen:door:warning', 'sClosed:door:success'], leak: ['drop', 'sWet:drop:danger', 'sDry:drop:success'],
  smoke: ['smoke', 'sSmoke:smoke:danger', 'sClear:smoke:success'], gas: ['cloud', 'sGas:cloud:danger', 'sClear:cloud:success'], tamper: ['shield', 'sTampered:warning:danger', 'sNormal:shield:success'],
  vibration: ['vibrate', 'sVibration:vibrate:warning', 'sQuiet:vibrate:neutral'], tilt: ['window', 'sTilted:window:warning', 'sUpright:window:success'], occupied: ['users', 'sOccupied:users:info', 'sEmpty:users:neutral'],
  light: ['bulb', 'sOn:bulb:warning', 'sOff:bulb:neutral'], power: ['power', 'sOn:power:success', 'sOff:power:neutral'], lock: ['lock', 'sLocked:lock:success', 'sUnlocked:unlock:warning'], alarm: ['siren', 'sAlarm:siren:danger', 'sCalm:siren:success'],
  jam: ['lock', 'sJammed:warning:danger', 'sNormal:lock:success'], online: ['wifi', 'sOnline:wifi:success', 'sOffline:wifi:danger'], button: ['hand', 'sPressed:hand:info', 'sReleased:hand:neutral']
};
/** 'true', 'false' or null: a sensor that says nothing is not a sensor that says all is well. */
const truth = (value) => (/^(true|on|1|yes)$/i.test(value) ? 'true' : /^(false|off|0|no)$/i.test(value) ? 'false' : null);

function states(element) {
  const { kind, states: own } = element.dataset;
  if (own) return own.split(';').map((one) => one.split(':').map((part) => part.trim())).filter(([value]) => value).map(([value, word = value, icon, tone = 'neutral']) => ({ value, word, icon, tone }));
  const [, on, off] = KINDS[kind] || KINDS.power;
  return [on, off].map((one, i) => { const [word, icon, tone] = one.split(':'); return { value: String(i === 0), word: t(word), icon, tone }; });
}

export function start(element) {
  const all = states(element);
  const find = (value) => all.find((one) => one.value === String(value)) || (['true', 'false'].includes(all[0].value) ? all.find((one) => one.value === truth(String(value))) : null) || { value, word: ['', 'null', 'unknown', 'undefined'].includes(String(value)) ? t('unknown') : String(value), icon: 'info', tone: 'neutral' };
  const since = h('time', {});
  const clock = ago(since);
  const alarm = h('span', { class: 'wui-sr', role: 'alert' });
  const undo = shows(element, 'wui-state', (value, before, { name, box }) => {
    const now = find(value);
    if (before !== undefined && before !== value) element.dataset.since = new Date().toISOString();
    element.dataset.tone = now.tone;
    box.className = `wui-shown wui-${now.tone}`;
    box.replaceChildren(h('i', { class: `wui-icon-${now.icon || 'info'}`, 'aria-hidden': 'true' }), h('span', {}, name), h('strong', {}, now.word), since);
    clock.set(element.dataset.since);
    if (now.tone === 'danger' && before !== undefined) alarm.textContent = `${name}: ${now.word}`;
    else alarm.textContent = '';
  });
  element.after(alarm);
  return () => {
    clock.stop();
    alarm.remove();
    undo();
  };
}
