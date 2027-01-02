// The Great Tree: 86 m tall, 120 m across, in pink blossom. Alive on the west, dying on the east, because goats have
// stripped the bark there. Nothing on the page says so. This file puts its parts together.
import * as THREE from 'three';
import { windClock } from '../../floor-001/vegetation/wind.js';
import { groundAt } from './land.js';
import { gustNow } from './gusts.js';
import { bareAlong, shadeUnder } from './ground.js';
import { createShade } from './shade.js';
import { growTree } from './tree-shape.js';
import { leafGeometry, woodGeometry } from './tree-mesh.js';
import { paintBark, paintLeaves, woodMaterial, leafMaterial } from './tree-look.js';
import { createPetals } from './petals.js';

export function createTree(scene, renderer) {
  const began = performance.now(), shape = growTree(groundAt), { base, nodes } = shape;
  const leaves = leafGeometry(shape), wood = woodGeometry(shape, leaves.cloud), shade = createShade(renderer, scene, base);
  const uniforms = { uSway: { value: new THREE.Vector3() }, uFlutter: { value: new THREE.Vector2() } };
  const map = paintLeaves(), bark = paintBark(renderer), group = new THREE.Group();
  const parts = [['Great Tree: wood', wood.geometry, woodMaterial(bark, uniforms, shade.depth)], ['Great Tree: leaves', leaves.geometry, leafMaterial(map, uniforms, shade.depth)]];
  const seenParts = [];
  for (const [name, geometry, { material, plain }] of parts) {
    const seen = new THREE.Mesh(geometry, material), shadow = new THREE.Mesh(geometry, plain);
    seen.name = name; seen.receiveShadow = true; shadow.frustumCulled = false; shadow.position.y = base;
    group.add(seen); shade.scene.add(shadow); seenParts.push(seen);
  }
  const petals = createPetals(uniforms); group.add(petals.mesh);
  group.name = 'Great Tree'; group.position.y = base; scene.add(group);

  // What you can't walk through: the trunk, and the roots that stand higher than a step.
  const solid = [{ x: 0, z: -.4, r: 6.35 }], tall = [{ a: { x: 0, y: base - 3, z: -.4 }, b: { x: .6, y: base + 15, z: 0 }, radius: 6.4 }];
  for (const n of nodes) {
    if (n.kind !== 'root' || n.inside) continue;
    const top = n.y + n.r - shape.under(n.x, n.z), far = Math.hypot(n.x, n.z);
    if (top > .5) solid.push({ x: n.x, z: n.z, r: n.r * .9 });
    if (top > .02 && far < 75) shadeUnder(n.x, n.z, Math.max(.75, n.r * 1.15), .78);
  }
  // The leaning bough: you can't walk through its lower end, but there is room under the rest.
  const { bough } = shape, main = shape.limbs.find(l => l.low && !l.side), onTop = i => { const n = nodes[i]; return { x: n.x, y: base + n.y + n.r, z: n.z, r: n.r }; };
  for (let k = bough.length - 1; k > 0; k--) for (const t of [0, .33, .67]) { const a = nodes[bough[k]], b = nodes[bough[k - 1]], x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t; if (y - a.r - shape.under(x, z) < 1.75) solid.push({ x, z, r: .34, bough: true }); }
  // Where goats walk: up the bough, then along the branch, one toward its end and one toward the trunk.
  const goatWay = [i => i < main.end && nodes[i].x < 32, i => i > main.begin && nodes[i].x > 14.5].map((on, k) => {
    const way = bough.slice(1).reverse().map(onTop).filter(p => p.y > base + shape.under(p.x, p.z) - .25); for (let i = bough[0]; on(i); i += k ? -1 : 1) way.push({ ...onTop(i), branch: true }); return way;
  });
  shadeUnder(0, -.4, 5.6, .85);
  for (let i = 1; i < nodes.length; i++) { // the camera stays out of thick wood too
    const n = nodes[i], p = nodes[n.parent]; if (n.kind !== 'root' || n.inside || n.r < .55) continue;
    tall.push({ a: { x: p.x, y: base + p.y, z: p.z }, b: { x: n.x, y: base + n.y, z: n.z }, radius: n.r });
  }
  for (const c of shape.chains) if (c.kind === 'root') { const line = c.points.filter(p => Math.hypot(p.x, p.z) > 6 && nodes[p.i].east).map(p => [p.x, p.z, p.r]); if (line.length > 1) bareAlong(line); }
  bareAlong([[7.5, 0, 1.3], [16, -.6, .9], [28, 3, .8], [44, 9, .8], [66, 14, .7], [96, 30, .6], [150, 44, .5]]); // the goats' way up to the trunk

  // Where you can sit: anywhere the bark comes down smoothly and no root is in the way.
  const outline = Array.from({ length: 72 }, () => []), p = wood.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i) + .4, r = Math.hypot(x, z);
    if (y > .3 && y < 1.2 && r > 5 && r < 9) outline[(Math.round(Math.atan2(z, x) / Math.PI * 36) + 72) % 72].push(r);
  }
  const trunkAt = outline.map(list => list.length ? list.sort((a, b) => a - b)[Math.floor(list.length * .7)] : 99);
  /** The spot on the bark nearest to (x, z), or null if you can't sit there. */
  function seatNear(x, z) {
    const angle = Math.atan2(z + .4, x), at = (angle / Math.PI * 36 + 72) % 72, i = Math.floor(at), a = trunkAt[i % 72], b = trunkAt[(i + 1) % 72], r = a + (b - a) * (at - i);
    if (r > 7.05 || Math.max(trunkAt[(i + 71) % 72], trunkAt[(i + 2) % 72]) > 7.6) return null;
    const out = [Math.cos(angle), Math.sin(angle)], away = r + .36, spot = { x: out[0] * away, z: -.4 + out[1] * away, out, bark: r, facing: Math.atan2(out[0], out[1]) };
    return solid.some((s, n) => n && Math.hypot(s.x - spot.x, s.z - spot.z) < s.r + .45) ? null : spot;
  }

  const FAR = 430; let far = false; // metres from the trunk at which it is drawn more simply
  // Wind. The leaves of the whole tree move together, slowly, and then go still.
  const push = new THREE.Vector3(.86, -.10, .51), at = { x: 0, v: 0, stir: 0 }; let clock = windClock.value;
  function breathe(time, dt, heard) {
    const wind = .92 * gustNow(heard ?? time);
    for (let left = dt; left > 0; left -= .02) { const h = Math.min(.02, left); at.v += (1.7 * (wind - at.x) - 1.05 * at.v) * h; at.x += at.v * h; }
    at.stir += (wind - at.stir) * (1 - Math.exp(-dt * (wind > at.stir ? 3.2 : 1.6)));
    uniforms.uSway.value.copy(push).multiplyScalar(at.x * 1.15);
    uniforms.uFlutter.value.set(at.stir < .004 ? 0 : at.stir, time);
  }
  return {
    group, solid, shade, shape, uniforms, triangles: { leaves: leaves.count * 4, ...wood.triangles }, made: performance.now() - began,
    tall, nests: wood.nests, seatNear, goatWay,
    get far() { return far; },
    /** eye: where the camera is. heard: seconds into the wind's loop when there is sound, so the crown moves to the gusts you hear. */
    update(light, heard = null, eye = null) {
      if (eye) { const away = Math.hypot(eye.x, eye.z) > (far ? FAR - 15 : FAR); if (away !== far) { far = away; seenParts[0].geometry = far ? wood.far : wood.geometry; seenParts[1].geometry = far ? leaves.far : leaves.geometry; } }
      const dt = Math.max(0, windClock.value - clock); clock = windClock.value;
      breathe(clock, Math.min(dt, .1), heard); petals.update(light); shade.update(light.keyDir, uniforms.uSway.value, light.mist);
    },
  };
}
