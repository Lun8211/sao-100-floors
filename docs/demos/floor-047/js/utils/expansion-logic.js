/**
 * 第 47 層 回憶之丘與繁花之城 — 擴充純邏輯
 * 職責：插花評分、收集進度、NPC 作息階段、存檔合併、門角度步進。
 * 全部純函數（無 THREE / DOM），可直接用 node 測試。
 * 依賴（kernel 共享）：（無；register 只掛到 kernel 供其他模組用）
 * 匯出（kernel 共享）：ExpansionLogic
 */

/* ---------- 插花小遊戲 ---------- */
// 主花 / 配花 / 包裝的色系標籤；同色系與互補色系加分，撞色扣分。
export const BOUQUET_MAIN = [
  { id: 'cosmos', name: '晨露波斯菊', hue: 'pink', col: 0xff8fb8 },
  { id: 'marigold', name: '金盞花', hue: 'gold', col: 0xffd23e },
  { id: 'bellflower', name: '風鈴草', hue: 'violet', col: 0x9a7fc9 },
];
export const BOUQUET_ACCENT = [
  { id: 'daisy', name: '白雛菊', hue: 'white', col: 0xffffff },
  { id: 'cornflower', name: '矢車菊', hue: 'blue', col: 0x6f9fd8 },
  { id: 'gerbera', name: '非洲菊', hue: 'red', col: 0xe86a5e },
];
export const BOUQUET_WRAP = [
  { id: 'lace', name: '蕾絲紙', hue: 'white' },
  { id: 'kraft', name: '牛皮紙', hue: 'gold' },
  { id: 'ribbon', name: '緞帶結', hue: 'pink' },
];
const HARMONY = { // [主,配] -> 分
  'pink|white': 34, 'pink|blue': 30, 'pink|red': 18,
  'gold|white': 30, 'gold|blue': 36, 'gold|red': 26,
  'violet|white': 32, 'violet|blue': 24, 'violet|red': 28,
};
const WRAP_BONUS = { // 包裝與主花同色系最佳、白色百搭
  'pink|pink': 30, 'pink|white': 24, 'pink|gold': 16,
  'gold|gold': 28, 'gold|white': 22, 'gold|pink': 14,
  'violet|white': 28, 'violet|pink': 20, 'violet|gold': 18,
};
export function scoreBouquet(main, accent, wrap, opts = {}) {
  const m = BOUQUET_MAIN.find(f => f.id === main) || BOUQUET_MAIN[0];
  const a = BOUQUET_ACCENT.find(f => f.id === accent) || BOUQUET_ACCENT[0];
  const w = BOUQUET_WRAP.find(f => f.id === wrap) || BOUQUET_WRAP[0];
  const harmony = HARMONY[m.hue + '|' + a.hue] ?? 20;
  const wrapScore = WRAP_BONUS[m.hue + '|' + w.hue] ?? 16;
  const variety = (m.hue !== a.hue && a.hue !== w.hue && m.hue !== w.hue) ? 30
    : (m.hue === w.hue ? 28 : 20);
  // 溫室稀有花材（opts.rare>0）：串入花冠工坊插花，評分上限 100→110、每株 +4（上限 +10）
  const rare = Math.max(0, Math.floor(opts.rare || 0));
  const rareBonus = Math.min(10, rare * 4), cap = 100 + rareBonus;
  const score = Math.min(cap, harmony + wrapScore + variety + rareBonus);
  const grade = score >= 92 ? 'S' : score >= 82 ? 'A' : score >= 70 ? 'B' : 'C';
  const tip = grade === 'S' ? 160 : grade === 'A' ? 90 : grade === 'B' ? 30 : 0;
  return { score, grade, tip: tip + (rare ? rareBonus * 6 : 0), cap, rareBonus, name: (rare ? '稀有' : '') + m.name + '×' + a.name + '花束',
    comment: grade === 'S' ? '芙蘿拉眼睛一亮：「這配色可以放進店裡櫥窗了！」'
      : grade === 'A' ? '芙蘿拉點點頭：「很耐看，送人一定討喜。」'
      : grade === 'B' ? '芙蘿拉笑了笑：「有自己的味道呢。」'
      : '芙蘿拉溫柔地說：「大膽的配色……下次試試白色配花吧。」' };
}

