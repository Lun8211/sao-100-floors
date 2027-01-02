/**
 * 第 55 層 — 野外擴充（2026-12-31）：真的擴大土地
 * 南：松林狼群＋伐木營（z 36→150，南牆缺口出城）；北：無名村實體化
 * （z -76→-140，經東西門繞城北上）。可達邊界 clamp 在 loop.js 同步擴大。
 * 效能：松樹/岩石/藥草 InstancedMesh 合批、靜態件 merged buckets、
 * 南北區 group 距離剔除（>175m 隱藏）、採集點定時重生。
 * 新怪 4 種（wild-monsters rig）：灰狼群/冰元素（遠程冰彈）/禿鷹/凍骨將軍。
 */
let kernel;
export const WILD_ZONES55 = [
  { id: "south-pine", name: "南松林 · 伐木營", x: 0, z: 105, r: 52 },
  { id: "north-village", name: "北無名村", x: 0, z: -108, r: 46 },
];
const gatherNodes = [];   // {mat,x,z,readyAt,mesh,index}
let southGroup, northGroup, projectiles = [], cullTick = 0;

function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}
function sign(x, y, z, ry, title, sub, w) {
  const m = new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(w, w * 0.31, 0.12),
    kernel.std({ map: kernel.signTex(title, sub), roughness: .55 }));
  m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true;
  kernel.scene.add(m);
  kernel.cyl("darkWood", x - Math.cos(ry) * w * 0.38, y / 2, z + Math.sin(ry) * w * 0.38, .09, .11, y, 8);
  kernel.cyl("darkWood", x + Math.cos(ry) * w * 0.38, y / 2, z - Math.sin(ry) * w * 0.38, .09, .11, y, 8);
  return m;
}
function cabin(x, z, ry, w, d, h, matWall, matRoof) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const L = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  let [wx, wz] = L(0, 0);
  kernel.box(matWall, wx, h / 2, wz, w, h, d, { ry });
  kernel.put(matRoof, kernel.prismGeo(w + 0.9, h * 0.55, d + 0.9), wx, h, wz, { ry });
  kernel.box("darkWood", wx, 0.25, wz, w + 0.4, 0.5, d + 0.4, { ry });       // 地基
  let [dx, dz] = L(0, d / 2 + 0.06);
  kernel.box("darkWood", dx, 1.05, dz, 1.1, 2.1, 0.12, { ry });             // 門
  [-w / 4, w / 4].forEach(off => {
    const [px, pz] = L(off, d / 2 + 0.05);
    kernel.box("winLit", px, h * 0.58, pz, 0.9, 0.9, 0.1, { ry });          // 窗
    kernel.box("darkWood", px, h * 0.58 + 0.55, pz, 1.1, 0.12, 0.16, { ry });
  });
  const [cx2, cz2] = L(w / 4, -d / 4);
  kernel.box("stone", cx2, h + h * 0.4, cz2, 0.6, h * 0.8, 0.6, { ry });    // 煙囪
  kernel.solid(x, z, Math.abs(w * c) + Math.abs(d * s), Math.abs(w * s) + Math.abs(d * c), 0, h + 1);
}
function stall(x, z, ry, title) {
  const c = Math.cos(ry), s = Math.sin(ry);
  const L = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  let [tx, tz] = L(0, 0);
  kernel.box("wood", tx, 0.95, tz, 3.4, 0.16, 1.5, { ry });                 // 檯面
  kernel.box("darkWood", tx, 0.45, tz, 3.2, 0.8, 1.3, { ry });
  [[-1.55, -0.6], [1.55, -0.6], [-1.55, 0.6], [1.55, 0.6]].forEach(([lx, lz]) => {
    const [px, pz] = L(lx, lz);
    kernel.cyl("darkWood", px, 1.55, pz, .07, .08, 3.1, 8);
  });
  kernel.put("canvas", kernel.prismGeo(4.0, 0.85, 2.3), tx, 3.05, tz, { ry }); // 棚頂
  // 貨品：結晶/乾糧包/木桶
  [[-1.1, 0x7df2c8], [-0.35, 0xffd75e], [0.45, 0x9fd4f0]].forEach(([off, col]) => {
    const [px, pz] = L(off, 0.25);
    const m = new kernel.THREE.Mesh(new kernel.THREE.OctahedronGeometry(0.2, 0),
      kernel.std({ color: col, emissive: col, emissiveIntensity: .55, roughness: .15 }));
    m.position.set(px, 1.28, pz); m.scale.set(1, 1.6, 1); kernel.scene.add(m);
  });
  const [bx, bz] = L(1.25, 0.2);
  kernel.cyl("wood", bx, 1.3, bz, .3, .34, .55, 12);
  sign(x - s * 0, 3.9, z, ry, title, "交易 · 素材收購", 3.2);
  kernel.solid(x, z, 3.6, 1.8, 0, 1.6);
}
/* 簡化人物（營長/村長）：膠囊身＋頭＋帽＋圍巾，站攤位後 */
function figure(x, z, ry, coat, hat) {
  const g = new kernel.THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
  const p = new kernel.Part();
  p.cap(coat, 0, 0.95, 0, 0.34, 0.62, { sx: 0.9 });
  p.sph(0xe8c8a8, 0, 1.72, 0, 0.21, { sy: 1.05 });
  p.cyl(hat, 0, 1.92, 0, 0.23, 0.26, 0.16, {});
  p.cyl(hat, 0, 1.84, 0, 0.36, 0.36, 0.05, {});
  p.torus?.(0xb8252a, 0, 1.48, 0, 0.2, 0.07, { rx: Math.PI / 2 });
  [-1, 1].forEach(s => {
    p.cap(coat, s * 0.42, 1.05, 0.05, 0.11, 0.42, { rz: s * 0.25 });
    p.cyl(0x3c2e20, s * 0.16, 0.32, 0, 0.11, 0.13, 0.64, {});
  });
  g.add(p.mesh(kernel.vcMatFlat));
  kernel.scene.add(g);
  return g;
}
function instanced(geo, mat, mats4, colors) {
  const T = kernel.THREE;
  const mesh = new T.InstancedMesh(geo, mat, mats4.length);
  mats4.forEach((m, i) => {
    mesh.setMatrixAt(i, m);
    if (colors) mesh.setColorAt(i, new T.Color(colors[i % colors.length]));
  });
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  kernel.scene.add(mesh);
  return mesh;
}
const M4 = (x, y, z, ry, sx, sy, sz) => {
  const T = kernel.THREE;
  return new T.Matrix4().compose(new T.Vector3(x, y, z),
    new T.Quaternion().setFromEuler(new T.Euler(0, ry || 0, 0)),
    new T.Vector3(sx || 1, sy || 1, sz || 1));
};

