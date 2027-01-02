// 第 16 層的版面、文字與數值。ai_assisted: true，human_reviewed: false。
// 層主構想（Issue #112，@isc777）：九成濕地雨林、六到七成水面高過人頂、倒木、隨處鱷魚、鱷魚王琦利克、時晴時陰、越危險越安靜。
// 沿用 @roblox01011 初稿的汲脈鎮、四位 NPC、鹽脈與 flag_f016_*。
import { maze, CAMP } from './mazeplan.js';

export const LANG = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'zh';
export const tr = v => (v && typeof v === 'object' && !Array.isArray(v) ? v[LANG] ?? v.zh : v);

export const WORLD_R = 250;
export const TOWN = { x: 0, z: 95, r: 31, deck: 1.1 };
export const ARENA = { x: 0, z: -198, r: 34 };
export const SPAWN = { x: 0, z: 108 };
export const WATCH = { x: 62, z: 14 };
export const SALT = { x: -138, z: 74, r: 40 };

/** 競舟路線：東碼頭出發，穿過四座樹根橋，終點在西棧橋。種樹時會讓出這條水道 */
export const REGATTA = [[46.8, 81.8], [56.6, 69.9], [65.1, 60], [71.6, 48], [77.4, 36], [85.9, 24], [89.8, 10], [90, -4], [89, -18], [83, -29.4], [72, -36.6], [58, -40.7], [46, -46], [32, -47], [18, -41.6], [4, -38.1], [-10, -35.5], [-22, -30.1], [-36, -24.7], [-49.8, -20.8], [-60.5, -13], [-63.8, 0], [-64, 14], [-64, 28], [-64, 42], [-63.9, 56], [-61.9, 70], [-55.6, 82]];

// 安全區：環形主城、往南的共灶長屋與坡道、東碼頭與西棧橋
export const inTown = (x, z) => Math.hypot(x - TOWN.x, z - TOWN.z) < TOWN.r + 1 || (Math.abs(x) < 7.5 && z > 55 && z < 80) || (x > -47.5 && x < 45.5 && Math.abs(z - 97) < 5.6);
export const inWatch = (x, z) => Math.hypot(x - WATCH.x, z - WATCH.z) < 9;
/** 迷根林：在同一套座標的遠處，由鐵閘轉場進出；入口的拱根營地是安全區 */
export const inMaze = (x, z) => z < -700, inCamp = (x, z) => Math.hypot(x - CAMP.x, z - CAMP.z) < 9.6 && maze.dist(x, z) < 1;
export const isSafe = (x, z) => inTown(x, z) || inWatch(x, z) || inCamp(x, z);

export const ZONES = [
  { id: 'camp', name: { zh: '拱根營地', en: 'Arch-root Camp' }, sub: { zh: '安全區・迷根林入口', en: 'Safe zone' }, test: inCamp },
  { id: 'maze', name: { zh: '迷根林', en: 'The Rootmaze' }, sub: { zh: '迷宮・琦利克的巡邏地', en: 'Labyrinth' }, test: inMaze },
  { id: 'town', name: { zh: '汲脈鎮', en: 'Veinwell Town' }, sub: { zh: '安全區・水上主城', en: 'Safe zone' }, test: inTown },
  { id: 'watch', name: { zh: '濕木哨站', en: 'Wetwood Watch' }, sub: { zh: '安全區', en: 'Safe zone' }, test: inWatch },
  { id: 'arena', name: { zh: '沉木王沼', en: 'The Drowned Throne' }, sub: { zh: '守層 Boss', en: 'Floor boss' }, test: (x, z) => Math.hypot(x - ARENA.x, z - ARENA.z) < ARENA.r + 3 },
  { id: 'salt', name: { zh: '鹽脈露頭', en: 'Salt Vein Outcrop' }, sub: { zh: '圈外', en: 'Field' }, test: (x, z) => Math.hypot(x - SALT.x, z - SALT.z) < SALT.r },
  { id: 'deep', name: { zh: '寂靜深沼', en: 'The Silent Deep' }, sub: { zh: '圈外・鱷群巢區', en: 'Crocodile nests' }, test: (x, z) => z < -48 },
  { id: 'marsh', name: { zh: '維納薩爾圖斯濕木林', en: 'Venasaltus Wetwood' }, sub: { zh: '圈外', en: 'Field' }, test: () => true },
];

// 可步行的泥島；LINKS 之間由倒木連接
export const ISLES = [
  [0, 52, 9], [-14, 26, 10], [18, 20, 9], [62, 14, 12], [-46, 0, 11], [-74, -36, 13], [4, -10, 12], [38, -30, 10], [66, -62, 13],
  [-30, -56, 11], [8, -66, 10], [-22, -106, 13], [30, -104, 10], [2, -140, 13],
];
export const LINKS = [[0, 1], [0, 2], [2, 3], [1, 4], [4, 5], [1, 6], [2, 6], [6, 7], [3, 7], [7, 8], [5, 9], [6, 9], [6, 10], [9, 10], [10, 12], [8, 12], [10, 11], [9, 11], [11, 13], [12, 13]];

