// 塔頂圓廳的守層戰：三個形態、兩次蛋殼、五條嵌銅線和攻略組。時間照 boss.md 的逐幀表。
// 不碰畫面，Node 可以直接測。
import { step } from './layout.js';
import { heightAt } from './crater-plan.js';
import { HALL, TOP, spireAt } from './spire-plan.js';

const { sin, cos, PI } = Math;
const f = (n) => n / 60,
  strip = (length, width, more) => ({ length, width, ...more }),
  round = (radius, ahead = 0) => ({ radius, halfAngle: PI, ahead }),
  fan = (radius, halfAngle) => ({ radius, halfAngle });

// ---- 圓廳 ----
// 五條嵌銅線由廳心往外，次序和五座城門相同：金、水、木、火、土。畫面上是 (sin a, −cos a)。
export const order = ['metal', 'water', 'wood', 'fire', 'earth'];
export const names = { metal: ['金線', 'Metal line'], water: ['水線', 'Water line'], wood: ['木線', 'Wood line'], fire: ['火線', 'Fire line'], earth: ['土線', 'Earth line'] };
const rest = (u, v) => spireAt(u, v, TOP + heightAt(u, v));
export const lineAt = (i, r) => rest(sin(i * step) * r, -cos(i * step) * r);
export const slots = order.map((id, i) => ({ id, i, ...lineAt(i, 14) }));
export const heart = rest(0, 0);
// 插白瓷翼片的三道地裂，和碎渣堆。
export const mounts = [0.5, 1.9, 3.5].map((k, i) => ({ id: 'mount' + (i + 1), ...lineAt(k, 9.6) }));
export const heaps = [2.5, 4.4, 0.9].map((k, i) => ({ id: 'heap' + (i + 1), ...lineAt(k, 10.6) }));
// 蛋殼期間各要花多久。slag 是冷卻的黑鐵碎渣，scour 是清掉銅槽裡的熔渣，shard 是插翼片，preset 是先敲進半截楔子。
export const chores = { slag: 1.5, scour: 2.5, shard: 2.5, preset: 2 };
export const eggs = { gorgon: 10, seraphina: 15 };
// 蛋殼佔的地方。碎甲往中間收的那一下，站在裡面的人會被推出去。
export const shell = { radius: 3.1, close: 0.45 };
// 清渣最多兩條，半楔只留一條。
export const limit = { scour: 2, preset: 1, wedged: 2 };
// 導流：每二十五秒一輪，開八秒。護目鏡早一秒看到。釘進去撐四十五秒。
export const heat = { every: 25, open: 8, early: 1, hold: 45, reach: 2.5 };
export const drive = { clean: 0.8, caked: 3.2, half: 0.4, ally: 3.5 };
// 五行裂空劍氣的蓄力有三成減傷，兩條線一起斷就沒了。
export const surge = { ease: 0.7 };
// 五聲校音叉：離廳心多近，四聲之後那一拍留多久，敲準了停多久。
export const fork = { reach: 8, gap: 0.35, slack: 0.28, lucid: 4, soft: 1.15, item: 'key_f043_fifth_note_fork' };
// 五行逆亂的四聲鐘，從這一招開始算起的秒數。
export const reversal = { at: 0.55, notes: [[0.1, 293.66], [0.42, 329.63], [0.74, 440], [1.06, 369.99]], end: f(150), ease: 0.2 };
export const D5 = 587.33;
// 尾刀留給玩家：最後這一截血，隊友只牽制，不再動手。
export const mercy = 0.015;
// 打完以後：尺八三聲、七秒的安靜，然後鏡湖那一頭傳來一聲 D5。
export const after = { flute: [0.9, 1.9, 3.1], hush: 7, door: 2.4 };

