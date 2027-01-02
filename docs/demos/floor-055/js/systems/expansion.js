/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 世界擴充主系統（2026-12-15）
 * 職責：擴充狀態（存檔/Buff/時鐘）、門開關、室內燈光池、五棟特色建築玩法
 *       （鍛造節奏/軍需領取與整理/訓練連擊/食堂餐點/瞭望塔標記）、
 *       釣魚小遊戲與圖鑑、冰面滑行與冰晶挑戰、探索收集結算、
 *       可控制物件（吊橋/篝火/路燈/升降台/機關門）、NPC 作息驅動。
 * 純邏輯在 expansion-logic.js；模型在 world/expansion-places.js 與
 * world/exploration.js；UI 在 ui/expansion-ui.js。
 * 匯出：updateExpansion（loop 每幀呼叫）、expansionInteractables（interaction 查詢）
 */
import {
  EXP_CFG, FISH, MEALS, combineBuffs, phaseForHour, progressOf, collectOnce,
  canClaimSupply, iceStep, onIce, doorGroups, doorLabel, doorWantOpen, iceStreakStep, interiorAt,
} from "./expansion-logic.js";
import { createMinigames } from "./minigames.js";

let kernel;
const SAVE_KEY = "sao055-expansion-v1";
let S;            // persistent state
let expT = 0;     // expansion clock (sec)
let clockH = 16.67;
let mg = null;  // minigames (systems/minigames.js)
let slideVel = { x: 0, z: 0 };
let iceSession = new Set();
let iceRespawnT = 0;
let iceStreak = null;      // 冰晶連吃 {count,at}
let iceDashUntil = 0;      // 連吃 5 顆疾走到期（expT）
let navTarget = null;      // 地圖點擊導航 {x,z,name}
let mealCdUntil = 0;
let bathCdUntil = 0;
let lightPool = [];
let uiTick = 0, cullTick = 0;
const _m4 = () => new kernel.THREE.Matrix4();
let tmpM, tmpQ, tmpE, tmpV, tmpS;

function today(nowMs = Date.now()) {   // Asia/Taipei 00:00 換日（共用算法）
  const d = new Date(nowMs + 8 * 3600e3);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}
function loadState() {
  const def = { collected: { crystal: [], badge: [], ice: [], chest: [], view: [] }, fish: {}, supplyDay: null, revealed: false, col: null };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      def.collected = { ...def.collected, ...(p.collected || {}) };
      def.fish = p.fish || {}; def.supplyDay = p.supplyDay || null; def.revealed = !!p.revealed;
      if (Number.isFinite(p.col)) def.col = p.col; // 珂爾持久化（舊存檔無此欄＝用預設值）
    }
  } catch (e) { /* 存檔損壞就用預設，不擋遊戲 */ }
  return def;
}
function save() {
  if (S && kernel?.player && Number.isFinite(kernel.player.col)) S.col = kernel.player.col; // 每次存檔同步珂爾，買武器扣款不因重整回復
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* 儲存空間不足/隱私模式：略過，不擋遊戲 */ }
}

function totals() {
  const c = kernel.xProps.collectibles;
  return {
    crystal: c.crystal.list.length, badge: c.badge.list.length, ice: c.ice.list.length,
    chest: kernel.xProps.chests.length, view: kernel.xProps.viewpoints.length,
  };
}
function progress() { return progressOf(S.collected, totals()); }
function refreshProgressUI() { kernel.xUI.setProgress(progress()); }

function addBuff(key, label, vals, sec) {
  S.buffs[key] = { ...vals, label, until: expT + sec };
}
function applyBuffs() {
  const r = combineBuffs(S.buffs, expT);
  kernel.player.atkMul = r.atk;
  kernel.player.speedMul = r.speed;
  kernel.player.stamMul = r.stam;
  return r;
}

