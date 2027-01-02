/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 武器選擇＋購買（2026-12-23）
 * 職責：鍛造鋪武器架商店、已持有/裝備存檔、玩家武器模型切換、
 *       劍光顏色與攻速/距離/單發倍率（kernel.weaponStats 供戰鬥讀取）。
 * 依賴（kernel 共享）：CPart, makeSword, pc, player, playerSword, trail,
 *       openPanel, closePanels, refreshHUD, sfx, toast, bossFightActive, bossState
 * 匯出（kernel 共享）：weaponShop, weaponStats, openWeaponShop, grantWeapon
 * 規範：武器大類依 systems/items/WEAPONS_AND_GEAR_SPEC.md（無弓弩/槍械/法杖/元素魔法）；
 *       耐久第一期只顯示不損壞；Boss 戰中不可切換；舊存檔自動補起始武器。
 */

let kernel;
const SAVE_KEY = "sao055-weapons-v1";

const WEAPONS = [
  { id: "standard-sword", name: "制式直劍", category: "單手直劍", price: 0,
    weight_kg: 1.1, durability_max: 800, balance: "後重靈活", smith: "格朗札姆工坊",
    enhance_level: 0, trail: 0x7fc8f0, dmgMul: 1, speedMul: 1, rangeMul: 1, staggerMul: 1,
    bonus: {}, desc: "攻守均衡的攻略組制式劍，基準手感。" },
  { id: "snow-warhammer", name: "雪原戰錘", category: "單手鈍器", price: 33000,
    weight_kg: 2.4, durability_max: 1100, balance: "前重劈砍", smith: "布洛克",
    enhance_level: 0, trail: 0xbfe6fa, dmgMul: 1.05, speedMul: 0.8, rangeMul: 0.95, staggerMul: 1.35,
    bonus: { armored: 1.15 }, desc: "攻速 -20%，對重甲／骨骼 +15%，命中硬直更久。" },
  { id: "rift-greatsword", name: "裂谷雙手巨劍", category: "雙手巨劍", price: 44000,
    weight_kg: 4.6, durability_max: 1300, balance: "前重劈砍", smith: "布洛克",
    enhance_level: 0, trail: 0xffc46a, dmgMul: 1.45, speedMul: 0.65, rangeMul: 1.25, staggerMul: 1.2,
    bonus: {}, desc: "攻速 -35%，單發 +45%，攻擊距離 +25%，收招更慢。" },
  { id: "ironlord-hammer", name: "鑄鐵君主之錘", category: "單手鈍器", price: 55000, shopRemoved: true, /* Cardinal 估值參考，商店不賣 */
    weight_kg: 3.1, durability_max: 1600, balance: "前重劈砍", smith: "裂谷鑄鐵君主",
    enhance_level: 0, trail: 0xff7a29, dmgMul: 1.18, speedMul: 0.85, rangeMul: 1.05, staggerMul: 1.25,
    bonus: { lord: 1.12, construct: 1.12 }, safeZoneMul: 1.08,
    desc: "對君主系／機關造物 +12%，鐵砧安全圈內攻擊 +8%。只由 Boss 掉落，商店不賣。" },
];
const byId = id => WEAPONS.find(w => w.id === id) || WEAPONS[0];

let state = { ownedWeapons: ["standard-sword"], equippedWeapon: "standard-sword" };
let models = {};
let chip = null;

function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      const owned = Array.isArray(p.ownedWeapons)
        ? [...new Set(p.ownedWeapons.filter(id => WEAPONS.some(w => w.id === id)))] : [];
      if (!owned.includes("standard-sword")) owned.unshift("standard-sword");
      state = { ownedWeapons: owned,
        equippedWeapon: owned.includes(p.equippedWeapon) ? p.equippedWeapon : "standard-sword" };
    }
  } catch (e) { /* 存檔損壞用預設，不擋遊戲 */ }
}
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* 儲存空間不足/隱私模式：略過，不擋遊戲 */ } }

function bossLocked() {
  return !!(kernel.bossFightActive || kernel.bossState?.active ||
    kernel.bossState?.state === "intro");
}

/* ---- 武器外觀（threejs_game_art_quality：倒角造型、二三級細節、
   程序化 CanvasTexture、PBR 分級；不改數值/價格/邏輯） ---- */
