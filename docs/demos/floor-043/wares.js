// 店鋪賣什麼、怎麼成交，以及軸木林和古窯的進度怎麼寫進共用存檔。不碰畫面，Node 可以直接測。買賣的帳用共用商店核心（S19）。
import { createShop } from '../../shared/shop/shop.js';
import { loot } from './duel-plan.js';
import { coat } from './root-plan.js';
import { FILLED, giveGear, stocked } from './purse.js';
import { bills } from './story.js';
import { bridges } from './spire-plan.js';
import { CURE, GROUP, HOMEWARD, NUT, WATCH } from './carry-plan.js';
import { spoils } from './crown-plan.js';

export const FORK = 'key_f043_fifth_note_fork';
export const SILK = 'mat_f043_silk_oil',
  HIGH = 'cons_f043_potion_high',
  MID = 'cons_f043_potion_mid',
  GEM = 'cons_f043_heal_crystal',
  TUNG = 'mat_f043_tung_oil',
  COG = 'mat_f043_calibration_cog',
  SALVE = 'cons_f043_cool_salve',
  CANVAS = 'mat_f043_canvas',
  BLOSSOM = 'mat_f043_blossom',
  GEAR = 'mat_f043_pressure_gear',
  GLASS = 'mat_f043_gauge_glass',
  HONEY = 'cons_f043_pure_honey',
  PLUGS = 'cons_f043_wax_earplugs',
  AMBER = 'mat_f043_amber_damper',
  WOOL = 'mat_f043_rock_wool',
  POWDER = 'mat_f043_cold_powder',
  PURE = 'mat_f043_pure_cold_powder',
  NITRATE = 'mat_f043_nitrate_salt',
  SPIKE = 'mat_f043_ice_spike',
  BELL = 'mat_f043_silver_bell',
  SALT = 'cons_f043_salt_pack',
  STRAPS = 'cons_f043_cryo_straps',
  BEARING = 'mat_f043_kiln_bearing',
  JOINT = 'mat_f043_ball_joint',
  GLAZE = 'mat_f043_porcelain_glaze',
  PATTENS = 'cons_f043_wood_pattens',
  WEDGE = 'cons_f043_choke_wedge',
  WATERSKIN = 'cons_f043_water_skin';
