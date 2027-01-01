// The plan of Bellwether as numbers, no drawing: where the streets run, where each house stands and where
// the low walls go. The square, the inn, the roads out and the 130 m come from floors/floor-026/map.yaml.
// Streets, houses and walls inside the town are this version's own. Here z grows to the south.
import { PLACES } from './map.js';
import { southPath, curve, roll, randomFrom, clamp, mix } from './land.js';

const { hypot, sin, cos, atan2, min, max, PI, abs } = Math;
export const TOWN = { x: PLACES.bellwether.at[0], z: -PLACES.bellwether.at[1], square: 26, wall: 134 };
/** The part of the land that has its own fine map of paving and shade: left, top, and metres each way. */
export const TOWN_MAP = { left: TOWN.x - 155, top: TOWN.z - 155, size: 310 };

// Four kinds of house: width, depth, height of the walls, height of the roof above them, how far the roof
// reaches out. A lean-to stands at the left of the first kind. The last is the inn.
// Six designs are made from them (house-shape.js). Most are wood: a log cabin with a lean-to, a wider one with
// a porch, and a tall one with boards above logs. In some, the walls or the ground floor are brick.
export const FORMS = [
  { w: 9, d: 6.4, h: 2.95, roof: 3.7, over: .5, shed: 3 }, { w: 11, d: 7, h: 3.3, roof: 3.8, over: .5 }, { w: 8, d: 6, h: 4.6, roof: 3.6, over: .5 },
  { w: 14, d: 9, h: 5.6, roof: 4.4, over: .6 },
];
// Each house: [x, z, which way the door looks (radians from south toward east), kind, size]. Every door faces a
// street, and none stands closer than 40 m to the place where the outer wall cracks first.
const PLOTS = [
  [-69.6, 973.3, -2.12, 2, 1], [-33, 1094, -1.42, 2, .94], [-33.2, 891.8, .95, 0, .9], [-84.3, 958.6, -.36, 0, .96], [42, 1112, -2.14, 2, 1.04], [57.6, 983.6, -.15, 1, 1],
  [-107.2, 950.8, .82, 2, .93], [119, 1010, -2.67, 2, 1], [-119.5, 981.2, .63, 1, .92], [-79, 1005.7, 2.62, 1, 1.11], [-8.4, 1052.3, 1.75, 1, .98], [36.7, 944.6, 1.25, 1, .97],
  [-92.2, 996.3, -2.98, 2, 1.06], [-81.6, 1050.5, -1.47, 1, .95], [-32.3, 1057.9, -2.51, 2, 1.06], [48.5, 929.6, 1.7, 0, 1.13], [-104.1, 1040.5, 1.82, 2, 1], [-57.4, 1005.7, 2.54, 2, 1],
  [73.9, 1046, .96, 1, .95], [67.2, 1088.1, -2.95, 1, 1.07], [-51.7, 1104.8, 2.39, 1, 1.01], [65.2, 943.8, -1.74, 0, 1.15], [57.9, 1068.2, -.02, 2, 1.1], [91.1, 1061.1, -1.04, 1, 1.07],
  [-60.3, 958.7, -2.04, 2, 1.08], [-95.4, 1067, 2.35, 2, 1.09], [76.7, 1073.6, -1.78, 1, .95], [-63.5, 1073.6, 1.56, 0, .92], [44.3, 1005.1, -3.09, 0, 1.05], [34, 899, -.28, 0, 1.12],
  [-33.7, 910.5, 1.46, 1, .93], [-33.7, 925.2, 1.55, 1, 1], [-108.1, 1025.8, 2.07, 0, .92], [103.9, 1043.4, -1.57, 0, 1.11], [-12.9, 914.6, -1.58, 1, 1.11], [31, 1083.1, 2.83, 0, .95],
  [104.3, 1061.3, -1.2, 0, 1.1], [97.3, 1016.9, -1.49, 1, 1.2], [-48.4, 971.1, -.29, 0, 1.12], [22.7, 1058.3, .01, 2, .93], [-44.6, 1073.4, -1.66, 2, .9], [73.6, 1006.5, 3.13, 1, 1.02],
  [56, 903, -.4, 0, 1.12], [49.3, 1087, 2.84, 0, .96], [101.5, 969.4, -1.57, 0, 1.06], [-19, 1111, 1.38, 1, 1.14], [34.9, 1029.9, -.63, 1, 1.02], [84, 979.9, -1.45, 1, 1.11],
  [-9, 1092, 1.35, 2, 1.17], [81.9, 957.3, -1.08, 0, 1.18], [15, 1120, -1.77, 1, 1.13], [-90.3, 1018.1, -1.17, 0, 1.13], [27, 1093.9, -.26, 2, .9], [92.5, 1078, -1.53, 2, .98],
  [104.2, 991, .29, 1, 1.15], [82.5, 1088.5, 2.58, 0, .94], [-66, 1039.6, .26, 2, 1.01], [-119.7, 1017.9, 1.9, 2, 1],
];
const BRICKED = new Set([5, 7, 10, 12, 13, 20, 22, 23, 31, 37, 40, 46, 48, 53, 54, 57]);
const DESIGNS = [['cabin', 'cabin'], ['porch', 'brick'], ['tall', 'tallBrick'], ['inn', 'inn']];
const house = ([x, z, turn, form, size], i) => ({ x, z, turn, form, size, design: DESIGNS[form][+BRICKED.has(i)], name: 'bellwether' });
export const HOUSES = PLOTS.map(house);
/** Outside a gable end: where the big chimney of the one-storey houses stands. Half its width and depth. */
export const STACK = { out: .46, w: .5, d: .8 };
/** The porch: across from the door to each side, how deep, and how high its floor is. The inn's has no floor. */
export const PORCH = { porch: { side: 2.6, deep: 1.9, floor: .32 }, inn: { side: 3.6, deep: 2.1, floor: 0, along: 1.1 } };
/** From across and out on a house (metres, for size 1) to the map. */
export const onHouse = (h, u, v) => { const c = cos(h.turn), s = sin(h.turn), a = u * h.size, b = v * h.size; return [h.x + a * c + b * s, h.z - a * s + b * c]; };
/** The top of a house's chimney: [x, metres above the ground, z]. */
export function chimneyTop(h) {
  const f = FORMS[h.form], outside = h.form < 2, [x, z] = onHouse(h, outside ? f.w / 2 + STACK.out : f.w * .28, outside ? 0 : -f.d * .12); return [x, (f.h + f.roof + (outside ? 1.25 : 1.35)) * h.size, z];
}
export const INN = { ...house([-30.4, 991.4, 1.295, 3, 1], -1), tone: 1 };

