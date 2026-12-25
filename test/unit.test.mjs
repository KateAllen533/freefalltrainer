import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEF, PATTERN, WIND_LIMIT, setCfg, validate } from '../src/js/config.js';
import { step, timeTo, freefallCall } from '../src/js/physics.js';
import { PRE, preset, setWinds, windAt } from '../src/js/wind.js';
import { CLIMB, JUMP_RUN, RIDE, ROLL, jumpRun, planRide, ride } from '../src/js/flight.js';
import { FLARE_AT, auto, canopy, canopyCall, fly, pat, plan } from '../src/js/canopy.js';

const DT = 0.02;

/** Freefall from the door; returns the altitude of the first call of each kind. */
function freefall() {
  const s = { h: DEF.exit, v: 0, t: 0 };
  const first = {};
  while (!first.pull) {
    step(s, DT);
    first[freefallCall(s.h)] ??= s.h;
  }
  return first;
}

/** The same canopy flight the app runs, without the screen. */
function landing({ flare = true } = {}) {
  plan();
  const start = DEF.pull - 1100;
  const c = canopy(...pat.open, start, pat.yaw);
  const r = { leg: 0 };
  const calls = {};
  for (let t = 0; c.h > 0; t += DT) {
    assert.ok(t < 1200, 'the canopy should reach the ground');
    const call = canopyCall(c.h, t, false);
    calls[call.k] ??= c.h;
    const input = auto(r, c);
    fly(c, flare ? input : { ...input, flare: false }, DT);
  }
  return { c, calls, miss: Math.hypot(c.x, c.y) };
}

test('defaults match the USPA Category C numbers', () => {
  assert.deepEqual([DEF.lock, DEF.pull, DEF.deck], [6000, 5500, 2500]);
  assert.deepEqual({ ...PATTERN }, { downwind: 900, base: 600, final: 300 });
  assert.equal(WIND_LIMIT, 14);
  assert.equal(validate(DEF), '');
});

test('unsafe or out-of-order altitudes are refused', () => {
  assert.notEqual(validate({ ...DEF, pull: 2000 }), '');
  assert.notEqual(validate({ ...DEF, deck: 1000 }), '');
  assert.notEqual(validate({ ...DEF, lock: 5000 }), '');
  assert.notEqual(validate({ ...DEF, exit: NaN }), '');
});

test('the pull call comes at 5,500 ft and lock on at 6,000 ft', () => {
  const first = freefall();
  assert.ok(first.lock <= 6000 && first.lock > 5990, `lock on at ${first.lock}`);
  assert.ok(first.pull <= 5500 && first.pull > 5490, `pull at ${first.pull}`);
});

test('the pull call follows a changed setting', () => {
  setCfg({ ...DEF, lock: 5000, pull: 4500 });
  const first = freefall();
  setCfg(DEF);
  assert.ok(first.pull <= 4500 && first.pull > 4490, `pull at ${first.pull}`);
});

test('fall times match the usual rule of thumb', () => {
  const [first, a, b] = timeTo([12500, 9000, 8000]);
  assert.ok(first > 8.5 && first < 11, `first 1,000 ft took ${first}s`);
  assert.ok(b - a > 5.3 && b - a < 6, `1,000 ft at full speed took ${b - a}s`);
});

test('wind blends between levels and blows from the stated direction', () => {
  setWinds([
    [180, 10],
    [180, 20],
    [180, 20],
    [180, 20],
    [180, 20],
  ]);
  const [x, y] = windAt(1500);
  assert.ok(Math.abs(x) < 1e-6);
  assert.ok(Math.abs(y - 15 * 1.46667) < 1e-3, 'a south wind pushes north');
});

for (const speed of Object.keys(PRE).map(Number)) {
  test(`autopilot at ${speed} mph: calls on altitude, soft landing near the target`, () => {
    setWinds(preset(speed));
    const { c, calls, miss } = landing();
    for (const [key, height] of [
      ['f', 2500],
      ['g', 2000],
      ['h', 900],
      ['i', 600],
      ['j', 300],
      ['k', 20],
    ])
      assert.ok(calls[key] <= height && calls[key] > height - 2, `call ${key} came at ${calls[key]}`);
    const limit = speed <= WIND_LIMIT ? 100 : 330;
    assert.ok(miss < limit, `landed ${miss.toFixed(0)} ft away, limit ${limit}`);
    assert.ok(c.vz < 8, `touched down at ${c.vz.toFixed(1)} ft/s`);
  });
}

test('landing without a flare is hard', () => {
  setWinds(preset(5));
  assert.ok(landing({ flare: false }).c.vz >= 13);
  assert.ok(FLARE_AT < 20, 'the flare call comes before the flare');
});

/** Leaves the plane t seconds from the spot, falls to opening, then flies the canopy down. */
function wholeJump(t) {
  plan();
  const from = jumpRun(t);
  const s = { h: from.h, v: 0, t: 0, x: from.x, y: from.y, hd: from.hd };
  while (s.h > DEF.pull - 1100) step(s, DT);
  const c = canopy(s.x, s.y, s.h, pat.yaw);
  const r = { leg: 0 };
  while (c.h > 0) fly(c, auto(r, c), DT);
  return Math.hypot(c.x, c.y);
}

for (const speed of [0, 5, 10, 14])
  test(`leaving early or late still lands near the target at ${speed} mph`, () => {
    setWinds(preset(speed));
    for (const t of [-16, -8, 0, 6]) {
      const miss = wholeJump(t);
      assert.ok(miss < 150, `exit ${t}s from the spot landed ${miss.toFixed(0)} ft away`);
    }
  });

for (const speed of Object.keys(PRE).map(Number))
  test(`the climb at ${speed} mph is one smooth path from the runway to the exit spot`, () => {
    setWinds(preset(speed));
    plan();
    planRide();
    let last = ride(0);
    assert.equal(last.h, 0);
    for (let t = 0.05; t <= RIDE; t += 0.05) {
      const p = ride(t);
      for (const k of ['x', 'y', 'h', 'hd', 'pitch', 'bank'])
        assert.ok(Number.isFinite(p[k]), `${k} at ${t}`);
      const moved = Math.hypot(p.x - last.x, p.y - last.y);
      assert.ok(moved < 220, `jumped ${moved.toFixed(0)} ft at ${t.toFixed(2)}s`);
      assert.ok(p.h > last.h - 30, `dropped at ${t.toFixed(2)}s`);
      const turned = Math.abs(Math.atan2(Math.sin(p.hd - last.hd), Math.cos(p.hd - last.hd)));
      assert.ok(turned < 0.12, `swung ${turned.toFixed(2)} rad at ${t.toFixed(2)}s`);
      assert.ok(Math.abs(p.bank) < 0.8, `banked ${p.bank.toFixed(2)} at ${t.toFixed(2)}s`);
      last = p;
    }
    assert.ok(Math.hypot(last.x - pat.exit[0], last.y - pat.exit[1]) < 20);
    assert.ok(Math.abs(last.h - DEF.exit) < 1);
    assert.equal(ROLL + CLIMB + JUMP_RUN, RIDE);
  });
