// clump.js — 屋顶、城堡、城墙一小堆一小堆挑着画（2026-12-28）
//   分堆在 clumpgeo.js；这里是每一趟画之前照那台镜头挑：画面外的、整格躲在房子或山后面的、整堆背对镜头的、比一个像素还细的 → 不送
//   湖面倒影那张图只有画面的三分之一大，所以「一个像素」是三倍大；太阳影子：晒得到的那一面不用画（影子图只画背光面），比一格影子（16 公分）细的不画
//   一次叫画送很多段（WEBGL_multi_draw），叫画次数不变。显卡没有这个功能就整块画
import * as THREE from 'three'; import { slice } from './passes.js';
import { clumpSort } from './clumpgeo.js';

const GAP = 90;   // 中间只隔这么一点点编号的，连着一起送（少切一段比省三十片划算）
export function buildClumps({ renderer, camera, cut, on = true }) {
  const gl = renderer.getContext(), ext = on ? gl.getExtension('WEBGL_multi_draw') : null, info = renderer.info.render, M4 = new THREE.Matrix4(), recs = [], st = { gap: GAP, off: false, ms: 0 };
  const eyeOf = () => ({ pl: new Float32Array(24), e: [0, 0, 0], ortho: false, main: false, px: 0, n: 6 }), V = eyeOf(), W = eyeOf(); let mir = null, cur = null;   // V＝世界座标的镜头、W＝换到那个网格自己的座标
  if (ext) { const de = gl.drawElements.bind(gl); gl.drawElements = (m, n, t, o) => { if (!cur) return de(m, n, t, o); if (cur.n) ext.multiDrawElementsWEBGL(m, cur.C, 0, t, cur.O, 0, cur.n); }; }
  // 这台镜头的六个面、在哪、一公尺外一个像素多大
  function look(cam, k) {
    const e = M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, pl = V.pl, w = cam.matrixWorld.elements; for (let p = 0, i = 0; p < 6; p++) { const a = p >> 1, s = p & 1 ? -1 : 1; for (let q = 0; q < 4; q++) pl[i++] = e[q * 4 + 3] + s * e[q * 4 + a]; }
    V.ortho = !!cam.isOrthographicCamera; V.main = cam === camera; V.mir = cam === mir; V.n = V.ortho ? 6 : 5; if (V.ortho) V.e = [w[8], w[9], w[10]]; else V.e = [w[12], w[13], w[14]];   // 平行光：记「往太阳的方向」
    V.px = V.ortho ? 0 : (2 / camera.projectionMatrix.elements[5] / Math.max(1225, renderer.domElement.height)) * k;   // 照 2K 画面算：小窗口也不会省得比较多
  }
  // 换到网格自己的座标（只有搬、转，没有放大）
  function local(m) {
    if (!m) return V; const e = m.elements, a = V.pl, b = W.pl, [x, y, z] = V.e; W.ortho = V.ortho; W.main = V.main; W.mir = V.mir; W.px = V.px; W.n = V.n;
    for (let p = 0; p < 24; p += 4) { const A = a[p], B = a[p + 1], C = a[p + 2]; b[p] = A * e[0] + B * e[1] + C * e[2]; b[p + 1] = A * e[4] + B * e[5] + C * e[6]; b[p + 2] = A * e[8] + B * e[9] + C * e[10]; b[p + 3] = A * e[12] + B * e[13] + C * e[14] + a[p + 3]; }
    const t = V.ortho ? 0 : 1, X = x - e[12] * t, Y = y - e[13] * t, Z = z - e[14] * t; W.e = [e[0] * X + e[1] * Y + e[2] * Z, e[4] * X + e[5] * Y + e[6] * Z, e[8] * X + e[9] * Y + e[10] * Z]; return W;
  }
  // 挑一份：tab＝clumpSort 的表、r＝结果写到哪（接在后面）、i0＝这份从第几个编号开始、wb＝每一格的世界盒子（问房子挡不挡用）
  function pick(tab, r, v, { i0 = 0, wb = null, sec = null, by = 4, near = 0, thin = 0, flip = false, back = 0, far = 0, hid = null }) {
    const E = camera.position, { at, cl, gat, sat, sl, box, gs } = tab, pl = v.pl, [ex, ey, ez] = v.e, ng = gs.length, np = v.n * 4; let end = r.end;
    for (let g = 0; g < ng; g++) {
      if (sec && !sec(gs[g])) continue; const b = g * 6, x0 = box[b], y0 = box[b + 1], z0 = box[b + 2], x1 = box[b + 3], y1 = box[b + 4], z1 = box[b + 5]; let out = false;
      for (let p = 0; p < np && !out; p += 4) if (pl[p] * (pl[p] > 0 ? x1 : x0) + pl[p + 1] * (pl[p + 1] > 0 ? y1 : y0) + pl[p + 2] * (pl[p + 2] > 0 ? z1 : z0) + pl[p + 3] < 0) out = true; if (out) continue;
      let lim = thin, d = 0; if (v.ortho) { if (far) { const X = Math.max(wb[b] - E.x, 0, E.x - wb[b + 3]), Y = Math.max(wb[b + 1] - E.y, 0, E.y - wb[b + 4]), Z = Math.max(wb[b + 2] - E.z, 0, E.z - wb[b + 5]); lim = Math.max(thin, far * Math.sqrt(X * X + Y * Y + Z * Z)); } } else { const X = Math.max(x0 - ex, 0, ex - x1), Y = Math.max(y0 - ey, 0, ey - y1), Z = Math.max(z0 - ez, 0, ez - z1); d = Math.sqrt(X * X + Y * Y + Z * Z); if (near && d > near) continue; lim = v.px * d; }
      if ((v.main || v.mir) && wb && cut.behind(camera, wb[b], wb[b + 4], wb[b + 2], wb[b + 3], wb[b + 5])) continue;
      if (v.main && hid && hid(x0, y1, z0, x1, z1)) continue;
      const vx = v.ortho ? ex : ex - (x0 + x1) / 2, vy = v.ortho ? ey : ey - (y0 + y1) / 2, vz = v.ortho ? ez : ez - (z0 + z1) / 2, l2 = vx * vx + vy * vy + vz * vz, len = Math.sqrt(l2), face = v.ortho || d >= back;
      for (let u = gat[g]; u < gat[g + 1]; u++) for (let c = sat[u] - 1, c1 = sat[u + 1], A = sl, o = u * 7; c < c1; c++, A = cl, o = c * 7) {   // 第一圈问整个大堆，再一堆一堆问
        const z = A[o + 6], co = A[o + 3]; let no = z < 0 ? v.ortho || -z < lim : z < lim;
        if (!no && face && co > -1) {   // 整堆背对镜头（影子那一趟反过来：整堆都晒得到太阳）。t＝这一堆里最朝向镜头的那一片
          const dt = vx * A[o] + vy * A[o + 1] + vz * A[o + 2];
          if (flip && v.ortho) { if (dt > 0 && dt * co - Math.sqrt(Math.max(0, l2 - dt * dt)) * A[o + 4] > 0.001) no = true; }
          else if (dt < co * len) { const t = dt * co + Math.sqrt(Math.max(0, l2 - dt * dt)) * A[o + 4]; if (v.ortho ? t < -0.001 : t + A[o + 5] < 0) no = true; }
        }
        if (A === sl) { if (no) break; continue; } if (no) continue;
        const a0 = i0 + at[c], n = at[c + 1] - at[c]; r.sum += n; if (a0 - end >= 0 && a0 - end <= st.gap && r.n) { r.C[r.n - 1] += a0 - end + n; r.sum += a0 - end; } else { if (r.n >= r.C.length) return; r.C[r.n] = n; r.O[r.n++] = a0 * by; } end = r.end = a0 + n;
      }
    }
  }
  const box8 = (box, m) => { const o = new Float32Array(box.length), v = new THREE.Vector3(); for (let b = 0; b < box.length; b += 6) { let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (let k = 0; k < 8; k++) { v.set(box[b + (k & 1 ? 3 : 0)], box[b + (k & 2 ? 4 : 1)], box[b + (k & 4 ? 5 : 2)]).applyMatrix4(m); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); } o.set([x0, y0, z0, x1, y1, z1], b); } return o; };
  // 一整栋大房子自己挡自己（修道院）：H＝从上往下看每一小格最低有多高（已经往里缩过，缩掉的是飞扶壁、屋檐那种不实心的）
  //   从镜头往外一圈方向走过去，记下「走到几步为止，最高挡到多斜」；整格都比那条线低、而且在它后面 → 看不到
  //   T＝没有往里缩的那张（tx × tz 格、一格 tc 米）：镜头头顶上有它的东西＝飞进肚子里或站在屋檐底下 → 回 null，整座照旧画（墙的背面也看得到）
  function solid({ H, nx, nz, x0, z0, c, T = null, tx = 0, tz = 0, tc = 1 }) {
    const ND = 512, NS = Math.ceil(Math.hypot(nx, nz)) + 4, S = new Float32Array(ND * NS), DA = (2 * Math.PI) / ND, X1 = x0 + nx * c, Z1 = z0 + nz * c; let ex = 1e9, ey = 0, ez = 0, D0 = 0;
    const hid = (a0, y1, b0, a1, b1) => {
      const ax = Math.max(a0 - ex, 0, ex - a1), az = Math.max(b0 - ez, 0, ez - b1), dn = Math.sqrt(ax * ax + az * az), k = Math.min(NS - 1, Math.floor((dn - D0) / c) - 2); if (k < 0) return false;
      const df = Math.hypot(Math.max(Math.abs(a0 - ex), Math.abs(a1 - ex)), Math.max(Math.abs(b0 - ez), Math.abs(b1 - ez))), tp = y1 + 0.4 - ey, need = (tp > 0 ? tp / dn : tp / df) + 0.004, mx = (a0 + a1) / 2 - ex, mz = (b0 + b1) / 2 - ez, q = Math.atan2(mz, mx), h = Math.asin(Math.min(1, Math.hypot(a1 - a0, b1 - b0) / 2 / Math.max(1, Math.hypot(mx, mz))));
      for (let i = Math.floor((q - h) / DA), n = Math.ceil((q + h) / DA); i <= n; i++) if (S[(i & (ND - 1)) * NS + k] < need) return false; return true;
    };
    return (e) => {
      if (T) { const i = Math.floor((e[0] - x0) / tc), j = Math.floor((e[2] - z0) / tc); if (i >= 0 && j >= 0 && i < tx && j < tz && T[j * tx + i] > e[1] + 1.2) return null; }
      if (Math.abs(e[0] - ex) + Math.abs(e[1] - ey) + Math.abs(e[2] - ez) < 0.02) return hid; [ex, ey, ez] = e; const ax = Math.max(x0 - ex, 0, ex - X1), az = Math.max(z0 - ez, 0, ez - Z1), out = ax + az > 0; D0 = Math.sqrt(ax * ax + az * az); let a0 = 0, a1 = ND - 1;
      if (out) { const m = Math.atan2((z0 + Z1) / 2 - ez, (x0 + X1) / 2 - ex); let lo = 0, hi = 0; for (let k = 0; k < 4; k++) { let t = Math.atan2((k & 1 ? Z1 : z0) - ez, (k & 2 ? X1 : x0) - ex) - m; if (t > Math.PI) t -= 2 * Math.PI; else if (t < -Math.PI) t += 2 * Math.PI; lo = Math.min(lo, t); hi = Math.max(hi, t); } a0 = Math.floor((m + lo) / DA) - 1; a1 = Math.ceil((m + hi) / DA) + 1; }
      if (out) S.fill(-1e9); for (let i = a0; i <= a1; i++) { const j = (i & (ND - 1)) * NS, dx = Math.cos(i * DA), dz = Math.sin(i * DA); let s = -1e9; for (let k = 0; k < NS; k++) { const d = D0 + (k + 0.5) * c, gx = Math.floor((ex + dx * d - x0) / c), gz = Math.floor((ez + dz * d - z0) / c); if (gx >= 0 && gz >= 0 && gx < nx && gz < nz && d > 6) { const y = H[gz * nx + gx]; if (y > 0) { const v = (y - ey) / d; if (v > s) s = v; } } S[j + k] = s; } }
      return hid;
    };
  }
  const fresh = (r) => { r.n = 0; r.sum = 0; r.end = -1e9; return r; };
  // 登记一张网格。tab＝已经分好的（没给就现在分，opt.sort＝分法）；moved＝那张网格有转、有搬（格子用自己的座标算的）
  //   k＝主画面细到几个像素就不画；mk＝倒影（已经乘过三倍）；thin＝影子图里细到几米就不画、far＝离镜头每远一米再加多少（两个像素：远处的影子本来就看不清）；flip＝影子只画背光面（材质是单面的，或指定 shadowSide 背面）；sec(第几块, 哪一趟 'c'画面 'm'倒影 's'影子)；near＝只画多近的；back＝多近以内连背对镜头的也画（屋檐底下看得到）
  function add(mesh, tab, { moved = false, k = 1, mk = 3.6, thin = 0.34, far = 0.0019, flip = false, sec = null, near = 0, back = 0, solid = null, sort = {} } = {}) {
    if (!ext || !mesh) return mesh; const g = mesh.geometry; if (!g.index) { const n = g.attributes.position.count, I = n > 65535 ? new Uint32Array(n) : new Uint16Array(n); for (let i = 0; i < n; i++) I[i] = i; g.setIndex(new THREE.BufferAttribute(I, 1)); }
    if (!tab) { tab = clumpSort(g.attributes.position.array, g.index.array, sort); g.index.needsUpdate = true; } mesh.updateWorldMatrix(true, false); const m = moved ? mesh.matrixWorld.clone() : null, N = tab.at.length, r = { mesh, tab, C: new Int32Array(N), O: new Int32Array(N), n: 0, sum: 0, end: 0, full: g.index.count, by: g.index.array.BYTES_PER_ELEMENT }, wb = m ? box8(tab.box, m) : tab.box; recs.push(r); mesh.userData.cells = true;
    const pre = mesh.onBeforeRender, post = mesh.onAfterRender, go = (cam, kk, o) => { if (st.off || r.off) return; const aw = mesh.userData.away; if (aw && (cam === mir ? aw.mi : aw.on)) { fresh(r); cur = r; return; }   /* 这一趟交给很远版（lowidx.js 的 far） */ const t0 = performance.now(); look(cam, kk); const v = local(m), hf = solid && v.main ? solid(v.e) : 0; pick(tab, fresh(r), v, { hid: hf || null, wb, by: r.by, near, back: hf === null ? 1e9 : back, ...o }); cur = r; st.ms += performance.now() - t0; }, done = () => { if (cur !== r) return; cur = null; info.triangles -= (r.full - r.sum) / 3; if (!r.n) info.calls--; };
    const S = sec && { c: (s) => sec(s, 'c'), m: (s) => sec(s, 'm'), s: (s) => sec(s, 's') };
    mesh.onBeforeRender = function (R, s, cam, ...a) { pre.call(this, R, s, cam, ...a); if (R.getContext() !== gl) return; if (cam === camera) go(cam, k, { sec: S && S.c }); else if (cam === mir) go(cam, mk, { sec: S && S.m }); };
    mesh.onAfterRender = function (...a) { done(); post.apply(this, a); };
    mesh.onBeforeShadow = (R, o, cam, sc) => { if (R.getContext() === gl) go(sc, 0, { sec: S && S.s, thin, far, flip }); }; mesh.onAfterShadow = done; return mesh;
  }
  // 合批的屋顶（BatchedMesh）：parts＝[{ tab, i0 从第几个编号开始, far＝多远以后整份不画 }]；slots()＝近处现做的那几栋 [{ start, count, sphere, tail 从第几个编号起是最细的那层, r2, r3 两层各看得到多远, sh0 起 sh 个编号是只给影子用的长条 }]
  //   每一段都用第 0 份的位置（全部是「不动」），所以可以随便切段
  function batch(mesh, parts, { k = 1, mk = 3.6, thin = 0.34, far = 0.0045, back = 90, slots = null, cap = 3000 } = {}) {
    if (!ext) return mesh; const by = mesh.geometry.index.array.BYTES_PER_ELEMENT, r = { C: new Int32Array(cap), O: new Int32Array(cap), n: 0, sum: 0, end: 0, by }, bb = new THREE.Box3(); mesh._multiDrawStarts = r.O; mesh._multiDrawCounts = r.C; mesh._multiDrawBytesPerElement = by; mesh._indirectTexture.needsUpdate = true;   // 编号表全是 0（第 0 份），送一次就好
   
    const out = (b) => { const pl = V.pl; for (let p = 0; p < V.n * 4; p += 4) if (pl[p] * (pl[p] > 0 ? b.max.x : b.min.x) + pl[p + 1] * (pl[p + 1] > 0 ? b.max.y : b.min.y) + pl[p + 2] * (pl[p + 2] > 0 ? b.max.z : b.min.z) + pl[p + 3] < 0) return true; return V.main && cut.behind(camera, b.min.x, b.max.y, b.min.z, b.max.x, b.max.z); };
    const go = (cam, kk, o, sl) => {
      const t0 = performance.now();       look(cam, kk); fresh(r); if (st.off || r.off) { for (const q of parts) { r.C[r.n] = q.tab.at[q.tab.at.length - 1]; r.O[r.n++] = q.i0 * by; } if (slots) for (const q of slots()) { r.C[r.n] = q.count; r.O[r.n++] = q.start * by; } mesh._multiDrawCount = r.n; return; }   // 检查用：整块画
      for (const q of parts) pick(q.tab, r, V, { i0: q.i0, wb: q.tab.box, by, near: V.ortho ? 0 : q.far || 0, back, ...o });
      if (V.ortho && slots) for (const q of slots()) if (q.sh && r.n < cap) { r.C[r.n] = q.sh; r.O[r.n++] = q.sh0 * by; r.sum += q.sh; }   // 近处那几栋的屋檐、檐沟：影子用的长条
      if (sl && slots) for (const q of slots()) { const d = Math.hypot(q.sphere.center.x - V.e[0], q.sphere.center.y - V.e[1], q.sphere.center.z - V.e[2]) - q.sphere.radius; if (d > q.r2) continue; q.sphere.getBoundingBox(bb); if (out(bb) || r.n >= cap) continue; const n = d > q.r3 ? q.tail : q.count; r.C[r.n] = n; r.O[r.n++] = q.start * by; r.sum += n; }
      mesh._multiDrawCount = r.n; st.ms += performance.now() - t0;
    };
    mesh.onBeforeRender = (R, s, cam) => { if (cam === mir) go(cam, mk, {}, false); else go(cam, k, {}, true); };
    mesh.onBeforeShadow = (R, o, cam, sc) => { go(sc, 0, { thin, far, flip: true }, false); const q = slice(r, mesh); mesh._multiDrawStarts = q.O; mesh._multiDrawCounts = q.C; mesh._multiDrawCount = q.n; }; mesh.onAfterShadow = () => { mesh._multiDrawStarts = r.O; mesh._multiDrawCounts = r.C; }; mesh.userData.slices = true; recs.push({ mesh, tab: null, r }); return mesh;
  }
  // 别的地方自己挑用：see()＝现在这台镜头；回传的函式问「这个盒子看得到、而且离我不到 near 米吗」
  function see() { camera.updateMatrixWorld(); look(camera, 1); const pl = V.pl.slice(), [ex, ey, ez] = V.e; return (x0, y0, z0, x1, y1, z1, near = 1e9) => { const X = Math.max(x0 - ex, 0, ex - x1), Y = Math.max(y0 - ey, 0, ey - y1), Z = Math.max(z0 - ez, 0, ez - z1); if (X * X + Y * Y + Z * Z > near * near) return false; for (let p = 0; p < 20; p += 4) if (pl[p] * (pl[p] > 0 ? x1 : x0) + pl[p + 1] * (pl[p + 1] > 0 ? y1 : y0) + pl[p + 2] * (pl[p + 2] > 0 ? z1 : z0) + pl[p + 3] < 0) return false; return !cut.behind(camera, x0, y1, z0, x1, z1); }; }
  return { add, batch, see, solid, on: !!ext, mirror(cam) { mir = cam; }, get mir() { return mir; }, recs, st, probe: () => ({ on: !!ext, n: recs.length, clumps: recs.reduce((a, r) => a + (r.tab ? r.tab.at.length - 1 : 0), 0), segs: recs.map((r) => (r.r || r).n) }) };
}
