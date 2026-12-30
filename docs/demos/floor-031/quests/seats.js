/**
 * Who is in the hall of the Greystone Inn, where they sit, and who gets up, leaves or comes in next. ai_assisted: true
 * No DOM and no three.js. Room space of rooms/house-rooms.js: metres, floor at y = 0, front of a body = +Z at yaw 0.
 */
/** The long tables: middle, length and turn, as drawInn() places them; the benches stand 0.78 m to both sides. */
export const TABLES = [[0.3, -1.4, 1.8], [2.7, -1.7, 1.8], [1.4, 1.6, 2]].map(([x, z, long]) => ({ x, z, long, turn: 0.04 * x }));
export const BENCH = { off: 0.78, high: 0.475 }; export const STOOL = { x: -2.65, high: 0.74, rung: 0.28 };
export const DOORWAY = { x: 0, w: 1.2, y0: 0, y1: 2.15, z: 4.5 };
/** From the hall out of the door and out of sight. */
export const OUT = [{ x: 0, z: 3.7 }, { x: 0, z: 5.25 }, { x: 1.9, z: 5.7 }];
export const HOST = { x: -4.2, z: -0.9, yaw: Math.PI / 2 };

/** `side`: -1 = the bench toward the bar, 1 = the other; `along`: place on the bench. One gets in at the near end, between bench and table. */
function place(n, side, along) {
  const { x, z, long, turn } = TABLES[n]; const at = (lx, lz) => ({ x: x + Math.cos(turn) * lx + Math.sin(turn) * lz, z: z - Math.sin(turn) * lx + Math.cos(turn) * lz }); const end = Math.sign(along);
  return { table: n, seat: at(side * BENCH.off, along), stand: at(side * 0.6, along), enter: at(side * 0.66, end * (long / 2 + 0.28)), yaw: turn - (side * Math.PI) / 2, high: BENCH.high, feet: 0, top: 0.76 };
}
/** `mate`: whom they talk with; `stays`: never gets up; `lap`: hands in the lap, as the arms of that figure are not whole (arms.js). */
export const GUESTS = [
  { id: 'trader', kind: 'merchant', mate: 'wanderer', ...place(0, -1, 0.42) },
  { id: 'wanderer', kind: 'traveller', lap: true, mate: 'trader', ...place(0, 1, 0.42) },
  { id: 'scout', kind: 'ranger', mate: null, stays: true, ...place(1, 1, 0.4) },
  { id: 'founder', kind: 'merchant', coat: '#6b4a2f', mate: 'porter', ...place(2, 1, 0.45) },
  { id: 'porter', kind: 'traveller', coat: '#4c6b46', lap: true, mate: 'founder', ...place(2, -1, 0.45) },
  { id: 'watchman', kind: 'guard', mate: null, table: null, seat: { x: STOOL.x, z: 0.5 }, stand: { x: STOOL.x + 0.34, z: 0.5 }, enter: { x: STOOL.x + 0.5, z: 0.62 }, yaw: -Math.PI / 2, high: STOOL.high, feet: STOOL.rung, top: 1.07 },
];
const LEAST = 3;                 // so many keep sitting
const REST = { sit: 24, away: 16 };   // seconds one stays at least, in the inn and outside

/**
 * One at a time gets up or comes in, so that the door is in use every few seconds and nobody runs into another.
 * tick(dt) returns null or { id, act: 'leave' | 'come' }; call done(id) when that one is out of sight, or sits again.
 */
export function createTurns(rng = Math.random) {
  const list = GUESTS.map(({ id, stays }, n) => ({ id, stays, away: false, since: stays ? 0 : REST.sit - 6 + n * 3 })); let moving = null; let pause = 3;
  const find = (id) => list.find((one) => one.id === id);
  return {
    get moving() { return moving; }, away: (id) => find(id).away,
    tick(dt) {
      for (const one of list) one.since += dt; if (moving || (pause -= dt) > 0) return null;
      const out = list.filter((one) => one.away && one.since > REST.away); const up = list.filter((one) => !one.away && !one.stays && one.since > REST.sit); const gone = list.filter((one) => one.away).length;
      const come = out.length && (gone > 1 || !up.length || rng() < 0.5); const from = come ? out : list.length - gone > LEAST ? up : []; if (!from.length) return null;
      const one = from[Math.floor(rng() * from.length) % from.length]; moving = one.id; return { id: one.id, act: come ? 'come' : 'leave' };
    },
    done(id) { const one = find(id); if (moving !== id) return; one.away = !one.away; one.since = 0; moving = null; pause = 2 + rng() * 4; },
  };
}
