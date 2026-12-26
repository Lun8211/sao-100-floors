// ai_assisted: true · human_reviewed: false
// Loose things on a character: hair, half cape, sash and straps. Every joint is a small weight on a string that is blown,
// pulled by gravity, dragged along by the body and kept outside it. Runs last in the frame and only turns bones.
import * as THREE from 'three';

const STEP = 1 / 90, MOST = 5, FAR = 2;
const UP = new THREE.Vector3(0, 1, 0);

/**
 * `chains`: { name: { bones, len, r, stiff, rest, drag } } — r: thickness (m), stiff: pull back to the modelled shape per step,
 * rest: 1 keeps the modelled shape, 0 hangs straight down, drag: how fast the air slows it (1/s), rod: stiff thing, kept clear along its whole length.
 *   swing: largest bend of each joint away from the modelled shape (radians), carry: share of the body's own movement handed over for free —
 *   0 trails like a flag, 1 is glued on.
 * `solids`: [bone a, bone b or null, radius, [offset a], [offset b], only] — what the strands must stay out of, offsets in metres in the bone's own axes;
 *   `only`: the chains this one counts for, by the start of their name.
 * `sheets`: lists of chains that form one surface, so neighbours keep their distance.
 */
export function createStrands({ model, bone, chains, solids, sheets = [], still = false }) {
  model.updateWorldMatrix(true, true);
  const size = model.getWorldScale(new THREE.Vector3()).y, V = () => new THREE.Vector3();
  const caps = solids.map(([a, b, r, oa = [0, 0, 0], ob = [0, 0, 0], only = '']) => ({ na: bone(a), nb: bone(b || a), r: r * size, oa: V().fromArray(oa), ob: V().fromArray(ob), a: V(), b: V(), only })).filter((c) => c.na && c.nb);
  const place = () => { for (const c of caps) { c.a.copy(c.oa).applyMatrix4(c.na.matrixWorld); c.b.copy(c.ob).applyMatrix4(c.nb.matrixWorld); } };
  const near = V(), off = V(), dir = V(), aim = V(), root = V(), was = V(), wind = V(), tmp = V(), axis = V(), carried = new THREE.Matrix4(), qp = new THREE.Quaternion(), qd = new THREE.Quaternion();
  const nearest = (p, c) => { near.subVectors(c.b, c.a); const l = near.lengthSq(), t = l > 1e-10 ? THREE.MathUtils.clamp(((p.x - c.a.x) * near.x + (p.y - c.a.y) * near.y + (p.z - c.a.z) * near.z) / l, 0, 1) : 0; return near.multiplyScalar(t).add(c.a); };
  place();
  const all = [], byName = new Map();
  for (const [name, c] of Object.entries(chains)) {
    const links = c.bones.map((n) => bone(n.replace(/\./g, ''))); if (!links.every(Boolean)) continue;
    const s = { name, ...c, links, rest0: links.map((l) => l.quaternion.clone()), len: c.len.map((l) => l * size), r: c.r * size, p: [], o: [], slack: [], ahead: links.map(V), carry: c.carry ?? 0.72, held: new THREE.Matrix4().copy(links[0].parent.matrixWorld) };
    links.forEach((l, i) => {
      const p = V().set(0, c.len[i], 0).applyMatrix4(l.matrixWorld); s.p.push(p); s.o.push(p.clone());
      // where the model itself touches the body it may keep touching it
      s.at = s.rod ? [0.35, 0.55, 0.78, 1] : [0.5, 1];
      s.slack.push(s.at.map((t) => { root.setFromMatrixPosition(l.matrixWorld).lerp(p, t); return caps.map((k) => (!name.startsWith(k.only) ? 0 : Math.min(k.r + s.r, root.distanceTo(nearest(root, k)) * 0.985))); }));
    });
    all.push(s); byName.set(name, s);
  }
  const ties = [];
  for (const sheet of sheets) for (let i = 0; i + 1 < sheet.length; i++) { const a = byName.get(sheet[i]), b = byName.get(sheet[i + 1]); if (a && b) a.p.forEach((p, k) => { if (b.p[k]) ties.push({ a, b, k, d: p.distanceTo(b.p[k]), room: caps.map((c) => (!a.name.startsWith(c.only) ? 0 : Math.min(c.r + a.r, tmp.lerpVectors(p, b.p[k], 0.5).distanceTo(nearest(tmp, c)) * 0.985))) }); }); }
  let seen = false, left = 0, clock = 0;
  const centre = model.parent || model;

  /** Turns the unit vector `v` back towards `to` until the angle between them is at most `most`. */
  const bend = (v, to, most) => {
    const a = Math.acos(THREE.MathUtils.clamp(v.dot(to), -1, 1)); if (a <= most) return;
    axis.crossVectors(to, v); if (axis.lengthSq() < 1e-10) axis.set(1, 0, 0).cross(to);
    v.copy(to).applyAxisAngle(axis.normalize(), most);
  };
  const reset = () => { for (const s of all) { s.held.copy(s.links[0].parent.matrixWorld); s.links.forEach((l, i) => { l.quaternion.copy(s.rest0[i]); l.updateWorldMatrix(i === 0, false); s.p[i].set(0, s.len[i] / size, 0).applyMatrix4(l.matrixWorld); s.o[i].copy(s.p[i]); }); } };
  function solve(h) {
    for (const s of all) {
      const keep = Math.exp(-s.drag * h * 3.2);
      s.links.forEach((l, i) => {
        const p = s.p[i], o = s.o[i];
        tmp.subVectors(p, o).multiplyScalar(keep); o.copy(p);
        p.add(tmp); p.y -= 9.8 * h * h * (1 - s.rest * 0.6);
        p.addScaledVector(wind, h * h * (0.4 + i * 0.35));
      });
    }
    for (const t of ties) { const p = t.a.p[t.k], q = t.b.p[t.k]; off.subVectors(q, p); const l = off.length(); if (l < 1e-6) continue; const want = THREE.MathUtils.clamp(l, t.d * 0.8, t.d * 1.12); off.multiplyScalar((l - want) / l / 2); p.add(off); q.sub(off);
      for (let k = 0; k < caps.length; k++) { const r = t.room[k]; if (!r) continue; tmp.lerpVectors(p, q, 0.5); off.subVectors(tmp, nearest(tmp, caps[k])); const d = off.length(); if (d < r && d > 1e-6) { off.multiplyScalar((r - d) / d); p.add(off); q.add(off); } }
    }
    for (const s of all) {
      s.links.forEach((l, i) => {
        const node = i ? s.p[i - 1] : root.setFromMatrixPosition(l.matrixWorld), p = s.p[i];
        // the shape it was modelled with, carried by whatever it hangs from
        l.parent.getWorldQuaternion(qp); l.quaternion.copy(s.rest0[i]);
        dir.copy(UP).applyQuaternion(l.quaternion).applyQuaternion(qp);
        aim.copy(dir).multiplyScalar(s.rest).y -= 1 - s.rest; aim.normalize().multiplyScalar(s.len[i]).add(node);
        p.lerp(aim, s.stiff);
        const most = s.swing?.[i]; if (most) { off.subVectors(p, node).normalize(); bend(off, dir, most); p.copy(node).addScaledVector(off, s.len[i]); }
        for (let j = s.at.length - 1; j >= 0; j--) { const t = s.at[j], room = s.slack[i][j]; for (let k = 0; k < caps.length; k++) {
          const r = room[k]; if (!r) continue;
          tmp.lerpVectors(node, p, t); off.subVectors(tmp, nearest(tmp, caps[k])); const d = off.length();
          if (d < r && d > 1e-6) p.addScaledVector(off, (r - d) / d / t);
        } }
        off.subVectors(p, node); const d = off.length() || 1; p.copy(node).addScaledVector(off, s.len[i] / d);
        s.ahead[i].copy(off).divideScalar(d);
        l.quaternion.premultiply(qd.setFromUnitVectors(dir, s.ahead[i]).premultiply(qp.invert()).multiply(l.parent.getWorldQuaternion(qp)));
        l.updateWorldMatrix(false, false);
      });
    }
  }
  return {
    reset,
    step(dt, { breeze = 1 } = {}) {
      centre.getWorldPosition(root);
      if (still || !seen || root.distanceTo(was) > FAR) { seen = true; was.copy(root); reset(); left = 0; if (still) return; }
      place();
      // most of the walk is given to the strands for free: air slows them, but they never trail like flags
      // The same for a quick turn, or long hair would whip round the neck at every blow.
      was.copy(root);
      for (const s of all) {
        const now = s.links[0].parent.matrixWorld; s.links[0].parent.updateWorldMatrix(true, false); carried.copy(s.held).invert().premultiply(now); s.held.copy(now);
        for (let i = 0; i < s.p.length; i++) { tmp.copy(s.p[i]).applyMatrix4(carried).sub(s.p[i]).multiplyScalar(s.carry); s.p[i].add(tmp); s.o[i].add(tmp); }
      }
      clock += dt; const g = 0.55 + 0.45 * Math.sin(clock * 0.63) * Math.sin(clock * 0.21 + 1.3);
      wind.set(Math.sin(clock * 0.9) * 0.7 + Math.sin(clock * 2.3) * 0.35, 0.12 * Math.sin(clock * 1.7), Math.cos(clock * 0.7) * 0.7 + Math.sin(clock * 3.1) * 0.25).multiplyScalar(breeze * g * 1.7);
      left = Math.min(left + dt, STEP * MOST);
      let n = Math.floor(left / STEP); left -= n * STEP; n = Math.max(1, n);
      for (const s of all) s.links[0].updateWorldMatrix(true, false);
      while (n--) solve(STEP);
    },
    dispose() { all.length = 0; }
  };
}
