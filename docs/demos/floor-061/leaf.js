// 看不到的地面、路、墙不送给显卡（2026-12-24 第十二批，leaf）
//   以前：主岛的地面、路、石墙分成 40 块（每块 300～500 米），只要沾到画面一点点就整块画——站在巷子里，镜头外面、山背后的也一直画（一格 132 万片三角面）。
//   现在：每一块里面再照 40 米分小格，画之前挑出「在画面里、而且没有整格躲在山后面」的小格，一次画完（WEBGL_multi_draw：一次绘制画很多段，绘制次数不变）。
//   画面一模一样：只拿掉一定看不到的。「躲在山后面」是保守算的——山拿每 12 米附近最低的高度来挡，宁可多画不会少画。
//   拍小图用别的镜头：照旧整块画。显卡没有 multi_draw 就整块画
//   2026-12-28又多挑四样，画面还是一样：
//     · 房子也挡视线：每一栋是一个实心的盒子（只算到屋檐），站在街上，后面那几条街整块不送
//     · 分远近：同一块地有「脚边版」和「中看版」（cityfar.js），一格一格各挑各的——hi＝只画这么近的格子、lo＝只画这么远的
//     · 湖面倒影、太阳影子也照小格挑（各用自己的镜头）
//     · 整件的大东西（城堡、广场、小岛…）整个躲在房子或山后面，就先藏起来（veil）
import * as THREE from 'three'; import { slice } from './passes.js';

