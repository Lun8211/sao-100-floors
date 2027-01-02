// 城裡的日常：後巷補給箱、掛牌屋門、街頭動物、二十五行的攤子、小劇場和自己的小屋。規則和存檔在這裡，話在 life-words.js。不碰畫面。
import { blankOutfit, combos, setIds } from './carry-plan.js';
import { camps, pinSets, stops, waySolids } from './way-plan.js';
import { index } from './town-plan.js';
import { shopLots } from './lots.js';
import { gate, step } from './layout.js';
import { homes, plain, stoop } from './rooms-plan.js';
import { routes } from './roof-plan.js';
import { blankStall, orders, practice, stallSolids } from './stall-plan.js';

const { sin, cos, max, min, floor, hypot } = Math;
const along = (i, r, x = 0) => ({ x: r * sin(i * step) + x * cos(i * step), z: x * sin(i * step) - r * cos(i * step) });
// 門牌前的街面，off 是離牆多遠，side 是往旁邊挪多少。
const front = (q, off, side = 0) => {
  const d = q.depth / 2 + off;
  return { x: q.east + sin(q.angle) * d + cos(q.angle) * side, z: q.south + cos(q.angle) * d - sin(q.angle) * side };
};
const lots = [...index.values()];
const taken = new Set(homes.map((o) => o.lot));
// 同一條街挑幾棟，彼此隔開。want 是想要的半徑。
function choose(i, type, wants, col = 0) {
  return wants.map((r) => {
    const q = lots
      .filter((o) => o.i === i && o.type === type && o.col >= col && !taken.has(o.id) && (type !== 3 || plain(o)))
      .sort((m, n) => Math.abs(m.r - r) - Math.abs(n.r - r))[0];
    taken.add(q.id);
    return q;
  });
}

// ---- 後巷補給箱 ----
// 每條街六處。first 只給一次，其餘跟著探索週期輪替。
const firsts = [
  { item: 'mat_f043_calibration_cog' },
  { item: 'mat_f043_silver_bell' },
  { item: 'mat_f043_silk_oil' },
  { item: 'mat_f043_damascus_ingot' },
  { item: 'mat_f043_porcelain_glaze' },
];
export const caches = [0, 1, 2, 3, 4].flatMap((i) =>
  choose(i, 1, [180, 262, 420, 510, 590, 720], 1).map((q, k) => ({
    id: `cache-${i}${k}`, street: i, ...front(q, 1.1, 2.6), yaw: q.angle, wide: 0.7, talk: true,
    ...(k === 0 ? { first: firsts[i] } : {}),
    ...(i === 4 && k === 5 ? { first: { item: 'cons_f043_heal_crystal' } } : {}),
    ...(i === 0 && k === 3 ? { note: 'stamp' } : {}),
    ...(i === 1 && k === 3 ? { note: 'diary' } : {}),
    name: ['攻略組預備箱', 'Vanguard Supply Crate'], prompt: ['翻看補給箱', 'Search the supply crate'],
  })),
);
// 每條街的箱子裡常見的東西：背包裡的物品，或只在城裡用得到的小東西。
export const finds = [
  [{ col: 180 }, { item: 'cons_f043_potion_mid', qty: 2 }, { col: 260 }],
  [{ item: 'cons_f043_salt_pack', qty: 1 }, { bag: 'fish', qty: 2 }, { col: 150 }],
  [{ item: 'mat_f043_blossom', qty: 1 }, { bag: 'tea', qty: 1 }, { item: 'mat_f043_canvas', qty: 1 }],
  [{ bag: 'crumbs', qty: 3 }, { item: 'cons_f043_cool_salve', qty: 1 }, { col: 200 }],
  [{ bag: 'nuts', qty: 2 }, { bag: 'cinnamon', qty: 1 }, { item: 'cons_f043_water_skin', qty: 1 }],
];
// 箱子裡會出現的背包物品。
export const rationed = new Set(finds.flat().flatMap((o) => o.item ?? []));
// 配給品進出的數目，先用配給的那幾個。
export function ration(life, id, n) {
  const left = max(0, (life.rations[id] ?? 0) + n);
  if (left) life.rations[id] = left;
  else delete life.rations[id];
}
// 探索週期：在城裡城外實際活動二十七分鐘，或出城夠久再回來。和遊戲裡幾點無關。
export const cycle = { seconds: 1620, away: 180, open: 7, cap: 1200 };
// 這一輪開著哪幾處。同一輪永遠是同樣幾處，重新整理也不變。四輪洗一次牌，四輪裡不會重複。
export function stocked(n) {
  const turn = (n - 1) % 4;
  let s = ((Math.floor((n - 1) / 4) + 1) * 48271 + 11) % 2147483647;
  const list = caches.map((o) => o.id);
  for (let k = list.length - 1; k > 0; k--) {
    s = (s * 48271) % 2147483647;
    const j = s % (k + 1);
    [list[k], list[j]] = [list[j], list[k]];
  }
  return list.slice(turn * cycle.open, (turn + 1) * cycle.open);
}
export const findOf = (o, n) => finds[o.street][(n + +o.id.at(-1)) % finds[o.street].length];

