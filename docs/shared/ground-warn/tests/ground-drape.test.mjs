import test from 'node:test';
import assert from 'node:assert/strict';
import * as T170 from '../../../demos/floor-041/three.module.min.js';
import * as T061 from '../../../demos/floor-061/vendor/three.module.js';
import { createGroundWarn } from '../ground-warn.js';
import { drapeGroundWarn } from '../ground-drape.js';

const make = (THREE, height, options) => { const scene = new THREE.Scene(); return { scene, warn: drapeGroundWarn({ THREE, warn: createGroundWarn({ THREE, scene }), height, ...options }) }; };
const points = (THREE, mesh) => { mesh.updateMatrixWorld(true); const p = mesh.geometry.attributes.position; return Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld)); };
const AREAS = [{ x: 3, z: -8, radius: 3.5 }, { x: -2, z: 4, radius: 2.6, facing: 2, halfAngle: 1.1 }, { x: 5, z: 5, facing: -.7, length: 7, width: 1.6 }];

test('on a hill every point lies just above the ground, and the shape seen from above is the flat one', () => {
  const hill = (x, z) => Math.sin(x * .3) * .8 - z * .2;
  for (const THREE of [T170, T061]) for (const area of AREAS) {
    const { warn } = make(THREE, hill), flat = createGroundWarn({ THREE, scene: new THREE.Scene() });
    warn.show(area); flat.show(area);
    for (const v of points(THREE, warn.mesh)) assert.ok(Math.abs(v.y - hill(v.x, v.z) - .05) < 1e-5, `${v.y - hill(v.x, v.z)}`);
    const [a, b] = [warn, flat].map(({ mesh }) => { const box = { x: [Infinity, -Infinity], z: [Infinity, -Infinity] }; for (const v of points(THREE, mesh)) for (const k of ['x', 'z']) { box[k][0] = Math.min(box[k][0], v[k]); box[k][1] = Math.max(box[k][1], v[k]); } return box; });
    for (const k of ['x', 'z']) for (const i of [0, 1]) assert.ok(Math.abs(a[k][i] - b[k][i]) < 1e-5);
    for (let i = 0; i < 300; i++) { const x = area.x + (i * .618 % 1) * 16 - 8, z = area.z + (i * .414 % 1) * 16 - 8; assert.equal(warn.covers(x, z), flat.covers(x, z)); }
  }
});

test('it folds down along the edge of a step and never sinks into the higher side', () => {
  const step = (x) => (x < .37 ? .65 : .42), { warn } = make(T170, step);
  warn.show({ x: 0, z: 0, radius: 3.5 });
  const all = points(T170, warn.mesh), ix = warn.mesh.geometry.index;
  let under = 0, n = 0;
  for (let t = 0; t < ix.count; t += 3) for (const [a, b] of [[.33, .33], [.1, .8], [.8, .1], [.1, .1]]) {
    const v = new T170.Vector3().addScaledVector(all[ix.getX(t)], a).addScaledVector(all[ix.getX(t + 1)], b).addScaledVector(all[ix.getX(t + 2)], 1 - a - b);
    n++; if (v.y < step(v.x)) under++;
  }
  assert.ok(under / n < .01, `${under}/${n}`);
});

test('follow drapes again only when something changed, keeps the progress, and the rest works as before', () => {
  let asked = 0; const { scene, warn } = make(T170, (x) => { asked++; return x * .1; });
  warn.show(AREAS[1]); warn.progress(.5);
  const once = asked; warn.follow({ x: AREAS[1].x, z: AREAS[1].z, facing: 2 }); assert.equal(asked, once);
  warn.follow({ x: 9 }); assert.ok(asked > once); assert.equal(warn.area.x, 9); assert.ok(Math.abs(warn.area.y - .9) < 1e-9); assert.equal(warn.mesh.material.uniforms.uProgress.value, .5);
  assert.ok(Math.abs(Math.max(...points(T170, warn.mesh).map((v) => v.y - v.x * .1)) - .05) < 1e-5);
  assert.ok(warn.active); warn.land(); assert.ok(!warn.active); const done = asked; warn.follow({ x: 1 }); assert.equal(asked, done);
  for (let i = 0; i < 20; i++) warn.update(1 / 60); assert.equal(warn.area, null); assert.equal(warn.mesh.visible, false);
  let freed = 0; warn.mesh.geometry.addEventListener('dispose', () => freed++); warn.dispose(); assert.equal(freed, 1); assert.equal(scene.children.length, 0);
  warn.show(AREAS[0]); assert.equal(warn.area, null);
});

test('one draw; the number of triangles follows `cells`', () => {
  assert.equal(make(T170, () => 0).warn.mesh.geometry.index.count / 3, 512);
  assert.equal(make(T170, () => 0, { cells: 8 }).warn.mesh.geometry.index.count / 3, 128);
});
