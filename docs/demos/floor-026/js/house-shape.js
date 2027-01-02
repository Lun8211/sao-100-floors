// The shapes of the houses in Bellwether: six designs, each made twice, finely for close by and simply for
// farther off. Log walls are real round logs up close, crossed at the corners. Nothing is copied from a model.
import * as THREE from 'three';
import { FORMS, DOOR, STACK, PORCH, openings } from './town-plan.js';
import { hash } from './land.js';
import { PLAIN, LOGS, ROUND, END, BOARDS, BRICK, SHAKES, STONE, GLASS, TRIM, LOG } from './house-look.js';

const { sin, cos, hypot, floor, ceil, min, max, PI } = Math;
const C = { log: 0xa77c50, end: 0xd6b483, board: 0x937050, dark: 0x5a4230, brick: 0x814c3d, roof: 0x7d6750, stone: 0x99938a, glass: 0x27333c, iron: 0x2a2724, green: 0x52624f, door: 0x6f4527, pot: 0xb0603f };

/** Collects faces. Each one also says what it is made of and where on it you are, in metres. */
export class Maker {
  constructor() { this.position = []; this.normal = []; this.color = []; this.spot = []; this.stuff = []; this.swing = []; this.hinge = [0, 0, 0]; this.index = []; this.colour = new THREE.Color(); this.base = null; }
  /** Everything after this is moved and turned: a matrix, or null. */
  at(m) { this.base = m; return this; }
  vertex(p, n, spot, kind, own) {
    if (this.base) { V.set(...p).applyMatrix4(this.base); p = [V.x, V.y, V.z]; V.set(...n).transformDirection(this.base); n = [V.x, V.y, V.z]; }
    this.position.push(...p); this.normal.push(...n); this.color.push(this.colour.r, this.colour.g, this.colour.b); this.spot.push(...spot); this.stuff.push(kind, own); this.swing.push(...this.hinge); return this.position.length / 3 - 1;
  }
  /** A flat face, its corners in order (counter-clockwise from outside). spots: where each corner is on the material; worked out if left out. */
  face(points, hex, kind = PLAIN, { own = 0, spots, tone = 1 } = {}) {
    const [a, b, c] = points, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = hypot(...n) || 1; for (let i = 0; i < 3; i++) n[i] /= l;
    // Along the face, level; and up the face.
    const flat = hypot(n[0], n[2]), t = flat > .02 ? [n[2] / flat, 0, -n[0] / flat] : [1, 0, 0], w = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]], dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    this.colour.set(hex).multiplyScalar(tone); const first = this.position.length / 3; points.forEach((p, i) => this.vertex(p, n, spots?.[i] ?? [dot(p, t), dot(p, w)], kind, own)); for (let i = 2; i < points.length; i++) this.index.push(first, first + i - 1, first + i); return this;
  }
  /** A box: middle of its foot, then its size. long: which way its grain runs (0 across, 1 up, 2 deep). skip: faces nobody sees, of 'f b l r t u'. */
  box(x, y, z, w, h, d, hex, kind = PLAIN, { own = 0, long = 0, skip = '', tone = 1 } = {}) {
    const a = x - w / 2, b = x + w / 2, t = y + h, e = z - d / 2, f = z + d / 2, run = (p, one, two) => kind === TRIM ? (long === one ? [p[one], p[two]] : [p[two], p[one]]) : undefined;
    const put = (name, points, one, two) => { if (!skip.includes(name)) this.face(points, hex, kind, { own, tone, spots: kind === TRIM ? points.map(p => run(p, one, two)) : undefined }); };
    put('f', [[a, y, f], [b, y, f], [b, t, f], [a, t, f]], 0, 1); put('b', [[b, y, e], [a, y, e], [a, t, e], [b, t, e]], 0, 1); put('r', [[b, y, f], [b, y, e], [b, t, e], [b, t, f]], 2, 1); put('l', [[a, y, e], [a, y, f], [a, t, f], [a, t, e]], 2, 1);
    put('t', [[a, t, f], [b, t, f], [b, t, e], [a, t, e]], 0, 2); put('u', [[a, y, e], [b, y, e], [b, y, f], [a, y, f]], 0, 2); return this;
  }
  /** A round pole from a to b. from, to: the part of its round that is there (in turns). ends: which cut ends show, of 'ab'. */
  pole(a, b, r, sides, hex, { own = 0, from = 0, to = 1, ends = 'ab', up = [0, 1, 0], kind = ROUND, end = C.end, tone = 1 } = {}) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d) || 1, t = d.map(v => v / l), dot = up[0] * t[0] + up[1] * t[1] + up[2] * t[2], q = up.map((v, i) => v - t[i] * dot), m = hypot(...q) || 1, n = q.map(v => v / m), s = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]];
    this.colour.set(hex).multiplyScalar(tone); const first = this.position.length / 3;
    for (let i = 0; i <= sides; i++) { const w = (from + (to - from) * i / sides) * 2 * PI, o = n.map((v, k) => v * cos(w) + s[k] * sin(w)); for (const [p, x] of [[a, 0], [b, l]]) this.vertex([p[0] + o[0] * r, p[1] + o[1] * r, p[2] + o[2] * r], o, [x, w * r], kind, own); if (i) { const k = first + i * 2; this.index.push(k - 2, k, k - 1, k, k + 1, k - 1); } }
    for (const [name, p, sign] of [['a', a, -1], ['b', b, 1]]) if (ends.includes(name)) {
      this.colour.set(end); const c = this.position.length / 3, k = max(6, ceil(sides / (to - from || 1))); for (let i = 0; i < k; i++) { const w = i / k * 2 * PI * -sign; const e = [cos(w) * r, sin(w) * r]; this.vertex([0, 1, 2].map(j => p[j] + n[j] * e[0] + s[j] * e[1]), t.map(v => v * sign), e, END, own + (sign > 0 ? .5 : 0)); } for (let i = 2; i < k; i++) this.index.push(c, c + i, c + i - 1);
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['color', 3], ['spot', 2], ['stuff', 2], ['swing', 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(this[k], n));
    g.setIndex(new THREE.Uint32BufferAttribute(this.index, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
const V = new THREE.Vector3();

const LOGGED = { cabin: 1, porch: 1, tall: .5, inn: .5 }; // how much of the walls is logs: all, or the ground floor
/** design: a name from town-plan.js. fine: for close by. */
export function shapeHouse(form, design, fine) {
  const m = new Maker(), { w, d, h, roof, over, shed } = FORMS[form], inn = form === 3, two = form > 1, W = w / 2, D = d / 2;
  const floorTop = .34, split = two ? (inn ? 2.95 : 2.45) : h, logs = LOGGED[design] ?? 0, lower = logs ? LOGS : BRICK, jut = two ? (inn ? .25 : .16) : 0; // jut: how far the upper floor stands out
  // The four sides, each as (across, up, out): across runs to the right as you look at it.
  const sides = { front: { half: W, to: (u, y, o) => [u, y, D + o] }, back: { half: W, to: (u, y, o) => [-u, y, -D - o] }, right: { half: D, to: (u, y, o) => [W + o, y, -u], gable: 1 }, left: { half: D, to: (u, y, o) => [-W - o, y, u], gable: 1 } };
  const slab = (side, u0, u1, y0, y1, o0, o1, hex, kind = TRIM, own = 0, up = false) => { // a board on a wall. Its back is never seen
    const p = (u, y, o) => side.to(u, y, o), put = (points, a) => m.face(points.map(q => p(...q)), hex, kind, { own, spots: kind === TRIM ? points.map(q => up ? [q[1], q[a]] : [q[a === 1 ? 0 : a], q[a === 1 ? 1 : 1]]) : undefined });
    put([[u0, y0, o1], [u1, y0, o1], [u1, y1, o1], [u0, y1, o1]], up ? 0 : 1); if (!fine && o1 - o0 < .12) return; put([[u1, y0, o1], [u1, y0, o0], [u1, y1, o0], [u1, y1, o1]], 2); put([[u0, y0, o0], [u0, y0, o1], [u0, y1, o1], [u0, y1, o0]], 2); m.face([p(u0, y1, o1), p(u1, y1, o1), p(u1, y1, o0), p(u0, y1, o0)], hex, kind === TRIM ? TRIM : PLAIN, { own }).face([p(u0, y0, o0), p(u1, y0, o0), p(u1, y0, o1), p(u0, y0, o1)], hex, kind === TRIM ? TRIM : PLAIN, { own });
  };

  // ---- Windows and doors: first where they are, so that the logs can stop at them ----
  const holes = { front: [], back: [], right: [], left: [] }, at = DOOR(form); for (const q of openings(form)) holes[q.side].push(q);

  // ---- Walls ----
  m.box(0, -1.4, 0, w + .34, 1.4 + floorTop, d + .34, C.stone, STONE, { own: 2 });
  const slope = roof / D, r = LOG / 2 * 1.05, eave = h - slope * jut - .04; // eave: where the walls meet the roof
  for (const [name, side] of Object.entries(sides)) {
    const own = { front: 1, back: 3, right: 5, left: 7 }[name], wall = (y0, y1, o, kind, hex) => m.face([side.to(-side.half - o, y0, o), side.to(side.half + o, y0, o), side.to(side.half + o, y1, o), side.to(-side.half - o, y1, o)], hex, kind, { own });
    if (lower === BRICK) wall(floorTop, split, 0, BRICK, C.brick);
    else if (!fine) wall(floorTop, split, .06, LOGS, C.log);
    else {
      // Round logs. Those on the gable ends lie half a log higher, and every log runs a hand past the corner.
      wall(floorTop, split, -.02, PLAIN, 0x3b2918);
      const lift = side.gable ? LOG / 2 : 0, reach = side.half + .36, cut = holes[name];
      for (let i = -(side.gable ? 1 : 0), y; (y = floorTop + LOG * (i + .5) + lift) < split - LOG * (two || side.gable ? .35 : .8); i++) {
        const room = side.gable && !two ? min(reach, (h + roof - .14 - y - r) / slope) : reach; // the top ones stop under the roof
        let runs = [[-room, room]]; for (const q of cut) if (y + LOG * .3 > q.y && y - LOG * .3 < q.y + q.h) runs = runs.flatMap(([a, b]) => a < q.u - q.w / 2 && b > q.u + q.w / 2 ? [[a, q.u - q.w / 2], [q.u + q.w / 2, b]] : [[a, b]]);
        for (const [a, b] of runs) {
          const seed = hash(i + own * 40, floor(a * 7)), P = u => side.to(u, y, .015), tone = .88 + .24 * seed; m.pole(P(a), P(b), r, 4, C.log, { own: seed * 9, from: .02, to: .5, ends: '', tone });
          if (a === -room) m.pole(P(a), P(a + .38), r, 4, C.log, { own: seed * 9, from: .5, to: 1.02, ends: 'a', tone }); if (b === room) m.pole(P(b - .38), P(b), r, 4, C.log, { own: seed * 9, from: .5, to: 1.02, ends: 'b', tone });
        }
      }
    }
    if (two) { wall(split, eave, jut, BOARDS, C.board); slab(side, -side.half - jut - .02, side.half + jut + .02, split - .13, split + .12, 0, jut + .06, C.dark, TRIM, own); }
    if (side.gable) { // the pointed part under the roof: logs, or boards
      const J = side.half + jut, boarded = logs < 1;
      m.face([side.to(-J, eave, jut), side.to(J, eave, jut), side.to(0, eave + slope * J, jut)], boarded ? C.board : C.log, boarded ? BOARDS : LOGS, { own: own + 1 });
      if (fine && !boarded) for (let i = ceil((h - floorTop) / LOG - 1), y; (y = floorTop + LOG * (i + 1)) < h + roof - .3; i++) { const u = (h + roof - y) / slope - .1; if (y > h - LOG * .4) m.pole(side.to(-u, y, .015), side.to(u, y, .015), r, 4, C.log, { own: hash(i, own) * 9, from: .02, to: .5, ends: '', tone: .88 + .24 * hash(i, own) }); }
      if (boarded) slab(side, -J, J, eave - .1, eave + .1, jut, jut + .05, C.dark, TRIM, own);
    }
    if (!logs || two) for (const u of [-1, 1]) if (two) slab(side, u * (side.half + jut) - .09, u * (side.half + jut) + .09, split + .1, eave, jut - .02, jut + .05, C.dark, TRIM, own + u, true);
  }
  if (!fine && logs) for (const x of [-W, W]) for (const z of [-D, D]) m.box(x, floorTop, z, .34, split - floorTop, .34, C.end, LOGS, { skip: 'tu', tone: .82 }); // the crossed ends, as one post
  if (two) m.face([[-W - jut, split - .13, -D - jut], [W + jut, split - .13, -D - jut], [W + jut, split - .13, D + jut], [-W - jut, split - .13, D + jut]], C.dark);

  // ---- What fills the openings ----
  for (const [name, side] of Object.entries(sides)) for (const { u, y, w: a, h: b, what, shutters, n } of holes[name]) {
    const o = y > split ? jut : 0, log = logs && y < split, face = o + (log ? .19 : .07), glass = o + (log ? .03 : .025), own = u + y, x0 = u - a / 2, x1 = u + a / 2, t = .10;
    if (what === 'door') {
      slab(side, x0, x1, y, y + b, glass - .1, glass + .03, C.door, TRIM, 4, true); for (const [p, q] of [[x0 - t, x0], [x1, x1 + t]]) slab(side, p, q, y - .02, y + b + t, -.1, face, C.dark, TRIM, own, true); slab(side, x0 - t - .06, x1 + t + .06, y + b, y + b + .16, -.1, face + .03, lower === BRICK ? C.stone : C.dark, lower === BRICK ? PLAIN : TRIM, own);
      if (fine) { for (const k of [.18, .82]) slab(side, x0 + .03, x1 - .12, y + b * k - .035, y + b * k + .035, glass + .03, glass + .05, C.iron, PLAIN); for (let k = 1; k < 5; k++) slab(side, x0 + a * k / 5 - .006, x0 + a * k / 5 + .006, y, y + b, glass + .028, glass + .034, 0x2f1c10, PLAIN); slab(side, x1 - .16, x1 - .11, y + .92, y + 1.1, glass + .03, glass + .09, C.iron, PLAIN); }
      const step = side.to(u, 0, .62); if (!PORCH[design]?.floor) m.box(step[0], -.4, step[2], 1.7, .58, .66, C.stone, STONE, { own: 9 });
      continue;
    }
    m.face([side.to(x0, y, glass), side.to(x1, y, glass), side.to(x1, y + b, glass), side.to(x0, y + b, glass)], C.glass, GLASS, { own: n, spots: [[-a / 2, 0], [a / 2, 0], [a / 2, b], [-a / 2, b]] }); if (fine && log) for (const [p, q, y0, y1] of [[x0, x0, 0, b], [x1, x1, b, 0]]) m.face([side.to(p, y + y0, -.05), side.to(p, y + y1, -.05), side.to(p, y + y1, face), side.to(p, y + y0, face)], C.dark, PLAIN);
    for (const [p, q] of [[x0 - t, x0], [x1, x1 + t]]) slab(side, p, q, y, y + b, o - .05, face, C.dark, TRIM, own, true); slab(side, x0 - t, x1 + t, y + b, y + b + t, o - .05, face + .01, C.dark, TRIM, own); slab(side, x0 - t - .05, x1 + t + .05, y - .1, y, o - .05, face + .07, y < split && lower === BRICK ? C.stone : C.dark, y < split && lower === BRICK ? PLAIN : TRIM, own);
    if (fine) { slab(side, u - .02, u + .02, y, y + b, glass, glass + .035, C.dark, TRIM, own, true); slab(side, x0, x1, y + b * .5 - .02, y + b * .5 + .02, glass, glass + .03, C.dark, TRIM, own); }
    // Shutters, folded back against the wall. Each hangs on the edge of the frame and can swing over to the middle of
    // the window (house-look.js): where it hangs, which way it swings, and which window it belongs to.
    if (shutters) for (const s of [-1, 1]) {
      const edge = u + s * (a / 2 + t), [p, q] = [edge, edge + s * (a / 2 + t - .012)].sort((i, j) => i - j), [hx, , hz] = side.to(edge, 0, face + .012); m.hinge = [hx, hz, -s * (n + 1)];
      slab(side, p, q, y - .03, y + b + .03, face - .045, face, C.green, fine ? BOARDS : PLAIN, own); m.face([side.to(q, y - .03, face - .045), side.to(p, y - .03, face - .045), side.to(p, y + b + .03, face - .045), side.to(q, y + b + .03, face - .045)], C.green, fine ? BOARDS : PLAIN, { own });
      if (fine) for (const k of [.18, .82]) slab(side, p + .02, q - .02, y + b * k - .04, y + b * k + .04, face, face + .014, C.green, TRIM, own); m.hinge = [0, 0, 0];
    }
  }

  // ---- Roof: two slopes of wooden shakes, closed underneath, with boards along the ends ----
  const A = W + jut + over, E = D + jut + over, low = h + roof - slope * E + .06, high = h + roof + .06, thick = .17;
  for (const s of [1, -1]) {
    const q = (x, y, z) => [s * x, y, s * z], L = hypot(E, high - low);
    m.face([q(-A, low, E), q(A, low, E), q(A, high, 0), q(-A, high, 0)], C.roof, SHAKES, { own: s + 3, spots: [[-A, 0], [A, 0], [A, L], [-A, L]] }).face([q(A, low - thick, E), q(-A, low - thick, E), q(-A, high - thick, 0), q(A, high - thick, 0)], C.dark, BOARDS, { spots: [[A, 0], [-A, 0], [-A, L], [A, L]] });
    m.face([q(-A, low - thick, E), q(A, low - thick, E), q(A, low, E), q(-A, low, E)], C.dark, TRIM); for (const x of [-A, A]) { const p = [q(x, low - thick - .05, E), q(x, high - thick - .05, 0), q(x, high + .02, 0), q(x, low + .02, E)]; m.face(x > 0 ? p : p.reverse(), C.dark, TRIM, { spots: (x > 0 ? [[0, 0], [L, 0], [L, .2], [0, .2]] : [[0, .2], [L, .2], [L, 0], [0, 0]]) }); }
    if (fine) m.face([q(-A, high - .09, .16), q(A, high - .09, .16), q(A, high + .05, 0), q(-A, high + .05, 0)], C.dark, TRIM); // the ridge board
  }
  if (fine && logs === 1) for (const [y, z] of [[high - .32, 0], [h + roof * .47 - .06, D * .5], [h + roof * .47 - .06, -D * .5], [h - .14, D - .02], [h - .14, -D + .02]]) for (const x of [-1, 1]) m.pole([x * W, y, z], [x * (A - .06), y, z], .115, 6, C.log, { own: y + z + x, ends: 'b' }); // the ends of the beams that carry it

  // ---- Chimneys ----
  const cap = (x, z, a, b, y) => { m.box(x, y, z, a + .16, .13, b + .16, C.stone, PLAIN); if (fine) m.pole([x, y + .1, z], [x, y + .42, z], .13, 8, C.pot, { kind: PLAIN, ends: '' }).pole([x, y + .30, z], [x, y + .31, z], .125, 8, 0x14100d, { kind: PLAIN, end: 0x14100d, ends: 'b' }); else m.box(x, y + .13, z, .24, .28, .24, C.pot, PLAIN); };
  if (!two) { // big ones, built up the outside of the gable end
    const x = W + STACK.out, kind = logs ? STONE : BRICK, hex = logs ? C.stone : C.brick, y0 = 2.15, y2 = 2.75, top = h + roof + .95, wide = STACK.d, thin = .42, deep = STACK.w, k = .38;
    m.box(x, -1, 0, deep * 2, y0 + 1, wide * 2, hex, kind, { own: 4, skip: 'tu' }); const X = x - deep, p = (a, y, z) => [a, y, z];
    m.face([p(x + deep, y0, wide), p(x + deep, y0, -wide), p(X + k * 2, y2, -thin), p(X + k * 2, y2, thin)], hex, kind, { own: 4 }).face([p(X, y0, wide), p(x + deep, y0, wide), p(X + k * 2, y2, thin), p(X, y2, thin)], hex, kind, { own: 4 }).face([p(x + deep, y0, -wide), p(X, y0, -wide), p(X, y2, -thin), p(X + k * 2, y2, -thin)], hex, kind, { own: 4 });
    m.box(X + k, y2, 0, k * 2, top - y2, thin * 2, hex, kind, { own: 4, skip: 'tu' }); cap(X + k, 0, k * 2, thin * 2, top);
  } else for (const [x, z] of inn ? [[w * .28, -d * .12], [-w * .36, -d * .12]] : [[w * .28, -d * .12]]) { const top = h + roof + 1.05; m.box(x, h + .6, z, .92, top - h - .6, .78, C.brick, BRICK, { own: 6, skip: 'tu' }); cap(x, z, .92, .78, top); }

  // ---- Lean-to, porch, firewood ----
  if (shed) {
    const x = -W - shed, Z = D * .7, wall = (a, b, c, e) => m.face([a, b, c, e].filter(Boolean), C.board, BOARDS, { own: 8, tone: .82 }); const q = 1.72, t = 2.72;
    wall([x, -.5, -Z], [x, -.5, Z], [x, q, Z], [x, q, -Z]); wall([x, -.5, Z], [-W, -.5, Z], [-W, t, Z], [x, q, Z]); wall([-W, -.5, -Z], [x, -.5, -Z], [x, q, -Z], [-W, t, -Z]);
    const u = x - .34, e = Z + .28, rise = (t - q) / shed, y0 = q - .34 * rise + .06, y1 = t + .06, L = hypot(shed + .34, y1 - y0); m.face([[u, y0, e], [-W, y1, e], [-W, y1, -e], [u, y0, -e]], C.roof, SHAKES, { own: 6, spots: [[e, 0], [e, L], [-e, L], [-e, 0]] }).face([[u, y0 - .14, -e], [-W, y1 - .14, -e], [-W, y1 - .14, e], [u, y0 - .14, e]], C.dark, PLAIN).face([[u, y0 - .14, -e], [u, y0 - .14, e], [u, y0, e], [u, y0, -e]], C.dark, TRIM).face([[u, y0 - .14, e], [-W, y1 - .14, e], [-W, y1, e], [u, y0, e]], C.dark, PLAIN).face([[-W, y1 - .14, -e], [u, y0 - .14, -e], [u, y0, -e], [-W, y1, -e]], C.dark, PLAIN);
    if (fine) for (let row = 0; row < 4; row++) for (let i = 0; i < 9 - (row > 2 ? 3 : 0); i++) { const z = -Z + .22 + i * .27 + (row % 2) * .13, R = .11 + .03 * hash(i, row); m.pole([x - .42, .12 + row * .225, z], [x - .02, .12 + row * .225, z], R, 6, C.log, { own: i + row * 9, ends: 'a', tone: .8 }); } else m.box(x - .22, 0, -Z + 1.35, .4, .95, 2.5, C.end, STONE, { tone: .62, own: 2 }); // split wood, stacked against it
  }
  const P = PORCH[design];
  if (P) {
    const cx = at + (P.along ?? 0), a = cx - P.side, b = cx + P.side, z1 = D + P.deep, base = P.floor, y0 = (inn ? 2.42 : 2.5), z0 = inn ? D + jut : D - .55, y1 = inn ? 2.98 : h + roof - slope * z0 + .10, e = z1 + .34, f = y0 - (y1 - y0) / (z1 - z0) * .34, L = hypot(e - z0, y1 - f), g = .30;
    if (base) { m.box(cx, -.6, D + P.deep / 2, P.side * 2, .6 + base - .06, P.deep, C.stone, STONE, { own: 3, skip: 'tub' }); m.face([[a - .04, base, z1 + .05], [b + .04, base, z1 + .05], [b + .04, base, D], [a - .04, base, D]], C.board, BOARDS, { own: 4, spots: [[a, 0], [b, 0], [b, P.deep], [a, P.deep]] }).face([[a - .04, base - .08, z1 + .05], [b + .04, base - .08, z1 + .05], [b + .04, base, z1 + .05], [a - .04, base, z1 + .05]], C.dark, TRIM); m.box(at, -.4, z1 + .24, 1.5, .4 + base * .5, .4, C.stone, STONE, { own: 5 }); }
    m.face([[a - g, f, e], [b + g, f, e], [b + g, y1, z0], [a - g, y1, z0]], C.roof, SHAKES, { own: 9, spots: [[a - g, 0], [b + g, 0], [b + g, L], [a - g, L]] }).face([[b + g, f - .13, e], [a - g, f - .13, e], [a - g, y1 - .13, z0], [b + g, y1 - .13, z0]], C.dark, BOARDS, { own: 2 }).face([[a - g, f - .13, e], [b + g, f - .13, e], [b + g, f, e], [a - g, f, e]], C.dark, TRIM);
    for (const [x, s] of [[a - g, -1], [b + g, 1]]) { const p = [[x, f - .13, e], [x, y1 - .13, z0], [x, y1, z0], [x, f, e]]; m.face(s > 0 ? p : p.reverse(), C.dark, PLAIN); }
    const under = z => y0 - .13 + (y1 - y0) * (z1 - z) / (z1 - z0), posts = inn ? [a + .1, at - .95, at + .95, b - .1] : [a + .12, at - .85, at + .85, b - .12];
    for (const x of posts) m.pole([x, base - (base ? 0 : .3), z1 - .12], [x, under(z1 - .12), z1 - .12], .095, fine ? 7 : 4, C.log, { own: x, ends: '', up: [0, 0, 1] });
    if (fine) m.pole([a - g + .06, under(z1 - .12) - .06, z1 - .12], [b + g - .06, under(z1 - .12) - .06, z1 - .12], .085, 6, C.log, { own: 3 });
    if (base) for (const [p, q] of [[[a + .12, z1 - .12], [posts[1], z1 - .12]], [[posts[2], z1 - .12], [b - .12, z1 - .12]], [[a + .12, D + .2], [a + .12, z1 - .12]], [[b - .12, D + .2], [b - .12, z1 - .12]]]) for (const y of fine ? [.36, .9] : [.9]) m.pole([p[0], base + y, p[1]], [q[0], base + y, q[1]], .05, fine ? 5 : 3, C.log, { own: y + p[0], ends: '' }); // rails
  }
  if (inn) { // the hook for Wren's lantern beside the door (scout.js), and the sign on an iron bracket
    m.box(.02, 1.868, D + .19, .018, .016, .20, C.iron); m.box(.02, 1.868, D + .285, .018, .045, .014, C.iron); m.box(.02, 1.82, D + .155, .05, .11, .02, C.iron);
    m.box(4.35, 3.28, D + jut + .6, .05, .05, 1.2, C.iron); m.box(4.35, 2.46, D + jut + .72, .07, .74, .92, C.board, TRIM, { long: 2, own: 3 });
  }
  return m.geometry();
}
