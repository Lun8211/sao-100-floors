/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 世界擴充純邏輯（無 DOM / Three 依賴）
 * 職責：小遊戲計分、釣魚魚種、Buff 疊加、NPC 作息時段、收集進度、
 *       軍需領取防重複、冰面滑行物理、門開關判定。全部純函數，
 *       可在 Node 直接 import 做邏輯測試（tests-expansion-055.mjs）。
 * 數值集中於 EXP_CFG，改平衡只改這裡。
 */

export { snowFogAt } from "../utils/fog.js";

export const EXP_CFG = {
  forge: { strikes: 5, perfect: 0.06, good: 0.16, buffSec: 180, mulPerfect: 1.28, mulGood: 1.16, mulOk: 1.08, comboNeed: 3, comboBonus: 30 },
  training: { sec: 30, rewardCol: 600, buffSec: 150, mul: 1.1 },
  diner: { mealCdSec: 60 },
  fishing: { biteMin: 2.2, biteMax: 6.0, biteWindow: 1.15, reelRate: 0.85, tensionUp: 0.5, tensionDown: 0.95, tensionSafe: 0.86 },
  ice: { accel: 1.35, friction: 0.22, maxSlide: 12.5, streakNeed: 5, streakWindow: 7, dashSec: 6, dashMul: 1.42 },
  supply: { heal: 2, rationCol: 1500 },
  door: { openDist: 2.9, npcDist: 3.4 },
  /* 互動高度門檻 |Δy|<1.8（嚴格小於，隔樓層不觸發）；門互動半徑 1.6m */
  interact: { maxDy: 1.8, doorR: 1.6 },
};

/* ---------- 時機條計分（鍛造敲擊 / 釣魚收竿共用） ----------
 * pos 0..1 為指針位置，target 為目標中心；回傳 {grade, score} */
export function timingHit(pos, target = 0.5, cfg = EXP_CFG.forge) {
  const d = Math.abs(pos - target);
  if (d <= cfg.perfect) return { grade: "perfect", score: 100 };
  if (d <= cfg.good) return { grade: "good", score: 65 };
  if (d <= cfg.good * 2.1) return { grade: "ok", score: 30 };
  return { grade: "miss", score: 0 };
}

/** 鍛造結算：scores 陣列 -> {total, avg, mul, label}；連續 3 擊判定加分 */
export function forgeResult(scores, cfg = EXP_CFG.forge) {
  const combo = forgeCombo(scores, cfg);
  const total = scores.reduce((a, b) => a + b, 0) + (combo.triggered ? cfg.comboBonus : 0);
  const avg = scores.length ? total / scores.length : 0;
  const mul = avg >= 82 ? cfg.mulPerfect : avg >= 52 ? cfg.mulGood : avg >= 26 ? cfg.mulOk : 1;
  const label = avg >= 82 ? "大師級淬火" : avg >= 52 ? "鋒利強化" : avg >= 26 ? "勉強過火" : "火候不足";
  return { total, avg, mul, label, comboBest: combo.best, comboTriggered: combo.triggered };
}

/** 訓練場結算：hits 命中數、bestCombo 連段峰值 -> 獎勵 */
export function trainingResult(hits, bestCombo, cfg = EXP_CFG.training) {
  const score = hits * 100 + Math.max(0, bestCombo - 3) * 60;
  const rank = hits >= 26 ? "S" : hits >= 19 ? "A" : hits >= 12 ? "B" : hits >= 6 ? "C" : "D";
  const col = Math.min(cfg.rewardCol, Math.round(cfg.rewardCol * (0.35 + hits / 26) / 100) * 100);
  return { score, rank, col: hits >= 6 ? col : 0, buff: hits >= 12 };
}

