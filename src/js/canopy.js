import { cfg, PATTERN } from './config.js';
import { winds, windAt } from './wind.js';
import { step } from './physics.js';
import { clamp, norm, fmt } from './util.js';

const FW = 36.7,
  TR = 0.785;
export const SK = 15; // forward ft/s, sink ft/s, turn rad/s
export const FLARE_AT = 14;
export function fly(c, i, dt, g = 1) {
  // c:{x,y,h,hd,tr,vz,fl,su}
  c.tr += ((i.turn || 0) * TR - c.tr) * Math.min(1, dt * 3.5);
  c.hd += c.tr * dt;
  let sk = SK * (1 + 0.45 * (c.tr / TR) ** 2),
    fw = FW;
  if (i.flare) {
    c.fl += dt;
    c.su = 0;
    if (c.fl < 3.2) {
      const k = Math.min(1, c.fl / 0.35);
      sk = SK + (3.5 - SK) * k;
      fw = FW + (17 - FW) * k;
    } else {
      sk = 25;
      fw = 8;
    }
  } else {
    if (c.fl > 0.4) c.su = 1.3;
    c.fl = 0;
    if (c.su > 0) {
      c.su -= dt;
      sk = 23;
      fw = 42;
    }
  }
  c.vz += (sk - c.vz) * Math.min(1, dt * 5);
  c.fw += (fw - c.fw) * Math.min(1, dt * 3);
  const w = windAt(c.h),
    gx = Math.sin(c.hd) * c.fw + w[0] * g,
    gy = Math.cos(c.hd) * c.fw + w[1] * g;
  c.gs = Math.hypot(gx, gy);
  c.x += gx * dt;
  c.y += gy * dt;
  c.h -= c.vz * dt;
}
export const canopy = (x, y, h, hd) => ({ x, y, h, hd, tr: 0, vz: SK, fw: FW, fl: 0, su: 0, gs: 0 });
const headFor = (t, h) => {
  const w = windAt(h),
    cr = w[0] * Math.cos(t) - w[1] * Math.sin(t);
  return t - Math.asin(clamp(cr / FW, 0.97));
};
const toward = (c, hd) => clamp(norm(hd - c.hd) * 1.6, 1);
export let pat = null;
function legs(c, P) {
  const L = pat.L,
    k = c.h > PATTERN.base ? 0 : c.h > PATTERN.final ? 1 : 2,
    t = [L + Math.PI, L + Math.PI / 2, L][k];
  let tk = t;
  if (P) {
    const a = P[k],
      e = (c.x - a[0]) * Math.cos(t) - (c.y - a[1]) * Math.sin(t);
    tk = t - clamp(e / 260, 0.6);
  }
  return toward(c, headFor(tk, c.h));
}
export function plan() {
  pat = { L: ((winds[0][1] > 0 ? winds[0][0] : winds[1][0]) * Math.PI) / 180 };
  const c = canopy(0, 0, PATTERN.downwind, headFor(pat.L + Math.PI, PATTERN.downwind)),
    m = [];
  while (c.h > 0) {
    if (!m[0] && c.h <= PATTERN.base) m[0] = [c.x, c.y];
    if (!m[1] && c.h <= PATTERN.final) m[1] = [c.x, c.y];
    fly(c, { turn: legs(c), flare: c.h < FLARE_AT }, 0.02);
  }
  const o = [-c.x, -c.y];
  pat.entry = o;
  pat.wp = [
    [m[0][0] + o[0], m[0][1] + o[1]],
    [m[1][0] + o[0], m[1][1] + o[1]],
    [0, 0],
  ];
  // drift(h): how far the wind carries a canopy from h down to 900 ft
  pat.dr = [[0, 0]];
  for (let h = 925, a = [0, 0]; h < 9000; h += 50) {
    const w = windAt(h);
    a = [a[0] + (w[0] * 50) / 16, a[1] + (w[1] * 50) / 16];
    pat.dr.push(a);
  }
  const oh = Math.max(1500, cfg.pull - 1100),
    d = drift(oh);
  pat.open = [o[0] - d[0] * 0.7, o[1] - d[1] * 0.7];
  const f = { h: cfg.exit, v: 0, t: 0, x: 0, y: 0, hd: pat.L };
  while (f.h > oh) step(f, 0.05);
  pat.exit = [pat.open[0] - f.x, pat.open[1] - f.y];
  pat.yaw = Math.atan2(-pat.open[0], -pat.open[1]);
}
export const drift = (h) => pat.dr[Math.max(0, Math.min(pat.dr.length - 1, Math.round((h - 900) / 50)))];
export function auto(r, c) {
  // steer to the holding area, then the pattern
  if (c.h <= PATTERN.downwind) return { turn: legs(c, pat.wp), flare: c.h < FLARE_AT };
  const d = drift(c.h),
    A = [pat.entry[0] - d[0], pat.entry[1] - d[1]];
  if (c.h > 1200) {
    const q = [
      [1, 1],
      [1, -1],
      [-1, -1],
      [-1, 1],
    ][r.leg % 4];
    A[0] += q[0] * 420;
    A[1] += q[1] * 420;
  }
  const X = A[0] - c.x,
    Y = A[1] - c.y,
    D = Math.hypot(X, Y);
  if (c.h > 1200 && D < 130) r.leg++;
  if (c.h < 990 && D < 260) return { turn: toward(c, pat.L + Math.PI) };
  return { turn: D < 90 ? 0.5 : toward(c, Math.atan2(X, Y)) };
}

/** What to say under canopy. h is altitude, t is seconds since opening, check is true while the control check runs. */
export function canopyCall(h, t, check, deck = cfg.deck) {
  if (check && t < 16)
    return t < 4
      ? {
          k: 'a',
          text: 'Check canopy: there, square, steerable?',
          voice: 'Check canopy. There, square, steerable',
        }
      : t < 7.6
        ? { k: 'b', text: 'Control check. Flare fully, then toggles up.', voice: 'Flare' }
        : t < 11.6
          ? { k: 'c', text: 'Turn right 90°, then stop.', voice: 'Turn right' }
          : { k: 'd', text: 'Turn left 90°, then stop.', voice: 'Turn left' };
  if (h > deck)
    return { k: 'e', text: 'Fly to the holding area. Look for traffic.', voice: 'Fly to the holding area' };
  if (h > 2000)
    return {
      k: 'f',
      text: `${fmt(deck)} ft. Decision altitude: canopy safe to land?`,
      voice: 'Decision altitude. Is it safe to land?',
    };
  if (h > PATTERN.downwind)
    return {
      k: 'g',
      text: '2,000 ft. Hold here above 900. Pick your landing area.',
      voice: 'Two thousand. Pick your landing area',
    };
  if (h > PATTERN.base) return { k: 'h', text: '900 ft. Downwind leg.', voice: 'Nine hundred. Downwind' };
  if (h > PATTERN.final) return { k: 'i', text: '600 ft. Turn base.', voice: 'Six hundred. Turn base' };
  if (h > 20)
    return { k: 'j', text: '300 ft. Turn final. Wing level, toggles up.', voice: 'Three hundred. Final' };
  return { k: 'k', text: 'Flare! Feet and knees together.', voice: 'Flare!', beeps: 2, hot: true };
}
