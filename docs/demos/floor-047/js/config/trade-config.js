/**
 * 第 47 層 — 交易價格表（集中 config，表驅動）
 * 定價方向（Cardinal，待 Cardinal 定案）：以「旅館一晚」為單位。
 *   47 層 Act V 旅館帶 900–2,200 Col/晚，本表取中位 INN_NIGHT=1,400。
 *   回復藥水 ≈ 1 晚；武器參考 15–25 晚（既有武器櫃價格不動，待 Cardinal 對齊）。
 * 所有商品只寫 nights（晚）倍率，改價只改本檔；UI 顯示換算後 Col。
 * 純資料 + 純函數（無 THREE/DOM），可 node 直接測。
 */
export const INN_NIGHT = 1400;          // Col/晚（帶 900–2200 中位，待 Cardinal 定案）
export const SELL_RATE = 0.45;          // 玩家賣出回收率（素材收購另有 buybackNights）
export const HAGGLE = {                 // 殺價：親密度越高成功率/折扣越高
  baseChance: 0.18, perAffinity: 0.006, maxChance: 0.72,
  discount: [0.05, 0.08, 0.12, 0.18],  // 依親密度級距
  cooldownChats: 1,                     // 殺價後至少再閒聊 1 次才能再殺
};
export const AFFINITY = {              // 閒聊親密度
  perChat: 2, perGift: 6, perTrade: 1, max: 100,
  tiers: [0, 15, 35, 60, 85],           // 熟識級距門檻
  tierNames: ['初識', '眼熟', '熟客', '老朋友', '知己'],
  tierDiscount: [0, 0.02, 0.04, 0.07, 0.10], // 熟客常駐折扣
};
export const col = nights => Math.max(5, Math.round(nights * INN_NIGHT / 5) * 5);
export function affinityTier(a) {
  let t = 0; AFFINITY.tiers.forEach((v, i) => { if (a >= v) t = i; }); return t;
}
export function priceFor(item, affinity = 0, haggleOff = 0) {
  const base = col(item.nights);
  const off = Math.min(0.35, AFFINITY.tierDiscount[affinityTier(affinity)] + haggleOff);
  return { base, off, final: Math.max(5, Math.round(base * (1 - off) / 5) * 5) };
}
export function haggleRoll(affinity, rand = Math.random) {
  const chance = Math.min(HAGGLE.maxChance, HAGGLE.baseChance + affinity * HAGGLE.perAffinity);
  const tier = affinityTier(affinity);
  const ok = rand() < chance;
  return { ok, chance, off: ok ? HAGGLE.discount[Math.min(tier, 3)] : 0 };
}

/* 商品：kind=heal/buff/flower/seed/keepsake/armor；icon=預覽繪圖種類；hue=主色 */
const I = (id, name, nights, kind, icon, hue, desc, extra = {}) =>
  ({ id, name, nights, kind, icon, hue, desc, ...extra });
