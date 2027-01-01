// node floors/floor-031/tools/castle-gate.test.mjs : who may walk into the citadel
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { BACK, GATE, gateFor, GATE_LINES, goesIn, GUARDS } from '../../../docs/demos/floor-031/quests/castle-gate.js';
import { createGround, unpackGround } from '../../../docs/demos/floor-031/walk-ground.js';

let n = 0; const t = (name, fn) => { fn(); n++; console.log('  ok -', name); };
const file = gunzipSync(readFileSync(new URL('../../../docs/demos/floor-031/walk-ground.bin', import.meta.url)));
const ground = createGround(unpackGround(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)));

t('a stranger is stopped, whichever way the trial was won but fairly', () => { assert.equal(gateFor().open, false); assert.equal(gateFor({ karma: 0 }).why, 'stranger'); assert.equal(gateFor({ karma: -25 }).why, 'shady'); });
t('a good name (karma +20) is worth a visit with a guard, not the run of the place', () => { assert.deepEqual(gateFor({ karma: 20 }), { open: false, guest: true, why: 'name' }); assert.equal(gateFor({ karma: 19 }).guest, false); });
t('a guest is set down outside the gate', () => { const spot = ground.near(BACK.x, BACK.z, BACK.y, 0.5); assert.ok(spot && spot.z > GATE.z + 1 && Math.abs(spot.y - BACK.y) < 0.3); });
t('members of the Order go in, those of the other sides do not', () => { assert.ok(gateFor({ joined: 'Order' }).open); for (const joined of ['Neutral', 'Black Market']) assert.ok(!gateFor({ joined }).open); });
t('whoever brings the ledger gets to Lu Hengshan, so the quest can be finished', () => { for (const karma of [0, -25, -49]) { const { open, guest } = gateFor({ karma, errand: true }); assert.ok(guest && !open); } });
t('who was asked to join and is still thinking may come back to say yes, even with less karma', () => { for (const karma of [35, 15, -25]) assert.deepEqual(gateFor({ karma, invited: true }), { open: false, guest: true, why: 'invited' }); assert.ok(!gateFor({ karma: -50, invited: true }).guest); assert.ok(gateFor({ invited: true, joined: 'Order' }).open); });
t('an outlaw stays out, unless Shen Shuang says otherwise', () => { assert.equal(gateFor({ karma: -50, joined: 'Order', errand: true }).why, 'outlaw'); assert.ok(gateFor({ karma: -80, pass: true }).open); });
t('there are words for every case', () => { for (const why of ['pass', 'joined', 'errand', 'name', 'stranger', 'shady', 'outlaw', 'lead', 'back', 'invited']) assert.ok(GATE_LINES[why].length > 8, why); });
t('nobody is stopped on the way out', () => { assert.ok(goesIn(GATE.z + 0.05, { x: 0, y: 4, z: GATE.z - 0.05 })); assert.ok(!goesIn(GATE.z - 0.05, { x: 0, y: 4, z: GATE.z + 0.05 })); });
t('the guards stand on the ground, beside the way', () => { for (const { x, y, z } of GUARDS) { const spot = ground.near(x, z, y, 0.3); assert.ok(spot && Math.abs(spot.y - y) < 0.2, `${x} ${z}`); assert.ok(Math.abs(x) > 1.5); } });
t('the gate is the only way in on foot', () => {
  const S = 0.5; const id = (p) => `${Math.round(p.x / S)},${Math.round(p.z / S)},${Math.round(p.y / 2)}`;
  const inside = (guarded) => { const from = ground.near(0, 47.6, 0.1, 3); const seen = new Set([id(from)]); let line = [from]; let count = 0;
    while (line.length) { const next = []; for (const p of line) for (const [a, b] of [[S, 0], [-S, 0], [0, S], [0, -S]]) { const q = { x: p.x, y: p.y, z: p.z }; ground.move(q, a, b); if (guarded && goesIn(p.z, q)) continue; const k = id(q); if (seen.has(k)) continue; seen.add(k); next.push(q); if (q.y > 3 && Math.hypot(q.x, q.z + 190) < 58) count += 1; } line = next; }
    return count; };
  assert.ok(inside(false) > 5000, 'without guards one gets in'); assert.equal(inside(true), 0, 'there is another way in');
});
console.log(`${n} tests passed`);
