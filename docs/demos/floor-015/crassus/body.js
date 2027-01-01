// ai_assisted: true · human_reviewed: true
// Puts Crassus together from the sculpted parts. Shell plates do not bend, so every part is rigid and hangs from its own joint.
import * as THREE from 'three';
import { crassusSkin, detailMap } from './skin.js';

/** Joints in metres from the middle of the body. X is mirrored for the other side; the crusher is on his right (-X). */
export const BUILD = Object.freeze({
  stand: 4.7,                       // height of the body's middle
  shoulder: [2.75, -0.35, 2.15],
  arm: [2.3, 1.95],                 // upper arm, forearm
  crusher: { len: 5.3, thumb: [0, 0.78, 2.95] },
  saw: { len: 6.5, thumb: [0, 0.5, 2.15] },
  hips: [[2.75, -0.75, 1.25], [3.05, -0.75, 0.2], [2.95, -0.75, -0.95], [2.45, -0.75, -2.0]],
  leg: [3.45, 3.05, 3.2],
  feet: [[7.1, 3.7], [7.9, 0.9], [7.5, -2.3], [5.9, -5.0]], // where they like to stand: side, ahead
  eyes: [[0.52, 0.3, 3.62], [1.12, 0.6, 3.2]],
  jaws: [[0.34, -0.3, 3.75], [0.72, -0.18, 3.55]]
});

export function assembleCrassus(parts, { shadows = true } = {}) {
  const detail = detailMap(), skin = crassusSkin(detail);
  const root = new THREE.Group(), body = new THREE.Group();
  root.name = 'crassus'; body.name = 'body'; root.add(body);
  body.position.y = BUILD.stand;
  const flipped = new Map();
  /** Mirrored copy with its triangles turned round, so the light stays right. */
  const mirror = (g) => {
    if (!flipped.has(g)) {
      const m = g.clone(); m.scale(-1, 1, 1);
      const n = m.attributes.normal, i = m.index; for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, a); }
      n.needsUpdate = i.needsUpdate = true; flipped.set(g, m);
    }
    return flipped.get(g);
  };
  const piece = (name, material, parent, side = 1) => {
    const m = new THREE.Mesh(side < 0 ? mirror(parts[name]) : parts[name], material);
    m.name = name; m.castShadow = shadows; m.receiveShadow = true; m.frustumCulled = false; parent.add(m); return m;
  };
  const joint = (parent, x, y, z) => { const j = new THREE.Group(); j.position.set(x, y, z); parent.add(j); return j; };

  const core = piece('core', skin.core, body), shell = new THREE.Group(); body.add(shell);
  for (const n of ['shell', 'wreck', 'salt']) piece(n, skin.shell, shell);
  const arms = [['crusher', -1], ['saw', 1]].map(([kind, side]) => {
    const [sx, sy, sz] = BUILD.shoulder, upper = joint(root, sx * side, sy, sz), fore = joint(root, 0, 0, 0), hand = joint(root, 0, 0, 0), thumb = joint(hand, ...BUILD[kind].thumb);
    piece('arm1', skin.limb, upper, side); piece('arm2', skin.limb, fore, side); piece(kind, skin.limb, hand, side); piece(kind + '_thumb', skin.limb, thumb, side);
    if (parts[kind + '_salt']) piece(kind + '_salt', skin.shell, hand, side);
    return { kind, side, upper, fore, hand, thumb, len: BUILD[kind].len, shoulder: new THREE.Vector3(sx * side, sy, sz) };
  });
  const legs = [];
  for (const side of [-1, 1]) BUILD.hips.forEach(([x, y, z], i) => {
    const a = joint(root, 0, 0, 0), b = joint(root, 0, 0, 0), c = joint(root, 0, 0, 0);
    piece('leg1', skin.limb, a, side); piece('leg2', skin.limb, b, side); piece('leg3', skin.limb, c, side);
    legs.push({ side, i, group: (i + (side > 0 ? 1 : 0)) % 2, hip: new THREE.Vector3(x * side, y, z), home: new THREE.Vector3(BUILD.feet[i][0] * side, 0, BUILD.feet[i][1]), a, b, c });
  });
  const lens = new THREE.MeshStandardMaterial({ color: 0x1a0a02, emissive: 0xff8a1e, emissiveIntensity: 5, roughness: 0.12 });
  const eyes = [], jaws = [], ball = new THREE.SphereGeometry(1, 20, 14);
  for (const side of [-1, 1]) {
    BUILD.eyes.forEach(([x, y, z], i) => { const j = joint(body, x * side, y, z); piece('eye', skin.core, j, side); const e = new THREE.Mesh(ball, lens); e.position.set(0, 0.06, 0.42); e.scale.set(0.15 - i * 0.03, 0.105 - i * 0.02, 0.12); e.frustumCulled = false; j.add(e); eyes.push({ side, i, joint: j }); });
    BUILD.jaws.forEach(([x, y, z], i) => { const j = joint(body, x * side, y, z); piece('jaw', skin.core, j, side).scale.setScalar(1 - i * 0.12); jaws.push({ side, i, joint: j }); });
  }
  return {
    /** The crust of salt on shell and claws. */
    setSalt(on) { for (const p of [shell, ...arms.map((a) => a.hand)]) for (const m of p.children) if (/salt/.test(m.name)) m.visible = on; },
    root, body, core, shell, arms, legs, eyes, jaws, skin, lens, uniforms: skin.uniforms,
    dispose() { for (const m of [skin.core, skin.shell, skin.limb, lens]) m.dispose(); detail.dispose(); ball.dispose(); for (const g of flipped.values()) g.dispose(); for (const g of Object.values(parts)) g.dispose(); }
  };
}
