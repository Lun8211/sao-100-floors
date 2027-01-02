import { T, tau, sin, cos, pi, random } from './kit.js';
import { cells } from './verdure.js';
import { STONE, TIMBER, IRON, BRASS, CLOTH, FLAME, GLAZE } from './masonry.js';
import { accents, ironTone, lantern, stoneTone } from './promenade.js';
import { ARBOR, BASIN, HOOK, SWAG, VINE } from './bower-plan.js';

// 側街的花牆、跨巷彩布、花廊與水池。和街具一樣，近、中、遠各合成一份網格。
// 五區各有一種藤花和一種薔薇，順序為金、水、木、火、土。
const UP = new T.Vector3(0, 1, 0),
  vec = (x, y, z) => new T.Vector3(x, y, z);
const wisteria = [
    [0xffdc6e, 0xfff0b0],
    [0x9a88f2, 0xd6cdff],
    [0xe49fe0, 0xffdcf4],
    [0xc478e2, 0xf0c2f4],
    [0xc6a6f4, 0xf1e4ff],
  ],
  roses = [
    [0xffc93c, 0xffe79a],
    [0xffffff, 0xd9dcff],
    [0xff86ad, 0xffc6d8],
    [0xff5a3c, 0xffa24e],
    [0xffb98c, 0xffe3c8],
  ],
  greens = [0x7f9f49, 0x9dba5c, 0x5f8238, 0xb3c871];
const pickOf = (list, r) => list[Math.floor(r() * list.length)];

// 沿一條折線走到 t 處。
function along(line, t) {
  const k = Math.min(line.length - 2, Math.floor(t * (line.length - 1))),
    f = t * (line.length - 1) - k;
  return [0, 1, 2].map((n) => line[k][n] + (line[k + 1][n] - line[k][n]) * f);
}
// 爬上側牆的花。藤從牆的一端長出來，在一、二樓窗戶之間橫過去。高屋另有一枝往上走。
export function vine(s, f, lod, i, variant) {
  const r = random(500 + variant * 13 + i),
    side = variant % 2 ? -1 : 1,
    tall = variant > 1,
    hanging = variant % 2 === 0,
    half = VINE / 2,
    at = (x, y, z = 0.2) => [side * x, y, z];
  // 主幹、橫枝和往上的一枝。
  const stem = [at(half - 0.5, 0), at(half - 0.32, 1.3, 0.24), at(half - 0.72, 2.7), at(half - 0.4, 4.2)],
    reach = [at(half - 0.4, 4.2), at(half * 0.4, 4.62, 0.26), at(-half * 0.2, 4.3), at(-half * 0.9, 4.7)],
    rise = [at(half - 0.4, 4.2), at(half - 0.8, 6, 0.24), at(half - 0.6, 7.7), at(half * 0.4, 8.35, 0.24), at(-half * 0.05, 8.1), at(-half * 0.42, 8.4)],
    // 牆角這一側長得最密，往外漸疏。
    heap = [at(half - 0.7, 0.6), at(half - 1, 3), at(half - 1.5, tall ? 5.6 : 4.4), at(half - 1.9, tall ? 8 : 4.8)];
  if (!lod) {
    s.tube(0x6f553c, TIMBER, stem, 0.1, 0.075, 6);
    s.tube(0x6f553c, TIMBER, reach, 0.07, 0.03, 5);
    if (tall) s.tube(0x6f553c, TIMBER, rise, 0.065, 0.028, 5);
  }
  const lines = [
    // 折線、葉量、鋪開多寬、花量
    [stem, 0.34, 0.6, hanging ? 0 : 0.5],
    [reach, 0.62, hanging ? 0.5 : 0.62, 1],
    ...(tall ? [[rise, 0.75, 0.8, hanging ? 0.9 : 1]] : []),
    // 兩層橫枝之間斜斜鋪開，遠看是一整片。
    ...(tall ? [[[at(half - 1.3, 4.9), at(half * 0.5, 6.3), at(half * 0.02, 6.6)], lod ? 0.75 : 0.5, 0.95, lod ? 0.8 : 0.5]] : []),
    [heap, tall ? 0.7 : 0.4, tall ? 1.35 : 0.9, tall ? 0.7 : 0.35],
  ];
  const leaf = [0.78, 1.15, 1.95][lod];
  for (const [line, much, wide, bloom] of lines) {
    const n = Math.round([110, 62, 24][lod] * much),
      main = line !== stem;
    for (let k = 0; k < n; k++) {
      const t = (k + r()) / n,
        [x, y, z] = along(line, t),
        // 枝梢漸稀。
        slim = main ? 1 - 0.45 * t : 1,
        dx = (r() - 0.5) * 2 * wide * slim,
        dy = (r() - 0.42) * 2 * wide * slim,
        size = leaf * (0.72 + 0.5 * r()) * (0.75 + 0.25 * slim);
      f.card(cells.ivy, vec(x + dx, Math.max(0.3, y + dy), z - 0.08 + 0.16 * r()), vec((r() - 0.5) * 0.9, (r() - 0.35) * 0.9, 1), UP, size, size, new T.Color(pickOf(greens, r)).multiplyScalar(0.7 + 0.38 * r()), {
        normal: vec(dx * 0.4, 0.5, 1).normalize(),
        turn: r() * tau,
        puff: 0.5,
        sway: 0.25,
      });
    }
    if (!bloom) continue;
    if (hanging) {
      const m = Math.round([44, 28, 14][lod] * bloom),
        broad = [0.72, 1, 1.6][lod];
      for (let k = 0; k < m; k++) {
        const t = (k + 0.2 + 0.6 * r()) / m,
          [x, y, z] = along(line, t);
        f.card(cells.wisteria, vec(x + (r() - 0.5) * 0.3, y + 0.12 - 0.3 * r(), z + 0.1 + 0.16 * r()), vec((r() - 0.5) * 0.8, 0.08, 1), UP, broad * (0.85 + 0.3 * r()), (1.05 + 0.75 * r()) * (1 - 0.3 * t), wisteria[i][k % 4 ? 0 : 1], {
          anchor: -0.5,
          sway: 1.3,
          top: 0.9,
          low: 1.14,
          normal: vec(0, 0.55, 0.8).normalize(),
        });
      }
    } else {
      const m = Math.round([60, 38, 18][lod] * bloom),
        size = [0.58, 0.8, 1.3][lod];
      for (let k = 0; k < m; k++) {
        const t = (k + r()) / m,
          [x, y, z] = along(line, t),
          big = size * (0.75 + 0.5 * r());
        f.card(cells.blossom, vec(x + (r() - 0.5) * 1.5 * wide, Math.max(0.5, y + (r() - 0.4) * 1.6 * wide), z + 0.12 + 0.08 * r()), vec((r() - 0.5) * 0.7, 0.25, 1), UP, big, big, roses[i][k % 3 ? 0 : 1], {
          normal: vec(0, 0.6, 0.8).normalize(),
          turn: r() * tau,
          sway: 0.3,
        });
      }
    }
  }
  // 藤腳下一叢花，蓋住入土的地方。
  for (let k = 0; k < [5, 3, 1][lod]; k++)
    f.card(k % 2 ? accents[i].low : accents[i].bloom, vec(side * (half - 0.5 - k * 0.42), 0.02, 0.3 + 0.12 * (k % 2)), vec((r() - 0.5) * 0.5, 0.25, 1), UP, 1.15, 0.8, 0xffffff, { anchor: 0.5, normal: vec(0, 1, 0.4).normalize(), low: 0.55, top: 1.1, sway: 0.3 });
}

