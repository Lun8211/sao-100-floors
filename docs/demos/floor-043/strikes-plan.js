// 每一招落下時的物理效果：碎石、瓷片、羽毛、斷劍、火星、裂痕和塵土各多少，往哪裡飛。
// 怎麼飛、怎麼落地在 strikes.js。不碰畫面，Node 可以直接檢查。

import { planOf } from './duel-plan.js';

// ---- 身高 ----
// 錄製逐格演出和編配方時，首領的身高（公尺）。之後長高多少，演出的位置和份量就跟著放大多少。
const filmed = { canggu: 3.9, kael: 2.85, targon: 4.7, gengjun: 5.3, serentis: 3.5, gorgon: 4.6, seraphina: 2.75, azrael: 3.7 };
export const grown = (kind) => (filmed[kind] ? planOf(kind).tall / filmed[kind] : 1);
// 貼著身子的跟著長，離得遠的（石刺、浪頭）留在規則給的位置。
export const outward = (far, k) => 1 + (k - 1) * Math.min(1, Math.max(0, (14 - far) / 8));
// 大個子砸下去，裂痕、石塊和塵土也大一號。
export function enlarge(r, k) {
  if (k === 1) return r;
  const o = { ...r },
    root = Math.sqrt(k);
  if (r.crack) o.crack = [r.crack[0] * k, r.crack[1]];
  if (r.rock) o.rock = [r.rock[0], r.rock[1] * root, r.rock[2] * root];
  if (r.dust) o.dust = [r.dust[0], r.dust[1] * root];
  // 掃到身邊的一圈跟著長，推到場邊的浪不變。
  if (r.ring && r.ring[0] < 8) o.ring = [r.ring[0] * k, r.ring[1]];
  return o;
}

