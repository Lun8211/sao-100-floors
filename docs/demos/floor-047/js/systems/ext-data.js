/**
 * 第 47 層 繁花之城 — 延伸系統資料表（2026-12-31，Jimmy 選 5/8/9/12）
 * 5 S07 雙語、8 每日事件/特價牌/巡邏商隊、9 生活技能、12 NPC 日程＋親密度支線。
 * 純資料/純函數。定價以 trade-config 為準（待 Cardinal 定案）；換日 Asia/Taipei 00:00。
 */
import { ITEMS, MATERIALS, SHOPS } from '../config/trade-config.js';
export const DAILY_COIN_CAP = 900;
export const SALE_OFF = 0.20, SALE_LIMIT = 3;
export const CHAT_DAILY_MAX = 3, GIFT_DAILY_MAX = 5;
export const dayIndexTaipei = (nowMs = Date.now()) => Math.floor((nowMs + 8 * 3600e3) / 86400e3);
export const dayKeyTaipei = (nowMs = Date.now()) => {
  const d = new Date(nowMs + 8 * 3600e3);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
};
export const STR47 = {
  extTitle: ['繁花之城 · 今日與生活', 'Floria · Today & Life'],
  tabDaily: ['今日', 'Today'], tabLife: ['生活技能', 'Life Skills'],
  tabQuest: ['親密度支線', 'Affinity Quests'], tabSched: ['NPC 日程', 'NPC Schedule'],
  langBtn: ['EN', '中文'], dailyEvent: ['每日事件', 'Daily Event'],
  saleSign: ['今日特價牌', "Today's Sale"], caravan: ['巡邏商隊', 'Patrol Caravan'],
  caravanHint: ['花材商隊沿主街巡邏，停靠廣場時可領巡邏補給（每日一次）。',
    'The flower caravan patrols Main Street; claim supplies at the plaza (once a day).'],
  claim: ['領取', 'Claim'], claimed: ['已領取', 'Claimed'],
  progress: ['進度', 'Progress'], reward: ['獎勵', 'Reward'],
  capNote: ['每日獎勵上限', 'Daily reward cap'], off: ['特價', 'SALE'],
  limitLeft: ['今日限購剩', 'Daily limit left'], buy: ['購買', 'Buy'],
  gather: ['採集', 'Gathering'], fishing: ['釣魚', 'Fishing'],
  cooking: ['烹飪', 'Cooking'], familiar: ['使魔', 'Familiar'],
  level: ['等級', 'Lv.'], cook: ['烹飪', 'Cook'], use: ['使用', 'Use'],
  feed: ['餵食', 'Feed'], bond: ['羈絆', 'Bond'],
  adopt: ['領養小使魔「花丸」', 'Adopt the familiar “Hanamaru”'],
  adoptHint: ['噴泉旁的圓滾滾小傢伙。領養後跟隨你，採集有機會多得一份。',
    'A round little one by the fountain. It follows you and may find extra gathers.'],
  questNeed: ['需要', 'Needs'], questAff: ['親密度', 'Affinity'],
  turnIn: ['交付', 'Turn in'], done: ['已完成', 'Done'],
  locked: ['親密度不足', 'Affinity too low'],
  nearNpc: ['需靠近該 NPC 交付', 'Stand near the NPC to turn in'],
  nowAt: ['現在', 'Now'], dayPlan: ['白天', 'Day'], nightPlan: ['夜間', 'Night'],
  coins: ['Col', 'Col'], close: ['關閉', 'Close'],
  fishHint: ['噴泉池畔可釣魚：在面板按拋竿，浮標下沉時再按收竿。',
    'Fish at the fountain pool: cast from this panel, reel in when the bobber dips.'],
  cast: ['拋竿', 'Cast'], reel: ['收竿！', 'Reel in!'],
  gatherHint: ['野外採集點採集提升採集等級；使魔羈絆越高，額外收穫機率越高。',
    'Gather in the wild to level up; a stronger familiar bond raises bonus yield.'],
  pendingNote: ['已完成未領獎勵跨日保留，領取後隔天才刷新新每日。',
    'Finished rewards carry over; claiming counts for that day, refresh comes the day after.'],
};
export const t47 = (key, lang) => { const r = STR47[key]; return r ? (lang === 'en' ? r[1] : r[0]) : key; };
export const bi47 = (zh, en, lang) => lang === 'en' ? (en || zh) : zh;
export const ITEM_EN47 = {
  'bouquet-cosmos': 'Dew Cosmos Bouquet', 'bouquet-bell': 'Bluebell Bouquet',
  'crown-daisy': 'White Daisy Crown', 'honey-jar': 'Bee-House Honey',
  'herb-bundle': 'Herb Bundle', 'pollen-crystal': 'Pollen Crystal (Refined)',
  'seed-cosmos': 'Cosmos Seed Pack', 'seed-bell': 'Bluebell Seed Pack',
  'gardener-gloves': "Gardener's Gloves", 'tea-cosmos': 'Cosmos Flower Tea',
  'tea-honey': 'Marigold Honey Tea', 'tea-bell': 'Bluebell Iced Tea',
  'vest-petal': 'Petal-Weave Vest', 'vest-vine': 'Vine Armor',
  'boots-field': 'Flower-Field Boots', 'dye-pink': 'Sakura-Pink Dye',
  'familiar-scarf': 'Familiar Scarf', 'familiar-snack': 'Familiar Snack Box',
  'charm-dew': 'Morning-Dew Charm', 'perfume-dew': 'Morning-Dew Perfume',
  'perfume-bloom': 'Floria Bloom Perfume', 'potion-heal': 'Recovery Potion',
  'potion-grand': 'Greater Recovery Potion', 'inn-bento': 'Inn Flower-Field Bento',
  'crate-flowers': 'Crate of Flowers', 'stall-posy': 'Stall Posy',
  'stall-wreath': 'Dried-Flower Wreath',
};
export const MAT_EN47 = {
  'pollen-crystal-raw': 'Pollen Crystal', 'flytrap-gland': 'Flytrap Honey Gland',
  'anemone-tentacle': 'Anemone Tentacle', 'gerbera-petal': 'Gerbera Petal',
  'dew-essence': 'Dew Essence', 'vine-fiber': 'Vine Fiber',
  'bee-wax': 'Flower-Field Beeswax', 'deer-antler-flower': 'Dew-Deer Antler Flower',
  'king-petal': 'Flytrap-King Petal', 'fish-pond': 'Fountain Silverfish',
  'fish-koi': 'Petal Koi', 'fish-eel': 'Night Fountain Eel',
};
export const itemName47 = (id, lang) => lang === 'en' ? (ITEM_EN47[id] || ITEMS[id]?.name || id) : (ITEMS[id]?.name || id);
const FISH_ZH47 = { 'fish-pond': '噴泉銀魚', 'fish-koi': '花瓣錦鯉', 'fish-eel': '夜泉鰻' };
export const matName47 = (id, lang) => lang === 'en' ? (MAT_EN47[id] || MATERIALS[id]?.name || id) : (MATERIALS[id]?.name || FISH_ZH47[id] || id);
export const NPC_EN47 = { rei: 'Reine', flora: 'Flora', otto: 'Otto', yuma: 'Yuma', aoi: 'Aoi',
  marian: 'Marianne', silas: 'Silas', bride: 'Yukino', groom: 'Takumi', pico: 'Pico',
  baba: 'Granny Hana', bard: 'Lyra', mitsu: 'Mitsuki', sora: 'Sora', ren: 'Ren', towa: 'Towa', gaku: 'Gaku' };