const T = () => kernel.THREE;
function canvasTex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new (T()).CanvasTexture(c);
  t.anisotropy = 8; t.colorSpace = T().SRGBColorSpace;
  t.wrapS = t.wrapT = T().RepeatWrapping;
  return t;
}
const rng = seed => kernel.mulberry ? kernel.mulberry(seed) : Math.random;
/* 熔紋：深鐵底＋裂紋網絡；同圖作 emissiveMap（只留裂紋發光） */
function moltenTex() {
  const R = rng(550809);
  const cracks = [];
  for (let i = 0; i < 26; i++) {
    let x = R() * 512, y = R() * 512; const pts = [[x, y]];
    const n = 4 + (R() * 5 | 0);
    for (let j = 0; j < n; j++) { x += (R() - .5) * 150; y += (R() - .5) * 150; pts.push([x, y]); }
    cracks.push(pts);
  }
  const drawCracks = (g, glow) => cracks.forEach(pts => {
    g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
    g.strokeStyle = glow ? "rgba(255,110,20,.55)" : "rgba(20,14,10,.8)";
    g.lineWidth = glow ? 7 : 5; g.lineJoin = "round"; g.stroke();
    g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
    g.strokeStyle = glow ? "#ffd27a" : "#ff7a29"; g.lineWidth = 2; g.stroke();
  });
  const map = canvasTex(512, 512, g => {
    const gr = g.createLinearGradient(0, 0, 512, 512);
    gr.addColorStop(0, "#4a4f58"); gr.addColorStop(.5, "#33373f"); gr.addColorStop(1, "#454a53");
    g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) { // 鍛打錘痕與鏽斑
      g.globalAlpha = .05 + R() * .12;
      g.fillStyle = R() < .5 ? "#5d646f" : "#241f1a";
      g.beginPath(); g.ellipse(R() * 512, R() * 512, 4 + R() * 22, 3 + R() * 12, R() * 3, 0, 7); g.fill();
    }
    g.globalAlpha = 1; drawCracks(g, false);
  });
  const emissive = canvasTex(512, 512, g => {
    g.fillStyle = "#000"; g.fillRect(0, 0, 512, 512); drawCracks(g, true);
  });
  return { map, emissive };
}
/* 霜鋼：拉絲鋼＋霜花斑駁 */
function frostTex() {
  const R = rng(550450);
  return canvasTex(512, 512, g => {
    const gr = g.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, "#c3d4e2"); gr.addColorStop(.55, "#9fb4c4"); gr.addColorStop(1, "#b8cbda");
    g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 700; i++) { // 拉絲
      g.globalAlpha = .04 + R() * .09; g.strokeStyle = R() < .5 ? "#e8f2fa" : "#6e8598";
      const x = R() * 512; g.beginPath(); g.moveTo(x, R() * 200); g.lineTo(x + (R() - .5) * 8, 300 + R() * 212); g.stroke();
    }
    for (let i = 0; i < 130; i++) { // 霜花
      const x = R() * 512, y = R() * 512, r = 6 + R() * 30;
      const fg = g.createRadialGradient(x, y, 0, x, y, r);
      fg.addColorStop(0, "rgba(255,255,255,.85)"); fg.addColorStop(1, "rgba(255,255,255,0)");
      g.globalAlpha = .35 + R() * .5; g.fillStyle = fg;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.globalAlpha = .5; g.strokeStyle = "#ffffff"; g.lineWidth = 1;
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + R();
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke(); }
    }
    g.globalAlpha = 1;
  });
}
const _texCache = {};
/* 握柄纏繩：斜紋皮繩＋縫線（依顏色快取；各色組只用一種 repeat） */
function wrapTex(base, line) {
  const key = "wrap:" + base + "/" + line;
  if (_texCache[key]) return _texCache[key];
  return (_texCache[key] = canvasTex(256, 256, g => {
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    g.lineWidth = 13;
    for (let i = -8; i < 16; i++) {
      g.strokeStyle = i % 2 ? line : base;
      g.beginPath(); g.moveTo(i * 32, 266); g.lineTo(i * 32 + 128, -10); g.stroke();
      g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 2;
      g.beginPath(); g.moveTo(i * 32 + 8, 266); g.lineTo(i * 32 + 136, -10); g.stroke();
      g.lineWidth = 13;
    }
    g.strokeStyle = "rgba(255,230,190,.55)"; g.lineWidth = 1.6; g.setLineDash([5, 5]);
    for (let i = -8; i < 16; i++) {
      g.beginPath(); g.moveTo(i * 32 + 16, 266); g.lineTo(i * 32 + 144, -10); g.stroke();
    }
  }));
}
/* 刃面刻紋：血槽兩側細刻線＋符文點（透明底） */
function engraveTex(color) {
  const key = "engrave:" + color;
  if (_texCache[key]) return _texCache[key];
  const R = rng(550960);
  const t = canvasTex(128, 512, g => {
    g.clearRect(0, 0, 128, 512);
    g.strokeStyle = color; g.globalAlpha = .8; g.lineWidth = 2;
    [26, 102].forEach(x => { g.beginPath(); g.moveTo(x, 18); g.lineTo(x, 494); g.stroke(); });
    g.lineWidth = 1.4;
    for (let y = 44; y < 490; y += 42) { // 菱形刻記
      g.beginPath(); g.moveTo(64, y - 13); g.lineTo(78, y); g.lineTo(64, y + 13); g.lineTo(50, y);
      g.closePath(); g.stroke();
      g.beginPath(); g.arc(64, y, 2.6, 0, 7); g.fillStyle = color; g.fill();
    }
    for (let i = 0; i < 70; i++) { // 研磨細痕
      g.globalAlpha = .10 + R() * .16; g.strokeStyle = "#ffffff"; g.lineWidth = 1;
      const x = 14 + R() * 100; g.beginPath(); g.moveTo(x, R() * 512); g.lineTo(x + (R() - .5) * 6, R() * 512); g.stroke();
    }
  });
  t.wrapS = t.wrapT = T().ClampToEdgeWrapping;
  return (_texCache[key] = t);
}
function stdMat(o) { return new (T()).MeshStandardMaterial(o); }
function mesh(geo, mat, x, y, z, rx, ry, rz) {
  const m = new (T()).Mesh(geo, mat);
  m.position.set(x || 0, y || 0, z || 0);
  m.rotation.set(rx || 0, ry || 0, rz || 0);
  m.castShadow = true;
  return m;
}
function rbox(w, h, d, r) { return new (T()).RoundedBoxGeometry(w, h, d, 4, r); }
function rivets(parent, mat, cx, cy, cz, rx, ry, n, r, plane) {
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2;
    const s = mesh(new (T()).SphereGeometry(r, 12, 9), mat,
      cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, cz);
    if (plane === "yz") s.position.set(cx, cy + Math.sin(a) * ry, cz + Math.cos(a) * rx);
    s.scale.z = plane === "yz" ? 1 : .62;
    if (plane === "yz") s.scale.x = .62;
    parent.add(s);
  }
}
/* 螺旋纏繩（TubeGeometry 沿螺旋曲線） */
function spiralWrap(mat, y0, y1, radius, turns) {
  const pts = [];
  for (let i = 0; i <= 90; i++) {
    const t = i / 90, a = t * turns * Math.PI * 2;
    pts.push(new (T()).Vector3(Math.cos(a) * radius, y0 + (y1 - y0) * t, Math.sin(a) * radius));
  }
  return mesh(new (T()).TubeGeometry(new (T()).CatmullRomCurve3(pts), 120, .0062, 8), mat);
}

