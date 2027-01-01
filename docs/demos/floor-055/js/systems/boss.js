/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 守層 Boss 戰系統（裂谷鑄鐵君主・巴爾幹）
 * 職責：熔爐競技場（迷宮塔附屬鍛造平台）、Boss 多階段狀態機、地面預警、
 * 玩家閃避 i-frame／格擋／彈反、hitstop、Switch 提示、可控戰術機關
 * （風箱冷卻／吊鉤重物／熔爐閥門／鑄錠堆）、勝利碎裂結算與紀錄。
 * 劇情：出征登記與騎士送行（血盟總部、克拉帝爾事件後的新規）、
 * 白龍水晶錠、商隊連結 56 層、勝利後總部公告——正典錨點見 research-floor-055.md。
 * 原創標示：原著未描寫本層守層 Boss；概念先驅 @roblox01011 初稿（Issue #42），
 * 沿用 7 條血概念，署名保留於進場演出、樓層情報與 README。
 * 依賴（kernel 共享）：THREE, V3, $, clamp, lerp, smooth, angDiff, angLerp, rr, rnd,
 *   scene, player, pc, camYaw, colliders, solid, deck, mergeStatic, std, signTex,
 *   texBannerRed, burst, dmgNumber, toast, setObjective, gainRep, refreshHUD, sfx,
 *   shake, applyHit, damagePlayer, findInteract, openDialogue, dlgNPC, makeIronLord,
 *   makeIronScorpion, startGame, started
 * 匯出（kernel 共享）：updateBoss, bossFightActive, bossState（驗收掛鉤）
 */
import {
  BOSS_CFG as C, bossMaxHp, barsLeft, phaseForHp, segmentFill, inCircle, inFan,
  defendDamage, facingAttacker, heatFromDamage, bellowsEffect, loadDamage, inValveJet,
} from "../config.js";

let kernel;
const A = C.arena;
const B = {
  state: "dormant",            // dormant|intro|chase|windup|recover|ventWarn|exposed|stagger|dying|dead
  move: null, t: 0, cd: 2, x: A.x + 13, z: A.z, yaw: -Math.PI / 2,
  hp: bossMaxHp(), phase: 1, bars: C.bars, heat: 0, overheated: false, overheatT: 0,
  exposedT: 0, staggerT: 0, speedNow: 0, phaseWalk: 0, animT: 0, doorOpen: 0,
  target: { x: 0, z: 0, yaw: 0 }, locked: false, fightT: 0, active: false,
  registered: false, cleared: false, summonCd: 8, ventCd: 0, smokeT: 0, sparkT: 0,
  rainCd: 10, seenIntro: false,
};
const P = { dodgeT: 0, iframeT: 0, dodgeCd: 0, blocking: false, blockT: 0, blockHeld: false, buffT: 0 };
let rig, arenaGroup, gateBars, gateCol, lavaMat, lavaRing, centerLight, gateLight;
let banners = [], bellows = [], loads = [], valves = [], piles = [], anvils = [];
let minions = [], projectiles = [], waves = [], floats = [], tele = {};
let ui = {}, record = { clears: 0, best: null, la: false };
let gateOpenAmt = 1, gateTarget = 1, introT = 0, deathHandled = false;
let bgmToken = 0, rainSafeT = 0; // BGM 延遲切換代幣 / 熔雨安全圈計時

const dist2 = (x1, z1, x2, z2) => Math.hypot(x1 - x2, z1 - z2);
const inArena = () => dist2(kernel.player.pos.x, kernel.player.pos.z, A.x, A.z) < A.radius + 3
  && kernel.player.pos.y > A.y - 6;
const playerDist = () => dist2(kernel.player.pos.x, kernel.player.pos.z, B.x, B.z);

/* ================= UI ================= */
function buildUI() {
  const root = document.createElement("div");
  root.id = "bossUI";
  root.innerHTML = `
    <div id="bossBar2">
      <div class="bb-name">${C.name} <span>${C.title}</span></div>
      <div class="bb-segs">${Array.from({ length: C.bars }, () =>
        `<div class="bb-seg"><div class="bb-fill"></div></div>`).join("")}</div>
      <div class="bb-sub"><span id="bbPhase">第一階段</span>
        <span class="bb-heatwrap">爐心熱量 <span class="bb-heat"><span id="bbHeat"></span></span></span>
        <span id="bbState"></span></div>
    </div>
    <div id="bossIntro">
      <div class="bi-floor">AINCRAD · FLOOR 55 · LABYRINTH BOSS</div>
      <div class="bi-name">${C.name}</div>
      <div class="bi-title">${C.title}</div>
      <div class="bi-threat">${C.presentation.threat}</div>
      <div class="bi-rule"></div>
      <div class="bi-credit">${C.credit}</div>
    </div>
    <div id="bossSwitch"></div>
    <div id="bossHeatVig"></div>
    <div id="bossCongrats">
      <div class="bc-rays"></div>
      <div class="bc-big">CONGRATULATIONS</div>
      <div class="bc-sub">第 55 層守層 Boss 討伐完成</div>
      <div class="bc-la" id="bcLA"></div>
      <div class="bc-detail" id="bcDetail"></div>
      <div class="bc-hint">熔爐競技場大門已開啟 · 回塔門向東門守衛回報</div>
    </div>`;
  document.body.appendChild(root);
  ui.bar = root.querySelector("#bossBar2");
  ui.fills = [...root.querySelectorAll(".bb-fill")];
  ui.phase = root.querySelector("#bbPhase");
  ui.heat = root.querySelector("#bbHeat");
  ui.state = root.querySelector("#bbState");
  ui.intro = root.querySelector("#bossIntro");
  ui.switchEl = root.querySelector("#bossSwitch");
  ui.heatVig = root.querySelector("#bossHeatVig");
  ui.congrats = root.querySelector("#bossCongrats");
  for (let i = 0; i < 10; i++) {
    const el = document.createElement("div");
    el.className = "bossFloat"; el.style.display = "none";
    document.body.appendChild(el);
    floats.push({ el, t: 0, x: 0, y: 0, z: 0 });
  }
  try {
    const r = JSON.parse(localStorage.getItem(C.recordKey) || "null");
    if (r) record = r;
  } catch (e) { /* localStorage 不可用時紀錄僅存本次 */ }
  B.cleared = record.clears > 0;
}

function refreshBossBar() {
  ui.fills.forEach((f, i) => { f.style.width = (segmentFill(B.hp, i) * 100) + "%"; });
  ui.phase.textContent = ["", "第一階段 · 鑄鐵君主", "第二階段 · 爐火升騰", "第三階段 · 熔心狂怒"][B.phase];
  ui.heat.style.width = Math.min(100, B.heat) + "%";
  ui.heat.style.background = B.overheated
    ? "linear-gradient(90deg,#fff,#ffd24d)" : "linear-gradient(90deg,#ff8a30,#e83a1e)";
  ui.state.textContent = B.state === "exposed" ? "核心暴露 · 傷害加倍！"
    : B.overheated ? "過熱狂暴 · 核心變白" : "";
}

let switchTimer = null;
function showSwitch(text, secs) {
  ui.switchEl.textContent = text;
  ui.switchEl.classList.add("on");
  clearTimeout(switchTimer);
  switchTimer = setTimeout(() => ui.switchEl.classList.remove("on"), (secs || 2.6) * 1000);
}

function floatText(x, y, z, text, cls) {
  const f = floats.find(o => o.t <= 0) || floats[0];
  f.t = 1.1; f.x = x; f.y = y; f.z = z;
  f.el.textContent = text; f.el.className = "bossFloat " + (cls || "");
  f.el.style.display = "block";
}

/* ================= 競技場建模 ================= */
function tubeBetween(group, mat, x1, y1, z1, x2, y2, z2, r) {
  const T = kernel.THREE;
  const a = new kernel.V3(x1, y1, z1), b = new kernel.V3(x2, y2, z2);
  const len = a.distanceTo(b);
  const m = new T.Mesh(new T.CylinderGeometry(r, r, len, 7), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new kernel.V3(0, 1, 0), b.sub(a).normalize());
  group.add(m); return m;
}