// 價錢取自人物檔案。帆布手冊沒有標價，暫定一百八十柯爾。meal 和 refill 當場生效，不進背包。
export const shelves = {
  hazel: { name: ['榛婆的蜜餅攤', 'Granny Hazel’s Stall'], list: { meal: 380, [HONEY]: 250 } },
  dyer: { name: ['水街染坊', 'Tower Avenue Dye Shop'], list: { [SILK]: 250, [CANVAS]: 180 } },
  marla: { name: ['瑪拉鍛造鋪', 'Marla’s Forge'], list: { refill: 150 } },
  alden: { name: ['木門製輪院', 'Wheelwright Yard'], list: { [COG]: 250 } },
  // beside 是同一間店的另一個櫃子，在視窗裡切過去。
  luna: { name: ['露娜香藥鋪', 'Luna’s Herb Shop'], beside: 'crystal', list: { [MID]: 220, [HIGH]: 450, [GEM]: 2800, [SALVE]: 1400, [PLUGS]: 1300, [SALT]: 650, [STRAPS]: 1800, [PATTENS]: 1200, [WATERSKIN]: 80 } },
  silver: { name: ['金街銀器店', 'Rivet Street Silver Shop'], list: { [GLAZE]: 250 } },
  tackle: { name: ['水街漁具鋪', 'Tower Avenue Tackle Shop'], list: { [BELL]: 250, [WATERSKIN]: 80 } },
  // 露娜鎖在櫃子裡的結晶。
  crystal: { name: ['露娜的結晶櫃', 'Luna’s Crystal Cabinet'], beside: 'luna', list: { [GEM]: 2800, [CURE]: 1600, [HOMEWARD]: 4500 } },
  clock: { name: ['金街鐘錶鋪', 'Rivet Street Watch Shop'], list: { [WATCH]: 1400, [COG]: 250 } },
  // 製輪院的收發木箱。
  box: { name: ['製輪院收發木箱', 'Wheelwright Drop Box'], list: { refill: 150, [COG]: 250 } },
  // 前線營地的公用急救箱，照原價。only 是只賣不收。
  aidbox: { name: ['攻略組公用急救箱', 'Vanguard Aid Box'], list: { [MID]: 220, [HIGH]: 450, [WATERSKIN]: 80 }, only: true },
};
// 金境打通以後鋼坯進城，瑪拉的東西便宜兩成。realms 是已經亮起的刻紋。
// 露娜替銀梭討回公道的人讓利一成，物價壓下來以後結晶再便宜一成五。加起來最多折兩成五。side 是支線的進度。
export function priceOf(who, id, realms = [], side = null) {
  let off = who === 'marla' && realms.includes('metal') ? 0.2 : 0;
  if (['luna', 'crystal'].includes(who) && [MID, HIGH, GEM, CURE, HOMEWARD].includes(id)) off += (side?.choice === 'exposed' ? 0.1 : 0) + (side?.prosper && ![MID, HIGH].includes(id) ? 0.15 : 0);
  return Math.round(shelves[who].list[id] * (1 - Math.min(0.25, off)));
}
export const about = {
  meal: { name: ['焦糖蜜餅', 'Caramel Honey Cake'], note: ['當場吃。十五分鐘內生命上限 +15%，體力回復 +20%。', 'Eaten here. Max HP +15% and faster stamina for 15 minutes.'] },
  refill: { name: ['補滿鋸刃油壺', 'Refill the Oil Flask'], note: ['一壺塗三次，每次一百八十秒。', 'Three coats, 180 seconds each.'] },
  [SILK]: { note: ['替花海裡的木傀上油，一瓶一隻。', 'Oils one puppet in the lilac meadow.'] },
  [CANVAS]: { note: ['縫白瓷隔熱斗篷的襯裡，要兩塊。', 'Lining for the porcelain heat cloak. It takes two.'] },
  [COG]: { note: ['收著劍替星盤幼鹿換上，一枚一隻。', 'Fits one astrolabe fawn. Approach with your sword sheathed.'] },
  [SALVE]: { note: ['擋掉七成五的熱，撐一百二十秒。按 B 使用。', 'Blocks 75% of heat for 120 seconds. Press B to use.'] },
  [HONEY]: { note: ['收著劍抹在雙針藥罐蟲的瓶口，一罐一隻。', 'Calms one twin-needle vialbug. Approach with your sword sheathed.'] },
  [PLUGS]: { note: ['鳴鉚嶺的晶裂震不暈人，撐一百二十秒。在嶺上按 B 使用。', 'Blocks the ringing on Rivet Ridge for 120 seconds. Press B there to use.'] },
  [BELL]: { note: ['收著劍搖給囚羽雛怪聽，一只一隻。', 'Settles one caged chick. Approach with your sword sheathed.'] },
  [SALT]: { note: ['裝滿踏潮靴的主倉。落水三秒內按 B 捏碎，腳下重新結冰。', 'Fills the main chamber of the tide boots. Press B within three seconds of falling in to refreeze.'] },
  [STRAPS]: { note: ['沒有踏潮靴也能踩冰，撐六十秒。在海上按 B 使用。', 'Walk on ice without the boots for 60 seconds. Press B on the water to use.'] },
  [PATTENS]: { note: ['階硯臺的流沙陷不住腳，撐一百二十秒，走路慢一成。在採石場按 B 使用。', 'Keeps you on top of the quicksand for 120 seconds. You walk 10% slower. Press B in the quarry to use.'] },
  [WATERSKIN]: { note: ['在圓廳按 G 潑濕地面，踏潮靴會把水凍成黑冰，頭目踩上去站不穩。', 'Press G in the Crown Hall to wet the floor. The tide boots freeze it into black ice, and a boss that steps on it loses its footing.'] },
  [GLAZE]: { note: ['收著劍替白瓷獵犬補裂縫，一罐一隻。', 'Mends one porcelain hound. Approach with your sword sheathed.'] },
  [MID]: { note: ['三秒內回復生命 35%。隨身補給喝完後使用。', 'Restores 35% HP over 3 s. Used after your own potions.'] },
  [HIGH]: { note: ['三秒內回復生命 55%。按 Z 時優先使用。', 'Restores 55% HP over 3 s. Z uses these first.'] },
  [WATCH]: { note: ['孤塔的吊橋一落，錶面就開始倒數八秒。雙梯對拍時，表蓋會提醒你哪一下踩得齊。', 'Counts down the eight seconds when a tower bridge starts to move, and marks the beat at the twin stairs.'] },
  [CURE]: { note: ['身上的異常立刻全部解掉，動不了的時候也能用。按 Y 使用。', 'Clears every ailment at once, even while you can’t move. Press Y to use.'] },
  [HOMEWARD]: { note: ['從野外傳回轉移門廣場。有敵人追著，或在圓廳裡，都用不了。在隨身包裡使用。', 'Takes you from the field back to the teleport plaza. It won’t work with enemies on you or in the Crown Hall. Use it from your satchel.'] },
  [GEM]: { note: ['立即回復生命 65%，硬直中也能用。', 'Restores 65% HP at once, even while you can’t move.'] },
};
for (const id in about) about[id].name ??= [loot[id].name_zh, loot[id].name_en];

