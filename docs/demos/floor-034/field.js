// 第 34 層 3D — 第二期獵區與生態可視化（五獵區場景/魔物巡邏 AI/遷徙粒子/崩落衝牆/支線《幼獸》）
// ai_assisted: true | ai_role: 人類層主定生態狀態機與獵區拓撲，AI 協助實作，待層主逐字審校 | human_curator: @jacky013579
// 零自有二進位：地貌全程序 instanced；共用魔物 GLB 以 ../../shared/models/monsters/ 相對路徑
// 延遲載入（manifest 2026-12-19：boar 218,016 tris/1.35m、dire wolf 159,432/1.45m、
// maneater flytrap 131,812/2.4m）。LOD 以「物種」為單位切換（2026-12-25 層主回報
// B 區 3 隻追逐中 2 隻寫實 GLB＋1 隻程序卡通並排）：同種在跟隨半徑內全員同外觀，
// 追逐中絕不混排；三角形預算不足時整種退程序版（仍一致）；失敗/流暢全程序版並明示。
// 2026-12-26 維護者回報均衡畫質魔物群追逐約 200 萬 tris/幀：追逐物種原
// 不受預算截斷，改為優先配額但仍受預算上限（均衡 75 萬/精細 130 萬），
// 超過整種退程序版。同日再回報均衡五豬打到剩三隻時成本落入預算、
// 外觀戰鬥中突然變寫實：升級（程序→GLB）改延遲到該種脫戰滿 2 秒，
// 戰鬥中擊殺減員不觸發跳變；降級仍即時守預算硬上限。
import { ZONE_DEFS, bandOf } from "./ecology.js";
import { groundHeightAt, enhanceGroundMaterial, STREAM_PTS } from "./ground.js";
import { makePineGeo, makeBroadleafGeo, treeMaterial } from "./trees.js";
import { clone as skeletonClone } from "three/addons/utils/SkeletonUtils.js";

const norm = (x, z) => { const l = Math.hypot(x, z); return [x / l, z / l]; };
export const FIELD_ZONES = {};
for (const [id, dx, dz, species, base, tint] of [
  ["A", -0.72, -0.69, ["wolf", "boar", "flytrap"], 6, 0x46684a],
  ["B", 0, -1, ["boar", "reedwolf", "boar"], 8, 0x7a9450],
  ["C", 0.72, -0.69, ["flytrap", "boar", "wolf"], 7, 0x4a7a72],
  ["D", -0.72, 0.72, ["wolf", "boar"], 6, 0x8a6a52],
  ["E", 0.28, 0.96, ["flytrap", "wolf"], 5, 0x2e5a3e]
]) {
  const [ux, uz] = norm(dx, dz);
  const def = ZONE_DEFS.find(z => z.id === id);
  FIELD_ZONES[id] = {
    id, def, dir: [ux, uz], ang: Math.atan2(uz, ux),
    center: { x: ux * 268, z: uz * 268 },
    landing: { x: ux * 228, z: uz * 228, yaw: Math.atan2(ux, uz) },
    species, base, tint, noHunting: def.noHunting
  };
}
export const SPECIES = {
  boar: { name: "狂暴野豬", file: "monsters/monster_frenzied_boar.glb", height: 1.35,
    hp: 2600, dmg: 220, speed: 2.3, chase: 4.6, aggro: 14, range: 2.3, weight: 3, scale: 1 },
  wolf: { name: "荒原巨狼", file: "monsters/monster_wasteland_dire_wolf.glb", height: 1.45,
    hp: 3400, dmg: 340, speed: 3.0, chase: 5.8, aggro: 18, range: 2.5, weight: 5, scale: 1 },
  flytrap: { name: "食人捕蠅花", file: "monsters/monster_maneater_flytrap.glb", height: 2.4,
    hp: 4200, dmg: 430, speed: 0, chase: 0, aggro: 10, range: 3.4, weight: 4, scale: 1 },
  // 蘆影狼（共用 GLB 有骨骼 8 clips，B 獸道草原）：ACL registry L2 未正式核定
  // （floor/cross-floor/rights 三驗證皆 false、作者未明示），標註見 CREDITS.md。
  // 20,327 tris/隻遠低於荒原巨狼 159k，均衡預算可常駐；程序 fallback 共用狼身。
  reedwolf: { name: "蘆影狼", file: "monsters/monster_reedshade_wolf.glb", height: 1.4,
    hp: 3200, dmg: 320, speed: 1.7, chase: 4.6, aggro: 18, range: 2.5, weight: 5, scale: 1, animated: true }
};
// C 區溪流折線（r 226–340，東北溪谷內；定義於 ground.js 供高度函式避水面）
export { STREAM_PTS };
export const CUB_POS = { x: 222, z: -186 }; // 溪谷東岸蘆葦下