// ---- 掛牌屋門 ----
const doorAt = [[1, 205], [3, 560], [1, 800], [2, 250], [4, 170], [0, 690], [1, 600], [2, 480], [4, 610], [0, 170], [3, 300], [1, 700], [0, 480], [2, 700], [4, 420]];
export const doors = doorAt.map(([i, r], k) => {
  const q = choose(i, 3, [r])[0];
  return { id: 'knock-' + (k + 1), n: k + 1, lot: q.id, ...stoop(q, 1.6), sign: { ...stoop(q, 0.2, 1.62), yaw: q.angle }, wide: 0.6, talk: true, name: ['掛著銅鈴的門', 'Door with a Brass Bell'], prompt: ['敲門', 'Knock'] };
});

// ---- 二十五行 ----
// 每一行挑離廣場最近、又不擠在一起的那一間。
// 香藥、刀具、紙坊本來就有人看著，走過去就是露娜、瑪拉和紙坊的櫃檯。
export const trades = Array.from({ length: 25 }, (_, kind) => kind).filter((kind) => ![8, 14, 15].includes(kind)).map((kind) => {
  const s = shopLots.filter((q) => q.kind === kind).sort((a, b) => a.r - b.r)[0];
  return { id: 'trade-' + kind, kind, ...along(s.i, s.r, s.s * 14.2), wide: 0.8, talk: true, name: [streetsOf(s.i) + '街' + s.title[0], s.title[1]], prompt: ['到' + s.title[0] + '櫃檯前', 'Step up to the counter: ' + s.title[1]] };
});
function streetsOf(i) {
  return '金水木火土'[i];
}

// ---- 五梭城十處浮雕 ----
export const reliefs = [
  ...[0, 1, 2, 3, 4].map((i) => ({ id: 'relief-gate' + i, ...along(i, gate - 9, 11), name: [`${streetsOf(i)}門的銅牌`, `Bronze Plate, ${['Metal', 'Water', 'Wood', 'Fire', 'Earth'][i]} Gate`] })),
  { id: 'relief-chapel', ...along(4.05, 118, -4), name: ['禮拜堂的梭徽', 'Shuttle Crest by the Chapel'] },
  // 老工匠把記號留在屋脊上，四條屋頂路線各一處。
  ...routes.map((o, k) => ({ id: 'relief-mark' + k, ...o.mark, high: true, name: ['老工匠的暗記', 'An Old Mason’s Mark'] })),
].map((o) => ({ ...o, wide: 1, talk: true, prompt: ['看浮雕', 'Look at the relief'] }));

// ---- 街頭動物 ----
export const beasts = {
  pigeon: { model: 'cityPigeon', name: ['銅環信鴿・小五', 'Pip the Messenger Pigeon'], likes: 'crumbs', dislikes: 'cinnamon' },
  squirrel: { model: 'redSquirrel', name: ['腮幫子掌櫃・榛果球', 'Hazelnut the Shopkeeper Squirrel'], likes: 'nuts', dislikes: 'fish' },
  shiba: { model: 'shibaDog', name: ['銀巾警犬・阿柴', 'Shiba the Silver-Scarf Dog'], likes: 'cakebit', dislikes: 'liquor' },
  cat: { model: 'tabbyCat', name: ['魚港監工・墨紋', 'Inky the Harbour Overseer'], likes: 'fish', dislikes: 'mint' },
};
// 餵三次到第一階，五六次到第二階，第三階看做到了什麼。
export const steps = { pigeon: [3, 5], squirrel: [3, 5], shiba: [3, 6], cat: [3, 5] };
export function bondOf(kind, life, c) {
  const fed = life.pets.fed[kind],
    [one, two] = steps[kind];
  if (fed < one) return 0;
  if (fed < two) return 1;
  const third = {
    pigeon: () => c.lit.length > 0 || c.side.rod,
    squirrel: () => life.exploration_cycle.traded >= 3,
    shiba: () => c.side.clues.includes('chart'),
    cat: () => life.pets.roofs.length >= 2,
  }[kind]();
  return third ? 3 : 2;
}

