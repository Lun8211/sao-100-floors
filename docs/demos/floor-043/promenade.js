import { T, tau, pi, sin, cos, random } from './kit.js';
import { cells } from './verdure.js';
import { STONE, TIMBER, IRON, BRASS, CLOTH, GLAZE, FLAME } from './masonry.js';

// 五條大街的街具。每件只描述一次，近、中、遠各合成一份網格。
// 局部座標以公尺計，+Z 朝向街心。順序為金、水、木、火、土。
const UP = new T.Vector3(0, 1, 0),
  vec = (x, y, z) => new T.Vector3(x, y, z);
export const accents = [
  { cloth: 0xc98a1f, trim: 0xf7dd96, metal: 0xd9a441, bloom: cells.gold, low: cells.white },
  { cloth: 0x1f6f9c, trim: 0xe8f4f6, metal: 0x4f9d95, bloom: cells.violet, low: cells.white },
  { cloth: 0x4f7f3a, trim: 0xf4e7c4, metal: 0xb98a4a, bloom: cells.rose, low: cells.white },
  { cloth: 0xb23420, trim: 0xf8c46a, metal: 0xc77a3c, bloom: cells.ember, low: cells.gold },
  { cloth: 0xa9632f, trim: 0xf3dfb8, metal: 0xc2895a, bloom: cells.white, low: cells.rose },
];
export const stoneTone = [0xd8c39a, 0xc4cdc8, 0xcdbb98, 0xc39a80, 0xd0a983],
  timberTone = 0x7d4c2a,
  ironTone = 0x2f3533;

// 樹種。每樹由幾團葉球組成，葉球位置決定樹形。
const species = [
  { leaf: cells.ginkgo, tones: [0xf2b52a, 0xffd34d, 0xe79a1c], bark: 0x7a6450, form: 'spire', height: 9.2 },
  { leaf: cells.leaf, tones: [0x86a85a, 0xa3bf6c, 0x6f9450], bark: 0x6d5a4b, form: 'weep', height: 7.6, drop: 0x9d8bf0 },
  { leaf: cells.blossom, tones: [0xffa9c6, 0xffc4d8, 0xff92b8], bark: 0x5b4037, form: 'vase', height: 7.8 },
  { leaf: cells.maple, tones: [0xec6a3a, 0xf6a04e, 0xcf4a30], bark: 0x5f4a40, form: 'round', height: 7.9 },
  { leaf: cells.blossom, tones: [0xffe2cf, 0xfff3ea, 0xffd3c0], bark: 0x6f553f, form: 'round', height: 7.2 },
];
const linden = { leaf: cells.leaf, tones: [0x7ea34a, 0x9cbc5c, 0x5f8a3c], bark: 0x66503d, form: 'round', height: 8.6 };
export function tree(s, f, lod, i, variant) {
  const kind = i === 2 && variant % 2 ? linden : species[i],
    r = random(811 + i * 97 + variant * 31),
    H = kind.height * (0.94 + 0.12 * r());
  const fork = vec((r() - 0.5) * 0.5, H * 0.36, (r() - 0.5) * 0.4),
    trunk = [vec(0, 0, 0), vec(fork.x * 0.1 + 0.05, H * 0.13, -0.05), vec(fork.x * 0.6 - 0.05, H * 0.26, fork.z * 0.6), fork];
  s.tube(kind.bark, TIMBER, trunk.map((p) => p.toArray()), 0.25, 0.165, lod ? 6 : 10);
  if (!lod)
    for (let k = 0; k < 6; k++) {
      const a = (k * tau) / 6 + r();
      s.rod(kind.bark, TIMBER, [0.1 * cos(a), 0.34, 0.1 * sin(a)], [0.52 * cos(a), -0.04, 0.52 * sin(a)], 0.12, 0.04, 6);
    }
  const lobes = [],
    count = 8,
    top = kind.form === 'spire' ? 1 : kind.form === 'vase' ? 0.93 : 0.95;
  for (let k = 0; k < count; k++) {
    const a = k * 2.4 + r() * 0.5,
      t = k / (count - 1);
    const reach = { spire: 1.75 * (1 - 0.72 * t), weep: 2.35 - 1.3 * t, vase: 1.55 + 1.05 * t * (1 - (t > 0.8) * 0.8), round: 2.15 * (1 - 0.55 * t * t) }[kind.form];
    const y = H * (0.47 + (top - 0.57) * t);
    lobes.push([vec(fork.x + reach * cos(a), y, fork.z + reach * sin(a)), (kind.form === 'spire' ? 1.45 : 1.62) * (1 - 0.24 * t) * (0.9 + 0.2 * r())]);
  }
  lobes.push([vec(fork.x, H * 0.66, fork.z), 1.75]);
  if (kind.form !== 'spire') lobes.push([vec(fork.x, H * 0.81, fork.z), 1.42]);
  if (lod < 2)
    for (const [c, size] of lobes) {
      const bend = fork.clone().lerp(c, 0.5).add(vec(0, 0.3 * size, 0));
      s.tube(kind.bark, TIMBER, [fork.toArray(), bend.toArray(), c.toArray()], 0.105, 0.03, lod ? 4 : 6);
    }
  const middle = vec(fork.x, H * 0.62, fork.z);
  const cards = [1240, 190, 40][lod],
    size = [0.8, 1.8, 2.9][lod],
    each = Math.ceil(cards / lobes.length);
  for (const [c, radius] of lobes)
    for (let k = 0; k < each; k++) {
      const y = 1 - (2 * (k + 0.5)) / each,
        a = k * 2.4 + c.x * 5,
        ring = Math.sqrt(1 - y * y),
        out = vec(cos(a) * ring, y, sin(a) * ring),
        at = c.clone().addScaledVector(out, radius * (lod === 2 ? 0.45 : 0.62 + 0.38 * r()));
      const whole = at.clone().sub(middle).normalize(),
        soft = whole.clone().multiplyScalar(0.65).addScaledVector(out, 0.55).add(vec(0, 0.22, 0)).normalize();
      // 樹心和下緣較暗，向陽的外緣較亮。
      const depth = T.MathUtils.clamp(at.distanceTo(middle) / 3.1, 0, 1),
        lift = T.MathUtils.clamp((at.y / H - 0.4) / 0.55, 0, 1),
        // 花瓣薄，樹心也透著光，不像葉子那樣暗。
        light = kind.leaf === cells.blossom ? 0.7 + 0.24 * lift + 0.17 * depth * depth : 0.5 + 0.34 * lift + 0.3 * depth * depth;
      const tone = new T.Color(kind.tones[Math.floor(r() * 3)]).multiplyScalar(light * (lod ? 0.94 + 0.14 * r() : 0.84 + 0.34 * r()));
      const face = out.clone().add(vec(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.3));
      f.card(lod === 2 ? (kind.leaf === cells.blossom ? cells.blossom : cells.canopy) : kind.leaf, at, face, UP, size * (0.8 + 0.4 * r()), size * (0.8 + 0.4 * r()), tone, {
        normal: soft,
        puff: kind.leaf === cells.blossom ? 0.4 : 0.75,
        sway: 0.5 + 0.6 * depth,
        turn: r() * tau,
      });
    }
  if (kind.drop) {
    const strands = [130, 46, 12][lod],
      wide = [0.62, 1.05, 2][lod];
    for (let k = 0; k < strands; k++) {
      const [c, radius] = lobes[k % lobes.length],
        a = k * 2.4,
        q = radius * (0.35 + 0.75 * r()),
        long = (1.25 + 1.15 * r()) * (lod === 2 ? 1.4 : 1),
        at = vec(c.x + q * cos(a), c.y - radius * 0.28, c.z + q * sin(a));
      f.card(cells.wisteria, at, vec(cos(a), 0, sin(a)), UP, wide, long, new T.Color(k % 4 ? kind.drop : 0xd9d2ff), {
        anchor: -0.5,
        sway: 1.5,
        low: 1.12,
        top: 0.86,
        normal: vec(cos(a) * 0.7, 0.5, sin(a) * 0.7).normalize(),
      });
    }
  }
}

