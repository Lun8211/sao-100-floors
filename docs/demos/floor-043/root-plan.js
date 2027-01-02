// 《斷根之林》的路線和數值：三處供血樹瘤、兩道藤牆、營火、寶箱和祭壇。不碰畫面，Node 可以直接測。
import { gate, step, tower } from './layout.js';
import { bed, local, region, worldPoint } from './realm-plan.js';

const { sin, PI } = Math;
const f = (n) => n / 60;
// 軸木林的林道由木門蜿蜒到神木前。r 是離城中心的距離，aside 是偏離路心多少。
const bend = (r) => 32 * sin(0.012 * (r - gate));
export const road = (r, aside = 0) => worldPoint(2, bend(r) + aside, r);
// 面向林道來的方向。
export const homeward = -2 * step;

export const burls = [
  { id: 'burl1', r: 1080, aside: -11 },
  { id: 'burl2', r: 1250, aside: 12 },
  { id: 'burl3', r: 1420, aside: -11 },
].map((o) => ({ ...o, ...road(o.r, o.aside) }));
// 藤牆橫過林道，half 是左右各長多少。中間那一團砍斷，整道就枯掉。
export const hedges = [
  { id: 'hedge1', r: 1140, half: 25 },
  { id: 'hedge2', r: 1325, half: 25 },
].map((o) => ({ ...o, ...road(o.r) }));
export const hearth = { id: 'hearth', ...road(1206, -7) };
export const chests = [
  { id: 'chest1', ...road(1262, -13), gift: { id: 'mat_f043_grove_salve', qty: 2 } },
  { id: 'chest2', ...road(1452, 14), gift: { id: 'cons_f043_potion_high', qty: 2 } },
];
export const altar = worldPoint(2, 4, tower - 68);
// 斷矛在祭壇後側。
export const spears = { id: 'spears', ...worldPoint(2, 4, tower - 61) };
export const arena = 30;
// 林下粉英開得密的地方才採得到花。thicket 是木門外最近的一片。
export function blooming(p) {
  const [x, r] = local(2, p);
  return region(2, x, r, 6) && bed(2, x, r) > 0.62;
}
export const thicket = (() => {
  for (let r = gate + 44; r < gate + 160; r += 2)
    for (const aside of [5, -5, 8, -8, 11, -11]) {
      const p = road(r, aside);
      if (blooming(p) && blooming(road(r + 2, aside)) && blooming(road(r - 2, aside))) return { id: 'thicket', ...p };
    }
})();

// ---- 油壺 ----
// 一次塗抹三分鐘，對根瘤、藤蔓的傷害多兩倍半。一壺能塗三次，這個次數是本層暫定值。
export const coat = { seconds: 180, bite: 3.5, thread: 20, charges: 3, dur: 0.9 };
// 樹瘤沒斷光以前，每三秒替蒼骨補一成。
export const feed = { every: 3, share: 0.1 };

// ---- 軸木林的目標和首領 ----
// 招式的時間取自 field-bosses.md 第 3 節，以每秒六十格計。beats 依時間排好，逐一發生。
// 範圍以蒼骨為準：ahead 是往前多遠，其餘和共用地面預警相同。
const lane = (length, width) => ({ length, width }),
  ring = (radius, ahead = 0) => ({ radius, halfAngle: PI, ahead });
