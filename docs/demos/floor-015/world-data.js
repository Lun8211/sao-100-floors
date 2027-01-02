/**
 * SAO 100 Floors — Floor 015 Canonical World Data & State Persistence
 * Faithfully compiles every NPC, Quest (including @bruceko PR #46), Item, Monster,
 * Sub-zone, Tavern Rumor, and World Flag from floors/floor-015/*.
 * 100% Magic-Free Physical Spec (Act II · Lv. 26-30 · Steel Visibility 20%).
 */

import { isRewardClaimed } from '../../shared/aincrad-save/save.js';
import { FLOOR, START_CLAIM, readProgress, patchLatest, patchProgress, unpaid } from './progress.js';
import { createFieldRewards } from '../../shared/field-rewards/rewards.mjs';
import { materialId as materialItemId, fieldTable } from './field-loot.js';
import { heroId } from './hero-cast.js';
import { SPAWN } from './town-plan.js';
import { adopt, mergeLevel, mergeWorld, SHOWN } from './save-merge.js';
import { discCatalog, discQuestState, backfillOuterQuestFlags } from './disc/story.js';

export const DEFAULT_WORLD_FLAGS = {
  flag_f015_salt_convoy_canyon_route: false,
  flag_f015_cableway_reinforced: false,
  flag_f015_resonance_pipes_calibrated: false,
  flag_f015_canyon_ladders_repaired: false,
  flag_f015_salt_bath_tempering_unlocked: false,
  flag_f015_f033_forgemaster_clue_intact: false,
  flag_f015_sluice_gate_balanced: false,
  flag_f015_boss_cleared: false,
  // @bruceko Tier 2 co-creation flags (PR #46: quest-tide-niche-keeper.md)
  flag_f015_tide_niches_inspected: false,
  flag_f015_central_niche_cleared_by_force: false,
  flag_f015_central_niche_nest_relocated: false,
  flag_f015_north_niche_prioritized: false,
  flag_f015_south_niche_prioritized: false
};

export const WEAPONS = {
  hammer: {
    id: 'hammer',
    name: '風蝕精鋼戰錘',
    en: 'Weathered Steel Warhammer',
    dmgType: 'blunt',
    dmgLabel: '打擊（破殼 ×1.45）',
    baseDmg: 96,
    skillDmg: 270,
    skillName: 'METEOR BREAK · 隕石碎殼擊',
    range: 4.0,
    cooldown: 0.56,
    antiRust: false,
    shellBonus: 1.45,
    trailHex: 0xf6c972,
    price: 0
  },
  sword: {
    id: 'sword',
    name: '防鏽單手直劍',
    en: 'Brine-Tempered Straight Sword',
    dmgType: 'slash',
    dmgLabel: '斬擊（均衡）',
    baseDmg: 86,
    skillDmg: 245,
    skillName: 'VERTICAL SQUARE · 垂直四方斬',
    range: 3.9,
    cooldown: 0.44,
    antiRust: false,
    shellBonus: 0.78,
    trailHex: 0x6ce8ff,
    price: 0
  },
  rapier: {
    id: 'rapier',
    name: '潮霧細劍',
    en: 'Tide-Mist Rapier',
    dmgType: 'pierce',
    dmgLabel: '突刺（靈巧連擊）',
    baseDmg: 78,
    skillDmg: 255,
    skillName: 'LINEAR FLURRY · 線性連刺',
    range: 4.2,
    cooldown: 0.34,
    antiRust: false,
    shellBonus: 0.92,
    trailHex: 0xffb8cc,
    price: 0
  },
  falchion: {
    id: 'falchion',
    itemId: 'item-f015-tide-cleaver-falchion',
    name: '碎潮曲刃（LA 獎勵）',
    en: 'Tide-Cleaver Falchion',
    dmgType: 'slash',
    dmgLabel: '重脊斬擊（免疫鹽蝕 · 破殼 +10%）',
    baseDmg: 112,
    skillDmg: 315,
    skillName: 'TIDE CLEAVER · 碎潮斷浪斬',
    range: 4.15,
    cooldown: 0.48,
    antiRust: true,
    shellBonus: 1.25,
    trailHex: 0x7dd3fc,
    price: 16500
  }
};

export const ITEMS = {
  'item-f015-hemp-cleat-boots': {
    id: 'item-f015-hemp-cleat-boots',
    name: '粗麻防滑縛鞋',
    en: 'Hemp-Cleat Salt Boots',
    category: 'gear',
    rarity: 'Uncommon',
    basePrice: 1450,
    desc: '鞋底綁松脂粗麻網與 4mm 防滑鋼釘，在濕鹽泥（0.34）與鹽苔石道（0.24）強制維持抓地 ≥ 0.56。'
  },
  'item-f015-brine-mist-coat': {
    id: 'item-f015-brine-mist-coat',
    name: '礁霧韌革防潮大衣',
    en: 'Brine-Mist Slicker Coat',
    category: 'gear',
    rarity: 'Rare',
    basePrice: 4800,
    desc: '松脂鞣製沼澤韌革戰衣：齊膝海水移速懲罰由 -25% 壓低至 -6%，並緩解海霧鹽沼能見度干擾。'
  },
  'item-f015-salt-bath-oil': {
    id: 'item-f015-salt-bath-oil',
    name: '鹽浴回火防鏽油',
    en: 'Salt-Bath Anti-Rust Oil',
    category: 'consumable',
    rarity: 'Uncommon',
    basePrice: 320,
    desc: '塗抹於武器抵消第 15 層 1.20× 鹽霧腐蝕損耗（標準 6h；解鎖鹽浴回火後延長至 24h）。'
  },
  'item-f015-smoked-fjord-fillet': {
    id: 'item-f015-smoked-fjord-fillet',
    name: '索爾特崖煙燻峽鹽厚切魚排',
    en: 'Smoked Fjord-Salt Fillet',
    category: 'consumable',
    rarity: 'Uncommon',
    basePrice: 180,
    desc: '回復 380 HP 並賦予「驅寒穩息」（水中與雨霧環境體力回復 +12%）。'
  },
  'item-f015-tide-gauge-dial': {
    id: 'item-f015-tide-gauge-dial',
    name: '校準懷錶型潮汐刻度尺',
    en: 'Calibrated Tide-Gauge Pocket Dial',
    category: 'tool',
    rarity: 'Rare',
    basePrice: 2400,
    desc: '雙圈純機械潮汐懷錶：同步顯示布萊恩港標準水位與沉潮海閘塔提前 9 分 15 秒湧潮倒數。'
  },
  'item-f015-tide-cleaver-falchion': {
    id: 'item-f015-tide-cleaver-falchion',
    name: '碎潮曲刃',
    en: 'Tide-Cleaver Falchion',
    category: 'weapon',
    rarity: 'LastAttackBonus',
    basePrice: 16500,
    desc: '守層 Boss 克萊斯 LA 專屬獎勵：天然青灰抗鹽氧化膜（免疫鹽蝕）＋重脊破殼 +10%。'
  }
};

export const MATERIALS = {
  weathered_steel_ore: { name: '風蝕精鋼碎塊', desc: '鋼柱潮穴低潮期富礦脈與巨螯蝦掉落' },
  salt_shell_shard: { name: '結晶鹽甲片', desc: '白殼鹽灘鹽殼寄居蟹掉落' },
  fen_leather: { name: '沼澤韌革', desc: '海霧鹽沼礁霧蜥掉落，鞣製防潮大衣主材' },
  osprey_tendon: { name: '高韌腱索', desc: '東岸斷崖索翼鶚掉落，用於繩梯與纜索' },
  sluice_gear_core: { name: '青銅齒輪軸芯', desc: '沉潮海閘重裝蟹衛菁英掉落' },
  fjord_fish: { name: '峽灣鮮魚', desc: '鯡魚灣岸邊釣得，可賣給漁販，或在煙燻屋做成魚排' },
  salted_crab_bait: { name: '鹽漬魚餌筐', desc: '用於誘遷中央避潮石龕的鹽殼寄居蟹群（洛緹支線）' }
};