// 成交一件。book 有 col()、add(n)、count(id)、give(id, n)。full(id) 為真時不必買。傳回 { ok } 或 { ok: false, reason }。
export function trade(book, who, id, full = () => false, realms = [], side = null) {
  const { list } = shelves[who],
    shop = createShop({
      id: 'f043-' + who,
      shelf: Object.fromEntries(Object.keys(list).map((k) => [k, { price: priceOf(who, k, realms, side) }])),
      now: () => Date.now(),
      wallet: { col: book.col, add: book.add },
      inventory: { count: book.count, canAdd: (k) => !full(k), add: (k, n) => (book.give(k, n), true), remove: () => false },
    });
  return shop.buy(id, 1);
}

// ---- 店家回收 ----
// 店裡賣什麼就收什麼，另一個櫃子的也算。一律照原價的四成，補給箱的配給品只給一成（systems-and-gear.md 第五節）。
export const back = { share: 0.4, ration: 0.1 };
const spent = ['meal', 'refill'];
export function accepts(who) {
  const { only, beside, list } = shelves[who];
  return only ? [] : Object.keys({ ...list, ...shelves[beside]?.list }).filter((id) => !spent.includes(id));
}
const basis = (who, id) => shelves[who].list[id] ?? shelves[shelves[who].beside]?.list[id];
// 同一種東西先賣自己買的，剩下的才是配給品。have 是手上幾個，rations 是其中幾個是配給的。
const dole = (have, rations) => rations > 0 && have <= rations;
const buyer = (who, id, book, given) =>
  createShop({
    id: 'f043-' + who + '-back',
    sellRatio: given ? back.ration : back.share,
    basePrice: (k) => (accepts(who).includes(k) ? basis(who, k) : undefined),
    isKey: (k) => /^(key|gear|acc)_/.test(k),
    now: () => Date.now(),
    wallet: { col: book.col, add: book.add },
    inventory: { count: book.count, add: () => false, remove: book.take },
  });
const idle = { col: () => 0, add() {}, count: () => 0, take: () => false };
// 現在賣掉一個可以拿多少。
export function offerFor(who, id, have = 1, rations = 0) {
  const given = dole(have, rations);
  return { col: buyer(who, id, idle, given).quote(id).sell, given };
}
// 賣掉一個。book 有 col()、add(n)、count(id)、take(id, n)，take 拿得走才傳回 true。傳回 { ok, gain, given } 或 { ok: false, reason }。
export function resell(book, who, id, rations = 0) {
  const given = dole(book.count(id), rations);
  return { ...buyer(who, id, book, given).sell(id, 1), given };
}