/* ---------- 面板（軍需/食堂/地圖） ---------- */
function openSupply() {
  const p = kernel.player;
  const claim = canClaimSupply({ supplyDay: S.supplyDay, questTaken: kernel.quest.supplyTaken }, today());
  const buffs = applyBuffs();
  kernel.xUI.openSupply({
    heal: p.heal, ingot: p.ingot, col: p.col, canClaim: claim.ok,
    gearDesc: `單手劍（攻擊倍率 ×${buffs.atk.toFixed(2)}）· 回復結晶 ${p.heal} · 水晶錠 ${p.ingot}` +
      (buffs.active.length ? ` · 生效中：${buffs.active.map(b => b.label).join("、")}` : " · 無 Buff"),
    forgeLabel: S.buffs.forge && S.buffs.forge.until > expT ? "已強化" : "",
  }, {
    claim() {
      const c2 = canClaimSupply({ supplyDay: S.supplyDay, questTaken: kernel.quest.supplyTaken }, today());
      if (!c2.ok) { kernel.toast("軍需庫", "今天的份額領過了。奧黛特的帳本記得清清楚楚。", 3); return; }
      S.supplyDay = today();
      kernel.quest.supply = true; kernel.quest.supplyTaken = true;
      kernel.addBoundPremium?.(EXP_CFG.supply.heal);
      const rationCol = kernel.addCol ? kernel.addCol(EXP_CFG.supply.rationCol, { repeat: true }) : EXP_CFG.supply.rationCol;
      save();
      kernel.sfx("heal"); kernel.refreshHUD(); kernel.checkQuestReady();
      kernel.toast("軍需領取", `特級回復結晶（綁定）×${EXP_CFG.supply.heal} ＋ 乾糧折現 ${rationCol.toLocaleString("en-US")} 珂爾 · 已登記（綁定結晶不可賣/不可帶出）`, 3.4);
      openSupply();
    },
    gear() {
      p.stamina = 100;
      kernel.sfx("chime");
      kernel.toast("裝備整理完成", `劍刃擦亮、結晶歸位。耐力全滿，攻擊倍率 ×${applyBuffs().atk.toFixed(2)}。`, 3.2);
    },
    repair() {
      if (p.col < 2000) return;
      p.col -= 2000; save();
      addBuff("repair", "研磨鋒利 攻擊+6%", { atk: 1.06 }, 150);
      kernel.sfx("dummy"); kernel.refreshHUD(); applyBuffs();
      kernel.toast("修理完成", "過火研磨，攻擊 +6%（150 秒）。", 3);
      openSupply();
    },
    map: () => openMap(),
  });
}
function openDiner() {
  kernel.xUI.openDiner({
    col: kernel.player.col, meals: MEALS,
    cdLeft: Math.max(0, Math.ceil(mealCdUntil - expT)),
  }, {
    eat(m) {
      if (kernel.player.col < m.col || expT < mealCdUntil) return;
      kernel.player.col -= m.col; save();
      mealCdUntil = expT + EXP_CFG.diner.mealCdSec;
      addBuff("meal", `${m.name}`, m.buff, m.sec);
      if (m.heal) kernel.player.hp = Math.min(kernel.player.maxHp, kernel.player.hp + m.heal);
      kernel.sfx("heal"); kernel.refreshHUD(); applyBuffs();
      kernel.toast(`上菜 · ${m.name}`, `${m.desc}　艾瑪：吃飽才有力氣上帕尼。`, 3.8);
      openDiner();
    },
  });
}
function openMap() {
  const p = progress();
  const dots = [];
  if (S.revealed) {
    const cols = { crystal: "#7fd4f8", badge: "#ff8a7a", ice: "#cfeefc" };
    for (const kind of ["crystal", "badge", "ice"])
      for (const it of kernel.xProps.collectibles[kind].list)
        dots.push({ x: it.x, z: it.z, color: cols[kind], got: S.collected[kind].includes(it.id) });
  }
  kernel.xUI.openMap({
    progress: p, dots, nav: navTarget,
    buildings: (kernel.xInteriors || []).map(it => ({
      name: it.name, x: it.x, z: it.z, w: it.w, d: it.d, hw: it.hw, hd: it.hd, ry: it.ry || 0 })),
    onNavigate(best) {
      navTarget = best;
      kernel.closePanels();
      kernel.sfx("chime");
      kernel.toast("導航標記 · " + best.name, "跟著畫面上方的方向與距離走，到達自動清除。", 3);
    },
    views: kernel.xProps.viewpoints.map(v => ({ ...v, got: S.collected.view.includes(v.id) })),
    chests: kernel.xProps.chests.map(c => ({ ...c, got: S.collected.chest.includes(c.id) })),
    player: { x: kernel.player.pos.x, z: kernel.player.pos.z, yaw: kernel.player.yaw },
    fish: FISH.map(f => ({ ...f, count: S.fish[f.id] || 0 })),
  });
}

