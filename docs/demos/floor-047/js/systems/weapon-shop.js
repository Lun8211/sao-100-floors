/**
 * 第 47 層 回憶之丘與繁花之城 — 花冠工坊武器櫃（2026-12-23）
 * 職責：本層專屬武器目錄、購買（花冠工坊櫃台）、持有/裝備存檔、
 * 程序化武器外觀變體、劍光顏色、攻速/距離/單發/斬擊弧倍率供戰鬥判定讀取。
 * 依專案武器規範：大類落於允許清單、無元素魔法、耐久只顯示不損壞（等共用規則）。
 * Boss 武器「繁花女王之冠」可商店購買（12,800 柯爾），也可由 Boss 掉落取得。
 * 依賴（kernel 共享）：THREE, player, anim, openChoices, toast, updateHUD, Snd, bossState
 * 匯出（kernel 共享）：weaponShop
 */

let kernel;

const SAVE_KEY = 'sao_f47_weapons_v1';

const WEAPONS = [
  { id: 'dew-blade', name: '晨露直劍', category: '單手直劍', price: 0, starter: true,
    weight_kg: 1.1, durability_max: 420, balance: '均衡', smith: '琳達斯寄售・工坊制式',
    enhance_level: 0, trail: 0x6fd4e8, blade: 0xd8e6f0, emissive: 0x3a6e8a,
    speed: 1.0, dmg: 1.0, range: 1.0, arc: 1.15, plantMul: 1.0,
    desc: '攻守均衡的起始直劍，晨露般清亮。' },
  { id: 'pollen-rapier', name: '花粉細劍・初綻', category: '細劍', price: 3600,
    weight_kg: 0.7, durability_max: 360, balance: '後重靈活', smith: '琳達斯寄售・花粉水晶鑲嵌',
    enhance_level: 0, trail: 0xffb8cc, blade: 0xf6e3ee, emissive: 0xb85a86,
    speed: 1.25, dmg: 0.85, range: 1.05, range3: 1.2, arc: 0.95, plantMul: 1.0,
    desc: '攻速 +25%、單發 -15%，第三段突刺距離 +20%。' },
  { id: 'vine-katana', name: '曲藤太刀・回憶', category: '曲刀／太刀', price: 7800,
    weight_kg: 1.3, durability_max: 480, balance: '前重劈砍', smith: '琳達斯寄售・曲藤纏柄',
    enhance_level: 0, trail: 0x8ae8a8, blade: 0xdcead8, emissive: 0x3a7a4e,
    speed: 0.9, dmg: 1.05, range: 1.05, arc: 1.5, plantMul: 1.12,
    desc: '攻速 -10%、斬擊弧 +30%，對植物系 +12%。' },
  { id: 'flora-crown', name: '繁花女王之冠', category: '細劍', price: 12800, bossDrop: true,
    weight_kg: 0.8, durability_max: 620, balance: '後重靈活', smith: '繁花女王・維奧拉的冠冕之刃',
    enhance_level: 0, trail: 0xffc4dc, blade: 0xffe9f2, emissive: 0xc24a86,
    speed: 1.15, dmg: 1.1, range: 1.1, arc: 1.2, plantMul: 1.0, whirlMul: 1.1,
    desc: '攻速 +15%、單發 +10%；花瓣旋風附近傷害 +10%。Boss 掉落或 12,800 柯爾購買。' },
];
const byId = id => WEAPONS.find(w => w.id === id) || WEAPONS[0];

let state = { owned: ['dew-blade'], equipped: 'dew-blade' };

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      const owned = Array.isArray(raw.owned)
        ? [...new Set(raw.owned.filter(id => WEAPONS.some(w => w.id === id)))] : [];
      if (!owned.includes('dew-blade')) owned.unshift('dew-blade'); // 舊存檔補起始武器
      state.owned = owned;
      state.equipped = owned.includes(raw.equipped) ? raw.equipped : 'dew-blade';
    }
  } catch (e) { /* 存檔損壞退回起始武器，不擋遊戲 */ }
}
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* localStorage 不可用（隱私模式/配額）時略過，不擋遊戲 */ }
}

const current = () => byId(state.equipped);
const bossLocked = () => !!(kernel.bossState && kernel.bossState.active &&
  kernel.bossState.state !== 'dead' && kernel.bossState.state !== 'dormant');

/** 戰鬥判定讀取的倍率（combo 1..3）。 */
function mods(combo) {
  const w = current();
  return { speed: w.speed, dmg: w.dmg, arc: w.arc, plantMul: w.plantMul,
    range: (combo === 3 && w.range3) ? w.range3 : w.range };
}
/** Boss 戰額外倍率：女王冠在花瓣旋風附近 +10%。 */
function bossMul() {
  const w = current();
  if (!w.whirlMul || !kernel.bossState || !kernel.bossState.whirl || !kernel.player) return 1;
  const wh = kernel.bossState.whirl, p = kernel.player.pos;
  return Math.hypot(wh.x - p.x, wh.z - p.z) <= 4.5 ? w.whirlMul : 1;
}
const trailColors = () => {
  const t = current().trail;
  return [t, t, current().id === 'flora-crown' ? 0xffd23e : t];
};

/* ---------- 程序化外觀變體（threejs_game_art_quality：輪廓先行、倒角、
   二三級細節、PBR 分級、CanvasTexture 程序化紋理，不用尖角 BOX 拼湊） ---------- */