function buildArena() {
  const T = kernel.THREE, MAT = kernel.MAT;
  arenaGroup = new T.Group(); kernel.scene.add(arenaGroup);
  lavaMat = kernel.std({ color: 0x571f08, emissive: 0xff5a14, emissiveIntensity: 1.9, roughness: 0.55 });
  const ironDark = kernel.std({ color: 0x333a42, roughness: 0.5, metalness: 0.85 });
  const add = (geo, mat, x, y, z, o = {}) => {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
    if (o.sx || o.sy || o.sz) m.scale.set(o.sx || 1, o.sy || 1, o.sz || 1);
    arenaGroup.add(m); return m;
  };
  const RB = (w, h, d, r) => new T.RoundedBoxGeometry(w, h, d, 2, r || 0.08);

  /* 平台本體 + 下部熔爐錐 + 支柱 + 連塔鐵鏈 */
  add(new T.CylinderGeometry(31.5, 29.5, 2.2, 40), MAT.stone, A.x, A.y - 1.1, A.z);
  add(new T.CylinderGeometry(27, 7, 15, 24), ironDark, A.x, A.y - 9.5, A.z);
  add(new T.CylinderGeometry(7, 3.5, 9, 16), MAT.darkSteel, A.x, A.y - 21, A.z);
  add(new T.TorusGeometry(31.1, 0.5, 8, 48), MAT.brass, A.x, A.y - 0.4, A.z, { rx: Math.PI / 2 });
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4;
    const px = A.x + Math.cos(a) * 21, pz = A.z + Math.sin(a) * 21;
    add(new T.CylinderGeometry(1.7, 2.6, A.y - 4, 12), MAT.stone, px, (A.y - 4) / 2, pz);
    add(new T.CylinderGeometry(3.4, 4.2, 2.4, 12), MAT.darkSteel, px, 1.2, pz);
    add(new T.TorusGeometry(2.1, 0.32, 8, 18), MAT.brass, px, A.y - 8, pz, { rx: Math.PI / 2 });
  }
  /* 連接迷宮塔的巨型鐵鏈（塔在東側 118,2） */
  [[A.x + 24, A.y + 13, A.z - 14, 112, 62, -8], [A.x + 24, A.y + 13, A.z + 14, 112, 62, 12],
   [A.x + 27, A.y + 2, A.z, 104, 40, 2]].forEach(c =>
    tubeBetween(arenaGroup, ironDark, c[0], c[1], c[2], c[3], c[4], c[5], 0.22));

  /* 地面：鑄鐵板 + 同心環 + 放射接縫 + 中央鐵砧紋章 */
  add(new T.CircleGeometry(A.radius + 1.6, 44), ironDark, A.x, A.y + 0.02, A.z, { rx: -Math.PI / 2 });
  [6, 11, 16].forEach((r, i) =>
    add(new T.TorusGeometry(r, 0.09, 6, 48), i === 1 ? MAT.red : MAT.brass,
      A.x, A.y + 0.06, A.z, { rx: Math.PI / 2 }));
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2;
    add(new T.BoxGeometry(0.16, 0.05, 17), MAT.darkSteel,
      A.x + Math.sin(a) * 12.5, A.y + 0.05, A.z + Math.cos(a) * 12.5, { ry: a });
  }
  add(new T.CylinderGeometry(3.6, 3.9, 0.22, 24), MAT.steel, A.x, A.y + 0.11, A.z);
  add(RB(2.6, 0.5, 1.1, 0.12), MAT.silver, A.x, A.y + 0.45, A.z);       // 中央鐵砧紋章
  add(new T.ConeGeometry(0.42, 1.3, 12), MAT.silver, A.x + 1.8, A.y + 0.45, A.z, { rz: -Math.PI / 2 });

  /* 熔岩溝渠：環形熔岩壕 + 四條放射溝（站上去燙傷，橋面安全） */
  lavaRing = add(new T.RingGeometry(21.2, 23.4, 48), lavaMat, A.x, A.y + 0.07, A.z, { rx: -Math.PI / 2 });
  add(new T.TorusGeometry(21.2, 0.16, 6, 48), MAT.darkSteel, A.x, A.y + 0.1, A.z, { rx: Math.PI / 2 });
  add(new T.TorusGeometry(23.4, 0.16, 6, 48), MAT.darkSteel, A.x, A.y + 0.1, A.z, { rx: Math.PI / 2 });
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4;
    const mx = A.x + Math.sin(a) * 19, mz = A.z + Math.cos(a) * 19;
    add(new T.BoxGeometry(1.5, 0.1, 5.5), lavaMat, mx, A.y + 0.06, mz, { ry: a });
    add(RB(2.6, 0.24, 3.2, 0.06), MAT.steel, A.x + Math.sin(a) * 22.3, A.y + 0.16,
      A.z + Math.cos(a) * 22.3, { ry: a });                            // 過壕橋
  }

  /* 外牆環 + 扶壁 + 牆頂尖刺（西側留大門） */
  const wallSegs = 28;
  for (let i = 0; i < wallSegs; i++) {
    const a = i / wallSegs * Math.PI * 2;
    const wx = A.x + Math.sin(a) * A.wallR, wz = A.z + Math.cos(a) * A.wallR;
    const isGate = Math.abs(kernel.angDiff(a, -Math.PI / 2)) < 0.24;
    if (!isGate) {
      add(RB(6.7, A.wallH, 1.5, 0.1), MAT.stone, wx, A.y + A.wallH / 2, wz, { ry: a });
      add(new T.BoxGeometry(6.9, 0.7, 2.0), MAT.darkSteel, wx, A.y + A.wallH + 0.3, wz, { ry: a });
      if (i % 2 === 0) {
        add(RB(1.3, A.wallH * 0.82, 1.1, 0.09), MAT.steel,
          A.x + Math.sin(a) * (A.wallR - 1.15), A.y + A.wallH * 0.41,
          A.z + Math.cos(a) * (A.wallR - 1.15), { ry: a });
        add(new T.ConeGeometry(0.42, 2.2, 8), MAT.silver,
          A.x + Math.sin(a) * A.wallR, A.y + A.wallH + 1.6, A.z + Math.cos(a) * A.wallR);
      }
      if (i % 4 === 2) add(new T.BoxGeometry(0.55, 1.7, 0.18), MAT.lampGlow,
        A.x + Math.sin(a) * (A.wallR - 0.85), A.y + 9.5, A.z + Math.cos(a) * (A.wallR - 0.85), { ry: a });
    }
    kernel.solid(wx, wz, 7.0, 2.2, A.y, A.y + A.wallH + 2, a);
  }
  /* 大門門框 + 招牌 */
  const gx = A.x - A.wallR;
  [-1, 1].forEach(s => {
    add(new T.CylinderGeometry(1.0, 1.3, 15, 12), MAT.steel, gx, A.y + 7.5, A.z + s * 4.6);
    add(new T.ConeGeometry(1.5, 3, 12), MAT.darkSteel, gx, A.y + 16.4, A.z + s * 4.6);
    add(new T.SphereGeometry(0.5, 14, 10), MAT.lampGlow, gx, A.y + 12.6, A.z + s * 4.6);
    kernel.solid(gx, A.z + s * 4.6, 2.2, 2.2, A.y, A.y + 16);
  });
  add(RB(1.6, 2.2, 11.5, 0.12), MAT.darkSteel, gx, A.y + 14.6, A.z);
  const sign = new T.Mesh(new T.PlaneGeometry(8.6, 2.7),
    kernel.std({ map: kernel.signTex("熔爐競技場", "第 55 層 · 守層 Boss（原創）"), roughness: 0.55 }));
  sign.position.set(gx + 0.9, A.y + 11.6, A.z); sign.rotation.y = Math.PI / 2;
  arenaGroup.add(sign);

  /* 多層鐵架看台（三層環形階梯 + 座席 + 欄杆），牆外高處俯瞰 */
  for (let tier = 0; tier < 3; tier++) {
    const r = 31.5 + tier * 3.1, y = A.y + 8.5 + tier * 4.2;
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2;
      if (Math.abs(kernel.angDiff(a, -Math.PI / 2)) < 0.3 && tier === 0) continue;
      add(new T.BoxGeometry(7.6, 0.55, 3.0), tier % 2 ? MAT.darkSteel : MAT.steel,
        A.x + Math.sin(a) * r, y, A.z + Math.cos(a) * r, { ry: a });
      for (let sIdx = -1; sIdx <= 1; sIdx++)
        add(RB(1.5, 0.75, 0.8, 0.08), MAT.red,
          A.x + Math.sin(a) * (r + 0.7) + Math.cos(a) * sIdx * 2.3, y + 0.65,
          A.z + Math.cos(a) * (r + 0.7) - Math.sin(a) * sIdx * 2.3, { ry: a });
      if (i % 3 === 0) add(new T.CylinderGeometry(0.16, 0.16, 8.5, 8), ironDark,
        A.x + Math.sin(a) * (r - 1.2), y - 4.2, A.z + Math.cos(a) * (r - 1.2));
    }
    add(new T.TorusGeometry(r - 1.5, 0.09, 6, 52), MAT.brass, A.x, y + 1.15, A.z, { rx: Math.PI / 2 });
  }
  /* 血盟旗幟位置（動畫件，合併靜態幾何後再建，避免被 mergeStatic 吞掉） */
  const bannerAngles = [];
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2 + 0.39;
    bannerAngles.push(a);
    const px = A.x + Math.sin(a) * (A.wallR - 1.7), pz = A.z + Math.cos(a) * (A.wallR - 1.7);
    add(new T.CylinderGeometry(0.07, 0.07, 3.6, 8), MAT.brass, px, A.y + 14.8, pz,
      { rz: Math.PI / 2, ry: a + Math.PI });
  }

  /* 四座熔爐（ cardinal 方向，爐口熔光 + 煙囪） */
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2;
    const fx = A.x + Math.sin(a) * 25.7, fz = A.z + Math.cos(a) * 25.7;
    add(RB(4.6, 6.4, 3.2, 0.2), MAT.stone, fx, A.y + 3.2, fz, { ry: a });
    add(new T.CylinderGeometry(0.8, 1.1, 6.5, 12), ironDark, fx, A.y + 9.4, fz);
    add(new T.TorusGeometry(0.95, 0.16, 8, 18), MAT.brass, fx, A.y + 12.4, fz, { rx: Math.PI / 2 });
    add(new T.CircleGeometry(1.35, 20), lavaMat,
      A.x + Math.sin(a) * 23.9, A.y + 2.6, A.z + Math.cos(a) * 23.9, { ry: a + Math.PI });
    add(new T.TorusGeometry(1.45, 0.18, 8, 22), MAT.brass,
      A.x + Math.sin(a) * 23.9, A.y + 2.6, A.z + Math.cos(a) * 23.9, { ry: a + Math.PI });
    kernel.solid(fx, fz, 4.8, 3.6, A.y, A.y + 7, a);
  }

  /* 頭頂吊梁 + 前景鐵鏈吊鉤框景 */
  [-13, 13].forEach(dz => {
    add(RB(52, 1.1, 1.1, 0.08), ironDark, A.x, A.y + 19, A.z + dz);
    for (let i = -3; i <= 3; i++) {
      const hx = A.x + i * 7;
      tubeBetween(arenaGroup, ironDark, hx, A.y + 18.5, A.z + dz, hx, A.y + 15.6, A.z + dz, 0.07);
      add(new T.TorusGeometry(0.42, 0.1, 7, 14, Math.PI * 1.45), MAT.steel,
        hx, A.y + 15.2, A.z + dz, { rz: 2.4 });
    }
  });
  kernel.mergeStatic(arenaGroup);
  const bannerMat = kernel.std({ map: kernel.texBannerRed, roughness: 0.85, side: T.DoubleSide });
  bannerAngles.forEach((a, i) => {
    const bg = new T.Group();
    bg.position.set(A.x + Math.sin(a) * (A.wallR - 1.7), A.y + 14.8, A.z + Math.cos(a) * (A.wallR - 1.7));
    bg.rotation.y = a + Math.PI;
    const cloth = new T.Mesh(new T.PlaneGeometry(2.5, 4.6, 6, 8), bannerMat);
    cloth.position.y = -2.4; bg.add(cloth);
    arenaGroup.add(bg);
    banners.push({ g: bg, cloth, phase: i * 1.7, base: cloth.geometry.attributes.position.array.slice() });
  });


  /* 打磨新增（動態/Instanced，不進 mergeStatic）：看台觀眾+旗幟、地面熔裂、
     熔渣柱/鍛爐餘燼、全場熔雨池 */
  kernel.bossPolish.buildAudience(arenaGroup);
  kernel.bossPolish.buildGroundCracks(arenaGroup);
  kernel.bossPolish.buildArenaProps(arenaGroup);
  kernel.bossPolish.buildRainPool(arenaGroup);

  /* 封門柵欄（動畫件） */
  gateBars = new T.Group(); gateBars.position.set(gx, A.y, A.z); arenaGroup.add(gateBars);
  const gb = new T.Group();
  for (let i = -4; i <= 4; i++) {
    const bar = new T.Mesh(new T.CylinderGeometry(0.13, 0.13, 13, 8), MAT.steel);
    bar.position.set(0, 6.5, i * 0.95); gb.add(bar);
    const spike = new T.Mesh(new T.ConeGeometry(0.2, 0.9, 8), MAT.silver);
    spike.position.set(0, -0.4, i * 0.95); spike.rotation.x = Math.PI; gb.add(spike);
  }
  [2.2, 6.5, 10.8].forEach(y => {
    const cross = new T.Mesh(RB(0.3, 0.55, 8.6, 0.06), ironDark);
    cross.position.y = y; gb.add(cross);
  });
  gateBars.add(gb); kernel.mergeStatic(gateBars);
  gateCol = kernel.solid(gx, A.z, 1.2, 8.8, A.y, A.y + 14);
  gateCol.off = true;

  buildGadgets(add, RB, ironDark);
  kernel.deck(A.x, A.z, 60, 60, A.y);

  /* 場內光源（2 盞無陰影 + Boss 核心光；過熱時轉紅） */
  centerLight = new T.PointLight(0xff8a3e, 520, 62, 1.9);
  centerLight.position.set(A.x, A.y + 15, A.z); arenaGroup.add(centerLight);
  gateLight = new T.PointLight(0xffc46a, 260, 30, 1.9);
  gateLight.position.set(gx + 4, A.y + 9, A.z); arenaGroup.add(gateLight);
}

/* 可控戰術機關：風箱×2 / 吊鉤重物×2 / 熔爐閥門×2 / 鑄錠堆×4 / 安全區鐵砧×3 */
function buildGadgets(add, RB, ironDark) {
  const T = kernel.THREE, MAT = kernel.MAT;
  /* 巨型風箱（西北/東南）：拉桿互動，冷風壓爐心 */
  [[-0.75, -1], [0.75, 1]].forEach(([a]) => {
    const bx = A.x + Math.sin(a) * 20.5, bz = A.z + Math.cos(a) * 20.5;
    const g = new T.Group(); g.position.set(bx, A.y, bz); g.rotation.y = a + Math.PI;
    arenaGroup.add(g);
    const frame = new T.Group(); g.add(frame);
    [[-1.5, 0], [1.5, 0]].forEach(([dx]) => {
      const post = new T.Mesh(RB(0.45, 4.6, 0.45, 0.08), MAT.darkSteel);
      post.position.set(dx, 2.3, 0); frame.add(post);
    });
    const top = new T.Mesh(RB(3.8, 0.5, 1.6, 0.1), MAT.wood); top.position.y = 4.7; frame.add(top);
    const nozzle = new T.Mesh(new T.CylinderGeometry(0.32, 0.55, 2.6, 12), MAT.brass);
    nozzle.rotation.x = Math.PI / 2.4; nozzle.position.set(0, 1.1, 1.6); frame.add(nozzle);
    const lever = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 3.4, 8), MAT.wood);
    lever.position.set(2.1, 2.2, 0.4); lever.rotation.z = 0.5; frame.add(lever);
    const knob = new T.Mesh(new T.SphereGeometry(0.24, 12, 10), MAT.red);
    knob.position.set(2.95, 3.7, 0.4); frame.add(knob);
    kernel.mergeStatic(frame);
    const bag = new T.Group(); bag.position.y = 2.5; g.add(bag);
    for (let i = 0; i < 5; i++) {
      const seg = new T.Mesh(RB(2.9 - Math.abs(i - 2) * 0.28, 0.62, 1.7 - Math.abs(i - 2) * 0.16, 0.12),
        i % 2 ? MAT.red : MAT.cream);
      seg.position.y = -1.3 + i * 0.66; bag.add(seg);
    }
    kernel.mergeStatic(bag);
    kernel.solid(bx, bz, 3.6, 2.6, A.y, A.y + 5, a);
    bellows.push({ g, bag, x: bx, z: bz, a, cd: 0, pumpT: 0,
      status: kernel.bossPolish.makeStatusLight(arenaGroup, bx, A.y + 5.7, bz),
      leverX: bx + Math.sin(a + Math.PI) * -2.6, leverZ: bz + Math.cos(a + Math.PI) * -2.6 });
  });
  /* 吊鉤重物（南北吊梁下）：斬斷牆邊絞盤鎖鏈，重物砸落 */
  [-13, 13].forEach(dz => {
    const lx = A.x + (dz < 0 ? -6 : 6), lz = A.z + dz;
    const g = new T.Group(); g.position.set(lx, A.y, lz); arenaGroup.add(g);
    const load = new T.Group(); g.add(load);
    const crate = new T.Mesh(RB(2.6, 2.2, 2.6, 0.14), MAT.darkSteel); load.add(crate);
    const band1 = new T.Mesh(RB(2.75, 0.4, 2.75, 0.06), MAT.brass); band1.position.y = 0.7; load.add(band1);
    const band2 = new T.Mesh(RB(2.75, 0.4, 2.75, 0.06), MAT.brass); band2.position.y = -0.7; load.add(band2);
    const ingotTop = new T.Mesh(RB(1.7, 0.8, 1.1, 0.12), MAT.silver); ingotTop.position.y = 1.5; load.add(ingotTop);
    const hook = new T.Mesh(new T.TorusGeometry(0.5, 0.13, 8, 16, Math.PI * 1.5), MAT.steel);
    hook.position.y = 2.3; hook.rotation.z = 2.2; load.add(hook);
    kernel.mergeStatic(load);
    const chain = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 1, 7), ironDark);
    g.add(chain);
    /* 絞盤錨點（牆邊，劍技可斬） */
    const wx = A.x + (dz < 0 ? -21 : 21), wz = lz;
    const winch = new T.Group(); winch.position.set(wx, A.y, wz); arenaGroup.add(winch);
    const drum = new T.Mesh(new T.CylinderGeometry(0.55, 0.55, 1.3, 14), MAT.wood);
    drum.rotation.z = Math.PI / 2; drum.position.y = 1.15; winch.add(drum);
    [-0.75, 0.75].forEach(dx => {
      const post = new T.Mesh(RB(0.3, 1.9, 0.3, 0.06), MAT.darkSteel);
      post.position.set(dx, 0.95, 0); winch.add(post);
    });
    const lockGlow = new T.Mesh(new T.SphereGeometry(0.3, 12, 10), MAT.lampGlow);
    lockGlow.position.y = 2.15; winch.add(lockGlow);
    kernel.mergeStatic(winch);
    kernel.solid(wx, wz, 1.8, 1.2, A.y, A.y + 2.2);
    loads.push({ g, load, chain, x: lx, z: lz, winchX: wx, winchZ: wz, lockGlow,
      status: kernel.bossPolish.makeStatusLight(arenaGroup, wx, A.y + 3.1, wz),
      state: "hung", y: 11.5, vy: 0, timer: 0 });
  });
  /* 熔爐閥門（東/西牆）：開啟噴火柱扇形 */
  [[Math.PI / 2], [-Math.PI / 2 + 0.62]].forEach(([a]) => {
    const vx = A.x + Math.sin(a) * 25.2, vz = A.z + Math.cos(a) * 25.2;
    const g = new T.Group(); g.position.set(vx, A.y, vz); g.rotation.y = a + Math.PI;
    arenaGroup.add(g);
    const body = new T.Group(); g.add(body);
    const pipe = new T.Mesh(new T.CylinderGeometry(0.62, 0.78, 3.4, 14), MAT.steel);
    pipe.position.y = 1.7; body.add(pipe);
    const mouth = new T.Mesh(new T.CylinderGeometry(0.95, 0.6, 1.5, 14), MAT.brass);
    mouth.rotation.x = Math.PI / 2; mouth.position.set(0, 2.9, 1.1); body.add(mouth);
    const wheel = new T.Mesh(new T.TorusGeometry(0.85, 0.11, 8, 20), MAT.red);
    wheel.position.set(1.25, 2.2, 0); wheel.rotation.y = Math.PI / 2; body.add(wheel);
    for (let i = 0; i < 4; i++) {
      const spoke = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 1.6, 6), MAT.red);
      spoke.position.copy(wheel.position); spoke.rotation.x = i * Math.PI / 4; body.add(spoke);
    }
    kernel.mergeStatic(body);
    const jet = new T.Mesh(new T.ConeGeometry(4.4, C.gadgets.valve.range, 20, 1, true),
      new T.MeshBasicMaterial({ color: 0xff7a26, transparent: true, opacity: 0.34,
        blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
    jet.rotation.x = -Math.PI / 2; jet.position.set(0, 2.9, 1.6 + C.gadgets.valve.range / 2);
    jet.visible = false; g.add(jet);
    kernel.solid(vx, vz, 2.2, 2.2, A.y, A.y + 3.6, a);
    valves.push({ g, jet, wheel, x: vx, z: vz, yaw: a + Math.PI, cd: 0, onT: 0,
      status: kernel.bossPolish.makeStatusLight(arenaGroup, vx, A.y + 4.7, vz) });
  });
  /* 鑄錠堆（可擊碎，掉柯爾/回復結晶） */
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4 + 0.5;
    const px = A.x + Math.sin(a) * 15.5, pz = A.z + Math.cos(a) * 15.5;
    const g = new T.Group(); g.position.set(px, A.y, pz); g.rotation.y = a; arenaGroup.add(g);
    const pile = new T.Group(); g.add(pile);
    let seed = i * 7 + 3;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let k = 0; k < 14; k++) {
      const layer = Math.floor(k / 5);
      const ing = new T.Mesh(RB(1.15, 0.34, 0.55, 0.08), k % 3 ? MAT.silver : MAT.brass);
      ing.position.set((rnd() - 0.5) * (1.7 - layer * 0.4), 0.2 + layer * 0.38, (rnd() - 0.5) * 1.2);
      ing.rotation.y = rnd() * 0.9 - 0.45; pile.add(ing);
    }
    kernel.mergeStatic(pile);
    const col = kernel.solid(px, pz, 2.2, 1.8, A.y, A.y + 1.4, a);
    piles.push({ g, x: px, z: pz, alive: true, timer: 0, col });
  }
  /* 安全區鐵砧（熱浪排氣時站圈內） */
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + 0.6;
    const px = A.x + Math.sin(a) * 12, pz = A.z + Math.cos(a) * 12;
    const g = new T.Group(); g.position.set(px, A.y, pz); g.rotation.y = a; arenaGroup.add(g);
    const body = new T.Group(); g.add(body);
    const plinth = new T.Mesh(new T.CylinderGeometry(1.5, 1.9, 0.7, 14), MAT.stone);
    plinth.position.y = 0.35; body.add(plinth);
    const anvil = new T.Mesh(RB(2.2, 0.75, 1.0, 0.14), MAT.steel);
    anvil.position.y = 1.55; body.add(anvil);
    const horn = new T.Mesh(new T.ConeGeometry(0.36, 1.3, 12), MAT.silver);
    horn.rotation.z = -Math.PI / 2; horn.position.set(1.6, 1.55, 0); body.add(horn);
    const waist = new T.Mesh(RB(0.8, 0.7, 0.8, 0.1), MAT.darkSteel);
    waist.position.y = 1.0; body.add(waist);
    const glowGem = new T.Mesh(new T.SphereGeometry(0.2, 12, 10),
      kernel.std({ color: 0xbfe8ff, emissive: 0x4ab8e8, emissiveIntensity: 1.8, roughness: 0.3 }));
    glowGem.position.y = 2.15; body.add(glowGem);
    kernel.mergeStatic(body);
    kernel.solid(px, pz, 2.6, 2.0, A.y, A.y + 2, a);
    anvils.push({ x: px, z: pz, gem: glowGem });
  }
}

