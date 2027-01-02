// 瑪拉四把限定武器的外形。柄尾在原點、刃朝 +Y、刃口朝 ±Z，掛到共用骨架的掌心。
import { WEAPON_PRESETS } from '../../shared/avatar/weapon-profiles.js';
import { T, Batch, ball, canvas, iron, matte, metal, round, wood } from './kit.js';
import { brass, bronze } from './artisan.js';

const { sin, cos, PI, abs, hypot } = Math;
// 一圈截面沿著刀身疊上去。rows 每列是 [高, 半寬, 半厚, 往刃口偏多少]，ring 是截面的形狀。
function loft(rows, ring) {
  const at = [],
    uv = [],
    index = [],
    n = ring.length;
  rows.forEach(([y, w, d, off = 0]) => {
    for (let i = 0; i <= n; i++) {
      const [a, b] = ring[i % n];
      at.push(b * d, y, off + a * w);
      uv.push(a * 0.5 + 0.5 + (b < 0 ? 1 : 0), y * 2.4);
    }
  });
  for (let r = 0; r + 1 < rows.length; r++)
    for (let i = 0; i < n; i++) {
      const p = r * (n + 1) + i;
      index.push(p, p + n + 1, p + 1, p + 1, p + n + 1, p + n + 2);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}
// 兩面開鋒、中間一道血槽；單純的菱形；厚重的平脊。
const fuller = [[1, 0], [0.42, 0.9], [0.2, 0.55], [-0.2, 0.55], [-0.42, 0.9], [-1, 0], [-0.42, -0.9], [-0.2, -0.55], [0.2, -0.55], [0.42, -0.9]],
  diamond = [[1, 0], [0, 1], [-1, 0], [0, -1]],
  slab = [[1, 0], [0.72, 1], [-0.72, 1], [-1, 0], [-0.72, -1], [0.72, -1]];
const add = (root, geo, mat, x = 0, y = 0, z = 0) => {
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  root.add(m);
  return m;
};
const steel = (color, map, roughness = 0.26, metalness = 0.9) => new T.MeshStandardMaterial({ color, map, roughness, metalness });
// 疊鋼的水波紋：一層一層的鋼被錘彎，磨平以後露出來。
const damascus = () =>
  canvas(256, (c, n) => {
    const d = c.createImageData(n, n),
      k = (2 * PI) / n;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const u = x * k,
          v = y * k,
          bend = 1.6 * sin(v * 2 + 1.3 * sin(u)) + 0.9 * sin(v * 5 + 2 * u) + 0.6 * sin(u * 3 - v * 3),
          t = 0.5 + 0.5 * sin(u * 7 + bend * 2.1),
          s = 150 + 88 * t * t * (3 - 2 * t),
          i = (y * n + x) * 4;
        d.data.set([s, s + 3, s + 8, 255], i);
      }
    c.putImageData(d, 0, 0);
  });
// 摔碎的白瓷用金漆接回去。
const mended = () =>
  canvas(256, (c, n) => {
    c.fillStyle = '#f1f0ea';
    c.fillRect(0, 0, n, n);
    c.lineJoin = 'round';
    for (const [w, col] of [[7, '#c9a24a'], [3, '#f3d98a']]) {
      c.strokeStyle = col;
      c.lineWidth = w;
      for (const path of [[[0, 40], [70, 66], [120, 20], [190, 74], [256, 40]], [[0, 170], [58, 140], [110, 196], [180, 150], [256, 170]], [[70, 66], [58, 140]], [[190, 74], [180, 150]], [[110, 196], [128, 256]], [[120, 20], [128, 0]]]) {
        c.beginPath();
        path.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y));
        c.stroke();
      }
    }
  });
// 握把：一圈圈皮繩，上下各一道箍。
function grip(b, from, to, r, dark, light, band = brass) {
  const n = Math.round((to - from) / 0.014);
  for (let i = 0; i < n; i++) b.add(round, matte, i % 2 ? dark : light, 0, from + ((i + 0.5) * (to - from)) / n, 0, r, 0.0145, r * 1.18);
  for (const y of [from, to]) b.add(round, bronze, band, 0, y, 0, r * 1.18, 0.014, r * 1.38);
}