// Streets: half their paved width, and the line down the middle. The first is the south path itself.
export const STREETS = [
  { half: 2.6, line: southPath.filter(p => p[1] > 843) },
  { half: 2.4, line: [[-14, 1007], [-31, 1006.5], [-43, 1003], [-53, 995.5], [-65, 990.5], [-80, 985], [-100, 988], [-116, 997], [-130, 1000], [-141, 997]] },
  { half: 2.4, line: [[18, 999], [42, 994], [62, 995.5], [82, 996], [101, 1003], [117, 999], [130, 990], [141, 986]] },
  { half: 2.4, line: [[0, 1018], [2, 1045], [6, 1070], [5, 1094], [1, 1114], [0, 1130], [4, 1142]] },
  { half: 1.5, line: [[11.5, 906], [30, 913], [46, 915], [56, 922], [57, 936], [54, 950], [49, 965], [42, 979], [38, 994]] },
  { half: 1.4, line: [[77, 996], [73, 980], [71, 966], [64, 955], [54, 950]] },
  { half: 1.5, line: [[86, 997], [86, 1015], [87, 1032], [86, 1046], [77, 1057], [66, 1058], [50, 1055], [39, 1046], [26, 1036], [14, 1020]] },
  { half: 1.3, line: [[77, 1057], [84, 1067], [86, 1082]] },
  { half: 1.4, line: [[6, 1069], [22, 1068], [40, 1072], [54, 1078], [66, 1077], [69, 1067], [66, 1058]] },
  { half: 1.3, line: [[4, 1100], [17, 1101], [29, 1104], [34, 1108]] },
  { half: 1.5, line: [[-12, 1020], [-22, 1035], [-34, 1046], [-46, 1055], [-60, 1059], [-76, 1063], [-89, 1059], [-93, 1045], [-96, 1030], [-101, 1017], [-106, 1004], [-107, 992]] },
  { half: 1.3, line: [[-50, 1057], [-54, 1072], [-53, 1086], [-45, 1097]] },
  { half: 1.5, line: [[-77, 985.5], [-80, 973], [-73, 960], [-64, 947], [-50, 940], [-36, 943], [-20, 944], [-4, 939], [5, 938]] },
  { half: 1.4, line: [[-20, 944], [-23, 928], [-23, 908], [-15, 896], [0, 892], [13, 890]] },
  { half: 1.2, line: [[-79, 970], [-92, 966], [-101, 958]] },
].map((s, i) => ({ ...s, line: i ? curve(s.line.map(([x, z]) => [x, -z]), { step: 2 }) : s.line }));

