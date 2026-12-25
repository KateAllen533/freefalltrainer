import { load, save } from './util.js';

// USPA AFF Category C: lock on 6,000 ft, wave off and pull 5,500 ft, student decision altitude 2,500 ft.
export const DEF = Object.freeze({ exit: 13500, lock: 6000, pull: 5500, deck: 2500, mph: 120, face: 'dial' });
export const KEYS = Object.keys(DEF);
// USPA landing pattern checkpoints, and the student surface wind limit in mph.
export const PATTERN = Object.freeze({ downwind: 900, base: 600, final: 300 });
export const WIND_LIMIT = 14;

/** Returns what is wrong with a set of altitudes, or '' when it is usable. */
export function validate(n) {
  if (!(n.exit >= 8000 && n.exit <= 18000)) return 'Exit needs to be between 8,000 and 18,000 ft.';
  if (!(n.mph >= 100 && n.mph <= 180)) return 'Fall speed needs to be between 100 and 180 mph.';
  if (!(n.deck >= 2000)) return 'Decision altitude needs to be 2,000 ft or higher.';
  if (!(n.pull > n.deck && n.lock >= n.pull && n.exit >= n.lock + 1500))
    return 'Altitudes need to go down in order: exit, lock on, pull, decision. Leave 1,500 ft between exit and lock on.';
  return '';
}

export const cfg = { ...DEF };
{
  const s = { ...DEF, ...load('ff-cfg', {}) };
  if (!validate(s)) for (const k of KEYS) cfg[k] = s[k];
  if (cfg.face !== 'lcd') cfg.face = 'dial';
}
export function setCfg(n) {
  for (const k of KEYS) cfg[k] = n[k];
  save('ff-cfg', cfg);
}