/* 地面預警池：危險圈 / 安全圈 / 扇形 / 衝擊波環 */
function makeTele() {
  const T = kernel.THREE;
  const mk = (geo, color, op) => {
    const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color, transparent: true,
      opacity: op, depthWrite: false, side: T.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 3;
    arenaGroup.add(m); return m;
  };
  tele.danger = mk(new T.CircleGeometry(1, 36), 0xe83a1e, 0.3);
  tele.dangerRing = mk(new T.RingGeometry(0.92, 1, 36), 0xff5a2e, 0.85);
  tele.fan = mk(new T.CircleGeometry(1, 28, -C.moves.spray.fanHalf, C.moves.spray.fanHalf * 2),
    0xe83a1e, 0.26);
  tele.safe = anvils.map(() => {
    const s = mk(new T.CircleGeometry(C.moves.vent.safeR, 32), 0x3ec8e8, 0.3);
    const r = mk(new T.RingGeometry(C.moves.vent.safeR - 0.22, C.moves.vent.safeR, 32), 0x9fe8ff, 0.9);
    return { s, r };
  });
  tele.loadMarks = loads.map(() => mk(new T.RingGeometry(0.86, 1, 32), 0xffc46a, 0.4));
  for (let i = 0; i < 12; i++) {
    const p = new T.Mesh(new T.SphereGeometry(0.34, 12, 10),
      kernel.std({ color: 0x571f08, emissive: 0xff6a1e, emissiveIntensity: 2.6, roughness: 0.4 }));
    p.visible = false; arenaGroup.add(p);
    projectiles.push({ m: p, active: false, t: 0, dur: 1, x0: 0, y0: 0, z0: 0, x1: 0, z1: 0,
      mark: mk(new T.RingGeometry(0.8, 1, 28), 0xff5a2e, 0.8) });
  }
  for (let i = 0; i < 4; i++) {
    const w = mk(new T.RingGeometry(0.88, 1, 44), 0xffa63e, 0.8);
    waves.push({ m: w, active: false, r: 0, maxR: 10, x: 0, z: 0, hitDone: false, dmg: 0 });
  }
}
function showDanger(x, z, r, t) {
  const pulse = 0.26 + Math.sin(t * 14) * 0.1;
  tele.danger.visible = tele.dangerRing.visible = true;
  tele.danger.position.set(x, A.y + 0.14, z); tele.danger.scale.set(r, r, 1);
  tele.danger.material.opacity = pulse;
  tele.dangerRing.position.set(x, A.y + 0.15, z); tele.dangerRing.scale.set(r, r, 1);
}
function hideDanger() { tele.danger.visible = tele.dangerRing.visible = false; }
/* 清掉全部招式標示：危險圈/扇形/安全圈/熔雨落點（含下落中的熔鐵）。
   擊殺、失衡中斷、重置時呼叫，避免結算後紅圈殘留。 */
function clearTelegraphs() {
  hideDanger(); tele.fan.visible = false;
  tele.safe.forEach(s => { s.s.visible = s.r.visible = false; });
  kernel.bossPolish.rainPool.forEach(d => kernel.bossPolish.rainHide(d));
  rainSafeT = 0;
}
function spawnWave(x, z, maxR, dmg) {
  const w = waves.find(o => !o.active) || waves[0];
  w.active = true; w.r = 0.6; w.maxR = maxR; w.x = x; w.z = z; w.dmg = dmg; w.hitDone = false;
  w.m.visible = true; w.m.position.set(x, A.y + 0.22, z);
}

/* ================= 傷害結算 ================= */
function hurtBoss(dmg, crit, hx, hz, opts = {}) {
  if (!B.active || B.state === "dying" || B.state === "dead" || B.state === "intro") return 0;
  const exposed = B.state === "exposed";
  const final = Math.round(dmg * (exposed ? C.heat.exposedDmgMul : 1));
  const barsBefore = barsLeft(B.hp);
  B.hp = Math.max(0, B.hp - final);
  if (!B.overheated && B.state !== "exposed") B.heat = Math.min(C.heat.max, B.heat + heatFromDamage(final));
  kernel.dmgNumber(hx !== undefined ? hx : B.x, A.y + 4.6, hz !== undefined ? hz : B.z, final, crit || exposed);
  /* 命中點粒子 + 方向 flinch（打磨模組） */
  kernel.bossPolish.onHit(hx !== undefined ? hx : B.x, A.y + 3.5,
    hz !== undefined ? hz : B.z, crit || exposed, kernel.player.yaw, B.yaw);
  kernel.sfx(crit ? "crit" : "hit");
  kernel.shake = Math.max(kernel.shake, crit ? 0.3 : 0.17);
  if (!opts.noHitstop) kernel.hitstopT = Math.max(kernel.hitstopT || 0, C.hitstop.hit);
  const barsAfter = barsLeft(B.hp);
  const phaseBefore = B.phase;
  if (barsAfter < barsBefore && B.hp > 0) {
    kernel.bossPolish.onBarBroken(barsAfter, B); // 掉甲片/裂紋熔光累積
    kernel.hitstopT = Math.max(kernel.hitstopT || 0, C.hitstop.phase);
    kernel.toast(`血條擊破 · 剩 ${barsAfter} 條`, barsAfter === C.phaseAtBars[1]
      ? "第二階段——君主喚醒鑄鐵蠍，爐火升騰。" : barsAfter === C.phaseAtBars[2]
      ? "第三階段——熔心狂怒，出招加速。" : "鑄鐵裝甲出現裂痕。", 3);
    kernel.sfx("roar"); kernel.shake = Math.max(kernel.shake, 0.5);
    kernel.burst(B.x, A.y + 4, B.z, 70, 0xff8a30, 8, 4);
  }
  B.phase = phaseForHp(B.hp);
  if (B.phase > phaseBefore && B.hp > 0) kernel.bossPolish.onPhase(B.phase, B); // 氣場+地面熔裂
  if (opts.stagger && B.state !== "exposed") staggerBoss(opts.stagger);
  refreshBossBar();
  if (B.hp <= 0) startVictory();
  return final;
}

function staggerBoss(secs) {
  if (B.state === "dying" || B.state === "dead" || B.state === "exposed") return;
  B.state = "stagger"; B.t = secs; clearTelegraphs(); /* 中斷招式清舊標示（含熔雨落點） */
  showSwitch("Switch！君主失衡——繞到核心正面輸出", 2.4);
}

function hurtPlayerFromBoss(amount, fromX, fromZ, source) {
  if (B.state === "intro" || B.state === "dying" || B.state === "dead") return; // 演出中不受傷
  kernel.damagePlayer(amount, fromX, fromZ, source);
}

/* 玩家劍技命中擴充：Boss 本體 / 召喚蠍 / 絞盤鎖鏈 / 鑄錠堆 */
function bossApplyHit(orig) {
  return function () {
    const hitAny = orig();
    const p = kernel.player;
    if (!inArena()) return hitAny;
    const ws = kernel.weaponStats || {};
    const safeMul = anvils.some(an => dist2(p.pos.x, p.pos.z, an.x, an.z) < C.moves.vent.safeR) ? (ws.safeZoneMul || 1) : 1;
    const base = [1500, 1650, 2400][p.combo] * (P.buffT > 0 ? C.arenaProps.emberBuff.dmgMul : 1) * (p.atkMul || 1) * (ws.dmgMul || 1) * (kernel.atkBuffMul55 ? kernel.atkBuffMul55() : 1) * safeMul; /* 磨石雜貨 buff 與野外一致 */
    const inArc = (x, z, r) => {
      const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz);
      return d < 3.1 * (ws.rangeMul || 1) + r && Math.abs(kernel.angDiff(p.yaw, Math.atan2(dx, dz))) < 1.25;
    };
    if (B.active && inArc(B.x, B.z, C.reach)) {
      const crit = Math.random() < 0.16;
      hurtBoss(base * kernel.rr(0.88, 1.14) * (crit ? 1.65 : 1) * (ws.bonus?.lord || 1), crit,
        p.pos.x + Math.sin(p.yaw) * 2.6, p.pos.z + Math.cos(p.yaw) * 2.6,
        { stagger: p.combo === 2 && B.state === "windup" && Math.random() < 0.4 ? 0.8 : 0 });
      if (kernel.skillVfx) kernel.skillVfx.hit(p.pos.x + Math.sin(p.yaw) * 2.6, 2.2, p.pos.z + Math.cos(p.yaw) * 2.6, p.yaw, p.combo + 1, { crit });
      return true;
    }
    for (const m of minions) {
      if (m.dead || !inArc(m.x, m.z, 0.9)) continue;
      const crit = Math.random() < 0.18;
      const dmg = base * kernel.rr(0.88, 1.14) * (crit ? 1.65 : 1) * (ws.bonus?.construct || 1);
      m.hp -= dmg; m.stagger = 0.7 * (ws.staggerMul || 1);
      kernel.dmgNumber(m.x, A.y + 2.2, m.z, dmg, crit);
      kernel.burst(m.x, A.y + 1.2, m.z, 16, 0xffc46a, 4.5, 2);
      kernel.sfx(crit ? "crit" : "hit");
      kernel.hitstopT = Math.max(kernel.hitstopT || 0, C.hitstop.hit);
      if (m.hp <= 0) killMinion(m);
      return true;
    }
    for (const L of loads) {
      if (L.state === "hung" && inArc(L.winchX, L.winchZ, 0.7)) { dropLoad(L); return true; }
    }
    for (const pile of piles) {
      if (pile.alive && inArc(pile.x, pile.z, 0.8)) { breakPile(pile); return true; }
    }
    for (const slag of kernel.bossPolish.slag) {
      if (slag.alive && inArc(slag.x, slag.z, 0.9)) { breakSlag(slag); return true; }
    }
    return hitAny;
  };
}

