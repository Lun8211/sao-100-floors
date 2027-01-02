/**
 * 第 56 層 帕尼村與巨樹古道 — 守門巨像 Boss 戰（Demo 原創，非原作 Boss）
 * 職責：封印門解封進入競技場、多階段狀態機、招式前搖與地面預警、
 *       i-frame 閃避／格擋彈反／hitstop／Switch 提示、可控機關
 *       （推倒石柱、點燃火盆、斬落吊燈、補給箱）、勝利碎裂＋LA 結算、
 *       死亡重生回村、樓層誌紀錄（localStorage）、適應式 BGM 連動。
 * 劇情：帕尼村木門、守門人、露露搖籃曲、聖龍聯合旗幟等原作元素融入
 *       進場/弱點窗口/勝利後反應；守門巨像本身為原創設計（見 boss.md）。
 * 建模在 js/characters/boss-colossus.js；數值集中在 config.js BOSS56。
 * 依賴（kernel 共享）：THREE, BOSS56, P, SFX, V3, angleDiff, burst, clamp,
 *   damageNum, damagePlayer, damp, groundH, hitstop, lerp, perfTime, rng, rr,
 *   scene, spawnShards, subtitle, supportCircle, toast, buildColossus,
 *   buildMinion, buildBossArena, AudioSys(可選)
 * 匯出（kernel 共享）：enterBossArena, exitBossArena, updateBoss,
 *   bossTryPlayerHit, bossGuard, bossDodge, bossCombat, bossInArena, bossState
 */

let kernel;

/* ══════════ 純邏輯（tests-boss-056.mjs 直接 import 驗證）══════════ */

/** 剩餘血量比例 → 階段 1/2/3 */
export function phaseForHp(frac, cfg) {
  if (frac > cfg.phase2At) return 1;
  if (frac > cfg.phase3At) return 2;
  return 3;
}
/** 7 血條分段填充比例（由最後一條往前扣） */
export function segmentFills(hp, maxHp, bars) {
  const per = maxHp / bars, out = [];
  for (let i = 0; i < bars; i++) out.push(Math.max(0, Math.min(1, (hp - per * i) / per)));
  return out;
}
/** 玩家劍技對 Boss 傷害：弱點/反擊/火盆加成疊乘 */
export function playerDamage(heavy, opts, cfg) {
  let d = heavy ? cfg.playerHit.heavy : cfg.playerHit.light;
  if (opts.weak) d *= cfg.weakMul;
  if (opts.counter) d *= cfg.counterMul;
  d *= 1 + (opts.braziersLit || 0) * cfg.props.brazierDmgBonus;
  return d;
}
/** 受擊判定：i-frame > 彈反窗口 > 格擋減傷 > 直接命中 */
export function guardResolve(amount, st, cfg) {
  if (st.iframes) return { kind: "iframe", dmg: 0 };
  if (st.guarding && st.guardAge <= cfg.guard.parryWindow) return { kind: "parry", dmg: 0 };
  if (st.guarding) return { kind: "guard", dmg: amount * cfg.guard.guardMul };
  return { kind: "hit", dmg: amount };
}
/** 招式選擇（距離/階段/冷卻/小怪數）；rand 為 0–1 注入值方便測試 */
export function chooseMove(st, cfg) {
  const cd = st.cds;
  if (st.phase >= 3 && cd.combo <= 0 && st.dist < 17 && st.rand < .55) return "combo";
  if (st.phase >= 2 && cd.summon <= 0 && st.minions < cfg.moves.summon.maxMinions && st.dist > 7) return "summon";
  /* P2 門閂投擲：兌現台詞「門閂本身就是武器」，中遠距解鎖 */
  if (st.phase >= 2 && cfg.moves.throw && cd.throw <= 0 &&
      st.dist >= cfg.moves.throw.minRange && st.dist < cfg.moves.throw.range) return "throw";
  if (cd.sweep <= 0 && st.dist < cfg.moves.sweep.range) return "sweep";
  if (cd.slam <= 0 && st.dist >= 4.5 && st.dist < 18) return "slam";
  if (cd.sweep <= 0 && st.dist < 11) return "sweep";
  return "chase";
}
/** 全部招式前搖是否 ≥0.7s（鐵律 6） */
export function telegraphsOk(cfg) {
  return Object.values(cfg.moves).every(m => m.telegraph >= .7);
}
/** 石柱倒下是否砸中 Boss（落點帶狀判定；fallAngle 省略=倒向場心，
    給定時依玩家站位推倒方向判定，角度為 atan2(dz,dx) 慣例） */
export function pillarHitsBoss(boss, pillar, fallAngle) {
  const dx = boss.x - pillar.x, dz = boss.z - pillar.z;
  const d = Math.hypot(dx, dz);
  if (d > 9.5 || d < 1.2) return false;
  const fallA = fallAngle != null ? fallAngle : Math.atan2(-pillar.z, -pillar.x);
  let diff = Math.abs(Math.atan2(dz, dx) - fallA) % (Math.PI * 2);
  if (diff > Math.PI) diff = Math.PI * 2 - diff;
  return diff < .42;
}
/** 吊燈落點是否砸中 Boss */
export function chandelierHitsBoss(boss, lamp) {
  return Math.hypot(boss.x - lamp.x, boss.z - lamp.z) < 4.6;
}
/** 樓層誌紀錄更新（勝利/死亡） */
export function recordUpdate(prev, result) {
  const r = Object.assign({ clears: 0, deaths: 0, bestTime: null, la: false, lastClear: null }, prev || {});
  if (result.win) {
    r.clears++; r.la = true; r.lastClear = result.at || null;
    if (result.time != null && (r.bestTime == null || result.time < r.bestTime)) r.bestTime = result.time;
  } else r.deaths++;
  return r;
}

/* ══════════ 狀態 ══════════ */
const S = {
  active: false,        // 玩家在競技場內
  fighting: false,      // Boss 已甦醒交戰中
  state: "dormant", stateT: 0, move: null, comboLeft: 0,
  hp: 0, phase: 1, weakT: 0, staggerMeter: 0,
  pos: null, yaw: Math.PI, walkPhase: 0, moving: 0,
  cds: { sweep: 0, slam: 0, summon: 0, combo: 0, throw: 0 },
  introSeen: 0, throwProj: null, throwAim: null,
  impact: null, struck: false,
  guardHeld: false, guardAt: -9, counterT: 0,
  dodgeT: 0, dodgeCd: 0, dodgeDir: { x: 0, z: 1 },
  minions: [], waves: [],
  fightT: 0, hitsTaken: 0, parries: 0, deaths: 0,
  gateT: 1, titleT: 0, resultShown: false, dyingT: 0, rockT: 0,
  pose: {}, poseT: {},
};
let B = null;           // 巨像建模 refs
let A = null;           // 競技場 refs
let el = {};            // DOM
let sectorDecal, circleDecal, bossCollider, throwLine, throwBolt;
const POSE_KEYS = ["shRx","shRz","elRx","shLx","shLz","elLx","chestRx","chestRy","hipsY","headRx","door"];
POSE_KEYS.forEach(k => { S.pose[k] = 0; S.poseT[k] = 0; });
S.pose.hipsY = S.poseT.hipsY = 3.1;

const C = () => kernel.BOSS56;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist2D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function arenaPos(x, y, z) { const a = C().arena; return new kernel.V3(a.x + x, a.floorY + y, a.z + z); }
function toLocal(p) { const a = C().arena; return { x: p.x - a.x, z: p.z - a.z }; }

/* ══════════ UI ══════════ */
function buildUI() {
  const d = document.createElement("div");
  d.innerHTML =
    '<div id="bossFade"></div>' +
    '<div id="bossBar"><div class="bname"></div><div class="bsub"></div>' +
    '<div id="bossSegs">' + "<i><b></b></i>".repeat(C().bars) + '</div>' +
    '<div class="bphase"></div></div>' +
    '<div id="bossHint"></div>' +
    '<div id="bossTitle"><div class="t1"></div><div class="t2"></div><div class="t3"></div><div class="rule"></div></div>' +
    '<div id="bossResult"></div>';
  document.body.appendChild(d);
  el = { fade: d.querySelector("#bossFade"), bar: d.querySelector("#bossBar"),
         name: d.querySelector(".bname"), sub: d.querySelector(".bsub"),
         segs: [...d.querySelectorAll("#bossSegs i b")], phase: d.querySelector(".bphase"),
         hint: d.querySelector("#bossHint"), title: d.querySelector("#bossTitle"),
         t1: d.querySelector(".t1"), t2: d.querySelector(".t2"), t3: d.querySelector(".t3"),
         result: d.querySelector("#bossResult") };
  el.name.textContent = C().bossName;
  el.sub.textContent = C().bossNameEn + " · DEMO 原創 · HP " + C().maxHp +
    "（原 " + C().hpBase + " × " + C().hpMul + " 加強）";
  const tbtns = document.getElementById("tbtns");
  if (tbtns) {
    const mk = (id, label) => { const b = document.createElement("button");
      b.className = "ab"; b.id = id; b.textContent = label; tbtns.appendChild(b); return b; };
    const g = mk("bGuard", "格擋"), dg = mk("bDodge", "閃避");
    g.addEventListener("pointerdown", e => { e.preventDefault(); bossGuard(true); });
    ["pointerup", "pointercancel", "pointerleave"].forEach(ev =>
      g.addEventListener(ev, () => bossGuard(false)));
    dg.addEventListener("pointerdown", e => { e.preventDefault(); bossDodge(); });
  }
}
function updateBar() {
  const fills = segmentFills(S.hp, C().maxHp, C().bars);
  el.segs.forEach((b, i) => b.style.transform = "scaleX(" + fills[i] + ")");
  el.bar.className = "on" + (S.phase > 1 ? " phase" + S.phase : "");
  el.phase.textContent = ["", "第一階段 · 守門", "第二階段 · 拔閂", "第三階段 · 開門狂暴"][S.phase] +
    "　HP " + Math.max(0, Math.ceil(S.hp)) + " / " + C().maxHp +
    "（×" + C().hpMul + "）" + (S.weakT > 0 ? "　—　核心暴露！" : "");
}
let hintTimer = 0;
function hint(text, cls, dur) {
  el.hint.textContent = text;
  el.hint.className = "on " + (cls || "");
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => el.hint.className = "", (dur || 2.6) * 1000);
}
function showTitle(t1, t2, t3, cls, dur) {
  el.t1.textContent = t1; el.t2.textContent = t2; el.t3.textContent = t3;
  el.title.className = "on " + (cls || "");
  clearTimeout(S.titleT);
  S.titleT = setTimeout(() => el.title.className = "", (dur || 2.8) * 1000);
}
function fade(on, cb) {
  el.fade.className = on ? "on" : "";
  if (cb) setTimeout(cb, 580);
}

