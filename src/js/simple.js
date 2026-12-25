// The simple drawn view, for devices that cannot run the realistic one. Also owns the camera.
import { WV } from './wind.js';
import { $ } from './util.js';

const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const cv = $('sky'),
  cx = cv.getContext('2d');
let W = 1,
  H = 1,
  D = 1;
let CP = 1,
  SP = 0,
  F = 1,
  CY = 1,
  cs = 1,
  sn = 0;
// Camera: position, heading, downward tilt, horizon height, bank and sideways sway.
export const cam = { x: 0, y: 0, yaw: 0, pitch: 0.6, hs: 0.26, roll: 0, sway: 0 };
export const setCam = (c) => Object.assign(cam, { pitch: 0.6, hs: 0.26, roll: 0, sway: 0 }, c);
const hash = (i, j, k = 0) => {
  let n = Math.imul(i + 977, 374761393) ^ Math.imul(j + 331, 668265263) ^ Math.imul(k + 17, 2147483647);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
const P = (X, Y, Z, h) => {
  const z = Z - h,
    d = Y * CP - z * SP,
    u = Y * SP + z * CP;
  return [W / 2 + cam.sway + (F * X) / d, CY - (F * u) / d, d];
};
const COL = [
    [88, 138, 62],
    [116, 158, 72],
    [142, 170, 84],
    [70, 118, 58],
    [186, 170, 108],
    [164, 142, 96],
    [98, 150, 92],
    [60, 104, 52],
  ],
  HAZE = [186, 216, 238];
let eye = 1;
const loc = (X, Y) => {
  const a = X - cam.x,
    b = Y - cam.y;
  return [a * cs - b * sn, a * sn + b * cs];
};
const PW = (X, Y, Z) => {
  const l = loc(X, Y);
  return P(l[0], l[1], Z, eye);
};
function poly(pts, f) {
  // world [x,y,z?], clipped to the near plane
  const n = Math.max(1, eye * 0.08),
    v = pts.map((p) => {
      const l = loc(p[0], p[1]),
        z = (p[2] || 0) - eye;
      return [l[0], l[1] * SP + z * CP, l[1] * CP - z * SP];
    }),
    o = [];
  for (let i = 0; i < v.length; i++) {
    const a = v[i],
      b = v[(i + 1) % v.length];
    if (a[2] >= n) o.push(a);
    if (a[2] >= n !== b[2] >= n) {
      const t = (n - a[2]) / (b[2] - a[2]);
      o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, n]);
    }
  }
  if (o.length < 3) return;
  cx.fillStyle = f;
  cx.beginPath();
  o.forEach((p, i) =>
    cx[i ? 'lineTo' : 'moveTo'](W / 2 + cam.sway + (F * p[0]) / p[2], CY - (F * p[1]) / p[2]),
  );
  cx.fill();
}
const rect = (x, y, w, l, f, z = 0) =>
  poly(
    [
      [x, y, z],
      [x + w, y, z],
      [x + w, y + l, z],
      [x, y + l, z],
    ],
    f,
  );
const disc = (x, y, r, f) =>
  poly(
    [...Array(28)].map((_, i) => [x + r * Math.cos(i * 0.2244), y + r * Math.sin(i * 0.2244)]),
    f,
  );
function shed(x, y, w, l, z, top, a, b) {
  const S = [
    [[x, y], [x + w, y], b],
    [[x, y + l], [x + w, y + l], b],
    [[x, y], [x, y + l], a],
    [[x + w, y], [x + w, y + l], a],
  ];
  S.sort((p, q) => {
    const d = (t) => Math.hypot((t[0][0] + t[1][0]) / 2 - cam.x, (t[0][1] + t[1][1]) / 2 - cam.y);
    return d(q) - d(p);
  });
  for (const [p, q, c] of S)
    poly(
      [
        [...p, 0],
        [...q, 0],
        [...q, z],
        [...p, z],
      ],
      c,
    );
  if (eye > z) rect(x, y, w, l, top, z);
}
const tone = (c, d) => {
  const m = Math.min(0.93, 1 - Math.exp(-d / 62000));
  return `rgb(${c.map((v, i) => Math.round(v + (HAZE[i] - v) * m))})`;
};
const puff = document.createElement('canvas');
puff.width = 256;
puff.height = 128;
{
  const p = puff.getContext('2d');
  for (let i = 0; i < 26; i++) {
    const a = hash(i, 3),
      b = hash(i, 5),
      x = 34 + a * 188,
      r = 15 + 26 * (1 - Math.abs(a - 0.5) * 1.7) * (0.6 + b * 0.5),
      y = 84 - b * 34 * (1 - Math.abs(a - 0.5) * 1.6);
    const g = p.createRadialGradient(x - r * 0.2, y - r * 0.3, 1, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,.95)');
    g.addColorStop(0.65, 'rgba(244,249,254,.75)');
    g.addColorStop(1, 'rgba(226,238,248,0)');
    p.fillStyle = g;
    p.fillRect(0, 0, 256, 128);
  }
}
const clouds = [...Array(16)]
  .map((_, i) => ({
    x: (hash(i, 1) - 0.5) * 70000,
    y: 15000 + hash(i, 2) * 50000,
    z: 4200 + hash(i, 4) * 4200,
    r: 1700 + hash(i, 6) * 2800,
  }))
  .sort((a, b) => b.y - a.y);