/* ---------- 釣魚 ---------- */
export const FISH = [
  { id: "trout",  name: "雪原鱒",     rarity: 0, weight: 34, col: 105,  desc: "西山融雪養大的鱒魚，肉質緊實。" },
  { id: "carp",   name: "鋼鱗鯉",     rarity: 0, weight: 30, col: 95,  desc: "鱗片硬得像重鍛鋼，布洛克說能當磨刀石。" },
  { id: "koi",    name: "水晶錦鯉",   rarity: 1, weight: 16, col: 400, desc: "鱗色如水晶柱的冷光，圈內貴婦的最愛。" },
  { id: "eel",    name: "月光鰻",     rarity: 1, weight: 12, col: 338, desc: "只在夜裡咬鉤，身體會發出淡淡銀光。" },
  { id: "bone",   name: "凍骨幼魚",   rarity: 2, weight: 6,  col: 850, desc: "骨骼外露的怪魚……跟雪原的凍骨有親戚關係？" },
  { id: "wyrm",   name: "白龍鬚魚",   rarity: 3, weight: 2,  col: 3000, desc: "鬚如龍鬚，傳說沾過白龍的氣息。釣到的人一整年走運。" },
];

/** 依收竿品質 score(0..100) 與夜間加成抽魚種；rand 0..1 可注入測試 */
export function rollFish(score, night, rand) {
  const pool = FISH.map(f => {
    let w = f.weight;
    if (f.rarity >= 2) w *= 0.35 + score / 55;          // 收竿越準稀有魚越肯上鉤
    if (f.id === "eel") w *= night ? 2.6 : 0.25;        // 月光鰻夜行
    if (f.id === "wyrm") w *= night ? 1.8 : 0.7;
    return { f, w };
  });
  const total = pool.reduce((a, p) => a + p.w, 0);
  let r = rand * total;
  for (const p of pool) { r -= p.w; if (r <= 0) return p.f; }
  return pool[0].f;
}

/* ---------- Buff 疊加 ----------
 * buffs: {key:{atk,speed,stam,until,label}}；now 秒。回傳乘數與有效清單 */
export function combineBuffs(buffs, now) {
  let atk = 1, speed = 1, stam = 1;
  const active = [];
  for (const k of Object.keys(buffs || {})) {
    const b = buffs[k];
    if (!b || b.until <= now) continue;
    if (b.atk) atk *= b.atk;
    if (b.speed) speed *= b.speed;
    if (b.stam) stam *= b.stam;
    active.push({ key: k, label: b.label, left: Math.ceil(b.until - now) });
  }
  return { atk, speed, stam, active };
}

export const MEALS = [
  { id: "stew",  name: "鐵砧燉肉",   col: 900,  buff: { atk: 1.12 }, sec: 240, desc: "攻擊 +12% · 240 秒。攻略組出征前的儀式。" },
  { id: "soup",  name: "雪原魚湯",   col: 700,  buff: { speed: 1.16 }, sec: 240, desc: "移動 +16% · 240 秒。喝完整個人暖起來。" },
  { id: "breakfast", name: "攻略組早餐", col: 600, buff: { stam: 1.6 }, sec: 240, heal: 2600, desc: "耐力回復 +60% · 240 秒，並回復 HP。" },
];

/* ---------- NPC 作息 ----------
 * 遊戲內一天以 clockH（0..24）表示；夜間由晝夜系統驅動（見 expansion.js）。
 * 回傳時段：dawn / day / dusk / night */
export function phaseForHour(h) {
  if (h >= 22 || h < 5) return "night";
  if (h < 7.5) return "dawn";
  if (h >= 18.5) return "dusk";
  return "day";
}

/** 每位作息 NPC 在各時段的目的地鍵（座標表在 expansion.js） */
export const SCHEDULES = {
  brock:  { dawn: "forge",   day: "forge",   dusk: "diner",   night: "diner" },
  emma:   { dawn: "diner",   day: "diner",   dusk: "inn",     night: "inn" },
  odette: { dawn: "supply",  day: "supply",  dusk: "supply",  night: "barracks" },
  milo:   { dawn: "supply",  day: "caravan", dusk: "supply",  night: "barracks" },
  glen:   { dawn: "training", day: "training", dusk: "barracks", night: "barracks" },
  rio:    { dawn: "training", day: "training", dusk: "diner",   night: "barracks" },
  fia:    { dawn: "training", day: "training", dusk: "barracks", night: "barracks" },
  nia:    { dawn: "eastgate", day: "eastgate", dusk: "barracks", night: "barracks" },
  yuri:   { dawn: "bath",    day: "westgate", dusk: "tower",  night: "inn" },
  jialian:{ dawn: "caravan", day: "caravan", dusk: "supply",  night: "inn" },
};

