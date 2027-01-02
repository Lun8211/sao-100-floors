// 擋路的範圍照模型真正的形狀算：取人會碰到的那一段高度，從上往下看的外框。
// 埋在土裡的、懸在頭頂的都不算，走到哪裡會停就和看到的一樣。不碰畫面，Node 可以直接測。
import { standing } from './realm-plan.js';
import { step } from './layout.js';

const { sin, cos, min, max, hypot } = Math;
// 從腳踝到頭頂。
const LOW = 0.3,
  HIGH = 1.75;
// 一群點的外框，繞一圈，不超過 most 個角。
export function hullOf(points, most = 12) {
  if (points.length < 3) return null;
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]),
    half = (list) => {
      const out = [];
      for (const q of list) {
        while (out.length > 1 && turn(out.at(-2), out.at(-1), q) <= 1e-9) out.pop();
        out.push(q);
      }
      out.pop();
      return out;
    },
    ring = [...half(p), ...half(p.reverse())];
  // 去掉差最少的角。
  while (ring.length > most) {
    let least = 0,
      size = Infinity;
    for (let k = 0; k < ring.length; k++) {
      const s = turn(ring.at(k - 1), ring[k], ring[(k + 1) % ring.length]);
      if (s < size) ((size = s), (least = k));
    }
    ring.splice(least, 1);
  }
  return ring.length > 2 ? ring : null;
}
// 模型 geo 照矩陣 m（十六個數，直行排列）擺好以後，離地 low 到 high 之間的點，[x, z]。ground 是地面高度。
export function slice(geo, m, ground, low = LOW, high = HIGH) {
  const at = geo.attributes.position.array,
    index = geo.index?.array,
    n = index ? index.length : at.length / 3,
    out = [],
    tri = [[], [], []],
    a = ground + low,
    b = ground + high;
  for (let k = 0; k < n; k += 3) {
    for (let j = 0; j < 3; j++) {
      const v = 3 * (index ? index[k + j] : k + j),
        x = at[v],
        y = at[v + 1],
        z = at[v + 2];
      tri[j][0] = m[0] * x + m[4] * y + m[8] * z + m[12];
      tri[j][1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      tri[j][2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    }
    for (let j = 0; j < 3; j++) {
      const p = tri[j],
        q = tri[(j + 1) % 3];
      if (p[1] >= a && p[1] <= b) out.push([p[0], p[2]]);
      for (const y of [a, b]) if (p[1] < y !== q[1] < y) {
        const t = (y - p[1]) / (q[1] - p[1]);
        out.push([p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t]);
      }
    }
  }
  return out;
}
// 外框換成一個障礙物。points 是世界座標。
export function solid(points, top) {
  const ring = hullOf(points);
  if (!ring) return null;
  const x = ring.reduce((s, p) => s + p[0], 0) / ring.length,
    z = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  return { x, z, hull: ring, top, base: 0, reach: max(...ring.map((p) => hypot(p[0] - x, p[1] - z))) };
}
// 和 Batch.add 同樣的參數：位移、縮放、旋轉（先 y、再 x、再 z）。turn 是第幾條街的方向。
export function pose(x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) {
  const a = cos(rx), b = sin(rx), c = cos(ry), e = sin(ry), f = cos(rz), g = sin(rz);
  return [
    (c * f + e * b * g) * w, a * g * w, (c * b * g - e * f) * w, 0,
    (e * b * f - c * g) * h, a * f * h, (e * g + c * b * f) * h, 0,
    e * a * d, -b * d, c * a * d, 0,
    x, y, z, 1,
  ];
}
// 地面照放石頭的那一帶取一片斜面，把模型連同地面一起扳平，再取人高的那一段。
// ground 是固定的高度，或是 (x, r) => 高度。
function level(m, ground, wide) {
  if (typeof ground === 'number') return ground;
  const x = m[12],
    r = -m[14],
    d = min(5, max(0.5, wide)),
    tilt = (a, b) => max(-1.2, min(1.2, (a - b) / (2 * d))),
    gx = tilt(ground(x + d, r), ground(x - d, r)),
    gz = tilt(ground(x, r - d), ground(x, r + d));
  for (let k = 0; k < 3; k++) m[4 * k + 1] -= gx * m[4 * k] + gz * m[4 * k + 2];
  return ground(x, r);
}
function register(turn, points, top, least = 0.3) {
  const a = turn * step,
    o = solid(points.map(([x, z]) => [x * cos(a) - z * sin(a), x * sin(a) + z * cos(a)]), top);
  if (o && o.reach > least) standing.push(o);
  return o;
}
// 登記一塊石頭，at 和 Batch.add 的位置參數相同。太小的跨得過去，不擋。
export function occupy(turn, geo, ground, ...at) {
  const m = pose(...at),
    y = level(m, ground, 0.6 * max(at[3], at[5]));
  return register(turn, slice(geo, m, y), at[1] + at[4]);
}
// 一根斜撐：從 p 到 q，粗 w。只有落在人那麼高的一段擋路。
export function strut(turn, p, q, w, ground) {
  const list = [],
    n = Math.ceil(hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) / 0.25);
  for (let k = 0; k <= n; k++) {
    const [x, y, z] = p.map((v, i) => v + ((q[i] - v) * k) / n),
      up = y - (typeof ground === 'number' ? ground : ground(x, -z));
    if (up > LOW && up < HIGH) for (const u of [-w, w]) list.push([x + u / 2, z], [x, z + u / 2]);
  }
  return register(turn, list, max(p[1], q[1]), 0.05);
}
// 一整座山：腳下的地面高低差幾十公尺，一片斜面代表不了，所以每一點各減去自己那裡的地面高度再切。
// 外框繞中心分成 n 份登記，凹進去的地方才貼著石面。相鄰兩份重疊一點，中間不留縫。
export function drape(turn, geo, ground, n, ...at) {
  const m = pose(...at),
    p = geo.attributes.position.array,
    flat = new Float32Array(p.length),
    foot = at[1] + 0.8 * at[4],
    TAU = 2 * Math.PI,
    piles = Array.from({ length: n }, () => []);
  // 山是歪的，中心取石柱的軸線穿出地面的地方。
  let t = 0;
  for (let k = 0; k < 6; k++) t = max(0, min(0.8, (ground(at[0] + m[4] * t, -at[2] - m[6] * t) - at[1]) / m[5]));
  const cx = at[0] + m[4] * t,
    cz = at[2] + m[6] * t;
  for (let k = 0; k < p.length; k += 3) {
    const [x, y, z] = [0, 1, 2].map((j) => m[j] * p[k] + m[4 + j] * p[k + 1] + m[8 + j] * p[k + 2] + m[12 + j]);
    flat.set([x, y < foot ? y - ground(x, -z) : 1e4, z], k);
  }
  for (const q of slice({ attributes: { position: { array: flat } }, index: geo.index }, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], 0)) {
    const dx = q[0] - cx,
      dz = q[1] - cz,
      a = Math.atan2(dx, dz) / TAU + 1,
      lap = 5 / (TAU * max(5, hypot(dx, dz)));
    for (const k of new Set([a - lap, a, a + lap].map((t) => Math.floor((((t % 1) + 1) % 1) * n) % n))) piles[k].push(q);
  }
  return piles.filter((list) => list.length > 1).map((list) => register(turn, [[cx, cz], ...list], at[1] + at[4]));
}
// 往外岔開的根、分成兩腳的拱門：中間凹進去的地方走得進去，所以分成幾塊登記。
// part(x, z) 說這一點屬於哪一塊，x、z 從放的位置量起。core 為真時每一塊都連到正中央。
export function fork(turn, geo, ground, part, core, ...at) {
  const m = pose(...at),
    y = level(m, ground, 0.6 * max(at[3], at[5])),
    piles = new Map();
  for (const p of slice(geo, m, y)) {
    const k = part(p[0] - at[0], p[1] - at[2]);
    if (!piles.has(k)) piles.set(k, core ? [[at[0], at[2]]] : []);
    piles.get(k).push(p);
  }
  return [...piles.values()].map((list) => register(turn, list, at[1] + at[4]));
}
// 一圈切成 n 份。
export const wedge = (n) => (x, z) => Math.floor(((Math.atan2(x, z) / (2 * Math.PI) + 1) % 1) * n);
// 點到外框的距離，裡面是負的。n 填入往外的方向。
export function hullGap(ring, x, z, n) {
  let best = Infinity,
    inside = true,
    deep = -Infinity,
    nx = 1,
    nz = 0,
    dx = 1,
    dz = 0;
  for (let k = 0, j = ring.length - 1; k < ring.length; j = k++) {
    const [ax, az] = ring[j],
      ux = ring[k][0] - ax,
      uz = ring[k][1] - az,
      l = hypot(ux, uz) || 1e-9,
      s = ((x - ax) * uz - (z - az) * ux) / l;
    if (s > 0) inside = false;
    if (s > deep) ((deep = s), (dx = uz / l), (dz = -ux / l));
    const t = max(0, min(1, ((x - ax) * ux + (z - az) * uz) / (l * l))),
      px = x - ax - ux * t,
      pz = z - az - uz * t,
      d = hypot(px, pz);
    if (d < best) ((best = d), d > 1e-9 && ((nx = px / d), (nz = pz / d)));
  }
  n.x = inside ? dx : nx;
  n.z = inside ? dz : nz;
  return inside ? deep : best;
}
// 視線從 (x, z) 往 (dx, dz) 穿過外框的那一段，[進, 出]。沒碰到傳回 null。
export function hullCross(ring, x, z, dx, dz) {
  let t0 = -Infinity,
    t1 = Infinity;
  for (let k = 0, j = ring.length - 1; k < ring.length; j = k++) {
    const [ax, az] = ring[j],
      nx = ring[k][1] - az,
      nz = ax - ring[k][0],
      side = (x - ax) * nx + (z - az) * nz,
      way = dx * nx + dz * nz;
    if (Math.abs(way) < 1e-12) {
      if (side > 0) return null;
    } else if (way < 0) t0 = max(t0, -side / way);
    else t1 = min(t1, -side / way);
  }
  return t0 <= t1 ? [t0, t1] : null;
}
