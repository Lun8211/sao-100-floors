// Grey boulders and gorse on the slopes. Moss and bushes come from Floor 1; the boulders follow
// its method with fewer triangles, because many can be in view at once.
import * as THREE from 'three';
import { mossy } from '../../floor-001/land.js?v=2';
import { toCreasedNormals, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { forest } from '../../floor-001/vegetation/forest.js';
import { groundAt, randomFrom, distanceTo, southPath, northPath, flockTrail, roll } from './land.js';
import { shadeUnder } from './ground.js';
import { skyLight } from './grass.js';
import { ON_THE_PATH, HALDEN_SEAT } from './map.js';

function boulder(seed, detail = 3) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-4);
  const random = randomFrom(seed), p = g.attributes.position, v = new THREE.Vector3();
  const cuts = Array.from({ length: 10 }, () => [new THREE.Vector3(random() - .5, random() * .9 - .25, random() - .5).normalize(), .60 + .26 * random()]);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (const [n, d] of cuts) { const over = v.dot(n) - d; if (over > 0) v.addScaledVector(n, -over * .94); }
    v.multiplyScalar(1 + .06 * roll(v.x * 3 + seed, v.y * 3 + v.z * 2));
    p.setXYZ(i, v.x * 1.3, v.y * .86, v.z * 1.05);
  }
  return toCreasedNormals(g, .5);
}

export function createStones(scene) {
  const random = randomFrom(77), stones = [], trails = [southPath, northPath, flockTrail];
  const clear = (x, z, gap) => trails.every(l => distanceTo(l, x, z) > gap);
  // Stones come in small families, as if a bigger one had split where it lay.
  for (let tries = 0; tries < 900 && stones.length < 150; tries++) {
    const x = -330 + 760 * random(), z = -330 + 960 * random(), r = Math.hypot(x, z);
    if (r < 66 || r > 640 || roll(x / 130 + 2, z / 130 + 8) < .12) continue;
    const big = .5 + 1.5 * random() ** 2.2;
    for (let i = 0, n = 1 + Math.floor(random() * 5); i < n; i++) {
      const a = random() * 6.283, d = i ? big * (1.1 + 1.6 * random()) : 0, size = i ? big * (.18 + .4 * random()) : big, X = x + d * Math.sin(a), Z = z + d * Math.cos(a);
      if (clear(X, Z, 2.6 + size * 1.4)) stones.push({ x: X, z: Z, size, turn: random() * 6.283, tip: (random() - .5) * .5 });
    }
  }
  // The flat one Halden sits on. It comes last, so that every other stone and bush stays where it was.
  const seat = { x: HALDEN_SEAT.at[0], z: -HALDEN_SEAT.at[1], facing: HALDEN_SEAT.facing, size: .43, kind: 1, lift: .08, tone: 1.02, way: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), HALDEN_SEAT.facing).multiply(new THREE.Quaternion(.5187, .5032, -.6912, .0011)) }; stones.push(seat);
  const material = mossy(new THREE.MeshStandardMaterial({ color: 0x8d8a84, roughness: .93 }), false), q = new THREE.Quaternion(), e = new THREE.Euler();
  // Close to you a boulder is drawn finely and casts a shadow. Farther off it is a simpler shape without one.
  const FINE = 150, SLACK = 6, sets = [], at = { x: Infinity, z: Infinity }; // metres
  for (let kind = 0; kind < 3; kind++) {
    const mine = stones.filter((s, i) => (s.kind ?? i % 3) === kind), geometry = boulder(11 + kind * 7), p = geometry.attributes.position, v = new THREE.Vector3();
    for (const s of mine) {
      s.matrix = new THREE.Matrix4().compose(new THREE.Vector3(s.x, groundAt(s.x, s.z) + s.size * (s.lift ?? .22), s.z), s.way ?? q.setFromEuler(e.set(s.tip, s.turn, s.tip * .7)), new THREE.Vector3().setScalar(s.size));
      if (s === seat) { s.top = -Infinity; for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k).applyMatrix4(s.matrix); if (Math.hypot(v.x - s.x, v.z - s.z) < .18) s.top = Math.max(s.top, v.y); } } // how high the seat is
      s.colour = new THREE.Color().setScalar(s.tone ?? .8 + .35 * random()); shadeUnder(s.x, s.z, s.size * 1.15);
    }
    const meshes = [geometry, boulder(11 + kind * 7, 1)].map((g, far) => { const mesh = new THREE.InstancedMesh(g, material, mine.length); mesh.setColorAt(0, mine[0].colour); mesh.castShadow = !far; mesh.receiveShadow = true; mesh.name = (far ? 'Far boulders ' : 'Boulders ') + kind; scene.add(mesh); return mesh; });
    sets.push({ mine, meshes });
  }
  function sortStones({ x, z }) {
    if (Math.hypot(x - at.x, z - at.z) < SLACK / 2) return; at.x = x; at.z = z;
    for (const { mine, meshes } of sets) {
      let changed = false; for (const s of mine) { const fine = Math.hypot(s.x - x, s.z - z) < FINE + (s.fine ? SLACK : 0); if (fine !== s.fine) { s.fine = fine; changed = true; } } if (!changed) continue;
      for (const mesh of meshes) mesh.count = 0; for (const s of mine) { const mesh = meshes[s.fine ? 0 : 1]; mesh.setMatrixAt(mesh.count, s.matrix); mesh.setColorAt(mesh.count++, s.colour); }
      for (const mesh of meshes) { mesh.visible = mesh.count > 0; if (mesh.visible) { mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true; mesh.computeBoundingSphere(); } }
    }
  }
  const bushes = forest(scene, false), planted = [];
  for (let tries = 0; tries < 700 && planted.length < 90; tries++) {
    const x = -300 + 700 * random(), z = -120 + 730 * random(), r = Math.hypot(x, z);
    if (r < 130 || r > 630 || roll(x / 95 - 6, z / 95 + 1) < .16 || !clear(x, z, 4.5) || Math.hypot(x - ON_THE_PATH[0], z + ON_THE_PATH[1]) < 12) continue;
    const size = .5 + .5 * random();
    bushes.plant(random() < .72 ? 'broom' : 'shrub', x, groundAt(x, z) - .05, z, size);
    planted.push({ x, z, size: size * .95 }); shadeUnder(x, z, size, .55);
  }
  return { seat, rocks: [...stones, ...planted], solid: stones.filter(s => s.size > .45 && s !== seat).map(s => ({ x: s.x, z: s.z, r: s.size * 1.05 })).concat(planted.map(p => ({ x: p.x, z: p.z, r: p.size }))), update(camera) {
      bushes.update(camera);
      sortStones(camera.position);
      scene.traverse(n => { // the same sky light the grass gets
        const mat = n.isInstancedMesh && /^(broom|shrub)-/.test(n.name) && n.material;
        if (mat && /LOD[123]$/.test(n.name)) n.castShadow = false; // too far off for a shadow to show
        if (!mat || mat.userData.lit) return;
        const before = mat.onBeforeCompile; mat.userData.lit = true; mat.needsUpdate = true;
        mat.onBeforeCompile = shader => { before.call(mat, shader); shader.uniforms.uAmbient = skyLight; shader.fragmentShader = 'uniform vec3 uAmbient;\n' + shader.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse+=uAmbient*BRDF_Lambert(diffuseColor.rgb);'); };
      });
    } };
}
