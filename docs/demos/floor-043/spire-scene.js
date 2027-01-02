// 孤塔裡面：雙道迴旋梯、三座過橋的機關、一百七十五公尺的營地，還有塔頂圓廳的大門。
// 位置和規則在 spire-plan.js、spire-run.js，這裡只負責畫面。座標和規則同一套：x 向右，z 朝塔門。
import { T, Batch, ball, canvas, iron, lit, matte, metal, pi, post, random, ring, round, stone, tau, wood } from './kit.js';
import { bronze, disk, intarsia, limestone, pavement } from './artisan.js';
import { coffer } from './coffer.js';
import { scenery } from './cull.js';
import { onStage } from './foes.js';
import { step, tower } from './layout.js';
import { underMoon } from './sky.js';
import { COUNT, END, GATE, TOP, inHall, NOOK, RADIUS, SPAN, bridges, breaks, caches, camp, golden, inward, landing, niches, plateAt, relic, riseAt, stairAt, state as progress, twins, crank, waystone, barAt, beat } from './spire-plan.js';

const { sin, cos, min, max, abs, hypot, atan2, exp } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)),
  smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
const Y = new T.Vector3(0, 1, 0),
  HEWN = [0xcdb08c, 0xc0a27d, 0xd6bb98, 0xb6967a, 0xc8a983],
  DARK = 0x5a4a40,
  GOLD = 0xd9a457,
  BRASS = 0xecaf62,
  WARM = 0xffc887;
const WALL = 57.4,
  CEIL = 281;
const SLATE = [0x4d4b4c, 0x575355, 0x434245, 0x605a59],
  hexagon = new T.CylinderGeometry(1, 1, 1, 6);
const cut = (side, j) => breaks.some((b) => b.side === side && j > b.from && j < b.to);