// ---- 攻略組 ----
// 玩家以外的三個人是實體，其餘三十二人守在外圈。血量是比例，挨打只算自己的帳。
export const party = [
  { id: 'corin', role: 'duelist', name: ['柯林', 'Corin'], post: [4.6, 27.4], reach: 2.4, pace: 5.2, every: 2.1, power: 0.85, tough: 1.1 },
  { id: 'barton', role: 'tank', name: ['巴頓', 'Barton'], post: [-3.4, 26.2], reach: 2.2, pace: 4.2, every: 2.8, power: 0.6, tough: 2 },
  { id: 'wren', role: 'archer', name: ['灰雀', 'Wren'], post: [1, 30.6], reach: 13, pace: 4.8, every: 2.6, power: 0.6, tough: 0.8 },
].map((o) => ({ ...o, home: rest(...o.post) }));
// 外圈的站位，貼著坑沿。讓開南面的大門、東南的金脈和北面的冰崖。
export const cordon = Array.from({ length: 32 }, (_, k) => {
  const a = k < 13 ? 1.34 + (k * 0.92) / 12 : -(0.26 + ((k - 13) * 2) / 18),
    r = 44.2 + 0.5 * (k % 2);
  return { ...rest(sin(a) * r, cos(a) * r), turn: a + PI, rank: k };
});
export const orders = {
  // 主坦頂住正面幾秒，換過以後要歇一下。
  switch: { hold: 5, every: 14 },
  // 副手代釘。
  wedge: { every: 6 },
  // 全員總攻：倒地時多四分之一。
  rush: { hold: 5, gain: 1.25, every: 10 },
  retreat: 0.25,
  heal: 9,
};