// ---- 城裡用得到的小東西 ----
// 不進背包，也不能轉賣。
export const trinkets = {
  crumbs: { name: ['烤麥粒麵包屑', 'toasted breadcrumbs'], price: 20 },
  nuts: { name: ['帶殼烤榛子', 'roasted hazelnuts'], price: 30 },
  fish: { name: ['鹽漬小魚乾', 'salted dried fish'], price: 40 },
  cakebit: { name: ['蜜餅碎', 'honey-cake crumbs'], price: 0 },
  cinnamon: { name: ['肉桂粉', 'cinnamon'], price: 60 },
  mint: { name: ['薄荷香草', 'fresh mint'], price: 40 },
  liquor: { name: ['土街烈酒', 'Earth Avenue spirits'], price: 90 },
  dew: { name: ['無酒精花露', 'alcohol-free flower cordial'], price: 120 },
  tea: { name: ['星芒五色花茶', 'five-colour flower tea'], price: 450 },
  // 木街那一壺泡了一整天，喝一杯撐三十分鐘。
  brew: { name: ['濃泡五色花茶', 'long-steeped flower tea'], price: 0 },
  juice: { name: ['冰涼酸果飲', 'chilled sour-fruit drink'], price: 60 },
  bread: { name: ['熱烤麵包', 'hot bread'], price: 50 },
  bouquet: { name: ['五色乾花束', 'five-colour dried bouquet'], price: 150 },
  soap: { name: ['旅店香皂', 'inn soap'], price: 0 },
  whet: { name: ['精鍛磨刀石', 'fine whetstone'], price: 0 },
  char: { name: ['黑炭焦餅', 'charcoal cake'], price: 0 },
  mud: { name: ['工坊災難泥漿灰布', 'disaster-grey cloth'], price: 0 },
  lace: { name: ['蕾絲手帕', 'lace handkerchief'], price: 70 },
};
export const nests = 300;

// ---- 染坊 ----
export const petals = [['林下粉英', 'woodland blossom'], ['漂流藍蓮', 'drifting blue lotus'], ['餘燼杯花', 'ember cup'], ['階硯橙英', 'stair-ink bloom'], ['鳴鉚粉絨', 'rivet down']];
export const mordants = [['明礬', 'alum'], ['草木灰', 'wood ash'], ['鐵鏽水', 'rust water']];
// 兩種花瓣的十種搭配，配上合適的媒染劑才出得了色。其餘都是一缸泥漿。
export const dyes = {
  '01-0': ['曉霧粉藍', 'Dawn-Mist Blue'], '01-1': ['鏡湖青黛', 'Mirror Lake Indigo'], '02-0': ['胭脂林色', 'Rouge Grove'], '02-2': ['老木赭', 'Old-Timber Umber'],
  '03-0': ['杏子黃', 'Apricot'], '04-0': ['五梭粉', 'Five-Shuttle Pink'], '12-1': ['雨後紫', 'After-Rain Violet'], '12-2': ['深潭墨', 'Deep-Pool Ink'],
  '13-1': ['苔石綠', 'Mossy Stone'], '14-0': ['藤紫', 'Wisteria'], '23-0': ['爐火橙', 'Furnace Orange'], '23-2': ['暮爐暗緋', 'Dusk-Furnace Crimson'],
  '24-1': ['琥珀紅', 'Amber Red'], '34-0': ['麥秋金', 'Harvest Gold'], '34-2': ['鐵鏽棕', 'Rust Brown'],
};
export const dyeHues = { '01-0': 0xa9bfe0, '01-1': 0x2f4f6e, '02-0': 0xc9626b, '02-2': 0x7a4a33, '03-0': 0xe8b45a, '04-0': 0xe6a3b4, '12-1': 0x7d6aa6, '12-2': 0x232b3a, '13-1': 0x6f8455, '14-0': 0x9c86c4, '23-0': 0xe07a35, '23-2': 0x7e2430, '24-1': 0xb8472f, '34-0': 0xd6a93c, '34-2': 0x8a4f2b };
export const DYE = 150;

