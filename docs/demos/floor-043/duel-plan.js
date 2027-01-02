// 戰鬥用的資料：劍技、怪物、招式和營地。不碰畫面，Node 可以直接測。
// 劍技的起手、有效格、收招硬直和弱點倍率取自 systems/skills/sword-skills/，時間以每秒六十格計。
// power 是相對普通攻擊的倍率。水平四方斬沿用技能檔，其餘四招是本層暫定值。
import { goods } from './arms-plan.js';
import { goods as carried } from './carry-plan.js';
import { outlawPlans, outlaws } from './outlaws.js';
import { corner, step } from './layout.js';
import { furnace, herd, kilns } from './kiln-plan.js';
import { forges, foundry, swarm } from './rail-plan.js';
import { executioner, patrol, quarries, remnants } from './quarry-plan.js';
import { grove, woods } from './root-plan.js';
import { arbiter, brood, tides } from './tide-plan.js';
import { garrison, wardens } from './spire-plan.js';
import { crowns, throne } from './crown-plan.js';

const { sin, cos, PI, round, pow, max, min } = Math;
const f = (n) => n / 60;

// ---- 劍技 ----
// pose 是發動時的架勢：站定、前踏、側步、後撤，另有一招獨立按鍵。reach、half 是判定的半徑和半角。
export const skills = [
  { id: 'slant', name: ['斜斬', 'Slant'], pose: 'still', pre: f(12), hits: [{ at: f(15), power: 1.7 }], end: f(18), post: 0.3, weak: 1.3, reach: 2.5, half: 0.9, step: 0.5, clip: 'SkillSlant', look: 'silver' },
  { id: 'rage_spike', name: ['憤怒刺擊', 'Rage Spike'], pose: 'fore', pre: f(18), hits: [{ at: f(26), power: 1.9 }], end: f(28), post: 0.4, weak: 1.4 / 1.1, reach: 2.7, half: 0.6, step: 4.6, clip: 'SkillThrust', look: 'cyan', thrust: true },
  { id: 'horizontal', name: ['水平斬', 'Horizontal'], pose: 'side', pre: f(14), hits: [{ at: f(18), power: 1.5 }], end: f(22), post: 0.33, weak: 1.25, reach: 2.8, half: 1.75, step: 0.4, clip: 'SkillHorizontal', look: 'blue' },
  { id: 'vertical_arc', name: ['垂直弧形斬', 'Vertical Arc'], pose: 'back', pre: f(16), hits: [{ at: f(20), power: 1.35 }, { at: f(28), power: 1.45 }], end: f(30), post: 0.43, weak: 1.35 / 1.05, reach: 2.6, half: 0.7, step: 0.7, clip: 'SkillVertical', look: 'cyan' },
  {
    id: 'horizontal_square', name: ['水平四方斬', 'Horizontal Square'], pose: 'burst', pre: f(18),
    hits: [{ at: f(21), power: 1.49 }, { at: f(32), power: 1.49 }, { at: f(43), power: 1.71 }, { at: f(57), power: 3.31 }],
    end: f(60), post: 0.6, weak: 1.25, reach: 2.8, half: 1.6, step: 1.4, clip: 'SkillHorizontal', look: 'blue',
  },
];
export const skillOf = (id) => skills.find((s) => s.id === id);
// 三段普通攻擊。時間對齊共用主角的 Slash1 到 Slash3。
export const slashes = [
  { clip: 'Slash1', dur: 0.5, at: 0.25, open: 0.33, power: 0.92 },
  { clip: 'Slash2', dur: 0.5, at: 0.25, open: 0.33, power: 0.92 },
  { clip: 'Slash3', dur: 0.583, at: 0.333, open: 0.46, power: 1.16 },
].map((s) => ({ ...s, reach: 2.35, half: 1.05, step: 0.45 }));

// ---- 數值 ----
export const expToNext = (lv) => round(120 * pow(lv, 1.85));
export const might = (lv) => round(lv * 6.4);
// 怪物等級比玩家低八級以上只剩一成經驗，低十二級以上沒有。
export const decay = (lv, foe) => (lv - foe >= 12 ? 0 : lv - foe >= 8 ? 0.1 : 1);
// 等級差對傷害的影響，每級四個百分點。
export const edge = (from, to) => min(1.6, max(0.4, 1 + (from - to) * 0.04));

