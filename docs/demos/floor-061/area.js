// 站在哪一区（2026-12-25）：给座标，回那一区的代号；打字在 ui.js
//   · 12 个地点＝layout.js 的 DISTRICTS；城里其他地方＝賽爾姆堡；湖上＝巨湖（floors/floor-061/README.md 的写法）；八座小岛＝下面的 ISLE（本层原创，照岛的样子起的，2026-12-30 层主点头）
//   · 范围照真的路和地形划：主街、天階、湖濱街跟着路走，城堡照外墙，离岛照岸线。改了路，范围会自己跟着变
import { IC, PEAK, PHI0, PHI1, WG, UG, CG, PLAZA, PIER, ISLETS, inCity, islandT, shoreR, rawH, ridgePZ, abbeyDist, isletShoreR } from './layout.js';

// 八座小岛：代号 → 名字、英文、一句话（样子照 rockplan.js）
export const ISLE = {
  'rock-a': ['方臺島', 'Table Isle', '四面懸崖，頂上是平的', 'Cliffs all round, flat on top'],
  'rock-b': ['月牙島', 'Crescent Isle', '彎彎的月牙，抱著一灣淺水', 'A crescent around a shallow bay'],
  'rock-c': ['石林島', 'Pillar Isle', '一群高石柱，柱頂長著樹', 'Tall stone pillars topped with trees'],
  'rock-d': ['石門島', 'Arch Isle', '天然的石拱伸進湖裡', 'A natural arch reaching into the lake'],
  'rock-e': ['琴鍵島', 'Piano-Key Isle', '六角石柱像琴鍵，一級一級下到水裡', 'Six-sided columns stepping into the water'],
  'rock-f': ['白菇島', 'Mushroom Isle', '白沙灘上立著蘑菇岩', 'Mushroom rocks on white sand'],
  'rock-g': ['斜風島', 'Windslope Isle', '一整片斜草坡，盡頭是大斷崖', 'One long slope ending in a great cliff'],
  'rock-h': ['裂峽島', 'Rift Isle', '島從中間裂開，水道穿過去', 'Split in two by a narrow channel'],
};

// 离一条弯弯的路多远（米）；路先收成一串数字，一次算完约 0.02 毫秒
const pack = (roads, kind) => { const L = []; for (const r of roads) if (r.kind === kind) for (let i = 0; i < r.pts.length - 1; i++) L.push(r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1]); return Float64Array.from(L); };
function away(S, x, z) {
  let m = 1e18; for (let i = 0; i < S.length; i += 4) { const ax = S[i], az = S[i + 1], ux = S[i + 2] - ax, uz = S[i + 3] - az, l = ux * ux + uz * uz; let t = l ? ((x - ax) * ux + (z - az) * uz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const dx = x - ax - ux * t, dz = z - az - uz * t, d = dx * dx + dz * dz; if (d < m) m = d; } return Math.sqrt(m);
}

// roads、asuna＝buildLayout() 给的；labV＝现在用哪一套迷宫柱（low／high）
export function buildAreas({ roads, asuna, labV = () => 'low' }) {
  const AV = pack(roads, 'avenue'), ST = pack(roads, 'grandstair'), LK = pack(roads, 'lakeside'), H = Math.hypot;
  const shore = (q, x, z) => H(x - q.x, z - q.z) - isletShoreR(q, Math.atan2(z - q.z, x - q.x));   // 离小岛的岸多远（岛上是负的）
  // 回代号；'' ＝ 岸边浅水这种两不管的地方（当作还在原来那一区）
  function at(x, z) {
    const dp = H(x - PLAZA.x, z - PLAZA.z), px = x - PIER.x0, pz = Math.abs(z - PIER.z);
    if (px > 0 && px < PIER.len + 14 && pz < PIER.w / 2 + 8) return 'pier'; if (dp < PLAZA.r + 5) return 'plaza';
    const r = H(x - IC.x, z - IC.z);
    const t = r < 1000 ? islandT(x, z) : 9;   // 1＝岸线
    if (t < 1.03) {
      if (asuna && H(x - asuna.x, z - asuna.z) < 25) return 'asuna';
      if (H(x - WG.x, z - WG.z) < 30) return 'water-gate';
      if (abbeyDist(x, z) < 15) return 'castle';
      const up = ((x - UG.x) * (CG.x - UG.x) + (z - UG.z) * (CG.z - UG.z)) / ((CG.x - UG.x) ** 2 + (CG.z - UG.z) ** 2);   // 天階走了几成（0＝城門、1＝城堡大门）
      if (H(x - UG.x, z - UG.z) < 26 || away(ST, x, z) < 13) return up > 0.42 ? 'castle' : 'gate';   // 上半段抬头整座都是城堡（传送到城堡也是站在天階中间）
      if (away(AV, x, z) < 15) return 'avenue';
      const a = Math.atan2(z - PEAK.z, x - PEAK.x), fan = a >= PHI0 && a <= PHI1 && ridgePZ(x, z) > -15, h = rawH(x, z);   // fan＝城朝着的那一面（从岩峰量角度、山脊南边，跟 inCity 一样）
      if ((fan && t < 0.957 && h < 10.8) || away(LK, x, z) < 10) return 'lakeside';   // 湖濱街那条路断成几段 → 靠城墙那一圈低的地方都算
      return inCity(x, z) || (fan && t >= 0.957) ? 'city' : 'peak';   // 城墙外那一圈沙滩也算城；其余都是山
    }
    let land = r < 1100 ? r - shoreR(Math.atan2(z - IC.z, x - IC.x)) : 1e9;
    for (const q of ISLETS) { if (q.v && q.v !== labV()) continue; if (Math.abs(x - q.x) > q.R * 1.4 + 60 || Math.abs(z - q.z) > q.R * 1.4 + 60) continue; const d = shore(q, x, z); if (d < 4) return q.id; if (d < land) land = d; }
    return Math.min(land, dp - PLAZA.r) > 55 && !(px > -40 && px < PIER.len + 60 && pz < 60) ? 'lake' : '';
  }
  return { at };
}
// 哪些是「城里的小地方」：从这里走回街上，不用再说一次「賽爾姆堡」
export const IN_CITY = new Set(['city', 'water-gate', 'lakeside', 'avenue', 'gate', 'castle', 'asuna']);
