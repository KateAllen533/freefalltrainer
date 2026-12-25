import { $ } from './util.js';

let ac, gain, filt;
export let snd = true;
export function hush() {
  try {
    speechSynthesis.cancel();
  } catch {}
}
export function call(text, n) {
  if (!snd) return;
  try {
    for (let i = 0; i < n; i++) {
      const o = ac.createOscillator(),
        g = ac.createGain(),
        t = ac.currentTime + i * 0.22;
      o.type = 'square';
      o.frequency.value = n > 1 ? 1250 : 880;
      g.gain.setValueAtTime(0.16, t);
      g.gain.setValueAtTime(0, t + 0.13);
      o.connect(g).connect(ac.destination);
      o.start(t);
      o.stop(t + 0.15);
    }
  } catch {}
  try {
    hush();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = 1.1;
    speechSynthesis.speak(u);
  } catch {}
}
let lock = null;
export async function awake(on) {
  try {
    if (on) lock = await navigator.wakeLock.request('screen');
    else {
      lock?.release();
      lock = null;
    }
  } catch {}
}
export function sound(on) {
  snd = on;
  $('snd').textContent = 'Sound: ' + (on ? 'on' : 'off');
  if (!on) hush();
  $('snd').setAttribute('aria-pressed', on);
  try {
    if (on && !ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const b = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate),
        d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = ac.createBufferSource();
      s.buffer = b;
      s.loop = true;
      filt = ac.createBiquadFilter();
      filt.type = 'lowpass';
      gain = ac.createGain();
      gain.gain.value = 0;
      s.connect(filt).connect(gain).connect(ac.destination);
      s.start();
    }
    if (ac && on) ac.resume();
  } catch {}
}
export function wind(v) {
  if (!gain) return;
  const k = Math.min(1, v / 176);
  gain.gain.setTargetAtTime(snd ? 0.18 * k * k : 0, ac.currentTime, 0.12);
  filt.frequency.setTargetAtTime(250 + 1500 * k, ac.currentTime, 0.12);
}

let motor;
/** Turboprop drone. level 0 to 1, open is how far the door is up. */
export function engine(level, open = 0) {
  if (!ac || (!motor && !level)) return;
  if (!motor) {
    const mix = ac.createGain();
    const soft = ac.createBiquadFilter();
    soft.type = 'lowpass';
    mix.gain.value = 0;
    for (const [type, hz, amount] of [
      ['sawtooth', 79, 0.5],
      ['sawtooth', 80.3, 0.5],
      ['triangle', 158, 0.35],
      ['sine', 39.6, 0.8],
    ]) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type;
      o.frequency.value = hz;
      g.gain.value = amount;
      o.connect(g).connect(soft);
      o.start();
    }
    soft.connect(mix).connect(ac.destination);
    motor = { mix, soft };
  }
  motor.mix.gain.setTargetAtTime(snd ? 0.07 * level : 0, ac.currentTime, 0.25);
  motor.soft.frequency.setTargetAtTime(260 + 900 * open, ac.currentTime, 0.2);
}
