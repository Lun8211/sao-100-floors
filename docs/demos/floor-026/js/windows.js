// Every window in the town, as numbers: when its lamp is lit, when somebody closes the shutters for the night,
// and when they are opened again. The houses, the lights and the sounds all read the same list, so a window
// goes dark, its shutters swing to and you hear them, all at once.
import * as THREE from 'three';
import { HOUSES, INN, openings, windowAt, onHouse } from './town-plan.js';
import { shape, hash, clamp } from './land.js';

const WIDE = 32, NEVER = 999;
// The minute at which the lamps of the town have sunk to this share (day.js: from .92 at minute 100 to .42 at 116).
const bedtime = share => { const s = clamp((.92 - share) / .5); return 100 + 16 * (.5 - Math.sin(Math.asin(1 - 2 * s) / 3)); };

export const WINDOWS = [...HOUSES, INN].flatMap((h, row) => {
  const list = openings(h.form).filter(q => q.what === 'window'), inn = h === INN, share = inn ? .5 : 3.4 / list.length, late = inn ? .12 : hash(row, 91), dusk = 86 + 13 * hash(row, 17), dawn = 9 + 9 * hash(row, 23), y = shape(h.x, h.z);
  return list.map((q, k) => {
    const lit = hash(row * 40 + k, 7) < share, lamp = lit ? Math.min(.86, late * .84 + .12 * hash(row * 40 + k, 11)) : 9, [u, up, v] = windowAt(h.form, q, .3), [x, z] = onHouse(h, u, v), [fu, , fv] = windowAt(h.form, q, 1.7); // a house goes to bed at about one time; the inn stays up
    return { row, n: q.n, x, y: y + up * h.size, z, lamp, size: .8 + .5 * hash(row * 40 + k, 13), luck: hash(row * 40 + k, 19), low: q.y < 2, front: onHouse(h, fu, fv), closes: !q.shutters ? NEVER : !lit ? dusk + .13 * k : lamp > .40 ? bedtime(lamp + .035) + .05 * k : NEVER, opens: dawn + .11 * k };
  });
});
/** Are its shutters closed at this minute? */
export const closedAt = (w, minute) => w.closes < NEVER && (minute > 60 ? minute > w.closes : minute < w.opens);

/** The same list for the graphics chip: a row for each house, a column for each window. */
export function windowTexture() {
  const rows = HOUSES.length + 1, data = new Float32Array(WIDE * rows * 4); for (const w of WINDOWS) data.set([w.lamp, w.closes, w.opens, w.luck], (w.row * WIDE + w.n) * 4);
  const map = new THREE.DataTexture(data, WIDE, rows, THREE.RGBAFormat, THREE.FloatType); map.needsUpdate = true; return map;
}

const byTime = WINDOWS.filter(w => w.closes < NEVER).sort((a, b) => a.closes - b.closes);
/** The windows that were closed since the last time you asked. */
export function createClosing() { let last = null; return minute => { const from = last; last = minute; return from === null || minute <= from || minute - from > .5 ? [] : byTime.filter(w => w.closes > from && w.closes <= minute); }; }