export const woods = {
  burl: { name: ['古木供血樹瘤', 'Feeding Burl'], inert: true, fiber: true, tall: 2.7, body: 1.35, bars: 1, toughness: 20, exp: 0, col: [0, 0], drops: [], moves: [] },
  hedge: { name: ['帶刺藤牆', 'Bramble Wall'], inert: true, fiber: true, tall: 2.4, body: 0.8, bars: 1, toughness: 9, exp: 0, col: [0, 0], drops: [], moves: [] },
  canggu: {
    name: ['朽林武尊・蒼骨', 'Canggu, Warlord of the Withered Grove'],
    model: 'models/boss/realm-wood-canggu.glb',
    tall: 5.8,
    body: 1.45,
    bars: 4,
    named: true,
    boss: true,
    once: true,
    toughness: 440,
    poise: 24,
    pace: 2.7,
    sight: 0,
    near: 3.5,
    exp: 3,
    col: [2600, 3200],
    drops: [{ id: 'mat_f043_axle_hub', odds: 1 }, { id: 'mat_f043_porcelain_plate', odds: 1 }],
    // 判定前五格彈反。按鍵和畫面之間有一格落差，所以多給一格。
    just: f(6),
    moves: [
      {
        id: 'cleave', name: ['裂瓷重劈', 'Crushing Porcelain Cleave'], turn: f(38), total: f(130), open: [f(73), f(105)], from: 0, to: 6.3, odds: 5,
        chain: { at: f(95), near: 3.6, into: 'maelstrom' },
        beats: [
          { at: 0, do: 'warn', key: 'blade', area: lane(6.4, 2.4), time: f(48) },
          { at: f(43), do: 'glint' },
          { at: f(49), do: 'blow', key: 'blade', dmg: 0.135, blade: true },
          { at: f(50), do: 'warn', key: 's1', area: ring(1.6, 7.2), time: f(10) },
          { at: f(50), do: 'warn', key: 's2', area: ring(1.7, 9.7), time: f(14) },
          { at: f(50), do: 'warn', key: 's3', area: ring(1.8, 12.3), time: f(18) },
          { at: f(60), do: 'blow', key: 's1', dmg: 0.055, spikes: true },
          { at: f(64), do: 'blow', key: 's2', dmg: 0.055, spikes: true },
          { at: f(68), do: 'blow', key: 's3', dmg: 0.055, spikes: true },
        ],
      },
      {
        id: 'maelstrom', name: ['鋸齒旋風斬', 'Serrated Bramble Maelstrom'], turn: f(32), total: f(140), open: [f(59), f(110)], from: 0, to: 5.4, odds: 3, firm: true,
        beats: [
          { at: 0, do: 'warn', key: 'sweep', area: ring(5), time: f(42) },
          { at: f(37), do: 'glint' },
          { at: f(43), do: 'blow', key: 'sweep', dmg: 0.11, blade: true },
          { at: f(55), do: 'thorns', inner: 5, outer: 7, life: f(60), every: f(15), dmg: 0.02 },
        ],
      },
      {
        id: 'impale', name: ['根須噬劍突', 'Root-Bound Impale'], turn: f(24), total: f(115), open: [f(45), f(115)], from: 3, to: 10, odds: 4, crush: true,
        lunge: { from: f(25), to: f(34), far: 4.4 },
        beats: [
          { at: 0, do: 'warn', key: 'thrust', area: lane(9, 2.2), time: f(34), crush: true },
          { at: f(29), do: 'glint' },
          { at: f(35), do: 'blow', key: 'thrust', dmg: 0.08, blade: true, crush: true, seize: { hold: f(24), ticks: 2, dmg: 0.03, fling: 0.08, total: f(150) } },
        ],
      },
      // 血量剩一半以後才用，之後每隔一陣子一次。
      {
        id: 'sepulcher', name: ['終焉劍技：萬木荒冢', 'Sepulcher of a Thousand Trees'], turn: f(20), total: f(240), open: [f(169), f(216)], from: 0, to: 30, odds: 0, crush: true, immune: f(158), every: 26, last: true,
        beats: [
          { at: 0, do: 'cry' },
          { at: f(46), do: 'warn', key: 'shock', area: ring(4), time: f(35) },
          { at: f(81), do: 'blow', key: 'shock', dmg: 0.06, spikes: true },
          { at: f(86), do: 'pillars', count: 5, radius: 5.2, turn: 0.3 },
          { at: f(102), do: 'pillars', count: 8, radius: 8.6, turn: 0 },
          { at: f(118), do: 'pillars', count: 11, radius: 12, turn: 0.2 },
          { at: f(120), do: 'warn', key: 'reap', area: ring(5), time: f(38), crush: true },
          { at: f(153), do: 'glint' },
          { at: f(159), do: 'blow', key: 'reap', dmg: 0.16, blade: true, crush: true, final: true },
          { at: f(164), do: 'detonate', radius: 2.2, dmg: 0.18 },
        ],
      },
    ],
  },
};
export const grove = [
  ...burls.map(({ id, x, z }) => ({ id, kind: 'burl', level: 58, x, z })),
  ...hedges.map(({ id, x, z }) => ({ id, kind: 'hedge', level: 56, x, z })),
  { id: 'canggu', kind: 'canggu', level: 60, look: homeward, ...altar },
].map((q) => ({ ...q, zone: 'grove' }));