// ---- 怪物 ----
// 傷害是玩家血量上限的比例，由雙方等級差調整。cone、ring、lane 和共用地面預警的範圍相同。
const cone = (radius, halfAngle) => ({ radius, halfAngle }),
  ring = (radius) => ({ radius, halfAngle: PI }),
  lane = (length, width) => ({ length, width });
export const kinds = {
  puppet: {
    name: ['線軸木傀', 'Spool Puppet'],
    model: 'models/monsters/purple-spool-puppet.glb',
    tall: 1.3,
    body: 0.42,
    bars: 1,
    toughness: 5.6,
    poise: 3,
    pace: 3.3,
    sight: 11,
    near: 1.75,
    exp: 90,
    col: [120, 180],
    drops: [{ id: 'mat_f043_spool_core', odds: 0.6 }, { id: 'mat_f043_tung_oil', odds: 0.3 }],
    moves: [
      { id: 'thrust', name: ['雙針突刺', 'Twin Needles'], clip: 'thrust', wind: 0.62, area: lane(2.5, 1), hits: [{ at: 0, dmg: 0.045 }, { at: 0.24, dmg: 0.045, gives: 'bleed' }], rest: 0.75, from: 0, to: 2.4, odds: 5 },
      { id: 'threads', name: ['紅線纏繞', 'Red Threads'], clip: 'spin', wind: 0.95, area: ring(2.9), hits: [{ at: 0.1, dmg: 0.05, gives: 'bound' }], rest: 0.95, from: 0, to: 2.8, odds: 2 },
      // 低頭衝撞。衝的時候彈開普通攻擊，擋不住，只能閃開、彈反或用劍技打斷。
      { id: 'thimble', name: ['頂針鐵頭功', 'Thimble Charge'], clip: 'charge', wind: 0.9, area: lane(6.4, 1.3), hits: [{ at: 0.12, dmg: 0.11 }], dash: 5.4, over: 0.34, rest: 1.15, from: 3, to: 6.6, odds: 4, armour: true, crush: true },
    ],
  },
  shears: {
    name: ['紅綢剪娘', 'Crimson Shears'],
    model: 'models/monsters/purple-crimson-shears.glb',
    tall: 2.05,
    body: 0.5,
    bars: 2,
    named: true,
    toughness: 27,
    poise: 9,
    pace: 4.1,
    sight: 13,
    near: 2.2,
    exp: 14,
    col: [650, 900],
    drops: [{ id: 'mat_f043_crimson_blade', odds: 1, qty: 2 }, { id: 'mat_f043_tung_oil', odds: 1 }],
    moves: [
      { id: 'cross', name: ['交錯雙剪', 'Cross Shears'], clip: 'cross', wind: 0.66, area: cone(3, 1), hits: [{ at: 0, dmg: 0.075 }, { at: 0.34, dmg: 0.085 }], rest: 0.7, from: 0, to: 3, odds: 5 },
      { id: 'needles', name: ['飛針亂舞', 'Needle Storm'], clip: 'volley', wind: 0.95, area: cone(9, 0.42), hits: [{ at: 0.12, dmg: 0.07, gives: 'bound' }], rest: 0.8, from: 3.2, to: 9, odds: 4, nets: 3 },
      // 半血以後才用。被紅線纏住時吃到就是處決。
      { id: 'execution', name: ['織命絞殺', 'Thread-Cutter'], clip: 'sever', wind: 1.45, area: lane(4.6, 1.7), hits: [{ at: 0, dmg: 0.24, doom: 2 }], rest: 1.35, from: 0, to: 4.4, odds: 3, late: true, armour: true, crush: true },
    ],
    // 金蟬脫殼：被破招時抽身後退，原地留下會爆開的替身。
    escape: { back: 5.5, fuse: 1.5, area: ring(2.6), dmg: 0.14, every: 11 },
  },
};
// 紅線纏住時走得慢，也不能閃避。流血沿用共用規則的比例。
// 不拔劍、帶著紅絲潤軸桐油走近木傀，可以替它上油。修好的那隻不再動手，還會幫忙一次。
export const mend = { near: 2.3, dur: 1.3, voice: 3.2, reel: 2, pull: 2, reach: 34, item: 'mat_f043_silk_oil' };
// 幼鹿要換的是校準微齒輪。
export const cog = 'mat_f043_calibration_cog';
// 藥罐蟲餵一口純淨蜂蜜，就不再噴毒。
export const honey = 'cons_f043_pure_honey';
// 雛怪聽見冷銀小鈴，籠裡的冷晶就穩下來。
export const bell = 'mat_f043_silver_bell';
// 獵犬的骨瓷殼裂了，補一層釉，牠就認得人。
export const glaze = 'mat_f043_porcelain_glaze';
export const planOf = (kind) => kinds[kind] ?? woods[kind] ?? kilns[kind] ?? forges[kind] ?? tides[kind] ?? quarries[kind] ?? wardens[kind] ?? crowns[kind] ?? outlawPlans[kind];
export const ailments = {
  bound: { seconds: 2.4, pace: 0.35, name: '紅線束縛', glyph: '縛', text: '移動變慢，不能閃避' },
  thorned: { seconds: 0.6, pace: 0.65, name: '荊棘纏繞', glyph: '棘', text: '移動變慢' },
  jarred: { seconds: 0.9, pace: 0.6, name: '腳下一震', glyph: '震', text: '移動變慢' },
  drawn: { seconds: 0.3, pace: 0.8, name: '星軌牽引', glyph: '引', text: '被往中心拉，移動變慢' },
  scorched: { seconds: 4, every: 1, percent: 0.008, name: '灼傷', glyph: '灼', text: '持續失去生命' },
  amber: { seconds: 3, every: 1, percent: 0.007, pace: 0.7, name: '琥珀灼蝕', glyph: '珀', text: '移動變慢，持續失去生命' },
  venom: { seconds: 8, every: 1, percent: 0.007, name: '蠍毒', glyph: '毒', text: '持續失去生命' },
  sundered: { seconds: 8, name: '破甲', glyph: '破', text: '受到的傷害 +15%' },
  sunken: { seconds: 0.4, pace: 0.6, name: '流沙緩行', glyph: '沙', text: '移動變慢，閃避只剩一半遠' },
  lamed: { seconds: 1.5, pace: 0.75, name: '撕裂瘸行', glyph: '瘸', text: '移動變慢' },
  quaked: { seconds: 1.5, name: '地震眩暈', glyph: '震', text: '暫時動不了' },
  ringing: { seconds: 1.5, name: '耳鳴震暈', glyph: '鳴', text: '暫時動不了' },
  gilded: { seconds: 0.4, name: '重力鎏金', glyph: '重', text: '移動和閃避變慢' },
  chilled: { seconds: 4, pace: 0.65, name: '急凍', glyph: '凍', text: '移動變慢' },
  smothered: { seconds: 1.1, pace: 0.62, name: '焦油煙霧', glyph: '霧', text: '移動變慢，看不清四周' },
  waterlogged: { seconds: 3, pace: 0.6, name: '水鎖', glyph: '水', text: '移動變慢' },
  branded: { seconds: 6, name: '白刃印記', glyph: '印', text: '每一道印記多受 5% 傷害' },
  bleed: { seconds: 6, every: 1, percent: 0.004, name: '出血', glyph: '血', text: '持續失去生命' },
};
// 榛婆的焦糖蜜餅：十五分鐘內體力上限多一成五，體力回得快兩成。
export const buffs = {
  meal: { name: '焦糖蜜餅', glyph: '餅', text: '生命上限 +15%，體力回復 +20%' },
  tea: { name: '星芒五色花茶', glyph: '茶', text: '異常狀態抗性 +20%' },
};
export const meal = { share: 0.15, breath: 0.2, seconds: 900, big: 1500 };
export const loot = {
  cons_f043_guild_teleport: { name_zh: '行會集體轉移結晶', name_en: 'Guild Group Teleport Crystal' },
  mat_f043_spool_core: { name_zh: '紅線木軸', name_en: 'Red Thread Spool' },
  mat_f043_tung_oil: { name_zh: '桐油', name_en: 'Tung Oil' },
  mat_f043_crimson_blade: { name_zh: '紅綢剪片', name_en: 'Crimson Shear Blade' },
  mat_f043_silk_oil: { name_zh: '紅絲潤軸桐油', name_en: 'Red-Silk Spindle Oil' },
  mat_f043_grove_salve: { name_zh: '林下粉英冷膏', name_en: 'Woodland Blossom Salve' },
  mat_f043_axle_hub: { name_zh: '千年軸木輪轂', name_en: 'Millennial Axle Hub' },
  mat_f043_porcelain_plate: { name_zh: '蒼骨白瓷隔熱片', name_en: 'Canggu’s Porcelain Heat Plate' },
  mat_f043_pressure_gear: { name_zh: '星盤測壓齒輪', name_en: 'Astrolabe Pressure Gear' },
  mat_f043_gauge_glass: { name_zh: '測壓玻璃鏡片', name_en: 'Gauge Glass' },
  mat_f043_calibration_cog: { name_zh: '星盤校準微齒輪', name_en: 'Astrolabe Calibration Cog' },
  mat_f043_blossom: { name_zh: '林下粉英', name_en: 'Woodland Blossom' },
  mat_f043_canvas: { name_zh: '帆布', name_en: 'Canvas' },
  mat_f043_kiln_bearing: { name_zh: '窯燒軸瓦', name_en: 'Kiln-Fired Bearing' },
  mat_f043_condenser_core: { name_zh: '餘燼高壓冷凝管芯', name_en: 'Ember Condenser Core' },
  gear_f043_porcelain_cloak: { name_zh: '白瓷隔熱斗篷', name_en: 'Porcelain Heat Cloak', category: 'equipment' },
  gear_f043_pressure_goggles: { name_zh: '星盤測壓護目鏡', name_en: 'Astrolabe Pressure Goggles', category: 'equipment' },
  mat_f043_amber_damper: { name_zh: '琥珀減震淬液', name_en: 'Amber Damping Quench' },
  mat_f043_rock_wool: { name_zh: '石製配重岩棉', name_en: 'Counterweight Rock Wool' },
  mat_f043_cold_powder: { name_zh: '冷晶粉', name_en: 'Cold-Salt Powder' },
  mat_f043_pure_cold_powder: { name_zh: '高純度冷晶粉', name_en: 'Purified Cold-Salt Powder' },
  mat_f043_nitrate_salt: { name_zh: '極寒深層硝石鹽礦', name_en: 'Deep-Seam Nitrate Salt' },
  mat_f043_ball_joint: { name_zh: '黃銅球關節', name_en: 'Brass Ball Joint' },
  mat_f043_porcelain_glaze: { name_zh: '白瓷補釉膏', name_en: 'Porcelain Mending Glaze' },
  gear_f043_sand_treads: { name_zh: '寬底履帶踏沙靴', name_en: 'Broad-Tread Sand Boots', category: 'equipment' },
  cons_f043_wood_pattens: { name_zh: '綁腳寬木屐板', name_en: 'Strap-On Wooden Pattens', category: 'consumable' },
  mat_f043_ice_spike: { name_zh: '冰釘', name_en: 'Ice Spikes' },
  mat_f043_silver_bell: { name_zh: '冷銀定音小鈴', name_en: 'Cold-Silver Tuning Bell' },
  mat_f043_porcelain_shard: { name_zh: '金繕碎瓷', name_en: 'Gold-Mended Porcelain' },
  gear_f043_cryo_boots: { name_zh: '凝霜踏潮靴', name_en: 'Cryo-Salt Strider Boots', category: 'equipment' },
  cons_f043_salt_pack: { name_zh: '瞬冷鹽晶補充包', name_en: 'Cold-Salt Refill Pack', category: 'consumable' },
  cons_f043_cryo_straps: { name_zh: '一次性冷鹽踏冰綁帶', name_en: 'Cold-Salt Ice Straps', category: 'consumable' },
  mat_f043_damascus_ingot: { name_zh: '大馬士革疊鋼坯', name_en: 'Damascus Steel Billet' },
  mat_f043_crystal_core: { name_zh: '純淨結晶核心', name_en: 'Pure Crystal Core' },
  cons_f043_choke_wedge: { name_zh: '阻流銅楔', name_en: 'Copper Choke Wedge', category: 'consumable' },
  cons_f043_water_skin: { name_zh: '淨水皮囊', name_en: 'Water Skin', category: 'consumable' },
  key_f043_fifth_note_fork: { name_zh: '五聲校音叉', name_en: 'Five-Note Tuning Fork' },
  acc_f043_fifth_note_clasp: { name_zh: '第五聲・護手扣', name_en: 'Fifth-Note Clasp', category: 'equipment' },
  mat_f043_jet_valve: { name_zh: '庚金高壓噴射閥', name_en: 'High-Pressure Jet Valve' },
  gear_f043_lead_bracers: { name_zh: '重鉛抗震護腕＆耳塞冑', name_en: 'Lead-Damped Bracers & Ear-Guard', category: 'equipment' },
  cons_f043_pure_honey: { name_zh: '純淨焦糖蜂蜜', name_en: 'Pure Caramel Honey', category: 'consumable' },
  cons_f043_wax_earplugs: { name_zh: '重鉛蜂蠟耳栓', name_en: 'Lead-Wax Earplugs', category: 'consumable' },
  cons_f043_cool_salve: { name_zh: '高純度冷卻膏', name_en: 'Purified Cooling Salve', category: 'consumable' },
  cons_f043_potion_high: { name_zh: '高階藍蓮藥水', name_en: 'High Blue Lotus Potion', category: 'consumable' },
  cons_f043_potion_mid: { name_zh: '中階回血藥水', name_en: 'Mid-Grade Potion', category: 'consumable' },
  cons_f043_heal_crystal: { name_zh: '治癒結晶', name_en: 'Healing Crystal', category: 'consumable' },
  ...goods,
  ...carried,
};
// 出城時帶的補給，數值取自 systems-and-gear.md 的消耗品表。
// 冷卻膏抹一次撐兩分鐘，擋掉四分之三的熱。
export const salve = { seconds: 120, share: 0.25 };
export const kit = { potion: { count: 3, heal: 0.35, over: 3 }, crystal: { count: 1, heal: 0.65 }, high: { heal: 0.55 } };

