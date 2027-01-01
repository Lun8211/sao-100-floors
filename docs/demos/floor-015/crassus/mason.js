// ai_assisted: true · human_reviewed: true
// Stone cutting for the drowned sluice: prisms, turned and swept shapes, and convex solids that can be broken.
// Vertex colour = (open sky, edge wear, material: 0 stone .33 salt .66 bronze 1 timber, tint), the same as on Crassus himself.
import * as THREE from 'three';

export function dice(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Normal of a polygon that may bend inwards a little (Newell). */
export const facing = (q) => { const n = [0, 0, 0]; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); } return unit(n); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export class Bag {
  constructor() { this.p = []; this.n = []; this.c = []; this.id = []; this.i = []; }
  get tris() { return this.i.length / 3; }
  /** A flat polygon (corners in order, seen from outside). */
  face(pts, kind = 0, { ao = 1, tint = 0.5, wear = 0.42, id = 0, normal } = {}) {
    const n = normal || facing(pts), at = this.p.length / 3;
    for (const q of pts) { this.p.push(...q); this.n.push(...n); this.c.push(typeof ao === 'function' ? ao(q) : ao, wear, kind, tint); this.id.push(id); }
    for (let k = 1; k < pts.length - 1; k++) this.i.push(at, at + k, at + k + 1);
  }
  solid(s, id = 0) { for (const f of s.faces) this.face(f.pts, f.kind ?? s.kind, { tint: s.tint, wear: f.wear ?? 0.42, id }); }
  /** A grid of points with smooth normals: rows × columns. */
  sheet(rows, kind = 0, { ao = () => 1, tint = 0.5, wear = 0.42, flip = false, id = 0 } = {}) {
    const at = this.p.length / 3, h = rows.length, w = rows[0].length;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const a = rows[y][Math.max(0, x - 1)], b = rows[y][Math.min(w - 1, x + 1)], c = rows[Math.max(0, y - 1)][x], d = rows[Math.min(h - 1, y + 1)][x];
      let n = unit(cross(sub(b, a), sub(d, c))); if (flip) n = n.map((v) => -v);
      this.p.push(...rows[y][x]); this.n.push(...n); this.c.push(ao(rows[y][x]), wear, kind, tint); this.id.push(id);
    }
    for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const a = at + y * w + x, b = a + 1, c = a + w, d = c + 1; if (flip) this.i.push(a, c, b, b, c, d); else this.i.push(a, b, c, b, d, c); }
  }
  geometry(ids = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Uint8BufferAttribute(this.c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)), 4, true));
    if (ids) g.setAttribute('aPiece', new THREE.Float32BufferAttribute(this.id, 1));
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    return g;
  }
}

/** A convex solid standing on a flat polygon [[x, z]…] (anticlockwise from above), with a worn top edge. */
export function prism(poly, y0, y1, { kind = 0, tint = 0.5, bevel = 0 } = {}) {
  const n = poly.length, mx = poly.reduce((a, q) => a + q[0], 0) / n, mz = poly.reduce((a, q) => a + q[1], 0) / n, faces = [];
  const top = poly.map(([x, z]) => { const l = Math.hypot(x - mx, z - mz) || 1, k = 1 - bevel * 1.3 / l; return [mx + (x - mx) * k, y1, mz + (z - mz) * k]; });
  const side = poly.map(([x, z]) => [x, y1 - bevel, z]), low = poly.map(([x, z]) => [x, y0, z]);
  faces.push({ pts: [...top].reverse() }, { pts: low });
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push({ pts: [side[i], side[j], low[j], low[i]].reverse() }); if (bevel) faces.push({ pts: [top[i], top[j], side[j], side[i]].reverse(), wear: 0.2 }); }
  return orient({ faces, kind, tint });
}
/** Straight shaft or tapered drum around a point. */
export const drum = (x, z, r, y0, y1, sides, more = {}) => {
  const ring = (rr, y) => Array.from({ length: sides }, (_, i) => { const a = (i + 0.5) / sides * Math.PI * 2; return [x + Math.sin(a) * rr, y, z + Math.cos(a) * rr]; });
  const a = ring(r, y0), b = ring(more.top ?? r, y1), faces = [{ pts: a }, { pts: b }];
  for (let i = 0; i < sides; i++) faces.push({ pts: [a[i], a[(i + 1) % sides], b[(i + 1) % sides], b[i]] });
  return orient({ faces, kind: more.kind ?? 0, tint: more.tint ?? 0.5 });
};
export function box(cx, cy, cz, sx, sy, sz, yaw = 0, more = {}) {
  const s = Math.sin(yaw), c = Math.cos(yaw), at = (x, z) => [cx + x * c + z * s, cz - x * s + z * c];
  return prism([at(-sx, -sz), at(-sx, sz), at(sx, sz), at(sx, -sz)], cy - sy, cy + sy, more);
}
export function middle(s) { const m = [0, 0, 0]; let n = 0; for (const f of s.faces) for (const q of f.pts) { m[0] += q[0]; m[1] += q[1]; m[2] += q[2]; n++; } return m.map((v) => v / n); }
function orient(s) { const m = middle(s); for (const f of s.faces) { const n = facing(f.pts); if (dot(n, sub(f.pts[0], m)) < 0) f.pts.reverse(); } return s; }

/** Keeps the part of a convex solid where n·p <= d and closes the cut with a face of broken stone. */
export function cut(s, n, d) {
  const faces = [], rim = [];
  for (const f of s.faces) {
    const out = [], q = f.pts;
    for (let i = 0; i < q.length; i++) {
      const a = q[i], b = q[(i + 1) % q.length], da = dot(n, a) - d, db = dot(n, b) - d;
      if (da <= 0) out.push(a);
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const k = da / (da - db), e = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; out.push(e); rim.push(e); }
    }
    if (out.length > 2) faces.push({ ...f, pts: out });
  }
  if (rim.length > 2 && faces.length > 2) {
    const m = rim.reduce((a, e) => [a[0] + e[0] / rim.length, a[1] + e[1] / rim.length, a[2] + e[2] / rim.length], [0, 0, 0]), u = unit(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v = cross(n, u);
    const ring = rim.map((e) => ({ e, a: Math.atan2(dot(sub(e, m), v), dot(sub(e, m), u)) })).sort((a, b) => a.a - b.a).filter((o, i, l) => !i || Math.hypot(...sub(o.e, l[i - 1].e)) > 1e-3).map((o) => o.e);
    if (ring.length > 2) faces.push({ pts: ring, wear: 0.8 });
  }
  return faces.length > 3 ? orient({ ...s, faces }) : null;
}
/** Breaks a convex solid along the cells of random points; sizes differ a lot, as real rubble does. */
export function shatter(s, count, rnd, squash = [1, 1, 1]) {
  if (count < 2) return [s];
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const f of s.faces) for (const q of f.pts) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], q[i]); hi[i] = Math.max(hi[i], q[i]); }
  const pts = Array.from({ length: count }, () => lo.map((l, i) => l + (hi[i] - l) * rnd())), out = [];
  for (const a of pts) {
    let c = s;
    for (const b of pts) { if (a === b || !c) continue; const n = unit([(b[0] - a[0]) * squash[0], (b[1] - a[1]) * squash[1], (b[2] - a[2]) * squash[2]]); c = cut(c, n, dot(n, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])); }
    if (c) out.push(c);
  }
  return out;
}