export const LANDMARKS = {
  plaza: {
    id: 'plaza',
    name: '布萊恩港・轉移門廣場',
    zone: 'brinehold',
    x: SPAWN.x, z: SPAWN.z, elev: 32,
    safe: true,
    note: '全層最大的城鎮・轉移門、公會大廳、潮鐘門、市集街與四個街區'
  },
  belltower: {
    id: 'belltower',
    name: '雙擺青銅潮鐘樓 & 潮痕亭',
    zone: 'brinehold',
    x: -86.5, z: 14.5, elev: 32,
    safe: true,
    note: 'E2 青銅大鐘報時 45/20/5m・海因茨與洛緹常駐區'
  },
  smithy: {
    id: 'smithy',
    name: '鹽崖鍛造街・克勞斯工坊',
    zone: 'brinehold',
    x: -94, z: -22, elev: 32,
    safe: true,
    note: '高碳精鋼鍛造、武器防鏽與雙槽鹽浴回火工坊'
  },
  cableway_w: {
    id: 'cableway_w',
    name: '主懸索渡口（西站）',
    zone: 'brinehold',
    x: -71.5, z: 4.5, elev: 32, yaw: -1.45,
    safe: true,
    note: '三條鍛鋼主索橫跨峽灣・瑪爾塔鎮守（單程 15 Col）'
  },
  saltledge: {
    id: 'saltledge',
    name: '東岸採鹽村・索爾特崖',
    zone: 'saltledge',
    x: 68, z: 2, elev: 28,
    safe: true,
    note: '海拔 +28m 東岸鹽村・雲帆商隊鹽官托比亞斯中繼倉'
  },
  crustflat: {
    id: 'crustflat',
    name: '白殼鹽灘（低潮古道）',
    zone: 'crustflat',
    x: 0, z: 6, elev: 0.3,
    safe: false,
    note: '海拔 0m 底谷・僅低潮開放・濕鹽苔石道 friction 0.24'
  },
  rivet_hollow: {
    id: 'rivet_hollow',
    name: '鋼柱潮穴（6×8m 防鏽鋼柱）',
    zone: 'rivet_hollow',
    x: 0, z: 88, elev: 0.1,
    safe: false,
    note: '全塔 20% 鋼鐵視覺錨點・68Hz→132Hz 共鳴計與精鋼礦脈'
  },
  quench_vault: {
    id: 'quench_vault',
    name: '隱藏：沉鐵淬火室',
    zone: 'quench_vault',
    x: -34, z: 60.5, elev: 0.2, yaw: 1.2,
    safe: false,
    note: '最低潮 40 分鐘露口・無名鍛造大師古爐與 F033 銘文石碑'
  },
  fen: {
    id: 'fen',
    name: '海霧鹽沼（西南濕地）',
    zone: 'fen',
    x: -96, z: 158, elev: 4.0,
    safe: false,
    note: '常年鹹濕白霧・礁霧蜥棲地與沼澤韌革產區'
  },
  cliffline: {
    id: 'cliffline',
    name: '東岸斷崖棧道與鐵索吊橋',
    zone: 'cliffline',
    x: 78, z: -64, elev: 25.5,
    safe: false,
    note: '滿潮期繞行北上險路・強側風與斷崖索翼鶚盤踞'
  },
  anchorpost: {
    id: 'anchorpost',
    name: '北岬避潮前哨・錨石站',
    zone: 'anchorpost',
    x: 45.5, z: -120.0, elev: 22,
    safe: true,
    note: '海拔 +22m 攻略前哨（高於滿潮 4m）・DKB/ALS 會師基地'
  },
  labyrinth: {
    id: 'labyrinth',
    name: '沉潮海閘塔（迷宮入口）',
    zone: 'labyrinth',
    x: 0, z: -152, elev: 0.6,
    safe: false,
    note: '北口較主城提早 9m15s 湧潮・三座青銅絞盤通往克萊斯 Boss 廳'
  },
  west_bazaar: {
    id: 'west_bazaar',
    name: '海風市集・南門市集街',
    zone: 'west_bazaar',
    x: -186, z: 58, elev: 32,
    safe: true,
    note: '布萊恩港主城通往南門的市集街・兩側攤位與商家'
  },
  nw_ruins: {
    id: 'nw_ruins',
    name: '北西古閘遺跡群 & 松嶺聚落',
    zone: 'nw_ruins',
    x: -115, z: -212, elev: 19,
    safe: false,
    note: '舊時代洩壓閘門遺跡・盤踞重裝守衛與洩壓閥燈陣機關'
  },
  reef_cove: {
    id: 'reef_cove',
    name: '礁灣漁村碼頭（西南海灣）',
    zone: 'reef_cove',
    x: -195, z: 165, elev: 18,
    safe: true,
    note: '鹽漬鮮魚排市集、停泊峽灣木船與走私鹽庫密碼箱'
  },
  windmill_town: {
    id: 'windmill_town',
    name: '東台風車鹽田鎮',
    zone: 'windmill_town',
    x: 216, z: 10, elev: 30,
    safe: true,
    note: '4 座旋轉抽鹵風車驅動梯田結晶鹽池・英格麗德駐守'
  },
  se_lighthouse: {
    id: 'se_lighthouse',
    name: '南東岬角大燈塔 & 松林村',
    zone: 'se_lighthouse',
    x: 214, z: 202, elev: 38, yaw: -2.35,
    safe: false,
    note: '圓盤最高瞭望點・雙岬潮鐘和聲機關與 8.6km 峽灣全景'
  },
  south_atolls: {
    id: 'south_atolls',
    name: '南峽潮鐘環礁（海峽南端）',
    zone: 'south_atolls',
    x: 0, z: 212, elev: 5,
    safe: false,
    note: '低潮石堤直通峽灣南端玄武岩環礁與吊貨碼頭'
  },
  training_grounds: {
    id: 'training_grounds',
    name: '布萊恩港・劍技訓練場',
    zone: 'brinehold',
    x: -124.5, z: 0, elev: 32,
    safe: true,
    note: '安全圈內 3 座黃金甲冑訓練木人・可自由測試劍技連擊、格擋與爆氣'
  }
};

/* ============================================================================
 * SAO SWORD SKILLS (10 Canonical Combat Arts across 4 Slots: dash/main/guard/burst)
 * ============================================================================ */
export const DEFAULT_EQUIPPED_SKILLS = Object.freeze({
  dash: 'sonic_leap',
  main: 'vertical_arc',
  guard: 'guard',
  burst: 'horizontal_square'
});