export const SHOP_EN47 = { flowershop: 'Flower-Crown Workshop', honey: 'Honey & Herbs',
  seeds: 'Seed Shop', teahouse: 'Flower Tea House', dye: 'Dye Workshop',
  familiar: 'Familiar Shop', perfume: 'Perfume Shop', inn: 'Garden Inn Shop',
  warehouse: 'Flower Warehouse' };
export const shopName47 = (shop, lang) => lang === 'en' ? (SHOP_EN47[shop.id] || shop.name) : shop.name;
export const DAILY_EVENTS47 = [
  { id: 'gather-dew', kind: 'gather', target: 5, reward: 420, zh: '晨露採集日：野外採集 5 次', en: 'Dew Gathering Day: gather 5 times in the wild' },
  { id: 'petal-run', kind: 'material', mat: 'gerbera-petal', target: 6, reward: 380, zh: '花瓣訂單：取得非洲菊花瓣 ×6', en: 'Petal Order: obtain Gerbera Petals ×6' },
  { id: 'chat-round', kind: 'chat', target: 4, reward: 300, zh: '街坊問候：與 NPC 閒聊 4 次', en: 'Neighborly Rounds: chat with NPCs 4 times' },
  { id: 'gift-day', kind: 'gift', target: 2, reward: 360, zh: '送花日：送花給 NPC 2 次', en: 'Flower-Giving Day: give flowers 2 times' },
  { id: 'fish-pond', kind: 'fish', target: 3, reward: 450, zh: '噴泉垂釣：釣起魚 3 條', en: 'Fountain Fishing: catch 3 fish' },
  { id: 'cook-day', kind: 'cook', target: 2, reward: 400, zh: '花田廚房：完成料理 2 道', en: 'Flower-Field Kitchen: cook 2 dishes' },
];
const mod = (a, n) => ((a % n) + n) % n;
export const dailyEventFor = d => DAILY_EVENTS47[mod(d, DAILY_EVENTS47.length)];
export const SALE_POOL47 = ['tea-honey', 'honey-jar', 'seed-cosmos', 'stall-posy',
  'familiar-snack', 'inn-bento', 'herb-bundle', 'tea-cosmos'];