function buildHammer(kind) {
  const molten = kind === "molten";
  const g = new (T()).Group();
  const bandMat = stdMat(molten
    ? { color: 0x9a622e, metalness: .9, roughness: .34 }
    : { color: 0xd8e6f0, metalness: .92, roughness: .2 });
  const darkMetal = stdMat({ color: 0x565e68, metalness: .88, roughness: .42 });
  const leather = stdMat({ map: wrapTex(molten ? "#3d2a1a" : "#4a3722", molten ? "#5a3d24" : "#65492c"),
    roughness: .85, metalness: 0 });
  leather.map.repeat.set(2, 3);
  /* 錘柄：Lathe 旋轉體（握把微膨、頸部收細）＋纏繩紋理＋螺旋皮繩 */
  const profile = [[.001, -.30], [.030, -.29], [.034, -.22], [.027, -.10], [.025, .18],
    [.027, .48], [.031, .70], [.036, .80], [.001, .82]]
    .map(([x, y]) => new (T()).Vector2(x, y));
  g.add(mesh(new (T()).LatheGeometry(profile, 28), leather));
  g.add(spiralWrap(stdMat({ color: molten ? 0x2c1e12 : 0x5a4030, roughness: .9 }), -.16, .30, .0285, 7));
  /* 柄頭：Lathe 錘珠＋寶石＋箍環 */
  const pommel = [[.001, -.40], [.028, -.385], [.042, -.34], [.040, -.29], [.026, -.255], [.001, -.25]]
    .map(([x, y]) => new (T()).Vector2(x, y));
  g.add(mesh(new (T()).LatheGeometry(pommel, 28), bandMat));
  g.add(mesh(new (T()).TorusGeometry(.036, .007, 10, 28), darkMetal, 0, -.27, 0, Math.PI / 2));
  g.add(mesh(new (T()).IcosahedronGeometry(.020, 1),
    stdMat({ color: molten ? 0xff7a29 : 0x9fd8f2, emissive: molten ? 0xcc4400 : 0x2a6a8c,
      emissiveIntensity: .9, roughness: .25, metalness: .1 }), 0, -.345, .034));
  /* 錘頭主體：高分段 RoundedBox 倒角＋程序化紋理 */
  let headMat;
  if (molten) {
    const tx = moltenTex();
    headMat = stdMat({ map: tx.map, emissiveMap: tx.emissive, emissive: 0xffffff,
      emissiveIntensity: 1.35, metalness: .82, roughness: .48, bumpMap: tx.map, bumpScale: .6 });
  } else {
    const tx = frostTex();
    headMat = stdMat({ map: tx, metalness: .86, roughness: .34, bumpMap: tx, bumpScale: .35 });
  }
  const head = mesh(rbox(.46, .30, .30, .055), headMat, 0, .92, 0);
  g.add(head);
  /* 敲擊面：Lathe 倒角圓盤（兩端）＋同心刻環 */
  [-1, 1].forEach(s => {
    const face = [[.001, 0], [.105, 0], [.135, .018], [.145, .045], [.128, .070], [.001, .075]]
      .map(([x, y]) => new (T()).Vector2(x, y));
    const f = mesh(new (T()).LatheGeometry(face, 36), molten ? darkMetal : bandMat,
      s * .225, .92, 0, 0, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2);
    g.add(f);
    [.055, .095].forEach(r =>
      g.add(mesh(new (T()).TorusGeometry(r, .0045, 8, 36), bandMat, s * .298, .92, 0, 0, Math.PI / 2)));
    rivets(g, bandMat, s * .296, .92, 0, .118, .118, 8, .010, "yz");
  });
  /* 中央箍環＋上下飾環＋鉚釘列 */
  g.add(mesh(rbox(.13, .335, .335, .04), bandMat, 0, .92, 0));
  [-1, 1].forEach(s => {
    g.add(mesh(rbox(.035, .325, .325, .015), darkMetal, s * .105, .92, 0));
    rivets(g, bandMat, s * .105, .92, .166, 0, .125, 2, .009);
    rivets(g, bandMat, s * .105, .92, -.166, 0, .125, 2, .009);
  });
  rivets(g, darkMetal, 0, .92, .170, .042, .128, 8, .0095);
  rivets(g, darkMetal, 0, .92, -.170, .042, .128, 8, .0095);
  /* 頂刺：Lathe 錐體＋底座箍 */
  const spike = [[.001, 0], [.052, 0], [.058, .022], [.030, .05], [.016, .13], [.001, .21]]
    .map(([x, y]) => new (T()).Vector2(x, y));
  g.add(mesh(new (T()).LatheGeometry(spike, 28), bandMat, 0, 1.055, 0));
  g.add(mesh(new (T()).TorusGeometry(.055, .009, 10, 28), darkMetal, 0, 1.075, 0, Math.PI / 2));
  if (molten) {
    /* 熔核：高分段多面體＋內外發光層＋銅籠環（取代純色球） */
    const core = mesh(new (T()).IcosahedronGeometry(.052, 2),
      stdMat({ color: 0xffa63d, emissive: 0xff6a12, emissiveIntensity: 2.4, roughness: .3 }));
    core.position.set(0, .92, .168); core.scale.z = .55; g.add(core);
    const inner = mesh(new (T()).IcosahedronGeometry(.030, 2),
      new (T()).MeshBasicMaterial({ color: 0xffe6a8 }));
    inner.position.copy(core.position); inner.position.z += .012; inner.scale.z = .5; g.add(inner);
    [.068, .082].forEach((r, i) =>
      g.add(mesh(new (T()).TorusGeometry(r, .006, 10, 36), bandMat, 0, .92, .168, i * .7, i * 1.1)));
    const coreB = core.clone(); coreB.position.z = -.168; g.add(coreB);
    const innerB = inner.clone(); innerB.position.z = -.180; g.add(innerB);
  } else {
    /* 霜雪邊：頂面雪堆（壓扁球群）＋垂冰錐＋霜晶 */
    const snowMat = stdMat({ color: 0xf4faff, roughness: .95, metalness: 0 });
    const R = rng(550451);
    for (let i = 0; i < 9; i++) {
      const s = mesh(new (T()).SphereGeometry(.045 + R() * .05, 20, 14), snowMat,
        -.19 + i * .047 + (R() - .5) * .02, 1.062 + R() * .012, (R() - .5) * .16);
      s.scale.y = .38; g.add(s);
    }
    const iceMat = stdMat({ color: 0xcfeaf8, roughness: .18, metalness: .05,
      emissive: 0x1c4a63, emissiveIntensity: .35 });
    for (let i = 0; i < 7; i++) { // 冰錐垂在錘頭下緣
      const len = .05 + R() * .07;
      g.add(mesh(new (T()).ConeGeometry(.011 + R() * .007, len, 12), iceMat,
        -.18 + i * .06 + (R() - .5) * .02, .775 - len / 2, .10 + (R() - .5) * .08, Math.PI));
    }
    const crystalMat = stdMat({ color: 0xeaf6ff, roughness: .22, emissive: 0x2a5a78, emissiveIntensity: .4 });
    for (let i = 0; i < 6; i++) // 霜晶簇
      g.add(mesh(new (T()).IcosahedronGeometry(.014 + R() * .012, 0), crystalMat,
        -.16 + R() * .32, 1.05 + R() * .03, .12 + (R() - .5) * .05, R() * 3, R() * 3));
  }
  return g;
}