export const SWORD_SKILLS = Object.freeze([
  // --- Slot: dash ([Z]) ---
  {
    id: 'sonic_leap', slot: 'dash', name: '音速衝擊', en: 'Sonic Leap',
    color: '#5ab8ff', colorHex: 0x5ab8ff,
    cd: 6.0, burstGain: 22, lunge: 18, reachBonus: 2.2, wake: true, heavy: true,
    desc: '低姿突進疾躍重斬，留下藍白音爆光環與拖尾。',
    hits: [
      { at: 0.24, mult: 2.35, clip: 'SkillSlant', glyph: 'lens', scale: 2.8, chargeClip: 'SkillCharge' }
    ]
  },
  {
    id: 'rage_spike', slot: 'dash', name: '憤怒刺擊', en: 'Rage Spike',
    color: '#7fe9ff', colorHex: 0x7fe9ff,
    cd: 5.5, burstGain: 22, lunge: 19, reachBonus: 2.4, wake: true, heavy: true,
    desc: '壓低重心如箭矢直線突刺，貫穿前方甲殼防線。',
    hits: [
      { at: 0.22, mult: 2.25, clip: 'SkillThrust', glyph: 'beam', scale: 3.4 }
    ]
  },
  {
    id: 'vorpal_strike', slot: 'dash', name: '奪命擊', en: 'Vorpal Strike',
    color: '#ff3556', colorHex: 0xff3556,
    cd: 8.5, burstGain: 28, lunge: 21, reachBonus: 2.8, wake: true, heavy: true,
    desc: '蓄力右肩拉弓後釋放深紅超長距離貫穿突刺。',
    hits: [
      { at: 0.30, mult: 3.10, clip: 'SkillThrust', glyph: 'beam', scale: 4.2, chargeClip: 'SkillCharge' }
    ]
  },
  // --- Slot: main ([R] / RMB) ---
  {
    id: 'vertical_arc', slot: 'main', name: '垂直弧斬', en: 'Vertical Arc',
    color: '#7dd3fc', colorHex: 0x7dd3fc,
    cd: 5.0, burstGain: 24, lunge: 9, reachBonus: 1.8, wake: false, heavy: true,
    desc: '由上劈落再沿原線挑斬而上的經典雙段重弧劍技。',
    hits: [
      { at: 0.14, mult: 1.55, clip: 'SkillVertical', glyph: 'lens', scale: 2.6, rot: 1.57 },
      { at: 0.38, mult: 2.20, clip: 'Slash3',        glyph: 'lens', scale: 3.1, rot: -1.35 }
    ]
  },
  {
    id: 'horizontal_arc', slot: 'main', name: '水平弧斬', en: 'Horizontal Arc',
    color: '#5ab8ff', colorHex: 0x5ab8ff,
    cd: 4.8, burstGain: 24, lunge: 8, reachBonus: 2.0, wake: false, heavy: true,
    desc: '左右交替高速橫掃，範圍涵蓋前方扇形多目標。',
    hits: [
      { at: 0.14, mult: 1.50, clip: 'SkillHorizontal', glyph: 'lens', scale: 2.9, rot: 0.08 },
      { at: 0.36, mult: 1.95, clip: 'Slash2',          glyph: 'lens', scale: 3.2, rot: -0.08 }
    ]
  },
  {
    id: 'sharp_nail', slot: 'main', name: '銳爪三連', en: 'Sharp Nail',
    color: '#ff5842', colorHex: 0xff5842,
    cd: 6.0, burstGain: 28, lunge: 10, reachBonus: 1.8, wake: false, heavy: true,
    desc: '如猛獸利爪般疾速切出三道赤焰斬痕。',
    hits: [
      { at: 0.12, mult: 1.15, clip: 'Slash1',     glyph: 'lens', scale: 2.4, rot: 0.65 },
      { at: 0.28, mult: 1.20, clip: 'Slash2',     glyph: 'lens', scale: 2.5, rot: -0.52 },
      { at: 0.46, mult: 1.75, clip: 'SkillSlant', glyph: 'lens', scale: 3.1, rot: 0.15 }
    ]
  },
  {
    id: 'meteor_break', slot: 'main', name: '隕石碎殼擊', en: 'Meteor Break',
    color: '#ffd27a', colorHex: 0xffd27a,
    cd: 6.5, burstGain: 26, lunge: 11, reachBonus: 2.1, bonusShell: 1.30, wake: true, heavy: true,
    desc: '結合衝撞與破甲重劈，對鹽甲與蟹殼具額外破壞力。',
    hits: [
      { at: 0.16, mult: 1.75, clip: 'AxeHeavyCleave', glyph: 'wave', scale: 3.0 },
      { at: 0.42, mult: 2.55, clip: 'SkillSlant',     glyph: 'wave', scale: 3.8 }
    ]
  },
  // --- Slot: guard ([X]) ---
  {
    id: 'guard', slot: 'guard', name: '格擋', en: 'Guard / Parry',
    color: '#ffd27a', colorHex: 0xffd27a,
    cd: 2.2, burstGain: 0, parryBurst: 30, holdSec: 0.75, parryWindow: 0.26, factor: 0.30,
    desc: '架起武器防禦減傷 70%；於敵襲前 0.26s 舉劍觸發完美彈反（免傷＋30% 爆氣）。',
    hits: []
  },
  // --- Slot: burst ([T], requires 100% Burst energy) ---
  {
    id: 'horizontal_square', slot: 'burst', name: '水平四方斬', en: 'Horizontal Square',
    color: '#7fe9ff', colorHex: 0x7fe9ff,
    cd: 10.0, burstCost: 100, burstGain: 0, lunge: 9, reachBonus: 2.4, wake: false, heavy: true,
    desc: '四連高速水平斬擊，每一擊點亮四方光陣一邊，終擊炸裂重創！',
    hits: [
      { at: 0.14, mult: 1.65, clip: 'SkillHorizontal', glyph: 'square', param: 1, scale: 3.1 },
      { at: 0.34, mult: 1.65, clip: 'Slash2',          glyph: 'square', param: 2, scale: 3.2 },
      { at: 0.54, mult: 1.95, clip: 'Slash1',          glyph: 'square', param: 3, scale: 3.3 },
      { at: 0.78, mult: 3.40, clip: 'SkillHorizontal', glyph: 'square', param: 4, scale: 3.8 }
    ]
  },
  {
    id: 'starburst_stream', slot: 'burst', name: '星爆氣流斬', en: 'Starburst Stream',
    color: '#60b8ff', colorHex: 0x60b8ff,
    cd: 12.0, burstCost: 100, burstGain: 0, lunge: 11, reachBonus: 2.6, wake: true, heavy: true,
    desc: '六連疾風驟雨般的連攜亂舞，終擊綻放蒼藍五芒星破陣光輝！',
    hits: [
      { at: 0.10, mult: 1.10, clip: 'StarburstStream', glyph: 'lens', scale: 2.6, rot: 0.5 },
      { at: 0.24, mult: 1.10, clip: 'DualSlash',       glyph: 'lens', scale: 2.7, rot: -0.6 },
      { at: 0.38, mult: 1.20, clip: 'Slash1',          glyph: 'lens', scale: 2.8, rot: 1.1 },
      { at: 0.52, mult: 1.25, clip: 'Slash2',          glyph: 'lens', scale: 2.9, rot: -0.3 },
      { at: 0.66, mult: 1.45, clip: 'SkillSlant',      glyph: 'lens', scale: 3.2, rot: 0.8 },
      { at: 0.86, mult: 3.20, clip: 'SkillThrust',     glyph: 'star', scale: 4.0 }
    ]
  }
]);

export const SWORD_SKILL_MAP = Object.freeze(
  Object.fromEntries(SWORD_SKILLS.map((s) => [s.id, s]))
);

export const TIDE_PHASES = [
  { id: 'low_tide',     zh: '低潮通行窗',   en: 'LOW TIDE',     hours: 4.0, color: '#34e0a1', desc: '白殼鹽灘、鋼柱潮穴與迷宮底門全面開放' },
  { id: 'rising_surge', zh: '急漲湧潮警戒', en: 'RISING SURGE', hours: 1.0, color: '#ff5268', desc: '1.2m 白浪牆湧入峽谷！請立刻登上 +20m 避潮石龕或回城' },
  { id: 'high_tide',    zh: '滿潮碧海期',   en: 'HIGH TIDE',    hours: 6.0, color: '#38bdf8', desc: '底谷全淹至 +18m，通行仰賴高空鐵索吊籠與東岸斷崖棧道' },
  { id: 'ebbing_drain', zh: '退水急洩期',   en: 'EBBING DRAIN', hours: 1.0, color: '#f5b041', desc: '海水急速退去，底谷殘留極滑濕鹽泥，潮鐘即將開啟下輪低潮' }
];

export const WEATHERS = [
  { id: 'crisp_fjord_sun', zh: '晴朗銳光', wind: 7.5,  fogMult: 0.72, rain: false, note: '視野極遠，退潮鹽殼反射刺眼白光' },
  { id: 'squall_showers',  zh: '峽灣驟雨', wind: 10.2, fogMult: 1.15, rain: true,  note: '短促鹹雨沖融鹽霜，木棧道轉為濕滑' },
  { id: 'brine_valley_fog',zh: '鹹濕谷霧', wind: 6.0,  fogMult: 2.15, rain: false, note: '冷海遇暖崖升起白霧，底谷與鹽沼能見度驟降' },
  { id: 'gale_overcast',   zh: '強風鉛雲', wind: 14.8, fogMult: 1.30, rain: false, note: '超過 14 m/s 側風！未強化的懸索渡口將掛紅旗停駛' }
];

export const TAVERN_RUMORS = [
  {
    id: 'rumor_1',
    title: '異聞一：《每六十秒響一次的鋼柱心跳》',
    source: '獨行礦工 ＆ 海因茨私藏測音紀錄',
    body: '「當潮水退到 0.2m 以下、海風恰好止息的瞬間，把耳朵貼在鋼柱潮穴中央最粗的 8 公尺防鏽鋼桁架柱上——除了海浪遠去的回聲外，每隔整整 60 秒，地底深處會傳來一次沉重得像巨型齒輪咬合的規律低震。喝醉的情報商說：這座一百層的城飛在天上不掉下去，下面總得有東西一直在轉吧？」',
    hint: '💡 伏筆：連向 Act VIII 第 80 層以上裸露精密鋼構與齒輪風道。現在走到鋼柱潮穴靜聽，也能聽見 68 Hz 共鳴底下的低震。'
  },
  {
    id: 'rumor_2',
    title: '異聞二：《那位把試作刃插進鹽槽的無名客》',
    source: '鹽崖鍛造街老學徒 ＆ 第 14 層高崖老兵',
    body: '「封測尾聲，曾有一名戴焦黑皮手套、沒亮出角色游標的神秘鍛造師，在布萊恩港只住了一晚就提著高空水晶砂消失在白殼鹽灘深處。隔天退潮，鋼柱潮穴西壁裂縫裡就多出了那座歷經海水浸泡仍不鏽穿的『沉鐵淬火室』……」',
    hint: '💡 伏筆：長線一《無名鍛造大師的五把試作劍》（F014 風切 → F015 鹽浴回火 → F033 沉岩）。最低潮（水位 < 1.2m）時前往鋼柱潮穴西裂縫一探究竟！'
  },
  {
    id: 'rumor_3',
    title: '異聞三：《沉潮海閘塔原本有第五根鹽柱？》',
    source: '前封測開荒老兵',
    body: '「封測時頂層 Boss 廳中央原本還有一根最粗的第五根中心鹽柱，能把斷潮重螯・克萊斯死死卡在半場之外安全繞圈打；正式版開服後卻憑空消失，只剩廳底碎鹽基座與北壁斷裂青銅鎖鏈——沒人敢再拍胸脯保證封測打法正式版一定行。」',
    hint: '💡 實戰情報：克萊斯衝撞時只走直線。讓完好的石柱留在自己背後再側閃，牠撞上去就會露出破綻（×1.95 Break）！'
  }
];