const _texCache = {};
function canvasTex(key, draw, rx = 1, ry = 1) {
  if (_texCache[key]) return _texCache[key];
  const c = document.createElement('canvas'); c.width = c.height = 256;
  draw(c.getContext('2d'), 256);
  const t = new kernel.THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = kernel.THREE.RepeatWrapping; t.repeat.set(rx, ry);
  t.anisotropy = 8; t.colorSpace = kernel.THREE.SRGBColorSpace;
  return (_texCache[key] = t);
}
/* 刃面：大馬士革波紋＋中央刻紋帶（作 map 疊在刃色上，低對比不搶色） */
const bladeTex = () => canvasTex('f47-blade', (g, n) => {
  g.fillStyle = '#f4f7fa'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 46; i++) { // 波紋層
    g.strokeStyle = `rgba(120,150,175,${.10 + (i % 5) * .03})`; g.lineWidth = 1.6;
    g.beginPath();
    for (let x = 0; x <= n; x += 8) g.lineTo(x, i * 6 + Math.sin(x * .05 + i) * 3);
    g.stroke();
  }
  g.fillStyle = 'rgba(90,120,150,.55)'; // 中央刻紋菱格
  for (let y = 14; y < n; y += 30) {
    g.save(); g.translate(n / 2, y); g.rotate(Math.PI / 4); g.fillRect(-4, -4, 8, 8); g.restore();
  }
}, 1, 3);
/* 握柄：斜向纏繩交叉紋（map＋bump 共用） */
const gripTex = () => canvasTex('f47-grip', (g, n) => {
  g.fillStyle = '#8a7460'; g.fillRect(0, 0, n, n);
  g.lineWidth = 13;
  for (let i = -n; i < n * 2; i += 26) {
    g.strokeStyle = 'rgba(52,36,24,.85)';
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + n, n); g.stroke();
    g.strokeStyle = 'rgba(214,188,156,.5)';
    g.beginPath(); g.moveTo(i + 7, 0); g.lineTo(i + 7 + n, n); g.stroke();
    g.strokeStyle = 'rgba(52,36,24,.85)';
    g.beginPath(); g.moveTo(i + n, 0); g.lineTo(i, n); g.stroke();
  }
}, 2, 3);
/* 藤木紋：縱向木理＋節點（太刀鐔/柄） */
const vineTex = () => canvasTex('f47-vine', (g, n) => {
  g.fillStyle = '#7d9a5e'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 60; i++) {
    g.strokeStyle = `rgba(46,74,34,${.15 + (i % 4) * .08})`; g.lineWidth = 1 + (i % 3);
    g.beginPath();
    for (let y = 0; y <= n; y += 10) g.lineTo(i * 4.4 + Math.sin(y * .04 + i) * 2.4, y);
    g.stroke();
  }
}, 2, 1);

function mats(w, conf) {
  const T = kernel.THREE;
  return {
    blade: new T.MeshStandardMaterial({ color: w.blade, map: bladeTex(),
      roughness: .16, metalness: .96, envMapIntensity: 1.6,
      emissive: w.emissive, emissiveIntensity: .07 }),
    fuller: new T.MeshStandardMaterial({ color: 0x5a7086, roughness: .34, metalness: .9, envMapIntensity: 1.1 }),
    guard: new T.MeshStandardMaterial({ color: conf.guard, roughness: .28, metalness: .92, envMapIntensity: 1.4 }),
    guardDark: new T.MeshStandardMaterial({ color: new T.Color(conf.guard).multiplyScalar(.55),
      roughness: .38, metalness: .88, envMapIntensity: 1.1 }),
    grip: new T.MeshStandardMaterial({ color: conf.grip, map: gripTex(), bumpMap: gripTex(), bumpScale: .6,
      roughness: .92, metalness: 0 }),
    cord: new T.MeshStandardMaterial({ color: conf.cord || conf.guard, roughness: .8, metalness: .05 }),
    gem: new T.MeshPhysicalMaterial({ color: conf.crystal, roughness: .12, metalness: .1,
      clearcoat: 1, clearcoatRoughness: .18, envMapIntensity: 1.8,
      emissive: conf.crystal, emissiveIntensity: .32 }),
    petal: new T.MeshStandardMaterial({ color: 0xffa8c8, roughness: .42, metalness: .25,
      envMapIntensity: 1.2, emissive: 0xc24a86, emissiveIntensity: .1 }),
    petalLight: new T.MeshStandardMaterial({ color: 0xffe0ee, roughness: .38, metalness: .2,
      envMapIntensity: 1.2, emissive: 0xd87aa8, emissiveIntensity: .08 }),
    vine: new T.MeshStandardMaterial({ color: 0xffffff, map: vineTex(), roughness: .78, metalness: .02 }),
  };
}
const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
  const m = new kernel.THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = true; return m;
};
/* 倒角橫護手：圓角矩形 Extrude＋bevel，兩端收窄 */
function guardBar(len, h, d, mat) {
  const T = kernel.THREE, r = h * .42, s = new T.Shape(), x = len / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, 0);
  s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y);
  s.quadraticCurveTo(-x, y, -x, 0); s.quadraticCurveTo(-x, -y, -x + r, -y);
  const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true,
    bevelThickness: .008, bevelSize: .008, bevelSegments: 2, curveSegments: 16 });
  g.translate(0, 0, -d / 2);
  return mesh(g, mat);
}
/* 螺旋纏繩：TubeGeometry 沿握柄盤繞 */
function cordHelix(r, y0, y1, turns, tubeR, mat, phase = 0) {
  const T = kernel.THREE, pts = [];
  for (let i = 0; i <= 90; i++) {
    const t = i / 90, a = phase + t * turns * TAU2;
    pts.push(new T.Vector3(Math.cos(a) * r, y0 + (y1 - y0) * t, Math.sin(a) * r));
  }
  return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 120, tubeR, 8), mat);
}
const TAU2 = Math.PI * 2;
/* 血槽：刃面兩側凹槽條（深色金屬條微凸於刃面讀作凹槽陰影） */
function fullerStrip(len, wdt, mat, curve = 0) {
  const T = kernel.THREE, s = new T.Shape();
  s.moveTo(-wdt, -.1);
  if (curve) { s.quadraticCurveTo(curve * .8, -len * .55, curve * 1.55, -len * .92);
    s.lineTo(curve * 1.55 - wdt * 2, -len * .92);
    s.quadraticCurveTo(curve * .8 - wdt * 2, -len * .55, -wdt, -.1); }
  else { s.lineTo(wdt, -.1); s.lineTo(wdt * .4, -len * .9); s.lineTo(-wdt * .4, -len * .9); s.closePath(); }
  const g = new T.ExtrudeGeometry(s, { depth: .004, bevelEnabled: true,
    bevelThickness: .002, bevelSize: .002, bevelSegments: 1, curveSegments: 20 });
  const grp = new T.Group();
  for (const side of [1, -1]) {
    const m = mesh(g, mat, 0, -.16, side * .0115);
    if (side < 0) m.rotation.y = Math.PI;
    grp.add(m);
  }
  return grp;
}
/* 花瓣：Extrude 花瓣輪廓＋bevel（取代壓扁低段球） */
function petalMesh(mat, scale = 1) {
  const T = kernel.THREE, s = new T.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(.045, .02, .05, .09, 0, .13);
  s.bezierCurveTo(-.05, .09, -.045, .02, 0, 0);
  const g = new T.ExtrudeGeometry(s, { depth: .008, bevelEnabled: true,
    bevelThickness: .004, bevelSize: .004, bevelSegments: 2, curveSegments: 20 });
  const m = mesh(g, mat); m.scale.setScalar(scale); return m;
}