// 花叢排。沿矩形插滿交錯的花片，外圈矮、內圈高。
function bed(f, w, d, y, high, cellsUsed, lod, seed = 1, sway = 0.35) {
  const r = random(seed * 37 + 5),
    pitch = [0.42, 0.72, 1.5][lod],
    nx = Math.max(1, Math.round(w / pitch)),
    nz = Math.max(1, Math.round(d / pitch));
  for (let a = 0; a < nx; a++)
    for (let b = 0; b < nz; b++) {
      const x = ((a + 0.5) / nx - 0.5) * w + (r() - 0.5) * pitch * 0.5,
        z = ((b + 0.5) / nz - 0.5) * d + (r() - 0.5) * pitch * 0.5,
        rim = Math.max(Math.abs(x) / (w / 2), Math.abs(z) / (d / 2)),
        h = high * (1.12 - 0.42 * rim) * (0.82 + 0.36 * r()),
        cell = cellsUsed[rim > 0.6 && cellsUsed[1] !== undefined ? 1 : 0],
        yaw = (a + b) * 1.05 + r();
      for (let k = 0; k < (lod ? 1 : 2); k++)
        f.card(cell, vec(x, y, z), vec(sin(yaw + k * 1.57), 0.32, cos(yaw + k * 1.57)), UP, h * 1.3, h, 0xffffff, {
          anchor: 0.5,
          normal: vec(x / w, 1.6, z / d + 0.2).normalize(),
          sway,
          low: 0.5,
          top: 1.1,
        });
    }
}
// 修剪過的矮籬，外殼用密葉，頂面略亮。
function hedge(f, x, y, z, w, h, d) {
  const tone = 0xdfeccb;
  const wall = (at, face, wide, high, k) => {
    const n = Math.max(1, Math.round(wide / 1.1)),
      side = vec(face.z, 0, -face.x);
    for (let j = 0; j < n; j++)
      f.card(cells.hedge, at.clone().addScaledVector(side, ((j + 0.5) / n - 0.5) * wide), face, UP, wide / n, high, tone, {
        normal: face.clone().add(vec(0, 0.45, 0)).normalize(),
        low: 0.5 * k,
        top: k,
      });
  };
  wall(vec(x, y + h / 2, z + d / 2), vec(0, 0, 1), w, h, 0.95);
  wall(vec(x, y + h / 2, z - d / 2), vec(0, 0, -1), w, h, 0.95);
  wall(vec(x + w / 2, y + h / 2, z), vec(1, 0, 0), d, h, 0.95);
  wall(vec(x - w / 2, y + h / 2, z), vec(-1, 0, 0), d, h, 0.95);
  const n = Math.max(1, Math.round(w / 1.1)),
    m = Math.max(1, Math.round(d / 1.1));
  for (let j = 0; j < n; j++)
    for (let k = 0; k < m; k++)
      f.card(cells.hedge, vec(x + ((j + 0.5) / n - 0.5) * w, y + h, z + ((k + 0.5) / m - 0.5) * d), UP, vec(0, 0, -1), w / n, d / m, tone, { normal: UP, top: 1.12, low: 1.12 });
}

// 樹池：石圈、花毯，兩側順勢做成座位。
export function treeBed(s, f, lod, i) {
  const c = stoneTone[i];
  if (i === 2) {
    // 木街用原木圍欄。
    const n = lod ? 10 : 20;
    for (let k = 0; k < n; k++) {
      const a = (k * tau) / n;
      s.drum(k % 3 ? 0x8f5c33 : 0xa8733f, TIMBER, 1.16 * cos(a), 0, 1.16 * sin(a), lod ? 0.3 : 0.17, 0.46 + 0.07 * ((k * 7) % 3), { sides: 8 });
    }
    s.drum(0x3b2a1c, TIMBER, 0, 0, 0, 1.05, 0.38, { sides: 14 });
  } else if (i === 4) {
    s.turned('pot', [[0, 0], [0.72, 0], [0.98, 0.18], [1.18, 0.5], [1.22, 0.56], [1.3, 0.58], [1.3, 0.68], [1.12, 0.68], [1.08, 0.5], [0, 0.5]], 0xb5663a, STONE, 0, 0, 0, 1, 1, 24);
    s.hoop(0x3f7f80, GLAZE, 0, 0.4, 0, 1.13, 0.045, { rx: pi / 2 });
  } else {
    s.drum(c, STONE, 0, 0, 0, 1.3, 0.13, { sides: 8, ry: pi / 8 });
    s.drum(c, STONE, 0, 0.13, 0, 1.18, 0.36, { sides: 8, ry: pi / 8, top: 0.97 });
    s.drum(new T.Color(c).multiplyScalar(1.12), STONE, 0, 0.49, 0, 1.28, 0.09, { sides: 8, ry: pi / 8 });
    if (!lod)
      for (let k = 0; k < 8; k++) {
        const a = (k * tau) / 8;
        s.orb(accents[i].metal, BRASS, 1.12 * cos(a), 0.31, 1.12 * sin(a), 0.055);
      }
    s.drum(0x35281b, TIMBER, 0, 0.56, 0, 1.06, 0.03, { sides: 8, ry: pi / 8 });
  }
  const r = random(i + 3),
    n = [44, 18, 7][lod];
  for (let k = 0; k < n; k++) {
    const a = k * 2.4,
      q = 0.32 + 0.72 * Math.sqrt((k + 0.5) / n),
      h = (0.5 + 0.2 * r()) * (lod === 2 ? 1.6 : 1);
    f.card(k % 3 ? accents[i].bloom : accents[i].low, vec(q * cos(a), i === 2 ? 0.36 : 0.5, q * sin(a)), vec(cos(a + r()), 0.45, sin(a + r())), UP, h * 1.4, h, 0xffffff, {
      anchor: 0.5,
      normal: vec(cos(a) * 0.4, 1, sin(a) * 0.4).normalize(),
      low: 0.5,
      top: 1.1,
      sway: 0.3,
    });
  }
}

// 長條花箱，立在兩戶中段的路緣。
export function tub(s, f, lod, i) {
  const a = accents[i],
    wooden = i === 2 || i === 3,
    c = wooden ? [0, 0, 0x9a6636, 0x6d3a26][i] : stoneTone[i];
  s.box(c, wooden ? TIMBER : STONE, 0, 0.3, 0, 0.78, 0.48, 3.1);
  s.box(new T.Color(c).multiplyScalar(1.15), wooden ? TIMBER : STONE, 0, 0.56, 0, 0.9, 0.07, 3.22);
  for (const z of [-1.35, 0, 1.35]) {
    s.box(wooden ? 0x3a3029 : c, wooden ? IRON : STONE, 0, 0.3, z, 0.86, 0.56, 0.09);
    if (lod < 2 && z) s.orb(a.metal, BRASS, 0, 0.67, z * 1.16, 0.1);
  }
  bed(f, 0.62, 2.8, 0.52, 0.6, [a.bloom, a.low], lod, 51 + i);
}