export function scheduleDest(npcId, phase) {
  const s = SCHEDULES[npcId];
  return s ? s[phase] : null;
}

/* ---------- 收集進度 ---------- */
export function progressOf(collected, totals) {
  const out = {};
  let got = 0, all = 0;
  for (const k of Object.keys(totals)) {
    const g = Math.min(totals[k], (collected[k] || []).length);
    out[k] = { got: g, total: totals[k] };
    got += g; all += totals[k];
  }
  out.all = { got, total: all, pct: all ? Math.round(got / all * 100) : 0 };
  return out;
}

/** 收集一件：已收集回 false（防重複計數） */
export function collectOnce(collected, kind, id) {
  collected[kind] = collected[kind] || [];
  if (collected[kind].includes(id)) return false;
  collected[kind].push(id);
  return true;
}

/* ---------- 軍需領取防重複 ----------
 * state: {supplyDay: "2026-12-15"|null, questTaken: bool}
 * 回傳 {ok, reason}；同一天或任務已領都不可重複 */
export function canClaimSupply(state, today) {
  if (state.questTaken && state.supplyDay !== today && !state.supplyDay)
    return { ok: false, reason: "quest" };   // 任務流程已在結晶箱領過
  if (state.supplyDay && state.supplyDay >= today) return { ok: false, reason: "today" }; // 未來日序（時鐘倒退）也不可重領
  return { ok: true, reason: "" };
}

/* ---------- 冰面滑行物理 ----------
 * vel {x,z}、input {x,z} 單位向量*目標速、dt 秒。低摩擦：加速慢、滑行久 */
export function iceStep(vel, input, dt, cfg = EXP_CFG.ice) {
  const tx = input.x, tz = input.z;
  const hasInput = Math.hypot(tx, tz) > 0.1;
  let vx = vel.x, vz = vel.z;
  if (hasInput) {
    vx += (tx - vx) * Math.min(1, cfg.accel * dt * 0.55);
    vz += (tz - vz) * Math.min(1, cfg.accel * dt * 0.55);
  } else {
    const f = Math.max(0, 1 - cfg.friction * dt);
    vx *= f; vz *= f;
  }
  const sp = Math.hypot(vx, vz);
  if (sp > cfg.maxSlide) { vx *= cfg.maxSlide / sp; vz *= cfg.maxSlide / sp; }
  return { x: vx, z: vz };
}

export function onIce(x, z, lake) {
  const dx = (x - lake.x) / lake.rx, dz = (z - lake.z) / lake.rz;
  return dx * dx + dz * dz <= 1;
}

/* ---------- 門開關判定：玩家或 NPC 靠近就開（作息進出用） ---------- */
export function doorShouldOpen(door, actors, cfg = EXP_CFG.door) {
  for (const a of actors) {
    const d = Math.hypot(a.x - door.x, a.z - door.z);
    if (d < (a.isPlayer ? cfg.openDist : cfg.npcDist) && Math.abs((a.y || 0) - (door.y || 0)) < 2.6)
      return true;
  }
  return false;
}

/** 兩點距離（互動候選共用） */
export function dist2d(ax, az, bx, bz) { return Math.hypot(ax - bx, az - bz); }

/* ---------- 互動高度 / 門互動（2026-12-16 審查修復） ---------- */
/** 互動點高度門檻：|Δy| < 1.8 才可觸發（=1.8 不觸發，隔樓層/閣樓不穿透）。 */
export function interactHeightOk(playerY, targetY = 0, cfg = EXP_CFG.interact) {
  return Math.abs(playerY - targetY) < cfg.maxDy;
}

/** 雙扇門分組：同名且門扇中心距 <3.2m 合成一個互動點（中心取平均、y 取最低扇）。
 *  不同建築同名（如 fallback「建築」）距離遠不誤合。 */
