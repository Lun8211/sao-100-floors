// 瑪拉的四把限定武器：數值、材料、強化、修理，以及怎麼寫進共用存檔。不碰畫面，Node 可以直接測。
// 攻擊、耐久、材料和工錢取自 systems-and-gear.md。成功率、每級強化費和修理費手冊只給了總額，細項是本層暫定值。
import { createForge } from '../../shared/forge/forge.js';

const { round, ceil, max, min } = Math;
// 隨身佩劍的攻擊。四把武器照這個數字換算倍率。
export const BASE = 360;
const INGOT = 'mat_f043_damascus_ingot',
  CORE = 'mat_f043_crystal_core',
  HUB = 'mat_f043_axle_hub',
  SHARD = 'mat_f043_porcelain_shard';
export const SLAB = 'mat_f043_targon_slab',
  AXLE = 'mat_f043_star_axle',
  STING = 'mat_f043_hornet_stinger',
  FEATHER = 'mat_f043_silver_feather';
// weight 影響出手快慢和格擋耗力。needs 是要先打通的境域。
export const arms = {
  sword: {
    id: 'wpn_f043_five_shuttle_sword', name: ['五梭疊鋼劍', 'Five-Shuttle Damascus Sword'], sort: ['單手直劍', 'One-handed sword'],
    atk: 415, wear: 1200, weight: 1.8, needs: ['fire', 'metal'], col: 8500, items: { [INGOT]: 2, [CORE]: 1 },
    note: ['對重甲傷害 +8%，劍技削韌 +12%', '+8% damage and +12% skill stagger against heavy armour'], traits: { pierce: 0.08, crush: 0.12 },
  },
  great: {
    id: 'wpn_f043_targon_greatsword', name: ['斷岳重鐵劍', 'Mountain-Cleaver Greatsword'], sort: ['雙手重劍', 'Two-handed greatsword'],
    atk: 520, wear: 1450, weight: 4.2, needs: ['wood', 'earth'], col: 10500, items: { [SLAB]: 1, [HUB]: 1 },
    note: ['垂直弧形斬能劈開盾勢，出手較慢，體力消耗 +10%', 'Vertical Arc breaks through a raised shield. Slower, and stamina costs +10%'], traits: { sunder: 'vertical_arc', drain: 0.1 },
  },
  harpoon: {
    id: 'wpn_f043_tide_harpoon', name: ['碎瓷潮月戟', 'Broken-Porcelain Tide Halberd'], sort: ['長柄戟', 'Polearm'],
    atk: 438, wear: 1050, weight: 2.6, needs: ['water'], col: 9600, items: { [SHARD]: 1, [AXLE]: 2 },
    note: ['攻擊距離 +0.45 公尺，憤怒刺擊會把對手拉近', '+0.45 m reach. Rage Spike drags the target closer'], traits: { reach: 0.45, hook: 'rage_spike' },
  },
  rapier: {
    id: 'wpn_f043_refracted_rapier', name: ['折光銀針', 'Refracted Silver Needle'], sort: ['細劍', 'Rapier'],
    atk: 378, wear: 950, weight: 1.1, needs: [], col: 9200, items: { [FEATHER]: 1, [STING]: 3 },
    note: ['第三段收招快 2 格，精準彈反的時間多 2 格', 'Third slash recovers 2 frames sooner. Perfect parry window +2 frames'], traits: { brisk: 2 / 60, parry: 2 / 60 },
  },
};
export const keyOf = (id) => Object.keys(arms).find((k) => arms[k].id === id);
// 每樣材料從哪裡來，買不起時顯示。
export const sources = {
  [INGOT]: ['庚鈞身上取得', 'From Geng Jun'],
  [CORE]: ['打通金境後取得', 'From clearing the Metal realm'],
  [HUB]: ['蒼骨身上取得', 'From Canggu'],
  [SHARD]: ['塞壬提斯身上取得', 'From Serentis'],
  [SLAB]: ['打通土境後取得', 'From clearing the Earth realm'],
  [AXLE]: ['淺白花海的蝕星重甲鹿神', 'From the Eclipse Armoured Stag in the white meadow'],
  [STING]: ['淺粉花海的鎏金蜂蠍督軍', 'From the Gilded Hornet-Scorpion Warlord in the pink meadow'],
  [FEATHER]: ['孤塔圓廳，擊破瑟拉菲娜', 'Beat Seraphina in the Crown Hall'],
};
// 打通境域時到手的材料，各一份。
export const tokens = { metal: CORE, earth: SLAB };
export const goods = {
  [SLAB]: { name_zh: '斷岳白岩片', name_en: 'Mountain-Cleaver White Slab' },
  [AXLE]: { name_zh: '星盤軸', name_en: 'Astrolabe Axle' },
  [STING]: { name_zh: '蜂蠍刺劍片', name_en: 'Hornet-Scorpion Stinger' },
  [FEATHER]: { name_zh: '銀羽殘片', name_en: 'Silver Feather Fragment' },
  ...Object.fromEntries(Object.values(arms).map((a) => [a.id, { name_zh: a.name[0], name_en: a.name[1], category: 'equipment' }])),
};