export const MONSTER_DEFS = {
  brine_hermit: {
    id: 'brine_hermit',
    name: '鹽殼寄居蟹',
    en: 'Brine-Crust Hermit',
    lv: 26,
    hpMax: 420,
    atk: 64,
    speed: 3.4,
    aggroRange: 14,
    attackRange: 2.8,
    armored: true,
    colReward: 135,
    expReward: 160,
    dropMat: 'salt_shell_shard',
    zone: 'crustflat',
    desc: '偽裝成結晶鹽塊伏擊；厚甲抗斬擊，弱點為戰錘打擊破殼！'
  },
  reef_monitor: {
    id: 'reef_monitor',
    name: '礁霧蜥',
    en: 'Reef-Mist Monitor',
    lv: 27,
    hpMax: 470,
    atk: 72,
    speed: 4.5,
    aggroRange: 15,
    attackRange: 3.2,
    armored: false,
    leavesSlime: true,
    colReward: 155,
    expReward: 185,
    dropMat: 'fen_leather',
    zone: 'fen',
    desc: '分泌鹹濕黏液將地面摩擦驟降至 0.22，甩尾濺泥干擾視線。'
  },
  cable_osprey: {
    id: 'cable_osprey',
    name: '斷崖索翼鶚',
    en: 'Cable-Osprey',
    lv: 28,
    hpMax: 390,
    atk: 78,
    speed: 6.2,
    aggroRange: 19,
    attackRange: 3.5,
    flying: true,
    armored: false,
    colReward: 170,
    expReward: 205,
    dropMat: 'osprey_tendon',
    zone: 'cliffline',
    desc: '盤踞東岸鐵索吊橋上空，藉側風俯衝拉扯肩甲與斗篷製造失衡。'
  },
  hollow_lobster: {
    id: 'hollow_lobster',
    name: '潮穴巨螯蝦',
    en: 'Tide-Hollow Lobster',
    lv: 29,
    hpMax: 610,
    atk: 92,
    speed: 3.8,
    aggroRange: 15,
    attackRange: 4.2,
    armored: true,
    waterJet: true,
    colReward: 230,
    expReward: 260,
    dropMat: 'weathered_steel_ore',
    zone: 'rivet_hollow',
    desc: '甲殼富含風蝕精鋼礦砂，會彈尾噴射直線高壓物理水柱！'
  },
  sluice_guard: {
    id: 'sluice_guard',
    name: '海閘重裝蟹衛（菁英）',
    en: 'Sluice Armored Guard',
    lv: 30,
    hpMax: 840,
    atk: 112,
    speed: 3.2,
    aggroRange: 16,
    attackRange: 4.0,
    armored: true,
    elite: true,
    shieldFront: true,
    colReward: 380,
    expReward: 420,
    dropMat: 'sluice_gear_core',
    zone: 'labyrinth',
    desc: '守衛海閘中層配重絞盤的菁英甲獸；正面雙螯格擋，繞側或用西側洩水閥沖離！'
  },
  fjord_perch: {
    id: 'fjord_perch',
    name: '裂帆潮鱸',
    en: 'Sailfin Fjord Perch',
    lv: 26,
    hpMax: 360,
    atk: 58,
    speed: 4.4,
    aggroRange: 14,
    attackRange: 2.8,
    armored: false,
    colReward: 120,
    expReward: 145,
    dropMat: 'salt_shell_shard',
    zone: 'south_atolls',
    desc: '隨潮汐游竄在南峽環礁與鹽沼淺水的凶猛鹹水魚魔物。'
  },
  sluice_scavenger: {
    id: 'sluice_scavenger',
    name: '拾閘地精',
    en: 'Sluice Scavenger',
    lv: 28,
    hpMax: 440,
    atk: 74,
    speed: 4.8,
    aggroRange: 16,
    attackRange: 2.9,
    armored: false,
    colReward: 165,
    expReward: 195,
    dropMat: 'osprey_tendon',
    zone: 'nw_ruins',
    desc: '竊取舊海閘銅件與魚餌的狡猾地精掠奪者。'
  },
  highland_wolf: {
    id: 'highland_wolf',
    name: '松嶺霜狼',
    en: 'Highland Salt-Wolf',
    lv: 29,
    hpMax: 520,
    atk: 86,
    speed: 5.2,
    aggroRange: 18,
    attackRange: 3.1,
    armored: false,
    colReward: 210,
    expReward: 240,
    dropMat: 'fen_leather',
    zone: 'se_lighthouse',
    desc: '成群遊蕩於東西外環松林高地的耐鹽巨狼。'
  },
  ruin_sentinel: {
    id: 'ruin_sentinel',
    name: '古閘重甲哨兵（菁英）',
    en: 'Ancient Sluice Heavy Knight',
    lv: 30,
    hpMax: 920,
    atk: 118,
    speed: 3.1,
    aggroRange: 16,
    attackRange: 3.8,
    armored: true,
    elite: true,
    colReward: 420,
    expReward: 460,
    dropMat: 'sluice_gear_core',
    zone: 'nw_ruins',
    desc: '鎮守北西古閘遺跡洩壓機關的重裝鎧甲守衛。'
  }
};

export const NPC_DEFS = [
  {
    id: 'ivo',
    name: '渡索人・伊沃',
    en: 'Ivo Sorrel the Rope-Runner',
    role: '懸索信差與崖壁搜救手（系統原住民）',
    x: -50, z: 9, elev: 32, rotY: -1.75,
    coatHex: 0x1f6f73, trimHex: 0xc9a24a, hairHex: 0xd9b65c,
    catchphrase: '「吊籠一趟要等，我不用。你要是有急件，趁我還沒把早餐吃完。」',
    questIds: []
  },
  {
    id: 'nerys',
    name: '潮鐘守・妮莉絲',
    en: 'Nerys Bellwyn the Bell-Keeper',
    role: '布萊恩港值夜守鐘人（系統原住民）',
    x: -86.5, z: 19.5, elev: 32, rotY: 2.7,
    coatHex: 0x4a3f86, trimHex: 0xc8953c, hairHex: 0x232a5c,
    catchphrase: '「鐘響之前，水會先安靜。你如果聽不見那段安靜，就待在我聽得見你的地方。」',
    questIds: []
  },
  {
    id: 'heinz',
    name: '測潮人・海因茨',
    en: 'Heinz the Tide-Listener',
    role: '層主 @Lun8211 代表角色 · 測繪公證人',
    x: -78, z: 18, elev: 32, rotY: 0.7,
    coatHex: 0x1d3557, trimHex: 0xd4a359, hairHex: 0x6b7280,
    catchphrase: '「別只盯著鐘樓指針，蹲下去聽鋼柱——海水從來不撒謊，它會先用音高警告你。」',
    questIds: ['before_the_bell', 'bell_listener']
  },
  {
    id: 'marta',
    name: '渡口鐵索匠・瑪爾塔',
    en: 'Marta the Cable-Master',
    role: '主懸索渡口總管（系統原住民）',
    x: -60.0, z: 5.8, elev: 32, rotY: -1.1,
    coatHex: 0x3b424c, trimHex: 0xc28135, hairHex: 0x8b3a2b,
    catchphrase: '「紅旗掛上去就是 14 公尺側風，你拿一百萬珂爾來我也不鬆煞車閘！」',
    questIds: ['salt_convoy']
  },
  {
    id: 'tobias',
    name: '雲帆商隊鹽官・托比亞斯',
    en: 'Tobias of the Cloud-Sail Caravan',
    role: '跨層商盟鹽官（F008 ↔ F015 ↔ F022）',
    x: 64, z: 6.5, elev: 28, rotY: -2.1,
    coatHex: 0x6b533b, trimHex: 0x60a5fa, hairHex: 0x3f2e21,
    catchphrase: '「別把生活玩家當成背景板——沒有我們的鹽和防鏽油，攻略組的劍撐不過三次退潮。」',
    questIds: ['salt_convoy']
  },
  {
    id: 'klaus',
    name: '防鏽鐵匠・克勞斯',
    en: 'Klaus the Brine-Smith',
    role: '鹽崖鍛造街首席鐵匠（系統原住民）',
    x: -94.0, z: -23.4, elev: 32, rotY: 0.35,
    coatHex: 0x2b2320, trimHex: 0xe07a3c, hairHex: 0x9ca3af,
    catchphrase: '「普通水淬出來的刀，在這裡吹兩天海風就開始生紅斑。想讓高碳鋼咬住鹽峽，得用鹽去馴服它。」',
    questIds: ['quench_seal']
  },
  {
    id: 'lotti',
    name: '避潮石龕巡查員・洛緹',
    en: 'Lotti the Tide-Niche Keeper',
    role: '崖壁石龕巡查員（Tier 2 社群共創 · @bruceko）',
    x: -74, z: 36, elev: 32, rotY: -0.6,
    coatHex: 0x2f4b4a, trimHex: 0xeab308, hairHex: 0x2a2420,
    catchphrase: '「攻略可以慢，退路不能斷。下去之前，先告訴我你打算從哪一座石龕退回來。」',
    questIds: ['tide_niche_keeper']
  },
  {
    id: 'felix',
    name: '市集商人・費利克斯',
    en: 'Felix the Bazaar Merchant',
    role: '海風市集總管（S19 商店）',
    x: -208.5, z: 24.5, elev: 32, rotY: 2.45,
    coatHex: 0x4b3b2a, trimHex: 0x38bdf8, hairHex: 0x5c4632,
    catchphrase: '「西崖海風市集天天有新貨！想寄急件鹽箱去東岸嗎？報酬絕不虧待！」',
    shopId: 'brinehold_bazaar',
    questIds: ['bazaar_delivery']
  },
  {
    id: 'mina',
    name: '見習鍛造師・米娜',
    en: 'Mina the Apprentice Armorer',
    role: '海風市集裝備坊 · 燈塔潮鐘委託',
    x: -215.5, z: -20, elev: 32, rotY: 1.0,
    coatHex: 0x6b2f3f, trimHex: 0xe2c894, hairHex: 0xd98aa0,
    catchphrase: '「聽說南東岬角大燈塔的潮鐘跟西崖有和聲共鳴，能幫我去敲一次對音嗎？」',
    shopId: 'smithy_exchange',
    questIds: ['twin_beacon']
  },
  {
    id: 'ingrid',
    name: '風車鹽匠・英格麗德',
    en: 'Ingrid the Millwright',
    role: '東台風車鹽田鎮總工程師',
    x: 212, z: 16, elev: 30, rotY: 2.3,
    coatHex: 0x2e4a3d, trimHex: 0xf5b041, hairHex: 0x8b6239,
    catchphrase: '「四座風車抽上來的滷水得跟海風合拍，來幫我抓準時機校準轉速閥吧！」',
    questIds: ['windmill_sync']
  },
  {
    id: 'baron',
    name: '盾衛隊長・巴倫',
    en: 'Captain Baron (DKB)',
    role: '錨石站 DKB 先遣盾衛',
    x: 45.5, z: -116.5, elev: 22, rotY: 2.8,
    coatHex: 0xcbd5e1, trimHex: 0xb91c1c, hairHex: 0x475569,
    catchphrase: '「北西古閘的舊洩壓閥突然紊亂，清掉那隻重裝哨兵並重設燈陣機關！」',
    questIds: ['ruin_valves']
  },
  {
    id: 'otto',
    name: '斥候・奧托',
    en: 'Scout Otto',
    role: '西南鹽沼／礁灣漁村偵察員',
    x: -102.5, z: 169.5, elev: 4, rotY: -0.9,
    coatHex: 0x3b4d3b, trimHex: 0xa38b6d, hairHex: 0x52463a,
    catchphrase: '「礁灣碼頭藏著一隻走私鹽庫密碼箱，聽說解開 1A2B 暗號就能打開它！」',
    shopId: 'wharf_fishmonger',
    questIds: ['smuggler_vault']
  },
  {
    id: 'ren',
    name: '先遣騎士・蓮',
    en: 'Vanguard Knight Ren (ALS)',
    role: '北東攻略組前進營指揮官',
    x: 166, z: -140, elev: 25, rotY: 2.1,
    coatHex: 0x1e293b, trimHex: 0x60a5fa, hairHex: 0x1f2937,
    catchphrase: '「圓盤直徑整整 8.6 公里，我們正在東北部集結補給，準備支援海閘總攻！」',
    questIds: []
  }
];