function walls(b, root) {
  // 一圈石牆，塔門那一面從地面往上留出門洞。
  const arc = Math.asin(14.6 / WALL);
  for (const [low, high, gap] of [[-0.2, 36, arc], [36, CEIL, 0]]) {
    const m = new T.Mesh(new T.CylinderGeometry(WALL, WALL, high - low, 144, 1, true, gap, tau - 2 * gap), inner);
    m.position.y = (low + high) / 2;
    m.receiveShadow = true;
    root.add(m);
  }
  // 門洞的側壁和拱楣，通到外面的兩扇大門。
  for (const s of [-1, 1]) {
    b.b(limestone, HEWN[0], s * 15.5, 17, 59.4, 2.4, 34, 6.4);
    b.b(bronze, GOLD, s * 14.2, 17, 56.6, 0.5, 34, 0.7);
  }
  b.b(limestone, HEWN[2], 0, 35.6, 59.2, 33.4, 3.4, 6.6);
  b.b(bronze, GOLD, 0, 33.7, 56.4, 29, 0.6, 0.8);
  const n = 24;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * tau,
      s = sin(a),
      c = cos(a),
      base = abs(atan2(s, c)) < 0.34 ? 38 : 0;
    // 壁柱一路頂到塔頂，每隔一層有一圈銅箍。
    b.b(limestone, HEWN[i % 5], s * 56.7, (base + CEIL) / 2, c * 56.7, 2.7, CEIL - base, 2, a);
    b.b(limestone, HEWN[(i + 2) % 5], s * 55.8, (base + CEIL) / 2, c * 55.8, 1.2, CEIL - base, 1.4, a);
    for (let y = base + 6; y < CEIL; y += 21.19) {
      b.b(limestone, HEWN[2], s * 56, y, c * 56, 3.7, 1.1, 3, a);
      b.b(bronze, GOLD, s * 55.2, y + 0.72, c * 55.2, 2.6, 0.24, 2.2, a);
    }
    // 兩根壁柱之間：高窗和壁龕隔層交錯。
    const t = (i / n) * tau,
      p = sin(t),
      q = cos(t);
    for (let k = 0; k < 9; k++) {
      const y = 14 + k * 42.375 + (i % 2) * 21.19;
      if (y > CEIL - 14 || (y < 44 && abs(atan2(p, q)) < 0.4)) continue;
      const open = (i + k) % 3 !== 1;
      b.b(limestone, HEWN[4], p * 57.1, y, q * 57.1, 4.9, 14.6, 0.9, t);
      b.b(open ? pane : matte, open ? 0xffffff : 0x3a2e2a, p * 56.62, y, q * 56.62, 3, 11.4, 0.16, t);
      b.add(round, open ? pane : matte, open ? 0xffffff : 0x3a2e2a, p * 56.62, y + 5.7, q * 56.62, 1.5, 0.16, 1.5, t, pi / 2);
      if (open) for (const u of [-0.75, 0, 0.75]) b.b(metal, iron, p * 56.5 + q * u, y + 0.5, q * 56.5 - p * u, 0.12, 12.4, 0.12, t);
      if (open) for (const h of [-3, 0.4, 3.8]) b.b(metal, iron, p * 56.5, y + h, q * 56.5, 3, 0.12, 0.12, t);
      b.b(limestone, HEWN[0], p * 56.2, y - 6.6, q * 56.2, 5.4, 0.8, 2.2, t);
    }
  }
  // 每一層的線腳。
  for (const y of [42.4, 84.75, 127.1, 169.5, 211.9, 254.25])
    for (const [h, r, tall, m, c] of [[0, 56.9, 1.5, limestone, HEWN[2]], [0.95, 56.5, 0.3, bronze, GOLD]]) b.add(hoop, m, c, 0, y + h, 0, r, tall, r);
}
function ground(b, root) {
  const slab = new T.Mesh(new T.CylinderGeometry(WALL, WALL, 0.6, 128), pavement);
  slab.position.y = -0.31;
  slab.receiveShadow = true;
  root.add(slab);
  // 門洞裡的地。
  b.b(pavement, 0xc9ae8b, 0, -0.29, 60.5, 29, 0.6, 9);
  b.add(disk, bronze, GOLD, 0, 0.005, 0, 14.4, 0.03, 14.4);
  b.add(disk, intarsia, 0xffffff, 0, 0.02, 0, 13.9, 0.03, 13.9);
  for (const r of [18, 33.4, 47.2]) b.add(ring, bronze, GOLD, 0, 0.004, 0, r, r, 0.5, 0, pi / 2);
  // 五條線由圓心往外，和塔頂的一樣。
  [0xe2b34c, 0x5fa9c9, 0x74a764, 0xcf5b35, 0xb5804f].forEach((c, i) => {
    const a = i * step;
    b.b(bronze, c, sin(a) * 23.8, 0.008, -cos(a) * 23.8, 0.5, 0.03, 18.6, -a);
    b.add(ball, bronze, c, sin(a) * 33.4, 0.06, -cos(a) * 33.4, 0.7, 0.1, 0.7);
  });
  // 塔底的十根列柱，撐著第一圈樓梯。
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) / 10) * tau,
      x = sin(a) * 31,
      z = cos(a) * 31;
    b.add(round, limestone, HEWN[i % 5], x, 9.5, z, 1.15, 19, 1.15);
    b.b(limestone, HEWN[2], x, 0.45, z, 3.3, 0.9, 3.3, a);
    b.add(round, bronze, GOLD, x, 1.1, z, 1.4, 0.4, 1.4);
    b.add(round, limestone, HEWN[0], x, 18.6, z, 1.9, 1, 1.9);
    b.b(limestone, HEWN[2], x, 19.5, z, 4.4, 0.9, 4.4, a);
    b.add(ball, matte, 0xb9a182, x, 21, z, 1.1, 1.3, 1.1);
    sconce(b, sin(a) * 29.7, 4.2, cos(a) * 29.7);
  }
}
// 壁燈：鐵架、銅盤和一團暖光。
function sconce(b, x, y, z, size = 1) {
  b.add(round, bronze, 0x8c6232, x, y - 0.22 * size, z, 0.2 * size, 0.08, 0.2 * size);
  b.add(ball, lit, WARM, x, y, z, 0.13 * size, 0.24 * size, 0.13 * size);
  b.add(ring, metal, iron, x, y + 0.02, z, 0.24 * size, 0.24 * size, 0.6);
}
function stairs(b) {
  const rand = random(4301),
    pitch = (4 * tau * RADIUS) / COUNT;
  for (const side of [1, -1])
    for (let j = 0; j <= END; j++) {
      if (cut(side, j)) continue;
      const s = stairAt(side, j),
        a = s.turn,
        flat = abs(riseAt(j + 1) - riseAt(j - 1)) < 1e-4,
        // 斷口的幾級缺了角。
        torn = breaks.some((o) => o.side === side && min(abs(j - o.from), abs(j - o.to)) < 6 && min(j, END - j) > 8),
        wide = torn ? 6 + 4 * rand() : 10.6,
        off = torn ? (rand() - 0.5) * 2 : 0,
        at = (r, y) => [sin(a) * r, y, cos(a) * r];
      if (s.y > 0.02) {
        b.b(limestone, HEWN[(rand() * 5) | 0], ...at(RADIUS + off, s.y - 0.36), pitch * 1.17, 0.72, wide, a);
        // 銅包的踏緣，踩得發亮。
        if (!flat && !torn) for (const k of [-3.2, 0, 3.2]) b.b(bronze, BRASS, sin(a) * (40 + k) - cos(a) * pitch * 0.5, s.y + 0.006, cos(a) * (40 + k) + sin(a) * pitch * 0.5, 0.07, 0.03, 2.7, a);
        if (!torn) for (const r of [34.75, 45.25]) b.b(limestone, HEWN[2], ...at(r, s.y - 0.42), pitch * 1.17, 1.2, 0.5, a);
      }
      if (torn || s.y < 0.3) continue;
      const next = stairAt(side, j + 4),
        head = (r) => bridges.some((o, k) => abs(j - (k + 1) * 400) < 7) && r < 40;
      if (j % 4 === 0 && j + 4 <= END && !cut(side, j + 4))
        for (const r of [34.75, 45.25]) {
          // 橋頭和營地的扶手讓開。
          if (head(r) || (side > 0 && r > 40 && j > 832 && j < 878) || (r > 40 && side < 0 && j > END - 12)) continue;
          const p = at(r, s.y),
            q = [sin(next.turn) * r, next.y, cos(next.turn) * r];
          b.add(post, metal, 0x5b4030, p[0], s.y + 0.6, p[2], 0.055, 1.2, 0.055);
          if (j % 16 === 0) (b.b(limestone, HEWN[0], p[0], s.y + 0.55, p[2], 0.5, 1.36, 0.5, a), b.add(ball, bronze, GOLD, p[0], s.y + 1.38, p[2], 0.2, 0.2, 0.2));
          b.beam(bronze, BRASS, [p[0], p[1] + 1.16, p[2]], [q[0], q[1] + 1.16, q[2]], 0.11);
          b.beam(metal, 0x6f4e35, [p[0], p[1] + 0.62, p[2]], [q[0], q[1] + 0.62, q[2]], 0.05);
        }
      // 每二十級一根石牛腿，從塔壁伸過來托住。
      if (j % 20 === 10 && s.y > 4) {
        b.beam(limestone, HEWN[1], at(57.2, s.y - 6.4), at(43.4, s.y - 1), 1.3, 1.5);
        b.b(limestone, HEWN[3], ...at(51, s.y - 1.05), 1.3, 0.9, 12.4, a);
        b.add(ball, bronze, GOLD, ...at(43.6, s.y - 1.5), 0.4, 0.4, 0.4);
      }
      if (j % 40 === 20) sconce(b, ...at(45.25, s.y + 2.1), 1.25), b.add(post, metal, iron, ...at(45.25, s.y + 1.3), 0.05, 1.6, 0.05);
    }
  // 斷口掉下去的碎塊卡在邊上。
  for (const o of breaks)
    for (const [j, way] of [[o.from, 1], [o.to, -1]]) {
      if (j <= 26 && o.side < 0) continue;
      if (j >= END) continue;
      for (let k = 0; k < 7; k++) {
        const s = stairAt(o.side, j + way * (0.5 + k * 0.6 * rand()), 36 + 8 * rand());
        b.b(limestone, HEWN[k % 5], s.u, s.y - 0.5 + 0.2 * rand(), s.v, 0.5 + rand(), 0.4 + 0.5 * rand(), 0.6 + rand(), rand() * 6, rand() * 0.6, rand() * 0.6);
      }
      // 橫一根木頭，掛著警示的紅布。
      const p = stairAt(o.side, j - way * 1.4, 35.4),
        q = stairAt(o.side, j - way * 1.4, 44.6);
      b.beam(wood, 0x7d5a3a, [p.u, p.y + 0.95, p.v], [q.u, q.y + 0.95, q.v], 0.16);
      for (const e of [p, q]) b.b(wood, 0x6a4a30, e.u, e.y + 0.5, e.v, 0.16, 1.1, 0.16);
      for (let k = 1; k < 6; k++) b.b(matte, 0xa83232, p.u + ((q.u - p.u) * k) / 6, p.y + 0.7, p.v + ((q.v - p.v) * k) / 6, 0.05, 0.42, 0.3, stairAt(o.side, j).turn);
    }
}
function bridgework(b, o, k) {
  const { y, run } = o,
    half = run / 2,
    openings = [...o.nooks.map((n) => [n.side, n.u - 1.15, n.u + 1.15]), ...(o.ledge ? [[o.ledge.side, o.ledge.u - o.ledge.half, o.ledge.u + o.ledge.half]] : []), ...(o.plank ? [[o.plank.side, o.plank.to - 2.1, o.plank.to]] : [])],
    rand = random(90 + k);
  // 橋面：兩側石板，機關那一段是銅板和導軌。
  for (let x = -34; x < 35; x += 2) {
    const mid = abs(x + 1) < half + 2.4;
    for (const z of [-2.27, 0, 2.27]) b.b(mid ? bronze : pavement, mid ? [0x9a6f43, 0x87603a, 0xa57a4c][(rand() * 3) | 0] : HEWN[(rand() * 5) | 0], x + 1, y - 0.2, z, 1.96, 0.4, 2.24);
    if (mid) for (const z of [-3.05, -1.15, 1.15, 3.05]) b.add(ball, metal, 0x6d5238, x + 1, y + 0.005, z, 0.06, 0.03, 0.06);
  }
  b.b(limestone, HEWN[1], 0, y - 1.05, 0, 70, 1.3, 5.6);
  for (const s of [-1, 1]) {
    b.b(limestone, HEWN[2], 0, y - 0.55, s * 3.45, 70, 0.9, 0.5);
    b.b(bronze, GOLD, 0, y - 0.06, s * 3.6, 70, 0.12, 0.2);
    // 橋下的弧肋。
    for (let i = 0; i < 14; i++) {
      const at = (t) => [(-1 + 2 * t) * 34, y - 1.7 - 8.4 * (2 * t - 1) ** 2, s * 2];
      b.beam(metal, DARK, at(i / 14), at((i + 1) / 14), 0.55);
      const p = at((i + 0.5) / 14);
      b.b(metal, DARK, p[0], (p[1] + y - 1.6) / 2, p[2], 0.22, max(0.1, y - 1.6 - p[1]), 0.22);
    }
    for (let x = -34.5; x < 34.4; x += 1.5) {
      const shut = (a) => !openings.some(([side, from, to]) => side === s && a > from && a < to);
      if (!shut(x + 0.75) || !shut(x) || !shut(x + 1.5)) continue;
      b.b(bronze, BRASS, x + 0.75, y + 1.16, s * 3.4, 1.5, 0.12, 0.16);
      b.b(metal, 0x6f4e35, x + 0.75, y + 0.6, s * 3.4, 1.5, 0.05, 0.05);
      b.add(post, metal, 0x5b4030, x, y + 0.58, s * 3.4, 0.05, 1.16, 0.05);
    }
    for (const x of [-34.6, 34.6]) (b.b(limestone, HEWN[0], x, y + 1.1, s * 3.4, 0.9, 2.6, 0.9), b.add(ball, bronze, GOLD, x, y + 2.6, s * 3.4, 0.4, 0.4, 0.4), sconce(b, x, y + 3.4, s * 3.4, 1.6));
  }
  const bay = (u0, u1, side, out, broken) => {
    const mid = (u0 + u1) / 2,
      w = u1 - u0,
      z = side * (3.4 + out / 2);
    b.b(pavement, HEWN[3], mid, y - 0.2, z, w, 0.4, out + 0.1);
    b.beam(limestone, HEWN[1], [mid, y - 0.4, side * (3.3 + out)], [mid, y - 2.6, side * 3], 0.7, w * 0.7);
    if (broken) {
      for (let i = 0; i < 7; i++) b.b(pavement, HEWN[i % 5], u0 + rand() * w, y - 0.24, side * (3.4 + out + 0.1 * rand()), 0.7 + 0.6 * rand(), 0.36, 0.3 + 0.4 * rand(), rand() - 0.5);
      return;
    }
    for (const x of [u0, u1]) b.b(limestone, HEWN[0], x, y + 0.6, z, 0.34, 1.24, out);
    b.b(limestone, HEWN[0], mid, y + 0.6, side * (3.4 + out), w + 0.34, 1.24, 0.34);
    b.b(bronze, GOLD, mid, y + 1.26, side * (3.4 + out), w + 0.5, 0.1, 0.5);
  };
  for (const n of o.nooks) (bay(n.u - 1.15, n.u + 1.15, n.side, 1.9), sconce(b, n.u, y + 1.7, n.side * 5.3));
  if (o.ledge) bay(o.ledge.u - o.ledge.half, o.ledge.u + o.ledge.half, o.ledge.side, o.ledge.out, true);
  if (o.plank) {
    const { side, from, to } = o.plank;
    b.b(wood, 0x7c5b3b, (from + to) / 2, y - 0.08, side * 4.55, to - from + 0.4, 0.14, 1.05);
    for (let x = from; x <= to; x += 1.6) b.beam(metal, iron, [x, y - 0.1, side * 5], [x, y - 1.3, side * 3.4], 0.1);
    b.b(wood, 0x6d4e32, to - 1, y - 0.07, side * 3.75, 2, 0.13, 0.8);
  }
  // 踏板兩側的刻線，和掃桿的導軌。
  for (const p of plateAt(o)) for (const s of [-1, 1]) b.b(bronze, 0xc5452f, p + s * 0.9, y + 0.012, 0, 0.09, 0.03, 6.3);
  for (const s of [-1, 1]) b.b(metal, 0x3b3331, 0, y + 1.29, s * 3.4, run + 1.6, 0.08, 0.1);
  // 吊配重的鐵架，立在橋外側。
  const g = -o.head * (half + 4.2);
  for (const x of [g - 1.7, g + 1.7]) (b.b(metal, DARK, x, y + 5.6, -5.4, 0.5, 13, 0.5), b.beam(metal, DARK, [x, y - 0.8, -5.4], [x, y - 0.8, -3.2], 0.5));
  b.b(metal, DARK, g, y + 12, -5.4, 4.4, 0.7, 0.8);
  for (const x of [g - 0.9, g + 0.9]) (b.add(round, bronze, GOLD, x, y + 11.4, -5.4, 0.5, 0.2, 0.5, 0, 0, pi / 2), b.beam(metal, iron, [x, y + 11.6, -5.4], [x, y + 11.6, -3.4], 0.08));
}
function encampment(b) {
  const g = niches.turn,
    c = cos(g),
    s = sin(g),
    at = (x, y, r) => [x * c + r * s, 175 + y, -x * s + r * c],
    box = (m, col, x, y, r, w, h, d, a = 0, rx = 0, rz = 0) => b.b(m, col, ...at(x, y, r), w, h, d, g + a, rx, rz);
  box(pavement, HEWN[1], 0, -0.36, 50.6, 27, 0.72, 13);
  box(limestone, HEWN[3], 0, -1.5, 51.4, 25, 1.6, 11);
  for (const x of [-11, 0, 11]) b.beam(limestone, HEWN[1], at(x, -9, 57), at(x, -1.6, 46.4), 1.6);
  // 兩側的矮牆和掛在上面的布。
  for (const x of [-13.2, 13.2]) (box(limestone, HEWN[0], x, 1.3, 51.6, 0.8, 2.7, 11), box(bronze, GOLD, x, 2.72, 51.6, 1.1, 0.16, 11.2));
  // 兩頂帳篷。
  for (const [x, col] of [[-9.4, 0x9b4a3a], [8.8, 0x5b7186]]) {
    for (const k of [-1, 1]) box(cloth, col, x + k * 1.05, 1.2, 54.2, 0.06, 2.9, 3.6, 0, 0, k * 0.72);
    box(wood, 0x6b4a30, x, 2.36, 54.2, 0.1, 0.1, 4);
    box(matte, 0xcab795, x, 0.13, 54.2, 1.3, 0.24, 3);
    box(matte, 0xe6dcc6, x, 0.3, 55.3, 0.8, 0.18, 0.5);
  }
  // 桌上攤著塔的剖面圖。
  box(wood, 0x7b5a39, 5.6, 0.86, 48.6, 2.3, 0.1, 1.2);
  for (const [x, r] of [[4.6, 48.1], [6.6, 48.1], [4.6, 49.1], [6.6, 49.1]]) box(wood, 0x5d432c, x, 0.42, r, 0.12, 0.84, 0.12);
  box(matte, 0xe9ddc0, 5.6, 0.92, 48.6, 1.5, 0.02, 0.86, 0.1);
  // 木箱、水桶、晾著的繃帶和磨刀石。
  for (const [x, r, k] of [[-12, 48.6, 1], [-11.9, 50, 0.8], [-12, 48.9, 0.7], [11.8, 49.2, 1], [11.6, 50.5, 0.9]]) box(wood, [0x7a5a3a, 0x6a4c30][(k * 10) & 1], x, k === 0.7 ? 1.36 : k / 2, r, k, k, k, k * 3);
  for (const x of [-5.2, -4.4]) b.add(round, wood, 0x74563a, ...at(x, 0.45, 55.6), 0.38, 0.9, 0.38);
  // 掛著攻略組旗幟的長桿。
  for (const x of [-6, 6]) (b.add(post, wood, 0x5d432c, ...at(x, 2.7, 56.1), 0.07, 5.4, 0.07), box(cloth, x < 0 ? 0x8c2f2f : 0x2f4a72, x, 4, 56, 1.5, 2.4, 0.05), box(bronze, GOLD, x, 5.3, 56, 1.8, 0.1, 0.1));
  for (const x of [-12.9, -4, 4, 12.9]) sconce(b, ...at(x, 3.1, 46.2), 1.3), b.add(post, metal, iron, ...at(x, 1.5, 46.2), 0.06, 3, 0.06);
  // 火盆。
  b.add(round, bronze, 0x7d5630, ...at(0, 0.42, 50.4), 0.86, 0.3, 0.86);
  for (let i = 0; i < 6; i++) b.add(post, wood, 0x3d2a20, ...at(0.3 * sin(i), 0.62, 50.4 + 0.3 * cos(i)), 0.08, 0.9, 0.08, i, 1.1);
  for (let i = 0; i < 3; i++) b.beam(metal, iron, at(0.8 * sin(i * 2.1), 0, 50.4 + 0.8 * cos(i * 2.1)), at(0.5 * sin(i * 2.1), 0.5, 50.4 + 0.5 * cos(i * 2.1)), 0.08);
}
function summit(b) {
  // 樓梯盡頭往外接一段平台，大門開在南面的塔壁上。門後是牆裡的折返石階，通到天坑的坑沿。
  const face = 56,
    mid = (landing.from + face) / 2;
  b.b(pavement, HEWN[0], 0, GATE - 0.3, mid, 9.4, 0.6, face - landing.from + 1.6);
  b.b(limestone, HEWN[1], 0, GATE - 1.2, mid, 7.6, 1.3, face - landing.from);
  for (const s of [-1, 1]) b.beam(limestone, HEWN[1], [s * 3, GATE - 9, 57], [s * 3, GATE - 1.6, 42], 1.3);
  const rail = (p, q) => {
    b.beam(bronze, BRASS, [p[0], GATE + 1.16, p[1]], [q[0], GATE + 1.16, q[1]], 0.14, 0.18);
    const n = Math.round(hypot(q[0] - p[0], q[1] - p[1]) / 1.55);
    for (let i = 0; i <= n; i++) b.add(post, metal, 0x5b4030, p[0] + ((q[0] - p[0]) * i) / n, GATE + 0.58, p[1] + ((q[1] - p[1]) * i) / n, 0.055, 1.16, 0.055);
  };
  rail([4.6, 34.9], [4.6, face - 1]);
  rail([-4.6, 46.2], [-4.6, face - 1]);
  rail([0.4, 34.9], [4.6, 34.9]);
  for (const s of [-1, 1]) {
    // 門框。
    b.b(limestone, HEWN[2], s * 3.1, GATE + 4, face, 1.2, 8, 2.8);
    b.b(bronze, GOLD, s * 2.56, GATE + 3.9, face - 1.3, 0.16, 7.8, 0.3);
    sconce(b, s * 3.7, GATE + 3.4, face - 1.7, 2);
  }
  b.b(limestone, HEWN[2], 0, GATE + 8.3, face, 7.8, 1.2, 3);
  b.add(ring, bronze, BRASS, 0, GATE + 8.4, face - 1.55, 0.7, 0.7, 1.6);
  // 頭頂就是坑底的背面：一根根六角岩柱往下垂，正中垂得最低。樓梯上方讓出淨空。
  const rand = random(284);
  for (let j = -22; j <= 22; j++)
    for (let i = -18; i <= 18; i++) {
      const x = (i + (j & 1) * 0.5) * 3.3,
        z = j * 2.858,
        r = hypot(x, z);
      if (r > WALL + 1) continue;
      const long = 1.2 + 3 * rand() + (r < 31 ? 8 * (1 - (r / 31) ** 2) * (0.5 + 0.5 * rand()) : 0);
      b.add(hexagon, limestone, SLATE[(rand() * 4) | 0], x, CEIL + 1 - long / 2, z, 1.88, long, 1.88);
    }
}
const hoop = new T.CylinderGeometry(1, 1, 1, 96, 1, true),
  cloth = new T.MeshStandardMaterial({ roughness: 0.95, side: T.DoubleSide }),
  inner = limestone.clone();