/* ---------- 收集進度 ---------- */
export const EXPLORE_TOTALS = { chests: 5, seeds: 8, viewpoints: 4, petalsGoal: 12 };
export function progressSummary(state, totals = EXPLORE_TOTALS) {
  const count = v => Array.isArray(v) ? v.length : Math.max(0, v | 0);
  const rows = [
    { key: 'chests', label: '隱藏寶箱', got: Math.min(count(state.chests), totals.chests), total: totals.chests },
    { key: 'seeds', label: '花種圖鑑', got: Math.min(count(state.seeds), totals.seeds), total: totals.seeds },
    { key: 'viewpoints', label: '觀景點', got: Math.min(count(state.viewpoints), totals.viewpoints), total: totals.viewpoints },
    { key: 'petals', label: '池畔花瓣', got: Math.min(count(state.petals), totals.petalsGoal), total: totals.petalsGoal },
    { key: 'visited', label: '造訪建築', got: count(state.visited), total: Math.max(count(state.visited), totals.buildings || state.buildings || 0) },
  ];
  const core = rows.slice(0, 4);
  const got = core.reduce((s, r) => s + r.got, 0), total = core.reduce((s, r) => s + r.total, 0);
  return { rows, got, total, pct: total ? Math.round(got / total * 100) : 0,
    complete: got >= total };
}

/* ---------- 探索里程碑（25/50/100% 獎勵） ---------- */
export const MILESTONES = [
  { pct: 25, id: 'petal-trail', name: '花瓣拖尾', desc: '移動時身後飄起粉色花瓣拖尾' },
  { pct: 50, id: 'flower-crown', name: '花冠頭飾', desc: '戴上弗洛莉亞花冠頭飾' },
  { pct: 100, id: 'bell-petal-rain', name: '教堂敲鐘・全城花瓣雨', desc: '教堂鐘聲響起，全城降下花瓣雨' },
];
/** 回傳本次跨越且尚未解鎖的里程碑（純函數；unlocked 為已解鎖 id 陣列）。 */
export function newlyUnlockedMilestones(prevPct, newPct, unlocked = []) {
  return MILESTONES.filter(m => newPct >= m.pct && prevPct < m.pct + 100
    && !unlocked.includes(m.id) && (prevPct < m.pct || !unlocked.includes(m.id)));
}
/* ---------- 旅館休息對話自動關閉 / 名牌室內過濾（純判定） ---------- */
/** dist>4.5m 或開啟滿 4 秒 → 自動關閉（淡出由 UI 層處理）。 */
export function dialogueAutoClose(dist, elapsedSec, maxDist = 4.5, maxSec = 4) {
  return dist > maxDist || elapsedSec >= maxSec;
}
/** 名牌只顯示同室內：玩家在室內→只同棟；玩家在室外→只室外（entityInsideId 為 null）。 */
export function labelVisibleForInterior(playerInsideId, entityInsideId) {
  return (playerInsideId || null) === (entityInsideId || null);
}

/* ---------- NPC 作息階段 ---------- */
// nightT: 0 白天（約 AM10:24）→ 1 夜（約 PM9:18），與 daynight.js 同步。
export function schedulePhase(nightT) {
  if (nightT < 0.35) return 'day';
  if (nightT < 0.72) return 'dusk';
  return 'night';
}
// 每位 NPC 三個階段的去處 key；實際座標由 npc-schedule.js 對照建築表。
export const NPC_SCHEDULE = {
  flora:  { day: 'flowershop', dusk: 'teahouse', night: 'home-flora' },
  marian: { day: 'inn', dusk: 'inn', night: 'inn-night' },
  silas:  { day: 'chapel', dusk: 'chapel', night: 'home-silas' },
  bride:  { day: 'chapel-garden', dusk: 'teahouse', night: 'inn' },
  groom:  { day: 'chapel-garden', dusk: 'teahouse', night: 'inn' },
  otto:   { day: 'garden', dusk: 'greenhouse', night: 'home-otto' },
  bard:   { day: 'plaza', dusk: 'teahouse', night: 'teahouse' },
  baba:   { day: 'bench', dusk: 'home-baba', night: 'home-baba' },
  yuma:   { day: 'stroll', dusk: 'inn-terrace', night: 'inn' },
  aoi:    { day: 'stroll', dusk: 'inn-terrace', night: 'inn' },
  pico:   { day: 'field', dusk: 'home-pico', night: 'home-pico' },
};
export function scheduleSpot(npcId, nightT) {
  const s = NPC_SCHEDULE[npcId];
  return s ? s[schedulePhase(nightT)] : null;
}

