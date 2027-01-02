// The trees beside the houses. From far off they are the same simple shapes as every lone tree (far.js); as you
// come near, each one turns into an oak from the tree set of Floor 1 (first made for Floor 41), with its wind.
import * as THREE from 'three';
import { treeLibrary } from '../../floor-001/vegetation/trees.js?v=2';
import { groundAt } from './land.js';
import { skyLight } from './grass.js';

const EDGES = [15, 42, 92], FORMS = [0, 3], SLACK = 2; // metres where a tree gets simpler; which of its shapes: round, and spreading

/** list: [x, z, size]. lumps: the far shapes, { mesh, first, matrices }, to put away while an oak stands there. */
export function createGarden(scene, list, lumps) {
  const get = treeLibrary(false), before = get.material.onBeforeCompile, gone = new THREE.Matrix4().makeScale(0, 0, 0), meshes = new Map(), tint = new THREE.Color();
  // Three gives plain leaf materials no light from the sky picture, so it is added, as for the grass.
  get.material.onBeforeCompile = shader => { before(shader); shader.uniforms.uAmbient = skyLight; shader.fragmentShader = 'uniform vec3 uAmbient;\n' + shader.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse+=uAmbient*BRDF_Lambert(diffuseColor.rgb);'); };
  const trees = list.map(([x, z, size], i) => { const o = new THREE.Object3D(); o.position.set(x, groundAt(x, z) - .04, z); o.rotation.y = i * 2.4; o.scale.setScalar(size * .55); o.updateMatrix(); return { x, z, form: FORMS[i % 2], matrix: o.matrix, level: -1, tone: .86 + .12 * Math.sin(i * 4.1) }; });
  function meshFor(form, level) {
    const key = form * 4 + level; if (!meshes.has(key)) { const { geometry, material } = get('oak', form, level), mesh = new THREE.InstancedMesh(geometry, material, trees.length); mesh.name = `Garden oak ${form} ${level}`; mesh.count = 0; mesh.castShadow = level < 2; mesh.receiveShadow = true; scene.add(mesh); meshes.set(key, mesh); } return meshes.get(key);
  }
  return {
    trees,
    update(camera) {
      let changed = false;
      trees.forEach((t, i) => {
        const d = Math.hypot(camera.position.x - t.x, camera.position.z - t.z); let level = EDGES.filter(e => d >= e).length; if (t.level >= 0 && Math.abs(level - t.level) === 1 && Math.abs(d - EDGES[Math.min(level, t.level)]) < SLACK) level = t.level;
        if (level === t.level) return; if ((level === 3) !== (t.level === 3) || t.level < 0) { lumps.mesh.setMatrixAt(lumps.first[i], level === 3 ? lumps.matrices[i] : gone); lumps.mesh.instanceMatrix.needsUpdate = true; } t.level = level; changed = true;
      });
      if (!changed) return; for (const m of meshes.values()) m.count = 0;
      for (const t of trees) if (t.level < 3) { const m = meshFor(t.form, t.level); m.setMatrixAt(m.count, t.matrix); m.setColorAt(m.count++, tint.setRGB(t.tone, t.tone, t.tone * .92)); }
      for (const m of meshes.values()) { m.visible = m.count > 0; if (m.visible) { m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); } }
    },
  };
}
