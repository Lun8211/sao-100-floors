// ai_assisted: true · human_reviewed: true
// 野外與場景修整：步道與田地、貼地、可破壞箱桶、入水水花、柔影、野外石塊、牛羊與擠奶、鹽池階梯、礦口與鹽窟。
// 執行：node --test docs/demos/floor-015/wilds.test.mjs（資料與規則檢查；沒有畫面，也不代表實機手感）
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { registerHooks } from 'node:module';
const lib = new URL('../floor-041/three.module.min.js', import.meta.url).href;
registerHooks({ resolve: (s, ctx, next) => next(s === 'three' ? lib : s, ctx) });
const T = await import(lib), F = await import('./disc/field.js'), { shapeLand, roundTrail, onTrail } = await import('./disc/earthworks.js'), { seat } = await import('./disc/seat.js');
const { Breakables, BREAKABLE, inSwing } = await import('./disc/breakables.js'), { entrySplash } = await import('./disc/splash.js'), { shadowReach, calmCasters } = await import('./disc/soft-shadows.js'), { rockCell, rockPush, ROCK_CELL } = await import('./disc/scatter.js'), { snuffCones } = await import('./disc/fixtures.js');
const url = (f) => new URL(`./disc/data/${f}`, import.meta.url), json = (f) => JSON.parse(readFileSync(url(f), 'utf8')), N = F.FIELD_N, CELL = F.CELL;
const plan = json('earthworks.json'), farm = json('livestock.json'), props = json('props.json'), place = json('place.json');
const flat = (h = 40) => ({ H: new Float32Array(N * N).fill(h), C: new Uint8Array(N * N * 4) });
const use = (f) => { F.field.H = f.H; F.field.C = f.C; F.field.ready = true; };

