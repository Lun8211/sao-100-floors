// 《減壓古窯》的路線和數值：蒸汽峽道、岩掩體、副分流管、總減壓銅閥、凱爾薩斯，以及淺白花海的星盤幼鹿和鹿神。
// 不碰畫面，Node 可以直接測。
import { gate, step } from './layout.js';
import { local, region, worldPoint } from './realm-plan.js';

const { sin, cos, abs, PI } = Math;
const f = (n) => n / 60;
// 火舌和岩塊避開走道和空地。
export const clearway = (x, r, pad = 0) => (r > 1100 && r < 1462 && abs(x - vale(r)) < 11 + pad) || Math.hypot(x - mid.x, r - mid.r) < 30 + pad;
export const homeward = -3 * step;
// 峽道貼著東側的斷崖走，中線微微蜿蜒。r 是離城中心的距離，aside 是偏離中線多少。
export const vale = (r) => 11 + 3.5 * sin((r - 1130) / 46);
export const lane = (r, aside = 0) => worldPoint(3, vale(r) + aside, r);
// 噴氣由窯口往城裡吹，只在這一段。half 是左右各多寬。
export const canyon = { from: 1136, to: 1450, half: 17 };
// 掩體是倒下的耐火磚墩。躲在靠城的那一側，蒸汽就從兩旁過去。
export const covers = [
  { r: 1164, aside: -3.5 },
  { r: 1211, aside: 4 },
  { r: 1258, aside: -4.5 },
  { r: 1302, aside: 3 },
  { r: 1352, aside: -4 },
  { r: 1402, aside: 3.5 },
].map((o, i) => ({ id: 'cover' + (i + 1), half: 2.7, thick: 0.75, tall: 3.1, x: vale(o.r) + o.aside, r: o.r, at: lane(o.r, o.aside) }));
export const LEE = 4.6;
// 副分流管靠著崖腳，砍斷以後噴得比較短、比較弱。
export const pipe = { id: 'pipe', ...lane(1326, 7.2) };
export const rests = [
  { id: 'jar1', r: 1118, ...lane(1118, -5) },
  { id: 'jar2', r: 1444, ...lane(1444, -6) },
];
export const caches = [
  { id: 'kiln1', ...lane(1236, -7.6), gift: { id: 'cons_f043_potion_high', qty: 2 } },
  { id: 'kiln2', ...lane(1419, 7.4), gift: { id: 'cons_f043_heal_crystal', qty: 1 } },
];
// 窯口前的空地。銅閥在窯的正面，朝著城。
const mid = { x: -2, r: 1482 };
export const court = { ...worldPoint(3, mid.x, mid.r), radius: 24 };
export const oven = { x: mid.x, r: 1516, wide: 17, deep: 11, tall: 9.5 };
export const valve = { id: 'valve', ...worldPoint(3, mid.x, oven.r - oven.deep / 2 - 1.5) };
export const relief = { id: 'relief', ...worldPoint(3, mid.x + 16.5, mid.r + 7) };

// ---- 熱浪和噴氣 ----
// 沒有隔熱斗篷，走進斷層每秒少 2.5% 生命。噴氣每輪平息十二秒，之前先揚起白灰。
// wear 是沒穿斗篷時刀刃磨損的倍數。
export const heat = { from: gate + 34, bare: 0.025, cloak: 0.15, wear: 2.5 };
// 貼著熔岩站：再快也只是兩倍的熱浪，斗篷擋掉八成半，和貼身火牆同一個比例。
export const sear = { reach: 0.75, share: 0.05, cloak: 0.15 };
export const vent = { calm: 12, warn: 2.4, blow: 4, eased: 2.6, dmg: 0.12, easedDmg: 0.075, every: 0.5, shove: 2.6 };
// 躲在哪一座掩體後面。越往後遮得越窄。
export function shelter(p) {
  const [x, r] = local(3, p);
  return covers.find((c) => c.r - r > 0 && c.r - r < LEE && abs(x - c.x) < c.half + 0.25 - 0.22 * (c.r - r)) ?? null;
}
export function inCanyon(p, pad = 0) {
  const [x, r] = local(3, p);
  return r > canyon.from - pad && r < canyon.to + pad && abs(x - vale(r)) < canyon.half + pad;
}
// 只算斷層裡面，隔壁的花海不熱。
export function inHeat(p) {
  const [x, r] = local(3, p);
  return r > heat.from && region(3, x, r);
}

