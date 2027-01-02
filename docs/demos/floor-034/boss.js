// 第 34 層第三期批一 — 獸王巢穴岩窟＋裂蹄加爾姆 Boss 戰（程序巨獸，零自有二進位）
// ai_assisted: true | ai_role: 人類層主定世界觀與機制，AI 協助實作，待層主逐字審校 | human_curator: @jacky013579
// 規格對齊 floors/floor-034/boss.md：5 血條、階段 100–60／60–20／20–0、三路線
// drive/rest/assault 進門嗅聞即時判定、驅獸哨冷卻與適應、LA 裂蹄投擲刃組。
// raid 36 為世界觀設定；demo 單人縮放：機制全保留、數值重算（HP 90,000、
// 命中約玩家 HP 12–18%、波次上限 6、死亡回廣場無懲罰）。窟內回復採喘息窗緩回
// （階段轉換 5 秒），不依賴消耗品（批一預設，層主可改）。
// 環境／怪物打磨（層主 2026-12-31 要求）：岩壁地層＋鐘乳石、碎石苔蘚裂紋蹄印、
// 水窪假反射、五岔口門框區色結晶、加爾姆三層鬃毛／肌肉／獠牙傷疤／姿態預兆、
// 召喚獸對齊野外同種配色＋窟內琥珀變體；玩法判定不變，merged 幾何控 draw。
// 第二輪打磨（層主 2026-12-31 再打磨）：canvas 程序紋理（岩紋／毛皮／地面裂紋）
// 取代純色面、動態鬃毛束擺動、呼吸／耳尾／踏步塵土、受擊閃爍＋碎片粒子、
// 蹄裂光脈動、水窪漣漪滴水、落石塵土預兆、結晶折射碎光、霧氣層次、
// 入口獸道植被過渡；玩法判定不變，粒子單一 Points 池控 draw。
import { ZONE_DEFS, bossRoute } from "./ecology.js";

export const LAIR_GATE = { x: 75, z: 332 };        // E 區南緣巢穴入口岩門
export const CAVE = { x: 0, z: 520, r: 30 };       // 獨立岩窟（直徑 60m，偏移座標）
export const BOSS_MAX_HP = 90000;
export const BOSS_NAME = "獸道之王・裂蹄加爾姆";
const FORK_DIRS = { A: [-0.72, -0.69], B: [0, -1], C: [0.72, -0.69], D: [-0.72, 0.72], E: [0.28, 0.96] };
const FORK_SPECIES = { A: "wolf", B: "boar", C: "boar", D: "wolf", E: "wolf" };
const MINION = {
  boar: { name: "護王野豬", hp: 2600, dmg: 260, speed: 4.6, range: 2.4 },
  wolf: { name: "護王巨狼", hp: 3400, dmg: 380, speed: 5.8, range: 2.6 }
};

/* 階段：100–60% Phase1、60–20% Phase2、20–0% Phase3（段界即切換點） */
export function phaseOf(hp, maxHp = BOSS_MAX_HP) {
  const f = Math.max(0, hp) / maxHp;
  return f > 0.6 ? 1 : f > 0.2 ? 2 : 3;
}
/* 波次規劃（純函數供驗證）：數量看各區指數（繁盛多、崩落少），
   rest 減半、assault 崩落區出狂暴護王獸（少而強、上限 4），總上限 6。
   召喚怪無經驗無掉落（不走獵區擊殺結算）。 */
export function wavePlan(pop, rest, routeKey) {
  const list = [];
  for (const z of ZONE_DEFS) {
    const p = pop[z.id];
    let n = p >= 65 ? 2 : p >= 20 ? 1 : 0;
    let enraged = false;
    if (routeKey === "assault" && p < 20) { n = 1; enraged = true; }
    if (n > 0) list.push({ zone: z.id, kind: FORK_SPECIES[z.id], count: n, enraged, pop: p });
  }
  // 總上限 6：先砍指數最低區的數量（狂暴護王獸保留）
  let total = list.reduce((s, w) => s + w.count, 0);
  const byPopAsc = [...list].sort((a, b) => a.pop - b.pop);
  // 先砍數量 2 的區（五岔口盡量各有代表），再砍低指數區
  for (const w of byPopAsc) while (total > 6 && w.count > 1) { w.count--; total--; }
  for (const w of byPopAsc) {
    while (total > 6 && w.count > (w.enraged ? 1 : 0)) { w.count--; total--; }
  }
  if (routeKey === "assault") { // 狂暴護王獸上限 4
    let en = list.filter(w => w.enraged).reduce((s, w) => s + w.count, 0);
    for (const w of list) while (en > 4 && w.enraged && w.count > 0) { w.count--; en--; }
  }
  if (routeKey === "rest") { // 波次減半（向上取整，保留指數高者）
    let target = Math.ceil(total / 2);
    for (const w of byPopAsc) {
      while (total > target && w.count > 0) { w.count--; total--; }
    }
  }
  return list.filter(w => w.count > 0)
    .map(({ zone, kind, count, enraged }) => ({ zone, kind, count, enraged }));
}
export function whistleCooldown(routeKey) { return routeKey === "rest" ? 30 : 60; }