// ---- 小屋 ----
export const lease = { trial: 3500, full: 45000, merit: 29000 };
export const priceOf = (c) => (c.lit.length >= 3 || c.side.prosper ? lease.merit : lease.full);
export const dueOf = (c, life) => priceOf(c) - (life.player_house.lease_state === 'trial_3500' ? lease.trial : 0);
export const tracks = ['flute', 'night_viola', 'lake_bell_7s'];
export const streetIds = ['ore', 'sea', 'grove', 'forge', 'earth'];

// ---- 擺拍 ----
// at 在誰旁邊、hour 什麼時段、when 還要什麼。
export const WALL = 6;
export const poses = [
  { id: 'line', at: 'hazel', hour: 0, name: ['誰過線了？', 'Who Crossed the Line?'] },
  { id: 'forge', at: 'alden', hour: 1, name: ['爐火雙煞', 'Two Terrors of the Forge'] },
  { id: 'fee', at: 'wren', hour: null, name: ['肖像權五百柯爾', 'Portrait Rights: 500 Col'] },
  { id: 'shield', at: 'val', hour: 1, name: ['重盾與銀巾', 'Shield and Silver Scarf'] },
  // 四隻都餵過，手上又有蜜餅碎，清晨牠們才會湊在一起。
  { id: 'heroes', at: 'beast', hour: 0, when: (c, l) => Object.values(l.pets.fed).every((n) => n > 0) && holds(l, 'cakebit') > 0, name: ['早市三俠與監工', 'Three Heroes and an Overseer'] },
  { id: 'wipe', at: 'selena', hour: null, when: (c, l) => l.city_minigames.cooked > 0, name: ['擦擦臉吧勇士', 'Wipe Your Face, Hero'] },
  { id: 'friend', at: 'alden', hour: 0, when: (c) => c.kinds > 0, name: ['收劍之友', 'Friends Who Sheathe Their Swords'] },
  { id: 'fall', at: 'gareth', hour: null, when: (c, l) => l.pets.roofs.length > 0, name: ['高空降落被抓包', 'Caught Coming Off the Roof'] },
  { id: 'steel', at: 'rowan', hour: null, when: (c) => c.owned.includes('great') || c.owned.includes('sword'), name: ['疊鋼第一車', 'First Cartload of Steel'] },
  { id: 'five', at: 'corin', hour: 2, when: (c) => c.lit.length === 5, name: ['五聲之夜', 'The Night of Five Notes'] },
];

