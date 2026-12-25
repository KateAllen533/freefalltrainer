import { cfg } from './config.js';
import { windAt } from './wind.js';
import { MPH } from './util.js';

// Freefall with drag tuned to the chosen fall speed; the canopy opens over a few seconds after the pull.
const G = 32.17;
export const EXIT_SPEED = 143.5; // ft/s, 85 knots, a Twin Otter on jump run
export const vt = () => cfg.mph * MPH;
export const step = (s, dt) => {
  // s:{h,v}
  if (s.pulled == null || s.t - s.pulled < 2) s.v += G * (1 - (s.v / vt()) ** 2) * dt;
  else s.v += ((22 - s.v) / 1.1) * dt;
  s.h -= s.v * dt;
  s.t += dt;
  if (s.x != null) {
    const w = windAt(s.h);
    // The plane's forward speed bleeds off over the first few seconds: the hill.
    const k = s.hd == null ? 0 : EXIT_SPEED * Math.exp(-s.t / 3.5);
    s.x += (w[0] + k * Math.sin(s.hd || 0)) * dt;
    s.y += (w[1] + k * Math.cos(s.hd || 0)) * dt;
  }
};
export function timeTo(list) {
  const s = { h: cfg.exit, v: 0, t: 0 },
    o = [];
  for (const a of list) {
    while (s.h > a) step(s, 0.02);
    o.push(s.t);
  }
  return o;
}

/** The hands-free call for an altitude: 'fall', 'lock' or 'pull'. */
export const freefallCall = (h, c = cfg) => (h <= c.pull ? 'pull' : h <= c.lock ? 'lock' : 'fall');