/* 劍類打磨：沿用 makeSword 輪廓，外加纏繩握柄、刃面刻紋、護手鉚釘/寶石 */
function decorateSword(len, opt) {
  const g = new (T()).Group();
  const sword = kernel.makeSword(opt.blade, opt.guard, len);
  if (opt.wide) sword.scale.set(1.7, 1, 1.5); // 巨劍大劍身（裝飾另掛不變形）
  g.add(sword);
  const gripMat = stdMat({ map: wrapTex(opt.grip[0], opt.grip[1]), roughness: .85, metalness: 0 });
  gripMat.map.repeat.set(2, 2);
  g.add(mesh(new (T()).CylinderGeometry(.0215, .0235, .27, 24), gripMat, 0, .018, 0));
  g.add(spiralWrap(stdMat({ color: opt.rope, roughness: .9 }), -.10, .135, .0235, 6));
  const guardMat = stdMat({ color: opt.guard, metalness: .92, roughness: .24 });
  [-1, 1].forEach(s => { // 護手端鉚釘＋中央寶石座
    g.add(mesh(new (T()).SphereGeometry(.011, 14, 10), guardMat, s * .168, .235, .016));
    g.add(mesh(new (T()).SphereGeometry(.011, 14, 10), guardMat, s * .168, .235, -.016));
  });
  g.add(mesh(new (T()).TorusGeometry(.026, .006, 10, 28), guardMat, 0, -.185, 0, Math.PI / 2));
  g.add(mesh(new (T()).IcosahedronGeometry(.017, 1),
    stdMat({ color: opt.gem, emissive: opt.gem, emissiveIntensity: .55, roughness: .25 }),
    0, -.205, 0));
  /* 刃面刻紋貼片（雙面，血槽兩側刻線＋菱形符文） */
  const engMat = new (T()).MeshStandardMaterial({ map: engraveTex(opt.engrave), transparent: true,
    metalness: .7, roughness: .35, polygonOffset: true, polygonOffsetFactor: -2,
    depthWrite: false, side: T().DoubleSide });
  const bw = opt.wide ? .105 : .062, bz = opt.wide ? .0165 : .0115;
  [-1, 1].forEach(s => {
    const e = mesh(new (T()).PlaneGeometry(bw, len * .74), engMat, 0, .24 + len * .44, s * bz);
    if (s < 0) e.rotation.y = Math.PI;
    e.castShadow = false; g.add(e);
  });
  if (opt.wide) { // 巨劍：刃根加厚肩＋裂谷刻痕環
    g.add(mesh(rbox(.13, .07, .034, .012), guardMat, 0, .27, 0));
    rivets(g, guardMat, 0, .27, .019, .045, 0, 2, .008);
    rivets(g, guardMat, 0, .27, -.019, .045, 0, 2, .008);
  }
  return g;
}

