// 第 85 層掉落：物品、稀有度、各魔物掉落表（原創補完；依 ecology.md 的森道樹人、林道蕈菇、湖畔與迴廊的蟹、boss.md 三頭漩渦）。
// 背包規則用共用 life-skills 的 createInventory（#631）；本檔只負責掉落與圖示。
import { createInventory } from '../../shared/life-skills/life-skills.js';
import { SHOP_DATA } from './shop-data.js';
import { LIFE_DATA } from './life-data.js';

/** 擊敗三頭漩渦得到的 Col，每次通關只付一次（world.js 的 onBossDrop） */
export const BOSS_COL = 8500;
export const RARITY = {
  common: { name: '普通', color: '#d8d4c8' },
  uncommon: { name: '精良', color: '#6fd06a' },
  rare: { name: '稀有', color: '#5aa8ff' },
  epic: { name: '史詩', color: '#c27cff' },
};
// shape／tint：舊版暫用圖示的外形與色調，保留作美術說明
export const ITEMS = {
  wet_leaf: { name: '霧樹人的濕枯葉', rarity: 'common', shape: 'leaf', tint: '#8a7a4a', desc: '樹人抬根時抖落的枯葉，背面還凝著霧。' },
  moss_core: { name: '苔紋木芯', rarity: 'uncommon', shape: 'core', tint: '#5f7a3c', desc: '年輪間長著一圈細苔，敲起來是悶聲。' },
  bluebell_knot: { name: '藍花根瘤', rarity: 'rare', shape: 'bulb', tint: '#5a7ad8', desc: '根鬚纏住的藍花球根，在暗處微微發亮。' },
  frenzy_spore: { name: '狂熱孢粉', rarity: 'common', shape: 'dust', tint: '#d8a040', desc: '菌傘收緊時噴出的孢粉，記得從上風處收。' },
  cap_shard: { name: '收縮菌傘片', rarity: 'uncommon', shape: 'cap', tint: '#c8502e', desc: '菌傘邊緣捲起的一片，乾了也還會縮。' },
  glade_gold: { name: '林窗金菇', rarity: 'rare', shape: 'gold', tint: '#f0c040', desc: '只長在林窗光斑下的小菇，傘面像金箔。' },
  crab_pincer: { name: '鮮蟹細鉗', rarity: 'common', shape: 'claw', tint: '#e07050', desc: '翻找碎葉用的細鉗，鉗尖磨得很亮。' },
  trough_shell: { name: '濕槽甲殼', rarity: 'uncommon', shape: 'shell', tint: '#4a8a8a', desc: '泡在石槽裡久了，殼上長出水痕般的紋。' },
  reflection_pearl: { name: '倒影珍珠', rarity: 'rare', shape: 'pearl', tint: '#e8e8ff', desc: '看進去會映出另一邊的岸。' },
  trihead_scale: { name: '三頭漩渦之鱗', rarity: 'rare', shape: 'scale', tint: '#2c7c96', desc: '水蛇身上的鱗，邊緣順著漩渦方向彎。' },
  clearflow_crystal: { name: '清流結晶', rarity: 'epic', shape: 'crystal', tint: '#7fe0ff', desc: '圓廳池心凝出的結晶，握著能聽見水聲。' },
  seal_horn: { name: '右頭封印角', rarity: 'epic', shape: 'horn', tint: '#b0a0e0', desc: '破壞右頭時折下的角，上面刻著封印的紋。' },
};
// 商販賣的貨（背包可放）
export const GOODS = Object.fromEntries(SHOP_DATA.sell.map((e) => [e.id, { name: e.name, rarity: 'common', desc: e.description, category: e.category }]));
// 背包可放的生活物品：魚、草藥、礦、煉金成品與失敗品
const RAR = { legendary: 'epic' };
export const LIFE_ITEMS = Object.fromEntries([
  ...LIFE_DATA.fish.map((f) => [f.id, { name: f.name, rarity: RAR[f.rarity] || f.rarity, desc: f.habit }]),
  ...LIFE_DATA.herbs.map((h) => [h.id, { name: h.name, rarity: 'common', desc: h.feature }]),
  ...LIFE_DATA.ores.map((o) => [o.id, { name: o.name, rarity: o.rarity, desc: o.cue }]),
  ...LIFE_DATA.alchemy.flatMap((a) => [[a.id, { name: a.name, rarity: 'uncommon', desc: `${a.colorName}色的${a.name}。` }],
    [a.failure.item, { name: a.failure.name, rarity: 'common', desc: `調${a.name}失手的產物。` }]]),
]);
// 教學專用物品：支線獎勵，商販不收
export const TUTORIAL_ITEMS = { f085_practice_rod: { name: '短節練習竿', rarity: 'common', desc: '岑舟借你的短竿，竿節纏著舊麻線。教學專用，商販不收。', category: 'tool' } };
export const itemInfo = (id) => ITEMS[id] || GOODS[id] || LIFE_ITEMS[id] || TUTORIAL_ITEMS[id];
// 每列：物品、機率、數量範圍；同一隻魔物各列獨立擲骰
export const DROPS = {
  treefolk: [['wet_leaf', 0.7, 1, 2], ['moss_core', 0.25, 1, 1], ['bluebell_knot', 0.06, 1, 1]],
  mushroom: [['frenzy_spore', 0.93, 2, 5], ['cap_shard', 0.55, 1, 1], ['glade_gold', 0.11, 1, 1]],
  crab: [['trough_shell', 0.98, 1, 1], ['crab_pincer', 0.33, 1, 1], ['reflection_pearl', 0.033, 1, 1]], // R28：毒蟹在石槽，掉濕槽甲殼為主
  freshcrab: [['crab_pincer', 0.96, 1, 3], ['trough_shell', 0.18, 1, 1], ['reflection_pearl', 0.09, 1, 1]], // 鮮蟹在湖岸：細鉗為主，倒影珍珠較常見
  boss: [['trihead_scale', 1, 3, 3], ['clearflow_crystal', 1, 1, 1], ['seal_horn', 0.3, 1, 1]],
};

