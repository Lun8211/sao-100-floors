// ai_assisted: true · human_reviewed: true
// The old shell of Crassus, cut along random cells, waiting to fly apart when he moults.
import * as THREE from 'three';
import { Bag, box, dice } from './mason.js';
import { Pieces, withPieces } from './pieces.js';

export function createShed(parts, crab, { cells = 46, ground, grow = 1 } = {}) {
  const rnd = dice(77), seeds = Array.from({ length: cells }, () => { const a = rnd() * 6.283, r = Math.sqrt(rnd()); return [Math.sin(a) * r * 4.8, 0.2 + rnd() * 3.6, Math.cos(a) * r * 3.8 - 0.2]; }), bag = new Bag();
  for (const name of ['shell', 'wreck']) {
    const g = parts[name]; if (!g) continue; const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, ix = g.index.array, seen = new Map();
    for (let t = 0; t < ix.length; t += 3) {
      const x = (p.getX(ix[t]) + p.getX(ix[t + 1]) + p.getX(ix[t + 2])) / 3, y = (p.getY(ix[t]) + p.getY(ix[t + 1]) + p.getY(ix[t + 2])) / 3, z = (p.getZ(ix[t]) + p.getZ(ix[t + 1]) + p.getZ(ix[t + 2])) / 3;
      let best = 1e9, id = 0; for (let k = 0; k < cells; k++) { const s = seeds[k], d = (x - s[0]) ** 2 + (y - s[1]) ** 2 + (z - s[2]) ** 2; if (d < best) { best = d; id = k; } }
      for (let k = 0; k < 3; k++) { const v = ix[t + k], key = v * 64 + id; let at = seen.get(key); if (at === undefined) { at = bag.p.length / 3; seen.set(key, at); bag.p.push(p.getX(v), p.getY(v), p.getZ(v)); bag.n.push(n.getX(v), n.getY(v), n.getZ(v)); bag.c.push(c.getX(v), c.getY(v), c.getZ(v), c.getW(v)); bag.id.push(id); } bag.i.push(at); }
    }
  }
  const lo = Array.from({ length: cells }, () => [1e9, 1e9, 1e9]), hi = Array.from({ length: cells }, () => [-1e9, -1e9, -1e9]); bag.id.forEach((id, k) => { for (let a = 0; a < 3; a++) { const v = bag.p[k * 3 + a]; lo[id][a] = Math.min(lo[id][a], v); hi[id][a] = Math.max(hi[id][a], v); } });
  const solids = lo.map((l, i) => l[0] > hi[i][0] ? box(0, 0, 0, 0.1, 0.1, 0.1) : box(...[0, 1, 2].map((a) => (l[a] + hi[i][a]) / 2), ...[0, 1, 2].map((a) => Math.max(0.05, (hi[i][a] - l[a]) / 2.6))));
  const mat = crab.skin.shell.clone(), base = crab.skin.shell.onBeforeCompile; mat.side = THREE.DoubleSide; const pieces = new Pieces(bag, solids, mat, { ground, wall: 43 });
  mat.onBeforeCompile = (s) => { base(s); withPieces(s, pieces.tex); }; mat.customProgramCacheKey = () => 'crassus-shed'; pieces.mesh.visible = false; const q = new THREE.Quaternion(), v = new THREE.Vector3(), mid = new THREE.Vector3();
  const api = {
    group: pieces.mesh, on: false, lift: 0,
    burst() { api.on = pieces.mesh.visible = true; crab.body.updateWorldMatrix(true, false); crab.body.getWorldQuaternion(q); crab.body.getWorldPosition(mid); for (const p of pieces.list) { p.at.copy(p.home).applyMatrix4(crab.body.matrixWorld); p.q.copy(q); p.size = grow; v.copy(p.at).sub(mid).normalize(); const s = (7 + Math.random() * 11) * Math.sqrt(grow); pieces.free(p, v.x * s, 5 + Math.random() * 10 + v.y * 4, v.z * s, 7); } },
    /** Fragments that lie on the floor when it goes, go with it. */
    update(dt, lift) { if (!api.on) return; if (lift > 0 && api.lift === 0) for (const p of pieces.list) if (p.mode > 4) pieces.free(p, 0, 0, 0, 1); api.lift = lift; pieces.step(dt); },
    reset() { api.on = false; api.lift = 0; pieces.mesh.visible = false; pieces.reset(); }, dispose() { pieces.dispose(); }
  };
  return api;
}