function buildModels() {
  models = {
    "standard-sword": decorateSword(1.12,
      { blade: 0xd6e2ec, guard: 0xc8a04e, grip: ["#2c2016", "#4a3722"], rope: 0x5a4030,
        gem: 0x8c1d18, engrave: "rgba(70,90,110,.9)" }),
    "snow-warhammer": buildHammer("snow"),
    "rift-greatsword": decorateSword(1.55,
      { blade: 0xc7d2dc, guard: 0x8a5a2e, grip: ["#33241a", "#553a26"], rope: 0x6e4a2e,
        gem: 0xffc46a, engrave: "rgba(122,78,38,.95)", wide: true }),
    "ironlord-hammer": buildHammer("molten"),
  };
  models["ironlord-hammer"].scale.setScalar(1.12);
  const hand = kernel.pc.armR.userData.hand;
  if (kernel.playerSword) kernel.playerSword.visible = false; // 起始劍改由本模組模型呈現
  Object.values(models).forEach(m => {
    m.position.set(0, 0.02, 0.03); m.rotation.x = 2.35; m.visible = false; hand.add(m);
  });
}

function applyEquipped() {
  const w = byId(state.equippedWeapon);
  Object.entries(models).forEach(([id, m]) => { m.visible = id === w.id; });
  kernel.weaponStats = { id: w.id, name: w.name, dmgMul: w.dmgMul, speedMul: w.speedMul,
    rangeMul: w.rangeMul, staggerMul: w.staggerMul, trail: w.trail,
    bonus: w.bonus, safeZoneMul: w.safeZoneMul || 1 };
  if (kernel.trail) {
    kernel.trail.material.uniforms.uCol.value.set(w.trail);
    kernel.trail.scale.setScalar(w.rangeMul); // trail 掛 scene 根節點、loop 每幀 position 設玩家位置，縮放只改環半徑不偏移
  }
  if (chip) chip.textContent = "武器 · " + w.name;
}