/* ---------- 門角度 / 魚群聚集（純步進，方便測試） ---------- */
export function doorStep(angle, target, dt, speed = 3.4) {
  const d = target - angle, step = speed * dt;
  if (Math.abs(d) <= step) return target;
  return angle + Math.sign(d) * step;
}
export function fishGather(fish, target, dt, gatherT) {
  // fish: {x,z,a,sp,r}; target: {x,z}|null。回傳新位置（不改原物件）。
  if (target && gatherT > 0) {
    const dx = target.x - fish.x, dz = target.z - fish.z, d = Math.hypot(dx, dz);
    const want = 0.55 + (fish.r || 0); // 在餵食點周圍繞圈，不全擠同一點
    const pull = Math.max(0, d - want) * Math.min(1, dt * 1.6);
    const a = fish.a + dt * fish.sp * 1.7;
    return { x: fish.x + (d > 1e-4 ? dx / d * pull : 0) + Math.cos(a) * dt * 0.35,
      z: fish.z + (d > 1e-4 ? dz / d * pull : 0) + Math.sin(a) * dt * 0.35, a };
  }
  const a = fish.a + dt * fish.sp;
  return { x: fish.cx + Math.cos(a) * fish.orbit, z: fish.cz + Math.sin(a) * fish.orbit * 0.8, a };
}

/* ---------- 存檔（localStorage） ---------- */
export const SAVE_KEY = 'sao_f47_v2_save'; // 版本前綴（Gemini 二包）；舊鍵 sao47-expansion-v1 讀取時遷移
export const LEGACY_SAVE_KEY = 'sao47-expansion-v1';
export function defaultSave() {
  return { chests: [], seeds: [], viewpoints: [], petals: 0, visited: [],
    wishes: 0, bouquetBest: 0, greenhouseBlooms: 0, rareFlowers: 0,
    milestones: [], petalTrail: false, flowerCrown: false, lampOn: true,
    windmillOn: true, waterwheelOn: true, campfireLit: false,
    innSave: null, col: null }; // col: 柯爾持久化（null=未存，用起始值）
}
export function mergeSave(raw) {
  const base = defaultSave();
  if (!raw || typeof raw !== 'object') return base;
  for (const k of ['chests', 'seeds', 'viewpoints', 'visited', 'milestones'])
    if (Array.isArray(raw[k])) base[k] = [...new Set(raw[k].filter(v => typeof v === 'string'))];
  for (const k of ['petals', 'wishes', 'bouquetBest', 'greenhouseBlooms', 'rareFlowers'])
    if (Number.isFinite(raw[k])) base[k] = Math.max(0, Math.floor(raw[k]));
  for (const k of ['lampOn', 'windmillOn', 'waterwheelOn', 'campfireLit', 'petalTrail', 'flowerCrown'])
    if (typeof raw[k] === 'boolean') base[k] = raw[k];
  if (Number.isFinite(raw.col)) base.col = Math.max(0, Math.floor(raw.col));
  if (raw.innSave && Number.isFinite(raw.innSave.x) && Number.isFinite(raw.innSave.z))
    base.innSave = { x: raw.innSave.x, z: raw.innSave.z, yaw: raw.innSave.yaw || 0,
      hp: raw.innSave.hp || 0, col: raw.innSave.col || 0, stage: raw.innSave.stage | 0,
      weapons: (raw.innSave.weapons && Array.isArray(raw.innSave.weapons.owned))
        ? { owned: raw.innSave.weapons.owned.filter(v => typeof v === 'string'),
            equipped: typeof raw.innSave.weapons.equipped === 'string'
              ? raw.innSave.weapons.equipped : '' }
        : null,
      trade: (raw.innSave.trade && typeof raw.innSave.trade === 'object' && !Array.isArray(raw.innSave.trade))
        ? raw.innSave.trade : null, /* 內容由 trade.restore 清理未知 id/數值 */
      at: raw.innSave.at || '' };
  return base;
}
export function addUnique(list, id) {
  if (list.includes(id)) return false;
  list.push(id); return true;
}