export function doorGroups(doors) {
  const groups = [];
  for (const d of doors || []) {
    const g = groups.find(g => g.name === d.name && Math.hypot(g.x - d.x, g.z - d.z) < 3.2);
    if (g) {
      g.doors.push(d);
      g.x = g.doors.reduce((s, o) => s + o.x, 0) / g.doors.length;
      g.z = g.doors.reduce((s, o) => s + o.z, 0) / g.doors.length;
      g.y = Math.min(g.y, d.y || 0);
    } else groups.push({ name: d.name, x: d.x, z: d.z, y: d.y || 0, doors: [d] });
  }
  return groups;
}

/** 門互動標籤：室內改「關門 / 離開」，室外依開合顯示開門進入/關上。 */
export function doorLabel(name, inside, open) {
  if (inside) return `關門 / 離開 · ${name}`;
  return open ? `關上 · ${name}` : `開門進入 · ${name}`;
}

/** 門目標狀態：手動互動 hold 期間以 holdOpen 為準（壓過靠近自動開），到期回復自動。 */
export function doorWantOpen(door, actors, cfg = EXP_CFG.door) {
  if (door.holdT > 0) return !!door.holdOpen;
  return doorShouldOpen(door, actors, cfg);
}

/* ---------- Gemini 第二包：室內判定 / 名牌過濾 / 互動視線 ----------
 * interiors 來自 kernel.xInteriors：{name,x,z,w,d,h,ry?,hw?,hd?,r?}。
 * house() 的 w/d 是世界軸 deck 尺寸、hw/hd 才是本地寬深，故旋轉建築
 * 用 hw/hd 轉本地座標；圓塔用 r。重疊時取 footprint 最小者
 * （如兵營密室嵌在兵營邊緣，密室優先）。 */
export function interiorAt(interiors, x, z, y = 0) {
  let best = null, bestArea = Infinity;
  for (const it of interiors || []) {
    if (y < -0.6 || y > (it.h || 6) + 0.6) continue;
    const dx = x - it.x, dz = z - it.z;
    let inside, area;
    if (it.r) {
      inside = Math.hypot(dx, dz) <= it.r;
      area = Math.PI * it.r * it.r;
    } else {
      const hw = (it.hw || it.w || 0) / 2, hd = (it.hd || it.d || 0) / 2;
      let lx = dx, lz = dz;
      if (it.ry) {
        const c = Math.cos(it.ry), s = Math.sin(it.ry);
        lx = dx * c - dz * s; lz = dx * s + dz * c;
      }
      inside = Math.abs(lx) <= hw && Math.abs(lz) <= hd;
      area = hw * hd * 4;
    }
    if (inside && area < bestArea) { best = it; bestArea = area; }
  }
  return best;
}

/** 室內外一致：同在室外、或同一個室內空間，才互通（名牌/互動共用）。 */
export function sameInterior(a, b) {
  return (!a && !b) || (!!a && a === b);
}

/** 名牌可見性：室內只看同室內（且同樓層帶），牆外怪/NPC 不穿透。 */
export function labelVisible(playerInterior, targetInterior, playerY = 0, targetBaseY = 0) {
  if (!sameInterior(playerInterior, targetInterior)) return false;
  if (playerInterior && Math.abs(playerY - targetBaseY) > 3.2) return false; // 閣樓/塔頂與一樓互不穿透
  return true;
}

/* 視線 raycast（2.5D）：玩家腰高（y+0.85）到目標腰高的線段，
 * 與碰撞體 AABB/OBB 求交。床（頂 .95）、櫃台、牆、書架都會擋；
 * 含端點的碰撞體（目標本身的家具/告示牌）與已開啟的門（off）不擋。 */
