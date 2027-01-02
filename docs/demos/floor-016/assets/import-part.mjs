// 把外部模型（例如 AI 生成的 GLB）換進本層的模型包，節點名稱不變，遊戲程式不用改。
//
//   node import-part.mjs 模型包.glb --list
//   node import-part.mjs 模型包.glb 部位 新模型.glb 輸出.glb [選項]
//
//   --turn x,y,z    先依序繞 X、Y、Z 轉幾度，讓正面朝 +Z、頭朝 +Y
//   --scale 1.1     對齊原部位大小以後，再放大或縮小
//   --move x,y,z    對齊原部位中心以後，再移動幾公尺
//   --tris 12000    面數，預設與原部位相同
//   --rough 0.8     新模型沒有粗糙度貼圖時使用的粗糙度
//
// 做法：貼圖烤成頂點色（RGB 是 sRGB 固有色，A 是粗糙度）→ 焊接 → 對齊 → 減面 → 遠景用的 _lo → 量化與 Meshopt 壓縮。
// 需要：npm i @gltf-transform/core @gltf-transform/extensions meshoptimizer sharp
// 匯入前先確認模型的來源與授權。ai_assisted: true，human_reviewed: false。
import fs from 'node:fs';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const argv = process.argv.slice(2), opt = {}, files = [];
for (let i = 0; i < argv.length; i++) if (argv[i] === '--list') opt.list = true; else if (argv[i].startsWith('--')) opt[argv[i].slice(2)] = argv[++i]; else files.push(argv[i]);
const [pack, part, source, output] = files, fail = m => { console.error(m); process.exit(1); };
if (!pack || (!opt.list && !output)) fail('用法：node import-part.mjs 模型包.glb 部位 新模型.glb 輸出.glb [--turn x,y,z] [--scale n] [--move x,y,z] [--tris n] [--rough n]');
const numbers = (s, d) => (s ? s.split(',').map(Number) : d), turn = numbers(opt.turn, [0, 0, 0]), move = numbers(opt.move, [0, 0, 0]), grow = +(opt.scale ?? 1);
if ([...turn, ...move, grow].some(Number.isNaN)) fail('--turn、--move、--scale 要填數字');

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(pack), nodes = new Map(doc.getRoot().listNodes().filter(n => n.getMesh()).map(n => [n.getName(), n]));
const trisOf = n => n.getMesh().listPrimitives().reduce((s, p) => s + p.getIndices().getCount() / 3, 0);

// ── 幾何工具 ──
const apply = (m, p, w = 1) => [0, 1, 2].map(i => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i] * w);
const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
/** 法線要用反轉置矩陣，非等比縮放或鏡射時才會正確 */
function normalMatrix(m) {
  const [a, b, c, , d, e, f, , g, h, i] = m;
  return [e * i - f * h, f * g - d * i, d * h - e * g, 0, c * h - b * i, a * i - c * g, b * g - a * h, 0, b * f - c * e, c * d - a * f, a * e - b * d, 0, 0, 0, 0, 1];
}
function spin([rx, ry, rz]) {
  const d = Math.PI / 180, about = (axis, t) => p => { const c = Math.cos(t * d), s = Math.sin(t * d), [i, j] = axis === 0 ? [1, 2] : axis === 1 ? [2, 0] : [0, 1], q = [...p]; q[i] = p[i] * c - p[j] * s; q[j] = p[i] * s + p[j] * c; return q; };
  const steps = [about(0, rx), about(1, ry), about(2, rz)]; return p => steps.reduce((q, f) => f(q), p);
}
function box(pos) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < pos.length; i++) { const k = i % 3; if (pos[i] < lo[k]) lo[k] = pos[i]; if (pos[i] > hi[k]) hi[k] = pos[i]; }
  return { size: hi.map((h, k) => h - lo[k]), mid: hi.map((h, k) => (h + lo[k]) / 2) };
}
const partBox = n => { const m = n.getWorldMatrix(), out = [], v = [0, 0, 0]; for (const p of n.getMesh().listPrimitives()) { const a = p.getAttribute('POSITION'); for (let i = 0; i < a.getCount(); i++) out.push(...apply(m, a.getElement(i, v))); } return box(out); };