function bladeMesh(w, conf, M) {
  const T = kernel.THREE, halfW = conf.halfW, len = conf.len, curve = conf.curve;
  const s = new T.Shape();
  s.moveTo(-halfW, 0); s.lineTo(halfW, 0);
  if (curve) {
    s.quadraticCurveTo(halfW + curve, -len * .55, curve * 1.6, -len);
    s.quadraticCurveTo(curve * .4, -len * .6, -halfW, 0);
  } else {
    s.lineTo(halfW * .72, -len * .86);
    s.quadraticCurveTo(halfW * .66, -len * .96, 0, -len);
    s.quadraticCurveTo(-halfW * .66, -len * .96, -halfW * .72, -len * .86);
    s.closePath();
  }
  const g = new T.ExtrudeGeometry(s, { depth: .013, bevelEnabled: true,
    bevelThickness: .006, bevelSize: .006, bevelSegments: 2, curveSegments: 24 });
  g.translate(0, 0, -.0065);
  const grp = new T.Group();
  const blade = mesh(g, M.blade, 0, -.16, 0);
  grp.add(blade);
  grp.add(fullerStrip(len, Math.min(.011, halfW * .34), M.fuller, curve || 0)); // 四把皆有血槽
  return { grp, blade };
}

function buildVariant(w) {
  const T = kernel.THREE;
  const grp = new T.Group();
  const conf = {
    'dew-blade':    { halfW: .042, len: 1.22, guard: 0xc9a04d, grip: 0x8a6a4e, cord: 0x3a5a6e, crystal: 0x2e8a7a },
    'pollen-rapier':{ halfW: .017, len: 1.4,  guard: 0xe8a8c4, grip: 0x9a6a7e, cord: 0xf6d8e8, crystal: 0xff8fb8 },
    'vine-katana':  { halfW: .034, len: 1.3,  guard: 0x4a6a3a, grip: 0x6a7e52, cord: 0x5d8a46, crystal: 0x8ae8a8, curve: .07 },
    'flora-crown':  { halfW: .02,  len: 1.38, guard: 0xe8c96a, grip: 0xa86a86, cord: 0xffd9e8, crystal: 0xffc4dc },
  }[w.id];
  const M = mats(w, conf);
  const { grp: bladeGrp, blade } = bladeMesh(w, conf, M);
  grp.add(bladeGrp);
  if (kernel.anim) kernel.anim.blade = blade;

  /* 握柄：高分段圓柱＋纏繩紋理＋螺旋繩＋上下箍環 */
  grp.add(mesh(new T.CylinderGeometry(.023, .027, .24, 24), M.grip));
  grp.add(cordHelix(.0275, -.1, .1, 5, .0045, M.cord));
  grp.add(cordHelix(.0275, -.1, .1, 5, .0035, M.guardDark, Math.PI));
  for (const y of [.115, -.115]) {
    const ring = mesh(new T.TorusGeometry(.028, .007, 12, 32), M.guard, 0, y, 0);
    ring.rotation.x = Math.PI / 2; grp.add(ring);
  }
  /* 柄頭：Lathe 旋轉體＋寶石座＋鑲嵌寶石＋鉚釘 */
  const pommelPts = [[.001, .205], [.03, .19], [.048, .165], [.052, .14], [.034, .12], [.026, .115]]
    .map(p => new T.Vector2(p[0], p[1]));
  grp.add(mesh(new T.LatheGeometry(pommelPts, 28), M.guard));
  const seat = mesh(new T.TorusGeometry(.021, .006, 12, 28), M.guardDark, 0, .196, 0);
  seat.rotation.x = Math.PI / 2; grp.add(seat);
  grp.add(mesh(new T.OctahedronGeometry(.024, 0), M.gem, 0, .21, 0));
  for (let i = 0; i < 6; i++) { // 柄頭鉚釘
    const a = i / 6 * TAU2;
    grp.add(mesh(new T.SphereGeometry(.006, 12, 8), M.guardDark, Math.cos(a) * .047, .152, Math.sin(a) * .047));
  }

  if (w.id === 'pollen-rapier') {
    /* 細劍：Lathe 杯型護手＋杯沿環＋彎曲指環＋杯面花瓣浮雕 */
    const cupPts = [[.012, -.1], [.05, -.115], [.082, -.145], [.09, -.175], [.078, -.185], [.04, -.165], [.014, -.15]]
      .map(p => new T.Vector2(p[0], p[1]));
    grp.add(mesh(new T.LatheGeometry(cupPts, 36), M.guard));
    const rim = mesh(new T.TorusGeometry(.088, .007, 12, 40), M.guardDark, 0, -.178, 0);
    rim.rotation.x = Math.PI / 2; grp.add(rim);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU2, p = petalMesh(i % 2 ? M.petal : M.petalLight, .62);
      p.position.set(Math.cos(a) * .062, -.128, Math.sin(a) * .062);
      p.rotation.set(-.9, -a + Math.PI / 2, 0); grp.add(p);
    }
    const knuckle = new T.CatmullRomCurve3([
      new T.Vector3(.07, -.17, 0), new T.Vector3(.105, -.08, 0),
      new T.Vector3(.085, .02, 0), new T.Vector3(.03, .1, 0)]);
    grp.add(mesh(new T.TubeGeometry(knuckle, 32, .006, 10), M.guard));
  } else if (w.id === 'vine-katana') {
    /* 太刀：高分段圓鐔（藤木紋）＋金屬鐔緣＋透雕孔＋藤蔓螺旋＋目貫寶石 */
    grp.add(mesh(new T.CylinderGeometry(.088, .088, .016, 40), M.vine, 0, -.145, 0));
    const rim = mesh(new T.TorusGeometry(.088, .006, 12, 44), M.guard, 0, -.145, 0);
    rim.rotation.x = Math.PI / 2; grp.add(rim);
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * TAU2 + .4;
      grp.add(mesh(new T.CylinderGeometry(.011, .011, .02, 16), M.guardDark,
        Math.cos(a) * .058, -.145, Math.sin(a) * .058));
    }
    grp.add(cordHelix(.029, -.11, .11, 3, .006, M.vine, 1.2)); // 藤蔓纏柄
    for (const side of [1, -1])
      grp.add(mesh(new T.SphereGeometry(.011, 16, 12), M.gem, 0, .01, side * .027));
  } else if (w.id === 'flora-crown') {
    /* 女王冠：倒角金護手＋8 片 Extrude 花瓣冠＋中心寶石座＋花苞 */
    const bar = guardBar(.21, .038, .05, M.guard); bar.position.y = -.145; grp.add(bar);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU2, p = petalMesh(i % 2 ? M.petal : M.petalLight, 1.05);
      p.position.set(Math.cos(a) * .085, -.15, Math.sin(a) * .05);
      p.rotation.set(Math.sin(a) * .7, -a, Math.cos(a) * -.9);
      grp.add(p);
      grp.add(mesh(new T.SphereGeometry(.009, 14, 10), M.gem,
        Math.cos(a) * .105, -.128 + Math.abs(Math.sin(a)) * .012, Math.sin(a) * .06));
    }
    const crownSeat = mesh(new T.TorusGeometry(.03, .008, 12, 32), M.guard, 0, -.145, .032);
    grp.add(crownSeat);
    grp.add(mesh(new T.OctahedronGeometry(.03, 0), M.gem, 0, -.145, .04));
    for (const side of [1, -1]) { // 護手端花苞
      const bud = petalMesh(M.petal, .8);
      bud.position.set(side * .115, -.16, 0); bud.rotation.z = side * -1.2; grp.add(bud);
    }
  } else {
    /* 晨露直劍：倒角橫護手＋端珠＋護手刻線環＋中心露珠寶石 */
    const bar = guardBar(.27, .045, .06, M.guard); bar.position.y = -.145; grp.add(bar);
    for (const side of [1, -1]) {
      grp.add(mesh(new T.SphereGeometry(.034, 24, 18), M.guard, side * .145, -.145, 0));
      const groove = mesh(new T.TorusGeometry(.034, .004, 10, 28), M.guardDark, side * .145, -.145, 0);
      groove.rotation.y = Math.PI / 2; grp.add(groove);
      grp.add(mesh(new T.SphereGeometry(.007, 12, 8), M.gem, side * .145, -.112, 0));
    }
    const seat2 = mesh(new T.TorusGeometry(.026, .007, 12, 32), M.guardDark, 0, -.145, .034);
    grp.add(seat2);
    grp.add(mesh(new T.SphereGeometry(.024, 24, 18), M.gem, 0, -.145, .04));
  }
  return { grp, len: conf.len };
}