const bits = [...Array(calm ? 0 : 46)].map((_, i) => ({
  x: (hash(i, 8) - 0.5) * 60,
  y: 6 + hash(i, 9) * 46,
  z: hash(i, 10) * 70 - 50,
}));
export function draw(h, v, dt, warn, run) {
  cx.setTransform(D, 0, 0, D, 0, 0);
  eye = h = Math.max(h + 5.5, 5.5);
  CP = Math.cos(cam.pitch);
  SP = Math.sin(cam.pitch);
  cs = Math.cos(cam.yaw);
  sn = Math.sin(cam.yaw);
  if (cam.roll) {
    cx.translate(W / 2, H / 2);
    cx.rotate(cam.roll);
    cx.translate(-W / 2, -H / 2);
  }
  F = 0.86 * Math.max(H, W * 0.62);
  const hy = H * cam.hs;
  CY = hy + F * Math.tan(cam.pitch);
  const M = Math.abs(cam.roll) * Math.max(W, H) * 0.6 + 2,
    g = cx.createLinearGradient(0, 0, 0, hy);
  g.addColorStop(0, '#1c68b8');
  g.addColorStop(1, '#a9d3f1');
  cx.fillStyle = g;
  cx.fillRect(-M, -M, W + 2 * M, hy + M + 1);
  const gg = cx.createLinearGradient(0, hy, 0, H);
  gg.addColorStop(0, `rgb(${HAZE})`);
  gg.addColorStop(0.16, tone(COL[1], 60000));
  gg.addColorStop(0.4, '#7fa66f');
  gg.addColorStop(1, '#567f45');
  cx.fillStyle = gg;
  cx.fillRect(-M, hy, W + 2 * M, H - hy + M);
  const S = 2640,
    far = Math.min(78000, h * 9 + 16000),
    half = (W / 2 + M + 40) / F,
    i0 = Math.floor((cam.x - far) / S),
    i1 = Math.floor((cam.x + far) / S),
    j0 = Math.floor((cam.y - far) / S),
    j1 = Math.floor((cam.y + far) / S);
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const x0 = i * S,
        y0 = j * S,
        l = loc(x0 + S / 2, y0 + S / 2);
      if (l[1] < -S || l[1] > far) continue;
      const d = l[1] * CP + h * SP;
      if (Math.abs(l[0]) > (Math.max(d, 0) + S) * half + S) continue;
      const d0 = Math.max(d, 1),
        near = d0 < 16000 && h < 11000,
        c = COL[(hash(i, j) * 8) | 0],
        m = near ? 1 + ((hash(i, j, 2) * 4) | 0) : 1,
        up = hash(i, j, 3) > 0.5,
        wood = hash(i, j, 4) > 0.86;
      for (let q = 0; q < m; q++) {
        const a = q / m,
          b = (q + 1) / m,
          cc = wood ? COL[7] : q ? COL[(hash(i, j, q + 6) * 8) | 0] : c,
          X0 = x0 + (up ? a * S : 0) + 14,
          X1 = x0 + (up ? b * S : S) - 14,
          Y0 = y0 + (up ? 0 : a * S) + 14,
          Y1 = y0 + (up ? S : b * S) - 14;
        poly(
          [
            [X0, Y0],
            [X1, Y0],
            [X1, Y1],
            [X0, Y1],
          ],
          tone(cc, d0),
        );
      }
      if (near && d0 < 9000) {
        const t = wood ? 26 : 5;
        for (let q = 0; q < t; q++) {
          const tx = x0 + hash(i, j, q + 20) * S,
            ty = y0 + hash(i, j, q + 60) * S;
          if (tx > -1100 && tx < 2300 && ty > -1600 && ty < 5000) continue;
          const p = PW(tx, ty, 18),
            r = (F * 30) / p[2];
          if (p[2] > 20 && r > 0.6) {
            cx.fillStyle = '#2f5228';
            cx.beginPath();
            cx.ellipse(p[0], p[1] + r * 0.25, r, r * 0.8, 0, 0, 7);
            cx.fill();
            if (r > 3) {
              cx.fillStyle = '#4a7a3c';
              cx.beginPath();
              cx.ellipse(p[0] - r * 0.2, p[1] - r * 0.1, r * 0.7, r * 0.55, 0, 0, 7);
              cx.fill();
            }
          }
        }
      }
    }
  const R = 'rgba(223,227,220,.8)';
  for (const X of [-7920, 5280]) rect(X, cam.y - far, 34, far * 2, R);
  for (const Y of [-10560, 7920]) rect(cam.x - far, Y, far * 2, 34, R);
  // airfield: the target is 0,0
  rect(-1000, -1500, 3200, 6300, '#8fb765');
  rect(1180, -1000, 130, 5400, '#5d656c');
  for (let k = 0; k < 14; k++) rect(1239, -850 + k * 370, 12, 180, '#f4f6f5');
  rect(940, -400, 190, 900, '#7c858c');
  disc(0, 0, 190, '#e8d9a8');
  disc(0, 0, 60, '#f6f3e6');
  disc(0, 0, 12, '#f04a2c');
  if (h < 260) {
    // grass gives the last feet some scale
    cx.globalAlpha = Math.min(1, (260 - h) / 160);
    const G0 = 9,
      R0 = Math.min(17, (8 + h / 12) | 0),
      a = Math.round(cam.x / G0),
      b = Math.round(cam.y / G0);
    for (let i = -R0; i <= R0; i++)
      for (let j = -R0; j <= R0; j++) {
        const gx = (a + i + hash(a + i, b + j, 7)) * G0,
          gy = (b + j + hash(a + i, b + j, 9)) * G0,
          l = loc(gx, gy);
        if (l[1] < 1) continue;
        const p = P(l[0], l[1], 0, h),
          t = P(l[0], l[1], 0.9, h);
        if (p[2] < 1.5) continue;
        const sand = gx * gx + gy * gy < 190 * 190;
        cx.strokeStyle = sand ? '#b9a56c' : '#5c8a3c';
        cx.lineWidth = Math.min(4, Math.max(1, (F * 0.25) / p[2]));
        cx.beginPath();
        cx.moveTo(p[0], p[1]);
        cx.lineTo(t[0], sand ? p[1] - 1 : t[1]);
        cx.stroke();
      }
    cx.globalAlpha = 1;
  }
  for (const y of [430, 160, -110]) shed(690, y, 220, 170, 38, '#e9edf0', '#aab6c0', '#c3cdd5');
  {
    // windsock
    const w = WV[0],
      k = Math.hypot(...w),
      u = k > 1 ? [w[0] / k, w[1] / k] : [0, 0],
      el = k > 1 ? (1 - Math.min(1, k / 22)) * 1.2 : 1.5,
      B = [-240, 120],
      top = PW(B[0], B[1], 36),
      ft = PW(B[0], B[1], 0),
      e = PW(B[0] + u[0] * 26 * Math.cos(el), B[1] + u[1] * 26 * Math.cos(el), 36 - 26 * Math.sin(el));
    if (top[2] > 8 && ft[2] > 8 && e[2] > 8 && h < 3500) {
      const q = F / top[2];
      cx.strokeStyle = '#f3f6f8';
      cx.lineWidth = Math.max(1, q * 0.8);
      cx.beginPath();
      cx.moveTo(ft[0], ft[1]);
      cx.lineTo(top[0], top[1]);
      cx.stroke();
      const a = Math.atan2(e[1] - top[1], e[0] - top[0]) + 1.571,
        r1 = q * 3.4,
        r2 = q * 1.6;
      cx.fillStyle = '#f04a2c';
      cx.beginPath();
      cx.moveTo(top[0] + Math.cos(a) * r1, top[1] + Math.sin(a) * r1);
      cx.lineTo(e[0] + Math.cos(a) * r2, e[1] + Math.sin(a) * r2);
      cx.lineTo(e[0] - Math.cos(a) * r2, e[1] - Math.sin(a) * r2);
      cx.lineTo(top[0] - Math.cos(a) * r1, top[1] - Math.sin(a) * r1);
      cx.fill();
    }
  }
  const hz = cx.createLinearGradient(0, hy - H * 0.05, 0, hy + H * 0.1);
  hz.addColorStop(0, 'rgba(214,234,248,0)');
  hz.addColorStop(0.33, 'rgba(214,234,248,.95)');
  hz.addColorStop(1, 'rgba(200,225,243,0)');
  cx.fillStyle = hz;
  cx.fillRect(-M, hy - H * 0.05, W + 2 * M, H * 0.15);
  for (const c of clouds) {
    const p = PW(c.x, c.y, c.z);
    if (p[2] < 4000) continue;
    const w = (F * 2.4 * c.r) / p[2];
    if (p[0] + w < -M || p[0] - w > W + M) continue;
    cx.globalAlpha = Math.min(0.95, 0.35 + 30000 / (p[2] + 20000));
    cx.drawImage(puff, p[0] - w, p[1] - w * 0.5, w * 2, w * 0.9);
  }
  cx.globalAlpha = 1;
  if (v > 60) {
    cx.strokeStyle = '#fff';
    cx.lineCap = 'round';
    for (const b of bits) {
      b.z += v * dt * 0.55;
      if (b.z > 14) {
        b.z = -60;
        b.x = (Math.random() - 0.5) * 60;
      }
      const p = P(b.x, b.y, b.z, 0),
        q = P(b.x, b.y, b.z - v * 0.028, 0);
      if (p[2] < 4 || q[2] < 4) continue;
      cx.globalAlpha = Math.min(0.42, v / 420) * Math.min(1, p[2] / 16);
      cx.lineWidth = Math.min(3, 60 / p[2]);
      cx.beginPath();
      cx.moveTo(p[0], p[1]);
      cx.lineTo(q[0], q[1]);
      cx.stroke();
    }
    cx.globalAlpha = 1;
  }
  paint(run, warn);
}