const shapes = {
  // 護手是五支交疊的梭子，各嵌一色。
  sword(root, b) {
    const skin = damascus();
    add(root, loft([[0.2, 0.0265, 0.0062], [0.5, 0.0255, 0.0058], [0.86, 0.0235, 0.005], [1.06, 0.0205, 0.0042], [1.13, 0.013, 0.0034], [1.18, 0.0004, 0.0008]], fuller), steel(0xdfe5ea, skin));
    grip(b, 0.045, 0.165, 0.0125, 0x1d2740, 0x2b3960);
    b.add(ball, bronze, brass, 0, 0.026, 0, 0.018, 0.022, 0.022);
    [0xf1eee4, 0x4f8f5a, 0x2b5f8c, 0xc2452f, 0xd9a441].forEach((c, i) => {
      const s = i - 2,
        z = s * 0.036,
        y = 0.187 + abs(s) * 0.007;
      b.add(ball, bronze, brass, 0, y, z, 0.0135, 0.011, 0.027);
      b.add(ball, matte, c, 0.0125, y, z, 0.004, 0.005, 0.013);
      b.add(ball, matte, c, -0.0125, y, z, 0.004, 0.005, 0.013);
    });
  },
  // 一整塊黑鐵，刃口鑲著塔爾貢身上那片白岩。
  great(root, b) {
    const rows = [[0.3, 0.05, 0.013], [0.34, 0.066, 0.0145], [0.9, 0.069, 0.0135], [1.4, 0.066, 0.012], [1.52, 0.05, 0.01], [1.6, 0.012, 0.006]];
    add(root, loft(rows, slab), steel(0x4a4f57, damascus(), 0.44, 0.82));
    // 白岩的刃緣敲得凹凸不平。
    for (const s of [-1, 1]) {
      const edge = [];
      for (let i = 0; i <= 12; i++) {
        const y = 0.37 + i * 0.094,
          chip = 0.004 * sin(i * 2.7 + s) + 0.003 * sin(i * 5.1);
        edge.push([y, 0.009 + chip, 0.0075, s * (0.071 - (i > 10 ? (i - 10) * 0.012 : 0))]);
      }
      add(root, loft(edge, diamond), new T.MeshStandardMaterial({ color: 0xe4ddcf, roughness: 0.72, metalness: 0.02 }));
    }
    b.add(round, wood, 0x6b4427, 0, 0.16, 0, 0.0165, 0.27, 0.0195);
    for (const y of [0.05, 0.12, 0.2, 0.27]) b.add(round, bronze, brass, 0, y, 0, 0.0195, 0.014, 0.0225);
    b.add(round, metal, iron, 0, 0.02, 0, 0.026, 0.036, 0.03);
    b.add(ball, metal, iron, 0, 0.302, 0, 0.022, 0.024, 0.112);
    for (const s of [-1, 1]) b.add(ball, bronze, brass, 0, 0.302, s * 0.106, 0.016, 0.018, 0.016);
  },
  // 長柄上一彎月牙，碎瓷用金漆接回來，背後留一支倒鉤。
  harpoon(root, b) {
    const glaze = new T.MeshStandardMaterial({ map: mended(), roughness: 0.2, metalness: 0.08 }),
      moon = [];
    // 月牙沿弧線走，兩端收尖。
    const arc = (r, a, fat, y0, z0, from, to, n = 18) => {
      const at = [],
        uv = [],
        index = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n,
          q = from + (to - from) * t,
          w = fat * sin(PI * Math.min(1, 0.06 + t * 0.94)) ** 0.8 + 0.001;
        for (const [k, d] of [[-0.6, 0], [0, 1], [1, 0], [0, -1], [-0.6, 0]]) {
          at.push(d * 0.0075, y0 + (r + k * w) * sin(q), z0 + (r + k * w) * cos(q) * a);
          uv.push(k * 0.5 + 0.5, t * 1.6);
        }
      }
      for (let i = 0; i < n; i++)
        for (let j = 0; j < 4; j++) {
          const p = i * 5 + j;
          a > 0 ? index.push(p, p + 1, p + 5, p + 1, p + 6, p + 5) : index.push(p, p + 5, p + 1, p + 1, p + 5, p + 6);
        }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(index);
      const flat = g.toNonIndexed();
      flat.computeVertexNormals();
      return flat;
    };
    moon.push(arc(0.17, 1, 0.052, 1.66, 0.0, -1.18, 1.18), arc(0.1, -1, 0.02, 1.56, 0.0, -0.2, 1.35, 12));
    for (const g of moon) add(root, g, glaze).material.side = T.DoubleSide;
    add(root, loft([[1.76, 0.013, 0.008], [1.82, 0.024, 0.008], [2.05, 0.0006, 0.0008]], diamond), glaze);
    b.add(round, wood, 0x2e4650, 0, 0.88, 0, 0.0145, 1.76, 0.0145);
    b.add(round, metal, iron, 0, 0.03, 0, 0.018, 0.07, 0.018);
    grip(b, 0.54, 0.74, 0.0155, 0x1f3e4a, 0x2e5a68, 0xd9b45c);
    for (const y of [1.5, 1.66, 1.75]) b.add(round, bronze, brass, 0, y, 0, 0.0195, 0.026, 0.0195);
    for (const s of [-1, 1]) b.beam(bronze, brass, [0, 1.66 + s * 0.045, 0.012], [0, 1.66 + s * 0.075, 0.16], 0.009);
  },
  // 細而直的針，護手是兩片往上掠的銀羽。
  rapier(root, b) {
    const silver = steel(0xf2f5fa, null, 0.14, 0.96);
    add(root, loft([[0.19, 0.0105, 0.0052], [0.6, 0.008, 0.0044], [1.05, 0.0052, 0.0032], [1.22, 0.0003, 0.0004]], diamond), silver);
    for (const side of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const lean = 0.35 + i * 0.27,
          len = 0.115 - i * 0.012,
          leaf = add(root, loft([[0, 0.003, 0.0015], [len * 0.45, 0.0105 - i * 0.0008, 0.0024], [len * 0.85, 0.007, 0.0016], [len, 0.0004, 0.0004]], diamond), silver, 0, 0.176, side * 0.008);
        leaf.rotation.x = side * lean;
      }
    grip(b, 0.045, 0.16, 0.0105, 0xc9d1dd, 0xeef2f7, 0xdfe6ee);
    b.add(ball, metal, 0xdfe6ee, 0, 0.176, 0, 0.016, 0.014, 0.024);
    b.add(ball, metal, 0xdfe6ee, 0, 0.028, 0, 0.013, 0.019, 0.013);
  },
};
// long 全長，hold 手握在全長的幾成。sheath 是劍鞘顏色，沒有鞘的直接背在背上。
const fits = {
  sword: { long: 1.18, hold: 0.115, sheath: 0x1b2440, trim: 0xd9a95c, trail: 0x9fdcff },
  great: { long: 1.6, hold: 0.115, bare: true, trail: 0xffd9a0 },
  harpoon: { long: 2.05, hold: 0.31, bare: true, trail: 0xa8f0ff },
  rapier: { long: 1.22, hold: 0.1, sheath: 0xe3e7ee, trim: 0x9fb0c6, trail: 0xe8f3ff },
};
export function shapeOf(key) {
  const root = new T.Group(),
    b = new Batch();
  shapes[key](root, b);
  b.finish(root, false);
  return root;
}
// 換到角色手上。key 是空的就換回隨身佩劍。
export async function equip(avatar, key) {
  if (!key) return avatar.equipWeapon('straight_sword', 'right');
  const f = fits[key],
    holder = await avatar.equipWeapon({ ...WEAPON_PRESETS.straight_sword, id: 'f043_' + key, targetLength: f.long, gripRatio: f.hold, crossguardYaw: 0, role: f.bare ? 'weapon_axe' : 'weapon_sword', sheathColor: f.sheath ?? 0, trimColor: f.trim ?? 0, trailHex: f.trail }, 'right');
  if (!holder) throw Error('weapon ' + key);
  // 掛點、刀尖位置和背上的鞘都沿用共用骨架，只把裡面的劍換掉。
  const seat = holder.children.find((o) => o.children.length),
    old = seat.children[0],
    made = shapeOf(key);
  made.position.copy(old.position);
  seat.remove(old);
  seat.add(made);
  return holder;
}
