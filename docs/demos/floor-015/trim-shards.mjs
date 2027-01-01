// ai_assisted: true · human_reviewed: false
// node docs/demos/floor-015/trim-shards.mjs <素材所在根目錄>  → 寫入 disc/data/shards.json
// 1. 太窄的碎條：沿表面離開口邊緣不到 REACH 公尺，而且不和任何較寬的岩面相連。
// 2. 冒出地形的小塊：岩體大半藏在地形裡，只有不到 ISLAND 平方公尺露在外面。拿掉後看到的是後方的地形。
// 3. 貼著地形忽進忽出的陡面：凸出不到 1 公尺，而且離真正露在外面的岩體超過 SKIRT 公尺。
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { registerHooks } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MeshoptDecoder } from '../floor-010/vendor/libs/meshopt_decoder.module.js';
import { KIT_LAYERS } from './disc/kit-layers.js';
import { field, decodeHeight, decodeControl, supportPaving, CELL } from './disc/field.js';
import { shapeLand } from './disc/earthworks.js';
import { clearRubble, despike } from './disc/despike.js';
import { shown } from './disc/cliff.js';
const three = new URL('../floor-041/three.module.min.js', import.meta.url).href;
registerHooks({ resolve: (name, ctx, next) => next(name === 'three' ? three : name, ctx) });
const { buildFieldTextures } = await import('./disc/terrain.js');
const only = process.argv[3];
if (!only) { // 四個場景各開一個行程同時算
  const all = await Promise.all(['cave', 'market', 'plaza', 'saltworks'].map((scene) => new Promise((done, fail) => {
    const p = spawn(process.execPath, [fileURLToPath(import.meta.url), process.argv[2], scene], { stdio: ['ignore', 'pipe', 'inherit'] }); let text = '';
    p.stdout.on('data', (d) => { text += d; }); p.on('close', (code) => (code ? fail(new Error(`${scene}: ${code}`)) : done(JSON.parse(text))));
  })));
  writeFileSync(new URL('./disc/data/shards.json', import.meta.url), JSON.stringify(Object.assign({}, ...all)) + '\n'); process.exit();
}
const json = (f) => JSON.parse(readFileSync(new URL(`./disc/data/${f}.json`, import.meta.url))), bin = (f) => gunzipSync(readFileSync(resolve(process.argv[2], `disc/data/${f}.bin`)));
const meta = json('meta'); field.H = decodeHeight(bin('height')); field.C = decodeControl(bin('control'));
supportPaving(field.H, meta.scenes); shapeLand(field, json('earthworks')); clearRubble(field.H, Object.values(meta.scenes)); despike(field.H);
buildFieldTextures({ capabilities: { getMaxAnisotropy: () => 1 } });
/** 場景範圍內推擠後的地形，投影成 0.5 公尺一格的高度 */
function ground([cx, , cz], R = 130) {
  const S = 0.5, n = (2 * R) / S, Y = new Float32Array(n * n).fill(-1e9), step = CELL / 4, m = Math.ceil((2 * R + 24) / step), p = new Float64Array((m + 1) ** 2 * 3);
  for (let j = 0; j <= m; j++) for (let i = 0; i <= m; i++) shown(cx - R - 12 + i * step, cz - R - 12 + j * step, p, (j * (m + 1) + i) * 3);
  const tri = (a, b, c) => { const X = (k) => (p[k] - cx + R) / S, Z = (k) => (p[k + 2] - cz + R) / S, d = (X(b) - X(a)) * (Z(c) - Z(a)) - (X(c) - X(a)) * (Z(b) - Z(a)); if (Math.abs(d) < 1e-9) return;
    for (let z = Math.max(0, Math.ceil(Math.min(Z(a), Z(b), Z(c)))); z <= Math.min(n - 1, Math.max(Z(a), Z(b), Z(c))); z++) for (let x = Math.max(0, Math.ceil(Math.min(X(a), X(b), X(c)))); x <= Math.min(n - 1, Math.max(X(a), X(b), X(c))); x++) {
      const v = ((x - X(a)) * (Z(c) - Z(a)) - (X(c) - X(a)) * (z - Z(a))) / d, w = ((X(b) - X(a)) * (z - Z(a)) - (x - X(a)) * (Z(b) - Z(a))) / d; if (v < 0 || w < 0 || v + w > 1) continue;
      const y = p[a + 1] + v * (p[b + 1] - p[a + 1]) + w * (p[c + 1] - p[a + 1]), k = z * n + x; if (y > Y[k]) Y[k] = y;
    } };
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const a = (j * (m + 1) + i) * 3, b = a + 3, c = a + (m + 1) * 3; tri(a, c, b); tri(b, c, c + 3); }
  return (x, z, wide = 0) => { const i = Math.round((x - cx + R) / S), j = Math.round((z - cz + R) / S); let y = -1e9; for (let b = -wide; b <= wide; b++) for (let a = -wide; a <= wide; a++) if (i + a >= 0 && j + b >= 0 && i + a < n && j + b < n && a * a + b * b <= wide * wide) y = Math.max(y, Y[(j + b) * n + i + a]); return y; };
}
const REACH = 2, ISLAND = 45, SKIRT = 4, dir = resolve(process.argv[2], 'models/disc'), out = {};
const natural = new Set(KIT_LAYERS.flatMap((l, i) => (/^(cliff_|salt_rock|grass_|heath)/.test(l[0]) ? [i] : [])));
await MeshoptDecoder.ready;
function read(file) {
  const b = readFileSync(resolve(dir, file)), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), base = 28 + n;
  const v = j.bufferViews.map((w) => { const e = w.extensions.EXT_meshopt_compression, o = new Uint8Array(e.count * e.byteStride); MeshoptDecoder.decodeGltfBuffer(o, e.count, e.byteStride, new Uint8Array(b.subarray(base + e.byteOffset, base + e.byteOffset + e.byteLength)), e.mode, e.filter || 'NONE'); return o; });
  const items = j.nodes.map((nd) => { const p = j.meshes[nd.mesh].primitives[0], a = j.accessors[p.attributes.POSITION], i = j.accessors[p.indices], [, cls, lod] = nd.name.split('|'); return { cls, lod, v0: (a.byteOffset || 0) / 8, i0: (i.byteOffset || 0) / 4, ni: i.count, off: nd.translation, sc: nd.scale[0] }; });
  return { file, bytes: b.length, P: new Uint16Array(v[0].buffer), K: v[4], I: new Uint32Array(v[5].buffer), items };
}
for (const scene of [only]) {
  const groups = {}, files = readdirSync(dir).filter((f) => f.startsWith(`scene_${scene}_`)).sort().map(read);
  for (const p of files) p.items.forEach((m, id) => { if (/^(far-)?kit/.test(m.cls)) (groups[(m.cls.startsWith('far-') ? 'far' : 'near') + m.lod] ??= []).push([p, m, id]); });
  const at = meta.scenes[scene], top = ground(at), cs = Math.cos(at[3]), sn = Math.sin(at[3]);
  for (const [name, parts] of Object.entries(groups)) {
    const ids = new Map(), pos = [], tri = [];
    for (const [p, m, id] of parts) for (let t = 0; t < m.ni; t += 3) {
      const q = [0, 1, 2].map((c) => { const v = (p.I[m.i0 + t + c] + m.v0) * 4, a = [0, 1, 2].map((x) => m.off[x] + (p.P[v + x] * m.sc) / 65535), h = a.map((x) => Math.round(x * 25)).join(); let i = ids.get(h); if (i === undefined) { ids.set(h, (i = pos.length)); pos.push(a); } return i; });
      if (q[0] !== q[1] && q[1] !== q[2] && q[0] !== q[2]) tri.push([q, p, id, t / 3, natural.has(p.K[(p.I[m.i0 + t] + m.v0) * 4])]);
    }
    const edges = new Map(), near = pos.map(() => []), W = pos.length;
    for (const [q] of tri) for (let e = 0; e < 3; e++) { const a = Math.min(q[e], q[(e + 1) % 3]), b = Math.max(q[e], q[(e + 1) % 3]), h = a * W + b, n = edges.get(h) || 0; edges.set(h, n + 1); if (!n) { const l = Math.hypot(...pos[a].map((x, i) => x - pos[b][i])); near[a].push(b, l); near[b].push(a, l); } }
    const spread = (from, max) => { // 沿網格邊的距離
      const d = new Float64Array(W).fill(Infinity), B = [], put = (i, v) => (B[Math.floor(v * 20)] ??= []).push(i);
      for (const i of from) { d[i] = 0; put(i, 0); }
      for (let b = 0; b <= max * 20; b++) for (let n = 0; B[b] && n < B[b].length; n++) { const i = B[b][n], a = near[i]; if (Math.floor(d[i] * 20) < b) continue; for (let e = 0; e < a.length; e += 2) { const v = d[i] + a[e + 1]; if (v <= max && v < d[a[e]]) { d[a[e]] = v; put(a[e], v); } } }
      return d;
    };
    const rim = new Set(); for (const [h, n] of edges) if (n === 1) { rim.add(Math.floor(h / W)); rim.add(h % W); }
    const inner = []; spread(rim, REACH).forEach((v, i) => { if (v === Infinity) inner.push(i); });
    const wide = spread(inner, REACH * 1.5); let count = 0, islands = 0;
    // 露在地形外的岩面依相連關係分塊
    const out3 = pos.map(([x, y, z]) => y > top(at[0] + x * cs + z * sn, at[2] - x * sn + z * cs)), root = pos.map((_, i) => i), find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
    const face = tri.map(([q]) => q.some((i) => out3[i])), size = new Map(), shut = new Set(), stone = new Set();
    tri.forEach(([q], n) => { if (face[n]) { root[find(q[0])] = find(q[1]); root[find(q[1])] = find(q[2]); } });
    tri.forEach(([q, , , , rock], n) => { if (!face[n]) return; const r0 = find(q[0]), [a, b, c] = q.map((i) => pos[i]), u = b.map((v, i) => v - a[i]), v = c.map((w, i) => w - a[i]); size.set(r0, (size.get(r0) || 0) + Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2); if (!rock) stone.add(r0); if (!q.every((i) => out3[i]) || q.some((i) => rim.has(i))) shut.add(r0); });
    const world = pos.map(([x, y, z]) => [at[0] + x * cs + z * sn, y, at[2] - x * sn + z * cs]), proud = world.map(([x, y, z], i) => out3[i] && y > top(x, z, 2) + 0.2);
    // 真正露在外面、面積夠大的岩體
    const root2 = pos.map((_, i) => i), f2 = (i) => { while (root2[i] !== i) i = root2[i] = root2[root2[i]]; return i; }, bulk = new Map();
    for (const [q] of tri) if (q.every((i) => proud[i])) { root2[f2(q[0])] = f2(q[1]); root2[f2(q[1])] = f2(q[2]); }
    const turn = tri.map(([q]) => { const [a, b, c] = q.map((i) => pos[i]), u = b.map((v, i) => v - a[i]), v = c.map((w, i) => w - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; return [l / 2, Math.abs(n[1]) / l]; });
    tri.forEach(([q], n) => { if (q.every((i) => proud[i])) { const k = f2(q[0]); bulk.set(k, (bulk.get(k) || 0) + turn[n][0]); } });
    const held = spread(pos.flatMap((_, i) => (proud[i] && (bulk.get(f2(i)) || 0) >= ISLAND ? [i] : [])), SKIRT);
    const graze = (q, n) => face[n] && turn[n][1] < 0.7 && q.every((i) => held[i] === Infinity);
    const loose = (q, n) => { if (!face[n]) return false; const r0 = find(q[0]); return size.get(r0) < ISLAND && shut.has(r0) && !stone.has(r0); };
    for (const [n, [q, p, id, t, rock]] of tri.entries()) if (rock && (q.every((i) => wide[i] === Infinity) || ((loose(q, n) || graze(q, n)) && ++islands))) { ((out[p.file] ??= { bytes: p.bytes, items: {} }).items[id] ??= []).push(t); count++; }
    console.error(scene, name, count, '/', tri.length, 'islands', islands);
  }
}
for (const f of Object.values(out)) for (const id in f.items) { const runs = []; let end = 0; for (const t of f.items[id].sort((a, b) => a - b)) if (t === end && runs.length) { runs[runs.length - 1]++; end++; } else { runs.push(t - end, 1); end = t + 1; } f.items[id] = runs; }
process.stdout.write(JSON.stringify(out));