export const QUEST_CATALOG = {
  before_the_bell: {
    id: 'before_the_bell',
    type: '主線戰役',
    title: '搶在鐘響之前',
    en: 'Before the Bronze Bell Tolls',
    giver: '海因茨 / 錨石站聯軍',
    summary: '在 2023 年春 DKB × ALS 聯合攻略期，驗證迷宮提前 9 分 15 秒湧潮，突破沉潮海閘塔中層三座配重絞盤，迎戰 5 血條守層 Boss 斷潮重螯・克萊斯！',
    objectives: [
      '與海因茨確認「18 分鐘相位差＋迷宮提早 9m15s 湧潮」',
      '低潮期深入北端「沉潮海閘塔」，操作 3 座青銅配重絞盤（或拉動西側洩水閥沖離蟹衛）',
      '推開頂層海閘巨門，擊敗斷潮重螯・克萊斯（點亮第 16 層轉移門）'
    ]
  },
  bell_listener: {
    id: 'bell_listener',
    type: '人物支線',
    title: '聽鐘的測潮人',
    en: 'The Bell-Listener of Brinehold',
    giver: '測潮人・海因茨',
    summary: '協助弱視測潮人海因茨在白殼鹽灘、鋼柱潮穴與迷宮北口打入三根青銅共鳴水位管，校準 9 分 15 秒潮差並獲得《校準懷錶型潮汐刻度尺》。',
    objectives: [
      '打入一號共鳴水位管（白殼鹽灘中段）',
      '打入二號共鳴水位管（鋼柱潮穴入口）',
      '打入三號共鳴水位管（沉潮海閘塔北口前）並決定是否順手修補 4 號石龕鏽斷鐵梯'
    ]
  },
  salt_convoy: {
    id: 'salt_convoy',
    type: '跨層支線',
    title: '鹽道渡口的第一班籠',
    en: 'First Cage Across the Salt Crossing',
    giver: '瑪爾塔 ＆ 托比亞斯',
    summary: '南號主鋼索斷了兩股，但雲帆商隊 20 桶峽鹽與鮮魚排迫在眉睫：你要趁低潮硬衝底谷搶交期（壓低油料價 15% 但底谷怪 +25%），還是與瑪爾塔重絞三條主鋼索（吊籠永久提速 25%＋免票＋抗風 16m/s）？',
    objectives: [
      '在西站或東岸索爾特崖了解瑪爾塔與托比亞斯的僵局',
      '分支 A（底谷搶運）：在低潮白殼鹽灘清除 3 隻攔路甲獸護送鹽車；或 分支 B（重絞主索）：收集風蝕精鋼碎塊 ×2 與沼澤韌革 ×2 交給瑪爾塔'
    ]
  },
  quench_seal: {
    id: 'quench_seal',
    type: '隱藏事件',
    title: '沉鐵淬火（退潮底谷的鍛造鐵印）',
    en: "Sunken Iron Temper & The Forgemaster's Seal",
    giver: '防鏽鐵匠・克勞斯',
    summary: '串聯 F014→F033《無名鍛造大師》長線！退潮期間於白殼鹽灘收集 3 塊「潮蝕沉鐵」，並可潛入鋼柱潮穴西側「沉鐵淬火室」拓印石碑銘文，解鎖 24h 鹽浴回火！',
    objectives: [
      '於退潮狀態（水位 ≤ 1.65m）在白殼鹽灘採集 3 塊「潮蝕沉鐵」',
      '於最低潮（水位 < 1.2m）進入鋼柱潮穴西側裂縫「沉鐵淬火室」拓印石碑或擊殺巨螯蝦',
      '回報鹽崖鍛造街鐵匠克勞斯，解鎖 24 小時鹽浴回火防鏽加工'
    ]
  },
  tide_niche_keeper: {
    id: 'tide_niche_keeper',
    type: '社群共創支線（@bruceko）',
    title: '鐘響之前，先把梯子修好',
    en: 'Before the Bell, Mend the Ladder',
    giver: '避潮石龕巡查員・洛緹',
    summary: '低潮窗開啟，北／中／南三座避潮石龕同時亮起紅記，但材料只夠修好兩座半。調查南龕箱蓋粉筆字「借繩固定傷者，北龕見，必還」，決定中央龕清窩方式與南北優先順序！',
    objectives: [
      '調查南避潮石龕空補給箱（閱讀粉筆字線索）',
      '解決中央避潮石龕寄居蟹佔窩（武力清窩 vs 以鹽漬魚餌誘遷）',
      '向洛緹回報並決定優先完整修復「北龕（攻略組）」或「南龕（採鹽人與商隊）」'
    ]
  },
  bazaar_delivery: {
    id: 'bazaar_delivery',
    type: '市集跑商支線',
    title: '西崖市集的急件鹽箱',
    en: 'Express Salt Cargo from West Bazaar',
    giver: '市集商人・費利克斯',
    summary: '把海風市集的封印精鹽急件送交東岸索爾特崖鹽官托比亞斯，賺取豐厚珂爾與防鏽油！',
    objectives: ['向西崖海風市集費利克斯接取急件', '前往東岸索爾特崖與托比亞斯交貨', '回報費利克斯領取 650 Col 與防鏽油 ×2']
  },
  windmill_sync: {
    id: 'windmill_sync',
    type: '機關校準支線',
    title: '風車鹽田的轉速校準',
    en: 'Windmill Brine-Pump Sync',
    giver: '風車鹽匠・英格麗德',
    summary: '前往東台風車鹽田鎮，使用共用「時機條」小遊戲校準抽鹵風車閥門！',
    objectives: ['前往東台風車鹽田鎮對話英格麗德', '通過「時機條」轉速校準機關', '領取 800 Col、魚排 ×3 與精鋼碎塊 ×3']
  },
  ruin_valves: {
    id: 'ruin_valves',
    type: '遺跡挑戰支線',
    title: '北西古閘的洩壓機關',
    en: 'NW Ruins Pressure-Valve Array',
    giver: '盾衛隊長・巴倫',
    summary: '清理北西古閘遺跡的重裝哨兵，並破解 3×3「燈陣」洩壓機關！',
    objectives: ['於錨石站對話巴倫接取任務', '前往北西古閘遺跡擊破或繞過重裝哨兵並解開「燈陣」', '回報領取 1,100 Col 與齒輪軸芯 ×2']
  },
  smuggler_vault: {
    id: 'smuggler_vault',
    type: '解謎尋寶支線',
    title: '南西暗礁的走私鹽庫',
    en: 'Smuggler Vault at Reef-Cove',
    giver: '斥候・奧托',
    summary: '前往西南礁灣漁村碼頭，破解走私鐵箱的 3 碼「1A2B」暗號鎖！',
    objectives: ['於海霧鹽沼對話斥候奧托', '至礁灣漁村碼頭解開密碼鐵箱', '領取 950 Col 與稀有補給']
  },
  twin_beacon: {
    id: 'twin_beacon',
    type: '探索和聲支線',
    title: '雙岬燈塔的潮鐘和聲',
    en: 'Harmonic Chime of the Twin Beacons',
    giver: '見習鍛造師・米娜',
    summary: '登上圓盤最高點的南東岬角大燈塔，以「順序記憶」敲響 4 音潮鐘和聲！',
    objectives: ['於海風市集對話米娜', '攀登南東岬角大燈塔並完成「順序記憶」鐘聲', '獲得 1,200 Col 與稱號「雙岬聽濤者」']
  }
};