// elite（共用 ELITE.drops）：表上第一列（最常見的那樣）至少 sure 份，稀有掉落的機率乘上 rare
export function rollDrops(kind, rnd = Math.random, elite = null) {
  const out = [];
  for (const [i, [item, p, lo, hi]] of (DROPS[kind] || []).entries()) if (elite && !i) out.push({ item, n: Math.max(elite.sure, lo + Math.floor(rnd() * (hi - lo + 1))) });
  else if (rnd() < p * (elite && ITEMS[item].rarity === 'rare' ? elite.rare : 1)) out.push({ item, n: lo + Math.floor(rnd() * (hi - lo + 1)) });
  return out;
}

// 背包：共用 createInventory，存在本層存檔（損壞時從空背包開始）
export const BAG_KEY = 'f085.bag';
export function createBag(store = null) {
  const inv = createInventory();
  const save = () => { try { store?.setItem(BAG_KEY, JSON.stringify(inv.toJSON())); } catch {} };
  try { const o = JSON.parse(store?.getItem(BAG_KEY) || '{}'); for (const [k, v] of Object.entries(o)) if (itemInfo(k) && Number.isSafeInteger(v) && v > 0) inv.add(k, v); } catch {}
  return {
    inv,
    add(item, n = 1) { if (!itemInfo(item) || !inv.add(item, n)) return false; save(); return true; },
    remove(item, n = 1) { if (!inv.remove(item, n)) return false; save(); return true; },
    count: (item) => inv.count(item),
    // 日誌用：依稀有度高到低、名稱排序
    list() {
      const order = Object.keys(RARITY);
      return Object.entries(inv.toJSON()).map(([id, n]) => ({ id, n, ...itemInfo(id) }))
        .sort((a, b) => order.indexOf(b.rarity) - order.indexOf(a.rarity) || a.name.localeCompare(b.name));
    },
  };
}

// 圖示：icons/<id>.webp（128×128 透明，原創）；稀有度色框由介面繪製
// 生活物品圖示：先試 icons/<id>.webp，檔案不存在時 <img> 的 onerror 換成名稱首字佔位（iconFallback）
const glyph = (ch) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="4" y="4" width="56" height="56" rx="10" fill="#26333a"/><text x="32" y="43" font-size="30" text-anchor="middle" fill="#e0ecf0">${ch}</text></svg>`);
export const itemIcon = (id) => (itemInfo(id) ? `./icons/${id}.webp` : '');
export const iconFallback = (id) => (LIFE_ITEMS[id] ? glyph(LIFE_ITEMS[id].name[0]) : '');
// <img> 屬性：圖示＋缺圖時的佔位
export const iconAttrs = (id) => { const fb = iconFallback(id); return `src="${itemIcon(id)}"` + (fb ? ` data-fb="${fb.replace(/"/g, '&quot;')}" onerror="this.onerror=null;this.src=this.dataset.fb"` : ''); };