export const GATES = [
  { id: 'gate-1', x: -76, z: -38, name: { zh: '西側水閘', en: 'west sluice' } },
  { id: 'gate-2', x: 68, z: -64, name: { zh: '東側水閘', en: 'east sluice' } },
  { id: 'gate-3', x: -24, z: -108, name: { zh: '北側水閘', en: 'north sluice' } },
];

export const NPCS = [
  { id: 'talia', x: 5, z: 88, face: 0, name: { zh: '塔莉亞・汲水', en: 'Talia Veinwell' }, role: { zh: '水務官', en: 'Water officer' } },
  { id: 'baru', x: 19.8, z: 104.4, face: -1.94, short: true, name: { zh: '巴魯・蒸餾師', en: 'Baru Stillmaker' }, role: { zh: '蒸餾匠人', en: 'Distiller' } },
  { id: 'oren', x: -10.75, z: 102.2, face: 2.02, name: { zh: '奧倫・鹽秤', en: 'Oren Saltscale' }, role: { zh: '鹽商', en: 'Salt merchant' } },
  { id: 'sia', x: 60, z: 11, face: -.6, name: { zh: '希婭・根讀者', en: 'Sia Rootreader' }, role: { zh: '濕木林嚮導', en: 'Wetwood guide' } },
];

export const LINES = {
  talia: [
    { zh: '你聽，北邊沒有鳥叫了。汲水口被鱷群堵住，清水只剩一桶。先替我清出一條路：沼澤鱷三隻，濕地蛙兵兩隻。', en: 'Listen. No birds to the north. Crocodiles have blocked our intake and we are down to one barrel. Clear the way: three marsh crocs, two frog soldiers.' },
    { zh: '還沒清完。水面上有兩個凸點又不動的，就是鱷魚的眼睛。掉進深水別戀戰，先爬上倒木。', en: 'Not yet. Two bumps on the water that never move are eyes. If you fall in deep water, climb a log first.' },
    { zh: '取水船能出去了。到東北邊的濕木哨站找希婭，她知道那群東西聽誰的。', en: 'The water boats can leave again. Find Sia at Wetwood Watch, northeast. She knows who leads them.' },
    { zh: '三座水閘都轉開，王沼的門才會升起來。小心侍衛，牠們不是普通鱷魚。', en: 'Open all three sluices and the gate to the drowned throne will rise. Watch for the guards.' },
    { zh: '門開了，可是後面不是王沼，是迷根林。琦利克躲在哪一潭，只有牠的巡邏隊長知道。真碰上牠，牠甩尾的時候，跳起來。', en: 'The gate is up, but the Rootmaze lies behind it, not the throne. Only his patrol captains know which pool hides Qilike. When you do find him and the tail swings, jump.' },
    { zh: '鳥又叫了，你聽見了嗎？水位帳本我會交給往上走的測繪隊。最後一桶，請你喝。', en: 'The birds are back. Do you hear them? The surveyors will take our water ledger up. This last barrel is yours.' },
  ],
  sia: [
    { zh: '輕一點走。根在水底下都連著，踩重了，整片沼澤都知道你來了。', en: 'Walk softly. The roots are joined under the water. A heavy step tells the whole marsh.' },
    { zh: '牠們聽琦利克的，鱷魚王。舊水閘關著，水出不去，牠的地盤才會越來越大。把西、東、北三座閘都轉開。這些止血膏帶著，被咬到會一直流血。', en: 'They answer to Qilike, the Crocodile King. With the old sluices shut, his water only grows. Open the west, east and north ones. Take this salve: his bite keeps bleeding.' },
    { zh: '止血膏又用完了？拿去。樹葉還夠，人不夠。', en: 'Out of salve again? Here. We have plenty of leaves, and too few people.' },
    { zh: '鐵閘後面我只走到拱根營地就折回來了。王睡的那一潭有樣子可認：有沒有花、有沒有鐵、有沒有光。隊長身上的符都寫著。止血膏拿去。', en: 'I turned back at the Arch-root Camp. You can tell his pool by its looks: flowers or none, iron or none, glow or none. The captains carry it written on their tokens. Take some salve.' },
    { zh: '根底下安靜了，不再傳同一個名字。止血膏拿去，路上還有鱷魚。', en: 'It is quiet down there. The roots no longer pass one name along. Take some salve. There are still crocodiles.' },
  ],
  baru: [{ zh: '清水是算出來的。這裡到處是水，能喝的一滴都沒有，全摻了地底的鹽。所以蒸餾棚一刻不能停。', en: 'Clean water is arithmetic. It is everywhere here and none of it is fit to drink, so the stills never stop.' }],
  oren: [{ zh: '鹽從西邊的露頭挖的，那裡還住著一隻換殼隱者，誰有空殼牠就搶誰的。水和鹽我都賣，只有路線要另外算錢。', en: 'The salt comes from the western outcrop, where the Strike Hermit still trades shells. I sell water and salt. Routes cost extra.' }],
};