export const lantern = [
  // 金街八角銅燈
  (s, x, y, z) => {
    s.drum(0xffdf9a, FLAME, x, y - 0.46, z, 0.16, 0.44, { top: 1.28, sides: 8 });
    s.drum(0xd9a441, BRASS, x, y - 0.51, z, 0.19, 0.06, { sides: 8 });
    s.drum(0xd9a441, BRASS, x, y - 0.03, z, 0.27, 0.19, { top: 0.25, sides: 8 });
    s.orb(0xf3cf7a, BRASS, x, y + 0.2, z, 0.05);
  },
  // 水街玻璃浮球燈，外罩網繩
  (s, x, y, z) => {
    s.orb(0xe9f7e8, FLAME, x, y - 0.27, z, 0.235);
    s.hoop(0x4f9d95, BRASS, x, y - 0.27, z, 0.24, 0.02, { rx: pi / 2 });
    s.hoop(0x4f9d95, BRASS, x, y - 0.27, z, 0.24, 0.02);
    s.hoop(0x4f9d95, BRASS, x, y - 0.27, z, 0.24, 0.02, { ry: pi / 2 });
    s.drum(0x4f9d95, BRASS, x, y - 0.07, z, 0.14, 0.12, { top: 0.4 });
  },
  // 木街木框紙燈
  (s, x, y, z) => {
    s.box(0xffe9b8, FLAME, x, y - 0.27, z, 0.29, 0.42, 0.29);
    for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(0x70451f, TIMBER, x + a * 0.16, y - 0.27, z + b * 0.16, 0.045, 0.52, 0.045);
    for (const k of [-0.5, -0.27, -0.03]) s.box(0x70451f, TIMBER, x, y + k, z, 0.37, 0.035, 0.37);
    s.drum(0x553319, TIMBER, x, y, z, 0.36, 0.2, { top: 0.1, sides: 4, ry: pi / 4 });
  },
  // 火街紅燈籠
  (s, x, y, z) => {
    s.orb(0xff5a26, FLAME, x, y - 0.3, z, 0.27, 0.25, 0.27);
    for (const k of [-0.55, -0.08]) s.drum(0x3a1c12, IRON, x, y + k, z, 0.13, 0.06);
    s.drum(0xf4b13c, CLOTH, x, y - 0.83, z, 0.035, 0.28, { sides: 6 });
  },
  // 土街陶罩燈
  (s, x, y, z) => {
    s.turned('shade', [[0.05, 0], [0.12, -0.05], [0.29, -0.3], [0.31, -0.33], [0.27, -0.31]], 0xa8562c, GLAZE, x, y, z, 1, 1, 16);
    s.orb(0xffe2a6, FLAME, x, y - 0.33, z, 0.15);
  },
];
function basket(s, f, x, y, z, i, lod) {
  s.orb(0x5b4026, TIMBER, x, y, z, 0.3, 0.22, 0.3);
  const n = [15, 7, 3][lod],
    r = random(i * 7 + Math.round(x * 10) + 40);
  for (let k = 0; k < n; k++) {
    const a = k * 2.4,
      q = lod === 2 ? 0.05 : 0.24,
      size = lod === 2 ? 1.05 : 0.62;
    f.card(k % 3 === 2 ? accents[i].low : accents[i].bloom, vec(x + q * cos(a), y + 0.18 - 0.12 * r(), z + q * sin(a)), vec(cos(a), 0.35, sin(a)), UP, size * 1.2, size, 0xffffff, {
      normal: vec(cos(a) * 0.6, 0.8, sin(a) * 0.6),
      sway: 0.6,
      low: 0.72,
      top: 1.1,
    });
  }
  if (lod < 2)
    for (let k = 0; k < 6; k++) {
      const a = k * 1.05;
      f.card(cells.ivy, vec(x + 0.27 * cos(a), y - 0.02, z + 0.27 * sin(a)), vec(cos(a), 0.1, sin(a)), UP, 0.4, 0.62, 0xb6cf86, { anchor: -0.5, sway: 1 });
    }
}
// 燈柱：雙燈、雙花籃、一面街旗。
export const lampHeads = [-0.98, 0.98];
export function lampPost(s, f, lod, i) {
  const a = accents[i],
    m = i === 2 ? timberTone : ironTone,
    fin = i === 2 ? TIMBER : IRON;
  s.drum(stoneTone[i], STONE, 0, 0, 0, 0.36, 0.34, { sides: 8, top: 0.86 });
  s.drum(m, fin, 0, 0.34, 0, 0.17, 0.62, { top: 0.66 });
  s.drum(m, fin, 0, 0.9, 0, 0.088, 4.1, { top: 0.72, sides: 9 });
  if (lod < 2) for (const y of [0.92, 2.1, 4.32]) s.drum(a.metal, BRASS, 0, y, 0, 0.13, 0.08);
  s.drum(a.metal, BRASS, 0, 5, 0, 0.1, 0.34, { top: 0.1 });
  for (const k of lampHeads) {
    s.tube(m, fin, [[0, 4.42, 0], [k * 0.42, 4.86, 0], [k * 0.86, 4.82, 0], [k, 4.62, 0]], 0.042, 0.03, lod ? 4 : 6);
    if (!lod) s.hoop(a.metal, BRASS, k * 0.42, 4.5, 0, 0.17, 0.02, { sides: 18 });
    lantern[i](s, k, 4.6, 0);
    s.rod(m, fin, [0, 3.34, 0], [k * 0.72, 3.34, 0], 0.024, 0.02, 5);
    if (lod < 2) s.rod(ironTone, IRON, [k * 0.7, 3.34, 0], [k * 0.7, 2.98, 0], 0.012, 0.012, 4);
    basket(s, f, k * 0.7, 2.86, 0, i, lod);
  }
  // 街旗掛在朝街心的一側，下緣剪成燕尾。
  s.rod(a.metal, BRASS, [0, 4.1, 0.06], [0, 4.1, 0.9], 0.025, 0.02, 5);
  s.flag(a.cloth, CLOTH, [[0, 4.08, 0.16], [0, 4.08, 0.82], [0.02, 2.5, 0.82], [0.02, 2.74, 0.49], [0.02, 2.5, 0.16]]);
  if (lod < 2) {
    for (const x of [-0.012, 0.012]) {
      s.flag(a.trim, CLOTH, [[x, 3.98, 0.2], [x, 3.98, 0.78], [x, 3.93, 0.78], [x, 3.93, 0.2]]);
      s.flag(a.trim, CLOTH, [[x, 3.72, 0.49], [x, 3.45, 0.69], [x, 3.18, 0.49], [x, 3.45, 0.29]]);
      s.flag(a.cloth, CLOTH, [[x * 1.7, 3.6, 0.49], [x * 1.7, 3.45, 0.6], [x * 1.7, 3.3, 0.49], [x * 1.7, 3.45, 0.38]]);
    }
  }
}
export function bench(s, f, lod, i) {
  const iron = i === 2 ? timberTone : ironTone,
    seat = [0xa2703c, 0x7fa3a4, 0xb27c45, 0x8d4a30, 0xb58a5c][i];
  for (let k = 0; k < 4; k++) s.box(seat, TIMBER, 0, 0.46, 0.2 - k * 0.135, 1.9, 0.04, 0.115);
  for (let k = 0; k < 3; k++) s.box(seat, TIMBER, 0, 0.62 + k * 0.145, -0.29 - k * 0.035, 1.9, 0.115, 0.035, 0, -0.22);
  for (const x of [-0.82, 0.82]) {
    s.tube(iron, IRON, [[x, 0, 0.27], [x, 0.44, 0.24], [x, 0.44, -0.26], [x, 1.02, -0.42]], 0.032, 0.028, lod ? 4 : 6);
    s.rod(iron, IRON, [x, 0, -0.38], [x, 0.44, -0.24], 0.032, 0.03, 5);
    if (!lod) {
      s.hoop(iron, IRON, x, 0.62, 0.05, 0.16, 0.024, { ry: pi / 2, sides: 16 });
      s.rod(iron, IRON, [x, 0.79, 0.24], [x, 0.79, -0.33], 0.026, 0.026, 5);
    }
  }
}
// 露天茶座：傘、圓桌、椅子和桌花。
export function cafe(s, f, lod, i) {
  const a = accents[i],
    ribs = lod === 2 ? 8 : 16;
  s.drum(stoneTone[i], STONE, 0, 0, 0, 0.32, 0.12, { sides: 10 });
  s.drum(0x8a5a34, TIMBER, 0, 0.1, 0, 0.035, 2.75, { sides: 6 });
  for (let k = 0; k < ribs; k++) {
    const p = (k * tau) / ribs,
      q = ((k + 1) * tau) / ribs,
      R = 1.62;
    const color = Math.floor((k * 8) / ribs) % 2 ? a.cloth : a.trim;
    const at = (t, r, y) => [r * cos(t), y, r * sin(t)];
    s.flag(color, CLOTH, [at(p, 0.02, 2.9), at(q, 0.02, 2.9), at(q, R, 2.24), at(p, R, 2.24)]);
    if (lod < 2) s.flag(color, CLOTH, [at(p, R, 2.24), at(q, R, 2.24), at(q, R, 2.06), at((p + q) / 2, R, 2.0), at(p, R, 2.06)]);
  }
  s.orb(a.metal, BRASS, 0, 2.95, 0, 0.055);
  s.drum(0xe9dcc0, STONE, 0, 0.72, 0, 0.5, 0.045, { sides: 20 });
  s.drum(a.metal, BRASS, 0, 0.7, 0, 0.52, 0.025, { sides: 20 });
  if (lod < 2) {
    for (let k = 0; k < 3; k++) {
      const t = k * 2.09 + 0.4,
        x = 0.92 * cos(t),
        z = 0.92 * sin(t),
        yaw = -t + pi / 2;
      s.drum(a.cloth, CLOTH, x, 0.45, z, 0.21, 0.05, { sides: 12 });
      // 曲木椅：圓弧靠背、三根細條。
      const back = (u, y) => [x + 0.19 * cos(t) - u * sin(t), y, z + 0.19 * sin(t) + u * cos(t)];
      s.hoop(0x8a5a34, TIMBER, ...back(0, 0.7), 0.2, 0.016, { ry: yaw, sides: 18 });
      for (const u of [-0.09, 0, 0.09]) s.rod(0x8a5a34, TIMBER, back(u, 0.46), back(u, 0.7 + Math.sqrt(0.04 - u * u)), 0.009, 0.009, 4);
      for (let j = 0; j < 4; j++) {
        const u = j * 1.57 + 0.6;
        s.rod(ironTone, IRON, [x + 0.15 * cos(u), 0.45, z + 0.15 * sin(u)], [x + 0.21 * cos(u), 0, z + 0.21 * sin(u)], 0.014, 0.014, 4);
      }
    }
    s.drum(0xf4efe2, GLAZE, 0.2, 0.765, 0.08, 0.05, 0.08, { sides: 10 });
    s.drum(0xf4efe2, GLAZE, -0.12, 0.765, -0.24, 0.05, 0.08, { sides: 10 });
    s.drum(a.cloth, GLAZE, -0.12, 0.765, 0.16, 0.06, 0.13, { sides: 10, top: 1.2 });
    for (let k = 0; k < 4; k++)
      f.card(a.bloom, vec(-0.12, 0.86, 0.16), vec(cos(k * 1.57), 0.3, sin(k * 1.57)), UP, 0.34, 0.3, 0xffffff, { anchor: 0.5, normal: UP, sway: 0.2 });
  }
}
// 各街獨有的行業擺件，每街兩種。
export const trade = [
  [
    // 金：街鐘
    (s, f, lod) => {
      s.drum(0xd8c39a, STONE, 0, 0, 0, 0.5, 0.3, { sides: 8 });
      s.drum(0x2f4a45, IRON, 0, 0.3, 0, 0.2, 0.8, { top: 0.6 });
      s.drum(0x2f4a45, IRON, 0, 1.1, 0, 0.1, 1.7, { top: 0.85 });
      for (const y of [1.08, 1.9, 2.72]) s.drum(0xd9a441, BRASS, 0, y, 0, 0.16, 0.09);
      s.drum(0x2f4a45, IRON, 0, 3.3, -0.15, 0.6, 0.3, { rx: pi / 2, sides: 28 });
      for (const k of [-1, 1]) {
        s.drum(0xfff3d2, FLAME, 0, 3.3, k > 0 ? 0.13 : -0.17, 0.5, 0.04, { rx: pi / 2, sides: 28 });
        s.hoop(0xe5b04e, BRASS, 0, 3.3, k * 0.17, 0.55, 0.06);
        if (lod) continue;
        for (let j = 0; j < 12; j++) s.box(0x3a2a1a, IRON, 0.42 * sin((j * tau) / 12), 3.3 + 0.42 * cos((j * tau) / 12), k * 0.18, 0.025, j % 3 ? 0.06 : 0.12, 0.012, 0, 0, (-j * tau) / 12);
        s.box(0x3a2a1a, IRON, 0.1, 3.4, k * 0.19, 0.04, 0.28, 0.012, 0, 0, -0.8);
        s.box(0x3a2a1a, IRON, -0.06, 3.48, k * 0.19, 0.03, 0.38, 0.012, 0, 0, 0.16);
      }
      s.drum(0xd9a441, BRASS, 0, 3.86, 0, 0.26, 0.42, { top: 0.08, sides: 8 });
      s.orb(0xf0c869, BRASS, 0, 4.32, 0, 0.09);
    },
    // 金：渾天儀展台
    (s, f, lod) => {
      s.drum(0xd8c39a, STONE, 0, 0, 0, 0.72, 0.2, { sides: 8 });
      s.drum(0xe2cfa8, STONE, 0, 0.2, 0, 0.42, 0.86, { sides: 8, top: 0.8 });
      s.drum(0xd8c39a, STONE, 0, 1.06, 0, 0.5, 0.1, { sides: 8 });
      s.drum(0xd9a441, BRASS, 0, 1.16, 0, 0.13, 0.3, { top: 0.5 });
      for (const [rx, ry, r] of [[0, 0, 0.62], [pi / 2, 0, 0.6], [0.5, 1.1, 0.57], [0, pi / 2, 0.6]]) s.hoop(0xf0bf57, BRASS, 0, 2, 0, r, 0.05, { rx, ry });
      s.rod(0xd9a441, BRASS, [-0.38, 1.42, 0], [0.38, 2.58, 0], 0.02, 0.02, 5);
      s.orb(0x3f8f92, GLAZE, 0, 2, 0, 0.17);
    },
  ],
  [
    // 水：改作花床的小船
    (s, f, lod) => {
      const n = lod ? 6 : 12;
      const hull = (t, y) => 0.62 * Math.sqrt(Math.max(0, 1 - t * t * 0.93)) * (0.55 + 0.45 * y);
      for (let j = 0; j < n; j++)
        for (const side of [-1, 1])
          for (let k = 0; k < 3; k++) {
            const t = ((j + 0.5) / n) * 2 - 1,
              e = 1 / n,
              y = k / 2,
              slope = (hull(t + e, y) - hull(t - e, y)) / (2 * e * 1.55);
            s.box([0x2a6f8f, 0xf0ead8, 0x2a6f8f][k], TIMBER, t * 1.55, 0.2 + k * 0.17 + 0.16 * t * t, side * hull(t, y), 3.15 / n, 0.18, 0.05, -side * Math.atan(slope), side * 0.24);
          }
      for (const x of [-0.8, 0.8]) s.box(0x6e4526, TIMBER, x, 0.08, 0, 0.16, 0.17, 0.9);
      s.box(0x35281b, TIMBER, 0, 0.45, 0, 2.5, 0.08, 0.84);
      s.rod(0xb78a55, TIMBER, [-1.2, 0.62, 0.35], [1.35, 0.78, 0.62], 0.028, 0.028, 5);
      bed(f, 2.5, 0.8, 0.46, 0.66, [cells.violet, cells.white], lod, 12);
      if (lod < 2) bed(f, 1.5, 0.3, 0.5, 0.95, [cells.spike], lod, 13);
    },
    // 水：繫纜樁、木桶與捕網
    (s, f, lod) => {
      for (const [x, h] of [[-0.95, 1.2], [0.95, 1.05]]) {
        s.drum(0x6a4a2f, TIMBER, x, 0, 0, 0.17, h, { sides: 10, top: 0.92 });
        s.drum(0xf0ead8, TIMBER, x, h - 0.28, 0, 0.18, 0.12, { sides: 10 });
        s.drum(0x4f9d95, BRASS, x, h, 0, 0.19, 0.05, { sides: 10 });
      }
      const sag = Array.from({ length: 8 }, (_, k) => {
        const t = k / 7;
        return [-0.95 + 1.9 * t, 0.95 - 0.42 * sin(pi * t), 0.17];
      });
      s.tube(0xcbb07c, CLOTH, sag, 0.035, 0.035, 5);
      for (const [x, z, r] of [[-0.42, -0.3, 0.32], [0.32, -0.34, 0.36]]) {
        s.drum(0x8a5b33, TIMBER, x, 0, z, r * 0.88, 0.4, { top: 1.14 });
        s.drum(0x8a5b33, TIMBER, x, 0.4, z, r, 0.4, { top: 0.88 });
        for (const y of [0.13, 0.62]) s.drum(0x39403f, IRON, x, y, z, r * 0.98, 0.05);
      }
      s.orb(0x5fb3a6, GLAZE, -0.42, 0.93, -0.3, 0.15);
      s.orb(0xe07a3c, GLAZE, 0.22, 0.92, -0.28, 0.13);
      s.orb(0x7fc6d8, GLAZE, 0.44, 0.92, -0.42, 0.12);
      s.hoop(0xf0ead8, CLOTH, 0.95, 0.62, 0.2, 0.29, 0.2, { sides: 20 });
      for (let k = 0; k < 4; k++) s.hoop(0xc8452e, CLOTH, 0.95, 0.62, 0.2, 0.29, 0.21, { sides: 20, arc: 0.4, rz: k * 1.57 });
    },
  ],
  [
    // 木：滿載花木的板車
    (s, f, lod) => {
      s.box(0x9a6636, TIMBER, 0, 0.72, 0, 1.9, 0.09, 0.96);
      for (const z of [-0.5, 0.5]) s.box(0xb07b44, TIMBER, 0, 0.92, z, 1.95, 0.3, 0.05);
      for (const x of [-0.97, 0.97]) s.box(0xb07b44, TIMBER, x, 0.92, 0, 0.05, 0.3, 1);
      for (const z of [-0.6, 0.6]) {
        s.hoop(0x70451f, TIMBER, 0.2, 0.5, z, 0.46, 0.09, { sides: 24 });
        s.drum(0xb98a4a, BRASS, 0.2, 0.5, z - 0.06, 0.09, 0.12, { rx: pi / 2 });
        if (lod < 2) for (let k = 0; k < 5; k++) s.box(0x8a5830, TIMBER, 0.2, 0.5, z, 0.045, 0.88, 0.04, 0, 0, (k * pi) / 5);
        s.rod(0x8a5830, TIMBER, [-0.9, 0.72, z * 0.8], [-1.75, 0.5, z * 0.62], 0.035, 0.028, 6);
      }
      s.drum(0x70451f, TIMBER, -0.85, 0, 0, 0.045, 0.7, { sides: 6 });
      s.box(0x35281b, TIMBER, 0, 1, 0, 1.8, 0.05, 0.86);
      bed(f, 1.75, 0.82, 1.0, 0.7, [cells.rose, cells.white], lod, 21);
    },
    // 木：原木堆和巨輪
    (s, f, lod) => {
      for (let l = 0; l < 3; l++)
        for (let k = 0; k < 4 - l; k++) {
          const z = -0.55 + k * 0.38 + l * 0.19,
            y = 0.19 + l * 0.33;
          s.drum(0x6b4a2e, TIMBER, 1.05, y, z, 0.19, 2.1, { rz: pi / 2, sides: 10 });
          s.drum(0xd6a867, STONE, 1.062, y, z, 0.165, 0.02, { rz: pi / 2, sides: 10 });
          s.drum(0xd6a867, STONE, -1.045, y, z, 0.165, 0.02, { rz: pi / 2, sides: 10 });
        }
      s.hoop(0x8a5830, TIMBER, 0.35, 0.88, 0.8, 0.82, 0.09, { rx: -0.2 });
      s.hoop(0xb98a4a, BRASS, 0.35, 0.88, 0.8, 0.9, 0.025, { rx: -0.2 });
      for (let k = 0; k < 6; k++) s.box(0xa8733f, TIMBER, 0.35, 0.88, 0.8, 0.07, 1.6, 0.06, 0, -0.2, (k * pi) / 6);
      s.drum(0x553319, TIMBER, 0.35, 0.85, 0.72, 0.15, 0.2, { rx: pi / 2 - 0.2 });
      for (let k = 0; k < (lod ? 5 : 11); k++)
        f.card(cells.ivy, vec(-0.9 + k * 0.17, 0.95 - 0.06 * k, 0.32 + 0.1 * sin(k * 3)), vec(sin(k), 0.6, 1), UP, 0.6, 0.6, 0xb8d284, { sway: 0.3, turn: k });
    },
  ],
  [
    // 火：鍛鐵火盆
    (s, f, lod) => {
      s.drum(0x8f6a58, STONE, 0, 0, 0, 0.62, 0.22, { sides: 6 });
      for (let k = 0; k < 3; k++) {
        const a = (k * tau) / 3 + 0.5;
        s.tube(0x2b2422, IRON, [[0.48 * cos(a), 0.2, 0.48 * sin(a)], [0.2 * cos(a), 0.75, 0.2 * sin(a)], [0.42 * cos(a), 1.32, 0.42 * sin(a)]], 0.045, 0.035, 6);
      }
      s.turned('bowl', [[0, 0], [0.2, 0.02], [0.44, 0.2], [0.56, 0.44], [0.6, 0.46], [0.52, 0.44], [0.4, 0.3], [0, 0.26]], 0x33291f, IRON, 0, 1.1, 0, 1, 1, 18);
      s.hoop(0xc77a3c, BRASS, 0, 1.55, 0, 0.58, 0.05, { rx: pi / 2 });
      const r = random(5);
      for (let k = 0; k < (lod ? 8 : 22); k++) {
        const a = k * 2.4,
          q = 0.44 * Math.sqrt(r());
        s.orb([0xff7a1e, 0xffa53a, 0xd8330f, 0x33201a][k % 4], k % 4 === 3 ? STONE : FLAME, q * cos(a), 1.46 + 0.16 * (1 - q * 2), q * sin(a), 0.1 + 0.05 * r(), 0.08, 0.1);
      }
      for (let k = 0; k < 5; k++) {
        const a = k * 1.26;
        s.drum([0xffb13d, 0xff7a1e][k % 2], FLAME, 0.17 * cos(a), 1.5, 0.17 * sin(a), 0.13, 0.42 + 0.16 * (k % 3), { top: 0.02, sides: 6 });
      }
    },
    // 火：掛滿紅燈籠的木架
    (s, f, lod) => {
      for (const x of [-1.05, 1.05]) {
        s.box(0x8f6a58, STONE, x, 0.12, 0, 0.42, 0.24, 0.62);
        s.box(0x5a2a1c, TIMBER, x, 1.55, 0, 0.15, 2.9, 0.15);
      }
      for (const y of [1.88, 2.92]) s.box(0x6d3322, TIMBER, 0, y, 0, 2.6, 0.13, 0.13);
      s.box(0x3d2620, TIMBER, 0, 3.08, 0.19, 2.95, 0.07, 0.5, 0, 0.38);
      s.box(0x3d2620, TIMBER, 0, 3.08, -0.19, 2.95, 0.07, 0.5, 0, -0.38);
      for (let k = 0; k < 4; k++) {
        lantern[3](s, -0.75 + k * 0.5, 2.78, 0);
        if (k < 3) lantern[3](s, -0.5 + k * 0.5, 1.76, 0);
      }
    },
  ],
  [
    // 土：釉陶甕群
    (s, f, lod) => {
      const jar = [[0, 0], [0.2, 0], [0.34, 0.12], [0.44, 0.38], [0.42, 0.62], [0.28, 0.86], [0.2, 0.93], [0.24, 1], [0.2, 1], [0.15, 0.9], [0, 0.88]];
      for (const [x, z, w, h, c] of [
        [-0.7, -0.15, 1.05, 1.3, 0x2f7f7c],
        [0.18, -0.3, 1.2, 1.05, 0xc8763a],
        [0.92, 0, 0.9, 0.95, 0xe0b867],
        [-0.12, 0.42, 0.72, 0.62, 0x8a3f26],
        [0.55, 0.5, 0.55, 0.5, 0x6ea08f],
      ]) {
        s.turned('jar', jar, c, GLAZE, x, 0, z, w, h, 20);
        if (!lod) s.hoop(0xf3dfb8, GLAZE, x, 0.5 * h, z, 0.44 * w, 0.03, { rx: pi / 2 });
      }
      for (let k = 0; k < (lod ? 4 : 9); k++)
        f.card(k % 2 ? cells.grass : cells.white, vec(-0.7 + 0.06 * cos(k * 2.4), 1.22, -0.15 + 0.06 * sin(k * 2.4)), vec(cos(k * 2.4), 0.2, sin(k * 2.4)), UP, 0.8, 0.85, 0xffffff, { anchor: 0.5, normal: UP, sway: 0.8, low: 0.7 });
    },
    // 土：疊石燈
    (s, f, lod) => {
      s.drum(0x9f8468, STONE, 0, 0, 0, 0.62, 0.24, { sides: 7, top: 0.92 });
      s.orb(0xb5977a, STONE, 0.03, 0.44, 0, 0.47, 0.25, 0.42);
      s.orb(0xc4a588, STONE, -0.03, 0.82, 0.02, 0.37, 0.2, 0.35);
      s.box(0xd0a983, STONE, 0, 1.03, 0, 0.72, 0.1, 0.72);
      s.box(0xffd58a, FLAME, 0, 1.3, 0, 0.36, 0.42, 0.36);
      for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(0xc09a78, STONE, a * 0.24, 1.3, b * 0.24, 0.12, 0.46, 0.12);
      s.drum(0xb58a66, STONE, 0, 1.52, 0, 0.72, 0.3, { sides: 4, ry: pi / 4, top: 0.24 });
      s.orb(0xc4a588, STONE, 0, 1.92, 0, 0.13, 0.17, 0.13);
      for (let k = 0; k < (lod ? 4 : 10); k++)
        f.card(k % 3 ? cells.grass : cells.gold, vec(0.62 * cos(k * 2.4), 0, 0.62 * sin(k * 2.4)), vec(cos(k * 2.4), 0.3, sin(k * 2.4)), UP, 0.62, 0.5, 0xffffff, { anchor: 0.5, normal: UP, sway: 0.4, low: 0.6 });
    },
  ],
];
// 街心花壇。水街改為淺渠，水面由 boulevard.js 另畫。
export const MEDIAN = 9.6;
export function median(s, f, lod, i, variant) {
  const L = MEDIAN,
    W = 3.1,
    c = stoneTone[i],
    pale = new T.Color(c).multiplyScalar(1.13);
  const rim = (y, h, w, color) => {
    for (const x of [-1, 1]) s.box(color, STONE, x * (W / 2), y, 0, w, h, L);
    for (const z of [-1, 1]) s.box(color, STONE, 0, y, z * (L / 2), W + w, h, w);
  };
  rim(0.16, 0.32, 0.28, c);
  rim(0.35, 0.07, 0.38, pale);
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      s.box(pale, STONE, (x * W) / 2, 0.3, (z * L) / 2, 0.56, 0.6, 0.56);
      s.orb(accents[i].metal, i === 4 ? GLAZE : BRASS, (x * W) / 2, 0.8, (z * L) / 2, 0.21);
    }
  if (i === 1) {
    s.box(0x2b5a63, STONE, 0, 0.05, 0, W - 0.2, 0.06, L - 0.2);
    const r = random(77 + variant);
    for (let k = 0; k < (lod === 2 ? 3 : 7); k++)
      f.card(cells.lily, vec((r() - 0.5) * 1.9, 0.262, (r() - 0.5) * 8), UP, vec(sin(k), 0, cos(k)), 1.25, 1.25, 0xffffff, { normal: UP });
    for (const x of [-1, 1])
      for (let k = 0; k < (lod ? 4 : 9); k++)
        f.card(k % 3 ? cells.grass : cells.spike, vec(x * 1.24, 0.2, ((k + 0.5) / (lod ? 4 : 9) - 0.5) * 8.6 + r()), vec(x, 0.15, r() - 0.5), UP, 0.8, 0.95, 0xffffff, { anchor: 0.5, normal: vec(-x * 0.2, 1, 0).normalize(), sway: 1, low: 0.6 });
    return;
  }
  s.box(0x35281b, TIMBER, 0, 0.24, 0, W - 0.2, 0.1, L - 0.2);
  // 籬在兩側，花分三段，中段最高。
  if (lod < 2) for (const x of [-1, 1]) hedge(f, x * 1.14, 0.28, 0, 0.42, 0.36, L - 0.9);
  const a = accents[i];
  for (const [k, z] of [-3.1, 0, 3.1].entries()) {
    const g = [];
    const local = { card: (cell, at, ...rest) => f.card(cell, at.add(vec(0, 0, z)), ...rest) };
    bed(local, 1.75, 2.9, 0.28, k === 1 ? 0.72 : 0.56, k === 1 ? [cells.spike, a.bloom] : [variant % 2 ? a.low : a.bloom, a.bloom], lod, 31 + k + i * 3);
  }
  // 花壇中央輪流擺上小景。
  if (variant % 2 === 0) {
    s.drum(pale, STONE, 0, 0.2, 0, 0.34, 0.7, { sides: 8, top: 0.8 });
    if (i === 0) for (const [rx, ry] of [[0, 0], [pi / 2, 0], [0.4, pi / 2]]) s.hoop(0xf0bf57, BRASS, 0, 1.42, 0, 0.45, 0.06, { rx, ry });
    else if (i === 3) {
      s.drum(0x33291f, IRON, 0, 0.9, 0, 0.16, 0.7);
      lantern[3](s, 0, 2.1, 0);
      s.drum(0x33291f, IRON, 0, 2.05, 0, 0.32, 0.18, { top: 0.1, sides: 6 });
    } else s.turned('urn', [[0, 0], [0.18, 0], [0.12, 0.12], [0.34, 0.34], [0.46, 0.62], [0.5, 0.64], [0.4, 0.6], [0, 0.5]], i === 4 ? 0x2f7f7c : c, i === 4 ? GLAZE : STONE, 0, 0.9, 0, 1, 1, 18);
    if (i === 2 || i === 4)
      for (let k = 0; k < (lod ? 4 : 10); k++)
        f.card(a.bloom, vec(0.18 * cos(k * 2.4), 1.42, 0.18 * sin(k * 2.4)), vec(cos(k * 2.4), 0.4, sin(k * 2.4)), UP, 0.85, 0.7, 0xffffff, { anchor: 0.5, normal: UP, sway: 0.5, low: 0.6 });
  }
}
// 橫跨街道的彩旗與燈串。兩端繫在行道樹間的高桿上。
export const SPAN = 15.4;
export function festoon(s, f, lod, i) {
  const a = accents[i],
    line = (t, y, sag) => [SPAN * (2 * t - 1), y - sag * 4 * t * (1 - t), 0];
  for (const x of [-1, 1]) {
    s.drum(stoneTone[i], STONE, x * SPAN, 0, 0, 0.27, 0.42, { sides: 8 });
    s.drum(i === 2 ? timberTone : ironTone, i === 2 ? TIMBER : IRON, x * SPAN, 0.42, 0, 0.09, 7.9, { top: 0.6, sides: 8 });
    s.orb(a.metal, BRASS, x * SPAN, 8.42, 0, 0.13);
    s.flag(a.cloth, CLOTH, [[x * SPAN, 8.1, 0.05], [x * SPAN, 8.1, 0.05 + 1.1], [x * SPAN, 7.75, 0.82], [x * SPAN, 7.4, 1.15], [x * SPAN, 7.4, 0.05]]);
  }
  const n = lod === 2 ? 14 : 28;
  for (let k = 0; k < n; k++) {
    const p = line(k / n, 8.1, 1.75),
      q = line((k + 1) / n, 8.1, 1.75),
      u = line(k / n, 7.75, 2.5),
      w = line((k + 1) / n, 7.75, 2.5);
    s.rod(0x3a332c, CLOTH, p, q, 0.014, 0.014, 4);
    if (lod < 2) s.rod(0x3a332c, CLOTH, u, w, 0.012, 0.012, 4);
    const x = (p[0] + q[0]) / 2,
      y = (p[1] + q[1]) / 2;
    s.flag([a.cloth, a.trim, a.metal, a.trim][k % 4], CLOTH, [[p[0] + 0.1, p[1] - 0.02, 0], [q[0] - 0.1, q[1] - 0.02, 0], [x, y - (lod === 2 ? 1.2 : 0.62), 0.07]]);
    if (lod < 2) s.orb([0xffd88a, 0xffe9bd][k % 2], FLAME, u[0], u[1] - 0.1, 0, 0.085, 0.11, 0.085);
  }
}
// 十字路口的地標，坐在圓形花台中央。
export function landmark(s, f, lod, i) {
  const c = stoneTone[i],
    a = accents[i],
    pale = new T.Color(c).multiplyScalar(1.12);
  s.drum(c, STONE, 0, 0, 0, 5.6, 0.17, { sides: 40 });
  s.drum(pale, STONE, 0, 0.17, 0, 5.15, 0.17, { sides: 40 });
  if (i !== 1) {
    s.hoop(c, STONE, 0, 0.5, 0, 4.4, 0.05, { rx: pi / 2, sides: 40 });
    s.drum(0x35281b, TIMBER, 0, 0.34, 0, 4.4, 0.12, { sides: 40 });
    const r = random(91 + i),
      n = [330, 120, 40][lod];
    for (let k = 0; k < n; k++) {
      const p = k * 2.39996,
        q = 2.1 + 2.15 * Math.sqrt((k + 0.5) / n),
        ringed = Math.floor((q - 2.1) / 0.72),
        h = [0.95, 0.72, 0.52][Math.min(2, ringed)] * (0.85 + 0.3 * r()) * (lod === 2 ? 1.6 : 1);
      f.card([cells.spike, a.bloom, a.low][Math.min(2, ringed)], vec(q * cos(p), 0.42, q * sin(p)), vec(cos(p + r() * 2), 0.35, sin(p + r() * 2)), UP, h * 1.4, h, 0xffffff, { anchor: 0.5, normal: vec(cos(p) * 0.3, 1, sin(p) * 0.3).normalize(), low: 0.5, top: 1.1, sway: 0.35 });
    }
  }
  if (i === 0) {
    s.drum(pale, STONE, 0, 0.34, 0, 1.9, 0.5, { sides: 10 });
    s.drum(c, STONE, 0, 0.84, 0, 1.25, 1.6, { sides: 10, top: 0.78 });
    s.drum(pale, STONE, 0, 2.44, 0, 1.25, 0.2, { sides: 10 });
    s.drum(0xd9a441, BRASS, 0, 2.64, 0, 0.42, 0.8, { top: 0.45 });
    for (const [rx, ry, R, w] of [[0, 0, 2.05, 0.05], [pi / 2, 0, 2, 0.045], [0, pi / 2, 2, 0.04], [0.42, 0.8, 1.85, 0.055], [1.1, -0.4, 1.7, 0.03]]) s.hoop(0xf0bf57, BRASS, 0, 5.2, 0, R, w, { rx, ry, sides: 56 });
    s.orb(0xffcf62, BRASS, 0, 5.2, 0, 0.6);
    s.rod(0xd9a441, BRASS, [-1.45, 3.1, 0], [1.45, 7.3, 0], 0.045, 0.045, 6);
    if (lod < 2)
      for (let k = 0; k < 5; k++) {
        const t = k * 1.257;
        s.orb([0xe8e6dc, 0x4fa0b0, 0x5f9b56, 0xd0502c, 0xb98050][k], GLAZE, 1.8 * cos(t), 5.2 + 0.75 * sin(t), 1.55 * sin(t), 0.17);
      }
  } else if (i === 1) {
    const basin = (y, R, h) => {
      s.turned('basin', [[0, 0], [0.3, 0], [0.55, 0.3], [0.94, 0.72], [1, 0.8], [1, 1], [0.92, 1], [0.86, 0.78], [0, 0.7]], pale, STONE, 0, y, 0, R, h, 36);
      s.hoop(0x4f9d95, BRASS, 0, y + h * 0.95, 0, R, 0.02, { rx: pi / 2, sides: 40 });
    };
    s.hoop(c, STONE, 0, 0.45, 0, 4.55, 0.07, { rx: pi / 2, sides: 44 });
    s.drum(0x2b5a63, STONE, 0, 0.34, 0, 4.5, 0.04, { sides: 40 });
    s.drum(c, STONE, 0, 0.34, 0, 0.75, 1.5, { sides: 10, top: 0.8 });
    basin(1.5, 2.35, 0.62);
    s.drum(c, STONE, 0, 2, 0, 0.42, 1.45, { sides: 10, top: 0.8 });
    basin(3.15, 1.3, 0.46);
    s.drum(0x4f9d95, BRASS, 0, 3.5, 0, 0.2, 0.75, { top: 0.5 });
    s.orb(0x5fb3a6, BRASS, 0, 4.4, 0, 0.26);
    for (let k = 0; k < 9; k++) f.card(cells.lily, vec(3.5 * cos(k * 0.7), 0.605, 3.5 * sin(k * 0.7)), UP, vec(cos(k), 0, sin(k)), 1.5, 1.5, 0xffffff, { normal: UP });
  } else if (i === 2) {
    // 圍著老椴樹的環形木座。
    s.drum(0x35281b, TIMBER, 0, 0.34, 0, 2, 0.4, { sides: 20 });
    s.hoop(0xa8733f, TIMBER, 0, 0.8, 0, 1.95, 0.12, { rx: pi / 2, sides: 32 });
    const big = { put: s.put.bind(s) };
    const grown = Object.create(s),
      scale = 1.55;
    grown.put = (g, color, fin, m) => big.put(g, color, fin, new T.Matrix4().makeTranslation(0, 0.6, 0).multiply(new T.Matrix4().makeScale(scale, scale, scale)).multiply(m));
    const leaves = {
      card: (cell, at, face, up, w, h, ...rest) => f.card(cell, at.multiplyScalar(scale).add(vec(0, 0.6, 0)), face, up, w * scale, h * scale, ...rest),
    };
    tree(grown, leaves, lod, 2, 0);
  } else if (i === 3) {
    s.drum(0x8f6a58, STONE, 0, 0.34, 0, 1.9, 0.7, { sides: 6 });
    s.drum(0xa67a62, STONE, 0, 1.04, 0, 1.3, 2.5, { sides: 6, top: 0.72 });
    for (let k = 0; k < 6; k++) {
      const p = (k * tau) / 6 + pi / 6;
      s.box(0xff8a2a, FLAME, 1.0 * cos(p), 2.1, 1.0 * sin(p), 0.06, 1.1, 0.36, -p);
      s.rod(0x2b2422, IRON, [0.95 * cos(p), 3.4, 0.95 * sin(p)], [1.55 * cos(p), 4, 1.55 * sin(p)], 0.06, 0.05, 6);
      lantern[3](s, 1.55 * cos(p), 3.98, 1.55 * sin(p));
    }
    s.turned('bowl', [[0, 0], [0.2, 0.02], [0.44, 0.2], [0.56, 0.44], [0.6, 0.46], [0.52, 0.44], [0.4, 0.3], [0, 0.26]], 0x33291f, IRON, 0, 3.5, 0, 2.3, 1.9, 24);
    s.hoop(0xe09a4c, BRASS, 0, 4.36, 0, 1.36, 0.05, { rx: pi / 2 });
    for (let k = 0; k < 13; k++) {
      const p = k * 2.4,
        q = 0.85 * Math.sqrt(k / 13);
      s.drum([0xffb13d, 0xff7a1e, 0xffd36b][k % 3], FLAME, q * cos(p), 4.1, q * sin(p), 0.34 - 0.012 * k, 1.75 - 1.1 * q + 0.2 * (k % 3), { top: 0.02, sides: 7 });
    }
  } else {
    const r = random(9);
    let y = 0.34;
    for (let k = 0; k < 6; k++) {
      const R = 1.75 - k * 0.24,
        h = 0.62 - k * 0.035;
      s.drum([0xb98e68, 0xd3ab80, 0xa5744c][k % 3], STONE, 0.1 * (r() - 0.5), y, 0.1 * (r() - 0.5), R, h, { sides: 9, ry: r() * 2, top: 0.9 });
      if (k < 5 && lod < 2)
        for (let j = 0; j < 7; j++) {
          const p = j * 0.9 + k;
          f.card(j % 3 ? cells.white : cells.grass, vec((R - 0.13) * cos(p), y + h, (R - 0.13) * sin(p)), vec(cos(p), 0.4, sin(p)), UP, 0.7, 0.5, 0xffffff, { anchor: 0.5, normal: UP, sway: 0.3, low: 0.6 });
        }
      y += h;
    }
    s.turned('jar', [[0, 0], [0.2, 0], [0.34, 0.12], [0.44, 0.38], [0.42, 0.62], [0.28, 0.86], [0.2, 0.93], [0.24, 1], [0.2, 1], [0.15, 0.9], [0, 0.88]], 0x2f7f7c, GLAZE, 0, y, 0, 1.9, 2, 26);
    s.hoop(0xf0c98b, GLAZE, 0, y + 1, 0, 0.83, 0.05, { rx: pi / 2 });
  }
}
// 轉角房屋的爬藤山牆。寬、高以單位計，放置時縮放。
export function ivyWall(s, f, lod, i, variant) {
  const r = random(300 + variant * 11 + i),
    n = [250, 90, 26][lod],
    size = [0.17, 0.27, 0.48][lod];
  for (let k = 0; k < n; k++) {
    const x = r() - 0.5,
      edge = 0.4 + 0.5 * Math.abs(sin(x * 7 + variant * 2)) + 0.12 * sin(x * 23),
      y = Math.pow(r(), 1.25) * edge;
    const tone = new T.Color([0x6f9440, 0x93b356, 0x557a35, i === 3 ? 0xd4572c : 0xb0c46a][Math.floor(r() * 4)]).multiplyScalar(0.72 + 0.42 * y);
    f.card(cells.ivy, vec(x, y, 0.02 + 0.012 * r()), vec((r() - 0.5) * 0.7, (r() - 0.3) * 0.7, 1), UP, size * (0.75 + 0.5 * r()), size * (0.75 + 0.5 * r()), tone, { normal: vec(x * 0.5, 0.45, 1).normalize(), turn: r() * tau });
    if (k % 9 === 0 && lod < 2) f.card(accents[i].bloom === cells.gold ? cells.white : cells.blossom, vec(x, y, 0.035), vec(0, 0.2, 1), UP, size * 0.6, size * 0.6, i === 1 ? 0xc9c2ff : 0xffc7d8, { normal: vec(0, 0.4, 1).normalize(), turn: r() * tau });
  }
}
