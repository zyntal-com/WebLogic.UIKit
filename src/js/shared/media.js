/** What the player and the recorder share: times, waveforms and addresses. Nothing here plays or records anything by itself. */
import { fromDisk } from './url.js';
import { svg } from './wrap.js';

/** 83.4 -> "1:23", 3723 -> "1:02:03". Unknown times are dashes. */
export function clock(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '–:––';
  const whole = Math.floor(seconds);
  const [h, m, s] = [Math.floor(whole / 3600), Math.floor((whole % 3600) / 60), whole % 60];
  const two = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

/** An address a player may load: a web page's, never "javascript:" or "data:". */
export function webAddress(href) {
  try {
    const url = new URL(href, document.baseURI);
    return url.protocol === 'http:' || url.protocol === 'https:' || fromDisk(url.href) ? url.href : null;
  } catch {
    return null;
  }
}

/** The loudest moment of each of `count` slices, 0 to 1, over all channels. */
export function peaksOf(buffer, count) {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const step = buffer.length / count;
  const peaks = Array.from({ length: count }, (_, i) => {
    let most = 0;
    const end = Math.min(buffer.length, Math.floor((i + 1) * step) || 1);
    // Every few samples is enough to see the shape, and a long file stays quick.
    const skip = Math.max(1, Math.floor(step / 400));
    for (const data of channels) for (let at = Math.floor(i * step); at < end; at += skip) most = Math.max(most, Math.abs(data[at]));
    return most;
  });
  const top = Math.max(...peaks, 0.05);
  return peaks.map((peak) => peak / top);
}

/** The bytes of a sound file as samples. Needs no permission and makes no sound. */
export async function decodeSound(bytes) {
  const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!Offline) throw new Error('wui: this browser has no Web Audio.');
  return new Offline(1, 1, 44100).decodeAudioData(bytes);
}

/** Bars around a middle line, in a picture as wide as there are bars and 100 high. */
export const barsPath = (peaks) => peaks.map((peak, i) => {
  const half = Math.max(2, Math.min(1, peak) * 48);
  return `M${i + 0.18} ${(50 - half).toFixed(1)}h0.64v${(half * 2).toFixed(1)}h-0.64z`;
}).join('');

/** A waveform: the same bars twice, the second showing how far it has played (--wui-at on an element around it). */
export function wave(count) {
  const flat = barsPath(Array(count).fill(0));
  const [all, done] = [svg('path', { d: flat }), svg('path', { d: flat, class: 'wui-wave-done' })];
  const picture = svg('svg', { viewBox: `0 0 ${count} 100`, preserveAspectRatio: 'none', 'aria-hidden': 'true', class: 'wui-wave' }, all, done);
  return { picture, count, draw(peaks) {
    const d = barsPath(Array.from({ length: count }, (_, i) => peaks[i] ?? 0));
    all.setAttribute('d', d);
    done.setAttribute('d', d);
  } };
}