// ---- 兵器 ----
// 刀刃的根和尖，以身高為一的模型座標，跟著哪根骨頭走。edge 是刃口的光，rim 是後面拖著的顏色。
const pair = (bone, base, tip) => [1, -1].map((s) => [bone + (s > 0 ? 'L' : 'R'), [s * base[0], base[1], base[2]], [s * tip[0], tip[1], tip[2]]]);
const twin = (base, tip) => [['blade', [base[0], base[1], base[2]], [tip[0], tip[1], tip[2]]], ['sword', [-base[0], base[1], base[2]], [-tip[0], tip[1], tip[2]]]];
// grit 是腳下崩起來的石頭顏色，shell 是兵器或身上掉下來的碎片。heat 是拖地刮痕有多燙。
export const arms = {
  gorgon: { pit: true, blades: [['sword', [-0.21, 0.6, 0.035], [-0.218, 1.136, 0.059]]], edge: [2.1, 0.75, 0.25], rim: [0.85, 0.07, 0.03], grit: [[0.23, 0.2, 0.19], [0.36, 0.31, 0.28], [0.13, 0.11, 0.11]], shell: [[0.3, 0.27, 0.26], [0.18, 0.15, 0.15]], heat: 1 },
  seraphina: { pit: true, blades: twin([0.19, 0.6, 0.028], [0.19, 1.105, 0.028]), edge: [1.9, 2, 2.15], rim: [0.42, 0.52, 0.72], grit: [[0.62, 0.62, 0.66], [0.42, 0.42, 0.46]], shell: [[0.86, 0.89, 0.95], [0.66, 0.71, 0.82]], heat: 0.2 },
  azrael: { pit: true, blades: [['sword', [-0.15, 0.58, 0.02], [-0.154, 1.129, 0.021]]], edge: [2.2, 1.95, 1.3], rim: [0.72, 0.4, 0.12], grit: [[0.5, 0.46, 0.4], [0.3, 0.27, 0.25], [0.68, 0.62, 0.5]], shell: [[0.95, 0.88, 0.68], [0.3, 0.05, 0.08]], heat: 0.5 },
  canggu: { blades: [['sword', [-0.222, 0.4, -0.01], [-0.186, 0.7, -0.022]]], edge: [1.6, 1.8, 1.55], rim: [0.2, 0.36, 0.16], grit: [[0.29, 0.22, 0.14], [0.19, 0.15, 0.1], [0.36, 0.3, 0.19]], shell: [[0.86, 0.89, 0.88], [0.6, 0.67, 0.64]], heat: 0 },
  kael: { blades: [['sword', [-0.115, 0.88, 0.04], [0.197, 0.711, 0.034]]], edge: [2.2, 1.25, 0.55], rim: [1, 0.14, 0.03], grit: [[0.27, 0.2, 0.17], [0.42, 0.3, 0.23], [0.13, 0.1, 0.1]], shell: [[0.82, 0.76, 0.66], [0.56, 0.48, 0.4]], heat: 1 },
  targon: { blades: [['sword', [-0.36, 0.72, 0.06], [-0.07, 0.9, 0.06]]], edge: [1.9, 1.5, 0.85], rim: [0.6, 0.36, 0.12], grit: [[0.5, 0.32, 0.2], [0.36, 0.22, 0.14], [0.62, 0.45, 0.3]], shell: [[0.42, 0.55, 0.46], [0.5, 0.4, 0.24]], heat: 0.3 },
  gengjun: { blades: pair('pawF', [0.225, 0.06, 0.18], [0.205, 0.005, 0.29]), edge: [2, 1.6, 0.8], rim: [0.7, 0.45, 0.12], grit: [[0.42, 0.33, 0.2], [0.3, 0.24, 0.16], [0.56, 0.45, 0.26]], shell: [[0.8, 0.58, 0.22], [0.52, 0.36, 0.14]], heat: 0.8 },
  serentis: { blades: [['sword', [-0.19, 0.62, 0], [-0.188, 1.149, 0.008]]], edge: [1.7, 2, 2.1], rim: [0.14, 0.5, 0.6], grit: [[0.62, 0.8, 0.86], [0.8, 0.92, 0.96]], shell: [[0.7, 0.86, 0.92], [0.45, 0.7, 0.8]], heat: 0, wet: true },
  chick: { blades: pair('wing', [0.36, 0.48, 0.05], [0.66, 0.33, 0.16]), edge: [1.6, 1.85, 2], rim: [0.26, 0.42, 0.55], grit: [[0.27, 0.23, 0.17], [0.38, 0.33, 0.24]], shell: [[0.2, 0.22, 0.26], [0.5, 0.56, 0.62]], heat: 0 },
  gallows: { blades: [['link2', [-0.05, 0.5, 0.03], [-0.05, 0.16, 0.03]]], edge: [1.9, 1.15, 0.55], rim: [0.4, 0.17, 0.07], grit: [[0.24, 0.2, 0.17], [0.36, 0.3, 0.24]], shell: [[0.07, 0.07, 0.09], [0.15, 0.13, 0.15]], heat: 0.9 },
  puppet: { blades: pair('fore', [0.28, 0.3, 0.05], [0.456, 0.003, 0.214]), edge: [1.9, 1.5, 1.45], rim: [0.7, 0.05, 0.07], grit: [[0.27, 0.22, 0.15], [0.4, 0.33, 0.22]], shell: [[0.5, 0.33, 0.18], [0.66, 0.47, 0.28]], heat: 0 },
  shears: { blades: pair('fore', [0.26, 0.44, 0.04], [0.415, 0.175, 0.08]), edge: [2, 1.6, 1.5], rim: [0.85, 0.05, 0.07], grit: [[0.27, 0.22, 0.15], [0.4, 0.33, 0.22]], shell: [[0.68, 0.06, 0.08], [0.4, 0.03, 0.05]], heat: 0.3 },
  fawn: { blades: [1, -1].map((s) => ['head', [s * 0.1, 0.9, 0.1], [s * 0.185, 0.995, 0.14]]), edge: [1.8, 1.6, 1.2], rim: [0.5, 0.34, 0.14], grit: [[0.36, 0.24, 0.17], [0.24, 0.17, 0.13]], shell: [[0.5, 0.34, 0.16], [0.7, 0.5, 0.26]], heat: 0.4 },
  stag: { blades: [['sword', [-0.19, 0.42, 0.02], [-0.25, 0.83, 0.02]]], edge: [1.8, 1.85, 2.1], rim: [0.36, 0.38, 0.62], grit: [[0.36, 0.25, 0.19], [0.24, 0.18, 0.15], [0.48, 0.35, 0.26]], shell: [[0.58, 0.42, 0.2], [0.24, 0.24, 0.3]], heat: 0.3 },
  hound: { blades: pair('pwF', [0.36, 0.09, 0.6], [0.4, 0.01, 0.8]), edge: [1.6, 1.8, 2.1], rim: [0.18, 0.34, 0.75], grit: [[0.56, 0.42, 0.27], [0.42, 0.3, 0.2]], shell: [[0.88, 0.9, 0.94], [0.36, 0.48, 0.8]], heat: 0.2 },
  lancer: { blades: [['sword', [-0.18, 0.45, 0.04], [-0.18, 0.93, 0.04]]], edge: [1.8, 1.9, 2.1], rim: [0.24, 0.4, 0.8], grit: [[0.56, 0.42, 0.27], [0.42, 0.3, 0.2]], shell: [[0.88, 0.9, 0.94], [0.36, 0.48, 0.8]], heat: 0.2 },
  vialbug: { blades: pair('fore', [0.52, 0.16, 0.3], [0.755, 0, 0.55]), edge: [2, 1.5, 0.6], rim: [0.7, 0.36, 0.05], grit: [[0.42, 0.33, 0.2], [0.3, 0.24, 0.16]], shell: [[0.9, 0.58, 0.16], [0.7, 0.72, 0.7]], heat: 0 },
  hornet: { blades: [...pair('fore', [0.24, 0.35, 0.06], [0.362, 0.108, 0.136]), ['tail8', [0.16, 0.985, -0.35], [-0.012, 0.974, -0.26]]], edge: [2.1, 1.7, 0.8], rim: [0.85, 0.46, 0.07], grit: [[0.42, 0.33, 0.2], [0.3, 0.24, 0.16]], shell: [[0.82, 0.6, 0.2], [0.3, 0.18, 0.1]], heat: 0.4 },
};