/* 玩家受擊擴充：i-frame 閃避 / 格擋減傷 / 彈反 */
function bossDamagePlayer(orig) {
  return function (amount, fromX, fromZ, source, soft) {
    const p = kernel.player;
    if (inArena() && (B.state === "intro" || B.state === "dying")) return; // 演出中無敵
    if (!soft && p.hp > 0 && inArena()) {
      if (P.iframeT > 0) {
        floatText(p.pos.x, p.pos.y + 2.3, p.pos.z, "閃避！", "dodge");
        kernel.sfx("swing2");
        return;
      }
      if (P.blocking && fromX !== undefined &&
          facingAttacker(p.yaw, p.pos.x, p.pos.z, fromX, fromZ)) {
        if (P.blockT <= C.player.parryWindow) {
          floatText(p.pos.x, p.pos.y + 2.5, p.pos.z, "彈反！", "parry");
          kernel.burst(p.pos.x + Math.sin(p.yaw), p.pos.y + 1.5, p.pos.z + Math.cos(p.yaw),
            42, 0xffd24d, 6, 3);
          kernel.sfx("crit"); kernel.shake = Math.max(kernel.shake, 0.35);
          kernel.hitstopT = Math.max(kernel.hitstopT || 0, C.hitstop.parry);
          if (B.active && playerDist() < 9) staggerBoss(C.player.parryStagger);
          else showSwitch("Switch！彈反成功，趁隙反擊", 2.2);
          p.stamina = Math.min(100, p.stamina + 12);
          return;
        }
        if (p.stamina >= 8) {
          p.stamina = Math.max(0, p.stamina - C.player.blockStaminaPerHit);
          floatText(p.pos.x, p.pos.y + 2.3, p.pos.z, "格擋", "block");
          kernel.burst(p.pos.x + Math.sin(p.yaw) * 0.8, p.pos.y + 1.4,
            p.pos.z + Math.cos(p.yaw) * 0.8, 20, 0xcfe4f6, 4, 2);
          amount = defendDamage(amount, "block");
          if (p.stamina <= 0) { P.blocking = false; kernel.toast("耐力耗盡", "格擋崩潰——先拉開距離。", 2); }
        }
      }
    }
    orig(amount, fromX, fromZ, source, soft);
  };
}

/* ================= 機關動作 ================= */
function useBellows(b) {
  if (b.cd > 0) { kernel.toast("風箱冷卻中", `還需 ${Math.ceil(b.cd)} 秒才能再次鼓風。`, 1.8); return; }
  b.cd = C.gadgets.bellows.cd; b.pumpT = 1.3;
  kernel.sfx("breath");
  const eff = bellowsEffect(B.heat, B.exposedT, B.overheated);
  B.heat = eff.heat;
  if (B.state === "exposed") {
    B.exposedT = eff.exposedLeft;
    showSwitch("風箱冷卻！核心暴露窗口延長——全力輸出", 3);
    kernel.toast("冷風灌入爐心", "核心冷卻變慢，弱點窗口延長。", 2.6);
  } else if (eff.forceVent && B.active) {
    B.overheated = false; B.overheatT = 0;
    /* 過熱拉風箱順手清熔雨紅圈（含下落中熔鐵）；須在 startVent 前清，
       否則 clearTelegraphs 會一併藏掉排氣剛顯示的鐵砧安全圈，
       rainSafeT 歸零也避免舊計時提早藏掉排氣安全圈。 */
    clearTelegraphs();
    startVent();
    kernel.toast("風箱壓制", "冷風逼君主提前排氣——站進鐵砧安全圈！", 3);
  } else if (B.active) {
    staggerBoss(C.gadgets.bellows.stagger);
    kernel.toast("冷風灌入爐心", "君主爐壓驟降，動作一滯。", 2.6);
  }
  for (let i = 0; i < 3; i++)
    kernel.burst(b.x + (B.x - b.x) * i / 3, A.y + 2.2, b.z + (B.z - b.z) * i / 3,
      22, 0xbfe4f6, 3.4, 1.6);
  refreshBossBar();
}

function dropLoad(L) {
  L.state = "falling"; L.vy = 0;
  kernel.sfx("gate");
  kernel.toast("鎖鏈斬斷！", "吊鉤重物墜落——離開落點圈！", 2);
}
function landLoad(L) {
  L.state = "down"; L.timer = C.gadgets.load.rehoist; L.y = 1.15;
  kernel.sfx("slam"); kernel.shake = Math.max(kernel.shake, 0.65);
  spawnWave(L.x, L.z, C.gadgets.load.radius + 1.6, 0);
  kernel.burst(L.x, A.y + 1, L.z, 60, 0xffc46a, 7, 4);
  const dBoss = dist2(L.x, L.z, B.x, B.z);
  const dmg = loadDamage(dBoss);
  if (B.active && dmg > 0) {
    hurtBoss(dmg, true, B.x, B.z, { stagger: C.gadgets.load.stagger });
    showSwitch("重物命中！君主被砸失衡——Switch 輸出", 3);
  }
  const p = kernel.player;
  if (inCircle(p.pos.x, p.pos.z, L.x, L.z, C.gadgets.load.radius * 0.8) && p.pos.y < A.y + 2)
    hurtPlayerFromBoss(850, L.x, L.z, "吊鉤重物");
}

function useValve(v) {
  if (v.cd > 0) { kernel.toast("閥門冷卻中", `爐壓回充中，還需 ${Math.ceil(v.cd)} 秒。`, 1.8); return; }
  v.cd = C.gadgets.valve.cd; v.onT = C.gadgets.valve.dur; v.jet.visible = true;
  kernel.sfx("breath"); kernel.shake = Math.max(kernel.shake, 0.2);
  kernel.toast("熔爐閥門開啟", "火柱噴湧——把君主引進火柱，自己別站進去。", 2.8);
}

function breakPile(pile) {
  pile.alive = false; pile.timer = C.gadgets.ingotPile.respawn;
  pile.g.visible = false; pile.col.off = true;
  kernel.sfx("shatter");
  kernel.burst(pile.x, A.y + 1, pile.z, 46, 0xd6e2ec, 5.5, 3.4);
  const col = kernel.addCol ? kernel.addCol(C.gadgets.ingotPile.col, { repeat: true })
    : (kernel.player.col += C.gadgets.ingotPile.col, C.gadgets.ingotPile.col);
  let extra = "";
  if (Math.random() < C.gadgets.ingotPile.healChance) {
    kernel.addBoundPremium?.(1); extra = " · 特級回復結晶（綁定）×1";
  }
  kernel.toast("鑄錠堆擊碎", `${col.toLocaleString("en-US")} 柯爾${extra}`, 2.4);
  kernel.refreshHUD();
}

function breakSlag(slag) {
  slag.alive = false; slag.timer = C.arenaProps.slagPillar.respawn;
  slag.g.visible = false; if (slag.col) slag.col.off = true;
  kernel.sfx("shatter"); kernel.shake = Math.max(kernel.shake, 0.3);
  kernel.burst(slag.x, A.y + 1.8, slag.z, 60, 0xbfe4f6, 6, 4);
  kernel.burst(slag.x, A.y + 1.2, slag.z, 34, 0xff8a30, 5, 3);
  if (B.active && !B.overheated) B.heat = Math.max(0, B.heat - C.arenaProps.slagPillar.heatCut);
  const slagCol = kernel.addCol ? kernel.addCol(C.arenaProps.slagPillar.col, { repeat: true }) : C.arenaProps.slagPillar.col;
  kernel.toast("熔渣柱擊碎", `蒸汽噴湧壓低爐心熱量 · ${slagCol} 柯爾`, 2.4);
  kernel.refreshHUD(); refreshBossBar();
}
function useBuff() {
  const buff = kernel.bossPolish.buff;
  if (!buff || buff.cd > 0) {
    kernel.toast("鍛爐餘燼", `餘燼回燃中，還需 ${Math.ceil(buff ? buff.cd : 0)} 秒。`, 1.8); return;
  }
  buff.cd = C.arenaProps.emberBuff.cd;
  P.buffT = C.arenaProps.emberBuff.dur;
  kernel.sfx("heal");
  kernel.burst(buff.x, A.y + 2, buff.z, 52, 0xffc46a, 4.5, 4.5);
  showSwitch(`鍛爐餘燼：劍技傷害 +25%（${C.arenaProps.emberBuff.dur} 秒）`, 3);
}

function killMinion(m) {
  m.dead = true; m.rig.g.visible = false;
  kernel.sfx("shatter");
  kernel.burst(m.x, A.y + 1.2, m.z, 56, 0x9fd4f0, 6, 3.6);
  const minionCol = kernel.addCol ? kernel.addCol(C.minion.col, { repeat: true }) : C.minion.col;
  kernel.toast("鑄鐵蠍擊破", `${minionCol.toLocaleString("en-US")} 柯爾`, 2);
  kernel.refreshHUD();
}

/* ================= 劇情：出征登記 / 進場 / 離開 / 勝利公告 ================= */
function registrationDialogue() {
  const lines = B.cleared ? [
    "又是你。總部公告欄上還貼著上次的討伐紀錄——熔爐競技場那位君主，檔案裡連名字都是攻略組後來補的。",
    "出征登記照舊：姓名、裝備、回復結晶數量。自從克拉帝爾那件事之後，總部對迷宮區訓練與出征的登記就沒鬆過，誰都一樣。",
    "商隊那邊托我帶話：你上次打通之後，格朗札姆往帕尼的補給車隊夜裡也敢走了。神聖龍聯合盤查歸盤查，路是通的。",
    "再打一次也行，LA 只有第一次有。門在你面前——活著回來，登記簿上我親手幫你銷名。",
  ] : [
    "站住——出征登記。姓名、所屬、回復結晶數量，一項都不能少。自從克拉帝爾在迷宮區訓練場鬧出那件事，總部就立了新規：進迷宮塔的人，活著出來要銷名，沒出來……我們也得知道去哪找。",
    "先說清楚：55 層守層 Boss 的紀錄，情報屋檔案殘缺——原著……不，攻略當年的紀錄裡連名字都沒留下。熔爐競技場裡那尊鑄鐵巨人，是後來攻略組依先驅者的初稿補記的「裂谷鑄鐵君主・巴爾幹」。名字是人取的，拳頭是真的。",
    "裝備建議聽好：牠的爐心會過熱，核心變白時跑得比你想像快；排氣熱浪掃全場，只有三座鐵砧的安全圈能站。競技場裡的風箱、吊鉤重物、熔爐閥門都能用——那是鍛造場，不是擺設。",
    "還有，商隊領隊嘉蓮托我帶話：格朗札姆往 56 層帕尼的補給線，夜裡總聽見迷宮塔方向有鍛鐵聲，車隊不敢走夜路。你把君主打下來，兩層之間的路就清淨了，血盟跟神聖龍聯合都欠你一個人情。",
    "西山白龍的水晶錠能鍛出好劍，這尊君主的錘子也不差——討伐獎勵 LA「鑄鐵君主之錘」，總部公告欄會登你的名字。去吧，登記簿我替你留著，回來銷名。",
  ];
  kernel.openDialogue({ def: {
    name: "妮雅", role: "血盟騎士團 · 東門守衛／出征登記", fac: "血盟騎士團", lines,
  }});
  B.registered = true;
}

function resetBoss() {
  B.hp = bossMaxHp(); B.phase = 1; B.bars = C.bars; B.heat = 0;
  B.overheated = false; B.overheatT = 0; B.exposedT = 0; B.state = "dormant";
  B.x = A.x + 13; B.z = A.z; B.yaw = -Math.PI / 2; B.cd = 2.2; B.summonCd = 9;
  B.active = false; B.fightT = 0; B.doorOpen = 0; B.rainCd = 10; P.buffT = 0;
  kernel.bossFightActive = false;
  kernel.bossPolish.finishCinematic();
  kernel.bossPolish.resetDamage();
  kernel.bossPolish.hideDeath();
  minions.forEach(m => { m.dead = true; m.rig.g.visible = false; });
  projectiles.forEach(p => { p.active = false; p.m.visible = false; p.mark.visible = false; });
  waves.forEach(w => { w.active = false; w.m.visible = false; });
  clearTelegraphs();
  ui.bar.style.display = "none"; ui.heatVig.style.opacity = "0";
  if (rig) { rig.g.visible = true; rig.g.rotation.set(0, B.yaw, 0); rig.g.position.set(B.x, A.y, B.z); }
  refreshBossBar();
}

function enterBoss() {
  const p = kernel.player;
  resetBoss();
  deathHandled = false;
  const f = kernel.$("flash");
  f.style.transition = "opacity .45s"; f.style.opacity = "0.95";
  kernel.sfx("teleport");
  setTimeout(() => {
    p.pos.set(A.x - 19.5, A.y, A.z); p.vel.set(0, 0, 0);
    p.yaw = Math.PI / 2; kernel.camYaw = Math.PI / 2; kernel.camPitch = 0.12;
    f.style.transition = "opacity 1s"; f.style.opacity = "0";
    const repeat = B.cleared || B.seenIntro;
    B.state = "intro";
    B.t = introT = kernel.bossPolish.startIntro(B, repeat); // 運鏡 5.2s / 重打 2.6s，可跳過
    B.seenIntro = true;
    gateTarget = 0;
    ui.intro.classList.add("on");
    ui.bar.style.display = "block"; ui.bar.classList.add("enter"); refreshBossBar();
    kernel.sfx("gate");
    kernel.setObjective("討伐裂谷鑄鐵君主：看地面預警閃避（C）、格擋彈反（V），過熱排氣時站鐵砧安全圈，核心暴露時全力輸出。風箱／吊鉤／閥門皆可利用。");
    kernel.toast("熔爐競技場", "大門封閉——出征登記已受理，活著回來銷名。", 3.4);
  }, 480);
}