/* ---------- 互動清單（interaction.js 查詢） ---------- */
function expansionInteractables() {
  const P = kernel.xPlaces, list = [];
  const add = (x, z, y, r, label, fn) => list.push({ x, z, y, r, label, fn });
  add(-30.6, 16.2, 0, 3.2, "鍛造鋪 · 打鐵節奏小遊戲", () => mg.startForge());
  add(-26.4, 18.2, 0, 3.2, "鍛造鋪武器架 · 購買武器", () => kernel.openWeaponShop?.());
  add(30.2, 18.6, 0, 2.4, "軍需庫 · 領補給 / 整理裝備", openSupply);
  add(-7.7, 31.6, 0, 3.2, "鐵砧食堂 · 點餐（限時 Buff）", openDiner);
  add(30.5, -3.4, 0, 3.4, mg?.type() === "training" ? "訓練挑戰進行中……" : "訓練場 · 30 秒木樁連擊挑戰",
    () => { if (!mg.active()) mg.startTraining(); });
  const v = P.tower.vista;
  add(v.x, v.z, v.y, 3.6, "瞭望塔 · 登高望遠（標記探索點）", () => vista("tower", true));
  add(P.pond.spot.x, P.pond.spot.z, P.pond.spot.y, 3.2, "釣魚池 · 拋竿釣魚", () => { if (!mg.active()) mg.startFishing(); });
  add(P.lake.sign.x, P.lake.sign.z, 0, 3.6, mg?.type() === "ice" ? "冰晶挑戰進行中……" : "凍結之湖 · 冰晶挑戰（45 秒）",
    () => { if (!mg.active()) mg.startIceChallenge(); });
  const db = P.drawbridge;
  add(db.lever.x, db.lever.z, 0, 3.2, db.target > 0.5 ? "吊橋絞盤 · 升起吊橋" : "吊橋絞盤 · 放下吊橋", () => {
    db.target = db.target > 0.5 ? 0 : 1;
    kernel.sfx("gate"); kernel.shake = Math.max(kernel.shake, 0.16);
    kernel.toast("水渠吊橋", db.target ? "吊橋緩緩放下，水渠兩岸通了。" : "吊橋升起——想過渠就繞路，或跳過去。", 2.8);
  });
  const cf = P.campfire;
  add(cf.x, cf.z, 0, 3.4, cf.on ? "篝火 · 熄滅（靠近可回復）" : "篝火 · 點燃", () => {
    cf.on = !cf.on;
    kernel.sfx(cf.on ? "heal" : "step");
    kernel.toast("雪原篝火", cf.on ? "火光在雪原邊亮起，靠近能慢慢回復。" : "篝火熄了，冷風立刻灌回來。", 2.8);
  });
  const lp = P.lamps;
  add(lp.lever.x, lp.lever.z, 0, 3.2, lp.on ? "廣場路燈 · 熄燈" : "廣場路燈 · 點燈", () => {
    lp.on = !lp.on;
    kernel.sfx("chime");
    kernel.toast("廣場路燈", lp.on ? "四盞路燈亮起，鋼鐵之城的夜有了邊界。" : "路燈熄了，廣場只剩轉移門的冷光。", 2.8);
  });
  const lift = P.lift;
  const pp0 = kernel.player.pos;
  const onLift = Math.abs(pp0.x - lift.x) < 1.45 && Math.abs(pp0.z - lift.z) < 1.5 &&
    Math.abs(pp0.y - (lift.y + 0.24)) < 0.85;
  const liftFn = () => {
    const p = kernel.player.pos;
    const aboard = Math.abs(p.x - lift.x) < 1.45 && Math.abs(p.z - lift.z) < 1.5 &&
      Math.abs(p.y - (lift.y + 0.24)) < 0.85;
    kernel.sfx("gate");
    if (aboard) { /* 站在台上才搭乘上下 */
      lift.targetY = lift.y > 3 ? 0.12 : lift.topY;
      kernel.toast("東牆升降台", lift.targetY > 3 ?
        "升降台上行——站穩，頂站接城牆巡邏道。" : "升降台下行，回到地面。", 2.6);
    } else { /* 人不在台上：先把台叫到自己這一層，不空車跑掉 */
      lift.targetY = p.y > 3 ? lift.topY : 0.12;
      kernel.toast("東牆升降台", "絞盤轉動，升降台往你這一層來——站上台面再按 E 搭乘。", 2.8);
    }
  };
  add(lift.x - 1.6, lift.z, 0, 3.6,
    onLift ? "升降台 · 上城牆（站穩）" : (lift.y > 3 ? "升降台 · 叫台下來" : "升降台 · 站上台面按 E 上城牆"), liftFn);
  add(lift.x, lift.z, lift.topY + 0.24, 3.6,
    onLift ? "升降台 · 回地面（站穩）" : (lift.y > 3 ? "升降台 · 站上台面按 E 回地面" : "升降台 · 叫台上來"), liftFn);
  add(37.0, -31.6, 0, 3.0, /* fix29b 兵營東擴，機關點隨武器架 */ kernel.xSecretDoor?.target > 0.5 ? "武器架機關 · 關閉密門" : "武器架機關 · 有什麼在動……", () => {
    const sd = kernel.xSecretDoor;
    sd.target = sd.target > 0.5 ? 0 : 1;
    kernel.sfx("gate"); kernel.shake = Math.max(kernel.shake, 0.2);
    kernel.toast("機關門", sd.target ? "武器架後傳來石牆滑動聲——兵營北牆開了一道密門。" : "密門緩緩合上，牆面恢復原狀。", 3.4);
  });
  add(-36.5, -10, 0, 3.6, "浴場 · 泡湯回復", () => {
    if (expT < bathCdUntil) { kernel.toast("浴場", "剛泡過，皮膚都皺了。稍後再來。", 2.6); return; }
    bathCdUntil = expT + 90;
    kernel.player.hp = kernel.player.maxHp; kernel.player.stamina = 100;
    kernel.sfx("heal"); kernel.refreshHUD();
    kernel.burst(-36.5, 1.6, -10, 30, 0xbfe6fa, 1.6, 2.4);
    kernel.toast("泡湯完成", "HP 與耐力全滿。悠里說得對，雪原回來先泡湯。", 3.2);
  });
  kernel.xProps.chests.forEach(c => {
    if (c.opened) return;
    if (c.id === "vault" && !(kernel.xSecretDoor?.open > 0.6)) return; // 密門未開不可隔牆開箱
    add(c.x, c.z, c.y, 3.0, `開啟${c.name}`, () => openChest(c));
  });
  kernel.xProps.viewpoints.forEach(vp => {
    if (vp.id !== "tower") add(vp.x, vp.z, vp.y, 3.4, `觀景點 · ${vp.name}`, () => vista(vp.id, false));
  });
  /* 門互動（2026-12-16）：雙扇合併為一組，半徑門檻 1.6m；室內標籤改
     「關門 / 離開」，室外「開門進入/關上」。手動切換以 hold 壓過靠近
     自動開（關 5 秒/開 6 秒），到期回復自動。door:true 為邊界點，
     interaction.js 跳過室內外一致檢查（門心在 footprint 邊緣）。 */
  const pp = kernel.player.pos;
  const pIn = kernel.xInteriors ? interiorAt(kernel.xInteriors, pp.x, pp.z, pp.y) : null;
  for (const g of doorGroups(kernel.xDoors || [])) {
    const inside = !!pIn && ((pIn.doorX !== undefined &&
      Math.hypot(pIn.doorX - g.x, pIn.doorZ - g.z) < 1.0) ||
      interiorAt(kernel.xInteriors, g.x, g.z, g.y) === pIn);
    const open = g.doors.some(d => d.target > 0.5 || d.open > 0.55);
    list.push({
      x: g.x, z: g.z, y: g.y, r: EXP_CFG.interact.doorR, door: true,
      label: doorLabel(g.name, inside, open),
      fn: () => {
        const wantOpen = !g.doors.some(d => d.target > 0.5 || d.open > 0.55);
        for (const d of g.doors) { d.holdOpen = wantOpen; d.holdT = wantOpen ? 6 : 5; }
        kernel.sfx("step");
      },
    });
  }
  return list;
}