function applyVisual() {
  const sword = kernel.player && kernel.player.sword;
  if (!sword) return false;
  const w = current();
  for (let i = sword.children.length - 1; i >= 0; i--) {
    const c = sword.children[i];
    sword.remove(c);
    c.traverse?.(o => { o.geometry?.dispose?.(); if (o.material && o.material !== kernel.MAT?.metal) o.material.dispose?.(); });
  }
  const { grp, len } = buildVariant(w);
  sword.add(grp);
  kernel.swordTip = new kernel.THREE.Object3D();
  kernel.swordTip.position.y = -.16 - len;
  sword.add(kernel.swordTip);
  kernel.swordBase = new kernel.THREE.Object3D();
  kernel.swordBase.position.y = -.2;
  sword.add(kernel.swordBase);
  if (kernel.anim.trail) kernel.anim.trail.m.material.uniforms.uCol.value.set(w.trail);
  return true;
}

/* ---------- 購買 / 裝備 ---------- */
function grant(id, silent) {
  if (!WEAPONS.some(w => w.id === id)) return false; /* 未知 id 不入庫（byId fallback 會誤判起始劍） */
  if (state.owned.includes(id)) return false;
  state.owned.push(id); save();
  if (!silent) kernel.toast('獲得武器「' + byId(id).name + '」', 'WEAPON GET', 3600);
  return true;
}
const snapshot = () => ({ owned: [...state.owned], equipped: state.equipped });
function restore(snap) {
  if (!snap || !Array.isArray(snap.owned)) return false;
  const owned = [...new Set(snap.owned.filter(id => WEAPONS.some(w => w.id === id)))];
  if (!owned.includes('dew-blade')) owned.unshift('dew-blade');
  state.owned = owned;
  state.equipped = owned.includes(snap.equipped) ? snap.equipped : 'dew-blade';
  save(); applyVisual();
  return true;
}
function equip(id) {
  if (!state.owned.includes(id)) return false;
  if (bossLocked()) { kernel.toast('Boss 戰中不可更換武器', 'WEAPON LOCK', 2400); return false; }
  state.equipped = id; save(); applyVisual();
  kernel.toast('已裝備「' + byId(id).name + '」', 'EQUIP', 2200);
  if (kernel.Snd?.ui) kernel.Snd.ui();
  return true;
}
function buy(id) {
  if (!WEAPONS.some(w => w.id === id)) return;
  const w = byId(id);
  if (bossLocked()) { kernel.toast('Boss 戰中不可購買武器', 'WEAPON LOCK', 2400); return; }
  if (state.owned.includes(id)) { equip(id); return; }
  if (kernel.player.col < w.price) {
    kernel.toast('Col 不足（' + w.name + ' ' + w.price.toLocaleString() + ' Col，持有 ' +
      kernel.player.col.toLocaleString() + '）', 'WEAPON SHOP', 3200);
    return;
  }
  kernel.player.col -= w.price;
  grant(id, true);
  if (kernel.saveExpansion) kernel.saveExpansion(); // 扣款同步寫回 expansion 存檔（col），重整不免費拿
  kernel.updateHUD();
  if (kernel.Snd?.coin) kernel.Snd.coin();
  equip(id); // 購買後直接裝備上身（外觀+數值），toast 顯示已裝備
  if (weaponPanel?.classList.contains('open')) { weaponSel = id; renderWeaponPanel(); }
  else kernel.openChoices('花冠工坊・武器櫃', shopItems());
}

