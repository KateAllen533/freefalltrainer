import { load, save, MPH } from './util.js';

// Each level is [direction the wind comes from in degrees, speed in mph].
export const LV = [0, 3000, 6000, 9000, 12000];
export const PRE = {
  0: [0, 5, 8, 10, 15],
  5: [5, 10, 14, 18, 22],
  10: [10, 18, 24, 28, 35],
  14: [14, 24, 30, 36, 45],
  20: [20, 32, 38, 45, 55],
};
export const preset = (k) => PRE[k].map((v, i) => [180 + i * 10, v]);
export let winds = load('ff-wind', null);
if (
  !Array.isArray(winds) ||
  winds.length !== 5 ||
  !winds.every((w) => Array.isArray(w) && w.every(Number.isFinite))
)
  winds = preset(5);
const vec = ([d, v]) => {
  const a = (d * Math.PI) / 180;
  return [-v * MPH * Math.sin(a), -v * MPH * Math.cos(a)];
};
export let WV = winds.map(vec);
export const windAt = (h) => {
  const k = Math.max(0, Math.min(3.9999, h / 3000)),
    i = k | 0,
    f = k - i;
  return [0, 1].map((j) => WV[i][j] * (1 - f) + WV[i + 1][j] * f);
};
export function setWinds(w) {
  winds = w;
  WV = winds.map(vec);
  save('ff-wind', winds);
}