function segBoxT(x1, z1, x2, z2, minX, maxX, minZ, maxZ) {
  const dx = x2 - x1, dz = z2 - z1;
  let t0 = 0, t1 = 1;
  for (const [p, d, lo, hi] of [[x1, dx, minX, maxX], [z1, dz, minZ, maxZ]]) {
    if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return null; continue; }
    let ta = (lo - p) / d, tb = (hi - p) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return null;
  }
  return [t0, t1];
}
export function lineOfSightBlocked(colliders, ax, ay, az, bx, by, bz) {
  const hA = ay + 0.85, hB = by + 0.85;
  for (const c of colliders || []) {
    if (c.off) continue;
    // 先以世界 AABB 粗篩（OBB 亦有 x1..z2 包絡）
    if (Math.max(ax, bx) < c.x1 || Math.min(ax, bx) > c.x2 ||
        Math.max(az, bz) < c.z1 || Math.min(az, bz) > c.z2) continue;
    let x1 = ax, z1 = az, x2 = bx, z2 = bz, minX = c.x1, maxX = c.x2, minZ = c.z1, maxZ = c.z2;
    if (c.ry) { // OBB：線段轉本地座標（與 collision.js 同式）
      const toLocal = (x, z) => {
        const ox = x - c.cx, oz = z - c.cz;
        return [ox * c.co - oz * c.si, ox * c.si + oz * c.co];
      };
      [x1, z1] = toLocal(ax, az); [x2, z2] = toLocal(bx, bz);
      minX = -c.hw; maxX = c.hw; minZ = -c.hd; maxZ = c.hd;
    }
    const inBox = (x, z) => x > minX - 0.05 && x < maxX + 0.05 && z > minZ - 0.05 && z < maxZ + 0.05;
    if (inBox(x1, z1) || inBox(x2, z2)) continue; // 端點家具不自擋
    const hit = segBoxT(x1, z1, x2, z2, minX, maxX, minZ, maxZ);
    if (!hit) continue;
    const [t0, t1] = hit;
    if (t1 < 0.06 || t0 > 0.94) continue;          // 只擦到端點附近不算隔擋
    const hMid = hA + (hB - hA) * ((Math.max(t0, 0) + Math.min(t1, 1)) / 2);
    if (hMid > c.y0 + 0.05 && hMid < c.y1 - 0.02) return true;
  }
  return false;
}

/* ---------- Gemini 第二包：小遊戲差異化純邏輯 ---------- */
/** 打鐵連擊：連續 good 以上（>=65）累積，ok/miss 歸零；連 3 擊觸發判定。 */
export function forgeCombo(scores, cfg = EXP_CFG.forge) {
  let combo = 0, best = 0;
  for (const s of scores || []) {
    combo = s >= 65 ? combo + 1 : 0;
    best = Math.max(best, combo);
  }
  return { combo, best, triggered: best >= cfg.comboNeed };
}

/** 釣魚長按收線：按住進度↑張力↑，放開張力↓；張力滿斷線，進度滿上鉤。
 * pull 為魚的掙扎力道 0..1（呼叫端以時間函數注入，測試可固定）。 */
export function reelStep(state, holding, dt, pull = 0, cfg = EXP_CFG.fishing) {
  let { tension, progress } = state;
  if (holding) {
    tension += (cfg.tensionUp + pull * 0.35) * dt;
    if (tension < cfg.tensionSafe) progress += cfg.reelRate * dt;
  } else {
    tension -= cfg.tensionDown * dt;
  }
  tension = Math.min(1.2, Math.max(0, tension));
  progress = Math.min(1, Math.max(0, progress));
  return { tension, progress, broken: tension >= 1, done: progress >= 1 };
}

/** 冰晶連吃：window 秒內連續收集累積，達 need 顆觸發疾走並歸零。 */
export function iceStreakStep(prev, now, cfg = EXP_CFG.ice) {
  const count = prev && now - prev.at <= cfg.streakWindow ? prev.count + 1 : 1;
  if (count >= cfg.streakNeed) return { count: 0, at: now, triggered: true };
  return { count, at: now, triggered: false };
}


/** 夜間狀態同步：HUD 時間字尾、燈光觸發、NPC 夜相位共用同一門檻。 */
export function nightSyncState(hour, nightT) {
  const isNight = nightT > 0.5;
  return {
    hour, isNight, lightsOn: isNight,
    suffix: isNight ? "龍醒之夜" : "晴雪冷風",
    phase: phaseForHour(hour),
    consistent: isNight === (phaseForHour(hour) === "night") ||
      (hour >= 18.5 && hour < 22) || (hour >= 5 && hour < 7.5), // 黃昏/黎明過渡帶允許相位先行
  };
}