const CELL = 40, HC = 12, ND = 256, NS = 76, NB = 1024, HD = 8, NK = 96;   // 小格几米；挡视线的高度图一格几米；看几个方向、每个方向走几步（一步 HC 米）；房子：看 NB 个方向、每 HD 米记一次、记 NK 次
export function cellCut({ renderer, camera, on = true }) {
  const gl = renderer && renderer.getContext ? renderer.getContext() : null, ext = on && gl && gl.getExtension ? gl.getExtension('WEBGL_multi_draw') : null, recs = [], st = { cells: 0, full: 0, drawn: 0, hidden: 0, ms: 0 };
  let cur = null, frame = -1, skip = false; const eyeOf = (cam) => ({ cam, was: new Float32Array(32), pl: new Float32Array(20), pn: new Float32Array(5), f: -1 }), VM = eyeOf(camera), VS = eyeOf(null), { was, pl, pn } = VM, M = new THREE.Matrix4(); let VR = null; const info = renderer && renderer.info ? renderer.info.render : null;
  if (ext) { const de = gl.drawElements.bind(gl); gl.drawElements = (m, n, t, o) => { if (!cur) return de(m, n, t, o); if (cur.n) ext.multiDrawElementsWEBGL(m, cur.C, 0, t, cur.O, 0, cur.n); if (cur.n2) { renderer.state.setPolygonOffset(true, 2.5, 16); ext.multiDrawElementsWEBGL(m, cur.C2, 0, t, cur.O2, 0, cur.n2); renderer.state.setPolygonOffset(false); } }; }   // n2＝跟脚边版重叠的那一圈中看版：往后推两三个像素，两份叠在一起时脚边版赢。不能反过来推脚边版：楼梯底下那层石头斜得多、会被推到踏面前面，楼梯就变深了
  // 一块几何：三角面照小格重排（顺序换了、东西一样），记下每一小格的范围和盒子
  //   at0＝这个网格摆在哪（没有转、没有放大，只是搬过去）：小格和盒子都用世界座标算
  //   at0 也可以给 16 个数（有转方向的摆法）；seg＝编号表从第几个开始是第二段（远看时 drawRange 只画第一段）：两段各切各的，段不会混
  function sort(g, at0, seg = 0) {
    const I = g.index.array, B = new Map(), n = I.length; let P = g.attributes.position.array; if (at0 && at0.length === 16) { const e = at0, Q = new Float32Array(P.length); for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; Q[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; Q[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; Q[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; } P = Q; } else if (at0) { P = Float32Array.from(P); for (let i = 0; i < P.length; i += 3) { P[i] += at0[0]; P[i + 1] += at0[1]; P[i + 2] += at0[2]; } }
    for (let k = 0; k < n; k += 3) { const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3, key = Math.floor((P[a] + P[b] + P[c]) / 3 / CELL) * 4096 + Math.floor((P[a + 2] + P[b + 2] + P[c + 2]) / 3 / CELL) + (seg && k >= seg ? 67108864 : 0); let l = B.get(key); if (!l) B.set(key, (l = [])); l.push(k); }
    const J = new I.constructor(n), box = new Float32Array(B.size * 6), at = new Uint32Array(B.size + 1); let o = 0, q = 0;
    for (const key of [...B.keys()].sort((a, b) => a - b)) {
      let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
      for (const k of B.get(key)) for (let s = 0; s < 3; s++) { const i = (J[o++] = I[k + s]) * 3, x = P[i], y = P[i + 1], z = P[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      box.set([x0, y0, z0, x1, y1, z1], q * 6); at[++q] = o;
    }
    let m0 = 0; if (seg) while (m0 < B.size && at[m0] < seg) m0++; I.set(J); return { box, at, m: B.size, m0 };
  }
  // 登记一个网格（顶点就是世界座标、不会动）。inner＝它的面数不算进「这个画面几片」（先画深度那几份另外算）
  //   zone＝{ hi, lo, over }（会变的数，放在共用的小盒子里）：主画面只画多近／多远的格子，over＝多近以内跟细的那一份重叠（要往后推）；shade＝影子那一趟的 { hi, lo }；mir＝湖面倒影那一趟的 { hi, lo }
  function add(mesh, { inner = false, at0 = null, seg = 0, zone = null, shade = null, mir = null } = {}) {
    if (!ext || !mesh.geometry.index) return mesh; const g = mesh.geometry, mk = (o) => ({ C: null, O: null, n: 0, C2: null, O2: null, n2: 0, f: -1, sum: 0, full: 0, ...o }), r = { ...sort(g, at0, seg), g, seg, by: g.index.array.BYTES_PER_ELEMENT, inner, ...mk({ full: g.index.count }) }; if (zone && 'over' in zone) { r.C2 = new Int32Array(r.m); r.O2 = new Int32Array(r.m); } r.C = new Int32Array(r.m); r.O = new Int32Array(r.m); recs.push(r); st.cells += r.m;
    const other = () => (r.b || (r.b = mk({ C: new Int32Array(r.m), O: new Int32Array(r.m) }))); mesh.userData.cells = true;
    mesh.onBeforeRender = (R, s, cam) => {
      if (R.getContext() !== gl || skip) { if (cam === camera) sync(cam); return; }
      if (cam === camera) { sync(cam); pick(r, r, VM, zone, true); if (r.sum < r.full || r.n2) cur = r; } else if (VR && cam === VR.cam) { look(VR); const b = other(); b.f = -1; pick(r, b, VR, mir, false); if (b.sum < b.full) cur = b; }
    };
    mesh.onAfterRender = () => { done(r); if (r.b) done(r.b); };
    mesh.onBeforeShadow = (R, o, cam, sc) => { if (R.getContext() !== gl || skip) return; VS.cam = sc; look(VS); const b = other(); b.f = -1; pick(r, b, VS, shade, false); if (b.sum < b.full) cur = b; };
    mesh.onAfterShadow = () => { if (r.b) done(r.b); };
    return mesh;
  }
  const look = (v) => { const a = v.cam.projectionMatrix.elements, b = v.cam.matrixWorldInverse.elements; for (let i = 0; i < 16; i++) if (v.was[i] !== Math.fround(a[i]) || v.was[i + 16] !== Math.fround(b[i])) { v.was.set(a); v.was.set(b, 16); planes(v); return true; } return false; };
  const sync = () => { if (look(VM)) update(); };
  const done = (r) => { if (cur !== r) return; cur = null; if (info) { info.triangles -= (r.full - r.sum) / 3; if (!r.n && !r.n2) info.calls--; } };
  // 一个大网格里装很多样东西、各占一段编号，而且随时在换（街上的树、花盆，见 dress.js）：照每样东西的球挑，看不到的那几段不送（2026-12-25）
  //   list()＝现在有哪几段 [{ i0 从第几个编号、ni 几个、dead 拿掉了、ball: [x, y, z, 半径] }]；top()＝一共用到第几个编号（编号一个 4 字节）。别的镜头照旧整个画
  //   shade(样, 影子镜头)＝太阳影子那一趟这样东西要画哪一段 → 回 [从第几个编号, 几个]，不投回 null；照影子镜头挑范围外的（2026-12-28。以前影子整批画，一趟二、三十万片）。样.nm＝平常画的只有前几个编号（后面接着的是影子专用的省面版）
  //   mir(样)＝湖面倒影那一趟画哪一段；没给＝倒影照旧整个画（2026-12-29 rockpile.js）
  function bag(mesh, list, top, shade = null, mir = null) {
    if (!ext) return mesh; const r = { C: new Int32Array(1024), O: new Int32Array(1024), n: 0, sum: 0, full: 0 }, v = { C: new Int32Array(1024), O: new Int32Array(1024), n: 0, sum: 0, full: 0 };
    mesh.onBeforeRender = (R, s, cam) => {
      if (R.getContext() !== gl || !mesh.geometry.drawRange.count) return; if (mir && VR && cam === VR.cam) { if (skip) return; look(VR); const L = list(), a = VR.pl, b = VR.pn; let n = 0, sum = 0, end = -1; for (const q of L) { if (q.dead) continue; const [x, y, z, r0] = q.ball; let out = false; for (let p = 0; p < 5 && !out; p++) { const k = p * 4; out = a[k] * x + a[k + 1] * y + a[k + 2] * z + a[k + 3] < -r0 * b[p]; } if (out || hidden(x - r0, y + r0, z - r0, x + r0, z + r0)) continue; const w = mir(q); if (!w[1]) continue; if (w[0] === end) v.C[n - 1] += w[1]; else { v.C[n] = w[1]; v.O[n++] = w[0] * 4; } end = w[0] + w[1]; sum += w[1]; } v.n = n; v.sum = sum; v.full = top(); if (sum < v.full) cur = v; return; }
      if (cam !== camera) return; sync(cam); if (skip) return;
      const L = list(); if (r.C.length < L.length) { r.C = new Int32Array(L.length * 2); r.O = new Int32Array(L.length * 2); } let n = 0, sum = 0, end = -1;
      for (const q of L) { if (q.dead || (q.ball && away(q.ball))) continue; const ni = q.nm || q.ni; if (q.i0 === end) r.C[n - 1] += ni; else { r.C[n] = ni; r.O[n++] = q.i0 * 4; } end = q.i0 + ni; sum += ni; }
      r.n = n; r.sum = sum; r.full = top(); if (sum < r.full) cur = r; st.bag = L.length; st.bagOn = n;
    };
    mesh.onAfterRender = () => { done(r); done(v); }; mesh.userData.cells = true;
    if (shade) {
      const w = { C: new Int32Array(1024), O: new Int32Array(1024), n: 0, sum: 0, full: 0, by: 4 }; let part = w; mesh.userData.slices = true;
      mesh.onBeforeShadow = (R, o, cam, sc) => {
        if (R.getContext() !== gl || skip || !mesh.geometry.drawRange.count) return; VS.cam = sc; look(VS); const L = list(), { pl: a, pn: b } = VS; if (w.C.length < L.length) { w.C = new Int32Array(L.length * 2); w.O = new Int32Array(L.length * 2); } let n = 0, sum = 0, end = -1;
        for (const q of L) { if (q.dead) continue; if (q.ball) { const [x, y, z, r0] = q.ball; let out = false; for (let p = 0; p < 4; p++) { const k = p * 4; if (a[k] * x + a[k + 1] * y + a[k + 2] * z + a[k + 3] < -r0 * b[p]) { out = true; break; } } if (out) continue; } const s = shade(q); if (!s) continue; if (s[0] === end) w.C[n - 1] += s[1]; else { w.C[n] = s[1]; w.O[n++] = s[0] * 4; } end = s[0] + s[1]; sum += s[1]; }
        w.n = n; w.sum = sum; w.full = top(); part = slice(w, mesh); if (part.sum < w.full) cur = part;
      };
      mesh.onAfterShadow = () => done(part);
    }
    return mesh;
  }
  // 编号表后面接着几份省面版的网格（2026-12-29 rockpile.js 的 tiers）：lists＝每一份 [从第几个编号, 几个]（第 0 份＝平常画的细的）、cells＝每一份的小格 { at, box }（没有＝整份画）、pick1('v' 画面／'s' 影子／'m' 倒影)＝这一趟用第几份
  function tier(mesh, lists, cells, pick1) {
    if (!ext) return mesh; const nc = cells ? Math.max(...cells.map((c) => c.at.length)) : 1, r = { C: new Int32Array(nc), O: new Int32Array(nc), n: 0, n2: 0, sum: 0, full: 0 }, own = [mesh.onBeforeRender, mesh.onAfterRender, mesh.onBeforeShadow, mesh.onAfterShadow];
    const set = (k, v) => {
      const m = pick1(k), [i0, ni] = lists[m], g = mesh.geometry, by = g.index.array.BYTES_PER_ELEMENT, c = cells && cells[m]; r.full = g.drawRange.count; if (!r.full) return;   /* 暖机：画零个 */ if (!c) { if (!m) return; r.n = ni ? 1 : 0; r.C[0] = r.sum = ni; r.O[0] = i0 * by; cur = r; return; }
      const { at, box } = c, pl = v.pl, np = k === 's' ? 16 : 20; let n = 0, sum = 0, last = -2; for (let q = 0; q + 1 < at.length; q++) {
        const b = q * 6; let out = false; for (let p = 0; p < np && !out; p += 4) if (pl[p] * (pl[p] > 0 ? box[b + 3] : box[b]) + pl[p + 1] * (pl[p + 1] > 0 ? box[b + 4] : box[b + 1]) + pl[p + 2] * (pl[p + 2] > 0 ? box[b + 5] : box[b + 2]) + pl[p + 3] < 0) out = true; if (out || (k !== 's' && hidden(box[b], box[b + 4], box[b + 2], box[b + 3], box[b + 5]))) continue;
        const e = at[q + 1] - at[q]; sum += e; if (last === q - 1) r.C[n - 1] += e; else { r.C[n] = e; r.O[n++] = (i0 + at[q]) * by; } last = q;
      } r.n = n; r.sum = sum; cur = r;
    };
    mesh.onBeforeRender = function (R, s, cam, ...q) { if (R.getContext() === gl && !skip) { if (cam === camera) { sync(cam); set('v', VM); } else if (VR && cam === VR.cam) { look(VR); set('m', VR); } } own[0].call(this, R, s, cam, ...q); }; mesh.onAfterRender = function (...q) { done(r); own[1].apply(this, q); };
    mesh.onBeforeShadow = function (R, o, cam, sc, ...q) { if (R.getContext() === gl && !skip) { VS.cam = sc; look(VS); set('s', VS); } own[2].call(this, R, o, cam, sc, ...q); }; mesh.onAfterShadow = function (...q) { done(r); own[3].apply(this, q); }; mesh.userData.cells = true; return mesh;
  }
  function away([x, y, z, R]) {   // 这个球整个在画面外、或整个躲在山后面
    for (let p = 0; p < 5; p++) { const k = p * 4; if (pl[k] * x + pl[k + 1] * y + pl[k + 2] * z + pl[k + 3] < -R * pn[p]) return true; }
    return hidden(x - R, y + R, z - R, x + R, z + R);
  }
  // ---- 山：每 12 米一格，存附近最低的地面有多高（挡得住视线的保守高度）----
  let H = null, hx = 0, hz = 0, hw = 0, hh = 0; const S = new Float32Array(ND * NS), dx = new Float32Array(ND), dz = new Float32Array(ND), eye = new THREE.Vector3(1e9, 0, 0); for (let i = 0; i < ND; i++) { dx[i] = Math.cos((i / ND) * 2 * Math.PI); dz[i] = Math.sin((i / ND) * 2 * Math.PI); }
  function land(P) {
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < P.length; i += 3) { a = Math.min(a, P[i]); c = Math.max(c, P[i]); b = Math.min(b, P[i + 2]); d = Math.max(d, P[i + 2]); }
    hx = a; hz = b; hw = Math.ceil((c - a) / HC) + 1; hh = Math.ceil((d - b) / HC) + 1; const L = new Float32Array(hw * hh).fill(1e9); for (let i = 0; i < P.length; i += 3) { const k = Math.floor((P[i + 2] - hz) / HC) * hw + Math.floor((P[i] - hx) / HC); if (P[i + 1] < L[k]) L[k] = P[i + 1]; }
    H = new Float32Array(hw * hh).fill(-1e9); for (let j = 1; j < hh - 1; j++) for (let i = 1; i < hw - 1; i++) { let m = 1e9; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const v = L[(j + q) * hw + i + p]; m = Math.min(m, v > 1e8 ? -1e9 : v); } H[j * hw + i] = m; }
  }
  function horizon(e) {   // 从镜头往 256 个方向走，记下「走到第几步为止，最高挡到多斜」
    eye.copy(e); for (let i = 0; i < ND; i++) { let s = -1e9; for (let k = 0; k < NS; k++) { const d = (k + 0.5) * HC, gx = Math.floor((e.x + dx[i] * d - hx) / HC), gz = Math.floor((e.z + dz[i] * d - hz) / HC); if (k > 1 && gx >= 0 && gz >= 0 && gx < hw && gz < hh) { const v = (H[gz * hw + gx] - e.y) / d; if (v > s) s = v; } S[i * NS + k] = s; } }
  }
  // ---- 脚下这座小岛（2026-12-29）：主岛那张高度图只有主岛。站在小岛中间，岛边的石头、大半个湖面都被自己岛上的小丘挡住了还在画 ----
  //   每座小岛一张 LC 米一格的「附近最低的地有多高」；人在哪座岛上就用哪张，往 256 个方向每 LC 米记一次「走到这里为止，最高挡到多斜」。保守：九格里最低的那一点、再矮三十公分
  const LC = 4, LN = 48, ISL = []; let LO = null; const SL = new Float32Array(ND * LN);
  function isle(P, e = null) {
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9; const tx = e ? e[12] : 0, ty = e ? e[13] : 0, tz = e ? e[14] : 0; if (e && Math.abs(e[0] - 1) + Math.abs(e[5] - 1) + Math.abs(e[10] - 1) > 1e-6) return; for (let i = 0; i < P.length; i += 3) if (P[i + 1] + ty > 0.6) { a = Math.min(a, P[i] + tx); c = Math.max(c, P[i] + tx); b = Math.min(b, P[i + 2] + tz); d = Math.max(d, P[i + 2] + tz); } if (a > c) return;
    const w = Math.ceil((c - a) / LC) + 3, h = Math.ceil((d - b) / LC) + 3, x0 = a - LC, z0 = b - LC, L = new Float32Array(w * h).fill(1e9), G = new Float32Array(w * h).fill(-1e9); for (let i = 0; i < P.length; i += 3) { const gx = Math.floor((P[i] + tx - x0) / LC), gz = Math.floor((P[i + 2] + tz - z0) / LC); if (gx < 0 || gz < 0 || gx >= w || gz >= h) continue; const k = gz * w + gx, y = P[i + 1] + ty; if (y < L[k]) L[k] = y; }
    for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { let m = 1e9; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const v = L[(j + q) * w + i + p]; if (v < m) m = v; if (v > 1e8 && !p && !q) m = -1e9; } G[j * w + i] = m > 1e8 ? -1e9 : m - 0.3; } ISL.push({ x0, z0, w, h, G }); eye.x = 1e9; was.fill(0);
  }
  function nearby(e) {
    LO = null; for (const q of ISL) { const gx = (e.x - q.x0) / LC, gz = (e.z - q.z0) / LC; if (gx < 0 || gz < 0 || gx >= q.w || gz >= q.h) continue; LO = q; const { G, w, h } = q; for (let i = 0; i < ND; i++) { let s = -1e9; for (let k = 0; k < LN; k++) { const d = (k + 0.5) * LC, x = Math.floor(gx + (dx[i] * d) / LC), z = Math.floor(gz + (dz[i] * d) / LC); if (k > 1 && x >= 0 && z >= 0 && x < w && z < h) { const v = (G[z * w + x] - e.y) / d; if (v > s) s = v; } SL[i * LN + k] = s; } } return; }
  }
  // ---- 房子：每一栋是一个实心的盒子，只算到屋檐（屋顶是斜的，不算）。每个方向记下「走到几米为止，最高挡到多斜」----
  //   保守：一小格方向要整格都被挡住才算（两栋贴在一起的，各挡半格也算）；离多远用最远的那个角；贴着镜头、镜头在里面的不算
  let HL = null, HN = 0; const B = new Float32Array(NB * NK), DA = (2 * Math.PI) / NB, PA = new Float32Array(NB), PB = new Float32Array(NB), SA = new Float32Array(NB), SB = new Float32Array(NB), KA = new Uint8Array(NB), KB = new Uint8Array(NB), bx9 = new Float32Array(NB + 1), bz9 = new Float32Array(NB + 1), E = [0, 0]; for (let i = 0; i <= NB; i++) { bx9[i] = Math.cos(i * DA); bz9[i] = Math.sin(i * DA); }
  function houses(list) { HN = list.length; HL = new Float32Array(HN * 7); list.forEach((q, i) => HL.set(q, i * 7)); eye.set(1e9, 0, 0); was.fill(0); }   // [中心 x, z, 宽的方向 x, z, 半宽, 半深, 屋檐多高（世界座标）]
  function skyline(e) {
    B.fill(-1e9); PA.fill(-1); PB.fill(2);
    for (let h = 0; h < HN; h++) {
      const q = h * 7, cx = HL[q] - e.x, cz = HL[q + 1] - e.z; if (cx * cx + cz * cz > 360000) continue; const ax = HL[q + 2], az = HL[q + 3], hw = HL[q + 4], hd = HL[q + 5], top = HL[q + 6] - e.y, lx = -(cx * ax + cz * az), lz = cx * az - cz * ax;
      if (Math.abs(lx) < hw + 0.6 && Math.abs(lz) < hd + 0.6) continue;
      const c0 = Math.atan2(cz, cx); let lo = 9, hi = -9, dl = 0, dh = 0, dm = 0;
      for (let k = 0; k < 4; k++) { const u = k & 1 ? hw : -hw, v = k & 2 ? hd : -hd, px = cx + ax * u - az * v, pz = cz + az * u + ax * v, d = Math.hypot(px, pz); let t = Math.atan2(pz, px) - c0; if (t > Math.PI) t -= 2 * Math.PI; else if (t < -Math.PI) t += 2 * Math.PI; if (t < lo) { lo = t; dl = d; } if (t > hi) { hi = t; dh = d; } if (d > dm) dm = d; }
      const a0 = (c0 + lo) / DA, a1 = (c0 + hi) / DA, i0 = Math.ceil(a0), i1 = Math.floor(a1), kk = Math.min(NK - 1, Math.ceil(dm / HD)); if (i1 < i0) continue;
      const hit = (i) => { const j = i & (NB - 1), X = bx9[j], Z = bz9[j], ux = X * ax + Z * az, uz = Z * ax - X * az, t1 = (-hw - lx) / ux, t2 = (hw - lx) / ux, t3 = (-hd - lz) / uz, t4 = (hd - lz) / uz; E[0] = Math.max(Math.min(t1, t2), Math.min(t3, t4)); E[1] = Math.min(Math.max(t1, t2), Math.max(t3, t4)); return top > 0 ? top / E[0] : top / E[1]; };   // 往上看：射线到前面那面墙时还没高过屋檐；往下看：到后面那面墙时已经低过屋檐
      const slope = (v) => v - Math.abs(v) * 0.004 - 1e-4; let s0 = hit(i0);
      { const i = (i0 - 1) & (NB - 1), f = a0 - Math.floor(a0), v = slope(Math.min(s0, top / dl)); if (f > 0 && f < PB[i]) { PB[i] = f; SB[i] = v; KB[i] = kk; } }
      for (let i = i0; i < i1; i++) { const s1 = hit(i + 1), v = slope(Math.min(s0, s1)), k = (i & (NB - 1)) * NK + kk; if (B[k] < v) B[k] = v; s0 = s1; }
      { const i = i1 & (NB - 1), f = a1 - i1, v = slope(Math.min(s0, top / dh)); if (f > PA[i]) { PA[i] = f; SA[i] = v; KA[i] = kk; } }
    }
    for (let i = 0; i < NB; i++) { const o = i * NK; if (PA[i] >= PB[i]) { const k = o + Math.max(KA[i], KB[i]), v = Math.min(SA[i], SB[i]); if (B[k] < v) B[k] = v; } let m = -1e9; for (let k = 0; k < NK; k++) { const v = B[o + k]; if (v > m) m = v; else B[o + k] = m; } }
  }
  // ---- 实心的大圆柱（迷宮塔）：人站在它那座岛上的时候，整格躲在它后面的不送。四个角都在两条切线中间、而且在它正面那一面的后面才算 ----
  const PL = []; function pillar(x, z, r, y0, y1, near) { PL.push({ x, z, r, y0, y1, near }); }   // y0～y1＝多高这一段是实心的；near＝离它几米以内才用
  function shade(x0, y1, z0, x1, z1) {
    for (const p of PL) {
      const cx = p.x - eye.x, cz = p.z - eye.z, D = Math.hypot(cx, cz); if (D < p.r + 4 || D > p.near || eye.y < p.y0 || eye.y > p.y1) continue; const ux = cx / D, uz = cz / D, L = Math.sqrt(D * D - p.r * p.r), ft = (L * L) / D; let ok = true, dn = 1e9;
      for (let k = 0; k < 4 && ok; k++) { const px = (k & 1 ? x1 : x0) - eye.x, pz = (k & 2 ? z1 : z0) - eye.z, f = px * ux + pz * uz, s = Math.abs(px * uz - pz * ux), ex = px - cx, ez = pz - cz; if (f <= 0 || s * L > f * p.r || (f < ft && ex * ex + ez * ez > p.r * p.r)) ok = false; else dn = Math.min(dn, Math.hypot(px, pz)); }
      if (ok && (y1 <= eye.y || eye.y + (y1 - eye.y) * Math.min(1, L / dn) < p.y1)) return true;   // 视线碰到圆柱正面的时候还没高过它
    }
    return false;
  }
  function hidden(x0, y1, z0, x1, z1) {   // 这一格整个躲在山或房子后面吗（每个方向各自要被其中一样挡住）
    if (PL.length && shade(x0, y1, z0, x1, z1)) return true; if (!H && !HN && !LO) return false; const ex = eye.x, ez = eye.z, ax = Math.max(x0 - ex, 0, ex - x1), az = Math.max(z0 - ez, 0, ez - z1), dn = Math.hypot(ax, az); if (dn < (HN || LO ? 9 : 5 * HC)) return false;
    const df = Math.hypot(Math.max(Math.abs(x0 - ex), Math.abs(x1 - ex)), Math.max(Math.abs(z0 - ez), Math.abs(z1 - ez))), top = y1 + 2 - eye.y, hill = !!H && dn >= 5 * HC, k = Math.min(NS - 1, Math.floor(dn / HC) - 2), need = (top > 0 ? top / dn : top / df) + 0.012;   // 2026-12-26：0.004 → 0.012。以前东边街上往西看，远处一条石墙被误当成躲在山后面
    const tp = y1 + 0.3 - eye.y, needH = (tp > 0 ? tp / dn : tp / df) + 0.003, kh = Math.min(NK - 1, Math.floor(dn / HD)), mx = (x0 + x1) / 2 - ex, mz = (z0 + z1) / 2 - ez, c = Math.atan2(mz, mx), h = Math.asin(Math.min(1, Math.hypot(x1 - x0, z1 - z0) / 2 / Math.max(1, Math.hypot(mx, mz)))), a0 = Math.floor((c - h) / DA), a1 = Math.floor((c + h) / DA), own = LO && dn >= 14, kl = Math.min(LN - 1, Math.floor(dn / LC) - 1), tl = y1 + 0.5 - eye.y, needL = (tl > 0 ? tl / dn : tl / df) + 0.015;   // own＝脚下这座小岛的地挡得住吗
    for (let a = a0; a <= a1; a++) { const i = a & (NB - 1); if (HN && B[i * NK + kh] >= needH) continue; if (own) { const j = i >> 2; if (SL[j * LN + kl] >= needL && SL[((j + 1) & (ND - 1)) * LN + kl] >= needL) continue; } if (hill) { const j = i >> 2; if (S[j * NS + k] >= need && S[((j + 1) & (ND - 1)) * NS + k] >= need) continue; } return false; }
    return true;
  }
  // 站在小岛上看得到湖吗：每个方向从近到远，第一处没被自己岛上的地挡住的水面在几米外。st.shore＝画面里最近的那一处（0＝不知道、1e9＝完全看不到）
  function ashore() {
    const w = camera.matrixWorld.elements, P = camera.projectionMatrix.elements, c = Math.atan2(-w[10], -w[8]), py = Math.abs(w[9]), hf = py > 0.75 ? Math.PI : Math.min(Math.PI, Math.atan(1 / P[0]) / Math.sqrt(1 - py * py) + py * 0.6 + 0.05), D = (2 * Math.PI) / ND, a0 = Math.floor((c - hf) / D), a1 = Math.ceil((c + hf) / D), e = eye, q = LO, gx = (e.x - q.x0) / LC, gz = (e.z - q.z0) / LC; let near = 1e9;
    for (let a = a0; a <= a1; a++) {
      const i = a & (ND - 1); for (let k = 1; k < LN; k++) { const d = (k + 0.5) * LC; if (d >= near) break; const x = Math.floor(gx + (dx[i] * d) / LC), z = Math.floor(gz + (dz[i] * d) / LC); if (x >= 0 && z >= 0 && x < q.w && z < q.h && q.G[z * q.w + x] > 0.1) continue; if (-e.y / d + 0.012 >= SL[i * LN + k - 1]) { near = d; break; } }
      const s = SL[i * LN + LN - 1] - 0.012, d = s < 0 ? -e.y / s : 1e9; if (d < near && d > (LN - 1) * LC) near = d;
    } st.shore = near; return near < 6000;
  }
  // 看得到湖吗：画面里每个方向往外走，走到湖那一步时视线还没被山或房子挡住就算看得到（岸边那圈宁可当成湖；别的岛附近照旧当看得到）
  function lake() {
    sync(); st.shore = 0; if (LO && !skip && eye.y > 0.5) return ashore(); if (!H || skip) return true; const e = eye, gx0 = (e.x - hx) / HC, gz0 = (e.z - hz) / HC; if (gx0 < 0 || gz0 < 0 || gx0 >= hw || gz0 >= hh || e.y < 0.5) return true;
    const w = camera.matrixWorld.elements, P = camera.projectionMatrix.elements, c = Math.atan2(-w[10], -w[8]), py = Math.abs(w[9]), hf = py > 0.75 ? Math.PI : Math.min(Math.PI, Math.atan(1 / P[0]) / Math.sqrt(1 - py * py) + py * 0.6 + 0.05), a0 = Math.floor((c - hf) / DA), a1 = Math.ceil((c + hf) / DA);
    for (let a = a0; a <= a1; a++) { const i = a & (NB - 1), j = i >> 2, X = bx9[i] / HC, Z = bz9[i] / HC; for (let k = 1; k < NS; k++) { const d = (k + 0.5) * HC, gx = Math.floor(gx0 + X * d), gz = Math.floor(gz0 + Z * d); if (gx >= 0 && gz >= 0 && gx < hw && gz < hh && H[gz * hw + gx] > 0.4) continue; const v = -e.y / d; if (v + 0.004 < B[i * NK + Math.min(NK - 1, Math.floor(d / HD))]) continue; if (v + 0.012 < S[j * NS + k] && v + 0.012 < S[((j + 1) & (ND - 1)) * NS + k]) continue; return true; } }
    return false;
  }
  const SE = new THREE.Vector3(); let held = false;   // 影子图分几格画的时候（passes.js），远近照第一格那时候的位置算：近的那份、远的那份才会刚好接起来
  function pick(r, w, v, zn, main) {   // r＝哪一块、w＝结果写到哪、v＝哪个镜头、zn＝远近范围
    if (main) { if (w.f === frame) return; w.f = frame; } const { box, at } = r, { C, O } = w, pl = v.pl, short = r.seg && r.g.drawRange.count <= r.seg, m = short ? r.m0 : r.m; w.full = r.seg ? (short ? r.seg : r.g.index.count) : at[r.m]; let n = 0, sum = 0, last = -2, n2 = 0; const over = zn && w.C2 && zn.over > 0 ? zn.over ** 2 : 0, hi = zn ? zn.hi ?? 1e9 : 1e9, lo = zn ? zn.lo ?? 0 : 0, far2 = hi * hi, near2 = lo * lo, { x: ex, y: ey, z: ez } = held && v === VS ? SE : eye;
    for (let q = 0; q < m; q++) {
      const b = q * 6; let out = false; for (let p = 0; p < 20 && !out; p += 4) if (pl[p] * (pl[p] > 0 ? box[b + 3] : box[b]) + pl[p + 1] * (pl[p + 1] > 0 ? box[b + 4] : box[b + 1]) + pl[p + 2] * (pl[p + 2] > 0 ? box[b + 5] : box[b + 2]) + pl[p + 3] < 0) out = true; if (out) continue;
      if (hi < 1e8) { const x = Math.max(box[b] - ex, 0, ex - box[b + 3]), y = Math.max(box[b + 1] - ey, 0, ey - box[b + 4]), z = Math.max(box[b + 2] - ez, 0, ez - box[b + 5]); if (x * x + y * y + z * z >= far2) continue; }   // 整格都比 hi 远：交给中看版
      if (lo > 0) { const x = Math.max(Math.abs(box[b] - ex), Math.abs(box[b + 3] - ex)), y = Math.max(Math.abs(box[b + 1] - ey), Math.abs(box[b + 4] - ey)), z = Math.max(Math.abs(box[b + 2] - ez), Math.abs(box[b + 5] - ez)); if (x * x + y * y + z * z < near2) continue; }   // 整格都比 lo 近：脚边版已经画了
      if ((main || v === VR) && hidden(box[b], box[b + 4], box[b + 2], box[b + 3], box[b + 5])) { st.hidden++; continue; }   // 倒影也一样：眼睛看不到的（躲在山、房子后面），从水面底下往上看只会被挡得更多
      const c = at[q + 1] - at[q]; sum += c; if (over) { const x = Math.max(box[b] - ex, 0, ex - box[b + 3]), y = Math.max(box[b + 1] - ey, 0, ey - box[b + 4]), z = Math.max(box[b + 2] - ez, 0, ez - box[b + 5]); if (x * x + y * y + z * z < over) { w.C2[n2] = c; w.O2[n2++] = at[q] * r.by; continue; } }
      if (last === q - 1) C[n - 1] += c; else { C[n] = c; O[n++] = at[q] * r.by; } last = q;
    }
    w.n = n; w.n2 = n2; w.sum = sum; if (main) { st.full += w.full / 3; st.drawn += sum / 3; }
  }
  // 没有编号表的网格（一片三个点、照顺序画）：补一张编号表就能照小格挑（湖边城墙，2026-12-26）
  function flat(mesh) { const g = mesh.geometry; if (!ext) return mesh; if (!g.index) { const n = g.attributes.position.count, I = n > 65535 ? new Uint32Array(n) : new Uint16Array(n); for (let i = 0; i < n; i++) I[i] = i; g.setIndex(new THREE.BufferAttribute(I, 1)); } return add(mesh); }
  // 合批的网格（屋顶，45 米一块）：three 只会用球挑画面外的；这里先用盒子挑一次，再挑掉整块躲在山后面的（2026-12-26）。影子、别的镜头照旧
  function batch(mesh) {
    if (!ext) return mesh; const own = mesh.onBeforeRender, bx = new THREE.Box3(), off = [];
    mesh.onBeforeRender = function (R, s, cam, ...a) {
      if (cam === camera && R.getContext() === gl) { sync(cam); if (!skip) for (const q of this._instanceInfo) if (q.active && q.visible && this.getBoundingBoxAt(q.geometryIndex, bx) && gone(bx.min, bx.max)) { q.visible = false; off.push(q); } }
      own.call(this, R, s, cam, ...a); for (const q of off) q.visible = true; off.length = 0;
    };
    return mesh;
  }
  function gone(a, b) {   // 这个盒子整个在画面外、或整个躲在山后面
    for (let p = 0; p < 20; p += 4) if (pl[p] * (pl[p] > 0 ? b.x : a.x) + pl[p + 1] * (pl[p + 1] > 0 ? b.y : a.y) + pl[p + 2] * (pl[p + 2] > 0 ? b.z : a.z) + pl[p + 3] < 0) return true;
    return hidden(a.x, b.y, a.z, b.x, b.z);
  }
  const behind = (cam, x0, y1, z0, x1, z1) => { if (cam !== camera || !ext) return false; sync(cam); return !skip && hidden(x0, y1, z0, x1, z1); };   // 草用的（hill.js）：这一块整个躲在山后面吗
  const pos = new THREE.Vector3();
  function update() {   // 镜头动了才叫（第一个要画的网格会发现镜头跟上次不一样）
    const t0 = performance.now(); frame++; st.full = st.drawn = st.hidden = 0;
    pos.setFromMatrixPosition(camera.matrixWorld); if ((H || HN || ISL.length) && eye.distanceToSquared(pos) > 0.0004) { if (H) horizon(pos); else eye.copy(pos); if (HN) skyline(pos); nearby(pos); } st.ms = performance.now() - t0;
  }
  function planes(v) {   // 左右、上下、近（远的那一面不用管）
    const e = M.multiplyMatrices(v.cam.projectionMatrix, v.cam.matrixWorldInverse).elements, { pl, pn } = v; for (let p = 0, k = 0; p < 5; p++) { const a = p >> 1, s = p & 1 ? -1 : 1; for (let i = 0; i < 4; i++) pl[k++] = e[i * 4 + 3] + s * e[i * 4 + a]; pn[p] = Math.hypot(pl[k - 4], pl[k - 3], pl[k - 2]); }
  }
  // ---- 整件的大东西：整个在画面外、或整个躲在山和房子后面 → 这一格先藏起来，画完马上放回来（影子那一趟要用到，先放回来再画）----
  const big = [], hid = [], bb = new THREE.Box3(), bs = new THREE.Sphere(); let bigT = 0;
  function gather(scene) {   // 每隔一阵子重新认一次有哪些（走近才做好的会慢慢多出来）
    big.length = 0; scene.traverse((o) => {
      if (!o.isMesh || o.userData.cells || o.userData.noVeil || (o.isInstancedMesh && o.instanceMatrix.usage !== THREE.StaticDrawUsage) || o.isSkinnedMesh || o.isBatchedMesh || o.frustumCulled === false || Array.isArray(o.material)) return; const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position ? g.attributes.position.count : 0) / 3 * (o.isInstancedMesh ? o.count : 1); if (n < 600) return;
      if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); } else if (!g.boundingSphere) g.computeBoundingSphere(); const s = o.isInstancedMesh ? o.boundingSphere : g.boundingSphere; if (!(s.radius > 0 && s.radius < 420)) return;   // 太大的（天空、湖、整圈的山）不管
      const e = o.matrixWorld.elements; big.push({ o, m: e.slice(), n, box: worldBox(o) });
    });
  }
  const worldBox = (o) => { o.updateWorldMatrix(true, false); const g = o.geometry; if (!o.isInstancedMesh && g.boundingBox) return bb.copy(g.boundingBox).applyMatrix4(o.matrixWorld).clone(); bs.copy(o.isInstancedMesh ? o.boundingSphere : g.boundingSphere).applyMatrix4(o.matrixWorld); return bs.getBoundingBox(new THREE.Box3()); };
  function veil(scene) {
    if (!ext || skip) return; sync(); const t = performance.now(); if (t - bigT > 2500) { bigT = t; gather(scene); }
    for (const q of big) { const o = q.o; if (!o.visible) continue; const e = o.matrixWorld.elements, m = q.m; if (m[12] !== e[12] || m[13] !== e[13] || m[14] !== e[14] || m[0] !== e[0] || m[2] !== e[2]) { q.m = e.slice(); q.box = worldBox(o); } if (hidden(q.box.min.x, q.box.max.y, q.box.min.z, q.box.max.x, q.box.max.z)) { o.visible = false; hid.push(o); } } st.veil = hid.length;
  }
  const unveil = () => { if (!hid.length) return; for (const o of hid) o.visible = true; hid.length = 0; };
  return {
    add, bag, tier, flat, batch, behind, land, isle, get own() { return LO; }, houses, pillar, lake, veil, unveil, recs, on: !!ext, mirror(cam) { VR = eyeOf(cam); }, dirty() { was.fill(0); }, hold(on) { held = on; if (on) SE.copy(eye); },
    get eye() { return eye; }, big: () => big.map((q) => [q.o.name, q.n, q.box.min.toArray().map(Math.round), q.box.max.toArray().map(Math.round)]),   // 检查用
    probe: (k) => ({ ...(k === undefined ? 0 : ((skip = !k), 0)), ...st, meshes: recs.length, on: !!ext }),
  };
}
