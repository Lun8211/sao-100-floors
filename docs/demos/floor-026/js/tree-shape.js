// The shape of the Great Tree. Pure numbers, no drawing. Metres from the foot of the trunk:
// x east, y up, z south (north is minus z).
// Trunk, big limbs and roots are drawn by hand below; smaller branches then grow toward the light,
// into the places where leaves will be. The east side grew the same way, and died later.
import { hash, randomFrom, roll, clamp, mix, smooth } from './land.js';
import { TREE } from './map.js';

const { hypot, sin, cos, sqrt, min, max, exp, PI, abs, floor } = Math;
const STEP = 1.5;

// 1 where the tree is alive, 0 where it is dead. The edge wanders, so it isn't a straight line.
export function alive(x, y, z) {
  const edge = 21 + .16 * (y - 40) + 5 * roll(y / 17 + 3, z / 17) - .10 * z;
  return 1 - smooth(x, edge - 7, edge + 11);
}
// Goats reach about 2.3 m up. They have been at the east face and the roots on the east slope.
export function gnawed(x, y, z, ground) {
  const angle = Math.atan2(-z, x), r = hypot(x, z), high = y - ground;
  const face = (1 - smooth(abs(angle), .30, .62)) * (1 - smooth(high, 1.7, 2.6)) * smooth(high, .1, .5) * (r < 9 ? 1 : 0);
  const roots = r >= 9 && x > 0 ? (1 - smooth(abs(angle), .7, 1.0)) * smooth(roll(x / 2.3 + 7, z / 2.3), .05, .3) * (1 - smooth(r, 34, 52)) * (1 - smooth(high, 1.2, 2.2)) : 0;
  return max(face, roots);
}

// Big limbs: height on the trunk, thickness at each end, then the points they pass through.
const LIMBS = [
  { from: 15, r: [2.0, .62], to: [[-9, 19, 2], [-21, 23, 5], [-35, 25, 9], [-49, 26.5, 11]] },
  { from: 17, r: [1.9, .58], to: [[-9, 21.5, -2], [-19, 25, -4], [-30, 26.5, -5], [-41, 31, -9], [-50, 34, -13]] },
  { from: 18, r: [1.9, .56], to: [[2, 24, -9], [5, 28, -21], [4, 33, -34], [6, 35, -47]] },
  { from: 19, r: [1.8, .56], to: [[-4, 25, 9], [-9, 31, 20], [-12, 36, 33], [-16, 40, 46]] },
  { from: 16.5, r: [1.8, .54], to: [[6, 22, 8], [13, 29, 18], [18, 35, 30], [22, 38, 42]] },
  { from: 16, r: [1.9, .50], to: [[9, 21, 1], [20, 27, 4], [33, 30, 2], [44, 35, 4], [52, 36, 2]] },
  { from: 20, r: [1.7, .48], to: [[8, 27, -7], [17, 33, -16], [28, 36, -25], [36, 41, -36]] },
  { from: 21, r: [1.6, .50], to: [[-8, 28, -9], [-19, 34, -21], [-30, 39, -31], [-37, 41, -39]] },
  { from: 23, r: [1.6, .50], to: [[-10, 31, 8], [-22, 38, 18], [-32, 42, 28], [-39, 43, 35]] },
  { from: 25, r: [1.5, .44], to: [[9, 34, 7], [20, 42, 14], [30, 46, 22], [37, 47, 29]] },
  { from: 27, r: [1.9, .42], to: [[-5, 37, -1], [-12, 48, 2], [-18, 59, 0], [-23, 67, -3]] },
  { from: 29, r: [2.1, .40], to: [[1, 40, 2], [-1, 52, -1], [3, 65, 1], [1, 78, -1]] },
  { from: 28, r: [1.6, .38], to: [[3, 38, -6], [2, 48, -14], [-4, 58, -21], [-6, 65, -27]] },
  { from: 28.5, r: [1.6, .38], to: [[6, 38, 5], [10, 49, 12], [9, 59, 19], [12, 65, 24]] },
  { from: 27.5, r: [1.6, .36], to: [[8, 36, -1], [17, 46, -4], [25, 55, -3], [31, 61, -6]] },
  // The low branch goats walk along, near (28, 8) on the map. It sags almost to where they can hop up.
  { from: 8.6, r: [1.05, .34], to: [[8, 7.6, -1.5], [15, 5.2, -4.6], [22, 3.5, -6.9], [28, 3.0, -8], [34, 4.1, -9.6], [40, 6.6, -10.2]], low: true },
];
// Roots by compass angle (0 east, 90 north), how far they run and how thick they start.
// Between 226 and 312 nothing grows: room to sit against the trunk, looking south. The two roots
// on either side of the seat (arm) stay low enough to see the villages over.
const ROOTS = [
  { a: 15, long: 62, r: 1.75, east: true }, { a: -9, long: 70, r: 1.8, east: true }, { a: 36, long: 50, r: 1.6, east: true }, { a: -29, long: 58, r: 1.6, east: true },
  { a: 57, long: 38, r: 1.5, east: true }, { a: 312, long: 34, r: 1.25, east: true, arm: true }, { a: 82, long: 21, r: 1.6 }, { a: 109, long: 19, r: 1.5 },
  { a: 138, long: 23, r: 1.7 }, { a: 167, long: 20, r: 1.5 }, { a: 196, long: 24, r: 1.7 }, { a: 226, long: 18, r: 1.2, arm: true },
];

