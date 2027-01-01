// ai_assisted: true · human_reviewed: true
import * as THREE from 'three';
import { getFloor15ModelLoader } from '../world-assets.js';

/** Reads sculpted parts from .glb files of models/boss: name -> geometry in plain metres. */
export async function loadParts(files) {
  const loader = getFloor15ModelLoader(), out = {};
  await Promise.all(files.map(async (file) => {
    const gltf = await loader.loadAsync(new URL(`../models/boss/${file}.glb`, import.meta.url).href);
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((m) => {
      if (!m.isMesh) return;
      const g = new THREE.BufferGeometry(), src = m.geometry;
      for (const [name, a] of Object.entries(src.attributes)) { // the files store packed whole numbers
        if (name === 'color') { g.setAttribute(name, a); continue; }
        const f = new Float32Array(a.count * a.itemSize);
        for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) f[i * a.itemSize + k] = a.getComponent(i, k);
        g.setAttribute(name, new THREE.BufferAttribute(f, a.itemSize));
      }
      g.setIndex(src.index); g.applyMatrix4(m.matrixWorld); out[m.name || m.parent.name] = g; src.dispose();
    });
  }));
  return out;
}