/* ---------- 武器預覽面板（2026-12-31 補：原本只有文字選單、無預覽圖） ----------
   程序化 Canvas 細緻圖示（比照防具重繪水準）：刃面漸層/血槽/護手型式/
   纏柄/柄頭寶石/劍光弧/花瓣點綴，四把各有輪廓。 */
const hexCss = n => '#' + n.toString(16).padStart(6, '0');
function drawWeaponIcon(g, w, W, H) {
  const u = Math.min(W, H) / 100, cx = W / 2, cy = H / 2;
  const bg = g.createRadialGradient(cx, cy - 14 * u, 6 * u, cx, cy, 62 * u);
  bg.addColorStop(0, '#ffffff'); bg.addColorStop(1, hexCss(w.trail) + '40');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.strokeStyle = hexCss(w.trail); g.globalAlpha = .5; g.lineWidth = 5 * u; g.lineCap = 'round';
  g.beginPath(); g.arc(cx, cy, 40 * u, -2.5, -.4); g.stroke();      // 劍光弧
  g.globalAlpha = .22; g.lineWidth = 11 * u;
  g.beginPath(); g.arc(cx, cy, 40 * u, -2.3, -.7); g.stroke(); g.globalAlpha = 1;
  g.save(); g.translate(cx, cy); g.rotate(-.72);                    // 斜持構圖
  const thin = w.id.includes('rapier') || w.id === 'flora-crown';
  const katana = w.id === 'vine-katana';
  const halfW = (thin ? 2.1 : katana ? 3.6 : 4.4) * u, len = 62 * u, gy = 16 * u;
  const bladeGrad = g.createLinearGradient(-halfW, 0, halfW, 0);
  bladeGrad.addColorStop(0, '#8fa8bc'); bladeGrad.addColorStop(.38, '#ffffff');
  bladeGrad.addColorStop(.58, hexCss(w.blade)); bladeGrad.addColorStop(1, '#7d94a8');
  g.beginPath();                                                    // 刃身（太刀帶弧）
  g.moveTo(-halfW, gy);
  if (katana) { g.quadraticCurveTo(-halfW + 7 * u, gy - len * .55, 9 * u, gy - len);
    g.quadraticCurveTo(halfW + 4.5 * u, gy - len * .5, halfW, gy); }
  else { g.lineTo(-halfW * .7, gy - len * .86);
    g.quadraticCurveTo(-halfW * .6, gy - len * .97, 0, gy - len);
    g.quadraticCurveTo(halfW * .6, gy - len * .97, halfW * .7, gy - len * .86);
    g.lineTo(halfW, gy); }
  g.closePath(); g.fillStyle = bladeGrad; g.fill();
  g.strokeStyle = 'rgba(70,95,115,.85)'; g.lineWidth = 1.3 * u; g.stroke();
  g.strokeStyle = 'rgba(90,120,150,.75)'; g.lineWidth = Math.max(1.1 * u, halfW * .34); // 血槽
  g.beginPath(); g.moveTo(0, gy - 3 * u);
  if (katana) g.quadraticCurveTo(4.6 * u, gy - len * .55, 8.2 * u, gy - len * .9);
  else g.lineTo(0, gy - len * .88);
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1.2 * u;    // 刃口高光
  g.beginPath(); g.moveTo(halfW * .82, gy - 2 * u);
  if (katana) g.quadraticCurveTo(halfW + 4 * u, gy - len * .5, 8.6 * u, gy - len * .96);
  else g.lineTo(halfW * .55, gy - len * .9);
  g.stroke();
  const conf = { 'dew-blade': '#c9a04d', 'pollen-rapier': '#e8a8c4',
    'vine-katana': '#4a6a3a', 'flora-crown': '#e8c96a' }[w.id];
  const petal2 = (x, y, r, col, rot) => { g.save(); g.translate(x, y); g.rotate(rot);
    g.beginPath(); g.ellipse(0, -r * .55, r * .42, r * .62, 0, 0, 7);
    g.fillStyle = col; g.fill(); g.strokeStyle = 'rgba(160,80,110,.55)';
    g.lineWidth = .9 * u; g.stroke(); g.restore(); };
  if (w.id === 'pollen-rapier') {                                   // 杯型護手
    const cup = g.createLinearGradient(-13 * u, 0, 13 * u, 0);
    cup.addColorStop(0, '#c47d9c'); cup.addColorStop(.45, '#ffd9e8'); cup.addColorStop(1, '#b86a8c');
    g.beginPath(); g.ellipse(0, gy + 2 * u, 13 * u, 7.5 * u, 0, 0, Math.PI);
    g.quadraticCurveTo(0, gy + 13 * u, -13 * u, gy + 2 * u); g.closePath();
    g.fillStyle = cup; g.fill(); g.strokeStyle = '#9c5a78'; g.lineWidth = 1.3 * u; g.stroke();
    for (let i = -2; i <= 2; i++) petal2(i * 5 * u, gy + 7 * u, 4.4 * u, i % 2 ? '#fff0f6' : '#ffa8c8', i * .4);
    g.strokeStyle = conf; g.lineWidth = 2 * u;                     // 指環
    g.beginPath(); g.arc(9 * u, gy + 13 * u, 8 * u, -1.4, 1.2); g.stroke();
  } else if (katana) {                                              // 圓鐔
    const tsuba = g.createRadialGradient(-3 * u, gy, 2 * u, 0, gy, 13 * u);
    tsuba.addColorStop(0, '#93b874'); tsuba.addColorStop(1, '#3d5c2e');
    g.beginPath(); g.ellipse(0, gy + 1.5 * u, 13 * u, 5.6 * u, 0, 0, 7);
    g.fillStyle = tsuba; g.fill(); g.strokeStyle = '#2e4a22'; g.lineWidth = 1.4 * u; g.stroke();
    g.fillStyle = '#2e4a22';
    for (const dx of [-8, 8]) { g.beginPath(); g.ellipse(dx * u, gy + 1.5 * u, 2.2 * u, 1.4 * u, 0, 0, 7); g.fill(); }
  } else {                                                          // 橫護手（女王冠加花瓣冠）
    const bar = g.createLinearGradient(0, gy - 3 * u, 0, gy + 5 * u);
    bar.addColorStop(0, '#ffe9a8'); bar.addColorStop(.5, conf); bar.addColorStop(1, '#9a742a');
    g.beginPath(); g.roundRect(-16 * u, gy - 1 * u, 32 * u, 6 * u, 3 * u);
    g.fillStyle = bar; g.fill(); g.strokeStyle = '#8a6420'; g.lineWidth = 1.3 * u; g.stroke();
    for (const sgn of [-1, 1]) { g.beginPath(); g.arc(sgn * 16.5 * u, gy + 2 * u, 4 * u, 0, 7);
      g.fillStyle = conf; g.fill(); g.stroke(); }
    if (w.id === 'flora-crown')
      for (let i = -3; i <= 3; i++) petal2(i * 4.6 * u, gy - 2 * u, 6.4 * u,
        i % 2 ? '#ffe0ee' : '#ffa8c8', i * .42);
  }
  const gripY = gy + (w.id === 'pollen-rapier' ? 9 : 5) * u;        // 握柄纏繩
  const gripGrad = g.createLinearGradient(-4 * u, 0, 4 * u, 0);
  gripGrad.addColorStop(0, '#4a3626'); gripGrad.addColorStop(.45, '#9a7a5c'); gripGrad.addColorStop(1, '#3d2c1e');
  g.fillStyle = gripGrad; g.beginPath();
  g.roundRect(-3.6 * u, gripY, 7.2 * u, 21 * u, 3 * u); g.fill();
  g.save(); g.beginPath(); g.roundRect(-3.6 * u, gripY, 7.2 * u, 21 * u, 3 * u); g.clip();
  g.strokeStyle = hexCss(w.trail); g.lineWidth = 1.7 * u;
  for (let i = -3; i < 6; i++) { g.beginPath();
    g.moveTo(-5 * u, gripY + i * 4.4 * u); g.lineTo(5 * u, gripY + (i * 4.4 + 5) * u); g.stroke();
    g.beginPath(); g.moveTo(5 * u, gripY + i * 4.4 * u); g.lineTo(-5 * u, gripY + (i * 4.4 + 5) * u); g.stroke(); }
  g.restore();
  g.strokeStyle = '#2c1e12'; g.lineWidth = 1.1 * u;
  g.beginPath(); g.roundRect(-3.6 * u, gripY, 7.2 * u, 21 * u, 3 * u); g.stroke();
  const pomY = gripY + 24.5 * u;                                    // 柄頭＋寶石
  const pom = g.createRadialGradient(-2 * u, pomY - 2 * u, 1 * u, 0, pomY, 7 * u);
  pom.addColorStop(0, '#fff3c8'); pom.addColorStop(1, conf);
  g.beginPath(); g.arc(0, pomY, 6 * u, 0, 7); g.fillStyle = pom; g.fill();
  g.strokeStyle = '#8a6420'; g.lineWidth = 1.2 * u; g.stroke();
  g.save(); g.translate(0, pomY); g.rotate(Math.PI / 4);
  g.fillStyle = hexCss(w.trail); g.fillRect(-2.8 * u, -2.8 * u, 5.6 * u, 5.6 * u);
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.strokeRect(-2.8 * u, -2.8 * u, 5.6 * u, 5.6 * u); g.restore();
  g.restore();
  for (const [x, y, r, rot] of [[22, 76, 7, .6], [80, 24, 6, -.5], [84, 70, 5, .9], [16, 30, 5, -.8]])
    petal2(cx + (x - 50) * u, cy + (y - 50) * u, r * u, '#ffc4dc', rot); // 飄花瓣
}
const weaponIconCache = new Map();
function weaponIconURL(w, size = 176) {
  const key = w.id + size;
  if (weaponIconCache.has(key)) return weaponIconCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = size;
  drawWeaponIcon(c.getContext('2d'), w, size, size);
  const url = c.toDataURL(); weaponIconCache.set(key, url); return url;
}
let weaponPanel = null, weaponSel = null;
function ensureWeaponPanel() {
  if (weaponPanel) return weaponPanel;
  const style = document.createElement('style');
  style.textContent = `
#weapon47{position:fixed;inset:0;display:none;align-items:center;justify-content:center;z-index:61;
 background:rgba(24,16,28,.45);backdrop-filter:blur(3px);font-family:inherit}
#weapon47.open{display:flex}
#weapon47 .panel{width:min(880px,94vw);max-height:92vh;display:flex;flex-direction:column;border-radius:18px;
 background:linear-gradient(160deg,#fff8ee,#ffeef4 55%,#eef6ff);border:2px solid #d98aa8;
 box-shadow:0 18px 50px rgba(60,20,40,.45);color:#3a2430;overflow:hidden}
#weapon47 header{display:flex;align-items:center;gap:12px;padding:12px 16px 8px;flex-wrap:wrap}
#weapon47 h2{margin:0;font-size:20px;letter-spacing:.06em}
#weapon47 .keeper{font-size:13px;color:#8a5a70}
#weapon47 .colbox{margin-left:auto;font-weight:700;background:#fff;border:1.5px solid #e8b84d;
 border-radius:999px;padding:4px 14px}
#weapon47 .body{display:flex;gap:14px;padding:14px 16px;overflow:auto}
#weapon47 .list{flex:1.25;display:flex;flex-direction:column;gap:8px;min-width:0}
#weapon47 .row{display:flex;align-items:center;gap:10px;background:rgba(255,255,255,.82);
 border:1.5px solid #ecc4d4;border-radius:12px;padding:6px 10px;cursor:pointer;text-align:left;width:100%}
#weapon47 .row.sel{border-color:#e86a8a;box-shadow:0 0 0 2px #ffc4dc}
#weapon47 .row img{width:52px;height:52px;border-radius:10px;background:#fff}
#weapon47 .iname{font-weight:700;color:#3a2430}
#weapon47 .sub{font-size:12px;color:#8a5a70}
#weapon47 .pr{margin-left:auto;font-weight:800;color:#b8860b;white-space:nowrap}
#weapon47 .prev{flex:1;min-width:240px;background:rgba(255,255,255,.7);border:1.5px solid #ecc4d4;
 border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:8px;align-self:flex-start}
#weapon47 .prev canvas{width:min(100%,300px);aspect-ratio:1.25;border-radius:12px;margin:0 auto;display:block}
#weapon47 .desc{font-size:13.5px;line-height:1.55}
#weapon47 .bar{display:flex;align-items:center;gap:8px;font-size:12.5px}
#weapon47 .bar b{width:52px;text-align:right;color:#7a3a54}
#weapon47 .bar .track{flex:1;height:9px;border-radius:99px;background:#f3dce6;overflow:hidden}
#weapon47 .bar .fill{height:100%;border-radius:99px;background:linear-gradient(90deg,#ff8fb8,#e86a8a)}
#weapon47 .bar span{width:44px;font-weight:800}
#weapon47 .act{background:linear-gradient(180deg,#ff8fb8,#e86a8a);color:#fff;border:0;border-radius:12px;
 padding:11px;font-weight:800;font-size:15px;cursor:pointer}
#weapon47 .act:disabled{filter:grayscale(.7);opacity:.55;cursor:not-allowed}
#weapon47 .close{margin-left:8px;border:0;background:#7a3a54;color:#fff;width:32px;height:32px;
 border-radius:50%;font-weight:800;cursor:pointer}
@media(max-width:640px){#weapon47 .body{flex-direction:column}#weapon47 .prev{order:-1}}`;
  document.head.appendChild(style);
  const root = document.createElement('div'); root.id = 'weapon47';
  root.innerHTML = `<div class="panel" role="dialog" aria-label="武器櫃">
    <header><h2>花冠工坊・武器櫃</h2><span class="keeper">琳達斯寄售・購買後自動裝備上身</span>
    <span class="colbox"></span><button class="close" aria-label="關閉">✕</button></header>
    <div class="body"><div class="list"></div><div class="prev"></div></div></div>`;
  document.body.appendChild(root);
  root.querySelector('.close').onclick = () => closeWeaponPanel();
  root.addEventListener('pointerdown', e => { if (e.target === root) closeWeaponPanel(); });
  addEventListener('keydown', e => { if (e.code === 'Escape' && root.classList.contains('open')) closeWeaponPanel(); });
  weaponPanel = root; return root;
}
function closeWeaponPanel() { if (!weaponPanel?.classList.contains('open')) return; weaponPanel.classList.remove('open'); kernel.tradeOpen = false; }
function renderWeaponPanel() {
  const root = ensureWeaponPanel();
  root.querySelector('.colbox').textContent = `Col ${kernel.player.col.toLocaleString()}`;
  if (!WEAPONS.some(w => w.id === weaponSel)) weaponSel = state.equipped;
  const list = root.querySelector('.list'); list.innerHTML = '';
  for (const w of WEAPONS) {
    const owned = state.owned.includes(w.id), eq = state.equipped === w.id;
    const b = document.createElement('button');
    b.className = 'row' + (w.id === weaponSel ? ' sel' : '');
    b.innerHTML = `<img alt="" src="${weaponIconURL(w, 128)}">
      <span><span class="iname">${w.name}</span><br><span class="sub">${w.category}・${statLine(w)}</span></span>
      <span class="pr">${eq ? '裝備中 ✓' : owned ? '已持有' : w.price.toLocaleString() + ' Col'}</span>`;
    b.onclick = () => { weaponSel = w.id; renderWeaponPanel(); };
    list.appendChild(b);
  }
  const w = byId(weaponSel), owned = state.owned.includes(w.id), eq = state.equipped === w.id;
  const bar = (label, v) => `<div class="bar"><b>${label}</b><div class="track">
    <div class="fill" style="width:${Math.min(100, v / 1.6 * 100).toFixed(0)}%"></div></div>
    <span>${Math.round(v * 100)}%</span></div>`;
  const prev = root.querySelector('.prev');
  prev.innerHTML = `<canvas width="440" height="352"></canvas>
    <div style="font-weight:800;font-size:17px">${w.name}（${w.category}）</div>
    <div class="desc">${w.desc}</div>
    ${bar('攻速', w.speed)}${bar('單發', w.dmg)}${bar('距離', w.range)}${bar('斬擊弧', w.arc)}
    <div class="desc">${w.smith}・${w.weight_kg}kg・耐久 ${w.durability_max}・${w.balance}</div>
    <button class="act" ${eq || (!owned && kernel.player.col < w.price) ? 'disabled' : ''}>
      ${eq ? '裝備中 ✓' : owned ? '裝備上身' : `購買並裝備（${w.price.toLocaleString()} Col）`}</button>`;
  const cv = prev.querySelector('canvas');
  drawWeaponIcon(cv.getContext('2d'), w, 440, 352);
  prev.querySelector('.act').onclick = () => { buy(w.id); renderWeaponPanel(); };
}