function equip(id, silent) {
  if (!state.ownedWeapons.includes(id)) return { ok: false, msg: "尚未持有這把武器" };
  if (bossLocked()) {
    if (!silent) kernel.toast("Boss 戰中不可切換武器", "先脫離戰鬥再換裝。", 2.6);
    return { ok: false, msg: "Boss 戰中不可切換" };
  }
  state.equippedWeapon = id; save(); applyEquipped();
  if (!silent) { kernel.sfx?.("chime"); kernel.toast("已裝備 · " + byId(id).name, byId(id).desc, 2.6); }
  return { ok: true };
}

function buy(id) {
  if (bossLocked()) {
    kernel.toast("Boss 戰中不可購買武器", "先脫離戰鬥再購買。", 2.6);
    return { ok: false, msg: "Boss 戰中不可購買" };
  }
  const w = byId(id), p = kernel.player;
  if (state.ownedWeapons.includes(id)) return equip(id);
  if (w.shopRemoved) {
    kernel.toast("商店不賣", `${w.name} 只由裂谷鑄鐵君主掉落。`, 3);
    return { ok: false, msg: "商店不賣" };
  }
  if (p.col < w.price) {
    kernel.toast("柯爾不足", `${w.name} 需要 ${w.price.toLocaleString("en-US")} 柯爾，目前 ${p.col.toLocaleString("en-US")}。`, 3);
    return { ok: false };
  }
  p.col -= w.price;
  state.ownedWeapons.push(id); save();
  kernel.persistCol?.(); // 扣款同步寫入 sao055-expansion-v1，重整不免費
  kernel.refreshHUD?.(); kernel.sfx?.("chime");
  kernel.toast("購買完成 · " + w.name, `-${w.price.toLocaleString("en-US")} 柯爾 · 鍛造師 ${w.smith}`, 3.2);
  equip(id, true);
  return { ok: true };
}

