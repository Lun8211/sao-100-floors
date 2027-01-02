// 打劍的模子：劍身、劍羽、護手、握把、銅箍，和沿著曲線掃出來的骨幹。平面各有各的法線，稜邊才利得起來。
// 每個頂點帶兩樣資料：edge 越大越靠近刃口，off.x 是哪一種料：0 劍身、1 舊青銅、2 纏革、3 翼骨、4 黑鐵。
import { T, cos, pi, sin, tau } from './kit.js';

const { abs, max, min } = Math;
export const STUFF = { blade: 0, bronze: 1, hide: 2, bone: 3, iron: 4 };
const vec = (p) => new T.Vector3(...p);
// 收集三角形的籃子。add 收一塊，seal 封成網格。path 給了才寫雷走到哪裡。
export function mould() {
  const P = [],
    N = [],
    O = [],
    E = [],
    Q = [];
  const tri = (pts, n, e, stuff, q) =>
    pts.forEach((p, i) => {
      P.push(p.x, p.y, p.z);
      N.push(n.x, n.y, n.z);
      O.push(stuff, 0, 0);
      E.push(e[i]);
      Q.push(q[i]);
    });
  const face = (a, b, c, out, e, stuff, q) => {
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    if (n.lengthSq() < 1e-14) return;
    n.normalize();
    if (n.dot(out) < 0) tri([a, c, b], n.negate(), [e[0], e[2], e[1]], stuff, [q[0], q[2], q[1]]);
    else tri([a, b, c], n, e, stuff, q);
  };
  const self = {
    // 一圈一圈的截面接起來。edge(k, i) 是第 i 圈第 k 點有多靠近刃口，path(i) 是雷走了多遠。
    // 面朝哪邊是從每圈的中心往外看決定的；截面凹得深的，用 heart(i) 指定一個在裡面的點。
    skin(rings, { edge = () => 0.3, stuff = 0, closed = false, caps = true, path = () => 0, heart = null } = {}) {
      const R = rings.map((r) => r.map(vec)),
        mid = R.map((r, i) => heart ? vec(heart(i)) : r.reduce((s, p) => s.add(p), new T.Vector3()).multiplyScalar(1 / r.length)),
        n = R[0].length;
      for (let i = 0; i < R.length - (closed ? 0 : 1); i++) {
        const j = (i + 1) % R.length;
        for (let k = 0; k < n; k++) {
          const m = (k + 1) % n,
            [a, b, c, d] = [R[i][k], R[i][m], R[j][m], R[j][k]],
            out = a.clone().add(b).add(c).add(d).multiplyScalar(0.25).sub(mid[i].clone().add(mid[j]).multiplyScalar(0.5));
          face(a, b, c, out, [edge(k, i), edge(m, i), edge(m, j)], stuff, [path(i), path(i), path(j)]);
          face(a, c, d, out, [edge(k, i), edge(m, j), edge(k, j)], stuff, [path(i), path(j), path(j)]);
        }
      }
      if (caps && !closed)
        for (const [i, q] of [[0, 1], [R.length - 1, R.length - 2]]) {
          const out = mid[i].clone().sub(mid[q]);
          for (let k = 0; k < n; k++) face(R[i][k], R[i][(k + 1) % n], mid[i], out, [0.7, 0.7, 0.2], stuff, [path(i), path(i), path(i)]);
        }
      return self;
    },
    // 沿路徑掃出一個截面。size(t, i) 是粗細，可以給 [橫, 直]。
    sweep(path, sec, { closed = false, size = () => 1, up = [0, 0, 1], edge = (k) => (k % 2 ? 0.6 : 0.4), ...rest } = {}) {
      const p = path.map(vec),
        U = vec(up),
        n = p.length;
      return self.skin(
        p.map((c, i) => {
          const a = closed ? p[(i + n - 1) % n] : p[max(0, i - 1)],
            b = closed ? p[(i + 1) % n] : p[min(n - 1, i + 1)],
            t = b.clone().sub(a).normalize(),
            s = new T.Vector3().crossVectors(t, U).normalize(),
            w = new T.Vector3().crossVectors(s, t),
            k = size(i / (n - 1), i),
            [kx, ky] = Array.isArray(k) ? k : [k, k];
          return sec.map(([x, y]) => c.clone().addScaledVector(s, x * kx).addScaledVector(w, y * ky).toArray());
        }),
        { closed, edge, ...rest },
      );
    },
    // 一塊有倒角的板。pts 是外形，holes 是鏤空，z 是正面在哪裡。
    plate(pts, { deep = 0.4, bevel = 0.08, z = 0, holes = [], at = [0, 0], turn = 0, scale = 1, stuff = 1 } = {}) {
      const V = (l) => l.map(([x, y]) => new T.Vector2(x, y)),
        shape = new T.Shape(V(pts));
      for (const h of holes) shape.holes.push(new T.Path(V(h)));
      const g = new T.ExtrudeGeometry(shape, { depth: deep, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1 });
      const { position: p, normal: n } = g.attributes,
        [c, s] = [cos(turn), sin(turn)];
      for (let i = 0; i < p.count; i++) {
        const spin = (x, y) => [x * c - y * s, x * s + y * c],
          [x, y] = spin(p.getX(i) * scale, p.getY(i) * scale),
          [nx, ny] = spin(n.getX(i), n.getY(i)),
          f = abs(n.getZ(i));
        P.push(x + at[0], y + at[1], p.getZ(i) + z - deep - bevel);
        N.push(nx, ny, n.getZ(i));
        O.push(stuff, 0, 0);
        E.push(f > 0.2 && f < 0.95 ? 0.9 : f >= 0.95 ? 0.15 : 0.3);
        Q.push(0);
      }
      return self;
    },
    ring: (r, sec, { at = [0, 0, 0], flat = false, n = 40, from = 0, to = tau, ...rest } = {}) => {
      const whole = to - from > tau - 1e-6,
        pts = Array.from({ length: whole ? n : n + 1 }, (_, k) => {
          const a = from + ((to - from) * k) / n;
          return flat ? [at[0] + r * sin(a), at[1], at[2] + r * cos(a)] : [at[0] + r * sin(a), at[1] + r * cos(a), at[2]];
        });
      return self.sweep(pts, sec, { closed: whole, up: flat ? [0, 1, 0] : [0, 0, 1], ...rest });
    },
    seal(withPath = false) {
      const g = new T.BufferGeometry();
      for (const [name, a, k] of [['position', P, 3], ['normal', N, 3], ['off', O, 3], ['edge', E, 1]]) g.setAttribute(name, new T.Float32BufferAttribute(a, k));
      if (withPath) g.setAttribute('quill', new T.Float32BufferAttribute(Q.flatMap((t) => [t, 0.4, withPath === 'dark' ? 1 : 0, 1]), 4));
      return g;
    },
  };
  return self;
}
export const round = (r, n = 8) => Array.from({ length: n }, (_, k) => [r * cos((k / n) * tau), r * sin((k / n) * tau)]);
export const slab = (w, d, b) => [[w - b, -d], [w, -d + b], [w, d - b], [w - b, d], [-w + b, d], [-w, d - b], [-w, -d + b], [-w + b, -d]];
export const hexa = (r, a = 0) => Array.from({ length: 6 }, (_, i) => [r * sin(a + (i / 6) * tau), r * cos(a + (i / 6) * tau)]);

