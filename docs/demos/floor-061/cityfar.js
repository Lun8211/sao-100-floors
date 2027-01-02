// cityfar.js — 第 61 层 主岛的地、路、石墙「远看版」（2026-12-27）
//   站在迷宮島、外岛往城看，城在一公里外，却照脚边的精细度画 70 万个三角形 → 分三级：
//   · 离城 130 米内：照旧，脚边的精细度；130 米以外（針葉島、帆船上）：13.8 万的「中看版」（最多差 12～18 厘米，那么远大约一个像素）；590 米以上：7 万的「远看版」（最多差半米）
//   · 点一个都不加：只另外存两张比较短的三角形表（data/ground_mid.bin、ground_far.bin，isle_src/bake/far_bake.mjs 先算好），颜色、法线、花纹、着色器全部沿用原来的
//   · 33 块各画一次也变成 4 次
//   · 2026-12-28：人在城里也分——脚边 150 米内（镜头拉近几倍就推远几倍）照旧，150 米外一格一格换成中看版（差不到一个像素）；湖面倒影全部用中看版；影子图 110 米外用中看版
//   · 楼梯另外放（stN＝原来的一级一级、stT＝省面的）：压成斜坡以后朝光的方向变了，颜色会跟着变（主街城门里那段从米色变灰）→ 330 米内一级都不省
//   · 离镜头一公里外的格子、湖面倒影：再省一级的「很远版」（V，最多差 1.1 米，一公里外约一个像素）
//   · 人在城里、在旁边的小岛上也一样照格子分：590 米外的格子换远看版（far），不用等整个人离城 590 米；湖面倒影 170 米内中看版、420 米内远看版、再远很远版（倒影图一点＝画面三点）
//   · 跟 ground_a.bin 不是同一次存的（id 不一样）、档没载到 → 照旧画细的，画面一样，只是比较花显卡
import * as THREE from 'three'; import * as LF from './lodfade.js';   // 换远近模型时慢慢渐变
import { loadGround } from './groundbin.js';