export const ITEMS = {
  // 花冠工坊 / 晨露花攤
  'bouquet-cosmos': I('bouquet-cosmos', '晨露波斯菊花束', 0.09, 'flower', 'bouquet', '#ff8fb8', '清晨剪下的波斯菊，露水未乾。可送 NPC 提升親密度。'),
  'bouquet-bell': I('bouquet-bell', '風鈴草花束', 0.11, 'flower', 'bouquet', '#9a7fc9', '花語是「感謝」。送給熟人最合適。'),
  'crown-daisy': I('crown-daisy', '白雛菊花冠', 0.35, 'armor', 'crown', '#ffffff', '編得扎實的花冠，輕得像沒戴。頭部防具。', { slot: 'head', def: 3 }),
  // 蜜與香草
  'honey-jar': I('honey-jar', '蜜蜂花房蜂蜜', 0.16, 'heal', 'jar', '#e8a83e', '一匙回甘。回復 HP 900。', { heal: 900 }),
  'herb-bundle': I('herb-bundle', '香草束', 0.07, 'buff', 'herb', '#7d9a5e', '別在腰間，劍技威力提升 90 秒。', { buff: 90 }),
  'pollen-crystal': I('pollen-crystal', '花粉水晶（精製）', 0.5, 'keepsake', 'crystal', '#ffd23e', '研磨劍刃用：使用後劍技提升 240 秒。', { buff: 240 }),
  // 種子行
  'seed-cosmos': I('seed-cosmos', '波斯菊種子包', 0.05, 'seed', 'seed', '#ff8fb8', '使用後接下來 5 次野外採集各額外 +1 素材。', { gather: 5 }),
  'seed-bell': I('seed-bell', '風鈴草種子包', 0.06, 'seed', 'seed', '#9a7fc9', '耐寒品種。使用後接下來 8 次野外採集各額外 +1 素材。', { gather: 8 }),
  'gardener-gloves': I('gardener-gloves', '園丁手套', 0.4, 'armor', 'gloves', '#8a6844', '厚帆布加皮革掌心。手部防具，採集不扎手。', { slot: 'hands', def: 4 }),
  // 花茶館
  'tea-cosmos': I('tea-cosmos', '波斯菊花茶', 0.04, 'heal', 'tea', '#ffb7cf', '溫潤回甘。回復 HP 600，劍技提升 60 秒。', { heal: 600, buff: 60 }),
  'tea-honey': I('tea-honey', '金盞蜂蜜茶', 0.06, 'heal', 'tea', '#ffd23e', '回復 HP 1,100，劍技提升 90 秒。', { heal: 1100, buff: 90 }),
  'tea-bell': I('tea-bell', '風鈴草涼茶', 0.08, 'heal', 'tea', '#9a7fc9', '回復 HP 1,600，劍技提升 120 秒。', { heal: 1600, buff: 120 }),
  // 染坊（防具主場）
  'vest-petal': I('vest-petal', '花瓣織紋背心', 2.2, 'armor', 'vest-petal', '#c44f5e', '多層花瓣纖維壓織，輕而韌。身體防具。', { slot: 'body', def: 9 }),
  'vest-vine': I('vest-vine', '藤編護甲', 4.5, 'armor', 'vest-vine', '#5d7d46', '活藤編成的護甲，會自己收緊傷口邊緣。身體防具。', { slot: 'body', def: 15 }),
  'boots-field': I('boots-field', '花田長靴', 1.4, 'armor', 'boots', '#6a4c2c', '防水靴面加厚底。腳部防具。', { slot: 'feet', def: 6 }),
  'dye-pink': I('dye-pink', '櫻粉染料', 0.12, 'keepsake', 'jar', '#ff8fb8', '使用後把身上防具染成櫻粉色（外觀上身顯示）。', { dye: '#ff8fb8' }),
  // 使魔小舖
  'familiar-scarf': I('familiar-scarf', '使魔圍巾', 0.3, 'keepsake', 'scarf', '#3f7d74', '羽龍也圍得住的尺寸。背包點使用＝替使魔圍上/取下（不消耗）。', { equipScarf: true }),
  'familiar-snack': I('familiar-snack', '使魔點心盒', 0.1, 'heal', 'box', '#e86a7a', '人也能吃。回復 HP 700。', { heal: 700 }),
  'charm-dew': I('charm-dew', '晨露護符', 1.8, 'armor', 'charm', '#6fd4e8', '晨露凝成的珠子，涼意護身。飾品防具。', { slot: 'charm', def: 5 }),
  // 香水鋪
  'perfume-dew': I('perfume-dew', '晨露香水', 0.55, 'buff', 'perfume', '#a8d8e8', '噴上後怪物感知距離縮短 45%，劍技提升 120 秒。', { buff: 120, stealth: 120 }),
  'perfume-bloom': I('perfume-bloom', '繁花香水', 0.9, 'buff', 'perfume', '#ff8fb8', '整座城的香氣在一瓶裡。劍技提升 240 秒、怪物感知縮短 45% 持續 180 秒。', { buff: 240, stealth: 180 }),
  // 庭園旅館（藥水 ≈ 1 晚）
  'potion-heal': I('potion-heal', '回復藥水', 1.0, 'heal', 'potion', '#e86a5e', 'Cardinal 定價基準：約一晚住宿。回復 HP 3,200。', { heal: 3200 }),
  'potion-grand': I('potion-grand', '上級回復藥水', 2.4, 'heal', 'potion', '#c44f5e', '回復 HP 6,500，接近全滿。', { heal: 6500 }),
  'inn-bento': I('inn-bento', '旅館花田便當', 0.22, 'heal', 'box', '#a8c86a', '瑪莉安的手作便當。回復 HP 1,400。', { heal: 1400 }),
  // 花材倉庫 / 攤位
  'crate-flowers': I('crate-flowers', '整箱花材', 0.65, 'keepsake', 'box', '#c98a5e', '背包打開可拆出隨機花材素材（可再賣給店家）。', { openCrate: true }),
  'stall-posy': I('stall-posy', '攤位小花束', 0.05, 'flower', 'bouquet', '#ffd23e', '路邊攤的新鮮小束，送人剛好。'),
  'stall-wreath': I('stall-wreath', '乾花花環', 0.28, 'armor', 'crown', '#e8b84d', '乾花編的花環，意外地結實。頭部防具。', { slot: 'head', def: 5 }),
};
export const ARMOR_SLOTS = { head: '頭部', body: '身體', hands: '手部', feet: '腳部', charm: '飾品' };
export const defToMitigation = def => Math.min(0.45, def * 0.011); // 每點防禦 ≈1.1% 減傷，上限 45%

