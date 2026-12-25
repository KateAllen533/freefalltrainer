import { cfg, WIND_LIMIT } from './config.js';
import { winds, windAt } from './wind.js';
import { step, freefallCall } from './physics.js';
import { pat, fly, canopy, auto, canopyCall, SK } from './canopy.js';
import { setAlt } from './altimeter.js';
import { cam, setCam, draw, realistic } from './view.js';
import { jumpRun, planRide, ride, runVelocity, ROLL, CLIMB, JUMP_RUN, RIDE } from './flight.js';
import { snd, sound, call, wind, awake, engine } from './audio.js';
import { chart, trace } from './charts.js';
import { $, fmt, r50, load, save, norm, MPH } from './util.js';

const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const NAMES = { watch: 'Watch', glance: 'Check and pull', fail: 'May stick' };
const TXT = {
  watch: () =>
    `Do the drill with your body. It calls the pull at ${fmt(cfg.pull)} ft, then flies the canopy to landing. Press a toggle to take over.`,
  glance: () =>
    `No cues. Raise your wrist to check, aim for every 3 seconds, lock on at ${fmt(cfg.lock)} ft, wave off and pull at ${fmt(cfg.pull)} ft.`,
  fail: () =>
    `Same jump, but the altimeter may stop moving at any point. If the reading can't be trusted, pull.`,
};

export let run = null,
  done = null,
  mode = 'watch';
export const setMode = (m) => {
  mode = m;
  $('modetxt').textContent = TXT[mode]();
};
let last = 0,
  log = load('ff-log', []);
if (!Array.isArray(log)) log = [];
const cue = (t, hot) => {
  const c = $('cue');
  if (c.textContent !== t) c.textContent = t;
  c.hidden = !t;
  c.classList.toggle('hot', !!hot);
};
const show = (n) => {
  for (const k of ['ready', 'keys', 'stopbox', 'fly', 'debrief']) $(k).hidden = k !== n;
};
export function idle() {
  run = null;
  done = null;
  show('ready');
  $('stage').classList.remove('away', 'free', 'canopy', 'aboard', 'leaving');
  $('map').hidden = true;
  setCam({ x: pat.exit[0], y: pat.exit[1], yaw: pat.yaw, pitch: 0.6, hs: 0.26, roll: 0 });
  cue(
    cfg.face === 'dial' && cfg.exit > 12000
      ? `At the door, ${fmt(cfg.exit)} ft. The needle is past one full turn.`
      : `At the door, ${fmt(cfg.exit)} ft`,
  );
  $('modetxt').textContent = TXT[mode]();
  setAlt('a', cfg.exit);
  wind(0);
  engine(0);
  lobby();
}