// ---- 劍羽 ----
// 根在原點，尖在 y = 1，寬一、厚一，實際大小由實例決定。截面兩邊是刃，中間凹成血槽。
// 走不到翼的背後，背面只留一片平的。
const LEAF = [[0.5, 0], [0.2, 0.5], [0, 0.25], [-0.2, 0.5], [-0.5, 0]],
  leafEdge = (k) => [0.92, 0.35, 0, 0.35, 0.92][k];
const feather = (prof, way) => {
  const m = mould();
  m.skin(prof.map(([y, w, x = 0]) => LEAF.map(([a, b]) => [a * w + way * x, y, b * (0.4 + 0.6 * w)])), { edge: leafEdge, heart: (i) => [way * (prof[i][2] ?? 0), prof[i][0], 0.03 + 0.04 * prof[i][1]] });
  return m.seal();
};
// 白羽完整，黑羽帶倒鉤。way 是尖端往哪邊鉤。
export const fair = (way = 1) => feather([[-0.02, 0.5], [0.06, 0.62], [0.2, 0.86], [0.45, 1], [0.7, 0.94, 0.03], [0.86, 0.68, 0.1], [0.95, 0.36, 0.2], [1, 0.02, 0.32]], way);
export const barbed = (way = 1) => feather([[-0.02, 0.42], [0.1, 0.5], [0.2, 0.34], [0.3, 0.72], [0.42, 0.5, 0.04], [0.52, 0.86, 0.02], [0.66, 0.5, 0.08], [0.76, 0.66, 0.1], [0.9, 0.28, 0.24], [1, 0.02, 0.42]], way);

// ---- 巨劍 ----
// 護手在原點，劍尖在 y = 1，握把往 y 的負向長。比例照長寬十四比一做。
const HALF = [[0.5, 0], [0.33, 0.34], [0.17, 0.42], [0.1, 0.2], [0, 0.27], [-0.1, 0.2], [-0.17, 0.42], [-0.33, 0.34], [-0.5, 0]],
  GREAT = [...HALF, ...HALF.slice(1, -1).reverse().map(([a, b]) => [a, -b])],
  greatEdge = (k) => [0.92, 0.45, 0.6, 0, 0.12, 0, 0.6, 0.45, 0.92][k <= 8 ? k : 16 - k];