// ---- 強化 ----
// 失敗只磨掉耐久，不降級，也不會碎。火境沒打通，爐溫只夠加到六。
export const TOP = 10,
  COOL = 6,
  odds = [1, 1, 1, 0.95, 0.9, 0.85, 0.8, 0.7, 0.6, 0.5],
  fees = [300, 350, 400, 450, 500, 600, 700, 850, 950, 1100],
  scuff = 60;
// 每加一級，攻擊多兩個百分點。
export const attackOf = (key, level = 0) => round(arms[key].atk * (1 + 0.02 * level));
export const rate = (realms = []) => (realms.includes('metal') ? 0.8 : 1);
export const priceOf = (key, realms) => round(arms[key].col * rate(realms));
// eased 是第一次強化已經免過手續費。火境打通以後才有這份人情。
export const feeOf = (level, realms, eased = true) => (!eased && realms.includes('fire') ? 0 : round(fees[level] * rate(realms)));
export const capOf = (realms = []) => (realms.includes('fire') ? TOP : COOL);
export const fixOf = (key, left, realms) => {
  const lost = arms[key].wear - left;
  return ceil(ceil(lost * rate(realms)) * (left > 0 ? 1 : 1.5));
};
export const shortOf = (key, realms) => arms[key].needs.filter((r) => !realms.includes(r));

// 在工坊做一件事：craft 打造、enhance 強化、repair 修理。帳和規則走共用鍛造核心（S20）。
// book 有 col()、add(n)、count(id)、take(id, n)。gear 是手上那把的 { level, left }，沒有就是 null。
// 傳回 { ok, gear, success, free } 或 { ok: false, reason, lack }。
export function work(book, verb, key, { gear = null, realms = [], eased = true, rng = Math.random } = {}) {
  const a = arms[key];
  if (verb === 'craft') {
    if (gear) return { ok: false, reason: 'owned' };
    if (shortOf(key, realms).length) return { ok: false, reason: 'locked' };
  } else if (!gear) return { ok: false, reason: 'unknown' };
  if (verb === 'enhance' && gear.level >= TOP) return { ok: false, reason: 'max' };
  if (verb === 'enhance' && gear.level >= capOf(realms)) return { ok: false, reason: 'cool' };
  const uid = 'f043-marla-1',
    free = verb === 'enhance' && feeOf(gear.level, realms, eased) === 0,
    forge = createForge({
      workshopId: 'f043-marla',
      rng,
      recipes: [{ id: key, inputs: a.items, fee: priceOf(key, realms), output: { equipment: { base: a.id, maxDurability: a.wear } } }],
      inventory: {
        count: (id) => (id === 'col' ? book.col() : book.count(id)),
        // 扣料不會扣到一半失敗，用不到退還。
        add: () => false,
        remove: (id, n) => (id === 'col' ? book.add(-n) : book.take(id, n), true),
      },
      enhance: { rates: odds, cost: (n) => ({ fee: feeOf(n - 1, realms, eased) }), onFail: 'keep', failWear: min(scuff, max(0, (gear?.left ?? 0) - 1)) },
      repair: { costPerPoint: rate(realms) },
    });
  if (gear) forge.load({ version: 1, serial: 1, gear: { [uid]: { uid, base: a.id, serial: 1, maker: 'marla', recipe: key, level: gear.level, maxDurability: a.wear, durability: gear.left, broken: gear.left <= 0, shattered: false } } });
  const r = verb === 'craft' ? forge.craft(key, { maker: 'marla' }) : verb === 'enhance' ? forge.enhance(uid) : { ...patch(forge, uid, book, fixOf(key, gear.left, realms)) };
  if (!r.ok) return { ok: false, reason: r.reason, lack: r.missing?.[0]?.item };
  return { ok: true, success: r.success ?? true, free, gear: { level: r.equipment.level, left: r.equipment.durability } };
}
// 折扣以後的修理費有小數，自己進位再收。
function patch(forge, uid, book, fee) {
  const g = forge.get(uid);
  if (g.durability >= g.maxDurability) return { ok: false, reason: 'not-damaged' };
  if (book.col() < fee) return { ok: false, reason: 'missing', missing: [{ item: 'col' }] };
  book.add(-fee);
  return { ok: true, equipment: { ...g, durability: g.maxDurability } };
}