/* ---------- waiting in the door ---------- */
const LOOP = 22; // seconds of jump run shown while you wait, starting before the exit spot
let door = null;
let onScreen = true;
new IntersectionObserver(([e]) => {
  onScreen = e.isIntersecting;
  if (onScreen && !run && !done) lobby();
}).observe($('stage'));
/** The plane keeps flying jump run behind the menu until you leave. */
export function lobby() {
  if (door) return;
  door = { t: 0, last: performance.now() };
  requestAnimationFrame(wait);
}
function wait(now) {
  if (run || done || !onScreen) return void (door = null);
  const dt = Math.min(0.25, Math.max(0, (now - door.last) / 1000));
  door.last = now;
  if (!calm && !document.hidden) door.t = (door.t + dt) % LOOP;
  door.pose = jumpRun(door.t - LOOP + 6);
  $('stage').style.setProperty('--dip', calm ? 0 : Math.max(0, 1 - Math.min(door.t, LOOP - door.t) / 0.45));
  draw(cfg.exit, 0, dt, false, null, { pose: door.pose, open: 1, since: null });
  if (calm || !realistic) door = null;
  else requestAnimationFrame(wait);
}
export function start() {
  // Leave from wherever the plane is right now.
  const pose = run?.pose || door?.pose || jumpRun(0);
  run = null;
  done = null;
  $('stage').style.setProperty('--dip', 0);
  $('map').hidden = true;
  $('stage').classList.remove('canopy');
  setCam({ x: pat.exit[0], y: pat.exit[1], yaw: pat.yaw, pitch: 0.6, hs: 0.26, roll: 0 });
  run = {
    x: pose.x,
    y: pose.y,
    hd: pose.hd,
    jet: { from: pose, open: 1 },
    h: cfg.exit,
    v: 0,
    t: 0,
    pts: [[0, cfg.exit]],
    checks: [],
    pulled: null,
    wave: null,
    look: false,
    lookAt: 0,
    stuck: null,
    stickAt: null,
    seen: 0,
    know: null,
  };
  if (mode === 'fail' && Math.random() < 0.65)
    run.stickAt = r50(cfg.pull + 500 + Math.random() * Math.max(0, cfg.exit - 2000 - cfg.pull - 500));
  $('skip').hidden = true;
  const free = mode === 'watch';
  show(free ? 'stopbox' : 'keys');
  $('stage').classList.toggle('free', free);
  $('wave').setAttribute('aria-pressed', false);
  if (snd) sound(true);
  awake(true);
  $('stage').classList.toggle('away', !free);
  cue('Freefall');
  last = performance.now();
  $(free ? 'stop' : 'check').focus({ preventScroll: true });
  requestAnimationFrame(tick);
}
export function look(on) {
  if (!run || mode === 'watch' || run.pulled != null) return;
  if (on && !run.look) {
    run.look = true;
    run.lookAt = run.t;
    run.checks.push([run.t, run.h]);
    if (run.stuck != null && ++run.seen === 2 && run.know == null) run.know = run.t;
    $('stage').classList.remove('away');
  }
  run.held = on;
}
export function wave() {
  if (run && mode !== 'watch' && run.pulled == null && run.wave == null) {
    run.wave = [run.t, run.h];
    $('wave').setAttribute('aria-pressed', true);
  }
}
export function pull() {
  if (!run || run.pulled != null) return;
  run.pulled = run.t;
  run.pullH = run.h;
  run.look = false;
  $('stage').classList.remove('away');
  $('keys').hidden = true;
  cue(mode === 'watch' ? 'Canopy opening. Count, then check it.' : 'Pulled. Arch, count, check canopy.');
}
function tick(now) {
  if (!run) return;
  let dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  if (document.hidden) dt = 0;
  if (run.c) return glide(run, dt);
  for (let k = dt; k > 0; k -= 0.02) step(run, Math.min(0.02, k));
  const r = run;
  if (r.t - r.pts[r.pts.length - 1][0] > 0.4) r.pts.push([r.t, r.h]);
  if (r.stickAt && r.stuck == null && r.h <= r.stickAt) r.stuck = r.stickAt;
  if (r.look && !r.held && r.t - r.lookAt > 0.9) {
    r.look = false;
    $('stage').classList.add('away');
  }
  if (r.look && r.stuck != null && r.know == null && r.t - r.lookAt > 1.5) r.know = r.t;
  setAlt('a', r.stuck != null && r.pulled == null ? r.stuck : r.h);
  const low = r.pulled == null && r.h < cfg.deck;
  if (r.pulled == null) {
    if (mode === 'watch') {
      const say = freefallCall(r.h);
      if (say === 'pull') {
        if (r.called == null) {
          r.called = r.t;
          cue(`${fmt(cfg.pull)} ft. Wave off. Pull!`, true);
          call('Wave off. Pull!', 3);
        } else if (r.t - r.called > 3) pull();
      } else if (say === 'lock') {
        if (!r.locked) {
          r.locked = true;
          cue(`${fmt(cfg.lock)} ft. Lock on.`);
          call('Lock on', 1);
        }
      } else cue('Freefall');
    } else if (low) cue(`Below ${fmt(cfg.deck)} ft. Pull.`, true);
    else cue(r.t < 1.6 ? 'Exit' : '');
  }
  cam.sway = calm ? 0 : Math.sin(r.t * 1.3) * 5 * Math.min(1, r.v / 120);
  cam.x = r.x;
  cam.y = r.y;
  if (r.pulled != null) {
    const k = Math.min(1, Math.max(0, (r.t - r.pulled - 1.5) / 3.5));
    cam.pitch = 0.6 - 0.22 * k;
    cam.hs = 0.26 + 0.12 * k;
  }
  let jet = null;
  if (r.t < 14) {
    const [vx, vy] = runVelocity();
    const p = r.jet.from;
    jet = { pose: { ...p, x: p.x + vx * r.t, y: p.y + vy * r.t }, open: 1, since: calm ? 9 : r.t };
  }
  $('stage').classList.toggle('leaving', r.t < 3.1 && realistic && !calm);
  engine(Math.max(0, 1 - r.t / 3), 1);
  draw(r.h, r.v, dt, low, null, jet);
  wind(r.v);
  if (r.pulled == null && r.h < 1500) return finish();
  if (r.pulled != null && r.t - r.pulled > 5.5) under(r);
  requestAnimationFrame(tick);
}
/* ---------- takeoff and climb ---------- */
export function takeoff() {
  if (run) return;
  done = null;
  planRide();
  run = { ride: 0, said: {}, pose: ride(0) };
  $('map').hidden = true;
  $('stage').classList.remove('canopy', 'away', 'free');
  $('stage').classList.add('aboard');
  $('stage').style.setProperty('--dip', 0);
  show('stopbox');
  $('skip').hidden = false;
  if (snd) sound(true);
  awake(true);
  last = performance.now();
  requestAnimationFrame(aboard);
}
/** Jump ahead to the door opening. */
export function skipClimb() {
  if (run?.ride != null) run.ride = Math.max(run.ride, ROLL + CLIMB);
}
function aboard(now) {
  if (run?.ride == null) return;
  const r = run;
  const dt = document.hidden ? 0 : Math.min(0.25, (now - last) / 1000);
  last = now;
  r.ride += dt;
  const p = (r.pose = ride(Math.min(r.ride, RIDE)));
  const left = RIDE - r.ride;
  const open = left < JUMP_RUN ? Math.min(1, (JUMP_RUN - left) / 2) : 0;
  const tell = (k, text, voice, beeps, hot) => say(r, { k, text, voice: voice || text, beeps, hot });
  if (r.ride < ROLL) tell('roll', 'Takeoff');
  else if (left > JUMP_RUN) {
    if (p.h < 5000) tell('up', 'Climbing, sped up');
    else if (p.h < 10000) tell('five', 'Passing 5,000 ft. Check your altimeter.');
    else
      tell(
        'ten',
        'Passing 10,000 ft. Gear check: handles, straps, altimeter.',
        'Passing ten thousand. Gear check',
      );
  } else {
    $('skip').hidden = true;
    if (left > 9) tell('door', 'Jump run. Door open.', 'Door');
    else if (left > 3.6) tell('spot', 'Look down and check the spot.', 'Check the spot');
    else if (left > 2.4) tell('ready', 'Ready');
    else if (left > 1.2) tell('set', 'Set');
    else tell('arch', 'Arch!', 'Arch!', 1, true);
  }
  setAlt('a', p.h);
  engine(r.ride < ROLL ? 0.5 + r.ride / (ROLL * 2) : 1, open);
  wind(open * 70);
  cam.x = p.x;
  cam.y = p.y;
  cam.yaw = p.hd;
  draw(p.h, 0, dt, false, null, { pose: p, open, since: null });
  if (left <= 0) {
    $('stage').classList.remove('aboard');
    return start();
  }
  requestAnimationFrame(aboard);
}