// 各區織物的染色。每區三色，同一條巷子看得出是哪一區。
const dyes = [
  [0xf0b429, 0xfff0c4, 0xe58a3c],
  [0x5aa9c9, 0xe6f4f6, 0x8d86d8],
  [0xf29ab4, 0xfaf0dc, 0x8dbb6c],
  [0xe2603c, 0xffd9a0, 0xc2477a],
  [0xd99a5e, 0xfbeed6, 0x5f9e96],
];
// 橫過巷子的一條繩。x 方向放置時依巷寬縮放。
export function swag(s, f, lod, i, variant) {
  const line = (t, y, sag, z = 0) => [SWAG * (2 * t - 1), y - sag * 4 * t * (1 - t), z],
    dye = dyes[i];
  if (!lod) for (const e of [-1, 1]) s.box(ironTone, IRON, e * SWAG, HOOK, 0, 0.09, 0.26, 0.26);
  if (variant === 0) {
    // 三幅染布平掛成涼棚，中間一幅垂得最低。
    const n = [12, 7, 4][lod];
    for (const [k, z] of [-1.02, 0, 1.02].entries()) {
      const sag = [0.75, 1.05, 0.62][k],
        y = HOOK + [0.02, 0, 0.05][k];
      for (let j = 0; j < n; j++) {
        const wave = (t) => 0.07 * sin(t * 11 + k * 2),
          a = line(j / n, y, sag),
          b = line((j + 1) / n, y, sag),
          p = wave(j / n),
          q = wave((j + 1) / n);
        // 每幅布兩端各有一段鑲邊色。
        const edge = j < Math.max(1, n / 6) || j >= n - Math.max(1, n / 6);
        s.flag(dye[edge ? (k + 1) % 3 : k], CLOTH, [
          [a[0], a[1] + p, z - 0.42],
          [a[0], a[1] - p, z + 0.42],
          [b[0], b[1] - q, z + 0.42],
          [b[0], b[1] + q, z - 0.42],
        ]);
      }
      if (lod < 2) for (const e of [-1, 1]) s.rod(0x5a4a3a, CLOTH, [e * SWAG, HOOK, z], [e * SWAG, HOOK, 0], 0.014, 0.014, 4);
    }
  } else {
    const n = [16, 12, 7][lod];
    for (let k = 0; k < n; k++) {
      const p = line(k / n, HOOK, 0.8),
        q = line((k + 1) / n, HOOK, 0.8);
      if (lod < 2) s.rod(0x5a4a3a, CLOTH, p, q, 0.013, 0.013, 4);
      const gap = lod === 2 ? 0 : 0.05;
      s.flag(dye[k % 3], CLOTH, [[p[0] + gap, p[1], 0], [q[0] - gap, q[1], 0], [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - [0.52, 0.58, 0.9][lod], 0.06]]);
    }
  }
  // 小燈沿另一條繩掛在布的下方。
  const m = [13, 9, 5][lod],
    drop = variant ? 1.45 : 1.3,
    z = variant ? 0.18 : 0;
  for (let k = 0; k <= m; k++) {
    const p = line(k / m, HOOK - 0.06, drop, z);
    if (lod < 2 && k < m) s.rod(0x4a4038, CLOTH, p, line((k + 1) / m, HOOK - 0.06, drop, z), 0.01, 0.01, 4);
    if (k && k < m) s.orb([0xffd58a, 0xffe8bc][k % 2], FLAME, p[0], p[1] - 0.1, z, [0.075, 0.09, 0.13][lod], [0.1, 0.12, 0.17][lod]);
  }
}

