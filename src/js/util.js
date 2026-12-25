export const $ = (id) => document.getElementById(id);
export const fmt = (n) => Math.round(n).toLocaleString('en-US');
export const r50 = (n) => Math.round(n / 50) * 50;
export const norm = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const clamp = (v, m) => Math.max(-m, Math.min(m, v));
export const MPH = 1.46667; // feet per second in 1 mph
// Browser storage can be missing or blocked, so every read and write is optional.
export const load = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d;
  } catch {
    return d;
  }
};
export const save = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};