/* ---------- canopy ---------- */
export const inp = { l: false, r: false, f: false };
function under(r) {
  r.openT = r.t;
  r.openH = r.h;
  r.c = canopy(r.x, r.y, r.h, cam.yaw);
  r.ct = 0;
  r.leg = 0;
  r.said = {};
  r.path = [[r.x, r.y]];
  r.sp = r.sp || 4;
  r.auto = mode === 'watch';
  r.bl = r.br = 0;
  r.view = null;
  inp.l = inp.r = inp.f = false;
  r.check = r.h > cfg.deck + 800;
  show('fly');
  $('stage').classList.remove('away', 'free');
  $('stage').classList.add('canopy');
  $('map').hidden = false;
  $('spd').textContent = `Speed: ${r.sp}×`;
}
export function canopyOnly() {
  if (run) return;
  done = null;
  const h = Math.max(1500, cfg.pull - 1100);
  setCam({ x: pat.open[0], y: pat.open[1], yaw: pat.yaw, pitch: 0.38, hs: 0.38, roll: 0 });
  run = {
    only: true,
    x: pat.open[0],
    y: pat.open[1],
    h,
    v: SK,
    t: 0,
    pts: [[0, h]],
    checks: [],
    pulled: 0,
    pullH: null,
    wave: null,
    stuck: null,
  };
  if (snd) sound(true);
  awake(true);
  under(run);
  last = performance.now();
  requestAnimationFrame(tick);
}
function say(r, m) {
  if (r.said[m.k]) return;
  r.said[m.k] = 1;
  cue(m.text, m.hot);
  call(m.voice, m.beeps || 1);
}
function glide(r, dt) {
  const c = r.c,
    live = (r.ct < 16 && r.check) || c.h < 1100,
    mul = live ? 1 : r.sp;
  const g = c.h < 800 ? 1 + (calm ? 0 : 0.12) * Math.sin(r.ct * 0.9) * Math.sin(r.ct * 0.37 + 1) : 1;
  for (let k = dt * mul; k > 0; k -= 0.02) {
    const q = Math.min(0.02, k);
    r.ct += q;
    r.t += q;
    let i;
    if (r.auto) {
      i =
        r.check && r.ct < 16
          ? {
              turn: r.ct > 8 && r.ct < 10.15 ? 1 : r.ct > 12 && r.ct < 14.15 ? -1 : 0,
              flare: r.ct > 4.6 && r.ct < 6.8,
            }
          : auto(r, c);
    } else i = { turn: (inp.r ? 1 : 0) - (inp.l ? 1 : 0), flare: inp.f || (inp.l && inp.r) };
    r.in = i;
    fly(c, i, q, g);
    if (c.h <= 0) {
      c.h = 0;
      break;
    }
  }
  const b = r.in.flare ? 1 : 0,
    e = Math.min(1, dt * 9),
    t = r.in.turn || 0;
  r.bl += (Math.max(b, -t * 0.7) - r.bl) * e;
  r.br += (Math.max(b, t * 0.7) - r.br) * e;
  const lp = r.path[r.path.length - 1];
  if (Math.hypot(c.x - lp[0], c.y - lp[1]) > 60) r.path.push([c.x, c.y]);
  say(r, canopyCall(c.h, r.ct, r.check));
  r.h = c.h;
  setAlt('a', c.h);
  cam.x = c.x;
  cam.y = c.y;
  cam.yaw = c.hd;
  const k = Math.min(1, dt * 2);
  cam.pitch += ((c.h < 300 ? 0.27 : 0.38) - cam.pitch) * k;
  cam.hs += ((c.h < 300 ? 0.4 : 0.38) - cam.hs) * k;
  cam.roll = calm
    ? 0
    : -c.tr * 0.24 + (c.h < 800 ? Math.sin(r.ct * 2.1) * Math.sin(r.ct * 0.8) * 0.0022 * winds[0][1] : 0);
  engine(0);
  draw(c.h, 0, dt, false, r);
  wind(38 + c.gs * 0.3);
  if (!r.mt || performance.now() - r.mt > 120 || c.h === 0) {
    r.mt = performance.now();
    chart($('mini'), r, false);
    const w = windAt(c.h),
      s = Math.hypot(...w) / MPH,
      d = ((Math.atan2(-w[0], -w[1]) * 180) / Math.PI + 360) % 360;
    $('maptxt').innerHTML =
      `Wind ${s.toFixed(0)} mph from ${Math.round(d / 5) * 5 || 360}°<br>Over ground ${(c.gs / MPH).toFixed(0)} mph<br>${r.auto ? 'Flying itself' : 'You have the toggles'}`;
  }
  if (c.h <= 0) {
    r.land = {
      d: Math.hypot(c.x, c.y),
      vz: c.vz,
      tr: Math.abs(c.tr),
      off: (Math.abs(norm(c.hd - pat.L)) * 180) / Math.PI,
    };
    return finish();
  }
  requestAnimationFrame(tick);
}
function landed(r) {
  const l = r.land,
    f = [];
  if (!l) return null;
  const hard = l.vz >= 13,
    firm = l.vz >= 8,
    turn = l.tr > 0.25;
  let v,
    good = false,
    w;
  if (turn) {
    v = 'Landed in a turn';
    w = 'Keep the wing level below 300 ft. A level downwind landing beats a low turn.';
  } else if (hard) {
    v = r.c.fl > 3 ? 'Flared too high' : 'Hard landing, no flare';
    w =
      r.c.fl > 3
        ? 'The canopy ran out of lift before the ground. Hold the toggles where they are and finish the flare lower.'
        : 'Start the flare when your feet are about twice your height above the ground.';
  } else if (firm) {
    v = 'Firm landing';
    w = 'The flare was a little late or not finished.';
  } else {
    good = l.d < 330;
    v = `Soft landing, ${fmt(l.d)} ft from the target`;
    w = l.d < 330 ? '' : 'Watch the map and adjust where you start downwind.';
  }
  if (winds[0][1] >= 5 && l.off > 60) w += ` You landed ${Math.round(l.off)}° off the wind.`;
  if (winds[0][1] > WIND_LIMIT) w += " This wind is over USPA's 14 mph limit for solo students.";
  f.push(
    [fmt(l.d) + ' ft', 'from the target'],
    [l.vz.toFixed(0) + ' ft/s', 'touchdown sink'],
    [(r.c.gs / MPH).toFixed(0) + ' mph', 'ground speed'],
  );
  return { v, w: w.trim(), good, bad: turn || hard, f };
}
export function finish() {
  const r = run;
  cam.sway = 0;
  wind(0);
  engine(0);
  awake(false);
  const L = landed(r);
  $('map').hidden = true;
  if (mode === 'watch' || r.only) {
    if (!L) {
      idle();
      $('exit').focus({ preventScroll: true });
      return;
    }
    run = null;
    done = r;
    cue('');
    $('stage').classList.add('away');
    r.ground = true;
    $('verdict').textContent = L.v;
    $('verdict').className = 'num ' + (L.good ? 'good' : L.bad ? 'bad' : '');
    $('why').textContent = L.w || 'Straight in, wing level, into the wind.';
    facts(L.f);
    show('debrief');
    trace(r);
    $('verdict').focus({ preventScroll: true });
    return;
  }
  $('trace').removeAttribute('viewBox');
  run = null;
  done = r;
  cue('');
  $('stage').classList.add('away');
  const p = r.pullH == null ? null : r50(r.pullH),
    off = p == null ? null : p - cfg.pull,
    end = r.pulled ?? r.t;
  let gap = null;
  if (mode !== 'watch') {
    const t = [0, ...r.checks.map((c) => c[0]), end];
    gap = 0;
    for (let i = 1; i < t.length; i++) gap = Math.max(gap, t[i] - t[i - 1]);
  }
  let v,
    w,
    good = false;
  const caught = r.stuck != null;
  if (p == null) {
    v = 'No pull';
    w =
      `You passed your ${fmt(cfg.deck)} ft decision altitude still in freefall.` +
      (caught ? ` The altimeter had stopped at ${fmt(r.stuck)} ft.` : '');
  } else if (p < cfg.deck) {
    v = `Pulled at ${fmt(r50(p))} ft, below decision altitude`;
    w = caught
      ? `The altimeter had stopped at ${fmt(r.stuck)} ft. A reading that does not change means pull.`
      : 'Start locking on earlier and keep your eyes on it until you pull.';
  } else if (caught) {
    good = p >= cfg.pull - 1000;
    v = `Pulled at ${fmt(r50(p))} ft with a dead altimeter`;
    w =
      `It stopped at ${fmt(r.stuck)} ft. ` +
      (r.know == null
        ? 'You pulled before you had seen the frozen reading twice.'
        : `You pulled ${(r.pulled - r.know).toFixed(1)} s after the frozen reading was there to see.`);
  } else if (off > 300) {
    v = `${fmt(r50(off))} ft early`;
    w = `You pulled at ${fmt(r50(p))} ft. High is the safe side, but the plan was ${fmt(cfg.pull)} ft.`;
  } else if (off >= -500) {
    good = true;
    v = 'On altitude';
    w = `You pulled at ${fmt(r50(p))} ft against a plan of ${fmt(cfg.pull)} ft.`;
  } else if (off >= -1000) {
    v = `${fmt(r50(-off))} ft late`;
    w = `Pulled at ${fmt(r50(p))} ft, inside USPA's 1,000 ft allowance but late.`;
  } else {
    v = `${fmt(r50(-off))} ft low`;
    w = `Pulled at ${fmt(r50(p))} ft, outside USPA's 1,000 ft allowance.`;
  }
  if (p != null && r.wave == null) w += ' No wave-off.';
  $('verdict').textContent = v;
  $('verdict').className = 'num ' + (good ? 'good' : p == null || p < cfg.pull - 1000 ? 'bad' : '');
  $('why').textContent = w;
  const f = [[end.toFixed(0) + ' s', 'in freefall']];
  if (gap != null)
    f.push([String(r.checks.length), 'altimeter checks'], [gap.toFixed(1) + ' s', 'longest gap, goal 3 s']);
  else
    f.push(
      [r.wave ? fmt(r50(r.wave[1])) + ' ft' : 'None', 'wave-off'],
      [p == null ? 'None' : fmt(r50(r.openH ?? r.h)) + ' ft', 'under canopy'],
    );
  if (L) {
    f.push(...L.f);
    $('why').textContent += ` ${L.v}. ${L.w}`;
  }
  facts(f);
  show('debrief');
  trace(r);
  $('verdict').focus({ preventScroll: true });
  log.unshift({
    m: NAMES[mode] + (caught ? ' (stuck)' : ''),
    p: p == null ? null : r50(p),
    o: p == null ? null : r50(off),
    g: gap == null ? null : +gap.toFixed(1),
  });
  log = log.slice(0, 20);
  save('ff-log', log);
  logs();
}
function facts(f) {
  $('facts').innerHTML = f.map(([a, b]) => `<div><b class="num">${a}</b><span>${b}</span></div>`).join('');
}
export function logs() {
  const n = log.length;
  $('log').hidden = !n;
  $('clear').hidden = !n;
  $('nolog').hidden = !!n;
  const b = $('log').tBodies[0];
  b.textContent = '';
  for (const l of log) {
    const tr = b.insertRow();
    for (const t of [
      l.m,
      l.p == null ? 'No pull' : fmt(l.p) + ' ft',
      l.o == null ? 'n/a' : (l.o > 0 ? '+' : '') + fmt(l.o) + ' ft',
      l.g == null ? 'n/a' : l.g + ' s',
    ])
      tr.insertCell().textContent = t;
  }
}

export function clearLog() {
  log = [];
  save('ff-log', log);
  logs();
}
