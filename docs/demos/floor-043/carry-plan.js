// 隨身小包：節拍懷表、解毒和轉移結晶、花茶、響殼空心果，還有三組換裝。只算規則，不碰畫面。
import { beat, sync } from './spire-plan.js';

const { abs, max } = Math;
export const WATCH = 'tool_f043_beat_watch',
  CURE = 'cons_f043_antidote_crystal',
  HOMEWARD = 'cons_f043_teleport_crystal',
  GROUP = 'cons_f043_guild_teleport',
  NUT = 'cons_f043_echo_nut';
export const goods = {
  [WATCH]: { name_zh: '黃銅節拍懷表', name_en: 'Brass Beat Watch', category: 'tool' },
  [CURE]: { name_zh: '全解毒結晶', name_en: 'Antidote Crystal', category: 'consumable' },
  [HOMEWARD]: { name_zh: '轉移結晶（五梭城）', name_en: 'Teleport Crystal (City of Five Shuttles)', category: 'consumable' },
  [NUT]: { name_zh: '響殼空心果', name_en: 'Rattle-Shell Nut', category: 'consumable' },
};
// 花茶：十五分鐘內，每次中異常都有兩成機會沒事。一次喝一杯，重喝只重新計時。
export const tea = { share: 0.2, seconds: 900 };
// 空心果：最多帶五顆，隔十五秒才能再丟。二十六公尺內最近的一隻會過去看八秒。
export const nut = { max: 5, wait: 15, throw: 11, reach: 26, hold: 8, each: 3 };

// ---- 節拍懷表 ----
// t 是踩下踏板以後過了幾秒，負數表示配重停著。
export function dialOf(t) {
  if (t < 0 || t >= beat.reset) return null;
  const [phase, until] = t < beat.drop ? ['drop', beat.drop] : t < beat.sweep ? ['bar', beat.sweep] : ['run', beat.reset];
  return { phase, left: beat.reset - t, next: until - t, share: 1 - t / beat.reset };
}
// 雙梯對拍：離那一下還有多久，現在踩算不算齊。
export function cueOf(t) {
  const off = sync.count.length * sync.beat - t;
  return { left: max(0, off), tight: abs(off) <= sync.tight, loose: abs(off) <= sync.loose };
}

// ---- 換裝 ----
// 靴子一雙、飾品一件。斗篷穿在身上，不佔這兩格。
export const slots = {
  feet: { cryo: ['凝霜踏潮靴', 'Tide Boots'], treads: ['寬底履帶踏沙靴', 'Sand Treads'] },
  trinket: { goggles: ['星盤測壓護目鏡', 'Pressure Goggles'], bracers: ['重鉛抗震護腕', 'Lead Bracers'], clasp: ['第五聲・護手扣', 'Fifth-Note Clasp'] },
};
export const combos = Object.keys(slots.feet).flatMap((a) => Object.keys(slots.trinket).map((b) => a + '+' + b));
export const setIds = ['one', 'two', 'three'];
export const blankOutfit = () => ({ now: 'one', one: 'cryo+goggles', two: 'treads+bracers', three: 'cryo+clasp', manual: false });
// 進了哪一境，非穿不可的那一件會自動換上。
const must = { W01: { trinket: 'bracers' }, W02: { feet: 'cryo' }, W04: { trinket: 'goggles' }, W05: { feet: 'treads' } };
// have 是手上有哪些：{ cryo, treads, goggles, bracers, clasp }。傳回現在真正穿著的兩件，沒有就是 null。
export function wear(have, outfit, zone = 'city') {
  const [feet, trinket] = outfit[outfit.now].split('+'),
    want = { feet, trinket, ...(outfit.manual ? {} : must[zone]) },
    pick = (slot) => (have[want[slot]] ? want[slot] : have[{ feet, trinket }[slot]] ? { feet, trinket }[slot] : (Object.keys(slots[slot]).find((k) => have[k]) ?? null));
  return { feet: pick('feet'), trinket: pick('trinket') };
}
export const haveOf = (pack) => ({ cryo: !!pack.boots, treads: !!pack.treads, goggles: !!pack.goggles, bracers: !!pack.bracers, clasp: !!pack.clasp });
// 沒穿在身上的先收起來，戰鬥只看穿著的。
export function dress(pack, outfit, zone) {
  const on = wear(haveOf(pack), outfit, zone);
  return { ...pack, boots: on.feet === 'cryo', treads: on.feet === 'treads', goggles: on.trinket === 'goggles', bracers: on.trinket === 'bracers', clasp: on.trinket === 'clasp' };
}