const R = 14;
// kind 是哪一家打的：直護手、上翹的雙角、帶環的。3 只有劍身，用在護手和劍首的扇形上。
export function great(kind) {
  const m = mould(),
    y = (h) => -h / R,
    slim = kind === 1 ? 0.9 : 1;
  m.skin(
    [[0, 0.7], [0.035, 0.7], [0.05, 0.92], [0.066, 0.98], [0.45, 0.88 * slim], [0.82, 0.8], [0.9, 0.62], [0.955, 0.36], [1, 0.01]].map(([t, w]) => GREAT.map(([a, b]) => [a * w, t, b * min(1, 0.35 + w * 0.75)])),
    { edge: greatEdge },
  );
  if (kind === 3) return m.seal();
  const bronze = { stuff: STUFF.bronze },
    span = [1.3, 1.12, 1.05][kind],
    rise = [0.12, -0.62, 0.3][kind],
    // y 軸會被拉長十四倍，沿著 y 的長度先除掉。
    bar = Array.from({ length: 9 }, (_, i) => {
      const x = -1 + i / 4;
      return [x * span, y(0.12 - rise * x * x), 0];
    });
  m.skin(
    bar.map(([x, h], i) => {
      const e = abs(i - 4) / 4,
        k = 0.17 * (1.2 - 1.02 * e ** 1.6);
      return slab(k, 0.56 - 0.4 * e, k * 0.45).map(([a, b]) => [x, h + a / R, b]);
    }),
    { ...bronze, edge: () => 0.72 },
  );
  // 劍格中央的護盤。
  m.skin([-0.95, -0.3, 0.2, 0.42].map((h, i) => slab([0.05, 0.3, 0.32, 0.2][i], [0.4, 0.66, 0.66, 0.45][i], [0.02, 0.1, 0.1, 0.08][i]).map(([a, b]) => [a, y(h), b])), { ...bronze, edge: () => 0.7 });
  if (kind === 2) for (const s of [-1, 1]) m.skin(Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * tau, c = [s * 0.74 + 0.3 * cos(a), y(-0.34 + 0.3 * sin(a)), 0]; return round(0.06, 5).map(([p, q]) => [c[0] + p * cos(a), c[1] + (p * sin(a)) / R, q * 2.4]); }), { ...bronze, closed: false, caps: false });
  // 握把纏了革，一道一道。
  m.skin(Array.from({ length: 13 }, (_, i) => round(i % 2 ? 0.215 : 0.17, 6).map(([a, b]) => [a, y(0.5 + (i * 2.35) / 12), b * 1.9])), { stuff: STUFF.hide, edge: () => 0.5 });
  m.skin([[2.8, 0.15], [2.92, 0.25], [3.12, 0.3], [3.36, 0.2], [3.7, 0.03]].map(([h, r]) => round(r, 6).map(([a, b]) => [a, y(h), b * 1.9])), { ...bronze, edge: () => 0.75 });
  return m.seal();
}
// 翼骨：一節一節扣起來的甲片。dark 那一側帶倒刺。
export function limbs(line, k, dark, side) {
  const m = mould(),
    n = line.length,
    joints = 15;
  // 骨幹多半藏在甲片底下，粗略就好。
  m.sweep(line.filter((_, i) => i % 5 === 0), round(0.6 * k, 7), {
    stuff: STUFF.bone,
    path: (i) => (i * 5) / (n - 1),
    edge: () => 0.35,
    size: (t) => 1.3 - 0.72 * t,
  });
  // 甲片：前緣翹起，後緣壓在下一片底下。
  for (let j = 0; j < joints; j++) {
    const i0 = ((j * (n - 1)) / joints) | 0,
      i1 = min(n - 1, (((j + 1.16) * (n - 1)) / joints) | 0),
      part = line.slice(i0, i1 + 1).filter((_, i, l) => i % 2 === 0 || i === l.length - 1);
    if (part.length < 3) continue;
    m.sweep(part, dark ? round(0.62 * k, 7) : round(0.62 * k, 9), {
      stuff: STUFF.bone,
      path: (i) => min(i1, i0 + i * 2) / (n - 1),
      edge: (q, i) => (i === 0 ? 0.95 : i === part.length - 1 ? 0.7 : 0.25),
      size: (t) => (1.3 - 0.72 * ((i0 + t * (i1 - i0)) / (n - 1))) * (1.34 - 0.26 * t),
    });
  }
  if (dark)
    for (const [t, l, a] of [[0.2, 2.2, 2.1], [0.36, 3.4, 1.9], [0.47, 2.4, 1.7], [0.56, 4.6, 1.5], [0.66, 2.6, 1.35], [0.74, 3.6, 1.2], [0.86, 2.2, 1]]) {
      const p = line[(t * (n - 1)) | 0],
        at = (q) => [p[0] + side * cos(a - 0.7 * q * q) * l * q, p[1] + sin(a - 0.55 * q) * l * q * 1.05, p[2] + 1.1 * q];
      m.sweep([0, 0.2, 0.4, 0.6, 0.8, 1].map(at), slab(0.34 * k, 0.24 * k, 0.12 * k), { stuff: STUFF.bone, path: () => t, edge: (q) => (q % 2 ? 0.9 : 0.6), size: (q) => 1.1 - 1.06 * q });
    }
  return m.seal(dark ? 'dark' : 'fair');
}