inner.onBeforeCompile = limestone.onBeforeCompile;
inner.customProgramCacheKey = limestone.customProgramCacheKey;
inner.side = T.BackSide;
inner.color.set(0xc3a583);
// 高窗的玻璃：上半截亮，下半截暖。
const pane = new T.MeshBasicMaterial({ color: new T.Color(2.1, 1.75, 1.28) });

// 高窗斜照進來的光柱。
function beams(root) {
  const g = new T.PlaneGeometry(1, 1);
  const m = underMoon({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: 'varying vec2 at;varying float far;void main(){at=uv;vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);far=-p.z;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'varying vec2 at;varying float far;void main(){float e=smoothstep(0.,.3,at.x)*smoothstep(1.,.7,at.x),f=.85+.15*sin(at.x*47.);gl_FragColor=vec4(vec3(1.,.78,.5)*e*f*pow(at.y,1.4)*smoothstep(1.5,9.,far)*.16,1.);}',
  });
  const list = [];
  for (let k = 0; k < 16; k++) list.push([1.95 + (k % 4) * 0.52, 26 + k * 21.19]);
  const o = new T.InstancedMesh(g, m, list.length * 2),
    pen = new T.Object3D();
  list.forEach(([a, y], k) =>
    [0, 0.5].forEach((lean, i) => {
      pen.position.set(sin(a) * 41, y - 10, cos(a) * 41);
      pen.rotation.set(0, a + lean, 0, 'YXZ');
      pen.rotateX(-0.98);
      pen.scale.set(4.6, 38, 1);
      pen.updateMatrix();
      o.setMatrixAt(k * 2 + i, pen.matrix);
    }),
  );
  o.frustumCulled = false;
  o.renderOrder = 3;
  o.name = 'floor43_spire_beams';
  root.add(o);
}