test('earthworks: a trail lays an even, walkable road and leaves distant ground alone', () => {
  const f = flat(); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) f.H[j * N + i] = 40 + 14 * Math.sin(i / 5);
  const far = f.H[100 * N + 100], t = plan.trails[0]; shapeLand(f, { soften: [], trails: [t], pads: [] }); use(f); const pts = roundTrail(t.p);
  for (let k = 2; k < pts.length - 2; k += 3) { const [x, z] = pts[k], [x2, z2] = pts[k + 1], L = Math.hypot(x2 - x, z2 - z); if (L < 1) continue; const s = Math.abs(F.fieldHeight(x2, z2) - F.fieldHeight(x, z)) / L; assert.ok(s < 1.0, `slope ${s.toFixed(2)} at ${x.toFixed(0)}, ${z.toFixed(0)}`); }
  assert.equal(f.H[100 * N + 100], far); assert.ok(onTrail(pts, pts[3][0], pts[3][1])[0] < 0.01);
});
test('earthworks: crops go in the field, never on a road or a steep bank', () => {
  const f = flat(), at = (x, z) => (Math.floor((z + 4300) / CELL) * N + Math.floor((x + 4300) / CELL)) * 4; f.C[at(1500, 900)] = 200;
  shapeLand(f, { soften: [], trails: [], pads: [], fields: [{ x: 1500, z: 900, r: [30, 20], ry: 0, crop: 1 }], groves: [{ x: 1700, z: 900, r: 20, k: 0.5 }] });
  assert.equal(f.C[at(1510, 900) + 1], 51); assert.equal(f.C[at(1500, 900) + 1], 0); assert.equal(f.C[at(1560, 900) + 1], 0); assert.ok(f.C[at(1700, 900) + 2] > 80);
  assert.ok(plan.fields.length > 120 && plan.groves.length > 200); for (const q of plan.fields) assert.ok(q.crop >= 1 && q.crop <= 4 && Math.hypot(q.x, q.z) < 4250);
});
test('seat: fences follow the slope, things on a deck are left as they are', () => {
  const slope = (x) => 10 + x * 0.3, m = () => new T.Matrix4().makeTranslation(5, 11.5, 0).elements.slice(), a = m(); assert.ok(seat('fence', a, 1.5, slope)); assert.ok(Math.abs(a[1] - 0.3) < 0.02);
  const b = m(); b[13] = 16; const c = b.slice(); assert.equal(seat('fence', b, 1.5, slope), false); assert.deepEqual(b, c);
});
test('breakables: a swing opens crates in front, frees their colliders, and they come back later', () => {
  assert.ok(inSwing(0, 1.5, 0, 0.4, 2, 0, 1)); assert.ok(!inSwing(0, -1.8, 0, 0.4, 2, 0, 1)); assert.ok(!inSwing(0, 5, 0, 0.4, 2, 0, 1)); for (const n in BREAKABLE) assert.ok(props[n] || n === 'box_shell', n);
  F.field.cols.clear(); F.addCollider({ x: 900, z: 901.5, r: 0.36, y0: 40, y1: 40.9 }); const hid = [], batch = { parent: {}, hide: (i, on) => hid.push([i, on]) }, e = { elapsed: 0, colliders: [] }, B = new Breakables(e), out = [0, 0];
  B.collect([{ n: 'barrel', m: new T.Matrix4().makeTranslation(900, 40, 901.5) }, { n: 'bench', m: new T.Matrix4().makeTranslation(900, 40, 901) }], batch);
  assert.ok(F.pushOut(900, 901.4, 40, 0.35, out)); assert.equal(B.strike({ x: 900, y: 40, z: 900 }, 0, 2), 1); assert.deepEqual(hid, [[0, true]]); assert.ok(!F.pushOut(900, 901.4, 40, 0.35, out)); assert.equal(B.strike({ x: 900, y: 40, z: 900 }, 0, 2), 0);
  B.update(0.1, 10, { x: 900, z: 900 }); assert.ok(B.mesh.count > 5); B.update(0.1, 200, { x: 930, z: 900 }); assert.deepEqual(hid.at(-1), [0, false]); assert.ok(F.pushOut(900, 901.4, 40, 0.35, out)); F.field.cols.clear();
});
test('water entry: only a real fall through the surface splashes, harder falls splash more', () => {
  assert.equal(entrySplash(1, 0.9, 0, -5, 2), 0); assert.equal(entrySplash(-0.1, -0.2, 0, -5, 2), 0); assert.equal(entrySplash(0.1, -0.1, 0, -0.3, 2), 0); assert.ok(entrySplash(0.1, -0.2, 0, -9, 2) > entrySplash(0.1, -0.1, 0, -3, 2));
});
test('shadows: moving figures leave the cached map, soft shadows stay a sane length at dusk', () => {
  const g = new T.Group(), m = new T.Mesh(); m.castShadow = true; g.add(m); assert.equal(calmCasters([g, null]), 1); assert.equal(m.castShadow, false); assert.ok(shadowReach(1.7, 0.02) <= 1.7 * 1.3 + 1e-9); assert.ok(shadowReach(1.7, 0.95) < shadowReach(1.7, 0.4));
});
test('field stones: a walker is pushed out of every stone, and can stand on top', () => {
  use(flat()); let n = 0; const s = {}, out = [0, 0]; for (let i = 300; i < 420; i++) for (let j = 200; j < 320; j++) { if (!rockCell(i, j, s)) continue; n++; assert.ok(s.x / ROCK_CELL > i - 1e-6 && s.x / ROCK_CELL < i + 1 + 1e-6); assert.ok(rockPush(s.x + 0.02, s.z, s.y, 0.35, out)); assert.ok(Math.hypot(out[0] - s.x, out[1] - s.z) > 0.3); } assert.ok(n > 3, `${n}`);
});
test('fires: only the cone triangles of a campfire or brazier are folded away', () => {
  const kit = new Uint8Array(24); kit[3] = kit[7] = kit[11] = 200; const a = [0, 1, 2, 3, 4, 5]; assert.equal(snuffCones('campfire', a, 0, 6, kit), 1); assert.deepEqual(a, [0, 0, 0, 3, 4, 5]); assert.equal(snuffCones('barrel', a, 0, 6, kit), 0);
});
test('farms: every milker sits beside a cow at a stool, with a bucket under the udder', () => {
  assert.ok(farm.milkers.length >= 8); for (const [look, x, z] of farm.milkers) { assert.ok(['fisher', 'matron'].includes(look)); const near = (n, r) => farm.props.some((p) => p[0] === n && Math.hypot(p[1] - x, p[2] - z) < r); assert.ok(near('stool', 0.1) && near('bucket', 1)); assert.ok(farm.cows.some((c) => c[5] === 1 && Math.hypot(c[0] - x, c[1] - z) < 1.1)); }
  for (const p of farm.props) assert.ok(props[p[0]], p[0]);
  const b = gunzipSync(readFileSync(url('milking.bin'))), n = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + n)); for (const c of h) { assert.equal(c.len, c.frames * c.joints * 12); assert.ok(4 + n + c.at + c.len * 2 <= b.length); } assert.deepEqual(h.map((c) => c.name).sort(), ['fisher', 'matron']);
  // herd.bin 放在資產倉（#684），主倉與 CI 沒有原檔時改看清單登記的大小
  const size = existsSync(url('herd.bin')) ? statSync(url('herd.bin')).size : JSON.parse(readFileSync(new URL('./asset-manifest.json', import.meta.url), 'utf8')).files['disc/data/herd.bin']?.bytes; assert.ok(size > 0 && size < 3 * 2 ** 20);
});
test('salt pans: a flight of steps joins each terrace to a neighbour, feet on one floor and landing over the next', () => {
  const s = json('scene_saltworks.json'), steps = s.i.filter((e) => e[0] === 'salt_steps'); assert.ok(steps.length >= 26);
  const floor = (x, z) => { let y = -1e9; for (const t of s.w) { const X = t.map((p) => p[0]), Z = t.map((p) => p[2]), Y = t.map((p) => p[1]); if (Math.max(...Y) - Math.min(...Y) < 0.01 && x >= Math.min(...X) && x <= Math.max(...X) && z >= Math.min(...Z) && z <= Math.max(...Z)) y = Math.max(y, Y[0]); } return y; };
  for (const [, m] of steps) { const p = (z) => [m[12] + z * m[8], m[14] + z * m[10]], top = m[13] + 3 * m[5]; assert.ok(Math.abs(floor(...p(0)) - m[13]) < 0.05, `foot ${m[12]}, ${m[14]}`); const d = top - floor(...p(-6.4)); assert.ok(d > -0.05 && d < 0.45, `landing ${d.toFixed(2)}`); assert.ok(3 * m[5] / 3.9 < 1.05); }
});
test('salt mine: the portal leads through an adit into a hall with nothing in the way', () => {
  assert.ok(place.names.includes('s_saltmine') && !place.names.includes('s_saltridge')); const c = props.s_saltmine.c; const free = (x, z) => c.every((q) => { if (q.y[1] < 0.6 || q.y[0] > 1.7) return true; if (q.k === 'cyl') return Math.hypot(q.c[0] - x, q.c[1] - z) > q.r + 0.35; const ux = q.b[0] - q.a[0], uz = q.b[1] - q.a[1], t = Math.max(0, Math.min(1, ((x - q.a[0]) * ux + (z - q.a[1]) * uz) / (ux * ux + uz * uz || 1))); return Math.hypot(x - q.a[0] - ux * t, z - q.a[1] - uz * t) > q.t + 0.35; });
  for (let z = 6; z > -28; z -= 0.5) assert.ok(free(-1.1, z), `blocked at z ${z}`); assert.ok(!free(12, -21.5) || !free(11, -21.5) || !free(10.6, -21.5));
});
test('packed colliders: walls registered in the outer disc still muffle sound, and a lowered one no longer does', async () => {
  const { blocked } = await import('./acoustics.js'); F.field.cols.clear(); F.addCollider({ x: 905, z: 898, x2: 905, z2: 906, r: 0.18, y0: 40, y1: 44 });
  const a = { x: 901, y: 40, z: 902 }, b = { x: 909, y: 40, z: 902 }; assert.equal(blocked(a, b, null), true); for (const c of F.field.cols.get(Math.floor(905 / 4) * 8192 + Math.floor(902 / 4))) c.y0 = c.y1 = -1e9; assert.equal(blocked(a, b, null), false); F.field.cols.clear(); assert.equal(F.field.cols.get(226 * 8192 + 225), undefined);
});