export const saleItemFor = d => SALE_POOL47[mod(d * 7 + 3, SALE_POOL47.length)];
export const FISH47 = [
  { id: 'fish-pond', zh: '噴泉銀魚', en: 'Fountain Silverfish', w: 0.55 },
  { id: 'fish-koi', zh: '花瓣錦鯉', en: 'Petal Koi', w: 0.32 },
  { id: 'fish-eel', zh: '夜泉鰻', en: 'Night Fountain Eel', w: 0.13 },
];
export function rollFish47(rand = Math.random()) {
  let acc = 0; for (const f of FISH47) { acc += f.w; if (rand < acc) return f; }
  return FISH47[0];
}
export const RECIPES47 = [
  { id: 'dish-seared-fish', zh: '香煎銀魚', en: 'Pan-Seared Silverfish', needs: { 'fish-pond': 1 }, heal: 900, dzh: '回復 HP 900', den: 'Restore 900 HP' },
  { id: 'dish-petal-soup', zh: '花瓣魚湯', en: 'Petal Fish Soup', needs: { 'fish-koi': 1, 'gerbera-petal': 2 }, heal: 1500, dzh: '回復 HP 1,500', den: 'Restore 1,500 HP' },
  { id: 'dish-honey-eel', zh: '蜂蜜烤鰻', en: 'Honey-Grilled Eel', needs: { 'fish-eel': 1, 'bee-wax': 1 }, heal: 800, buff: 180, dzh: '回復 HP 800，劍技提升 180 秒', den: 'Restore 800 HP, sword skill up 180s' },
  { id: 'dish-dew-jelly', zh: '晨露茶凍', en: 'Morning-Dew Tea Jelly', needs: { 'dew-essence': 2 }, heal: 600, buff: 90, dzh: '回復 HP 600，劍技提升 90 秒', den: 'Restore 600 HP, sword skill up 90s' },
  { id: 'dish-pollen-cake', zh: '花粉蜂蜜糕', en: 'Pollen Honey Cake', needs: { 'pollen-crystal-raw': 1, 'bee-wax': 1 }, heal: 1200, dzh: '回復 HP 1,200', den: 'Restore 1,200 HP' },
  { id: 'dish-vine-salad', zh: '藤蔓嫩芽沙拉', en: 'Vine-Shoot Salad', needs: { 'vine-fiber': 2, 'gerbera-petal': 1 }, heal: 500, buff: 120, dzh: '回復 HP 500，劍技提升 120 秒', den: 'Restore 500 HP, sword skill up 120s' },
];
export const skillLevel = xp => Math.min(10, 1 + Math.floor(Math.sqrt(Math.max(0, xp)) / 4));
const Q = (npc, stage, aff, needs, reward, zh, en) => ({ id: `${npc}-${stage}`, npc, stage, aff, needs, reward, zh, en });
export const AFFINITY_QUESTS47 = [
  Q('flora', 1, 15, { 'gerbera-petal': 4 }, 500, '芙蘿拉的晨間花束：非洲菊花瓣 ×4', "Flora's Morning Bouquet: Gerbera Petals ×4"),
  Q('flora', 2, 45, { 'king-petal': 1 }, 1600, '芙蘿拉的鎮店之花：捕蠅草王花瓣 ×1', "Flora's Signature Bloom: Flytrap-King Petal ×1"),
  Q('mitsu', 1, 15, { 'bee-wax': 3 }, 520, '蜜月的蜂房修繕：花田蜂蠟 ×3', "Mitsuki's Hive Repair: Beeswax ×3"),
  Q('mitsu', 2, 45, { 'pollen-crystal-raw': 4 }, 1500, '蜜月的精製訂單：花粉水晶 ×4', "Mitsuki's Refining Order: Pollen Crystals ×4"),
  Q('otto', 1, 15, { 'vine-fiber': 4 }, 480, '奧托的藤架：藤蔓纖維 ×4', "Otto's Trellis: Vine Fiber ×4"),
  Q('otto', 2, 45, { 'dew-essence': 3 }, 1400, '奧托的晨露灌溉：晨露精華 ×3', "Otto's Dew Irrigation: Dew Essence ×3"),
  Q('bard', 1, 15, { 'flytrap-gland': 2 }, 560, '里拉的潤喉茶：捕蠅草蜜腺 ×2', "Lyra's Throat Tea: Flytrap Glands ×2"),
  Q('bard', 2, 45, { 'deer-antler-flower': 1 }, 1700, '里拉的新歌靈感：晨露鹿角花 ×1', "Lyra's New Song: Antler Flower ×1"),
  Q('aoi', 1, 15, { 'anemone-tentacle': 3 }, 540, '小葵的固色劑：海葵觸手 ×3', "Aoi's Fixative: Anemone Tentacles ×3"),
  Q('aoi', 2, 45, { 'gerbera-petal': 8 }, 1450, '小葵的婚禮染布：非洲菊花瓣 ×8', "Aoi's Wedding Cloth: Gerbera Petals ×8"),
  Q('rei', 1, 15, { 'dew-essence': 2 }, 600, '玲音的使魔點心：晨露精華 ×2', "Reine's Familiar Treat: Dew Essence ×2"),
  Q('rei', 2, 45, { 'deer-antler-flower': 1 }, 1800, '玲音的回憶花環：晨露鹿角花 ×1', "Reine's Memory Wreath: Antler Flower ×1"),
  Q('baba', 1, 15, { 'flytrap-gland': 3 }, 580, '花婆婆的香膏：捕蠅草蜜腺 ×3', "Granny Hana's Balm: Flytrap Glands ×3"),
  Q('baba', 2, 45, { 'pollen-crystal-raw': 5 }, 1550, '花婆婆的繁花香水：花粉水晶 ×5', "Granny Hana's Bloom Perfume: Pollen Crystals ×5"),
  Q('marian', 1, 15, { 'dew-essence': 3 }, 620, '瑪莉安的藥水原料：晨露精華 ×3', "Marianne's Potion Stock: Dew Essence ×3"),
  Q('marian', 2, 45, { 'bee-wax': 5 }, 1500, '瑪莉安的旅館蠟燭：花田蜂蠟 ×5', "Marianne's Inn Candles: Beeswax ×5"),
];
export const KEEPER_ZH47 = Object.fromEntries(SHOPS.filter(s => s.npc && !s.stall).map(s => [s.npc, s.keeper]));
export const SCHEDULE47 = [
  { npc: 'flora', day: ['花冠工坊編花', 'Weaving at the workshop'], night: ['花茶館小坐', 'Tea house'] },
  { npc: 'otto', day: ['庭園修剪', 'Trimming the garden'], night: ['回家休息', 'Home'] },
  { npc: 'marian', day: ['庭園旅館招呼客人', 'Hosting at the inn'], night: ['壁爐旁讀書', 'Reading by the fire'] },
  { npc: 'bard', day: ['花茶館說書', 'Storytelling at the tea house'], night: ['廣場彈唱', 'Singing at the plaza'] },
  { npc: 'aoi', day: ['染坊工作', 'Working at the dye shop'], night: ['旅館餐桌', 'Inn dining table'] },
  { npc: 'baba', day: ['香水鋪前曬太陽', 'Sunbathing by the perfume shop'], night: ['回家休息', 'Home'] },
  { npc: 'rei', day: ['使魔小舖照顧羽龍', 'Tending the feather dragon'], night: ['回憶之丘方向散步', 'Walking toward the hill'] },
  { npc: 'mitsu', day: ['蜜蜂花房採蜜', 'Harvesting honey'], night: ['回家休息', 'Home'] },
];