/* ---------- 室內相機 / 近相機淡出 / 互動高度 / 門提示（2026-12-16 修正） ---------- */
export const SMALL_INTERIOR_CAM_DIST = 5.8; // 室內相機距離（2026-12-29b 室內再大幅擴大，4.6→5.8m 看得出寬敞）
export const NEAR_FADE_DIST = 1.8;          // 斜樑/橫樑/吊燈距相機 <1.8m 淡出
export const NEAR_FADE_OPACITY = 0.15;
export const INTERACT_MAX_DY = 1.8;         // 互動點垂直容差 |Δy|<1.8（跨樓層不觸發）
export const DOOR_PROMPT_DIST = 1.6;        // 門提示僅門檻 1.6m 內顯示
export const ROCK_BUILDING_PAD = 0.8;       // 室外石塊排除建築 footprint 外擴 0.8m
export const CHAPEL_SHAFT_OPACITY = 0.08;   // 教堂高窗光束 opacity
/** 近相機淡出目標 opacity：<1.8m → 0.15，否則 1。 */
export function nearFadeOpacity(dist) {
  return dist < NEAR_FADE_DIST ? NEAR_FADE_OPACITY : 1;
}
/** 互動高度判定：targetY 未知（null/undefined）視為同層；否則 |Δy|<1.8 才可互動。 */
export function interactHeightOK(playerY, targetY) {
  if (targetY === null || targetY === undefined || !Number.isFinite(targetY)) return true;
  return Math.abs(playerY - targetY) < INTERACT_MAX_DY;
}
/** 門提示標籤：僅門檻 1.6m 內；室內已開門顯示關門／離開，不再顯示「開門進入」。 */
export function doorPromptLabel({ inside, open, name, dist }) {
  if (!(dist <= DOOR_PROMPT_DIST)) return null;
  const n = name || '民宅';
  if (inside) return (open ? '關門／離開・' : '開門離開・') + n;
  return (open ? '關上・' : '開門進入・') + n;
}
/** 點是否落在任一建築 footprint 外擴 pad 內（本地座標換算與 interiors.worldToLocal 一致）。 */
export function insideBuildingFootprint(buildings, x, z, pad = ROCK_BUILDING_PAD) {
  for (const b of buildings || []) {
    const dx = x - b.x, dz = z - b.z;
    const lx = dx * Math.cos(b.ry) - dz * Math.sin(b.ry);
    const lz = dx * Math.sin(b.ry) + dz * Math.cos(b.ry);
    if (Math.abs(lx) <= b.w / 2 + pad && Math.abs(lz) <= b.d / 2 + pad) return true;
  }
  return false;
}
/** 垂直漸層係數：t=0 底部 → 0（全淡出）、t=1 頂部 → 1；光束頂點色用。 */
export function verticalFadeFactor(t) {
  const c = Math.max(0, Math.min(1, t));
  return Math.pow(c, 1.5);
}
/** 區域標題淡出 timer：show 先取消前一標題的淡出 timer 再顯示新標題並重計時，
 *  避免切換區域/進門時舊 timer 把新標題提前淡掉。setTimeout/clearTimeout 可注入測試。 */
export function createZoneTitleTimer({ delay = 2500, onShow, onFade,
    setTimeoutFn = setTimeout, clearTimeoutFn = clearTimeout } = {}) {
  let timer = null;
  const cancel = () => {
    if (timer !== null) { clearTimeoutFn(timer); timer = null; }
  };
  return {
    show(name, sub) {
      cancel(); // 取消前一標題淡出 timer
      if (onShow) onShow(name, sub);
      timer = setTimeoutFn(() => { timer = null; if (onFade) onFade(); }, delay);
    },
    cancel,
    get pending() { return timer !== null; },
  };
}