function leaveBoss(reason) {
  /* 出口等君主倒下（dead）且演出結束才開放：未倒下/演出中一律不離場，
     避免擊殺鏡頭跳過或結束後、結算完成前按 E 被算成撤退重置君主。 */
  if (B.state !== "dead" || kernel.bossPolish.isCinematic()) return;
  const p = kernel.player;
  kernel.bossPolish.finishCinematic();
  resetBoss();
  gateTarget = 1;
  const f = kernel.$("flash");
  f.style.transition = "opacity .45s"; f.style.opacity = "0.95";
  kernel.sfx("teleport");
  setTimeout(() => {
    p.pos.set(C.returnPoint.x, 0, C.returnPoint.z); p.vel.set(0, 0, 0);
    p.yaw = -Math.PI / 2; kernel.camYaw = -Math.PI / 2;
    f.style.transition = "opacity 1s"; f.style.opacity = "0";
    if (reason === "victory") {
      kernel.toast("東門守衛妮雅", "銷名完成。總部公告欄已經登了你的名字——商隊今晚就走夜路去帕尼。", 4.5);
      kernel.setObjective("君主已討伐。回城看總部公告，或從轉移門護送商隊前往 56 層帕尼村。");
    } else {
      kernel.toast("撤離競技場", "妮雅在登記簿上記了一筆：主動撤退，人平安。", 3.4);
      kernel.setObjective("迷宮塔熔爐競技場：向東門守衛完成出征登記後，再挑戰裂谷鑄鐵君主。");
    }
  }, 480);
}

function startVictory() {
  B.state = "dying"; B.t = 2.4; B.active = false;
  /* BGM 不搶先切走：保持 bossFightActive，結算後才 crossfade（既有介面） */
  const token = ++bgmToken;
  setTimeout(() => { if (token === bgmToken && B.state !== "intro" && !B.active)
    kernel.bossFightActive = false; }, C.presentation.bgmDelayVictory * 1000);
  kernel.bossPolish.startKill(B); // 慢動作+鏡頭拉近+熔火爆發
  kernel.hitstopT = Math.max(kernel.hitstopT || 0, C.hitstop.kill);
  kernel.sfx("shatter"); kernel.sfx("roar");
  kernel.shake = Math.max(kernel.shake, 0.8);
  clearTelegraphs(); /* 熔雨前搖/下落中擊殺也不留紅圈 */
  minions.forEach(m => { if (!m.dead) killMinion(m); });
  const secs = Math.round(B.fightT);
  const first = record.clears === 0;
  record.clears += 1;
  const droppedWeapon = kernel.grantWeapon?.("ironlord-hammer", "boss"); // Boss 掉落（商店不賣）
  record.best = record.best === null ? secs : Math.min(record.best, secs);
  if (first) record.la = true;
  try { localStorage.setItem(C.recordKey, JSON.stringify(record)); } catch (e) { /* 忽略 */ }
  B.cleared = true;
  const col = kernel.addCol
    ? kernel.addCol(first ? C.reward.col : C.reward.repeatCol, { repeat: !first })
    : (first ? C.reward.col : C.reward.repeatCol);
  if (first) kernel.player.ingot += C.reward.ingot;
  kernel.gainRep(3, 1);
  kernel.refreshHUD();
  setTimeout(() => {
    ui.congrats.querySelector("#bcLA").textContent = first
      ? `Last Attack Bonus：${C.reward.la}` : "再次討伐完成（LA 已領取）";
    ui.congrats.querySelector("#bcDetail").textContent =
      `討伐時間 ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")} · ` +
      `${col.toLocaleString("en-US")} 柯爾${first ? ` · 水晶錠 ×${C.reward.ingot}` : ""} · ` +
      `累計討伐 ${record.clears} 次 · 最佳 ${record.best} 秒` + (droppedWeapon ? " · 獲得武器「鑄鐵君主之錘」" : "");
    ui.congrats.classList.add("on");
    kernel.sfx("chime"); // 勝利 stinger（既有介面）
    kernel.bossPolish.celebrate(B);
    setTimeout(() => ui.congrats.classList.remove("on"), 6500);
  }, 2500);
  /* 封門等君主倒下（dying -> dead）才開，見 updateBossAI；不用固定計時，
     避免慢動作/跳過鏡頭造成門先開、出口卻被算成撤退。 */
  kernel.setObjective("君主討伐完成！回塔門向妮雅銷名——總部公告與商隊夜路都等著這個消息。");
  setTimeout(() => kernel.toast("血盟騎士團總部公告",
    "55 層守層 Boss「裂谷鑄鐵君主」討伐完成。格朗札姆⇄帕尼補給線夜間通行恢復。", 5), 2600);
  refreshBossBar();
}

function startVent() {
  B.state = "ventWarn"; B.t = C.moves.vent.windup + C.moves.vent.warn;
  B.move = "vent"; B.locked = false;
  kernel.sfx("roar"); kernel.shake = Math.max(kernel.shake, 0.45);
  showSwitch("熱浪排氣！站進鐵砧安全圈", 3);
  tele.safe.forEach((s, i) => {
    s.s.visible = s.r.visible = true;
    s.s.position.set(anvils[i].x, A.y + 0.16, anvils[i].z);
    s.r.position.set(anvils[i].x, A.y + 0.17, anvils[i].z);
  });
}

/* ================= Boss AI 狀態機 ================= */
function chooseMove() {
  const d = playerDist();
  const aliveMinions = minions.filter(m => !m.dead).length;
  if (B.phase >= C.moves.moltenRain.phase && B.rainCd <= 0 && d > 6 &&
      Math.random() < 0.8) return "moltenRain";
  if (B.phase >= C.moves.summon.phase && B.summonCd <= 0 &&
      aliveMinions < C.moves.summon.cap && d > 7) return "summon";
  if (d <= C.moves.slam.range && (d < 7.5 || Math.random() < 0.55)) return "slam";
  if (d <= C.moves.spray.range) return "spray";
  return null;
}

function startMove(move) {
  B.move = move; B.state = "windup"; B.locked = false;
  B.t = C.moves[move].windup;
  B.heat = Math.min(C.heat.max, B.heat + (B.overheated ? 0 : C.heat.gainPerMove[B.phase - 1]));
  const p = kernel.player;
  if (move === "slam") {
    B.target.x = p.pos.x; B.target.z = p.pos.z;
    kernel.sfx("roar");
  } else if (move === "spray") {
    B.target.yaw = Math.atan2(p.pos.x - B.x, p.pos.z - B.z);
    kernel.sfx("breath");
  } else if (move === "summon") {
    kernel.sfx("roar"); kernel.shake = Math.max(kernel.shake, 0.4);
    kernel.toast("君主召喚", "鑄鐵蠍從熔爐溝渠爬出——先清小怪，或用吊鉤重物一鍋端。", 2.8);
  } else if (move === "moltenRain") {
    kernel.sfx("roar"); kernel.shake = Math.max(kernel.shake, 0.5);
    showSwitch("全場熔雨！離開紅色落點圈——鐵砧藍圈是安全區", 3.2);
    kernel.toast("熔心狂怒", "君主引爆爐心，熔鐵將覆蓋全場。", 2.8);
    /* 落點生成：避開鐵砧安全圈與 Boss 本體，落點間保持間隔留走位縫 */
    const drops = kernel.bossPolish.rainPool;
    drops.forEach(d => kernel.bossPolish.rainHide(d));
    let placed = 0, guard = 0;
    while (placed < C.moves.moltenRain.blobs && guard++ < 300) {
      const a = kernel.rr(0, Math.PI * 2), r = Math.sqrt(Math.random()) * 19.5;
      const x = A.x + Math.sin(a) * r, z = A.z + Math.cos(a) * r;
      if (anvils.some(an => dist2(x, z, an.x, an.z) < 5.4)) continue;
      if (dist2(x, z, B.x, B.z) < 4.2) continue;
      if (drops.some(d => d.active && dist2(x, z, d.x, d.z) < 4.6)) continue;
      const drop = drops[placed++];
      drop.active = true; drop.falling = false; drop.x = x; drop.z = z;
      kernel.bossPolish.rainMark(drop, 0);
    }
    tele.safe.forEach((sf, i) => {
      sf.s.visible = sf.r.visible = true;
      sf.s.position.set(anvils[i].x, A.y + 0.16, anvils[i].z);
      sf.r.position.set(anvils[i].x, A.y + 0.17, anvils[i].z);
    });
  }
  refreshBossBar();
}

function strikeMove() {
  const p = kernel.player, move = B.move;
  B.state = "recover"; B.t = C.moves[move].recover; B.animT = 0;
  hideDanger(); tele.fan.visible = false;
  if (move === "slam") {
    kernel.sfx("slam"); kernel.shake = Math.max(kernel.shake, 0.75);
    spawnWave(B.target.x, B.target.z, C.moves.slam.shockR, C.moves.slam.shockDmg);
    kernel.burst(B.target.x, A.y + 0.6, B.target.z, 80, 0xffa63e, 8, 5);
    if (inCircle(p.pos.x, p.pos.z, B.target.x, B.target.z, C.moves.slam.radius) &&
        p.pos.y < A.y + 1.6)
      hurtPlayerFromBoss(C.moves.slam.dmg, B.x, B.z, "鐵錘砸擊");
  } else if (move === "spray") {
    kernel.sfx("breath"); kernel.shake = Math.max(kernel.shake, 0.35);
    const n = C.moves.spray.blobs + (B.phase - 1);
    for (let i = 0; i < n; i++) {
      const pr = projectiles.find(o => !o.active);
      if (!pr) break;
      const spread = (i / Math.max(1, n - 1) - 0.5) * 1.5;
      const tx = p.pos.x + Math.sin(B.target.yaw + spread) * kernel.rr(1, 5.5) + kernel.rr(-1.6, 1.6);
      const tz = p.pos.z + Math.cos(B.target.yaw + spread) * kernel.rr(1, 5.5) + kernel.rr(-1.6, 1.6);
      pr.active = true; pr.t = 0; pr.dur = C.moves.spray.flight;
      pr.x0 = B.x + Math.sin(B.yaw) * 1.8; pr.y0 = A.y + 4.4; pr.z0 = B.z + Math.cos(B.yaw) * 1.8;
      pr.x1 = tx; pr.z1 = tz;
      pr.m.visible = true;
      pr.mark.visible = true;
      pr.mark.position.set(tx, A.y + 0.16, tz);
      pr.mark.scale.set(C.moves.spray.blobR, C.moves.spray.blobR, 1);
    }
    kernel.burst(B.x + Math.sin(B.yaw) * 2, A.y + 4.2, B.z + Math.cos(B.yaw) * 2, 50, 0xff7a26, 6, 3);
  } else if (move === "summon") {
    B.summonCd = C.moves.summon.cd;
    let spawned = 0;
    for (const m of minions) {
      if (!m.dead || spawned >= 2) continue;
      const a = kernel.rr(0, Math.PI * 2);
      m.x = kernel.clamp(B.x + Math.sin(a) * 6, A.x - 21.5, A.x + 21.5);
      m.z = kernel.clamp(B.z + Math.cos(a) * 6, A.z - 21.5, A.z + 21.5);
      m.hp = C.minion.hp; m.dead = false; m.state = "rise"; m.t = 0.9; m.atkCd = 1.2;
      m.rig.g.visible = true;
      kernel.burst(m.x, A.y + 0.8, m.z, 40, 0xff8a30, 5, 4);
      spawned++;
    }
    kernel.sfx("slam");
  } else if (move === "moltenRain") {
    B.rainCd = C.moves.moltenRain.cd;
    rainSafeT = C.moves.moltenRain.fall + 0.3;
    kernel.sfx("breath"); kernel.shake = Math.max(kernel.shake, 0.45);
    kernel.bossPolish.rainPool.forEach(drop => {
      if (!drop.active) return;
      drop.falling = true; drop.t = 0;
      drop.m.visible = true;
      drop.m.position.set(drop.x, A.y + 24, drop.z);
    });
    kernel.burst(B.x, A.y + 5.5, B.z, 80, 0xff7a26, 7, 6);
  }
}

