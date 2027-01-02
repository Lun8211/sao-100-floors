// confall.js — 第 61 层 針葉島的两级瀑布、水潭、溪、水雾（2026-12-27 整座重做）
//   泉水 → 21 米的第一级 → 水潭 → 从圆木桥下面流过 → 18 米的第二级 → 木屋旁边的水潭 → 一小段急流 → 湾里
//   水怎么画（贴图、着色器、水珠、水雾）跟迷宮島同一套（labfalls.js 的 WATER），这里只照 conplan.js 的 BROOK 铺网格、拍这一块的高度图
//   叫画次数：远的 1 次；近的 5 次（水面、瀑布、水珠、雾先画到小图、小图贴回来）
import * as THREE from 'three';
import { WATER } from './labfalls.js';
import { TW } from './labplan.js';
import { CI, BROOK, FALLS, POOLS, at, toL } from './conplan.js';
import * as LF from './lodfade.js';   // 换远近模型时慢慢渐变

const { min, max, abs, floor, round, hypot, sin, cos, exp, sqrt, PI } = Math, TAU = PI * 2, cl = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const dice = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const HB = { s: -92, t: -50, w: 118, d: 64 }, f1 = (v) => { const q = String(+(+v).toFixed(6)); return /[.e]/.test(q) ? q : q + '.0'; };   // 高度图盖哪一块（s、t 从哪里起，几米宽）
const GROUND = `
uniform sampler2D tH; uniform vec4 uAx;
float groundY(vec2 p, float lod) { vec2 q = p - vec2(${f1(CI.x)}, ${f1(CI.z)}); float s = dot(q, vec2(${f1(CI.ca)}, ${f1(CI.sa)})), t = q.y * ${f1(CI.ca)} - q.x * ${f1(CI.sa)}; return textureLod(tH, vec2((s - ${f1(HB.s)}) / ${f1(HB.w)}, (t - ${f1(HB.t)}) / ${f1(HB.d)}), lod).r + 20.0; }
`;
const geo = (A, idx) => { const g = new THREE.BufferGeometry(); for (const [k, a, n] of A) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(idx); return g; };
const DIR = FALLS.map(({ top, foot }) => { const a = BROOK[top], b = BROOK[foot], l = hypot(b.s - a.s, b.t - a.t); return { a, b, us: (b.s - a.s) / l, ut: (b.t - a.t) / l, l, h: a.y - b.y }; });   // 每一级：出水口 a、落脚 b、往哪掉