// 牆、掩體、窯身和崖腳落石的佔地，步行時繞開。岩堆的位置由 crags 給，畫面用同一份。
const luck = (n) => {
  const v = sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};
// 西側的岩牆一塊接一塊，東側靠著斷崖，只堆些落石。大小、深淺都不一樣，不排成一直線。
export const crags = [];
for (let r = 1122, k = 0; r < 1456; k++) {
  const size = 4.2 + 3.4 * luck(k);
  crags.push({ x: vale(r) - 11.5 - size * 0.55 - 3.5 * luck(k + 40), r, size, tall: size * (1 + 0.7 * luck(k + 90)), turn: 6.28 * luck(k + 7) });
  r += size * 1.28;
}
for (let r = 1128, k = 200; r < 1450; k++) {
  const size = 1.5 + 2.6 * luck(k);
  crags.push({ x: vale(r) + 10.5 + size * 0.7 + 2 * luck(k + 40), r, size, tall: size * (0.8 + 0.5 * luck(k + 90)), turn: 6.28 * luck(k + 7) });
  r += size * 2.1 + 3 + 9 * luck(k + 60);
}
// 主蒸汽管沿著東側崖腳走，每隔一段開一個噴口。
const line = (r) => lane(r, 8.9);
export const mains = Array.from({ length: 41 }, (_, k) => 1138 + 8 * k).map((r) => ({ r, ...line(r) }));
export const nozzles = Array.from({ length: 13 }, (_, k) => ({ r: 1146 + 24 * k, ...lane(1146 + 24 * k, 7.9) }));
export function kilnSolids() {
  const a = 3 * step,
    slab = (p, hw, hd, top) => ({ x: p.x, z: p.z, c: cos(-a), s: sin(-a), hw, hd, top, base: 0, reach: Math.hypot(hw, hd) }),
    disc = (p, r, top) => ({ x: p.x, z: p.z, r, top, base: 0, reach: r });
  return [
    ...crags.map((c) => disc(worldPoint(3, c.x, c.r), c.size * 0.86, c.tall + 3)),
    ...covers.map((c) => slab(c.at, c.half, c.thick, c.tall + 2)),
    slab(worldPoint(3, oven.x, oven.r), oven.wide / 2, oven.deep / 2, oven.tall + 3),
    ...mains.slice(1).map((b, k) => {
      const c = mains[k],
        yaw = Math.atan2(b.x - c.x, b.z - c.z),
        hd = Math.hypot(b.x - c.x, b.z - c.z) / 2;
      return { x: (b.x + c.x) / 2, z: (b.z + c.z) / 2, c: cos(yaw), s: sin(yaw), hw: 0.5, hd, top: 1.7, base: 0, reach: Math.hypot(0.5, hd) };
    }),
    // 火口拱門的兩根柱子和銅閥。有高度，鏡頭才不會穿過去或退到後面。
    ...[-2.25, 2.25].map((x) => slab(worldPoint(3, oven.x + x, oven.r - oven.deep / 2 - 0.2), 0.5, 1, 5)),
    slab(valve, 1.25, 0.55, 2.8),
    ...rests.map((o) => disc(o, 0.62, 0)),
    ...caches.map((o) => disc(o, 0.5, 0)),
  ];
}

// ---- 淺白花海 ----
// 幼鹿散在花叢裡各走各的，鹿神在坡後面。
const white = (x, r) => {
  const a = 2.5 * step;
  return { x: r * sin(a) + x * cos(a), z: x * sin(a) - r * cos(a) };
};
export const WHITE = 'F07';
export const herd = [
  { id: 'fawn1', kind: 'fawn', level: 57, ...white(-9, 1212) },
  { id: 'fawn2', kind: 'fawn', level: 57, ...white(16, 1229) },
  { id: 'fawn3', kind: 'fawn', level: 58, ...white(-25, 1241) },
  { id: 'stag', kind: 'stag', level: 59, ...white(5, 1268) },
].map((q) => ({ ...q, zone: 'white' }));
// 幼鹿帶路找到的箱子，藏在坡後面。
export const stash = { id: 'white1', ...white(-31, 1262), gift: { id: 'mat_f043_gauge_glass', qty: 2 } };

