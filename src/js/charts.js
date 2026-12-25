import { cfg } from './config.js';
import { winds } from './wind.js';
import { pat } from './canopy.js';
import { $, fmt } from './util.js';

const PHOTOS = [
  ['g1.webp', 120000],
  ['g3.webp', 13500],
];
/** Aerial photos sit under the map once, and only move after that. */
function backdrop(el, V) {
  if (!el.querySelector('.photos')) {
    el.innerHTML = `<g class="photos">${PHOTOS.map(([f, w]) => `<image href="${globalThis.FREEFALL_GROUND?.[f] || 'ground/' + f}" x="${-w / 2}" y="${-w / 2}" width="${w}" height="${w}"/>`).join('')}</g><g class="marks"></g>`;
  }
  el.firstChild.setAttribute('transform', `scale(${V.k}) translate(${-V.x} ${V.y})`);
  return el.lastChild;
}

export function chart(el, r, big) {
  // north-up ground map, framed on you, the pattern and the target
  const c = r.c,
    vb = el.viewBox.baseVal,
    hw = vb.width / 2,
    hh = vb.height / 2,
    all = [...pat.wp, pat.entry, ...(big ? r.path : []), [c.x, c.y]],
    X = all.map((p) => p[0]),
    Y = all.map((p) => p[1]);
  const x0 = Math.min(...X),
    x1 = Math.max(...X),
    y0 = Math.min(...Y),
    y1 = Math.max(...Y),
    k1 = Math.min(((hw - 24) * 2) / Math.max(700, x1 - x0), ((hh - 22) * 2) / Math.max(700, y1 - y0)),
    e = big || !r.view ? 1 : 0.25,
    V = (r.view = big
      ? { k: k1, x: (x0 + x1) / 2, y: (y0 + y1) / 2 }
      : r.view
        ? {
            k: r.view.k + (k1 - r.view.k) * e,
            x: r.view.x + ((x0 + x1) / 2 - r.view.x) * e,
            y: r.view.y + ((y0 + y1) / 2 - r.view.y) * e,
          }
        : { k: k1, x: (x0 + x1) / 2, y: (y0 + y1) / 2 });
  const q = (p) => `${((p[0] - V.x) * V.k).toFixed(1)} ${((V.y - p[1]) * V.k).toFixed(1)}`,
    ink = '#fff',
    a = winds[0][0] + 180;
  const line = r.path.map(q).join('L') + `L${q([c.x, c.y])}`;
  backdrop(el, V).innerHTML =
    `<path d="M${line}" fill="none" stroke="#0c2136" stroke-width="4.5" stroke-opacity=".55"/><path d="M${line}" fill="none" stroke="#fff" stroke-width="2"/><path d="M${[pat.entry, ...pat.wp].map(q).join('L')}" fill="none" stroke="#ffd23f" stroke-width="3.5" stroke-dasharray="8 5"/><circle transform="translate(${q([0, 0])})" r="7" fill="#f04a2c" stroke="${ink}" stroke-width="2"/>` +
    (big
      ? ''
      : `<g transform="translate(${q([c.x, c.y])}) rotate(${((c.hd * 180) / Math.PI).toFixed(0)})"><path d="M0 -15L11 11L0 6L-11 11Z" fill="#62d0ff" stroke="#0c2136" stroke-width="2"/></g>`) +
    (winds[0][1]
      ? `<g transform="translate(${20 - hw} ${22 - hh}) rotate(${a})"><path d="M0 14V-11M-7 -4L0 -13L7 -4" fill="none" stroke="${ink}" stroke-width="3.5"/></g>`
      : '') +
    (big
      ? `<text x="${36 - hw}" y="${27 - hh}" font-size="13" class="onphoto">${winds[0][1] ? 'Wind' : 'Calm'}</text><text x="${hw - 4}" y="${hh - 6}" text-anchor="end" font-size="13" class="onphoto">Dashed: planned pattern</text>`
      : '');
}
export function trace(r) {
  const s = $('trace');
  if (r.ground) {
    s.setAttribute('viewBox', '-200 -100 400 200');
    s.setAttribute(
      'aria-label',
      'Map of your canopy flight, with the planned pattern dashed and the target in red',
    );
    chart(s, r, true);
    return;
  }
  s.setAttribute('aria-label', 'Altitude over time, with your checks, wave-off and pull marked');
  const w = s.clientWidth || 320,
    h = 150,
    T = r.openT || r.t,
    L = 46,
    x = (t) => L + (t / T) * (w - L - 10),
    y = (a) => 8 + (1 - a / cfg.exit) * (h - 30);
  const ln = (a, c, n) =>
    `<path d="M${L} ${y(a)}H${w - 10}" stroke="${c}" stroke-width="1.5" stroke-dasharray="4 4"/><text x="${L - 6}" y="${y(a) + 4}" text-anchor="end" font-size="13" fill="var(--ink)">${fmt(n)}</text>`;
  let o =
    `<text x="${L - 6}" y="${y(cfg.exit) + 8}" text-anchor="end" font-size="13" fill="var(--ink)">${fmt(cfg.exit)}</text>` +
    ln(cfg.pull, 'var(--blue)', cfg.pull) +
    ln(cfg.deck, 'var(--red)', cfg.deck);
  o += `<path d="M${[...r.pts, [T, r.openH ?? r.h]].map((p) => x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1)).join('L')}" fill="none" stroke="var(--ink)" stroke-width="2.5"/>`;
  o += r.checks
    .map(
      (c) =>
        `<circle cx="${x(c[0])}" cy="${y(c[1])}" r="4.5" fill="var(--blue)" stroke="var(--bg)" stroke-width="1.5"/>`,
    )
    .join('');
  if (r.pulled != null)
    o += `<circle cx="${x(r.pulled)}" cy="${y(r.pullH)}" r="7" fill="var(--btn)" stroke="var(--bg)" stroke-width="2"/><text x="${x(r.pulled) - 2}" y="${y(r.pullH) - 12}" text-anchor="middle" font-size="13" font-weight="700" fill="var(--ink)">Pull</text>`;
  o += `<text x="${L}" y="${h - 3}" font-size="13" fill="var(--soft)">Exit</text><text x="${w - 10}" y="${h - 3}" text-anchor="end" font-size="13" fill="var(--soft)">${T.toFixed(0)} s${r.checks.length ? ', dots are your checks' : ''}</text>`;
  s.innerHTML = o;
}