function updateBossAI(t, dt) {
  const p = kernel.player;
  if (B.state === "intro") {
    B.t -= (kernel.rawDt || dt); // 演出以真實時間計（慢幀不拖長）
    if (B.t <= 0) {
      B.active = true; kernel.bossFightActive = true; bgmToken++;
      B.state = "chase"; B.cd = 1.6;
      kernel.bossPolish.finishCinematic(); // 平滑還控制（相機 lerp 回玩家）
      ui.bar.style.display = "block"; ui.bar.classList.remove("enter"); refreshBossBar();
      kernel.shake = Math.max(kernel.shake, 0.45);
      kernel.burst(B.x, A.y + 4.5, B.z, 90, 0xff8a30, 9, 5);
      setTimeout(() => ui.intro.classList.remove("on"), 700);
      showSwitch("Switch 戰術：閃避 C · 格擋/彈反 V · 機關皆可利用", 3.4);
    }
    return;
  }
  if (!B.active && B.state !== "dying") return;
  if (B.active) B.fightT += dt;
  B.summonCd -= dt; B.rainCd -= dt;
  const toPlayer = Math.atan2(p.pos.x - B.x, p.pos.z - B.z);
  const d = playerDist();
  B.speedNow = 0;

  /* 過熱觸發與計時 */
  if (B.active && !B.overheated && B.heat >= C.heat.max &&
      ["chase", "recover"].includes(B.state)) {
    B.overheated = true; B.overheatT = C.heat.overheatTime;
    kernel.sfx("roar"); kernel.shake = Math.max(kernel.shake, 0.6);
    kernel.toast("過熱狂暴！", "核心變白、君主加速——撐過狂暴，或拉風箱逼牠提前排氣。", 3.2);
    showSwitch("過熱狂暴：保持距離，準備站安全圈", 3);
    refreshBossBar();
  }
  if (B.overheated) {
    B.overheatT -= dt;
    if (B.overheatT <= 0 && B.active) { B.overheated = false; startVent(); }
  }

  if (B.state === "chase") {
    B.yaw = kernel.angLerp(B.yaw, toPlayer,
      Math.min(1, dt * C.turnRate * (B.overheated ? 1.35 : 1) * 2.2));
    const sp = C.speed[B.phase - 1] * (B.overheated ? C.heat.overheatSpeedMul : 1);
    if (d > 5.0) {
      B.x += Math.sin(B.yaw) * sp * dt; B.z += Math.cos(B.yaw) * sp * dt;
      B.speedNow = sp;
    } else if (d < 3.4) {
      B.x -= Math.sin(B.yaw) * sp * 0.5 * dt; B.z -= Math.cos(B.yaw) * sp * 0.5 * dt;
      B.speedNow = sp * 0.5;
    } else {
      const strafe = Math.sin(t * 0.55) * sp * 0.42;
      B.x += Math.cos(B.yaw) * strafe * dt; B.z -= Math.sin(B.yaw) * strafe * dt;
      B.speedNow = Math.abs(strafe);
    }
    const dc = dist2(B.x, B.z, A.x, A.z);
    if (dc > 22) { B.x = A.x + (B.x - A.x) / dc * 22; B.z = A.z + (B.z - A.z) / dc * 22; }
    B.cd -= dt;
    if (B.cd <= 0 && p.hp > 0) {
      const move = chooseMove();
      if (move) startMove(move); else B.cd = 0.4;
    }
  } else if (B.state === "windup") {
    B.t -= dt;
    const mv = C.moves[B.move];
    if (B.move === "slam") {
      if (B.t > 0.38) { B.target.x = p.pos.x; B.target.z = p.pos.z; }
      B.yaw = kernel.angLerp(B.yaw, Math.atan2(B.target.x - B.x, B.target.z - B.z), dt * 3.2);
      showDanger(B.target.x, B.target.z, mv.radius, t);
    } else if (B.move === "spray") {
      if (B.t > 0.3) B.target.yaw = toPlayer;
      B.yaw = kernel.angLerp(B.yaw, B.target.yaw, dt * 3);
      tele.fan.visible = true;
      tele.fan.position.set(B.x, A.y + 0.15, B.z);
      tele.fan.scale.set(mv.range, mv.range, 1);
      tele.fan.rotation.set(-Math.PI / 2, 0, B.target.yaw - Math.PI / 2);
      tele.fan.material.opacity = 0.22 + Math.sin(t * 14) * 0.08;
    } else if (B.move === "summon") {
      showDanger(B.x, B.z, 7.5, t);
    } else if (B.move === "moltenRain") {
      B.yaw = kernel.angLerp(B.yaw, toPlayer, dt * 2);
      kernel.bossPolish.rainPool.forEach(drop => {
        if (drop.active) kernel.bossPolish.rainMark(drop, t);
      });
      tele.safe.forEach((sf, i) => {
        sf.s.material.opacity = 0.3 + Math.sin(t * 10) * 0.14;
        anvils[i].gem.material.emissiveIntensity = 2.8 + Math.sin(t * 10) * 1.2;
      });
    }
    if (B.t <= 0) strikeMove();
  } else if (B.state === "recover") {
    B.t -= dt; B.animT += dt;
    if (B.t <= 0) {
      B.state = "chase";
      B.cd = C.atkCd[B.phase - 1] * (B.overheated ? C.heat.overheatCdMul : 1) * kernel.rr(0.85, 1.15);
    }
  } else if (B.state === "ventWarn") {
    B.t -= dt;
    tele.safe.forEach((s, i) => {
      const pulse = 0.26 + Math.sin(t * 10) * 0.12;
      s.s.material.opacity = pulse;
      anvils[i].gem.material.emissiveIntensity = 2.6 + Math.sin(t * 10) * 1.2;
    });
    if (B.t <= 0) {
      tele.safe.forEach(s => { s.s.visible = s.r.visible = false; });
      kernel.sfx("slam"); kernel.sfx("breath");
      kernel.shake = Math.max(kernel.shake, 0.85);
      spawnWave(B.x, B.z, A.radius, 0);
      kernel.burst(B.x, A.y + 4, B.z, 130, 0xff7a26, 11, 6);
      const safe = anvils.some(an => inCircle(p.pos.x, p.pos.z, an.x, an.z, C.moves.vent.safeR));
      if (!safe && p.hp > 0) hurtPlayerFromBoss(C.moves.vent.dmg, B.x, B.z, "熱浪排氣");
      else if (p.hp > 0) floatText(p.pos.x, p.pos.y + 2.4, p.pos.z, "安全圈！", "dodge");
      B.heat = 0; B.state = "exposed"; B.exposedT = C.heat.exposedTime;
      showSwitch("Switch！核心暴露——傷害加倍，全力輸出", 3.4);
      refreshBossBar();
    }
  } else if (B.state === "exposed") {
    B.exposedT -= dt;
    if (Math.random() < dt * 7)
      kernel.burst(B.x + Math.sin(B.yaw) * 1.8, A.y + 4.4, B.z + Math.cos(B.yaw) * 1.8,
        6, 0xd8e8f2, 2.4, 3.2);
    if (B.exposedT <= 0) {
      B.state = "chase"; B.cd = 1.4;
      kernel.toast("爐門關閉", "核心重新封裝——下一輪過熱循環開始。", 2.4);
      refreshBossBar();
    }
  } else if (B.state === "stagger") {
    B.t -= dt;
    if (B.t <= 0) { B.state = "chase"; B.cd = Math.max(B.cd, 0.9); }
  } else if (B.state === "dying") {
    B.t -= dt;
    if (Math.random() < dt * 22)
      kernel.burst(B.x + kernel.rr(-2, 2), A.y + kernel.rr(1, 6.5), B.z + kernel.rr(-2, 2),
        26, Math.random() < 0.5 ? 0xff8a30 : 0x9fd4f0, 7, 4);
    rig.g.rotation.x = kernel.lerp(rig.g.rotation.x, -0.5, dt * 1.6);
    rig.g.position.y = A.y - (2.4 - Math.max(0, B.t)) * 0.55;
    if (B.t <= 0) {
      B.state = "dead"; rig.g.visible = false;
      gateTarget = 1; /* 君主倒下才開放出口 */
      kernel.burst(B.x, A.y + 3.6, B.z, 220, 0xbfe6fa, 12, 7);
      kernel.sfx("shatter");
      ui.bar.style.display = "none";
    }
  }
  /* 本體碰撞：玩家不可穿模 */
  if (B.active && d < C.bodyRadius + 0.55 && p.pos.y < A.y + 3) {
    const push = (C.bodyRadius + 0.55 - d) || 0.1;
    const dx = (p.pos.x - B.x) / (d || 1), dz = (p.pos.z - B.z) / (d || 1);
    p.pos.x += dx * push; p.pos.z += dz * push;
  }
  rig.g.position.x = B.x; rig.g.position.z = B.z;
  if (B.state !== "dying" && B.state !== "dead") {
    rig.g.position.y = A.y; rig.g.rotation.y = B.yaw;
  }
}

/* ================= 程序化動畫姿態 ================= */
function poseBoss(t, dt) {
  if (!rig || B.state === "dead") return;
  const k = Math.min(1, dt * 7), ks = Math.min(1, dt * 3.2);
  const breathe = Math.sin(t * 1.6) * 0.03;
  B.phaseWalk += B.speedNow * dt * 1.55;
  const walk = kernel.clamp(B.speedNow / 2.6, 0, 1);
  let hipsY = 2.62 + Math.abs(Math.cos(B.phaseWalk)) * 0.09 * walk + breathe;
  let torsoX = 0.06 + walk * 0.1, headX = 0.12;
  let armRx = -0.3 + Math.sin(B.phaseWalk) * 0.34 * walk, armRz = -0.34;
  let armLx = -0.3 + Math.sin(B.phaseWalk + Math.PI) * 0.34 * walk, armLz = 0.34;
  let foreRx = -0.5, foreLx = -0.55;
  const st = B.state;
  if (st === "dormant" || st === "intro") {
    hipsY = 2.5; torsoX = 0.22; headX = 0.42;
    armRx = 0.25; armLx = 0.25; foreRx = -0.15; foreLx = -0.15;
    if (st === "intro" && introT > 0 && B.t < introT * 0.38) {
      torsoX = -0.12; headX = -0.3; armRx = -2.5; armLx = -2.5; armRz = -0.6; armLz = 0.6;
    }
  } else if (st === "windup") {
    const w = 1 - Math.max(0, B.t) / C.moves[B.move].windup;
    if (B.move === "slam") {
      armRx = kernel.lerp(-0.3, -2.85, kernel.smooth(w)); foreRx = kernel.lerp(-0.5, -0.9, w);
      armLx = -0.9; torsoX = kernel.lerp(0.06, -0.2, w); hipsY += w * 0.22;
    } else if (B.move === "spray") {
      armRx = armLx = kernel.lerp(-0.3, -1.85, kernel.smooth(w));
      armRz = -0.75; armLz = 0.75; torsoX = 0.3 * w; headX = -0.15;
    } else if (B.move === "summon" || B.move === "moltenRain") {
      armRx = armLx = kernel.lerp(-0.3, -2.6, kernel.smooth(w));
      armRz = -0.55; armLz = 0.55;
      torsoX = -0.16 * w; headX = -0.4 * w; hipsY += w * 0.18;
    }
  } else if (st === "recover") {
    const w = kernel.clamp(B.animT / 0.32, 0, 1);
    if (B.move === "slam") {
      armRx = kernel.lerp(-2.85, 0.75, w * w); foreRx = -0.25; torsoX = kernel.lerp(-0.2, 0.5, w);
      hipsY -= w * 0.3;
    } else if (B.move === "spray") { armRx = armLx = kernel.lerp(-1.85, -0.2, w); torsoX = 0.34; }
    else if (B.move === "summon" || B.move === "moltenRain") { armRx = armLx = kernel.lerp(-2.6, 0.5, w * w); torsoX = 0.42; }
  } else if (st === "ventWarn") {
    hipsY = 2.25; torsoX = 0.48; headX = 0.5; armRx = armLx = 0.55; foreRx = foreLx = -0.2;
  } else if (st === "exposed") {
    hipsY = 2.05; torsoX = 0.55; headX = 0.62; armRx = armLx = 0.72; foreRx = foreLx = -0.1;
  } else if (st === "stagger") {
    torsoX = -0.28 + Math.sin(t * 26) * 0.03; headX = -0.35; armRx = -1.7; armLx = -0.6;
  } else if (st === "dying") {
    armRx = -2.4; armLx = -1.2; torsoX = -0.3;
  }
  if (B.overheated && st === "chase") { torsoX += 0.14; hipsY += Math.sin(t * 9) * 0.03; }
  rig.hips.position.y = kernel.lerp(rig.hips.position.y, hipsY, k);
  rig.torso.rotation.x = kernel.lerp(rig.torso.rotation.x, torsoX, k);
  rig.head.rotation.x = kernel.lerp(rig.head.rotation.x, headX, k);
  rig.armR.sh.rotation.x = kernel.lerp(rig.armR.sh.rotation.x, armRx, k);
  rig.armR.sh.rotation.z = kernel.lerp(rig.armR.sh.rotation.z, armRz, k);
  rig.armL.sh.rotation.x = kernel.lerp(rig.armL.sh.rotation.x, armLx, k);
  rig.armL.sh.rotation.z = kernel.lerp(rig.armL.sh.rotation.z, armLz, k);
  rig.armR.fore.rotation.x = kernel.lerp(rig.armR.fore.rotation.x, foreRx, k);
  rig.armL.fore.rotation.x = kernel.lerp(rig.armL.fore.rotation.x, foreLx, k);
  rig.legL.hip.rotation.x = Math.sin(B.phaseWalk) * 0.5 * walk;
  rig.legR.hip.rotation.x = Math.sin(B.phaseWalk + Math.PI) * 0.5 * walk;
  rig.legL.shin.rotation.x = Math.max(0, -Math.cos(B.phaseWalk)) * 0.55 * walk;
  rig.legR.shin.rotation.x = Math.max(0, Math.cos(B.phaseWalk)) * 0.55 * walk;
  if (st === "exposed" || st === "ventWarn") {
    rig.legL.hip.rotation.x = -0.85; rig.legL.shin.rotation.x = 1.15;
    rig.legR.hip.rotation.x = 0.55; rig.legR.shin.rotation.x = 0.35;
  }
  /* 爐門與核心光：暴露全開、過熱半開變白 */
  const doorTarget = st === "exposed" ? 1 : B.overheated ? 0.55 : st === "ventWarn" ? 0.8 : 0.06;
  B.doorOpen = kernel.lerp(B.doorOpen, doorTarget, ks);
  rig.doorL.rotation.y = -B.doorOpen * 1.85;
  rig.doorR.rotation.y = B.doorOpen * 1.85;
  const heatK = B.overheated ? 1 : B.heat / C.heat.max;
  rig.coreMat.emissive.setHSL(0.07 - heatK * 0.045, 1, 0.5 + heatK * 0.34);
  rig.coreMat.emissiveIntensity = 2.1 + heatK * 2.2 + (st === "exposed" ? 1.6 : 0)
    + Math.sin(t * (B.overheated ? 11 : 5)) * 0.35;
  const cs = 1 + heatK * 0.16 + Math.sin(t * 6) * 0.03;
  rig.core.scale.set(cs, cs, 0.62 * cs);
  rig.coreLight.intensity = 46 + heatK * 85 + (st === "exposed" ? 60 : 0);
  rig.coreLight.color.setHSL(0.07 - heatK * 0.04, 1, 0.55 + heatK * 0.2);
  rig.glowMat.emissiveIntensity = 1.25 + heatK * 1.9;
  rig.eyeMat.emissiveIntensity = B.overheated ? 5 : 3.2;
  /* 煙囪煙與火花 */
  B.smokeT -= dt;
  if (B.smokeT <= 0 && (B.active || st === "intro")) {
    B.smokeT = B.overheated ? 0.16 : 0.42;
    rig.chimneys.forEach(c => {
      const v = new kernel.V3(); c.getWorldPosition(v);
      kernel.burst(v.x, v.y, v.z, B.overheated ? 5 : 3, B.overheated ? 0xffa63e : 0x8a949e, 1.1, 2.6);
    });
  }
}