/* ---------- 2026-12-29 實玩修復純邏輯（點擊移動/花束/NPC脫困/建築淨空） ---------- */
export const FLOWER_HOLD_SEC = 0;       // 2026-12-29b Jimmy 改版：取消 90 秒自動收起，一直拿在手上，玩家用畫面選項/H 主動收起
export const CLICK_MOVE_MAX_MS = 260;   // 左鍵短按上限（超過=長按旋轉視角）
export const CLICK_MOVE_MAX_PX = 7;     // 左鍵短按位移上限（超過=拖曳旋轉）
/** 左鍵短按分流：近身有敵人或正在攻擊→攻擊；否則點擊移動。 */
export function leftClickAction({ ms, px, nearestEnemyDist = Infinity, attacking = false }) {
  if (ms > CLICK_MOVE_MAX_MS || px > CLICK_MOVE_MAX_PX) return 'rotate';
  if (attacking || nearestEnemyDist <= 4.4) return 'attack';
  return 'move';
}
/** 花束手持步進（2026-12-29b）：不再計時自動收起，held 永遠維持，收起由玩家主動選擇。 */
export function flowerHoldStep(t, dt) {
  return { t: t || 0, held: true };
}
/** NPC 卡住判定：想移動（speed>0.25）但一段時間位移太小。 */
export function npcStuck({ speed, moved, windowSec }) {
  return windowSec >= 1.0 && speed > 0.25 && moved < 0.18;
}
/** 點到建築 footprint 的距離（本地座標鉗制）；在內部回傳負值（深入深度）。 */
export function buildingClearance(b, x, z) {
  const dx = x - b.x, dz = z - b.z;
  const lx = dx * Math.cos(b.ry) - dz * Math.sin(b.ry);
  const lz = dx * Math.sin(b.ry) + dz * Math.cos(b.ry);
  const ox = Math.abs(lx) - b.w / 2, oz = Math.abs(lz) - b.d / 2;
  if (ox <= 0 && oz <= 0) return Math.max(ox, oz);
  return Math.hypot(Math.max(ox, 0), Math.max(oz, 0));
}
/** 戶外物件/樹冠淨空：中心距任一建築 footprint 須 >= radius。 */
export function clearOfBuildings(buildings, x, z, radius) {
  for (const b of buildings || []) if (buildingClearance(b, x, z) < radius) return false;
  return true;
}
/** 兩建築 footprint 是否重疊（SAT，含 pad 間距）；擴大 footprint 驗收用。 */
export function buildingsOverlap(a, b, pad = 0) {
  const corners = (r) => {
    const c = Math.cos(r.ry), s = Math.sin(r.ry), pts = [];
    for (const [lx, lz] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      const hx = lx * (r.w / 2 + pad), hz = lz * (r.d / 2 + pad);
      pts.push([r.x + hx * c + hz * s, r.z - hx * s + hz * c]);
    }
    return pts;
  };
  const axes = [a, b].flatMap(r => {
    const c = Math.cos(r.ry), s = Math.sin(r.ry);
    return [[c, -s], [s, c]];
  });
  const pa = corners(a), pb = corners(b);
  for (const [ax, az] of axes) {
    const proj = pts => pts.map(([x, z]) => x * ax + z * az);
    const A = proj(pa), B = proj(pb);
    if (Math.max(...A) < Math.min(...B) || Math.max(...B) < Math.min(...A)) return false;
  }
  return true;
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  context.ExpansionLogic = { BOUQUET_MAIN, BOUQUET_ACCENT, BOUQUET_WRAP, scoreBouquet,
    EXPLORE_TOTALS, progressSummary, schedulePhase, NPC_SCHEDULE, scheduleSpot,
    doorStep, fishGather, SAVE_KEY, LEGACY_SAVE_KEY, defaultSave, mergeSave, addUnique,
    MILESTONES, newlyUnlockedMilestones, dialogueAutoClose, labelVisibleForInterior,
    SMALL_INTERIOR_CAM_DIST, NEAR_FADE_DIST, NEAR_FADE_OPACITY, INTERACT_MAX_DY,
    DOOR_PROMPT_DIST, ROCK_BUILDING_PAD, CHAPEL_SHAFT_OPACITY,
    nearFadeOpacity, interactHeightOK, doorPromptLabel, insideBuildingFootprint,
    verticalFadeFactor, createZoneTitleTimer,
    FLOWER_HOLD_SEC, CLICK_MOVE_MAX_MS, CLICK_MOVE_MAX_PX, leftClickAction,
    flowerHoldStep, npcStuck, buildingClearance, clearOfBuildings, buildingsOverlap,
    FLOOR_H, FLOOR_BASE, STAIR_W, floorY, stairGeom, supportLocalY };
}
export async function init() {}