function vista(id, openMapAfter) {
  const vp = kernel.xProps.viewpoints.find(v => v.id === id);
  const first = collectOnce(S.collected, "view", id);
  if (id === "tower") S.revealed = true;
  save(); refreshProgressUI();
  kernel.sfx("chime");
  kernel.burst(vp.x, vp.y + 2, vp.z, 30, 0xffd98a, 2.6, 2.4);
  kernel.toast(`觀景點 · ${vp.name}${first ? "（新發現）" : ""}`, vp.desc, 4.2);
  if (first) kernel.gainRep(1, 0);
  if (openMapAfter) setTimeout(openMap, 650);
}
function openChest(c) {
  c.opened = true;
  const first = collectOnce(S.collected, "chest", c.id);
  if (first) {
    if (kernel.addCol) kernel.addCol(c.col); else kernel.player.col += c.col;
    if (c.heal) kernel.addBoundPremium?.(c.heal);
    if (c.ingot) kernel.player.ingot += c.ingot;
  }
  save(); refreshProgressUI(); kernel.refreshHUD();
  kernel.sfx("chime");
  kernel.burst(c.x, c.y + 1.2, c.z, 42, 0xffd98a, 3.4, 3);
  kernel.toast(`開啟${c.name}`,
    first ? `${c.col.toLocaleString("en-US")} 珂爾${c.heal ? ` · 特級回復結晶（綁定）×${c.heal}` : ""}${c.ingot ? ` · 水晶錠 ×${c.ingot}` : ""}`
      : "空的——寶物已經拿過了。", 4);
}

/* ---------- 每幀更新 ---------- */
function updateDoors(dt) {
  const actors = [{ x: kernel.player.pos.x, z: kernel.player.pos.z, y: kernel.player.pos.y, isPlayer: true },
    ...kernel.npcs.map(n => ({ x: n.x, z: n.z, y: n.y }))];
  for (const d of kernel.xDoors) {
    if (d.holdT > 0) d.holdT = Math.max(0, d.holdT - dt); /* 手動開關 hold 倒數 */
    const want = doorWantOpen(d, actors) ? 1 : 0;
    if (want !== d.target) {
      d.target = want;
      if (Math.hypot(kernel.player.pos.x - d.x, kernel.player.pos.z - d.z) < 9) kernel.sfx("step");
    }
    d.open += (d.target - d.open) * Math.min(1, dt * 3.4);
    if (Math.abs(d.target - d.open) < 0.003) d.open = d.target;
    if (d.kind === "swing") d.pivot.rotation.y = d.baseRy + d.open * d.swing;
    else if (d.kind === "slide") for (const leaf of d.leaves) {
      const nx = leaf.closedX + leaf.dir * d.slide * d.open;
      leaf.mesh.position.x = nx; leaf.band.position.x = nx;
    }
    d.col.off = d.open > 0.55;
  }
  const sd = kernel.xSecretDoor;
  if (sd) {
    sd.open += (sd.target - sd.open) * Math.min(1, dt * 2.2);
    sd.panel.position.x = sd.closedX + sd.open * 1.52;
    sd.col.off = sd.open > 0.6;
  }
}