// 戰鬥規則要的樣子。key 是空的就是隨身佩劍，沒有耐久也沒有特性。
export function armOf(key, gear) {
  if (!key || !gear) return { key: '', power: 1, weight: 1.8, broken: false, traits: {} };
  const broken = gear.left <= 0;
  return { key, power: (attackOf(key, gear.level) / BASE) * (broken ? 0.5 : 1), weight: arms[key].weight, broken, traits: broken ? {} : arms[key].traits };
}

// ---- 存檔 ----
// owned 每把的強化和耐久，worn 手上拿哪一把，given 拿過哪些境域的材料，eased 免過第一次手續費，before 換武器以前裝著什麼。
export const unarmed = () => ({ owned: {}, worn: '', given: [], eased: false, before: null });
const whole = (n, top) => (Number.isInteger(n) ? min(top, max(0, n)) : null);
export function readArms(doc) {
  const out = unarmed(),
    kept = doc?.floor043_world?.arms;
  for (const it of doc?.inventory?.items ?? []) {
    const key = keyOf(it.item_id);
    if (!key || it.category !== 'equipment') continue;
    const mine = { level: whole(it.enhance_level, 15) ?? 0, left: whole(it.durability, arms[key].wear) ?? arms[key].wear };
    if (!out.owned[key] || mine.level > out.owned[key].level) out.owned[key] = mine;
  }
  const on = keyOf(doc?.inventory?.equipped?.main_hand);
  if (on && out.owned[on]) out.worn = on;
  if (Array.isArray(kept?.given)) out.given = kept.given.filter((k) => k in tokens);
  out.eased = kept?.eased === true;
  out.before = typeof kept?.before === 'string' ? kept.before : null;
  return out;
}
const slotOf = (w, id) => {
  let best = -1;
  w.get().inventory.items.forEach((it, i, all) => {
    if (it.item_id === id && it.category === 'equipment' && (best < 0 || (it.enhance_level ?? 0) > (all[best].enhance_level ?? 0))) best = i;
  });
  return best;
};
// 換掉一把的強化和耐久。沒有這一把就新增。製作者和別的欄位照舊。
export function putArm(w, key, { level, left }) {
  const { id, name } = arms[key],
    i = slotOf(w, id),
    old = i < 0 ? { crafted_by: '瑪拉', from_floor: 43 } : w.get().inventory.items[i],
    held = w.get().inventory.equipped.main_hand === id;
  const { item_id, qty, key_item, ...rest } = old;
  if (i >= 0 && !w.removeItemAt(i, { item_id: id })) throw Error(id);
  w.addItem(id, 1, { ...rest, name_zh: name[0], name_en: name[1], category: 'equipment', durability: left, enhance_level: level });
  if (held) w.equip('main_hand', id);
}
export function noteArms(w, change) {
  const world = w.world() ?? {},
    { given, eased, before } = { ...readArms({ floor043_world: world }), ...change };
  w.setWorld({ ...world, arms: { given, eased, before } });
}
// 拿起一把。空字串是換回原本裝著的那一把。
export function holdArm(w, key) {
  const now = w.get().inventory.equipped.main_hand ?? null;
  if (key) {
    if (!keyOf(now)) noteArms(w, { before: now });
    if (!w.equip('main_hand', arms[key].id)) throw Error(key);
  } else {
    const { before } = readArms(w.get());
    if (!before || !w.equip('main_hand', before)) w.equip('main_hand', null);
  }
}
// 沒有存檔時先打好的，建立以後一次補進去。
export function bankArms(w, now) {
  const kept = readArms(w.get());
  for (const [key, gear] of Object.entries(now.owned)) if (!kept.owned[key]) putArm(w, key, gear);
  noteArms(w, { given: [...new Set([...kept.given, ...now.given])], eased: kept.eased || now.eased });
  if (now.worn) holdArm(w, now.worn);
}