Object.assign(QUEST_CATALOG, discCatalog());

export function createDefaultState() {
  return {
    col: 2800,
    lv: 27,
    exp: 140,
    expNext: 600,
    hp: 1200,
    hpMax: 1200,
    durability: 100,
    oilTimerMin: 0,
    filletBuffMin: 0,
    weaponId: 'hammer',
    character: 'kirito',
    hasBoots: false,
    hasCoat: false,
    hasDial: false,
    hasFalchion: false,
    freeCablePass: false,
    equippedSkills: { ...DEFAULT_EQUIPPED_SKILLS },
    title: '攻略先遣劍士',
    items: {
      'item-f015-salt-bath-oil': 2,
      'item-f015-smoked-fjord-fillet': 3
    },
    materials: {
      weathered_steel_ore: 0,
      salt_shell_shard: 0,
      fen_leather: 0,
      osprey_tendon: 0,
      sluice_gear_core: 0,
      fjord_fish: 0,
      salted_crab_bait: 0
    },
    quests: {
      before_the_bell: { status: 'active', step: 0, winches: [false, false, false], valvePulled: false },
      bell_listener:   { status: 'available', pipes: [false, false, false], ladderRepaired: false },
      salt_convoy:     { status: 'available', choice: null, canyonKills: 0 },
      quench_seal:     { status: 'available', choice: null, stealthLured: false, rubbed: false, sunkenIron: 0 },
      tide_niche_keeper: {
        status: 'available',
        southInspected: false,
        northRopeFound: false,
        centralResolved: null, // 'force' | 'relocated'
        priority: null         // 'north' | 'south'
      },
      bazaar_delivery: { status: 'available', delivered: false },
      windmill_sync:   { status: 'available', synced: false },
      ruin_valves:     { status: 'available', solved: false },
      smuggler_vault:  { status: 'available', opened: false },
      twin_beacon:     { status: 'available', chimed: false },
      ...discQuestState()
    },
    world_flags: { ...DEFAULT_WORLD_FLAGS },
    openedChests: {},
    shops: {},
    tideEvents: { lowGatherCount: 0, lowGatherClaimed: false, surgeRefugeClaimed: false }
  };
}

const F015_MANAGED_ITEM_PREFIX = 'item-f015-';

function isFloor015GearId(gearId) {
  return typeof gearId === 'string' && (
    gearId.startsWith(F015_MANAGED_ITEM_PREFIX) ||
    gearId.startsWith('f015-')
  );
}

const xpSteps = [600];
for (let level = 28; level <= 150; level++) {
  xpSteps.push(Math.min(Number.MAX_SAFE_INTEGER, Math.round(xpSteps.at(-1) * 1.28)));
}
export const worldExpNeed = level => xpSteps[Math.max(0, Math.min(level, 150) - 27)];
export const fieldRewards = createFieldRewards({
  floor: FLOOR, tables: fieldTable(MONSTER_DEFS, MATERIALS), patch: patchProgress, read: readProgress, need: worldExpNeed,
  growHp(w, player, growth) {
    const hp = player.hp_max + (growth.level - player.level) * 45;
    w.setPlayer({ hp, hp_max: hp });
  },
  project(w, receipt) {
    const own = GEAR.filter(g => !g.key && receipt.items.some(item => item.itemId === g.id));
    if (own.length) w.setWorld({ ...w.world(), ...Object.fromEntries(own.map(g => [g.owned, true])) });
  },
});
/** What this floor counts in the shared inventory: consumables and materials. Gear is owned or not, see GEAR. */
const BAG = [
  ...Object.values(ITEMS).filter((it) => it.category === 'consumable')
    .map((it) => ({ id: it.id, from: 'items', key: it.id, category: 'consumable', name_zh: it.name, name_en: it.en })),
  ...Object.entries(MATERIALS)
    .map(([key, m]) => ({ id: materialItemId(key), from: 'materials', key, category: 'material', name_zh: m.name, name_en: m.en }))
];
/** Unique rewards are key items (they cannot be sold or dropped on another floor); shop gear is ordinary equipment. */
const GEAR = [
  { id: 'item-f015-hemp-cleat-boots', owned: 'hasBoots', slot: 'boots' },
  { id: 'item-f015-brine-mist-coat', owned: 'hasCoat', slot: 'coat_armor' },
  { id: 'item-f015-tide-gauge-dial', owned: 'hasDial', slot: 'accessory', key: true },
  { id: 'item-f015-tide-cleaver-falchion', owned: 'hasFalchion', key: true }
];

function isFloor015WorldFlag(key) {
  return typeof key === 'string' && (
    key.startsWith('flag_f015_') ||
    Object.hasOwn(DEFAULT_WORLD_FLAGS, key)
  );
}