/** Risers, toggles and the low-altitude warning, over whichever scene is behind. */
function paint(run, warn) {
  cx.setTransform(D, 0, 0, D, 0, 0);
  if (run) {
    // risers and toggles
    cx.setTransform(D, 0, 0, D, 0, 0);
    const c = W / 2,
      sp = Math.min(W * 0.4, 250);
    for (const [d, b] of [
      [-1, run.bl],
      [1, run.br],
    ]) {
      const x = c + d * sp,
        y = H * 0.24 + b * H * 0.17;
      cx.lineCap = 'round';
      cx.strokeStyle = '#0c2136';
      cx.lineWidth = 12;
      cx.beginPath();
      cx.moveTo(x - d * 46, -10);
      cx.lineTo(x + d * 34, H * 0.5);
      cx.stroke();
      cx.strokeStyle = '#f3f6f8';
      cx.lineWidth = 2;
      cx.beginPath();
      cx.moveTo(x - d * 60, -10);
      cx.lineTo(x - d * 12, y);
      cx.stroke();
      cx.fillStyle = '#27323e';
      cx.beginPath();
      cx.roundRect(x - d * 12 - 17, y + 2, 34, 38, 13);
      cx.fill();
      cx.strokeStyle = '#ffd23f';
      cx.lineWidth = 7;
      cx.beginPath();
      cx.moveTo(x - d * 12 - 13, y + 8);
      cx.lineTo(x - d * 12 + 13, y + 8);
      cx.stroke();
    }
  }
  if (warn) {
    cx.fillStyle = 'rgba(201,42,23,.42)';
    cx.fillRect(0, 0, W, H);
  }
}
export function overlay(run, warn) {
  cx.setTransform(D, 0, 0, D, 0, 0);
  cx.clearRect(0, 0, W, H);
  paint(run, warn);
}
/** Match the canvas to its box. Changing the size clears it, so the caller redraws. */
export function resize() {
  const r = cv.getBoundingClientRect();
  D = Math.min(2, devicePixelRatio || 1);
  W = r.width || 1;
  H = r.height || 1;
  cv.width = W * D;
  cv.height = H * D;
}
