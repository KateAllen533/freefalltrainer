// Where the jump plane is: the takeoff and climb, jump run, and flying on after you leave.
import { cfg } from './config.js';
import { windAt } from './wind.js';
import { pat } from './canopy.js';
import { EXIT_SPEED } from './physics.js';

// Runway ends in feet east and north of the landing target, measured from the aerial photo.
export const RUNWAY = [
  [-1082, 357],
  [1126, -1479],
];
export const ROLL = 9; // seconds on the runway
export const CLIMB = 62; // seconds from leaving the ground to jump run, sped up from about 15 minutes
export const JUMP_RUN = 14; // seconds of level flight before the exit spot, in real time
export const RIDE = ROLL + CLIMB + JUMP_RUN;

const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => k * k * (3 - 2 * k);

/** Ground velocity on jump run: into the wind at exit speed, carried by the wind up there. */
export function runVelocity() {
  const w = windAt(cfg.exit);
  return [Math.sin(pat.L) * EXIT_SPEED + w[0], Math.cos(pat.L) * EXIT_SPEED + w[1]];
}

/** The plane on jump run, t seconds after passing the exit spot (negative is before it). */
export function jumpRun(t) {
  const [vx, vy] = runVelocity();
  return { x: pat.exit[0] + vx * t, y: pat.exit[1] + vy * t, h: cfg.exit, hd: pat.L, pitch: 0.03, bank: 0 };
}

let route = null;
/** Lays out the climb: off the runway into the wind, round the drop zone, and onto jump run. */
export function planRide() {
  let [a, b] = RUNWAY;
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const along = ((b[0] - a[0]) * Math.sin(pat.L) + (b[1] - a[1]) * Math.cos(pat.L)) / length;
  if (along < 0) [a, b] = [b, a];
  const u = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  const at = (d, h) => [a[0] + u[0] * d, a[1] + u[1] * d, h];
  const lift = at(length * 0.55, 0);
  const join = jumpRun(-JUMP_RUN);
  const back = (d) => [join.x - Math.sin(pat.L) * d, join.y - Math.cos(pat.L) * d];
  const points = [at(length * 0.35, 0), lift, at(length * 1.6, 420), at(9000, 1700)];
  // A wide climbing turn from the departure heading round to a point behind jump run.
  const from = points[3];
  const [ex, ey] = back(15000);
  const start = Math.atan2(from[0], from[1]);
  let sweep = Math.atan2(ex, ey) - start;
  while (sweep < Math.PI * 1.2) sweep += Math.PI * 2;
  const r0 = Math.hypot(from[0], from[1]);
  const r1 = Math.hypot(ex, ey);
  const steps = Math.max(5, Math.round(sweep / 0.6));
  for (let i = 1; i < steps; i++) {
    const k = i / steps;
    const angle = start + sweep * k;
    const r = lerp(r0, r1, k) + 5000 * Math.sin(Math.PI * k);
    points.push([Math.sin(angle) * r, Math.cos(angle) * r, lerp(1700, cfg.exit * 0.97, k)]);
  }
  points.push(
    [ex, ey, cfg.exit],
    [...back(6000), cfg.exit],
    [join.x, join.y, cfg.exit],
    [...back(-3000), cfg.exit],
  );
  // Walk the smooth curve once so time can be spread evenly along it.
  const curve = [];
  for (let i = 1; i < points.length - 2; i++)
    for (let k = 0; k < 24; k++)
      curve.push(spline(points[i - 1], points[i], points[i + 1], points[i + 2], k / 24));
  curve.push(points[points.length - 2]);
  const dist = [0];
  for (let i = 1; i < curve.length; i++)
    dist.push(dist[i - 1] + Math.hypot(curve[i][0] - curve[i - 1][0], curve[i][1] - curve[i - 1][1]));
  route = { start: a, lift, u, hd: Math.atan2(u[0], u[1]), curve, dist, total: dist[dist.length - 1] };
}

const spline = (p0, p1, p2, p3, t) =>
  p1.map(
    (_, i) =>
      0.5 *
      (2 * p1[i] +
        (p2[i] - p0[i]) * t +
        (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t * t +
        (3 * p1[i] - p0[i] - 3 * p2[i] + p3[i]) * t ** 3),
  );

function onCurve(d) {
  const { curve, dist } = route;
  let i = 1;
  while (i < dist.length - 1 && dist[i] < d) i++;
  const k = Math.max(0, Math.min(1, (d - dist[i - 1]) / (dist[i] - dist[i - 1] || 1)));
  return curve[i].map((v, j) => lerp(curve[i - 1][j], v, k));
}

/** The plane t seconds after the takeoff roll starts. Becomes jump run for the last stretch. */
export function ride(t) {
  if (t >= ROLL + CLIMB) return jumpRun(t - RIDE);
  const { start, lift, u, hd, total } = route;
  if (t < ROLL) {
    const k = (t / ROLL) ** 2;
    return {
      x: lerp(start[0] + u[0] * 90, lift[0], k),
      y: lerp(start[1] + u[1] * 90, lift[1], k),
      h: 0,
      hd,
      pitch: 0,
      bank: 0,
    };
  }
  // Speeds up off the runway and slows into jump run.
  const k = (t - ROLL) / CLIMB;
  const pace = (x) => 0.55 * smooth(x) + 0.45 * x;
  const d = pace(k) * total;
  const p = onCurve(d);
  const heading = (q) => {
    const a = onCurve(Math.max(0, q - 1000));
    const b = onCurve(Math.min(total, q + 1000));
    return Math.atan2(b[0] - a[0], b[1] - a[1]);
  };
  const h0 = heading(d);
  const turn = heading(Math.min(total, d + 1500)) - heading(Math.max(0, d - 1500));
  const ends = Math.min(1, k * 14, (1 - k) * 14);
  return {
    x: p[0],
    y: p[1],
    h: Math.max(0, p[2]),
    hd: h0,
    pitch: 0.03 + 0.13 * ends,
    bank: 0.5 * Math.tanh(Math.atan2(Math.sin(turn), Math.cos(turn)) * 2) * ends,
  };
}
