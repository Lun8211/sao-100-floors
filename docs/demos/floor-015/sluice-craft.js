// ai_assisted: true · human_reviewed: true
import * as THREE from 'three';

// One batch per finish and moving parent.
export function stamp(parent, shape, material, transforms, shadow = false) {
  const batch = new THREE.InstancedMesh(shape, material, transforms.length);
  transforms.forEach((m, i) => batch.setMatrixAt(i, m));
  batch.receiveShadow = true;
  batch.castShadow = shadow;
  parent.add(batch);
  return batch;
}
