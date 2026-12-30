// node floors/floor-031/tools/walk-ground.test.mjs : where a player on foot can and cannot go, read from walk-ground.bin
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { waterBeds, createGround, measureGround, packGround, unpackGround } from '../../../docs/demos/floor-031/walk-ground.js';
import { bellAnswered, bridgeLabel, bridgeZone, createLift, LIFT_SECONDS } from '../../../docs/demos/floor-031/assets/architecture/drawbridge-lift.js';
import { walkAll } from './walk-all.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const data = JSON.parse(readFileSync(path.join(root, 'docs/demos/floor-031/blockout.json'), 'utf8'));
const packed = readFileSync(path.join(root, 'docs/demos/floor-031/walk-ground.bin'));
let n = 0; const t = (name, fn) => { fn(); n++; console.log('  ok -', name); };
const loose = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);

const ground = createGround(unpackGround(loose(gunzipSync(packed))));
const mark = (id) => data.map.markers.find((m) => m.id === id).world;
const [px, , pz] = mark('teleport-plaza');
const start = ground.near(px, pz + 6.6, 0.1, 1);
const been = walkAll(ground, { ...start, x: start.x + 0.1 });

t('the file stays small enough for the page (600 KB)', () => assert.ok(packed.length < 600 * 1024, packed.length));
t('the player starts on free ground at the teleport gate', () => assert.ok(ground.fits(start.x, start.z, start.y)));
t('every outdoor landmark can be reached on foot from the teleport gate', () => {
  // halls are solid: their doors count
  const garrison = data.citadel.halls[0]; const front = garrison.d / 2 + 1.2;
  const doorOf = { 'boss-sanctum': [0, -195.8], 'black-market': [-92.3, -51.9], 'garrison-hall': [garrison.x + Math.sin(garrison.yaw) * front, garrison.z + Math.cos(garrison.yaw) * front] };
  for (const m of data.map.markers.filter((k) => k.world)) {
    const [x, z] = doorOf[m.id] ?? [m.world[0], m.world[2]];
    assert.ok(been(x, z, m.house !== undefined ? 9 : 4), m.id);
  }
});
t('the yards round the slum-alley landmark can be walked through, up to their back doors', () => {
  const [x, , z] = mark('slum-alley'); assert.ok(been(x, z, 1), 'landmark');
  for (const [a, b] of [[-104, -32.3], [-102.2, -42.4], [-101.2, -47.6]]) assert.ok(been(a, b, 1.7), `door at ${a} ${b}`);
});
t('where the land ends there is something to see: no walkable spot borders on a forbidden one without a wall within a metre', () => {
  const { nx, nz, x0, z0, cell, floor, cap } = ground.grid; const NONE = -32768; const OPEN = 32767; const bare = [];
  const solid = (c) => floor[c] === NONE && cap[c] !== OPEN;
  for (let j = 5; j < nz - 5; j++) for (let i = 5; i < nx - 5; i++) {
    const c = j * nx + i; if (floor[c] === NONE || ![1, -1, nx, -nx].some((d) => floor[c + d] === NONE && cap[c + d] === OPEN)) continue;
    const x = x0 + (i + 0.5) * cell; const z = z0 + (j + 0.5) * cell; if (!been(x, z, 0.3)) continue;
    let wall = false; for (let b = -4; b <= 4 && !wall; b++) for (let a = -4; a <= 4 && !wall; a++) wall = solid(c + a + b * nx);
    if (!wall) bare.push([x, z]);
  }
  assert.ok(bare.length * cell < 3, `${bare.length} bare cells, e.g. ${JSON.stringify(bare.slice(0, 5))}`);
});
t('nothing in the slum looks open and is not: the yards one sees into from the lanes can be entered', () => {
  for (const [x, z] of [[-94.3, 5.8], [-94.8, -14.2], [-91.1, -21.2], [-90.6, -27.2], [-79.6, -49.5], [-80.8, -53.4], [-82.8, -46.9], [-69, -58.8]]) assert.ok(been(x, z, 0.8), `yard at ${x} ${z}`);
});
t('bridge, gate and stairs climb through the three wards to the door of the sanctum', () => {
  const p = { ...ground.near(0, -70, 0, 1) };
  for (const [x, z, y] of [[0, -112, 2.8], [0, -148, 4], [6, -151.3, 4], [31.2, -151.3, 16], [31.2, -165.5, 16], [5, -165.5, 16], [-4.4, -169.3, 16], [-27, -169.3, 28], [-27, -173.8, 28], [0, -173.8, 28], [12, -175, 28], [12, -187, 28], [0, -187.5, 28], [0, -195.8, 31]]) {
    for (let i = 0; i < 1500 && Math.hypot(p.x - x, p.z - z) > 0.15; i++) { const d = Math.hypot(x - p.x, z - p.z); ground.move(p, ((x - p.x) / d) * 0.1, ((z - p.z) / d) * 0.1); }
    assert.ok(Math.hypot(p.x - x, p.z - z) < 0.3 && Math.abs(p.y - y) < 0.5, `${[x, z, y]} -> ${JSON.stringify(p)}`);
  }
});
t('the raised drawbridge stops everybody on both sides, at any speed; lowered, it can be crossed both ways', () => {
  const zone = bridgeZone(data.cliff.ramp); const g = createGround(ground.grid);
  const run = (from, to, y, stride) => { const p = { ...g.near(0.6, from, y, 1) }; for (let i = 0; i < 40 / stride; i++) g.move(p, 0, Math.sign(to - from) * stride); return p.z; };
  for (const stride of [0.07, 0.13, 0.45]) {
    g.setGap(zone); assert.ok(run(-104, -130, 2, stride) > zone.z1, 'from the town'); assert.ok(run(-130, -104, 4, stride) < zone.z0, 'from the castle'); assert.ok(!g.fits(0, -117, 3.4));
    g.setGap(null); assert.ok(run(-104, -130, 2, stride) < -128, 'to the castle'); assert.ok(run(-130, -104, 4, stride) > -106, 'to the town');
  }
  g.setGap(zone); assert.ok(g.sight({ x: 0, y: 5.5, z: -125 }, { x: 0, y: 6, z: -120 }) < 0.55, 'the upright leaf hides the lake'); assert.equal(g.sight({ x: 0, y: 5.5, z: -125 }, { x: 0, y: 6, z: -123.5 }), 1);
});
t('winch and bell can be reached, each on its own side, off the leaf', () => {
  const zone = bridgeZone(data.cliff.ramp);
  for (const [x, z] of [[3.8, -135.7], [3, -109.7]]) { assert.ok(been(x, z, 0.5), `${x} ${z}`); assert.ok(z > zone.z1 + 0.5 || z < zone.z0 - 0.5); }
});
t('the lift goes up and down once per order, turns round on the way, and is a road only when it is down', () => {
  const lift = createLift(0.1); const run = (s) => { for (let i = 0; i < s * 60; i++) lift.update(1 / 60); };
  assert.equal(lift.state, 'down'); assert.ok(lift.passable && lift.angle === 0 && !lift.send(false) && !lift.update(1));
  assert.ok(lift.send(true) && !lift.send(true)); assert.ok(!lift.passable, 'closed before it moves'); run(LIFT_SECONDS / 2); assert.equal(lift.state, 'raising');
  assert.ok(lift.send(false)); assert.equal(lift.state, 'lowering'); lift.send(true); run(LIFT_SECONDS); assert.equal(lift.state, 'up'); assert.ok(Math.abs(lift.angle - 1.5835) < 0.01);
  lift.send(false); run(LIFT_SECONDS - 0.5); assert.ok(!lift.passable); run(1); assert.ok(lift.passable && lift.angle === 0);
  assert.equal(bridgeLabel('town', 'raising'), null); assert.match(bridgeLabel('town', 'up').en, /ask for/); assert.match(bridgeLabel('castle', 'down').en, /raise/);
  assert.ok(!bellAnswered({ locked: true, karma: -50, state: 'up' })); assert.ok(bellAnswered({ locked: true, karma: -49, state: 'up' }) && bellAnswered({ locked: false, karma: -90, state: 'up' }));
});
t('every door of the citadel can be reached', () => {
  for (const h of data.citadel.halls) assert.ok(been(h.x + Math.sin(h.yaw) * (h.d / 2 + 1.2), h.z + Math.cos(h.yaw) * (h.d / 2 + 1.2), 1.2), JSON.stringify(h));
});
t('nobody walks on the water, and the bridge is the only way over it', () => {
  const { center: [cx, cz], radii: [rx, rz] } = data.citadel.lake;
  for (let a = 0; a < 360; a += 3) { const [c, s] = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)]; if (Math.abs(a - 90) > 5) assert.ok(!been(cx + c * rx * 0.86, cz + s * rz * 0.86, 0.5), a); }
});
t('the river keeps people apart, and each of its three bridges can be crossed', () => {
  const { river, bridges } = data.forest;
  for (let i = 3; i < river.points.length - 1; i++) { const [a, b] = [river.points[i - 1], river.points[i]]; const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (Math.hypot(x, z) < 320) assert.ok(!been(x, z, 0.8), `${x} ${z}`); }
  for (const { id, x, z, yaw, length } of bridges) for (const way of [1, -1]) {
    const [dx, dz] = [Math.sin(yaw) * way, Math.cos(yaw) * way]; const reach = length / 2 + 1.5; const p = { ...ground.near(x - dx * reach, z - dz * reach, 0, 1.5) };
    for (let i = 0; i < reach * 20; i++) ground.move(p, dx * 0.1, dz * 0.1);
    assert.ok((p.x - x) * dx + (p.z - z) * dz > reach - 2 && been(p.x, p.z, 1), `${id}: ${JSON.stringify(p)}`);
  }
});
t('market: stalls are solid, the lanes between them and the avenue to the south gate stay open', () => {
  for (const [x, z] of [[13.6, 49.2], [19.5, 54.6], [-13.4, 54.9], [16.4 - 0.9, 42.6], [-9.0, 72.1]]) assert.ok(!ground.fits(x, z, 0.1), `counter at ${x} ${z}`);
  for (const [x, z] of [[10, 57.6], [22, 57.6], [34, 57.2], [-20, 57.2], [22, 46], [-19.5, 46.8], [34.5, 47.5], [0, 72], [28, 62.5]]) assert.ok(been(x, z, 1.5), `lane at ${x} ${z}`);
  for (let z = 49; z < 90; z++) for (const x of [-1.5, 0, 1.5]) assert.ok(been(x, z, 0.7), `avenue at ${x} ${z}`);
});
t('one walks through all four gates of the town', () => {
  for (const [x, z] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const p = { ...ground.near(x * 66, z * 66, 0, 1) }; for (let i = 0; i < 300; i++) ground.move(p, x * 0.1, z * 0.1);
    assert.ok(Math.hypot(p.x, p.z) > 88, `${x},${z} stopped at ${JSON.stringify(p)}`);
  }
});
t('the town wall holds everywhere else', () => {
  let tried = 0;
  for (let a = 0; a < 360; a += 1) {
    if (Math.min(a % 90, 90 - (a % 90)) < 9) continue;
    const [dx, dz] = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)]; const p = ground.near(dx * 60, dz * 60, 0, 3); if (!p) continue;
    // straight outwards only, so that nobody slides round to a gate
    for (let i = 0; i < 600; i++) { const q = { ...p }; ground.move(q, dx * 0.1, dz * 0.1); if (Math.hypot(q.x - p.x - dx * 0.1, q.z - p.z - dz * 0.1) > 0.02) break; Object.assign(p, q); }
    tried++; assert.ok(Math.max(Math.abs(p.x), Math.abs(p.z), (Math.abs(p.x) + Math.abs(p.z)) / Math.SQRT2) < 82, `through the wall at ${a} degrees: ${JSON.stringify(p)}`);
  }
  assert.ok(tried > 150, tried);
});
t('nobody walks over the edge of the floor or through the masonry of the citadel, but deep into the wood', () => {
  for (let a = 0; a < 360; a += 5) assert.ok(!been(Math.cos((a * Math.PI) / 180) * 334, Math.sin((a * Math.PI) / 180) * 334, 1), a);
  assert.ok(been(290, 20, 4) && been(250, -50, 4) && been(250, 186, 4));
  for (const [x, z] of [[0, -216], [42.4, -192], [-42.4, -199], [34.9, -141.7]]) assert.ok(!been(x, z, 2), [x, z]);
});
t("the loggers' road, the way round the slum and the landing can be walked from end to end", () => {
  const go = (from, points) => { const p = { ...ground.near(...from, 1.5) }; for (const [x, z] of points) { for (let i = 0; i < 1500 && Math.hypot(p.x - x, p.z - z) > 0.4; i++) { const d = Math.hypot(x - p.x, z - p.z); ground.move(p, ((x - p.x) / d) * 0.1, ((z - p.z) / d) * 0.1); } assert.ok(Math.hypot(p.x - x, p.z - z) < 0.8, `${x} ${z}: ${JSON.stringify(p)}`); } return p; };
  go([0, 84, 0], [[4, 90], [15, 104], [34, 112], [55, 111], [74, 102], [94, 95], [110, 79], [119, 58], [125, 38]]);   // south gate, camp, forest road
  assert.ok(been(84, 114, 2), 'camp');
  const pier = go([-121, -9, 0], [[-122.5, -20], [-128.5, -25.3], [-134.5, -28.8], [-139, -31.5], [-145, -38], [-151, -55], [-146, -80], [-131, -101], [-110, -113], [-88, -113], [-70, -106]]); assert.ok(pier.y < 0.3);
  assert.ok(been(-61.4, -111.6, 1.5) && been(-57.8, -116.4, 1.5), 'landing');
});
t('yards, fields and piers along the roads can be reached, their walls are solid', () => {
  for (const [name, x, z, near] of [['caravan yard', -17, 105, 2], ['kilns', -104, 40, 2], ['quarry yard', 134, -107, 2], ['jetty', 56.4, -111.9, 1], ['boathouse', -107, -157.5, 1.5], ['hay field', -70, 100, 2], ['crop field', 45, 162, 2],
    ['clearing', 97, -30, 3], ['clearing', 102, 53, 3], ['clearing', 142, 22, 3], ['clearing', 152, 92, 3], ['clearing', 98, -72, 3], ['clearing', 137, -46, 3]]) assert.ok(been(x, z, near), `${name} ${x} ${z}`);
  const wall = [[-48, 98], [-82, 82], [-102, 110], [-64, 132], [-48, 98]]; let held = 0;       // FIELDS[0] in mud-ground.js
  for (let i = 1; i < wall.length; i++) for (let k = 0; k < 20; k++) { const t = (k + 0.5) / 20; if (!ground.fits(wall[i - 1][0] + (wall[i][0] - wall[i - 1][0]) * t, wall[i - 1][1] + (wall[i][1] - wall[i - 1][1]) * t, -0.1)) held++; }
  assert.ok(held > 40 && held < 80, `field wall: ${held} of 80 spots solid, the rest is gate and fallen stone`);
});
t('the forest road leads to the lookout; its railing holds, and tower and shrine are solid', () => {
  const [ox, oz] = [258.3, 198.9]; const a = Math.atan2(ox, oz);      // YARDS.lookout in mud-ground.js; z points out over the edge
  const at = (x, z) => [ox + x * Math.cos(a) + z * Math.sin(a), oz - x * Math.sin(a) + z * Math.cos(a)];
  const p = { ...ground.near(238, 150, 0, 2) };
  for (const [x, z] of [[252, 194], at(0, -3), at(0, 4), at(0, 8.2)]) for (let i = 0; i < 900 && Math.hypot(p.x - x, p.z - z) > 0.3; i++) { const d = Math.hypot(x - p.x, z - p.z); ground.move(p, ((x - p.x) / d) * 0.1, ((z - p.z) / d) * 0.1); }
  assert.ok(Math.hypot(p.x - at(0, 8.2)[0], p.z - at(0, 8.2)[1]) < 0.5 && p.y > 0, `terrace: ${JSON.stringify(p)}`);
  for (const x of [-4, -2, 0, 2, 4]) assert.ok(!been(...at(x, 10.9), 0.6), `over the railing at ${x}`);
  for (const s of [-1, 1]) for (const z of [7.5, 9]) assert.ok(!been(...at(s * 6.2, z), 0.6), `past the side at ${s} ${z}`);
  assert.ok(been(...at(8.4, -0.6), 1), 'inside the tower'); assert.ok(!been(...at(8.6, 2.5), 0.3) && !been(...at(11.7, -0.6), 0.3), 'tower wall');
  assert.ok(been(...at(-6, -0.4), 1), 'before the shrine');
});
t('people are in the way, and one slides past them', () => {
  const g = createGround(ground.grid, [{ x: 20, y: 0, z: 40, radius: 0.3 }]); const p = { ...g.near(17, 40.1, 0, 0.5) }; let least = Infinity;
  for (let i = 0; i < 80; i++) { g.move(p, 0.1, 0); least = Math.min(least, Math.hypot(p.x - 20, p.z - 40)); }
  assert.ok(least > 0.5 && p.x > 22, `${least} ${p.x}`);
});
t('a measured box: walls stop, kerbs do not, packing keeps every cell', () => {
  const quad = (add, a, b, c, d) => { add(...a, ...b, ...c, false); add(...a, ...c, ...d, false); };
  const each = (add) => { quad(add, [0, 0, 0], [0, 0, 8], [8, 0, 8], [8, 0, 0]); quad(add, [4, 0, 0], [4, 3, 0], [4, 3, 6], [4, 0, 6]); quad(add, [0, 0.15, 6.5], [0, 0.15, 8], [8, 0.15, 8], [8, 0.15, 6.5]); };
  const grid = measureGround({ area: [0, 0, 8, 8], seeds: [[1, 0, 1]], each }); const g = createGround(grid);
  const p = { x: 2, y: 0, z: 2 }; for (let i = 0; i < 60; i++) g.move(p, 0.1, 0); assert.ok(p.x < 4, p.x);
  for (let i = 0; i < 50; i++) g.move(p, 0, 0.1); assert.ok(Math.abs(p.y - 0.15) < 0.02, p.y);
  for (let i = 0; i < 40; i++) g.move(p, 0.1, 0); assert.ok(p.x > 5, p.x);
  const back = unpackGround(loose(Buffer.from(packGround(grid)))); assert.deepEqual(back.floor, grid.floor); assert.deepEqual(back.cap, grid.cap);
});
t('rain falls on the open ground and not through roofs', () => {
  assert.deepEqual(ground.lands(0, 20), { y: ground.height(0, 20, 0), splash: true }); assert.ok(!ground.covered({ x: 0, y: 1.7, z: 20 }), 'before the arena');
  const gate = ground.lands(0, 79); assert.ok(gate.y > 2 && !gate.splash, `south gate: ${JSON.stringify(gate)}`); assert.ok(ground.covered({ x: 0, y: 1.7, z: 79 }), 'in the south gate');
  assert.equal(ground.lands(9999, 0), null);
});
const beds = await waterBeds(ground.grid); const wetAt = (x, z) => beds.data[(Math.floor((z - beds.z0) / beds.cell) * beds.nx + Math.floor((x - beds.x0) / beds.cell)) * 2];
t('puddles lie on level open ground, not under roofs or on stairs', () => {
  assert.ok(wetAt(0, 20) > 0 && wetAt(0, 62) > 0, 'before the arena and on the plaza'); assert.equal(wetAt(0, 79), 0, 'in the south gate');
  const { nx, nz, floor, cap } = ground.grid; let open = 0; let wet = 0;
  for (let c = 1; c < nx * nz - 1; c++) {
    if (floor[c] === -32768 || (cap[c] !== -32768 && cap[c] !== 32767)) assert.equal(beds.data[c * 2], 0); else { open += 1; if (beds.data[c * 2]) wet += 1; }
    if (floor[c] !== -32768 && floor[c + 1] !== -32768 && Math.abs(floor[c + 1] - floor[c]) > 10) assert.equal(beds.data[c * 2], 0, 'a step');
  }
  assert.ok(wet / open > 0.5 && wet < open, `${wet} of ${open}`);
});
console.log(`${n} tests passed`);
