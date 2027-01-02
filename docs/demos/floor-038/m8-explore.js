// AI-assisted（Claude Code）· 第 38 層 M3b–M8 實景模組：同一張 M3 世界上的開發飛行（?view=fly）與步行（?view=walk）。
// 由 m3.js 第一次進入實景時載入；沿用它的 renderer、scene、相機、主光、全層陰影圖與 18 m 地表，不重建地圖、不改世界座標。
// 只新增：玩家周圍 512 m 的 4 m 近景地表片（解析地形，分幀重建；18 m 地表在該方塊內挖空）、
// 路面、渡口簡橋、隱蔽古階、天階與平台、洞室封頂蓋與洞內殿、三樓樓板與門位、寬水面、鎖鏈占位、開發標記。
// 步行碰撞、路線、視點、導覽全部取自 m8-world（QA 用同一套）。天空畫共用天空 v0.2（失敗時退回頁面底色）。
// M10／M11：科里基昂 v0.2 城鎮、洞內城與林口→初見的路旁占位由 m10-build 建成一組量體，只在實景顯示（鳥瞰維持封頂縮略），進出時切換洞腹遮罩。
import * as THREE from 'three';
import { buildTown } from './m10-build.js';

export function createExplore(api) {
  const { M8, W1, M3, scene, camera, renderer, terrain: T, structures: S } = api;
  const $ = (id) => document.getElementById(id);
  const canvas = renderer.domElement, D2R = Math.PI / 180, R2D = 180 / Math.PI, q = api.query;
  const { clamp, lerp, fromG, toG, G } = W1, { WALK } = M8, EYE = WALK.eye;
  const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const tBuild = performance.now();
  // M13 工坊街試走（選用：?view=walk&m13=1｜base；未帶參數或任何 ?qa 時為 null，以下 M13 分支全不執行）。城軸座標 (u, v)。
  // M13.5 全城試作（&m13=city&count=36｜72｜189，預設 189）：M13.city 帶三份清單——res＝本檔住宅（含工坊街 12 棟，陣列）、ids＝固定 12 棟、swap＝住宅＋全部舖面與指定建築的聯集（只給 buildTown 拆白盒用）。
  const M13 = (() => {
    const mode = q.get('m13'), view = q.get('view');
    if ((q.has('qa') && q.get('qa') !== '21' && q.get('qa') !== '24' && q.get('qa') !== '22') || !['1', 'base', 'city'].includes(mode) || !(view === 'walk' || (view === 'fly' && mode === 'city'))) return null; // 全城模式在飛行檢視重載時也保留（其餘兩種仍只限步行）
    const C = { mode, ids: ['h39', 'h40', 'h41', 'h42', 'h49', 'h50', 'h51', 'h52', 'h59', 'h60', 'h61', 'h62'], start: [171, 175.5], look: [205, 175.5] };
    if (mode !== 'city') return C;
    const SOL = api.M10.SOL, fix = new Set(C.ids), want = [36, 72, 189].includes(+q.get('count')) ? +q.get('count') : 189;
    const dist = (s) => { const u = (s.u0 + s.u1) / 2, v = (s.v0 + s.v1) / 2; return Math.round(Math.hypot(Math.max(161 - u, 0, u - 232), v - 175.5) * 100); }; // 地塊中心到工坊街中線（u 161–232、v 175.5），取到公分
    const own = C.ids.filter((id) => SOL.some((s) => s.id === id && s.kind === 'house'));
    const rest = SOL.filter((s) => s.kind === 'house' && !fix.has(s.id)).map((s) => ({ id: s.id, d: dist(s) })).sort((a, c) => a.d - c.d || (a.id < c.id ? -1 : a.id > c.id ? 1 : 0));
    const res = [...own, ...rest.slice(0, want >= 189 ? rest.length : Math.max(0, want - own.length)).map((o) => o.id)]; // 三檔套疊：36 ⊂ 72 ⊂ 189（全部）
    const fac = SOL.filter((s) => s.kind === 'shop' || s.kind === 'named').map((s) => s.id);
    C.city = { want, raw: q.get('count'), res, facades: fac.length, houses: own.length + rest.length, swap: new Set([...res, ...fac]) };
    C.art = [14, 15, 16, 17].includes(+q.get('art')) ? +q.get('art') : 0; // M14–M17 美術疊加（&art=14｜15｜16｜17，只在全城模式；17＝M16 累積＋石門→林口自然樣段）；未帶或無效＝0，以下與 m13-walk 的 art 分支全不執行
    if (C.art) { // 對照視點先登記，進場時 vp= 才找得到；位置與 m14-geo.js 同式，美術就緒後由 m14-art 以其數值覆寫
      const W2 = api.W2, WP = M8.ROUTE.west.pts, RP = M8.ROUTE.m2road.pts, WL = WP[WP.length - 1][3], g0 = W2.fromC(0, 0);
      const stn = (pts, d) => { let i = 1; while (i < pts.length - 1 && pts[i][3] < d) i++; const a = pts[i - 1], c = pts[i], t = clamp((d - a[3]) / (c[3] - a[3] || 1), 0, 1); return [lerp(a[0], c[0], t), lerp(a[1], c[1], t)]; };
      let sg = 0, bd = 1e9;
      for (const p of RP) { const d = Math.hypot(p[0] - g0[0], p[1] - g0[1]); if (d < bd) { bd = d; sg = p[3]; } }
      const add = (id, name, p, az, el) => { if (!M8.EXTRA.views.some((v) => v.id === id)) M8.EXTRA.views.push({ id, mode: 'walk', grp: 'M16 石門→主城', name, p, az, el }); };
      add('g-stone', '石門（步行起點，可一路走到主城）', stn(WP, 1.5), W2.bearingTo(stn(WP, 1.5), stn(WP, 14)), 0);
      if (C.art >= 16) {
        add('m-pre', '林口前 36 m（撥開樹林前）', stn(WP, WL - 36), W2.bearingTo(stn(WP, WL - 36), stn(WP, WL - 20)), 1);
        add('m-out', '走出林口後（下山道 40 m 回望橋與河）', stn(RP, 40), 62, 6);
        add('c-wall', '城門外 70 m（城牆、門樓與洞口同框）', stn(RP, sg - 70), W2.bearingTo(stn(RP, sg - 70), W2.fromC(60, 0)), 8);
      }
      if (C.art >= 17) { // M17：四個對照視點與短導覽先登記（位置與 m17-geo.js 同式，樣段就緒後由 m17-art 覆寫）；樣段沒建成時仍可用，只是看到的是 M16
        const a17 = (id, name, p, az, el) => { if (!M8.EXTRA.views.some((v) => v.id === id)) M8.EXTRA.views.push({ id, mode: 'walk', grp: 'M17 石門→林口自然樣段', name, p, az, el }); };
        a17('v17-a', '① 遮蔽前（林口前 17 m，葉簾在前）', stn(WP, WL - 17), W2.bearingTo(stn(WP, WL - 17), stn(WP, WL - 6)), 2);
        a17('v17-b', '② 撥開中（葉簾內）', stn(WP, WL - 7.4), W2.bearingTo(stn(WP, WL - 7.4), stn(WP, WL - 1)), 3);
        a17('v17-c', '③ 豁然開朗（林口：左前白橋、右下河谷）', stn(WP, WL - 1.2), 84, 7);
        a17('v17-d', '④ 山路（出林 58 m：草坡與河谷）', stn(RP, 58), (W2.bearingTo(stn(RP, 58), stn(RP, 76)) - 16 + 360) % 360, -1);
        // 短導覽 forest17：林內正常步速、葉簾前放慢到看得清撥枝、林口停 6.5 秒由左前白橋慢慢轉向右側河谷，再沿山路走到出林 104 m。只在導覽中帶鏡頭；手動行走不受影響。
        const MO = WP[WP.length - 1];
        const ctl = (U, s, dt) => {
          if (U.dw === undefined) { // 還沒到林口：依離林口的距離分三段步速
            const dm = Math.hypot(s.x - MO[0], s.n - MO[1]);
            if (dm > 1.5 && U.len < WL + 1) return dm > 62 ? { speed: 5.5 } : dm > 14 ? { speed: 3.6 } : { speed: 1.35, el: 2 };
            U.dw = 0;
          }
          if (U.dw < 6.5) { U.dw += dt; const k = Math.min(1, U.dw / 6.5), e = k * k * (3 - 2 * k), f = clamp((k - 0.45) / 0.55, 0, 1); return { hold: true, az: 66 + 46 * e, el: 9 - 11 * f * f * (3 - 2 * f), rate: 1.6 }; }
          return { speed: 4.2, el: -3 };
        };
        if (!M8.EXTRA.tours.some((t) => t.id === 'forest17')) M8.EXTRA.tours.push({ id: 'forest17', name: 'M17 石門→林口→出林 100 m（短導覽）', pts: [...WP.map((p) => [p[0], p[1]]), ...RP.filter((p) => p[3] > 0.5 && p[3] < 103.5).map((p) => [p[0], p[1]]), stn(RP, 104)], speed: 4.5, ctl });
      }
    }
    return C;
  })();

  // ---------------------------------------------------------------- 白盒量體（一次建好，鳥瞰也看得到：同一世界）
  const group = new THREE.Group();
  group.name = 'm8-structures';
  const DUST = [0.74, 0.69, 0.56], DUST2 = [0.70, 0.66, 0.55], STONE = [0.80, 0.76, 0.66], STONE2 = [0.68, 0.64, 0.56], WOOD = [0.52, 0.40, 0.27], WOOD2 = [0.42, 0.32, 0.22], DARK = [0.08, 0.07, 0.06], DECK = [0.86, 0.83, 0.74];
  const b = api.builder(), P = b.P, gy = M8.groundY, ident = (x, n) => [x, n];
  const segBox = (a, c, y0, y1, o0, o1, col) => {
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (len < 0.01) return;
    b.box(api.local((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, Math.atan2(c[0] - a[0], c[1] - a[1])), -len / 2, len / 2, o0, o1, y0, y1, col);
  };
  const stat = {};
  { // 路面：有寬度的貼地帶（非線段）；M1／M2 原路與洞內不重鋪
    for (const r of M8.ROUTES) {
      if (r.type === 'deck' || r.group === 'm1m2' || r.id === 'o4' || r.id === 's2in' || (r.group === 'r21' && q.get('art'))) continue; // r21＋art：岔路只畫 m21-art 的土徑；兩層路帶寬度與三角切法不同，白盒帶會從土徑邊緣露出白片
      let prev = null;
      const k = r.pts.length;
      r.pts.forEach((p, i) => {
        const a = r.pts[Math.max(0, i - 1)], c = r.pts[Math.min(k - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, rx = ((c[1] - a[1]) / l) * r.hw, rn = (-(c[0] - a[0]) / l) * r.hw;
        const cur = [P(p[0] - rx, p[1] - rn, gy(p[0] - rx, p[1] - rn) + 0.3), P(p[0] + rx, p[1] + rn, gy(p[0] + rx, p[1] + rn) + 0.3)];
        if (prev && !(api.M22 && api.M22.painted(r, p))) /* M22：城外這幾段改由地表著色畫成土路，不疊白盒路帶 */ b.quad(prev[0], prev[1], cur[1], cur[0], r.type === 'free' ? DUST2 : DUST);
        prev = cur;
      });
    }
    stat.roads = b.tris();
    // 渡口簡橋（暫定）：橋板、欄杆、每 30 m 一墩
    for (const id of ['e5', 'e12']) {
      const r = M8.ROUTE[id];
      for (let i = 1; i < r.pts.length; i++) {
        const a = r.pts[i - 1], c = r.pts[i], y = (a[2] + c[2]) / 2;
        segBox(a, c, y - 0.7, y, -r.hw, r.hw, WOOD);
        segBox(a, c, y, y + 1, r.hw - 0.18, r.hw, WOOD2); segBox(a, c, y, y + 1, -r.hw, -r.hw + 0.18, WOOD2);
        if (i % 6 === 3) b.prism(a[0], a[1], 0.9, Math.min(gy(a[0], a[1]), y) - 1.5, y - 0.7, 6, STONE2);
      }
    }
    // 隱蔽古階（暫定）：每 1.25 m 一階的石階量體，谷側落地成擋牆
    for (const o of M8.SCREEN) { // 古道岔口遮擋：岩肩（雙層稜柱）與林木（樹幹＋兩層樹冠），皆在路外
      const y = gy(o.x, o.n);
      if (o.type === 'rock') { b.prism(o.x, o.n, o.r, y - 3, y + o.h * 0.7, 6, STONE2); b.prism(o.x + o.r * 0.25, o.n - o.r * 0.2, o.r * 0.6, y, y + o.h, 5, STONE); }
      else { b.prism(o.x, o.n, 0.45, y - 1, y + o.h * 0.4, 6, WOOD2); b.prism(o.x, o.n, o.r, y + o.h * 0.35, y + o.h * 0.8, 7, [0.22, 0.34, 0.2]); b.prism(o.x, o.n, o.r * 0.6, y + o.h * 0.8, y + o.h, 7, [0.26, 0.4, 0.23]); }
    }
    for (const r of [M8.ROUTE.o2, M8.ROUTE.o2b]) { // 古階與古階頂接縫平台
      for (let i = 1; i < r.pts.length; i++) {
        const a = r.pts[i - 1], c = r.pts[i], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, rx = ((c[1] - a[1]) / l) * r.hw, rn = (-(c[0] - a[0]) / l) * r.hw;
        for (let t = 0; t < 4; t++) {
          const p0 = [lerp(a[0], c[0], t / 4), lerp(a[1], c[1], t / 4)], p1 = [lerp(a[0], c[0], (t + 1) / 4), lerp(a[1], c[1], (t + 1) / 4)], y = lerp(a[2], c[2], (t + 0.5) / 4), mx = (p0[0] + p1[0]) / 2, mn = (p0[1] + p1[1]) / 2;
          segBox(p0, p1, Math.min(y - 0.6, gy(mx, mn), gy(mx + rx, mn + rn), gy(mx - rx, mn - rn)) - 1, y, -r.hw, r.hw, t % 2 ? STONE : STONE2);
        }
      }
    }
    // 天階：A 段連續巨階（對齊橋軸）、B 段殘階、三處可停留平台
    const ST = M8.STAIR;
    for (let s = ST.aS0; s < ST.aS1 - 0.01; s += ST.run) { const y = gy(...fromG(s + ST.run / 2, 0)) + 0.25; b.box(fromG, s, s + ST.run, -ST.aHalf, ST.aHalf, y - 1.3, y, Math.round(s / ST.run) % 2 ? STONE : DECK); }
    for (const p of ST.bPatches) { const [s0, d0] = toG(p[0], p[1]); for (let s = s0 - 6; s < s0 + 5.9; s += 1.2) { const y = gy(...fromG(s + 0.6, d0)) + 0.2; b.box(fromG, s, s + 1.2, d0 - 6, d0 + 6, y - 1.3, y, STONE2); } }
    for (const pd of M8.PADS) b.prism(pd.p[0], pd.p[1], pd.r, pd.y - 7, pd.y, 10, STONE);
    // 主殿：三樓樓板＝橋面延伸（+470，不可達）、橋頭門、Boss 門、一樓門位
    b.box(fromG, G.L - 30, G.L + 34, -60, 60, 440, W1.BRIDGE_Y1, DECK);
    b.box(fromG, G.L + 33.2, G.L + 33.9, -16, 16, W1.BRIDGE_Y1, W1.BRIDGE_Y1 + 34, DARK);
    b.box(fromG, G.L + 33.2, G.L + 33.9, -9, 9, W1.E_Y, W1.E_Y + 26, DARK);
    b.box(fromG, G.L - 24.7, G.L - 24, -10, 10, 233, 262, DARK);
    // 阿拉克涅洞內殿（洞廳東端）
    { const A = M8.ARA, t = A.temple, y = A.y;
      b.box(ident, t[0], t[1], t[2], t[3], y - 1, y + 30, STONE);
      b.box(ident, t[0] - 4, t[0], t[2] + 2, t[3] - 2, y + 22, y + 26, STONE2);
      for (const n of [1090, 1101, 1115, 1126]) b.prism(t[0] - 2, n, 1.4, y - 0.5, y + 22, 8, STONE);
      b.box(ident, t[0] - 0.4, t[0], 1103, 1113, y, y + 14, DARK); }
    const m = b.mesh(S.mat, 'm8-built');
    group.add(m); stat.built = b.tris();
  }
  { // 洞室封頂蓋：4 m 格、與近景地表片同一組格點；頂面取封頂地形（−0.15 m），自洞口線後 4 m 起蓋，洞口留空
    const A = M8.ARA, x0 = -1520, x1 = -1364, n0 = A.mn + 4, n1 = n0 + 104, nx = (x1 - x0) / 4, nn = (n1 - n0) / 4, pos = [], idx = [], vid = new Int32Array((nx + 1) * (nn + 1)).fill(-1);
    const inC = (x, n) => { let v = -1e9; for (const r of A.rects) v = Math.max(v, Math.min(x - r[0], r[1] - x, n - r[2], r[3] - n)); return v; };
    const vtx = (i, j) => { const k = j * (nx + 1) + i; if (vid[k] < 0) { const x = x0 + i * 4, n = n0 + j * 4; vid[k] = pos.length / 3; pos.push(x, M8.sealedY(x, n) - 0.15, -n); } return vid[k]; };
    for (let j = 0; j < nn; j++) for (let i = 0; i < nx; i++) {
      if (inC(x0 + i * 4 + 2, n0 + j * 4 + 2) < -7) continue;
      const a = vtx(i, j), c = vtx(i + 1, j), d = vtx(i, j + 1), e = vtx(i + 1, j + 1);
      idx.push(a, c, d, c, e, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const cap = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x6b6254, side: THREE.DoubleSide }));
    cap.name = 'm8-cave-cap'; cap.castShadow = true; cap.receiveShadow = true;
    group.add(cap); stat.cap = idx.length / 3;
  }
  { // 寬水面：河道兩側補到實際水線（中央窄帶沿用 m3-water，同一水位 +0.8），湧泉補半圓池
    const wb = api.builder(), rp = api.riverPts, k = rp.length, EXTW = 115, col = (p) => mix([0.04, 0.27, 0.34], [0.09, 0.4, 0.42], clamp(p[2] / 100, 0, 1));
    let prev = null;
    for (let i = 0; i < k; i++) {
      const p = rp[i], a = rp[Math.max(0, i - 1)], c = rp[Math.min(k - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, rx = (c[1] - a[1]) / l, rn = -(c[0] - a[0]) / l, y = p[2] + 0.8;
      const cur = [-1, 1].map((sd) => [wb.P(p[0] + rx * p[3] * sd, p[1] + rn * p[3] * sd, y), wb.P(p[0] + rx * (p[3] + EXTW) * sd, p[1] + rn * (p[3] + EXTW) * sd, y)]);
      if (prev) for (let sd = 0; sd < 2; sd++) wb.quad(prev[sd][0], prev[sd][1], cur[sd][1], cur[sd][0], col(p));
      prev = cur;
    }
    const p0 = rp[0], p1 = rp[1], a0 = Math.atan2(p0[1] - p1[1], p0[0] - p1[0]) - Math.PI / 2, rad = p0[3] + EXTW, y0 = p0[2] + 0.8;
    for (let i = 0; i < 12; i++) { const u = a0 + (i / 12) * Math.PI, v = a0 + ((i + 1) / 12) * Math.PI; wb.tri(wb.P(p0[0], p0[1], y0), wb.P(p0[0] + Math.cos(u) * rad, p0[1] + Math.sin(u) * rad, y0), wb.P(p0[0] + Math.cos(v) * rad, p0[1] + Math.sin(v) * rad, y0), col(p0)); }
    const wm = wb.mesh(S.water.material, 'm8-water');
    wm.castShadow = false; group.add(wm); stat.water = wb.tris();
  }
  { // 鎖鏈占位：自橋面向上，於 +830 前淡出（不建頂端固定點）
    const pos = [], col = [], idx = [], y0 = W1.BRIDGE_Y1 - 2, y1 = M8.CHAIN_TOP;
    for (const c of M8.CHAINS) for (const [dx, dz] of [[3.5, 0], [0, 3.5]]) {
      const o = pos.length / 3;
      pos.push(c[0] - dx, y0, -c[1] - dz, c[0] + dx, y0, -c[1] + dz, c[0] + dx, y1, -c[1] + dz, c[0] - dx, y1, -c[1] - dz);
      col.push(0.6, 0.58, 0.54, 1, 0.6, 0.58, 0.54, 1, 0.6, 0.58, 0.54, 0, 0.6, 0.58, 0.54, 0);
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    geo.setIndex(idx);
    const ch = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    ch.name = 'm8-chains'; group.add(ch); stat.chains = M8.CHAINS.length;
  }
  scene.add(group);
  const town = buildTown(api, M13 && M13.mode === '1' ? { swap: new Set(M13.ids) } : M13 && M13.city ? { swap: M13.city.swap } : {}); // M10／M11 白盒量體（實景才顯示）；M13：被替換的住宅另成 town.swap
  town.group.visible = false;
  scene.add(town.group); stat.town = town.stat;
  if (api.M21 && api.M21.ON) { // M21 下山道 blockout（road=21）：山洞岩殼、岩廊石柱、木橋、溪流與瀑布，掛在城鎮群組下（只在實景顯示）
    window.__m21 = { state: 'loading' };
    import('./m21-build.js').then((m) => { const r = m.buildRoad21(api); town.group.add(r.group); window.__m21 = { state: 'ok', ...r.stat, world: api.M21.STAT };
      if (new URLSearchParams(location.search).get('art')) { window.__m21.art = { state: 'loading' }; import('./m21-art.js').then((a) => a.dressRoad21(api, r.group)).then((st) => (api.M21.TRACE.kit ? import('./m21-kit.js').then((k) => k.dressKit(api, r.group, st)).then((s) => { window.__m21.kit = s; }, (e) => { api.M21.kitOff(); window.__m21.kit = { state: 'fail', error: String(e && e.message ? e.message : e) }; console.warn('[M21] 沿路模組載入失敗', e); }) : Promise.resolve()).then(() => st)).then((st) => { /* 沿路模組要在植被之前放好，植被才會避開 */ window.__m21.art = st; window.__m21.pass2 = {}; /* M21 第九步：植被、水、細部三個後處理，各自獨立失敗 */ for (const [k, f] of [['veg', './m21-veg.js'], ['water', './m21-water.js'], ['detail', './m21-detail.js'], ['grass', './m21-grass.js']]) import(f).then((m) => m.dress(api, r.group)).then((s) => { window.__m21.pass2[k] = s || { state: 'ok' }; }, (e) => { window.__m21.pass2[k] = { state: 'fail', error: String(e && e.message ? e.message : e) }; console.warn('[M21] ' + k + ' 載入失敗', e); }); }, (e) => { window.__m21.art = { state: 'fail', error: String(e && e.message ? e.message : e) }; }); } })
      .catch((e) => { window.__m21 = { state: 'fail', error: String(e && e.message ? e.message : e) }; console.warn('[M21] 下山道 blockout 載入失敗', e); });
    if (q.get('qa') === '21') { const tick = setInterval(() => { const p = window.__m21 && window.__m21.pass2, d = document.body.dataset; if (!p || !['veg', 'water', 'detail'].every((k) => p[k]) || (q.get('land') === '20' && (!d.m20 || d.m20 === 'loading'))) return; clearInterval(tick); import('./m21-qa.js').then((m) => m.runQa21(api, ex)).then((r) => { window.__m21qa = r; }, (e) => { window.__m21qa = { error: String(e && e.stack ? e.stack : e) }; }); }, 400); } // 接地稽核（只在 qa=21）
  }

  // 開發標記（預設隱藏）：活動帶界線、側向接近、可停留處、提示預留點、門位、節點
  const dev = new THREE.Group();
  dev.name = 'm8-dev'; dev.visible = false;
  { const COLS = { ram: 0xff5a3c, 'ram-stop': 0x4dd6ff, flank: 0xffb020, rest: 0x7dff9a, hint: 0xd9a6ff, door: 0xffffff }, poles = {};
    const lineOf = (pts, color) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); return [g, new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true })]; };
    for (const mk of M8.MARKS) {
      if (mk.pts) { const flat = []; for (const p of mk.pts) flat.push(p[0], gy(p[0], p[1]) + 1.5, -p[1]); const l = new THREE.Line(...lineOf(flat, COLS[mk.type])); l.renderOrder = 9; dev.add(l); } else { const y = mk.y ?? gy(mk.p[0], mk.p[1]); (poles[mk.type] ||= []).push(mk.p[0], y, -mk.p[1], mk.p[0], y + 16, -mk.p[1]); }
    }
    poles.node = [];
    for (const o of Object.values(M8.NODES)) { const y = gy(o.p[0], o.p[1]); poles.node.push(o.p[0], y, -o.p[1], o.p[0], y + 9, -o.p[1]); }
    for (const [type, flat] of Object.entries(poles)) { const l = new THREE.LineSegments(...lineOf(flat, COLS[type] || 0xf3ead6)); l.renderOrder = 9; dev.add(l); }
    for (const o of dev.children) o.frustumCulled = false;
  }
  scene.add(dev);

  // ---------------------------------------------------------------- 近景地表片（4 m × 128 格，跟著玩家分幀重建）
  const PN = 128, PC = 4, PH = (PN * PC) / 2, PW = PN + 1, NV = PW * PW;
  const pGeo = new THREE.BufferGeometry(), pPos = new Float32Array(NV * 3), pCol = new Float32Array(NV * 3), bPos = new Float32Array(NV * 3), bCol = new Float32Array(NV * 3), bH = new Float32Array(NV);
  { const ix = new Uint32Array(PN * PN * 6);
    let o = 0;
    for (let j = 0; j < PN; j++) for (let i = 0; i < PN; i++) { const a = j * PW + i, c = a + PW; ix[o++] = a; ix[o++] = c; ix[o++] = a + 1; ix[o++] = a + 1; ix[o++] = c; ix[o++] = c + 1; }
    pGeo.setIndex(new THREE.BufferAttribute(ix, 1)); }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const patch = new THREE.Mesh(pGeo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  api.caveMask(patch.material); // 與 18 m 地表同一個洞腹遮罩（洞內改由 M10 樓板取代）
  patch.name = 'm8-near-terrain'; patch.receiveShadow = true; patch.castShadow = false; patch.visible = false; patch.frustumCulled = false;
  scene.add(patch);
  const pst = { cx: 1e9, cn: 1e9, ok: false, job: null, builds: 0, lastMs: 0, t0: 0 };
  function jobStep(budget) {
    const J = pst.job, t0 = performance.now();
    while (J.row <= PN) {
      const j = J.row, n = J.cn + PH - j * PC;
      if (J.phase === 0) for (let i = 0; i <= PN; i++) bH[j * PW + i] = gy(J.cx - PH + i * PC, n);
      else for (let i = 0; i <= PN; i++) {
        const k = j * PW + i, x = J.cx - PH + i * PC, h = bH[k];
        const gx = (bH[i < PN ? k + 1 : k] - bH[i > 0 ? k - 1 : k]) / (PC * (i > 0 && i < PN ? 2 : 1)), gn = (bH[j > 0 ? k - PW : k] - bH[j < PN ? k + PW : k]) / (PC * (j > 0 && j < PN ? 2 : 1));
        const c = api.colorAt(x, n, h, gx, gn);
        bPos[k * 3] = x; bPos[k * 3 + 1] = h; bPos[k * 3 + 2] = -n; bCol[k * 3] = c[0]; bCol[k * 3 + 1] = c[1]; bCol[k * 3 + 2] = c[2];
      }
      J.row++;
      if (J.row > PN && J.phase === 0) { J.phase = 1; J.row = 0; }
      if (J.row <= PN && performance.now() - t0 > budget) return false;
    }
    const tf = performance.now();
    pPos.set(bPos); pCol.set(bCol);
    pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
    pGeo.computeVertexNormals();
    const tn = performance.now();
    Object.assign(pst, { cx: J.cx, cn: J.cn, ok: true, job: null, builds: pst.builds + 1, lastMs: tn - J.t0, finalMs: tn - tf }); // lastMs＝分幀牆鐘；finalMs＝收尾（複製＋法線）CPU
    return true;
  }
  let probe = null; // QA 量測探針（平時為 null，不影響行為）：記每幀 jobStep CPU 時間與幀間隔
  function updatePatch(cx, cn, alt, sync) {
    const want = alt < 260;
    if (want && (!pst.ok || Math.abs(cx - pst.cx) > 72 || Math.abs(cn - pst.cn) > 72) && (!pst.job || Math.abs(pst.job.cx - cx) > 110 || Math.abs(pst.job.cn - cn) > 110)) {
      pst.job = { cx: Math.round(cx / 32) * 32, cn: Math.round(cn / 32) * 32, row: 0, phase: 0, t0: performance.now() };
    }
    if (pst.job && (want || sync)) {
      const t0 = probe ? performance.now() : 0, done = jobStep(sync ? 1e9 : 3.5);
      if (probe) { probe.step += performance.now() - t0; probe.done ||= done; if (sync) probe.syncN++; }
    }
    const on = want && pst.ok && Math.abs(cx - pst.cx) < PH - 30 && Math.abs(cn - pst.cn) < PH - 30;
    patch.visible = on;
    T.hole.value.set(pst.cx, -pst.cn, on ? PH - 24 : 0);
  }

  // ---------------------------------------------------------------- 狀態
  const st = { mode: 'walk', x: 0, n: 0, y: 0, layer: 'ground', eyeY: 0, yaw: 0, pitch: 0, fx: 0, fn: 0, fy: 400, flySpeed: 60, block: '', blockAt: 0 };
  let active = false, inited = false, lastSafe = null, tour = null, devOn = false, alwaysRun = false, helpOn = true, shadowPending = false, skyOk = !!api.skyRef, skyErr = '';
  const fast = () => keys.has('ShiftLeft') || keys.has('ShiftRight') || !!(api.phone && alwaysRun); // 加速：Shift，手機是「跑步」鍵
  const keys = new Set(), stick = { x: 0, y: 0, id: null }, home = { walk: 'w-mouth', fly: 'f-bridge' };
  const fog = new THREE.FogExp2(api.skyRef ? api.skyRef.fog.color.getHex() : 0xb4c4d2, 0.00016);
  const bearing = () => (((-st.yaw * R2D) % 360) + 360) % 360;
  const setPose = (az, el) => { st.yaw = -az * D2R; st.pitch = clamp(el * D2R, -1.45, 1.45); };
  let toastTimer = 0;
  function toast(text, warn) { const t = $('m8-toast'); t.textContent = text; t.hidden = !text; t.classList.toggle('warn', !!warn); clearTimeout(toastTimer); if (text) toastTimer = setTimeout(() => { t.hidden = true; }, 5200); }
  function applyState(s) { st.x = s.x; st.n = s.n; st.y = s.y; st.layer = s.layer; lastSafe = { x: s.x, n: s.n, y: s.y, layer: s.layer }; }
  // 開發跳轉：放到 (x, n)；不可站立時改落最近安全節點。回傳是否落在指定點
  function placeWalk(x, n, y = null, quiet) {
    let s = M8.placeAt(x, n, y), direct = true;
    if (!s) { const w = M8.lastWhy(), ns = M8.nearestSafe(x, n); if (!ns) return false; s = ns.st; direct = false; if (!quiet) toast(`該處不可站立（${w}），改落最近安全點「${ns.name}」`, true); }
    applyState(s); st.eyeY = s.y;
    return direct;
  }
  function setMode(mode) {
    st.mode = mode === 'fly' ? 'fly' : 'walk';
    $('m8-mode-tag').textContent = st.mode === 'fly' ? '飛行（開發檢視）' : '步行';
    $('m8-mode').textContent = (st.mode === 'fly' ? '切回步行' : '切到飛行') + (api.phone ? '' : '（F）');
    $('m8-land').disabled = st.mode !== 'fly';
    renderHelp(); syncUrl();
  }
  function toggleMode() {
    endTour('');
    if (st.mode === 'walk') { st.fx = st.x; st.fn = st.n; st.fy = st.y + EYE + 35; st.pitch = -12 * D2R; setMode('fly'); toast('飛行為開發檢視；切回步行會落回最後安全路面'); } else {
      if (lastSafe) { applyState(lastSafe); st.eyeY = st.y; }
      setMode('walk'); toast('已落回最後安全路面');
    }
  }
  function land() { // 飛行鏡頭正下方落地（開發落地）
    if (st.mode !== 'fly') return null;
    const r = M8.landBelow(st.fx, st.fn, st.fy);
    if (!r) { toast('找不到可落地的位置', true); return null; }
    applyState(r.st); st.eyeY = st.y; setMode('walk');
    toast(r.direct ? '已在鏡頭正下方落地（開發落地，不列為步行成功）' : `正下方不可站立（${r.why}），改落最近安全點「${r.name}」`, !r.direct);
    return r;
  }
  function safe() {
    const ns = M8.nearestSafe(st.mode === 'fly' ? st.fx : st.x, st.mode === 'fly' ? st.fn : st.n);
    if (!ns) return null;
    endTour(''); applyState(ns.st); st.eyeY = st.y; setMode('walk');
    toast(`已回最近安全點「${ns.name}」（${ns.d.toFixed(0)} m；開發跳轉）`);
    return ns;
  }
  const viewOf = (id) => { // 全城模式專用覆寫（不改 M10 原視點）：c-top 改站最高階地前緣內 0.8 m、城軸 v＝0，俯看下層與平原
    const v = M8.viewOf(id);
    if (!v || !(M13 && M13.city) || id !== 'c-top' || typeof api.M10.tierFront !== 'function') return v;
    return { ...v, mode: 'walk', p: api.W2.fromC(api.M10.tierFront(6) + 0.8, 0), az: 135, el: -21 };
  };
  function goView(id, quiet) {
    const v = viewOf(id);
    if (!v) return false;
    endTour('');
    if (v.mode === 'fly') { st.fx = v.pos[0]; st.fn = v.pos[1]; st.fy = v.pos[2]; setPose(v.az, v.el); setMode('fly'); } else { placeWalk(v.p[0], v.p[1], v.y ?? null, quiet); /* v.y：選用，指定樓板高（M21 木橋）；未給時同原本優先地面 */ setPose(v.az, v.el); setMode('walk'); }
    home[v.mode] = id;
    if (!quiet) toast(`視點：${v.name}${v.dev ? '' : '（開發跳轉）'}`);
    return true;
  }
  function m13Start(quiet) { // M13：回工坊街街口（預設起點，朝街尾）；之後 R／重置也回這裡，直到改選其他視點
    const p = api.W2.fromC(...M13.start);
    endTour(''); placeWalk(p[0], p[1], null, quiet); setPose(api.W2.bearingTo(p, api.W2.fromC(...M13.look)), 2); setMode('walk'); home.walk = 'm13';
    if (!quiet) toast('已回工坊街街口');
  }
  const reset = () => (home[st.mode] === 'm13' ? m13Start() : goView(home[st.mode]));
  function stop() { endTour(tour ? '已停止導覽' : ''); keys.clear(); stick.x = stick.y = 0; }
  function setDev(on) {
    devOn = !!on; dev.visible = active && devOn;
    for (const id of ['loop', 'spur', 'river', 'oldroad', 'walked', 'm8']) for (const o of api.layerObjs[id]) o.visible = active ? devOn : api.layers[id];
    $('m8-dev').setAttribute('aria-pressed', String(devOn)); syncUrl();
  }

  // ---------------------------------------------------------------- 沿路導覽（與手動相同的 tryMove）
  function startTour(id, o = {}) { // o.speed：導覽速度（預設 18 m/s；M13 街道導覽與效能路線用步行速度）
    const t = M8.tourOf(id); // 含 M10／M11 追加導覽；折線順序與原本逐段展開相同
    if (!t) return false;
    const pts = t.pts;
    endTour('');
    if (!placeWalk(pts[0][0], pts[0][1], null, true)) { toast(`導覽起點不可站立：${M8.lastWhy()}`, true); return false; }
    setMode('walk');
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const xt = M8.EXTRA.tours.find((e) => e.id === t.id) || {}; // 追加導覽可自帶步速與節奏（M17 短導覽）；其餘導覽 xt 為空，行為不變
    tour = { id: t.id, name: t.name, pts, i: 1, len: 0, time: 0, stuck: 0, total, dir: -st.yaw, speed: o.speed || xt.speed || 18, ctl: typeof xt.ctl === 'function' ? xt.ctl : null };
    st.pitch = -2 * D2R;
    $('m8-tour-go').textContent = '■ 停止導覽';
    toast(api.phone ? '導覽開始，推搖桿就由你走' : `導覽：${t.name}（圖上 ${total.toFixed(0)} m；按住 Shift 加速，WASD 接管）`); // 手機只留一行；路線名稱在面板的選單裡
    return true;
  }
  function endTour(msg, warn) {
    if (tour) { tour = null; $('m8-tour-go').textContent = '▶ 導覽'; }
    if (msg) toast(msg, warn);
  }
  function tourStep(dt) {
    const U = tour, C = U.ctl ? U.ctl(U, st, dt) : null, speed = ((C && C.speed) || U.speed) * (fast() ? 3 : 1);
    let budget = C && C.hold ? 0 : speed * dt;
    U.time += dt;
    while (budget > 0 && U.i < U.pts.length) {
      const w = U.pts[U.i], dx = w[0] - st.x, dn = w[1] - st.n, dist = Math.hypot(dx, dn);
      if (dist < 0.9) { U.i++; continue; }
      const stp = Math.min(0.5, dist, budget), r = M8.tryMove(st, (dx / dist) * stp, (dn / dist) * stp);
      if (!r) { U.stuck += dt; if (U.stuck > 1.2) endTour(`✗ 導覽被擋在 x ${st.x.toFixed(0)}、n ${st.n.toFixed(0)}：${M8.lastWhy()}`, true); return; }
      U.len += Math.hypot(r.x - st.x, r.n - st.n); applyState(r); budget -= stp; U.stuck = 0; U.dir = Math.atan2(dx, dn);
    }
    if (!drag) {
      if (C && C.az != null) st.yaw += angDiff(st.yaw, -C.az * D2R) * (1 - Math.exp(-(C.rate || 2) * dt)); else st.yaw += angDiff(st.yaw, -U.dir) * (1 - Math.exp(-3 * dt));
      if (C && C.el != null) st.pitch += (clamp(C.el * D2R, -1.45, 1.45) - st.pitch) * (1 - Math.exp(-2 * dt));
    }
    if (U.i >= U.pts.length) endTour(`✓ 導覽完成：${U.name}｜實走 ${U.len.toFixed(0)} m、導覽 ${U.time.toFixed(0)} 秒（步行 5 m/s 約 ${(U.len / WALK.walk / 60).toFixed(1)} 分、跑步約 ${(U.len / WALK.run / 60).toFixed(1)} 分）`);
    else if (U.time > (U.total / U.speed) * 3 + 30) endTour(`✗ 導覽逾時（疑似繞遠或卡住）：x ${st.x.toFixed(0)}、n ${st.n.toFixed(0)}`, true);
  }
  // 手動／QA 位移：分成 ≤ 0.4 m 的小步；回傳實際移動距離
  function moveWalk(dx, dn) {
    const len = Math.hypot(dx, dn), k = Math.max(1, Math.ceil(len / 0.4));
    let moved = 0;
    for (let i = 0; i < k; i++) {
      const r = M8.tryMove(st, dx / k, dn / k);
      if (!r) { st.block = M8.lastWhy(); st.blockAt = performance.now(); break; }
      moved += Math.hypot(r.x - st.x, r.n - st.n); applyState(r);
    }
    return moved;
  }

  // ---------------------------------------------------------------- 輸入
  let drag = null, urlTimer = 0;
  canvas.addEventListener('pointerdown', (e) => { if (!active || (api.mobile && drag)) return; /* 觸控：兩指時只跟先按下的那一根 */ drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!active || !drag || e.pointerId !== drag.id) return;
    const k = (WALK.fov * D2R) / Math.max(1, canvas.clientHeight);
    st.yaw += (e.clientX - drag.x) * k;
    st.pitch = clamp(st.pitch + (e.clientY - drag.y) * k, -1.45, 1.45);
    drag.x = e.clientX; drag.y = e.clientY;
  });
  const endDrag = (e) => { if (drag && e.pointerId === drag.id) { drag = null; syncUrl(); } };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  if (api.mobile) canvas.addEventListener('lostpointercapture', endDrag);
  canvas.addEventListener('wheel', (e) => { if (active && st.mode === 'fly') st.flySpeed = clamp(st.flySpeed * Math.exp(-Math.sign(e.deltaY) * 0.2), 5, 600); }, { passive: true });
  const HOLD = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
  addEventListener('keydown', (e) => {
    if (!active || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (HOLD.includes(e.code)) { keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); return; }
    if (e.code === 'Space') { e.preventDefault(); stop(); return; }
    if (e.repeat) return;
    if (e.code === 'KeyF') toggleMode(); else if (e.code === 'KeyR') reset(); else if (e.code === 'KeyG') safe(); else if (e.code === 'KeyL') land();
    else if (e.code === 'KeyM') setDev(!devOn); else if (e.code === 'KeyT') $('m8-tour-go').click(); else if (e.code === 'KeyV') $('m8-run').click();
    else if (e.code === 'KeyC') $('m8-copy').click(); else if (e.code === 'KeyH') { helpOn = !helpOn; renderHelp(); } else if (e.code === 'Escape') api.exitExplore();
  });
  addEventListener('keyup', (e) => { if (keys.delete(e.code)) syncUrl(); });
  addEventListener('blur', () => keys.clear());
  if (api.mobile) {
    const el = $('m8-stick'), knob = el.firstElementChild;
    el.hidden = false;
    const move = (e) => { const r = el.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), l = Math.max(1, Math.hypot(dx, dy) / 42); stick.x = dx / 42 / l; stick.y = -dy / 42 / l; knob.style.transform = `translate(${stick.x * 32}px, ${-stick.y * 32}px)`; };
    const end = (e) => { if (e.pointerId !== stick.id) return; stick.x = stick.y = 0; stick.id = null; knob.style.transform = ''; syncUrl(); }; // 只用搖桿走也要記下位置
    el.addEventListener('pointerdown', (e) => { if (stick.id !== null) return; stick.id = e.pointerId; el.setPointerCapture(e.pointerId); move(e); });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === stick.id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, end); // 只認按住搖桿的那根手指；失去捕捉也算放開，搖桿才不會卡死
    if (api.phone) api.phone.onTurn(() => end({ pointerId: stick.id })); // 轉手機時搖桿換了位置，先放開
  }
  $('m8-back').onclick = () => api.exitExplore();
  $('m8-mode').onclick = toggleMode;
  $('m8-stop').onclick = stop;
  $('m8-reset').onclick = reset;
  $('m8-safe').onclick = safe;
  $('m8-land').onclick = land;
  $('m8-dev').onclick = () => setDev(!devOn);
  $('m8-run').onclick = () => { alwaysRun = !alwaysRun; $('m8-run').setAttribute('aria-pressed', String(alwaysRun)); if (api.phone) api.phone.setRun(alwaysRun); };
  $('m8-copy').onclick = () => { history.replaceState(null, '', `?${urlParams()}`); navigator.clipboard.writeText(location.href).then(() => toast('已複製可重現的網址'), () => toast(location.href)); };
  { const vs = $('m8-view'), groups = {};
    for (const v of [...M8.VIEWS, ...M8.EXTRA.views]) { const og = (groups[v.grp] ||= vs.appendChild(Object.assign(document.createElement('optgroup'), { label: v.grp }))); og.append(Object.assign(document.createElement('option'), { value: v.id, textContent: `${v.mode === 'fly' ? '✈ ' : '🚶 '}${v.name}` })); }
    vs.onchange = () => { if (vs.value) goView(vs.value); vs.value = ''; vs.blur(); };
    const ts = $('m8-tour');
    for (const t of [...M8.TOURS, ...M8.EXTRA.tours]) { ts.append(Object.assign(document.createElement('option'), { value: t.id, textContent: t.name })); if (!t.id.startsWith('loop')) ts.append(Object.assign(document.createElement('option'), { value: `${t.id}~`, textContent: `↩ ${t.name}（回程）` })); }
    ts.onchange = () => ts.blur();
    $('m8-tour-go').onclick = () => { if (tour) endTour('已停止導覽'); else if (ts.value) startTour(ts.value); else toast('先在「沿路導覽…」選一條路線'); }; }
  function renderHelp() {
    const h = $('m8-help');
    h.hidden = !helpOn;
    if (!helpOn) return;
    if (api.phone) { // 手機沒有鍵盤：只寫觸控操作
      h.innerHTML = st.mode === 'fly'
        ? '<b>飛行（開發檢視）</b><br><b>左下搖桿</b> 平移　<b>拖曳畫面</b> 環視　<b>跑步</b> 加速 ×5<br><b>切回步行</b> 會落回最後安全路面'
        : '<b>步行</b>（眼高 1.62 m、視角 60°）<br><b>左下搖桿</b> 走路　<b>拖曳畫面</b> 轉頭　<b>右下「跑步」</b> 按一下切換<br>平緩野地可離開道路；陡崖、深水、建物、洞壁會擋住';
      return;
    }
    h.innerHTML = st.mode === 'fly'
      ? '<b>飛行（開發檢視）</b><br><b>拖曳</b> 環視　<b>WASD</b> 平移　<b>Q／E</b> 降／升<br><b>Shift</b> 加速 ×5　<b>滾輪</b> 調速<br><b>空白</b> 停止　<b>R</b> 重置　<b>F</b> 切回步行（落回最後安全路面）<br><b>L</b> 鏡頭下方落地　<b>G</b> 最近安全點<br><b>M</b> 開發圖層　<b>C</b> 複製網址　<b>H</b> 收合提示　<b>Esc</b> 返回地形圖'
      : '<b>步行</b>（眼高 1.62 m、視角 60°）<br><b>拖曳／方向鍵</b> 轉頭　<b>WASD</b> 行走　<b>Shift</b> 跑步<br>平緩野地可離開道路；陡崖、深水、建物、洞壁會擋住<br><b>T</b> 沿路導覽　<b>空白</b> 停止　<b>R</b> 重置　<b>G</b> 回最近安全點<br><b>F</b> 切到飛行　<b>V</b> 常跑　<b>M</b> 開發圖層<br><b>C</b> 複製網址　<b>H</b> 收合提示　<b>Esc</b> 返回地形圖';
  }
  function urlParams() {
    const p = new URLSearchParams(), fly = st.mode === 'fly';
    p.set('view', st.mode);
    p.set('pos', fly ? `${st.fx.toFixed(1)},${st.fn.toFixed(1)},${st.fy.toFixed(1)}` : `${st.x.toFixed(1)},${st.n.toFixed(1)},${st.y.toFixed(1)}`);
    p.set('az', bearing().toFixed(1)); p.set('el', (-st.pitch * R2D * -1).toFixed(1));
    if (devOn) p.set('dev', 1);
    if (q.get('sky') === '0') p.set('sky', 0);
    if (q.get('dynres') === '0') p.set('dynres', 0);
    if (q.get('grid')) p.set('grid', q.get('grid'));
    if (M13) p.set('m13', M13.mode);
    if (M13 && M13.city) { p.set('count', M13.city.want); if (q.get('near')) p.set('near', q.get('near')); }
    if (q.get('road') === '21') { p.set('road', '21'); if (q.get('kit') === '0') p.set('kit', 0); if (q.get('grass') === '0') p.set('grass', 0); if (q.get('city') === '0') p.set('city', 0); if (q.get('plan') === '0') p.set('plan', 0); if (q.get('plain') === '0') p.set('plain', 0); if (q.get('out') === '0') p.set('out', 0); if (q.get('lod') === '0') p.set('lod', 0); if (q.get('stone') === '0') p.set('stone', 0); if (q.get('pave')) p.set('pave', q.get('pave')); if (q.has('nband')) p.set('nband', q.get('nband')); if (q.get('lm') === '0') p.set('lm', 0); } // M21 下山道 blockout
    if (M13 && M13.art) { p.set('art', M13.art); for (const k of ['w14', 'n15', 'q17', 'far17', ...(M13.art >= 17 ? ['mouth', 'ridge', 'land'] : [])]) if (q.get(k)) p.set(k, q.get(k)); } // mouth＝M18 林口對照 B（只在 art=17 有意義）
    return p;
  }
  function syncUrl() { if (!active || q.has('qa') || (M13 && q.has('bench'))) return; clearTimeout(urlTimer); urlTimer = setTimeout(() => { if (active) history.replaceState(null, '', `?${urlParams()}`); }, 300); }

  // ---------------------------------------------------------------- 每幀
  const I = renderer.info.render, live = { calls: 0, tris: 0, iv: [] }, peak = { calls: 0, tris: 0 }, shadowFrame = { calls: 0, tris: 0, n: 0 };
  let lastTs = null, uiTs = 0, sampler = null, frames = 0, ext = null; // ext：M13 每幀掛接（pre＝畫之前、post＝畫完；平時為 null）
  const stats = (arr) => { const s = [...arr].sort((a, c) => a - c), k = s.length; return k ? { median: s[k >> 1], p95: s[Math.max(0, Math.ceil(0.95 * k) - 1)], max: s[k - 1], fps: 1000 / (s.reduce((a, c) => a + c, 0) / k) } : null; };
  let skyLastT = null;
  function draw(sync) {
    const fly = st.mode === 'fly', ex = fly ? st.fx : st.x, en = fly ? st.fn : st.n, ey = fly ? st.fy : st.eyeY + EYE;
    const asp = innerWidth / innerHeight;
    if (camera.aspect !== asp || camera.fov !== WALK.fov) { camera.aspect = asp; camera.fov = WALK.fov; camera.updateProjectionMatrix(); }
    camera.position.set(ex, ey, -en);
    camera.rotation.set(st.pitch, st.yaw, 0, 'YXZ');
    camera.updateMatrixWorld();
    updatePatch(ex, en, fly ? ey - (ex * ex + en * en < W1.R * W1.R ? M8.sealedY(ex, en) : 0) : 0, sync);
    const shadowNow = shadowPending;
    if (shadowPending) { api.sun.shadow.needsUpdate = true; shadowPending = false; }
    renderer.info.reset();
    renderer.autoClear = false;
    renderer.clear();
    if (skyOk) {
      try { const k = api.skyRef, skyNow = performance.now(), skyDt = skyLastT === null ? 0 : Math.min(Math.max((skyNow - skyLastT) / 1000, 0), 0.1); skyLastT = skyNow; k.sky.update(k.clock.tick(0), skyDt); renderer.setRenderTarget(null); renderer.render(k.scene, camera); renderer.clearDepth(); } catch (e) { skyOk = false; skyErr = String(e && e.message ? e.message : e); renderer.setRenderTarget(null); console.warn('[M8] 共用天空繪製失敗，改用頁面底色', e); }
    }
    renderer.render(scene, camera);
    renderer.autoClear = true;
    live.calls = I.calls; live.tris = I.triangles;
    peak.calls = Math.max(peak.calls, live.calls); peak.tris = Math.max(peak.tris, live.tris);
    if (shadowNow) { shadowFrame.calls = live.calls; shadowFrame.tris = live.tris; shadowFrame.n++; }
    frames++;
    return { calls: live.calls, tris: live.tris, shadow: shadowNow };
  }
  function frame(ts) {
    const iv = lastTs === null ? null : ts - lastTs, dt = Math.min(iv === null ? 0 : iv / 1000, 0.05), c0 = probe ? performance.now() : 0;
    lastTs = ts;
    const turn = 1.3 * dt, shift = fast();
    if (keys.has('ArrowLeft')) st.yaw += turn;
    if (keys.has('ArrowRight')) st.yaw -= turn;
    if (keys.has('ArrowUp')) st.pitch = Math.min(1.45, st.pitch + turn);
    if (keys.has('ArrowDown')) st.pitch = Math.max(-1.45, st.pitch - turn);
    let mf = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0) + stick.y, mr = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0) + stick.x;
    const bb = -st.yaw, sb = Math.sin(bb), cb = Math.cos(bb);
    if (st.mode === 'fly') {
      const sp = st.flySpeed * (shift ? 5 : 1) * dt, up = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0), y0 = st.fy;
      st.fx += (sb * mf + cb * mr) * sp; st.fn += (cb * mf - sb * mr) * sp; st.fy += up * sp;
      const rr = Math.hypot(st.fx, st.fn);
      if (rr > 9000) { st.fx *= 9000 / rr; st.fn *= 9000 / rr; }
      if (rr < W1.R) st.fy = M8.flyClamp(st.fx, st.fn, st.fy, y0); // 不鑽進山體；在科里基昂洞內時夾在洞底與洞頂之間
      st.fy = clamp(st.fy, -300, 3000);
    } else {
      if (mf || mr) {
        if (tour) endTour('已停止導覽（手動接管）');
        const l = Math.max(1, Math.hypot(mf, mr)), dist = (shift || alwaysRun ? WALK.run : WALK.walk) * dt;
        mf /= l; mr /= l;
        moveWalk((sb * mf + cb * mr) * dist, (cb * mf - sb * mr) * dist);
      } else if (tour) tourStep(dt);
      st.eyeY += (st.y - st.eyeY) * (1 - Math.exp(-14 * dt));
    }
    if (ext) ext.pre();
    const c1 = probe ? performance.now() : 0, drawn = draw(false);
    if (ext && iv !== null) ext.post(iv, drawn);
    if (probe) {
      if (iv !== null) probe.rows.push({ iv, move: c1 - c0, draw: performance.now() - c1, step: probe.step, done: probe.done, wall: probe.done ? pst.lastMs : 0, fin: probe.done ? pst.finalMs : 0, x: st.x, n: st.n, calls: live.calls, tris: live.tris });
      probe.step = 0; probe.done = false;
    }
    if (iv !== null) { live.iv.push(iv); if (live.iv.length > 120) live.iv.shift(); }
    if (sampler && iv !== null) {
      const s = sampler;
      if (s.warm > 0) s.warm--;
      else { s.iv.push(iv); s.calls = Math.max(s.calls, live.calls); s.tris = Math.max(s.tris, live.tris); if (s.iv.length >= s.n) { sampler = null; s.res({ ...stats(s.iv), calls: s.calls, tris: s.tris }); } }
    }
    if (ts - uiTs > 200) { uiTs = ts; hud(); }
  }
  function hud() {
    const fly = st.mode === 'fly', x = fly ? st.fx : st.x, n = fly ? st.fn : st.n, sv = stats(live.iv), over = live.calls >= api.BUDGET.calls || live.tris >= api.BUDGET.tris;
    const inDisc = x * x + n * n < W1.R * W1.R, g = inDisc ? M8.groundY(x, n) : 0, ns = Object.values(M8.NODES).reduce((a, o) => { const d = Math.hypot(o.p[0] - x, o.p[1] - n); return d < a.d ? { d, name: o.name } : a; }, { d: 1e9, name: '' });
    const nr = inDisc ? M8.nearRoute(x, n, 8) : null, blk = performance.now() - st.blockAt < 1500 ? `｜⛔ ${st.block}` : '';
    const l1 = fly
      ? `飛行｜x ${x.toFixed(0)}　n ${n.toFixed(0)}　高 +${st.fy.toFixed(0)} m（離地 ${(st.fy - g).toFixed(0)} m）｜方位 ${bearing().toFixed(0)}° 俯仰 ${(st.pitch * R2D).toFixed(0)}°｜速度 ${st.flySpeed.toFixed(0)} m/s`
      : `步行｜x ${x.toFixed(0)}　n ${n.toFixed(0)}　地面 +${st.y.toFixed(1)} m｜${st.layer === 'ground' ? ((M8.HOOK.where && M8.HOOK.where(x, n)) || (nr && nr.d < nr.r.hw + 2 ? `路面：${nr.r.name}` : '野地')) : `樓板：${st.layer === 'hall' ? '主殿二樓前廊' : st.layer.startsWith('pad') ? '天階平台' : M8.ROUTE[st.layer] ? M8.ROUTE[st.layer].name : st.layer}`}｜方位 ${bearing().toFixed(0)}° 俯仰 ${(st.pitch * R2D).toFixed(0)}°${blk}`;
    const l2 = `${inDisc ? M3.ZONE_NAME[M3.zoneOf(x, n)] : '圓盤外'}｜最近節點 ${ns.name}（${ns.d.toFixed(0)} m）${tour ? `｜導覽 ${(100 * tour.i / tour.pts.length).toFixed(0)}%　已走 ${tour.len.toFixed(0)} m` : ''}`;
    const l3 = `${sv ? sv.fps.toFixed(0) : '—'} FPS　P95 ${sv ? sv.p95.toFixed(1) : '—'} ms｜calls ${live.calls}　${(live.tris / 1e6).toFixed(2)} M 面${over ? ' ⚠超預算' : ''}｜近景地表 ${patch.visible ? '4 m' : pst.job ? '重建中' : '遠景 18 m'}${skyOk ? '' : `｜天空未畫（${skyErr || api.light.note || '共用天空未啟用'}）`}｜白盒・非正式美術`;
    $('m8-status').textContent = `${l1}\n${l2}\n${l3}`;
  }

  // ---------------------------------------------------------------- 進出
  const OVER = ['names', 'zones', 'loop', 'spur', 'river', 'oldroad', 'walked', 'm8'];
  function enter(mode, o = {}) {
    if (!active) {
      active = true;
      document.body.classList.add('m8-on'); $('m8-hud').hidden = false;
      for (const id of OVER) for (const ob of api.layerObjs[id]) ob.visible = false;
      S.atlasOnly.visible = false; if (S.oldCity) S.oldCity.visible = !api.city23on; /* M23：正式岩體與城牆就緒後藏起白盒 */ town.group.visible = true; api.setCaveOpen(true); // 舊街廓與封洞暗面隱藏，改顯示 M10 城鎮並挖開洞腹地表
      camera.clearViewOffset(); camera.fov = WALK.fov; camera.near = 0.4; camera.far = 20000; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
      scene.fog = fog;
      lastTs = null; live.iv.length = 0; shadowPending = true;
    }
    if (!inited) {
      inited = true;
      const v = M8.VIEW.f_bridge || M8.VIEW['f-bridge'];
      st.fx = v.pos[0]; st.fn = v.pos[1]; st.fy = v.pos[2];
      placeWalk(M8.NODES.mouth.p[0], M8.NODES.mouth.p[1], null, true); // 步行預設：已驗證的林口
      setPose(80, 3);
      if (mode === 'fly') setPose(v.az, v.el);
      if (M13) { // 直接開在工坊街街口；全城模式（非 bench）改由城門看主街，沒有該視點時退到初見（網址另帶 pos／vp／az／el 時由下方覆寫）
        const cv = M13.city && !q.has('bench') && [...(M13.art >= 16 ? ['g-stone'] : []), 'c-gate', 'w-city'].find((id) => { const w = M8.viewOf(id); return w && w.mode !== 'fly'; }); // art=16：預設從石門出發，可一路走到主城
        if (cv) goView(cv, true); else m13Start(true);
        if (mode === 'fly') setPose(v.az, v.el);
      }
      if (o.fromUrl) {
        const num = (k) => (q.has(k) && Number.isFinite(parseFloat(q.get(k))) ? parseFloat(q.get(k)) : null), pos = (q.get('pos') || '').split(',').map(parseFloat);
        if (q.get('vp') && M8.viewOf(q.get('vp'))) { goView(q.get('vp'), true); mode = M8.viewOf(q.get('vp')).mode; } else if (pos.length >= 2 && pos.slice(0, 2).every(Number.isFinite)) {
          if (mode === 'fly') { st.fx = pos[0]; st.fn = pos[1]; if (Number.isFinite(pos[2])) st.fy = pos[2]; } else placeWalk(pos[0], pos[1], Number.isFinite(pos[2]) ? pos[2] : null);
        }
        if (num('az') !== null) st.yaw = -num('az') * D2R;
        if (num('el') !== null) st.pitch = clamp(num('el') * D2R, -1.45, 1.45);
        if (q.get('dev') === '1') devOn = true;
      }
    } else if (mode === 'walk' && st.mode === 'fly' && lastSafe) { applyState(lastSafe); st.eyeY = st.y; }
    setMode(mode);
    setDev(devOn);
    if (ext && M13 && M13.city) ext.pre(); // 全城：同步首幀前先以當下位置更新可見量體
    draw(true); // 第一幀同步建好近景地表片
    if (o.fromUrl && q.get('tour') && !(M13 && M13.city)) startTour(q.get('tour')); // 全城模式的網址導覽改由 m135-walk 在美術就緒後消費一次
    return ex;
  }
  function exit() {
    if (!active) return;
    endTour(''); keys.clear(); drag = null;
    active = false;
    document.body.classList.remove('m8-on'); $('m8-hud').hidden = true;
    for (const id of OVER) for (const ob of api.layerObjs[id]) ob.visible = api.layers[id];
    dev.visible = false; S.atlasOnly.visible = true; if (S.oldCity) S.oldCity.visible = true; town.group.visible = false; api.setCaveOpen(false); api.redrawShadow(); // 還原鳥瞰：封頂地表、舊街廓縮略、陰影圖重畫
    patch.visible = false; T.hole.value.z = 0;
    scene.fog = null;
    camera.fov = api.VFOV; camera.updateProjectionMatrix();
    renderer.setRenderTarget(null);
  }
  const ex = {
    get active() { return active; },
    enter, exit, frame, draw, st, stat, peak, shadowFrame, patch: pst, group, town, devGroup: dev, buildMs: performance.now() - tBuild,
    goView, viewOf, setMode, toggleMode, land, safe, reset, stop, setDev, startTour, endTour, placeWalk, moveWalk, setPose, bearing, urlParams,
    tour: () => tour, lastSafe: () => lastSafe, skyOk: () => skyOk, skyErr: () => skyErr, frames: () => frames,
    forceShadow: () => { shadowPending = true; },
    setProbe: (p) => { probe = p || null; },
    sample: (n, warm = 8) => new Promise((res) => { sampler = { n, warm, iv: [], calls: 0, tris: 0, res }; }),
    toast, setExt: (o) => { ext = o || null; }, m13: M13 && { ...M13, swap: town.swap, home: m13Start },
  };
  // M13：選用時才載入整合層（面板、街景美術、追加碰撞、效能量測）；失敗時維持白盒與一般操作
  if (M13) import('./m13-walk.js').then((m) => m.initStreet(api, ex)).catch((e) => { ext = null; console.warn('[M13] 工坊街模組失敗', e); toast(`工坊街模組載入失敗（保留白盒與一般操作）：${e && e.message ? e.message : e}`, true); });
  return ex;
}