function updateInteriorLights() {
  const p = kernel.player.pos;
  const sorted = kernel.xInteriors
    .map(it => ({ it, d: Math.hypot(it.x - p.x, it.z - p.z) }))
    .filter(o => o.d < 20).sort((a, b) => a.d - b.d).slice(0, 3);
  lightPool.forEach((light, i) => {
    const o = sorted[i];
    if (!o) { light.intensity = 0; return; }
    light.position.set(o.it.x, Math.min(o.it.h - 1.4, 4.6), o.it.z);
    const inside = interiorAt([o.it], p.x, p.z, p.y) === o.it;
    /* 壁燈 #FFC98A 強度 1.3（本層光照尺度 ×35.4≈46）距離 9m（init 設定） */
    light.intensity = 1.3 * 35.4 * (inside ? 1 : 0.45) * (0.55 + kernel.nightT * 0.75);
  });
}

function updateCollectibles(t, dt) {
  const p = kernel.player.pos;
  for (const kind of ["crystal", "badge", "ice"]) {
    const { list, mesh, label } = kernel.xProps.collectibles[kind];
    list.forEach((it, i) => {
      const got = kind === "ice" ? iceSession.has(it.id) : S.collected[kind].includes(it.id);
      const bob = Math.sin(t * 2.2 + i * 1.7) * 0.14;
      tmpE.set(0, t * 1.9 + i, 0); tmpQ.setFromEuler(tmpE);
      tmpV.set(it.x, it.y + bob, it.z);
      const sc = got ? 0.0001 : 1;
      tmpS.set(sc, sc, sc);
      tmpM.compose(tmpV, tmpQ, tmpS);
      mesh.setMatrixAt(i, tmpM);
      if (!got && kernel.started) {
        const d = Math.hypot(p.x - it.x, p.y + 1.1 - it.y, p.z - it.z);
        if (d < 1.45) {
          if (kind === "ice") {
            iceSession.add(it.id);
            const firstAll = collectOnce(S.collected, "ice", it.id);
            if (S.collected.ice.length >= 10 && firstAll) {
              const iceAllCol = kernel.addCol ? kernel.addCol(2200) : 2200;
              kernel.toast("冰晶全收集！", `凍結之湖的冰晶集齊了，獎勵 ${iceAllCol.toLocaleString("en-US")} 珂爾。冰晶會慢慢重新凝結。`, 4);
              kernel.refreshHUD();
            } else kernel.toast("冰晶", `滑行收集 ${iceSession.size} / 10`, 1.8);
            if (iceSession.size >= 10 && mg.type() === "ice") mg.finishIce(false);
            if (iceSession.size >= 10) iceRespawnT = 75;
            /* 冰晶賽道：連吃 5 顆觸發冰面疾走 + 冰裂音 */
            iceStreak = iceStreakStep(iceStreak, expT);
            if (iceStreak.triggered) {
              iceDashUntil = expT + EXP_CFG.ice.dashSec;
              addBuff("iceDash", "冰面疾走", { speed: 1.3 }, EXP_CFG.ice.dashSec);
              applyBuffs();
              kernel.sfx("iceCrack");
              kernel.burst(p.x, 0.5, p.z, 42, 0xd8f0fc, 4.2, 2.2);
              kernel.toast("冰面疾走！", `連吃 ${EXP_CFG.ice.streakNeed} 顆冰晶——冰面加速 ${EXP_CFG.ice.dashSec} 秒，冰層在腳下裂響。`, 3);
            } else if (iceStreak.count >= 2) {
              kernel.toast("冰晶連吃", `連吃 ×${iceStreak.count}（${EXP_CFG.ice.streakNeed} 顆觸發疾走）`, 1.4);
            }
          } else {
            collectOnce(S.collected, kind, it.id);
            const pr = progress();
            kernel.toast(label, `收集進度 ${pr[kind].got} / ${pr[kind].total}　·　探索總進度 ${pr.all.pct}%`, 2.6);
          }
          kernel.sfx("chime");
          kernel.burst(it.x, it.y, it.z, 22, kind === "badge" ? 0xffb0a0 : 0x9fd4f0, 2.6, 2.4);
          save(); refreshProgressUI();
        }
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
  }
  // light pillars pulse; hide discovered viewpoints' pillars
  const pil = kernel.xProps.pillars;
  pil.spots.forEach((s, i) => {
    const done = s.kind === "view" ? S.collected.view.includes(s.id) : S.collected.chest.includes(s.id);
    const sc = done ? 0.0001 : 1 + Math.sin(t * 2 + i * 1.3) * 0.16;
    tmpE.set(0, 0, 0); tmpQ.setFromEuler(tmpE);
    tmpV.set(s.x, s.y, s.z); tmpS.set(sc, 1, sc);
    tmpM.compose(tmpV, tmpQ, tmpS);
    pil.mesh.setMatrixAt(i, tmpM);
  });
  pil.mesh.instanceMatrix.needsUpdate = true;
  pil.mat.opacity = 0.13 + kernel.nightT * 0.13 + Math.sin(t * 1.7) * 0.03;
}

function updatePlaces(t, dt) {
  const P = kernel.xPlaces, p = kernel.player;
  // water / ice shaders + koi
  P.pond.water.material.uniforms.uTime.value = t;
  P.pond.water.material.uniforms.uNight.value = kernel.nightT;
  if (P.lake.ice.material.uniforms) {
    P.lake.ice.material.uniforms.uTime.value = t;
    P.lake.ice.material.uniforms.uNight.value = kernel.nightT;
  } else if (P.lake.ice.material.emissiveIntensity !== undefined) {
    P.lake.ice.material.emissiveIntensity = 0.05 + kernel.nightT * 0.04; // 規格 0.05，夜間微亮
  }
  if (Math.hypot(p.pos.x - P.pond.x, p.pos.z - P.pond.z) < 62) {
    for (const f of P.pond.fish) {
      const a = f.ph + t * f.sp;
      f.g.position.x = P.pond.x + Math.cos(a) * f.r;
      f.g.position.z = P.pond.z + Math.sin(a) * f.r;
      f.g.rotation.y = -a + (f.sp > 0 ? 0 : Math.PI);
      f.tail.rotation.y = Math.sin(t * 7 + f.ph * 9) * 0.55;
    }
  }
  P.sparkles.mat.opacity = 0.45 + kernel.nightT * 0.45 + Math.sin(t * 2.3) * 0.16;
  P.sparkles.pts.rotation.y = t * 0.008;
  // drawbridge
  const db = P.drawbridge;
  db.open += (db.target - db.open) * Math.min(1, dt * 1.8);
  db.pivot.rotation.z = (1 - db.open) * 1.22;
  db.deck.h = db.open > 0.72 ? 0.62 : -5;
  // campfire
  const cf = P.campfire;
  cf.flames.visible = cf.on;
  if (kernel.flameSet) kernel.flameSet(cf.flames.userData.flameId, cf.on ? 1.45 : 0.001, cf.on);
  if (cf.on) {
    cf.light.intensity = 34 + Math.sin(t * 13) * 8 + kernel.nightT * 22;
    if (Math.hypot(p.pos.x - cf.x, p.pos.z - cf.z) < 3.6 && p.hp > 0 && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + dt * 300);
      if ((uiTick % 30) === 0) kernel.refreshHUD();
    }
  } else cf.light.intensity = 0;
  // lamps
  const lp = P.lamps;
  lp.glowMat.emissiveIntensity = lp.on ? 1.7 + kernel.nightT * 1.9 : 0.06;
  lp.light.intensity = lp.on ? 12 + kernel.nightT * 42 : 0;
  // lift
  const lift = P.lift;
  if (Math.abs(lift.y - lift.targetY) > 0.01) {
    const dy = Math.sign(lift.targetY - lift.y) * Math.min(Math.abs(lift.targetY - lift.y), dt * 1.7);
    const onPlat = Math.abs(p.pos.x - lift.x) < 1.45 && Math.abs(p.pos.z - lift.z) < 1.5 &&
      Math.abs(p.pos.y - (lift.y + 0.24)) < 0.85;
    lift.y += dy;
    lift.plat.position.y = lift.y;
    lift.deck.h = lift.y + 0.24;
    if (onPlat) { p.pos.y = lift.y + 0.24; p.vel.y = 0; p.grounded = true;
      /* 移動中欄杆範圍：夾在台面內不滑落（跳躍離台不受限） */
      if (p.vel.y <= 0) {
        p.pos.x = Math.min(lift.x + 0.95, Math.max(lift.x - 0.95, p.pos.x));
        p.pos.z = Math.min(lift.z + 1.0, Math.max(lift.z - 1.0, p.pos.z));
      } }
  }
  // chests lid animation
  for (const c of kernel.xProps.chests) {
    if (c.opened && c.openT < 1) {
      c.openT = Math.min(1, c.openT + dt * 2.4);
      c.lidPivot.rotation.x = -c.openT * 1.85;
      c.glow.material.opacity = c.openT * 0.85;
    }
  }
  mg.updateSplash(dt);
  // ice respawn
  if (iceRespawnT > 0) {
    iceRespawnT -= dt;
    if (iceRespawnT <= 0 && mg.type() !== "ice") iceSession = new Set();
  }
}

function updateIceSlide(dt) {
  const p = kernel.player, lake = kernel.xPlaces.lake;
  const on = onIce(p.pos.x, p.pos.z, lake) && p.grounded && kernel.started &&
    !kernel.dlgNPC && !kernel.panelOpen;
  if (!on) { slideVel = { x: p.vel.x, z: p.vel.z }; return; }
  let ix = 0, iz = 0;
  if (kernel.keys.KeyW || kernel.keys.ArrowUp) iz += 1;
  if (kernel.keys.KeyS || kernel.keys.ArrowDown) iz -= 1;
  if (kernel.keys.KeyD || kernel.keys.ArrowRight) ix += 1;
  if (kernel.keys.KeyA || kernel.keys.ArrowLeft) ix -= 1;
  ix += kernel.joyVec.x; iz -= kernel.joyVec.y;
  const fx = Math.sin(kernel.camYaw), fz = Math.cos(kernel.camYaw);
  const rx = -Math.cos(kernel.camYaw), rz = Math.sin(kernel.camYaw);
  const wx = fx * iz + rx * ix, wz = fz * iz + rz * ix;
  const mag = Math.hypot(wx, wz);
  const dashing = expT < iceDashUntil;
  const targetSp = (p.sprinting ? 11.5 : 7.6) * (dashing ? EXP_CFG.ice.dashMul : 1);
  const input = mag > 0.12
    ? { x: wx / Math.max(1, mag) * targetSp, z: wz / Math.max(1, mag) * targetSp }
    : { x: 0, z: 0 };
  slideVel = iceStep(slideVel, input, dt, dashing ? { ...EXP_CFG.ice, maxSlide: 17.5 } : EXP_CFG.ice);
  p.vel.x = slideVel.x; p.vel.z = slideVel.z;
  const sp = Math.hypot(slideVel.x, slideVel.z);
  if (sp > 3.2 && mag <= 0.12) p.yaw = kernel.angLerp(p.yaw, Math.atan2(slideVel.x, slideVel.z), dt * 2.4);
  if (sp > 6 && Math.random() < (dashing ? 0.8 : 0.35))
    kernel.burst(p.pos.x, 0.3, p.pos.z, dashing ? 4 : 2, 0xd8f0fc, 1.6, 1.0);
}

function updateClock(dt) {
  /* 與天空/HUD 同一時鐘：skyHour 存在就以它為準（夜間截圖燈光與時間一致） */
  if (Number.isFinite(kernel.skyHour)) {
    clockH = kernel.skyHour;
    return phaseForHour(clockH);
  }
  if (kernel.nightT > 0.5) {
    if (clockH < 22 || clockH >= 29) clockH = 22.5;
    clockH = Math.min(23.6, clockH + dt / 30);
  } else {
    if (clockH >= 22) clockH = 7.2;
    clockH = Math.min(21.9, clockH + dt / 30);   // 黃昏停留，等玩家切夜
  }
  return phaseForHour(clockH);
}

function updateExpansion(t, dt) {
  expT += dt;
  const phase = updateClock(dt);
  // NPC 作息（對話中交回原 updateNPC 由 wrap 處理）
  kernel.xPhase = phase;
  kernel.xClockH = clockH;
  updateDoors(dt);
  updatePlaces(t, dt);
  updateCollectibles(t, dt);
  updateIceSlide(dt);
  if ((uiTick++ % 20) === 0) {
    const r = applyBuffs();
    kernel.xUI.setBuffs(r.active);
    updateInteriorLights();
    kernel.insideBuilding = kernel.xInteriors
      ? interiorAt(kernel.xInteriors, kernel.player.pos.x, kernel.player.pos.z, kernel.player.pos.y) : null;
    if (navTarget) {
      const dx = navTarget.x - kernel.player.pos.x, dz = navTarget.z - kernel.player.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 3.2) {
        kernel.toast("到達 · " + navTarget.name, "", 2.2);
        navTarget = null; kernel.xUI.setNav(null);
      } else {
        const rel = kernel.camYaw - Math.atan2(dx, dz); // 螢幕右方為正
        const arrows = ["⬆", "⬈", "➡", "⬊", "⬇", "⬋", "⬅", "⬉"];
        const ai = ((Math.round(rel / (Math.PI / 4)) % 8) + 8) % 8;
        kernel.xUI.setNav(`${arrows[ai]} ${navTarget.name}　${Math.round(dist)}m`);
      }
    }
  }
  if ((cullTick++ % 30) === 0) {
    const p = kernel.player.pos;
    for (const c of kernel.xProps.chests)
      c.g.visible = Math.hypot(c.x - p.x, c.z - p.z) < 78;
    kernel.xPlaces.pond.fish.forEach(f => f.g.visible =
      Math.hypot(p.x + 26, p.z + 13) < 70);
    kernel.xPlaces.sparkles.pts.visible =
      Math.hypot(p.x + 26, p.z + 13) < 95 || Math.hypot(p.x + 68, p.z - 27) < 95 ||
      Math.hypot(p.x + 43, p.z - 28) < 95;
  }
  mg.update(dt);
  if (window.__game && !window.__game.expansion) {
    window.__game.expansion = {
      state: () => ({
        clockH, phase: kernel.xPhase, progress: progress(), fish: { ...S.fish },
        inside: kernel.insideBuilding ? kernel.insideBuilding.name : null,
        nav: navTarget, iceStreak: iceStreak ? iceStreak.count : 0, iceDash: expT < iceDashUntil,
        buffs: applyBuffs(), game: mg.type(),
        doors: kernel.xDoors.map(d => ({ name: d.name, open: +d.open.toFixed(2) })),
        schedule: kernel.npcs.filter(n => kernel.xSchedule.managed.has(n.def.id))
          .map(n => ({ id: n.def.id, ...kernel.xSchedule.stateOf(n.def.id), x: +n.x.toFixed(1), z: +n.z.toFixed(1), y: +n.y.toFixed(1) })),
      }),
      openMap, startForge: () => mg.startForge(), startFishing: () => mg.startFishing(),
      startTraining: () => mg.startTraining(), startIceChallenge: () => mg.startIceChallenge(),
      setClock(h) { clockH = h; },
      press: () => mg.timingPress(),
    };
  }
}

export function register(context) {
  kernel = context;
  kernel.updateExpansion = updateExpansion;
  kernel.persistCol = () => { if (S) save(); }; // 供 weapon-shop 買武器後同步扣款
  kernel.expansionInteractables = expansionInteractables;
}

export async function init(context) {
  kernel = context;
  S = loadState();
  if (Number.isFinite(S.col)) kernel.player.col = S.col; // 還原持久化珂爾
  S.buffs = {};
  tmpM = _m4(); tmpQ = new kernel.THREE.Quaternion();
  tmpE = new kernel.THREE.Euler(); tmpV = new kernel.V3(); tmpS = new kernel.V3(1, 1, 1);
  kernel.player.atkMul = 1; kernel.player.speedMul = 1; kernel.player.stamMul = 1;
  // 已開過的寶箱直接呈現開啟狀態
  for (const c of kernel.xProps.chests) {
    if (S.collected.chest.includes(c.id)) {
      c.opened = true; c.openT = 1; c.lidPivot.rotation.x = -1.85; c.glow.material.opacity = 0.85;
    }
  }
  // 室內燈光池（3 盞，分配給最近建築）
  for (let i = 0; i < 3; i++) {
    const l = new kernel.THREE.PointLight(0xffc98a, 0, 9, 1.75); // 壁燈 #FFC98A 距離 9m
    kernel.scene.add(l); lightPool.push(l);
  }
  mg = createMinigames({
    kernel, addBuff, applyBuffs, save,
    state: () => S, now: () => expT,
    iceSession: () => iceSession, resetIce: () => { iceSession = new Set(); },
  });
  kernel.xMinigame = mg; /* fix29 Esc 強制取消用 */
  mg.initProps();
  // NPC 作息 wrap：作息 NPC 由 schedule 驅動，對話時交回原邏輯
  const origUpdateNPC = kernel.updateNPC;
  kernel.updateNPC = function (n, t, dt) {
    if (kernel.xSchedule.managed.has(n.def.id) && kernel.dlgNPC !== n && kernel.started) {
      kernel.xSchedule.update(n, t, dt, kernel.xPhase || "day");
    } else origUpdateNPC(n, t, dt);
  };
  // 訓練連擊計數 wrap
  const origApplyHit = kernel.applyHit;
  kernel.applyHit = function () {
    const before = kernel.dummies.map(d => d.wob);
    const r = origApplyHit();
    mg.countDummy(before);
    return r;
  };
  // 鍵盤：M 地圖；小遊戲 E/Space/Esc（capture 攔截，不穿透原輸入）
  document.addEventListener("keydown", e => {
    const t = (e.target && e.target.tagName) ? e.target : document.activeElement;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
    if (mg.active() && (mg.type() === "forge" || mg.type() === "fishing")) {
      if (e.code === "KeyE" || e.code === "Space" || e.code === "Enter") {
        e.preventDefault(); e.stopPropagation(); if (!e.repeat) mg.timingPress();
      } else if (e.code === "Escape") {
        e.preventDefault(); e.stopPropagation();
        mg.cancel();
        kernel.toast("小遊戲取消", "", 1.6);
      }
      return;
    }
    if (mg.active() && e.code === "Escape") {
      e.preventDefault(); e.stopPropagation();
      mg.cancel();
      return;
    }
    if (e.code === "KeyM" && !e.repeat && kernel.started && !kernel.dlgNPC) {
      if (kernel.panelOpen === "panelMap") kernel.closePanels();
      else openMap();
    }
  }, true);
  document.addEventListener("keyup", e => {
    if (e.code === "KeyE" || e.code === "Space" || e.code === "Enter") mg.timingRelease();
  }, true);
  kernel.xUI.btnMap.addEventListener("click", () => {
    kernel.initAudio();
    if (kernel.panelOpen === "panelMap") kernel.closePanels(); else openMap();
  });
  refreshProgressUI();
  applyBuffs();
}