/* 素材（野外掉落/採集 → 各店收購，buybackNights=收購價/晚） */
export const MATERIALS = {
  'pollen-crystal-raw': { name: '花粉水晶', icon: 'crystal', hue: '#ffd23e', buybackNights: 0.14, desc: '非洲菊與蜂群掉落的結晶花粉。' },
  'flytrap-gland': { name: '捕蠅草蜜腺', icon: 'jar', hue: '#a8c86a', buybackNights: 0.18, desc: '甜得發膩，香水鋪與茶館都收。' },
  'anemone-tentacle': { name: '海葵觸手', icon: 'herb', hue: '#e88ab8', buybackNights: 0.12, desc: '還在微微蠕動，染坊拿來固色。' },
  'gerbera-petal': { name: '非洲菊花瓣', icon: 'bouquet', hue: '#e86a5e', buybackNights: 0.06, desc: '大片鮮豔，花攤與工坊常備。' },
  'dew-essence': { name: '晨露精華', icon: 'potion', hue: '#6fd4e8', buybackNights: 0.22, desc: '晨露草原採集的精華，旅館藥水的原料。' },
  'vine-fiber': { name: '藤蔓纖維', icon: 'herb', hue: '#5d7d46', buybackNights: 0.09, desc: '藤蔓潛伏者身上剝下的韌纖維，編甲用。' },
  'bee-wax': { name: '花田蜂蠟', icon: 'jar', hue: '#e8a83e', buybackNights: 0.1, desc: '蜂群守著的蠟塊，蜜與香草高價收。' },
  'deer-antler-flower': { name: '晨露鹿角花', icon: 'crown', hue: '#f2d3dc', buybackNights: 0.3, desc: '晨露鹿角上自然生長的花，稀有。' },
  'king-petal': { name: '捕蠅草王花瓣', icon: 'bouquet', hue: '#c44f5e', buybackNights: 0.8, desc: '精英巨型捕蠅草王的戰利品。' },
};
export const DROPS = { // 怪 kind -> [素材id, 機率, 數量上限]
  flytrap: [['flytrap-gland', .65, 2], ['vine-fiber', .4, 2]],
  anemone: [['anemone-tentacle', .7, 2], ['dew-essence', .25, 1]],
  gerbera: [['gerbera-petal', .8, 3], ['pollen-crystal-raw', .35, 1]],
  bee: [['bee-wax', .7, 2], ['pollen-crystal-raw', .3, 1]],
  lurker: [['vine-fiber', .85, 3], ['flytrap-gland', .4, 1]],
  deer: [['deer-antler-flower', .9, 1], ['dew-essence', .6, 2]],
  king: [['king-petal', 1, 2], ['flytrap-gland', .9, 3]],
};
export const GATHER = { // 採集點種類
  dew: { material: 'dew-essence', label: '採集晨露', respawn: 90 },
  petal: { material: 'gerbera-petal', label: '採摘花瓣', respawn: 60 },
  crystal: { material: 'pollen-crystal-raw', label: '採集花粉水晶', respawn: 120 },
  fiber: { material: 'vine-fiber', label: '採集藤蔓纖維', respawn: 75 },
};