// ---- 配方 ----
// crack [半徑, 縫裡多燙]　rock [幾塊, 多快, 多大]　bits [哪一種, 幾片, 多快]　spark [幾點, 多快]　dust [幾團, 多大]
// run [幾步, 幾秒]：沿著範圍一路炸過去　ring [到多遠, 幾秒]：一圈往外推
// rain [哪一種, 幾件, 多遠]：從高處落下，插在場邊　lift [幾塊, 多高, 幾秒]：蓄力時碎石離地，落招那一刻甩開
// way：fore 順著招式的方向，out 往四周，up 往上。at：落在範圍的幾成處。
// 名稱是「招式.落點」，沒有落點的寫事件名稱。小怪每一下都用「招式」。
const cutsteel = (n = 18) => ({ way: 'fore', spark: [n, 8] });
export const strikes = {
  gorgon: {
    'guillotine.strain': { lift: [14, 1.6, 1.4], dust: [5, 0.8] },
    'guillotine.blade': { way: 'up', at: 0.82, crack: [4.2, 1], rock: [34, 8.5, 0.34], bits: ['plate', 10, 9], spark: [110, 13], dust: [12, 1.7] },
    'guillotine.crack': { way: 'up', run: [9, 0.34], line: 1, rock: [6, 7.5, 0.3], spark: [16, 9], dust: [2, 1.3] },
    'fetter.sweep': { way: 'out', ring: [5.4, 0.12], crack: [3.4, 0.9], rock: [30, 8, 0.27], spark: [120, 12], dust: [12, 1.3] },
    'plunge.charge': { way: 'out', dust: [8, 1], rock: [8, 3, 0.16] },
    'plunge.soar': { way: 'out', crack: [2.6, 0.4], rock: [20, 6, 0.24], spark: [40, 8], dust: [12, 1.5] },
    'plunge.pit': { way: 'up', crack: [6.4, 1], rock: [52, 12, 0.42], bits: ['plate', 14, 11], spark: [150, 16], dust: [18, 2.2], rain: ['rock', 22, 11] },
    'plunge.wave': { way: 'up', ring: [12, 0.27], rock: [34, 5.5, 0.22], spark: [50, 7], dust: [10, 1.3] },
    'unchain.strain': { lift: [40, 3.4, 2.4], crack: [3.4, 0.7], dust: [8, 1] },
    'unchain.rise': { way: 'fore', at: 0.5, crack: [6, 1], rock: [46, 13, 0.4], bits: ['link', 22, 14], spark: [170, 17], dust: [18, 2] },
    'unchain.crest': { way: 'up', run: [12, 1.6], line: 0.8, rock: [4, 6, 0.26], spark: [10, 7], dust: [1, 1.2] },
  },
  seraphina: {
    'stigmata.lane': { way: 'fore', at: 0.7, spark: [22, 12], bits: ['feather', 3, 5] },
    'stigmata.leap': { way: 'out', bits: ['feather', 16, 4], dust: [6, 0.8] },
    'pirouette.charge': { way: 'out', bits: ['feather', 8, 2.5], dust: [5, 0.7] },
    'pirouette.cut': { way: 'out', spark: [16, 9], bits: ['feather', 3, 4], rock: [3, 4, 0.1] },
    'pirouette.pivot': { way: 'fore', spark: [46, 9], rock: [8, 5, 0.13], dust: [5, 0.8] },
    'cage.soar': { way: 'out', bits: ['feather', 18, 5], dust: [8, 0.9] },
    'cage.cross': { way: 'out', crack: [2.8, 0.15], rock: [16, 7, 0.18], bits: ['plate', 10, 7], spark: [70, 12], dust: [10, 1] },
    'cage.wave': { way: 'up', ring: [5.4, 0.13], rock: [16, 4, 0.12], bits: ['feather', 8, 4], dust: [6, 0.8] },
    'cage.cut': { way: 'fore', spark: [54, 12], bits: ['feather', 5, 6], rock: [4, 5, 0.12] },
    'chorale.veil': { way: 'out', bits: ['feather', 34, 7], rain: ['feather', 24, 8] },
    'chorale.cut': { way: 'out', spark: [9, 9], bits: ['feather', 3, 5] },
    'chorale.spear': { way: 'up', crack: [5, 0.25], rock: [34, 11, 0.28], bits: ['feather', 40, 11], spark: [130, 16], dust: [16, 1.7], rain: ['sword', 14, 8] },
    'chorale.crest': { way: 'up', run: [7, 0.32], rock: [3, 5, 0.15], spark: [12, 8], dust: [1, 0.9] },
  },
  azrael: {
    'duplex.four': { way: 'fore', at: 0.7, spark: [40, 13], rock: [5, 6, 0.16], dust: [2, 0.8] },
    'duplex.cross': { way: 'fore', at: 0.6, crack: [4.4, 0.7], rock: [34, 12, 0.32], bits: ['plate', 14, 13], spark: [150, 17], dust: [14, 1.6] },
    'fivefold.crest': { way: 'up', run: [10, 0.5], line: 0.5, rock: [5, 7.5, 0.25], spark: [16, 9], dust: [2, 1.1] },
    'verdict.charge': { way: 'out', lift: [18, 2.4, 0.7], dust: [7, 1] },
    'verdict.soar': { way: 'out', crack: [2.4, 0.2], rock: [18, 7, 0.22], bits: ['feather', 14, 6], dust: [12, 1.3] },
    'verdict.core': { way: 'up', crack: [6.8, 0.9], rock: [54, 13, 0.42], bits: ['plate', 18, 12], spark: [170, 17], dust: [18, 2.2] },
    'verdict.melt': { way: 'up', ring: [6.8, 0.14], rock: [26, 7, 0.26], spark: [50, 9], dust: [8, 1.3] },
    'verdict.spines': { way: 'up', ring: [14.5, 0.3], rock: [40, 7, 0.26], spark: [60, 9], dust: [10, 1.4] },
    'myriad.array': { lift: [44, 4.2, 2.8], crack: [3.4, 0.4], dust: [8, 1.1] },
    'myriad.bolts': { way: 'out', rain: ['sword', 3, 12], spark: [16, 7], rock: [2, 4, 0.13] },
    'myriad.cleave': { way: 'up', crack: [7.6, 1], rock: [60, 14, 0.44], bits: ['sword', 16, 13], spark: [180, 18], dust: [20, 2.4], rain: ['rock', 20, 12] },
    'reversal.tone': { way: 'up', rock: [10, 3, 0.16], dust: [5, 0.8] },
    'reversal.wave': { way: 'up', ring: [20, 0.9], crack: [6, 0.6], rock: [46, 6, 0.24], spark: [60, 8], dust: [12, 1.4] },
  },
  canggu: {
    'cleave.blade': { way: 'up', at: 0.8, crack: [4, 0], rock: [28, 8, 0.27], bits: ['plate', 24, 9], spark: [36, 9], dust: [12, 1.5] },
    'cleave.s1': { way: 'up', rock: [9, 7, 0.24], bits: ['splinter', 9, 8], dust: [3, 1.1] },
    'cleave.s2': { way: 'up', rock: [9, 7.5, 0.26], bits: ['splinter', 9, 8], dust: [3, 1.2] },
    'cleave.s3': { way: 'up', crack: [2.6, 0], rock: [12, 9, 0.3], bits: ['splinter', 12, 9], dust: [4, 1.3] },
    'maelstrom.sweep': { way: 'out', ring: [4.8, 0.14], crack: [3.4, 0], rock: [22, 8, 0.22], bits: ['splinter', 30, 11], dust: [12, 1.4] },
    'impale.thrust': { way: 'fore', run: [6, 0.14], rock: [4, 7, 0.2], bits: ['splinter', 5, 10], dust: [2, 1] },
    'sepulcher.shock': { way: 'up', crack: [6.4, 0], rock: [40, 9, 0.32], bits: ['splinter', 20, 9], dust: [16, 1.9] },
    'sepulcher.erupt': { way: 'up', ring: [6, 0.2], rock: [24, 7, 0.25], bits: ['splinter', 22, 9], dust: [8, 1.3] },
    'sepulcher.reap': { way: 'out', ring: [8, 0.2], rock: [36, 11, 0.3], bits: ['splinter', 44, 14], spark: [40, 11], dust: [16, 1.9] },
    'sepulcher.detonate': { way: 'up', bits: ['splinter', 36, 13], rock: [20, 10, 0.26], dust: [10, 1.6] },
  },
  kael: {
    'flash.slip': { way: 'out', rock: [12, 6, 0.16], spark: [40, 10], dust: [8, 1.1] },
    'flash.edge': { way: 'fore', run: [8, 0.16], line: 0.8, rock: [2, 5, 0.15], spark: [20, 10], dust: [1, 0.9] },
    'flash.seam': { way: 'up', run: [8, 0.1], rock: [5, 8, 0.22], bits: ['plate', 2, 8], spark: [22, 11], dust: [1, 1.1] },
    ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((k) => ['flurry.c' + k, { way: 'fore', at: 0.65, spark: [30 + 5 * k, 11 + k * 0.6], rock: [3 + k, 5.5, 0.15], bits: ['splinter', 2 + k, 8], dust: [2, 0.9] }])),
    'flurry.rise': { way: 'up', crack: [4.4, 1], rock: [36, 12, 0.3], bits: ['splinter', 20, 12], spark: [140, 16], dust: [14, 1.7] },
    'cinder.fling': { way: 'fore', spark: [60, 13], dust: [4, 1] },
    'cinder.across': { way: 'up', run: [7, 0.18], line: 1, rock: [4, 7, 0.2], spark: [18, 10], dust: [1, 1] },
    'cinder.down': { way: 'up', run: [7, 0.18], line: 1, rock: [4, 7, 0.2], spark: [18, 10], dust: [1, 1] },
    'zenith.vanish': { way: 'out', crack: [2.6, 0.7], rock: [22, 9, 0.22], spark: [70, 12], dust: [14, 1.5] },
    'zenith.streak': { way: 'fore', run: [14, 0.2], line: 0.7, rock: [1, 5, 0.14], spark: [9, 11] },
    ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map((k) => ['zenith.t' + k, { way: 'fore', at: 0.4, spark: [60, 13], rock: [8, 7, 0.18], dust: [4, 1.1] }])),
    'zenith.plunge': { rain: ['splinter', 26, 10] },
    'zenith.core': { way: 'up', crack: [7.4, 1], rock: [54, 14, 0.42], bits: ['splinter', 36, 14], spark: [180, 18], dust: [20, 2.3] },
    'zenith.threads': { way: 'up', ring: [15, 0.35], rock: [34, 7, 0.25], spark: [80, 10], dust: [10, 1.4] },
  },
  targon: {
    'cleave.charge': { lift: [16, 1.8, 1], dust: [6, 1.1] },
    'cleave.axe': { way: 'up', at: 0.75, crack: [5.4, 0.45], rock: [50, 10, 0.46], spark: [60, 11], dust: [18, 2.2] },
    'cleave.spikes': { way: 'up', rock: [12, 8, 0.36], dust: [4, 1.6] },
    'drag.reave': { way: 'fore', at: 0.6, crack: [4.4, 0.4], rock: [48, 13, 0.42], spark: [90, 13], dust: [20, 2.3] },
    'drag.wave': { way: 'fore', rock: [20, 7, 0.26], dust: [10, 1.7] },
    'butt.ring': { way: 'up', ring: [5.4, 0.2], crack: [4.2, 0.3], rock: [28, 7, 0.32], bits: ['link', 8, 7], dust: [12, 1.6] },
    'tomb.sink': { way: 'up', lift: [26, 2.2, 1.1], crack: [4.6, 0.2], dust: [10, 1.5] },
    'tomb.soar': { way: 'out', crack: [3.4, 0.2], rock: [30, 8, 0.34], dust: [16, 1.9] },
    'tomb.grave': { way: 'up', crack: [8.4, 0.6], rock: [70, 14, 0.56], bits: ['link', 12, 10], spark: [90, 14], dust: [24, 2.9], rain: ['rock', 26, 13] },
    'tomb.wave': { way: 'up', ring: [14, 0.6], rock: [40, 6, 0.3], dust: [12, 1.7] },
  },
  gengjun: {
    'claw.ringing': { way: 'out', spark: [30, 5], bits: ['gear', 4, 3] },
    'claw.paw': { way: 'up', crack: [5.2, 0.6], rock: [44, 10, 0.42], bits: ['gear', 10, 8], spark: [100, 13], dust: [18, 2.1] },
    'claw.vein': { way: 'up', rock: [10, 8, 0.32], spark: [22, 9], dust: [3, 1.4] },
    'rain.charge': { way: 'out', bits: ['gear', 6, 3], spark: [30, 6], dust: [6, 1] },
    'rain.volley': { way: 'up', rain: ['gear', 26, 10], spark: [40, 9] },
    'rain.field': { way: 'up', at: 0.55, rock: [26, 7, 0.24], bits: ['gear', 12, 7], spark: [70, 10], dust: [12, 1.5] },
    'rain.gale': { way: 'fore', rock: [24, 13, 0.24], bits: ['gear', 18, 15], spark: [80, 14], dust: [16, 1.9] },
    'wings.shutter': { way: 'out', spark: [36, 6], dust: [6, 1] },
    'wings.quake': { way: 'up', ring: [7, 0.2], crack: [5.4, 0.4], rock: [38, 8, 0.36], bits: ['gear', 8, 7], dust: [16, 2] },
    'wings.tips': { way: 'out', rock: [16, 11, 0.24], spark: [60, 13], dust: [10, 1.5] },
    'verdict.soar': { way: 'out', crack: [3.6, 0.3], rock: [30, 8, 0.32], dust: [18, 2.1] },
    'verdict.core': { way: 'up', crack: [9, 1], rock: [70, 15, 0.54], bits: ['gear', 26, 14], spark: [190, 18], dust: [24, 2.8], rain: ['gear', 14, 12] },
    'verdict.wave': { way: 'up', ring: [16, 0.6], rock: [36, 6, 0.28], spark: [50, 8], dust: [12, 1.6] },
  },
  serentis: {
    'crescent.one': { way: 'fore', spark: [60, 11], bits: ['ice', 6, 8], dust: [2, 1] },
    'crescent.two': { way: 'fore', spark: [70, 12], bits: ['ice', 8, 9], dust: [2, 1] },
    'riptide.slip': { way: 'out', spark: [60, 9], bits: ['ice', 6, 6] },
    'riptide.thrust': { way: 'fore', run: [7, 0.12], spark: [22, 13], bits: ['ice', 3, 10] },
    'riptide.hook': { way: 'up', spark: [90, 12], bits: ['ice', 12, 9] },
    'maelstrom.chakram': { way: 'out', spark: [80, 11], bits: ['ice', 10, 8] },
    'maelstrom.appear': { way: 'out', spark: [60, 9], bits: ['ice', 6, 6] },
    'maelstrom.implode': { way: 'up', spark: [150, 15], bits: ['ice', 34, 12] },
    'moonfall.soar': { way: 'up', spark: [110, 13], bits: ['ice', 12, 8] },
    'moonfall.moon': { way: 'up', spark: [190, 18], bits: ['ice', 46, 15], rain: ['ice', 26, 11] },
    'moonfall.wave': { way: 'up', ring: [13, 0.5], spark: [90, 8], bits: ['ice', 16, 6] },
    'moonfall.lift': { way: 'up', spark: [150, 16], bits: ['ice', 26, 13] },
  },
  chick: {
    flurry: { way: 'fore', spark: [16, 8], bits: ['feather', 5, 4], rock: [2, 4, 0.08] },
    peck: { way: 'fore', crack: [0.9, 0], rock: [9, 5, 0.1], spark: [30, 9], bits: ['feather', 9, 4], dust: [4, 0.6] },
    // 籠子破開，鐵條和羽毛散一地。
    '*.pop': { way: 'out', bits: ['link', 12, 6], spark: [40, 8], dust: [4, 0.6] },
  },
  gallows: {
    'lash.left': { way: 'fore', at: 0.7, spark: [60, 11], rock: [6, 5, 0.14], bits: ['feather', 5, 5], dust: [4, 0.9] },
    'lash.right': { way: 'fore', at: 0.7, spark: [70, 12], rock: [8, 6, 0.15], bits: ['feather', 6, 5], dust: [4, 0.9] },
    'incense.charge': { way: 'out', spark: [24, 4], bits: ['feather', 6, 2] },
    'incense.slam': { way: 'out', crack: [3, 0.9], rock: [20, 7, 0.2], bits: ['link', 8, 6], spark: [100, 12], dust: [12, 1.3] },
    'dirge.soar': { way: 'out', bits: ['feather', 30, 7], dust: [10, 1.1] },
    'dirge.rain': { way: 'out', rain: ['feather', 14, 5], rock: [6, 4, 0.1], spark: [18, 6] },
    'dirge.cage': { way: 'out', ring: [2.6, 0.08], crack: [3.2, 0.3], rock: [22, 8, 0.2], bits: ['link', 12, 8], spark: [80, 12], dust: [12, 1.3] },
    '*.overload': { way: 'up', lift: [12, 1.4, 1], spark: [70, 8], bits: ['ice', 10, 5] },
  },
  puppet: {
    thrust: { way: 'fore', spark: [18, 9], bits: ['splinter', 3, 5], rock: [2, 4, 0.07] },
    threads: { way: 'out', bits: ['thread', 16, 7], dust: [5, 0.6] },
    thimble: { way: 'fore', crack: [1.3, 0], rock: [12, 6, 0.12], spark: [44, 9], bits: ['splinter', 7, 6], dust: [6, 0.8] },
  },
  shears: {
    cross: { way: 'fore', spark: [46, 11], bits: ['thread', 7, 7], rock: [3, 4, 0.09] },
    needles: { way: 'fore', spark: [40, 14], bits: ['needle', 18, 17], dust: [3, 0.6] },
    execution: { way: 'fore', crack: [2.6, 0.2], spark: [120, 15], bits: ['thread', 26, 11], rock: [16, 8, 0.17], dust: [10, 1.1] },
    // 留下替身，本人退開。
    '*.escape': { way: 'out', bits: ['thread', 30, 6], dust: [8, 0.9] },
  },
  fawn: {
    gore: { way: 'fore', spark: [30, 9], rock: [5, 5, 0.1], dust: [3, 0.6] },
    stomp: { way: 'out', crack: [2.2, 0.3], rock: [16, 6, 0.15], bits: ['gear', 3, 4], spark: [30, 8], dust: [8, 0.9] },
    rush: { way: 'fore', crack: [1.6, 0.3], rock: [16, 8, 0.16], spark: [60, 11], bits: ['gear', 5, 7], dust: [8, 1] },
    '*.called': { way: 'out', bits: ['gear', 4, 3], spark: [40, 5], dust: [6, 0.8] },
  },
  stag: {
    'moon.sweep': { way: 'fore', at: 0.65, spark: [80, 12], rock: [12, 7, 0.18], dust: [7, 1.1] },
    'moon.thrust': { way: 'fore', run: [6, 0.1], line: 0.2, rock: [3, 6, 0.15], spark: [22, 13], dust: [1, 0.9] },
    'compass.w0': { way: 'out', spark: [80, 12], rock: [14, 7, 0.17], bits: ['gear', 4, 7], dust: [8, 1.1] },
    'compass.w1': { way: 'out', spark: [90, 13], rock: [18, 8, 0.19], bits: ['gear', 5, 8], dust: [8, 1.2] },
    'compass.cleave': { way: 'up', at: 0.7, crack: [4, 0.5], rock: [30, 10, 0.27], bits: ['gear', 8, 9], spark: [110, 14], dust: [14, 1.5] },
    'orbit.well': { way: 'up', lift: [30, 2.2, 1.6], dust: [8, 1] },
    'orbit.collapse': { way: 'out', crack: [4, 0.4], rock: [28, 10, 0.24], bits: ['gear', 10, 9], spark: [80, 12], dust: [14, 1.5] },
    'starlight.ray': { way: 'fore', run: [10, 0.12], line: 0.6, rock: [2, 5, 0.13], spark: [12, 10], dust: [1, 0.9] },
    'ratchet.brace': { way: 'out', spark: [40, 6], bits: ['gear', 5, 3] },
    '*.riposte': { way: 'fore', spark: [80, 13], bits: ['gear', 6, 8] },
  },
  hound: {
    claws: { way: 'fore', spark: [34, 10], rock: [4, 5, 0.09], bits: ['plate', 2, 5], dust: [2, 0.6] },
    pounce: { way: 'fore', crack: [1.8, 0.1], rock: [16, 7, 0.14], bits: ['plate', 7, 6], spark: [40, 9], dust: [8, 0.9] },
  },
  lancer: {
    'court.thrust': { way: 'fore', run: [4, 0.08], spark: [20, 13], rock: [2, 5, 0.12], dust: [1, 0.7] },
    'court.sweep': { way: 'fore', at: 0.65, spark: [70, 12], rock: [10, 7, 0.15], dust: [6, 1] },
    'court.butt': { way: 'out', crack: [2.4, 0.1], rock: [16, 6, 0.17], bits: ['plate', 6, 6], spark: [40, 9], dust: [8, 1] },
    'star.charge': { way: 'out', lift: [8, 1.2, 0.8], dust: [5, 0.8] },
    'star.line': { way: 'fore', run: [9, 0.12], line: 0.3, rock: [3, 7, 0.16], spark: [24, 15], dust: [1, 1] },
    'star.tear': { way: 'fore', spark: [80, 14], rock: [12, 9, 0.17], bits: ['plate', 6, 9], dust: [6, 1.1] },
    'ribs.brace': { way: 'out', spark: [30, 5], bits: ['plate', 4, 3] },
    'repel.push': { way: 'fore', spark: [70, 12], bits: ['plate', 10, 9], rock: [8, 6, 0.14], dust: [6, 1] },
    'crown.charge': { way: 'out', lift: [10, 1.3, 0.5], dust: [5, 0.8] },
    '*.rally': { way: 'out', crack: [2.6, 0.2], rock: [14, 6, 0.16], spark: [50, 9], dust: [10, 1.1] },
  },
  vialbug: {
    jab: { way: 'fore', spark: [22, 9], bits: ['plate', 2, 4], rock: [2, 4, 0.07] },
    mist: { way: 'fore', spark: [26, 7], dust: [3, 0.7] },
    '*.spill': { way: 'out', bits: ['plate', 22, 7], spark: [50, 8], dust: [4, 0.7] },
  },
  hornet: {
    'royal.left': { way: 'fore', ...cutsteel(40), rock: [4, 5, 0.12] },
    'royal.right': { way: 'fore', ...cutsteel(46), rock: [4, 5, 0.12] },
    'royal.cross': { way: 'fore', spark: [90, 14], rock: [14, 8, 0.18], bits: ['gear', 4, 8], dust: [7, 1.1] },
    'sting.charge': { way: 'out', spark: [24, 4], dust: [5, 0.8] },
    'sting.tail': { way: 'up', at: 0.7, crack: [3, 0.3], rock: [26, 9, 0.23], spark: [80, 13], dust: [12, 1.3] },
    'skim.slip': { way: 'out', rock: [10, 6, 0.14], dust: [9, 1.1] },
    'skim.dash': { way: 'fore', run: [8, 0.16], line: 0.2, rock: [3, 7, 0.15], spark: [20, 13], dust: [2, 1] },
    'overdose.infuse': { way: 'out', bits: ['plate', 24, 9], spark: [90, 11], crack: [2.4, 0.4], dust: [8, 1] },
  },
};
export const stuffs = ['rock', 'slab', 'stub', 'plate', 'feather', 'splinter', 'sword', 'gear', 'link', 'ice', 'thread', 'needle'];