// ---- 進度 ----
// 存檔裡的名字照 town-and-tower.md 的狀態契約。
export const blankLife = () => ({
  exploration_cycle: { n: 1, seconds: 0, cycle_col_earned_misc: 0, cycle_courier_used: 0, cycle_barter_used: 0, cycle_sniff_used: false, cycle_pet_gift_claimed: false, cycle_watch_used: 0, cycle_wine_used: false, cycle_songs: [], searched: [], traded: 0, gem: false, lamps: false, rubbed: false },
  pets: { fed: { pigeon: 0, squirrel: 0, shiba: 0, cat: 0 }, roofs: [], bag_claimed: false },
  city_minigames: { music_cleared: [], dye_recipes_unlocked: [], watch_repairs_done: 0, rubbings_collected: [], photos_album: [], cooked: 0, book: false },
  player_house: { lease_state: 'none', owned_street: 'none', resident_pet: 'none', nests: [], trophies_placed: [], echo_box_track: 'flute', tea_guests_hosted: [], wall_photos: [] },
  doors_completed: [],
  vignettes_seen: [],
  // 寄售台：手上的單子、做成什麼樣、交過哪些、淨賺多少。
  stall: blankStall(),
  found: [],
  bag: {},
  // 補給箱裡拿的「攻略組配給品」，還有幾個沒用掉。店家收這些只給一成。
  rations: {},
  // 走到過哪些城門和營地，小地圖上標哪些東西。
  travel: { gates: [], camps: [], pins: [] },
  outfit: blankOutfit(),
});
const shapes = {
  music_cleared: ['morning', 'forge', 'finale'],
  dye_recipes_unlocked: Object.keys(dyes),
  rubbings_collected: reliefs.map((o) => o.id),
  photos_album: poses.map((o) => o.id),
  roofs: ['roof-sea', 'roof-grove', 'roof-forge', 'roof-plaza', 'roof-hide'],
  nests: Object.keys(beasts),
  searched: caches.map((o) => o.id),
  doors_completed: doors.map((o) => o.id),
  trophies_placed: ['wood', 'fire', 'earth', 'metal', 'water'],
  wall_photos: poses.map((o) => o.id),
  cycle_songs: ['morning', 'forge', 'finale'],
  gates: stops.slice(1).map((o) => o.id),
  camps: camps.map((o) => o.id),
  pins: Object.keys(pinSets),
  done: orders.map((o) => o.id),
};
const enums = { order: ['', ...orders.map((o) => o.id)], grade: ['', ...Object.keys(practice)], lease_state: ['none', 'trial_3500', 'owned'], owned_street: ['none', ...streetIds], resident_pet: ['none', ...Object.keys(beasts)], echo_box_track: tracks, now: setIds, one: combos, two: combos, three: combos };
// 存檔裡壞掉的欄位換回空白，認得的留下。
export function readLife(world) {
  const tidy = (blank, kept, key) => {
    if (Array.isArray(blank)) return Array.isArray(kept) ? [...new Set(kept.filter((v) => typeof v === 'string' && (!shapes[key] || shapes[key].includes(v))))] : [];
    if (typeof blank === 'number') return Number.isFinite(kept) && kept >= 0 ? kept : blank;
    if (typeof blank === 'boolean') return kept === true;
    if (typeof blank === 'string') return enums[key]?.includes(kept) ? kept : blank;
    if (key === 'bag') return Object.fromEntries(Object.entries(kept && typeof kept === 'object' ? kept : {}).filter(([id, n]) => id in trinkets && Number.isInteger(n) && n > 0));
    if (key === 'rations') return Object.fromEntries(Object.entries(kept && typeof kept === 'object' ? kept : {}).filter(([id, n]) => rationed.has(id) && Number.isInteger(n) && n > 0));
    return Object.fromEntries(Object.entries(blank).map(([k, v]) => [k, tidy(v, kept?.[k], k)]));
  };
  return Object.fromEntries(Object.entries(blankLife()).map(([k, v]) => [k, tidy(v, world?.[k], k)]));
}
// 軟木板最多釘六張。釘上或拿下一張，傳回有沒有變。
export function pin(life, id, up) {
  const wall = life.player_house.wall_photos,
    k = wall.indexOf(id);
  if (!up) return k >= 0 && !!wall.splice(k, 1);
  if (k >= 0 || wall.length >= WALL || !life.city_minigames.photos_album.includes(id)) return false;
  wall.push(id);
  return true;
}
// 換到下一輪。
export function renew(life) {
  const { n, traded } = life.exploration_cycle;
  life.exploration_cycle = { ...blankLife().exploration_cycle, n: n + 1, traded };
}
// 雜項收入每一輪有上限。傳回真的拿得到多少。
export function wage(life, col) {
  const got = max(0, min(floor(col), cycle.cap - life.exploration_cycle.cycle_col_earned_misc));
  life.exploration_cycle.cycle_col_earned_misc += got;
  return got;
}
export const holds = (life, id) => life.bag[id] ?? 0;
export function stow(life, id, n = 1) {
  const left = holds(life, id) + n;
  if (left < 0) return false;
  if (left) life.bag[id] = left;
  else delete life.bag[id];
  return true;
}
// 屋簷暗哨的單筒鏡：從架子上望出去，正對著先遣船下水的濕階。
const glass = routes[0].glass;
export const scope = { eye: { x: glass.x, y: glass.y + 1.3, z: glass.z }, target: { ...along(1, gate + 40, 6), y: 2 }, zoom: 2.4 };
export const nearest = (list, at) => list.reduce((a, b) => (hypot(a.x - at.x, a.z - at.z) < hypot(b.x - at.x, b.z - at.z) ? a : b));
// 補給箱和浮雕石座擋路的部分。
const solid = (x, z, a, hw, hd, top) => ({ x, z, c: cos(a), s: sin(a), hw, hd, top, base: 0, reach: hypot(hw, hd) });
export const lifeSolids = () => [...waySolids(), ...stallSolids(), ...caches.map((o) => solid(o.x, o.z, o.yaw, 0.43, 0.29, 0.6)), ...reliefs.filter((o) => !o.high).map((o) => solid(o.x, o.z, Math.atan2(-o.x, -o.z), 0.3, 0.22, 0.9))];