// ---- 怪物和首領 ----
// 招式的時間取自 field-bosses.md 第 4 節，以每秒六十格計。範圍的寫法和 root-plan.js 相同。
const strip = (length, width, more) => ({ length, width, ...more }),
  ring = (radius, ahead = 0) => ({ radius, halfAngle: PI, ahead }),
  fan = (radius, halfAngle) => ({ radius, halfAngle });
// 七連斬：前六刀每十二格一刀，第七刀在一百格前後。
const flurry = Array.from({ length: 7 }, (_, k) => [
  { at: f(12 + 12 * k), do: 'warn', key: 'c' + k, area: fan(4.8, 1.25), time: f(11) },
  { at: f(23 + 12 * k), do: 'blow', key: 'c' + k, dmg: 0.04, blade: true, just: -1, graze: true, tone: k },
]).flat();
// 八條殘焰：離圓心多遠、朝哪個方向。中間和線與線之間都站得住人。
export const chords = [[7.5, 0.35], [-9, 1.42], [13, 2.31], [-6.5, 2.75], [11, 0.92], [-14.5, 0.12], [8.5, 1.9], [-12, 2.55]];
const passes = chords.flatMap(([off, turn], k) => [
  { at: f(49 + 15 * k), do: 'warn', key: 't' + k, area: strip(50, 1.6), chord: { off, turn }, time: f(15), crush: true },
  { at: f(54 + 15 * k), do: 'streak', chord: { off, turn }, over: f(10) },
  { at: f(64 + 15 * k), do: 'blow', key: 't' + k, dmg: 0.07, just: -1, thread: true },
]).sort((a, b) => a.at - b.at);
export const kilns = {
  pipe: { name: ['副分流氣管', 'Side Steam Pipe'], inert: true, steel: true, tall: 2.2, body: 0.75, bars: 1, toughness: 12, exp: 0, col: [0, 0], drops: [], moves: [] },
  relief: { name: ['備用洩壓口', 'Spare Relief Port'], inert: true, steel: true, renew: true, tall: 1.5, body: 0.6, bars: 1, toughness: 1, exp: 0, col: [0, 0], drops: [], moves: [] },
  fawn: {
    // 不拔劍、帶著校準微齒輪走近，就能替牠換上。
    name: ['星盤幼鹿', 'Astrolabe Fawn'],
    model: 'models/monsters/white-astrolabe-fawn.glb',
    rig: 'fawn',
    tall: 1.75,
    body: 0.5,
    bars: 1,
    toughness: 6.2,
    poise: 3,
    pace: 4.6,
    sight: 13,
    near: 2.2,
    exp: 80,
    col: [140, 200],
    drops: [{ id: 'mat_f043_pressure_gear', odds: 1 }, { id: 'mat_f043_gauge_glass', odds: 0.8 }],
    // 發現人以後先站住報信。三秒內沒被打斷，鹿神就會過來。
    call: { time: 2.6, reach: 62, low: 0.3 },
    moves: [
      { id: 'gore', name: ['黑角突刺', 'Obsidian Gore'], clip: 'gore', wind: 0.62, area: strip(3.2, 1.1), hits: [{ at: 0.06, dmg: 0.055 }], dash: 1.8, over: 0.16, rest: 0.8, from: 0, to: 3, odds: 5 },
      { id: 'stomp', name: ['銅蹄重踏', 'Bronze Stomp'], clip: 'stomp', wind: 0.78, area: ring(2.4), hits: [{ at: 0, dmg: 0.05, gives: 'jarred' }], rest: 0.9, from: 0, to: 2.2, odds: 3 },
      // 撞上岩石就卡住齒輪。
      { id: 'rush', name: ['過載衝鋒', 'Overload Rush'], clip: 'rush', wind: 1.05, area: strip(10, 1.9), hits: [{ at: 0.3, dmg: 0.1 }], dash: 9.4, over: 0.62, weave: 0.55, jam: 2.4, rest: 1.1, from: 3.6, to: 9.6, odds: 5, crush: true },
    ],
  },
  stag: {
    name: ['蝕星重甲鹿神', 'Eclipse Armoured Stag'],
    model: 'models/monsters/white-eclipse-stag.glb',
    rig: 'stag',
    tall: 2.45,
    body: 0.7,
    bars: 2,
    named: true,
    scored: true,
    toughness: 76,
    poise: 11,
    pace: 3,
    sight: 12,
    near: 2.7,
    exp: 11,
    col: [900, 1200],
    just: 0.13,
    drops: [{ id: 'mat_f043_pressure_gear', odds: 1, qty: 2 }, { id: 'mat_f043_gauge_glass', odds: 1, qty: 1 }, { id: 'mat_f043_star_axle', odds: 1 }],
    moves: [
      {
        id: 'moon', name: ['弦月橫掃・極星貫刺', 'Crescent Sweep & Polar Thrust'], turn: f(34), total: f(128), open: [f(88), f(126)], from: 0, to: 4, odds: 5,
        lunge: { from: f(66), to: f(74), far: 1.6 },
        beats: [
          { at: 0, do: 'warn', key: 'sweep', area: fan(4.1, 1.5), time: f(46) },
          { at: f(38), do: 'glint' },
          { at: f(46), do: 'blow', key: 'sweep', dmg: 0.09, blade: true, firm: true },
          { at: f(48), do: 'warn', key: 'thrust', area: strip(6, 1.3), time: f(26), crush: true, face: true },
          { at: f(74), do: 'blow', key: 'thrust', dmg: 0.11, blade: true, crush: true },
        ],
      },
      {
        id: 'compass', name: ['羅盤回旋斬', 'Compass Whirl'], turn: f(30), total: f(156), open: [f(112), f(154)], from: 0, to: 4.4, odds: 3,
        beats: [
          { at: 0, do: 'warn', key: 'w0', area: ring(4.4), time: f(44) },
          { at: f(38), do: 'glint' },
          { at: f(44), do: 'blow', key: 'w0', dmg: 0.06, blade: true, firm: true, graze: true },
          { at: f(45), do: 'warn', key: 'w1', area: ring(4.4), time: f(16) },
          { at: f(61), do: 'blow', key: 'w1', dmg: 0.06, blade: true, firm: true, graze: true },
          { at: f(63), do: 'warn', key: 'cleave', area: strip(6.2, 1.8), time: f(29) },
          { at: f(92), do: 'blow', key: 'cleave', dmg: 0.1, blade: true, spikes: true },
          { at: f(93), do: 'blaze', area: strip(6.2, 1.1), look: 'rift', life: 2.2, every: 0.5, dmg: 0.02 },
        ],
      },
      {
        id: 'orbit', name: ['星軌引力場', 'Orbital Well'], turn: f(20), total: f(196), open: [f(158), f(194)], from: 2.6, to: 11, odds: 4,
        beats: [
          { at: f(30), do: 'well', radius: 4.4, time: 2, pull: 1.5, dmg: 0.16 },
        ],
      },
      {
        id: 'starlight', name: ['星芒射線', 'Starlight Ray'], turn: f(50), total: f(128), open: [f(80), f(126)], from: 6.5, to: 26, odds: 9, light: true,
        beats: [
          { at: 0, do: 'warn', key: 'ray', area: strip(28, 1.1), time: f(72) },
          { at: f(60), do: 'glint' },
          { at: f(72), do: 'blow', key: 'ray', dmg: 0.15, just: f(8), ray: true },
        ],
      },
      // 橫戟不動。正面砍上去，牠立刻還一記橫掃。
      { id: 'ratchet', name: ['時序格擋', 'Ratchet Guard'], turn: f(110), total: f(110), from: 0, to: 4.2, odds: 2, riposte: { from: f(14), to: f(104), into: 'moon', skip: f(26) }, beats: [{ at: 0, do: 'brace' }] },
    ],
  },
  kael: {
    name: ['熾骸骨翼・凱爾薩斯', 'Kael’thas, the Cinder Adjudicator'],
    model: 'models/boss/realm-fire-kaelthas.glb',
    rig: 'kael',
    tall: 3.5,
    body: 0.74,
    bars: 4,
    named: true,
    boss: true,
    scored: true,
    once: true,
    arena: court.radius,
    wakes: 'valve',
    entry: 2.6,
    toughness: 440,
    poise: 20,
    pace: 5,
    sight: 0,
    near: 3.7,
    exp: 2.8,
    col: [2900, 3500],
    drops: [{ id: 'mat_f043_kiln_bearing', odds: 1 }, { id: 'mat_f043_condenser_core', odds: 1 }],
    just: f(6),
    moves: [
      // 手冊的十二格前搖太短，人來不及反應，前面另加二十格抖翼的起勢。
      {
        id: 'flash', name: ['瞬燼・赤閃一文字', 'Flash Cinder'], lead: f(20), turn: f(8), total: f(78), open: [f(43), f(78)], from: 3.4, to: 17, odds: 6,
        beats: [
          { at: -f(20), do: 'warn', key: 'edge', area: strip(15, 1.7), time: f(34), crush: true },
          { at: f(4), do: 'glint' },
          { at: f(13), do: 'slip', far: 15, over: f(4) },
          { at: f(14), do: 'blow', key: 'edge', dmg: 0.16, blade: true, crush: true },
          { at: f(17), do: 'warn', key: 'seam', area: strip(15, 1.9), time: f(17), back: true },
          { at: f(34), do: 'blow', key: 'seam', dmg: 0.15, just: -1, flame: true, gives: 'scorched' },
        ],
      },
      {
        id: 'flurry', name: ['骨翼・繚亂劫火連斬', 'Wing-Bone Flurry'], turn: f(20), track: [f(92), 1.7], total: f(168), open: [f(133), f(168)], from: 0, to: 7.5, odds: 5,
        lunge: { from: f(2), to: f(20), far: 6 },
        pull: { from: f(21), to: f(108), speed: 2.3, reach: 8 },
        beats: [
          ...flurry,
          { at: f(97), do: 'warn', key: 'rise', area: strip(8.6, 2.5), time: f(24), crush: true },
          { at: f(111), do: 'flare' },
          { at: f(121), do: 'blow', key: 'rise', dmg: 0.16, blade: true, crush: true, just: f(10), stun: f(90) },
          { at: f(122), do: 'blaze', area: strip(8.4, 1.5), look: 'fissure', life: f(120), every: 0.5, dmg: 0.13, hot: true },
        ],
      },
      {
        id: 'cinder', name: ['灰燼十字・斷罪炎刃', 'Ashen Cross'], turn: f(24), total: f(96), open: [f(61), f(96)], frail: [f(61), f(96)], aloft: [f(8), f(60)], pull: { from: f(4), to: f(24), speed: -2.2, reach: 7 }, from: 4.5, to: 24, odds: 4,
        beats: [
          { at: 0, do: 'warn', key: 'across', area: strip(15, 1.9), hunt: PI / 4, time: f(41) },
          { at: 0, do: 'warn', key: 'down', area: strip(15, 1.9), hunt: -PI / 4, time: f(41) },
          { at: f(25), do: 'fling', key: 'across' },
          { at: f(31), do: 'fling', key: 'down' },
          { at: f(41), do: 'blow', key: 'across', dmg: 0.15, just: -1, flame: true, keep: true },
          { at: f(41), do: 'blow', key: 'down', dmg: 0.15, just: -1, flame: true, keep: true },
          { at: f(61), do: 'blaze', of: 'across', width: 1.5, look: 'wall', life: 3, every: 0.5, dmg: 0.13, hot: true },
          { at: f(61), do: 'blaze', of: 'down', width: 1.5, look: 'wall', life: 3, every: 0.5, dmg: 0.13, hot: true },
        ],
      },
      {
        id: 'zenith', name: ['終焉・白骨焚天絕劍', 'Zenith of White Bone'], turn: f(30), total: f(300), open: [f(223), f(300)], from: 0, to: 60, odds: 0, crush: true, immune: f(201), gone: [f(36), f(193)], every: 27, last: true, weary: 1.2,
        beats: [
          { at: 0, do: 'cry' },
          { at: f(36), do: 'vanish' },
          ...passes,
          { at: f(169), do: 'warn', key: 'core', area: ring(4), home: true, time: f(31), crush: true },
          { at: f(193), do: 'plunge' },
          { at: f(200), do: 'blow', key: 'core', dmg: 0.26, crush: true, just: -1, final: true, big: true },
          { at: f(206), do: 'threads', dmg: 0.17, half: 0.8 },
        ],
      },
    ],
  },
};
export const furnace = [
  { id: 'pipe', kind: 'pipe', level: 57, ...pipe },
  { id: 'relief', kind: 'relief', level: 57, ...relief },
  { id: 'kael', kind: 'kael', level: 61, look: homeward, x: court.x, z: court.z },
].map((q) => ({ ...q, zone: 'kiln' }));