/* ---------- 樓梯 / 樓層支撐高度（純邏輯，interiors 畫實體、movement 踩高度共用） ----------
 * 本地座標：正面門 +Z、左牆 -X。樓梯雙跑 switchback 貼左牆：
 *   第 1 跑（strip A，貼牆）：一樓前段起步、往後牆爬升到二樓後段平台。
 *   第 2 跑（strip B，A 右側）：二樓後段起步、往前爬升到三樓前段。
 * floorY(0)=0（一樓地面）；floorY(f)=0.55+f*3.7（f>=1 樓板面）。
 * supportLocalY 回傳該本地座標、參考高度 refY 下可踩的最高支撐面（本地 Y），
 * 無樓板/樓梯時回傳 0（一樓地面）。refY 用來避免一樓玩家被吸上樓板。 */
export const FLOOR_H = 3.7, FLOOR_BASE = 0.55, STAIR_W = 1.35; // 2026-12-29b 層高 3.25→3.7 挑高、樓梯寬 1.25→1.35
export function floorY(f) { return f <= 0 ? 0 : FLOOR_BASE + f * FLOOR_H; }
export function stairGeom(b) {
  const hw = b.w / 2, hd = b.d / 2;
  const bot = hd - 1.05;                 // 第1跑起步 lz（前段）
  const run = Math.min(5.6, b.d - 2.15); // 爬升段長（建築加深後拉長，挑高 3.7 坡度仍平緩）
  const top = bot - run;                 // 第1跑到頂 lz（後段平台前緣）
  return { hw, hd, bot, top, run,
    stripA: -hw + 0.3 + STAIR_W / 2,     // strip 中心 lx
    stripB: -hw + 0.3 + STAIR_W * 1.5 + 0.06,
    zoneRight: -hw + 0.3 + STAIR_W * 2 + 0.06 }; // 樓梯區右緣（家具避開）
}
export function supportLocalY(b, lx, lz, refY) {
  if (!b || (b.floors | 0) < 2) return 0;
  const g = stairGeom(b);
  const inStrip = c => Math.abs(lx - c) < STAIR_W / 2 + 0.06;
  let best = 0;
  for (let f = 1; f < b.floors; f++) {
    const yTop = floorY(f), yBot = floorY(f - 1);
    const strip = f % 2 === 1 ? g.stripA : g.stripB;
    // 樓梯斜面
    if (inStrip(strip) && lz <= g.bot + 0.15 && lz >= g.top - 0.15) {
      const t = f % 2 === 1
        ? (g.bot - lz) / g.run           // 往後爬升
        : (lz - g.top) / g.run;          // 往前爬升
      const y = yBot + Math.max(0, Math.min(1, t)) * (yTop - yBot);
      if (y <= refY + 0.62 && y > best) best = y;
    }
    // 樓板面（樓梯開口 strip 段除外；平台段是實心）
    const inOpening = inStrip(strip) && lz < g.bot && lz > g.top;
    if (!inOpening && Math.abs(lx) < g.hw - 0.25 && Math.abs(lz) < g.hd - 0.25
        && yTop <= refY + 0.62 && yTop > best) best = yTop;
  }
  return best;
}