/* ================= 召喚蠍 AI ================= */
function updateMinions(t, dt) {
  const p = kernel.player;
  for (const m of minions) {
    if (m.dead) continue;
    const dx = p.pos.x - m.x, dz = p.pos.z - m.z, d = Math.hypot(dx, dz);
    m.atkCd -= dt; m.stagger = Math.max(0, (m.stagger || 0) - dt * 2);
    let speed = 0;
    if (m.state === "rise") {
      m.t -= dt;
      m.rig.g.position.y = A.y - Math.max(0, m.t) * 1.5;
      if (m.t <= 0) m.state = "chase";
    } else if (m.state === "chase" && B.active && p.hp > 0) {
      m.yaw = kernel.angLerp(m.yaw, Math.atan2(dx, dz), dt * 4.5);
      if (d > C.minion.range * 0.82 && m.stagger <= 0.2) {
        m.x += Math.sin(m.yaw) * C.minion.speed * dt;
        m.z += Math.cos(m.yaw) * C.minion.speed * dt;
        speed = C.minion.speed;
      } else if (m.atkCd <= 0) {
        m.state = "windup"; m.t = C.minion.windup; kernel.sfx("sting");
      }
    } else if (m.state === "windup") {
      m.t -= dt;
      if (B.state !== "windup") showDanger(m.x + Math.sin(m.yaw) * 1.9, m.z + Math.cos(m.yaw) * 1.9, 2.1, t);
      if (m.t <= 0) {
        m.state = "chase"; m.atkCd = kernel.rr(1.5, 2.2); m.atkAnim = 1;
        if (B.state !== "windup") hideDanger();
        if (d < C.minion.range + 0.7 && Math.abs(kernel.angDiff(m.yaw, Math.atan2(dx, dz))) < 0.9)
          hurtPlayerFromBoss(C.minion.dmg * kernel.rr(0.85, 1.15), m.x, m.z, "鑄鐵蠍尾刺");
      }
    }
    const dc = dist2(m.x, m.z, A.x, A.z);
    if (dc > 23) { m.x = A.x + (m.x - A.x) / dc * 23; m.z = A.z + (m.z - A.z) / dc * 23; }
    if (d < 1.55 && p.pos.y < A.y + 2) {
      p.pos.x += dx / (d || 1) * (1.55 - d); p.pos.z += dz / (d || 1) * (1.55 - d);
    }
    m.phase = (m.phase || 0) + speed * dt * 2.6;
    const r = m.rig, walk = kernel.clamp(speed / 3.4, 0, 1);
    r.g.position.set(m.x, m.state === "rise" ? r.g.position.y : A.y, m.z);
    r.g.rotation.y = m.yaw;
    r.hips.position.y = 0.78 + Math.sin(m.phase * 2) * 0.035 * walk;
    r.legs.forEach((l, i) => { l.rotation.y = Math.sin(m.phase + (i % 4) * 1.57) * 0.32 * walk; });
    r.claws.forEach((c, i) => {
      c.rotation.x = -0.12 + Math.sin(t * 2.4 + i * 2.4 + m.x) * 0.13
        - (m.state === "windup" ? 0.55 : 0);
    });
    m.atkAnim = Math.max(0, (m.atkAnim || 0) - dt * 2.2);
    r.tail.rotation.x = (m.state === "windup" ? -0.75 : -0.2)
      + Math.sin(t * 2 + m.z) * 0.08 - m.atkAnim * 0.8;
    r.tail.rotation.y = Math.sin(t * 1.3 + m.x) * 0.15;
  }
}

/* ================= 機關 / 特效更新 ================= */
let valveAcc = 0, lavaAcc = 0;
function updateGadgets(t, dt) {
  const p = kernel.player;
  bellows.forEach(b => {
    b.cd = Math.max(0, b.cd - dt);
    kernel.bossPolish.setStatus(b.status, b.cd <= 0, t, 1 - b.cd / C.gadgets.bellows.cd);
    if (b.pumpT > 0) {
      b.pumpT -= dt;
      const s = 1 - Math.sin(Math.min(1, (1.3 - b.pumpT) / 1.3) * Math.PI) * 0.42;
      b.bag.scale.set(s, 1, s);
    } else b.bag.scale.set(1 + Math.sin(t * 1.4 + b.a) * 0.03, 1, 1);
  });
  loads.forEach((L, i) => {
    const mark = tele.loadMarks[i];
    if (L.state === "hung") {
      L.y = 11.5 + Math.sin(t * 0.9 + i * 2.4) * 0.16;
      mark.visible = inArena();
      mark.position.set(L.x, A.y + 0.15, L.z);
      mark.scale.set(C.gadgets.load.radius, C.gadgets.load.radius, 1);
      mark.material.opacity = B.active && dist2(L.x, L.z, B.x, B.z) < C.gadgets.load.radius
        ? 0.75 + Math.sin(t * 10) * 0.2 : 0.32;
      mark.material.color.set(B.active && dist2(L.x, L.z, B.x, B.z) < C.gadgets.load.radius
        ? 0xff5a2e : 0xffc46a);
      L.lockGlow.visible = true;
    } else if (L.state === "falling") {
      L.vy += 26 * dt; L.y -= L.vy * dt;
      mark.visible = true; mark.material.opacity = 0.9; mark.material.color.set(0xff3a1e);
      if (L.y <= 1.15) landLoad(L);
    } else if (L.state === "down") {
      mark.visible = false; L.lockGlow.visible = false;
      L.timer -= dt;
      if (L.timer <= 0) L.state = "hoist";
    } else if (L.state === "hoist") {
      L.y = Math.min(11.5, L.y + dt * 1.7);
      if (L.y >= 11.5) { L.state = "hung"; kernel.toast("吊鉤重物重新吊起", "絞盤鎖鏈已修復。", 2); }
    }
    kernel.bossPolish.setStatus(L.status, L.state === "hung", t,
      L.state === "down" ? 1 - L.timer / C.gadgets.load.rehoist : L.y / 11.5);
    L.load.position.y = L.y;
    L.load.rotation.z = L.state === "hung" ? Math.sin(t * 0.9 + i * 2.4) * 0.045 : 0;
    const topY = 18.6, botY = L.y + 2.5;
    L.chain.scale.y = Math.max(0.1, topY - botY);
    L.chain.position.y = (topY + botY) / 2;
  });
  valves.forEach(v => {
    v.cd = Math.max(0, v.cd - dt);
    kernel.bossPolish.setStatus(v.status, v.cd <= 0, t, 1 - v.cd / C.gadgets.valve.cd);
    if (v.onT > 0) {
      v.onT -= dt;
      v.jet.material.opacity = 0.26 + Math.sin(t * 31) * 0.1;
      v.jet.scale.set(1 + Math.sin(t * 23) * 0.08, 1, 1 + Math.sin(t * 27) * 0.08);
      kernel.burst(v.x + Math.sin(v.yaw) * kernel.rr(2, 11), A.y + 2.6,
        v.z + Math.cos(v.yaw) * kernel.rr(2, 11), 4, 0xff8a30, 2.6, 2.2);
      valveAcc += dt;
      if (valveAcc >= 0.5) {
        valveAcc = 0;
        if (B.active && inValveJet(B.x, B.z, v.x, v.z, v.yaw))
          hurtBoss(C.gadgets.valve.dps * 0.5, false, B.x, B.z, { noHitstop: true });
        if (inValveJet(p.pos.x, p.pos.z, v.x, v.z, v.yaw) && p.pos.y < A.y + 3.4)
          hurtPlayerFromBoss(C.gadgets.valve.playerDps * 0.5, v.x, v.z, "熔爐火柱");
      }
      if (v.onT <= 0) v.jet.visible = false;
    }
  });
  piles.forEach(pile => {
    if (!pile.alive) {
      pile.timer -= dt;
      if (pile.timer <= 0) {
        pile.alive = true; pile.g.visible = true; pile.col.off = false;
        kernel.burst(pile.x, A.y + 1, pile.z, 24, 0xd6e2ec, 3, 2.6);
      }
    }
  });
  /* 熔渣柱重生 / 增益點冷卻 */
  kernel.bossPolish.slag.forEach(slag => {
    if (slag.alive) return;
    slag.timer -= dt;
    if (slag.timer <= 0) {
      slag.alive = true; slag.g.visible = true; if (slag.col) slag.col.off = false;
      kernel.burst(slag.x, A.y + 1.4, slag.z, 26, 0xff8a30, 3.4, 3);
    }
  });
  if (kernel.bossPolish.buff) kernel.bossPolish.buff.cd =
    Math.max(0, kernel.bossPolish.buff.cd - dt);
  P.buffT = Math.max(0, P.buffT - dt);
  /* 全場熔雨落下（池化） */
  if (rainSafeT > 0) {
    rainSafeT -= dt;
    if (rainSafeT <= 0) tele.safe.forEach(sf => { sf.s.visible = sf.r.visible = false; });
  }
  kernel.bossPolish.rainPool.forEach(drop => {
    if (!drop.active || !drop.falling) return;
    drop.t += dt;
    const k = Math.min(1, drop.t / C.moves.moltenRain.fall);
    drop.m.position.set(drop.x, A.y + 24 - 23.6 * k * k, drop.z);
    drop.m.scale.set(1, 1 + k * 1.6, 1);
    kernel.bossPolish.rainMark(drop, t);
    if (Math.random() < dt * 18)
      kernel.burst(drop.x, drop.m.position.y + 0.6, drop.z, 2, 0xffa63e, 1.2, 1.5);
    if (k >= 1) {
      kernel.burst(drop.x, A.y + 0.6, drop.z, 34, 0xff7a26, 5.5, 4);
      spawnWave(drop.x, drop.z, C.moves.moltenRain.blobR + 0.8, 0);
      const safe = anvils.some(an => inCircle(p.pos.x, p.pos.z, an.x, an.z, C.moves.vent.safeR));
      if (!safe && inCircle(p.pos.x, p.pos.z, drop.x, drop.z, C.moves.moltenRain.blobR) &&
          p.pos.y < A.y + 1.6)
        hurtPlayerFromBoss(C.moves.moltenRain.dmg, B.x, B.z, "全場熔雨");
      kernel.bossPolish.rainHide(drop);
    }
  });
  /* 熔岩壕燙傷（橋面安全） */
  if (inArena() && p.hp > 0 && p.pos.y < A.y + 1.2) {
    const dc = dist2(p.pos.x, p.pos.z, A.x, A.z);
    if (dc > 21.2 && dc < 23.4) {
      const ang = Math.atan2(p.pos.x - A.x, p.pos.z - A.z);
      const onBridge = [0, 1, 2, 3].some(i =>
        Math.abs(kernel.angDiff(ang, i * Math.PI / 2 + Math.PI / 4)) < 0.1);
      if (!onBridge) {
        lavaAcc += dt;
        if (lavaAcc >= 0.6) {
          lavaAcc = 0;
          hurtPlayerFromBoss(300, A.x, A.z, "熔岩溝渠");
          kernel.burst(p.pos.x, A.y + 0.5, p.pos.z, 18, 0xff7a26, 3.4, 3);
        }
      }
    }
  }
  /* 投射物（熔鐵噴濺落點） */
  projectiles.forEach(pr => {
    if (!pr.active) return;
    pr.t += dt;
    const k = Math.min(1, pr.t / pr.dur);
    pr.m.position.set(
      pr.x0 + (pr.x1 - pr.x0) * k,
      pr.y0 + (A.y + 0.3 - pr.y0) * k + Math.sin(k * Math.PI) * 4.6,
      pr.z0 + (pr.z1 - pr.z0) * k);
    pr.mark.material.opacity = 0.45 + Math.sin(t * 16) * 0.3;
    if (k >= 1) {
      pr.active = false; pr.m.visible = false; pr.mark.visible = false;
      kernel.burst(pr.x1, A.y + 0.5, pr.z1, 30, 0xff7a26, 5, 3.6);
      kernel.sfx("slam");
      if (inCircle(p.pos.x, p.pos.z, pr.x1, pr.z1, C.moves.spray.blobR) && p.pos.y < A.y + 1.6)
        hurtPlayerFromBoss(C.moves.spray.dmg, B.x, B.z, "熔鐵噴濺");
    }
  });
  /* 衝擊波環（跳躍可躲） */
  waves.forEach(w => {
    if (!w.active) return;
    w.r += dt * 13.5;
    w.m.scale.set(w.r, w.r, 1);
    w.m.material.opacity = kernel.clamp(1 - w.r / w.maxR, 0, 1) * 0.85;
    const pd = dist2(p.pos.x, p.pos.z, w.x, w.z);
    if (w.dmg > 0 && !w.hitDone && Math.abs(pd - w.r) < 1.0 && p.pos.y < A.y + 1.15) {
      w.hitDone = true;
      hurtPlayerFromBoss(w.dmg, w.x, w.z, "衝擊波");
    }
    if (w.r >= w.maxR) { w.active = false; w.m.visible = false; }
  });
}

/* ================= 玩家防禦：閃避 / 格擋 ================= */
function tryDodge() {
  const p = kernel.player;
  if (!kernel.started || p.hp <= 0 || kernel.dlgNPC || kernel.panelOpen ||
      kernel.bossPolish.isCinematic()) return;
  if (P.dodgeCd > 0 || p.atkT > 0) return;
  if (p.stamina < C.player.dodgeStamina) { kernel.sfx("alert"); return; }
  p.stamina -= C.player.dodgeStamina;
  const sp = Math.hypot(p.vel.x, p.vel.z);
  if (sp > 1.2) { P.dirX = p.vel.x / sp; P.dirZ = p.vel.z / sp; }
  else { P.dirX = Math.sin(p.yaw); P.dirZ = Math.cos(p.yaw); }
  p.yaw = Math.atan2(P.dirX, P.dirZ);
  P.dodgeT = C.player.dodgeTime;
  P.iframeT = C.player.iframe;
  P.dodgeCd = C.player.dodgeCd;
  P.blocking = false;
  kernel.sfx("swing2");
  kernel.burst(p.pos.x, p.pos.y + 0.7, p.pos.z, 16, 0xffd9a0, 2.6, 1.2);
}
function setBlock(on) {
  const p = kernel.player;
  if (on && (!kernel.started || p.hp <= 0 || P.dodgeT > 0 ||
      kernel.bossPolish.isCinematic())) return;
  if (on && !P.blocking) { P.blocking = true; P.blockT = 0; }
  if (!on) P.blocking = false;
  P.blockHeld = on;
}

