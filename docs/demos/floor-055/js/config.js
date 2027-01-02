/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 集中數值 config
 * 職責：守層 Boss「裂谷鑄鐵君主」全部平衡數值與純函數判定（無 DOM / Three 依賴，
 * 可在 Node 直接 import 做邏輯測試，見 sao-100-floors/tests-boss-055.mjs）。
 * 原創標示：本層守層 Boss 原著未描寫；「裂谷鑄鐵君主・巴爾幹」概念出自
 * 先驅初稿（@roblox01011，Issue #42），本實作沿用其 7 條血概念並保留署名。
 */

import { ECO55 } from "./systems/economy-config.js";
export const BOSS_CFG = {
  name: "裂谷鑄鐵君主",
  title: "巴爾幹 · 熔爐競技場之主",
  credit: "原創 Boss（原著未描寫）· 概念先驅 @roblox01011 初稿",
  /* 競技場：迷宮塔熔爐附屬平台（塔門互動傳送進入），1 unit = 1 m */
  arena: { x: 84, y: 48, z: 2, radius: 26.5, wallR: 27.9, wallH: 17 }, // 2026-12-23 打磨擴大（外圈走道，機關/碰撞同步外移）
  entrance: { x: 99, z: 2 },          // 東峽谷迷宮塔門（既有互動點）
  returnPoint: { x: 95, z: 2 },       // 離開後回到塔門前
  /* 7 條血概念縮放：總血量 = 7 段 × 每段，UI 分段顯示 */
  bars: 7,
  hpPerBar: 12000,
  /* 階段：剩餘血條數 -> 階段（行為變化） */
  phaseAtBars: [7, 5, 3],             // phase1: 7-6 條, phase2: 5-4 條, phase3: 3-1 條
  speed: [2.15, 2.5, 2.9],            // 各階段追擊速度 m/s
  turnRate: 1.15,                     // rad/s，轉身慢 = 繞背窗口
  bodyRadius: 2.05,                   // 本體碰撞半徑（防穿模）
  reach: 4.6,                         // 玩家劍技判定加成半徑
  atkCd: [2.6, 2.15, 1.8],            // 各階段出招間隔
  /* 招式：前搖一律 >= 0.7s（鐵律 6），地面預警同步顯示 */
  moves: {
    slam:   { windup: 0.95, recover: 1.15, dmg: 2600, radius: 5.6, shockR: 9.5, shockDmg: 1500, range: 10.5 },
    spray:  { windup: 0.85, recover: 0.9,  dmg: 1850, blobs: 7, blobR: 2.6, flight: 0.75, range: 19, fanHalf: 0.62 },
    summon: { windup: 1.05, recover: 1.2,  cap: 3, phase: 2, cd: 26 },
    vent:   { windup: 1.25, warn: 2.3,    dmg: 3300, safeR: 3.4 },
    /* P3 全場熔雨（2026-12-23 新增）：落點圈全程預警、鐵砧圈安全，傷害保守 */
    moltenRain: { windup: 1.5, recover: 1.3, dmg: 950, blobs: 14, blobR: 2.7,
      fall: 0.85, cd: 26, phase: 3 },
  },
  minion: { hp: 4200, dmg: 920, speed: 3.7, windup: 0.72, range: 2.9, col: ECO55.daily.minion },
  /* 過熱循環：受擊/出招累積熱量 -> 狂暴（核心變白、加速）-> 熱浪排氣 -> 核心暴露冷卻窗口 */
  heat: {
    max: 100,
    gainPerDamage: 0.0016,            // 每點玩家傷害累積
    gainPerMove: [7, 9, 12],          // 每出一招累積（依階段）
    overheatTime: 10,                 // 狂暴持續秒
    overheatSpeedMul: 1.38,
    overheatCdMul: 0.68,
    exposedTime: 6.5,                 // 核心暴露窗口秒
    exposedDmgMul: 2.0,               // 弱點傷害倍率
  },
  /* 玩家防禦 */
  player: {
    dodgeStamina: 24, dodgeTime: 0.34, iframe: 0.34, dodgeCd: 0.5, dodgeSpeed: 13.5,
    blockReduce: 0.72, blockStaminaPerHit: 26, parryWindow: 0.2, parryStagger: 1.7,
    blockFaceCos: -0.25,              // 面向攻擊者判定（dot > 此值）
  },
  hitstop: { hit: 0.055, parry: 0.09, phase: 0.12, kill: 0.16 },
  reward: { col: ECO55.oneTime.bossFirst, ingot: 3, la: "鑄鐵君主之錘", repeatCol: ECO55.daily.bossRepeat },
  /* 可控戰術物件（場景機關）：風箱冷卻 / 吊鉤重物 / 熔爐閥門 / 鑄錠堆 */
  gadgets: {
    bellows: { cd: 20, heatCut: 45, exposedExtend: 3.5, stagger: 0.9 },
    load:    { dmg: 5200, radius: 4.6, stagger: 2.2, rehoist: 45 }, // 占比微調 7.7%->6.2% 總血
    valve:   { cd: 24, dur: 4, dps: 2300, playerDps: 700, range: 13, fanHalf: 0.34 },
    ingotPile: { hp: 1, col: ECO55.daily.ingotPile, healChance: 0.55, respawn: 50 },
  },
  /* 演出（2026-12-23）：進場運鏡/擊殺慢動作/死亡結算，純演出不改數值 */
  presentation: {
    introFirst: 5.2, introRepeat: 2.6,   // 進場運鏡秒數（重打縮短）
    killSlowScale: 0.32, killSlowTime: 1.5, killCamTime: 2.4,
    bgmDelayVictory: 5.2, bgmDelayDeath: 2.8, // BGM 延遲 crossfade（bossFightActive 保持）
    threat: "「登記簿上寫好名字了嗎？——熔爐不退還任何人。」",
  },
  /* 競技場互動（2026-12-23）：熔渣柱/鍛爐餘燼增益點 */
  arenaProps: {
    slagPillar: { heatCut: 12, col: ECO55.daily.slagPillar, respawn: 45 },
    emberBuff: { dmgMul: 1.25, dur: 20, cd: 60 },
  },
  recordKey: "sao055-boss-ironlord",
};