// 花廊。木柱撐起橫椽，紫藤由頂上垂下來，人從中間走過。
export function arbor(s, f, lod, i) {
  const { long, wide } = ARBOR,
    r = random(640 + i),
    wood = [0xa87443, 0x7f9a97, 0x9a6a3c, 0x7c4632, 0xb07f50][i],
    high = 3.35;
  for (const x of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const z = (k / 3 - 0.5) * (long - 0.6);
      s.box(stoneTone[i], STONE, (x * wide) / 2, 0.22, z, 0.46, 0.44, 0.46);
      s.box(wood, TIMBER, (x * wide) / 2, 1.85, z, 0.2, 2.9, 0.2);
      if (lod < 2) s.rod(wood, TIMBER, [(x * wide) / 2, 2.5, z], [x * (wide / 2 - 0.75), 3.24, z], 0.055, 0.055, 4);
      if (!lod) s.hoop(accents[i].metal, BRASS, (x * wide) / 2, 0.52, z, 0.16, 0.025, { rx: pi / 2, sides: 12 });
    }
    s.box(wood, TIMBER, (x * wide) / 2, high, 0, 0.18, 0.26, long + 0.7);
  }
  const n = [13, 9, 5][lod];
  for (let k = 0; k < n; k++) s.box(wood, TIMBER, 0, high + 0.2, (k / (n - 1) - 0.5) * (long + 0.3), wide + 1.3, 0.16, lod === 2 ? 0.2 : 0.11);
  // 頂上的葉，厚薄不勻，留下漏光的地方。
  const leaves = [170, 58, 18][lod],
    size = [0.95, 1.6, 2.7][lod];
  for (let k = 0; k < leaves; k++) {
    const x = (r() - 0.5) * (wide + 0.9),
      z = (r() - 0.5) * (long + 0.5),
      big = size * (0.7 + 0.5 * r());
    f.card(cells.ivy, vec(x, high + 0.36 + 0.28 * r(), z), vec(r() - 0.5, 0.9, r() - 0.5), UP, big, big, new T.Color(pickOf(greens, r)).multiplyScalar(0.74 + 0.4 * r()), { normal: vec(x * 0.25, 1, z * 0.08).normalize(), turn: r() * tau, sway: 0.3 });
  }
  const hang = [120, 46, 16][lod],
    broad = [0.7, 1.05, 1.8][lod];
  for (let k = 0; k < hang; k++) {
    // 兩側垂得長，中間短，不碰到人的頭。
    const rim = k % 3 !== 0,
      x = rim ? (k % 2 ? 1 : -1) * (wide / 2 + 0.1 + 0.45 * r()) : (r() - 0.5) * (wide - 0.6),
      z = (r() - 0.5) * (long + 0.4),
      a = rim ? (x > 0 ? pi / 2 : -pi / 2) + (r() - 0.5) * 0.9 : r() * tau;
    f.card(cells.wisteria, vec(x, high + 0.24, z), vec(sin(a), 0, cos(a)), UP, broad * (0.85 + 0.3 * r()), rim ? 0.95 + 0.75 * r() : 0.5 + 0.35 * r(), wisteria[i][k % 5 ? 0 : 1], { anchor: -0.5, sway: 1.2, top: 0.86, low: 1.12, normal: vec(sin(a) * 0.6, 0.6, cos(a) * 0.6).normalize() });
  }
  // 柱腳爬上來的薔薇。
  for (const x of [-1, 1])
    for (let k = 0; k < 4; k++) {
      const z = (k / 3 - 0.5) * (long - 0.6);
      for (let j = 0; j < [9, 4, 1][lod]; j++) {
        const a = j * 2.4 + k,
          y = lod === 2 ? 1.1 : 0.45 + j * [0.3, 0.62, 0][lod],
          big = [0.6, 0.95, 2][lod];
        f.card(j % 2 || lod === 2 ? cells.blossom : cells.ivy, vec((x * wide) / 2 + 0.16 * cos(a), y, z + 0.16 * sin(a)), vec(cos(a), 0.2, sin(a)), UP, big, big, j % 2 || lod === 2 ? roses[i][k % 2] : 0x8dab52, { normal: vec(cos(a) * 0.6, 0.7, sin(a) * 0.6), turn: a, sway: 0.2 });
      }
    }
  if (lod < 2)
    for (const z of [-0.33, 0.33]) {
      s.rod(ironTone, IRON, [0, high + 0.12, z * long], [0, high - 0.16, z * long], 0.012, 0.012, 4);
      lantern[i](s, 0, high - 0.2, z * long);
    }
}