function updateDefense(dt) {
  const p = kernel.player;
  P.dodgeCd = Math.max(0, P.dodgeCd - dt);
  P.iframeT = Math.max(0, P.iframeT - dt);
  if (P.dodgeT > 0) {
    P.dodgeT -= dt;
    p.vel.x = P.dirX * C.player.dodgeSpeed;
    p.vel.z = P.dirZ * C.player.dodgeSpeed;
    const k = 1 - Math.max(0, P.dodgeT) / C.player.dodgeTime;
    kernel.pc.g.rotation.x = k * Math.PI * 2;
    if (P.dodgeT <= 0) kernel.pc.g.rotation.x = 0;
  }
  if (P.blocking) {
    P.blockT += dt;
    p.stamina = Math.max(0, p.stamina - dt * 7);
    if (p.stamina <= 0 || p.atkT > 0) P.blocking = false;
    else {
      /* 格擋姿態（animateChar 後覆寫手臂） */
      kernel.pc.armL.rotation.x = -1.05; kernel.pc.armL.rotation.z = 0.25;
      kernel.pc.armR.rotation.x = -0.55; kernel.pc.armR.rotation.z = -0.85;
      if (kernel.pc.foreL) kernel.pc.foreL.rotation.x = -0.7;
      if (kernel.pc.foreR) kernel.pc.foreR.rotation.x = -1.15;
      p.vel.x *= 0.94; p.vel.z *= 0.94;
    }
  }
}

/* ================= 主更新（loop 每幀呼叫） ================= */
const _fv = { x: 0, y: 0, z: 0 };
function updateBoss(t, dt) {
  if (!arenaGroup || !rig) return;
  const p = kernel.player;
  const nearArena = dist2(p.pos.x, p.pos.z, A.x, A.z) < 125;
  arenaGroup.visible = nearArena;
  if (rig) rig.g.visible = nearArena && B.state !== "dead";
  if (!nearArena) return;

  /* 封門動畫 */
  gateOpenAmt = kernel.lerp(gateOpenAmt, gateTarget, Math.min(1, dt * 1.5));
  if (Math.abs(gateOpenAmt - gateTarget) < 0.01) gateOpenAmt = gateTarget;
  gateBars.position.y = A.y + gateOpenAmt * 12.6;
  gateCol.off = gateOpenAmt > 0.55;

  /* 旗幟波動（統一風場感） */
  banners.forEach(b => {
    const pos = b.cloth.geometry.attributes.position, base = b.base;
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3], y = base[i * 3 + 1], k = (2.3 - y) / 4.6;
      pos.setZ(i, Math.sin(t * 3.2 + b.phase + x * 1.8 - y * 1.4) * 0.22 * k);
    }
    pos.needsUpdate = true;
  });

  /* 過熱場景變化：熔岩漲潮 + 全場紅光 */
  const heatK = B.overheated ? 1 : B.heat / C.heat.max;
  lavaMat.emissiveIntensity = 1.75 + heatK * 1.5 + Math.sin(t * 4.2) * 0.22;
  lavaRing.position.y = A.y + 0.07 + heatK * 0.34;
  centerLight.intensity = 520 + heatK * 620;
  centerLight.color.setHSL(0.075 - heatK * 0.05, 1, 0.58 - heatK * 0.1);
  ui.heatVig.style.opacity = B.overheated ? String(0.5 + Math.sin(t * 6) * 0.18) : "0";
  B.sparkT -= dt;
  if (B.sparkT <= 0 && inArena()) {
    B.sparkT = 0.24;
    const a = kernel.rr(0, Math.PI * 2);
    kernel.burst(A.x + Math.sin(a) * 22.6, A.y + kernel.rr(1, 5), A.z + Math.cos(a) * 22.6,
      5, 0xffb45e, 2.2, 3.2);
  }

  /* 玩家死亡：重置戰鬥（重生回城由既有系統處理） */
  if (p.hp <= 0 && inArena() && !deathHandled) {
    deathHandled = true;
    const wasActive = B.active || B.state === "intro";
    const barsRemaining = barsLeft(B.hp);
    resetBoss(); gateTarget = 1;
    if (wasActive) {
      kernel.bossPolish.showDeath(barsRemaining); // 死亡專屬結算畫面
      kernel.bossFightActive = true;              // BGM 延遲切走
      const token = ++bgmToken;
      setTimeout(() => { if (token === bgmToken && !B.active)
        kernel.bossFightActive = false; }, C.presentation.bgmDelayDeath * 1000);
      setTimeout(() => kernel.toast("出征登記未銷名",
        "妮雅把你的名字圈了起來——下次帶齊回復結晶再來。", 4), 3600);
    }
  }

  updateDefense(dt);
  updateBossAI(t, dt);
  poseBoss(t, dt);
  kernel.bossPolish.update(t, dt); // 運鏡/flinch/碎片/氣場（pose 後疊加）
  updateMinions(t, dt);
  updateGadgets(t, dt);
  if (B.active && (frameCount++ % 6 === 0)) refreshBossBar();

  /* 浮動字 */
  floats.forEach(f => {
    if (f.t <= 0) return;
    f.t -= dt; f.y += dt * 1.5;
    if (f.t <= 0) { f.el.style.display = "none"; return; }
    _fv.x = f.x; _fv.y = f.y; _fv.z = f.z;
    const v = new kernel.V3(_fv.x, _fv.y, _fv.z).project(kernel.camera);
    if (v.z > 1) { f.el.style.display = "none"; return; }
    f.el.style.display = "block";
    f.el.style.left = ((v.x * 0.5 + 0.5) * window.innerWidth) + "px";
    f.el.style.top = ((-v.y * 0.5 + 0.5) * window.innerHeight) + "px";
    f.el.style.opacity = String(kernel.clamp(f.t * 2.2, 0, 1));
  });
}
let frameCount = 0;

/* ================= 互動擴充 ================= */
function bossFindInteract(orig) {
  return function () {
    const p = kernel.player;
    if (inArena() && Math.abs(p.pos.y - A.y) < 1.8) { /* 互動點 |Δy|<1.8 */
      const gateX = A.x - A.wallR + 3.2;
      /* 出口互動只在君主倒下（dead）且演出結束後出現；未倒下不給撤退，
         避免鏡頭結束後按 E 誤觸撤退（leaveBoss 另有同條件守衛）。 */
      if (B.state === "dead" && !kernel.bossPolish.isCinematic() &&
          dist2(p.pos.x, p.pos.z, gateX, A.z) < 4.4)
        return { label: "回塔門向妮雅銷名",
          fn: () => leaveBoss("victory"), dist: 1 };
      for (const b of bellows)
        if (dist2(p.pos.x, p.pos.z, b.x, b.z) < 5.2)
          return { label: b.cd > 0 ? `巨型風箱（冷卻 ${Math.ceil(b.cd)}s）` : "拉動風箱 · 冷卻爐心",
            fn: () => useBellows(b), dist: 1 };
      for (const v of valves)
        if (dist2(p.pos.x, p.pos.z, v.x, v.z) < 4.6)
          return { label: v.cd > 0 ? `熔爐閥門（冷卻 ${Math.ceil(v.cd)}s）` : "開啟熔爐閥門 · 噴火柱",
            fn: () => useValve(v), dist: 1 };
      const buff = kernel.bossPolish.buff;
      if (buff && dist2(p.pos.x, p.pos.z, buff.x, buff.z) < 4.2)
        return { label: buff.cd > 0 ? `鍛爐餘燼（回燃 ${Math.ceil(buff.cd)}s）`
            : "汲取鍛爐餘燼 · 劍技傷害 +25%",
          fn: useBuff, dist: 1 };
      return orig();
    }
    if (dist2(p.pos.x, p.pos.z, C.entrance.x, C.entrance.z) < 4.6 && Math.abs(p.pos.y) < 1.8) {
      if (!B.registered)
        return { label: "迷宮塔門 · 向東門守衛出征登記", fn: registrationDialogue, dist: 1 };
      return { label: "進入熔爐競技場 · 挑戰裂谷鑄鐵君主（原創 Boss）",
        fn: enterBoss, dist: 1 };
    }
    return orig();
  };
}

/* ================= 註冊 / 初始化 ================= */
export function register(context) {
  kernel = context;
  kernel.updateBoss = updateBoss;
  kernel.bossState = B;
  kernel.bossFightActive = false;
  kernel.hitstopT = 0;
}

export async function init(context) {
  kernel = context;
  buildUI();
  buildArena();
  makeTele();
  rig = kernel.makeIronLord();
  kernel.bossPolish.attachRig(rig);
  rig.g.position.set(B.x, A.y, B.z);
  rig.g.rotation.y = B.yaw;
  kernel.scene.add(rig.g);
  for (let i = 0; i < C.moves.summon.cap; i++) {
    const mrig = kernel.makeIronScorpion();
    mrig.g.visible = false;
    kernel.scene.add(mrig.g);
    minions.push({ rig: mrig, x: A.x, z: A.z, yaw: 0, hp: C.minion.hp,
      dead: true, state: "chase", t: 0, atkCd: 1, stagger: 0, atkAnim: 0, phase: i * 2 });
  }
  /* 包裝既有系統（不改其檔案行為，只擴充） */
  kernel.applyHit = bossApplyHit(kernel.applyHit);
  kernel.damagePlayer = bossDamagePlayer(kernel.damagePlayer);
  kernel.findInteract = bossFindInteract(kernel.findInteract);
  kernel.bossEnter = enterBoss;
  kernel.bossLeave = leaveBoss;
  resetBoss();

  /* 輸入：C / Alt 閃避、V / G 格擋（按住） */
  window.addEventListener("keydown", e => {
    const tg = e.target;
    if (tg && (tg.tagName === "INPUT" || tg.tagName === "TEXTAREA" || tg.isContentEditable)) return;
    if (e.repeat) return;
    if (kernel.bossPolish.isCinematic() &&
        ["Space", "Enter", "KeyE", "Escape"].includes(e.code)) {
      e.preventDefault();
      if (B.state === "intro") B.t = Math.min(B.t, 0.3);
      kernel.bossPolish.skipCinematic();
      return;
    }
    if (e.code === "KeyC" || e.code === "AltLeft" || e.code === "AltRight") {
      e.preventDefault(); kernel.initAudio(); if (!kernel.started) kernel.startGame();
      tryDodge();
    }
    if (e.code === "KeyV" || e.code === "KeyG") setBlock(true);
  });
  window.addEventListener("keyup", e => {
    if (e.code === "KeyV" || e.code === "KeyG") setBlock(false);
  });
  const bindHold = (id, down, up) => {
    const el = document.getElementById(id);
    if (!el) return;
    let activeId = null;
    el.addEventListener("pointerdown", e => {
      if (activeId !== null) return;
      activeId = e.pointerId; e.preventDefault();
      kernel.initAudio(); if (!kernel.started) kernel.startGame();
      el.classList.add("held"); down();
    });
    ["pointerup", "pointerleave", "pointercancel"].forEach(ev =>
      el.addEventListener(ev, e => {
        if (e.pointerId !== activeId) return;
        activeId = null; el.classList.remove("held"); if (up) up();
      }));
  };
  window.addEventListener("pointerdown", () => {
    if (!kernel.bossPolish.isCinematic()) return;
    if (B.state === "intro") B.t = Math.min(B.t, 0.3);
    kernel.bossPolish.skipCinematic();
  });
  /* 驗收掛鉤（截圖/測試） */
  kernel.bossPolish.forceMoltenRain = () => {
    if (B.active && B.state === "chase") { B.phase = 3; startMove("moltenRain"); }
  };
  kernel.bossPolish.debugKill = () => { if (B.active) hurtBoss(B.hp + 1, true, B.x, B.z); };
  bindHold("btnDodge", tryDodge);
  bindHold("btnBlock", () => setBlock(true), () => setBlock(false));

  /* 驗收掛鉤：?boss=enter|closeup|vent|overheat|arena 直接進場截圖 */
  const mode = new URLSearchParams(location.search).get("boss");
  if (mode) {
    setTimeout(() => {
      kernel.startGame();
      B.registered = true;
      enterBoss();
      if (mode !== "enter") setTimeout(() => {
        if (B.state === "intro") { B.t = Math.min(B.t, 0.05); kernel.bossPolish.skipCinematic(); }
      }, 1800);
      setTimeout(() => {
        const p = kernel.player;
        if (mode === "closeup") {
          p.pos.set(B.x - 8.5, A.y, B.z + 3.5); p.yaw = Math.PI / 2 - 0.35;
          kernel.camYaw = p.yaw; kernel.camPitch = 0.22; kernel.camDist = 9;
        } else if (mode === "arena") {
          p.pos.set(A.x - 17, A.y, A.z + 9); p.yaw = Math.PI / 2 - 0.5;
          kernel.camYaw = p.yaw; kernel.camPitch = 0.42; kernel.camDist = 14;
        } else if (mode === "vent" || mode === "overheat") {
          p.pos.set(B.x - 13, A.y, B.z + 6); p.yaw = Math.PI / 2 - 0.4;
          kernel.camYaw = p.yaw; kernel.camPitch = 0.3; kernel.camDist = 12;
          B.heat = C.heat.max;
          if (mode === "vent") setTimeout(() => { B.overheated = false; startVent(); }, 900);
        }
      }, 1400);
    }, 600);
  }
}
