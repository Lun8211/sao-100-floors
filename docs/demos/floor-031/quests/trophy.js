/**
 * The cup of the trial of swords: one half silver, one half black like the two crests of the citadel, two blades for handles. Our own design. ai_assisted: true
 * Metres; it stands on y = 0 and is 0.46 tall. One mesh with colours in its corners.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const SILVER = '#dfe6ec'; const BLACK = '#23272e'; const GOLD = '#d8a13a'; const STONE = '#3a3f47';
export function createTrophy() {
  const parts = [];
  const add = (geometry, colour, { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1] } = {}) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry; g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size)));
    const c = new THREE.Color(colour); const list = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < list.length; i += 3) c.toArray(list, i); g.setAttribute('color', new THREE.BufferAttribute(list, 3)); g.deleteAttribute('uv'); parts.push(g);
  };
  const turned = (points, from = 0, long = Math.PI * 2, n = 28) => new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(...p)), n, from, long);
  // foot: eight-sided stone with a gilt edge
  add(new THREE.CylinderGeometry(0.092, 0.105, 0.05, 8), STONE, { at: [0, 0.025, 0] }); add(new THREE.CylinderGeometry(0.096, 0.096, 0.008, 8), GOLD, { at: [0, 0.052, 0] });
  add(turned([[0.07, 0.055], [0.045, 0.072], [0.02, 0.09], [0.017, 0.13], [0.032, 0.142], [0.032, 0.152], [0.018, 0.162], [0.024, 0.18]]), GOLD);
  // bowl in two halves, outside and inside, and the seam between them
  const bowl = [[0.02, 0.18], [0.062, 0.2], [0.094, 0.25], [0.105, 0.31], [0.112, 0.385], [0.124, 0.41], [0.118, 0.412], [0.1, 0.39], [0.09, 0.31], [0.05, 0.23], [0, 0.215]];
  add(turned(bowl, 0, Math.PI, 18), SILVER); add(turned(bowl, Math.PI, Math.PI, 18), BLACK);
  add(new THREE.TorusGeometry(0.1235, 0.0055, 6, 40).rotateX(Math.PI / 2), GOLD, { at: [0, 0.41, 0] });
  for (const s of [-1, 1]) {
    // a crest in the metal of the other side: shield and blade
    add(new THREE.OctahedronGeometry(0.036), GOLD, { at: [0, 0.315, s * 0.103], size: [0.8, 1.35, 0.32] });
    for (const x of [-1, 1]) add(new THREE.OctahedronGeometry(0.02), x > 0 ? BLACK : SILVER, { at: [x * 0.045, 0.32, s * 0.096], turn: [0, x * s * 0.45, 0], size: [0.6, 1.8, 0.35] });
    // handle: a sword that points down, joined to the bowl above and below
    const side = s > 0 ? SILVER : BLACK; const x = s * 0.163;
    add(new THREE.CylinderGeometry(0.0125, 0.003, 0.2, 4), side, { at: [x, 0.27, 0], size: [1, 1, 0.55] });
    add(new THREE.BoxGeometry(0.062, 0.011, 0.02), GOLD, { at: [x, 0.375, 0] }); add(new THREE.CylinderGeometry(0.008, 0.008, 0.05, 6), BLACK, { at: [x, 0.405, 0] }); add(new THREE.OctahedronGeometry(0.014), GOLD, { at: [x, 0.438, 0] });
    add(new THREE.BoxGeometry(0.04, 0.009, 0.012), GOLD, { at: [s * 0.13, 0.375, 0] }); add(new THREE.BoxGeometry(0.075, 0.009, 0.012), GOLD, { at: [s * 0.128, 0.235, 0], turn: [0, 0, -s * 0.25] });
  }
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.3, envMapIntensity: 1.6, side: THREE.DoubleSide });
  // a little light of its own, brighter toward its edge, or it would be a black shape against the evening sky
  metal.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * 0.26 + (vColor.rgb * 0.5 + 0.04) * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0);'); };
  metal.customProgramCacheKey = () => 'floor31-trophy';
  const mesh = new THREE.Mesh(mergeGeometries(parts), metal);
  mesh.name = 'trial_trophy'; mesh.receiveShadow = true; return mesh;
}