/* ══════════ 紀錄（樓層誌）══════════ */
const REC_KEY = "sao56-boss-record";
function loadRecord() { try { return JSON.parse(localStorage.getItem(REC_KEY) || "null"); } catch (e) { return null; } }
function saveRecord(result) {
  const r = recordUpdate(loadRecord(), result);
  try { localStorage.setItem(REC_KEY, JSON.stringify(r)); } catch (e) {}
  return r;
}
function loreRecordLine() {
  const r = loadRecord(); if (!r || !r.clears) return;
  const lore = document.getElementById("lore");
  if (lore && !document.getElementById("bossLoreRec")) {
    const p = document.createElement("p"); p.id = "bossLoreRec";
    p.textContent = "守門巨像討伐紀錄：通關 " + r.clears + " 次" +
      (r.bestTime ? "，最佳 " + Math.floor(r.bestTime / 60) + ":" + String(Math.floor(r.bestTime % 60)).padStart(2, "0") : "") +
      "，LA「" + C().laName + "」已入手。（守門巨像為 Demo 原創，非原作 Boss）";
    lore.appendChild(p);
  }
}

/* ══════════ 進出競技場 ══════════ */
function resetFight() {
  const cfg = C();
  S.hp = cfg.maxHp; S.phase = 1; S.state = "dormant"; S.stateT = 0; S.move = null;
  S.weakT = 0; S.staggerMeter = 0; S.fighting = false; S.resultShown = false;
  S.cds = { sweep: 1.2, slam: 2.5, summon: 6, combo: 5, throw: 4 };
  S.throwProj = null; S.throwAim = null;
  if (throwBolt) throwBolt.visible = false;
  if (throwLine) throwLine.visible = false;
  if (B.armR && B.armR.sword) B.armR.sword.visible = true;
  S.fightT = 0; S.hitsTaken = 0; S.parries = 0; S.counterT = 0;
  S.pos = arenaPos(0, 0, -16); S.yaw = 0;                    // 北側面南（面向入口）
  B.root.visible = true; B.root.rotation.set(0, 0, 0);
  B.root.position.copy(S.pos);
  B.core.material.emissive.setHex(0xffa63e);
  B.eyes.forEach(e => e.material.color.setHex(0xffc46b));
  B.coreLight.intensity = 0;
  A.crackMat.opacity = 0;
  if (B.crackMat) B.crackMat.opacity = 0;
  if (B.auraMat) { B.auraMat.opacity = 0; }
  if (B.auraRingMat) B.auraRingMat.opacity = 0;
  A.flames.forEach(f => f.material.color.setHex(0xffa63e));
  A.braziers.forEach(b => { b.lit = false; b.timer = 0; b.flame.visible = false; b.light.intensity = 0;
    b.flame.material.color.setHex(0xffa63e); });
  A.pillars.forEach(p => { p.state = "standing"; p.t = 0; p.pivot.rotation.x = 0;
    p.base.rotation.y = -p.angle - Math.PI / 2; p.fallAngle = null; });
  A.chandeliers.forEach(c => { c.state = "hanging"; c.t = 0; c.cd = 0; c.hang.position.y = 19.5; });
  A.crates.forEach(c => { c.used = false; c.lid.rotation.x = 0; c.potion.visible = false; });
  S.minions.forEach(mn => { kernel.scene.remove(mn.build.root); mn.collider.enabled = false; });
  S.minions = [];
  S.waves.forEach(w => { w.active = false; w.mesh.visible = false; });
  sectorDecal.visible = circleDecal.visible = false;
  el.result.className = ""; el.bar.className = "";
  updateBar(); el.bar.className = "";
}
function enterBossArena() {
  if (S.active) return;
  kernel.SFX.creak();
  kernel.subtitle("守門人", "迷宮塔的門……攻略組等這一刻很久了。活著回來，村裡的門還為你留著。", 4.2);
  fade(true, () => {
    resetFight();
    S.active = true; kernel.bossInArena = true;
    A.group.visible = true;
    document.body.classList.add("bossfight");
    const P = kernel.P;
    P.pos.copy(arenaPos(0, 0, C().arena.radius - 4.5));
    P.vel.set(0, 0, 0); P.vy = 0; P.grounded = true; P.yaw = Math.PI; P.camTheta = 0;
    P.invuln = Math.max(P.invuln, 1.2); P.atk = -1;
    S.gateT = 0;                                             // 封門演出
    fade(false);
    startIntro();
  });
}
/** 進場演出：運鏡由遠推近＋介紹視窗；演出中 Boss 不攻擊、玩家不受傷。
    首打完整版約 5.2s，重打（曾看過/有紀錄）縮短版約 2.4s，可跳過。 */
function startIntro() {
  const rec = loadRecord();
  const short = S.introSeen > 0 || !!(rec && (rec.clears > 0 || rec.deaths > 0));
  S.introSeen++;
  S.state = "intro"; S.stateT = 0; S.fighting = false;
  kernel.P.invuln = Math.max(kernel.P.invuln, 8);
  if (kernel.bossCineIntro) {
    kernel.bossCineIntro({
      short, bossLocal: { x: 0, z: -16 },
      onEvent: name => {
        if (name === "roar") {
          kernel.SFX.roar(); kernel.P.shake = Math.max(kernel.P.shake, .45);
          B.coreLight.intensity = 55;
          kernel.burst(S.pos.clone().add(new kernel.V3(0, 6.4, 1.2)), 36,
            { cols: [0xffa63e, 0xffd98a, 0xffffff], s0: 2, s1: 8, g: -1, life: .9 });
        }
      },
      onDone: () => { if (S.active) startFight(); },
    });
  } else startFight();                                        // 演出模組缺席時直接開戰（保底）
}
function startFight() {
  S.fighting = true; S.state = "chase"; S.stateT = 0;
  kernel.bossCombat = true;                                  // 適應式 BGM 戰鬥層
  B.coreLight.intensity = 55;
  kernel.P.invuln = .8; // 跳過演出清剩餘無敵（進場給的8s），只留開戰緩衝
  hint("守門巨像 HP " + C().maxHp + "（原 " + C().hpBase + " × " + C().hpMul +
    " 加強）· SWITCH！核心暴露時集火 — Q 格擋彈反 · C 閃避", "switch", 4.6);
  kernel.subtitle("", "門縫裡透出暖黃光，像帕尼村的夜燈。牠把門閂橫在身前——此路不通。", 4.4);
  updateBar();
}
function exitBossArena(toVillage, story) {
  if (kernel.bossCinematicActive && kernel.bossCineSkip) kernel.bossCineSkip();
  fade(true, () => {
    S.active = false; S.fighting = false;
    kernel.bossInArena = false; kernel.bossCombat = false;
    A.group.visible = false; B.root.visible = false;
    document.body.classList.remove("bossfight");
    el.bar.className = ""; el.result.className = ""; el.title.className = "";
    const P = kernel.P, cfg = C();
    const dest = toVillage ? cfg.village : { x: cfg.gate.x, z: cfg.gate.z + 5 };
    P.pos.set(dest.x, kernel.groundH(dest.x, dest.z), dest.z);
    P.vel.set(0, 0, 0); P.vy = 0; P.grounded = true; P.atk = -1;
    P.hp = P.maxHp; P.invuln = 2;
    S.minions.forEach(mn => { kernel.scene.remove(mn.build.root); mn.collider.enabled = false; });
    S.minions = [];
    fade(false);
    if (story) story();
  });
}