// 不是主動出招、但也有影片的幾件事：放哪一份演出，從第幾格到第幾格。
// 最後一格寫 true 的，把影片裡的落點對準事件發生的地方。
export const scenes = {
  'shears.escape': ['shears.decoy', 14, 999],
  'vialbug.spill': ['vialbug.rupture', 47, 999],
  'hound.rally': ['hound.hunt', 62, 999],
  // 冷晶囊急凍爆裂。
  'chick.rupture': ['chick.rupture', 95, 999, true],
  // 爐膛吸進冷晶，爐壓超載。
  'gallows.overload': ['gallows.draught', 99, 999],
  // 幼鹿的角振鳴，鹿神聽見後頓地起身。
  'fawn.called': ['fawn.resonance', 17, 68],
  'stag.heard': ['fawn.resonance', 72, 73, true],
};

// 這件事該用哪一份配方。move 是牠現在出的招。
export function recipeOf(kind, move, e) {
  const mine = strikes[kind];
  if (!mine) return null;
  if (e.type === 'blow') return mine[e.move] ?? null;
  // 圓廳的連斬事件叫 slice，配方寫作 cut。
  const name = e.type === 'smash' || e.type === 'ore' ? e.key : e.type === 'slice' ? 'cut' : e.type;
  return mine[`${move}.${name}`] ?? mine['*.' + name] ?? null;
}