// ---- 營地 ----
// 淺紫花海的座標：x 是橫向，r 是離城中心的距離。
const meadow = (x, r) => {
  const a = 1.5 * step;
  return { x: r * sin(a) + x * cos(a), z: x * sin(a) - r * cos(a) };
};
export const MEADOW = 'F06';
// 牠們散在花叢裡各自遊蕩，不替牠們清出空地。
export const camp = [
  { id: 'p1', kind: 'puppet', level: 56, ...meadow(6, 1171) },
  { id: 'p2', kind: 'puppet', level: 56, ...meadow(-17, 1186) },
  { id: 'p3', kind: 'puppet', level: 57, ...meadow(15, 1203) },
  { id: 'shears', kind: 'shears', level: 58, ...meadow(-7, 1226) },
];
// 走動時會遇到的全部目標。
export const wilds = [...camp.map((q) => ({ ...q, zone: 'meadow' })), ...grove, ...herd, ...furnace, ...swarm, ...foundry, ...brood, ...arbiter, ...patrol, ...remnants, ...executioner, ...garrison, ...throne, ...outlaws];
// 沒發現人的時候：離出生點最遠走多少，走多快，停多久。
export const roam = { reach: 5, pace: 0.75, rest: [2.5, 7] };
// 花海入口。倒下以後從這裡重新開始，木傀看不到這麼遠。
export const entrance = { ...meadow(-1.8, corner + 41) };
// 走多遠會放棄追趕，倒下後多久、離多遠才會再出現。
export const leash = 32;
export const respawn = { after: 90, beyond: 28 };
