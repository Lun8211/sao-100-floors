// The guests of the Greystone Inn: where they sit and in which order they come and go. Run: node floors/floor-031/tools/inn-guests.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { BENCH, createTurns, DOORWAY, GUESTS, HOST, OUT, STOOL, TABLES } from '../../../docs/demos/floor-031/quests/seats.js';

const HALL = { w: 10.4, d: 9 };                 // INN of rooms/house-rooms.js
const STEPS = [[-2.2, -0.9], [4.3, 3.5], [4.6, 1.35]];   // bar, notice board, stairs
const inTable = ({ x, z }) => TABLES.some((t) => { const dx = x - t.x; const dz = z - t.z; const c = Math.cos(t.turn); const s = Math.sin(t.turn); return Math.abs(dx * c - dz * s) < 0.475 && Math.abs(dx * s + dz * c) < t.long / 2; });
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

test('everybody has a seat of their own, looks at the table or the bar, and leaves the steps of the player free', () => {
  for (const guest of GUESTS) {
    const { seat, stand, enter, yaw } = guest;
    for (const at of [seat, stand, enter]) { assert.ok(Math.abs(at.x) < HALL.w / 2 - 0.3 && Math.abs(at.z) < HALL.d / 2 - 0.3, `${guest.id} inside the hall`); assert.ok(!inTable(at), `${guest.id} not in a table`); }
    const ahead = { x: seat.x + Math.sin(yaw) * 0.6, z: seat.z + Math.cos(yaw) * 0.6 }; assert.ok(guest.table === null ? ahead.x < STOOL.x - 0.5 : inTable(ahead), `${guest.id} looks at what they drink from`);
    if (guest.table !== null) { const t = TABLES[guest.table]; assert.ok(Math.abs(Math.hypot(seat.x - t.x, seat.z - t.z) - Math.hypot(BENCH.off, 0.4)) < 0.05); }
    for (const [x, z] of STEPS) assert.ok(Math.hypot(seat.x - x, seat.z - z) > 0.8, `${guest.id} is not on a step of the player`);
    for (const other of GUESTS) if (other !== guest) assert.ok(Math.hypot(seat.x - other.seat.x, seat.z - other.seat.z) > 0.7, `${guest.id} and ${other.id}`);
    if (guest.mate) assert.equal(GUESTS.find(({ id }) => id === guest.mate).mate, guest.id);
  }
  assert.ok(HOST.x < -3.8); assert.ok(OUT.at(-1).z > DOORWAY.z + 0.8 && Math.abs(OUT.at(-1).x) > DOORWAY.w / 2 + 0.8, 'the last step is out of sight');
});

test('one at a time; three always sit; everybody who leaves comes back; the scout stays', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const turns = createTurns(seeded(seed)); const sits = new Set(GUESTS.map(({ id }) => id)); const seen = { leave: 0, come: 0 }; let busy = null; let first = null;
    for (let t = 0; t < 1800; t += 0.25) {
      const next = turns.tick(0.25); if (next) { assert.equal(busy, null, 'nobody else is on the way'); assert.notEqual(next.id, 'scout'); assert.equal(sits.has(next.id), next.act === 'leave'); busy = { ...next, left: 12 }; first ??= t; seen[next.act]++; if (next.act === 'leave') sits.delete(next.id); assert.ok(sits.size >= 3, `${sits.size} sit`); }
      if (busy && (busy.left -= 0.25) <= 0) { if (busy.act === 'come') sits.add(busy.id); turns.done(busy.id); busy = null; }
    }
    assert.ok(first <= 20, `the first one gets up after ${first} s`); assert.ok(seen.leave > 25 && seen.come > 25 && Math.abs(seen.leave - seen.come) <= 3, JSON.stringify(seen));
  }
});

test('done() of somebody who is not on the way changes nothing', () => {
  const turns = createTurns(seeded(3)); turns.done('trader'); assert.equal(turns.away('trader'), false); assert.equal(turns.moving, null);
});
