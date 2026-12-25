import { cfg } from './config.js';
import { $, fmt, r50 } from './util.js';

const pol = (r, a) => {
  const t = ((a - 90) * Math.PI) / 180;
  return [(200 + r * Math.cos(t)).toFixed(1), (215 + r * Math.sin(t)).toFixed(1)];
};
const arc = (r, a, b) => `M${pol(r, a)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${pol(r, b)}`;
export function face(id, hand) {
  let s = '<svg viewBox="0 0 400 430" role="img" aria-label="Wrist altimeter">';
  if (hand)
    s += `<path d="M96 330 L20 640 H380 L304 330Z" fill="#2a5fc0"/><path d="M232 330 L262 640 H380 L304 330Z" fill="#1d4694"/><path d="M90 338Q200 372 310 338L318 372Q200 408 82 372Z" fill="#0c2136"/>
  ${[82, 143, 204, 265].map((x, i) => `<rect x="${x}" y="${[22, 4, 6, 26][i]}" width="54" height="130" rx="26" fill="#27323e"/><rect x="${x + 8}" y="${[30, 12, 14, 34][i]}" width="12" height="60" rx="6" fill="#465565"/>`).join('')}
  <path d="M62 150Q62 82 130 82H280Q340 82 340 150V270Q340 352 268 352H132Q62 352 62 270Z" fill="#27323e"/><path d="M330 150Q392 160 384 226Q376 276 330 282Z" fill="#1d2630"/>`;
  if (cfg.face === 'lcd' && hand)
    s += `<rect x="58" y="118" width="284" height="194" rx="34" fill="#10161c"/><rect x="58" y="118" width="284" height="184" rx="34" fill="#39444f"/><rect x="80" y="142" width="240" height="136" rx="14" fill="#d6e2cf"/><text id="${id}-lcd" x="200" y="232" text-anchor="middle" font-size="72" font-weight="700" fill="#10161c" style="font-variant-numeric:tabular-nums"></text><text x="200" y="264" text-anchor="middle" font-size="20" font-weight="600" fill="#10161c">feet</text>`;
  else {
    s += `<circle cx="200" cy="223" r="164" fill="#0b1016"/><circle cx="200" cy="215" r="164" fill="#4a5763"/><circle cx="200" cy="215" r="152" fill="#0f151b"/><circle cx="200" cy="215" r="146" fill="#fbfcfa"/>`;
    const k = 360 / 12000;
    s += `<path d="${arc(134, 0, cfg.deck * k)}" stroke="#e0301b" stroke-width="22" fill="none"/><path d="${arc(134, cfg.deck * k, cfg.pull * k)}" stroke="#ffc91f" stroke-width="22" fill="none"/>`;
    for (let i = 0; i < 48; i++) {
      const b = i % 4 === 0;
      s += `<path d="M${pol(145, i * 7.5)}L${pol(b ? 120 : i % 2 ? 134 : 127, i * 7.5)}" stroke="#10161c" stroke-width="${b ? 5 : 2.5}"/>`;
    }
    for (let i = 0; i < 12; i++) {
      const [x, y] = pol(98, i * 30);
      s += `<text x="${x}" y="${+y + 12}" text-anchor="middle" font-size="34" font-weight="700" fill="#10161c">${i}</text>`;
    }
    s += `<text x="200" y="272" text-anchor="middle" font-size="15" font-weight="600" fill="#10161c">×1,000 ft</text><g id="${id}-ndl"><path d="M194 245L196 100L200 84L204 100L206 245Z" fill="#e0301b"/><path d="M200 84L204 100L206 245H200Z" fill="#a51f0f"/></g><circle cx="200" cy="215" r="15" fill="#10161c"/><circle cx="197" cy="211" r="5" fill="#5b6772"/>`;
  }
  return s + '</svg>';
}
export function setAlt(id, a) {
  a = Math.max(0, a);
  const n = $(id + '-ndl'),
    l = $(id + '-lcd');
  if (n) n.setAttribute('transform', `rotate(${(a * 0.03).toFixed(2)} 200 215)`);
  if (l) {
    const t = fmt(r50(a));
    if (l.textContent !== t) l.textContent = t;
  }
}