function buildSouth() {
  const rand = rng(55105);
  kernel.groundPlane(kernel.texGrass, 0, 105, 230, 150, -0.04, [42, 28]);
  kernel.groundPlane(kernel.texCobble, -23.5, 72, 7, 78, 0.01, [1.6, 16]);   // 南門外大道
  kernel.groundPlane(kernel.texCobble, 23.5, 72, 7, 78, 0.01, [1.6, 16]);
  // 松林 InstancedMesh：樹幹＋三層樹冠＋雪頂
  const trunks = [], crowns = [], snows = [], rocks = [];
  for (let i = 0; i < 240; i++) {
    const x = (rand() - 0.5) * 205, z = 44 + rand() * 102;
    if (Math.abs(Math.abs(x) - 23.5) < 7 && z < 112) continue;              // 避大道
    if (Math.hypot(x - 18, z - 96) < 17) continue;                          // 避伐木營
    const s = 0.8 + rand() * 0.9;
    trunks.push(M4(x, 1.5 * s, z, rand() * 6.28, s, s, s));
    crowns.push(M4(x, 4.6 * s, z, rand() * 6.28, s, s, s));
    snows.push(M4(x, 6.1 * s, z, rand() * 6.28, s * 0.62, s * 0.7, s * 0.62));
    if (i % 4 === 0) kernel.solid(x, z, 0.9, 0.9, 0, 3);
  }
  for (let i = 0; i < 70; i++)
    rocks.push(M4((rand() - 0.5) * 210, 0.35, 42 + rand() * 106, rand() * 6.28,
      0.6 + rand(), 0.5 + rand() * 0.7, 0.6 + rand()));
  const T = kernel.THREE;
  southGroup = new T.Group();
  southGroup.add(instanced(new T.CylinderGeometry(0.22, 0.34, 3.2, 8),
    kernel.std({ color: 0x4c3a28, roughness: .95 }), trunks));
  southGroup.add(instanced(new T.ConeGeometry(1.9, 4.6, 9),
    kernel.std({ color: 0xffffff, roughness: .95 }), crowns, [0x2f5240, 0x3d6350, 0x27463a]));
  southGroup.add(instanced(new T.ConeGeometry(1.35, 2.2, 9),
    kernel.std({ color: 0xeaf2f8, roughness: .9 }), snows));
  southGroup.add(instanced(new T.DodecahedronGeometry(0.9, 0),
    kernel.MAT.rock, rocks));
  // 伐木營
  cabin(10, 88, 0.4, 7, 5.5, 3.4, "wood", "roof");
  cabin(27, 90, -0.5, 6.4, 5, 3.2, "plaster", "roof");
  cabin(19, 106, Math.PI, 8, 6, 3.8, "wood", "darkSteel");
  stall(18, 96, Math.PI, "南松林伐木營");
  figure(18, 94.6, Math.PI, 0x5d6a3a, 0x3c2e20);
  // 原木堆＋鋸木架＋篝火
  for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++)
    kernel.cyl("trunk", 12.5 + i * 0.85 + r * 0.42, 0.42 + r * 0.72, 100, .4, .4, 5.2, 10, { rx: Math.PI / 2 });
  kernel.box("darkWood", 24.5, 0.8, 100, 2.6, 0.18, 0.8, { ry: 0.3 });
  [[23.6, 99.7], [25.4, 100.3]].forEach(([x, z]) =>
    kernel.box("darkWood", x, 0.4, z, 0.16, 0.8, 0.9, { ry: 0.3 }));
  kernel.cyl("trunk", 24.5, 1.05, 100, .3, .3, 2.4, 10, { rz: Math.PI / 2, ry: 0.3 });
  sign(-23.5, 3.1, 48, Math.PI, "南松林", "灰狼群出沒 · 伐木營在前方", 4.2);
  sign(23.5, 3.1, 48, Math.PI, "南松林", "灰狼群出沒 · 伐木營在前方", 4.2);
  // 採集點：松脂塊/木材
  addGather("松脂塊", [[-14, 70], [30, 76], [-34, 104], [8, 122], [-8, 136]], 0xd88a3a);
  addGather("伐木營木材", [[14, 102], [22, 92], [30, 104]], 0x8a6a42);
}
function buildNorth() {
  const rand = rng(55108);
  kernel.groundPlane(kernel.texGrass, 0, -108, 220, 140, -0.04, [40, 26]);
  kernel.groundPlane(kernel.texSnow, -62, -108, 110, 130, -0.03, [20, 24]); // 西北雪地
  kernel.groundPlane(kernel.texCobble, 56, -74, 7, 82, 0.01, [1.6, 17]);    // 東門繞北路
  kernel.groundPlane(kernel.texCobble, -56, -74, 7, 82, 0.01, [1.6, 17]);
  kernel.groundPlane(kernel.texCobble, 0, -104, 116, 7, 0.01, [24, 1.6]);   // 村前橫路
  const trunks = [], crowns = [], rocks = [], herbs = [];
  for (let i = 0; i < 130; i++) {
    const x = (rand() - 0.5) * 200, z = -52 - rand() * 84;
    if (Math.hypot(x, z + 108) < 30) continue;                              // 避村莊
    if (Math.abs(Math.abs(x) - 56) < 7) continue;
    const s = 0.75 + rand() * 0.85;
    trunks.push(M4(x, 1.5 * s, z, rand() * 6.28, s, s, s));
    crowns.push(M4(x, 4.6 * s, z, rand() * 6.28, s, s, s));
  }
  for (let i = 0; i < 55; i++)
    rocks.push(M4((rand() - 0.5) * 205, 0.35, -50 - rand() * 88, rand() * 6.28,
      0.6 + rand(), 0.5 + rand() * 0.7, 0.6 + rand()));
  for (let i = 0; i < 90; i++)
    herbs.push(M4((rand() - 0.5) * 70, 0.32, -92 - rand() * 34, rand() * 6.28, 1, 0.8 + rand(), 1));
  const T = kernel.THREE;
  northGroup = new T.Group();
  northGroup.add(instanced(new T.CylinderGeometry(0.22, 0.34, 3.2, 8),
    kernel.std({ color: 0x4c3a28, roughness: .95 }), trunks));
  northGroup.add(instanced(new T.ConeGeometry(1.9, 4.6, 9),
    kernel.std({ color: 0xffffff, roughness: .95 }), crowns, [0x3d6350, 0x2f5240, 0x4a705c]));
  northGroup.add(instanced(new T.DodecahedronGeometry(0.9, 0), kernel.MAT.snowRock, rocks));
  northGroup.add(instanced(new T.ConeGeometry(0.34, 0.75, 7),
    kernel.std({ color: 0xffffff, roughness: .9, emissive: 0x1a3a1a, emissiveIntensity: .35 }),
    herbs, [0x6ab86a, 0x8fce7a, 0x4a9a5a]));
  // 無名村：五棟屋＋井＋田畦＋柵欄
  cabin(-16, -112, 0.25, 7, 5.5, 3.5, "plaster", "roof");
  cabin(14, -114, -0.3, 7.6, 6, 3.7, "plaster", "darkSteel");
  cabin(-7, -124, 0.1, 6.4, 5.2, 3.3, "wood", "roof");
  cabin(9, -126, -0.15, 6.8, 5.4, 3.4, "wood", "roof");
  cabin(24, -104, -0.9, 5.6, 4.6, 3.1, "plaster", "roof");
  stall(0, -108, 0, "北無名村");
  figure(0, -109.4, 0, 0x6a4a6e, 0x2c2430);
  // 井
  kernel.cyl("stone", -4.5, 0.55, -104, 1.05, 1.15, 1.1, 14);
  kernel.cyl("darkWood", -5.5, 1.5, -104, .09, .1, 2.2, 8);
  kernel.cyl("darkWood", -3.5, 1.5, -104, .09, .1, 2.2, 8);
  kernel.put("roof", kernel.prismGeo(2.9, 0.8, 2.2), -4.5, 2.55, -104, {});
  kernel.solid(-4.5, -104, 2.3, 2.3, 0, 1.2);
  // 田畦
  for (let i = 0; i < 5; i++)
    kernel.box("darkWood", -24 + i * 0.1, 0.22, -96 - i * 2.1, 15, 0.44, 1.15, {});
  for (let i = 0; i < 12; i++)
    kernel.cyl("darkWood", -31 + i * 1.35, 0.55, -90.5, .06, .07, 1.1, 6);
  kernel.box("darkWood", -23.6, 0.85, -90.5, 15.5, 0.1, 0.1, {});
  sign(0, 3.4, -97, 0, "北無名村", "藥草 · 結晶收購", 4.4);
  sign(56, 3.1, -44, 0, "北上無名村", "經東門繞城北上", 4.0);
  addGather("無名村藥草", [[-20, -98], [-12, -118], [18, -118], [6, -96]], 0x6ab86a);
  addGather("水晶碎片", [[-44, -120], [-58, -96], [38, -128]], 0x9fd4f0);
}
function addGather(mat, spots, color) {
  const T = kernel.THREE;
  const mesh = new T.InstancedMesh(new T.OctahedronGeometry(0.34, 0),
    kernel.std({ color, emissive: color, emissiveIntensity: .5, roughness: .25 }),
    spots.length);
  mesh.frustumCulled = false;
  spots.forEach(([x, z], i) => {
    mesh.setMatrixAt(i, M4(x, 0.55, z, i * 1.3, 1, 1.5, 1));
    gatherNodes.push({ mat, x, z, readyAt: 0, mesh, index: i });
  });
  kernel.scene.add(mesh);
}
function wildInteractables() {
  const list = [];
  const now = performance.now() / 1000;
  for (const n of gatherNodes) {
    if (now < n.readyAt) continue;
    list.push({ x: n.x, z: n.z, y: 0, r: 3.0, label: `採集 ${n.mat}`, fn: () => {
      n.readyAt = performance.now() / 1000 + 90;
      n.mesh.setMatrixAt(n.index, M4(n.x, -2, n.z, 0, 0.001, 0.001, 0.001));
      n.mesh.instanceMatrix.needsUpdate = true;
      kernel.addMaterial?.(n.mat, 1);
      kernel.extGathered?.(n.mat); /* ext55：採集技能/每日計數 */
      kernel.sfx?.("chime");
      kernel.burst?.(n.x, 0.9, n.z, 18, 0x9fe8b0, 2.2, 2);
      kernel.toast?.(`採集 ${n.mat}`, "已入素材庫存，可賣給商人（計入每日上限）", 2.6);
    } });
  }
  list.push({ x: 18, z: 97.6, y: 0, r: 3.6, label: "跟 伐木營營長 說話",
    fn: () => kernel.openTradeByName?.("伐木營營長") });
  list.push({ x: 0, z: -106.4, y: 0, r: 3.6, label: "跟 無名村村長 說話",
    fn: () => kernel.openTradeByName?.("無名村村長") });
  return list;
}
function addWildMonster(def) {
  const rig = kernel.wildRigs[def.kind]();
  rig.g.position.set(def.x, 0, def.z);
  kernel.scene.add(rig.g);
  const m = { def, rig, x: def.x, z: def.z, home: { x: def.x, z: def.z },
    yaw: kernel.rnd() * 6.28, hp: def.hp, maxHp: def.hp, state: "patrol",
    t: kernel.rr(0, 3), tx: def.x, tz: def.z, speed: 0, phase: kernel.rnd() * 6.28,
    alert: 0, atkCd: 0, stagger: 0, dead: 0, windup: 0,
    label: kernel.makeLabel(def.name, "Lv." + def.lv, true) };
  kernel.monsters.push(m);
  return m;
}
function spawnMonsters() {
  // 南松林灰狼群（pack 連動）
  [[-18, 84], [-12, 92], [34, 84], [40, 94], [-30, 118]].forEach(([x, z], i) =>
    addWildMonster({ kind: "wild-wolf", name: "松林灰狼", lv: 74 + (i % 2), x, z,
      hp: 4200, dmg: 560, spd: 6.4, range: 2.0, pack: "pine-wolf", xp: "松林狼牙" }));
  addWildMonster({ kind: "wild-wolf", name: "松林狼王", lv: 77, x: -24, z: 128,
    hp: 7600, dmg: 820, spd: 6.2, range: 2.2, pack: "pine-wolf", xp: "狼王獠牙" });
  // 雪原冰元素（遠程）
  [[-72, 58], [-60, -92], [-84, -118]].forEach(([x, z]) =>
    addWildMonster({ kind: "wild-elemental", name: "雪原冰元素", lv: 76, x, z,
      hp: 5200, dmg: 680, spd: 2.6, range: 2.4, ranged: true, xp: "冰元素核心" }));
  // 峽谷禿鷹（飛行）
  [[76, 56], [88, 78], [70, -62]].forEach(([x, z]) =>
    addWildMonster({ kind: "wild-vulture", name: "峽谷禿鷹", lv: 75, x, z,
      hp: 3800, dmg: 620, spd: 7.2, range: 2.6, xp: "禿鷹羽" }));
  // 精英凍骨將軍（北村外遺跡）
  addWildMonster({ kind: "wild-general", name: "精英凍骨將軍", lv: 79, x: -34, z: -128,
    hp: 16800, dmg: 980, spd: 3.6, range: 2.9, xp: "凍骨將軍徽記", elite: true });
}
/* 冰元素遠程冰彈＋採集重生＋距離剔除 */
function updateWild(t, dt) {
  const p = kernel.player;
  for (const m of kernel.monsters) {
    if (!m.def.ranged || m.dead > 0 || m.state !== "chase") continue;
    const d = Math.hypot(p.pos.x - m.x, p.pos.z - m.z);
    if (d > 7 && d < 19 && m.atkCd <= 0) {
      m.atkCd = 2.6; m.atkAnim = 1;
      const mesh = new kernel.THREE.Mesh(new kernel.THREE.OctahedronGeometry(0.22, 0),
        kernel.std({ color: 0xbfe6fa, emissive: 0x2f7fa8, emissiveIntensity: 1.6, roughness: .1 }));
      mesh.scale.set(1, 1, 2.4);
      mesh.position.set(m.x, 1.9, m.z);
      kernel.scene.add(mesh);
      const dx = p.pos.x - m.x, dz = p.pos.z - m.z, len = Math.hypot(dx, dz) || 1;
      projectiles.push({ mesh, vx: dx / len * 15, vz: dz / len * 15, life: 2.2, dmg: m.def.dmg });
      kernel.sfx?.("swingE");
    }
  }
  projectiles = projectiles.filter(pr => {
    pr.life -= dt;
    pr.mesh.position.x += pr.vx * dt;
    pr.mesh.position.z += pr.vz * dt;
    pr.mesh.rotation.y = Math.atan2(pr.vx, pr.vz);
    const d = Math.hypot(p.pos.x - pr.mesh.position.x, p.pos.z - pr.mesh.position.z);
    if (d < 1.1 && Math.abs(p.pos.y) < 2.6) {
      kernel.damagePlayer(pr.dmg * kernel.rr(0.85, 1.15),
        pr.mesh.position.x, pr.mesh.position.z, "冰元素冰彈");
      kernel.scene.remove(pr.mesh);
      return false;
    }
    if (pr.life <= 0) { kernel.scene.remove(pr.mesh); return false; }
    return true;
  });
  if ((cullTick++ % 30) === 0) {
    const now = performance.now() / 1000;
    for (const n of gatherNodes) {
      if (n.readyAt && now >= n.readyAt) {
        n.readyAt = 0;
        n.mesh.setMatrixAt(n.index, M4(n.x, 0.55, n.z, n.index * 1.3, 1, 1.5, 1));
        n.mesh.instanceMatrix.needsUpdate = true;
      }
    }
    if (southGroup) southGroup.visible = Math.hypot(p.pos.x, p.pos.z - 105) < 190;
    if (northGroup) northGroup.visible = Math.hypot(p.pos.x, p.pos.z + 108) < 190;
  }
}

export function register(context) {
  kernel = context;
  kernel.wildInteractables = wildInteractables;
  kernel.updateWild = updateWild;
  kernel.WILD_ZONES55 = WILD_ZONES55;
}
export async function init(context) {
  kernel = context;
  buildSouth();
  buildNorth();
  kernel.flushBuckets();
  spawnMonsters();
  if (window.__game) window.__game.wild55 = {
    zones: WILD_ZONES55, gather: () => gatherNodes.map(n => ({ mat: n.mat, x: n.x, z: n.z })),
  };
}
