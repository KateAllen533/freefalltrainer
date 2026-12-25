import { cfg, setCfg, validate, KEYS, DEF, WIND_LIMIT } from './config.js';
import { winds, LV, PRE, preset, setWinds } from './wind.js';
import { timeTo } from './physics.js';
import { plan } from './canopy.js';
import { face } from './altimeter.js';
import { quizDraw } from './quiz.js';
import { run, idle } from './sim.js';
import { $, fmt } from './util.js';

function times() {
  const [a, b, c, d, e] = timeTo([cfg.exit - 1000, cfg.lock, cfg.pull, cfg.deck, 0]);
  const R = [
      [`Exit to ${fmt(cfg.exit - 1000)} ft`, a],
      [`Then to lock-on, ${fmt(cfg.lock)} ft`, b - a],
      [`Lock-on to pull, ${fmt(cfg.pull)} ft`, c - b],
      [`Pull to decision, ${fmt(cfg.deck)} ft`, d - c, 1],
      [`Decision to ground`, e - d],
    ],
    m = Math.max(...R.map((r) => r[1]));
  $('timeh').textContent = `Miss your pull and you reach decision altitude in ${Math.round(d - c)} seconds`;
  $('time').innerHTML = R.map(
    ([n, t, k]) =>
      `<div${k ? ' class="key"' : ''}><span>${n}</span><i style="width:${((t / m) * 100).toFixed(1)}%"></i><b class="num">${t.toFixed(t < 10 ? 1 : 0)} s</b></div>`,
  ).join('');
}
export function fill() {
  for (const k of KEYS) $('c-' + k).value = cfg[k];
}
export function windUI() {
  const now = winds[0][1],
    std = PRE[now] && preset(now).every((w, i) => w[1] === winds[i][1]);
  for (const i of document.querySelectorAll('[name=wind]')) i.checked = !!std && +i.value === now;
  const t = $('windtxt');
  t.textContent =
    `${std ? '' : 'Your winds. '}Surface ${now} mph, ${winds[1][1]} at 3,000 ft, ${winds[2][1]} at 6,000 ft.` +
    (now > WIND_LIMIT
      ? " Over USPA's 14 mph limit for solo students."
      : now === WIND_LIMIT
        ? " That is USPA's limit for solo students."
        : '');
  t.style.color = now > WIND_LIMIT ? 'var(--red)' : '';
  LV.forEach((_, i) => {
    for (const [k, j] of [
      ['d', 0],
      ['s', 1],
    ]) {
      const e = $(`w-${k}${i}`);
      if (document.activeElement !== e) e.value = winds[i][j];
    }
    $('w-a' + i).setAttribute('transform', `rotate(${winds[i][0] + 180} 18 18)`);
    $('w-b' + i).style.width = Math.min(100, (winds[i][1] / 60) * 100) + '%';
  });
}
function applyWinds(w) {
  if (run) return;
  setWinds(w);
  windUI();
  plan();
  idle();
}
$('wt').innerHTML =
  '<div class="hd"><span class="hd">Altitude</span><span></span><span class="hd">From, degrees</span><span class="hd">Speed, mph</span><span class="hd"></span></div>' +
  LV.map(
    (h, i) =>
      `<div><b>${h ? fmt(h) + ' ft' : 'Surface'}</b><svg viewBox="0 0 36 36" aria-hidden="true"><path id="w-a${i}" d="M18 32V6M10 14L18 5L26 14" fill="none" stroke="var(--ink)" stroke-width="3.5"/></svg><input id="w-d${i}" type="number" inputmode="numeric" min="0" max="360" step="10" aria-label="Direction at ${h} ft"><input id="w-s${i}" type="number" inputmode="numeric" min="0" max="${i ? 90 : 30}" aria-label="Speed at ${h} ft"><i id="w-b${i}"></i></div>`,
  ).join('');
$('wt').addEventListener('change', (e) => {
  const m = /^w-([ds])(\d)$/.exec(e.target.id);
  if (!m) return;
  const i = +m[2],
    n = winds.map((w) => [...w]),
    max = m[1] === 'd' ? 360 : i ? 90 : 30,
    v = Math.max(0, Math.min(max, Math.round(+e.target.value || 0)));
  n[i][m[1] === 'd' ? 0 : 1] = v;
  e.target.value = v;
  applyWinds(n);
});
for (const i of document.querySelectorAll('[name=wind]')) i.onchange = () => applyWinds(preset(+i.value));
export function build() {
  plan();
  $('arm').innerHTML = face('a', true);
  times();
  quizDraw();
  if (!run) idle();
}
function change() {
  const n = {};
  for (const k of KEYS) n[k] = k === 'face' ? $('c-face').value : +$('c-' + k).value;
  const e = validate(n);
  $('err').textContent = e;
  $('err').hidden = !e;
  if (e || run) return;
  setCfg(n);
  build();
}
for (const k of KEYS) $('c-' + k).addEventListener('change', change);
$('reset').onclick = () => {
  if (run) return;
  setCfg(DEF);
  fill();
  change();
};