const { max, hypot } = Math;
export function cityFar({ scene, camera, id, url, mid = null, box = [-600, 0, -1010, 640, 150, -180], out = 590, back = 550, midOut = 130, midBack = 108, near = 150, step = 330, very = 1000, mirA = 170, mirB = 420, cut = null, pass = null }) {
  const Z = { near: { hi: 1e9 }, mid: { lo: 0, over: 0, hi: 1e9 }, sn: { hi: 1e9 }, sm: { lo: 110 }, stN: { hi: 1e9, lo: 0 }, stT: { lo: 0, over: 0, hi: 1e9 }, ff: { hi: 1e9, lo: 0, over: 0 }, vf: { lo: 0, over: 0 }, mm: { hi: 1e9 }, mf: { lo: 0, hi: 1e9 }, mv: { lo: 0 } }, ST = []; let cells = false;   /* cells＝远看版也载好了：远近全部照格子分 */ let split = false;   // 主画面：脚边版画到多远、中看版从多远开始；影子图也一样
  const L = new Map(), info = { far: false, ok: false, d: 0, tris: 0, near: 0, mid: 0, lv: 0 }, LV = [null, { url: mid, out: midOut, back: midBack, P: null, ok: false }, { url, out, back, P: null, ok: false }]; let lv = 0;
  const dist = (p) => hypot(max(box[0] - p.x, 0, p.x - box[3]), max(box[1] - p.y, 0, p.y - box[4]), max(box[2] - p.z, 0, p.z - box[5]));
  async function load1(k) {
    if (!id || !LV[k].url) return false; const r = await loadGround([LV[k].url]); if (!r || !r.meta || r.meta.id !== id) { console.warn('远看版的地面没用上：' + (r ? '跟存档不是同一次存的' : '没载到')); return false; }
    let tris = 0, near = 0; for (const [n, q] of L) {
      const I = r[n], a = q.near[0]; if (!I || !I.length || !a) continue; let hi = 0; for (let i = 0; i < I.length; i++) if (I[i] > hi) hi = I[i];
      const g = new THREE.BufferGeometry(), b = new THREE.Box3(); for (const at in a.geometry.attributes) g.setAttribute(at, a.geometry.attributes[at]); g.setIndex(new THREE.BufferAttribute(hi >= 65535 ? Uint32Array.from(I) : Uint16Array.from(I), 1)); for (const m of q.near) b.union(m.geometry.boundingBox); g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(g, a.material); m.name = (k === 2 ? 'cityfar-' : 'citymid-') + n; m.receiveShadow = a.receiveShadow; m.castShadow = a.castShadow; m.renderOrder = a.renderOrder; m.matrixAutoUpdate = false; m.visible = false; m.userData.farLod = true; scene.add(m); q.m[k] = m; const V = k === 2 && cut && cut.on ? r[n.slice(0, -1) + 'V'] : null; if (V && V.length) { let hv = 0; for (let i = 0; i < V.length; i++) if (V[i] > hv) hv = V[i]; const gv = new THREE.BufferGeometry(); for (const at in g.attributes) gv.setAttribute(at, g.attributes[at]); gv.setIndex(new THREE.BufferAttribute(hv >= 65535 ? Uint32Array.from(V) : Uint16Array.from(V), 1)); gv.boundingBox = b; gv.boundingSphere = g.boundingSphere; const v = new THREE.Mesh(gv, a.material); v.name = m.name + '（很远）'; v.receiveShadow = m.receiveShadow; v.castShadow = false; v.renderOrder = m.renderOrder; v.matrixAutoUpdate = false; v.visible = false; v.userData.farLod = true; v.userData.lowOf = m; m.userData.lows = [v]; scene.add(v); cut.add(v, { zone: Z.vf, mir: Z.mv }); q.v = v; } if (cut) { cut.add(m, k === 1 ? { zone: Z.mid, shade: Z.sm, mir: Z.mm } : V && V.length ? { zone: Z.ff, mir: Z.mf } : {}); if (k === 1 && pass) pass.swap('m', q.near); } tris += I.length / 3; for (const o of q.near) near += o.geometry.index.count / 3;
    }
    if (k === 1 && r.stN && r.stT && L.has('pvF')) for (const n of cut && cut.on ? ['stN', 'stT'] : ['stT']) {   // 楼梯：跟路面同一组点、同一种材质
      const q = L.get('pvF'), a = q.near[0], I = r[n], g = new THREE.BufferGeometry(); let hi = 0; for (let i = 0; i < I.length; i++) if (I[i] > hi) hi = I[i]; for (const at in a.geometry.attributes) g.setAttribute(at, a.geometry.attributes[at]); g.setIndex(new THREE.BufferAttribute(hi >= 65535 ? Uint32Array.from(I) : Uint16Array.from(I), 1)); g.boundingBox = q.m[1].geometry.boundingBox; g.boundingSphere = q.m[1].geometry.boundingSphere;
      const m = new THREE.Mesh(g, a.material); m.name = 'citymid-' + n; m.receiveShadow = a.receiveShadow; m.renderOrder = a.renderOrder; m.matrixAutoUpdate = false; m.visible = split || lv === 1; m.userData.farLod = true; scene.add(m); ST.push(m); if (cut) cut.add(m, { zone: Z[n], mir: Z.mm }); if (n === 'stN' && pass) pass.swap('m', [m]);   /* 倒影里用省面的就好 */ tris += I.length / 3;
    }
    if (k === 2 && cut && cut.on && [...L.values()].every((q) => !q.m[2] || q.v)) { cells = true; for (const q of L.values()) if (q.m[2]) { q.m[2].visible = q.v.visible = true; q.m[2].castShadow = false; } }   // 远看版从此一直在场，各画各的格子；影子照旧用中看版
    if (k === 2) info.tris = tris; else info.mid = tris; info.near = near; LV[k].ok = info.ok = true; return true;
  }
  const load = (k) => LV[k].P || (LV[k].P = load1(k).catch((e) => { console.warn('远看版的地面：' + e.message); return false; }));
  const T = {
    add(k, near) { L.set(k, { near, m: [null, null, null], was: null }); return near; }, zone: Z,
    load: () => Promise.all([load(1), load(2)]),
    get far() { return lv > 0; }, info,
    tick() {   // 每一格、画之前叫一次
      const d = (info.d = dist(camera.position)), zm = Math.max(1, camera.projectionMatrix.elements[5] / 1.732), D = near * zm; Z.ff.hi = Z.vf.lo = Z.vf.over = Math.round(very * zm); if (cells) { const f = Math.round(out * zm); Z.mid.hi = Z.stT.hi = Z.ff.lo = Z.ff.over = f; Z.mm.hi = Z.mf.lo = Math.round(mirA * zm); Z.mf.hi = Z.mv.lo = Math.round(mirB * zm); } let w = !cells && d > (lv >= 2 ? LV[2].back : LV[2].out) ? 2 : d > (lv >= 1 ? LV[1].back : LV[1].out) ? 1 : 0;
      if (window.__mapReady) { if (!LV[1].P) load(1); if ((d > 450 || LV[1].ok) && !LV[2].P) load(2); }
      const sp = !!cut && cut.on && LV[1].ok && w === 0; if (sp !== split) { split = sp; for (const q of L.values()) if (q.m[1] && lv !== 1) q.m[1].visible = sp; for (const m of ST) if (lv !== 1) m.visible = sp; cut.dirty(); }   // 人在城里：两份一起在场，各画各的格子
      const hi = sp ? D : 1e9, lo = sp ? D : 0; if (Math.abs(Z.near.hi - hi) > 0.5 || Math.abs(Z.mid.lo - lo) > 0.5 || (cut && cut.on && Z.stT.lo !== Math.round(step * zm))) { Z.near.hi = hi; Z.mid.lo = Z.mid.over = lo; cut.dirty(); } Z.stN.lo = lo; Z.stN.hi = Z.stT.lo = Z.stT.over = cut && cut.on ? Math.round(step * zm) : 0; Z.sn.hi = sp ? 110 : 1e9; Z.sm.lo = sp ? 110 : 0;
      if (w === 2 && !LV[2].ok) w = 1; if (w === 1 && !LV[1].ok) w = 0; if (w === lv) return;
      for (const q of L.values()) { if (!q.m[w] && w) continue; if (!lv) { q.was = q.near.map((m) => m.visible); for (const m of q.near) LF.show(m, false); } else if (q.m[lv]) LF.show(q.m[lv], !w && split && lv === 1); if (!w) q.near.forEach((m, i) => LF.show(m, q.was ? q.was[i] : true)); else LF.show(q.m[w], true); if (split && !w && q.m[1]) q.m[1].visible = true; if (!split && w !== 1 && lv !== 1 && q.m[1]) q.m[1].visible = false; }
      for (const m of ST) { const on = w === 1 || (!w && split); if (m.visible !== on || m.userData.fading) LF.show(m, on); }
      lv = info.lv = w; info.far = w > 0;
    },
  };
  return T;
}
