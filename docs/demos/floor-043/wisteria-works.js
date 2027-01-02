// 紫藤城的房子：翹簷、藤木架、十三處任務建築的專屬外形、每家店的大招牌，還有樹根長椅。
// 全部合併成一塊幾何，一次畫完。會動的（鐘擺、布、輪子、吊牌）在頂點著色器裡轉，不用每幀改資料。
// 門、櫃檯、碰撞和跑酷路線都不動：伸出來的東西一律掛在三公尺三以上，或者貼著牆。
import { T } from './kit.js';
import { gate, step } from './layout.js';
import { BRASS, JETTY, hallBox, plazaHalls, world } from './city2-plan.js';
import { hollows, homes, stoop } from './rooms-plan.js';
import { routes } from './roof-plan.js';
import { index } from './town-plan.js';
import { dusk } from './sky.js';
import { breath } from './breath.js';
import { furnish } from './wisteria-market.js';
import { benches, streamAt, streamWide, STREAM } from './wisteria-plan.js';

const { sin, cos, abs, min, max, hypot, floor, atan2, sqrt, PI } = Math;
const TAU = PI * 2;
// 材質的種類：著色器照這個畫紋理。
const PAINT = 0, WOOD = 1, STONE = 2, TILE = 3, GLASS = 4, CLOTH = 5, BRICK = 6, BLOOM = 7, PAPER = 8;
const metal = (m = 0.85, r = 0.32) => ({ metal: m, rough: r });
const OAK = 0x6e4a33, DARK = 0x46302a, BRONZE = 0xb07a3a, GOLD = 0xe0ac4e, SILVER = 0xd6dbe4, COPPER = 0xc46f42, IRON = 0x45434c, IVORY = 0xefe6d8, ROCK = 0xa7a3a4, STRAW = 0xc9a468;

class Craft {
  constructor() {
    this.p = [];
    this.n = [];
    this.c = [];
    this.s = [];
    this.o = [];
    this.a = [];
    this.m = [];
    this.i = [];
    this.stack = [new T.Matrix4()];
  }
  get M() {
    return this.stack.at(-1);
  }
  // 在一個局部座標裡畫。
  at(m, fn) {
    this.stack.push(this.M.clone().multiply(m));
    fn();
    this.stack.pop();
    return this;
  }
  add(g, color, { kind = PAINT, metal: me = 0, rough = 0.82, glow = 0, move = null } = {}) {
    const M = this.M,
      N = new T.Matrix3().getNormalMatrix(M),
      v = new T.Vector3(),
      c = new T.Color(color),
      base = this.p.length / 3,
      P = g.attributes.position,
      Q = g.attributes.normal,
      o = move ? new T.Vector3(...move.at).applyMatrix4(M) : v.clone(),
      a = move ? new T.Vector3(...move.axis).transformDirection(M) : new T.Vector3(0, 1, 0),
      tag = move ? [{ sway: 1, spin: 2, wave: 3 }[move.type], move.rate ?? 1, move.amp ?? 0.1, move.phase ?? 0] : [0, 0, 0, 0];
    for (let k = 0; k < P.count; k++) {
      v.fromBufferAttribute(P, k).applyMatrix4(M);
      this.p.push(v.x, v.y, v.z);
      v.fromBufferAttribute(Q, k).applyMatrix3(N).normalize();
      this.n.push(v.x, v.y, v.z);
      this.c.push(c.r, c.g, c.b);
      this.s.push(kind, me, rough, glow);
      this.o.push(o.x, o.y, o.z);
      this.a.push(a.x, a.y, a.z);
      this.m.push(...tag);
    }
    if (g.index) for (let k = 0; k < g.index.count; k++) this.i.push(base + g.index.getX(k));
    else for (let k = 0; k < P.count; k++) this.i.push(base + k);
    return this;
  }
  geometry() {
    const g = new T.BufferGeometry();
    for (const [k, v, n] of [['position', this.p, 3], ['normal', this.n, 3], ['tint', this.c, 3], ['stuff', this.s, 4], ['pivot', this.o, 3], ['axis', this.a, 3], ['move', this.m, 4]]) g.setAttribute(k, new T.Float32BufferAttribute(v, n));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return g;
  }
}
// ---- 常用的形狀 ----
const go = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')), Array.isArray(s) ? new T.Vector3(...s) : new T.Vector3(s, s, s));
const box = (w, h, d, x = 0, y = 0, z = 0) => new T.BoxGeometry(w, h, d).translate(x, y, z);
const cyl = (r, R, h, n = 12, x = 0, y = 0, z = 0) => new T.CylinderGeometry(r, R, h, n).translate(x, y, z);
const ball = (r, x = 0, y = 0, z = 0, n = 12) => new T.SphereGeometry(r, n, max(6, floor(n * 0.7))).translate(x, y, z);
const ring = (R, r, n = 28, m = 7, arc = TAU) => new T.TorusGeometry(R, r, m, n, arc);
const turned = (pts, n = 16) => new T.LatheGeometry(pts.map((q) => new T.Vector2(max(0, q[0]), q[1])), n);
// 把輪廓先順成曲線再轉，壺和罐子才圓潤。
const sleek = (pts, n = 20, m = pts.length * 3) => turned(new T.SplineCurve(pts.map((q) => new T.Vector2(...q))).getPoints(m).map((q) => [q.x, q.y]), n);
const tube = (pts, r, n = 16, m = 6, closed = false) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((q) => new T.Vector3(...q)), closed), n, r, m, closed);
const plate = (pts, depth = 0.08, bevel = 0.02) => {
  const s = new T.Shape(pts.map((q) => new T.Vector2(...q)));
  return new T.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 6 }).translate(0, 0, -depth / 2);
};
// 一塊布，往下垂。u 左右、y 往下。
const cloth = (w, h, n = 5, m = 10) => new T.PlaneGeometry(w, h, n, m).translate(0, -h / 2, 0);