/* ══════════ 玩家動作：格擋/彈反/閃避 ══════════ */
function bossGuard(down) {
  if (down && !S.guardHeld) S.guardAt = kernel.perfTime;
  S.guardHeld = !!down;
}
function bossDodge() {
  const P = kernel.P, cfg = C();
  if (!S.active || !P.started || S.dodgeCd > 0 || P.atk >= 0) return false;
  if (P.stamina < cfg.dodge.staminaCost) { kernel.toast("耐力不足", 1.2); return false; }
  P.stamina -= cfg.dodge.staminaCost; P.stamDelay = .5;
  const inp = kernel.moveInput ? kernel.moveInput() : null;
  if (inp && inp.mag > .05) { S.dodgeDir.x = inp.wish.x; S.dodgeDir.z = inp.wish.z; }
  else { S.dodgeDir.x = Math.sin(P.yaw); S.dodgeDir.z = Math.cos(P.yaw); }
  P.yaw = Math.atan2(S.dodgeDir.x, S.dodgeDir.z);
  S.dodgeT = cfg.dodge.time; S.dodgeCd = cfg.dodge.cd;
  kernel.SFX.airdash();
  kernel.burst(P.pos.clone().add(new kernel.V3(0, .7, 0)), 18,
    { cols: [0xbdf0fa, 0x6fcbe8, 0xeaffff], s0: 1, s1: 4, g: -1, life: .5 });
  return true;
}
/** Boss 招式打到玩家：i-frame/彈反/格擋/死亡結算都在這裡 */
function bossHitPlayer(amount, fromPos, knock) {
  const P = kernel.P, cfg = C();
  if (!S.fighting || P.hp <= 0) return;
  const res = guardResolve(amount, {
    iframes: S.dodgeT > cfg.dodge.time - cfg.dodge.iframe || P.dashT > 0,
    guarding: S.guardHeld, guardAge: kernel.perfTime - S.guardAt,
  }, cfg);
  if (res.kind === "iframe") { hint("閃避！", "", 1); return; }
  if (res.kind === "parry") {
    S.parries++; S.counterT = 3; S.staggerMeter++;
    kernel.hitstop = Math.max(kernel.hitstop, cfg.hitstop.parry);
    kernel.SFX.clang(true); P.shake = Math.max(P.shake, .3);
    kernel.burst(P.pos.clone().add(new kernel.V3(0, 1.3, 0)), 42,
      { cols: [0xffe9a0, 0xffffff, 0x9feaff], s0: 3, s1: 11, g: 6, life: .7 });
    hint("彈反成功！Switch — 反擊窗口", "switch", 2.2);
    if (S.staggerMeter >= 2 && S.state !== "dying") staggerBoss(2.6, "彈反震退了巨像！");
    return;
  }
  if (P.invuln > 0) return;
  const dmg = res.dmg;
  if (res.kind === "guard") {
    P.stamina = Math.max(0, P.stamina - cfg.guard.staminaCost);
    kernel.SFX.clang(false); kernel.hitstop = Math.max(kernel.hitstop, .045);
    hint("格擋", "", .9);
  }
  S.hitsTaken++;
  if (P.hp - dmg <= 0) { playerDeath(); return; }
  kernel.damagePlayer(dmg, fromPos, knock || 6);
}
function playerDeath() {
  const P = kernel.P;
  P.hp = 0; S.fighting = false; kernel.bossCombat = false; S.deaths++;
  saveRecord({ win: false });
  showTitle("AINCRAD · FLOOR 56", "YOU DIED", "守門巨像仍守著通往 57 層的路", "dead", 3.2);
  kernel.SFX.shatter(); P.shake = .8;
  kernel.spawnShards(P.pos.clone().add(new kernel.V3(0, 1.2, 0)), 60,
    [0x7df2ff, 0xbdf4ff, 0xffffff], 1.2);
  setTimeout(() => exitBossArena(true, () => {
    kernel.toast("你在帕尼村廣場醒來", 4);
    kernel.subtitle("守門人", "門還站著，你也還站著。先聽露露唱完搖籃曲，再去挑戰也不遲。", 4.6);
  }), 3000);
}

/* ══════════ Boss 受傷/硬直/階段/勝利 ══════════ */
function staggerBoss(dur, why) {
  if (S.state === "dying" || S.state === "dead") return;
  if (throwLine) throwLine.visible = false;
  S.state = "stagger"; S.stateT = 0; S.staggerDur = dur;
  S.weakT = Math.max(S.weakT, dur);
  S.staggerMeter = 0;
  sectorDecal.visible = circleDecal.visible = false;
  hint("核心暴露 — Switch 集火！", "switch", 2.6);
  if (why) kernel.subtitle("", why, 3);
  playLullabyMotif();
}
function playLullabyMotif() {           // 露露搖籃曲動機（原創五聲音階，弱點窗口提示音）
  const au = kernel.AudioSys;
  if (!au || !au.ctx) return;
  [74, 71, 69, 71].forEach((m, i) =>
    setTimeout(() => au.note && au.note(m, au.ctx.currentTime, .9, .06, "sine", "music", .7), i * 210));
}
function damageBoss(amount, hitPos, opts) {
  opts = opts || {};
  if (!S.fighting || S.state === "dying" || S.state === "dead") return;
  S.hp = Math.max(0, S.hp - amount);
  updateBar();
  const crit = !!opts.weak || !!opts.counter;
  kernel.damageNum((hitPos || S.pos.clone().add(new kernel.V3(0, 4.6, 0))),
    String(Math.round(amount)), crit);                       // 傷害數字=實際扣血
  kernel.burst(hitPos || S.pos.clone().add(new kernel.V3(0, 4.6, .8)), crit ? 46 : 24,
    { cols: crit ? [0xffd75e, 0xffffff, 0xffa63e] : [0xffd9a0, 0x9fb4c4, 0xfff3d8],
      s0: 2.5, s1: crit ? 10 : 7, g: 8, life: .8 });
  const frac = S.hp / C().maxHp, np = phaseForHp(frac, C());
  if (S.hp <= 0) { bossDying(); return; }
  if (np > S.phase) phaseChange(np);
}
function phaseChange(np) {
  S.phase = np; S.state = "phasechange"; S.stateT = 0;
  sectorDecal.visible = circleDecal.visible = false;
  kernel.SFX.roar(); kernel.P.shake = Math.max(kernel.P.shake, .55);
  kernel.hitstop = Math.max(kernel.hitstop, .06);
  kernel.spawnShards(S.pos.clone().add(new kernel.V3(0, 4.5, 0)), 44,
    [0xffa63e, 0xd8c9a8, 0x8d867c], 1.1);
  if (np === 2) {
    B.core.material.emissive.setHex(0xff6a2e);
    A.crackMat.opacity = .45;
    if (B.crackMat) B.crackMat.opacity = .55;                // 軀體裂紋熔光（分段亮起）
    if (B.auraMat) B.auraMat.color.setHex(0xff7a34);
    if (B.auraRingMat) B.auraRingMat.color.setHex(0xff7a34);
    hint("第二階段 · 拔閂 — 小心門閂投擲！", "", 3);
    kernel.subtitle("", "巨像拔起橫貫軀幹的門閂——情報裡沒寫，門閂本身就是武器！看見預警線就橫移閃避。", 4.4);
  } else {
    B.core.material.emissive.setHex(0xff2e3c);
    B.eyes.forEach(e => e.material.color.setHex(0xff4a4a));
    A.crackMat.opacity = .9;
    if (B.crackMat) B.crackMat.opacity = .95;
    if (B.auraMat) B.auraMat.color.setHex(0xff3b4a);
    if (B.auraRingMat) B.auraRingMat.color.setHex(0xff3b4a);
    A.flames.forEach(f => f.material.color.setHex(0x6fcbe8));   // 狂暴：火盆轉冷藍
    hint("第三階段 · 開門狂暴", "", 3);
    kernel.subtitle("", "胸口雙門完全開啟，暖光轉為冷白。聖龍聯合的旗幟在冷風裡獵獵作響——Switch！", 4.6);
  }
  updateBar();
}
function bossDying() {
  S.state = "dying"; S.dyingT = 0; S.fighting = false; kernel.bossCombat = false;
  sectorDecal.visible = circleDecal.visible = false;
  if (throwLine) throwLine.visible = false;
  if (throwBolt) throwBolt.visible = false;
  S.throwProj = null;
  if (B.armR && B.armR.sword) B.armR.sword.visible = true;
  el.bar.className = "";
  kernel.SFX.shatter(); kernel.SFX.roar();
  kernel.P.shake = .9; kernel.hitstop = .12;
  kernel.P.invuln = Math.max(kernel.P.invuln, 4);
  /* 擊殺演出：塵土＋光粒子爆發，慢動作鏡頭拉近（結算/掉落在 bossVictory） */
  kernel.burst(S.pos.clone().add(new kernel.V3(0, 4.8, 0)), 90,
    { cols: [0xffd98a, 0xffa63e, 0xffffff, 0x7df2ff], s0: 3, s1: 14, g: 4, life: 1.4 });
  kernel.burst(S.pos.clone().add(new kernel.V3(0, .6, 0)), 70,
    { cols: [0xc8b894, 0x97876c, 0xe8dcc0], s0: 3, s1: 13, g: 8, life: 1.2 });
  kernel.spawnShards(S.pos.clone().add(new kernel.V3(0, 4.5, 0)), 60,
    [0x7df2ff, 0xbdf4ff, 0xffa63e, 0xffffff], 1.4);
  S.minions.forEach(mn => killMinion(mn, true));
  S.minions = [];
  if (kernel.bossCineKill) {
    const bl = toLocal(S.pos);
    kernel.bossCineKill({
      bossLocal: { x: bl.x, z: bl.z },
      onEvent: name => {
        if (name === "burst2") {
          kernel.SFX.shatter();
          kernel.burst(S.pos.clone().add(new kernel.V3(0, 3.4, 0)), 70,
            { cols: [0xffe9c4, 0x7df2ff, 0xffffff], s0: 2.5, s1: 12, g: 3, life: 1.3 });
          kernel.spawnShards(S.pos.clone().add(new kernel.V3(0, 3, 0)), 44,
            [0x7df2ff, 0xbdf4ff, 0xffffff], 1.2);
        }
      },
      onDone: () => { if (S.active && S.state === "dying" && !S.resultShown) bossVictory(); },
    });
  }
}
function bossVictory() {
  S.state = "dead"; S.resultShown = true;
  const cfg = C(), rec = saveRecord({ win: true, time: S.fightT, at: new Date().toISOString() });
  kernel.P.loot[cfg.laName] = 1;
  if (kernel.grantWeapon) kernel.grantWeapon("gatekeeper-greatsword"); // LA 入手即可在選單切換（商店亦可買）
  showTitle("FLOOR 56 · BOSS CLEAR", "CONGRATULATIONS", cfg.bossName + " 討伐完成", "win", 3.6);
  if (kernel.AudioSys && kernel.AudioSys.jingle) kernel.AudioSys.jingle();
  loreRecordLine();
  const mm = Math.floor(S.fightT / 60), ss = String(Math.floor(S.fightT % 60)).padStart(2, "0");
  el.result.innerHTML =
    "<h2>CONGRATULATIONS</h2><div class=\"rsub\">FLOOR 56 · 守層 Boss 討伐</div>" +
    "<div class=\"la\"><small>LAST ATTACK BONUS</small><b>" + cfg.laName + "</b>" +
    "<span>門板意象的大劍——格擋成功後，下一次劍技附帶鐘聲震波。</span></div>" +
    "<div class=\"stats\"><div>討伐時間<b>" + mm + ":" + ss + "</b></div>" +
    "<div>受擊<b>" + S.hitsTaken + "</b></div><div>彈反<b>" + S.parries + "</b></div>" +
    "<div>累計通關<b>" + rec.clears + "</b></div></div>" +
    "<div class=\"note\">通往 57 層的門開了。守門巨像為 Demo 原創設計，非原作 Boss；" +
    "紀錄已寫入樓層誌。</div>" +
    "<div class=\"btns\"><button id=\"bossLeave\">回帕尼村</button>" +
    "<button class=\"ghost\" id=\"bossAgain\">再次挑戰</button></div>";
  el.result.className = "on";
  el.result.querySelector("#bossLeave").addEventListener("click", () =>
    exitBossArena(true, () => {
      kernel.toast("帕尼村的木門為你敞開", 4.5);
      kernel.subtitle("守門人", "門開了……57 層的路通了。今晚井邊，露露的搖籃曲是唱給你聽的。", 5);
    }));
  el.result.querySelector("#bossAgain").addEventListener("click", () => {
    el.result.className = ""; resetFight();
    kernel.P.pos.copy(arenaPos(0, 0, C().arena.radius - 4.5));
    kernel.P.yaw = Math.PI; kernel.P.camTheta = 0;
    kernel.P.hp = kernel.P.maxHp; S.gateT = 0;
    startIntro();                                            // 重打縮短版演出
  });
}