export function loadPersistedState() {
  const st = createDefaultState();
  try {
    const save = readProgress();
    if (!save) { base = remember(st); return st; } // another tab may write first: this page still only adds its own changes
    if (save.world_flags && typeof save.world_flags === 'object') {
      for (const [k, v] of Object.entries(save.world_flags)) {
        if (isFloor015WorldFlag(k)) {
          st.world_flags[k] = v;
        }
      }
    }
    if (save.progression?.cleared_bosses?.includes(15)) {
      st.world_flags.flag_f015_boss_cleared = true;
    }
    if (save.progression?.last_attack_bonuses?.includes('item-f015-tide-cleaver-falchion')) {
      st.hasFalchion = true;
    }
    const worldSnap = (save.floor015_world && typeof save.floor015_world === 'object')
      ? save.floor015_world
      : null;
    if (worldSnap) {
      const w = worldSnap;
      if (typeof w.col === 'number' && Number.isFinite(w.col)) st.col = Math.max(0, Math.round(w.col));
      if (typeof w.lv === 'number' && Number.isFinite(w.lv)) st.lv = Math.min(150, Math.max(1, Math.round(w.lv)));
      if (typeof w.exp === 'number' && Number.isFinite(w.exp)) st.exp = Math.max(0, Math.round(w.exp));
      if (typeof w.hp === 'number' && Number.isFinite(w.hp)) st.hp = Math.max(0, Math.round(w.hp));
      if (typeof w.durability === 'number' && Number.isFinite(w.durability)) st.durability = w.durability;
      if (typeof w.oilTimerMin === 'number' && Number.isFinite(w.oilTimerMin)) st.oilTimerMin = w.oilTimerMin;
      if (typeof w.filletBuffMin === 'number' && Number.isFinite(w.filletBuffMin)) st.filletBuffMin = w.filletBuffMin;
      if (w.weaponId && WEAPONS[w.weaponId]) st.weaponId = w.weaponId;
      st.character = heroId(w.character);
      if (typeof w.hasBoots === 'boolean') st.hasBoots = w.hasBoots;
      if (typeof w.hasCoat === 'boolean') st.hasCoat = w.hasCoat;
      if (typeof w.hasDial === 'boolean') st.hasDial = w.hasDial;
      if (typeof w.hasFalchion === 'boolean') st.hasFalchion = st.hasFalchion || w.hasFalchion;
      if (typeof w.freeCablePass === 'boolean') st.freeCablePass = w.freeCablePass;
      if (w.title) st.title = w.title;
      if (w.forge && typeof w.forge === 'object') st.forge = w.forge;
      if (w.lifeSkills && typeof w.lifeSkills === 'object') st.lifeSkills = w.lifeSkills;
      if (w.items && typeof w.items === 'object') Object.assign(st.items, w.items);
      if (w.materials && typeof w.materials === 'object') Object.assign(st.materials, w.materials);
      if (w.quests && typeof w.quests === 'object') {
        for (const k of Object.keys(st.quests)) {
          if (w.quests[k]) Object.assign(st.quests[k], w.quests[k]);
        }
      }
      backfillOuterQuestFlags(st);
      if (w.openedChests && typeof w.openedChests === 'object') st.openedChests = { ...w.openedChests };
      if (w.visitedSites && typeof w.visitedSites === 'object') st.visitedSites = { ...w.visitedSites };
      if (w.shops && typeof w.shops === 'object') st.shops = { ...w.shops };
      if (w.equippedSkills && typeof w.equippedSkills === 'object') {
        for (const slot of ['dash', 'main', 'guard', 'burst']) {
          const id = w.equippedSkills[slot];
          if (id && SWORD_SKILL_MAP[id]?.slot === slot) st.equippedSkills[slot] = id;
        }
      }
      if (w.tideEvents && typeof w.tideEvents === 'object') Object.assign(st.tideEvents, w.tideEvents);
    }
    // Once this floor has filled the shared inventory, that is where the counts live: another floor may have used some
    if (worldSnap?.bag === 1 && Array.isArray(save.inventory?.items)) {
      for (const b of BAG) {
        st[b.from][b.key] = save.inventory.items.reduce((n, it) => n + (it.item_id === b.id ? it.qty : 0), 0);
      }
    }
    // Authoritative cross-floor sync from save.player (falls back to floor015_world or defaults when absent)
    // A character no floor has levelled or paid yet is only a stand-in: this floor's own starting values hold,
    // whether another floor made the save or the player started over. The first write then settles the character.
    const sharedPlayer = (save.player && typeof save.player === 'object' && !unpaid(save)) ? save.player : null;
    if (sharedPlayer) {
      if (typeof sharedPlayer.level === 'number' && Number.isFinite(sharedPlayer.level)) {
        st.lv = Math.min(150, Math.max(1, Math.round(sharedPlayer.level)));
      }
      if (typeof sharedPlayer.col === 'number' && Number.isFinite(sharedPlayer.col)) {
        st.col = Math.max(0, Math.round(sharedPlayer.col));
      }
      if (typeof sharedPlayer.exp === 'number' && Number.isFinite(sharedPlayer.exp)) {
        st.exp = Math.max(0, Math.round(sharedPlayer.exp));
      }
    }
    // The shared save holds one resume point for the whole tower; after a visit elsewhere this floor uses its own note
    const ownPoint = typeof worldSnap?.safePoint === 'string' ? worldSnap.safePoint : null;
    st.safePoint = (save.progression?.resume?.floor === 15 ? save.progression.resume.safe_point : null) ?? ownPoint;
    if (st.world_flags.flag_f015_boss_cleared) {
      st.quests.before_the_bell.status = 'completed';
    }
    if (st.world_flags.flag_f015_resonance_pipes_calibrated) {
      st.quests.bell_listener.status = 'completed';
      st.hasDial = true;
    }
    if (st.world_flags.flag_f015_cableway_reinforced) {
      st.freeCablePass = true;
    }
    const baseHpMax = st.hasCoat ? 1260 : 1200;
    const sharedHpMax = (sharedPlayer && typeof sharedPlayer.hp_max === 'number' && Number.isFinite(sharedPlayer.hp_max))
      ? Math.max(1, Math.round(sharedPlayer.hp_max))
      : 0;
    const worldHpMax = (worldSnap && typeof worldSnap.hpMax === 'number' && Number.isFinite(worldSnap.hpMax))
      ? Math.max(1, Math.round(worldSnap.hpMax))
      : 0;
    st.hpMax = Math.max(baseHpMax, sharedHpMax, worldHpMax);
    if (
      sharedPlayer &&
      typeof sharedPlayer.hp === 'number' &&
      Number.isFinite(sharedPlayer.hp) &&
      (!worldSnap || typeof worldSnap.hp !== 'number' || !Number.isFinite(worldSnap.hp))
    ) {
      st.hp = Math.max(0, Math.min(st.hpMax, Math.round(sharedPlayer.hp)));
    } else {
      st.hp = Math.max(0, Math.min(st.hpMax, Math.round(st.hp)));
    }
  } catch {}
  st.expNext = worldExpNeed(st.lv);
  base = remember(st, readProgress());
  return st;
}

/** Amounts shared with other floors, as this page last read or wrote them. Only the difference is ever written. */
let base = null;
/** The starting Col and EXP are on screen as soon as the page opens, but in the save only after the first write. */
function remember(st, save = null) {
  const own = save?.floor015_world || {}, sent = snapshot(st);
  // What the save says wins over what loading worked out, so that anything worked out counts as this page's change
  for (const k of Object.keys(sent.world)) if (own[k] !== undefined) sent.world[k] = structuredClone(own[k]);
  const start = !save || unpaid(save) ? { col: whole(st.col), exp: whole(st.exp) } : null;
  return { ...tally(st), start, sent };
}
const whole = (n) => Math.max(0, Math.floor(Number(n) || 0));
const tally = (st) => ({
  col: Math.max(0, Math.round(st.col)),
  exp: Math.max(0, Math.round(st.exp)),
  lv: st.lv,
  expNext: st.expNext,
  bag: Object.fromEntries(BAG.map((b) => [b.id, whole(st[b.from]?.[b.key])]))
});

/** One-time rewards given on this page that the save has not confirmed yet: id -> { id, col, exp, lv, expNext, hpMax, bag, state }. */
const unsettled = new Map();
let onRepeat = null;
/** `fn(id)` runs when a reward already shown as paid turns out to have been claimed in another tab. */
export const onRewardRepeat = (fn) => { onRepeat = fn; };
const NUMBERS = ['col', 'exp', 'lv', 'expNext', 'hpMax'];
const purse = (st) => ({
  ...Object.fromEntries(NUMBERS.map((k) => [k, Number(st[k]) || 0])),
  bag: Object.fromEntries(BAG.map((b) => [b.id, Number(st[b.from]?.[b.key]) || 0]))
});
function takeBack(st, gave) {
  for (const k of NUMBERS) if (gave[k]) st[k] = Math.max(0, st[k] - gave[k]);
  for (const b of BAG) if (gave.bag[b.id]) st[b.from][b.key] = Math.max(0, st[b.from][b.key] - gave.bag[b.id]);
  st.hp = Math.min(st.hp, st.hpMax);
}
/**
 * Gives a reward that one save may receive only once. `pay()` changes `st` at once; the next persistState() records the claim
 * in the same write as the amounts. Returns false when it was claimed before: flags, titles and gear from `pay()` stay, amounts do not.
 */
export function payReward(st, id, pay) {
  const had = purse(st);
  pay();
  const has = purse(st);
  const gave = { id, state: '', bag: Object.fromEntries(BAG.map((b) => [b.id, has.bag[b.id] - had.bag[b.id]])) };
  for (const k of NUMBERS) gave[k] = has[k] - had[k];
  if (unsettled.has(id) || isRewardClaimed(readProgress(), FLOOR, id)) { takeBack(st, gave); return false; }
  unsettled.set(id, gave);
  return true;
}
const CLAIMABLE = /^[a-z0-9][a-z0-9_.-]{0,63}$/; // what the shared module takes; one odd id must not stop the whole save
/** Rewards a floor-015 world snapshot shows as received, from before claims were recorded. */
function paidBefore(world) {
  const ids = Object.entries(world.quests || {}).filter(([k, q]) => k !== 'before_the_bell' && q?.status === 'completed').map(([k]) => `quest.${k}`);
  for (const [k, open] of Object.entries(world.openedChests || {})) if (open) ids.push(`chest.${k}`);
  if (world.tideEvents?.lowGatherClaimed) ids.push('event.low_gather');
  if (world.tideEvents?.surgeRefugeClaimed) ids.push('event.surge_refuge');
  if (world.quests?.tide_niche_keeper?.leftSupply) ids.push('gift.lotti_supply');
  return ids.filter((id) => CLAIMABLE.test(id));
}

/** Everything of `st` that goes into the save, copied: the write runs a moment later, while the world keeps changing. */
function snapshot(st) {
  return structuredClone({
    lv: Math.min(150, Math.max(1, Math.round(st.lv))),
    hp: Math.max(0, Math.round(st.hp)),
    hpMax: Math.max(1, Math.round(st.hpMax)),
    weaponId: st.weaponId,
    weaponPicked: !!st._weaponEquipped,
    owned: Object.fromEntries(GEAR.map((g) => [g.id, !!st[g.owned]])),
    flags: Object.fromEntries(Object.entries(st.world_flags || {}).filter(([k]) => isFloor015WorldFlag(k))),
    world: {
      hp: Math.max(0, Math.round(st.hp)),
      hpMax: Math.max(1, Math.round(st.hpMax)),
      durability: st.durability,
      oilTimerMin: st.oilTimerMin,
      filletBuffMin: st.filletBuffMin,
      weaponId: st.weaponId,
      character: heroId(st.character),
      hasBoots: st.hasBoots,
      hasCoat: st.hasCoat,
      hasDial: st.hasDial,
      hasFalchion: st.hasFalchion,
      freeCablePass: st.freeCablePass,
      title: st.title,
      quests: st.quests,
      lifeSkills: st.lifeSkills || null,
      openedChests: st.openedChests || {},
      visitedSites: st.visitedSites || {},
      shops: st.shops || {},
      forge: st.forge || null,
      equippedSkills: st.equippedSkills || { ...DEFAULT_EQUIPPED_SKILLS },
      tideEvents: st.tideEvents || null,
      safePoint: st.safePoint ?? null
    },
    safePoint: st.safePoint ?? null
  });
}