export function createSpireScene({ scene, admit, shards, embers }) {
  const axis = new T.Group(),
    frame = new T.Group(),
    root = new T.Group(),
    stage = new T.Group();
  axis.rotation.y = -step;
  frame.position.z = -tower;
  root.name = 'floor43_spire_inside';
  axis.add(frame);
  frame.add(root, stage);
  scene.add(axis);
  let state = 'away',
    run = null,
    past = {},
    swing = 0,
    parted = 0,
    clock = 0,
    near = false,
    maw = null,
    shake = 0;
  const boxes = new Map(),
    engines = [];
  const world = (x, y, z) => frame.localToWorld(new T.Vector3(x, y, z)),
    part = (geo, mat, parent = stage) => {
      const m = new T.Mesh(geo, mat);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    };
  const steel = new T.MeshStandardMaterial({ color: 0x7d838c, roughness: 0.32, metalness: 0.86 }),
    dark = new T.MeshStandardMaterial({ color: 0x453a36, roughness: 0.55, metalness: 0.6 }),
    copper = new T.MeshStandardMaterial({ color: 0xb98148, roughness: 0.36, metalness: 0.8 }),
    bonewhite = new T.MeshStandardMaterial({ color: 0xd8cdb2, roughness: 0.85 });
  // 一根掃桿：鋼桿、兩頭的滑車，桿身有一圈圈尖釘。
  function sweeper(o, bar) {
    const g = new T.Group(),
      rod = part(new T.CylinderGeometry(0.1, 0.1, 6.5, 12).rotateX(pi / 2), steel, g);
    rod.position.y = bar.low;
    const spikes = new T.InstancedMesh(new T.ConeGeometry(0.05, 0.26, 6), steel, 44),
      pen = new T.Object3D();
    for (let i = 0; i < 44; i++) {
      const a = i * 2.4;
      pen.position.set(sin(a) * 0.18, bar.low + cos(a) * 0.18, -3 + (i * 6) / 43);
      pen.quaternion.setFromUnitVectors(Y, new T.Vector3(sin(a), cos(a), 0));
      pen.updateMatrix();
      spikes.setMatrixAt(i, pen.matrix);
    }
    g.add(spikes);
    for (const s of [-1, 1]) {
      const arm = part(new T.BoxGeometry(0.22, abs(bar.low - 1.32) + 0.3, 0.16), dark, g);
      arm.position.set(0, (bar.low + 1.32) / 2, s * 3.34);
      const car = part(new T.BoxGeometry(0.9, 0.24, 0.3), copper, g);
      car.position.set(0, 1.44, s * 3.4);
    }
    g.position.y = o.y;
    stage.add(g);
    return { g, bar, x: 0 };
  }
  function engine(o, k) {
    const plates = plateAt(o).map((x) => {
      const m = part(new T.BoxGeometry(1.5, 0.12, 6.1), copper);
      m.position.set(x, o.y - 0.005, 0);
      return m;
    });
    const g = new T.Group(),
      x = -o.head * (o.run / 2 + 4.2),
      block = part(new T.BoxGeometry(2.5, 3.6, 1.9), dark, g);
    for (const h of [-1.5, 0, 1.5]) part(new T.BoxGeometry(2.62, 0.22, 2.02), copper, g).position.y = h;
    block.position.y = 0;
    g.position.set(x, o.y + 8, -5.4);
    stage.add(g);
    const chains = [-0.9, 0.9].map((s) => {
      const m = part(new T.CylinderGeometry(0.05, 0.05, 1, 6), steel);
      m.position.set(x + s, 0, -5.4);
      return m;
    });
    engines.push({ o, plates, block: g, chains, bars: o.bars.map((bar) => sweeper(o, bar)), high: 8, k });
  }
  let grille = null,
    gold = null,
    leaves = [],
    fire = null,
    crystals = [],
    wheel = null,
    steps = [];
  function live() {
    bridges.forEach(engine);
    // 第三座橋的鐵閘。
    const o = bridges[2],
      g = new T.Group();
    for (let i = 0; i < 9; i++) part(new T.CylinderGeometry(0.075, 0.075, 5.2, 8), steel, g).position.set(0, 2.6, -2.9 + i * 0.725);
    for (const h of [0.5, 1.9, 3.3, 4.7]) part(new T.BoxGeometry(0.12, 0.14, 6.1), steel, g).position.set(0, h, 0);
    for (let i = 0; i < 9; i++) part(new T.ConeGeometry(0.1, 0.34, 6).rotateX(pi), steel, g).position.set(0, -0.1, -2.9 + i * 0.725);
    g.position.set(0, o.y + 0.24, 0);
    stage.add(g);
    grille = { g, k: 0 };
    // 兩塊共振踏板。
    steps = twins.map((q) => {
      const [u, v] = inward(q),
        m = part(new T.CylinderGeometry(0.72, 0.8, 0.12, 24), new T.MeshStandardMaterial({ color: 0xc08a4a, roughness: 0.35, metalness: 0.8, emissive: 0x2a9fd0, emissiveIntensity: 0 }));
      m.position.set(u, o.y + 0.04, v);
      return m;
    });
    // 絞盤。
    const [cu, cv] = inward(crank);
    wheel = part(new T.TorusGeometry(0.46, 0.05, 8, 24), copper);
    for (let i = 0; i < 3; i++) part(new T.CylinderGeometry(0.03, 0.03, 0.92, 6).rotateZ((i * pi) / 3), copper, wheel);
    wheel.position.set(cu, o.y + 1.1, cv + 0.75);
    part(new T.BoxGeometry(0.3, 1.1, 0.2), dark).position.set(cu, o.y + 0.55, cv + 0.86);
    // 金箱吊在橋肚底下，震下來以後落到橋面。
    gold = coffer();
    gold.at.traverse((m) => m.material?.metalness && (m.material = m.material.clone(), m.material.color.set(0xe0ab4a)));
    gold.at.scale.setScalar(1.5);
    stage.add(gold.at);
    const line = part(new T.CylinderGeometry(0.035, 0.035, 1, 6), steel);
    Object.assign(gold, { line, k: 0, open: false, lift: 0 });
    // 門洞：往上的石階，天坑裡的光從頂上漏下來。
    maw = new T.Mesh(
      new T.PlaneGeometry(5, 7.8),
      new T.MeshBasicMaterial({
        toneMapped: false,
        map: canvas(256, (c) => {
          c.fillStyle = '#060606';
          c.fillRect(0, 0, 256, 256);
          for (let k = 0; k < 17; k++) {
            const y = 252 - k * 9.4 * (1 - k * 0.011),
              w = 118 - k * 3.4,
              t = Math.round(14 + 150 * (k / 16) ** 2.2);
            c.fillStyle = `rgb(${t},${t},${t})`;
            c.fillRect(128 - w, y - 3, 2 * w, 3.2);
            c.fillStyle = `rgb(${t >> 2},${t >> 2},${t >> 2})`;
            c.fillRect(128 - w, y, 2 * w, 6.4);
          }
          const g = c.createRadialGradient(128, 72, 4, 128, 78, 92);
          for (const [k, tone] of [[0, '#ffffffee'], [0.3, '#ffffff88'], [1, '#ffffff00']]) g.addColorStop(k, tone);
          c.fillStyle = g;
          c.fillRect(0, 0, 256, 256);
        }),
      }),
    );
    maw.rotation.y = pi;
    maw.position.set(0, GATE + 3.9, 56.6);
    stage.add(maw);
    // 圓廳的兩扇大門，開在南面。
    const leafage = new T.Group();
    leafage.position.set(0, GATE, 55.9);
    leafage.rotation.y = -pi / 2;
    stage.add(leafage);
    leaves = [-1, 1].map((s) => {
      const hinge = new T.Group(),
        door = part(new T.BoxGeometry(0.4, 7.6, 2.5), new T.MeshStandardMaterial({ color: 0x5f4030, roughness: 0.7 }), hinge);
      door.position.set(0, 3.8, -s * 1.25);
      for (const h of [0.7, 2.6, 4.6, 6.8]) part(new T.BoxGeometry(0.5, 0.26, 2.52), copper, hinge).position.set(0, h, -s * 1.25);
      part(new T.TorusGeometry(0.3, 0.05, 8, 20).rotateY(pi / 2), copper, hinge).position.set(-0.32, 2.9, -s * 2.1);
      hinge.position.set(-0.1, 0, s * 2.5);
      leafage.add(hinge);
      return { hinge, s };
    });
    // 兩塊路石，一塊在塔底，一塊在營地。
    crystals = [waystone, camp.stone].map((q) => {
      const [u, v] = inward(q),
        s = new T.Group();
      part(new T.CylinderGeometry(0.62, 0.8, 0.5, 6), dark, s).position.y = 0.25;
      const c = part(new T.OctahedronGeometry(0.42, 0).scale(1, 2.2, 1), new T.MeshStandardMaterial({ color: 0x7fd4ff, emissive: 0x2a9fd0, emissiveIntensity: 1.6, roughness: 0.15, transparent: true, opacity: 0.88 }), s);
      c.position.y = 1.75;
      s.position.set(u, q.y, v);
      stage.add(s);
      return c;
    });
    const [au, av] = inward(camp.chest),
      aid = coffer();
    aid.at.position.set(au, 175, av);
    aid.at.rotation.y = niches.turn + pi;
    aid.at.traverse((m) => m.material?.color && m.material.metalness < 0.5 && ((m.material = m.material.clone()), m.material.color.set(0x9c2f2f)));
    stage.add(aid.at);
    boxes.set('aidbox', { ...aid, open: false, k: 0 });
    for (const q of caches) {
      const [u, v] = inward(q),
        m = coffer();
      m.at.position.set(u, q.y, v);
      m.at.rotation.y = q.id === 'spire4' ? atan2(-u, -v) : v > 0 ? pi : 0;
      stage.add(m.at);
      boxes.set(q.id, { ...m, open: false, k: 0 });
    }
    // 火盆的火。
    fire = part(new T.ConeGeometry(0.5, 1.3, 9, 4, true), new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      uniforms: { now: { value: 0 } },
      vertexShader: 'varying float h;varying vec3 q;uniform float now;void main(){h=position.y/1.3+.5;q=position;vec3 p=position;p.x+=.16*h*sin(now*7.+p.y*5.);p.z+=.16*h*cos(now*8.3+p.y*4.);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
      fragmentShader: 'varying float h;varying vec3 q;uniform float now;void main(){float f=.6+.4*sin(atan(q.x,q.z)*5.+now*9.-h*7.);gl_FragColor=vec4(mix(vec3(2.6,1.5,.5),vec3(1.6,.3,.05),h)*f*smoothstep(1.,.35,h),1.);}',
    }));
    const [fu, fv] = inward(camp.fire);
    fire.position.set(fu, 176.2, fv);
    fire.castShadow = false;
    remains();
  }
  // 橋頭那一具：上半身掉在兩公尺外，腰骨還立著，正好讓人看懂桿子有多高。
  function remains() {
    const [u, v] = inward(relic),
      g = new T.Group();
    const bone = (r, l, x, y, z, rx = 0, rz = 0) => {
      const m = part(new T.CapsuleGeometry(r, l, 3, 7), bonewhite, g);
      m.position.set(x, y, z);
      m.rotation.set(rx, 0, rz);
      return m;
    };
    for (const s of [-1, 1]) (bone(0.045, 0.36, s * 0.11, 0.25, 0.02), bone(0.055, 0.36, s * 0.1, 0.68, 0.03, 0.12));
    part(new T.TorusGeometry(0.13, 0.05, 6, 12).rotateX(1.3), bonewhite, g).position.y = 0.94;
    for (let i = 0; i < 3; i++) part(new T.SphereGeometry(0.045, 7, 5), bonewhite, g).position.set(0, 1 + i * 0.06, -0.03);
    for (let i = 0; i < 6; i++) {
      const m = part(new T.TorusGeometry(0.17 - i * 0.012, 0.018, 5, 12, 4.8), bonewhite, g);
      m.position.set(-1.9 + i * 0.09, 0.2, 0.3);
      m.rotation.set(0.1, 1.5, 0.2);
    }
    part(new T.SphereGeometry(0.13, 12, 9).scale(0.9, 1.1, 1), bonewhite, g).position.set(-2.4, 0.13, 0.42);
    bone(0.03, 0.4, -1.8, 0.04, -0.1, 0, 1.5);
    bone(0.03, 0.42, -2, 0.04, 0.8, 1.5, 0.6);
    g.position.set(u, relic.y, v);
    stage.add(g);
  }
  function build() {
    state = 'coming';
    const b = new Batch();
    walls(b, root);
    ground(b, root);
    stairs(b);
    bridges.forEach((o, k) => bridgework(b, o, k));
    // 鐵閘的門架。
    const y = bridges[2].y;
    for (const s of [-1, 1]) (b.b(limestone, HEWN[2], 0, y + 4.4, s * 3.7, 1.5, 9, 1.1), b.b(bronze, GOLD, 0, y + 8.9, s * 3.7, 1.8, 0.3, 1.4));
    b.b(limestone, HEWN[0], 0, y + 9.6, 0, 1.6, 1.2, 8.6);
    encampment(b);
    summit(b);
    b.finish(root);
    beams(root);
    live();
    onStage(stage);
    recall(past);
    root.visible = stage.visible = false;
    frame.updateMatrixWorld(true);
    axis.updateMatrixWorld(true);
    admit(root, () => admit(stage, () => (state = 'here')));
  }
  function recall(o) {
    past = { ...past, ...o };
    for (const id of past.chests ?? []) {
      if (boxes.has(id)) Object.assign(boxes.get(id), { open: true, k: 1 });
      if (id === golden.id && gold) Object.assign(gold, { open: true, k: 1, lift: 1 });
    }
    if (past.cleared) swing = parted = 1;
  }
  const dust = (x, y, z, n, size, tone = -1) => {
    for (let k = 0; k < n; k++) {
      const p = world(x + size * (Math.random() - 0.5), y + 0.3 * Math.random(), z + size * (Math.random() - 0.5));
      embers.puff(p.x, p.y, p.z, 0.6 + 0.3 * size * Math.random(), 0.7 + 0.5 * Math.random(), { tone, vx: (Math.random() - 0.5) * 1.6, vy: 0.4 + 0.5 * Math.random(), vz: (Math.random() - 0.5) * 1.6, grow: 1.5 });
    }
  };
  const tan = [[2.2, 1.6, 0.9], [1.4, 1.1, 0.7]];
  const eyeAt = new T.Vector3();
  return {
    root,
    frame,
    recall,
    get here() {
      return state === 'here';
    },
    get shown() {
      return near;
    },
    // 規則那一邊的機關，由 duel.js 建立。
    bind: (o) => (run = o),
    // 走近塔門就先準備。
    summon: () => state === 'away' && build(),
    // 直接到塔裡來的，等裡面搭好才露面。等太久就算了，免得一直黑著。
    async ready(sec = 9) {
      this.summon();
      for (const end = performance.now() + sec * 1000; state !== 'here' && performance.now() < end; ) await new Promise((ok) => setTimeout(ok, 60));
    },
    chest(id) {
      const b = id === golden.id ? gold : boxes.get(id);
      if (!b || b.open) return;
      b.open = true;
      shards.chips(b.at.getWorldPosition(new T.Vector3()).add({ x: 0, y: 0.6, z: 0 }), Y, 30, [[2.4, 1.7, 0.6], [2.6, 2.2, 1.3]], 1.8);
    },
    // 圓廳的門推開。
    part: () => (parted = 1),
    shut: () => past.cleared || ((parted = 0), (swing = 0)),
    // 配重落到底，橋跟著一震。
    thud(id) {
      const e = engines.find((o) => o.o.id === id);
      if (!e) return;
      shake = 0.5;
      dust(e.block.position.x, e.o.y - 0.4, -5.4, 14, 2.6);
    },
    spark(p, y) {
      shards.chips(new T.Vector3(p.x, y + 1.1, p.z), Y, 26, tan, 4);
    },
    wound: 0,
    // 進了塔頂的天坑，底下的樓梯和光束都收起來。
    visible(on, eye) {
      if (state !== 'here') return;
      near = on;
      const out = on && !(eye && inHall(eye) && eye.y > TOP - 1.4);
      if (root.visible === out) return;
      root.visible = stage.visible = out;
      scenery.revision++;
    },
    update(dt, eye) {
      if (state !== 'here' || !root.visible) return false;
      clock += dt;
      shake *= exp(-4 * dt);
      const high = eyeAt.copy(eye).y;
      for (const e of engines) {
        const w = run?.works.find((o) => o.id === e.o.id),
          t = w?.t ?? -1;
        if (abs(high - e.o.y) > 60) continue;
        // 配重兩秒落到底，掃完以後慢慢絞回去。
        const goal = t < 0 ? 8 : t < beat.drop ? 8 - 7.2 * (t / beat.drop) ** 2 : t < 4 ? 0.8 : 0.8 + 7.2 * smooth((t - 4) / 4);
        e.high += (goal - e.high) * (t < 0 ? 1 - exp(-3 * dt) : 1);
        e.block.position.y = e.o.y + e.high;
        for (const c of e.chains) {
          const top = e.o.y + 11.4,
            low = e.o.y + e.high + 1.8;
          c.position.y = (top + low) / 2;
          c.scale.y = max(0.1, top - low);
        }
        e.plates.forEach((m) => (m.position.y += (e.o.y - (t < 0 ? 0.005 : 0.1) - m.position.y) * (1 - exp(-14 * dt))));
        for (const s of e.bars) {
          const x = t < 0 ? null : barAt(e.o, s.bar, t, w.head),
            // 沒動的時候停在它要出發的那一頭，微微發抖。
            park = (w?.head ?? 1) * s.bar.way * (-(e.o.run / 2 + 0.6)) * (t > s.bar.to ? -1 : 1);
          s.x = x ?? s.x + (park - s.x) * (1 - exp(-2.4 * dt));
          s.g.position.x = s.x + (t >= 0 && t < s.bar.from ? 0.025 * sin(clock * 70) * (t / s.bar.from) : 0);
          s.g.children[0].rotation.x = 0;
          s.g.children[0].rotation.z = x === null ? 0 : s.x * 5;
        }
      }
      if (grille) {
        const open = !!run && (run.gate.left > 0 || run.gate.forever);
        grille.k += ((open ? 1 : 0) - grille.k) * (1 - exp(-(open ? 3.2 : 9) * dt));
        grille.g.position.y = bridges[2].y + 0.24 + 4.4 * grille.k + this.wound * 1.5;
        this.wound = open ? 0 : this.wound;
        wheel.rotation.z = -(grille.k + this.wound) * 9;
        const c = run?.gate.count,
          hot = c ? 1.4 + 1.2 * Math.max(0, 1 - ((c.t / 0.8) % 1) * 3) : 0.25 + 0.1 * sin(clock * 2);
        for (const m of steps) m.material.emissiveIntensity = grille.k > 0.5 ? 0.1 : hot;
        // 金箱：共振把它從橋底震上來，過了時間又被鏈子收回去。
        const [gu, gv] = inward(golden),
          up = gold.open || run?.gate.chest > 0 ? 1 : 0;
        gold.lift += (up - gold.lift) * (1 - exp(-3.4 * dt));
        const y = bridges[2].y,
          z = gv + (1 - gold.lift) * 4.9;
        gold.at.position.set(gu, y + (1 - gold.lift) * -3.4 + 2.4 * sin(pi * gold.lift) * (gold.lift < 0.98 ? 1 : 0), z);
        gold.line.visible = gold.lift < 0.9;
        gold.line.position.set(gu, y - 0.4 + (gold.at.position.y + 0.8 - y) / 2, z);
        gold.line.scale.y = max(0.05, y - gold.at.position.y - 0.6);
        gold.k = min(1, gold.k + (gold.open ? dt * 2.2 : 0));
        gold.lid.rotation.x = -1.75 * (1 - (1 - gold.k) ** 3);
      }
      for (const b of boxes.values()) {
        b.k = min(1, b.k + (b.open ? dt * 2.2 : 0));
        b.lid.rotation.x = -1.75 * (1 - (1 - b.k) ** 3);
      }
      swing += (parted - swing) * (1 - exp(-1.8 * dt));
      // 打鬥時漏下來的是風暴的冷光，打贏以後是日光。
      maw.material.color.setRGB(...(past.cleared ? [0.98, 0.74, 0.44] : [0.5, 0.57, 0.72]));
      for (const { hinge, s } of leaves) hinge.rotation.y = -s * 1.35 * swing;
      // 沒點亮的路石暗暗地落在石座上，點亮以後浮起來轉。
      for (const [i, c] of crystals.entries()) {
        const k = (c.userData.lit = (c.userData.lit ?? 0) + ((i && !progress.camp ? 0 : 1) - (c.userData.lit ?? 0)) * (1 - exp(-2.2 * dt)));
        c.rotation.y += dt * 0.6 * k;
        c.position.y = 1.22 + (0.53 + 0.07 * sin(clock * 1.4 + i)) * k;
        c.material.emissiveIntensity = 0.04 + 1.56 * k;
        c.material.opacity = 0.62 + 0.26 * k;
      }
      fire.material.uniforms.now.value = clock;
      return high < 6 || abs(high - 176) < 24 || engines.some((e) => abs(high - e.o.y) < 12) || abs(high - GATE) < 12;
    },
    get shake() {
      return shake;
    },
    hide() {
      this.visible(false);
    },
    dispose() {
      axis.removeFromParent();
    },
  };
}