/* ══════════ 玩家劍技命中判定（combat.applyHit 掛鉤）══════════ */
function bossTryPlayerHit(heavy) {
  if (!S.active) return false;
  const P = kernel.P, cfg = C();
  const ws = kernel.weaponStats ? kernel.weaponStats() : {rangeMul:1,dmgMul:1,colossusMul:1};
  const atkMul = kernel.atkBuffMul ? kernel.atkBuffMul() : 1;   // 雜貨/料理攻擊 Buff（與野怪戰一致）
  const fwd = new kernel.V3(Math.sin(P.yaw), 0, Math.cos(P.yaw));
  const reach = P.pos.clone().addScaledVector(fwd, 1.9); reach.y += 1.35;
  /* 小巨像優先 */
  for (const mn of S.minions) {
    if (mn.hp > 0 && dist2D(P.pos, mn.pos) < 3.4 * ws.rangeMul) {
      mn.hp -= Math.round((heavy ? 210 : 140) * ws.dmgMul * ws.colossusMul * atkMul);
      kernel.SFX.clang(heavy);
      kernel.hitstop = Math.max(kernel.hitstop, heavy ? cfg.hitstop.heavy : cfg.hitstop.hit);
      kernel.burst(mn.pos.clone().add(new kernel.V3(0, 1.4, 0)), 26,
        { cols: [0xffd9a0, 0x8d867c, 0xffffff], s0: 2.5, s1: 8, g: 8, life: .7 });
      kernel.damageNum(mn.pos.clone().add(new kernel.V3(0, 2.4, 0)),
        String(Math.round((heavy ? 210 : 140) * ws.dmgMul * ws.colossusMul * atkMul)), heavy); // 傷害數字=實際扣血
      if (mn.hp <= 0) killMinion(mn);
      return true;
    }
  }
  if (!S.fighting && S.state !== "phasechange") return false;
  const d = dist2D(P.pos, S.pos);
  if (d > cfg.bodyRadius + 3.1 * ws.rangeMul) return false;
  const rel = Math.abs(kernel.angleDiff(P.yaw, Math.atan2(S.pos.x - P.pos.x, S.pos.z - P.pos.z)));
  if (rel > 1.25 && d > 2.2) return false;
  const weak = S.weakT > 0, counter = S.counterT > 0;
  const lit = A.braziers.filter(b => b.lit).length;
  const dmg = playerDamage(heavy, { weak, counter, braziersLit: lit }, cfg) * ws.dmgMul * ws.colossusMul * atkMul * kernel.rr(.92, 1.1);
  if (counter) S.counterT = 0;
  kernel.SFX.clang(heavy || weak);
  kernel.hitstop = Math.max(kernel.hitstop,
    weak ? cfg.hitstop.weak : heavy ? cfg.hitstop.heavy : cfg.hitstop.hit);
  P.shake = Math.max(P.shake, weak ? .42 : .26);
  const hitP = weak ? B.coreG.getWorldPosition(new kernel.V3())
                    : S.pos.clone().add(new kernel.V3(-fwd.x * 1.4, 2.6 + kernel.rr(0, 1.6), -fwd.z * 1.4));
  damageBoss(dmg, hitP, { weak, counter });
  if (kernel.skillVfx) kernel.skillVfx.hit(hitP.x, hitP.y, hitP.z, P.yaw, (P.atkIdx || 0) + 1, { heavy, crit: weak });
  return true;
}
function killMinion(mn, silent) {
  mn.hp = 0; mn.collider.enabled = false;
  kernel.spawnShards(mn.pos.clone().add(new kernel.V3(0, 1.3, 0)), 34,
    [0x7df2ff, 0xbdf4ff, 0x8d867c, 0xffffff], .9);
  kernel.burst(mn.pos.clone().add(new kernel.V3(0, 1.3, 0)), 30,
    { cols: [0x7df2ff, 0xffffff], s0: 1.5, s1: 7, g: -2, life: 1.1 });
  if (!silent) kernel.SFX.shatter();
  kernel.scene.remove(mn.build.root);
  S.minions = S.minions.filter(x => x !== mn);
}

/* ══════════ 招式執行 ══════════ */
function startMove(name) {
  const cfg = C(), mv = cfg.moves[name];
  S.move = name; S.state = "telegraph"; S.stateT = 0; S.struck = false;
  S.cds[name] = mv.cd * (S.phase === 3 ? .78 : S.phase === 2 ? .9 : 1);
  if (name === "slam" || name === "combo") {
    S.impact = kernel.P.pos.clone(); S.impact.y = cfg.arena.floorY;
    circleDecal.position.set(S.impact.x, cfg.arena.floorY + .07, S.impact.z);
    const r = mv.radius; circleDecal.scale.set(r, 1, r);  // group 平放：XZ 同步縮放
    circleDecal.visible = true;
    if (name === "combo" && S.comboLeft <= 0) S.comboLeft = mv.hits;
  }
  if (name === "sweep") {
    sectorDecal.position.set(S.pos.x, cfg.arena.floorY + .07, S.pos.z);
    sectorDecal.rotation.z = -S.yaw + Math.PI / 2;
    sectorDecal.scale.set(mv.range, mv.range, 1); sectorDecal.visible = true;
    kernel.SFX.creak();
  }
  if (name === "summon") hint("巨像在召喚石像守衛！", "", 2);
  if (name === "throw") {
    S.throwAim = kernel.P.pos.clone(); S.throwAim.y = cfg.arena.floorY;
    throwLine.visible = true;
    kernel.SFX.creak();
    hint("門閂投擲 — 離開預警線！", "", 1.6);
  }
}
function strikeMove() {
  const cfg = C(), P = kernel.P, mv = cfg.moves[S.move];
  S.state = "strike"; S.stateT = 0;
  sectorDecal.visible = false;
  if (S.move === "sweep") {
    kernel.SFX.swoosh(true);
    const d = dist2D(P.pos, S.pos);
    const rel = Math.abs(kernel.angleDiff(S.yaw, Math.atan2(P.pos.x - S.pos.x, P.pos.z - S.pos.z)));
    if (d < mv.range && rel < mv.arc && P.pos.y - cfg.arena.floorY < 3.2)
      bossHitPlayer(mv.dmg, S.pos, 9);
    kernel.burst(S.pos.clone().add(new kernel.V3(Math.sin(S.yaw) * 5, .5, Math.cos(S.yaw) * 5)), 30,
      { cols: [0xc8b894, 0x97876c, 0xffe9c4], s0: 2, s1: 8, g: 7, life: .8 });
  } else if (S.move === "slam" || S.move === "combo") {
    circleDecal.visible = false;
    kernel.SFX.roar(); P.shake = Math.max(P.shake, .6);
    kernel.hitstop = Math.max(kernel.hitstop, .05);
    kernel.spawnShards(S.impact.clone().add(new kernel.V3(0, .6, 0)), 40,
      [0x8d867c, 0xc8b894, 0xffa63e], 1.15);
    kernel.burst(S.impact.clone().add(new kernel.V3(0, .4, 0)), 52,
      { cols: [0xc8b894, 0x97876c, 0xffd9a0], s0: 3, s1: 12, g: 9, life: 1 });
    const d = dist2D(P.pos, S.impact);
    if (d < mv.radius * .62 && P.pos.y - cfg.arena.floorY < 2.6)
      bossHitPlayer(mv.dmg, S.impact, 10);
    spawnWave(S.impact, mv);                       // 環形衝擊波：跳/閃避越過
    /* 砸地衝擊可能震倒附近石柱 */
    A.pillars.forEach(p => {
      if (p.state === "standing") {
        const wp = arenaPos(p.x, 0, p.z);
        if (dist2D(wp, S.impact) < 7.5)
          topplePillar(p, true, toLocal(S.impact));
      }
    });
  } else if (S.move === "throw") {
    throwLine.visible = false;
    kernel.SFX.swoosh(true);
    /* 投擲沿預警線走：起點落在 Boss→鎖定點的線上（不用 yaw，鎖定後
       Boss 仍轉向玩家，yaw 與預警線會分歧，命中就會超出預警帶） */
    const aim = (S.throwAim || P.pos).clone(); aim.y = cfg.arena.floorY;
    const lineDx = aim.x - S.pos.x, lineDz = aim.z - S.pos.z;
    const lineLen = Math.max(1, Math.hypot(lineDx, lineDz));
    const lineDir = { x: lineDx / lineLen, z: lineDz / lineLen };
    const off = Math.min(1.6, lineLen / 2);
    const from = new kernel.V3(S.pos.x + lineDir.x * off, cfg.arena.floorY + 6.2,
                               S.pos.z + lineDir.z * off);
    const to = aim.clone(); to.y = cfg.arena.floorY + 1.05;
    const dir = to.clone().sub(from); const len = Math.max(1, dir.length()); dir.normalize();
    S.throwProj = { pos: from, dir, dist: len, traveled: 0, phase: "out", t: 0, hitDone: false,
                    target: to, lineFrom: { x: S.pos.x, z: S.pos.z },
                    lineDir, lineLen };
    if (B.armR && B.armR.sword) B.armR.sword.visible = false;   // 門閂離手
    throwBolt.visible = true;
    throwBolt.position.copy(from);
    kernel.burst(from, 18, { cols: [0xffd98a, 0xffffff], s0: 1.5, s1: 6, g: 2, life: .6 });
  } else if (S.move === "summon") {
    const n = Math.min(2, cfg.moves.summon.maxMinions - S.minions.length);
    for (let i = 0; i < n; i++) spawnMinion(i);
    kernel.SFX.roar();
  }
}
function spawnWave(center, mv) {
  const w = S.waves.find(x => !x.active) || S.waves[0];
  w.active = true; w.r = 1.2; w.hitDone = false;
  w.center = center.clone(); w.speed = mv.waveSpeed; w.max = mv.waveMax; w.dmg = mv.dmg * .8;
  w.mesh.visible = true;
  w.mesh.position.set(center.x, C().arena.floorY + .12, center.z);
}
function spawnMinion(i) {
  const cfg = C(), a = S.yaw + (i ? 2.4 : -2.4);
  const pos = S.pos.clone().add(new kernel.V3(Math.sin(a) * 6.5, 0, Math.cos(a) * 6.5));
  pos.y = cfg.arena.floorY;
  const build = kernel.buildMinion();
  build.root.position.copy(pos);
  kernel.scene.add(build.root);
  const collider = { type: "circle", x: pos.x, z: pos.z, r: .85,
    y0: cfg.arena.floorY - 1, y1: cfg.arena.floorY + 3, dynamic: true, enabled: true, kind: "minion" };
  kernel.dynamicColliders.push(collider); kernel.colliders.push(collider);
  S.minions.push({ build, pos, hp: cfg.minion.hp, yaw: S.yaw, state: "chase", t: 0,
                   phase: kernel.rr(0, 6), collider, struck: false });
  kernel.burst(pos.clone().add(new kernel.V3(0, 1.4, 0)), 36,
    { cols: [0xffa63e, 0x8d867c, 0xffe9c4], s0: 2, s1: 8, g: 6, life: .9 });
  kernel.spawnShards(pos.clone().add(new kernel.V3(0, 1, 0)), 18, [0x8d867c, 0xc8b894], .8);
}