export const QUEST = [
  { zh: '到配水廣場找塔莉亞・汲水', en: 'Find Talia Veinwell in the plaza' },
  { zh: '清理汲水口', en: 'Clear the water intake' },
  { zh: '到濕木哨站找希婭・根讀者', en: 'Find Sia at Wetwood Watch' },
  { zh: '轉開三座舊水閘', en: 'Open the three old sluices' },
  { zh: '穿過迷根林，找到鱷魚王琦利克', en: 'Cross the Rootmaze and find Qilike' },
  { zh: '回汲脈鎮向塔莉亞回報', en: 'Report back to Talia' },
  { zh: '第 16 層已攻略', en: 'Floor 16 cleared' },
];
export const NEED = { croc: 3, frog: 2 };

export const MOBS = [
  { kind: 'croc', x: -30, z: 40 }, { kind: 'croc', x: 12, z: 34 }, { kind: 'croc', x: -30, z: 12 }, { kind: 'croc', x: 40, z: 2 }, { kind: 'croc', x: -58, z: -18 }, { kind: 'croc', x: 18, z: -36 }, { kind: 'croc', x: 52, z: -46 },
  { kind: 'croc', x: -10, z: -84 }, { kind: 'croc', x: 18, z: -88 }, { kind: 'croc', x: -10, z: -124 }, { kind: 'croc', x: 18, z: -122 },
  { kind: 'frog', x: 6, z: -8 }, { kind: 'frog', x: -45, z: 2 }, { kind: 'frog', x: 39, z: -29 }, { kind: 'frog', x: -31, z: -57 }, { kind: 'frog', x: 29, z: -104 },
  { kind: 'guard', x: -70, z: -32 }, { kind: 'guard', x: 62, z: -58 }, { kind: 'guard', x: -18, z: -102 }, { kind: 'guard', x: 4, z: -138 },
];
export const MOB_DEF = {
  croc: { name: { zh: '沼澤鱷', en: 'Marsh Crocodile' }, lv: 30, hp: 1050, speed: 3.3, swim: 6.2, r: 1.1, near: 3.6, moves: ['bite', 'tail', 'lunge'] },
  frog: { name: { zh: '濕地蛙兵', en: 'Frog Soldier' }, lv: 31, hp: 900, speed: 4.6, swim: 5, r: .7, near: 4.6, moves: ['thrust', 'slam', 'lash'], captain: { hp: 2800, size: 1.2 } },
  guard: { name: { zh: '鱷魚侍衛', en: 'Crocodile Guard' }, lv: 32, hp: 1700, speed: 3.8, swim: 4.4, r: .9, near: 3.4, moves: ['chop', 'sweep', 'bash'], captain: { hp: 3600, size: 1.12 } },
};
/** 小怪招式。預警一律 0.8 秒以上；r／arc／back 是地面標示的形狀，也就是實際判定範圍。at＝出手後多久判定，leap＝騰空高度 */
export const MOVES = {
  bite: { dmg: 560, tell: .85, min: 0, max: 4.6, r: 4.3, arc: 1.5, at: .12, dur: .42, dash: 5, bleed: 5, next: 'roll' },
  tail: { dmg: 430, tell: .9, min: 0, max: 4.4, r: 4.4, arc: 4.2, back: true, at: .16, dur: .5, parry: false, jump: true, side: true },
  lunge: { dmg: 600, tell: 1, min: 4.4, max: 9.5, r: 2.5, at: .5, dur: .62, leap: 1.5, bleed: 5 },
  roll: { dmg: 380, tell: .8, min: 9, max: 0, r: 3.1, arc: 6.3, at: .3, dur: .85, parry: false },
  thrust: { dmg: 480, tell: .8, min: 0, max: 5.6, r: 5.6, arc: .62, at: .14, dur: .42, dash: 10 },
  slam: { dmg: 560, tell: .95, min: 3.6, max: 10, r: 2.6, at: .55, dur: .7, leap: 3.2, parry: false },
  lash: { dmg: 260, tell: .8, min: 3, max: 7, r: 6.8, arc: .34, at: .16, dur: .42, pull: 3.2 },
  chop: { dmg: 720, tell: 1, min: 0, max: 4, r: 4.4, arc: .95, at: .14, dur: .5, dash: 3 },
  sweep: { dmg: 600, tell: 1, min: 0, max: 3.8, r: 4.2, arc: 3.6, at: .16, dur: .55, dash: 1.5 },
  bash: { dmg: 340, tell: .8, min: 0, max: 3.4, r: 3.4, arc: 1.5, at: .12, dur: .42, dash: 9, daze: .75 },
};
export const BOSS = {
  name: { zh: '鱷魚王・琦利克', en: 'Qilike the Crocodile King' }, bars: 5, hp: 36000,
  la: { id: 'item-f016-qilike-fang', zh: '琦利克王牙', en: 'Fang of Qilike' },
};
