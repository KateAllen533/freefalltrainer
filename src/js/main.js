import {
  run,
  done,
  mode,
  setMode,
  idle,
  start,
  look,
  wave,
  pull,
  inp,
  canopyOnly,
  finish,
  logs,
  clearLog,
  lobby,
  takeoff,
  skipClimb,
} from './sim.js';
import { snd, sound, hush, awake } from './audio.js';
import { realistic, resize, setRealistic } from './view.js';
import { trace } from './charts.js';
import { fill, windUI, build } from './settings.js';
import { ask } from './quiz.js';
import { $ } from './util.js';

for (const i of document.querySelectorAll('[name=mode]')) i.onchange = () => setMode(i.value);
$('exit').onclick = start;
$('conly').onclick = canopyOnly;
$('again').onclick = () => {
  const o = done?.only;
  o ? canopyOnly() : start();
};
$('back').onclick = () => {
  idle();
  $('exit').focus({ preventScroll: true });
};
$('clear').onclick = clearLog;
$('snd').onclick = () => sound(!snd);
const ck = $('check');
ck.addEventListener('pointerdown', (e) => {
  try {
    ck.setPointerCapture(e.pointerId);
  } catch {}
  look(true);
});
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'])
  ck.addEventListener(n, () => look(false));
ck.addEventListener('contextmenu', (e) => e.preventDefault());
$('wave').addEventListener('pointerdown', wave);
$('pull').addEventListener('pointerdown', pull);
$('wave').onclick = wave;
$('pull').onclick = pull;
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && run) awake(true);
});
addEventListener('keydown', (e) => {
  if (!run || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === ' ') {
    if (mode === 'watch' || run.c) return;
    if (document.activeElement === $('pull') || document.activeElement === $('wave')) return;
    e.preventDefault();
    if (!e.repeat) look(true);
  } else if (run.c) return;
  else if (k === 'w') wave();
  else if (k === 'p' && mode !== 'watch') pull();
});
for (const [id, k] of [
  ['tl', 'l'],
  ['tf', 'f'],
  ['tr', 'r'],
]) {
  const b = $(id),
    set = (v) => {
      if (!run?.c) return;
      if (v) run.auto = false;
      inp[k] = v;
      b.classList.toggle('on', v);
    };
  b.addEventListener('pointerdown', (e) => {
    try {
      b.setPointerCapture(e.pointerId);
    } catch {}
    set(true);
  });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'])
    b.addEventListener(n, () => set(false));
  b.addEventListener('contextmenu', (e) => e.preventDefault());
  const key = { l: 'ArrowLeft', r: 'ArrowRight', f: 'ArrowDown' }[k];
  addEventListener('keydown', (e) => {
    if (e.key === key && run?.c) {
      e.preventDefault();
      set(true);
    }
  });
  addEventListener('keyup', (e) => {
    if (e.key === key) set(false);
  });
}
addEventListener('blur', () => {
  inp.l = inp.r = inp.f = false;
});
$('spd').onclick = () => {
  if (run?.c) {
    run.sp = run.sp === 4 ? 1 : 4;
    $('spd').textContent = `Speed: ${run.sp}×`;
  }
};
$('endc').onclick = () => {
  hush();
  if (run) finish();
};
$('stop').onclick = () => {
  hush();
  awake(false);
  idle();
  $('exit').focus({ preventScroll: true });
};
addEventListener('keyup', (e) => {
  if (e.key === ' ') look(false);
});
const ro = new ResizeObserver(() => {
  resize();
  if (!run && !done) lobby();
  if (done && !$('debrief').hidden) trace(done);
});
$('ride').onclick = takeoff;
$('skip').onclick = skipClimb;
for (const i of document.querySelectorAll('[name=view]')) {
  i.checked = (i.value === 'real') === realistic;
  i.onchange = () => {
    if (run) return;
    setRealistic(i.value === 'real');
    idle();
  };
}
setRealistic(realistic);
fill();
windUI();
build();
ask();
logs();
ro.observe($('stage'));

// Offline use at the drop zone. Skipped in the single-file copy, which has no server.
if ('serviceWorker' in navigator && location.protocol.startsWith('http'))
  navigator.serviceWorker.register('sw.js').catch(() => {});
