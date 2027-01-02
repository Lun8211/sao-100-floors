// 城鎮日常的物件：後巷的攻略組預備箱、掛鈴的屋門、招租木牌和可以拓印的浮雕。由 side-props.js 走近才搭。
import { Batch, ball, cone, group, iron, matte, metal, post, ring, round, wood } from './kit.js';
import { brass, bronze } from './artisan.js';
import { lantern } from './joinery.js';
import { caches, doors, reliefs } from './life-plan.js';
import { homes } from './rooms-plan.js';
import { routes, tiles } from './roof-plan.js';
import { handcart } from './folk.js';
import { box, parked, stops } from './way-plan.js';

const { atan2, atan, cos, floor, hypot, max, sin, PI } = Math;
const BLUE = 0x4f8fc0,
  OAK = 0x9a6f43,
  DARK = 0x5e4028;

// 箱身釘著鐵角，淡藍布條繞過去。翻過以後箱蓋斜靠在後面。
function crate(scene, o, y) {
  const root = group(scene, o.yaw, o.x, y, o.z),
    b = new Batch();
  for (let k = 0; k < 4; k++)
    for (const s of [1, -1]) {
      b.b(wood, k % 2 ? OAK : 0x8d6239, 0, 0.09 + k * 0.125, s * 0.27, 0.86, 0.115, 0.035);
      b.b(wood, k % 2 ? 0x8d6239 : OAK, s * 0.415, 0.09 + k * 0.125, 0, 0.035, 0.115, 0.51);
    }
  b.b(wood, DARK, 0, 0.03, 0, 0.8, 0.03, 0.5);
  for (const x of [-0.42, 0.42]) for (const z of [-0.28, 0.28]) b.b(metal, iron, x, 0.28, z, 0.05, 0.53, 0.05);
  // 布條和漆在正面的梭子。
  for (const s of [1, -1]) b.b(matte, BLUE, -0.2, 0.28, s * 0.292, 0.1, 0.5, 0.012);
  b.beam(matte, BLUE, [-0.2, 0.4, 0.3], [-0.13, 0.12, 0.34], 0.05, 0.012);
  b.add(ball, matte, 0xf0e6cc, 0.14, 0.29, 0.29, 0.13, 0.045, 0.008);
  b.finish(root, true);
  const shut = group(root),
    open = group(root),
    lid = (home, x, h, z, tilt) => {
      const c = new Batch();
      for (let k = 0; k < 4; k++) c.b(wood, k % 2 ? OAK : 0x8d6239, x, h + (tilt ? k * 0.14 : 0), z + (tilt ? 0.03 * k : -0.21 + k * 0.14), 0.92, tilt ? 0.13 : 0.035, tilt ? 0.035 : 0.13, 0, tilt ? -0.2 : 0);
      if (!tilt) (c.b(matte, BLUE, -0.2, h + 0.022, 0, 0.1, 0.012, 0.58), c.add(round, metal, brass, 0.14, h + 0.03, 0.2, 0.03, 0.02, 0.03));
      else for (let k = 0; k < 9; k++) c.b(matte, [0xd9bd7a, 0xc7a55e][k % 2], -0.32 + k * 0.08, 0.4 + 0.02 * (k % 3), 0.12 * ((k % 3) - 1), 0.24, 0.02, 0.02, k * 1.9, 0, 0.2);
      c.finish(home, true);
    };
  lid(shut, 0, 0.56, 0, false);
  lid(open, 0, 0.1, -0.36, true);
  return { root, tune: (full) => ((shut.visible = full), (open.visible = !full)) };
}
// 門框邊伸出的鐵枝，掛一只黃銅小鈴和一盞風燈。十三號三只鈴，十四號五色風鈴，十二號一條白布。
function sign(scene, o, y) {
  const s = o.sign,
    root = group(scene, s.yaw, s.x, y, s.z),
    b = new Batch(),
    bells = o.n === 13 ? 3 : o.n === 14 ? 5 : 1,
    hue = [0xe0b04a, 0x6fb4d6, 0x7aa860, 0xd9603a, 0xb58a5a];
  b.b(metal, iron, 0, 2.3, 0.02, 0.1, 0.3, 0.03);
  b.beam(metal, iron, [0, 2.4, 0.02], [0, 2.4, 0.5], 0.026);
  b.beam(metal, iron, [0, 2.2, 0.02], [0, 2.4, 0.3], 0.018);
  for (let k = 0; k < bells; k++) {
    const x = (k - (bells - 1) / 2) * 0.085,
      drop = 0.06 * (k % 2);
    b.b(metal, iron, x, 2.33 - drop / 2, 0.2, 0.008, 0.14 + drop, 0.008);
    b.add(cone, bronze, o.n === 14 ? hue[k] : brass, x, 2.22 - drop, 0.2, 0.045, 0.085, 0.045);
    b.add(ball, metal, brass, x, 2.17 - drop, 0.2, 0.016, 0.016, 0.016);
  }
  if (bells > 1) b.b(metal, iron, 0, 2.4, 0.2, bells * 0.09, 0.014, 0.014);
  if (o.n === 12) b.b(matte, 0xf4f1ea, 0, 1.92, 0.035, 0.11, 0.5, 0.01, 0, 0, 0.04);
  // 風燈。
  b.b(metal, iron, 0, 2.33, 0.46, 0.012, 0.14, 0.012);
  for (const dy of [0.14, -0.13]) b.add(round, metal, iron, 0, 2.12 + dy, 0.46, 0.085, 0.035, 0.085);
  for (const x of [-0.07, 0.07]) for (const z of [-0.07, 0.07]) b.b(metal, iron, x, 2.12, 0.46 + z, 0.01, 0.25, 0.01);
  b.finish(root, true);
  const glow = new Batch();
  glow.add(post, lantern, 0xffcf8a, 0, 2.12, 0.46, 0.058, 0.2, 0.058);
  glow.finish(root, false);
  return { root };
}
// 門邊立著的招租木牌。
function board(scene, h, y) {
  const a = h.yaw,
    root = group(scene, a, h.door.x + 1.25 * Math.cos(a), y, h.door.z - 1.25 * Math.sin(a)),
    b = new Batch();
  for (const x of [-0.26, 0.26]) b.b(wood, DARK, x, 0.5, 0, 0.05, 1, 0.05);
  b.b(wood, 0xc79c62, 0, 0.78, 0.02, 0.66, 0.42, 0.035);
  for (const dy of [0.21, -0.21]) b.b(wood, DARK, 0, 0.78 + dy, 0.03, 0.7, 0.035, 0.045);
  // 漆上去的小房子和一把鑰匙。
  b.b(matte, 0x7a3b26, -0.15, 0.73, 0.042, 0.17, 0.13, 0.008);
  b.b(matte, 0x7a3b26, -0.15, 0.81, 0.042, 0.13, 0.13, 0.008, 0, 0, PI / 4);
  b.add(ring, metal, brass, 0.09, 0.79, 0.046, 0.05, 0.05, 0.5);
  b.b(metal, brass, 0.19, 0.79, 0.046, 0.15, 0.02, 0.012);
  b.b(metal, brass, 0.25, 0.765, 0.046, 0.018, 0.05, 0.012);
  b.finish(root, true);
  return { root };
}
// 矮石座上的銅牌。
function plaque(scene, o, y) {
  const root = group(scene, atan2(-o.x, -o.z), o.x, y, o.z),
    b = new Batch(),
    k = reliefs.indexOf(o),
    hue = [0xe0b04a, 0x6fb4d6, 0x7aa860, 0xd9603a, 0xb58a5a, 0xcfd8df][Math.min(k, 5)];
  b.b(matte, 0xb9ad97, 0, 0.42, 0, 0.56, 0.84, 0.4);
  b.b(matte, 0xa39782, 0, 0.05, 0, 0.7, 0.1, 0.54);
  b.b(bronze, k > 5 ? 0x9c7a4c : brass, 0, 0.88, 0.03, 0.5, 0.05, 0.4, 0, 0.35);
  b.add(ring, metal, hue, 0, 0.925, 0.045, 0.12, 0.12, 0.4, 0, 0.35 - PI / 2);
  b.b(metal, hue, 0, 0.922, 0.045, 0.2, 0.012, 0.028, k < 5 ? (k * PI) / 5 : 0, 0.35);
  if (k > 4) b.b(metal, hue, 0, 0.922, 0.045, 0.028, 0.012, 0.2, 0, 0.35);
  b.finish(root, true);
  return { root };
}
// 屋頂的木板道。舊棚板一塊塊橫著鋪，底下兩根縱樑，隔幾步用短柱撐在瓦上；懸在屋簷外的那幾段用斜撐。
const BOARDS = [0x9a7448, 0x86623b, 0xa8835a, 0x7a5836, 0x927050];
function walkway(b, q, l, o) {
  const len = o.b - o.a,
    n = max(1, Math.round(len / 0.3)),
    slope = (o.y1 - o.y0) / len,
    tilt = atan(slope),
    // 把沿著走向的 t、橫向的 c 換成 (u, y, v)。
    pt = (t, c, dy = 0) => {
      const y = o.y0 + slope * (t - o.a) + dy;
      return o.axis === 'u' ? [t, y, o.mid + c] : [o.mid + c, y, t];
    },
    bar = (t, c, dy, long, high, wide, hue, twist = 0) => {
      const [x, y, z] = pt(t, c, dy);
      if (o.axis === 'u') b.b(wood, hue, x, y, z, long, high, wide, twist, 0, tilt);
      else b.b(wood, hue, x, y, z, wide, high, long, twist, -tilt, 0);
    };
  for (let k = 0; k < n; k++) {
    const t = o.a + ((k + 0.5) * len) / n,
      j = (k * 7 + floor(o.x) * 3) % 11;
    bar(t, 0.02 * ((j % 3) - 1), -0.03, (len / n) * 0.94 * hypot(1, slope), 0.045, o.half * 2 - 0.05 * (j % 4), BOARDS[j % 5], 0.012 * ((j % 5) - 2));
  }
  for (const s of [1, -1]) bar((o.a + o.b) / 2, s * (o.half - 0.16), -0.115, len * hypot(1, slope), 0.13, 0.09, DARK);
  // 撐柱。
  const legs = max(2, Math.round(len / 2.4));
  for (let k = 0; k < legs; k++) {
    const t = o.a + 0.25 + (k * (len - 0.5)) / (legs - 1);
    for (const s of [1, -1]) {
      const [u, y, v] = pt(t, s * (o.half - 0.16), -0.17),
        tile = tiles({ x: q.east + u * cos(q.angle) + v * sin(q.angle), z: q.south - u * sin(q.angle) + v * cos(q.angle) });
      if (tile !== null && y > tile - 0.05) b.b(wood, 0x6f4f30, u, (y + tile) / 2 - 0.04, v, 0.09, y - tile + 0.16, 0.09);
    }
    // 掛在簷外的從牆上伸出斜撐。
    if (o.axis === 'u' && o.mid > q.depth / 2 + 0.6) {
      const [u, y] = pt(t, 0, -0.17);
      b.beam(wood, 0x6f4f30, [u, y - 1.15, q.depth / 2 + 0.1], [u, y, o.mid + o.half - 0.2], 0.1);
      b.beam(wood, 0x6f4f30, [u, y, q.depth / 2 - 0.1], [u, y, o.mid + o.half - 0.1], 0.1);
    }
  }
}
function roofway(scene, r) {
  const root = group(scene, 0, 0, 0, 0),
    lids = [];
  for (const l of r.lots) {
    const home = group(root, l.q.angle, l.q.east, 0, l.q.south),
      b = new Batch();
    for (const o of l.decks) walkway(b, l.q, l, o);
    // 兩頭起跳的地方綁一條布，遠遠就看得到。
    for (const [u, y] of [l.line[0], l.line.at(-1)]) {
      const e = u - Math.sign(u) * 0.12;
      b.b(matte, 0xc9483a, e, y + 0.004, l.v, 0.12, 0.012, l.wide * 2 - 0.04);
      for (const s of [1, -1]) {
        b.b(wood, DARK, e, y + 0.2, l.v + s * (l.wide - 0.04), 0.06, 0.46, 0.06);
        b.b(matte, 0xc9483a, e, y + 0.33, l.v + s * (l.wide - 0.04), 0.075, 0.1, 0.075);
      }
    }
    b.finish(home, true);
  }
  for (const o of r.ladders) {
    const home = group(root, o.q.angle, o.q.east, 0, o.q.south),
      b = new Batch(),
      s = Math.sign(o.u),
      top = o.high + 0.75,
      lean = (y) => o.u + s * 0.28 * (1 - y / top);
    for (const c of [-0.24, 0.24]) b.beam(wood, 0x8a6238, [lean(0), 0, o.v + c], [lean(top), top, o.v + c], 0.075);
    for (let y = 0.3; y < top - 0.1; y += 0.32) b.beam(wood, 0xb08a58, [lean(y), y, o.v - 0.27], [lean(y), y, o.v + 0.27], 0.042);
    for (const y of [o.high * 0.33, o.high * 0.66]) b.beam(metal, iron, [lean(y), y, o.v], [o.u - s * 0.55, y, o.v], 0.03);
    // 梯腳掛一塊小木牌，畫著貓腳印。
    if (o.end === 'start' || o.end === 'end') {
      const u = lean(1.5) + s * 0.07;
      b.b(wood, 0xc79c62, u, 1.5, o.v, 0.03, 0.3, 0.36);
      for (const [dy, c, w] of [[-0.03, 0, 0.1], [0.06, -0.075, 0.045], [0.09, 0, 0.045], [0.06, 0.075, 0.045]]) b.add(ball, matte, 0x4a3018, u + s * 0.017, 1.5 + dy, o.v + c, 0.01, w * 0.5, w * 0.5);
    }
    b.finish(home, true);
  }
  for (const o of r.boxes) {
    const home = group(root, o.yaw, o.x, o.y, o.z),
      b = new Batch();
    b.b(metal, 0x4b4f55, 0, 0.2, 0, 0.72, 0.38, 0.44);
    for (const x of [-0.3, 0, 0.3]) b.b(metal, 0x2f3338, x, 0.2, 0, 0.06, 0.4, 0.47);
    b.b(metal, brass, 0, 0.3, 0.235, 0.13, 0.15, 0.03);
    for (const x of [-0.37, 0.37]) b.add(ring, metal, iron, x, 0.24, 0, 0.07, 0.07, 0.5, PI / 2);
    // 麻繩繞兩圈，免得滑下去。
    for (const z of [-0.12, 0.12]) (b.b(matte, 0xc2a26a, 0, 0.012, z, 1.05, 0.03, 0.035), b.b(matte, 0xc2a26a, 0.52, 0.02, z, 0.05, 0.07, 0.06));
    b.finish(home, true);
    const lid = group(home, 0, 0, 0.39, -0.22),
      c = new Batch();
    c.b(metal, 0x555a61, 0, 0.05, 0.22, 0.76, 0.1, 0.48);
    for (const x of [-0.3, 0, 0.3]) c.b(metal, 0x2f3338, x, 0.055, 0.22, 0.065, 0.11, 0.5);
    c.finish(lid, true);
    lids.push([o.id, lid]);
  }
  {
    // 屋脊上的銅牌。
    const home = group(root, r.mark.yaw, r.mark.x, r.mark.y, r.mark.z),
      b = new Batch();
    b.b(wood, DARK, 0, 0.2, 0, 0.1, 0.4, 0.1);
    b.b(bronze, 0x9c7a4c, 0, 0.44, 0.04, 0.46, 0.05, 0.36, 0, 0.5);
    b.add(ring, metal, brass, 0, 0.475, 0.06, 0.11, 0.11, 0.4, 0, 0.5 - PI / 2);
    b.b(metal, brass, 0, 0.475, 0.06, 0.24, 0.012, 0.024, 0, 0.5);
    b.finish(home, true);
  }
  if (r.glass) {
    // 三腳架上的廉價單筒鏡，旁邊一塊記滿人數的木板和一只倒扣的木桶。
    const home = group(root, r.glass.yaw, r.glass.x, r.glass.y, r.glass.z),
      b = new Batch();
    for (let k = 0; k < 3; k++) b.beam(wood, 0x6f4f30, [0.3 * sin(k * 2.1), 0, 0.3 * cos(k * 2.1)], [0, 1.12, 0], 0.035);
    b.beam(metal, 0x7d6a4a, [-0.12, 1.12, -0.2], [0.2, 1.17, 0.3], 0.085);
    b.beam(metal, brass, [0.17, 1.165, 0.26], [0.22, 1.172, 0.33], 0.11);
    b.b(wood, 0x5e4028, 0.55, 0.36, -0.55, 0.62, 0.72, 0.04, 0.2, -0.22);
    for (let k = 0; k < 18; k++) b.b(matte, 0xe9e2d2, 0.36 + (k % 6) * 0.075, 0.56 - floor(k / 6) * 0.15, -0.545 + floor(k / 6) * 0.034, 0.014, 0.09, 0.008, 0.2, -0.22, k % 6 === 5 ? 0.9 : 0.05);
    b.add(round, wood, 0x86623b, -0.62, 0.19, -0.5, 0.24, 0.38, 0.24);
    b.finish(home, true);
  }
  return {
    root,
    tune(key) {
      for (const [id, lid] of lids) lid.rotation.x = key.includes(id) ? -1.25 : 0;
    },
  };
}
// 平車的站牌：木柱、五角牌面和一盞風燈。那座門走到過，燈才亮。旁邊停著一輛空車。
function halt(scene, o, y) {
  const root = group(scene, 0, 0, 0, 0),
    pole = group(root, o.yaw, o.x, y, o.z),
    b = new Batch(),
    hue = o.id === 'cart-plaza' ? brass : [0xe0b04a, 0x6fb4d6, 0x7aa860, 0xd9603a, 0xb58a5a][o.i];
  b.b(wood, DARK, 0, 1.15, 0, 0.1, 2.3, 0.1);
  b.b(matte, 0xa39782, 0, 0.06, 0, 0.34, 0.12, 0.34);
  b.b(wood, 0xc79c62, 0, 1.72, 0.07, 0.72, 0.5, 0.04);
  for (const dy of [0.26, -0.26]) b.b(wood, DARK, 0, 1.72 + dy, 0.075, 0.78, 0.04, 0.055);
  // 牌上畫著一輛車：車斗、兩只輪子，底下一條那條街的顏色。
  b.b(matte, 0x4a3018, 0, 1.79, 0.094, 0.34, 0.1, 0.008);
  b.beam(matte, 0x4a3018, [0.17, 1.8, 0.096], [0.28, 1.89, 0.096], 0.022, 0.008);
  for (const x of [-0.1, 0.1]) b.add(ring, metal, iron, x, 1.7, 0.1, 0.05, 0.05, 0.4);
  b.b(matte, hue, 0, 1.56, 0.094, 0.56, 0.045, 0.008);
  b.beam(metal, iron, [0, 2.24, 0], [0, 2.24, 0.34], 0.026);
  for (const dy of [0.11, -0.12]) b.add(round, metal, iron, 0, 2.06 + dy, 0.32, 0.08, 0.03, 0.08);
  b.finish(pole, true);
  const dark = group(pole),
    lit = group(pole);
  for (const [home, mat, tint] of [[dark, matte, 0x6d675c], [lit, lantern, 0xffcf8a]]) {
    const g = new Batch();
    g.add(post, mat, tint, 0, 2.06, 0.32, 0.055, 0.2, 0.055);
    g.finish(home, false);
  }
  const c = parked(o);
  handcart(group(root, c.yaw, c.x, y, c.z));
  return { root, tune: (on) => ((lit.visible = on), (dark.visible = !on)) };
}
// 製輪院的收發木箱：立在短腳上，蓋子斜著，正面烙一只車輪。
function dropBox(scene, o, y) {
  const root = group(scene, o.yaw, o.x, y, o.z),
    b = new Batch();
  for (const x of [-0.28, 0.28]) for (const z of [-0.18, 0.18]) b.b(wood, DARK, x, 0.2, z, 0.06, 0.4, 0.06);
  for (let k = 0; k < 4; k++) b.b(wood, k % 2 ? OAK : 0x8d6239, 0, 0.44 + k * 0.13, 0, 0.7, 0.125, 0.48);
  b.b(wood, 0x7d9a68, 0, 0.985, 0, 0.78, 0.045, 0.6, 0, 0.18);
  for (const x of [-0.33, 0.33]) b.b(metal, iron, x, 0.64, 0.245, 0.04, 0.52, 0.012);
  b.b(matte, 0x2b1c10, 0, 0.84, 0.245, 0.34, 0.045, 0.01);
  b.add(ring, metal, brass, 0, 0.62, 0.25, 0.12, 0.12, 0.4);
  for (let k = 0; k < 3; k++) b.b(metal, brass, 0, 0.62, 0.25, 0.22, 0.016, 0.012, 0, 0, (k * PI) / 3);
  b.finish(root, true);
  return { root };
}
// 交給 side-props.js 的清單。daily 是 life-run.js 的狀態。
export const lifeList = (scene, ground, daily) => {
  const y = (o) => ground.heightAt({ x: o.x + 0.8 * Math.sin(o.yaw ?? 0), z: o.z + 0.8 * Math.cos(o.yaw ?? 0) }) ?? 0,
    near = 62;
  return [
    ...caches.map((o) => ({ id: o.id, at: o, near, on: () => true, make: () => crate(scene, o, 0), flag: () => daily.full(o.id) })),
    ...doors.map((o) => ({ id: o.id, at: o, near, on: () => true, make: () => sign(scene, o, y(o)) })),
    ...homes.map((h) => ({ id: 'board-' + h.id, at: h.door, near, on: () => !daily.cabin || daily.life.player_house.owned_street !== h.id, make: () => board(scene, h, 0) })),
    ...reliefs.filter((o) => !o.high).map((o) => ({ id: o.id, at: o, near, on: () => true, make: () => plaque(scene, o, 0) })),
    // 屋頂從遠處就看得到，搭得比街上的東西早。
    ...routes.map((r) => ({ id: r.id, at: r, near: 190, on: () => true, make: () => roofway(scene, r), flag: () => daily.life.pets.roofs.join() })),
    ...stops.map((o) => ({ id: o.id, at: o, near, on: () => true, make: () => halt(scene, o, y(o)), flag: () => o.id === 'cart-plaza' || daily.life.travel.gates.includes(o.id) })),
    { id: box.id, at: box, near, on: () => true, make: () => dropBox(scene, box, y(box)) },
  ];
};