// ---- 三個形態 ----
// 血條一共六條，each 各佔幾條，under 是底下還壓著幾條。
const crown = { boss: true, scored: true, named: true, once: true, arena: HALL.radius, crowned: true, sight: 0 };
export const crowns = {
  gorgon: {
    ...crown,
    name: ['重枷惡魔・戈爾貢', 'Gorgon, the Chained Juggernaut'],
    title: ['五行墮神・第一形態', 'The First Form'],
    model: 'models/boss/tower-phase1-gorgon.glb',
    rig: 'gorgon',
    tall: 5.8,
    body: 1.55,
    bars: 2,
    under: 4,
    entry: 4.4,
    toughness: 230,
    poise: 30,
    // 常駐霸體，普通攻擊和劍技都打不斷。只有黑冰和彈反辦得到。
    iron: true,
    pace: 1.7,
    swing: 2,
    near: 4.2,
    exp: 6,
    col: [0, 0],
    drops: [],
    just: f(7),
    pause: 0.3,
    moves: [
      {
        id: 'guillotine', name: ['斷頭台裂地斬', 'Guillotine Cleave'], turn: f(100), total: f(204), open: [f(116), f(192)], solid: [0, f(204)], from: 0, to: 10, odds: 6,
        lunge: { from: f(85), to: f(108), far: 1.7 },
        beats: [
          { at: 0, do: 'warn', key: 'blade', area: strip(6.7, 2.8), time: f(109), crush: true },
          { at: f(6), do: 'strain', time: f(84) },
          { at: f(96), do: 'tremble' },
          { at: f(100), do: 'glint' },
          { at: f(109), do: 'blow', key: 'blade', dmg: 0.3, crush: true, big: true, fling: true, just: f(7), stamp: true, keep: true, slag: true },
          { at: f(110), do: 'warn', key: 'crack', area: strip(12, 2.8), time: f(34), crush: true },
          { at: f(144), do: 'blow', key: 'crack', dmg: 0.17, crush: true, just: -1, fling: true, flame: true, gives: 'scorched', pyre: true },
        ],
      },
      {
        // 拖著劍轉完一整圈。刮過的地方燒四秒，穿斗篷只剩兩成。
        id: 'fetter', name: ['枷鎖拖劍回旋', 'Fettered Drag-Sweep'], turn: f(60), total: f(192), open: [f(122), f(190)], solid: [0, f(192)], from: 0, to: 7, odds: 5, behind: 3,
        beats: [
          { at: 0, do: 'warn', key: 'sweep', area: round(6.6), time: f(80), crush: true },
          { at: f(2), do: 'scrape', time: f(78) },
          { at: f(66), do: 'glint' },
          { at: f(80), do: 'blow', key: 'sweep', dmg: 0.21, crush: true, big: true, fling: true, just: f(7), slag: true },
          { at: f(82), do: 'scorch', ring: [4.2, 6.6], life: 4, every: 0.5, dmg: 0.013 },
        ],
      },
      {
        id: 'plunge', name: ['煉獄墜劍轟擊', 'Infernal Plunge'], turn: f(78), total: f(258), open: [f(140), f(256)], solid: [0, f(258)], aloft: [f(40), f(119)], from: 6, to: 60, odds: 7, crush: true,
        beats: [
          { at: 0, do: 'charge' },
          { at: f(36), do: 'soar' },
          { at: f(40), do: 'warn', key: 'pit', prey: true, area: round(4.2), time: f(81), crush: true },
          { at: f(78), do: 'hush' },
          { at: f(106), do: 'glint' },
          { at: f(112), do: 'dive', key: 'pit', over: f(9) },
          { at: f(121), do: 'blow', key: 'pit', dmg: 0.42, crush: true, just: -1, final: true, big: true, fling: true, stamp: true, slag: true },
          { at: f(125), do: 'wave', from: 4.2, to: 20, time: f(26), dmg: 0.08, own: true, look: 'ember', quake: 1.5 },
          { at: f(142), do: 'steam', time: 1.6 },
        ],
      },
      {
        // 半血以後才用。三道劍氣推得很慢，擋在前面的翼片也會碎。
        id: 'unchain', name: ['破枷深淵處決', 'Unchained Abyssal Execution'], turn: f(140), total: f(318), open: [f(170), f(312)], solid: [0, f(318)], from: 0, to: 60, odds: 0, crush: true, last: true, every: 30, weary: 1.3,
        beats: [
          { at: 0, do: 'cry' },
          { at: f(4), do: 'strain', time: f(130) },
          { at: f(31), do: 'warn', key: 'rise', area: fan(6, 0.8), time: f(120), crush: true },
          { at: f(120), do: 'hush' },
          { at: f(140), do: 'glint' },
          { at: f(151), do: 'blow', key: 'rise', dmg: 0.34, crush: true, just: -1, final: true, big: true, fling: true },
          { at: f(158), do: 'crest', turns: [-0.42, 0, 0.42], over: 2.6, near: 2, far: 32, wide: 1.5, dmg: 0.17, tone: 1, tall: true, look: 'abyss' },
          { at: f(170), do: 'steam', time: 2 },
        ],
      },
    ],
  },
  seraphina: {
    ...crown,
    name: ['折光雙刃・瑟拉菲娜', 'Seraphina, the Refracted Twin-Blades'],
    title: ['五行墮神・第二形態', 'The Second Form'],
    model: 'models/boss/tower-phase2-seraphina.glb',
    rig: 'seraphina',
    tall: 3.3,
    body: 0.7,
    bars: 1,
    under: 3,
    entry: 2.6,
    toughness: 115,
    poise: 16,
    soft: 1.6,
    pace: 5.4,
    swing: 9,
    near: 3.7,
    exp: 6,
    col: [0, 0],
    drops: [],
    just: f(9),
    pause: 0.1,
    moves: [
      {
        // 十格就到面前。六劍刺完往後跳，跳起來那幾格碰不到。
        id: 'stigmata', name: ['聖痕疾影刺', 'Stigmata Flash-Thrust'], turn: f(5), total: f(58), solid: [0, f(37)], gone: [f(38), f(43)], from: 2.4, to: 11, odds: 6, cool: 4, light: true,
        lunge: { from: f(5), to: f(10), far: 9 },
        beats: [
          { at: 0, do: 'glint' },
          { at: 0, do: 'warn', key: 'lane', area: strip(3.7, 1.4), time: f(11) },
          ...[11, 16, 21, 26, 31, 36].map((n, k) => ({ at: f(n), do: 'blow', key: 'lane', dmg: 0.034, blade: true, big: false, graze: k < 5, keep: k < 5, firm: true, tone: k, quick: true })),
          { at: f(38), do: 'leap', far: 5.4, over: f(11) },
        ],
      },
      {
        // 三折。碾過碎渣的那一輪，兩次折返各多停十二格。
        id: 'pirouette', name: ['銀翼回旋斬', 'Silver-Wing Pirouette'], turn: f(16), total: f(116), open: [f(93), f(116)], solid: [0, f(92)], from: 0, to: 14, odds: 5, cool: 5,
        beats: [
          { at: 0, do: 'charge' },
          { at: 0, do: 'warn', key: 'leg0', area: strip(9, 3), time: f(17) },
          { at: f(17), do: 'glide', key: 'leg0', far: 8, over: f(21) },
          ...[18, 22, 26, 30, 34].map((n, k) => ({ at: f(n), do: 'cut', area: round(1.95), dmg: 0.021, tone: k })),
          { at: f(39), do: 'pivot', next: 'leg1', side: 1, time: f(5), grit: true },
          { at: f(44), do: 'glide', key: 'leg1', far: 8, over: f(21) },
          ...[45, 49, 53, 57, 61].map((n, k) => ({ at: f(n), do: 'cut', area: round(1.95), dmg: 0.021, tone: k })),
          { at: f(66), do: 'pivot', next: 'leg2', side: -1, time: f(5), grit: true },
          { at: f(71), do: 'glide', key: 'leg2', far: 8, over: f(21) },
          ...[72, 76, 80, 84, 88].map((n, k) => ({ at: f(n), do: 'cut', area: round(1.95), dmg: 0.021, tone: k })),
        ],
      },
      {
        // 東、西、南、北，拍子固定。四下全彈開，牠就跪下。
        id: 'cage', name: ['盲目審判・十字劍牢', 'Blind Judgment: Crossed-Blade Cage'], turn: f(18), total: f(104), open: [f(73), f(104)], solid: [0, f(72)], aloft: [f(5), f(20)], from: 0, to: 9, odds: 5, cool: 7,
        beats: [
          { at: 0, do: 'soar' },
          { at: 0, do: 'warn', key: 'cross', prey: true, area: round(2.4), time: f(21) },
          { at: f(14), do: 'dive', key: 'cross', over: f(7) },
          { at: f(21), do: 'blow', key: 'cross', dmg: 0.065, blade: true, firm: true },
          { at: f(25), do: 'wave', from: 1.4, to: 5.5, time: f(8), dmg: 0.04, own: true, look: 'silver' },
          { at: f(33), do: 'shades', time: f(12) },
          ...[45, 52, 59, 66].map((n, k) => ({ at: f(n), do: 'cut', prey: true, area: round(1.2), leash: 7, dmg: 0.05, blade: true, firm: true, just: f(8), tally: k + 1, side: k })),
        ],
      },
      {
        // 二十二劍圍著人轉，往中間吸。最後從正上方貫下來。
        id: 'chorale', name: ['終焉聖詠・千羽亂舞', 'Final Chorale: Thousand-Feather Flurry'], turn: f(30), total: f(300), open: [f(247), f(300)], solid: [0, f(246)], gone: [f(36), f(234)], from: 0, to: 60, odds: 0, last: true, every: 24, weary: 1.3,
        pull: { from: f(37), to: f(216), reach: 7, speed: 1.9, sand: true, still: true },
        beats: [
          { at: 0, do: 'cry' },
          { at: 0, do: 'warn', key: 'cage', prey: true, area: round(5), time: f(36) },
          { at: f(36), do: 'veil', key: 'cage' },
          ...Array.from({ length: 22 }, (_, k) => ({ at: f(37 + 8 * k), do: 'cut', of: 'cage', dmg: 0.017, tone: k, flurry: true })),
          { at: f(212), do: 'warn', key: 'spear', prey: true, hold: f(228), area: round(2.6), time: f(23), crush: true },
          { at: f(217), do: 'hush' },
          { at: f(228), do: 'dive', key: 'spear', over: f(7) },
          { at: f(235), do: 'blow', key: 'spear', dmg: 0.24, crush: true, final: true, just: f(6), big: true, stamp: true, firm: false },
          { at: f(241), do: 'crest', turns: [0, PI / 2, PI, -PI / 2], over: 0.35, near: 1.4, far: 13, wide: 0.9, dmg: 0.09, tone: 2, look: 'silver' },
          { at: f(247), do: 'steam', time: 0.9 },
        ],
      },
    ],
  },
  azrael: {
    ...crown,
    name: ['五行墮神・阿茲拉爾', 'Azrael, Sovereign of the Fivefold Abyss'],
    title: ['五行墮神・最終形態', 'The Final Form'],
    model: 'models/boss/tower-phase3-azrael.glb',
    rig: 'azrael',
    tall: 4.8,
    body: 1.2,
    bars: 3,
    under: 0,
    entry: 4.6,
    toughness: 345,
    poise: 26,
    soft: 1.6,
    pace: 3.6,
    swing: 4.4,
    near: 3.7,
    exp: 1.6,
    col: [10000, 10000],
    drops: [{ id: 'mat_f043_damascus_ingot', odds: 1, qty: 3 }, { id: 'mat_f043_crystal_core', odds: 1, qty: 2 }],
    just: f(7),
    pause: 0.05,
    mind: true,
    moves: [
      {
        // 四劍快，第五劍故意拖十八格。擋不住，只能閃或在最後七格彈開。
        id: 'duplex', name: ['瞬影・雙極十字斬', 'Flash Step: Twin-Pole Cross'], turn: f(9), track: [f(52), 7], total: f(118), open: [f(64), f(118)], solid: [0, f(63)], from: 0, to: 12, odds: 0, cool: 3, late: f(8),
        lunge: { from: f(8), to: f(12), far: 11 },
        beats: [
          { at: 0, do: 'glint' },
          { at: 0, do: 'warn', key: 'four', area: fan(4.9, 1), time: f(13) },
          ...[13, 21, 29, 37].map((n, k) => ({ at: f(n), do: 'blow', key: 'four', dmg: 0.045, blade: true, big: false, keep: k < 3, firm: true, tone: k, quick: true, just: f(6) })),
          { at: f(40), do: 'hush' },
          { at: f(41), do: 'warn', key: 'cross', area: fan(5.5, 0.95), time: f(17), crush: true },
          { at: f(52), do: 'glint' },
          { at: f(58), do: 'blow', key: 'cross', dmg: 0.23, crush: true, big: true, fling: true, just: f(7), stamp: true },
        ],
      },
      {
        // 五道劍氣。金穿格擋，木吸血，水拖慢，火慢一拍炸開，土兩倍寬。釘住哪一條線，哪一道就只剩刀鋒。
        id: 'fivefold', name: ['輪轉・五行裂空劍氣', 'Turning Wheel: Fivefold Rending Waves'], turn: f(56), track: [f(120), 5], total: f(160), open: [f(126), f(160)], solid: [0, f(125)], shroud: { from: 0, to: f(60), share: 0.7, line: true }, from: 0, to: 60, odds: 0, cool: 7, late: f(8),
        beats: [
          ...order.map((id, i) => ({ at: f(1 + 10 * i), do: 'hue', line: ['metal', 'wood', 'water', 'fire', 'earth'][i], n: i })),
          { at: f(48), do: 'warn', key: 'lane', area: strip(22, 2.4), time: f(14), crush: true },
          { at: f(62), do: 'rend', key: 'lane', line: 'metal', over: 0.5, dmg: 0.09, crush: true },
          { at: f(76), do: 'rend', key: 'lane', line: 'wood', over: 0.62, dmg: 0.075 },
          { at: f(90), do: 'rend', key: 'lane', line: 'water', over: 0.66, dmg: 0.075 },
          { at: f(104), do: 'rend', key: 'lane', line: 'fire', over: 0.62, dmg: 0.08 },
          { at: f(123), do: 'rend', key: 'lane', line: 'earth', over: 0.85, dmg: 0.13, end: true },
        ],
      },
      {
        // 三階：劍心、熔岩、劍脊。滾進內圈就有六十四格可以打。
        id: 'verdict', name: ['聖魔・天墜斷罪劍', 'Heavenfall Verdict'], turn: f(40), total: f(152), open: [f(73), f(136)], solid: [0, f(72)], aloft: [f(10), f(48)], from: 0, to: 14, odds: 0, cool: 9, crush: true, late: f(8), breaks: true,
        beats: [
          { at: 0, do: 'charge' },
          { at: f(6), do: 'soar' },
          { at: 0, do: 'warn', key: 'core', prey: true, area: round(2.5), time: f(49), crush: true },
          { at: f(4), do: 'warn', key: 'melt', prey: true, area: round(7), time: f(49) },
          { at: f(40), do: 'glint' },
          { at: f(41), do: 'dive', key: 'core', over: f(8) },
          { at: f(49), do: 'blow', key: 'core', dmg: 0.4, crush: true, just: -1, final: true, big: true, fling: true, stamp: true },
          { at: f(53), do: 'blow', key: 'melt', near: 2.5, dmg: 0.15, just: -1, flame: true, gives: 'scorched' },
          { at: f(54), do: 'warn', key: 'spines', area: round(18), time: f(10) },
          { at: f(64), do: 'blow', key: 'spines', near: 7, dmg: 0.14, just: -1, fling: true, spines: true },
          { at: f(74), do: 'steam', time: 1 },
        ],
      },
      {
        // 二十輪刃雨。白刃留下印記，黑刃替牠補血。站到翼片後面，前六輪擋得住。
        id: 'myriad', name: ['終焉・神魔萬劍歸宗', 'Finale: Myriad Blades Return'], turn: f(154), track: [f(172), 9], total: f(270), open: [f(189), f(268)], solid: [0, f(188)], gone: [f(156), f(179)], shroud: { from: 0, to: f(188), share: 0.4 }, fifth: 0.91, from: 0, to: 60, odds: 0, cool: 30, late: 0, weary: 1.25,
        beats: [
          { at: 0, do: 'cry' },
          { at: f(4), do: 'array', time: f(50) },
          // 起手時也有四聲，同樣空著一拍。
          ...reversal.notes.map(([, hz], n) => ({ at: 0.08 + 0.16 * n, do: 'toll', hz, n })),
          ...Array.from({ length: 20 }, (_, k) => ({ at: f(55 + 5 * k), do: 'bolts', n: k, dmg: 0.011 })),
          { at: f(155), do: 'soar' },
          { at: f(156), do: 'warn', key: 'cleave', prey: true, hold: f(172), area: round(4.7), time: f(26), crush: true },
          { at: f(172), do: 'hush' },
          { at: f(173), do: 'dive', key: 'cleave', over: f(7) },
          { at: f(182), do: 'blow', key: 'cleave', dmg: 0.2, crush: true, just: -1, final: true, big: true, fling: true, stamp: true, marks: true },
          { at: f(190), do: 'steam', time: 1.1 },
        ],
      },
      {
        // 五成五以下只放一次。四聲鐘敲完，空著一拍。
        id: 'reversal', name: ['五行逆亂', 'Fivefold Reversal'], fifth: reversal.notes.at(-1)[0] + fork.gap, turn: f(150), total: f(150), solid: [0, f(150)], shroud: { from: 0, to: f(150), share: 0.2 }, from: 0, to: 60, odds: 0,
        beats: [{ at: 0, do: 'cry' }, ...reversal.notes.map(([at, hz], n) => ({ at, do: 'toll', hz, n })), { at: f(120), do: 'wave', from: 1.5, to: 40, time: 1.6, dmg: 0.08, look: 'five' }],
      },
    ],
  },
};
const boss = (kind, level) => ({ id: kind, kind, level, ...rest(0, 6.4), look: Math.atan2(sin(-step), cos(-step)), deck: 'hall', zone: 'crown' });
export const throne = [boss('gorgon', 66), boss('seraphina', 66), boss('azrael', 67)];
export const forms = throne.map((q) => q.id);
// 打完以後給的東西。
export const spoils = { id: 'acc_f043_fifth_note_clasp', name_zh: '第五聲・護手扣', name_en: 'Fifth-Note Clasp' };