// 溪面分三段（中间是瀑布）：沿着水每 1.1 米一排，水潭那里照圆的宽
function rows(i0, i1, pool) {
  const L = []; let u = 0; for (let i = i0; i < i1; i++) { const p = BROOK[max(i0, i - 1)], a = BROOK[i], b = BROOK[i + 1], q = BROOK[min(i1, i + 2)], n = max(1, round(hypot(b.s - a.s, b.t - a.t) / 1.1)), cr = (k, v) => 0.5 * (2 * a[k] + (b[k] - p[k]) * v + (2 * p[k] - 5 * a[k] + 4 * b[k] - q[k]) * v * v + (3 * a[k] - p[k] - 3 * b[k] + q[k]) * v * v * v); for (let k = i === i0 ? 0 : 1; k <= n; k++) { const v = k / n, o = { s: cr('s', v), t: cr('t', v), y: mix(a.y, b.y, v), w: mix(a.w, b.w, v) }; if (L.length) { const z = L[L.length - 1]; u += hypot(o.s - z.s, o.t - z.t); } o.u = u; L.push(o); } }
  L.forEach((o, i) => { const a = L[max(0, i - 1)], b = L[min(L.length - 1, i + 1)], l = hypot(b.s - a.s, b.t - a.t) || 1; o.ds = (b.s - a.s) / l; o.dt = (b.t - a.t) / l; o.sl = cl((a.y - b.y) / l, 0, 0.8); let hw = o.w + 1.3; o.pool = 0; if (pool) { const e = hypot(o.s - pool.s, o.t - pool.t); if (e < pool.r + 2.5) { hw = max(hw, sqrt((pool.r + 2.5) ** 2 - e * e)); } o.pool = ss(pool.r + 3, pool.r - 1.5, e); } o.hw = hw; }); return L;
}
export function buildConFall(ctx) {
  const { scene, camera, renderer, sun, lo } = ctx, hemi = scene.children.find((o) => o.isHemisphereLight), rnd = dice(6161), rest = ctx.rest;
  const col = () => ({ value: new THREE.Color() }), U = { uT: { value: 0 }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uSunC: col(), uSkyC: col(), uGndC: col(), uSkyH: col(), uSkyZ: col(), uTeal: col(), uTW: { value: new THREE.Vector4(TW.x, TW.z, TW.r, ctx.ceil || TW.ceil) }, uAx: { value: new THREE.Vector4() }, uPh: { value: new THREE.Vector4() }, uPw: { value: new THREE.Vector4() }, uPx: { value: 0.001 }, uBow: { value: 0 }, tF: { value: null }, tS: { value: null }, tM: { value: null }, tH: { value: null } };
  const mat = (name, vs, fs, o = {}) => { const m = new THREE.ShaderMaterial({ uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...U }, vertexShader: vs, fragmentShader: fs.replace(WATER.GROUND, GROUND), transparent: true, depthWrite: false, premultipliedAlpha: true, fog: true, defines: lo ? { LITE: 1 } : {}, ...o }); m.name = name; return m; };
  const mesh = (g, m, order, mir) => { const o = new THREE.Mesh(g, m); o.name = m.name; o.renderOrder = order; o.matrixAutoUpdate = false; if (!mir) o.userData.noMirror = true; g.computeBoundingSphere(); return o; };
  const SEG = [rows(0, FALLS[0].top, null), rows(FALLS[0].foot, FALLS[1].top, POOLS[0]), rows(FALLS[1].foot, BROOK.length - 1, POOLS[1])];

  // ───── 远的：两条会动的白线、溪面几段（从城里看得到湾底有瀑布）─────
  let far; {
    const P = [], K = [], W = [], I = [], strip = (pts, hw, seed, kind) => pts.forEach(([x, y, z, tx, tz, t], i) => { const b = P.length / 3, f = i / (pts.length - 1); for (const q of [-1, 0, 1]) { P.push(x, y, z); K.push(q, t, f, kind); W.push(tx, tz, typeof hw === 'function' ? hw(i) : hw * (0.85 + 0.35 * f), seed); } if (i) for (const q of [0, 1]) I.push(b - 3 + q, b + q, b - 2 + q, b - 2 + q, b + q, b + 1 + q); });
    const puff = (x, y, z, s, seed) => { const b = P.length / 3; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(x, y, z); K.push(u, v, 0, 2); W.push(0, 0, s, seed); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
    const tw = (us, ut) => { const [x0, z0] = at(0, 0), [x1, z1] = at(-ut, us); return [x1 - x0, z1 - z0]; };
    DIR.forEach((D, j) => { const T = WATER.dropT(D.h), L = [], [tx, tz] = tw(D.us, D.ut); for (let i = 0; i <= 12; i++) { const t = (i / 12) * T, q = (D.l * i) / 12 + 0.4, [x, z] = at(D.a.s + D.us * q, D.a.t + D.ut * q); L.push([x, D.a.y + 0.2 - WATER.dropY(t), z, tx, tz, t]); } strip(L, D.a.w * 0.95, 0.3 + 0.4 * j, 0); for (const e of [-0.5, 0.5]) { const [x, z] = at(D.b.s + D.us - D.ut * e * 4, D.b.t + D.ut + D.us * e * 4); puff(x, D.b.y + 2.4, z, 6.5, 0.2 + 0.3 * j + e * 0.2); } });
    for (const L of SEG) { const Q = L.filter((_, i) => i % 3 === 0 || i === L.length - 1); strip(Q.map((o, i) => { const [x, z] = at(o.s, o.t), [tx, tz] = tw(o.ds, o.dt); return [x, o.y + 0.12, z, tx, tz, i]; }), (i) => Q[i].hw - 1, 0.1, 1); }
    far = mesh(geo([['position', P, 3], ['aK', K, 4], ['aW', W, 4]], I), mat('針葉島远处的瀑布', WATER.FAR_VS, WATER.FAR_FS, { side: THREE.DoubleSide }), 3, true); scene.add(far);
  }

  // ───── 近的 ─────
  let near = null, info = {}, shootH = null, hN = 0;
  ctx.near(700, async () => {
    const BASE = new URL('./textures/', import.meta.url).href, loader = new THREE.TextureLoader(), load = async (n, an) => { const t = await loader.loadAsync(BASE + n + '.jpg'); if (t.image.decode) await t.image.decode().catch(() => {}); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.anisotropy = lo ? 2 : an; if (renderer.initTexture) renderer.initTexture(t); return t; }, TX = Promise.all([load('lw_fall', 4), load('lw_surf', 4), load('lw_mist', 1)]);
    // ① 瀑布：每一条直线自己往下掉、碰到石头往外跳
    const FP = [], FU = [], FK = [], FI = [], FEET = [], C = lo ? 8 : 16, Rw = lo ? 12 : 26;
    for (const [j, D] of DIR.entries()) {
      const hw = D.a.w * 0.96, cols = []; let tE = 0, qE = 0; const H = (q, o) => { const [x, z] = at(D.a.s + D.us * q - D.ut * o, D.a.t + D.ut * q + D.us * o); return ctx.H(x, z); };
      for (let k = 0; k <= C; k++) {
        const v = (k / C) * 2 - 1, o0 = v * hw, wob = 0.35 * sin(v * 5 + j * 2); let q = -1.4, y = D.a.y + 0.05, vr = 2.3 + 0.5 * (1 - v * v), vy = 0, t = 0; const L = [[q, y, 0, o0]], dt = 0.06;
        for (let n = 0; n < 150 && y > D.b.y - 0.2; n++) { const yp = y; if (q > -0.3) vy -= 9.8 * dt; vr *= 0.992; vy *= 0.982; q += vr * dt; y += vy * dt; t += dt; const f = cl((D.a.y - y) / D.h), o = o0 * (1 + 0.10 * f) + wob * f, gy = H(q, o) + mix(0.08, 0.35, 1 - v * v); if (y < gy && q > 0) { y = min(gy, yp); const sl = cl((H(q - 0.4, o) - H(q + 0.4, o)) / 0.8, 0, 6), sp = min(hypot(vr, vy) * 0.97, 13), k2 = 1 / hypot(1, sl); vr = max(1.3, sp * k2); vy = -sp * k2 * sl; } L.push([q, y, t, o]); if (q > D.l + 6) break; }
        const len = [0]; for (let i = 1; i < L.length; i++) len.push(len[i - 1] + hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1])); const row = []; let m = 0; for (let i = 0; i <= Rw; i++) { const s = (len[len.length - 1] * i) / Rw; while (m < len.length - 2 && len[m + 1] < s) m++; const e = cl((s - len[m]) / max(1e-6, len[m + 1] - len[m])), A = L[m], B = L[min(m + 1, L.length - 1)]; row.push([0, 1, 2, 3].map((n) => mix(A[n], B[n], e))); } cols.push(row); if (abs(v) < 0.3) { tE = max(tE, t); qE = max(qE, q); }
      }
      const b = FP.length / 3, ed = 1 - 1.5 / hw; for (let i = 0; i <= Rw; i++) for (let k = 0; k <= C; k++) { const [q, y, t, o] = cols[k][i], v = (k / C) * 2 - 1, [x, z] = at(D.a.s + D.us * q - D.ut * o, D.a.t + D.ut * q + D.us * o); FP.push(x, y, z); FU.push(o, t); FK.push(i / Rw, cl((abs(v) - ed) / (1 - ed)) * (v < 0 ? -1 : 1), 3.7 + j * 5.3, 1); }
      for (let i = 0; i < Rw; i++) for (let k = 0; k < C; k++) { const p = b + i * (C + 1) + k, q = p + C + 1; FI.push(p, q, p + 1, p + 1, q, q + 1); } FEET.push({ D, q: qE, y: D.b.y, hw, h: D.h }); await rest();
    }
    const fg = geo([['position', FP, 3], ['aU', FU, 2], ['aK', FK, 4]], FI); fg.computeVertexNormals(); { const p = fg.attributes.position, n = fg.attributes.normal, [ux, uz] = (() => { const [a, b] = at(0, 0), [c, d] = at(DIR[0].us, DIR[0].ut); return [c - a, d - b]; })(); let w = 0; for (let i = 0; i < p.count; i++) w += ux * n.getX(i) + uz * n.getZ(i); if (w < 0) { const ix = fg.index.array; for (let i = 0; i < ix.length; i += 3) { const q = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = q; } fg.computeVertexNormals(); } }
    // ② 水面
    const SP = [], SF = [], SA = [], SI = [], K = lo ? 8 : 14;
    SEG.forEach((L, g) => {
      const F = g ? FEET[g - 1] : null, fs = F ? F.D.a.s + F.D.us * F.q : 0, ft = F ? F.D.a.t + F.D.ut * F.q : 0, b0 = SP.length / 3;
      L.forEach((o, i) => { for (let k = 0; k <= K; k++) {
        const v = (k / K) * 2 - 1, off = v * o.hw, s = o.s - o.dt * off, t = o.t + o.ds * off, [x, z] = at(s, t), sp = (1.0 + 4.6 * o.sl) * (1 - 0.6 * v * v); let es = 0, et = 0, di = 99; if (F) { const e = max(0, abs(-F.D.ut * (s - fs) + F.D.us * (t - ft)) - F.hw * 0.8); es = s - fs; et = t - ft; di = max(0.05, hypot(es * F.D.us + et * F.D.ut, e)); const l = hypot(es, et) || 1; es /= l; et /= l; }
        const rs = F ? 2.3 * exp(-di / 6) : 0, qs = mix(o.ds * sp, es * rs + o.ds * 0.3, o.pool), qt = mix(o.dt * sp, et * rs + o.dt * 0.3, o.pool), [x0, z0] = at(0, 0), [x1, z1] = at(qs, qt), last = i === L.length - 1, fan = g === 2 ? ss(L[L.length - 1].u - 9, L[L.length - 1].u, o.u) : 0, lip = g < 2 ? ss(L[L.length - 1].u - 4, L[L.length - 1].u, o.u) * 0.5 : 0, land = F ? exp(-((max(0, di - 1.4) / 2.6) ** 1.4)) : 0;
        SP.push(x, o.y - 0.16 * ss(0.8, 1, abs(v)) + (g === 2 ? 0.10 * fan : 0), z); SF.push(x1 - x0, z1 - z0, cl(0.98 * land + (F ? 0.2 * exp(-di / 5) : 0) + lip + 1.15 * o.sl), di); SA.push(off, o.u + g * 40, fan > 0.02 ? -fan : o.pool, (last && g === 2 ? 0 : 1) * ss(1, 0.84, abs(v)));
      } if (i) for (let k = 0; k < K; k++) { const p = b0 + (i - 1) * (K + 1) + k, q = p + K + 1; SI.push(p, p + 1, q, p + 1, q + 1, q); } });
    });
    const sg = geo([['position', SP, 3], ['aF', SF, 4], ['aS', SA, 4]], SI); { const p = sg.attributes.position, ix = sg.index.array, a = ix[0], b = ix[1], c = ix[2], ny = (p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a)) - (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a)); if (ny < 0) for (let i = 0; i < ix.length; i += 3) { const q = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = q; } } await rest();
    // ③ 水珠、雾
    const PLATE = [], PG = [], DA = [[], [], []], MA = [[], [], []], half = lo ? 0.5 : 1, W2 = (us, ut) => { const [a, b] = at(0, 0), [c, d] = at(us, ut); return [c - a, d - b]; };
    FEET.forEach((F, j) => { const n = W2(F.D.us, F.D.ut), [x, z] = at(F.D.a.s + F.D.us * (F.q + 0.3), F.D.a.t + F.D.ut * (F.q + 0.3)), k = cl(F.h / 20, 0.5, 1.1);
      for (let i = 0; i < 120 * half; i++) { const o = (rnd() - 0.5) * 2.1 * F.hw; DA[0].push(x - n[1] * o, F.y - 0.05, z + n[0] * o, 1); DA[1].push(rnd(), rnd(), rnd(), rnd()); DA[2].push(n[0], n[1], (1.7 + 2.1 * rnd()) * k, 0.85 + 0.6 * rnd()); }
      for (let i = 0; i < 16 * half; i++) { const o = (rnd() - 0.5) * 3.0 * F.hw; MA[0].push(x - n[0] * 1.2 - n[1] * o, F.y + 0.6 + (i % 5) * 0.6, z - n[1] * 1.2 + n[0] * o, (3.6 + 2.6 * rnd()) * k); MA[1].push(rnd(), 6 + 4 * rnd(), 3.2, 4 + 3.5 * rnd()); MA[2].push(n[0], n[1], 0.25, j); }   /* 以落水的地方为中心，两边都有 */ PLATE.push(x + n[0] * 2, F.y + 5, z + n[1] * 2, 14 + F.hw); PG.push(j, 0, 0, 0); });
    const quad = (n, A) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n === 3 ? [0, 2, 0, -1.7320508, -1, 0, 1.7320508, -1, 0] : [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); if (n === 4) g.setIndex([0, 1, 2, 0, 2, 3]); A.forEach((a, i) => g.setAttribute('i' + 'ABC'[i], new THREE.InstancedBufferAttribute(new Float32Array(a), 4))); g.instanceCount = A[0].length / 4; return g; }, dg = quad(3, DA), mg = quad(4, MA);
    // ④ 高度图：地形和石头从正上方拍一张（水边、石头边的白沫照它画）；岩石那一支做好以后再拍一次
    const rt = new THREE.WebGLRenderTarget(lo ? 512 : 1024, lo ? 256 : 512, { type: THREE.HalfFloatType, format: THREE.RGFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true });
    const mt = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: `varying float vY; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vec2 q = w.xz - vec2(${f1(CI.x)}, ${f1(CI.z)}); float s = dot(q, vec2(${f1(CI.ca)}, ${f1(CI.sa)})), t = q.y * ${f1(CI.ca)} - q.x * ${f1(CI.sa)}; vY = w.y; gl_Position = vec4((s - ${f1(HB.s)}) / ${f1(HB.w)} * 2.0 - 1.0, (t - ${f1(HB.t)}) / ${f1(HB.d)} * 2.0 - 1.0, -w.y / 1000.0, 1.0); }`, fragmentShader: 'varying float vY; void main() { gl_FragColor = vec4(vY - 20.0, 0.0, 0.0, 1.0); }' }), cam = new THREE.Camera();
    shootH = () => { const sc = new THREE.Scene(), add = (g, m) => { const o = new THREE.Mesh(g, mt); if (m) { o.matrixAutoUpdate = false; o.matrix.copy(m); o.matrixWorld.copy(m); } o.frustumCulled = false; sc.add(o); }; add(ctx.land().geometry); let n = 1; scene.traverse((o) => { if (o.isMesh && /^conrock/.test(o.name) && !/far/.test(o.name) && o.geometry.attributes.position && !o.isInstancedMesh) { add(o.geometry, o.matrixWorld); n++; } }); hN = n;
      const r0 = renderer.getRenderTarget(), ac = renderer.autoClear, c0 = renderer.getClearColor(new THREE.Color()), a0 = renderer.getClearAlpha(), nu = renderer.shadowMap.needsUpdate, au = renderer.shadowMap.autoUpdate; renderer.shadowMap.needsUpdate = false; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.setClearColor(new THREE.Color().setRGB(-60, 0, 0, THREE.LinearSRGBColorSpace), 1); renderer.autoClear = true; renderer.render(sc, cam); renderer.setRenderTarget(r0); renderer.autoClear = ac; renderer.setClearColor(c0, a0); renderer.shadowMap.needsUpdate = nu; renderer.shadowMap.autoUpdate = au; };
    shootH(); U.tH.value = rt.texture; [U.tF.value, U.tS.value, U.tM.value] = await TX;
    const siz = new THREE.Vector2(), mist = mesh(mg, mat('針葉島的水雾', WATER.MIST_VS, WATER.MIST_FS), 0, false), MS = new THREE.Scene(), MR = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }), UP = { tMist: { value: MR.texture }, uOn: { value: 1 }, uRow: { value: 100 } }, plate = mesh(quad(4, [PLATE, PG]), mat('針葉島贴回去的水雾', WATER.PLATE_VS, WATER.PLATE_FS), 6, false), c1 = new THREE.Color(); Object.assign(plate.material.uniforms, UP); mist.frustumCulled = false; MS.add(mist);
    plate.onBeforeRender = (r, sc, cm) => { UP.uOn.value = cm === camera ? 1 : 0; if (cm !== camera) return; r.getDrawingBufferSize(siz); const w = max(8, round(siz.x / 6)), h = max(8, round(siz.y / 6)); if (MR.width !== w || MR.height !== h * 3) MR.setSize(w, h * 3); UP.uRow.value = h;
      const rt0 = r.getRenderTarget(), ac = r.autoClear, a0 = r.getClearAlpha(), au = r.shadowMap.autoUpdate, nu = r.shadowMap.needsUpdate; r.getClearColor(c1); MS.fog = sc.fog; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false; r.setRenderTarget(MR); r.setClearColor(0x000000, 0); r.autoClear = true; r.render(MS, cm); r.setRenderTarget(rt0); r.setClearColor(c1, a0); r.autoClear = ac; r.shadowMap.autoUpdate = au; r.shadowMap.needsUpdate = nu; };
    const g = new THREE.Group(); g.name = '針葉島的水'; g.add(mesh(sg, mat('針葉島的溪和水潭', WATER.SURF_VS, WATER.SURF_FS), 3, false), mesh(fg, mat('針葉島的瀑布', WATER.FALL_VS, WATER.FALL_FS), 4, true), mesh(dg, mat('針葉島的水珠', WATER.DROP_VS, WATER.DROP_FS), 5, false), plate); for (const o of g.children.slice(2)) o.frustumCulled = false;
    MS.fog = scene.fog; await ctx.compile(g); await ctx.compile(MS, camera, MS); near = g; g.visible = false; scene.add(g); info = { 三角形: [...g.children, mist].map((o) => [o.name, round((o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * (o.geometry.instanceCount && o.geometry.instanceCount < 1e6 ? o.geometry.instanceCount : 1))]), 落脚: FEET.map((F) => [+F.q.toFixed(1), F.y]) };
  });

  // ───── 每一格 ─────
  let day = '', grey = 0, chk = 0, low = 1; const v = new THREE.Vector3(), cA = new THREE.Color(), sz = new THREE.Vector2(), one = (t) => t - floor(t), LOOK = WATER.LOOK;
  const HF = DIR.map((D) => { const [x, z] = at(D.b.s, D.b.t); return [x, z, D.b.y, D.h, 0.8, 26]; }), HR = SEG.flatMap((L) => L.filter((_, i) => i % 6 === 0).map((o) => [...at(o.s, o.t), o.y, o.w]));
  const hear = (x, y, z) => { let f = 0, a = 0, b = 0, n = 1e-9, r = 0, u = 0, w = 0; for (const [p, q, h, H, g, R] of HF) { const e = hypot(p - x, q - z, max(0, h - y, y - h - H)), k = g / (1 + (e / R) ** 1.7); f = 1 - (1 - f) * (1 - k); a += p * k; b += q * k; n += k; } for (const [p, q, h, V] of HR) { const e = hypot(max(0, hypot(p - x, q - z) - V), max(0, y - h - 3)), k = 0.6 / (1 + (e / 9) ** 1.7); if (k > r) { r = k; u = p; w = q; } } return { f, fx: a / n, fz: b / n, r, rx: u, rz: w }; };
  window.__confall = () => ({ near: !!near, hN, ...info, 远: far.geometry.index.count / 3 });
  return {
    hear, solids: [], wet: (x, z) => { const [s, t] = toL(x, z); return POOLS.some((p) => hypot(s - p.s, t - p.t) < p.r * 0.72); }, get parts() { return near; },
    update(dt, t, d) {
      const on = !!near && d < 760; if (near) LF.show(near, on); LF.show(far, !on); if (d > 3000) return;
      if (on && (chk += dt) > 1) { chk = 0; const q = window.__conrock; if (shootH && hN < 2 && q && q.near) shootH(); }
      U.uT.value = t % 3600; U.uPh.value.set(one(t / 1.6), one((t * 0.94) / 3.1), one(t * 0.17), one(t * 0.14)); U.uPw.value.set(one(t / 1.9), one(t / 1.9 + 0.5), (t * 3.6) % TAU, 0);
      v.copy(sun.position).sub(sun.target.position).normalize(); U.uSunD.value.copy(v); low += ((ctx.time() === 'dusk' ? 0.30 : 1) - low) * (day ? 1 - exp(-dt * 1.6) : 1); U.uSunC.value.copy(sun.color).multiplyScalar((sun.intensity / PI) * low);   /* 黄昏太阳很低，瀑布在山壁的影子里：照全亮的话像岩浆 */ if (hemi) { U.uSkyC.value.copy(hemi.color).multiplyScalar(hemi.intensity / PI); U.uGndC.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity / PI); }
      const n = ctx.time(), L = LOOK[n] || LOOK.day, k = day ? 1 - exp(-dt * 1.6) : 1; day = n; U.uSkyH.value.lerp(cA.set(L[0]), k); U.uSkyZ.value.lerp(cA.set(L[1]), k); U.uTeal.value.lerp(cA.set(L[2]), k); U.uBow.value += (0.7 * L[3] - U.uBow.value) * k; grey += (L[4] - grey) * k; for (const c of [U.uSunC.value, U.uSkyC.value, U.uGndC.value]) { const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; c.lerp(cA.setRGB(l * 1.12, l * 1.22, l * 1.42, THREE.LinearSRGBColorSpace), grey); }
      renderer.getDrawingBufferSize(sz); U.uPx.value = 1 / (camera.projectionMatrix.elements[5] * max(sz.y, 1)) * 2;
    },
  };
}
