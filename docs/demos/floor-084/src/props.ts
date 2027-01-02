// AI-assisted original floor implementation for @Angus20030.
// Real props from Poly Haven (CC0, see models/props/CREDITS.json): crates, iron
// barrels, a barrel stove and a tool chest by the forge, a barrel stack in the
// forge yard, and industrial lamps hung from brackets along the shaft walls.
// Each model is drawn instanced, one draw per mesh however many copies stand.
// They sit at the district edges, clear of the centre lane, the story spots and
// the observation records, and have no colliders.
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { Materials } from './environment.js';
import { surfaceAt } from './topology.js';

type Place = [number, number, number, number?];   // x, z, yaw, scale

const PLACES: Record<string, Place[]> = {
  wooden_crate_02: [[20, -15.6, .2], [20.4, -15.2, 1.4, .9], [36, 15.6, -.3], [44, 16.8, .5], [66, 16.4, 1.2],
    [66.6, 15.6, .1, .85], [145, 17.4, .4], [171, -17.6, -.6], [171.5, -16.8, 1.0, .9]],
  Barrel_01: [[28, -15.8, 0], [12, 15.8, 1], [12.7, 15.2, 2], [68, -16, 0], [68.7, -15.3, 1], [41, -17.2, 2],
    [160, -18, .5], [160.7, -17.2, 0], [178, 17.4, 1]],
  barrel_stove: [[56.4, 10.2, .3], [49, -14.6, 1.2]],
  metal_tool_chest: [[50.8, 10.6, -1.57], [62, -15.4, 0]],
  wooden_barrels_01: [[60.5, 17.6, .1, .8]],
};
// lamps hang from short brackets on the shaft walls, alternating sides
const LAMPS: [number, number][] = [[142, -1], [154, 1], [166, -1], [178, 1]];

export async function loadProps(scene: THREE.Scene, materials: Materials) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const base = new URL('../models/props/', import.meta.url);
  const deck = (x: number, z: number) => surfaceAt(x, z) ?? surfaceAt(x, 0) ?? 0;
  const o = new THREE.Object3D();
  const placeModel = (root: THREE.Object3D, places: { x: number; y: number; z: number; yaw: number; scale: number }[]) => {
    root.updateMatrixWorld(true);
    root.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      const mesh = new THREE.InstancedMesh(node.geometry, node.material, places.length);
      places.forEach((p, i) => {
        o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.yaw, 0); o.scale.setScalar(p.scale);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix.clone().multiply(node.matrixWorld));
      });
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      scene.add(mesh);
    });
  };
  const jobs = Object.entries(PLACES).map(async ([name, places]) => {
    const gltf = await loader.loadAsync(new URL(`${name}.glb`, base).href);
    placeModel(gltf.scene, places.map(([x, z, yaw, scale = 1]) => ({ x, y: deck(x, z), z, yaw, scale })));
  });
  jobs.push((async () => {
    const gltf = await loader.loadAsync(new URL('hanging_industrial_lamp.glb', base).href);
    const brackets = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), materials.steel, LAMPS.length * 2);
    const glow = new THREE.InstancedMesh(new THREE.SphereGeometry(.13, 10, 6), materials.ember, LAMPS.length);
    const places = LAMPS.map(([x, side], i) => {
      const wall = side * 19.4, tip = side * 17.9;
      const y = deck(x, tip) + 5.2;
      brackets.setMatrixAt(i * 2, o.matrix.compose(new THREE.Vector3(x, y, (wall + tip) / 2), new THREE.Quaternion(), new THREE.Vector3(.14, .14, 1.6)));
      brackets.setMatrixAt(i * 2 + 1, o.matrix.compose(new THREE.Vector3(x, y - .5, wall), new THREE.Quaternion(), new THREE.Vector3(.18, 1.2, .18)));
      glow.setMatrixAt(i, o.matrix.compose(new THREE.Vector3(x, y - 1.25, tip), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)));
      return { x, y: y - .02, z: tip, yaw: 0, scale: 1 };
    });
    scene.add(brackets, glow);
    placeModel(gltf.scene, places);
  })());
  const results = await Promise.allSettled(jobs);
  const failed = results.filter(r => r.status === 'rejected');
  if (failed.length) console.warn(`Floor 084: ${failed.length} prop set(s) did not load; the floor plays without them.`);
}