const statLine = w => '攻速 ' + Math.round(w.speed * 100) + '%・單發 ' + Math.round(w.dmg * 100) +
  '%・距離 ' + Math.round(w.range * 100) + '%・' + w.weight_kg + 'kg・耐久 ' + w.durability_max;
function shopItems() {
  const items = WEAPONS.filter(w => !w.starter).map(w => {
    const owned = state.owned.includes(w.id);
    const eq = state.equipped === w.id;
    return [w.name + '（' + w.category + '）',
      eq ? '裝備中 ✓' : owned ? '已持有・點擊裝備' : w.price.toLocaleString() + ' Col',
      () => buy(w.id)];
  });
  items.push(['武器說明', '手感與數值', () => {
    kernel.openChoices('武器說明', WEAPONS.map(w =>
      [w.name, statLine(w), () => kernel.openChoices('花冠工坊・武器櫃', shopItems())]));
  }]);
  return items;
}
function openShop() {
  const root = ensureWeaponPanel();
  weaponSel = state.equipped;
  root.classList.add('open'); kernel.tradeOpen = true;
  renderWeaponPanel();
}

/** 共用選單裝備頁用：已持有清單 HTML 按鈕（data-weapon），由 shared-menu 轉發點擊。 */
function menuRows(esc, row) {
  return WEAPONS.filter(w => state.owned.includes(w.id)).map(w => {
    const eq = state.equipped === w.id;
    return row('weapon-' + w.id, esc(w.name),
      eq ? '已裝備・' + statLine(w) : w.category + '・點擊裝備・' + statLine(w),
      eq ? 'check' : 'next', eq);
  }).join('');
}

export function register(context) {
  kernel = context;
  kernel.weaponShop = { WEAPONS, current, owned: () => [...state.owned],
    equippedId: () => state.equipped, mods, bossMul, trailColors,
    openShop, buy, equip, grant, applyVisual, menuRows, bossLocked, snapshot, restore, weaponIconURL, drawWeaponIcon };
}

export async function init(context) {
  kernel = context;
  load(); // 不無條件 save：首次造訪不寫 localStorage，購買/裝備時才寫
}