// Clouds of leaves: where the crown is full. Ring radius, height, how many, size, first angle.
const RINGS = [[48, 33, 13, 11.6, .2], [37, 49.5, 11, 11.8, .55], [23, 63.5, 7, 12, .1], [6.5, 74, 3, 12, .9], [30, 34, 6, 9, .4]];
function clouds() {
  const random = randomFrom(5), out = [];
  for (const [ring, y, n, size, turn] of RINGS) for (let i = 0; i < n; i++) {
    const a = turn + (i + .55 * (random() - .5)) * 2 * PI / n, r = ring * (1 + .16 * (random() - .5)), s = size * (.84 + .34 * random());
    const z = r * sin(a); // higher on the south, so the afternoon sun comes in under the leaves
    out.push({ x: r * cos(a) - 1, y: y + 7.5 * (random() - .5) + (y < 45 ? 6 * smooth(z, 12, 36) : 0), z, r: min(s, TREE.crown + 1.5 - r) });
  }
  return out;
}

export function growTree(groundAt) {
  const base = groundAt(0, 0), under = (x, z) => groundAt(x, z) - base;
  const nodes = [], random = randomFrom(1026);
  const add = (x, y, z, parent, more) => { nodes.push({ x, y, z, parent, r: 0, set: 0, kids: 0, flex: 0, ...more }); return nodes.length - 1; };
  // Follow a smooth line through hand-placed points.
  function follow(start, points, more, each) {
    const s = nodes[start], line = [[s.x, s.y, s.z], ...points], at = i => line[clamp(i, 0, line.length - 1)];
    let last = start, long = 0; const lengths = line.slice(1).map((p, i) => hypot(p[0] - line[i][0], p[1] - line[i][1], p[2] - line[i][2])), all = lengths.reduce((a, b) => a + b);
    for (let i = 0; i < line.length - 1; i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = max(1, Math.round(lengths[i] / STEP));
      for (let k = 1; k <= n; k++) {
        const t = k / n, f = j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
        const share = (long + lengths[i] * t) / all, p = each([f(0), f(1), f(2)], share);
        last = add(...p, last, { ...more, ...(p.more ?? {}) });
      }
      long += lengths[i];
    }
    return last;
  }

  // Trunk.
  const trunkR = y => 4.8 + 1.2 * exp(-max(0, y) / 2.6) - .055 * max(0, y - 6) - .0011 * max(0, y - 12) ** 2;
  let top = add(0, -2.5, 0, -1, { set: trunkR(-2.5), kind: 'trunk' });
  for (let y = -1; y <= 31; y += STEP) top = add(.75 * sin(y / 9), y, .6 * sin(y / 12 + 1) - .5, top, { set: max(1.6, trunkR(y)), kind: 'trunk' });
  const trunk = nodes.length, onTrunk = y => { let best = 0; for (let i = 0; i < trunk; i++) if (abs(nodes[i].y - y) < abs(nodes[best].y - y)) best = i; return best; };

  const limbs = [];
  LIMBS.forEach((limb, n) => {
    const begin = nodes.length;
    follow(onTrunk(limb.from), limb.to, { kind: 'limb', limb: n, low: limb.low }, ([x, y, z], t) => {
      const bend = (limb.low ? .7 : 1.7) * min(1, 4 * t), w = t * 6 + n * 7, u = t * (limb.low ? 9 : 15) + n * 5; // old limbs are never straight
      const p = [x + bend * (roll(w, .3) + .35 * roll(u, 2.3)), y + bend * (.8 * roll(w, 9.3) + .3 * roll(u, 6.1)), z + bend * (roll(w, 5.7) + .35 * roll(u, 8.7))];
      p.more = { set: mix(limb.r[0], limb.r[1], t ** .72) }; return p;
    });
    limbs.push({ ...limb, begin, end: nodes.length });
  });
  // Each big limb forks into a few smaller ones.
  LIMBS.forEach((limb, n) => (limb.low ? [[.40, 1, .8], [.60, -1, .62]] : [[.30, 1, 1], [.47, -1, .9], [.66, 1, .72]]).forEach(([share, side, size], k) => {
    const main = limbs[n], i = Math.round(mix(main.begin, main.end - 1, share)), a = nodes[i], b = nodes[a.parent], begin = nodes.length, flip = side * (n % 2 ? 1 : -1);
    const way = Math.atan2(a.z - b.z, a.x - b.x) + flip * (.70 + .30 * random()), rise = (a.y - b.y) / STEP * .5 + (limb.low ? .16 : .30), long = (limb.low ? 6 : 15) * size * (.85 + .3 * random()), r0 = min(a.set * .74, limb.low ? .42 : 1.05), curl = -flip * (.25 + .25 * random());
    const at = t => [a.x + long * t * cos(way + curl * t), a.y + long * t * rise + (limb.low ? .5 : 1.4) * sin(t * 2.6), a.z + long * t * sin(way + curl * t)], id = 100 + n * 5 + k;
    follow(i, [at(.33), at(.66), at(1)], { kind: 'limb', limb: id, low: limb.low }, ([x, y, z], t) => { const p = [x + .8 * roll(t * 4 + id, .3) * t, y + .7 * roll(t * 4 + id, 4.3) * t, z + .8 * roll(t * 4 + id, 7.7) * t]; p.more = { set: mix(r0, limb.low ? .13 : .20, t ** .7) }; return p; });
    limbs.push({ low: limb.low, begin, end: nodes.length, side: true });
  }));

  // Roots. On the east slope the soil has gone from around them.
  const growRoot = (start, a, long, r, east, seed, forks, arm) => {
    let x = nodes[start].x, z = nodes[start].z, way = a, last = start, d = 0; const n = Math.ceil(long / STEP), born = [];
    for (let k = 1; k <= n; k++) {
      const t = k / n; const away = smooth(hypot(x, z), 7, 14); way += (.25 + .37 * away) * roll(k * .27 + seed, seed * 1.7) + .30 * away * roll(k * .83 + seed * 2, 4.4) + (a - way) * .13;
      x += STEP * cos(way); z -= STEP * sin(way); d += STEP;
      const out = hypot(x, z), thick = max(.07, r * (1 - t) ** .95 * (1 - .42 * smooth(out, 6.5, 12)) * (1 + .15 * away * roll(k * .5 + seed * 5, 1.1)));
      const flare = (arm ? 2.0 : 3.6) * exp(-max(0, out - 4) / 2.0); // rises into the trunk
      const lift = east ? mix(.30, .62, smooth(out, 9, 18)) * thick + 1.15 * (roll(k * .30 + seed * 3, 2.2) - .12) * smooth(out, 11, 19) * (1 - .6 * t) - .9 * thick * smooth(t, .86, 1) : mix(.25, -1.25, smooth(out, 8, 11 + long * .4)) * thick;
      last = add(x, under(x, z) + max(lift, flare + lift * .4), z, last, { set: thick, kind: 'root', east, way });
      if (forks && east && out > 13 && k < n - 7 && (k + floor(seed * 10)) % 5 === 0) born.push([last, way + (k % 10 < 5 ? .75 : -.75), thick * .78, (n - k) * STEP * .66, seed + k]);
    }
    for (const [at, w, thick, l, s] of born) growRoot(at, w, l, thick, east, s);
  };
  ROOTS.forEach(({ a, long, r, east, arm }, i) => {
    const t = a * PI / 180, rise = arm ? 6 : 8.5 + 3 * hash(i, 8), high = add(3.0 * cos(t), rise, -3.0 * sin(t) - .3, onTrunk(rise), { set: r * .62, kind: 'root', east, inside: true }), start = add(3.5 * cos(t), arm ? 3 : 4.6, -3.5 * sin(t) - .3, high, { set: r * .88, kind: 'root', east, inside: true });
    growRoot(start, t, long, r, east, 3.1 + i * 1.37, true, arm);
  });

  // Small branches grow toward free light inside the clouds of leaves (space colonisation).
  const leafy = clouds(), light = [];
  for (const c of leafy) for (let i = 0, n = Math.round(c.r ** 2 * .50); i < n; i++) {
    const u = random() * 2 - 1, a = random() * 2 * PI, s = sqrt(1 - u * u), d = c.r * (.45 + .5 * sqrt(random()));
    const x = c.x + d * s * cos(a), y = c.y + d * u * (u > 0 ? .78 : .46), z = c.z + d * s * sin(a);
    if (random() < .55 + .45 * alive(x, y, z)) light.push([x, y, z, Infinity, -1]);
  }
  for (let i = 0; i < 26; i++) light.push([31 + 13 * random(), 5.5 + 5 * random(), -10 + 8 * (random() - .5), Infinity, -1]); // twigs at the end of the low branch
  const grow = [];
  for (const l of limbs) for (let i = l.begin; i < l.end; i++) if ((i - l.begin) / (l.end - l.begin) > (l.side ? .25 : l.low ? .75 : .3)) grow.push(i);
  const REACH = 17, STOP = 2.5, meet = i => { const n = nodes[i]; for (const l of light) { if (l[3] < 0) continue; const d = hypot(l[0] - n.x, l[1] - n.y, l[2] - n.z); if (d < l[3]) { l[3] = d; l[4] = i; } } };
  grow.forEach(meet);
  for (let round = 0; round < 60; round++) {
    const pull = new Map();
    for (const l of light) {
      if (l[3] < STOP) l[3] = -1;
      if (l[3] < 0 || l[3] > REACH) continue;
      const n = nodes[l[4]], d = l[3], v = pull.get(l[4]) ?? [0, 0, 0]; v[0] += (l[0] - n.x) / d; v[1] += (l[1] - n.y) / d; v[2] += (l[2] - n.z) / d; pull.set(l[4], v);
    }
    if (!pull.size || nodes.length > 7600) break;
    const fresh = [];
    for (const [i, v] of pull) {
      const n = nodes[i], p = nodes[n.parent], l = hypot(...v) || 1, q = hypot(n.x - p.x, n.y - p.y, n.z - p.z) || 1;
      if (n.kids > 3) continue;
      const w = [0, 1, 2].map(k => v[k] / l + .55 * ([n.x - p.x, n.y - p.y, n.z - p.z][k] / q) + .50 * (hash(i * 3 + k, round) - .5)); w[1] += .06;
      const m = hypot(...w) || 1; n.kids++;
      fresh.push(add(n.x + w[0] / m * STEP, n.y + w[1] / m * STEP, n.z + w[2] / m * STEP, i, { kind: 'branch', low: n.low }));
    }
    fresh.forEach(meet);
  }

  // A dead bough that came down on the bare side and stayed leaning on the low branch.
  // It is how the goats get up there. It is added last, so the rest of the tree grows as before.
  const lowest = limbs.find(l => l.low && !l.side), bough = []; {
    let top = lowest.begin; for (let i = top; i < lowest.end; i++) if (abs(nodes[i].x - 23.8) < abs(nodes[top].x - 23.8)) top = i;
    const a = nodes[top], foot = [27.7, under(27.7, 3.7) - .85, 3.7], n = 10; let last = top; // its end is sunk in the turf
    for (let k = 1; k <= n; k++) { const t = k / n; last = add(mix(a.x, foot[0], t) + .35 * sin(t * 3.1) + .12 * roll(k * .7, 3.3), mix(a.y + .12, foot[1], t) - .38 * sin(PI * t) + .10 * roll(k * .8, 7.1), mix(a.z, foot[2], t), last, { set: mix(.33, .40, sin(PI * min(1, t * .8))), kind: 'limb', limb: 300, low: true }); bough.push(last); }
    bough.unshift(top);
  }

  // Thickness from the tips down: a branch is as thick as everything it carries.
  const load = new Float64Array(nodes.length), children = nodes.map(() => []);
  for (let i = nodes.length - 1; i > 0; i--) {
    const n = nodes[i]; if (!load[i]) load[i] = .052 ** 2.15;
    const r = load[i] ** (1 / 2.15); n.r = n.set ? max(n.set, n.kind === 'limb' ? min(r, n.set * 1.5) : 0) : r;
    if (n.kind !== 'root') load[n.parent] += max(load[i], 0); children[n.parent].push(i);
  }
  nodes[0].r = nodes[0].set;
  for (let i = trunk; i < nodes.length; i++) { const n = nodes[i]; if (n.kind === 'branch') n.r = min(n.r, nodes[n.parent].r * .86); }
  // How far each place sways: the trunk not at all, the tips most.
  for (let i = 1; i < nodes.length; i++) { const n = nodes[i], p = nodes[n.parent]; n.flex = n.kind === 'root' || n.kind === 'trunk' ? 0 : min(1, p.flex + (n.kind === 'limb' ? .010 : .055) * (.45 / max(n.r, .12)) ** .6); }

  // Chains of nodes, each following its thickest child, with a steady frame along the way.
  const chains = [], from = [[0, -1]];
  while (from.length) {
    const [first, parent] = from.pop(), list = parent >= 0 ? [parent] : [];
    for (let i = first; i !== undefined;) {
      list.push(i);
      const same = children[i].filter(k => nodes[k].kind === nodes[i].kind && nodes[k].limb === nodes[i].limb), next = (nodes[i].kind === 'branch' || !same.length ? children[i].filter(k => nodes[k].kind === 'branch' || nodes[k].kind === nodes[i].kind) : same).sort((a, b) => nodes[b].r - nodes[a].r)[0];
      for (const k of children[i]) if (k !== next) from.push([k, i]);
      i = next;
    }
    chains.push(frame(list, nodes, chains.length));
  }
  return { base, under, nodes, chains, limbs, children, leafy, trunk, bough };
}