/* 店家：npc=本人交易（對話選單），stall=攤位場景點；buys=收購素材（空=全收） */
export const SHOPS = [
  { id: 'flowershop', name: '花冠工坊', npc: 'flora', keeper: '芙蘿拉',
    items: ['bouquet-cosmos', 'bouquet-bell', 'crown-daisy'], buys: ['gerbera-petal', 'king-petal'] },
  { id: 'honey', name: '蜜與香草', npc: 'mitsu', keeper: '蜜月',
    items: ['honey-jar', 'herb-bundle', 'pollen-crystal'], buys: ['bee-wax', 'pollen-crystal-raw'] },
  { id: 'seeds', name: '種子行', npc: 'otto', keeper: '奧托',
    items: ['seed-cosmos', 'seed-bell', 'gardener-gloves'], buys: ['vine-fiber', 'gerbera-petal'] },
  { id: 'teahouse', name: '花茶館', npc: 'bard', keeper: '里拉',
    items: ['tea-cosmos', 'tea-honey', 'tea-bell'], buys: ['flytrap-gland', 'dew-essence'] },
  { id: 'dye', name: '染坊', npc: 'aoi', keeper: '小葵',
    items: ['vest-petal', 'vest-vine', 'boots-field', 'dye-pink'], buys: ['anemone-tentacle', 'vine-fiber'] },
  { id: 'familiar', name: '使魔小舖', npc: 'rei', keeper: '玲音',
    items: ['familiar-scarf', 'familiar-snack', 'charm-dew'], buys: ['deer-antler-flower', 'dew-essence'] },
  { id: 'perfume', name: '香水鋪', npc: 'baba', keeper: '花婆婆',
    items: ['perfume-dew', 'perfume-bloom'], buys: ['flytrap-gland', 'deer-antler-flower'] },
  { id: 'inn', name: '庭園旅館商店', npc: 'marian', keeper: '瑪莉安',
    items: ['potion-heal', 'potion-grand', 'inn-bento'], buys: ['dew-essence'] },
  { id: 'warehouse', name: '花材倉庫', npc: null, keeper: '倉庫管理員', stall: [17.5, -19],
    items: ['crate-flowers'], buys: [] }, // 全素材收購
  { id: 'stall-dew', name: '晨露花攤', npc: 'flora', keeper: '芙蘿拉', stall: [-6.9, 7.5],
    items: ['stall-posy', 'bouquet-cosmos'], buys: ['gerbera-petal'] },
  { id: 'stall-east', name: '東街花攤', npc: null, keeper: '攤主', stall: [6.9, 3.5],
    items: ['stall-posy', 'stall-wreath'], buys: ['gerbera-petal', 'pollen-crystal-raw'] },
  { id: 'stall-hill', name: '丘下花市', npc: null, keeper: '攤主', stall: [-6.9, -9.5],
    items: ['stall-wreath', 'herb-bundle'], buys: ['vine-fiber'] },
  { id: 'stall-west', name: '西街花攤', npc: null, keeper: '攤主', stall: [6.9, -13.5],
    items: ['stall-posy', 'honey-jar'], buys: ['bee-wax'] },
  { id: 'stall-south', name: '南口花攤', npc: null, keeper: '攤主', stall: [-9.5, 26.5],
    items: ['stall-posy', 'seed-cosmos'], buys: ['gerbera-petal'] },
  { id: 'stall-bee', name: '蜜蜂花房攤', npc: 'mitsu', keeper: '蜜月', stall: [9.8, 27],
    items: ['honey-jar', 'stall-wreath'], buys: ['bee-wax', 'pollen-crystal-raw'] },
];
export const shopById = id => SHOPS.find(s => s.id === id);
export const shopForNpc = npcId => SHOPS.find(s => s.npc === npcId && !s.stall) || SHOPS.find(s => s.npc === npcId);
export const sellPriceOf = matId => MATERIALS[matId] ? col(MATERIALS[matId].buybackNights) : 0; /* 未知素材不給 col(0)=5 的保底價 */