/* ══════════ 可控機關 ══════════ */
function topplePillar(p, bySlam, fromLocal) {
  if (p.state !== "standing") return;
  p.state = "falling"; p.t = 0;
  /* 倒向依站位：玩家推→背離玩家倒；砸地衝擊→背離落點倒（無來源→場心） */
  let dx = -p.x, dz = -p.z;
  if (fromLocal) { dx = p.x - fromLocal.x; dz = p.z - fromLocal.z; }
  const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
  p.fallAngle = Math.atan2(dz, dx);
  p.fallDir = { x: dx, z: dz };
  /* base 局部 +z 為倒下方向（pivot.rotation.x 正轉）：對齊 fallDir */
  p.base.rotation.y = Math.atan2(dx, dz);
  kernel.SFX.creak();
  if (!bySlam) hint("石柱朝你推的方向倒下了！", "", 1.8);
}
function igniteBrazier(b) {
  if (b.lit) return;
  b.lit = true; b.timer = C().props.brazierDur || 25; b.flame.visible = true;
  b.flame.material.color.setHex(S.phase >= 3 ? 0x6fcbe8 : 0xffa63e);
  b.flame.material.opacity = .85;
  b.light.intensity = 90;
  kernel.SFX.pickup();
  const lit = A.braziers.filter(x => x.lit).length;
  hint("火盆點燃 " + lit + "/" + A.braziers.length + " — 傷害提升（" +
    Math.round(C().props.brazierDur || 25) + " 秒）", "", 2.4);
  kernel.burst(arenaPos(b.x, 3.2, b.z), 30,
    { cols: [0xffa63e, 0xffd75e, 0xffffff], s0: 1.5, s1: 6, g: -3, life: .9 });
}
function dropChandelier(c) {
  if (c.state !== "hanging") return;
  c.state = "falling"; c.t = 0;
  kernel.SFX.clang(true);
  hint("吊燈斬落！（本場不再升起，省著用）", "", 2);
}
function openCrate(c) {
  if (c.used) return;
  c.used = true; c.potion.visible = true;
  const P = kernel.P;
  P.hp = Math.min(P.maxHp, P.hp + C().props.crateHeal);
  kernel.SFX.pickup();
  hint("補給箱：回復 " + C().props.crateHeal + " HP", "switch", 2.4);
  kernel.burst(arenaPos(c.x, 1.6, c.z), 30,
    { cols: [0x37d67a, 0xb8f7c9, 0xffffff], s0: 1.5, s1: 6, g: -2.5, life: 1 });
}
/** 預警線對齊：由 Boss 腳下連到鎖定點＋落點圈 */
function updateThrowLine() {
  if (!throwLine || !S.throwAim) return;
  const cfg = C();
  const dx = S.throwAim.x - S.pos.x, dz = S.throwAim.z - S.pos.z;
  const len = Math.max(1, Math.hypot(dx, dz));
  throwLine.position.set(S.pos.x, cfg.arena.floorY + .09, S.pos.z);
  throwLine.rotation.y = Math.atan2(dx, dz);
  const strip = throwLine.userData.strip, ring = throwLine.userData.ring;
  strip.scale.set(1, len, 1); strip.position.z = len / 2;
  ring.position.z = len;
}
/** 門閂投擲物：飛出（直線判定）→ 落地塵爆 → 飛回巨像手中（回收演出） */
function updateThrow(dt) {
  const pr = S.throwProj, cfg = C(), P = kernel.P;
  if (!pr || !throwBolt) return;
  pr.t += dt;
  if (pr.phase === "out") {
    /* 到落點就停：步長夾在剩餘距離內，不衝過落點（衝過時命中圈會超出落點圈） */
    const step = Math.min(cfg.moves.throw.speed * dt, Math.max(0, pr.dist - pr.traveled));
    pr.traveled += step;
    pr.pos.addScaledVector(pr.dir, step);
    throwBolt.position.copy(pr.pos);
    throwBolt.rotation.x += dt * 14;                          // 翻滾飛行
    throwBolt.rotation.y = Math.atan2(pr.dir.x, pr.dir.z);
    if (kernel.rng() < dt * 30)
      kernel.burst(pr.pos.clone(), 3, { cols: [0xffd98a, 0xc8b894], s0: .4, s1: 1.6, g: 1, life: .45 });
    /* 命中不超出預警範圍：玩家須在預警帶（沿線投影 0~lineLen、垂直距離
       ≤radius）或落點圈（距落點 ≤radius）內，預警外不扣血 */
    const relX = P.pos.x - pr.lineFrom.x, relZ = P.pos.z - pr.lineFrom.z;
    const along = relX * pr.lineDir.x + relZ * pr.lineDir.z;
    const perp = Math.abs(relX * pr.lineDir.z - relZ * pr.lineDir.x);
    const inTelegraph = (along >= 0 && along <= pr.lineLen && perp <= cfg.moves.throw.radius) ||
      Math.hypot(P.pos.x - pr.target.x, P.pos.z - pr.target.z) <= cfg.moves.throw.radius;
    if (!pr.hitDone && S.fighting && inTelegraph &&
        Math.hypot(P.pos.x - pr.pos.x, P.pos.z - pr.pos.z) < cfg.moves.throw.radius &&
        Math.abs((P.pos.y + 1.1) - pr.pos.y) < 1.9) {
      pr.hitDone = true;
      bossHitPlayer(cfg.moves.throw.dmg, pr.pos, 8);          // 傷害保守 14
    }
    if (pr.traveled >= pr.dist) {
      pr.phase = "stuck"; pr.t = 0;
      pr.pos.copy(pr.target); pr.pos.y = cfg.arena.floorY + .5;
      throwBolt.position.copy(pr.pos);
      throwBolt.rotation.set(.5, Math.atan2(pr.dir.x, pr.dir.z), 0);
      kernel.P.shake = Math.max(kernel.P.shake, .35);
      kernel.SFX.roar();
      kernel.spawnShards(pr.pos.clone().add(new kernel.V3(0, .5, 0)), 30,
        [0x8d867c, 0xc8b894, 0xffa63e], 1.0);
      kernel.burst(pr.pos.clone().add(new kernel.V3(0, .4, 0)), 40,
        { cols: [0xc8b894, 0x97876c, 0xffd9a0], s0: 2.5, s1: 10, g: 8, life: .9 });
    }
  } else if (pr.phase === "stuck") {
    if (pr.t > .65) { pr.phase = "return"; pr.t = 0; pr.from = pr.pos.clone(); kernel.SFX.creak(); }
  } else if (pr.phase === "return") {
    const hand = S.pos.clone().add(new kernel.V3(Math.sin(S.yaw) * 2.0, 5.4, Math.cos(S.yaw) * 2.0));
    const k = Math.min(1, pr.t / .75), e = k * k * (3 - 2 * k);
    pr.pos.copy(pr.from).lerp(hand, e);
    pr.pos.y += Math.sin(k * Math.PI) * 2.2;                  // 弧線飛回
    throwBolt.position.copy(pr.pos);
    throwBolt.rotation.x -= dt * 11;
    if (k >= 1) {
      S.throwProj = null;
      throwBolt.visible = false;
      if (B.armR && B.armR.sword) B.armR.sword.visible = true; // 門閂回手
      kernel.SFX.clang(false);
      kernel.burst(hand, 16, { cols: [0xffd98a, 0xffffff], s0: 1, s1: 5, g: 2, life: .5 });
    }
  }
}
function updateProps(dt, time) {
  const cfg = C(), P = kernel.P, lp = toLocal(P.pos), bl = toLocal(S.pos);
  A.pillars.forEach(p => {
    if (p.state === "falling") {
      p.t += dt;
      const k = Math.min(1, p.t / 1.15);
      p.pivot.rotation.x = k * k * Math.PI / 2 * .96;      // 加速倒下（倒向場心）
      if (k >= 1 && p.state === "falling") {
        p.state = "fallen";
        const fd = p.fallDir || { x: -Math.cos(p.angle), z: -Math.sin(p.angle) };
        const tip = arenaPos(p.x + fd.x * 7.5, .6, p.z + fd.z * 7.5);
        kernel.P.shake = Math.max(kernel.P.shake, .5); kernel.SFX.roar();
        kernel.spawnShards(tip, 46, [0x8d867c, 0xc8b894, 0xffa63e], 1.2);
        kernel.burst(tip, 44, { cols: [0xc8b894, 0x97876c], s0: 3, s1: 11, g: 9, life: 1 });
        if (S.fighting && pillarHitsBoss(bl, p, p.fallAngle)) {
          damageBoss(cfg.props.pillarDmg, S.pos.clone().add(new kernel.V3(0, 5, 0)), { weak: true });
          if (S.state !== "dying") staggerBoss(cfg.props.pillarStagger, "石柱砸中巨像，門縫大開！");
        } else if (S.fighting && dist2D(P.pos, tip) < 3.4 && P.pos.y - cfg.arena.floorY < 2.4)
          bossHitPlayer(12, tip, 8);
      }
    }
  });
  A.chandeliers.forEach(c => {
    if (c.cd > 0) c.cd -= dt;
    if (c.state === "falling") {
      c.t += dt;
      c.hang.position.y = Math.max(7.6, 19.5 - c.t * c.t * 26);
      if (c.hang.position.y <= 7.6) {
        c.state = "fallen"; c.cd = cfg.props.chandelierCd;
        const wp = arenaPos(c.x, .8, c.z);
        kernel.P.shake = Math.max(kernel.P.shake, .55); kernel.SFX.clang(true);
        kernel.spawnShards(wp, 52, [0xffc98a, 0x9fb4c4, 0xffffff], 1.25);
        kernel.burst(wp, 50, { cols: [0xffa63e, 0xffd75e, 0xffffff], s0: 3, s1: 12, g: 8, life: 1 });
        if (S.fighting && chandelierHitsBoss(bl, c)) {
          damageBoss(cfg.props.chandelierDmg, S.pos.clone().add(new kernel.V3(0, 6, 0)), { weak: true });
          if (S.state !== "dying") staggerBoss(cfg.props.chandelierStagger, "吊燈砸中巨像肩甲！");
        } else if (S.fighting && Math.hypot(lp.x - c.x, lp.z - c.z) < 3.6)
          bossHitPlayer(12, wp, 8);
      }
    } else if (c.state === "fallen" && c.cd <= 0 && !cfg.props.chandelierOnce) {
      c.state = "rising";                                      // 一次性：本場不再升回
    } else if (c.state === "rising") {
      c.hang.position.y = Math.min(19.5, c.hang.position.y + dt * 3.2);
      if (c.hang.position.y >= 19.5) c.state = "hanging";
    }
  });
  A.crates.forEach(c => { if (c.used && c.lid.rotation.x > -1.9) c.lid.rotation.x -= dt * 5; });
  A.braziers.forEach((b, i) => {
    if (!b.lit) return;
    b.timer -= dt;                                             // 限時增益：熄滅後可重點
    if (b.timer <= 0) {
      b.lit = false; b.flame.visible = false; b.light.intensity = 0;
      hint("一座火盆熄滅了 — 增益消失，可重新點燃", "", 2.2);
      return;
    }
    if (b.timer < 5) b.flame.material.opacity = .45 + Math.sin(time * 18 + i) * .3;
    const f = 1 + Math.sin(time * 11 + i * 2.4) * .16 + Math.sin(time * 23 + i) * .08;
    b.flame.scale.set(f, f * (1 + Math.sin(time * 9 + i) * .12), f);
    b.light.intensity = 82 + Math.sin(time * 13 + i * 3) * 16;
  });
  A.flames.forEach((f, i) => { if (f.visible) f.rotation.y = time * 2.2 + i; });
  if (A.shaft) {
    const so = .16 + Math.sin(time * .6) * .04;
    if (A.shaft.material.uniforms) A.shaft.material.uniforms.uOpacity.value = so;
    else A.shaft.material.opacity = so;
  }
  /* 機關互動提示（覆寫一般 prompt，戰鬥中也可操作） */
  let best = null, bd = 4.4;
  const consider = (x, z, txt, fn) => {
    const d = Math.hypot(lp.x - x, lp.z - z);
    // 互動高度門檻 |Δy|<1.8（與一般互動點一致）
    // 防誤觸：須面向機關（視角差 <70°）才出 E 提示，路過不觸發
    const facing = Math.abs(kernel.angleDiff(P.yaw,
      Math.atan2(x - lp.x, z - lp.z))) < 1.22 || d < 1.6;
    if (d < bd && facing && Math.abs(P.pos.y - cfg.arena.floorY) < (kernel.INTERACT_DY || 1.8)) {
      bd = d; best = { txt, fn, target: arenaPos(x, 1.8, z) };
    }
  };
  A.pillars.forEach(p => { if (p.state === "standing")
    consider(p.x, p.z, "推倒石柱（朝你面對的方向倒）",
      () => topplePillar(p, false, toLocal(P.pos))); });
  A.braziers.forEach(b => { if (!b.lit)
    consider(b.x, b.z, "點燃火盆（增益 " + Math.round(cfg.props.brazierDur || 25) + " 秒）",
      () => igniteBrazier(b)); });
  A.chandeliers.forEach(c => { if (c.state === "hanging")
    consider(c.winchX, c.winchZ, "斬斷吊燈鐵鏈（一次性）", () => dropChandelier(c)); });
  A.crates.forEach(c => { if (!c.used)
    consider(c.x, c.z, "打開補給箱", () => openCrate(c)); });
  if (!S.fighting && S.state !== "dying" && S.state !== "dead")
    consider(0, cfg.arena.radius - 1.5, "離開 Boss 房（回迷宮塔門）", () => exitBossArena(false));
  if (best) {
    kernel.currentPrompt = best;
    const pel = kernel.$("prompt");
    pel.style.display = "flex";
    kernel.$("promptTxt").textContent = best.txt;
    kernel.$("promptKey").textContent = document.body.classList.contains("touch") ? "互動" : "E";
  }
}