// ---- 軸木林的進度 ----
export const fresh = () => ({ oil: 0, burls: [], cleared: false, chests: [], read: false, mended: 0 });
const both = (a, b) => [...new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])])].filter((s) => typeof s === 'string');
// 存檔和這一頁的進度併在一起，只進不退。油量以 now 為準。
export function blend(kept, now) {
  const k = kept && typeof kept === 'object' ? kept : {};
  return { oil: now.oil, burls: both(k.burls, now.burls), cleared: k.cleared === true || now.cleared, chests: both(k.chests, now.chests), read: k.read === true || now.read, mended: Math.max(Number.isInteger(k.mended) ? k.mended : 0, now.mended) };
}
export const kindred = ['metal', 'water', 'wood', 'fire', 'earth'];
export const lit = (doc) => kindred.filter((k) => doc?.world_flags?.[`flag_f043_${k}_cleared`]);
// 壺裡還有幾次。舊存檔只記了灌過油，就當成滿的。
export function oilIn(doc) {
  const n = doc?.floor043_world?.act2?.oil;
  return Number.isInteger(n) && n >= 0 ? Math.min(coat.charges, n) : doc?.world_flags?.[FILLED] ? coat.charges : 0;
}
export const owesGrove = (doc, now) => !!doc && JSON.stringify(blend(doc.floor043_world?.act2, now)) !== JSON.stringify(doc.floor043_world?.act2);
// ---- 古窯的進度 ----
export const cold = () => ({ cloak: false, goggles: false, pipe: false, valve: false, cleared: false, read: false, chests: [], tuned: 0 });
export function mix(kept, now) {
  const k = kept && typeof kept === 'object' ? kept : {},
    out = { chests: both(k.chests, now.chests), tuned: Math.max(Number.isInteger(k.tuned) ? k.tuned : 0, now.tuned) };
  for (const id of ['cloak', 'goggles', 'pipe', 'valve', 'cleared', 'read']) out[id] = k[id] === true || now[id];
  return out;
}
// 鍵的順序可能不同，逐項比。
export function owesKiln(doc, now) {
  const kept = doc?.floor043_world?.kiln,
    next = mix(kept, now);
  // 還沒開始的人不必留一份空的紀錄。
  if (!kept && JSON.stringify(next) === JSON.stringify(mix(null, cold()))) return false;
  return !!doc && Object.keys(next).some((k) => JSON.stringify(next[k]) !== JSON.stringify(kept?.[k]));
}
export function recordKiln(w, now) {
  const world = w.world() ?? {},
    kiln = mix(world.kiln, now),
    read = both(world.inscriptions_read, kiln.read ? ['fire'] : []);
  // 沒有存檔時先打好的裝備，建立以後補進去。寫過就不再給。
  for (const [slot, name] of [['cloak', 'forge-cloak'], ['goggles', 'fit-goggles']]) if (kiln[slot] && world.kiln?.[slot] !== true) giveGear(w, bills[name].gear);
  w.setWorld({ ...world, kiln, ...(read.length ? { inscriptions_read: read } : {}) });
  settle(w, read);
  if (kiln.cleared) w.setFlag('flag_f043_fire_cleared', true);
  open(w);
}
// ---- 鳴鉚嶺的進度 ----
export const still = () => ({ bracers: false, gate: false, cleared: false, read: false, chests: [], honeyed: 0 });
export function join(kept, now) {
  const k = kept && typeof kept === 'object' ? kept : {},
    out = { chests: both(k.chests, now.chests), honeyed: Math.max(Number.isInteger(k.honeyed) ? k.honeyed : 0, now.honeyed) };
  for (const id of ['bracers', 'gate', 'cleared', 'read']) out[id] = k[id] === true || now[id];
  out.gate ||= out.cleared;
  return out;
}
export function owesRail(doc, now) {
  const kept = doc?.floor043_world?.rail,
    next = join(kept, now);
  if (!kept && JSON.stringify(next) === JSON.stringify(join(null, still()))) return false;
  return !!doc && Object.keys(next).some((k) => JSON.stringify(next[k]) !== JSON.stringify(kept?.[k]));
}
export function recordRail(w, now) {
  const world = w.world() ?? {},
    rail = join(world.rail, now),
    read = both(world.inscriptions_read, rail.read ? ['metal'] : []);
  if (rail.bracers && world.rail?.bracers !== true) giveGear(w, bills['forge-bracers'].gear);
  w.setWorld({ ...world, rail, ...(read.length ? { inscriptions_read: read } : {}) });
  settle(w, read);
  if (rail.cleared) w.setFlag('flag_f043_metal_cleared', true);
  open(w);
}
// ---- 鏡堤的進度 ----
export const calm = () => ({ boots: false, lit: [], cleared: false, read: false, chests: [], settled: 0 });
export function merge(kept, now) {
  const k = kept && typeof kept === 'object' ? kept : {},
    out = { lit: both(k.lit, now.lit), chests: both(k.chests, now.chests), settled: Math.max(Number.isInteger(k.settled) ? k.settled : 0, now.settled) };
  for (const id of ['boots', 'cleared', 'read']) out[id] = k[id] === true || now[id];
  return out;
}
export function owesTide(doc, now) {
  const kept = doc?.floor043_world?.tide,
    next = merge(kept, now);
  if (!kept && JSON.stringify(next) === JSON.stringify(merge(null, calm()))) return false;
  return !!doc && Object.keys(next).some((k) => JSON.stringify(next[k]) !== JSON.stringify(kept?.[k]));
}
export function recordTide(w, now) {
  const world = w.world() ?? {},
    tide = merge(world.tide, now),
    read = both(world.inscriptions_read, tide.read ? ['water'] : []);
  if (tide.boots && world.tide?.boots !== true) giveGear(w, bills['forge-boots'].gear);
  w.setWorld({ ...world, tide, ...(read.length ? { inscriptions_read: read } : {}) });
  settle(w, read);
  if (tide.cleared) w.setFlag('flag_f043_water_cleared', true);
  open(w);
}
// ---- 階硯臺的進度 ----
// bridges 是插好插銷的橋有幾座，橋只能照順序過。
export const rough = () => ({ treads: false, bridges: 0, wedge: false, cleared: false, read: false, chests: [], glazed: 0 });
export function lay(kept, now) {
  const k = kept && typeof kept === 'object' ? kept : {},
    most = (id, top = Infinity) => Math.min(top, Math.max(Number.isInteger(k[id]) ? k[id] : 0, now[id])),
    out = { bridges: most('bridges', 3), chests: both(k.chests, now.chests), glazed: most('glazed') };
  for (const id of ['treads', 'wedge', 'cleared', 'read']) out[id] = k[id] === true || now[id];
  out.wedge ||= out.cleared;
  if (out.wedge) out.bridges = 3;
  return out;
}
export function owesEarth(doc, now) {
  const kept = doc?.floor043_world?.quarry,
    next = lay(kept, now);
  if (!kept && JSON.stringify(next) === JSON.stringify(lay(null, rough()))) return false;
  return !!doc && Object.keys(next).some((k) => JSON.stringify(next[k]) !== JSON.stringify(kept?.[k]));
}
export function recordEarth(w, now) {
  const world = w.world() ?? {},
    quarry = lay(world.quarry, now),
    read = both(world.inscriptions_read, quarry.read ? ['earth'] : []);
  if (quarry.treads && world.quarry?.treads !== true) giveGear(w, bills['fit-treads'].gear);
  w.setWorld({ ...world, quarry, ...(read.length ? { inscriptions_read: read } : {}) });
  settle(w, read);
  if (quarry.cleared) w.setFlag('flag_f043_earth_cleared', true);
  open(w);
}
// ---- 孤塔的進度 ----
// climbed 是過了幾座橋。fork 是五聲校音叉，fifth 是敲響過第五聲，lucid 是聽過牠清醒時說的話。
export const hushed = () => ({ entered: false, climbed: 0, camp: false, wedges: false, gate: false, opened: false, fork: false, fifth: false, lucid: false, cleared: false, chests: [] });
export function rise(kept, now) {
  const k = kept && typeof kept === 'object' ? kept : {},
    out = { climbed: Math.min(bridges.length, Math.max(Number.isInteger(k.climbed) ? k.climbed : 0, now.climbed)), chests: both(k.chests, now.chests) };
  for (const id of ['entered', 'camp', 'wedges', 'gate', 'opened', 'fork', 'fifth', 'lucid', 'cleared']) out[id] = k[id] === true || now[id];
  // 走得到上面，下面的都走過了。
  out.opened ||= out.cleared;
  if (out.opened) out.climbed = bridges.length;
  if (out.camp) out.climbed = Math.max(2, out.climbed);
  out.entered ||= out.climbed > 0;
  return out;
}
export function owesSpire(doc, now) {
  const kept = doc?.floor043_world?.spire,
    next = rise(kept, now);
  if (!kept && JSON.stringify(next) === JSON.stringify(rise(null, hushed()))) return false;
  return !!doc && Object.keys(next).some((k) => JSON.stringify(next[k]) !== JSON.stringify(kept?.[k]));
}
export const RESUME = { scene: 'S05', safePoint: 'f043_tower_camp' };
export function recordSpire(w, now) {
  const world = w.world() ?? {},
    past = world.spire ?? {},
    spire = rise(past, now);
  w.setWorld({ ...world, spire });
  if (spire.camp && past.camp !== true) (w.setFlag('flag_f043_tower_camp_reached', true), w.enterFloor(RESUME));
  if (spire.fork && !w.hasKeyItem(FORK)) w.addKeyItem({ item_id: FORK, ...loot[FORK] });
  if (spire.fifth) w.setFlag('flag_f043_fifth_note_played', true);
  if (spire.lucid) w.setFlag('flag_f043_azrael_lucid_seen', true);
  if (!spire.cleared) return;
  w.setFlag('flag_f043_boss_cleared', true);
  // 第 44 層由共用存檔解鎖。最後一擊的獎勵只給一次。
  w.clearBoss();
  if (w.addLastAttackBonus(spoils.id)) w.addItem(spoils.id, 1, { ...loot[spoils.id] });
}
// 修好幾種機偶、讀過幾處刻銘。同一種修再多隻也算一種。
function settle(w, read) {
  const { act2, kiln, rail, tide, quarry } = w.world(),
    kinds = (act2?.mended > 0) + (kiln?.tuned > 0) + (rail?.honeyed > 0) + (tide?.settled > 0) + (quarry?.glazed > 0);
  if (kinds) w.setFlag('flag_f043_automata_repaired_count', kinds);
  if (read.length) w.setFlag('flag_f043_five_inscriptions_count', read.length);
}
const open = (w) => lit(w.get()).length === 5 && w.setFlag('flag_f043_tower_gate_open', true);
// 在 patch 裡呼叫。
export function recordGrove(w, now) {
  const world = w.world() ?? {},
    act2 = blend(world.act2, now),
    read = both(world.inscriptions_read, act2.read ? ['wood'] : []);
  w.setWorld({ ...world, act2, ...(read.length ? { inscriptions_read: read } : {}) });
  settle(w, read);
  if (act2.cleared) w.setFlag('flag_f043_wood_cleared', true);
  open(w);
}
// 任務的這一步在世界裡是不是已經做到了。now 是軸木林，fire 是古窯，ore 是鳴鉚嶺，sea 是鏡堤，land 是階硯臺，keep 是孤塔，have(id) 是身上有幾個。
export function achieved(stage, now, fire = cold(), have = () => 0, ore = still(), sea = calm(), land = rough(), keep = hushed()) {
  const n = /^cut-root-(\d)$/.exec(stage)?.[1];
  if (n) return now.burls.length >= +n || now.cleared;
  const lamp = /^light-buoy-(\d)$/.exec(stage)?.[1];
  if (lamp) return sea.lit.length >= +lamp || sea.cleared;
  const span = /^pin-bridge-(\d)$/.exec(stage)?.[1];
  if (span) return land.bridges >= +span || land.cleared;
  const deck = /^cross-bridge-(\d)$/.exec(stage)?.[1];
  if (deck) return keep.climbed >= +deck || keep.cleared;
  const enough = (name) => stocked(have, bills[name]),
    cloth = bills['forge-cloak'].items;
  return {
    'mend-puppet': now.mended > 0,
    'slay-canggu': now.cleared,
    'read-spears': now.read,
    'win-gears': fire.goggles || enough('fit-goggles'),
    'fit-goggles': fire.goggles,
    'pack-cloak': fire.cloak || (have(BLOSSOM) >= cloth[BLOSSOM] && have(CANVAS) >= cloth[CANVAS]),
    'forge-cloak': fire.cloak,
    'shut-valve': fire.valve || fire.cleared,
    'slay-kael': fire.cleared,
    'read-lid': fire.read,
    'win-joints': land.treads || have(JOINT) >= bills['fit-treads'].items[JOINT],
    'fit-treads': land.treads,
    'pry-wedge': land.wedge || land.cleared,
    'slay-targon': land.cleared,
    'read-marks': land.read,
    'win-ambers': ore.bracers || enough('forge-bracers'),
    'forge-bracers': ore.bracers,
    'ram-gate': ore.gate || ore.cleared,
    'slay-gengjun': ore.cleared,
    'read-plate': ore.read,
    'win-powder': sea.boots || enough('forge-boots'),
    'forge-boots': sea.boots,
    'slay-serentis': sea.cleared,
    'read-wax': sea.read,
    'enter-tower': keep.entered,
    'light-waystone': keep.camp || keep.cleared,
    'open-hall': keep.opened,
    'slay-azrael': keep.cleared,
  }[stage] ?? false;
}