// Size of a bark tile on wood this thick, in tiles a metre.
export const barkScale = r => 1 / (4 * clamp(sqrt(r / 2.6), .16, 1));

function frame(list, nodes, id) {
  const points = list.map((i, k) => { const n = nodes[i]; return { i, x: n.x, y: n.y, z: n.z, r: k || list.length < 2 || !n.kind || n.kind === nodes[list[1]].kind ? n.r : min(n.r, nodes[list[1]].r * 1.04) }; });
  let A = null, s = hash(id, 3) * 9;
  points.forEach((p, k) => {
    const a = points[max(0, k - 1)], b = points[min(points.length - 1, k + 1)]; let T = [b.x - a.x, b.y - a.y, b.z - a.z]; const l = hypot(...T) || 1; T = T.map(v => v / l);
    A ??= abs(T[1]) > .7 ? [1, 0, 0] : [0, 1, 0];
    const d = A[0] * T[0] + A[1] * T[1] + A[2] * T[2]; A = A.map((v, j) => v - T[j] * d); const m = hypot(...A) || 1; A = A.map(v => v / m);
    p.T = T; p.A = A; p.B = [T[1] * A[2] - T[2] * A[1], T[2] * A[0] - T[0] * A[2], T[0] * A[1] - T[1] * A[0]];
    if (k) { const q = points[k - 1]; s += hypot(p.x - q.x, p.y - q.y, p.z - q.z) * barkScale((p.r + q.r) / 2); }
    p.s = s;
  });
  return { id, points, kind: nodes[list[list.length > 1 ? 1 : 0]].kind };
}
