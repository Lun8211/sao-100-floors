// Outdoor draw-call and triangle reduction. Rollback: ?batch=0 (merging) and ?glbdist=0 (model distance gate).
const flag = (name) => new URLSearchParams(location.search).get(name) !== '0';

// Merge meshes that share a parent and a material. Parent groups keep animating; the merged parts never move alone.
export function mergeSiblings(THREE, root) {
  if (!root || !flag('batch')) return;
  const parents = [];
  root.traverse((o) => { if (o.children.length > 1) parents.push(o); });
  for (const parent of parents) {
    const groups = new Map();
    for (const o of parent.children) {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || o.children.length || !o.visible) continue;
      const sig = Object.keys(o.geometry.attributes).sort().join(',');
      const key = `${o.material.uuid}|${o.castShadow}|${o.receiveShadow}|${sig}`;
      (groups.get(key) ?? groups.set(key, []).get(key)).push(o);
    }
    for (const items of groups.values()) {
      if (items.length < 2) continue;
      const parts = items.map((o) => {
        o.updateMatrix();
        const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix);
        if (o.matrix.determinant() < 0) // mirrored part: restore triangle winding
          for (const a of Object.values(g.attributes)) for (let i = 0; i < a.count; i += 3) for (let k = 0; k < a.itemSize; k++) {
            const x = a.array[(i + 1) * a.itemSize + k]; a.array[(i + 1) * a.itemSize + k] = a.array[(i + 2) * a.itemSize + k]; a.array[(i + 2) * a.itemSize + k] = x;
          }
        return g;
      });
      const merged = new THREE.BufferGeometry();
      for (const [name, first] of Object.entries(parts[0].attributes)) {
        const data = new Float32Array(parts.reduce((n, g) => n + g.attributes[name].array.length, 0));
        let offset = 0;
        for (const g of parts) { data.set(g.attributes[name].array, offset); offset += g.attributes[name].array.length; }
        merged.setAttribute(name, new THREE.BufferAttribute(data, first.itemSize));
      }
      const mesh = new THREE.Mesh(merged, items[0].material);
      mesh.castShadow = items[0].castShadow; mesh.receiveShadow = items[0].receiveShadow;
      parent.add(mesh);
      for (const o of items) parent.remove(o);
    }
  }
}

// Box with a 6-slot material array that repeats materials: reorder faces so each material draws once.
export function collapseGroups(THREE, root) {
  if (!flag('batch')) return;
  root.traverse((o) => {
    if (!o.isMesh || !Array.isArray(o.material) || !o.geometry.index || o.geometry.groups.length < 2) return;
    const { index, groups } = o.geometry, mats = [...new Set(o.material)];
    if (mats.length >= o.material.length) return;
    const g = o.geometry.clone(), out = [];
    g.clearGroups();
    mats.forEach((m, mi) => {
      const start = out.length;
      for (const grp of groups) if (o.material[grp.materialIndex] === m) for (let i = grp.start; i < grp.start + grp.count; i++) out.push(index.getX(i));
      g.addGroup(start, out.length - start, mi);
    });
    g.setIndex(out);
    o.geometry = g; o.material = mats;
  });
}

// Heavy imported models draw only when the camera is near (hysteresis avoids flicker).
export function createDistanceGate(THREE, camera) {
  const items = [], p = new THREE.Vector3();
  let frame = 0;
  return {
    add(object, near = 45, proxy = null, when = null) { if (object && flag('glbdist')) items.push({ object, near, proxy, when }); }, // when: skip while it returns false
    update() {
      if (frame++ % 15) return;
      for (const { object, near, proxy, when } of items) {
        if (when && !when()) continue;
        const d = camera.position.distanceTo(object.getWorldPosition(p));
        if (d > near + 5) object.visible = false; else if (d < near) object.visible = true;
        if (proxy) proxy.visible = !object.visible; // simple stand-in while the model is hidden
      }
    },
  };
}

// Same-shaped moving rigs (gulls): draw each part once as an InstancedMesh, driven by the hidden originals.
export function instanceRigs(THREE, scene, rigs) {
  if (!flag('batch') || rigs.length < 2) return { update() {} };
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const batches = rigs[0].children.map((part, k) => {
    const mesh = new THREE.InstancedMesh(part.geometry, part.material, rigs.length);
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
    return { mesh, sources: rigs.map((rig) => rig.children[k]) };
  });
  for (const { sources } of batches) for (const s of sources) s.layers.disableAll(); // still animated, not drawn
  return {
    update() {
      for (const rig of rigs) rig.updateMatrixWorld(true);
      for (const { mesh, sources } of batches) {
        sources.forEach((s, i) => mesh.setMatrixAt(i, rigs[i].visible ? s.matrixWorld : zero));
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