/** Metres from here to the edge of the nearest paving (below 0: on it). except: a street to leave out. */
export function toPaving(x, z, except) {
  let best = hypot(x - TOWN.x, z - TOWN.z) - TOWN.square;
  for (const s of STREETS) if (s !== except) for (let i = 1; i < s.line.length; i++) {
    const [ax, az] = s.line[i - 1], [bx, bz] = s.line[i], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1));
    best = min(best, hypot(x - ax - dx * t, z - az - dz * t) - s.half);
  }
  return best;
}
/**
 * The door and the windows of a house, for size 1: side (front, back, right, left), u and y (across and up, to the
 * middle of its foot), w and h, whether it has shutters, and n, its number among the windows.
 */
export function openings(form) {
  const { w } = FORMS[form], out = [], y = form > 1 ? 1.2 : 1.3, add = (side, u, y, w, h, shutters = true) => out.push({ side, u, y, w, h, what: 'window', shutters, n: out.length });
  if (form === 3) {
    for (const u of [-5.3, -3.4, 1.4, 3.3, 5.3]) add('front', u, y, 1, .95, false); for (const u of [3.4, -3.3]) add('back', u, y, 1, .95, false); add('right', 0, y, 1, .95, false);
    for (const u of [-5.2, -2.6, 0, 2.6, 5.2]) { add('front', u, 3.75, 1, .95); add('back', -u, 3.75, 1, .95); } add('left', 0, 3.75, 1, .95); add('right', 0, 3.75, 1, .95);
  } else {
    for (const u of [-w * .32, w * .34]) { add('front', u, y, .95, .95); add('back', -u, y, .95, .95); if (form === 2) { add('front', u, 3.05, .95, .95); add('back', -u, 3.05, .95, .95); } }
    add('right', form < 2 ? -2.05 : 0, y, .85, .95); add('left', form ? 0 : 2.65, y, form ? .85 : .6, .95, form > 0); if (form === 2) for (const s of ['left', 'right']) add(s, 0, 3.05, .85, .95);
  }
  out.push({ side: 'front', u: DOOR(form), y: .34, w: 1.06, h: 2.02, what: 'door' }); return out;
}
/** The middle of a window: [across, up, out] on the house, o metres in front of its wall. */
export function windowAt(form, { side, u, y, h }, o = 0) {
  const { w, d } = FORMS[form], W = w / 2 + o, D = d / 2 + o, up = y + h / 2; return side === 'front' ? [u, up, D] : side === 'back' ? [-u, up, -D] : side === 'right' ? [W, up, -u] : [-W, up, u];
}
/** The boxes a house stands on: middle, half width, half depth, height, and which way it is turned. */
export function footprint(h) {
  const f = FORMS[h.form], s = h.size, c = cos(h.turn), n = sin(h.turn), out = [{ x: h.x, z: h.z, turn: h.turn, w: (f.w / 2 + .2) * s, d: (f.d / 2 + .2) * s, high: f.h * s }];
  if (h.form < 2) { const [x, z] = onHouse(h, f.w / 2 + STACK.out, 0); out.push({ x, z, turn: h.turn, w: (STACK.w + .06) * s, d: (STACK.d + .06) * s, high: (f.h + f.roof + 1) * s, stack: true }); }
  if (f.shed) { const a = -(f.w / 2 + f.shed / 2) * s; out.push({ x: h.x + a * c, z: h.z - a * n, turn: h.turn, w: f.shed / 2 * s, d: f.d * .35 * s, high: 2.5 * s, shed: true }); }
  return out;
}
/** The floor of a porch as a box, or null. */
export function deck(h) { const p = PORCH[h.design]; if (!p) return null; const f = FORMS[h.form], [x, z] = onHouse(h, DOOR(h.form) + (p.along ?? 0), f.d / 2 + p.deep / 2); return { x, z, turn: h.turn, w: p.side * h.size, d: p.deep / 2 * h.size, floor: p.floor * h.size, size: h.size }; }
/** Metres from here to a box (below 0: inside it). */
export function toBox(b, x, z) {
  const c = cos(b.turn), s = sin(b.turn), dx = x - b.x, dz = z - b.z, u = abs(dx * c - dz * s) - b.w, v = abs(dx * s + dz * c) - b.d;
  return hypot(max(u, 0), max(v, 0)) + min(0, max(u, v));
}