/** 總血量 */
export function bossMaxHp(cfg = BOSS_CFG) { return cfg.bars * cfg.hpPerBar; }

/** 剩餘血條數（0..bars，向上取整：打掉一整段才少一條） */
export function barsLeft(hp, cfg = BOSS_CFG) {
  if (hp <= 0) return 0;
  return Math.min(cfg.bars, Math.ceil(hp / cfg.hpPerBar));
}

/** 目前階段 1..3（依剩餘血條） */
export function phaseForHp(hp, cfg = BOSS_CFG) {
  const b = barsLeft(hp, cfg);
  if (b > cfg.phaseAtBars[1]) return 1;
  if (b > cfg.phaseAtBars[2]) return 2;
  return 3;
}

/** 第 i 段血條（0 = 最底段）的填充比例 0..1，供分段 UI */
export function segmentFill(hp, i, cfg = BOSS_CFG) {
  const v = (hp - i * cfg.hpPerBar) / cfg.hpPerBar;
  return Math.max(0, Math.min(1, v));
}

/** 圓形判定（落點圈 / 砸擊圈 / 安全判定共用） */
export function inCircle(px, pz, cx, cz, r) {
  const dx = px - cx, dz = pz - cz;
  return dx * dx + dz * dz <= r * r;
}

/** 扇形判定：以 yaw 為中心、halfAngle 為半角（熔鐵噴濺預警） */
export function inFan(px, pz, cx, cz, yaw, halfAngle, range) {
  const dx = px - cx, dz = pz - cz;
  const d = Math.hypot(dx, dz);
  if (d > range || d < 1e-6) return d <= range;
  let diff = Math.atan2(dx, dz) - yaw;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff) <= halfAngle;
}

/** 玩家防禦結算：mode = none | dodge | block | parry */
export function defendDamage(amount, mode, cfg = BOSS_CFG) {
  if (mode === "dodge" || mode === "parry") return 0;
  if (mode === "block") return Math.round(amount * (1 - cfg.player.blockReduce));
  return amount;
}

/** 是否面向攻擊者（格擋/彈反成立條件） */
export function facingAttacker(playerYaw, px, pz, ax, az, cfg = BOSS_CFG) {
  const dx = ax - px, dz = az - pz, d = Math.hypot(dx, dz) || 1;
  const dot = (Math.sin(playerYaw) * dx + Math.cos(playerYaw) * dz) / d;
  return dot > cfg.player.blockFaceCos;
}

/** 熱量累積（受擊） */
export function heatFromDamage(dmg, cfg = BOSS_CFG) {
  return dmg * cfg.heat.gainPerDamage;
}

/** 全部招式前搖是否 >= 0.7s（鐵律 6 檢查） */
export function allWindupsOk(cfg = BOSS_CFG) {
  return Object.values(cfg.moves).every(m => m.windup >= 0.7) &&
    cfg.minion.windup >= 0.7;
}

/** 風箱冷卻結算：回傳 {heat, exposedLeft}（過熱中吹風箱強制提前排氣並延長弱點） */
export function bellowsEffect(heat, exposedLeft, overheated, cfg = BOSS_CFG) {
  return {
    heat: Math.max(0, heat - cfg.gadgets.bellows.heatCut),
    exposedLeft: exposedLeft > 0 ? exposedLeft + cfg.gadgets.bellows.exposedExtend : exposedLeft,
    forceVent: !!overheated,
  };
}

/** 吊鉤重物落點傷害（中心滿傷、邊緣衰減，範圍外 0） */
export function loadDamage(dist, cfg = BOSS_CFG) {
  const g = cfg.gadgets.load;
  if (dist > g.radius) return 0;
  return Math.round(g.dmg * (1 - 0.55 * (dist / g.radius)));
}

/** 熔爐閥門火柱扇形判定 */
export function inValveJet(px, pz, vx, vz, yaw, cfg = BOSS_CFG) {
  return inFan(px, pz, vx, vz, yaw, cfg.gadgets.valve.fanHalf, cfg.gadgets.valve.range);
}