/* ══════════ 姿態動畫（程序化）══════════ */
function setPose(o) { Object.assign(S.poseT, o); }
function applyPose(dt, time) {
  const P = S.pose, T = S.poseT, k = 1 - Math.exp(-dt * (S.state === "strike" ? 17 : 7.5));
  POSE_KEYS.forEach(key => P[key] += (T[key] - P[key]) * k);
  const breathe = Math.sin(time * 1.5) * .022;
  const enrageShake = S.phase >= 3 && S.fighting ? Math.sin(time * 31) * .012 : 0;
  B.hips.position.y = P.hipsY + breathe * 2 + enrageShake;
  B.chest.rotation.x = P.chestRx + breathe;
  B.chest.rotation.y = P.chestRy;
  B.head.rotation.x = P.headRx;
  B.armR.sh.rotation.x = P.shRx; B.armR.sh.rotation.z = -.16 + P.shRz;
  B.armR.el.rotation.x = P.elRx;
  B.armL.sh.rotation.x = P.shLx; B.armL.sh.rotation.z = .16 + P.shLz;
  B.armL.el.rotation.x = P.elLx;
  const doorA = .06 + P.door * .85 + (S.weakT > 0 ? .5 : 0) + (S.phase >= 3 ? .3 : 0);
  B.doors[0].rotation.y = -doorA; B.doors[1].rotation.y = doorA;
  const corePulse = S.weakT > 0 ? 3.4 + Math.sin(time * 10) * 1.2 : 1.7 + Math.sin(time * 2.4) * .5;
  B.core.material.emissiveIntensity = S.fighting || S.state === "dying" ? corePulse : .35;
  B.core.rotation.y = time * .8;
  B.coreLight.intensity = S.fighting ? (S.weakT > 0 ? 110 : 55) : B.coreLight.intensity;
  /* 階段氣場：P1 微光、P2 橙焰、P3 紅焰脈動（顏色在 phaseChange 切換） */
  if (B.auraMat) {
    const base = !S.fighting ? 0 : S.phase === 1 ? .05 : S.phase === 2 ? .11 : .17;
    B.auraMat.opacity = base * (1 + Math.sin(time * (S.phase >= 3 ? 7 : 3.4)) * .35);
    if (B.aura) { const sc = 1 + Math.sin(time * 2.6) * .03; B.aura.scale.set(sc, 1, sc); }
  }
  if (B.auraRingMat)
    B.auraRingMat.opacity = !S.fighting ? 0 :
      (S.phase === 1 ? .18 : S.phase === 2 ? .34 : .5) * (1 + Math.sin(time * 4.2) * .25);
  /* 步伐：移動距離驅動相位防滑步 */
  const swing = Math.sin(S.walkPhase) * .52 * S.moving;
  B.legL.hip.rotation.x = swing; B.legR.hip.rotation.x = -swing;
  B.legL.knee.rotation.x = Math.max(0, -Math.cos(S.walkPhase)) * .6 * S.moving;
  B.legR.knee.rotation.x = Math.max(0, Math.cos(S.walkPhase)) * .6 * S.moving;
  if (S.moving < .05 && S.state !== "stagger") {
    B.legL.hip.rotation.x *= .9; B.legR.hip.rotation.x *= .9;
  }
}
const POSES = {
  dormant: { shRx: .25, shRz: -.1, elRx: -.5, shLx: .25, shLz: .1, elLx: -.5, chestRx: .16, chestRy: 0, hipsY: 3.0, headRx: .42, door: 0 },
  chase:   { shRx: -.95, shRz: -.75, elRx: -.55, shLx: -.2, shLz: .4, elLx: -.7, chestRx: .07, chestRy: 0, hipsY: 3.1, headRx: .12, door: .12 },
  sweepTele: { shRx: -.4, shRz: -2.5, elRx: -.35, shLx: .5, shLz: .7, elLx: -.4, chestRx: .05, chestRy: -.85, hipsY: 3.05, headRx: .1, door: .1 },
  sweepHit:  { shRx: -.55, shRz: 1.9, elRx: -.15, shLx: -.6, shLz: .3, elLx: -.8, chestRx: .14, chestRy: .95, hipsY: 3.0, headRx: .14, door: .15 },
  slamTele:  { shRx: -3.0, shRz: -.35, elRx: -.55, shLx: -2.2, shLz: .5, elLx: -.8, chestRx: -.14, chestRy: 0, hipsY: 3.35, headRx: -.18, door: .3 },
  slamHit:   { shRx: .75, shRz: -.1, elRx: -.1, shLx: .7, shLz: .2, elLx: -.3, chestRx: .52, chestRy: 0, hipsY: 2.72, headRx: .3, door: .55 },
  summon:    { shRx: -.8, shRz: -.9, elRx: -.6, shLx: -2.9, shLz: .6, elLx: -.4, chestRx: -.1, chestRy: .3, hipsY: 3.25, headRx: -.3, door: .8 },
  stagger:   { shRx: .55, shRz: -.5, elRx: -.25, shLx: .6, shLz: .55, elLx: -.3, chestRx: .42, chestRy: .18, hipsY: 2.45, headRx: .5, door: 1 },
  phase:     { shRx: -2.7, shRz: -1.1, elRx: -.5, shLx: -2.7, shLz: 1.1, elLx: -.5, chestRx: -.2, chestRy: 0, hipsY: 3.4, headRx: -.42, door: 1 },
  recover:   { shRx: -.1, shRz: -.35, elRx: -.7, shLx: -.05, shLz: .35, elLx: -.6, chestRx: .2, chestRy: 0, hipsY: 2.95, headRx: .24, door: .35 },
  throwTele: { shRx: -3.1, shRz: -.9, elRx: -1.15, shLx: -.5, shLz: .8, elLx: -.5, chestRx: -.16, chestRy: -.55, hipsY: 3.3, headRx: -.12, door: .35 },
  throwHit:  { shRx: -.35, shRz: .45, elRx: -.12, shLx: -.7, shLz: .4, elLx: -.7, chestRx: .34, chestRy: .62, hipsY: 2.95, headRx: .2, door: .3 },
  intro:     { shRx: -.95, shRz: -.75, elRx: -.55, shLx: -.2, shLz: .4, elLx: -.7, chestRx: .07, chestRy: 0, hipsY: 3.1, headRx: .12, door: .12 },
};