if (opt.list) { for (const [name, n] of nodes) if (!name.endsWith('_lo')) console.log(name.padEnd(16), String(trisOf(n)).padStart(6), '面 ', partBox(n).size.map(s => s.toFixed(2)).join(' × '), '公尺', nodes.has(name + '_lo') ? '（含 _lo）' : ''); process.exit(0); }
const target = nodes.get(part) || fail(`模型包裡沒有「${part}」。用 --list 看有哪些部位。`);

// ── 顏色 ──
const toLinear = c => (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4), toSRGB = c => (c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
/** 解開貼圖；取樣時平均一小塊，避免單一像素的雜點變成頂點色 */
async function sampler(texture) {
  if (!texture) return null; const { data, info } = await sharp(Buffer.from(texture.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), { width: W, height: H } = info, r = Math.max(1, Math.round(W / 700));
  return (u, v) => { const x = Math.floor((u - Math.floor(u)) * W), y = Math.floor((v - Math.floor(v)) * H), sum = [0, 0, 0]; let n = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const k = (((y + j + H) % H) * W + ((x + i + W) % W)) * 4; for (let c = 0; c < 3; c++) sum[c] += data[k + c]; n++; } return sum.map(s => s / n / 255); };
}

// ── 讀入新模型：套用節點變形與轉向，面數太少先細分，烤顏色，依位置焊接 ──
const want = +(opt.tris ?? trisOf(target)); if (!(want >= 20)) fail('--tris 要填 20 以上的數字');
const from = await io.read(source), rotate = spin(turn), key = new Map(), P = [], N = [], C = [], count = [], index = [], solid = [];
for (const node of from.getRoot().listNodes()) for (const prim of node.getMesh()?.listPrimitives() || []) if (prim.getMode() === 4) solid.push([node, prim]);
if (!solid.length) fail('新模型裡沒有三角形網格');
const reach = Math.max(...solid.map(([n]) => { const b = partBox(n); return Math.max(...b.size, ...b.mid.map(Math.abs)); })), cell = reach * 2e-5;
const faces = solid.reduce((s, [, p]) => s + (p.getIndices() || p.getAttribute('POSITION')).getCount() / 3, 0), rounds = Math.min(4, Math.max(0, Math.ceil(Math.log(want * 3 / faces) / Math.log(4))));

for (const [node, prim] of solid) {
  const m = node.getWorldMatrix(), nm = normalMatrix(m), pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL'), uv = prim.getAttribute('TEXCOORD_0'), col = prim.getAttribute('COLOR_0'), mat = prim.getMaterial();
  const base = mat?.getBaseColorFactor() || [1, 1, 1, 1], rough = mat ? mat.getRoughnessFactor() : 1, paint = uv && await sampler(mat?.getBaseColorTexture()), gloss = uv && await sampler(mat?.getMetallicRoughnessTexture());
  const verts = Array.from({ length: pos.getCount() }, (_, i) => ({ p: rotate(apply(m, pos.getElement(i, []))), n: nor ? rotate(unit(apply(nm, nor.getElement(i, []), 0))) : [0, 0, 0], t: uv ? uv.getElement(i, []) : null, c: col ? col.getElement(i, []) : [1, 1, 1, 1] }));
  let tris = prim.getIndices() ? Array.from(prim.getIndices().getArray()) : verts.map((_, i) => i);
  for (let r = 0; r < rounds; r++) {
    const mids = new Map(), next = [], mean = (a, b) => a && a.map((x, i) => (x + b[i]) / 2);
    const half = (i, j) => { const k = i < j ? `${i},${j}` : `${j},${i}`; if (!mids.has(k)) { const a = verts[i], b = verts[j]; mids.set(k, verts.push({ p: mean(a.p, b.p), n: mean(a.n, b.n), t: mean(a.t, b.t), c: mean(a.c, b.c) }) - 1); } return mids.get(k); };
    for (let i = 0; i < tris.length; i += 3) { const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]], x = half(a, b), y = half(b, c), z = half(c, a); next.push(a, x, z, x, b, y, z, y, c, x, y, z); } tris = next;
  }
  const map = verts.map(q => {
    const k = q.p.map(x => Math.round(x / cell)).join(); let id = key.get(k); if (id === undefined) { key.set(k, id = count.length); P.push(...q.p); N.push(0, 0, 0); C.push(0, 0, 0, 0); count.push(0); }
    const tex = paint ? paint(...q.t).map(toLinear) : [1, 1, 1]; for (let c = 0; c < 3; c++) { N[id * 3 + c] += q.n[c]; C[id * 4 + c] += toSRGB(clamp(tex[c] * base[c] * q.c[c])); }
    C[id * 4 + 3] += gloss ? clamp(gloss(...q.t)[1] * rough) : +(opt.rough ?? rough); count[id]++; return id;
  });
  for (let i = 0; i < tris.length; i += 3) { const v = [map[tris[i]], map[tris[i + 1]], map[tris[i + 2]]]; if (v[0] !== v[1] && v[1] !== v[2] && v[2] !== v[0]) index.push(...v); }
}
count.forEach((n, i) => { for (let c = 0; c < 4; c++) C[i * 4 + c] /= n; });
if (!solid.some(([, p]) => p.getAttribute('NORMAL'))) for (let i = 0; i < index.length; i += 3) { // 沒附法線就由面積加權算
  const [a, b, c] = [0, 1, 2].map(j => P.slice(index[i + j] * 3, index[i + j] * 3 + 3)), u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) N[index[i + j] * 3 + k] += n[k];
}