function grantWeapon(id, source) {
  if (state.ownedWeapons.includes(id)) return false;
  state.ownedWeapons.push(id); save();
  kernel.toast("獲得武器 · " + byId(id).name,
    source === "boss" ? "Last Attack Bonus 掉落，已加入裝備清單（選單可切換）。" : "已加入裝備清單。", 4);
  return true;
}

const fmt = n => n.toLocaleString("en-US");
const pct = v => (v >= 1 ? "+" : "") + Math.round((v - 1) * 100) + "%";

function renderShop() {
  const body = document.getElementById("xWeaponBody");
  const cur = byId(state.equippedWeapon);
  body.innerHTML = `<p style="color:#5d7484;font-size:12px">布洛克的武器架：買下即裝備，之後在選單「裝備」頁切換。
    Boss 戰中不可切換。持有柯爾 <b>${fmt(kernel.player.col)}</b></p>`;
  WEAPONS.filter(w => !w.shopRemoved || state.ownedWeapons.includes(w.id)).forEach(w => {
    const owned = state.ownedWeapons.includes(w.id);
    const equipped = state.equippedWeapon === w.id;
    const b = document.createElement("button");
    b.className = "xrow"; b.type = "button";
    b.disabled = equipped || (!owned && kernel.player.col < w.price);
    b.innerHTML = `<span><b>${w.name}</b><small>${w.category} · ${w.weight_kg}kg · 耐久 ${w.durability_max} · ${w.balance} · 鍛造師 ${w.smith}<br>
      ${w.desc}<br>與目前（${cur.name}）相比：單發 ${pct(w.dmgMul / cur.dmgMul)} · 攻速 ${pct(w.speedMul / cur.speedMul)} · 距離 ${pct(w.rangeMul / cur.rangeMul)}</small></span>
      <span class="tag">${equipped ? "裝備中" : owned ? "已持有 · 裝備" : fmt(w.price) + " 柯爾"}</span>`;
    b.addEventListener("click", () => { buy(w.id); renderShop(); });
    body.appendChild(b);
  });
}

function openWeaponShop() {
  renderShop();
  kernel.openPanel("panelWeaponShop");
}

export function register(context) {
  kernel = context;
  kernel.weaponShop = {
    list: () => WEAPONS.map(w => ({ ...w,
      owned: state.ownedWeapons.includes(w.id), equipped: state.equippedWeapon === w.id })),
    current: () => byId(state.equippedWeapon),
    equip, buy, bossLocked,
    sell(id) { const i = state.ownedWeapons.indexOf(id);
      if (i < 0 || id === "standard-sword" || state.equippedWeapon === id) return false;
      state.ownedWeapons.splice(i, 1); save(); return true; },
  };
  kernel.openWeaponShop = openWeaponShop;
  kernel.grantWeapon = grantWeapon;
}

export async function init(context) {
  kernel = context;
  load();
  buildModels();
  const panel = document.createElement("div");
  panel.className = "panel"; panel.id = "panelWeaponShop";
  panel.innerHTML = `<header><b>鍛造鋪武器架</b><span>WEAPONS · GRANZAM FORGE</span>
    <button class="x" aria-label="關閉">✕</button></header><div class="body" id="xWeaponBody"></div>`;
  document.body.appendChild(panel);
  panel.querySelector(".x").addEventListener("click", () => kernel.closePanels());
  const origClose = kernel.closePanels;
  kernel.closePanels = function () { origClose(); panel.style.display = "none"; };
  const style = document.createElement("style");
  style.textContent = `#weaponChip{position:fixed;z-index:6;left:16px;top:264px;pointer-events:none;
    background:rgba(11,18,25,.68);border:1px solid rgba(255,196,106,.45);color:#ffe9c8;
    padding:4px 10px;font-size:11.5px;letter-spacing:.08em;border-radius:3px;backdrop-filter:blur(4px)}
    body.modal-open #weaponChip,body.ui-modal #weaponChip{opacity:0;visibility:hidden}
    @media (max-width:640px){#weaponChip{top:246px;font-size:10.5px}}`;
  document.head.appendChild(style);
  chip = document.createElement("div"); chip.id = "weaponChip";
  document.body.appendChild(chip);
  applyEquipped();
}