/* ══════════ 主更新 ══════════ */
function updateBoss(dt, time) {
  if (!S.active) return;
  const cfg = C(), P = kernel.P;
  S.stateT += dt;
  if (S.fighting) S.fightT += dt;
  Object.keys(S.cds).forEach(k => S.cds[k] = Math.max(0, S.cds[k] - dt));
  S.weakT = Math.max(0, S.weakT - dt);
  S.counterT = Math.max(0, S.counterT - dt);
  S.dodgeCd = Math.max(0, S.dodgeCd - dt);
  /* 封門演出 */
  if (S.gateT < 1) {
    S.gateT = Math.min(1, S.gateT + dt / 1.6);
    const k = S.gateT * S.gateT * (3 - 2 * S.gateT);
    A.gateDoors[0].rotation.y = (1 - k) * 1.5;
    A.gateDoors[1].rotation.y = -(1 - k) * 1.5;
    if (A.gateBolt) A.gateBolt.position.y = 4.8 + (1 - k) * 3.2;
  }
  /* 玩家閃避位移＋競技場邊界（無穿模） */
  if (S.dodgeT > 0) {
    S.dodgeT -= dt;
    const sp = cfg.dodge.speed * (0.55 + 0.45 * Math.max(0, S.dodgeT / cfg.dodge.time));
    P.pos.x += S.dodgeDir.x * sp * dt; P.pos.z += S.dodgeDir.z * sp * dt;
    P.vel.x = S.dodgeDir.x * sp; P.vel.z = S.dodgeDir.z * sp;
  }
  {
    const lp = toLocal(P.pos), d = Math.hypot(lp.x, lp.z), maxR = cfg.arena.radius - .7;
    if (d > maxR) { P.pos.x = cfg.arena.x + lp.x / d * maxR; P.pos.z = cfg.arena.z + lp.z / d * maxR; }
  }
  /* 衝擊波環 */
  S.waves.forEach(w => {
    if (!w.active) return;
    w.r += w.speed * dt;
    w.mesh.scale.set(w.r, w.r, 1);
    w.mesh.material.opacity = .75 * Math.max(0, 1 - w.r / w.max);
    const pd = dist2D(P.pos, w.center);
    if (!w.hitDone && Math.abs(pd - w.r) < 1.25 && P.pos.y - cfg.arena.floorY < .95) {
      w.hitDone = true; bossHitPlayer(w.dmg, w.center, 8);
    }
    if (w.r >= w.max) { w.active = false; w.mesh.visible = false; }
  });
  /* 狂暴落石氛圍 */
  if (S.phase >= 3 && S.fighting) {
    S.rockT -= dt;
    if (S.rockT <= 0) {
      S.rockT = kernel.rr(.5, 1.3);
      const a = kernel.rr(0, kernel.TAU), rr = kernel.rr(8, cfg.arena.radius - 4);
      const p = arenaPos(Math.cos(a) * rr, kernel.rr(2, 7), Math.sin(a) * rr);
      kernel.spawnShards(p, 7, [0x8d867c, 0xc8b894], .55);
    }
  }
  updateProps(dt, time);
  updateMinions(dt, time);
  updateThrow(dt);
  /* Boss 狀態機 */
  const distP = dist2D(P.pos, S.pos);
  S.moving = Math.max(0, S.moving - dt * 3);
  if (S.state === "dormant") setPose(POSES.dormant);
  else if (S.state === "intro") {
    /* 進場演出：前段沉睡、咆哮點後挺身（與介紹視窗同步） */
    setPose(S.stateT > (kernel.bossCineState && kernel.bossCineState.short ? .7 : 2.3)
      ? POSES.intro : POSES.dormant);
    S.yaw += clamp(kernel.angleDiff(S.yaw, 0), -dt * 1.2, dt * 1.2);
  }
  else if (S.state === "dying") {
    S.dyingT += dt;
    setPose(POSES.stagger);
    B.root.rotation.x = -Math.min(1, S.dyingT / 2.2) * 1.25;
    B.root.position.y = cfg.arena.floorY + Math.sin(Math.min(1, S.dyingT / 2.2) * Math.PI) * .4;
    if (kernel.rng() < dt * 14)
      kernel.spawnShards(S.pos.clone().add(new kernel.V3(kernel.rr(-2, 2), kernel.rr(1, 7), kernel.rr(-1, 1))),
        26, [0x7df2ff, 0xbdf4ff, 0xffa63e, 0xffffff], 1.3);
    if (kernel.rng() < dt * 6) kernel.SFX.shatter();
    B.coreLight.intensity = Math.max(0, 120 - S.dyingT * 55);
    if (S.dyingT > 2.7 && !S.resultShown) bossVictory();
  }
  else if (S.state === "dead") setPose(POSES.stagger);
  else if (S.state === "phasechange") {
    setPose(POSES.phase);
    if (S.stateT > 1.7) { S.state = "chase"; S.stateT = 0; }
  }
  else if (S.state === "stagger") {
    setPose(POSES.stagger);
    if (S.stateT > (S.staggerDur || 2.6)) { S.state = "chase"; S.stateT = 0; }
  }
  else if (S.state === "telegraph") {
    const mv = cfg.moves[S.move];
    const tele = mv.telegraph * (S.phase === 3 ? .88 : 1);
    setPose(S.move === "sweep" ? POSES.sweepTele :
            S.move === "throw" ? POSES.throwTele :
            S.move === "summon" ? POSES.summon : POSES.slamTele);
    /* 前搖期間緩慢轉向玩家（可讀、可走位躲） */
    const want = Math.atan2(P.pos.x - S.pos.x, P.pos.z - S.pos.z);
    S.yaw += clamp(kernel.angleDiff(S.yaw, want), -dt * .55, dt * .55);
    if (S.move === "sweep") {                                  // 扇形 decal 跟轉向同步
      sectorDecal.position.set(S.pos.x, cfg.arena.floorY + .07, S.pos.z);
      sectorDecal.rotation.z = -S.yaw + Math.PI / 2;
    }
    if (S.move === "throw" && S.throwAim) {
      if (S.stateT < tele * .55) {                             // 前段追蹤、後段鎖定給反應窗
        S.throwAim.x += (P.pos.x - S.throwAim.x) * Math.min(1, dt * 5);
        S.throwAim.z += (P.pos.z - S.throwAim.z) * Math.min(1, dt * 5);
      }
      updateThrowLine();
    }
    if ((S.move === "slam" || S.move === "combo") && S.stateT < tele * .45) {
      S.impact.x += (P.pos.x - S.impact.x) * dt * 1.6;
      S.impact.z += (P.pos.z - S.impact.z) * dt * 1.6;
      circleDecal.position.x = S.impact.x; circleDecal.position.z = S.impact.z;
    }
    const pulse = .32 + .3 * Math.sin(time * 16) * (S.stateT / tele);
    sectorDecal.material.opacity = pulse + .25;
    circleDecal.traverse(o => { if (o.isMesh) o.material.opacity =
      (o.userData.baseOp != null ? o.userData.baseOp : .5) * (0.75 + pulse); });
    if (throwLine && throwLine.visible)
      throwLine.traverse(o => { if (o.isMesh) o.material.opacity =
        (o.userData.baseOp != null ? o.userData.baseOp : .5) * (0.8 + pulse); });
    if (S.stateT >= tele) strikeMove();
  }
  else if (S.state === "strike") {
    const mv = cfg.moves[S.move];
    setPose(S.move === "sweep" ? POSES.sweepHit :
            S.move === "throw" ? POSES.throwHit :
            S.move === "summon" ? POSES.summon : POSES.slamHit);
    if (S.stateT >= mv.strike) {
      if (S.move === "combo" && --S.comboLeft > 0) { startMove("combo"); }
      else {
        S.state = "recover"; S.stateT = 0;
        if (S.move === "slam" || S.move === "combo") {
          S.weakT = Math.max(S.weakT, mv.coreExpose);
          hint("核心暴露 — Switch 集火！", "switch", 2.6);
          playLullabyMotif();
          kernel.subtitle("", "砸地後門縫大開，搖籃曲的旋律彷彿在石縫裡迴響——就是現在！", 3.4);
        }
        S.move = null;
      }
    }
  }
  else if (S.state === "recover") {
    setPose(S.weakT > 0 ? POSES.stagger : POSES.recover);
    const dur = S.weakT > 0 ? Math.min(S.weakT, 2.2) : .95;
    if (S.stateT >= dur) { S.state = "chase"; S.stateT = 0; }
  }
  else if (S.state === "chase" && S.fighting) {
    setPose(POSES.chase);
    const want = Math.atan2(P.pos.x - S.pos.x, P.pos.z - S.pos.z);
    S.yaw += clamp(kernel.angleDiff(S.yaw, want), -dt * cfg.turnRate[S.phase - 1], dt * cfg.turnRate[S.phase - 1]);
    const mvName = chooseMove({ dist: distP, phase: S.phase, cds: S.cds,
      minions: S.minions.length, rand: kernel.rng() }, cfg);
    if (mvName !== "chase" && S.stateT > .35) startMove(mvName);
    else if (distP > 4.6) {
      const sp = cfg.walkSpeed[S.phase - 1];
      S.pos.x += Math.sin(S.yaw) * sp * dt;
      S.pos.z += Math.cos(S.yaw) * sp * dt;
      const lp = toLocal(S.pos), d = Math.hypot(lp.x, lp.z), maxR = cfg.arena.radius - 3.4;
      if (d > maxR) { S.pos.x = cfg.arena.x + lp.x / d * maxR; S.pos.z = cfg.arena.z + lp.z / d * maxR; }
      S.walkPhase += sp * dt / 2.6 * Math.PI;
      S.moving = Math.min(1, S.moving + dt * 4);
      if (Math.sin(S.walkPhase) > .98 && kernel.rng() < .5) kernel.SFX.step(true);
    }
  }
  B.root.position.x = S.pos.x; B.root.position.z = S.pos.z;
  if (S.state !== "dying") B.root.position.y = cfg.arena.floorY;
  B.root.rotation.y = S.yaw;
  bossCollider.x = S.pos.x; bossCollider.z = S.pos.z;
  bossCollider.enabled = S.state !== "dead";
  applyPose(dt, time);
  if (S.fighting) updateBar();
}
function updateMinions(dt, time) {
  const cfg = C(), P = kernel.P;
  S.minions.slice().forEach(mn => {
    if (mn.hp <= 0) return;
    mn.t += dt;
    const d = dist2D(P.pos, mn.pos);
    const want = Math.atan2(P.pos.x - mn.pos.x, P.pos.z - mn.pos.z);
    mn.yaw += clamp(kernel.angleDiff(mn.yaw, want), -dt * 2.4, dt * 2.4);
    let armPose = -.3;
    if (mn.state === "chase") {
      if (d < cfg.minion.range && mn.t > .6) { mn.state = "telegraph"; mn.t = 0; mn.struck = false; }
      else if (d > 1.9) {
        mn.pos.x += Math.sin(mn.yaw) * cfg.minion.speed * dt;
        mn.pos.z += Math.cos(mn.yaw) * cfg.minion.speed * dt;
        mn.phase += dt * 7;
      }
    } else if (mn.state === "telegraph") {
      armPose = -2.6;
      if (mn.t >= cfg.minion.telegraph) { mn.state = "strike"; mn.t = 0; }
    } else if (mn.state === "strike") {
      armPose = .8;
      if (!mn.struck) {
        mn.struck = true;
        if (d < cfg.minion.range + .7) bossHitPlayer(cfg.minion.dmg, mn.pos, 6);
        kernel.burst(mn.pos.clone().add(new kernel.V3(Math.sin(mn.yaw) * 1.4, .4, Math.cos(mn.yaw) * 1.4)),
          16, { cols: [0xc8b894, 0x97876c], s0: 1.5, s1: 6, g: 7, life: .7 });
      }
      if (mn.t > .85) { mn.state = "chase"; mn.t = 0; }
    }
    const sw = Math.sin(mn.phase) * .5;
    mn.build.root.userData.legL.rotation.x = sw;
    mn.build.root.userData.legR.rotation.x = -sw;
    mn.build.body.userData.armL.rotation.x = armPose + sw * .4;
    mn.build.body.userData.armR.rotation.x = armPose - sw * .4;
    mn.build.body.position.y = 1.05 + Math.abs(Math.sin(mn.phase)) * .07;
    mn.build.root.position.copy(mn.pos);
    mn.build.root.rotation.y = mn.yaw;
    mn.collider.x = mn.pos.x; mn.collider.z = mn.pos.z;
  });
}

