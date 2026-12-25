import { face, setAlt } from './altimeter.js';
import { $, fmt } from './util.js';

let q = null,
  streak = 0;
export function quizDraw() {
  $('quizdial').innerHTML = face('q', false);
  if (q) setAlt('q', q.a);
}
export function ask() {
  const a = (1 + Math.floor(Math.random() * 23)) * 500;
  const s = new Set([a]);
  const pool = [a + 1000, a - 1000, a + 500, a - 500, 12000 - a, a + 2000]
    .filter((x) => x > 0 && x < 12000 && x !== a)
    .sort(() => Math.random() - 0.5);
  for (const x of pool) if (s.size < 4) s.add(x);
  q = { a, t: performance.now() };
  setAlt('q', a);
  $('opts').innerHTML = [...s]
    .sort((x, y) => x - y)
    .map((x) => `<button data-v="${x}">${fmt(x)} ft</button>`)
    .join('');
}
$('opts').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b || q.done) return;
  q.done = true;
  const ok = +b.dataset.v === q.a,
    s = ((performance.now() - q.t) / 1000).toFixed(1);
  b.classList.add(ok ? 'right' : 'wrong');
  if (!ok) $('opts').querySelector(`[data-v="${q.a}"]`).classList.add('right');
  streak = ok ? streak + 1 : 0;
  $('qmsg').textContent = ok
    ? streak === 1
      ? `Correct in ${s} s.`
      : `Correct in ${s} s. ${streak} in a row.`
    : `That was ${fmt(q.a)} ft.`;
  setTimeout(ask, ok ? 700 : 1700);
};