// 矮石欄圍起的水池，中間一座小花台。水面由 boulevard.js 另畫。
export const POOL = { y: 0.4, r: BASIN - 0.28 };
export function basin(s, f, lod, i) {
  const c = stoneTone[i],
    pale = new T.Color(c).multiplyScalar(1.13),
    r = random(700 + i);
  s.drum(c, STONE, 0, 0, 0, BASIN, 0.1, { sides: 12 });
  s.drum(0x2b5a63, STONE, 0, 0.1, 0, BASIN - 0.2, 0.05, { sides: 12 });
  s.hoop(c, STONE, 0, 0.3, 0, BASIN - 0.12, 0.17, { rx: pi / 2, sides: 28 });
  s.hoop(pale, STONE, 0, 0.5, 0, BASIN - 0.1, 0.12, { rx: pi / 2, sides: 28 });
  s.drum(pale, STONE, 0, 0.1, 0, 0.5, 0.62, { sides: 8, top: 0.8 });
  s.turned('urn', [[0, 0], [0.18, 0], [0.12, 0.12], [0.34, 0.34], [0.46, 0.62], [0.5, 0.64], [0.4, 0.6], [0, 0.5]], i === 4 ? 0x2f7f7c : pale, i === 4 ? GLAZE : STONE, 0, 0.72, 0, 1.15, 1.15, 14);
  for (let k = 0; k < [12, 6, 3][lod]; k++) {
    const a = k * 2.4;
    f.card(k % 3 ? accents[i].bloom : accents[i].low, vec(0.24 * cos(a), 1.36, 0.24 * sin(a)), vec(cos(a), 0.4, sin(a)), UP, 1, 0.78, 0xffffff, { anchor: 0.5, normal: vec(cos(a) * 0.4, 1, sin(a) * 0.4).normalize(), low: 0.6, top: 1.1, sway: 0.4 });
  }
  for (let k = 0; k < [7, 5, 3][lod]; k++) {
    const a = k * 2.4 + r(),
      q = 1.15 + 0.65 * r();
    f.card(cells.lily, vec(q * cos(a), POOL.y + 0.012 + k * 0.002, q * sin(a)), UP, vec(cos(k), 0, sin(k)), 1, 1, 0xffffff, { normal: UP });
  }
  // 池邊一圈矮花，留出一面可以走近看水。
  const n = [26, 13, 6][lod];
  for (let k = 0; k < n; k++) {
    const a = 0.5 + ((k + 0.5) / n) * (tau - 1),
      q = BASIN + 0.16;
    f.card(k % 4 ? accents[i].low : accents[i].bloom, vec(q * sin(a), 0.02, q * cos(a)), vec(sin(a), 0.3, cos(a)), UP, [0.95, 1.4, 2.4][lod], 0.55, 0xffffff, { anchor: 0.5, normal: vec(sin(a) * 0.4, 1, cos(a) * 0.4).normalize(), low: 0.55, top: 1.08, sway: 0.3 });
  }
}