/** Saves the world state. Returns a promise, but callers need not wait: writes queue up in order. */
let fieldPending = null;
export function persistState(st) {
  if (fieldPending) return fieldPending.then(() => persistState(st));
  return persistSnapshot(st);
}

function persistSnapshot(st) {
  const now = tally(st), snap = snapshot(st);
  const claims = [...unsettled.values()]; // kept by reference: an earlier write may settle them while this one waits
  return patchLatest((w) => writeWorld(w, snap, now, base, claims), ({ value }) => {
    base = { ...value.now, start: null, sent: { ...snap, world: { ...snap.world, quests: value.world.quests } } };
    // Another tab's finished quests, opened chests and gear show here too, so this page cannot do them again or undo them
    adopt(st, snap.world, Object.fromEntries(SHOWN.map((k) => [k, value.world[k]])));
    adopt(st.world_flags, snap.flags, value.flags);
    for (const gave of claims) {
      if (gave.state) continue;
      gave.state = value.repeats.includes(gave.id) ? 'repeat' : 'paid';
      unsettled.delete(gave.id);
      if (gave.state === 'repeat') { takeBack(st, gave); onRepeat?.(gave.id); }
    }
  });
}

export function settleWorldField(st, ticket) {
  const previous = fieldPending ?? Promise.resolve();
  const job = previous.then(async () => {
    const saved = await persistSnapshot(st);
    if (!saved.ok) return saved;
    const receipt = await fieldRewards.settle(ticket);
    if (!receipt.ok || receipt.status !== 'paid') return receipt;
    const { growth, col, items } = receipt;
    st.col += col;
    st.exp = Math.max(0, growth.exp + st.exp - base.exp);
    st.lv = Math.max(st.lv, growth.level);
    st.expNext = worldExpNeed(st.lv);
    if (growth.level > growth.fromLevel) {
      st.hpMax = Math.max(st.hpMax, receipt.doc.player.hp_max);
      st.hp = st.hpMax;
    }
    base = { ...base, col: base.col + col, exp: growth.exp, lv: growth.level, expNext: worldExpNeed(growth.level),
      bag: { ...base.bag } };
    for (const item of items) {
      const gear = GEAR.find(entry => entry.id === item.itemId && !entry.key);
      if (gear) st[gear.owned] = true;
      const local = BAG.find(entry => entry.id === item.itemId);
      if (!local) continue;
      st[local.from][local.key] = (st[local.from][local.key] ?? 0) + item.qty;
      base.bag[item.itemId] = (base.bag[item.itemId] ?? 0) + item.qty;
    }
    return receipt;
  }).catch(error => ({ ok: false, status: 'rejected', reason: String(error) }));
  fieldPending = job;
  job.then(() => { if (fieldPending === job) fieldPending = null; });
  return job;
}

/**
 * Applies one world snapshot to the shared save through the module's writer. Exported for tests.
 * Returns the amounts and world really written, and the ids in `claims` that another tab had already claimed.
 */
export function writeWorld(w, snap, now, before = base, claims = []) {
  const cur = w.get();
  const fresh = cur.save_meta?.placeholder_player === true;
  const world = cur.floor015_world || {};
  for (const id of paidBefore(world)) w.claimReward(id, () => {});
  const repeats = [];
  for (const gave of claims) {
    // The amounts are part of this snapshot already, so a first claim only needs its record
    if (gave.state === 'paid' || (!gave.state && w.claimReward(gave.id, () => {}))) continue;
    if (!gave.state) repeats.push(gave.id);
    now = {
      ...now,
      ...(now.lv ? { lv: now.lv - gave.lv, expNext: now.expNext - gave.expNext } : {}),
      col: Math.max(0, now.col - gave.col),
      exp: Math.max(0, now.exp - gave.exp),
      bag: Object.fromEntries(Object.entries(now.bag).map(([id, n]) => [id, Math.max(0, n - gave.bag[id])]))
    };
    const hpMax = snap.hpMax - gave.hpMax, hp = Math.min(snap.hp, hpMax);
    snap = { ...snap, lv: snap.lv - gave.lv, hpMax, hp, world: { ...snap.world, hpMax, hp } };
  }
  const merged = mergeWorld(before?.sent, snap, cur);
  const spot = 'safePoint' in merged.world ? merged.world.safePoint : snap.safePoint;
  w.enterFloor(spot ? { scene: 'world', safePoint: spot } : {});

  const both = !unpaid(cur) && mergeLevel(before, now, cur.player);
  w.raiseLevel(both ? Math.min(150, both.level) : snap.lv);
  const handle = playerId();
  if (handle) w.setPlayer({ handle });
  // Another tab may have paid into the save since this page opened: add this page's own change to it, never replace it
  if (unpaid(cur)) w.setPlayer({ col: now.col, exp: now.exp });
  else if (before) {
    // Another floor paid first, after this page had already shown its starting money: the player keeps both
    const start = before.start && !cur.floor015_world && !isRewardClaimed(cur, FLOOR, START_CLAIM) ? before.start : { col: 0, exp: 0 };
    if (!w.addCol(now.col - before.col + start.col)) w.setPlayer({ col: 0 });
    if (both) w.setPlayer({ exp: both.exp });
    else if (!w.addExp(now.exp - before.exp + start.exp)) w.setPlayer({ exp: 0 });
  }
  const hpMax = fresh ? snap.hpMax : Math.max(snap.hpMax, cur.player.hp_max + (both ? both.ups * 45 : 0));
  w.setPlayer({ hp_max: hpMax, hp: Math.min(hpMax, snap.hp) });

  for (const [name, value] of Object.entries(merged.flags)) w.setFlag(name, value);
  if (merged.flags.flag_f015_boss_cleared) w.clearBoss();
  const owned = Object.fromEntries(GEAR.map((g) => [g.id, !!(merged.world[g.owned] ?? snap.owned[g.id])]));
  if (owned['item-f015-tide-cleaver-falchion']) w.addLastAttackBonus('item-f015-tide-cleaver-falchion');

  for (const b of BAG) {
    const extra = { category: b.category, name_zh: b.name_zh, ...(b.name_en ? { name_en: b.name_en } : {}) };
    const have = w.count(b.id);
    let want = now.bag[b.id];
    if (world.bag === 1 && before) want = Math.max(0, have + want - before.bag[b.id]);
    // Entries from this floor's old saves carry no category: take them out and put them back sorted
    const untagged = cur.inventory.items.some((it) => it.item_id === b.id && !('category' in it));
    if (have && (untagged || want < have)) w.removeItem(b.id, untagged ? have : have - want);
    const add = want - (untagged ? 0 : Math.min(have, want));
    if (add > 0) w.addItem(b.id, add, extra);
  }

  // Gear is handed over once; what another floor does with ordinary gear afterwards stands
  const given = new Set(Array.isArray(world.given) ? world.given : []);
  const give = (id, info, key) => {
    if (given.has(id)) return;
    const names = { name_zh: info.name, ...(info.en ? { name_en: info.en } : {}) };
    const old = w.count(id);
    if (key) {
      if (!w.hasKeyItem(id) || old) w.addKeyItem({ item_id: id, category: 'equipment', ...names });
    } else {
      if (old && !cur.inventory.items.some((it) => it.item_id === id && it.category === 'equipment')) w.removeItem(id, old);
      if (!w.count(id)) w.addItem(id, 1, { category: 'equipment', ...names });
    }
    given.add(id);
  };
  for (const g of GEAR) if (owned[g.id]) give(g.id, ITEMS[g.id], g.key);
  for (const id of ['hammer', 'sword', 'rapier']) give(`f015-${id}`, WEAPONS[id], false);

  const worn = w.get().inventory.equipped;
  const weapon = merged.world.weaponId ?? snap.weaponId;
  const hand = weapon === 'falchion' ? 'item-f015-tide-cleaver-falchion' : `f015-${weapon}`;
  if (!worn.main_hand || isFloor015GearId(worn.main_hand) || snap.weaponPicked) w.equip('main_hand', hand);
  for (const g of GEAR) {
    if (!g.slot) continue;
    if (owned[g.id]) w.equip(g.slot, g.id);
    else if (isFloor015GearId(worn[g.slot])) w.equip(g.slot, null);
  }

  const { items, materials, col, lv, exp, ...kept } = world; // now in the shared inventory and player
  w.setWorld({ ...kept, ...merged.world, bag: 1, given: [...given] });
  return { now, repeats, ...merged };
}

const playerId = () => { try { return localStorage.getItem('sao_player_id'); } catch { return null; } };

export function getPrice(basePrice, category, flags) {
  let p = basePrice;
  if (flags.flag_f015_salt_convoy_canyon_route && (category === 'oil' || category === 'food')) {
    p = Math.round(p * 0.85);
  } else if (flags.flag_f015_cableway_reinforced && !flags.flag_f015_boss_cleared && category === 'food') {
    p = Math.round(p * 1.05);
  }
  if (flags.flag_f015_north_niche_prioritized && category === 'food') {
    p = Math.round(p * 1.10);
  }
  return p;
}