export function buildBossLair(THREE, scene, opts) {
  const { player, ecology, flags, toast, floater, onPlayerDamage, onVictory,
    onRoute, sfx, colliders } = opts;
  const mat = (color, rough = 0.95, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
  const vcMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, flatShading: true });
  let seed = 34034034;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const rr = (a, b) => a + rnd() * (b - a);
  /* canvas 程序紋理（零二進位）：近白灰階讓 vertexColors 染色，紋理只加細節 */
  function canvasTex(size, draw, rx = 1, ry = 1) {
    const c = document.createElement("canvas"); c.width = c.height = size;
    draw(c.getContext("2d"), size);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry); tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }
  const rockTex = canvasTex(256, (g, S2) => {
    g.fillStyle = "#cfc8bd"; g.fillRect(0, 0, S2, S2);
    for (let i = 0; i < 26; i++) { // 地層帶
      g.fillStyle = `rgba(${90 + rnd() * 60 | 0},${80 + rnd() * 50 | 0},${64 + rnd() * 40 | 0},${0.16 + rnd() * 0.2})`;
      const y = rnd() * S2; g.fillRect(0, y, S2, 3 + rnd() * 14);
    }
    for (let i = 0; i < 2600; i++) { // 礦物斑點
      const v = 120 + rnd() * 130 | 0;
      g.fillStyle = `rgba(${v},${v - 8},${v - 22},${0.25 + rnd() * 0.4})`;
      g.fillRect(rnd() * S2, rnd() * S2, 1 + rnd() * 3, 1 + rnd() * 3);
    }
    g.strokeStyle = "rgba(52,44,36,.55)"; // 裂紋
    for (let i = 0; i < 22; i++) {
      g.lineWidth = 0.7 + rnd() * 1.4; g.beginPath();
      let x = rnd() * S2, y = rnd() * S2; g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += rr(-34, 34); y += rr(6, 38); g.lineTo(x, y); }
      g.stroke();
    }
    for (let i = 0; i < 40; i++) { // 苔痕
      g.fillStyle = `rgba(84,110,62,${0.10 + rnd() * 0.16})`;
      g.beginPath(); g.ellipse(rnd() * S2, rnd() * S2, rr(4, 18), rr(3, 9), rnd() * 3, 0, 7); g.fill();
    }
  });
  const furTex = canvasTex(256, (g, S2) => {
    g.fillStyle = "#d8d2c9"; g.fillRect(0, 0, S2, S2);
    for (let i = 0; i < 5200; i++) { // 毛流細絲（縱向微斜）
      const v = 96 + rnd() * 150 | 0, x = rnd() * S2, y = rnd() * S2, len = 7 + rnd() * 20;
      g.strokeStyle = `rgba(${v},${v - 10},${v - 26},${0.35 + rnd() * 0.45})`;
      g.lineWidth = rnd() < 0.12 ? 1.8 : 0.9;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + rr(-3.5, 3.5), y + len); g.stroke();
    }
    for (let i = 0; i < 46; i++) { // 深色毛簇陰影
      g.fillStyle = `rgba(58,44,32,${0.12 + rnd() * 0.18})`;
      g.beginPath(); g.ellipse(rnd() * S2, rnd() * S2, rr(5, 16), rr(14, 34), rr(-0.2, 0.2), 0, 7); g.fill();
    }
  });
  const groundTex = canvasTex(256, (g, S2) => {
    g.fillStyle = "#c9bda9"; g.fillRect(0, 0, S2, S2);
    for (let i = 0; i < 90; i++) {
      const v = 110 + rnd() * 110 | 0;
      g.fillStyle = `rgba(${v},${v - 14},${v - 34},${0.16 + rnd() * 0.26})`;
      g.beginPath(); g.ellipse(rnd() * S2, rnd() * S2, rr(8, 42), rr(6, 26), rnd() * 3, 0, 7); g.fill();
    }
    for (let i = 0; i < 3400; i++) {
      const v = 90 + rnd() * 150 | 0;
      g.fillStyle = `rgba(${v},${v - 12},${v - 30},${0.3 + rnd() * 0.4})`;
      g.fillRect(rnd() * S2, rnd() * S2, 1 + rnd() * 2.6, 1 + rnd() * 2.6);
    }
    g.strokeStyle = "rgba(46,36,26,.26)";
    for (let i = 0; i < 16; i++) { // 乾裂紋網
      g.lineWidth = 0.8 + rnd(); g.beginPath();
      let x = rnd() * S2, y = rnd() * S2; g.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += rr(-42, 42); y += rr(-42, 42); g.lineTo(x, y); }
      g.stroke();
    }
  });
  const texRep = (tex, rx, ry) => { const t = tex.clone(); t.repeat.set(rx, ry); t.needsUpdate = true; return t; };
  vcMat.map = rockTex; vcMat.needsUpdate = true;
  const vcFurMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: furTex, roughness: 0.96, flatShading: true });
  const vcGroundMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: groundTex, roughness: 1, flatShading: true });
  // Boss 專用材質（受擊閃爍 emissive，不波及召喚獸）
  const bossFurMat = vcFurMat.clone(); bossFurMat.emissive = new THREE.Color(0xff5a3c); bossFurMat.emissiveIntensity = 0;
  const bossManeMat = vcFurMat.clone(); bossManeMat.emissive = new THREE.Color(0xff5a3c); bossManeMat.emissiveIntensity = 0;

  function mergeGeo(parts) {
    const pos = [], nor = [], col = [], uv = [];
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
      { // 程序紋理 UV：依頂點法線主軸選投影面（triplanar 簡化版）
        const pa = g.attributes.position.array, na = g.attributes.normal.array;
        for (let i = 0; i < pa.length; i += 3) {
          const ax = Math.abs(na[i]), ay = Math.abs(na[i + 1]), az = Math.abs(na[i + 2]);
          const u = ay >= ax && ay >= az ? pa[i] : az >= ax ? pa[i] : pa[i + 2];
          const v = ay >= ax && ay >= az ? pa[i + 2] : pa[i + 1];
          uv.push(u * 0.3, v * 0.3);
        }
      }
      c.set(p.c !== undefined ? p.c : 0xffffff);
      const n = g.attributes.position.count;
      for (let i = 0; i < n; i++) col.push(c.r, c.g, c.b);
      g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    out.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    out.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    return out;
  }
  function textSprite(text, sub, color = "#ffe4b3", scale = [7, 2.2]) {
    const c = document.createElement("canvas"); c.width = 512; c.height = 160;
    const g = c.getContext("2d");
    g.fillStyle = "rgba(10,14,20,.72)";
    g.beginPath(); g.roundRect(6, 6, 500, 148, 26); g.fill();
    g.strokeStyle = "rgba(239,166,51,.85)"; g.lineWidth = 4; g.stroke();
    g.textAlign = "center"; g.fillStyle = color;
    g.font = "800 58px 'Noto Sans TC',sans-serif";
    g.fillText(text, 256, sub ? 74 : 100);
    if (sub) { g.font = "600 40px 'Noto Sans TC',sans-serif"; g.fillStyle = "#dbe7f3"; g.fillText(sub, 256, 128); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(scale[0], scale[1], 1);
    return sp;
  }
  const rockGeo = () => new THREE.DodecahedronGeometry(1, 0);

  /* ---------- 入口岩門（E 區南緣，主世界） ---------- */
  const gateGroup = new THREE.Group(); scene.add(gateGroup);
  {
    const parts = [];
    for (const sx of [-1, 1]) // 雙岩柱（堆疊岩塊）
      for (let i = 0; i < 5; i++)
        parts.push({ geo: rockGeo(), p: [LAIR_GATE.x + sx * (3.4 + rr(-0.3, 0.3)), 0.9 + i * 1.55, LAIR_GATE.z + rr(-0.4, 0.4)],
          r: [rr(0, 3), rr(0, 3), rr(0, 3)], s: [rr(1.5, 2.1), rr(1.3, 1.8), rr(1.5, 2.0)],
          c: [0x7a7060, 0x8a7d68, 0x655c4e, 0x746552][i % 4] });
    for (let i = 0; i < 6; i++) // 門楣
      parts.push({ geo: rockGeo(), p: [LAIR_GATE.x - 3.4 + i * 1.36, 8.6 + Math.sin(i / 5 * Math.PI) * 0.7, LAIR_GATE.z],
        r: [rr(0, 3), rr(0, 3), rr(0, 3)], s: [1.5, 1.2, 1.7], c: [0x7d7261, 0x6d6252, 0x877a64][i % 3] });
    for (let i = 0; i < 14; i++) { // 兩側碎岩＋獸道蹄印石
      const sx = i % 2 ? 1 : -1;
      parts.push({ geo: rockGeo(), p: [LAIR_GATE.x + sx * rr(4.5, 9), rr(0.2, 0.7), LAIR_GATE.z + rr(-4, 5)],
        r: [rr(0, 3), rr(0, 3), 0], s: [rr(0.5, 1.3), rr(0.4, 0.9), rr(0.5, 1.3)], c: [0x6e6455, 0x7c705e, 0x5d5548][i % 3] });
    }
    const rocks = new THREE.Mesh(mergeGeo(parts), vcMat);
    rocks.castShadow = true; rocks.receiveShadow = true;
    gateGroup.add(rocks);
    // 門洞暗幕（進門傳送的視覺掩蓋）
    const dark = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 7.6),
      new THREE.MeshBasicMaterial({ color: 0x06090d }));
    dark.position.set(LAIR_GATE.x, 3.8, LAIR_GATE.z + 0.6);
    gateGroup.add(dark);
    // 琥珀結晶簇（古森樹脂意象，微光）
    const cryParts = [];
    for (let i = 0; i < 18; i++) {
      const sx = i % 2 ? 1 : -1;
      cryParts.push({ geo: new THREE.OctahedronGeometry(rr(0.24, 0.62)),
        p: [LAIR_GATE.x + sx * rr(2.4, 3.9), rr(0.35, 3.8), LAIR_GATE.z - rr(0.7, 1.5)],
        r: [rr(0, 1), rr(0, 3), rr(-0.4, 0.4)], s: [0.75, rr(1.4, 2.4), 0.75],
        c: [0xd9913a, 0xe8a94e, 0xc47f2e][i % 3] });
    }
    const crystals = new THREE.Mesh(mergeGeo(cryParts),
      mat(0xffffff, 0.35, { vertexColors: true, emissive: 0x8a5410, emissiveIntensity: 0.55 }));
    gateGroup.add(crystals);
    // 入口打磨：苔蘚／垂藤／爪痕／獸骨／蹄印獸道（merged 單 draw）
    const decor = [];
    for (let i = 0; i < 34; i++) {
      const sx = i % 2 ? 1 : -1;
      decor.push({ geo: new THREE.SphereGeometry(rr(0.35, 0.8), 8, 6),
        p: [LAIR_GATE.x + sx * rr(2.6, 4.3), rr(0.5, 7.6), LAIR_GATE.z - rr(0.9, 1.5)],
        s: [1, 0.55, 0.35], c: [0x4a6b3a, 0x5d7f42, 0x3c5a34][i % 3] });
    }
    for (let i = 0; i < 16; i++)
      decor.push({ geo: new THREE.ConeGeometry(rr(0.1, 0.2), rr(0.9, 2.2), 6),
        p: [LAIR_GATE.x + rr(-3.6, 3.6), rr(7.2, 8.2), LAIR_GATE.z - rr(0.8, 1.3)],
        r: [Math.PI + rr(-0.2, 0.2), 0, rr(-0.25, 0.25)], c: [0x46683a, 0x597a40][i % 2] });
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++)
      decor.push({ geo: new THREE.BoxGeometry(0.09, rr(1.1, 1.7), 0.06),
        p: [LAIR_GATE.x + sx * (2.55 + i * 0.34), 3.1 - i * 0.28, LAIR_GATE.z - 1.62],
        r: [0, 0, sx * 0.42], c: 0xcbb894 });
    for (let i = 0; i < 9; i++) { // 門前蹄印獸道（自北引導至門洞）
      const lat = i % 2 ? 0.55 : -0.55;
      decor.push({ geo: new THREE.CircleGeometry(0.3, 8),
        p: [LAIR_GATE.x + lat, 0.04, LAIR_GATE.z - 2 - i * 1.55],
        r: [-Math.PI / 2, 0, 0], s: [1, 1.5, 1], c: 0x3d4a2e });
    }
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) // 門側獸骨肋排
      decor.push({ geo: new THREE.TorusGeometry(0.85 - i * 0.1, 0.06, 6, 12, Math.PI * 0.85),
        p: [LAIR_GATE.x + sx * 5.6, 0.15, LAIR_GATE.z - 2.6 + i * 0.55],
        r: [0, sx * 0.5, 0.35], c: 0xd9cdb2 });
    const decorMesh = new THREE.Mesh(mergeGeo(decor), vcMat);
    decorMesh.castShadow = true; decorMesh.receiveShadow = true;
    gateGroup.add(decorMesh);
    // 門洞內琥珀微光（掩蓋傳送黑幕邊緣）
    const gateGlow = new THREE.PointLight(0xffb45e, 22, 13, 2);
    gateGlow.position.set(LAIR_GATE.x, 3.4, LAIR_GATE.z - 1.4);
    gateGroup.add(gateGlow);
    // 入口獸道植被過渡：草簇／蕨葉沿獸道向門洞漸疏、土徑漸深（merged）
    const veg = [];
    for (let i = 0; i < 105; i++) {
      const d = rr(1.5, 19), side = rnd() < 0.5 ? -1 : 1;
      const lat = side * rr(1.7, 4.6) * (0.45 + d / 19);
      const hgt = rr(0.2, 0.52) * (0.55 + d / 24);
      veg.push({ geo: new THREE.ConeGeometry(rr(0.2, 0.4), hgt, 6),
        p: [LAIR_GATE.x + lat + rr(-0.5, 0.5), hgt / 2, LAIR_GATE.z - d],
        r: [rr(-0.3, 0.3), 0, rr(-0.35, 0.35)], s: [1.25, 1, 0.6],
        c: [0x5d8142, 0x6b8f4a, 0x527a3e, 0x7a9c52][i % 4] });
    }
    for (let i = 0; i < 26; i++) { // 蕨葉（門側陰濕處）
      const sx = i % 2 ? 1 : -1;
      veg.push({ geo: new THREE.ConeGeometry(rr(0.3, 0.5), rr(0.5, 0.9), 7),
        p: [LAIR_GATE.x + sx * rr(2.8, 5.2), 0.3, LAIR_GATE.z - rr(0.5, 4.5)],
        r: [rr(0.5, 0.9), rr(0, 3), 0], s: [1, 1, 0.4], c: [0x426636, 0x527a3e][i % 2] });
    }
    const vegMesh = new THREE.Mesh(mergeGeo(veg), vcFurMat);
    vegMesh.castShadow = true; vegMesh.receiveShadow = true; gateGroup.add(vegMesh);
    const trail = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 21),
      mat(0x5a4c38, 1, { map: texRep(groundTex, 2, 9), transparent: true, opacity: 0.82,
        polygonOffset: true, polygonOffsetFactor: -1 }));
    trail.rotation.x = -Math.PI / 2;
    trail.position.set(LAIR_GATE.x, 0.03, LAIR_GATE.z - 10.5);
    trail.receiveShadow = true; gateGroup.add(trail);
    { // 門前琥珀孢子微粒（onBeforeRender 驅動，主世界不跑 boss.update 亦可動）
      const n = 90, arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const a = rr(0, Math.PI * 2), rad = rr(1.5, 8);
        arr.set([Math.cos(a) * rad, rr(0.4, 5.5), Math.sin(a) * rad * 0.6 - 2], i * 3);
      }
      const gg = new THREE.BufferGeometry();
      gg.setAttribute("position", new THREE.BufferAttribute(arr, 3));
      const spores = new THREE.Points(gg, new THREE.PointsMaterial({
        color: 0xffc98a, size: 0.13, transparent: true, opacity: 0.75,
        depthWrite: false, blending: THREE.AdditiveBlending }));
      spores.position.set(LAIR_GATE.x, 0, LAIR_GATE.z);
      spores.onBeforeRender = () => {
        const t = performance.now() / 1000;
        spores.rotation.y = t * 0.05;
        spores.position.y = Math.sin(t * 0.6) * 0.35;
        gateGlow.intensity = 20 + Math.sin(t * 2.1) * 6;
        crystals.material.emissiveIntensity = 0.55 + Math.sin(t * 1.7) * 0.2;
      };
      gateGroup.add(spores);
    }
    const sign = textSprite("獸王巢穴", "裂蹄加爾姆", "#ffe4b3", [7.4, 2.3]);
    sign.position.set(LAIR_GATE.x, 6.85, LAIR_GATE.z - 1.7);
    gateGroup.add(sign);
    if (colliders) { // 岩柱碰撞（門洞可走近互動，不穿柱）
      colliders.push({ x: LAIR_GATE.x - 3.4, z: LAIR_GATE.z, r: 1.7 });
      colliders.push({ x: LAIR_GATE.x + 3.4, z: LAIR_GATE.z, r: 1.7 });
    }
  }

  /* ---------- 岩窟場景（偏移座標，平時隱藏） ---------- */
  const caveGroup = new THREE.Group(); caveGroup.visible = false; scene.add(caveGroup);
  const CX = CAVE.x, CZ = CAVE.z;
  const platforms = [{ x: CX - 14, z: CZ - 9, r: 3.4, h: 1.2 }, { x: CX + 15, z: CZ + 11, r: 3.4, h: 1.2 }];
  const forkSigns = {};
  let puddle, ripples = [], lightGate, caveDoor, caveCrystalMat, dustMotes, lightShaft;
  let puddleCore, puddleGlints, dripRings = [], fogLayers = [], crystalGlints;
  {
    const floor = new THREE.Mesh(new THREE.CircleGeometry(CAVE.r + 4, 48),
      mat(0x554434, 1, { map: texRep(groundTex, 16, 16) }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(CX, 0, CZ);
    floor.receiveShadow = true; caveGroup.add(floor);
    // 踏實獸道帶（五岔口→中央，蹄印路徑）
    const pathParts = [];
    for (const [id, [dx, dz]] of Object.entries(FORK_DIRS)) {
      const l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
      for (let d = 7; d < 28; d += 1.7) {
        const lat = (Math.floor(d * 2) % 2 ? 0.55 : -0.55);
        pathParts.push({ geo: new THREE.CircleGeometry(0.28, 8),
          p: [CX + ux * d - uz * lat, 0.045, CZ + uz * d + ux * lat],
          r: [-Math.PI / 2, 0, Math.atan2(ux, uz)], s: [1.15, 1.6, 1], c: 0x2e251c });
      }
    }
    const paths = new THREE.Mesh(mergeGeo(pathParts), vcGroundMat);
    paths.receiveShadow = true; caveGroup.add(paths);
    // 地面打磨：色斑／裂紋／碎石／苔蘚／獸骨（merged 單 draw，不改判定）
    const groundParts = [];
    for (let i = 0; i < 90; i++) { // 岩土色斑（避開水窪中央）
      const a = rr(0, Math.PI * 2), rad = rr(7.5, CAVE.r - 1.2);
      groundParts.push({ geo: new THREE.CircleGeometry(rr(0.9, 2.6), 9),
        p: [CX + Math.cos(a) * rad, 0.02, CZ + Math.sin(a) * rad],
        r: [-Math.PI / 2, 0, rr(0, 3)], s: [1, rr(0.55, 0.9), 1],
        c: [0x504233, 0x3c3126, 0x5a4a38, 0x44382c][i % 4] });
    }
    for (let i = 0; i < 34; i++) { // 放射裂紋（踏震舊痕）
      const a = rr(0, Math.PI * 2), rad = rr(6.8, 25), len = rr(0.8, 2.0);
      groundParts.push({ geo: new THREE.BoxGeometry(0.05, 0.015, len),
        p: [CX + Math.cos(a) * rad, 0.028, CZ + Math.sin(a) * rad],
        r: [0, rr(0, Math.PI), 0], c: 0x2e241a });
    }
    for (let i = 0; i < 130; i++) { // 碎石
      const a = rr(0, Math.PI * 2), rad = rr(7, CAVE.r - 0.8);
      groundParts.push({ geo: rockGeo(),
        p: [CX + Math.cos(a) * rad, rr(0.05, 0.22), CZ + Math.sin(a) * rad],
        r: [rr(0, 3), rr(0, 3), 0], s: [rr(0.16, 0.55), rr(0.1, 0.3), rr(0.16, 0.55)],
        c: [0x6a5f4f, 0x554a3c, 0x77694f][i % 3] });
    }
    for (let i = 0; i < 30; i++) { // 水窪周邊＋壁腳苔蘚
      const nearPuddle = i < 16, a = rr(0, Math.PI * 2);
      const rad = nearPuddle ? rr(6.1, 8.6) : rr(CAVE.r - 3.4, CAVE.r - 1);
      groundParts.push({ geo: new THREE.SphereGeometry(rr(0.3, 0.68), 8, 6),
        p: [CX + Math.cos(a) * rad, 0.06, CZ + Math.sin(a) * rad],
        s: [1, 0.14, 0.8], c: [0x3f5a34, 0x4a6338, 0x354e2e][i % 3] });
    }
    for (let i = 0; i < 7; i++) { // 散落獸骨
      const a = rr(0, Math.PI * 2), rad = rr(10, 24);
      groundParts.push({ geo: new THREE.TorusGeometry(rr(0.5, 0.85), 0.05, 6, 12, Math.PI * 0.8),
        p: [CX + Math.cos(a) * rad, 0.12, CZ + Math.sin(a) * rad],
        r: [rr(-0.4, 0.4), rr(0, 3), 0.4], c: 0xd3c6a8 });
    }
    const groundDetail = new THREE.Mesh(mergeGeo(groundParts), vcGroundMat);
    groundDetail.receiveShadow = true; caveGroup.add(groundDetail);
    // 中央水窪＋漣漪
    puddle = new THREE.Mesh(new THREE.CircleGeometry(6, 36),
      mat(0x1e3a44, 0.18, { metalness: 0.35, transparent: true, opacity: 0.92 }));
    puddle.rotation.x = -Math.PI / 2; puddle.position.set(CX, 0.05, CZ);
    caveGroup.add(puddle);
    // 水窪反射感：濕泥 rim＋深水芯＋天光高光＋琥珀倒影碎光（假反射，零成本）
    const puddleRim = new THREE.Mesh(new THREE.RingGeometry(5.7, 6.9, 40),
      mat(0x2c241b, 0.55));
    puddleRim.rotation.x = -Math.PI / 2; puddleRim.position.set(CX, 0.04, CZ);
    caveGroup.add(puddleRim);
    puddleCore = new THREE.Mesh(new THREE.CircleGeometry(4.4, 36),
      mat(0x14303e, 0.08, { metalness: 0.65, transparent: true, opacity: 0.9 }));
    puddleCore.rotation.x = -Math.PI / 2; puddleCore.position.set(CX, 0.07, CZ);
    caveGroup.add(puddleCore);
    const glintParts = [];
    for (let i = 0; i < 16; i++) {
      const a = rr(0, Math.PI * 2), rad = rr(0.6, 5.2);
      glintParts.push({ geo: new THREE.CircleGeometry(rr(0.18, 0.5), 8),
        p: [CX + Math.cos(a) * rad, 0.085, CZ + Math.sin(a) * rad],
        r: [-Math.PI / 2, 0, rr(0, 3)], s: [1, 0.35, 1],
        c: i % 3 ? 0xbfe2f2 : 0xe8a94e });
    }
    puddleGlints = new THREE.Mesh(mergeGeo(glintParts),
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5,
        depthWrite: false }));
    caveGroup.add(puddleGlints);
    for (let i = 0; i < 5; i++) { // 穹頂滴水小漣漪（錯相位）
      const a = rr(0, Math.PI * 2), rad = rr(1, 4.8);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 24),
        new THREE.MeshBasicMaterial({ color: 0xcfeaf5, transparent: true, opacity: 0.4,
          side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(CX + Math.cos(a) * rad, 0.1, CZ + Math.sin(a) * rad);
      ring.userData.phase = rnd();
      caveGroup.add(ring); dripRings.push(ring);
    }
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 36),
        new THREE.MeshBasicMaterial({ color: 0x9fd4e8, transparent: true, opacity: 0.35,
          side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(CX, 0.09, CZ);
      caveGroup.add(ring); ripples.push(ring);
    }
    // 岩壁環＋穹頂（壓暗）
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(CAVE.r + 1.5, CAVE.r + 3, 15, 40, 1, true),
      mat(0x6b6052, 1, { side: THREE.BackSide, map: texRep(rockTex, 14, 3) }));
    wall.position.set(CX, 7.5, CZ); caveGroup.add(wall);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(CAVE.r + 2, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      mat(0x655c50, 1, { side: THREE.BackSide, map: texRep(rockTex, 10, 5) }));
    dome.position.set(CX, 13.5, CZ); dome.scale.y = 0.42; caveGroup.add(dome);
    // 岩壁地層帶（三道色層環，破除光滑圓筒感）
    for (const [y, h, c] of [[2.2, 1.1, 0x4a4034], [5.6, 0.8, 0x665842], [9.4, 1.3, 0x453b30]]) {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(CAVE.r + 1.35, CAVE.r + 1.55, h, 40, 1, true),
        mat(c, 1, { side: THREE.BackSide, flatShading: true, map: texRep(rockTex, 12, 1) }));
      band.position.set(CX, y, CZ); caveGroup.add(band);
    }
    // 鐘乳石（穹頂垂掛）＋石筍（壁腳）＋壁面苔蘚（merged 單 draw）
    const spireParts = [];
    for (let i = 0; i < 64; i++) {
      const a = rr(0, Math.PI * 2), rad = rr(9, CAVE.r - 1.5);
      const len = rr(1.6, 4.6);
      spireParts.push({ geo: new THREE.ConeGeometry(rr(0.28, 0.75), len, 7),
        p: [CX + Math.cos(a) * rad, 15.5 - rad * 0.16 - len / 2, CZ + Math.sin(a) * rad],
        r: [Math.PI + rr(-0.12, 0.12), 0, rr(-0.12, 0.12)],
        c: [0x6a5f4f, 0x574c3e, 0x77694f][i % 3] });
    }
    for (let i = 0; i < 42; i++) {
      const a = rr(0, Math.PI * 2), rad = rr(CAVE.r - 3.2, CAVE.r - 0.7);
      const len = rr(0.8, 2.6);
      spireParts.push({ geo: new THREE.ConeGeometry(rr(0.3, 0.8), len, 7),
        p: [CX + Math.cos(a) * rad, len / 2, CZ + Math.sin(a) * rad],
        r: [rr(-0.15, 0.15), 0, rr(-0.15, 0.15)],
        c: [0x605444, 0x4e4436, 0x6e604a][i % 3] });
    }
    for (let i = 0; i < 36; i++) {
      const a = rr(0, Math.PI * 2);
      spireParts.push({ geo: new THREE.SphereGeometry(rr(0.5, 1.2), 8, 6),
        p: [CX + Math.cos(a) * (CAVE.r - 0.4), rr(0.6, 5.5), CZ + Math.sin(a) * (CAVE.r - 0.4)],
        s: [0.3, 0.65, 1], r: [0, -a, 0], c: [0x3f5a34, 0x354e2e][i % 2] });
    }
    const spires = new THREE.Mesh(mergeGeo(spireParts), vcMat);
    spires.castShadow = true; spires.receiveShadow = true; caveGroup.add(spires);
    // 穹頂裂縫天光柱＋浮塵（氛圍，不改判定）
    lightShaft = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 6.5, 15, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xcfe6f5, transparent: true, opacity: 0.07,
        side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    lightShaft.position.set(CX - 3, 8.5, CZ - 4); lightShaft.rotation.z = 0.14;
    caveGroup.add(lightShaft);
    {
      const n = 260, posArr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const a = rr(0, Math.PI * 2), rad = Math.sqrt(rnd()) * (CAVE.r - 3);
        posArr.set([CX + Math.cos(a) * rad, rr(0.4, 11), CZ + Math.sin(a) * rad], i * 3);
      }
      const dustGeo = new THREE.BufferGeometry();
      dustGeo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
      dustMotes = new THREE.Points(dustGeo, new THREE.PointsMaterial({
        color: 0xffe0b3, size: 0.09, transparent: true, opacity: 0.55, depthWrite: false }));
      caveGroup.add(dustMotes);
    }
    // 環壁岩塊 instanced（岔口方位留洞）
    const forkAngs = Object.values(FORK_DIRS).map(([dx, dz]) => Math.atan2(dz, dx));
    const rockList = [];
    for (let i = 0; i < 150; i++) {
      const a = (i / 150) * Math.PI * 2 + rr(-0.02, 0.02);
      const nearFork = forkAngs.some(fa => {
        let d = Math.abs(a - fa); if (d > Math.PI) d = Math.PI * 2 - d;
        return d < 0.115;
      });
      const rad = CAVE.r + rr(0.2, 1.6);
      const y = nearFork ? rr(6.5, 11) : rr(0.6, 10.5); // 岔口上方岩塊留 6m 高洞口
      rockList.push({ p: [CX + Math.cos(a) * rad, y, CZ + Math.sin(a) * rad],
        r: [rr(0, 3), rr(0, 3), rr(0, 3)], s: [rr(1.6, 3.2), rr(1.5, 3), rr(1.6, 3.2)],
        c: [0x4c463e, 0x5a5348, 0x403b34, 0x655c4e][i % 4] });
    }
    const dummy = new THREE.Object3D();
    const rockIm = new THREE.InstancedMesh(rockGeo(), vcMat, rockList.length);
    rockList.forEach((t, i) => {
      dummy.position.set(...t.p); dummy.rotation.set(...t.r); dummy.scale.set(...t.s);
      dummy.updateMatrix(); rockIm.setMatrixAt(i, dummy.matrix);
      rockIm.setColorAt(i, new THREE.Color(t.c));
    });
    if (rockIm.instanceColor) rockIm.instanceColor.needsUpdate = true;
    rockIm.receiveShadow = true; caveGroup.add(rockIm);
    // 五岔口暗洞＋指數小牌
    const caveParts = [];
    for (const [id, [dx, dz]] of Object.entries(FORK_DIRS)) {
      const l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
      caveParts.push({ geo: new THREE.BoxGeometry(6, 6.4, 8),
        p: [CX + ux * (CAVE.r + 3.4), 3.2, CZ + uz * (CAVE.r + 3.4)],
        r: [0, Math.atan2(ux, uz), 0], c: 0x0a0d10 });
    }
    caveGroup.add(new THREE.Mesh(mergeGeo(caveParts),
      new THREE.MeshBasicMaterial({ vertexColors: true })));
    // 五岔口門框打磨：雙岩柱＋門楣＋區色結晶徽（辨識方位，merged）
    const ZONE_GEM = { A: 0x7fc46b, B: 0xe8c84e, C: 0x5eb8c9, D: 0xd98a4e, E: 0x9a7fe0 };
    const frameParts = [], gemParts = [];
    for (const [id, [dx, dz]] of Object.entries(FORK_DIRS)) {
      const l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
      const px = -uz, pz = ux, yaw = Math.atan2(ux, uz);
      for (const sx of [-1, 1]) for (let i = 0; i < 4; i++)
        frameParts.push({ geo: rockGeo(),
          p: [CX + ux * (CAVE.r - 0.6) + px * sx * 3.6, 0.9 + i * 1.6,
              CZ + uz * (CAVE.r - 0.6) + pz * sx * 3.6],
          r: [rr(0, 3), rr(0, 3), rr(0, 3)], s: [1.35, 1.25, 1.35],
          c: [0x6e6252, 0x5d5344, 0x7a6c56][i % 3] });
      for (let i = 0; i < 5; i++)
        frameParts.push({ geo: rockGeo(),
          p: [CX + ux * (CAVE.r - 0.6) + px * (i - 2) * 1.75, 6.9 + Math.sin(i / 4 * Math.PI) * 0.55,
              CZ + uz * (CAVE.r - 0.6) + pz * (i - 2) * 1.75],
          r: [rr(0, 3), yaw, rr(0, 3)], s: [1.3, 1.05, 1.4], c: 0x6a5e4c });
      gemParts.push({ geo: new THREE.OctahedronGeometry(0.55),
        p: [CX + ux * (CAVE.r - 1.7), 6.1, CZ + uz * (CAVE.r - 1.7)],
        s: [0.8, 1.7, 0.8], c: ZONE_GEM[id] });
      for (const sx of [-1, 1]) // 洞口兩側小結晶
        gemParts.push({ geo: new THREE.OctahedronGeometry(0.3),
          p: [CX + ux * (CAVE.r - 2.1) + px * sx * 3.1, rr(0.8, 1.6),
              CZ + uz * (CAVE.r - 2.1) + pz * sx * 3.1],
          s: [0.75, 1.9, 0.75], c: ZONE_GEM[id] });
    }
    const frames = new THREE.Mesh(mergeGeo(frameParts), vcMat);
    frames.castShadow = true; frames.receiveShadow = true; caveGroup.add(frames);
    caveGroup.add(new THREE.Mesh(mergeGeo(gemParts),
      mat(0xffffff, 0.3, { vertexColors: true, emissive: 0x555555, emissiveIntensity: 0.85 })));
    for (const [id, [dx, dz]] of Object.entries(FORK_DIRS)) {
      const l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
      const sp = textSprite(`${id} 區・${FORK_SPECIES[id] === "wolf" ? "狼道" : "豬道"}`,
        "指數 --", "#ffe4b3", [6.2, 1.95]);
      sp.position.set(CX + ux * (CAVE.r - 2.6), 8.6, CZ + uz * (CAVE.r - 2.6));
      caveGroup.add(sp); forkSigns[id] = sp;
    }
    // 岩台 ×2（踏震避難點，落石仍覆蓋）
    for (const p of platforms) {
      const plat = new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r + 0.7, p.h, 18),
        mat(0x8a7a62, 1, { flatShading: true, map: texRep(rockTex, 4, 1) }));
      plat.position.set(p.x, p.h / 2, p.z); plat.castShadow = true; plat.receiveShadow = true;
      caveGroup.add(plat);
      const slabParts = [];
      for (let i = 0; i < 9; i++) { // 台緣疊岩＋台面苔蘚
        const a = i / 9 * Math.PI * 2;
        slabParts.push({ geo: rockGeo(),
          p: [p.x + Math.cos(a) * (p.r - 0.15), p.h - 0.12, p.z + Math.sin(a) * (p.r - 0.15)],
          r: [rr(0, 3), rr(0, 3), 0], s: [rr(0.7, 1.1), 0.42, rr(0.7, 1.1)],
          c: [0x71634e, 0x5d5142][i % 2] });
      }
      for (let i = 0; i < 6; i++)
        slabParts.push({ geo: new THREE.SphereGeometry(rr(0.4, 0.8), 8, 6),
          p: [p.x + rr(-2, 2), p.h + 0.04, p.z + rr(-2, 2)], s: [1, 0.2, 0.85],
          c: [0x4d6e3e, 0x5d7f42][i % 2] });
      const slabs = new THREE.Mesh(mergeGeo(slabParts), vcMat);
      slabs.castShadow = true; slabs.receiveShadow = true; caveGroup.add(slabs);
    }
    // 琥珀結晶簇（窟內微光來源意象）
    const cryParts = [];
    for (let i = 0; i < 52; i++) {
      const a = rr(0, Math.PI * 2), rad = rr(CAVE.r - 3.8, CAVE.r - 0.7);
      cryParts.push({ geo: new THREE.OctahedronGeometry(rr(0.22, 0.72)),
        p: [CX + Math.cos(a) * rad, rr(0.35, 5.2), CZ + Math.sin(a) * rad],
        r: [rr(-0.5, 0.5), rr(0, 3), rr(-0.5, 0.5)], s: [0.72, rr(1.5, 2.8), 0.72],
        c: [0xd9913a, 0xe8a94e, 0xc47f2e][i % 3] });
    }
    for (let i = 0; i < 12; i++) { // 水窪邊小簇
      const a = rr(0, Math.PI * 2), rad = rr(6.9, 8.2);
      cryParts.push({ geo: new THREE.OctahedronGeometry(rr(0.16, 0.34)),
        p: [CX + Math.cos(a) * rad, rr(0.25, 0.8), CZ + Math.sin(a) * rad],
        r: [rr(-0.4, 0.4), rr(0, 3), 0], s: [0.75, rr(1.6, 2.6), 0.75], c: 0xe0a040 });
    }
    caveCrystalMat = mat(0xffffff, 0.3,
      { vertexColors: true, emissive: 0x9a5c10, emissiveIntensity: 0.85 });
    caveCrystalMat.transparent = true; caveCrystalMat.opacity = 0.94;
    caveCrystalMat.flatShading = true;
    caveGroup.add(new THREE.Mesh(mergeGeo(cryParts), caveCrystalMat));
    { // 結晶折射碎光（晶簇位置的加色微粒，呼吸閃爍）
      const arr = new Float32Array(cryParts.length * 3);
      cryParts.forEach((cp, i) => arr.set(cp.p, i * 3));
      const gg = new THREE.BufferGeometry();
      gg.setAttribute("position", new THREE.BufferAttribute(arr, 3));
      crystalGlints = new THREE.Points(gg, new THREE.PointsMaterial({
        color: 0xffd9a0, size: 0.2, transparent: true, opacity: 0.5,
        depthWrite: false, blending: THREE.AdditiveBlending }));
      caveGroup.add(crystalGlints);
    }
    { // 霧氣層次：三層徑向漸層薄霧盤，緩慢反向旋轉
      const fogTex = canvasTex(256, (g, S2) => {
        const grad = g.createRadialGradient(128, 128, 18, 128, 128, 128);
        grad.addColorStop(0, "rgba(190,205,220,.55)");
        grad.addColorStop(0.62, "rgba(170,190,210,.28)");
        grad.addColorStop(1, "rgba(160,180,205,0)");
        g.fillStyle = grad; g.fillRect(0, 0, S2, S2);
        for (let i = 0; i < 60; i++) { // 霧團斑駁
          g.fillStyle = `rgba(200,214,228,${0.05 + rnd() * 0.1})`;
          g.beginPath(); g.ellipse(rnd() * S2, rnd() * S2, rr(16, 52), rr(8, 22), rnd() * 3, 0, 7); g.fill();
        }
      });
      fogTex.wrapS = fogTex.wrapT = THREE.ClampToEdgeWrapping;
      [[0.4, 25, 0.16], [0.95, 21, 0.12], [1.7, 16, 0.09]].forEach(([y, rad, op], i) => {
        const fog = new THREE.Mesh(new THREE.CircleGeometry(rad, 36),
          new THREE.MeshBasicMaterial({ map: fogTex, transparent: true, opacity: op,
            depthWrite: false, side: THREE.DoubleSide }));
        fog.rotation.x = -Math.PI / 2; fog.rotation.z = i * 1.7;
        fog.position.set(CX, y, CZ); fog.renderOrder = 3;
        fog.userData.spin = (i % 2 ? -1 : 1) * (0.014 + i * 0.008);
        caveGroup.add(fog); fogLayers.push(fog);
      });
    }
    // 入口岩門（南側，戰鬥中關閉）＋通關光門
    caveDoor = new THREE.Mesh(new THREE.BoxGeometry(6, 7, 1.2), mat(0x4c463e, 1));
    caveDoor.position.set(CX, 3.5, CZ + CAVE.r - 0.4); caveGroup.add(caveDoor);
    lightGate = new THREE.Group();
    const lgPlane = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 6.6),
      new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.55,
        side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    lgPlane.position.y = 3.3; lightGate.add(lgPlane);
    const lgSign = textSprite("轉移門", "通關出口", "#dff4ff", [6, 1.9]);
    lgSign.position.y = 8; lightGate.add(lgSign);
    lightGate.position.set(CX, 0, CZ + CAVE.r - 1.6);
    lightGate.visible = false; caveGroup.add(lightGate);
    // 窟內光照（低光＋水窪反光＋岔口微光；固定昏暗不隨夜間變暗）
    const amb = new THREE.AmbientLight(0x8fa5ba, 0.62); caveGroup.add(amb);
    const center = new THREE.PointLight(0xffd9a0, 1350, 82, 1.9);
    center.position.set(CX, 11, CZ); caveGroup.add(center);
    const puddleLight = new THREE.PointLight(0x7fc4de, 170, 28, 2);
    puddleLight.position.set(CX, 2.2, CZ); caveGroup.add(puddleLight);
    for (const sx of [-1, 1]) { // 壁面琥珀結晶暖光（左右對照光影）
      const amberLight = new THREE.PointLight(0xffa64e, 320, 34, 2);
      amberLight.position.set(CX + sx * (CAVE.r - 5), 4.5, CZ - 6);
      caveGroup.add(amberLight);
    }
  }
  function refreshForkSigns() {
    for (const z of ZONE_DEFS) {
      const old = forkSigns[z.id];
      const sp = textSprite(`${z.id} 區・${FORK_SPECIES[z.id] === "wolf" ? "狼道" : "豬道"}`,
        `指數 ${ecology.pop[z.id].toFixed(0)}`,
        ecology.pop[z.id] < 20 ? "#ff9d8a" : "#ffe4b3", [6.2, 1.95]);
      sp.position.copy(old.position);
      caveGroup.remove(old); caveGroup.add(sp); forkSigns[z.id] = sp;
    }
  }

  /* ---------- 程序巨獸加爾姆（體長 9m，深褐鬃毛結琥珀，右前蹄裂痕） ---------- */
  const bossGroup = new THREE.Group(); caveGroup.add(bossGroup);
  const body = new THREE.Group(); bossGroup.add(body);
  const legs = {}; let head, tail, maneMesh, crackGlow, jaw, earL, earR;
  let bodyMesh, tailTuft, crackLight, eyeMats = [];
  const maneBundles = { mesh: null, items: [] }; // 動態鬃毛束（instanced 擺動）
  {
    // 靜態零件全 merged（vertexColors）：body/head/jaw/每腿/tail 各 1 draw，控窟內預算
    const HIDE = 0x4b3626, DARK = 0x33241a, BELLY = 0x6b4e33, MANE = 0x241810, BONE = 0xe2d2ac;
    const sph = (w = 18, h = 13) => new THREE.SphereGeometry(1, w, h);
    const bodyParts = [
      { geo: sph(24, 17), p: [0, 3.1, -0.2], s: [2.05, 1.85, 4.1], c: HIDE },
      { geo: sph(20, 15), p: [0, 3.55, 2.35], s: [1.98, 1.85, 1.95], c: DARK },
      { geo: sph(18, 14), p: [0, 3.25, -2.9], s: [1.85, 1.7, 1.7], c: HIDE },
      { geo: sph(18, 13), p: [0, 2.35, -0.1], s: [1.72, 1.25, 3.4], c: BELLY },
      { geo: new THREE.CylinderGeometry(1.25, 1.65, 2.0, 14), p: [0, 3.7, 3.55], r: [1.05, 0, 0], c: DARK }
    ];
    for (const sx of [-1, 1]) {
      bodyParts.push({ geo: sph(15, 12), p: [sx * 1.55, 3.3, 2.45], s: [0.85, 1.25, 1.35], c: HIDE });
      bodyParts.push({ geo: sph(15, 12), p: [sx * 1.5, 3.2, -2.85], s: [0.88, 1.3, 1.45], c: HIDE });
      for (let i = 0; i < 4; i++) // 側腹傷疤群
        bodyParts.push({ geo: new THREE.BoxGeometry(0.05, rr(0.9, 1.5), 0.13),
          p: [sx * 2.02, 3.55 - i * 0.3, -0.6 + i * 0.42], r: [0.5, 0, sx * 0.12], c: 0xcbb894 });
    }
    bodyMesh = new THREE.Mesh(mergeGeo(bodyParts), bossFurMat);
    bodyMesh.castShadow = true; body.add(bodyMesh);
    // 頭部
    head = new THREE.Group(); head.position.set(0, 3.75, 4.3); body.add(head);
    const headParts = [
      { geo: sph(20, 15), p: [0, 0, 0], s: [1.1, 1.02, 1.42], c: HIDE },
      { geo: new THREE.CylinderGeometry(0.58, 0.94, 1.75, 13), p: [0, -0.34, 1.5],
        r: [Math.PI / 2 - 0.14, 0, 0], c: DARK },
      { geo: new THREE.SphereGeometry(0.54, 14, 11), p: [0, -0.18, 2.32], s: [1.18, 0.82, 0.72], c: 0x2a1c12 },
      { geo: new THREE.BoxGeometry(0.07, 1.05, 0.05), p: [-0.86, 0.28, 1.02],
        r: [0.15, -0.5, 0.5], c: 0xd8c2a0 } // 左眼傷疤
    ];
    for (const sx of [-1, 1]) {
      headParts.push({ geo: sph(13, 10), p: [sx * 0.82, -0.38, 0.55], s: [0.55, 0.62, 0.85], c: DARK });
      headParts.push({ geo: new THREE.BoxGeometry(0.62, 0.24, 0.5),
        p: [sx * 0.62, 0.52, 0.95], r: [0.25, sx * 0.2, sx * -0.28], c: DARK }); // 眉脊
      headParts.push({ geo: new THREE.SphereGeometry(0.13, 9, 7),
        p: [sx * 0.3, -0.12, 2.72], s: [1, 0.8, 0.5], c: 0x120b06 }); // 鼻孔
      headParts.push({ geo: new THREE.ConeGeometry(0.2, 1.35, 9),
        p: [sx * 0.84, -0.28, 1.78], r: [-0.38, 0, sx * -0.34], c: BONE }); // 獠牙基段
      headParts.push({ geo: new THREE.ConeGeometry(0.11, 1.05, 8),
        p: [sx * 1.08, 0.42, 1.98], r: [-0.72, 0, sx * -0.5], c: BONE }); // 獠牙尖（彎曲感）
      headParts.push({ geo: new THREE.ConeGeometry(0.08, 0.5, 6),
        p: [sx * 0.42, -0.78, 2.0], r: [Math.PI, 0, 0], c: BONE });
      headParts.push({ geo: new THREE.ConeGeometry(0.2, 0.66, 7),
        p: [sx * 1.02, 0.88, -0.42], s: [1, 1, 0.4], r: [0, 0, sx * -0.72], c: 0x8a5a4a }); // 耳內
      headParts.push({ geo: new THREE.SphereGeometry(0.075, 9, 7),
        p: [sx * 0.8, 0.3, 1.28], c: 0x140b04 }); // 瞳孔
    }
    const headMesh = new THREE.Mesh(mergeGeo(headParts), bossFurMat);
    headMesh.castShadow = true; head.add(headMesh);
    for (const sx of [-1, 1]) { // 耳（獨立 mesh 供姿態轉動）
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.05, 8),
        mat(0x6b5138, 0.95, { flatShading: true, map: furTex }));
      ear.position.set(sx * 1.08, 0.92, -0.55); ear.scale.set(1, 1, 0.62);
      ear.rotation.z = sx * -0.72; ear.castShadow = true; head.add(ear);
      if (sx < 0) earL = ear; else earR = ear;
      const eyeMat = mat(0xffb03a, 0.25, { emissive: 0xdd7000, emissiveIntensity: 2.0 });
      eyeMats.push(eyeMat);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), eyeMat);
      eye.position.set(sx * 0.74, 0.3, 1.14); head.add(eye);
    }
    jaw = new THREE.Group(); jaw.position.set(0, -0.72, 0.55); head.add(jaw);
    const jawParts = [
      { geo: new THREE.BoxGeometry(1.05, 0.42, 1.85), p: [0, -0.12, 0.85], c: DARK },
      { geo: sph(12, 9), p: [0, -0.3, 1.55], s: [0.52, 0.3, 0.55], c: BELLY }
    ];
    for (let i = 0; i < 6; i++)
      jawParts.push({ geo: new THREE.ConeGeometry(0.07, 0.34, 6),
        p: [-0.4 + i * 0.16, 0.18, 1.62 - Math.abs(i - 2.5) * 0.1], c: BONE });
    const jawMesh = new THREE.Mesh(mergeGeo(jawParts), bossFurMat);
    jawMesh.castShadow = true; jaw.add(jawMesh);
    // 鬃毛三層：背脊主鬃＋肩頸圍鬃＋頰鬃／鬍鬚／腹側垂毛（merged）＋琥珀結塊
    const maneParts = [], amberParts = [];
    for (let i = 0; i < 110; i++) {
      const t = i / 109, z = 3.9 - t * 7.9;
      const y = 4.95 - Math.abs(t - 0.18) * 1.9;
      const row = i % 3;
      maneParts.push({ geo: new THREE.ConeGeometry(rr(0.36, 0.62), rr(0.95, 1.85) * (1 - t * 0.3), 6),
        p: [(row - 1) * rr(0.45, 0.95) + rr(-0.2, 0.2), y - Math.abs(row - 1) * 0.55, z],
        r: [rr(-0.62, -0.15), 0, (row - 1) * rr(0.3, 0.62)],
        c: [MANE, 0x33200f, 0x1c120a, 0x3d2817][i % 4] });
      if (i % 6 === 0)
        amberParts.push({ geo: new THREE.OctahedronGeometry(rr(0.2, 0.44)),
          p: [rr(-1.45, 1.45), y - rr(0.6, 1.5), z + rr(-0.3, 0.3)],
          r: [rr(0, 2), rr(0, 3), 0], s: [0.8, 1.6, 0.8], c: 0xd9913a });
    }
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * Math.PI * 2;
      if (Math.sin(a) < -0.55) continue;
      maneParts.push({ geo: new THREE.ConeGeometry(rr(0.26, 0.44), rr(1.1, 1.9), 6),
        p: [Math.cos(a) * 1.72, 3.95 + Math.sin(a) * 1.55, 3.35 + rr(-0.35, 0.35)],
        r: [0, 0, a - Math.PI / 2 + rr(-0.2, 0.2)], c: [MANE, 0x33200f][i % 2] });
    }
    for (const sx of [-1, 1]) for (let i = 0; i < 12; i++)
      maneParts.push({ geo: new THREE.ConeGeometry(rr(0.2, 0.36), rr(0.9, 1.6), 6),
        p: [sx * rr(1.05, 1.35), rr(3.1, 4.3), rr(3.9, 4.7)],
        r: [rr(0.5, 1.0), 0, sx * rr(0.5, 0.95)], c: 0x2a1a0e });
    for (let i = 0; i < 14; i++)
      maneParts.push({ geo: new THREE.ConeGeometry(0.16, rr(0.8, 1.4), 6),
        p: [rr(-0.55, 0.55), 2.62, rr(4.9, 5.6)], r: [Math.PI + rr(-0.3, 0.3), 0, rr(-0.3, 0.3)], c: MANE });
    for (let i = 0; i < 30; i++) {
      const sx = i % 2 ? 1 : -1;
      maneParts.push({ geo: new THREE.ConeGeometry(rr(0.24, 0.42), rr(0.9, 1.6), 6),
        p: [sx * rr(1.55, 1.9), rr(1.9, 2.5), rr(-3.6, 2.6)],
        r: [Math.PI + rr(-0.25, 0.25), 0, sx * rr(0.15, 0.45)], c: [0x33200f, MANE][i % 2] });
    }
    maneMesh = new THREE.Mesh(mergeGeo(maneParts), bossManeMat); maneMesh.castShadow = true;
    body.add(maneMesh);
    body.add(new THREE.Mesh(mergeGeo(amberParts),
      mat(0xffffff, 0.32, { vertexColors: true, emissive: 0x8a5410, emissiveIntensity: 0.7 })));
    // 四肢（每腿 merged 1 draw）：大腿肌肉＋上下段＋膝＋蹄毛＋雙趾蹄
    const legDefs = [["FL", -1.28, 2.55], ["FR", 1.28, 2.55], ["BL", -1.34, -2.75], ["BR", 1.34, -2.75]];
    for (const [id, x, z] of legDefs) {
      const leg = new THREE.Group(); leg.position.set(x, 2.95, z); body.add(leg);
      const lp = [
        { geo: sph(14, 11), p: [0, -0.45, 0], s: [0.68, 0.95, 0.82], c: HIDE },
        { geo: new THREE.CylinderGeometry(0.5, 0.36, 1.75, 11), p: [0, -1.05, 0], c: HIDE },
        { geo: new THREE.SphereGeometry(0.4, 11, 9), p: [0, -1.95, 0.08], c: DARK },
        { geo: new THREE.CylinderGeometry(0.34, 0.28, 1.05, 10), p: [0, -2.42, 0], c: DARK }
      ];
      for (let i = 0; i < 5; i++)
        lp.push({ geo: new THREE.ConeGeometry(0.15, 0.62, 6),
          p: [rr(-0.3, 0.3), -2.62, rr(-0.42, -0.18)],
          r: [Math.PI - 0.5, 0, rr(-0.3, 0.3)], c: MANE });
      for (const sx of [-1, 1])
        lp.push({ geo: new THREE.BoxGeometry(0.36, 0.44, 0.92),
          p: [sx * 0.22, -2.78, 0.1], r: [0, sx * (id === "FR" ? 0.2 : 0.07), 0], c: 0x211710 });
      const legMesh = new THREE.Mesh(mergeGeo(lp), bossFurMat);
      legMesh.castShadow = true; leg.add(legMesh);
      if (id === "FR") {
        crackGlow = new THREE.Mesh(mergeGeo([
          { geo: new THREE.BoxGeometry(0.09, 0.42, 0.86), p: [0, -2.76, 0.12], c: 0xffcf7a },
          { geo: new THREE.BoxGeometry(0.05, 0.95, 0.05), p: [0.12, -2.15, 0.3], r: [0, 0, 0.22], c: 0xffcf7a }
        ]), mat(0xffffff, 0.3, { vertexColors: true, emissive: 0xff9a1e, emissiveIntensity: 2.4 }));
        leg.add(crackGlow);
        crackLight = new THREE.PointLight(0xff9a3c, 7, 8.5, 2);
        crackLight.position.set(0, -2.5, 0.5); leg.add(crackLight);
      }
      legs[id] = leg;
    }
    tail = new THREE.Group(); tail.position.set(0, 3.85, -4.25); body.add(tail);
    const tailMesh = new THREE.Mesh(mergeGeo([
      { geo: new THREE.CylinderGeometry(0.16, 0.08, 2.5, 8), p: [0, -1.15, -0.25], r: [0.22, 0, 0], c: DARK },
      { geo: new THREE.ConeGeometry(0.42, 1.25, 8), p: [0, -2.65, -0.52], r: [Math.PI - 0.2, 0, 0], c: MANE }
    ]), bossFurMat);
    tailMesh.castShadow = true; tail.add(tailMesh);
    tailTuft = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.5, 8),
      mat(0x4a3420, 0.96, { flatShading: true, map: furTex }));
    tailTuft.position.set(0, -2.85, -0.55); tailTuft.rotation.x = Math.PI - 0.2;
    tailTuft.castShadow = true; tail.add(tailTuft);
    tail.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.24),
      mat(0xd9913a, 0.35, { emissive: 0x8a5410, emissiveIntensity: 0.6 })));
    tail.children[1].position.set(0, -2.2, -0.45);
    tail.children[1].scale.set(0.8, 1.6, 0.8);
  }
  { // 動態鬃毛束：背脊雙列＋肩頸圍鬃＋頰側，instanced 單 draw 逐束擺動
    const items = [];
    for (let i = 0; i < 52; i++) { // 背脊
      const t = i / 51, z = 3.8 - t * 7.6, y = 5.05 - Math.abs(t - 0.16) * 1.85;
      const sx = i % 2 ? 1 : -1;
      items.push({ p: [sx * rr(0.35, 1.0), y - rr(0.15, 0.6), z], len: rr(0.65, 1.25) * (1 - t * 0.3),
        rz: sx * rr(0.35, 0.7), rx: rr(-0.75, -0.35), ph: rr(0, 6.28) });
    }
    for (let i = 0; i < 26; i++) { // 肩頸圍鬃
      const a = (i / 26) * Math.PI * 2;
      if (Math.sin(a) < -0.5) continue;
      items.push({ p: [Math.cos(a) * 1.85, 4.0 + Math.sin(a) * 1.65, 3.3 + rr(-0.3, 0.3)],
        len: rr(0.45, 0.9), rz: a - Math.PI / 2 + rr(-0.2, 0.2), rx: rr(-0.65, -0.3), ph: rr(0, 6.28) });
    }
    for (const sx of [-1, 1]) for (let i = 0; i < 9; i++) // 頰鬃垂束
      items.push({ p: [sx * rr(1.15, 1.45), rr(3.2, 4.2), rr(3.9, 4.6)], len: rr(0.65, 1.1),
        rz: sx * rr(0.55, 0.95), rx: rr(0.45, 0.85), ph: rr(0, 6.28) });
    const geo = new THREE.ConeGeometry(0.38, 1, 7, 1, true);
    geo.translate(0, 0.5, 0); // 樞軸在毛根，擺動自然
    const im = new THREE.InstancedMesh(geo, bossManeMat, items.length);
    const cols = [0x2a1a0e, 0x3d2817, 0x1c120a, 0x4a3018];
    items.forEach((it, i) => im.setColorAt(i, new THREE.Color(cols[i % 4])));
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = true; im.frustumCulled = false;
    body.add(im);
    maneBundles.mesh = im; maneBundles.items = items;
  }
  const maneDummy = new THREE.Object3D();
  function swayMane(t, energy) {
    if (!maneBundles.mesh) return;
    maneBundles.items.forEach((it, i) => {
      const sway = Math.sin(t * (2.1 + energy * 3.2) + it.ph) * (0.07 + energy * 0.16);
      const lift = Math.sin(t * 1.6 + it.ph * 1.7) * 0.05 + energy * 0.12;
      maneDummy.position.set(it.p[0], it.p[1], it.p[2]);
      maneDummy.rotation.set(it.rx + sway * 0.7 - lift, 0, it.rz + sway);
      maneDummy.scale.set(1, it.len, 0.72);
      maneDummy.updateMatrix();
      maneBundles.mesh.setMatrixAt(i, maneDummy.matrix);
    });
    maneBundles.mesh.instanceMatrix.needsUpdate = true;
  }
  function bossTris() {
    let tris = 0;
    bossGroup.traverse(n => {
      if (n.isMesh) {
        const g = n.geometry;
        tris += (g.index ? g.index.count : g.attributes.position.count) / 3 *
          (n.isInstancedMesh ? n.count : 1);
      }
    });
    return Math.round(tris);
  }

  /* ---------- 召喚獸（merged 程序版；配色對齊野外同種 field.js，窟內變體結琥珀） ---------- */
  function minionGeo(kind) {
    const parts = [];
    if (kind === "boar") { // 野外狂暴野豬：hide 0x4a3a30／dark 0x352c25／snout 0x8a5a52／紅眼
      const hide = 0x4a3a30, dark = 0x352c25;
      parts.push({ geo: new THREE.SphereGeometry(0.72, 15, 12), p: [0, 0.88, -0.08], s: [0.82, 0.82, 1.28], c: hide });
      parts.push({ geo: new THREE.SphereGeometry(0.55, 13, 10), p: [0, 1.02, 0.42], s: [0.85, 0.9, 0.95], c: 0x56453a });
      parts.push({ geo: new THREE.SphereGeometry(0.5, 12, 9), p: [0, 0.68, -0.05], s: [0.78, 0.6, 1.2], c: 0x5d4a3a });
      for (let i = 0; i < 9; i++) // 背鬃（窟內變體：鬃尖結苔）
        parts.push({ geo: new THREE.ConeGeometry(0.17, 0.62 - i * 0.03, 6),
          p: [(i % 2 ? 0.14 : -0.14), 1.52 - i * 0.035, 0.62 - i * 0.19],
          r: [-0.42, 0, i % 2 ? 0.22 : -0.22], c: i % 3 === 2 ? 0x47663a : dark });
      parts.push({ geo: new THREE.SphereGeometry(0.42, 13, 11), p: [0, 0.92, 0.96], s: [0.85, 0.88, 1.05], c: hide });
      parts.push({ geo: new THREE.CylinderGeometry(0.21, 0.27, 0.42, 10), p: [0, 0.82, 1.4], r: [Math.PI / 2, 0, 0], c: 0x8a5a52 });
      for (const sx of [-1, 1]) {
        parts.push({ geo: new THREE.SphereGeometry(0.055, 8, 6), p: [sx * 0.09, 0.86, 1.62], c: 0x2a1a14 });
        parts.push({ geo: new THREE.ConeGeometry(0.06, 0.52, 7), p: [sx * 0.3, 0.8, 1.38], r: [-0.55, 0, sx * -0.72], c: 0xe8dcc0 });
        parts.push({ geo: new THREE.ConeGeometry(0.13, 0.36, 6), p: [sx * 0.3, 1.34, 0.83], r: [0, 0, sx * -0.5], c: dark });
        parts.push({ geo: new THREE.BoxGeometry(0.3, 0.09, 0.22), p: [sx * 0.24, 1.14, 1.24], r: [0.2, sx * 0.2, sx * -0.3], c: dark }); // 眉脊
      }
      parts.push({ geo: new THREE.CylinderGeometry(0.035, 0.05, 0.55, 6), p: [0, 1.05, -1.02], r: [0.8, 0, 0.25], c: dark });
      for (const [lx, lz] of [[-0.3, 0.52], [0.3, 0.52], [-0.32, -0.62], [0.32, -0.62]]) {
        parts.push({ geo: new THREE.CylinderGeometry(0.11, 0.08, 0.72, 7), p: [lx, 0.36, lz], c: dark });
        parts.push({ geo: new THREE.BoxGeometry(0.17, 0.12, 0.26), p: [lx, 0.06, lz + 0.04], c: 0x211710 });
      }
    } else { // 野外荒原巨狼：fur 0x5a6068／dark 0x34383e／pale 0xa9a39b／琥珀眼
      const fur = 0x5a6068, dark = 0x34383e, pale = 0xa9a39b;
      parts.push({ geo: new THREE.SphereGeometry(0.6, 15, 12), p: [0, 1.02, -0.12], s: [0.68, 0.74, 1.5], c: fur });
      parts.push({ geo: new THREE.SphereGeometry(0.5, 13, 10), p: [0, 1.1, 0.5], s: [0.75, 0.85, 0.95], c: 0x6a7078 });
      parts.push({ geo: new THREE.SphereGeometry(0.42, 12, 9), p: [0, 0.82, 0.1], s: [0.62, 0.55, 1.35], c: pale });
      for (let i = 0; i < 8; i++) // 背脊毛（窟內變體：夾苔）
        parts.push({ geo: new THREE.ConeGeometry(0.13, 0.42, 6),
          p: [(i % 2 ? 0.1 : -0.1), 1.48 - i * 0.03, 0.55 - i * 0.2],
          r: [-0.45, 0, i % 2 ? 0.25 : -0.25], c: i % 3 === 2 ? 0x47663a : dark });
      parts.push({ geo: new THREE.SphereGeometry(0.34, 13, 11), p: [0, 1.32, 1.0], s: [0.82, 0.88, 1.1], c: fur });
      parts.push({ geo: new THREE.ConeGeometry(0.17, 0.62, 9), p: [0, 1.23, 1.5], r: [Math.PI / 2.15, 0, 0], s: [0.85, 1, 0.8], c: 0x4a5058 });
      parts.push({ geo: new THREE.SphereGeometry(0.07, 8, 6), p: [0, 1.28, 1.8], c: 0x1c1e22 });
      for (const sx of [-1, 1]) {
        parts.push({ geo: new THREE.ConeGeometry(0.11, 0.38, 6), p: [sx * 0.2, 1.7, 0.87], r: [0, 0, sx * -0.32], c: dark });
        parts.push({ geo: new THREE.ConeGeometry(0.16, 0.5, 6), p: [sx * 0.34, 1.18, 0.82], r: [0.6, 0, sx * 0.75], c: pale }); // 頰毛
        parts.push({ geo: new THREE.ConeGeometry(0.032, 0.2, 6), p: [sx * 0.09, 1.08, 1.67], r: [Math.PI, 0, 0], c: 0xe8dcc0 });
      }
      parts.push({ geo: new THREE.ConeGeometry(0.24, 1.05, 9), p: [0, 1.08, -1.28], r: [-1.15, 0, 0], s: [1, 1, 0.8], c: dark });
      parts.push({ geo: new THREE.ConeGeometry(0.16, 0.6, 8), p: [0, 0.82, -1.62], r: [-1.5, 0, 0], c: pale });
      for (const [lx, lz] of [[-0.24, 0.55], [0.24, 0.55], [-0.26, -0.68], [0.26, -0.68]]) {
        parts.push({ geo: new THREE.CylinderGeometry(0.085, 0.065, 0.95, 7), p: [lx, 0.47, lz], c: dark });
        parts.push({ geo: new THREE.BoxGeometry(0.15, 0.1, 0.28), p: [lx, 0.05, lz + 0.05], c: 0x24262b });
      }
    }
    return mergeGeo(parts);
  }
  // 發光細節（眼＋背上琥珀碎晶＝窟內變體標記），每隻 +1 draw
  function minionGlowGeo(kind) {
    const parts = [];
    const eyeP = kind === "boar" ? [[-0.24, 1.06, 1.26], [0.24, 1.06, 1.26]]
      : [[-0.17, 1.44, 1.27], [0.17, 1.44, 1.27]];
    for (const p of eyeP)
      parts.push({ geo: new THREE.SphereGeometry(0.052, 8, 7), p, c: 0xffc46b });
    for (let i = 0; i < 3; i++)
      parts.push({ geo: new THREE.OctahedronGeometry(0.09 - i * 0.02),
        p: [(i - 1) * 0.16, kind === "boar" ? 1.58 : 1.54, 0.25 - i * 0.3],
        s: [0.8, 1.9, 0.8], c: 0xd9913a });
    return mergeGeo(parts);
  }
  const minionGeos = { boar: minionGeo("boar"), wolf: minionGeo("wolf") };
  const minionGlowGeos = { boar: minionGlowGeo("boar"), wolf: minionGlowGeo("wolf") };
  const minions = [];
  function spawnMinion(kind, zone, enraged) {
    const [dx, dz] = FORK_DIRS[zone];
    const l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
    const mesh = new THREE.Mesh(minionGeos[kind],
      enraged ? mat(0xffd9c9, 0.92, { vertexColors: true, map: furTex, emissive: 0x661a08, emissiveIntensity: 0.55 })
        : mat(0xffffff, 0.96, { vertexColors: true, map: furTex, flatShading: true,
            emissive: 0xff5a3c, emissiveIntensity: 0 }));
    mesh.castShadow = true;
    const glow = new THREE.Mesh(minionGlowGeos[kind],
      mat(0xffffff, 0.3, { vertexColors: true,
        emissive: enraged ? 0xcc2200 : 0xcc7700, emissiveIntensity: enraged ? 2.2 : 1.5 }));
    mesh.add(glow);
    const m = { kind, zone, enraged, mesh,
      pos: new THREE.Vector3(CX + ux * (CAVE.r - 3) + rr(-1.6, 1.6), 0, CZ + uz * (CAVE.r - 3) + rr(-1.6, 1.6)),
      hp: MINION[kind].hp * (enraged ? 1.4 : 1), maxHp: MINION[kind].hp * (enraged ? 1.4 : 1),
      atkCd: rr(0.4, 1), stun: 0, phase: rr(0, 6), yaw: Math.atan2(-ux, -uz), dead: false, flash: 0 };
    mesh.position.copy(m.pos); caveGroup.add(mesh);
    burst(m.pos.x, 0.3, m.pos.z, 12, DUST, 2.6, 1.8, 0.75);
    minions.push(m);
    return m;
  }
  function clearMinions() {
    for (const m of minions) caveGroup.remove(m.mesh);
    minions.length = 0;
  }

  /* ---------- 粒子池（單一 Points：塵土／碎片／鼻息／衝鋒揚塵） ---------- */
  const PMAX = 460;
  const pPos = new Float32Array(PMAX * 3), pCol = new Float32Array(PMAX * 3);
  const pVel = new Float32Array(PMAX * 3), pLife = new Float32Array(PMAX);
  const pGrav = new Float32Array(PMAX);
  let pCursor = 0;
  for (let i = 0; i < PMAX; i++) pPos[i * 3 + 1] = -60;
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
  const pPoints = new THREE.Points(pGeo, new THREE.PointsMaterial({
    size: 0.24, vertexColors: true, transparent: true, opacity: 0.88,
    depthWrite: false }));
  pPoints.frustumCulled = false; pPoints.renderOrder = 4;
  caveGroup.add(pPoints);
  const tmpColor = new THREE.Color();
  function spawnP(x, y, z, vx, vy, vz, life, color, grav = 3.2) {
    const i = pCursor; pCursor = (pCursor + 1) % PMAX;
    pPos.set([x, y, z], i * 3); pVel.set([vx, vy, vz], i * 3);
    tmpColor.set(color); pCol.set([tmpColor.r, tmpColor.g, tmpColor.b], i * 3);
    pLife[i] = life; pGrav[i] = grav;
  }
  function burst(x, y, z, n, color, speed, up, life = 0.8, grav = 3.2) {
    for (let k = 0; k < n; k++) {
      const a = rr(0, Math.PI * 2), sp = speed * rr(0.35, 1);
      spawnP(x + rr(-0.4, 0.4), y + rr(0, 0.4), z + rr(-0.4, 0.4),
        Math.cos(a) * sp, up * rr(0.4, 1.15), Math.sin(a) * sp,
        life * rr(0.6, 1.25), Array.isArray(color) ? color[k % color.length] : color, grav);
    }
  }
  function updateParticles(dt) {
    let any = false;
    for (let i = 0; i < PMAX; i++) {
      if (pLife[i] <= 0) continue;
      any = true; pLife[i] -= dt;
      if (pLife[i] <= 0) { pPos[i * 3 + 1] = -60; continue; }
      pVel[i * 3 + 1] -= pGrav[i] * dt;
      const drag = Math.max(0, 1 - dt * 1.7);
      pVel[i * 3] *= drag; pVel[i * 3 + 2] *= drag;
      pPos[i * 3] += pVel[i * 3] * dt;
      pPos[i * 3 + 1] = Math.max(0.06, pPos[i * 3 + 1] + pVel[i * 3 + 1] * dt);
      pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
    }
    if (any) { pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true; }
  }
  const DUST = [0x9a8668, 0x7d6c52, 0xb39b74];
  const SHARD = [0xffc46b, 0x8a5a34, 0xd9913a, 0x5d4030];

  /* ---------- 落石／踏震預兆 ---------- */
  const rockfalls = [];
  for (let i = 0; i < 6; i++) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.9, 2.25, 28),
      new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.75,
        side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.12; ring.visible = false;
    caveGroup.add(ring);
    const rock = new THREE.Mesh(rockGeo(), mat(0x5a5348, 1));
    rock.scale.setScalar(1.15); rock.visible = false; caveGroup.add(rock);
    rockfalls.push({ ring, rock, x: 0, z: 0, t: -1 });
  }
  const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40),
    new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 0,
      side: THREE.DoubleSide, depthWrite: false }));
  shockRing.rotation.x = -Math.PI / 2; shockRing.position.y = 0.14; caveGroup.add(shockRing);
  const stompTelegraph = new THREE.Mesh(new THREE.RingGeometry(8.9, 9.5, 44),
    new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.5,
      side: THREE.DoubleSide, depthWrite: false }));
  stompTelegraph.rotation.x = -Math.PI / 2; stompTelegraph.position.y = 0.11;
  stompTelegraph.visible = false; caveGroup.add(stompTelegraph);
  const stompFill = new THREE.Mesh(new THREE.CircleGeometry(9.2, 44),
    new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.13,
      side: THREE.DoubleSide, depthWrite: false }));
  stompFill.rotation.x = -Math.PI / 2; stompFill.position.y = 0.1;
  stompFill.visible = false; caveGroup.add(stompFill);
  // 衝鋒車道預兆（windup 鎖定方向，Phase2 弧線仍以此為初始方向）
  const chargeLane = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 30),
    new THREE.MeshBasicMaterial({ color: 0xff7a3c, transparent: true, opacity: 0.27,
      side: THREE.DoubleSide, depthWrite: false }));
  chargeLane.rotation.x = -Math.PI / 2; chargeLane.position.y = 0.1;
  chargeLane.visible = false; caveGroup.add(chargeLane);
  const chargeLaneEdge = new THREE.Mesh(new THREE.RingGeometry(2.7, 3.05, 36),
    new THREE.MeshBasicMaterial({ color: 0xff7a3c, transparent: true, opacity: 0.55,
      side: THREE.DoubleSide, depthWrite: false }));
  chargeLaneEdge.rotation.x = -Math.PI / 2; chargeLaneEdge.position.y = 0.11;
  chargeLaneEdge.visible = false; caveGroup.add(chargeLaneEdge);
  // 咆哮／召喚蓄力環（收縮提示打斷窗）
  const roarRing = new THREE.Mesh(new THREE.RingGeometry(4.6, 5.1, 40),
    new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 0.7,
      side: THREE.DoubleSide, depthWrite: false }));
  roarRing.rotation.x = -Math.PI / 2; roarRing.position.y = 0.12;
  roarRing.visible = false; caveGroup.add(roarRing);
  const chargeChevrons = new THREE.Group();
  {
    const parts = [];
    for (let i = 0; i < 5; i++) for (const sx of [-1, 1])
      parts.push({ geo: new THREE.BoxGeometry(0.32, 0.03, 2.1),
        p: [sx * 0.95, 0, 4 + i * 5.4], r: [0, sx * 0.62, 0], c: 0xffa64e });
    const cm = new THREE.Mesh(mergeGeo(parts),
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.75,
        depthWrite: false }));
    chargeChevrons.add(cm); chargeChevrons.position.y = 0.13;
    chargeChevrons.visible = false; caveGroup.add(chargeChevrons);
  }
  function hideTelegraphs() {
    stompTelegraph.visible = false; stompFill.visible = false;
    chargeLane.visible = false; chargeLaneEdge.visible = false;
    chargeChevrons.visible = false;
    roarRing.visible = false;
  }

  /* ---------- Boss 狀態機 ---------- */
  const S = {
    active: false,        // 玩家在窟內
    fight: false,         // 戰鬥進行中（嗅聞後）
    state: "dormant",     // dormant|sniff|chase|windup|charge|stagger|breather|dead|cleared
    hp: BOSS_MAX_HP, phase: 1, route: null,
    pos: new THREE.Vector3(CX, 0, CZ - 13), yaw: 0,
    stateT: 0, atkTimer: 3, summonCd: 10, move: null,
    whistleUses: 0, whistleCdUntil: 0, clock: 0,
    atkScale: 1, buffUntil: 0, enrageAt: Infinity, enrageStacks: 0,
    weakUntil: 0, breatherUntil: 0, victoryFired: false, hitDone: false,
    chargeDir: [0, 1], pendingMove: null, stompLeft: 0, deathT: 0,
    flash: 0, dustTimer: 0, breathTimer: 0
  };
  function dmgScale() { return S.atkScale * (S.clock < S.buffUntil ? 1.2 : 1); }
  function hurtPlayer(base, label) {
    onPlayerDamage(Math.round(base * dmgScale()), label);
  }
  function setState(state, dur = 0) { S.state = state; S.stateT = dur; }

  function resetFight() {
    clearMinions();
    S.hp = BOSS_MAX_HP; S.phase = 1; S.fight = false; S.victoryFired = false;
    S.pos.set(CX, 0, CZ - 13); S.yaw = 0;
    S.whistleUses = 0; S.whistleCdUntil = 0; S.atkScale = 1;
    S.buffUntil = 0; S.enrageAt = Infinity; S.enrageStacks = 0;
    S.weakUntil = 0; S.breatherUntil = 0; S.summonCd = 10; S.atkTimer = 3;
    body.rotation.set(0, 0, 0); body.position.y = 0;
    S.flash = 0; bossFurMat.emissiveIntensity = 0; bossManeMat.emissiveIntensity = 0;
    pLife.fill(0); for (let i = 0; i < PMAX; i++) pPos[i * 3 + 1] = -60;
    pGeo.attributes.position.needsUpdate = true;
    lightGate.visible = false; caveDoor.visible = true;
    hideTelegraphs();
    for (const r of rockfalls) { r.t = -1; r.ring.visible = false; r.rock.visible = false; }
    S.move = null;
    setState("dormant");
    syncBossMesh(0);
  }
  function enterCave() {
    S.active = true;
    caveGroup.visible = true;
    refreshForkSigns();
    resetFight();
    // 進門嗅聞即時判定路線（assault 覆寫 > rest > drive）
    S.route = bossRoute(ecology.pop, ecology.rest).key;
    if (S.route === "assault") S.atkScale = 1.15; // 開場 1 層狂暴
    S.fight = true;
    setState("sniff", S.route === "rest" ? 3.5 : 2.2);
    if (onRoute) onRoute(S.route);
    return S.route;
  }
  function exitCave() {
    S.active = false; S.fight = false;
    caveGroup.visible = false;
    resetFight();
  }
  function blowWhistle() {
    if (!S.active || !S.fight || S.state === "dead" || S.state === "cleared")
      return { ok: false, reason: "no-fight" };
    if (S.clock < S.whistleCdUntil)
      return { ok: false, reason: "cooldown", remain: Math.ceil(S.whistleCdUntil - S.clock) };
    S.whistleUses++;
    S.whistleCdUntil = S.clock + whistleCooldown(S.route);
    if (sfx) sfx("whistle");
    if (S.whistleUses >= 3) { // 第 3 次失效：適應哨音，優先追擊吹哨者
      toast("加爾姆甩了甩頭——牠已適應哨音！裂蹄轉向你，優先追擊吹哨者！", 5200);
      S.pendingMove = "charge"; S.atkTimer = Math.min(S.atkTimer, 0.4);
      return { ok: true, uses: S.whistleUses, adapted: true };
    }
    const interrupted = S.state === "windup" && (S.move === "roar" || S.move === "summon");
    for (const m of minions) m.stun = Math.max(m.stun, 2);
    if (interrupted) {
      hideTelegraphs();
      toast(`哨音打斷了${S.move === "roar" ? "蓄力咆哮" : "召喚長嚎"}！加爾姆僵直——輸出窗！`, 4200);
      setState("stagger", 1.6); S.weakUntil = S.clock + 1.6;
    } else {
      toast(`驅獸哨響起（第 ${S.whistleUses} 次）：獸群受驚僵直，加爾姆停頓。`, 4200);
      if (S.state === "chase") setState("stagger", 0.9);
    }
    return { ok: true, uses: S.whistleUses, interrupted };
  }
  /* 玩家攻擊判定：回傳 null 未命中；弱點窗（撞牆/僵直）後方命中傷害 ×2，
     蓄力咆哮中集火後腿可打斷。召喚獸優先於 Boss 本體（近者先中）。 */
  function tryHit(px, pz, reach, fx, fz, baseDmg) {
    if (!S.active) return null;
    let bestMinion = null, bestD = 1e9;
    for (const m of minions) {
      if (m.dead) continue;
      const dx = m.pos.x - px, dz = m.pos.z - pz, d = Math.hypot(dx, dz);
      if (d < reach + 0.9 && d < bestD && (dx * fx + dz * fz) / Math.max(0.001, d) > 0.2) {
        bestMinion = m; bestD = d;
      }
    }
    const bdx = S.pos.x - px, bdz = S.pos.z - pz, bd = Math.hypot(bdx, bdz);
    const bossInReach = S.fight && S.state !== "dead" && S.state !== "cleared" &&
      bd < reach + 3.4 && (bdx * fx + bdz * fz) / Math.max(0.001, bd) > 0.05;
    if (bestMinion && (!bossInReach || bestD < bd - 2.5)) {
      bestMinion.hp -= baseDmg;
      bestMinion.flash = 1;
      burst(bestMinion.pos.x, 1.15, bestMinion.pos.z, 13, SHARD, 3.2, 2.6, 0.65, 5.5);
      floater(bestMinion.pos.x, 2.1, bestMinion.pos.z, String(baseDmg), "#ffd166");
      if (bestMinion.hp <= 0) {
        bestMinion.dead = true; caveGroup.remove(bestMinion.mesh);
        burst(bestMinion.pos.x, 0.9, bestMinion.pos.z, 30, [...SHARD, 0x9fd4e8], 4.4, 3.4, 0.95, 4.2);
        toast(`${MINION[bestMinion.kind].name}被擊退（召喚獸無掉落）`, 2600);
      }
      return { hit: MINION[bestMinion.kind].name, dmg: baseDmg, killed: bestMinion.dead };
    }
    if (!bossInReach) return null;
    // 後方判定：玩家位於 Boss 後半身（後腿關節）
    const bfx = Math.sin(S.yaw), bfz = Math.cos(S.yaw);
    const behind = ((px - S.pos.x) * bfx + (pz - S.pos.z) * bfz) < -1.2;
    const weak = behind && (S.clock < S.weakUntil || S.state === "stagger" || S.state === "breather");
    let dmg = baseDmg * (weak ? 2 : 1);
    if (S.state === "windup" && S.move === "roar" && behind) {
      toast("集火後腿關節——蓄力咆哮被打斷！", 4200);
      setState("stagger", 1.8); S.weakUntil = S.clock + 1.8; dmg = baseDmg * 2;
    }
    S.hp = Math.max(0, S.hp - dmg);
    S.flash = 1;
    burst(px + fx * 1.6, 2.7, pz + fz * 1.6, weak ? 26 : 15, SHARD, 3.8, 3.0, 0.75, 5.5);
    floater(S.pos.x, 5.6, S.pos.z, String(Math.round(dmg)), weak ? "#ffe27a" : "#ffd166");
    const newPhase = phaseOf(S.hp);
    if (S.hp <= 0) startDeath();
    else if (newPhase > S.phase) {
      S.phase = newPhase;
      if (newPhase === 3) { S.enrageAt = S.clock + 300; }
      // 喘息窗：階段轉換 Boss 退開喘息 5 秒，玩家緩回（批一回復方式）
      setState("breather", 5); S.breatherUntil = S.clock + 5;
      S.weakUntil = S.clock + 5;
      toast(newPhase === 2
        ? "加爾姆舊傷迸裂、怒吼震窟——喘息窗 5 秒，HP 緩回，抓緊輸出或拉開距離！"
        : "最後一課：加爾姆不再召喚，招式加快——喘息窗 5 秒，狂暴計時 5 分鐘開始！", 5600);
      if (sfx) sfx("roar");
    }
    return { hit: BOSS_NAME, dmg: Math.round(dmg), weak, hp: S.hp, phase: S.phase, killed: S.hp <= 0 };
  }
  function startDeath() {
    setState("dead"); S.deathT = 0; S.fight = false;
    burst(S.pos.x, 3.2, S.pos.z, 90, [...SHARD, 0xffe4b3], 6.5, 5.2, 1.5, 3.6);
    for (const m of minions) m.stun = 999; // 獸群退走（淡出移除）
    hideTelegraphs();
    if (sfx) sfx("roar");
  }
  function chooseMove(dist) {
    if (S.pendingMove) { const m = S.pendingMove; S.pendingMove = null; return m; }
    const alive = minions.filter(m => !m.dead).length;
    const options = [];
    if (dist < 12) options.push("stomp", "stomp");
    if (dist >= 7) options.push("charge", "charge");
    if (S.phase < 3 && S.summonCd <= 0 && alive < 4) options.push("summon");
    if (S.phase >= 2) options.push("rockfall", "roar");
    if (S.phase === 3) options.push("triple");
    if (!options.length) options.push("charge");
    return options[Math.floor(Math.random() * options.length)];
  }
  function startWindup(move) {
    S.move = move; S.hitDone = false;
    const dur = { stomp: 1.0, triple: 1.0, charge: 0.9, summon: 1.2, rockfall: 1.0, roar: 1.5 }[move];
    setState("windup", dur);
    hideTelegraphs();
    if (move === "stomp" || move === "triple") {
      stompTelegraph.visible = true; stompFill.visible = true;
      stompTelegraph.position.set(S.pos.x, 0.11, S.pos.z);
      stompFill.position.set(S.pos.x, 0.1, S.pos.z);
    }
    if (move === "charge") { // 刨地鎖定方向（Phase2 弧線追蹤在衝鋒中微調）
      const dx = player.pos.x - S.pos.x, dz = player.pos.z - S.pos.z;
      const l = Math.hypot(dx, dz) || 1;
      S.chargeDir = [dx / l, dz / l];
      chargeLane.visible = true; chargeLaneEdge.visible = true;
      chargeLane.position.set(S.pos.x + S.chargeDir[0] * 15, 0.1,
        S.pos.z + S.chargeDir[1] * 15);
      chargeLane.rotation.z = -Math.atan2(S.chargeDir[0], S.chargeDir[1]);
      chargeLaneEdge.position.set(S.pos.x, 0.11, S.pos.z);
      chargeChevrons.visible = true;
      chargeChevrons.position.set(S.pos.x, 0.13, S.pos.z);
      chargeChevrons.rotation.y = Math.atan2(S.chargeDir[0], S.chargeDir[1]);
    }
    if (move === "roar" || move === "summon") {
      roarRing.visible = true;
      roarRing.position.set(S.pos.x, 0.12, S.pos.z);
      roarRing.scale.setScalar(1.6);
    }
    if (sfx) sfx(move === "roar" || move === "summon" ? "roar" : "paw");
  }
  function executeMove() {
    const move = S.move;
    hideTelegraphs();
    if (move === "stomp" || move === "triple") {
      if (sfx) sfx("stomp");
      shockRing.position.set(S.pos.x, 0.14, S.pos.z);
      shockRing.scale.setScalar(1); shockRing.material.opacity = 0.85;
      burst(S.pos.x, 0.25, S.pos.z, 52, DUST, 8.5, 2.6, 1.05, 2.4);
      burst(S.pos.x, 0.4, S.pos.z, 16, SHARD, 5.5, 4.2, 0.8, 6);
      const d = Math.hypot(player.pos.x - S.pos.x, player.pos.z - S.pos.z);
      if (d < 9.5 && player.pos.y < 0.55) hurtPlayer(2400, "裂蹄踏震");
      if (!S.active) return; // 玩家死亡已離窟重置，不再覆寫狀態
      if (move === "triple" && S.stompLeft > 0) {
        S.stompLeft--; startWindup("triple"); return;
      }
      setState("chase"); S.atkTimer = atkInterval();
    } else if (move === "charge") {
      setState("charge", 2.4);
    } else if (move === "summon") {
      const plan = wavePlan(ecology.pop, ecology.rest, S.route);
      const alive = minions.filter(m => !m.dead).length;
      let room = 6 - alive, spawned = 0;
      for (const w of plan)
        for (let i = 0; i < w.count && room > 0; i++, room--, spawned++)
          spawnMinion(w.kind, w.zone, w.enraged);
      S.summonCd = 18;
      toast(spawned ? `獸道岔口湧入護王獸 ×${spawned}（依各區指數，召喚獸無掉落）`
        : "長嚎迴盪岔口——獸群已滿，未再增援", 4200);
      setState("chase"); S.atkTimer = atkInterval();
    } else if (move === "rockfall") {
      // 6 落石點：3 點追玩家位置、3 點固定散布（岩台亦覆蓋）
      rockfalls.forEach((r, i) => {
        if (i < 3) { r.x = player.pos.x + rr(-2.5, 2.5); r.z = player.pos.z + rr(-2.5, 2.5); }
        else { const a = rr(0, Math.PI * 2), rad = rr(8, 24); r.x = CX + Math.cos(a) * rad; r.z = CZ + Math.sin(a) * rad; }
        r.t = 0; r.ring.visible = true; r.rock.visible = false;
        r.ring.position.set(r.x, 0.12, r.z);
      });
      setState("chase"); S.atkTimer = atkInterval();
    } else if (move === "roar") {
      if (sfx) sfx("roar");
      S.buffUntil = S.clock + 30;
      hurtPlayer(0, "roar-stun"); // main 以 label 判定全場僵直（不扣血）
      toast("咆哮未被打斷——你被震僵 2 秒，加爾姆攻擊 +20%（30 秒）！", 5200);
      setState("chase"); S.atkTimer = atkInterval();
    }
  }
  function atkInterval() { return S.phase === 1 ? 4 : S.phase === 2 ? 3.2 : 2.5; }

  function syncBossMesh(t) {
    bossGroup.position.copy(S.pos);
    bossGroup.rotation.y = S.yaw;
    const breathe = Math.sin(t * 1.6) * 0.05;
    if (S.state !== "dead" && S.state !== "cleared") body.position.y = breathe;
    // 呼吸起伏（胸腹微張）＋重心微晃＋鬃毛束擺動（能量依狀態）
    const energy = S.state === "charge" ? 1 : S.state === "windup" ? 0.75
      : S.state === "chase" ? 0.45 : S.state === "sniff" ? 0.25 : 0.12;
    if (bodyMesh) {
      const bs = 1 + Math.sin(t * 1.6) * 0.014;
      bodyMesh.scale.set(bs, 1 + Math.sin(t * 1.6 + 0.7) * 0.01, 1);
    }
    swayMane(t, energy);
    if (S.state === "chase" || S.state === "dormant" || S.state === "sniff")
      body.rotation.z = Math.sin(t * 0.9) * 0.012;
    // 耳抖（左右錯相位偶發）＋眼光脈動＋蹄裂光脈動
    const flickL = (t % 4.7) < 0.22 ? Math.sin((t % 4.7) / 0.22 * Math.PI) * 0.5 : 0;
    const flickR = ((t + 2.3) % 5.9) < 0.22 ? Math.sin(((t + 2.3) % 5.9) / 0.22 * Math.PI) * 0.5 : 0;
    const eyeGlow = (S.state === "windup" || S.phase === 3 ? 2.7 : 1.9) + Math.sin(t * 3.4) * 0.35;
    for (const em of eyeMats) em.emissiveIntensity = eyeGlow;
    head.rotation.x = 0;
    if (jaw) jaw.rotation.x = 0.06;
    if (earL) earL.rotation.z = 0.72 + flickL;
    if (earR) earR.rotation.z = -0.72 - flickR;
    head.rotation.y = Math.sin(t * 0.7) * 0.045; // 警戒微轉頭
    if (maneMesh) maneMesh.scale.setScalar(1);
    if (S.state !== "dead" && S.state !== "cleared") {
      body.rotation.x = 0;
      if (S.state !== "stagger" && S.state !== "breather") body.rotation.z = 0;
    }
    if (S.state === "sniff") { // 低頭嗅聞、耳轉動
      head.rotation.x = 0.55 + Math.sin(t * 5) * 0.08;
      body.rotation.x = 0.05;
      if (earL) earL.rotation.z = 0.72 + Math.sin(t * 7) * 0.18;
      if (earR) earR.rotation.z = -0.72 - Math.cos(t * 6) * 0.18;
    } else if (S.state === "windup" && (S.move === "roar" || S.move === "summon")) {
      head.rotation.x = -0.55; // 仰頭蓄力
      if (jaw) jaw.rotation.x = 0.62; // 張顎
      body.rotation.x = -0.07;
      if (maneMesh) maneMesh.scale.setScalar(1.07 + Math.sin(t * 10) * 0.02); // 鬃毛膨脹
      if (roarRing.visible) { // 蓄力環收縮＝打斷窗倒數
        const k = Math.max(0.55, roarRing.scale.x - 0.012);
        roarRing.scale.setScalar(k);
        roarRing.material.opacity = 0.45 + Math.sin(t * 12) * 0.25;
      }
    } else if (S.state === "windup" && S.move === "charge") {
      head.rotation.x = 0.42; // 低頭亮獠牙
      body.rotation.x = 0.09;
      if (earL) earL.rotation.z = 1.25; // 耳貼後
      if (earR) earR.rotation.z = -1.25;
      legs.FR.rotation.x = Math.sin(t * 16) * 0.75; // 刨地
      chargeLane.material.opacity = 0.24 + Math.sin(t * 12) * 0.08;
    } else if (S.state === "windup" && (S.move === "stomp" || S.move === "triple")) {
      legs.FR.rotation.x = -1.3; // 高抬裂蹄
      body.rotation.x = -0.06;
      body.rotation.z = 0.07;
      head.rotation.x = 0.22;
      stompFill.material.opacity = 0.1 + Math.sin(t * 12) * 0.06;
    } else if (S.state === "charge") {
      head.rotation.x = 0.38;
      body.rotation.x = 0.07;
      if (jaw) jaw.rotation.x = 0.3;
    } else if (S.state === "stagger" || S.state === "breather") {
      body.rotation.z = Math.sin(t * 3) * 0.05;
      head.rotation.x = 0.32;
      if (jaw) jaw.rotation.x = 0.28 + Math.sin(t * 6) * 0.08; // 喘息
      if (earL) earL.rotation.z = 1.05;
      if (earR) earR.rotation.z = -1.05;
    }
    if (S.state !== "windup" || S.move === "rockfall") legs.FR.rotation.x *= 0.8;
    tail.rotation.x = Math.sin(t * 2.2) * 0.25;
    tail.rotation.z = Math.sin(t * (S.state === "windup" ? 7 : 2.6)) * 0.3;
    if (tailTuft) { // 尾簇滯後擺動
      tailTuft.rotation.z = Math.sin(t * (S.state === "windup" ? 7 : 2.6) - 0.9) * 0.42;
      tailTuft.rotation.x = Math.PI - 0.2 + Math.sin(t * 2.2 - 0.7) * 0.3;
    }
    if (chargeChevrons.visible) // 車道箭頭流動提示衝鋒方向
      chargeChevrons.children[0].material.opacity = 0.5 + Math.sin(t * 11) * 0.3;
    const crackPulse = S.clock < S.weakUntil ? 3.8
      : S.state === "windup" && (S.move === "stomp" || S.move === "triple")
        ? 3.2 + Math.sin(t * 13) * 0.9 : 2.0 + Math.sin(t * 4.2) * 0.65;
    if (crackGlow) crackGlow.material.emissiveIntensity = crackPulse;
    if (crackLight) crackLight.intensity = crackPulse * 3.4;
  }
  function update(dt, now) {
    if (!S.active) return;
    S.clock += dt;
    const t = now / 1000;
    // 氛圍動畫：浮塵漂移、結晶呼吸光、天光柱微閃
    if (dustMotes) { dustMotes.rotation.y = t * 0.008; dustMotes.position.y = Math.sin(t * 0.4) * 0.25; }
    if (caveCrystalMat) caveCrystalMat.emissiveIntensity = 0.8 + Math.sin(t * 1.8) * 0.18;
    if (lightShaft) lightShaft.material.opacity = 0.06 + Math.sin(t * 0.7) * 0.018;
    for (const fog of fogLayers) fog.rotation.z += fog.userData.spin * dt;
    if (crystalGlints) crystalGlints.material.opacity = 0.34 + Math.sin(t * 2.6) * 0.2;
    if (puddleGlints) puddleGlints.material.opacity = 0.38 + Math.sin(t * 1.9) * 0.17;
    if (puddleCore) { const ps = 1 + Math.sin(t * 0.9) * 0.012; puddleCore.scale.set(ps, ps, 1); }
    for (const ring of dripRings) {
      const p = (t * 0.55 + ring.userData.phase) % 1;
      ring.scale.setScalar(0.25 + p * 1.5);
      ring.material.opacity = 0.42 * (1 - p);
    }
    updateParticles(dt);
    if (S.flash > 0) { // 受擊閃爍衰減
      S.flash = Math.max(0, S.flash - dt * 5.5);
      bossFurMat.emissiveIntensity = S.flash * 0.38;
      bossManeMat.emissiveIntensity = S.flash * 0.26;
    }
    // 水窪漣漪
    ripples.forEach((ring, i) => {
      const p = ((t * 0.35 + i / 3) % 1);
      ring.scale.setScalar(0.6 + p * 5.2);
      ring.material.opacity = 0.35 * (1 - p);
    });
    if (shockRing.material.opacity > 0) {
      shockRing.scale.addScalar(dt * 16);
      shockRing.material.opacity = Math.max(0, shockRing.material.opacity - dt * 1.6);
    }
    // 落石
    for (const r of rockfalls) {
      if (r.t < 0) continue;
      r.t += dt;
      if (r.t < 0.85) {
        r.ring.material.opacity = 0.45 + Math.sin(t * 14) * 0.3;
        if (rnd() < dt * 8) // 穹頂落塵預兆
          spawnP(r.x + rr(-1.4, 1.4), rr(6, 10), r.z + rr(-1.4, 1.4),
            rr(-0.4, 0.4), rr(-2.4, -1.2), rr(-0.4, 0.4), rr(0.7, 1.3),
            DUST[1], 0.6);
      }
      else if (r.t < 1.3) {
        r.rock.visible = true;
        const p = (r.t - 0.85) / 0.45;
        r.rock.position.set(r.x, 11 * (1 - p) + 0.8, r.z);
        r.rock.rotation.x += dt * 7;
        if (rnd() < dt * 34) spawnP(r.x + rr(-0.7, 0.7), r.rock.position.y + 0.8, r.z + rr(-0.7, 0.7),
          rr(-0.6, 0.6), 0.6, rr(-0.6, 0.6), 0.55, DUST[0], 0.8);
      } else {
        if (r.rock.visible) {
          r.rock.position.y = 0.8;
          burst(r.x, 0.3, r.z, 26, DUST, 4.6, 2.8, 0.95, 2.6);
          if (Math.hypot(player.pos.x - r.x, player.pos.z - r.z) < 2.3)
            hurtPlayer(2200, "落石踏震");
          if (sfx) sfx("stomp");
        }
        r.ring.visible = false;
        if (r.t > 2.2) { r.t = -1; r.rock.visible = false; }
      }
    }
    // 召喚獸 AI
    for (const m of minions) {
      if (m.dead) continue;
      if (S.state === "dead" || S.state === "cleared") { // 退走岔口
        const [dx, dz] = FORK_DIRS[m.zone], l = Math.hypot(dx, dz);
        m.pos.x += dx / l * 6 * dt; m.pos.z += dz / l * 6 * dt;
        m.yaw = Math.atan2(dx / l, dz / l);
        if (Math.hypot(m.pos.x - CX, m.pos.z - CZ) > CAVE.r - 1.5) {
          m.dead = true; caveGroup.remove(m.mesh);
        }
      } else if (m.stun > 0) m.stun -= dt;
      else {
        const dx = player.pos.x - m.pos.x, dz = player.pos.z - m.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        m.yaw = Math.atan2(dx, dz);
        m.atkCd -= dt;
        if (d > MINION[m.kind].range) {
          const sp = MINION[m.kind].speed * (m.enraged ? 1.15 : 1);
          m.pos.x += dx / d * sp * dt; m.pos.z += dz / d * sp * dt;
          m.phase += dt * sp * 2.4;
        } else if (m.atkCd <= 0) {
          m.atkCd = 1.4;
          onPlayerDamage(Math.round(MINION[m.kind].dmg * (m.enraged ? 1.3 : 1)),
            MINION[m.kind].name);
        }
      }
      if (m.flash > 0) {
        m.flash = Math.max(0, m.flash - dt * 6);
        if (!m.enraged) m.mesh.material.emissiveIntensity = m.flash * 0.9;
      }
      m.mesh.position.set(m.pos.x, Math.abs(Math.sin(m.phase)) * 0.09, m.pos.z);
      const mb = 1 + Math.sin(t * 3.1 + m.phase) * 0.02;
      m.mesh.scale.set(mb, 1, 1);
      m.mesh.rotation.y = m.yaw;
      m.mesh.rotation.z = m.stun > 0 && S.state !== "dead" ? Math.sin(t * 9) * 0.06 : 0;
    }
    // Boss 本體
    if (S.state === "dead") {
      S.deathT += dt;
      // 轉身朝古森（南）走兩步倒下
      if (S.deathT < 1.4) {
        S.yaw += (0 - S.yaw) * Math.min(1, dt * 2.2);
        S.pos.z += dt * 1.6;
        body.position.y = Math.abs(Math.sin(t * 5)) * 0.12;
      } else {
        body.rotation.z = Math.min(Math.PI / 2 - 0.12, body.rotation.z + dt * 1.5);
        body.position.y = -Math.min(1.5, (S.deathT - 1.4) * 1.8);
      }
      if (S.deathT > 2.6 && !S.victoryFired) {
        S.victoryFired = true;
        setState("cleared");
        lightGate.visible = true; caveDoor.visible = false;
        clearMinions();
        if (onVictory) onVictory(S.route);
      }
      syncBossMesh(t); return;
    }
    if (!S.fight || S.state === "cleared" || S.state === "dormant") { syncBossMesh(t); return; }
    if (S.summonCd > 0) S.summonCd -= dt;
    if (S.phase === 3 && S.clock > S.enrageAt) {
      S.enrageAt = S.clock + 30; S.enrageStacks++;
      S.atkScale += 0.15;
      toast(`狂暴加深（第 ${S.enrageStacks} 階）：加爾姆攻擊上升！`, 4200);
    }
    const dx = player.pos.x - S.pos.x, dz = player.pos.z - S.pos.z;
    const dist = Math.hypot(dx, dz);
    S.stateT -= dt;
    if (S.state === "sniff" || S.state === "breather" || S.state === "stagger") {
      S.breathTimer -= dt;
      if (S.breathTimer <= 0) { // 鼻息白霧
        S.breathTimer = S.state === "sniff" ? 0.5 : 0.85;
        const fx = Math.sin(S.yaw), fz = Math.cos(S.yaw);
        for (let k = 0; k < 5; k++)
          spawnP(S.pos.x + fx * 6.3 + rr(-0.4, 0.4), 3.1 + rr(-0.2, 0.2),
            S.pos.z + fz * 6.3 + rr(-0.4, 0.4),
            fx * rr(1.2, 2.2), rr(-0.5, -0.1), fz * rr(1.2, 2.2),
            rr(0.7, 1.15), 0xd7e4ea, -0.35);
      }
    }
    if (S.state === "sniff") {
      S.yaw = Math.atan2(dx, dz);
      if (S.stateT <= 0) {
        toast(S.route === "assault"
          ? "嗅聞判定：強攻（assault）——有獵區崩落，加爾姆開場狂暴、鎖定你衝鋒！"
          : S.route === "rest"
            ? "嗅聞判定：休獵（rest）——獸群減半、哨音冷卻減半，先手窗開啟！"
            : "嗅聞判定：驅趕（drive）——波次依各區指數正常生成。", 5600);
        if (S.route === "assault") { S.pendingMove = "charge"; }
        setState("chase"); S.atkTimer = S.route === "rest" ? 2.2 : 1.2;
      }
    } else if (S.state === "chase") {
      const targetYaw = Math.atan2(dx, dz);
      let dy = targetYaw - S.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      S.yaw += Math.max(-dt * 1.5, Math.min(dt * 1.5, dy));
      if (dist > 6.5) {
        S.dustTimer -= dt;
        if (S.dustTimer <= 0) { // 踏步揚塵
          S.dustTimer = 0.34;
          burst(S.pos.x + rr(-1.6, 1.6), 0.18, S.pos.z + rr(-2.4, 2.4), 4, DUST, 1.5, 1.1, 0.7, 1.6);
        }
        const sp = (S.phase === 3 ? 4.6 : 3.8) * (S.route === "assault" ? 1.12 : 1);
        S.pos.x += Math.sin(S.yaw) * sp * dt;
        S.pos.z += Math.cos(S.yaw) * sp * dt;
        body.position.y = Math.abs(Math.sin(t * 6)) * 0.14;
        legs.FL.rotation.x = Math.sin(t * 6) * 0.5;
        legs.BR.rotation.x = Math.sin(t * 6) * 0.5;
        legs.FR.rotation.x = Math.sin(t * 6 + Math.PI) * 0.5;
        legs.BL.rotation.x = Math.sin(t * 6 + Math.PI) * 0.5;
      }
      S.atkTimer -= dt;
      if (S.atkTimer <= 0) {
        const move = chooseMove(dist);
        if (move === "triple") S.stompLeft = 2;
        startWindup(move);
      }
    } else if (S.state === "windup") {
      if (S.move !== "charge") S.yaw = Math.atan2(dx, dz);
      if (S.stateT <= 0) executeMove();
    } else if (S.state === "charge") {
      if (S.phase >= 2) { // 弧線追蹤衝鋒：方向向玩家微調（限幅）
        const want = Math.atan2(dx, dz);
        let cur = Math.atan2(S.chargeDir[0], S.chargeDir[1]);
        let dy = want - cur;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        cur += Math.max(-dt * 0.85, Math.min(dt * 0.85, dy));
        S.chargeDir = [Math.sin(cur), Math.cos(cur)];
      }
      S.yaw = Math.atan2(S.chargeDir[0], S.chargeDir[1]);
      S.dustTimer -= dt;
      if (S.dustTimer <= 0) { // 衝鋒揚塵尾流
        S.dustTimer = 0.07;
        burst(S.pos.x - S.chargeDir[0] * 3.4, 0.3, S.pos.z - S.chargeDir[1] * 3.4,
          5, DUST, 2.6, 2.0, 0.85, 1.8);
      }
      const sp = 16;
      S.pos.x += S.chargeDir[0] * sp * dt;
      S.pos.z += S.chargeDir[1] * sp * dt;
      body.position.y = Math.abs(Math.sin(t * 11)) * 0.2;
      legs.FL.rotation.x = Math.sin(t * 11) * 0.75;
      legs.BR.rotation.x = Math.sin(t * 11) * 0.75;
      legs.FR.rotation.x = Math.sin(t * 11 + Math.PI) * 0.75;
      legs.BL.rotation.x = Math.sin(t * 11 + Math.PI) * 0.75;
      if (!S.hitDone && Math.hypot(player.pos.x - S.pos.x, player.pos.z - S.pos.z) < 3.4) {
        S.hitDone = true;
        hurtPlayer(3000, "獸道衝鋒");
        if (!S.active) return;
      }
      const rad = Math.hypot(S.pos.x - CX, S.pos.z - CZ);
      if (rad > CAVE.r - 5.2) { // 撞牆：後腿關節暴露 3s 弱點窗
        S.pos.x = CX + (S.pos.x - CX) / rad * (CAVE.r - 5.2);
        S.pos.z = CZ + (S.pos.z - CZ) / rad * (CAVE.r - 5.2);
        burst(S.pos.x + S.chargeDir[0] * 4, 1.4, S.pos.z + S.chargeDir[1] * 4, 46, DUST, 5.5, 3.6, 1.1, 2.8);
        toast("衝鋒撞上岩壁——後腿關節暴露 3 秒，傷害 ×2！", 4200);
        if (sfx) sfx("stomp");
        setState("stagger", 3); S.weakUntil = S.clock + 3;
      } else if (S.stateT <= 0) {
        setState("chase"); S.atkTimer = atkInterval() * 0.7;
      }
    } else if (S.state === "stagger" || S.state === "breather") {
      if (S.stateT <= 0) { setState("chase"); S.atkTimer = atkInterval() * 0.6; }
    }
    // Boss 不出窟（半徑夾限）
    const rad = Math.hypot(S.pos.x - CX, S.pos.z - CZ);
    if (rad > CAVE.r - 4.6) {
      S.pos.x = CX + (S.pos.x - CX) / rad * (CAVE.r - 4.6);
      S.pos.z = CZ + (S.pos.z - CZ) / rad * (CAVE.r - 4.6);
    }
    syncBossMesh(t);
  }
  /* 玩家窟內碰撞：岩壁環夾限＋岩台高度（跳上 1.2m 躲踏震） */
  function resolvePlayer(pos) {
    const dx = pos.x - CX, dz = pos.z - CZ, rad = Math.hypot(dx, dz);
    const maxR = CAVE.r - 1.1;
    if (rad > maxR) { pos.x = CX + dx / rad * maxR; pos.z = CZ + dz / rad * maxR; }
    // Boss 本體推擠（不穿巨獸）
    if (S.fight && S.state !== "dead") {
      const bx = pos.x - S.pos.x, bz = pos.z - S.pos.z, bd = Math.hypot(bx, bz);
      if (bd > 0.01 && bd < 3.1) { pos.x = S.pos.x + bx / bd * 3.1; pos.z = S.pos.z + bz / bd * 3.1; }
    }
  }
  function groundY(x, z) {
    for (const p of platforms)
      if (Math.hypot(x - p.x, z - p.z) < p.r) return p.h;
    return 0;
  }
  function drawCallEstimate() {
    let calls = 0;
    caveGroup.traverse(n => { if (n.isMesh || n.isSprite) { if (n.visible) calls++; } });
    return calls;
  }
  resetFight();
  return {
    gateGroup, caveGroup, bossGroup,
    get active() { return S.active; },
    get fight() { return S.fight; },
    get cleared() { return S.state === "cleared"; },
    get breather() { return S.state === "breather"; },
    get state() { return S.state; },
    enterCave, exitCave, blowWhistle, tryHit, update, resolvePlayer, groundY,
    /* SAO 式旁邊跟隨血條資料（main 投影到螢幕）：Boss 5 段＋召喚獸 */
    bars() {
      const out = [];
      if (S.active && S.state !== "dead" && S.state !== "cleared")
        out.push({ id: "boss", kind: "boss", name: BOSS_NAME, level: 58,
          hp: Math.max(0, S.hp), maxHp: BOSS_MAX_HP, segments: 5,
          x: S.pos.x, y: 4.7, z: S.pos.z });
      for (const m of minions) if (!m.dead)
        out.push({ id: "minion", kind: "minion", name: MINION[m.kind].name + (m.enraged ? "・狂暴" : ""),
          level: m.enraged ? 57 : 55, hp: Math.max(0, m.hp), maxHp: m.maxHp, segments: 1,
          x: m.pos.x, y: 2.0, z: m.pos.z });
      return out;
    },
    stats() {
      return { hp: Math.ceil(S.hp), maxHp: BOSS_MAX_HP, phase: S.phase,
        route: S.route, state: S.state, move: S.move,
        whistleUses: S.whistleUses,
        whistleCdRemain: Math.max(0, Math.ceil(S.whistleCdUntil - S.clock)),
        minions: minions.filter(m => !m.dead).length,
        atkScale: +dmgScale().toFixed(2), bossTris: bossTris(),
        particles: pLife.reduce((a, v) => a + (v > 0 ? 1 : 0), 0),
        caveDraws: drawCallEstimate(),
        pos: { x: +S.pos.x.toFixed(1), z: +S.pos.z.toFixed(1) } };
    },
    // 驗證出口（harness 情境矩陣用，不影響遊玩）
    _test: { S, minions, spawnMinion, setHp(v) { S.hp = v; S.phase = phaseOf(v); },
      forceMove(move) { if (move === "triple") S.stompLeft = 2; startWindup(move); } }
  };
}