export function buildField(THREE, scene, opts) {
  const { ecology, player, flags, colliders, gates, fenceR } = opts;
  const group = new THREE.Group(); scene.add(group);           // 獵區場景＋魔物（鎮內深處隱藏省 draw）
  const fxGroup = new THREE.Group(); scene.add(fxGroup);       // 粒子/衝牆獸群（鎮內也要看得見）
  const fieldColliders = [];
  let seed = 34034035;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const rr = (a, b) => a + rnd() * (b - a);
  const dummy = new THREE.Object3D();
  const mat = (color, rough = 0.95, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
  const vcMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });

  /* 合併幾何（vertex color）：parts {geo,p,r,s,c} → 單 mesh */
  function mergeGeo(parts) {
    const pos = [], nor = [], col = [];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const c = new THREE.Color();
    for (const p of parts) {
      const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
      e.set(...(p.r || [0, 0, 0])); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(...(p.p || [0, 0, 0])), q,
        new THREE.Vector3(...(p.s || [1, 1, 1])));
      g.applyMatrix4(m4);
      for (const v of g.attributes.position.array) pos.push(v);
      for (const v of g.attributes.normal.array) nor.push(v);
      c.set(p.c !== undefined ? p.c : 0xffffff);
      const n = g.attributes.position.count;
      for (let i = 0; i < n; i++) col.push(c.r, c.g, c.b);
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    out.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    return out;
  }
  function instanced(geo, material, list, cast = false) {
    if (!list.length) return null;
    const im = new THREE.InstancedMesh(geo, material, list.length);
    list.forEach((t, i) => {
      // 微地形：所有 instanced 散佈件皆貼地錨定，統一加 groundHeightAt（h≥0 只微埋不浮空）
      dummy.position.set(t.p[0], t.p[1] + groundHeightAt(t.p[0], t.p[2]), t.p[2]);
      dummy.rotation.order = t.order || "XYZ";
      dummy.rotation.set(...(t.r || [0, 0, 0]));
      dummy.scale.set(...(t.s || [1, 1, 1]));
      dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
      if (t.c !== undefined) im.setColorAt(i, new THREE.Color(t.c));
    });
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = cast; im.receiveShadow = true;
    im.computeBoundingSphere();
    group.add(im);
    return im;
  }
  // 城門走廊淨空（與 town.gateCorridorAudit 同定義：along r141–201、半寬 4.75＋物件半徑；
  // 場景物件再加寬到 9m 淨空，避免視覺擋門）
  const corridorHit = (x, z, halfW = 9, rad = 0) => gates.some(g => {
    const dx = Math.cos(g.ang), dz = Math.sin(g.ang);
    const along = x * dx + z * dz, lateral = Math.abs(-x * dz + z * dx);
    return along > fenceR - 30 && along < fenceR + 30 && lateral < halfW + rad;
  });
  const segDist = (x, z, a, b) => {
    const vx = b[0] - a[0], vz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz)));
    return Math.hypot(x - (a[0] + vx * t), z - (a[1] + vz * t));
  };
  const streamDist = (x, z) => Math.min(...STREAM_PTS.slice(0, -1)
    .map((p, i) => segDist(x, z, p, STREAM_PTS[i + 1])));
  const nearLanding = (x, z, pad = 7) => Object.values(FIELD_ZONES)
    .some(zn => Math.hypot(x - zn.landing.x, z - zn.landing.z) < pad);
  function sectorPoint(zoneId, rMin = 192, rMax = 334, spread = 0.42) {
    const zn = FIELD_ZONES[zoneId];
    for (let tries = 0; tries < 24; tries++) {
      const a = zn.ang + (rnd() * 2 - 1) * spread;
      const r = rMin + Math.pow(rnd(), 0.8) * (rMax - rMin);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (corridorHit(x, z) || nearLanding(x, z)) continue;
      if (zoneId === "C" && streamDist(x, z) < 6.5) continue;
      if (Math.hypot(x - CUB_POS.x, z - CUB_POS.z) < 6) continue;
      return { x, z };
    }
    return { x: zn.center.x + rr(-20, 20), z: zn.center.z + rr(-20, 20) };
  }
  function addCollider(x, z, r) {
    if (corridorHit(x, z, 4.75, r) || nearLanding(x, z, 5)) return false;
    const c = { x, z, r };
    colliders.push(c); fieldColliders.push(c);
    return true;
  }

  /* ---------- 五獵區地貌（instanced，鎮內深處整組隱藏） ---------- */
  const densityMeshes = []; // {im, full} 畫質分級減量
  { // 區色調貼地盤（生態 band 變色由 syncEcology 更新 instanceColor）
    const list = Object.values(FIELD_ZONES).map(zn => ({
      p: [zn.center.x, 0.03, zn.center.z], r: [-Math.PI / 2, 0, 0], s: [82, 82, 1], c: zn.tint
    }));
    var zoneTintMesh = instanced(new THREE.CircleGeometry(1, 36),
      new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.11, roughness: 1, // 第四輪：生態色盤降淡，不再是平坦色島
        depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), list);
    zoneTintMesh.renderOrder = 1; zoneTintMesh.receiveShadow = false;
  }
  const scatter = (zoneIds, n, rMin, rMax, spread) => {
    const out = [];
    for (let i = 0; i < n; i++) out.push(sectorPoint(zoneIds[i % zoneIds.length], rMin, rMax, spread));
    return out;
  };
  /* 群聚散佈（cluster noise）：先撒群心、再以高斯偏移生成子點，密度成團成片、
     群間留白，取代均勻撒點的紙屑感；每點帶 clusterId 供同群同色/同高。 */
  const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5; // 近似常態 [-1,1]
  function clusterScatter(zoneIds, n, rMin = 190, rMax = 338, spread = 0.44, sigma = 3.2, accept = null) {
    const out = []; let guard = 0, cid = 0;
    while (out.length < n && guard++ < n * 40) {
      const zoneId = zoneIds[cid % zoneIds.length];
      const c = sectorPoint(zoneId, rMin, rMax, spread);
      const k = 2 + Math.floor(Math.pow(rnd(), 1.6) * 9); // 每群 2–10 件，大小群混雜
      for (let i = 0; i < k && out.length < n; i++) {
        const p = i === 0 ? { ...c } : {
          x: c.x + gauss() * sigma, z: c.z + gauss() * sigma };
        if (corridorHit(p.x, p.z) || nearLanding(p.x, p.z)) continue;
        if (zoneId === "C" && streamDist(p.x, p.z) < 6.5) continue;
        if (Math.hypot(p.x - CUB_POS.x, p.z - CUB_POS.z) < 6) continue;
        if (accept && !accept(p)) continue;
        out.push({ ...p, zone: zoneId, cluster: cid });
      }
      cid++;
    }
    return out;
  }
  { // B 草原＋A/C 草叢（金綠草穗錐）與乾草丘、泥沼盤
    const tufts = clusterScatter(["B", "B", "A", "C"], 720, 188, 338, 0.44, 4.2).map(p => ({
      p: [p.x, 0.14, p.z], r: [rr(-0.3, 0.3), rnd() * 6.28, rr(-0.3, 0.3)],
      s: [rr(0.5, 1.3), rr(0.24, 0.58), rr(0.5, 1.3)], // 壓扁草丘（原尖錐如綠刺）
      c: [0x7d8f5c, 0x8a9c5e, 0xa89a62, 0x71855a, 0x98925f][Math.floor(rnd() * 5)] }));
    const im = instanced(new THREE.ConeGeometry(0.68, 0.82, 7), mat(0xffffff, 1), tufts);
    densityMeshes.push({ im, full: tufts.length });
    const mounds = clusterScatter(["B"], 38, 205, 330, 0.4, 5).map(p => ({
      p: [p.x, 0.0, p.z], s: [rr(0.9, 1.9), rr(0.12, 0.26), rr(0.9, 1.9)],
      c: [0x7d8f56, 0x72854f, 0x8a8f5a, 0x6c7f4e][Math.floor(rnd() * 4)] })); // 草丘縮小壓暗（原淺色扁多邊形）
    instanced(new THREE.SphereGeometry(1, 10, 7), mat(0xffffff, 1), mounds);
    const mud = scatter(["B", "C"], 42, 200, 325, 0.4).map(p => ({
      p: [p.x, 0.045, p.z], r: [-Math.PI / 2, 0, rnd() * 6.28],
      s: [rr(1.1, 2.8), rr(0.9, 2.1), 1], c: [0x5a4a36, 0x4a4038, 0x6b5b47][Math.floor(rnd() * 3)] }));
    const mudAlpha = (() => { // 徑向羽化 alphaMap：濕泥盤無硬圓邊
      const c = document.createElement("canvas"); c.width = c.height = 128;
      const g = c.getContext("2d");
      const grad = g.createRadialGradient(64, 64, 8, 64, 64, 64);
      grad.addColorStop(0, "#ffffff"); grad.addColorStop(0.55, "#b8b8b8");
      grad.addColorStop(0.85, "#383838"); grad.addColorStop(1, "#000000");
      g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
      return new THREE.CanvasTexture(c);
    })();
    const mudIm = instanced(new THREE.CircleGeometry(1, 18),
      new THREE.MeshStandardMaterial({ roughness: 0.36, alphaMap: mudAlpha, transparent: true,
        depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), mud);
    mudIm.renderOrder = 1;
  }
  { // A 疏林松林（針葉型合併幾何 instanced）＋B/C/E 闊葉樹＋倒木；
    // E 古森巨木（粗幹＋簇狀冠＋垂苔＋琥珀樹脂）。樹型見 trees.js（2026-12-26 精細化）
    const treeMat = treeMaterial(THREE);
    const pines = scatter(["A", "A", "C"], 175, 196, 336, 0.43);
    const pineList = pines.map(p => {
      const s = rr(1.05, 1.95);
      addCollider(p.x, p.z, 0.55 * s);
      return { p: [p.x, groundHeightAt(p.x, p.z), p.z], r: [0, rnd() * 6.28, 0],
        s: [s * rr(0.9, 1.15), s, s * rr(0.9, 1.15)],
        c: [0xffffff, 0xe4eed8, 0xd2e2c2][Math.floor(rnd() * 3)] };
    });
    const pineIm = instanced(makePineGeo(THREE), treeMat, pineList);
    pineIm.castShadow = true;
    densityMeshes.push({ im: pineIm, full: pineList.length });
    const broads = scatter(["B", "C", "E", "C"], 96, 196, 336, 0.43)
      .filter(p => Math.hypot(p.x - 75, p.z - 332) > 14); // 獸王巢穴岩門前淨空（第三期）
    const broadList = broads.map(p => {
      const s = rr(0.95, 1.7);
      addCollider(p.x, p.z, 0.6 * s);
      return { p: [p.x, groundHeightAt(p.x, p.z), p.z], r: [0, rnd() * 6.28, 0],
        s: [s * rr(0.9, 1.2), s, s * rr(0.9, 1.2)],
        c: [0xffffff, 0xeef2da, 0xdcebc4][Math.floor(rnd() * 3)] };
    });
    const broadIm = instanced(makeBroadleafGeo(THREE), treeMat, broadList);
    broadIm.castShadow = true;
    densityMeshes.push({ im: broadIm, full: broadList.length });
    const logs = scatter(["A", "E"], 42, 200, 330, 0.42)
      .filter(p => Math.hypot(p.x - 75, p.z - 332) > 12).map(p => ({
      p: [p.x, 0.34, p.z], r: [0, rnd() * 6.28, Math.PI / 2], s: [1, rr(3.4, 6.4), 1] }));
    instanced(new THREE.CylinderGeometry(0.34, 0.4, 1, 8), mat(0x6b5138, 1), logs);
    const giants = scatter(["E"], 36, 205, 336, 0.4)
      .filter(p => Math.hypot(p.x - 75, p.z - 332) > 15); // 岩門前不擋巨木
    const gTrunks = [], gCrowns = [], moss = [], amber = [];
    for (const p of giants) {
      const s = rr(0.85, 1.5);
      gTrunks.push({ p: [p.x, 7.5 * s, p.z], r: [rr(-0.04, 0.04), rnd() * 6.28, rr(-0.04, 0.04)],
        s: [s, s, s], c: [0x4a3a2c, 0x55422f][Math.floor(rnd() * 2)] });
      // 簇狀冠：主冠＋三側簇（取代單一扁球，冠幅不規則）
      gCrowns.push({ p: [p.x, 16.5 * s, p.z], s: [rr(6.5, 9.5) * s, rr(2.6, 3.8) * s, rr(6.5, 9.5) * s],
        c: [0x24402c, 0x2e5238, 0x1f3826][Math.floor(rnd() * 3)] });
      for (let i = 0; i < 3; i++) {
        const a = rnd() * 6.28, d = rr(3.5, 5.5) * s;
        gCrowns.push({ p: [p.x + Math.cos(a) * d, rr(14.2, 15.8) * s, p.z + Math.sin(a) * d],
          s: [rr(3.2, 4.6) * s, rr(1.8, 2.6) * s, rr(3.2, 4.6) * s],
          c: [0x2e5238, 0x38603e, 0x24402c][Math.floor(rnd() * 3)] });
      }
      for (let i = 0; i < 3; i++) {
        const a = rnd() * 6.28;
        moss.push({ p: [p.x + Math.cos(a) * 4.6 * s, 12.6 * s, p.z + Math.sin(a) * 4.6 * s],
          r: [Math.PI, 0, 0], s: [rr(0.7, 1.3), rr(2.2, 4.2), rr(0.7, 1.3)] });
      }
      for (let i = 0; i < 2; i++) {
        const a = rnd() * 6.28;
        amber.push({ p: [p.x + Math.cos(a) * 1.35 * s, rr(2, 6) * s, p.z + Math.sin(a) * 1.35 * s],
          s: [rr(0.22, 0.42), rr(0.3, 0.55), rr(0.22, 0.42)] });
      }
      addCollider(p.x, p.z, 1.55 * s);
    }
    instanced(new THREE.CylinderGeometry(0.95, 1.7, 15, 9), mat(0xffffff, 1), gTrunks);
    instanced(new THREE.SphereGeometry(1, 12, 9), mat(0xffffff, 1), gCrowns);
    instanced(new THREE.ConeGeometry(0.5, 1, 6), mat(0x4a6e4a, 1), moss);
    instanced(new THREE.SphereGeometry(1, 9, 7),
      mat(0xd98a2e, 0.35, { emissive: 0xa85a10, emissiveIntensity: 0.85 }), amber);
    const ferns = clusterScatter(["E", "A", "C"], 280, 192, 336, 0.43, 3.6).map(p => ({
      p: [p.x, 0.16, p.z], r: [rr(-0.22, 0.22), rnd() * 6.28, rr(-0.22, 0.22)],
      s: [rr(0.55, 1.4), rr(0.28, 0.58), rr(0.55, 1.4)],
      c: [0x426e46, 0x38623f, 0x4e784a, 0x3e6042][Math.floor(rnd() * 4)] })); // 蕨叢縮小壓暗（原扁綠多邊形）
    const fernIm = instanced(new THREE.ConeGeometry(0.85, 0.85, 7), mat(0xffffff, 1), ferns);
    densityMeshes.push({ im: fernIm, full: ferns.length });
  }
  { // D 岩脊：岩塊＋層理岩板＋秘銀礦脈晶體；B/C 散岩
    const rocks = scatter(["D", "D", "B"], 155, 196, 338, 0.43);
    const rockList = [];
    for (const p of rocks) {
      const s = rr(0.5, 1.7);
      rockList.push({ p: [p.x, s * 0.2, p.z], // 下沉埋入（原巨岩浮空感） r: [rnd() * 3, rnd() * 3, rnd() * 3],
        s: [s * rr(0.9, 1.6), s * rr(0.6, 1.15), s],
        c: [0x7d7f7c, 0x8a7a6a, 0x6e6258, 0x94826c][Math.floor(rnd() * 4)] });
      if (s > 1.35) addCollider(p.x, p.z, s * 0.95);
    }
    instanced(new THREE.DodecahedronGeometry(1, 0), mat(0xffffff, 1), rockList);
    const strata = scatter(["D"], 72, 205, 336, 0.42).map(p => ({
      p: [p.x, rr(0.02, 0.22), p.z], r: [rr(-0.16, 0.16), rnd() * 6.28, rr(-0.1, 0.1)],
      s: [rr(2.4, 5), rr(0.35, 0.7), rr(1.6, 3)],
      c: [0x7d604a, 0x6e513e, 0x8a6e52][Math.floor(rnd() * 3)] })); // 岩板下沉（原浮空方板）
    instanced(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff, 1), strata);
    const crystals = scatter(["D"], 85, 205, 332, 0.42).map(p => ({
      p: [p.x, rr(0.35, 0.9), p.z], r: [rr(-0.5, 0.5), rnd() * 6.28, rr(-0.5, 0.5)],
      s: [rr(0.16, 0.34), rr(0.55, 1.35), rr(0.16, 0.34)] }));
    instanced(new THREE.OctahedronGeometry(1, 0),
      mat(0xc9d4e2, 0.25, { emissive: 0x5a7a9a, emissiveIntensity: 0.7, metalness: 0.55 }), crystals);
  }
  /* C 溪谷：溪流水面帶（程序條紋貼圖流動）＋兩岸礁石/蘆葦＋小瀑布＋銀背水鹿意象 */
  let waterTex = null;
  {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d");
    const wgrad = g.createLinearGradient(0, 0, 128, 128);
    wgrad.addColorStop(0, "#2f617c"); wgrad.addColorStop(0.5, "#376e8a"); wgrad.addColorStop(1, "#2a576f");
    g.fillStyle = wgrad; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 22; i++) { // 深淺水團（破條紋規律）
      const x = rnd() * 128, y = rnd() * 128, r = 14 + rnd() * 34;
      const grad = g.createRadialGradient(x, y, 2, x, y, r);
      grad.addColorStop(0, rnd() < 0.5 ? "rgba(28,66,88,.34)" : "rgba(120,178,198,.26)");
      grad.addColorStop(1, "rgba(28,66,88,0)");
      g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    for (let i = 0; i < 34; i++) { // 斷續泡沫流線（短段、深淺不一）
      g.strokeStyle = `rgba(214,238,246,${0.05 + rnd() * 0.15})`;
      g.lineWidth = 1 + rnd() * 1.8;
      const y = rnd() * 128, x0 = rnd() * 90, len = 22 + rnd() * 58;
      g.beginPath(); g.moveTo(x0, y);
      g.bezierCurveTo(x0 + len * 0.35, y + rr(-5, 5), x0 + len * 0.7, y + rr(-5, 5), x0 + len, y + rr(-4, 4));
      g.stroke();
    }
    for (let i = 0; i < 90; i++) { // 水面碎光點
      g.fillStyle = `rgba(232,246,250,${0.1 + rnd() * 0.3})`;
      g.fillRect(rnd() * 128, rnd() * 128, 2.4, 1.4);
    }
    waterTex = new THREE.CanvasTexture(c);
    waterTex.colorSpace = THREE.SRGBColorSpace;
    waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping;
    /* 溪流帶（第二輪）：Catmull-Rom 平滑中心線＋寬度沿程波動＋橫向 7 頂點
       頂點 alpha 羽化（水面邊緣淡入濕泥岸、濕泥岸淡入草地，無直帶硬邊）。
       濕泥岸帶較水面寬、低粗糙度濕反光，顏色沿程深淺變化。 */
    const streamCurve = new THREE.CatmullRomCurve3(
      STREAM_PTS.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "catmullrom", 0.35);
    const streamRibbon = (halfBase, y, alphaProfile, colorAt) => {
      const pos = [], uv = [], col = [], idx = [], N = 96, M = alphaProfile.length;
      let dist = 0, prev = null;
      for (let i = 0; i <= N; i++) {
        const t = i / N, c = streamCurve.getPoint(t), tan = streamCurve.getTangent(t);
        if (prev) dist += c.distanceTo(prev); prev = c.clone();
        const wob = 1 + 0.17 * Math.sin(dist * 0.16 + 1.2) + 0.1 * Math.sin(dist * 0.043);
        const half = halfBase * wob;
        for (let j = 0; j < M; j++) {
          const u = j / (M - 1) * 2 - 1;
          const x = c.x - tan.z * u * half, z = c.z + tan.x * u * half;
          pos.push(x, y + groundHeightAt(x, z), z);
          uv.push(j / (M - 1), dist / 11);
          const cc = colorAt(dist, u);
          col.push(cc[0], cc[1], cc[2], alphaProfile[j]);
        }
        if (i > 0) for (let j = 0; j < M - 1; j++) {
          const a = (i - 1) * M + j;
          idx.push(a, a + 1, a + M, a + 1, a + M + 1, a + M);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
      geo.setIndex(idx); geo.computeVertexNormals();
      return geo;
    };
    const bank = new THREE.Mesh(
      streamRibbon(6.4, 0.028, [0, 0.16, 0.48, 0.84, 0.84, 0.48, 0.16, 0],
        (d, u) => { const v = 0.82 + 0.3 * Math.sin(d * 0.21 + u * 2.4);
          return [0.36 * v, 0.31 * v, 0.24 * v]; }),
      new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true,
        roughness: 0.46, depthWrite: false, polygonOffset: true,
        polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    bank.renderOrder = 2; bank.receiveShadow = true;
    group.add(bank);
    const water = new THREE.Mesh(
      streamRibbon(3.55, 0.07, [0, 0.45, 0.92, 1, 1, 0.92, 0.45, 0], () => [1, 1, 1]),
      new THREE.MeshStandardMaterial({
        map: waterTex, vertexColors: true, transparent: true, opacity: 0.8,
        roughness: 0.18, metalness: 0.06, emissive: 0x14303e, emissiveIntensity: 0.17,
        depthWrite: false, side: THREE.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: -3 }));
    water.renderOrder = 3; water.receiveShadow = true;
    group.add(water);
    // 兩岸礁石＋蘆葦
    const bankRocks = [], reeds = [], foam = [];
    for (let i = 0; i < STREAM_PTS.length - 1; i++) {
      const [ax, az] = STREAM_PTS[i], [bx, bz] = STREAM_PTS[i + 1];
      for (let t = 0; t < 1; t += 0.055) {
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        let vx = bx - ax, vz = bz - az; const l = Math.hypot(vx, vz); vx /= l; vz /= l;
        for (const side of [-1, 1]) {
          if (rnd() < 0.2 + 0.5 * Math.max(0, Math.sin(i * 2.7 + t * 9 + side))) { // 礁石成群、群間留白
            const off = rr(4.1, 7.4) * side, s = 0.18 + Math.pow(rnd(), 1.8) * 0.85;
            bankRocks.push({ p: [x - vz * off, s * 0.2, z + vx * off], // 縮小下沉（原巨型灰岩浮在水邊）
              r: [rnd() * 3, rnd() * 3, rnd() * 3], s: [s, s * 0.75, s],
              c: [0x6e767a, 0x626e6c, 0x7a8286][Math.floor(rnd() * 3)] });
            if (s > 1.15) addCollider(x - vz * off, z + vx * off, s * 0.9);
          }
          if (rnd() < 0.35 + 0.6 * Math.max(0, Math.sin(i * 1.9 + t * 7 - side * 2))) { // 蘆葦叢生
            const off = rr(3.7, 5.8) * side;
            reeds.push({ p: [x - vz * off + rr(-0.7, 0.7), -0.04, z + vx * off + rr(-0.7, 0.7)],
              r: [rr(-0.13, 0.13), 0, rr(-0.13, 0.13)], s: [1, rr(0.62, 1.08), 1],
              c: [0x5a8a52, 0x6e9a5a, 0x8aa85e][Math.floor(rnd() * 3)] });
          }
        }
        if (rnd() < 0.4) foam.push({ p: [x + rr(-2.2, 2.2), 0.1, z + rr(-2.2, 2.2)],
          r: [-Math.PI / 2, 0, rnd() * 6.28], s: [rr(0.35, 0.85), rr(0.2, 0.45), 1] });
      }
    }
    instanced(new THREE.DodecahedronGeometry(1, 0), mat(0xffffff, 1), bankRocks);
    // 蘆葦叢：三莖＋香蒲頭合併幾何（取代單根尖錐），vertex color 近白供 instanceColor 染色
    const reedGeo = mergeGeo([
      { geo: new THREE.CylinderGeometry(0.016, 0.03, 1.25, 5), p: [0, 0.62, 0], c: 0xe8f0e0 },
      { geo: new THREE.CylinderGeometry(0.014, 0.026, 1.05, 5), p: [0.14, 0.52, 0.06], r: [0.08, 0, -0.14], c: 0xd8e4cc },
      { geo: new THREE.CylinderGeometry(0.014, 0.026, 1.12, 5), p: [-0.13, 0.56, -0.05], r: [-0.06, 0, 0.16], c: 0xf0f4e4 },
      { geo: new THREE.CylinderGeometry(0.045, 0.05, 0.3, 6), p: [0, 1.32, 0], c: 0x9a7a58 },
      { geo: new THREE.ConeGeometry(0.07, 0.62, 5), p: [0.2, 0.3, -0.08], r: [0, 0, -0.5], c: 0xc8d8b4 },
      { geo: new THREE.ConeGeometry(0.07, 0.58, 5), p: [-0.2, 0.28, 0.08], r: [0, 0, 0.52], c: 0xb8cc9e }
    ]);
    const reedIm = instanced(reedGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), reeds);
    densityMeshes.push({ im: reedIm, full: reeds.length });
    const foamIm = instanced(new THREE.CircleGeometry(1, 10),
      new THREE.MeshBasicMaterial({ color: 0xeaf6fa, transparent: true, opacity: 0.24, depthWrite: false }), foam);
    foamIm.renderOrder = 3; foamIm.receiveShadow = false;
    // 上游小瀑布（岩壁＋半透明水簾，誠實意象非流體模擬）
    const fall = new THREE.Group(); fall.position.set(238, 0, -256); fall.rotation.y = 0.72;
    const cliff = new THREE.Mesh(mergeGeo([
      { geo: new THREE.DodecahedronGeometry(4.6, 0), p: [-3.4, 2.2, 0], s: [1, 1.25, 0.8], c: 0x6e7a7c },
      { geo: new THREE.DodecahedronGeometry(4.2, 0), p: [3.6, 1.9, 0], s: [1, 1.15, 0.8], c: 0x7d8488 },
      { geo: new THREE.BoxGeometry(11, 1.6, 3.4), p: [0, 5.6, -0.6], c: 0x64706e }
    ]), vcMat);
    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 5.6),
      new THREE.MeshBasicMaterial({ map: waterTex, transparent: true, opacity: 0.62,
        side: THREE.DoubleSide, depthWrite: false }));
    curtain.position.set(0, 2.9, 1.15); curtain.renderOrder = 3;
    fall.add(cliff, curtain); group.add(fall);
    addCollider(234.6, -253.4, 3.6); addCollider(241.4, -258.6, 3.4);
  }
  /* 銀背水鹿（C 區意象獸：非敵對，飲水/警戒，靠近會沿溪退開） */
  const deer = [];
  function makeDeer(x, z, yaw) {
    const bodyC = 0x8a97a3, silver = 0xdfe8ee, dark = 0x4a4238;
    const body = new THREE.Mesh(mergeGeo([
      { geo: new THREE.SphereGeometry(0.62, 14, 11), p: [0, 1.18, 0], s: [0.72, 0.78, 1.45], c: bodyC },
      { geo: new THREE.SphereGeometry(0.5, 12, 9), p: [0, 1.52, -0.08], s: [0.62, 0.42, 1.5], c: silver }, // 銀背
      { geo: new THREE.CylinderGeometry(0.13, 0.2, 0.85, 8), p: [0, 1.62, 0.78], r: [0.72, 0, 0], c: bodyC },
      { geo: new THREE.ConeGeometry(0.14, 0.42, 7), p: [0, 1.32, -0.95], r: [-0.7, 0, 0], c: silver },
      ...[[-0.24, 0.55], [0.24, 0.55], [-0.24, -0.58], [0.24, -0.58]].map(([lx, lz]) => ({
        geo: new THREE.CylinderGeometry(0.055, 0.04, 1.15, 7), p: [lx, 0.58, lz], c: dark }))
    ]), vcMat);
    const head = new THREE.Group(); head.position.set(0, 1.98, 1.05);
    const headMesh = new THREE.Mesh(mergeGeo([
      { geo: new THREE.SphereGeometry(0.24, 12, 10), p: [0, 0, 0.05], s: [0.78, 0.9, 1.25], c: bodyC },
      { geo: new THREE.ConeGeometry(0.11, 0.42, 8), p: [0, -0.06, 0.42], r: [Math.PI / 2.3, 0, 0], c: 0x6e7a84 },
      { geo: new THREE.ConeGeometry(0.07, 0.34, 6), p: [-0.24, 0.16, -0.02], r: [0, 0, 0.85], c: bodyC },
      { geo: new THREE.ConeGeometry(0.07, 0.34, 6), p: [0.24, 0.16, -0.02], r: [0, 0, -0.85], c: bodyC },
      // 鹿角（分叉圓柱意象）
      { geo: new THREE.CylinderGeometry(0.025, 0.04, 0.85, 6), p: [-0.17, 0.52, -0.1], r: [-0.35, 0, 0.42], c: 0xd8cdb4 },
      { geo: new THREE.CylinderGeometry(0.025, 0.04, 0.85, 6), p: [0.17, 0.52, -0.1], r: [-0.35, 0, -0.42], c: 0xd8cdb4 },
      { geo: new THREE.CylinderGeometry(0.018, 0.028, 0.45, 6), p: [-0.34, 0.72, 0.02], r: [0.5, 0, 0.9], c: 0xd8cdb4 },
      { geo: new THREE.CylinderGeometry(0.018, 0.028, 0.45, 6), p: [0.34, 0.72, 0.02], r: [0.5, 0, -0.9], c: 0xd8cdb4 }
    ]), vcMat);
    head.add(headMesh);
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yaw;
    const blob = new THREE.Mesh(new THREE.CircleGeometry(0.95, 18),
      new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.28, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03;
    g.add(body, head, blob); group.add(g);
    const d = { group: g, head, home: { x, z }, yaw, phase: rnd() * 6, flee: 0 };
    deer.push(d); return d;
  }
  makeDeer(222, -213, 2.4); makeDeer(190, -170, -0.8);
  { /* E 禁獵標示牌＋各區落點石堆/旗杆 */
    const c = document.createElement("canvas"); c.width = 512; c.height = 256;
    const g = c.getContext("2d");
    g.fillStyle = "#4e3823"; g.fillRect(0, 0, 512, 256);
    g.strokeStyle = "#c0392b"; g.lineWidth = 14; g.strokeRect(14, 14, 484, 228);
    g.fillStyle = "#f2efe4"; g.textAlign = "center";
    g.font = "800 92px 'Noto Sans TC',sans-serif"; g.fillText("禁獵", 256, 118);
    g.font = "700 44px 'Noto Sans TC',sans-serif"; g.fillStyle = "#ffd98a";
    g.fillText("E 區・古森邊緣", 256, 192);
    const signTex = new THREE.CanvasTexture(c); signTex.colorSpace = THREE.SRGBColorSpace;
    const posts = [], boards = [];
    for (let i = 0; i < 7; i++) {
      const a = FIELD_ZONES.E.ang + (i - 3) * 0.16, r = 196 + (i % 2) * 14;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (corridorHit(x, z) || nearLanding(x, z, 6)) continue;
      const yaw = Math.atan2(-x, -z); // 面向鎮內來者
      posts.push({ p: [x, 1.05, z], r: [0, yaw, 0] });
      boards.push({ p: [x, 1.85, z], r: [0, yaw, 0] });
      addCollider(x, z, 0.35);
    }
    instanced(new THREE.BoxGeometry(0.16, 2.1, 0.16), mat(0x5e4630, 1), posts);
    instanced(new THREE.PlaneGeometry(2.3, 1.15),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.9, side: THREE.DoubleSide }), boards);
    const cairns = [], poles = [], flagsL = [];
    const flagCols = { A: 0x3f6e5a, B: 0xc47b2b, C: 0x3a7a9a, D: 0xa84a3a, E: 0x2e5a3e };
    for (const zn of Object.values(FIELD_ZONES)) {
      const px = -zn.dir[1], pz = zn.dir[0];
      for (const side of [-1, 1]) {
        const x = zn.landing.x + px * 4.6 * side, z = zn.landing.z + pz * 4.6 * side;
        cairns.push({ p: [x, 0.65, z], r: [0, rnd() * 6.28, 0], s: [1.25, 1.3, 1.25] });
        poles.push({ p: [x, 2.5, z] });
        flagsL.push({ p: [x + 0.75, 4.35, z], r: [0, Math.atan2(zn.dir[0], zn.dir[1]), 0], c: flagCols[zn.id] });
        addCollider(x, z, 0.85);
      }
    }
    instanced(new THREE.ConeGeometry(0.95, 1.35, 8), mat(0x7d7f7c, 1), cairns);
    instanced(new THREE.CylinderGeometry(0.05, 0.07, 5, 7), mat(0x5e4630, 1), poles);
    instanced(new THREE.PlaneGeometry(1.5, 0.62),
      new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide }), flagsL);
  }

  /* ---------- 地板打磨（獵區近景地面）：五區程序貼圖地面盤＋獸道泥土帶＋分區散佈 ----------
     主貼圖 4096 只負責大分區（約 5.4px/m），獵區近看靠本段：1024 貼圖 tile 6.5m
     （約 158px/m）世界座標 planar UV 防拉伸；地面盤 y=0.02＋polygonOffset -2，
     獸道帶 y=0.035、貼花 y=0.04–0.05 分層防閃爍。散佈全 instanced，避開城門走廊
     （sectorPoint 9m 淨空）、獸道踏實面、溪流水面、落點與既有碰撞體。 */
  const groundStats = { tileM: 6.5, texPx: 1024, dualTile: "micro+macroRot+detail", microReliefMax: 0.14 };
  {
    const fh = (x, y) => {
      let n = (x * 374761393 + y * 668265263) | 0;
      n = (n ^ (n >> 13)) * 1274126177 | 0;
      return ((n ^ (n >> 16)) >>> 0) / 2147483647; // xor 後最高位必為 0，值域 [0,1)
    };
    const groundTexOf = draw => {
      const c = document.createElement("canvas"); c.width = c.height = 1024;
      draw(c.getContext("2d"), 1024, 1024);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 16;
      return tex;
    };
    const blotches = (g, w, h, tones, n, seedBase) => {
      for (let i = 0; i < n; i++) {
        const x = fh(i, seedBase) * w, y = fh(seedBase, i) * h;
        const r = 60 + fh(i, seedBase + 1) * 200;
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        const tone = tones[i % tones.length];
        grad.addColorStop(0, `rgba(${tone},.33)`); grad.addColorStop(1, `rgba(${tone},0)`);
        g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
    };
    const speckle = (g, w, h, n, seedBase, cols, size = 4.2) => {
      for (let i = 0; i < n; i++) {
        g.fillStyle = cols[i % cols.length];
        g.fillRect(fh(i, seedBase) * w, fh(seedBase + 2, i) * h,
          size * (0.6 + fh(i, seedBase + 4)), size * (0.6 + fh(seedBase + 6, i)));
      }
    };
    const strokes = (g, w, h, n, seedBase, cols, lenMin, lenMax, lw = 2.4) => {
      g.lineCap = "round";
      for (let i = 0; i < n; i++) {
        const x = fh(i, seedBase) * w, y = fh(seedBase + 3, i) * h;
        const a = fh(i, seedBase + 5) * 6.28, len = lenMin + fh(seedBase + 7, i) * (lenMax - lenMin);
        g.strokeStyle = cols[i % cols.length]; g.lineWidth = lw;
        g.beginPath(); g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
      }
    };
    const leaves = (g, w, h, n, seedBase, cols) => {
      for (let i = 0; i < n; i++) {
        const x = fh(i, seedBase) * w, y = fh(seedBase + 1, i) * h;
        const r = 4.5 + fh(i, seedBase + 2) * 7.5, a = fh(seedBase + 3, i) * 6.28;
        g.save(); g.translate(x, y); g.rotate(a);
        g.fillStyle = cols[i % cols.length];
        g.beginPath(); // 尖葉形（原橢圓如壁紙卵形重複）
        g.moveTo(-r, 0); g.quadraticCurveTo(0, -r * 0.62, r, 0);
        g.quadraticCurveTo(0, r * 0.62, -r, 0); g.fill();
        g.strokeStyle = "rgba(52,38,22,.4)"; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.stroke();
        g.restore();
      }
    };
    const stones = (g, w, h, n, seedBase, cols, clustered = false) => {
      for (let i = 0; i < n; i++) {
        // 群聚密度遮罩：以低頻格噪聲決定接受率，石灘成片、片間露泥（非均勻鋪滿）
        if (clustered) {
          const cx = Math.floor(fh(i, seedBase) * 5), cy = Math.floor(fh(seedBase + 1, i) * 5);
          if (fh(cx * 7 + seedBase, cy * 13) < 0.34) continue;
        }
        const x = fh(i, seedBase) * w, y = fh(seedBase + 1, i) * h;
        const r = 2.2 + Math.pow(fh(i, seedBase + 2), 1.9) * 15; // 多小少大
        // 不規則多邊形礫石＋切面明暗（取代橢圓鵝卵石的雞蛋感）
        const rot = fh(i, seedBase + 3) * 6.28, squash = 0.55 + fh(seedBase + 4, i) * 0.4;
        const pts = [];
        for (let k = 0; k < 7; k++) {
          const a = rot + k / 7 * Math.PI * 2;
          const rad = r * (0.68 + fh(i * 7 + k, seedBase + 9) * 0.48);
          pts.push([x + Math.cos(a) * rad, y + Math.sin(a) * rad * squash]);
        }
        g.fillStyle = "rgba(40,34,26,.36)"; // 接觸影（略偏下）
        g.beginPath();
        pts.forEach(([px, py], k) => k ? g.lineTo(px, py + r * 0.34) : g.moveTo(px, py + r * 0.34));
        g.closePath(); g.fill();
        g.fillStyle = cols[i % cols.length];
        g.beginPath();
        pts.forEach(([px, py], k) => k ? g.lineTo(px, py) : g.moveTo(px, py));
        g.closePath(); g.fill();
        g.fillStyle = "rgba(255,250,238,.12)"; // 上切面
        g.beginPath(); g.moveTo(x, y);
        g.lineTo(pts[5][0], pts[5][1]); g.lineTo(pts[6][0], pts[6][1]); g.lineTo(pts[0][0], pts[0][1]);
        g.closePath(); g.fill();
        g.fillStyle = "rgba(36,32,26,.22)"; // 下切面
        g.beginPath(); g.moveTo(x, y);
        g.lineTo(pts[1][0], pts[1][1]); g.lineTo(pts[2][0], pts[2][1]); g.lineTo(pts[3][0], pts[3][1]);
        g.closePath(); g.fill();
      }
    };
    const zoneGroundTex = {
      // A 疏林：松針落葉土（深棕土＋松針短線＋落葉＋枯枝＋苔斑）
      A: groundTexOf((g, w, h) => {
        g.fillStyle = "#55452e"; g.fillRect(0, 0, w, h);
        blotches(g, w, h, ["72,60,38", "58,66,42", "80,66,44", "48,52,36"], 110, 11);
        speckle(g, w, h, 12000, 21, ["rgba(122,102,66,.5)", "rgba(70,58,38,.55)", "rgba(96,110,62,.4)"]);
        strokes(g, w, h, 5200, 31, ["rgba(168,140,88,.75)", "rgba(128,104,62,.8)", "rgba(96,118,70,.65)"], 9, 24, 2.2);
        leaves(g, w, h, 300, 41, ["#9a6f3e", "#8f6538", "#a37c46", "#767f4c", "#7f5836"]);
        strokes(g, w, h, 260, 51, ["rgba(84,62,40,.8)", "rgba(64,48,30,.8)"], 26, 74, 3.4);
        stones(g, w, h, 130, 61, ["#8a8478", "#776c5c", "#968a76"]);
      }),
      // B 草原：草地層次＋花草斑（草葉筆觸＋乾草斑＋花簇點＋土斑）
      B: groundTexOf((g, w, h) => {
        g.fillStyle = "#637e44"; g.fillRect(0, 0, w, h);
        blotches(g, w, h, ["140,158,88", "74,104,50", "158,152,102", "112,96,64"], 130, 71);
        speckle(g, w, h, 9000, 81, ["rgba(84,112,54,.5)", "rgba(140,164,92,.45)", "rgba(116,96,66,.35)"]);
        strokes(g, w, h, 9000, 91, ["rgba(70,98,48,.7)", "rgba(104,134,66,.7)", "rgba(146,166,94,.62)", "rgba(178,170,108,.55)"], 8, 20, 2.6);
        for (let cIdx = 0; cIdx < 46; cIdx++) { // 花簇（少而集中、色調貼近草地，非五彩紙屑）
          const cx = fh(cIdx, 101) * w, cy = fh(103, cIdx) * h;
          const col = ["rgba(238,230,210,.85)", "rgba(216,168,104,.8)",
            "rgba(190,110,96,.75)", "rgba(176,164,198,.7)"][cIdx % 4];
          for (let i = 0; i < 15; i++) {
            const a = fh(cIdx * 31 + i, 107) * 6.28;
            const r = Math.pow(fh(109, cIdx * 31 + i), 1.7) * 34;
            g.fillStyle = col;
            g.beginPath();
            g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.7, 1.7 + fh(i, cIdx) * 1.9, 0, 7);
            g.fill();
          }
        }
        stones(g, w, h, 70, 111, ["#98927f", "#847a68"]);
      }),
      // C 溪谷：濕泥礁石灘（濕土＋水窪反光＋圓礁石＋蘆葦綠意）
      C: groundTexOf((g, w, h) => {
        g.fillStyle = "#565a48"; g.fillRect(0, 0, w, h);
        blotches(g, w, h, ["74,64,50", "62,78,66", "88,82,62", "52,58,52"], 120, 121);
        speckle(g, w, h, 10000, 131, ["rgba(96,88,66,.5)", "rgba(58,56,44,.55)", "rgba(120,128,104,.4)"]);
        for (let i = 0; i < 52; i++) { // 水窪（藍灰反光＋亮邊，第四輪減量減亮）
          const x = fh(i, 141) * w, y = fh(143, i) * h, r = 16 + fh(i, 145) * 44;
          const blob = (scale, dy) => { // 不規則水窪輪廓（非橢圓）
            g.beginPath();
            for (let k = 0; k < 9; k++) {
              const a = k / 9 * Math.PI * 2 + fh(i, 147) * 3;
              const rad = r * scale * (0.72 + fh(i * 9 + k, 149) * 0.5);
              const px = x + Math.cos(a) * rad * 1.25, py = y + dy + Math.sin(a) * rad * 0.62;
              k ? g.lineTo(px, py) : g.moveTo(px, py);
            }
            g.closePath(); g.fill();
          };
          g.fillStyle = "rgba(74,64,50,.65)"; blob(1.18, 0);
          g.fillStyle = "rgba(126,162,180,.34)"; blob(0.94, -r * 0.08);
          g.fillStyle = "rgba(232,244,248,.3)";
          g.beginPath(); g.ellipse(x - r * 0.3, y - r * 0.22, r * 0.42, r * 0.16, -0.4, 0, 7); g.fill();
        }
        stones(g, w, h, 980, 151,
          ["#6e767a", "#626e6c", "#7a8286", "#6b6558", "#57625e", "#847a68"], true);
        strokes(g, w, h, 2600, 161, ["rgba(90,138,82,.65)", "rgba(110,154,90,.6)", "rgba(70,110,72,.6)"], 10, 26, 2.6);
      }),
      // D 岩脊：岩石碎石（礫石密佈＋岩板裂紋＋層理色帶＋塵土）
      D: groundTexOf((g, w, h) => {
        g.fillStyle = "#7a6a58"; g.fillRect(0, 0, w, h);
        blotches(g, w, h, ["138,106,82", "110,90,70", "150,126,96", "96,84,72"], 110, 171);
        for (let band = 0; band < 9; band++) { // 層理斜帶
          g.save(); g.translate(0, band * 128); g.rotate(-0.06);
          g.fillStyle = band % 2 ? "rgba(122,90,68,.12)" : "rgba(168,140,108,.11)";
          g.fillRect(-60, 0, w + 120, 58);
          g.restore();
        }
        speckle(g, w, h, 13000, 181, ["rgba(160,140,112,.5)", "rgba(96,80,62,.55)", "rgba(190,170,140,.4)"]);
        stones(g, w, h, 1250, 191,
          ["#7e8184", "#8a6e54", "#736a5e", "#98805e", "#655a50", "#9c886c"], true);
        for (let i = 0; i < 90; i++) { // 岩板裂紋
          g.strokeStyle = "rgba(52,44,36,.6)"; g.lineWidth = 2.6;
          g.beginPath();
          let px = fh(i, 201) * w, py = fh(203, i) * h;
          g.moveTo(px, py);
          for (let k = 0; k < 5; k++) {
            px += (fh(i * 7 + k, 205) - 0.5) * 130; py += (fh(207, i * 7 + k) - 0.5) * 130;
            g.lineTo(px, py);
          }
          g.stroke();
        }
        strokes(g, w, h, 900, 211, ["rgba(150,140,96,.5)", "rgba(120,116,80,.45)"], 7, 16, 2.2);
      }),
      // E 古森：苔蘚根系（深苔＋亮苔斑＋落葉＋根系弧線＋蕨意＋琥珀微光點）
      E: groundTexOf((g, w, h) => {
        g.fillStyle = "#37492f"; g.fillRect(0, 0, w, h);
        blotches(g, w, h, ["42,74,48", "64,96,56", "34,54,36", "78,104,62"], 150, 221);
        speckle(g, w, h, 11000, 231, ["rgba(58,94,58,.55)", "rgba(110,146,84,.45)", "rgba(40,62,40,.55)"]);
        for (let i = 0; i < 92; i++) { // 根系弧（粗暗弧＋上緣亮苔）
          const x = fh(i, 241) * w, y = fh(243, i) * h, r = 40 + fh(i, 245) * 110;
          const a0 = fh(i, 247) * 6.28;
          g.strokeStyle = "rgba(58,44,30,.38)"; g.lineWidth = 5 + fh(249, i) * 6; g.lineCap = "round";
          g.beginPath(); g.arc(x, y, r, a0, a0 + 0.9 + fh(i, 251) * 0.9); g.stroke();
          g.strokeStyle = "rgba(120,160,92,.5)"; g.lineWidth = 3;
          g.beginPath(); g.arc(x, y - 4, r, a0 + 0.08, a0 + 0.8 + fh(i, 251) * 0.9); g.stroke();
        }
        leaves(g, w, h, 240, 261, ["#7f6238", "#96703e", "#667244", "#87643a"]);
        strokes(g, w, h, 3400, 271, ["rgba(58,110,68,.7)", "rgba(74,122,74,.65)", "rgba(46,90,62,.7)"], 12, 30, 2.8);
        for (let i = 0; i < 60; i++) { // 琥珀樹脂微光點
          g.fillStyle = "rgba(232,163,61,.8)";
          g.beginPath(); g.arc(fh(i, 281) * w, fh(283, i) * h, 2 + fh(i, 285) * 2.4, 0, 7); g.fill();
        }
      })
    };
    // 五區地面盤：徑向分段環＋頂點色邊緣收斂至周邊草色（無硬圓邊、無透明排序問題）
    const rimTint = { A: [0.78, 0.84, 0.66], B: [0.84, 0.9, 0.72], C: [0.76, 0.86, 0.74],
      D: [0.74, 0.78, 0.62], E: [0.72, 0.84, 0.68] };
    const zoneMatOpts = { // 區別粗糙度/濕反光/bump/色斑（C 濕泥低粗糙、E 苔微高光、D 岩石最粗糙）
      A: { roughness: 0.96, wetDrop: 0.1, bump: 0.5, seed: 1.3,
        tintLo: [0.82, 0.85, 0.76], tintHi: [1.06, 1.04, 0.96] },
      B: { roughness: 0.97, wetDrop: 0.06, bump: 0.42, seed: 2.9,
        tintLo: [0.74, 0.84, 0.66], tintHi: [1.0, 1.04, 0.9] },
      C: { roughness: 0.62, wetDrop: 0.42, bump: 0.65, seed: 4.7,
        tintLo: [0.78, 0.84, 0.8], tintHi: [1.04, 1.05, 1.0] },
      D: { roughness: 1.0, wetDrop: 0.03, bump: 0.85, seed: 6.1,
        tintLo: [0.8, 0.78, 0.72], tintHi: [1.08, 1.04, 0.96] },
      E: { roughness: 0.82, wetDrop: 0.3, bump: 0.55, seed: 7.9,
        tintLo: [0.76, 0.84, 0.72], tintHi: [1.02, 1.06, 0.94] }
    };
    for (const zn of Object.values(FIELD_ZONES)) {
      const geo = new THREE.RingGeometry(0.5, 88, 128, 24); // 密分段承載微地形位移
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position, uv = geo.attributes.uv, cols = [];
      for (let i = 0; i < pos.count; i++) {
        const lx = pos.getX(i), lz = pos.getZ(i);
        const wx = lx + zn.center.x, wz = lz + zn.center.z;
        uv.setXY(i, wx / 6.5, wz / 6.5); // 世界座標 planar UV
        pos.setY(i, groundHeightAt(wx, wz)); // 微起伏 ≤0.14m（與腳步共用函式）
        const t = Math.min(1, Math.max(0, (Math.hypot(lx, lz) / 88 - 0.62) / 0.38));
        const rim = rimTint[zn.id];
        cols.push(1 + (rim[0] - 1) * t, 1 + (rim[1] - 1) * t, 1 + (rim[2] - 1) * t);
      }
      geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
      geo.computeVertexNormals();
      const zo = zoneMatOpts[zn.id];
      const discMat = enhanceGroundMaterial(new THREE.MeshStandardMaterial({
        map: zoneGroundTex[zn.id], bumpMap: zoneGroundTex[zn.id], bumpScale: zo.bump,
        vertexColors: true, roughness: zo.roughness,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
        { macroScale: 0.145, macroBlend: 0.56, detailBlend: 0.22, patchScale: 0.03,
          tintLo: zo.tintLo, tintHi: zo.tintHi,
          wetDrop: zo.wetDrop, roughVar: 0.2, seed: zo.seed });
      const disc = new THREE.Mesh(geo, discMat);
      disc.position.set(zn.center.x, 0.02, zn.center.z);
      disc.receiveShadow = true; disc.renderOrder = 1;
      group.add(disc);
    }
    groundStats.zoneDiscs = 5;
    // 獸道泥土帶貼圖：中央踏實土＋雙車轍＋成對獸蹄印＋中央草脊＋兩側羽化入草地
    const trailTex = (() => {
      const c = document.createElement("canvas"); c.width = 512; c.height = 1024;
      const g = c.getContext("2d");
      g.clearRect(0, 0, 512, 1024);
      const band = g.createLinearGradient(0, 0, 512, 0);
      band.addColorStop(0, "rgba(126,106,76,0)");
      band.addColorStop(0.08, "rgba(126,106,76,.4)");
      band.addColorStop(0.34, "rgba(130,110,80,.94)");
      band.addColorStop(0.66, "rgba(130,110,80,.94)");
      band.addColorStop(0.92, "rgba(126,106,76,.4)");
      band.addColorStop(1, "rgba(126,106,76,0)");
      g.fillStyle = band; g.fillRect(0, 0, 512, 1024);
      g.save(); g.beginPath(); g.rect(58, 0, 396, 1024); g.clip();
      blotches(g, 512, 1024, ["146,124,92", "104,88,62", "120,104,72"], 60, 301);
      speckle(g, 512, 1024, 7000, 311, ["rgba(150,130,96,.5)", "rgba(92,76,54,.55)", "rgba(170,152,116,.4)"]);
      for (const rutX of [170, 342]) { // 雙車轍：分段壓痕（深淺/寬度/間斷變化＋凸起亮邊）
        const wob = yy => rutX + Math.sin(yy / 130 + rutX) * 13
          + Math.sin(yy / 47 + rutX * 2) * 4;
        for (let seg = 0; seg < 26; seg++) {
          const y0 = seg * 42 - 20, len = 24 + fh(seg, rutX) * 30;
          const depth = 0.07 + fh(rutX, seg) * 0.21; // 每段壓痕深淺不同（第四輪減淡）
          if (fh(seg * 3, rutX + 5) < 0.14) continue; // 偶爾整段消失（草覆蓋）
          for (const [off, lw, style] of [
              [0, 30 + fh(seg, rutX + 9) * 14, `rgba(80,64,44,${depth})`],
              [0, 15 + fh(seg, rutX + 11) * 9, `rgba(64,50,34,${depth + 0.05})`],
              [-24, 5.5, `rgba(178,156,116,${0.16 + depth * 0.7})`],
              [24, 5.5, `rgba(178,156,116,${0.1 + depth * 0.55})`]]) {
            g.strokeStyle = style; g.lineWidth = lw; g.lineCap = "round";
            g.beginPath();
            for (let y = y0; y <= y0 + len; y += 12) g.lineTo(wob(y) + off, y);
            g.stroke();
          }
        }
      }
      strokes(g, 512, 1024, 1500, 321, ["rgba(104,134,70,.65)", "rgba(128,152,84,.55)"], 8, 20, 2.6);
      // 中央草脊筆觸集中 x 226–286
      g.save(); g.beginPath(); g.rect(218, 0, 76, 1024); g.clip();
      strokes(g, 512, 1024, 1400, 331, ["rgba(96,128,64,.55)", "rgba(132,158,88,.48)"], 9, 22, 2.8);
      g.restore();
      for (let i = 0; i < 34; i++) { // 獸蹄印：間距/深淺/大小/角度皆變化，偶有拖痕
        if (fh(i, 347) < 0.18) continue;
        const side = i % 2 ? 342 : 170;
        const x = side + (fh(i, 341) - 0.5) * 64, y = i * 31 + fh(343, i) * 30;
        const sc = 0.72 + fh(i, 349) * 0.62, depth = 0.12 + fh(351, i) * 0.34;
        g.save(); g.translate(x, y); g.rotate((fh(i, 345) - 0.5) * 0.6); g.scale(sc, sc);
        g.fillStyle = `rgba(58,46,30,${depth})`;
        g.beginPath(); g.ellipse(-6, 0, 5.2, 9, 0.16, 0, 7); g.fill();
        g.beginPath(); g.ellipse(6, 0, 5.2, 9, -0.16, 0, 7); g.fill();
        g.fillStyle = `rgba(190,168,128,${depth * 0.9})`; // 蹄後翻土亮邊
        g.beginPath(); g.ellipse(0, 12.5, 10, 3.4, 0, 0, 7); g.fill();
        if (fh(i, 353) < 0.3) { // 拖痕
          g.strokeStyle = `rgba(74,60,42,${depth * 0.7})`; g.lineWidth = 4;
          g.beginPath(); g.moveTo(0, 10); g.lineTo((fh(355, i) - 0.5) * 10, 30); g.stroke();
        }
        g.restore();
      }
      speckle(g, 512, 1024, 5200, 353, ["rgba(150,130,96,.45)", "rgba(96,80,56,.4)"]);
      stones(g, 512, 1024, 150, 351, ["#98927f", "#847a68", "#a89a82"]);
      g.restore();
      // 兩側草點漸密（羽化帶上長草，銜接草原不留直邊）
      for (let i = 0; i < 1100; i++) {
        if (fh(Math.floor(fh(365, i) * 1024 / 128), 367) < 0.3) continue; // 沿程疏密成段
        const edge = fh(i, 361) < 0.5;
        const x = edge ? Math.pow(fh(363, i), 1.6) * 120 : 512 - Math.pow(fh(363, i), 1.6) * 120;
        const y = fh(i, 365) * 1024;
        g.strokeStyle = ["rgba(84,116,58,.85)", "rgba(118,146,80,.8)"][i % 2];
        g.lineWidth = 2.8;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (fh(i, 367) - 0.5) * 7, y - 9 - fh(369, i) * 12); g.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 16;
      return tex;
    })();
    // 獸道帶幾何：沿軸線分段條帶（出城門直、遠處微彎、寬度漸窄），三門主道＋C/E 支道
    function trailRibbon(ang, r0, r1, w0, w1, phase) {
      const dx = Math.cos(ang), dz = Math.sin(ang), px = -dz, pz = dx;
      const pos = [], uv = [], col = [], idx = [];
      const profile = [0, 0.2, 0.6, 1, 1, 0.6, 0.2, 0]; // 橫向羽化（頂點 alpha，第四輪加寬）
      const M = profile.length, steps = Math.ceil((r1 - r0) / 4);
      for (let i = 0; i <= steps; i++) {
        const r = r0 + (r1 - r0) * i / steps;
        const fadeIn = Math.min(1, Math.max(0, (r - 202) / 72));
        const wander = (Math.sin(r * 0.045 + phase) * 2.3
          + Math.sin(r * 0.013 + phase * 2) * 1.6) * fadeIn;
        const cx = dx * r + px * wander, cz = dz * r + pz * wander;
        // 帶寬沿程微波動（非等寬貼圖帶）
        const half = (w0 + (w1 - w0) * i / steps) / 2
          * (1 + 0.13 * Math.sin(r * 0.11 + phase * 3) + 0.07 * Math.sin(r * 0.031 + phase));
        for (let j = 0; j < M; j++) {
          const u = j / (M - 1) * 2 - 1;
          const x = cx + px * u * half, z = cz + pz * u * half;
          pos.push(x, 0.032 + groundHeightAt(x, z), z); // 貼合微地形
          uv.push(j / (M - 1), r / 7.5);
          col.push(1, 1, 1, profile[j]);
        }
        if (i > 0) for (let j = 0; j < M - 1; j++) {
          const a = (i - 1) * M + j;
          idx.push(a, a + 1, a + M, a + 1, a + M + 1, a + M);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
      geo.setIndex(idx); geo.computeVertexNormals();
      return geo;
    }
    const trailMat = op => enhanceGroundMaterial(new THREE.MeshStandardMaterial({
      map: trailTex, bumpMap: trailTex, bumpScale: 0.5, vertexColors: true,
      transparent: true, opacity: op, roughness: 0.94, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
      { macroScale: 0.22, macroBlend: 0.34, detailBlend: 0.12, patchScale: 0.045,
        wetDrop: 0.22, roughVar: 0.22, seed: 3.7 });
    const gateTrailGeos = gates.map((gd, i) => trailRibbon(gd.ang, 184, 350, 10.5, 7, i * 2.1));
    { // 合併三條主獸道為 1 draw（手動串接 position/uv/index）
      const pos = [], uv = [], col = [], idx = []; let base = 0;
      for (const geo of gateTrailGeos) {
        pos.push(...geo.attributes.position.array);
        uv.push(...geo.attributes.uv.array);
        col.push(...geo.attributes.color.array);
        for (const ix of geo.index.array) idx.push(ix + base);
        base += geo.attributes.position.count;
      }
      const merged = new THREE.BufferGeometry();
      merged.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      merged.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      merged.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
      merged.setIndex(idx); merged.computeVertexNormals();
      const trails = new THREE.Mesh(merged, trailMat(1));
      trails.receiveShadow = true; trails.renderOrder = 2;
      group.add(trails);
    }
    for (const zid of ["E"]) { // 無城門區支道（C 溪谷沿溪岸行走，不設支道穿越溪流）（較窄較淡，落點→區中心）
      const spur = new THREE.Mesh(
        trailRibbon(FIELD_ZONES[zid].ang, 192, 302, 6.4, 5, zid === "C" ? 1.3 : 3.7), trailMat(0.62));
      spur.receiveShadow = true; spur.renderOrder = 2;
      group.add(spur);
    }
    groundStats.trails = 4;

    /* 分區散佈（instanced）：避獸道踏實面/溪流/碰撞體/落點/城門走廊 */
    const trailLat = (x, z) => Math.min(...gates.map(gd =>
      Math.abs(-x * Math.sin(gd.ang) + z * Math.cos(gd.ang))));
    const spurLat = (x, z) => Math.min(...["E"].map(id => {
      const a = FIELD_ZONES[id].ang;
      return Math.abs(-x * Math.sin(a) + z * Math.cos(a));
    }));
    const clearOf = (x, z, pad = 0.35) =>
      trailLat(x, z) > 6.1 && spurLat(x, z) > 4.2 && streamDist(x, z) > 5.2 &&
      colliders.every(c => Math.hypot(x - c.x, z - c.z) > c.r + pad);
    // 群聚版：成團成片＋群間留白（第二輪取代均勻撒點）
    const clusterClear = (zoneIds, n, sigma = 3.4, pad = 0.35) =>
      clusterScatter(zoneIds, n, 190, 338, 0.44, sigma, p => clearOf(p.x, p.z, pad));
    const decalTexOf = (draw, mask = true) => {
      const c = document.createElement("canvas"); c.width = c.height = 256;
      const g = c.getContext("2d");
      draw(g, 256, 256);
      if (mask) { // 羽化遮罩＋邊緣咬缺（不規則輪廓，非完美圓斑）
        g.globalCompositeOperation = "destination-in";
        const grad = g.createRadialGradient(128, 128, 30, 128, 128, 128);
        grad.addColorStop(0, "rgba(0,0,0,1)"); grad.addColorStop(0.48, "rgba(0,0,0,.88)");
        grad.addColorStop(0.76, "rgba(0,0,0,.34)"); grad.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
        g.globalCompositeOperation = "destination-out";
        for (let i = 0; i < 14; i++) { //  rim 隨機軟咬口，輪廓成瓣狀
          const a = fh(i, 499) * 6.28, rr2 = 92 + fh(503, i) * 34;
          const bx = 128 + Math.cos(a) * rr2, by = 128 + Math.sin(a) * rr2 * 0.88;
          const bite = g.createRadialGradient(bx, by, 2, bx, by, 18 + fh(i, 507) * 26);
          bite.addColorStop(0, "rgba(0,0,0,.85)"); bite.addColorStop(1, "rgba(0,0,0,0)");
          g.fillStyle = bite; g.fillRect(0, 0, 256, 256);
        }
        g.globalCompositeOperation = "source-over";
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      return tex;
    };
    const flatDecalGeo = new THREE.CircleGeometry(0.5, 24); flatDecalGeo.rotateX(-Math.PI / 2); // 圓形貼花＋徑向羽化，無方形硬邊
    const decalMesh = (tex, list, alphaTest, ro = 2, rough = 1) => {
      const im = instanced(flatDecalGeo, new THREE.MeshStandardMaterial({
        map: tex, alphaTest: 0.03, transparent: true, depthWrite: false, roughness: rough,
        polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), list);
      if (im) im.renderOrder = ro;
      return im;
    };
    // B 花草斑貼花＋花頭（近景花簇層次）
    const flowerTex = decalTexOf((g, w, h) => {
      g.clearRect(0, 0, w, h);
      for (let i = 0; i < 460; i++) { // 草筆觸徑向集中，邊緣稀疏淡出
        const a = fh(i, 401) * 6.28, r = Math.pow(fh(403, i), 1.5) * 108;
        const x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r * 0.85;
        g.strokeStyle = ["rgba(84,116,58,.9)", "rgba(118,146,80,.85)", "rgba(150,164,96,.8)"][i % 3];
        g.lineWidth = 2.8;
        g.beginPath(); g.moveTo(x, y);
        g.lineTo(x + (fh(i, 405) - 0.5) * 8, y - 9 - fh(407, i) * 13); g.stroke();
      }
      for (let cIdx = 0; cIdx < 7; cIdx++) { // 貼花內亦成小簇、單簇單色
        const cx = 128 + (fh(cIdx, 409) - 0.5) * 150, cy = 128 + (fh(411, cIdx) - 0.5) * 130;
        g.fillStyle = ["rgba(236,226,204,.72)", "rgba(212,164,104,.7)",
          "rgba(188,108,94,.68)", "rgba(172,160,194,.66)"][cIdx % 4];
        for (let i = 0; i < 13; i++) {
          const a = fh(cIdx * 17 + i, 413) * 6.28;
          const r = Math.pow(fh(415, cIdx * 17 + i), 1.6) * 34;
          g.beginPath();
          g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.82,
            2.2 + fh(i, cIdx + 417) * 2.2, 0, 7);
          g.fill();
        }
      }
    });
    const flowerSpots = clusterClear(["B"], 240, 4.6);
    decalMesh(flowerTex, flowerSpots.map(p => {
      const sc = rr(2.0, 4.2);
      return { p: [p.x, 0.042, p.z], r: [0, rnd() * 6.28, 0], s: [sc, 1, sc * rr(0.75, 1)],
        c: [0xffffff, 0xf2e8d8, 0xe4ecd2][Math.floor(rnd() * 3)] };
    }), 0.32);
    groundStats.flowerPatches = flowerSpots.length;
    const flowerHeads = [];
    const headCols = [0xc4705e, 0xdca86a, 0xf0e6d2, 0xb6a8cc];
    for (const p of flowerSpots.slice(0, 110)) // 同群同色、花頭高低錯落
      for (let i = 0; i < 3; i++)
        flowerHeads.push({ p: [p.x + gauss() * 0.85, rr(0.18, 0.5), p.z + gauss() * 0.85],
          s: [rr(0.7, 1.25), 0.78, rr(0.7, 1.25)], c: headCols[(p.cluster || 0) % 4] });
    const flowerHeadIm = instanced(new THREE.SphereGeometry(0.11, 7, 5),
      mat(0xffffff, 1), flowerHeads);
    densityMeshes.push({ im: flowerHeadIm, full: flowerHeads.length });
    groundStats.flowerHeads = flowerHeads.length;
    // A/E 落葉松針貼花
    const litterTex = decalTexOf((g, w, h) => {
      g.clearRect(0, 0, w, h);
      for (let i = 0; i < 560; i++) { // 松針徑向集中
        const a = fh(i, 421) * 6.28, r = Math.pow(fh(423, i), 1.5) * 110;
        const x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r * 0.88;
        const la = fh(i, 425) * 6.28, len = 9 + fh(427, i) * 15;
        g.strokeStyle = ["rgba(150,124,80,.72)", "rgba(118,96,58,.72)"][i % 2];
        g.lineWidth = 2.2;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(la) * len, y + Math.sin(la) * len); g.stroke();
      }
      for (let i = 0; i < 80; i++) { // 落葉徑向集中
        const a = fh(i, 431) * 6.28, r = Math.pow(fh(433, i), 1.5) * 102;
        const x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r * 0.88;
        const lr = 4.5 + fh(i, 435) * 7;
        g.save(); g.translate(x, y); g.rotate(fh(i, 437) * 6.28);
        g.fillStyle = ["#9a6f3e", "#8f6538", "#a37c46", "#767f4c"][i % 4];
        g.beginPath(); g.ellipse(0, 0, lr, lr * 0.52, 0, 0, 7); g.fill();
        g.restore();
      }
    });
    const litterSpots = clusterClear(["A", "E", "A"], 400, 3.8);
    const litterIm = decalMesh(litterTex, litterSpots.map(p => {
      const sc = rr(1.8, 3.6);
      return { p: [p.x, 0.042, p.z], r: [0, rnd() * 6.28, 0], s: [sc, 1, sc],
        c: [0xffffff, 0xe8d8b8, 0xd8c8a8][Math.floor(rnd() * 3)] };
    }), 0.3);
    densityMeshes.push({ im: litterIm, full: litterSpots.length });
    groundStats.litterPatches = litterSpots.length;
    // E/A 苔蘚斑貼花（羽化邊圓斑）
    const mossTex = decalTexOf((g, w, h) => {
      g.clearRect(0, 0, w, h);
      for (let i = 0; i < 210; i++) {
        const a = fh(i, 441) * 6.28, r = Math.pow(fh(443, i), 1.5) * 104;
        const x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r * 0.85;
        const fade = 1 - r / 118;
        g.fillStyle = `rgba(${44 + fh(i, 445) * 22},${66 + fh(447, i) * 22},${44 + fh(i, 449) * 14},${0.16 + fade * 0.36})`; // 第四輪去螢光
        g.beginPath(); g.ellipse(x, y, 7 + fh(i, 451) * 15, 5 + fh(453, i) * 10, fh(i, 455) * 3, 0, 7); g.fill();
      }
    });
    const mossSpots = clusterClear(["E", "E", "A"], 300, 4.2);
    const mossIm = decalMesh(mossTex, mossSpots.map(p => {
      const sc = rr(1.8, 3.6);
      return { p: [p.x, 0.044, p.z], r: [0, rnd() * 6.28, 0], s: [sc, 1, sc * rr(0.7, 1)] };
    }), 0.28, 2, 0.72); // 苔蘚微高光
    densityMeshes.push({ im: mossIm, full: mossSpots.length });
    groundStats.mossPatches = mossSpots.length;
    // C 溪岸濕泥盤（沿溪流兩岸 4.6–8.5m，低粗糙度濕反光）
    const wetTex = decalTexOf((g, w, h) => {
      g.clearRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) {
        const a = fh(i, 461) * 6.28, r = Math.pow(fh(463, i), 1.4) * 100;
        const x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r * 0.8;
        const fade = 1 - r / 116;
        g.fillStyle = `rgba(66,56,44,${0.16 + fade * 0.38})`;
        g.beginPath(); g.ellipse(x, y, 12 + fh(i, 465) * 24, 8 + fh(467, i) * 15, fh(i, 469) * 3, 0, 7); g.fill();
      }
      for (let i = 0; i < 42; i++) { // 濕面反光條
        g.strokeStyle = `rgba(196,222,232,${0.16 + fh(i, 471) * 0.3})`;
        g.lineWidth = 2.6;
        const x = 40 + fh(i, 473) * 176, y = 50 + fh(475, i) * 156;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + 16 + fh(i, 477) * 30, y + (fh(479, i) - 0.5) * 8); g.stroke();
      }
    });
    const wetSpots = [];
    for (let i = 0; i < STREAM_PTS.length - 1 && wetSpots.length < 150; i++) {
      const [ax, az] = STREAM_PTS[i], [bx, bz] = STREAM_PTS[i + 1];
      for (let t = 0; t < 1; t += 0.045) {
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        let vx = bx - ax, vz = bz - az; const l = Math.hypot(vx, vz); vx /= l; vz /= l;
        for (const side of [-1, 1]) {
          if (rnd() < 0.15 + 0.55 * Math.max(0, Math.sin(i * 2.3 + t * 8 + side))) continue;
          const off = rr(4.6, 9.2) * side;
          const wx = x - vz * off + rr(-1, 1), wz = z + vx * off + rr(-1, 1);
          if (corridorHit(wx, wz) || nearLanding(wx, wz, 5)) continue;
          wetSpots.push({ x: wx, z: wz });
        }
      }
    }
    const wetIm = instanced(flatDecalGeo, new THREE.MeshStandardMaterial({
      map: wetTex, transparent: true, roughness: 0.36, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
      wetSpots.map(p => {
        const sc = rr(1.5, 2.8);
        return { p: [p.x, 0.046, p.z], r: [0, rnd() * 6.28, 0], s: [sc, 1, sc * rr(0.7, 1)] };
      }));
    if (wetIm) wetIm.renderOrder = 2;
    groundStats.wetPatches = wetSpots.length;
    // D/C/B 碎石（低模 instanced，D 最密）
    const pebbleSpots = clusterClear(["D", "D", "D", "C", "B"], 760, 2.6, 0.15);
    // C 溪岸鵝卵石群：沿岸成片、大小/色/埋深變化，片間露濕泥
    for (let i = 0; i < STREAM_PTS.length - 1; i++) {
      const [ax, az] = STREAM_PTS[i], [bx, bz] = STREAM_PTS[i + 1];
      for (let t = 0.04; t < 1; t += 0.07) {
        if (Math.sin(i * 3.1 + t * 11) < -0.15) continue; // 群聚間隔
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        let vx = bx - ax, vz = bz - az; const l = Math.hypot(vx, vz); vx /= l; vz /= l;
        for (const side of [-1, 1]) for (let k = 0; k < 4; k++) {
          const off = rr(3.9, 6.8) * side;
          const px = x - vz * off + gauss() * 1.1, pz = z + vx * off + gauss() * 1.1;
          if (corridorHit(px, pz) || nearLanding(px, pz, 5)) continue;
          pebbleSpots.push({ x: px, z: pz, zone: "C", bank: true });
        }
      }
    }
    const pebbleIm = instanced(new THREE.IcosahedronGeometry(0.13, 0),
      mat(0xffffff, 0.92), pebbleSpots.map(p => {
        const sc = 0.32 + Math.pow(rnd(), 1.9) * 2.3; // 多小少大
        return { p: [p.x, 0.028 * sc, p.z], r: [rnd() * 3, rnd() * 3, rnd() * 3],
          s: [sc, sc * rr(0.34, 0.62), sc * rr(0.65, 1.35)],
          c: p.bank ? [0x7d8488, 0x6a7472, 0x8a9296, 0x5f6a66, 0x948a76][Math.floor(rnd() * 5)]
            : [0x9a958a, 0x8a7a68, 0xb0a894, 0x7d7468, 0x94826c, 0x6e6258][Math.floor(rnd() * 6)] };
      }));
    densityMeshes.push({ im: pebbleIm, full: pebbleSpots.length });
    groundStats.pebbles = pebbleSpots.length;
    // A/E 倒枝＋E 根系隆起（扁錐根盤＋苔色）
    const branchSpots = clusterClear(["A", "E"], 120, 3.2, 0.2);
    instanced(new THREE.CylinderGeometry(0.045, 0.07, 1, 6), mat(0x5e4630, 1),
      branchSpots.map(p => ({ p: [p.x, 0.07, p.z], r: [0, rnd() * 6.28, Math.PI / 2],
        s: [1, rr(1.1, 2.6), 1] })));
    groundStats.branches = branchSpots.length;
    const rootSpots = clusterClear(["E"], 95, 4.4, 0.5);
    instanced(new THREE.ConeGeometry(1, 0.42, 9), mat(0xffffff, 1),
      rootSpots.map(p => {
        const sc = rr(1.1, 2.3);
        return { p: [p.x, 0.1, p.z], r: [0, rnd() * 6.28, 0], s: [sc, rr(0.7, 1.2), sc * rr(0.75, 1)],
          c: [0x4a5a3a, 0x55422f, 0x3e5238][Math.floor(rnd() * 3)] };
      }));
    groundStats.rootMounds = rootSpots.length;
    // 交叉面片草叢（B 草原最密，A/C/E 輔；自製交叉幾何保留 uv）
    const bladeTex = decalTexOf((g, w, h) => {
      g.clearRect(0, 0, w, h);
      for (let i = 0; i < 104; i++) {
        const bx = 12 + fh(i, 481) * (w - 24), bh = 66 + Math.pow(fh(483, i), 1.35) * 124;
        const lean = (fh(i, 485) - 0.5) * 108;
        g.fillStyle = ["#718a54", "#7f9a5e", "#92aa6c", "#acba82", "#c0b484", "#67824e"][i % 6];
        g.beginPath();
        g.moveTo(bx - 4.8, h);
        g.quadraticCurveTo(bx - 1.2 + lean * 0.4, h - bh * 0.62, bx + lean, h - bh);
        g.quadraticCurveTo(bx + 1.2 + lean * 0.4, h - bh * 0.62, bx + 4.8, h);
        g.closePath(); g.fill();
      }
      for (let i = 0; i < 3; i++) { // 花點極少（避免紙屑感），靠花簇貼花/花頭表現
        g.fillStyle = ["rgba(240,230,210,.85)", "rgba(222,172,106,.8)"][i % 2];
        g.beginPath(); g.arc(28 + fh(i, 487) * (w - 56), 46 + fh(489, i) * 110, 3.6, 0, 7); g.fill();
      }
    }, false);
    const crossGeo = (() => {
      const pos = [], uv = [], nor = [], idx = [];
      [0, Math.PI / 3, 2 * Math.PI / 3].forEach((ry, k) => {
        const c = Math.cos(ry), s = Math.sin(ry), hw = 0.58;
        const corners = [[-hw, 0], [hw, 0], [hw, 1.02], [-hw, 1.02]];
        for (const [lx, ly] of corners) {
          pos.push(lx * c, ly, -lx * s);
          nor.push(s, 0, c);
        }
        uv.push(0, 0, 1, 0, 1, 1, 0, 1);
        const a = k * 4;
        idx.push(a, a + 1, a + 2, a, a + 2, a + 3);
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
      geo.setIndex(idx);
      return geo;
    })();
    const grassSpots = clusterClear(["B", "B", "B", "A", "C", "E"], 1750, 3.0, 0.1);
    const grassIm = instanced(crossGeo, new THREE.MeshStandardMaterial({
      map: bladeTex, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 1,
      emissive: 0x3a5228, emissiveIntensity: 0.22 }),
      grassSpots.map(p => {
        const sc = 0.5 + Math.pow(rnd(), 1.4) * 0.95;
        const dry = (p.cluster || 0) % 5 === 0; // 同群同色調：偶有乾草群
        return { p: [p.x, -0.03, p.z],
          r: [rr(-0.16, 0.16), rnd() * 6.28, rr(-0.16, 0.16)],
          s: [sc * rr(0.85, 1.3), sc * rr(0.5, 1.02), sc * rr(0.85, 1.3)], // 高度封頂（原最高近 2.8m 尖刺）
          c: dry ? [0xe8dcb0, 0xdcc898][Math.floor(rnd() * 2)]
            : [0xeef2dc, 0xdce8c4, 0xc4d4a4, 0xb4c894, 0xe4e8c8][Math.floor(rnd() * 5)] };
      }));
    densityMeshes.push({ im: grassIm, full: grassSpots.length });
    groundStats.grassClumps = grassSpots.length;
  }

  /* ---------- 程序魔物（GLB 未到/失敗/低畫質/遠距 LOD 時的本體） ---------- */
  function legPair(color, len, thick, spread) {
    return new THREE.Mesh(mergeGeo([-spread, spread].map(lx => ({
      geo: new THREE.CylinderGeometry(thick, thick * 0.72, len, 7),
      p: [lx, -len / 2, 0], c: color }))), vcMat);
  }
  function buildMonsterMesh(kind) {
    const g = new THREE.Group();
    const parts = [], procParts = [];
    let head, legF = null, legB = null, headBaseY = 1;
    if (kind === "boar") {
      const hide = 0x4a3a30, dark = 0x352c25, snout = 0x8a5a52;
      const body = new THREE.Mesh(mergeGeo([
        { geo: new THREE.SphereGeometry(0.72, 15, 12), p: [0, 0.88, -0.08], s: [0.82, 0.82, 1.28], c: hide },
        { geo: new THREE.SphereGeometry(0.55, 13, 10), p: [0, 1.02, 0.42], s: [0.85, 0.9, 0.95], c: 0x56453a },
        ...[-0.55, -0.25, 0.05, 0.35].map((z, i) => ({ // 背鬃
          geo: new THREE.ConeGeometry(0.2, 0.55 - i * 0.05, 6), p: [0, 1.52 - i * 0.04, z], r: [-0.35, 0, 0], c: dark })),
        { geo: new THREE.CylinderGeometry(0.035, 0.05, 0.55, 6), p: [0, 1.05, -1.02], r: [0.8, 0, 0.25], c: dark }
      ]), vcMat);
      head = new THREE.Group(); head.position.set(0, 0.92, 0.88); headBaseY = 0.92;
      head.add(new THREE.Mesh(mergeGeo([
        { geo: new THREE.SphereGeometry(0.42, 13, 11), p: [0, 0, 0.08], s: [0.85, 0.88, 1.05], c: hide },
        { geo: new THREE.CylinderGeometry(0.21, 0.27, 0.42, 10), p: [0, -0.1, 0.52], r: [Math.PI / 2, 0, 0], c: snout },
        { geo: new THREE.ConeGeometry(0.055, 0.44, 7), p: [-0.27, -0.12, 0.5], r: [-0.5, 0, 0.75], c: 0xe8dcc0 },
        { geo: new THREE.ConeGeometry(0.055, 0.44, 7), p: [0.27, -0.12, 0.5], r: [-0.5, 0, -0.75], c: 0xe8dcc0 },
        { geo: new THREE.ConeGeometry(0.13, 0.34, 6), p: [-0.3, 0.4, -0.05], r: [0, 0, 0.5], c: dark },
        { geo: new THREE.ConeGeometry(0.13, 0.34, 6), p: [0.3, 0.4, -0.05], r: [0, 0, -0.5], c: dark },
        { geo: new THREE.SphereGeometry(0.05, 8, 7), p: [-0.24, 0.14, 0.38], c: 0xc0392b },
        { geo: new THREE.SphereGeometry(0.05, 8, 7), p: [0.24, 0.14, 0.38], c: 0xc0392b }
      ]), vcMat));
      legF = legPair(dark, 0.72, 0.11, 0.3); legF.position.set(0, 0.72, 0.52);
      legB = legPair(dark, 0.72, 0.12, 0.32); legB.position.set(0, 0.72, -0.62);
      parts.push(body);
    } else if (kind === "wolf" || kind === "reedwolf") {
      const fur = 0x5a6068, dark = 0x34383e, pale = 0xa9a39b;
      const body = new THREE.Mesh(mergeGeo([
        { geo: new THREE.SphereGeometry(0.6, 15, 12), p: [0, 1.02, -0.12], s: [0.68, 0.74, 1.5], c: fur },
        { geo: new THREE.SphereGeometry(0.5, 13, 10), p: [0, 1.1, 0.5], s: [0.75, 0.85, 0.95], c: 0x6a7078 },
        { geo: new THREE.SphereGeometry(0.42, 12, 9), p: [0, 0.82, 0.1], s: [0.62, 0.55, 1.35], c: pale },
        { geo: new THREE.ConeGeometry(0.24, 1.05, 9), p: [0, 1.08, -1.28], r: [-1.15, 0, 0], s: [1, 1, 0.8], c: dark }
      ]), vcMat);
      head = new THREE.Group(); head.position.set(0, 1.32, 0.95); headBaseY = 1.32;
      head.add(new THREE.Mesh(mergeGeo([
        { geo: new THREE.SphereGeometry(0.34, 13, 11), p: [0, 0, 0.05], s: [0.82, 0.88, 1.1], c: fur },
        { geo: new THREE.ConeGeometry(0.17, 0.62, 9), p: [0, -0.09, 0.55], r: [Math.PI / 2.15, 0, 0], s: [0.85, 1, 0.8], c: 0x4a5058 },
        { geo: new THREE.ConeGeometry(0.11, 0.36, 6), p: [-0.2, 0.38, -0.08], r: [0, 0, 0.32], c: dark },
        { geo: new THREE.ConeGeometry(0.11, 0.36, 6), p: [0.2, 0.38, -0.08], r: [0, 0, -0.32], c: dark },
        { geo: new THREE.SphereGeometry(0.045, 8, 7), p: [-0.17, 0.12, 0.32], c: 0xe8a33d },
        { geo: new THREE.SphereGeometry(0.045, 8, 7), p: [0.17, 0.12, 0.32], c: 0xe8a33d },
        ...[-0.09, 0.09].map(lx => ({ geo: new THREE.ConeGeometry(0.032, 0.2, 6),
          p: [lx, -0.24, 0.72], r: [Math.PI, 0, 0], c: 0xe8dcc0 }))
      ]), vcMat));
      legF = legPair(dark, 0.95, 0.085, 0.24); legF.position.set(0, 0.95, 0.55);
      legB = legPair(dark, 0.95, 0.095, 0.26); legB.position.set(0, 0.95, -0.68);
      parts.push(body);
    } else { // flytrap 食人捕蠅花：藤莖＋基部葉＋上下顎口器（齒列）
      const vine = 0x3a6e44, leaf = 0x2e5a3e, mouth = 0x9a2a3a;
      const body = new THREE.Mesh(mergeGeo([
        { geo: new THREE.CylinderGeometry(0.16, 0.34, 1.7, 9), p: [0, 0.85, 0], r: [0.1, 0, 0.06], c: vine },
        { geo: new THREE.SphereGeometry(0.55, 12, 9), p: [0, 0.28, 0], s: [1.25, 0.55, 1.25], c: leaf },
        ...[0, 1.26, 2.51, 3.77, 5.03].map(a => ({
          geo: new THREE.ConeGeometry(0.42, 1.7, 7),
          p: [Math.cos(a) * 0.95, 0.32, Math.sin(a) * 0.95],
          r: [Math.sin(a) * 1.25, 0, -Math.cos(a) * 1.25], s: [1, 1, 0.42], c: leaf })),
        ...[0.6, 2.4, 4.2].map(a => ({
          geo: new THREE.CylinderGeometry(0.045, 0.07, 1.15, 6),
          p: [Math.cos(a) * 0.42, 1.15, Math.sin(a) * 0.42],
          r: [Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55], c: vine }))
      ]), vcMat);
      head = new THREE.Group(); head.position.set(0.1, 1.95, 0.18); headBaseY = 1.95;
      const jawGeo = upper => mergeGeo([
        { geo: new THREE.SphereGeometry(0.62, 14, 10), p: [0, upper ? 0.13 : -0.13, 0.34],
          s: [0.92, 0.5, 1.18], c: upper ? 0x4a7a4a : 0x3a6e44 },
        { geo: new THREE.SphereGeometry(0.54, 13, 9), p: [0, upper ? 0.02 : -0.02, 0.36],
          s: [0.85, 0.34, 1.1], c: mouth },
        ...[-0.42, -0.21, 0, 0.21, 0.42].map(lx => ({
          geo: new THREE.ConeGeometry(0.045, 0.34, 6),
          p: [lx, upper ? -0.16 : 0.16, 0.98 - Math.abs(lx) * 0.35],
          r: [upper ? Math.PI : 0, 0, 0], c: 0xe8dcc0 })),
        ...[-1, 1].map(sx => ({ geo: new THREE.ConeGeometry(0.04, 0.3, 6),
          p: [sx * 0.52, upper ? -0.1 : 0.1, 0.55], r: [upper ? Math.PI : 0, 0, sx * 0.4], c: 0xe8dcc0 }))
      ]);
      const jawTop = new THREE.Mesh(jawGeo(true), vcMat);
      const jawBot = new THREE.Mesh(jawGeo(false), vcMat);
      jawTop.position.z = -0.3; jawBot.position.z = -0.3;
      head.add(jawTop, jawBot);
      head.userData.jawTop = jawTop; head.userData.jawBot = jawBot;
      parts.push(body);
    }
    const blob = new THREE.Mesh(new THREE.CircleGeometry(kind === "flytrap" ? 1.25 : 0.95, 18),
      new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.3, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03;
    for (const p of parts) { p.castShadow = false; p.receiveShadow = true; g.add(p); procParts.push(p); }
    g.add(head); procParts.push(head);
    if (legF) { g.add(legF, legB); procParts.push(legF, legB); }
    g.add(blob);
    return { group: g, head, legF, legB, procParts, blob, headBaseY };
  }

  /* ---------- 魔物實體與生態數量 ---------- */
  const monsters = [];
  const monsterModelStatus = {};
  const glbTemplates = {};
  const glbTris = {};          // 每種 GLB 三角形數（LOD 預算）
  const glbSpeciesOn = {};     // 物種級 LOD 開關（遲滯，避免邊界閃爍混排）
  const glbSpeciesLastAggro = {}; // 每種最後仇恨時刻（field 時鐘秒）；升級須脫戰滿 2 秒
  let glbLodClock = 0;         // field 累積時鐘（dt 累加，不受牆鐘/暫停影響）
  const GLB_UPGRADE_CALM_SEC = 2;
  let glbLodStats = { visible: 0, tris: 0, species: {} };
  let glbLoadState = "pending"; // pending|loading|done|skipped-low
  function targetCount(zoneId) {
    const pop = ecology.pop[zoneId], base = FIELD_ZONES[zoneId].base;
    const k = pop >= 70 ? 1.3 : pop >= 40 ? 1 : pop >= 20 ? 0.6 : 0.32; // 繁盛多/崩落少
    return Math.max(2, Math.round(base * k));
  }
  function hpSprite(m) {
    const c = document.createElement("canvas"); c.width = 256; c.height = 72;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(2.5, 0.7, 1); sp.position.y = m.kind === "flytrap" ? 3.15 : 2.25;
    sp.renderOrder = 8; sp.visible = false;
    m.hpCanvas = c; m.hpTex = tex;
    return sp;
  }
  function drawHp(m) {
    const g = m.hpCanvas.getContext("2d");
    g.clearRect(0, 0, 256, 72);
    g.font = "700 27px 'Noto Sans TC',sans-serif"; g.textAlign = "center";
    g.shadowColor = "rgba(0,0,0,.85)"; g.shadowBlur = 6;
    g.fillStyle = "#fff"; g.fillText(`${SPECIES[m.kind].name}・${m.zone}區`, 128, 30);
    g.shadowBlur = 0;
    g.fillStyle = "rgba(10,16,26,.72)"; g.fillRect(28, 42, 200, 15);
    const k = Math.max(0, m.hp / m.maxHp);
    g.fillStyle = k > 0.5 ? "#7fd95e" : k > 0.25 ? "#ffd166" : "#e85a4a";
    g.fillRect(30, 44, 196 * k, 11);
    m.hpTex.needsUpdate = true;
  }
  function spawnMonster(zoneId, kind, pos) {
    const spec = SPECIES[kind];
    const mesh = buildMonsterMesh(kind);
    const p = pos || sectorPoint(zoneId, 205, 330, 0.42);
    mesh.group.position.set(p.x, groundHeightAt(p.x, p.z), p.z);
    group.add(mesh.group);
    const m = {
      id: monsters.length, zone: zoneId, kind, spec, mesh,
      pos: mesh.group.position, yaw: rnd() * 6.28,
      hp: spec.hp, maxHp: spec.hp, state: "wander",
      target: null, pauseT: rr(0, 3), phase: rnd() * 6, speedNow: 0,
      aggro: false, atkCd: 0, lungeT: 0, flashT: 0, dyingT: 0,
      respawnT: 0, glb: null, glbVisible: false, scaleIn: 0,
      home: { x: p.x, z: p.z }, trail: rnd() < 0.35 && kind !== "flytrap"
    };
    m.hpBar = hpSprite(m); mesh.group.add(m.hpBar); drawHp(m);
    if (glbTemplates[kind]) attachGlb(m);
    monsters.push(m);
    return m;
  }
  const glbClips = {}; // kind -> AnimationClip[]（有骨骼物種）
  function attachGlb(m) {
    const tpl = glbTemplates[m.kind];
    const clone = glbClips[m.kind]?.length ? skeletonClone(tpl) : tpl.clone(true);
    clone.visible = false;
    m.mesh.group.add(clone);
    m.glb = clone;
    if (glbClips[m.kind]?.length) {
      m.mixer = new THREE.AnimationMixer(clone);
      m.actions = {};
      for (const clip of glbClips[m.kind]) m.actions[clip.name] = m.mixer.clipAction(clip);
      m.curAction = null;
    }
  }
  function playAction(m, name, { once = false, timeScale = 1 } = {}) {
    const a = m.actions?.[name]; if (!a) return;
    if (m.curAction === name && a.isRunning()) { a.timeScale = timeScale; return; }
    const prev = m.curAction ? m.actions[m.curAction] : null;
    a.reset(); a.timeScale = timeScale;
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    a.clampWhenFinished = once; a.fadeIn(0.18); a.play();
    if (prev && prev !== a) prev.fadeOut(0.18);
    m.curAction = name;
  }
  for (const zn of Object.values(FIELD_ZONES)) {
    const n = targetCount(zn.id);
    for (let i = 0; i < n; i++) spawnMonster(zn.id, zn.species[i % zn.species.length]);
  }
  function syncEcology() {
    // 區色調隨 band；魔物數量朝生態目標增減（遠處增減不突兀，近處不憑空消失）
    Object.values(FIELD_ZONES).forEach((zn, i) => {
      const band = bandOf(ecology.pop[zn.id]);
      zoneTintMesh.setColorAt(i, new THREE.Color(
        band.key === "collapsed" ? 0x8c4a3a : band.key === "depleted" ? 0x9a9455 : zn.tint));
    });
    if (zoneTintMesh.instanceColor) zoneTintMesh.instanceColor.needsUpdate = true;
    for (const zn of Object.values(FIELD_ZONES)) {
      const alive = monsters.filter(m => m.zone === zn.id && m.state !== "dead");
      const target = targetCount(zn.id);
      if (alive.length < target) {
        const dead = monsters.find(m => m.zone === zn.id && m.state === "dead");
        if (dead) { dead.respawnT = Math.min(dead.respawnT, 2); }
        else spawnMonster(zn.id, zn.species[alive.length % zn.species.length]);
      } else if (alive.length > target) {
        const far = alive.filter(m => !m.aggro &&
          Math.hypot(m.pos.x - player.pos.x, m.pos.z - player.pos.z) > 55)
          .sort((a, b) => Math.hypot(b.pos.x - player.pos.x, b.pos.z - player.pos.z) -
                          Math.hypot(a.pos.x - player.pos.x, a.pos.z - player.pos.z))[0];
        if (far) { far.state = "dead"; far.respawnT = 9999; far.mesh.group.visible = false; far.aggro = false; }
      }
    }
  }

  /* ---------- SAO 碎裂粒子（多邊形碎片池）＋遷徙粒子＋衝牆塵土 ---------- */
  const SHARD_N = 380;
  const shardMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.16),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95 }), SHARD_N);
  shardMesh.frustumCulled = false; shardMesh.renderOrder = 7;
  fxGroup.add(shardMesh);
  const shards = Array.from({ length: SHARD_N }, () => ({ life: 0, p: new THREE.Vector3(),
    v: new THREE.Vector3(), rot: rnd() * 6.28, spin: rr(-9, 9), s: 1 }));
  let shardIdx = 0;
  function burstShards(x, y, z, n = 38, colors = [0x9fe8ff, 0xffffff, 0x5fc8e8, 0xffd166]) {
    for (let i = 0; i < n; i++) {
      const s = shards[shardIdx], idx = shardIdx;
      shardIdx = (shardIdx + 1) % SHARD_N;
      s.life = rr(0.65, 1.25); s.maxLife = s.life;
      s.p.set(x + rr(-0.5, 0.5), y + rr(-0.4, 0.7), z + rr(-0.5, 0.5));
      const a = rnd() * 6.28, sp = rr(1.2, 4.6);
      s.v.set(Math.cos(a) * sp, rr(1.6, 5.2), Math.sin(a) * sp);
      s.s = rr(0.55, 1.7);
      shardMesh.setColorAt(idx, new THREE.Color(colors[Math.floor(rnd() * colors.length)]));
    }
    if (shardMesh.instanceColor) shardMesh.instanceColor.needsUpdate = true;
  }
  const dotTex = (() => { // 圓形柔邊粒子貼圖（避免方形 Points）
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.55, "rgba(255,255,255,.55)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  })();
  function makePoints(n, size, color, opacity) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({
      size, map: dotTex, vertexColors: true, transparent: true, opacity, depthWrite: false,
      blending: THREE.AdditiveBlending, sizeAttenuation: true }));
    pts.frustumCulled = false; pts.renderOrder = 6;
    fxGroup.add(pts);
    return pts;
  }
  const MIG_N = 720;
  const migPts = makePoints(MIG_N, 0.8, 0xffd98a, 0.78);
  const mig = Array.from({ length: MIG_N }, () => ({ life: 0, t: 0, dur: 6,
    from: null, ctrl: null, to: null, off: 0 }));
  let migIdx = 0;
  const zoneCol = { A: new THREE.Color(0x8fbf6f), B: new THREE.Color(0xffd98a),
    C: new THREE.Color(0x38bdf8), D: new THREE.Color(0xe8a33d), E: new THREE.Color(0xa8e8b0) };
  function spawnMigrationFlow(fromId, toId, n = 90) {
    const a = FIELD_ZONES[fromId], b = FIELD_ZONES[toId];
    if (!a || !b) return 0;
    const mx = (a.dir[0] + b.dir[0]) / 2, mz = (a.dir[1] + b.dir[1]) / 2;
    const ml = Math.hypot(mx, mz) || 1;
    for (let i = 0; i < n; i++) {
      const p = mig[migIdx], idx = migIdx; migIdx = (migIdx + 1) % MIG_N;
      p.life = 1; p.t = -rnd() * 0.45; p.dur = rr(5.5, 8.5); p.off = rr(-7, 7);
      p.from = { x: a.center.x + rr(-26, 26), z: a.center.z + rr(-26, 26) };
      p.to = { x: b.center.x + rr(-26, 26), z: b.center.z + rr(-26, 26) };
      p.ctrl = { x: mx / ml * 322, z: mz / ml * 322 }; // 沿牆外獸道弧線，不穿安全區
      const col = migPts.geometry.attributes.color;
      const c = zoneCol[fromId];
      col.setXYZ(idx, c.r, c.g, c.b);
    }
    migPts.geometry.attributes.color.needsUpdate = true;
    return n;
  }
  function spawnMigration(flows) {
    let total = 0;
    for (const f of flows || []) total += spawnMigrationFlow(f.from, f.to,
      Math.max(36, Math.min(150, Math.round(f.amount * 55))));
    return total;
  }
  const DUST_N = 420;
  const dustPts = makePoints(DUST_N, 1.25, 0xd8c8a8, 0.42);
  const dust = Array.from({ length: DUST_N }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3() }));
  let dustIdx = 0;
  function burstDust(x, y, z, n = 26) {
    for (let i = 0; i < n; i++) {
      const d = dust[dustIdx], idx = dustIdx; dustIdx = (dustIdx + 1) % DUST_N;
      d.life = rr(0.7, 1.6); d.maxLife = d.life;
      d.p.set(x + rr(-1.4, 1.4), y + rr(0, 0.8), z + rr(-1.4, 1.4));
      d.v.set(rr(-2.4, 2.4), rr(0.8, 2.8), rr(-2.4, 2.4));
      dustPts.geometry.attributes.color.setXYZ(idx, 0.85, 0.76, 0.6);
    }
    dustPts.geometry.attributes.color.needsUpdate = true;
  }

  /* ---------- 崩落獸群衝牆（沿獸道衝城門外、撞牆外圍碎裂消散，不進安全圈） ---------- */
  const herd = [];
  {
    const beastGeo = mergeGeo([
      { geo: new THREE.SphereGeometry(0.72, 13, 10), p: [0, 0.95, -0.05], s: [0.8, 0.82, 1.3], c: 0x4a3a30 },
      { geo: new THREE.SphereGeometry(0.42, 11, 9), p: [0, 0.95, 0.92], s: [0.85, 0.88, 1.05], c: 0x3a2e26 },
      { geo: new THREE.CylinderGeometry(0.2, 0.26, 0.4, 9), p: [0, 0.82, 1.38], r: [Math.PI / 2, 0, 0], c: 0x6e4a42 },
      { geo: new THREE.ConeGeometry(0.05, 0.4, 6), p: [-0.26, 0.8, 1.34], r: [-0.5, 0, 0.75], c: 0xe8dcc0 },
      { geo: new THREE.ConeGeometry(0.05, 0.4, 6), p: [0.26, 0.8, 1.34], r: [-0.5, 0, -0.75], c: 0xe8dcc0 },
      ...[[-0.3, 0.5], [0.3, 0.5], [-0.32, -0.6], [0.32, -0.6]].map(([lx, lz]) => ({
        geo: new THREE.CylinderGeometry(0.1, 0.075, 0.78, 7), p: [lx, 0.39, lz], c: 0x2e2620 }))
    ]);
    for (let i = 0; i < 16; i++) {
      const mesh = new THREE.Mesh(beastGeo, vcMat);
      mesh.visible = false; fxGroup.add(mesh);
      herd.push({ mesh, active: false, path: null, seg: 0, t: 0, speed: 10, phase: rnd() * 6, delay: 0 });
    }
  }
  let assault = null; // {zone, until, impacted}
  const assaultCooldown = {};
  function triggerAssault(zoneId, force = false) {
    const now = performance.now();
    if (assault || (!force && (assaultCooldown[zoneId] || 0) > now)) return false;
    assaultCooldown[zoneId] = now + 45000;
    const zn = FIELD_ZONES[zoneId];
    // 衝擊目標：A→西北門 B/C→北門 D→西南門 E→南牆（無門，撞牆外圍）
    const gateAng = { A: -Math.PI * 3 / 4, B: -Math.PI / 2, C: -Math.PI / 2,
      D: Math.PI * 3 / 4, E: Math.PI / 2 }[zoneId];
    const gx = Math.cos(gateAng), gz = Math.sin(gateAng);
    assault = { zone: zoneId, startedAt: now, impacted: 0 };
    herd.forEach((h, i) => {
      const lat = (i % 5 - 2) * 2.6 + rr(-0.8, 0.8);
      const px = -gz, pz = gx;
      h.path = [
        { x: zn.center.x + rr(-18, 18), z: zn.center.z + rr(-18, 18) },
        { x: zn.dir[0] * 238 + px * lat, z: zn.dir[1] * 238 + pz * lat },
        { x: gx * 216 + px * lat * 0.7, z: gz * 216 + pz * lat * 0.7 },
        { x: gx * 192 + px * lat * 0.45, z: gz * 192 + pz * lat * 0.45 },
        { x: gx * (fenceR + 6.5) + px * lat * 0.3, z: gz * (fenceR + 6.5) + pz * lat * 0.3 }
      ];
      h.seg = 0; h.t = 0; h.delay = i * 0.34; h.speed = rr(9.5, 12.5);
      h.active = true; h.mesh.visible = false;
      h.mesh.position.set(h.path[0].x, groundHeightAt(h.path[0].x, h.path[0].z), h.path[0].z);
      h.mesh.scale.setScalar(rr(0.9, 1.22));
    });
    opts.toast(`⚠ ${zoneId} 區崩落——獸群沿獸道衝向城牆外圍！`, 5600);
    opts.notice(`崩落獸群衝擊：${zn.def.name} → 城牆外圍（不進安全圈）`, true);
    return true;
  }
  function onSettle(result) {
    const spawned = spawnMigration(result.flows);
    let assaulted = false;
    if (result.collapsed.length)
      assaulted = triggerAssault(result.collapsed[0], true);
    return { migrationParticles: spawned, assaulted };
  }

  /* ---------- 支線《幼獸》：C 溪谷受傷幼獸（救→跟隨→凜收容 / 不救→留下） ---------- */
  const cubMesh = buildMonsterMesh("wolf");
  cubMesh.group.scale.setScalar(0.46);
  cubMesh.group.position.set(CUB_POS.x, 0.06 + groundHeightAt(CUB_POS.x, CUB_POS.z), CUB_POS.z);
  cubMesh.group.rotation.y = 2.2;
  cubMesh.group.rotation.z = 0.22; // 側臥護傷腿
  { // 傷腿繃帶（白布條）
    const bandage = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.3, 9),
      mat(0xf2efe4, 0.9));
    bandage.position.set(0.24, 0.3, 0.55); bandage.rotation.z = 0.5;
    cubMesh.group.add(bandage);
  }
  const cubMarker = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d");
    g.font = "900 92px sans-serif"; g.textAlign = "center";
    g.shadowColor = "rgba(0,0,0,.8)"; g.shadowBlur = 10;
    g.fillStyle = "#ffd166"; g.fillText("!", 64, 98);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(0.85, 0.85, 1); sp.position.y = 1.75; sp.renderOrder = 8;
    return sp;
  })();
  cubMesh.group.add(cubMarker);
  scene.add(cubMesh.group); // 幼獸獨立於獵區組（跟隨進鎮/收容棚也要顯示）
  const cub = {
    mesh: cubMesh, pos: cubMesh.group.position,
    state: "waiting", // waiting|follow|shelter|left
    phase: 0, whimperT: 2, yaw: 2.2
  };
  function setCubState(state) {
    cub.state = state;
    cubMarker.visible = state === "waiting";
    cubMesh.group.rotation.z = state === "waiting" || state === "left" ? 0.22 : 0;
    if (state === "shelter" && opts.shelterPos) {
      cub.pos.set(opts.shelterPos.x, 0, opts.shelterPos.z);
      cub.yaw = 0.6;
    }
    if (state === "waiting" || state === "left") { // 讀檔/刪檔重置回溪谷原位
      cub.pos.set(CUB_POS.x, 0.06 + groundHeightAt(CUB_POS.x, CUB_POS.z), CUB_POS.z);
      cub.yaw = 2.2;
    }
    return cub.state;
  }

  /* ---------- 共用魔物 GLB 延遲載入（進獵區觸發；流暢跳過；失敗保留程序版） ---------- */
  async function maybeLoadGlbs() {
    if (glbLoadState === "loading" || glbLoadState === "done") return monsterModelStatus;
    if (opts.getQualityMode() === "low") {
      glbLoadState = "skipped-low";
      for (const k of Object.keys(SPECIES))
        monsterModelStatus[k] = "skipped（流暢畫質保留程序版魔物）";
      opts.notice("流暢畫質：跳過魔物共用模型（約 7.3MB），保留程序版魔物");
      return monsterModelStatus;
    }
    glbLoadState = "loading";
    for (const [kind, spec] of Object.entries(SPECIES)) {
      try {
        const loaded = await opts.loadSharedModel(spec.file, spec.height, false);
        glbTemplates[kind] = loaded.group;
        glbTris[kind] = loaded.tris || 0;
        if (loaded.animations?.length) glbClips[kind] = loaded.animations;
        monsterModelStatus[kind] = `ok ${spec.file}（${spec.name}，${loaded.tris} tris）`;
        for (const m of monsters) if (m.kind === kind && !m.glb) attachGlb(m);
      } catch (e) {
        monsterModelStatus[kind] = "失敗（保留程序版魔物）：" + e.message;
      }
    }
    await loadBudHares();
    glbLoadState = "done";
    const ok = Object.values(monsterModelStatus).filter(s => s.startsWith("ok")).length;
    opts.notice(`魔物共用模型載入 ${ok}/${Object.keys(SPECIES).length} 種` +
      (ok < Object.keys(SPECIES).length ? "，其餘保留程序版魔物" : "（同種統一外觀 LOD）"));
    return monsterModelStatus;
  }

  /* 芽角兔（creature-library kit 試接包，ACL L3 未正式核定，標註見 CREDITS.md）：
     C 溪谷非敵對環境獸，不進戰鬥表/無掉落；相對路徑 import 不複製 GLB。
     41,735 tris/隻 ×2，獨立於魔物 LOD 預算、玩家 80m 外不更新。 */
  let budHares = null, budHareStatus = "pending";
  async function loadBudHares() {
    try {
      const kit = await import("../../creature-library/kit/install.mjs");
      budHares = await kit.attach({ scene, x: 208, z: -168, yaw: 2.4, count: 2, respawn: 12,
        ground: (x, z) => groundHeightAt(x, z),
        clear: (x, z) => Math.hypot(x - CUB_POS.x, z - CUB_POS.z) > 6 });
      budHareStatus = "ok kit attach x2 @C溪谷";
    } catch (e) { budHareStatus = "失敗（略過芽角兔）：" + e.message; }
    monsterModelStatus.budhare = budHareStatus;
    return budHareStatus;
  }
  /* ---------- 戰鬥 ---------- */
  function nearestMonster(x, z, reach, fx, fz) {
    let best = null, bestD = reach;
    for (const m of monsters) {
      if (m.state === "dead" || m.state === "dying") continue;
      const dx = m.pos.x - x, dz = m.pos.z - z;
      const d = Math.hypot(dx, dz);
      const bodyR = m.kind === "flytrap" ? 0.9 : 0.75;
      if (d < reach + bodyR && d < bestD + bodyR &&
          (d < 1.2 || (dx * fx + dz * fz) / Math.max(0.001, d) > 0.25)) {
        best = m; bestD = d;
      }
    }
    return best;
  }
  function hitMonster(m, dmg, fromX, fromZ) {
    if (!m || m.state === "dead" || m.state === "dying") return { killed: false, hp: 0 };
    m.hp -= dmg; m.aggro = true; m.flashT = 0.22;
    opts.floater(m.pos.x, m.kind === "flytrap" ? 3.2 : 2.35, m.pos.z, String(dmg));
    if (m.kind !== "flytrap") { // 擊退（捕蠅花 rooted 不退）
      const dx = m.pos.x - fromX, dz = m.pos.z - fromZ, d = Math.max(0.4, Math.hypot(dx, dz));
      m.pos.x += dx / d * 0.55; m.pos.z += dz / d * 0.55;
    }
    drawHp(m); m.hpBar.visible = false; // 血條改 DOM 跟隨（main）
    if (m.hp <= 0) {
      m.state = "dying"; m.dyingT = 0.62; m.aggro = false;
      burstShards(m.pos.x, 1.1, m.pos.z, 44);
      opts.floater(m.pos.x, 3.1, m.pos.z, "擊破！", "#7fd95e");
      opts.onKill(m);
      return { killed: true, hp: 0 };
    }
    return { killed: false, hp: m.hp };
  }

  /* ---------- 每幀更新 ---------- */
  let lodT = 0, ambientMigT = 0;
  function agitation(zoneId) { // 崩落躁動：速度/警戒/傷害上升
    const pop = ecology.pop[zoneId];
    return pop < 20 ? 1.45 : pop < 40 ? 1.18 : 1;
  }
  function moveMonster(m, tx, tz, speed, dt) {
    const dx = tx - m.pos.x, dz = tz - m.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.05) { m.speedNow = 0; return d; }
    const step = Math.min(d, speed * dt);
    m.pos.x += dx / d * step; m.pos.z += dz / d * step;
    const targetYaw = Math.atan2(dx, dz);
    let dy = targetYaw - m.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    m.yaw += dy * Math.min(1, dt * 6);
    m.speedNow = speed;
    // 避開地貌碰撞體＋不進安全區＋活動範圍
    for (const c of fieldColliders) {
      const cx = m.pos.x - c.x, cz = m.pos.z - c.z, min = c.r + 0.55;
      const d2 = cx * cx + cz * cz;
      if (d2 > 0.0001 && d2 < min * min) {
        const cd = Math.sqrt(d2);
        m.pos.x = c.x + cx / cd * min; m.pos.z = c.z + cz / cd * min;
      }
    }
    const r = Math.hypot(m.pos.x, m.pos.z);
    if (r < fenceR + 6) { m.pos.x *= (fenceR + 6) / r; m.pos.z *= (fenceR + 6) / r; }
    if (r > 342) { m.pos.x *= 342 / r; m.pos.z *= 342 / r; }
    return d;
  }
  function updateMonster(m, dt, now) {
    const distP = Math.hypot(player.pos.x - m.pos.x, player.pos.z - m.pos.z);
    if (m.state === "dead") {
      if (m.respawnT < 9000) {
        m.respawnT -= dt;
        if (m.respawnT <= 0) {
          const alive = monsters.filter(o => o.zone === m.zone && o.state !== "dead").length;
          if (alive < targetCount(m.zone)) {
            const p = sectorPoint(m.zone, 230, 332, 0.42);
            m.pos.set(p.x, groundHeightAt(p.x, p.z), p.z); m.home = { x: p.x, z: p.z };
            m.hp = m.maxHp; m.state = "wander"; m.aggro = false; m.scaleIn = 0;
            m.mesh.group.visible = true; m.mesh.group.scale.setScalar(0.01);
            drawHp(m); m.hpBar.visible = false;
          } else m.respawnT = 12;
        }
      }
      return;
    }
    if (m.state === "dying") {
      if (m.mixer && m.glbVisible && m.actions.death) { playAction(m, "death", { once: true }); m.mixer.update(dt); }
      m.dyingT -= dt;
      const k = Math.max(0.01, m.dyingT / 0.62);
      m.mesh.group.scale.setScalar(k);
      m.pos.y = groundHeightAt(m.pos.x, m.pos.z) - (1 - k) * 0.5;
      if (m.dyingT <= 0) {
        m.state = "dead"; m.respawnT = rr(40, 75);
        m.mesh.group.visible = false; m.pos.y = groundHeightAt(m.pos.x, m.pos.z);
        m.mesh.group.scale.setScalar(1);
      }
      return;
    }
    if (distP > 118 && !m.aggro) { m.mesh.group.visible = false; return; }
    m.mesh.group.visible = group.visible;
    m.mesh.blob.visible = distP < 52; // 假陰影近距才畫，省獵區 draw call
    if (m.scaleIn < 1) {
      m.scaleIn = Math.min(1, m.scaleIn + dt * 1.6);
      m.mesh.group.scale.setScalar(Math.max(0.01, m.scaleIn));
    }
    const pop = ecology.pop[m.zone], agit = agitation(m.zone);
    const playerInField = Math.hypot(player.pos.x, player.pos.z) > fenceR + 4;
    if (!m.aggro && playerInField && distP < m.spec.aggro * agit) m.aggro = true;
    if (m.aggro && (!playerInField || distP > 46)) m.aggro = false; // 安全區不追入、脫戰回巡邏
    m.atkCd -= dt; m.flashT = Math.max(0, m.flashT - dt);
    m.lungeT = Math.max(0, m.lungeT - dt);
    const rooted = m.kind === "flytrap";
    if (m.aggro) {
      m.hpBar.visible = false;
      const yawP = Math.atan2(player.pos.x - m.pos.x, player.pos.z - m.pos.z);
      if (rooted) {
        m.yaw = yawP; m.speedNow = 0;
      } else if (distP > m.spec.range * 0.82) {
        moveMonster(m, player.pos.x, player.pos.z, m.spec.chase * agit, dt);
      } else {
        m.yaw = yawP; m.speedNow = 0;
      }
      if (distP < m.spec.range && m.atkCd <= 0 && playerInField) {
        m.atkCd = rooted ? 1.7 : 1.35;
        m.lungeT = 0.34;
        const dmg = Math.round(m.spec.dmg * (pop < 20 ? 1.25 : 1) * rr(0.85, 1.15));
        opts.onPlayerHit(dmg, m);
      }
    } else {
      m.hpBar.visible = false;
      if (rooted) { m.speedNow = 0; }
      else if (m.pauseT > 0) { m.pauseT -= dt; m.speedNow = 0; }
      else {
        if (!m.target) {
          if (m.trail) { // 沿獸道移動：目標取區軸線上的點
            const zn = FIELD_ZONES[m.zone], r = rr(205, 325);
            m.target = { x: zn.dir[0] * r + rr(-4, 4), z: zn.dir[1] * r + rr(-4, 4) };
          } else m.target = sectorPoint(m.zone, 198, 332, 0.42);
        }
        const d = moveMonster(m, m.target.x, m.target.z,
          m.spec.speed * agit * (pop >= 70 ? 0.85 : 1), dt);
        if (d < 1.6) { m.target = null; m.pauseT = rr(1.5, 5); }
      }
    }
    // 動畫：步態擺腿/頭部/捕蠅花咬合/受擊閃縮
    m.phase += dt * (m.speedNow > 0.1 ? m.speedNow * 2.6 : 1.4);
    const swing = m.speedNow > 0.1 ? 0.62 : 0.04;
    if (m.mesh.legF) {
      m.mesh.legF.rotation.x = Math.sin(m.phase) * swing;
      m.mesh.legB.rotation.x = -Math.sin(m.phase) * swing;
    }
    const lunge = m.lungeT > 0 ? Math.sin((0.34 - m.lungeT) / 0.34 * Math.PI) : 0;
    if (rooted) {
      const chomp = m.aggro ? (0.5 + Math.sin(now / 260) * 0.5) : (0.5 + Math.sin(now / 1400 + m.phase) * 0.28);
      m.mesh.head.rotation.x = 0.32 + lunge * 0.55;
      m.mesh.head.position.y = m.mesh.headBaseY + Math.sin(now / 900 + m.phase) * 0.07 - lunge * 0.22;
      m.mesh.head.userData.jawTop.rotation.x = -0.18 - chomp * 0.5 + lunge * 0.65;
      m.mesh.head.userData.jawBot.rotation.x = 0.18 + chomp * 0.5 - lunge * 0.65;
    } else {
      m.mesh.head.rotation.x = (m.aggro ? -0.12 : Math.sin(m.phase * 0.6) * 0.14) + lunge * 0.5;
      m.mesh.head.position.y = m.mesh.headBaseY + (m.speedNow > 0.1 ? Math.abs(Math.sin(m.phase)) * 0.05 : 0);
      m.mesh.head.position.z = (m.kind === "boar" ? 0.88 : 0.95) + lunge * 0.42;
    }
    if (m.mixer && m.glbVisible) { // 有骨骼 GLB：依狀態切 clip，速度對齊不打滑基準
      if (m.flashT > 0.14 && m.actions.hit) playAction(m, "hit", { once: true });
      else if (m.lungeT > 0 && m.actions.bite) playAction(m, "bite", { once: true });
      else if (m.speedNow > 2.6) playAction(m, "run", { timeScale: m.speedNow / 4.018 });
      else if (m.speedNow > 0.15) playAction(m, "walk", { timeScale: Math.max(0.6, m.speedNow / 0.864) });
      else if (m.aggro && m.actions.growl && m.pauseT <= 0) playAction(m, "idle");
      else playAction(m, "idle");
      m.mixer.update(dt);
    }
    m.pos.y = groundHeightAt(m.pos.x, m.pos.z); // 腳步貼合微地形（與玩家共用）
    m.mesh.group.rotation.y = m.yaw;
    m.mesh.group.rotation.z = m.flashT > 0 ? Math.sin(now / 24) * 0.06 : 0;
    const squash = m.flashT > 0 ? 1 + Math.sin(m.flashT / 0.22 * Math.PI) * 0.07 : 1;
    if (m.scaleIn >= 1) m.mesh.group.scale.set(squash, 2 - squash > 0 ? 1 / squash : 1, squash);
  }
  function update(dt, now) {
    const playerR = Math.hypot(player.pos.x, player.pos.z);
    group.visible = playerR > 145; // 廣場視角不付獵區 draw call；近城牆/野外才顯示
    if (waterTex) waterTex.offset.y -= dt * 0.55;
    for (const m of monsters) updateMonster(m, dt, now);
    if (budHares && Math.hypot(player.pos.x - 208, player.pos.z + 168) < 80)
      budHares.update(dt, player.pos);
    // 魔物間簡單分離（避免重疊成一團）
    for (let i = 0; i < monsters.length; i++) {
      const a = monsters[i];
      if (a.state === "dead" || a.state === "dying") continue;
      for (let j = i + 1; j < monsters.length; j++) {
        const b = monsters[j];
        if (b.state === "dead" || b.state === "dying") continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 0.01 && d2 < 3.6) {
          const d = Math.sqrt(d2), push = (1.9 - d) * 0.5 * dt * 3;
          if (a.kind !== "flytrap") { a.pos.x -= dx / d * push; a.pos.z -= dz / d * push; }
          if (b.kind !== "flytrap") { b.pos.x += dx / d * push; b.pos.z += dz / d * push; }
        }
      }
    }
    // GLB LOD（物種級一致性，2026-12-25 修「追逐中 GLB 與程序版並排」）：
    // 舊版只顯示最近 2 隻 GLB，第 3 隻同種追逐者是程序卡通版——外觀不一致。
    // 新版以物種為單位：某種被觸發（任一成員 42m 內或追逐中）後，該種在
    // 跟隨半徑 60m 內全員共用已載入 GLB 複製顯示（clone 共享幾何/材質）；
    // 三角形預算（精細 130 萬／均衡 75 萬）不足時整種退程序版，絕不混排；
    // 追逐中的物種優先配額（排序在前先佔預算），但仍受預算上限
    // （2026-12-26 維護者回報均衡追逐約 200 萬 tris/幀後修正，原不受截斷）。
    // GLB 載入失敗/未到/流暢畫質：該種全員程序版（一致）。遲滯：開啟後
    // 最近成員退到 55m 外才關閉，避免邊界反覆切換。
    // 升級遲滯（2026-12-26 維護者回報均衡五豬打到剩三隻突然變寫實）：
    // 程序→GLB 升級須該種脫戰滿 2 秒，戰鬥中擊殺減員使成本落入預算
    // 不觸發跳變（GLB 剛載入/畫質調高同理）；待升級物種先預留配額，
    // 避免其他物種在戰鬥中搶額升級、脫戰後反而無額可用。降級
    // （GLB→程序）維持即時以守預算硬上限，但配額先保留已開啟物種，
    // 只有已開啟總成本本身超預算（新成員進入 60m/畫質調低）才降級，
    // 且先降非仇恨、較遠者，把戰鬥中跳變壓到預算不得不守的情況。
    glbLodClock += dt;
    for (const m of monsters)
      if (m.aggro && m.state !== "dead" && m.state !== "dying")
        glbSpeciesLastAggro[m.kind] = glbLodClock;
    lodT -= dt;
    if (lodT <= 0) {
      lodT = 0.25;
      const ql = opts.getQualityLevel();
      const budget = ql === "low" ? 0 : ql === "medium" ? 750000 : 1300000;
      const groups = Object.keys(SPECIES).map(kind => {
        const members = monsters
          .filter(m => m.kind === kind && m.state !== "dead" && m.state !== "dying")
          .map(m => ({ m, d: Math.hypot(m.pos.x - player.pos.x, m.pos.z - player.pos.z) }));
        const near = members.filter(o => o.d < 60);
        const calmFor = glbLodClock - (glbSpeciesLastAggro[kind] ?? -Infinity);
        return { kind, members, near,
          nearest: members.length ? Math.min(...members.map(o => o.d)) : 1e9,
          aggro: members.some(o => o.m.aggro),
          nearAggro: near.some(o => o.m.aggro),
          wasOn: !!glbSpeciesOn[kind],
          calmFor,
          cost: (glbTris[kind] || 0) * near.length,
          hasGlb: !!glbTemplates[kind] && near.every(o => o.m.glb) };
      }).filter(g => g.near.length &&
        (g.aggro || g.nearest < 42 || (glbSpeciesOn[g.kind] && g.nearest < 55)));
      // 配額順序：已開啟保留（防無謂降級跳變）→ 待升級預留 → 可升級。
      // 待升級＝尚未開啟且（近距仇恨中或脫戰未滿 2 秒）。
      for (const g of groups) {
        g.pending = !g.wasOn && (g.nearAggro || g.calmFor < GLB_UPGRADE_CALM_SEC);
        g.rank = g.wasOn ? 0 : g.pending ? 1 : 2;
        g.on = false; g.reserved = false;
      }
      groups.sort((a, b) => (a.rank - b.rank) || (b.aggro - a.aggro) ||
        (a.nearest - b.nearest));
      let usedTris = 0, reservedTris = 0;
      const show = new Set();
      for (const g of groups) {
        if (!g.hasGlb || budget <= 0) continue;
        if (usedTris + reservedTris + g.cost > budget) continue; // 降級/維持程序版，即時守上限
        if (g.pending) { g.reserved = true; reservedTris += g.cost; continue; }
        g.on = true; usedTris += g.cost;
        for (const o of g.near) show.add(o.m);
      }
      for (const g of groups) glbSpeciesOn[g.kind] = g.on;
      for (const kind of Object.keys(SPECIES))
        if (!groups.some(g => g.kind === kind)) glbSpeciesOn[kind] = false;
      for (const m of monsters) {
        const use = show.has(m);
        if (use !== m.glbVisible) {
          m.glbVisible = use;
          if (m.glb) m.glb.visible = use;
          for (const p of m.mesh.procParts) p.visible = !use;
        }
      }
      glbLodStats = { visible: show.size, tris: usedTris, reservedTris, budget,
        upgradeCalmSec: GLB_UPGRADE_CALM_SEC,
        species: Object.fromEntries(Object.keys(SPECIES).map(k => {
          const g = groups.find(o => o.kind === k);
          return [k, { on: !!glbSpeciesOn[k],
                pendingUpgrade: !!(g && g.pending && g.hasGlb && budget > 0),
                reserved: !!(g && g.reserved),
                near: g ? g.near.length : 0,
                nearAggro: !!(g && g.nearAggro),
                calmFor: g && isFinite(g.calmFor) ? +g.calmFor.toFixed(2) : null,
                cost: g ? g.cost : 0,
                glb: monsters.filter(m => m.kind === k && m.glbVisible).length,
                alive: monsters.filter(m => m.kind === k &&
                  m.state !== "dead" && m.state !== "dying").length }];
        })) };
    }
    // 銀背水鹿：飲水低頭、玩家靠近沿溪退開
    for (const d of deer) {
      d.phase += dt;
      const distP = Math.hypot(player.pos.x - d.group.position.x, player.pos.z - d.group.position.z);
      if (distP < 11 && d.flee <= 0) d.flee = 2.6;
      if (d.flee > 0) {
        d.flee -= dt;
        const away = Math.atan2(d.group.position.x - player.pos.x, d.group.position.z - player.pos.z);
        d.yaw = away;
        d.group.position.x += Math.sin(away) * 5.2 * dt;
        d.group.position.z += Math.cos(away) * 5.2 * dt;
        d.head.rotation.x = -0.25;
        d.group.position.y = groundHeightAt(d.group.position.x, d.group.position.z)
          + Math.abs(Math.sin(d.phase * 9)) * 0.16;
      } else {
        d.group.position.y = groundHeightAt(d.group.position.x, d.group.position.z);
        d.head.rotation.x = 0.55 + Math.sin(d.phase * 0.55) * 0.5; // 低頭飲水/抬頭警戒
        // 緩慢回棲地
        d.group.position.x += (d.home.x - d.group.position.x) * dt * 0.14;
        d.group.position.z += (d.home.z - d.group.position.z) * dt * 0.14;
      }
      d.group.rotation.y = d.yaw;
    }
    // 幼獸
    {
      cub.phase += dt;
      const distP = Math.hypot(player.pos.x - cub.pos.x, player.pos.z - cub.pos.z);
      if (cub.state === "waiting" || cub.state === "left") {
        cubMesh.head.rotation.x = 0.35 + Math.sin(cub.phase * 1.3) * 0.12;
        cub.whimperT -= dt;
        if (cub.whimperT <= 0) {
          cub.whimperT = rr(4.5, 7.5);
          if (distP < 30 && group.visible) opts.floater(cub.pos.x, 1.5, cub.pos.z, "嗚…", "#ffd9a8");
        }
        cubMarker.position.y = 1.75 + Math.sin(cub.phase * 2.4) * 0.12;
      } else if (cub.state === "follow") {
        if (distP > 42) { // 傳送/疾跑跟丟時回到玩家身後（demo 便利，明示於 PR）
          cub.pos.set(player.pos.x - Math.sin(player.yaw) * 3, 0,
            player.pos.z - Math.cos(player.yaw) * 3);
        } else if (distP > 3.2) {
          const a = Math.atan2(player.pos.x - cub.pos.x, player.pos.z - cub.pos.z);
          cub.yaw = a;
          const sp = Math.min(6.4, 2.2 + distP * 0.55);
          cub.pos.x += Math.sin(a) * sp * dt;
          cub.pos.z += Math.cos(a) * sp * dt;
          cub.pos.y = groundHeightAt(cub.pos.x, cub.pos.z) + Math.abs(Math.sin(cub.phase * 10)) * 0.07; // 跛行小跳
          if (cubMesh.legF) {
            cubMesh.legF.rotation.x = Math.sin(cub.phase * 10) * 0.55;
            cubMesh.legB.rotation.x = -Math.sin(cub.phase * 10) * 0.55;
          }
        } else {
          cub.pos.y = groundHeightAt(cub.pos.x, cub.pos.z);
          cub.yaw = player.yaw;
          if (cubMesh.legF) cubMesh.legF.rotation.x = cubMesh.legB.rotation.x = 0;
        }
        cubMesh.group.rotation.y = cub.yaw;
        cubMesh.head.rotation.x = Math.sin(cub.phase * 2) * 0.1;
      } else if (cub.state === "shelter") {
        cubMesh.group.rotation.y = cub.yaw + Math.sin(cub.phase * 0.4) * 0.3;
        cubMesh.head.rotation.x = 0.28 + Math.sin(cub.phase * 0.8) * 0.16;
        cub.pos.y = groundHeightAt(cub.pos.x, cub.pos.z);
      }
    }
    // 碎片粒子
    {
      let anyShard = false;
      shards.forEach((s, i) => {
        if (s.life > 0) {
          anyShard = true;
          s.life -= dt;
          s.v.y -= 7.5 * dt;
          s.p.addScaledVector(s.v, dt);
          if (s.p.y < 0.08) { s.p.y = 0.08; s.v.y *= -0.35; }
          s.rot += s.spin * dt;
          const k = Math.max(0.001, s.life / (s.maxLife || 1));
          dummy.position.copy(s.p);
          dummy.rotation.set(s.rot, s.rot * 1.3, s.rot * 0.7);
          dummy.scale.setScalar(s.s * k);
        } else {
          dummy.position.set(0, -50, 0); dummy.scale.setScalar(0.001); dummy.rotation.set(0, 0, 0);
        }
        dummy.updateMatrix(); shardMesh.setMatrixAt(i, dummy.matrix);
      });
      shardMesh.visible = anyShard;
      shardMesh.instanceMatrix.needsUpdate = true;
    }
    // 遷徙粒子（沿牆外弧線）＋崩落區環境遷徙涓流
    {
      ambientMigT -= dt;
      if (ambientMigT <= 0) {
        ambientMigT = 1.4;
        for (const zn of Object.values(FIELD_ZONES))
          if (ecology.pop[zn.id] < 25 && zn.def.adjacent.length)
            spawnMigrationFlow(zn.id, zn.def.adjacent[0], 7);
      }
      const posAttr = migPts.geometry.attributes.position;
      let anyMig = false;
      mig.forEach((p, i) => {
        if (p.life > 0) {
          p.t += dt / p.dur;
          if (p.t >= 1) { p.life = 0; posAttr.setXYZ(i, 0, -50, 0); return; }
          if (p.t < 0) { posAttr.setXYZ(i, 0, -50, 0); return; }
          anyMig = true;
          const t = p.t, u = 1 - t;
          const x = u * u * p.from.x + 2 * u * t * p.ctrl.x + t * t * p.to.x;
          const z = u * u * p.from.z + 2 * u * t * p.ctrl.z + t * t * p.to.z;
          const y = 1.3 + Math.sin(t * Math.PI) * 3.4 + Math.sin(now / 300 + i) * 0.5;
          posAttr.setXYZ(i, x + p.off * Math.sin(t * 6.28), y, z + p.off * Math.cos(t * 6.28));
        } else posAttr.setXYZ(i, 0, -50, 0);
      });
      migPts.visible = anyMig;
      posAttr.needsUpdate = true;
    }
    // 衝牆塵土
    {
      const posAttr = dustPts.geometry.attributes.position;
      let anyDust = false;
      dust.forEach((d, i) => {
        if (d.life > 0) {
          anyDust = true;
          d.life -= dt;
          d.v.y -= 1.8 * dt;
          d.p.addScaledVector(d.v, dt);
          if (d.p.y < 0.1) d.p.y = 0.1;
          posAttr.setXYZ(i, d.p.x, d.p.y, d.p.z);
        } else posAttr.setXYZ(i, 0, -50, 0);
      });
      dustPts.visible = anyDust;
      posAttr.needsUpdate = true;
    }
    // 崩落獸群衝牆
    if (assault) {
      let allDone = true;
      for (const h of herd) {
        if (!h.active) continue;
        allDone = false;
        if (h.delay > 0) { h.delay -= dt; continue; }
        h.mesh.visible = true;
        const from = h.path[h.seg], to = h.path[h.seg + 1];
        if (!to) { h.active = false; h.mesh.visible = false; continue; }
        const segLen = Math.hypot(to.x - from.x, to.z - from.z);
        h.t += h.speed * dt / Math.max(1, segLen);
        h.phase += dt * 11;
        if (h.t >= 1) {
          h.seg++; h.t = 0;
          if (h.seg >= h.path.length - 1) { // 撞牆外圍：碎裂消散，不進安全區
            const end = h.path[h.path.length - 1];
            burstShards(end.x, 1.1, end.z, 30, [0x9fe8ff, 0xffffff, 0xd8c8a8]);
            burstDust(end.x, 0.4, end.z, 30);
            h.active = false; h.mesh.visible = false;
            assault.impacted++;
            if (assault.impacted === 1)
              opts.toast("獸群撞上城牆外圍，碎裂消散——安全圈未被突破", 4800);
            continue;
          }
        }
        const a = h.path[h.seg], b = h.path[h.seg + 1];
        const x = a.x + (b.x - a.x) * h.t, z = a.z + (b.z - a.z) * h.t;
        h.mesh.position.set(x, groundHeightAt(x, z) + Math.abs(Math.sin(h.phase)) * 0.22, z);
        h.mesh.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
        if (rnd() < dt * 6) burstDust(x, 0.25, z, 2);
      }
      if (allDone) assault = null;
    }
  }
  function zoneAt(x, z) {
    const r = Math.hypot(x, z);
    if (r <= fenceR + 4) return null;
    const ang = Math.atan2(z, x);
    let best = null, bestD = 1e9;
    for (const zn of Object.values(FIELD_ZONES)) {
      let d = Math.abs(ang - zn.ang);
      if (d > Math.PI) d = Math.PI * 2 - d;
      if (d < bestD) { bestD = d; best = zn; }
    }
    return best;
  }
  function tension() {
    if (assault) return 1;
    const zn = zoneAt(player.pos.x, player.pos.z);
    if (!zn) return Object.values(FIELD_ZONES).some(z => ecology.pop[z.id] < 20) ? 0.55 : 0;
    const pop = ecology.pop[zn.id];
    return pop < 20 ? 1 : pop < 40 ? 0.55 : 0.22;
  }
  function setQuality(level) {
    const k = level === "low" ? 0.45 : level === "medium" ? 0.75 : 1;
    for (const d of densityMeshes) if (d.im) d.im.count = Math.floor(d.full * k);
  }
  function reset() {
    assault = null;
    for (const h of herd) { h.active = false; h.mesh.visible = false; }
    for (const m of monsters) {
      m.hp = m.maxHp; m.aggro = false; m.hpBar.visible = false;
      if (m.state === "dead" || m.state === "dying") {
        m.state = "wander"; m.mesh.group.visible = true; m.mesh.group.scale.setScalar(1);
      }
      drawHp(m);
    }
    syncEcology();
  }
  syncEcology();
  return {
    group, monsters, cub, deer, monsterModelStatus, get budHareStatus() { return budHareStatus; }, groundStats, groundHeightAt,
    get glbLoadState() { return glbLoadState; },
    get assaultActive() { return !!assault; },
    get assaultZone() { return assault ? assault.zone : null; },
    update, syncEcology, onSettle, triggerAssault, spawnMigration, spawnMigrationFlow,
    nearestMonster, hitMonster, maybeLoadGlbs, setCubState, zoneAt, tension,
    setQuality, reset, burstShards, targetCount,
    stats() {
      const byZone = {};
      for (const zn of Object.values(FIELD_ZONES))
        byZone[zn.id] = {
          alive: monsters.filter(m => m.zone === zn.id && m.state !== "dead" && m.state !== "dying").length,
          target: targetCount(zn.id), pop: +ecology.pop[zn.id].toFixed(1)
        };
      return { byZone, total: monsters.length, fieldColliders: fieldColliders.length,
        glbVisible: monsters.filter(m => m.glbVisible).length, glbLod: glbLodStats,
        ground: groundStats,
        assault: assault ? assault.zone : null, cubState: cub.state };
    }
  };
}
