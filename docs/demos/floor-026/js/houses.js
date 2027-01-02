// All the houses of Bellwether, drawn in one go. Close ones are drawn finely, and only the ones in view are drawn.
import * as THREE from 'three';
import { HOUSES, INN, FORMS } from './town-plan.js';
import { shape, randomFrom } from './land.js';
import { shapeHouse } from './house-shape.js';
import { uniforms } from './house-look.js';
import { windowTexture } from './windows.js';

const NEAR = 32, SLACK = 4; // metres from the camera to a house's wall where it turns simple, and how much farther before it turns back

export function createHouses(scene, material, fine = true) {
  uniforms.uWindows.value = windowTexture(); const all = [...HOUSES, INN], kinds = [...new Set(all.map(h => h.design))], made = kinds.flatMap(design => { const form = all.find(h => h.design === design).form; return [true, false].map(close => ({ design, close, geometry: shapeHouse(form, design, close) })); });
  const sum = f => made.reduce((s, m) => s + f(m.geometry), 0), mesh = new THREE.BatchedMesh(all.length, sum(g => g.attributes.position.count), sum(g => g.index.count), material), ids = {}, random = randomFrom(31), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(), t = new THREE.Vector3(), tint = new THREE.Color();
  const size = {}; for (const { design, close, geometry } of made) { (ids[design] ??= {})[close] = mesh.addGeometry(geometry); (size[design] ??= {})[close] = geometry.index.count / 3; geometry.dispose(); }
  const list = all.map(h => {
    const id = mesh.addInstance(ids[h.design].false), tone = h.tone ?? .86 + .26 * random(), warm = .96 + .08 * random();
    mesh.setMatrixAt(id, m.compose(t.set(h.x, shape(h.x, h.z), h.z), q.setFromAxisAngle(up, h.turn), s.setScalar(h.size))); mesh.setColorAt(id, tint.setRGB(tone * warm, tone, tone / warm));
    return { h, id, close: false, plain: ids[h.design].false, fine: ids[h.design].true, r: Math.hypot(FORMS[h.form].w, FORMS[h.form].d) / 2 * h.size };
  });
  mesh.name = 'Houses'; mesh.castShadow = mesh.receiveShadow = true; mesh.computeBoundingSphere(); scene.add(mesh);
  // Shadows never need the fine ones.
  const show = finely => { for (const o of list) mesh.setGeometryIdAt(o.id, finely && o.close ? o.fine : o.plain); }, drawn = THREE.BatchedMesh.prototype;
  mesh.onBeforeShadow = function (...a) { show(false); drawn.onBeforeShadow.apply(this, a); };
  mesh.onBeforeRender = function (...a) { if (a[2]?.isPerspectiveCamera) show(true); drawn.onBeforeRender.apply(this, a); };
  return {
    mesh, list, size,
    update(camera, lit, minute) { uniforms.uLamps.value = lit.lamps; uniforms.uMinute.value = minute; for (const o of list) o.close = Math.hypot(camera.position.x - o.h.x, camera.position.z - o.h.z) - o.r < (fine ? NEAR : NEAR * .45) + (o.close ? SLACK : 0); },
  };
}