// ── 對齊原部位：三軸比例取中位數，不會被單獨突出的角或刀尖帶偏 ──
const old = partBox(target), now = box(P), ratio = old.size.map((s, k) => s / Math.max(now.size[k], 1e-6)).sort((a, b) => a - b)[1] * grow;
for (let i = 0; i < P.length; i++) P[i] = (P[i] - now.mid[i % 3]) * ratio + old.mid[i % 3] + move[i % 3];

// ── 減面、量化、寫回節點 ──
function write(node, tris) {
  const attr = new Float32Array(count.length * 7); for (let i = 0; i < count.length; i++) { const n = unit([N[i * 3], N[i * 3 + 1], N[i * 3 + 2]]); attr.set([...n, C[i * 4], C[i * 4 + 1], C[i * 4 + 2], C[i * 4 + 3]], i * 7); }
  const [picked] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(index), new Float32Array(P), 3, attr, 7, [.4, .4, .4, .9, .9, .9, .3], null, Math.min(Math.round(tris) * 3, index.length), 1, ['Prune']), [remap, unique] = MeshoptSimplifier.compactMesh(picked);
  const pos = new Float32Array(unique * 3), nor = new Int8Array(unique * 3), col = new Uint8Array(unique * 4); remap.forEach((to, i) => { if (to === 0xffffffff) return; for (let c = 0; c < 3; c++) { pos[to * 3 + c] = P[i * 3 + c]; nor[to * 3 + c] = Math.round(attr[i * 7 + c] * 127); } for (let c = 0; c < 4; c++) col[to * 4 + c] = Math.round(clamp(C[i * 4 + c]) * 255); });
  const b = box(pos), half = Math.max(...b.size) / 2 || 1, q = Int16Array.from(pos, (v, i) => Math.round(clamp((v - b.mid[i % 3]) / half, -1, 1) * 32767)), buffer = doc.getRoot().listBuffers()[0], make = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const prim = doc.createPrimitive().setIndices(make('SCALAR', unique < 65535 ? Uint16Array.from(picked) : picked)).setAttribute('POSITION', make('VEC3', q).setNormalized(true)).setAttribute('NORMAL', make('VEC3', nor).setNormalized(true)).setAttribute('COLOR_0', make('VEC4', col).setNormalized(true)), mesh = node.getMesh();
  for (const p of mesh.listPrimitives()) { mesh.removePrimitive(p); for (const a of [p.getIndices(), ...p.listAttributes()]) a.dispose(); p.dispose(); }
  mesh.addPrimitive(prim); node.setRotation([0, 0, 0, 1]).setTranslation(b.mid).setScale([half, half, half]); return picked.length / 3;
}
const low = nodes.get(part + '_lo'), lowTris = low ? trisOf(low) : 0, was = trisOf(target), got = write(target, want), gotLow = low ? write(low, Math.round(lowTris * want / was)) : 0;
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE }); await io.write(output, doc);
const bytes = fs.statSync(output).size; console.log(`${part}：${was} → ${got} 面${low ? `，_lo ${lowTris} → ${gotLow} 面` : ''}；縮放 ${ratio.toFixed(4)}；${output} ${(bytes / 1e6).toFixed(2)} MB${bytes > 3e6 ? '（超過單檔 3 MB 上限，請降低 --tris）' : ''}`);