export function dress({ kept, hang }) {
  const k = new Craft(),
    smoke = [],
    steams = [];
  const skins = new Set(routes.flatMap((r) => r.lots.map((l) => l.lot)));
  const frame = (o) => go(o.east ?? o.x, 0, o.south ?? o.z, o.angle ?? o.yaw);
  const out = (o, u, y, v) => {
    const a = o.angle ?? o.yaw;
    return [(o.east ?? o.x) + u * cos(a) + v * sin(a), y, (o.south ?? o.z) - u * sin(a) + v * cos(a)];
  };
  // 一條會飄的布：上緣釘住，越下面擺得越多。
  const flap = (x, y, z, w, h, color, amp = 0.16, phase = 0, opt = {}) => k.at(go(x, y, z), () => k.add(cloth(w, h), color, { kind: CLOTH, rough: 0.95, move: { type: 'wave', at: [0, 0, 0], axis: [0, 0, 1], rate: 1.5, amp: amp / h, phase }, ...opt }));
  const pend = (amp, phase = 0, rate = 1.3, axis = [1, 0, 0]) => ({ move: { type: 'sway', at: [0, 0, 0], axis, rate, amp, phase } });
  const spin = (rate, axis = [0, 0, 1], at = [0, 0, 0]) => ({ move: { type: 'spin', at, axis, rate } });

  // ---- 翹簷：一圈往外張、四角揚起來的瓦簷，角上一只小銅鈴 ----
  const eaves = (hw, hd, y, tint, lift = 1.15, reach = 1.3) => {
    const p = [],
      idx = [],
      prof = [[0, 0.42], [0.45, 0.14], [0.9, -0.03], [1, 0.05]],
      n = 9,
      edge = [];
    const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
    for (let s = 0; s < 4; s++) for (let j = 0; j <= n; j++) {
      const t = j / n,
        [a, b] = corners[s],
        [c, d] = corners[(s + 1) % 4],
        e = abs(2 * t - 1) ** 5;
      prof.forEach(([o, h], q) => {
        const g = o * reach * (1 + 0.16 * e),
          X = (a + (c - a) * t) * (hw + g),
          Z = (b + (d - b) * t) * (hd + g);
        p.push(X, y + h + lift * e * o ** 2.2, Z);
        if (q === 3) edge.push([X, y + h + lift * e, Z]);
      });
    }
    for (let j = 0; j < edge.length - 1; j++) for (let q = 0; q < 3; q++) {
      const o = j * 4 + q;
      idx.push(o, o + 1, o + 5, o, o + 5, o + 4);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    k.add(g, tint, { kind: TILE });
    k.add(tube(edge, 0.05, 40, 4), BRONZE, metal());
    for (const s of [0, 1, 2, 3]) {
      const c = edge[s * (n + 1)];
      k.at(go(c[0], c[1], c[2]), () => {
        k.add(new T.ConeGeometry(0.09, 0.5, 6).translate(0, 0.2, 0), BRONZE, metal());
        k.add(turned([[0.02, 0], [0.05, -0.28], [0.1, -0.36], [0.15, -0.62], [0.17, -0.66]], 9), GOLD, { ...metal(), ...pend(0.22, c[0] + c[2], 1.9) });
      });
    }
  };
  const roofTint = (seed) => [0x5a5480, 0x4c5a86, 0x6d5a80][seed % 3];
  // 門外一道圓門：藤木彎成的月洞，銅釘扣住。
  const moon = (u, v, R = 1.55) => k.at(go(u, R * 0.72, v), () => {
    k.add(ring(R, 0.13, 34, 7), OAK, { kind: WOOD });
    k.add(ring(R - 0.15, 0.035, 34, 5), BRONZE, metal());
    for (const e of [0.35, 1.05, PI / 2, PI - 1.05, PI - 0.35]) k.add(ball(0.085, R * cos(e), R * sin(e), 0.12, 6), GOLD, metal());
  });
  // 牆上的藤木架：從牆腳長上來，到簷下分叉托住屋簷。
  const ribs = (us, v, y0, y1, turn = 0) => {
    for (const [j, u] of us.entries()) k.add(tube([[u, y0, v + 0.05], [u + 0.12 * sin(j * 3), y0 + (y1 - y0) * 0.55, v + 0.07], [u, y1 - 0.9, v + 0.12], [u + (j % 2 ? -0.5 : 0.5), y1 - 0.05, v + 0.72]], 0.1, 9, 5), DARK, { kind: WOOD });
  };

  // 高樓的兩側掛幾道長花瀑，不留一整面白牆。
  for (const q of kept) if (q.type === 0 && q.h > 11.5 && !['S2R11', 'S2R04'].includes(q.id)) for (const s of [-1, 1]) for (let j = 0; j < 6; j++) {
    const v = -q.depth / 2 + 1 + (j * (q.depth - 2)) / 5;
    hang(...out(q, s * (q.width / 2 + 0.28), q.h - 0.9, v), q.angle + PI / 2, 2.1 + 0.8 * abs(sin(j * 2.1)), 2.4 + (q.h - 8) * abs(sin(j * 1.7 + q.seed)) * 0.85, j * 3 + (q.seed % 50));
  }
  for (const q of kept) if (q.type === 0 && q.h > 11.5 && q.id !== 'S2R11') for (let j = 0; j < 7; j++) hang(...out(q, -q.width / 2 + 1.2 + (j * (q.width - 2.4)) / 6, q.h - 0.9, -q.depth / 2 - 0.28), q.angle, 2.3 + 0.8 * abs(sin(j * 1.3)), 2.6 + (q.h - 8) * abs(sin(j * 2.3 + q.seed)) * 0.85, j * 5 + (q.seed % 40));
  const special = new Set(['S2R04', 'S2R11', 'S4R01', 'A38', 'H2L28-01']);
  for (const q of kept) {
    const w = q.width / 2,
      d = q.depth / 2;
    k.at(frame(q), () => {
      // 能跑酷的屋頂不加翹簷，起跳和落腳才看得準。
      if (!skins.has(q.id) && q.id !== 'H2L28-01' && !q.court && q.id !== 'S2R11') eaves(w, d + (q.type ? 0 : JETTY), q.type ? q.h - 0.15 : q.h - 0.3, roofTint(q.seed >>> 3), q.type ? 0.8 : 1.2);
      if (q.type === 0) {
        ribs([-w + 0.45, -w * 0.33, w * 0.33, w - 0.45], d + JETTY + 0.1, (hollows.get(q.id)?.high ?? 3.3) + 0.2, q.h - 0.2);
        if (!hollows.get(q.id) && !q.recess && !q.passage && !q.court) moon(0, d + 0.07);
      } else if (q.type === 3) moon(0, d + 0.05, 1.3);
      // 兩側的牆：三道彎木，從牆腳往上收。
      for (const s of [-1, 1]) k.at(go(s * w, 0, 0, (s * PI) / 2), () => {
        for (const e of [-0.95, 0.95]) k.add(tube([[e * d, 0.1, 0.05], [e * d * 0.97, q.h * 0.55, 0.1], [e * d * 0.9, q.h - 1.5, 0.12], [e * d * 0.7, q.h - 0.5, 0.5]], 0.1, 9, 5), DARK, { kind: WOOD });
      });
    });
  }

  // ---- 二十五種招牌 ----
  // 掛在門上方，離牆一公尺半，底在三公尺六以上。原點在掛鉤，往下畫。
  const chain = (x, y0, y1, z = 0) => k.add(cyl(0.018, 0.018, abs(y0 - y1), 4, x, (y0 + y1) / 2, z), BRONZE, metal());
  const signs = {
    銀器: () => [0, 1, 2].forEach((j) => k.at(go((j - 1) * 0.95, -0.25 - 0.3 * (j % 2), 0), () => {
      const o = pend(0.16, j * 1.7, 1.5);
      k.add(cyl(0.015, 0.015, 0.5, 4, 0, -0.2, 0), BRONZE, { ...metal(), ...o });
      k.add(turned([[0, 0], [0.34, 0.01], [0.38, 0.05], [0.52, 0.1], [0.55, 0.09]], 26).rotateX(PI / 2).translate(0, -1, 0), SILVER, { metal: 0.95, rough: 0.16, ...o });
      k.add(ring(0.36, 0.02, 26, 5).translate(0, -1, 0.07), GOLD, { ...metal(), ...o });
    })),
    珠寶: () => {
      k.add(ring(0.95, 0.1, 36, 8).translate(0, -1.15, 0), BRONZE, metal());
      k.add(ring(0.82, 0.03, 36, 5).translate(0, -1.15, 0), GOLD, metal());
      k.add(tube([[0.67, -1.82, 0], [0.95, -2.1, 0], [1.3, -2.45, 0]], 0.09, 6, 7), OAK, { kind: WOOD });
      k.at(go(0, -1.15, 0), () => {
        k.add(new T.OctahedronGeometry(0.5).scale(1, 1.2, 1), 0x49b6d8, { metal: 0.3, rough: 0.08, glow: 0.55, ...spin(0.5, [0, 1, 0]) });
        k.add(new T.OctahedronGeometry(0.26).scale(1, 1.3, 1).translate(0, 0, 0), 0xe8f6ff, { glow: 0.8, rough: 0.1, ...spin(-0.8, [0, 1, 0]) });
      });
    },
    銅燈: () => [[-1.1, 0.9], [-0.55, 1.6], [0, 0.7], [0.55, 1.9], [1.1, 1.15]].forEach(([x, l], j) => k.at(go(x, 0, 0.18 * (j % 2)), () => {
      const o = pend(0.1, j);
      k.add(cyl(0.015, 0.015, l, 4, 0, -l / 2, 0), BRONZE, { ...metal(), ...o });
      k.add(turned([[0.02, 0.2], [0.22, 0.08], [0.26, 0], [0.24, -0.04]], 10).translate(0, -l, 0), COPPER, { ...metal(), ...o });
      k.add(ball(0.2, 0, -l - 0.18, 0, 10).scale(1, 1, 1), 0xffc46a, { glow: 1, ...o });
      k.add(turned([[0.2, -0.3], [0.13, -0.38], [0.02, -0.46]], 10).translate(0, -l, 0), COPPER, { ...metal(), ...o });
    })),
    鐘錶: () => {
      k.add(cyl(0.82, 0.82, 0.3, 32).rotateX(PI / 2).translate(0, -0.85, 0), OAK, { kind: WOOD });
      for (const s of [-1, 1]) {
        k.add(new T.CircleGeometry(0.72, 32).rotateY(s < 0 ? PI : 0).translate(0, -0.85, s * 0.165), IVORY, { glow: 0.35 });
        k.add(ring(0.74, 0.055, 32, 6).translate(0, -0.85, s * 0.17), GOLD, metal());
        for (let j = 0; j < 12; j++) k.add(box(0.05, 0.13, 0.02, 0, 0.6, 0).rotateZ((j * PI) / 6).translate(0, -0.85, s * 0.18), DARK);
        k.at(go(0, -0.85, s * 0.2), () => {
          k.add(box(0.07, 0.42, 0.02, 0, 0.18, 0), DARK, spin(-0.05 * s));
          k.add(box(0.045, 0.62, 0.02, 0, 0.27, 0.01), 0x8a2f2a, spin(-0.6 * s));
        });
      }
      k.at(go(0, -1.5, 0), () => {
        k.add(box(0.05, 1, 0.04, 0, -0.5, 0), GOLD, { ...metal(), ...pend(0.42, 0, 2.2, [0, 0, 1]) });
        k.add(cyl(0.25, 0.25, 0.08, 20).rotateX(PI / 2).translate(0, -1.05, 0), GOLD, { ...metal(), ...pend(0.42, 0, 2.2, [0, 0, 1]) });
      });
    },
    金工: () => k.at(go(0, -1.1, 0), () => {
      const o = spin(0.35);
      k.add(ring(0.82, 0.11, 36, 6), BRONZE, { ...metal(), ...o });
      for (let j = 0; j < 14; j++) k.add(box(0.17, 0.2, 0.2, 0, 1, 0).rotateZ((j * TAU) / 14), BRONZE, { ...metal(), ...o });
      for (let j = 0; j < 5; j++) k.add(box(0.1, 0.8, 0.1, 0, 0.4, 0).rotateZ((j * TAU) / 5), OAK, { kind: WOOD, ...o });
      k.add(cyl(0.34, 0.34, 0.24, 24).rotateX(PI / 2), GOLD, { metal: 0.95, rough: 0.2 });
      for (const s of [-1, 1]) k.add(new T.OctahedronGeometry(0.17).scale(0.5, 1.3, 0.3).translate(0, 0, s * 0.13), IVORY, metal(0.6));
    }),
    漁具: () => k.at(go(0, -0.3, 0), () => {
      const o = pend(0.13, 1, 0.9, [0, 1, 0]);
      for (const x of [-0.7, 0.6]) k.add(cyl(0.015, 0.015, 0.7, 4, x, 0, 0), BRONZE, { ...metal(), ...o });
      const body = [[-1.35, 0], [-0.9, 0.42], [-0.2, 0.58], [0.5, 0.42], [1, 0.1], [1.55, 0.5], [1.42, 0], [1.55, -0.5], [1, -0.12], [0.4, -0.42], [-0.3, -0.5], [-0.95, -0.32]];
      k.add(plate(body, 0.3, 0.1).translate(0, -0.85, 0), 0x4f86a0, { kind: TILE, ...o });
      k.add(plate([[-0.25, 0.5], [0.15, 1], [0.55, 0.9], [0.5, 0.4]], 0.08).translate(0, -0.85, 0), 0xd9a25e, { kind: WOOD, ...o });
      for (const s of [-1, 1]) k.add(ball(0.12, -0.95, -0.76, s * 0.22, 9), GOLD, { ...metal(), glow: 0.25, ...o });
      k.add(tube([[-1.35, -0.9, 0], [-1.5, -1.3, 0], [-1.3, -1.75, 0], [-1.02, -1.62, 0], [-1.05, -1.45, 0]], 0.03, 12, 5), SILVER, { ...metal(), ...o });
    }),
    帆布: () => {
      k.add(cyl(0.07, 0.07, 3, 8).rotateZ(PI / 2).translate(0, -0.1, 0), OAK, { kind: WOOD });
      const g = new T.PlaneGeometry(2.8, 2.3, 8, 8),
        P = g.attributes.position;
      for (let j = 0; j < P.count; j++) {
        const t = 0.5 - P.getY(j) / 2.3;
        P.setXYZ(j, P.getX(j) * (1 - 0.62 * t) - 0.5 * t, -0.15 - t * 2.3, 0.55 * sin(PI * t) * cos((P.getX(j) / 2.8) * PI));
      }
      g.computeVertexNormals();
      k.add(g, 0xefe4cc, { kind: CLOTH, rough: 0.95, move: { type: 'wave', at: [0, 0, 0], axis: [0, 0, 1], rate: 1.1, amp: 0.05, phase: 1 } });
      k.add(tube([[-1.4, -0.1, 0], [-0.9, -1.4, 0.3], [-0.95, -2.45, 0]], 0.03, 10, 4), STRAW);
      k.at(go(-0.25, -1.1, 0.56), () => k.add(ring(0.3, 0.05, 20, 5), 0x3f6fa5, { move: { type: 'wave', at: [0, 1, 0], axis: [0, 0, 1], rate: 1.1, amp: 0.05, phase: 1 } }));
    },
    纜繩: () => {
      for (let j = 0; j < 6; j++) k.add(ring(0.72 + 0.1 * sin(j * 2.4), 0.13, 26, 7).rotateY(0.1 * sin(j * 4)).translate(0.05 * sin(j * 3), -1.15 + 0.05 * cos(j * 5), (j - 2.5) * 0.16), [STRAW, 0xb88f55, 0xd6b47c][j % 3], { kind: WOOD });
      k.add(tube([[0, 0, 0], [0.16, -0.25, 0.1], [-0.12, -0.45, -0.1], [0, -0.7, 0]], 0.08, 14, 6), 0xb88f55, { kind: WOOD });
      k.add(tube([[0.45, -1.65, 0.45], [0.6, -2.2, 0.5], [0.4, -2.55, 0.45]], 0.09, 10, 6), STRAW, { kind: WOOD });
      k.add(ball(0.17, 0.4, -2.6, 0.45, 8), STRAW, { kind: WOOD });
    },
    香藥: () => {
      [0xe0b45c, 0x5f9be0, 0x8fc46a, 0xe06a5a, 0xe79a78].forEach((c, j) => k.at(go((j - 2) * 0.62, 0, 0.1 * (j % 2)), () => {
        const o = pend(0.1, j * 1.3);
        k.add(new T.ConeGeometry(0.1, 0.5, 7, 1, true).rotateX(PI).translate(0, -0.4, 0), 0x6c8a4a, o);
        k.add(ball(0.3, 0, -0.95, 0, 9).scale(1, 1.15, 1), c, { kind: BLOOM, ...o });
      }));
      k.add(sleek([[0, -2.35], [0.42, -2.3], [0.55, -2], [0.4, -1.7], [0.13, -1.5], [0.12, -1.3], [0.17, -1.26]], 16), 0x8fe0c4, { kind: GLASS, glow: 0.8, rough: 0.12 });
    },
    染坊: () => [0x3b4fa8, 0xd9dcee, 0x6a3f9a].forEach((c, j) => flap((j - 1) * 1.15, 2.4, -0.9, 0.95, 4.6, c, 0.34, j * 1.1)),
    紙坊: () => {
      k.add(tube([[-1.6, 0, 0], [0, -0.25, 0], [1.6, 0, 0]], 0.02, 10, 4), STRAW);
      for (let j = 0; j < 5; j++) flap((j - 2) * 0.62, -0.2 - 0.05 * sin(j), 0, 0.52, 1.25 + 0.5 * abs(sin(j * 2.3)), [0xfbf3df, 0xe9f0d8, 0xf6dfe6][j % 3], 0.5, j * 0.9, { kind: PAPER, glow: 0.18 });
    },
    木器: () => [[-0.75, -0.9, 0xd9a25e, 0.9], [0.55, -0.75, 0x8fae78, 1.1], [-0.15, -1.9, 0xc78fa8, 0.8]].forEach(([x, y, c, s], j) => k.at(go(x, y, 0, 0, 0, 0, s), () => {
      const o = pend(0.07, j * 2);
      k.add(box(0.75, 0.75, 0.6, 0, -0.1, 0), 0xe7cfa4, { kind: WOOD, ...o });
      for (const e of [-1, 1]) k.add(box(0.72, 0.07, 0.8).rotateZ(e * -0.72).translate(e * 0.25, 0.48, 0), c, { kind: WOOD, ...o });
      k.add(cyl(0.17, 0.17, 0.05, 16).rotateX(PI / 2).translate(0, 0, 0.3), DARK, o);
      k.add(cyl(0.03, 0.03, 0.25, 6).rotateX(PI / 2).translate(0, -0.25, 0.4), OAK, o);
      chain(0, 0.75, -y / s);
    })),
    木輪: () => k.at(go(0, -1.05, 0), () => {
      const o = spin(0.22);
      k.add(ring(1.05, 0.12, 36, 6), OAK, { kind: WOOD, ...o });
      k.add(ring(1.18, 0.045, 36, 5), IRON, { ...metal(), ...o });
      for (let j = 0; j < 10; j++) k.add(cyl(0.05, 0.07, 1, 6, 0, 0.5, 0).rotateZ((j * TAU) / 10), 0xa87a4e, { kind: WOOD, ...o });
      k.add(cyl(0.2, 0.2, 0.45, 14).rotateX(PI / 2), DARK, { kind: WOOD, ...o });
      k.add(cyl(0.12, 0.12, 0.55, 12).rotateX(PI / 2), GOLD, metal());
    }),
    茶葉: () => k.at(go(0, -1.1, 0, 0, 0, -0.16), () => {
      k.add(sleek([[0, -0.75], [0.6, -0.72], [0.82, -0.35], [0.74, 0.1], [0.42, 0.34], [0.36, 0.36]], 20), COPPER, metal(0.9, 0.28));
      k.add(turned([[0.38, 0.34], [0.3, 0.45], [0.08, 0.52], [0.1, 0.62], [0, 0.68]], 16), COPPER, metal(0.9, 0.28));
      k.add(tube([[0.68, -0.35, 0], [1.05, -0.2, 0], [1.2, 0.3, 0], [1.42, 0.42, 0]], 0.1, 12, 8), COPPER, metal(0.9, 0.28));
      k.add(tube([[-0.62, 0.15, 0], [-0.6, 0.85, 0], [0, 1.08, 0], [0.55, 0.85, 0], [0.5, 0.2, 0]], 0.055, 18, 6), OAK, { kind: WOOD });
    }),
    花坊: () => k.at(go(0, -1.15, 0), () => {
      const o = pend(0.06);
      k.add(ball(0.92, 0, 0, 0, 20), 0xf0a8cc, { kind: BLOOM, glow: 0.05, ...o });
      for (let j = 0; j < 22; j++) {
        const y = 1 - (2 * (j + 0.5)) / 22,
          r = sqrt(1 - y * y);
        k.add(ball(0.24, r * sin(j * 2.4) * 0.9, y * 0.9, r * cos(j * 2.4) * 0.9, 7), [0xf6d9ea, 0xb98fe8, 0xffd479, 0xf28fb0][j % 4], { kind: BLOOM, ...o });
      }
      for (const a of [0, 2.1, 4.2]) k.add(cyl(0.015, 0.015, 1.1, 4, 0.35 * sin(a), 1.25, 0.35 * cos(a)), BRONZE, { ...metal(), ...o });
    }),
    刀具: () => k.at(go(0, -1.3, 0), () => {
      for (const s of [-1, 1]) k.at(go(0, 0, s * 0.05, 0, 0, s * 0.62), () => {
        k.add(plate([[-0.12, -0.2], [-0.13, 1.35], [0, 1.72], [0.13, 1.35], [0.12, -0.2]], 0.05, 0.02), 0xdfe6ee, { metal: 0.95, rough: 0.14, glow: 0.05 });
        k.add(box(0.62, 0.11, 0.14, 0, -0.24, 0), GOLD, metal());
        k.add(cyl(0.06, 0.07, 0.42, 8, 0, -0.5, 0), 0x7a2f2a, { kind: WOOD });
        k.add(ball(0.1, 0, -0.76, 0, 8), GOLD, metal());
      });
      k.add(ring(0.62, 0.06, 28, 6).translate(0, 0.42, 0), BRONZE, metal());
    }),
    麵包: () => k.at(go(0, -1.15, 0), () => {
      const o = pend(0.08);
      k.add(tube([[-0.15, -0.72, 0], [0.55, -0.15, 0.1], [0.95, 0.42, 0], [0.55, 0.85, 0], [0.08, 0.45, 0], [0, 0.1, 0.12], [-0.08, 0.45, 0], [-0.55, 0.85, 0], [-0.95, 0.42, 0], [-0.55, -0.15, -0.1], [0.15, -0.72, 0]], 0.2, 52, 9), 0xb8692c, { rough: 0.45, ...o });
      for (let j = 0; j < 16; j++) k.add(box(0.05, 0.05, 0.05, 0.75 * sin(j * 1.7), 0.45 + 0.35 * cos(j * 2.9), 0.17), 0xfff6e2, o);
      for (const s of [-1, 1]) for (let j = 0; j < 7; j++) k.add(ball(0.09, s * (1.15 + 0.07 * (j % 2)), -0.75 + j * 0.16, 0, 6).scale(1, 1, 1), 0xe3b85a, { ...o });
    }),
    玻璃: () => k.at(go(0, -1.2, 0), () => {
      k.add(cyl(0.05, 0.05, 2.2, 8).rotateZ(1.1).translate(0.75, 0.55, 0), IRON, metal());
      k.add(sleek([[0, -0.85], [0.5, -0.72], [0.78, -0.2], [0.66, 0.35], [0.3, 0.72], [0.1, 0.92]], 24).rotateZ(-0.35), 0xffa45c, { kind: GLASS, glow: 1, rough: 0.06, ...pend(0.05) });
      [0x6fd0e8, 0xc79af0, 0x9ae0a8].forEach((c, j) => k.add(ball(0.22 - j * 0.03, -0.95 + j * 0.35, -0.75 - 0.1 * j, 0.45, 12), c, { kind: GLASS, glow: 0.7, rough: 0.06 }));
    }),
    鍋具: () => {
      let y = -0.45;
      for (let j = 0; j < 5; j++) {
        const r = 0.36 + j * 0.13;
        k.at(go(0.05 * sin(j * 3), y - r * 0.55, 0), () => {
          const o = pend(0.05 + 0.01 * j, 0.4, 1);
          k.add(sleek([[0, -r * 0.55], [r * 0.85, -r * 0.5], [r, -r * 0.1], [r, r * 0.45], [r * 1.07, r * 0.47]], 20), j % 2 ? 0xd2895a : COPPER, { ...metal(0.9, 0.26), ...o });
          for (const s of [-1, 1]) k.add(ring(0.12, 0.03, 12, 5).translate(s * (r + 0.1), r * 0.2, 0), BRONZE, { ...metal(), ...o });
        });
        y -= r * 1.0;
      }
      chain(0, 0, -0.5);
    },
    風燈: () => [[-1.05, 1, 0.4, 0xff9a62], [-0.2, 1.75, 0.52, 0xffcf87], [0.75, 0.95, 0.46, 0xf27a86], [1.25, 1.95, 0.3, 0xffe0a8]].forEach(([x, l, r, c], j) => k.at(go(x, 0, 0.15 * (j % 2)), () => {
      const o = pend(0.12, j * 1.9, 1.1);
      k.add(cyl(0.012, 0.012, l - r, 4, 0, -(l - r) / 2, 0), DARK, o);
      const prof = Array.from({ length: 13 }, (_, i) => [r * sin((PI * (i + 1.2)) / 14.4) * (i % 2 ? 1 : 0.955), -r * 1.15 * cos((PI * (i + 1.2)) / 14.4)]);
      k.add(turned(prof, 16).translate(0, -l, 0), c, { kind: PAPER, glow: 0.95, ...o });
      for (const s of [-1, 1]) k.add(cyl(r * 0.3, r * 0.3, 0.07, 12, 0, -l + s * r * 1.14, 0), DARK, o);
      k.add(cyl(0.05, 0.02, 0.45, 6, 0, -l - r * 1.5, 0), 0xa83a44, o);
    })),
    陶壺: () => [[0, -2.1, 0.72, 0xb0623e], [0.04, -1.2, 0.55, 0xd08a58], [-0.03, -0.55, 0.38, 0x7f9a8a]].forEach(([x, y, r, c]) => k.add(sleek([[0, -r * 0.55], [r * 0.6, -r * 0.55], [r, r * 0.05], [r * 0.72, r * 0.52], [r * 0.42, r * 0.64], [r * 0.52, r * 0.76]], 20).translate(x, y, 0), c, { rough: 0.5 })),
    果鋪: () => k.at(go(0, 0, 0), () => {
      const o = pend(0.06);
      k.add(tube([[-1.2, -0.1, 0], [-0.3, -0.45, 0], [0.7, -0.35, 0], [1.3, -0.7, 0]], 0.07, 12, 6), OAK, { kind: WOOD, ...o });
      [[-0.75, -0.95, 0.42, 0xf2955e], [0.15, -1.15, 0.5, 0xd9443e], [1.0, -1.2, 0.38, 0xf0c04e]].forEach(([x, y, r, c]) => {
        k.add(ball(r, x, y, 0, 16), c, { rough: 0.35, ...o });
        k.add(plate([[0, 0], [0.3, 0.16], [0.55, 0], [0.3, -0.14]], 0.03, 0.01).rotateZ(0.5).translate(x + 0.03, y + r, 0.05), 0x6fa24a, o);
      });
      for (let j = 0; j < 14; j++) k.add(ball(0.13, -0.1 + 0.13 * ((j % 4) - 1.5) * (1 - floor(j / 4) * 0.2), -1.85 - floor(j / 4) * 0.2, 0.1 * ((j % 3) - 1), 7), 0x6b3f9a, { rough: 0.3, ...o });
    }),
    香料: () => {
      k.add(box(2.9, 0.1, 0.9, 0, -2.25, 0), OAK, { kind: WOOD });
      for (const s of [-1, 1]) chain(s * 1.35, 0, -2.25);
      [0xd94f2b, 0xe8b02e, 0x8a5a2a, 0x7aa04a, 0xb0447a].forEach((c, j) => {
        k.add(new T.ConeGeometry(0.29, 0.62 + 0.2 * (j % 2), 14).translate((j - 2) * 0.56, -1.88 + 0.1 * (j % 2), 0), c, { rough: 1 });
        k.add(cyl(0.3, 0.24, 0.1, 14, (j - 2) * 0.56, -2.18, 0), BRONZE, metal());
      });
      k.at(go(0, -0.3, 0), () => {
        const o = { move: { type: 'sway', at: [0, 0, 0], axis: [0, 0, 1], rate: 0.8, amp: 0.13, phase: 0 } };
        k.add(box(1.9, 0.06, 0.06), GOLD, { ...metal(), ...o });
        for (const s of [-1, 1]) {
          k.add(cyl(0.01, 0.01, 0.55, 4, s * 0.9, -0.28, 0), GOLD, { ...metal(), ...o });
          k.add(turned([[0, -0.1], [0.24, 0]], 14).translate(s * 0.9, -0.55, 0), GOLD, { ...metal(), ...o });
        }
      });
    },
    酒窖: () => k.at(go(0, -1.2, 0), () => {
      k.add(turned([[0.68, -0.75], [0.82, -0.35], [0.86, 0], [0.82, 0.35], [0.68, 0.75]], 22).rotateX(PI / 2), 0x9a6a40, { kind: WOOD });
      for (const s of [-1, 1]) {
        k.add(new T.CircleGeometry(0.68, 22).rotateY(s < 0 ? PI : 0).translate(0, 0, s * 0.72), 0xb98a58, { kind: WOOD });
        k.add(ring(0.72, 0.05, 24, 5).translate(0, 0, s * 0.7), IRON, metal());
        k.add(ring(0.85, 0.045, 24, 5).translate(0, 0, s * 0.28), IRON, metal());
      }
      k.add(cyl(0.05, 0.07, 0.34, 8).rotateX(PI / 2).translate(0, -0.38, 0.9), GOLD, metal());
      for (let j = 0; j < 12; j++) k.add(ball(0.12, 0.95 + 0.12 * ((j % 3) - 1), 0.1 - floor(j / 3) * 0.2, 0.1 * ((j % 2) - 0.5), 7), 0x7b2f5c, { rough: 0.3 });
    }),
    石器: () => {
      k.add(box(3, 0.16, 0.2, 0, -0.12, 0), DARK, { kind: WOOD });
      for (let j = 0; j < 5; j++) k.at(go((j - 2) * 0.58, -0.2, 0), () => {
        const s = 1.2 - j * 0.14,
          o = pend(0.1, j * 0.8, 1 + j * 0.1);
        k.add(cyl(0.012, 0.012, 0.5, 4, 0, -0.25, 0), STRAW, o);
        k.add(plate([[-0.2, 0], [-0.13, 0.12], [0.13, 0.12], [0.2, 0], [0.17, -1.35 * s], [0, -1.45 * s], [-0.17, -1.35 * s]], 0.13, 0.03).rotateY(0.35).translate(0, -0.55, 0), [0x8fa8a2, 0xa9a08a, 0x93a0b4][j % 3], { kind: STONE, ...o });
      });
    },
  };
  for (const q of kept) {
    const draw = signs[q.name];
    if (q.type !== 0 || !draw) continue;
    const face = q.depth / 2 + JETTY + (q.court ? 0.9 : 0),
      y = q.id === 'S2R13' ? 6.1 : 6.35;
    k.at(frame(q), () => {
      // 托著招牌的捲花銅架。
      const long = 1.75;
      if (q.name === '染坊') return void k.at(go(0, y, face + 1.05), draw);
      k.add(tube([[0, y, face - 0.1], [0, y + 0.06, face + long * 0.6], [0, y, face + long]], 0.05, 8, 6), BRONZE, metal());
      k.add(tube([[0, y - 0.9, face], [0, y - 0.75, face + 0.55], [0, y - 0.25, face + 0.7], [0, y - 0.15, face + 0.35], [0, y - 0.4, face + 0.3]], 0.035, 16, 5), BRONZE, metal());
      // 招牌側著掛，沿街走過來就看得到正面。
      const flat = ['帆布', '染坊', '紙坊', '銅燈', '風燈', '香料', '石器', '銀器', '木器', '香藥'].includes(q.name);
      k.at(go(0, y, face + (flat ? 1.05 : long * 0.82), flat ? 0 : PI / 2), draw);
      if (flat) k.add(cyl(0.035, 0.035, 3.3, 6).rotateZ(PI / 2).translate(0, y, face + 1.05), BRONZE, metal());
    });
    if (q.name === '茶葉') steams.push([...out(q, 0, 6.1, face + 3), 1.1, 0.5]);
    if (q.name === '麵包') {
      // 圓頂窯的煙囪。
      k.at(frame(q), () => k.add(turned([[0.5, 9.5], [0.42, 13], [0.62, 13.2], [0.5, 13.6]], 12).translate(-6.2, 0, -4), 0xb06a4c, { kind: BRICK }));
      steams.push([...out(q, -6.2, 13.6, -4), 1.6, 0.9]);
    }
  }

  // ---- 任務建築 ----
  const lot = (id) => index.get(id);
  {
    // 攻略組前線指揮所：石砌的瞭望鼓座、玻璃穹頂，正面兩面長旗。
    const q = lot('S2R04');
    k.at(frame(q), () => {
      const f = q.depth / 2 + JETTY + 0.14;
      for (const s of [-1, 1]) {
        k.add(cyl(0.05, 0.05, 2.3, 8).rotateZ(PI / 2).translate(s * 6.9, 8.35, f + 0.28), GOLD, metal());
        flap(s * 6.9, 8.3, f + 0.28, 1.9, 4.5, 0x2f2f7a, 0.22, s, { kind: CLOTH });
        flap(s * 6.9, 8.3, f + 0.3, 1.5, 4.1, 0x4a49a8, 0.2, s);
        // 五瓣梭徽。
        k.at(go(s * 6.9, 6.5, f + 0.36), () => {
          const o = { ...metal(0.7, 0.35), glow: 0.15, move: { type: 'wave', at: [0, 1.8, 0], axis: [0, 0, 1], rate: 1.5, amp: 0.05, phase: s } };
          for (let j = 0; j < 5; j++) k.add(plate([[0, 0.1], [0.13, 0.38], [0, 0.72], [-0.13, 0.38]], 0.02, 0).rotateZ((j * TAU) / 5), GOLD, o);
          k.add(ring(0.14, 0.03, 16, 4), GOLD, o);
        });
      }
      k.add(turned([[3.9, 8.2], [3.9, 9.4], [3.3, 9.6], [3.1, 12.4], [3.5, 12.6], [3.5, 12.9]], 10), ROCK, { kind: STONE });
      k.add(turned([[3, 12.9], [3, 14.6]], 10), 0xffd9a0, { kind: GLASS, glow: 0.9 });
      for (let j = 0; j < 10; j++) k.add(box(0.16, 1.8, 0.16, 3.05 * sin((j * TAU) / 10), 13.75, 3.05 * cos((j * TAU) / 10)), BRONZE, metal());
      k.add(turned([[4.1, 14.5], [3.5, 14.75], [2.9, 15.9], [1.7, 17], [0.45, 17.6], [0.12, 18.1], [0.05, 20.2], [0, 20.3]], 10), 0x4c5a86, { kind: TILE });
      k.add(ball(0.24, 0, 19, 0, 10), GOLD, metal());
      // 瞭望台的欄杆。
      k.add(ring(4.05, 0.07, 30, 5).rotateX(PI / 2).translate(0, 9.9 + 0.9, 0), BRONZE, metal());
      for (let j = 0; j < 10; j++) k.add(cyl(0.05, 0.05, 1.3, 5, 4.02 * sin((j * TAU) / 10), 10.1, 4.02 * cos((j * TAU) / 10)), BRONZE, metal());
    });
  }
  {
    // 星芒旅店：整排花陽台、三層重簷、樓頂的望樓，尖上一顆八角星燈。
    const o = plazaHalls[0],
      b = hallBox(o);
    k.at(frame(b), () => {
      const f = o.hd + JETTY;
      for (const [y, w] of [[6.05, o.hw - 0.3]]) {
        k.add(box(2 * w, 0.18, 1.5, 0, y, f + 0.75), OAK, { kind: WOOD });
        k.add(box(2 * w, 0.09, 0.1, 0, y + 1.05, f + 1.42), OAK, { kind: WOOD });
        for (let x = -w; x <= w + 0.01; x += w / 11) k.add(cyl(0.045, 0.06, 1, 6, x, y + 0.55, f + 1.42), IVORY, { kind: WOOD });
        for (let x = -w + 0.8; x < w; x += 2.05) k.add(tube([[x, y - 1.35, f], [x, y - 1.1, f + 0.6], [x, y - 0.1, f + 1.25]], 0.09, 8, 5), DARK, { kind: WOOD });
        for (let x = -w + 0.9, j = 0; x < w; x += 1.35, j++) k.add(ball(0.34, x, y + 1.05, f + 1.44, 9).scale(1, 1, 1), [0xe9a7c8, 0xb692ea, 0xfbe2ee][j % 3], { kind: BLOOM });
      }
      eaves(o.hw, f, o.h - 2.2, 0x6d5a80, 1.5, 1.5);
      // 望樓。
      k.at(go(0, 0, -0.6), () => {
        k.add(box(4.4, 3.2, 4.4, 0, 13, 0), 0xf3dfbc, { kind: PAINT });
        for (const s of [-1, 1]) for (const e of [-1, 1]) k.add(box(0.3, 7.2, 0.3, s * 2.15, 15, e * 2.15), OAK, { kind: WOOD });
        k.add(box(4.9, 0.2, 4.9, 0, 14.7, 0), OAK, { kind: WOOD });
        for (const a of [0, 1, 2, 3]) k.at(go(0, 0, 0, (a * PI) / 2), () => {
          k.add(box(4.2, 0.08, 0.08, 0, 15.7, 2.3), OAK, { kind: WOOD });
          for (let x = -1.8; x <= 1.9; x += 0.6) k.add(cyl(0.04, 0.05, 0.95, 5, x, 15.25, 2.3), IVORY, { kind: WOOD });
          k.add(ring(0.8, 0.1, 24, 6).translate(0, 13, 2.24), BRONZE, metal());
          k.add(new T.CircleGeometry(0.76, 22).translate(0, 13, 2.23), 0xffd08a, { kind: GLASS, glow: 0.9 });
          k.add(cyl(0.02, 0.02, 0.5, 4, 0, 18.1, 2.1), BRONZE, metal());
          k.add(ball(0.24, 0, 17.7, 2.1, 9), 0xffcf86, { glow: 1, ...pend(0.1, a) });
        });
        eaves(2.1, 2.1, 18.4, 0x6d5a80, 0.9, 1.25);
        k.add(turned([[2.5, 18.7], [1.6, 19.6], [0.7, 20.9], [0.16, 22.2], [0.05, 23.2]], 4).rotateY(PI / 4), 0x6d5a80, { kind: TILE });
        k.at(go(0, 24.3, 0), () => {
          const s8 = Array.from({ length: 16 }, (_, j) => [(j % 2 ? 0.45 : 1.25) * sin((j * PI) / 8), (j % 2 ? 0.45 : 1.25) * cos((j * PI) / 8)]);
          for (const a of [0, PI / 2]) k.at(go(0, 0, 0, a), () => k.add(plate(s8, 0.16, 0.05), 0xffe09a, { glow: 1, ...spin(0.25, [0, 1, 0]) }));
        });
      });
      // 一樓的拱廊，只是貼牆的半柱，不佔路。
      for (let j = 0; j < 7; j++) {
        const x = -o.hw + 0.5 + (j * (2 * o.hw - 1)) / 6;
        if (abs(x) > 1.6) k.add(cyl(0.16, 0.2, 3.1, 10, x, 1.55, o.hd + 0.04), 0xd9c8b0, { kind: STONE });
      }
      moon(0, o.hd + 0.08, 1.75);
    });
    for (let x = -10.5, j = 0; x < 11; x += 1.1, j++) hang(...out(b, x, 6, o.hd + JETTY + 1.45), b.angle, 1, 0.7 + 0.6 * abs(sin(j * 2.1)), j);
  }
  {
    // 瑪拉鍛造工坊：磚拱、銅皮大煙囪、牆上的鐵件。花冠在這裡留了一個缺口出煙。
    const q = lot('S4R01'),
      f = q.depth / 2,
      w = q.width / 2,
      o = hollows.get('S4R01');
    k.at(frame(q), () => {
      for (const s of [-1, 1]) {
        k.add(box(w - o.half, o.high, 0.22, (s * (w + o.half)) / 2, o.high / 2, f + 0.08), 0xa65a42, { kind: BRICK });
        k.add(box(w - o.half + 0.2, 0.5, 0.36, (s * (w + o.half)) / 2, 0.25, f + 0.12), ROCK, { kind: STONE });
        k.at(go(s * w, 0, 0, (s * PI) / 2), () => k.add(box(q.depth, o.high, 0.12, 0, o.high / 2, 0.04), 0xa65a42, { kind: BRICK }));
        // 牆上掛的鐵件：大鎚、鐵鉗。
        k.at(go((s * (w + o.half)) / 2, 2.5, f + 0.3), () => {
          if (s < 0) {
            k.add(cyl(0.07, 0.07, 2.1, 8).rotateZ(0.5), OAK, { kind: WOOD });
            k.add(box(0.95, 0.5, 0.4).rotateZ(0.5).translate(-0.5, 0.92, 0), IRON, metal(0.7, 0.45));
          } else for (const e of [-1, 1]) k.add(tube([[e * 0.35, -1, 0], [e * 0.12, -0.1, 0], [-e * 0.1, 0.2, 0], [-e * 0.42, 0.65, 0], [-e * 0.1, 1.05, 0]], 0.06, 14, 6), IRON, metal(0.7, 0.45));
        });
      }
      // 拱：一塊一塊的楔石。
      for (let j = 0; j <= 18; j++) {
        const a = (j / 18) * PI,
          x = -cos(a) * (o.half + 0.1),
          y = 2.9 + sin(a) * 2.35;
        k.add(box(0.95, 0.66, 0.5).rotateZ(atan2(cos(a) * 2.35, sin(a) * (o.half + 0.1))).translate(x, y, f + 0.14), j === 9 ? ROCK : j % 2 ? 0xb9684c : 0x93503c, { kind: BRICK });
      }
      // 大煙囪。
      k.add(turned([[1.9, 4], [1.9, 13], [1.35, 15.5], [1.15, 23], [1.5, 23.5], [1.5, 24.2], [1.05, 24.6]], 16).translate(-5.4, 0, -3.5), COPPER, metal(0.82, 0.4));
      for (const y of [13.2, 17, 20.5]) k.add(ring(y < 14 ? 1.9 : 1.33, 0.1, 24, 6).rotateX(PI / 2).translate(-5.4, y, -3.5), BRONZE, metal());
      k.add(new T.CircleGeometry(1, 16).rotateX(-PI / 2).translate(-5.4, 24.3, -3.5), 0xff7a2a, { glow: 1 });
      // 門楣上的鐵砧。
      k.add(plate([[-1.2, 0.5], [-0.5, 0.32], [-0.35, 0], [-0.7, -0.3], [0.8, -0.3], [0.42, 0], [0.55, 0.3], [1, 0.34], [1, 0.62], [-0.5, 0.62]], 0.35).translate(0, q.h - 1.35, f + JETTY + 0.25), IRON, metal(0.75, 0.4));
    });
    smoke.push([...out(q, -5.4, 24.4, -3.5)]);
  }
  {
    // 露娜香藥鋪：整個屋頂是玻璃花房，兩側的牆也是玻璃。
    const q = lot('S2R11'),
      f = q.depth / 2,
      w = q.width / 2,
      o = hollows.get('S2R11'),
      y = q.h - 0.75,
      arch = (t) => [-cos(t * PI) * (f + 0.15), y + 5.6 * sin(t * PI) ** 0.8];
    k.at(frame(q), () => {
      const g = new T.PlaneGeometry(1, 1, 14, 20),
        P = g.attributes.position;
      for (let j = 0; j < P.count; j++) {
        const [v, h] = arch(P.getY(j) + 0.5);
        P.setXYZ(j, P.getX(j) * (2 * w - 0.4), h, v);
      }
      g.computeVertexNormals();
      k.add(g, 0xa8f0d0, { kind: GLASS, glow: 0.75, rough: 0.1 });
      for (let j = 0; j <= 8; j++) k.add(tube(Array.from({ length: 13 }, (_, i) => ((a) => [-w + 0.2 + (j * (2 * w - 0.4)) / 8, a[1] + 0.04, a[0]])(arch(i / 12))), 0.085, 26, 5), BRONZE, metal());
      for (const t of [0.01, 0.17, 0.33, 0.5, 0.67, 0.83, 0.99]) k.add(box(2 * w - 0.3, 0.1, 0.1, 0, arch(t)[1] + 0.05, arch(t)[0]), BRONZE, metal());
      for (const s of [-1, 1]) {
        // 山牆也是玻璃。
        const gable = new T.Shape(Array.from({ length: 21 }, (_, i) => ((a) => new T.Vector2(a[0], a[1]))(arch(i / 20))));
        k.at(go(s * (w - 0.2), 0, 0, (s * PI) / 2), () => k.add(new T.ShapeGeometry(gable), 0xa8f0d0, { kind: GLASS, glow: 0.75, rough: 0.1 }));
        // 店面兩側的玻璃窗。
        const a = (s * (w + o.half)) / 2,
          wide = w - o.half - 0.5;
        k.add(box(wide, 3, 0.1, a, 2.15, f + 0.08), 0xbdf3dc, { kind: GLASS, glow: 0.8, rough: 0.1 });
        k.add(box(wide + 0.3, 0.6, 0.3, a, 0.34, f + 0.1), ROCK, { kind: STONE });
        for (let j = 0; j <= 3; j++) k.add(box(0.1, 3.2, 0.16, a - wide / 2 + (j * wide) / 3, 2.15, f + 0.12), BRONZE, metal());
        for (const h of [0.62, 2.2, 3.72]) k.add(box(wide + 0.1, 0.1, 0.16, a, h, f + 0.12), BRONZE, metal());
      }
      k.add(turned([[0.35, y + 5.5], [0.5, y + 6.1], [0.12, y + 6.9], [0.03, y + 7.8]], 10), BRONZE, metal());
    });
    steams.push([...out(q, 3, y + 5.8, 0), 1.5, 0.7]);
    for (let x = -8.5, j = 0; x < 9; x += 1.2, j++) hang(...out(q, x, y + 0.1, f + 0.5), q.angle, 1.1, 0.8 + 0.9 * abs(sin(j * 1.9)), j);
  }
  {
    // 生命紀念小禮拜堂：藤根抱住的石堂，七瓣花窗，全城只有這裡開白花。
    const q = lot('A38'),
      f = q.depth / 2,
      w = q.width / 2;
    k.at(frame(q), () => {
      k.at(go(0, 7.35, f + 0.14), () => {
        k.add(new T.CircleGeometry(1.75, 34), 0x2b2746, { kind: PAINT });
        for (let j = 0; j < 7; j++) k.add(plate([[0, 0.42], [0.34, 0.95], [0.3, 1.35], [0, 1.58], [-0.3, 1.35], [-0.34, 0.95]], 0.05, 0.01).rotateZ((j * TAU) / 7), [0xffe2a0, 0xbfd8ff, 0xe3c8ff, 0xffd0dc, 0xd2f2d8, 0xffe9c8, 0xcfd6ff][j], { kind: GLASS, glow: 1 });
        k.add(ball(0.3, 0, 0, 0.02, 12), 0xfff4d8, { glow: 1 });
        k.add(ring(1.78, 0.17, 40, 8), ROCK, { kind: STONE });
        k.add(ring(1.98, 0.06, 40, 6), BRONZE, metal());
      });
      k.add(box(q.width - 0.3, 3.1, 0.14, 0, 5.9 + 1.5, f + 0.04), 0xb9b4b4, { kind: STONE });
      // 藤根從兩側抱上來。
      for (const s of [-1, 1]) for (let j = 0; j < 4; j++) {
        const x = s * (w - 0.1 - j * 0.5);
        k.add(tube([[x + s * (1.5 - j * 0.2), -0.2, f + 0.9 - j * 0.2], [x + s * 0.3, 1.6, f + 0.34], [x - s * 0.1, 4.4, f + 0.3], [x - s * (0.3 + j * 0.32), 7.5 + j * 0.4, f + 0.26], [x - s * (1 + j * 0.5), 9.6 + 0.3 * j, f + 0.2]], 0.26 - j * 0.045, 22, 7), 0x6b4f3f, { kind: WOOD });
      }
      // 小鐘架，避開跑酷的板道。
      k.at(go(-4.6, 0, -3), () => {
        for (const s of [-1, 1]) k.add(box(0.28, 3.6, 0.28, s * 0.95, 13.6, 0), OAK, { kind: WOOD });
        k.add(turned([[1.9, 15.2], [1, 16.2], [0.4, 17.6], [0.05, 19]], 4).rotateY(PI / 4), 0x6d6a84, { kind: TILE });
        k.at(go(0, 15, 0), () => k.add(turned([[0.08, 0], [0.3, -0.15], [0.42, -0.75], [0.6, -1.15], [0.64, -1.2]], 16), GOLD, { ...metal(), ...pend(0.18, 0, 1.1) }));
      });
    });
    for (let j = 0; j < 16; j++) {
      const s = j % 2 ? 1 : -1,
        t = floor(j / 2) / 8;
      hang(...out(q, s * (w - 0.1 - 4.2 * t), 9.9 - 3.4 * (1 - t) * 0.2 - 0.1 * j, f + 0.5), q.angle + 0.2 * sin(j), 1.25, 1.1 + 1.6 * abs(sin(j * 1.7)), -(j + 3));
    }
    for (let j = 0; j < 8; j++) hang(...out(q, -5.6 + j * 1.6, 10.6, f + 0.55), q.angle, 1.3, 0.9 + 1.2 * abs(sin(j * 2.9)), -(j + 31));
  }
  {
    // 無主的水門貨棧：枯藤、釘死的窗、歪掉的吊臂。全城唯一不開花的房子。
    const q = lot('H2L28-01'),
      f = q.depth / 2,
      w = q.width / 2;
    k.at(frame(q), () => {
      for (let j = 0; j < 13; j++) {
        const x = -w + 0.5 + j * ((2 * w - 1) / 12),
          t = 5 + 4.6 * abs(sin(j * 2.7));
        k.add(tube([[x, -0.1, f + 0.5], [x + 0.5 * sin(j * 1.7), t * 0.35, f + 0.14], [x + 0.9 * sin(j * 2.9), t * 0.7, f + 0.16], [x + 1.4 * sin(j * 1.1), t, f + 0.12]], 0.05 + 0.05 * abs(sin(j * 5)), 14, 5), 0x4d433f, { kind: WOOD });
      }
      for (let j = 0; j < 7; j++) k.at(go(-w + 1.6 + j * 2.35, 5.2 + 2.6 * (j % 2), f + 0.16), () => {
        for (const e of [-0.42, 0.1, 0.5]) k.add(box(2, 0.26, 0.07).rotateZ(0.18 * sin(j * 7 + e * 9)).translate(0, e, 0), 0x6a5a50, { kind: WOOD });
      });
      k.add(box(0.3, 0.3, 4.2, 5.2, 9.3, f + 1.4), DARK, { kind: WOOD });
      k.add(cyl(0.02, 0.02, 3.4, 4, 5.2, 7.5, f + 3.2), STRAW, { move: { type: 'sway', at: [5.2, 9.2, f + 3.2], axis: [1, 0, 0], rate: 0.7, amp: 0.12 } });
      k.add(ring(0.26, 0.06, 14, 5, PI * 1.5).translate(5.2, 5.6, f + 3.2), IRON, { ...metal(0.6, 0.6), move: { type: 'sway', at: [5.2, 9.2, f + 3.2], axis: [1, 0, 0], rate: 0.7, amp: 0.12 } });
    });
  }
  {
    // 阿爾登製輪院：慢慢轉的大水輪，架在工作台後面。
    const p = world(2, 868, 21);
    k.at(go(p.x, 0, p.z, -2 * step), () => k.at(go(0, 4.5, 0, PI / 2), () => {
      const o = spin(0.16);
      for (const z of [-0.7, 0.7]) {
        k.add(ring(4.1, 0.17, 56, 6).translate(0, 0, z), OAK, { kind: WOOD, ...o });
        k.add(ring(3.2, 0.1, 48, 5).translate(0, 0, z), OAK, { kind: WOOD, ...o });
        for (let j = 0; j < 12; j++) k.add(box(0.2, 4, 0.16, 0, 2.05, z).rotateZ((j * TAU) / 12), 0xa87a4e, { kind: WOOD, ...o });
      }
      for (let j = 0; j < 24; j++) k.add(box(0.1, 1, 1.5, 0, 3.7, 0).rotateZ((j * TAU) / 24), 0x8a6040, { kind: WOOD, ...o });
      k.add(cyl(0.34, 0.34, 2.6, 14).rotateX(PI / 2), DARK, { kind: WOOD, ...o });
      for (const z of [-1.25, 1.25]) {
        k.add(cyl(0.45, 0.45, 0.16, 16).rotateX(PI / 2).translate(0, 0, z), GOLD, metal());
        for (const s of [-1, 1]) k.add(box(0.32, 5.1, 0.32, 0, -2.3, 0).rotateZ(s * 0.34).translate(0, 0, z), OAK, { kind: WOOD });
      }
    }));
  }
  // ---- 五間小屋：各自的門口 ----
  for (const h of homes) {
    const o = { ...stoop(lot(h.lot), 0.04), yaw: h.yaw };
    k.at(frame(o), () => {
      // 門上的圓藤棚。
      k.add(new T.SphereGeometry(1.75, 18, 7, 0, TAU, 0, PI * 0.42).scale(1, 0.62, 0.8).translate(0, 2.55, 0.35), [0xc9a04a, 0x4a72a0, 0x7a9a5a, 0xa85a48, 0xb08a68][h.i], { kind: TILE });
      for (const s of [-1, 1]) k.add(tube([[s * 1.5, 0, 0.3], [s * 1.42, 1.4, 0.55], [s * 1.5, 2.85, 0.7]], 0.08, 8, 6), DARK, { kind: WOOD });
      k.at(go(1.95, 2.9, 0.55), () => {
        k.add(tube([[0, 0.1, -0.6], [0, 0.3, -0.2], [0, 0.1, 0.1]], 0.035, 8, 5), BRONZE, metal());
        if (h.i === 0) k.add(turned([[0.05, 0], [0.18, -0.1], [0.27, -0.5], [0.4, -0.72]], 14), GOLD, { ...metal(), ...pend(0.2) });
        if (h.i === 1) {
          k.add(ball(0.33, 0, -0.5, 0, 12).scale(0.6, 1, 1.25), 0x7fc4ea, { kind: PAPER, glow: 1, ...pend(0.14) });
          k.add(plate([[0.36, 0], [0.72, 0.26], [0.72, -0.26]], 0.04).rotateY(PI / 2).translate(0, -0.5, 0), 0x3f7fb5, { glow: 0.5, ...pend(0.14) });
        }
        if (h.i === 2) for (let j = 0; j < 7; j++) k.add(ball(0.17, 0.22 * sin(j * 2.4), -0.35 + 0.12 * cos(j * 3), 0.25 * cos(j * 2.4), 7), [0xf6d9ea, 0xfff2c0, 0xb98fe8][j % 3], { kind: BLOOM });
        if (h.i === 4) for (let j = 0; j < 3; j++) k.add(plate([[-0.14, -0.3], [-0.12, 0.12], [0.12, 0.12], [0.14, -0.3]], 0.07).translate((j - 1) * 0.32, -0.45 - 0.08 * j, 0), 0x9fb0a6, { kind: STONE, ...pend(0.12, j) });
      });
      if (h.i === 3) {
        k.add(turned([[0.95, 0], [1, 0.7], [0.8, 1.3], [0.35, 1.7], [0.28, 2.7], [0.36, 2.8]], 14).translate(3.2, 0, 0.55), 0xa65a42, { kind: BRICK });
        k.add(new T.CircleGeometry(0.36, 16).translate(3.2, 0.72, 1.53), 0xff8a3a, { glow: 1 });
        steams.push([...out(o, 3.2, 2.8, 0.55), 1, 0.45]);
      }
    });
  }
  {
    // 榛婆的煎鍋冒著熱氣，攤頂掛一塊蜜餅。
    const p = world(1, 119, -5.2);
    k.at(go(p.x, 0, p.z, -step + PI / 2), () => k.at(go(0, 4.5, 0), () => {
      k.add(cyl(0.72, 0.72, 0.2, 24).rotateX(PI / 2), 0xd98f3a, { rough: 0.4, ...pend(0.1) });
      k.add(ring(0.72, 0.1, 26, 7), 0xa65f24, { rough: 0.5, ...pend(0.1) });
      for (let j = 0; j < 9; j++) for (const s of [-1, 1]) k.add(ball(0.06, 0.42 * sin(j * 2.4) * sqrt(j / 9), 0.42 * cos(j * 2.4) * sqrt(j / 9), s * 0.11, 6), 0xfff0c4, pend(0.1));
    }));
  }

  furnish({ k, shapes: { go, box, cyl, ball, ring, turned, sleek, tube, plate }, out, flap, pend, spin, eaves, hang, steams });

  // ---- 樹根長椅：一塊留著樹皮邊的厚板，底下兩團老根，椅背是彎藤 ----
  for (const [n, o] of benches.entries()) k.at(frame(o), () => {
    const g = new T.BoxGeometry(2.5, 0.11, 0.62, 10, 1, 3),
      P = g.attributes.position;
    for (let j = 0; j < P.count; j++) P.setZ(j, P.getZ(j) + 0.09 * cos(P.getX(j) * 1.25) + 0.03 * sin(P.getX(j) * 7 + n) * Math.sign(P.getZ(j)));
    g.computeVertexNormals();
    k.add(g.translate(0, 0.47, 0), 0xa9794f, { kind: WOOD });
    for (const s of [-1, 1]) for (let j = 0; j < 4; j++) k.add(tube([[s * (0.85 + 0.22 * sin(j * 1.9)), -0.05, 0.34 * cos(j * 1.6)], [s * (0.9 - 0.1 * j * 0.3), 0.2, 0.15 * cos(j * 1.6)], [s * 0.88, 0.44, 0.02]], 0.1 - 0.012 * j, 6, 6), 0x6b4f3f, { kind: WOOD });
    for (const [h, x] of [[1.25, 1.2], [1.05, 0.8], [0.88, 0.42]]) k.add(tube([[-x, 0.4, -0.28], [-x * 0.92, h * 0.8, -0.38], [0, h, -0.44], [x * 0.92, h * 0.8, -0.38], [x, 0.4, -0.28]], 0.045, 18, 5), DARK, { kind: WOOD });
    // 椅邊一盞小地燈。
    k.add(turned([[0.13, 0], [0.16, 0.05], [0.06, 0.1], [0.05, 0.5], [0.13, 0.55]], 9).translate(1.65, 0, 0), IRON, metal(0.6, 0.5));
    k.add(ball(0.13, 1.65, 0.67, 0, 9), 0xffcf86, { glow: 1 });
  });

  // ---- 花河的水門：城牆上一道銅柵拱，水從這裡流出去 ----
  {
    const u = STREAM.to,
      p = world(1, u + 1, streamAt(u)),
      w = streamWide(u) + 0.7;
    k.at(go(p.x, 0, p.z, -step), () => {
      k.add(new T.CircleGeometry(w, 26, 0, PI), 0x1d1c30);
      k.add(ring(w, 0.34, 26, 7, PI).translate(0, 0, 0.1), ROCK, { kind: STONE });
      for (let x = -w + 0.5; x < w; x += 0.62) k.add(cyl(0.05, 0.05, sqrt(max(0.1, w * w - x * x)), 6, x, sqrt(max(0.1, w * w - x * x)) / 2, 0.14), BRONZE, metal());
    });
  }
  // 源頭：老根圍住的泉眼。
  {
    const p = world(1, STREAM.from - 2, streamAt(STREAM.from));
    k.at(go(p.x, 0, p.z), () => {
      for (let j = 0; j < 15; j++) {
        const a = (j / 15) * TAU,
          r = STREAM.pool + 0.5 + 0.3 * sin(j * 5);
        if (abs(atan2(sin(a - step), cos(a - step))) < 0.5) continue;
        k.add(new T.DodecahedronGeometry(0.55 + 0.3 * abs(sin(j * 3.7))).scale(1.3, 0.6, 1).translate(r * sin(a), 0.08, -r * cos(a)), [ROCK, 0x8f8a92, 0xb4aca6][j % 3], { kind: STONE });
      }
    });
  }
  return { craft: k, smoke, steams, dead: new Set(['H2L28-01']), special };
}

// 畫這一整塊的材質。common 是紫藤共用的公式，燈光一圈圈亮起來時，房子跟著亮。
export function workMaterial(u, common) {
  const m = new T.MeshStandardMaterial({ side: T.DoubleSide, shadowSide: T.BackSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { lampHour: dusk, workClock: breath.clock });
    s.vertexShader = `uniform float workClock;attribute vec3 tint,pivot,axis;attribute vec4 stuff,move;varying vec3 wTint,wAt,wUp;varying vec4 wStuff;
vec3 swing(vec3 v,float a){vec3 k=axis;return v*cos(a)+cross(k,v)*sin(a)+k*dot(k,v)*(1.-cos(a));}
float swingBy(){return move.x<1.5?sin(workClock*move.y+move.w)*move.z+.35*move.z*sin(workClock*move.y*2.3+move.w*1.7):workClock*move.y;}
` + s.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n if(move.x>.5&&move.x<2.5)objectNormal=swing(objectNormal,swingBy());')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
 if(move.x>.5&&move.x<2.5)transformed=pivot+swing(transformed-pivot,swingBy());
 else if(move.x>2.5){float h=max(0.,pivot.y-transformed.y),x=dot(transformed-pivot,cross(axis,vec3(0.,1.,0.)));transformed+=axis*h*move.z*(sin(workClock*move.y+move.w-h*1.1+x*.9)+.5*sin(workClock*move.y*2.1+x*2.+move.w)+.35);}
 wTint=tint;wStuff=stuff;wAt=position;wUp=normal;`);
    s.fragmentShader = `uniform float lampHour;varying vec3 wTint,wAt,wUp;varying vec4 wStuff;float wGlow=0.;
` + common + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
 {int kind=int(wStuff.x+.5);vec3 c=wTint,N=normalize(wUp);float px=max(fwidth(wAt.y),fwidth(wAt.x)+fwidth(wAt.z)),near=clamp(1.3-px*14.,0.,1.);
 vec2 wall=vec2(dot(wAt.xz,normalize(vec2(-N.z,N.x)+1e-4)),wAt.y);if(abs(N.y)>.7)wall=wAt.xz;wGlow=wStuff.w;
 if(kind==1){float g=cn(vec2(wall.x*13.,wall.y*1.6))*.6+cn(vec2(wall.x*2.,wall.y*9.))*.4;c*=mix(.95,.58+.75*g,near);}
 else if(kind==2){vec2 q=vec2(wall.x/.9+.5*mod(floor(wall.y/.42),2.),wall.y/.42),b=abs(fract(q)-.5);c*=(.82+.34*chaos(floor(q)))*mix(1.,.78+.4*cn(wall*7.),near)*(1.-.42*max(smoothstep(.46,.49,b.x),smoothstep(.42,.49,b.y))*clamp(1.2-px*5.,0.,1.));}
 else if(kind==3){vec2 q=vec2(wall.x*2.2,(wAt.y*1.6+length(wAt.xz)*.9)*2.);float r=floor(q.y);q.x+=.5*mod(r,2.);vec2 v=vec2(fract(q.x)-.5,fract(q.y));float e=.5-length(vec2(v.x,v.y*.5));c*=mix(1.,(.70+.42*smoothstep(.0,.22,e))*(.84+.32*chaos(vec2(floor(q.x),r))),clamp(1.2-px*4.,0.,1.));}
 else if(kind==4){float cell=cn(wall*1.1)*.6+cn(wall*3.1)*.4;vec3 see=normalize(wAt-cameraPosition);float fres=pow(1.-abs(dot(see,N)),2.);vec3 sky=mix(vec3(.62,.60,.86),vec3(.10,.10,.24),uNight);
  c=mix(c*(.34+.5*cell),vec3(.13,.24,.12)*(.6+cell),smoothstep(.52,.62,cell)*.55);c=mix(c,sky,.08+.34*fres);c*=.82;c+=vec3(.12)*smoothstep(.06,.0,abs(fract(wall.x*.31+wall.y*.19)-.5))*(1.-uNight);}
 else if(kind==5){c*=mix(1.,.90+.14*sin(wall.x*90.)*sin(wall.y*90.),clamp(1.-px*30.,0.,1.))*(.86+.24*cn(wall*1.6));}
 else if(kind==6){float r=floor(wall.y/.21);vec2 q=vec2(wall.x/.5+.5*mod(r,2.),wall.y/.21),b=abs(fract(q)-.5);float j=max(smoothstep(.455,.475,b.x),smoothstep(.39,.44,b.y))*clamp(1.2-px*9.,0.,1.);c=mix(c*(.72+.5*chaos(floor(q)))*(.85+.3*cn(wall*6.)),vec3(.42,.37,.34),j);}
 else if(kind==7){vec3 q=wAt*6.5;vec2 i=floor(vec2(q.x+q.z*.7,q.y+q.z*.4));vec2 v=fract(vec2(q.x+q.z*.7,q.y+q.z*.4))-.5;float h=chaos(i);float pet=.5+.5*cos(atan(v.y,v.x)*5.+h*6.);c=mix(mix(c,vec3(1.,.95,.98),.35*h),vec3(.20,.34,.12),near*step(.86,h));c*=mix(.9,(.56+.62*smoothstep(.62,.10,length(v)+.14*pet)),near);c=mix(c,vec3(1.,.84,.36),near*smoothstep(.13,.07,length(v)));}
 else if(kind==8){c*=.86+.18*cn(wall*5.)+.06*sin(wall.y*40.)*near;}
 else c*=.93+.12*cn(wall*2.3);
 diffuseColor.rgb=c;}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=wStuff.z;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor=wStuff.y;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
 {float n=floor(span(wAt.xz)/RINGW)+1.;totalEmissiveRadiance+=diffuseColor.rgb*(wGlow*mix(wStuff.x>3.5&&wStuff.x<4.5?.03:.22,wStuff.x>3.5&&wStuff.x<4.5?.60:1.15,lampHour)+vec3(.13,.11,.17)*(1.-uNight)+vec3(.70,.36,.16)*uNight*ringLit(n)*.34);}`);
  };
  m.customProgramCacheKey = () => 'wisteria-works';
  return m;
}