/* ══════════ 模組註冊/初始化 ══════════ */
export function register(context) {
  kernel = context;
  kernel.enterBossArena = enterBossArena;
  kernel.exitBossArena = exitBossArena;
  kernel.updateBoss = updateBoss;
  kernel.bossTryPlayerHit = bossTryPlayerHit;
  kernel.bossGuard = bossGuard;
  kernel.bossDodge = bossDodge;
  kernel.bossCombat = false;
  kernel.bossInArena = false;
  kernel.bossState = S;
}

export async function init(context) {
  kernel = context;
  const cfg = C(), T = kernel.THREE;
  buildUI();
  A = kernel.buildBossArena();
  A.group.position.set(cfg.arena.x, cfg.arena.floorY, cfg.arena.z);
  kernel.scene.add(A.group);
  B = kernel.buildColossus();
  B.root.visible = false;
  kernel.scene.add(B.root);
  S.pos = arenaPos(0, 0, -16);
  /* 腳下支撐面＋Boss 本體動態碰撞（無穿模） */
  kernel.supportCircle(cfg.arena.x, cfg.arena.z, cfg.arena.radius + 2, cfg.arena.floorY,
    { kind: "bossarena" });
  bossCollider = { type: "circle", x: S.pos.x, z: S.pos.z, r: cfg.bodyRadius,
    y0: cfg.arena.floorY - 1, y1: cfg.arena.floorY + 9, dynamic: true, enabled: false, kind: "boss" };
  kernel.dynamicColliders.push(bossCollider); kernel.colliders.push(bossCollider);
  /* 地面預警 decal：扇形（橫掃）＋圓形（砸地）＋衝擊波環池 */
  const decalMat = () => new T.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: .5,
    blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
  sectorDecal = new T.Mesh(new T.CircleGeometry(1, 28, -cfg.moves.sweep.arc, cfg.moves.sweep.arc * 2), decalMat());
  sectorDecal.rotation.x = -Math.PI / 2; sectorDecal.visible = false; sectorDecal.renderOrder = 3;
  kernel.scene.add(sectorDecal);
  /* slam 雙圈：內圈=直擊判定（radius×.62，深紅實填）、外圈=衝擊波範圍（橙，淡）
     預警範圍與實際判定一致，不再誤導走位 */
  circleDecal = new T.Group(); circleDecal.visible = false;
  const mkDecal = (geo, color, op) => {
    const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color, transparent: true, opacity: op,
      blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.renderOrder = 3; m.userData.baseOp = op;
    circleDecal.add(m); return m;
  };
  mkDecal(new T.CircleGeometry(.62, 40), 0xff2e2e, .5);        // 直擊區
  mkDecal(new T.RingGeometry(.60, .64, 40), 0xffd9a0, .95);    // 直擊邊界亮環
  mkDecal(new T.RingGeometry(.64, 1, 44), 0xff8a34, .22);      // 衝擊波區
  mkDecal(new T.RingGeometry(.97, 1, 44), 0xffa63e, .8);       // 外緣
  kernel.scene.add(circleDecal);
  /* 門閂投擲預警線＋落點圈（group 朝向由 updateThrowLine 對齊） */
  throwLine = new T.Group(); throwLine.visible = false;
  const stripMat = new T.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: .34,
    blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
  const strip = new T.Mesh(new T.PlaneGeometry(cfg.moves.throw.radius * 2, 1), stripMat); // 預警帶寬=命中直徑（半寬=radius）
  strip.rotation.x = -Math.PI / 2; strip.renderOrder = 3; strip.userData.baseOp = .34;
  const ringMat = stripMat.clone(); ringMat.opacity = .85;
  const ring = new T.Mesh(new T.RingGeometry(1.35, 1.7, 36), ringMat);
  ring.rotation.x = -Math.PI / 2; ring.renderOrder = 3; ring.userData.baseOp = .85;
  throwLine.add(strip, ring);
  throwLine.userData = { strip, ring };
  kernel.scene.add(throwLine);
  /* 門閂投擲物本體（木閂＋銅箍＋鋼帶，程序化） */
  throwBolt = kernel.buildThrowBolt ? kernel.buildThrowBolt() : new T.Group();
  throwBolt.visible = false;
  kernel.scene.add(throwBolt);
  for (let i = 0; i < 3; i++) {
    const mesh = new T.Mesh(new T.RingGeometry(.86, 1, 44),
      new T.MeshBasicMaterial({ color: 0xffa63e, transparent: true, opacity: .7,
        blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
    mesh.rotation.x = -Math.PI / 2; mesh.visible = false; mesh.renderOrder = 3;
    kernel.scene.add(mesh);
    S.waves.push({ mesh, active: false, r: 0, center: new kernel.V3(), speed: 11, max: 14, dmg: 0, hitDone: false });
  }
  loreRecordLine();
  if (window.__floor56) window.__floor56.boss = {
    enter: enterBossArena, exit: exitBossArena, state: S,
    damage: n => damageBoss(n, null, {}),
    forceMove: name => { if (S.fighting) startMove(name); },
    setPhase: n => { if (n > S.phase) phaseChange(n); },
    setHp: n => { S.hp = n; updateBar(); },
  };
}