const ALL = [...HOUSES, INN], boxes = ALL.flatMap(h => [...footprint(h), deck(h)].filter(Boolean));
const toHouse = (x, z) => { let d = 1e9; for (const b of boxes) if (abs(b.x - x) < 24 && abs(b.z - z) < 24) d = min(d, toBox(b, x, z)); return d; };
// The front step of each house, and the way from it to the street: no wall may cross that.
const doors = ALL.map(h => { const f = FORMS[h.form], x0 = DOOR(h.form) * h.size, z0 = f.d / 2 * h.size, c = cos(h.turn), s = sin(h.turn); return { x: h.x + x0 * c + z0 * s, z: h.z - x0 * s + z0 * c, s, c }; });
/** How far to the side of its middle a house has its door. */
export function DOOR(form) { return [1.1, -1.1, .9, -1.2][form]; }
const inFrontOfDoor = (x, z) => doors.some(d => { const dx = x - d.x, dz = z - d.z, out = dx * d.s + dz * d.c, side = abs(dx * d.c - dz * d.s); return side < 1.25 && out > -.5 && out < 9; });

// Low walls. Along the streets, broken by doors, houses and corners; behind some of the houses, round a bit of
// garden; and one long wall about the whole town, open where the four roads go out.
export const WALLS = (() => {
  const walls = [], random = randomFrom(58);
  const cut = (line, ok, least = 3) => { let run = []; const end = () => { if (run.length >= least) walls.push(run); run = []; }; for (const p of line) ok(p[0], p[1]) ? run.push(p) : end(); end(); };
  const inTown = (x, z) => hypot(x - TOWN.x, z - TOWN.z) < 122 && hypot(x - TOWN.x, z - TOWN.z) > TOWN.square + 2.2;
  for (const s of STREETS) for (const side of [1, -1]) {
    const line = s.line.length > 2 ? resample(s.line, 1.6) : s.line, set = line.map(([x, z], i) => { const a = line[max(0, i - 1)], b = line[min(line.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, o = side * (s.half + .75 + .12 * roll(x / 7, z / 7)); return [x + (b[1] - a[1]) / l * o, z - (b[0] - a[0]) / l * o]; });
    let rest = 4 + 14 * random(), gap = 0; // a stretch of wall, then a stretch without
    const open = set.map(() => { if (gap > 0) { gap -= 1; return true; } if ((rest -= 1) < 0) { gap = 2 + 7 * random(); rest = 7 + 17 * random(); } return false; });
    let i = 0; cut(set, (x, z) => !open[i++] && inTown(x, z) && toPaving(x, z, s) > .55 && toPaving(x, z) > .45 && toHouse(x, z) > .3 && !inFrontOfDoor(x, z), 4);
  }
  const near = (x, z, gap) => walls.some(w => w.some(p => hypot(p[0] - x, p[1] - z) < gap));
  for (const h of HOUSES) {
    if (random() < .35) continue;
    const reach = FORMS[h.form].d / 2 * h.size + 3.2 + 2.4 * random(), from = h.turn + 1.35 + .6 * random(), to = h.turn + 4.93 - .6 * random(), line = [];
    for (let a = from; a < to; a += 1.6 / reach) line.push([h.x + (reach + 1.4 * abs(sin(a - h.turn))) * sin(a), h.z + (reach + 1.4 * abs(sin(a - h.turn))) * cos(a)]);
    cut(line, (x, z) => hypot(x - TOWN.x, z - TOWN.z) < 126 && toPaving(x, z) > 1.1 && toHouse(x, z) > 1.5 && !near(x, z, 1.2) && !inFrontOfDoor(x, z), 4);
  }
  const round = []; for (let a = 0; a <= 2 * PI + .001; a += 2 / TOWN.wall) { const r = TOWN.wall + 7 * roll(a * 3 + TOWN.x, TOWN.wall); round.push([TOWN.x + r * sin(a), TOWN.z + r * cos(a)]); }
  cut(round, (x, z) => toPaving(x, z) > 1);
  return walls;
})();
// Where the outer wall cracks first (map.yaml: wall-crack-first): which wall, and at which of its points.
export const CRACK = (() => { let best = { d: Infinity }; WALLS.forEach((w, wall) => w.forEach((p, at) => { const d = hypot(p[0] - 105, p[1] - 915); if (d < best.d && at > 3 && at < w.length - 4) best = { d, wall, at }; })); return best; })();
function resample(line, step) {
  const out = [line[0]]; let left = step;
  for (let i = 1; i < line.length; i++) {
    let [ax, az] = line[i - 1]; const [bx, bz] = line[i]; let l = hypot(bx - ax, bz - az);
    while (l >= left) { const t = left / l; ax = mix(ax, bx, t); az = mix(az, bz, t); l -= left; left = step; out.push([ax, az]); }
    left -= l;
  }
  return out;
}

// The Teleport Gate stands on three low steps in the middle of the square: how far each reaches, and its height.
export const GATE = { steps: [[7.4, .17], [6.7, .34], [6, .51]], posts: [[-3.4, 0], [3.4, 0]], post: [1.3, 1.5] };
export const LAMPS = [[-6, -6], [6, -6], [-14, 10], [14, 10]].map(([x, z]) => ({ x: TOWN.x + x, z: TOWN.z + z }));
/** A bench against the front of a house, u metres across from its middle. w: half its length. */
const benchAt = (h, u, w) => { const [x, z] = onHouse(h, u, FORMS[h.form].d / 2 + .46); return { x, z, turn: h.turn, w, d: .20, high: .45 }; };
// Another bench, against a brick front that has the sun all afternoon, where an old neighbour sews (townsfolk.js).
export const SEWING_BENCH = benchAt(HOUSES[46], 2.6, .72);
// A bit of dug garden: its middle, half its width and depth, and how it is turned.
export const PLOT = { x: 14, z: 1042, w: 2.9, d: 1.8, turn: .32 };
// Beside the inn door: the bench where Wren will sit.
export const BENCH = (() => { const c = cos(INN.turn), s = sin(INN.turn), u = 1.3, v = FORMS[3].d / 2 + .42; return { x: INN.x + u * c + v * s, z: INN.z - u * s + v * c, turn: INN.turn, w: .95, d: .22, high: .46 }; })();
/** Somewhere near a house for its tree, off the streets and clear of walls and houses. a: where to look first. */
export function treeSpot(h, a) {
  for (let k = 0; k < 24; k++) { const b = a + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .27, r = 11 - (k > 12 ? 2.5 : 0), x = h.x + r * sin(b), z = h.z + r * cos(b); if (toPaving(x, z) > 2.2 && toHouse(x, z) > 2.4 && !WALLS.some(w => w.some(p => hypot(p[0] - x, p[1] - z) < 1.6))) return [x, z]; }
  return null;
}
