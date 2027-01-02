/**
 * The free place to sleep (quests/lodging.js): a camp on the grass outside the south gate, for those who keep their money. ai_assisted: true
 * Units: metres; y = 0 is the grass; the fire is at the centre and the open end of the tent looks at it.
 */
import * as THREE from 'three';
import { log } from './outskirts.js';
import { rock } from './farm-models.js';
import { brazier, move } from '../architecture/stonework.js';

import { NIGHT_CAMP } from '../../quests/lodging.js';

export { NIGHT_CAMP };
/** Firelight on the grass while somebody sleeps here. Painted, not a lamp: one more lamp would mean new shaders for the whole town. */
export function createFireGlow() {
  const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: 'varying vec2 at; void main() { at = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 at; void main() { float k = max(0., 1. - length(at)); gl_FragColor = vec4(vec3(1., .46, .14) * k * k * .34, 1.); }' });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2), material); glow.position.set(NIGHT_CAMP.x, 0.03, NIGHT_CAMP.z); glow.name = 'camp_glow'; return glow;
}

/** Two-pole tent, ridge along z, open at +z. */
function tent(kit) {
  const [half, high, long] = [1.25, 1.75, 2.5]; const skin = (s) => {
    const position = []; const index = []; const n = 8; const m = 6;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const u = i / n; const v = j / m; const sag = Math.sin(u * Math.PI) * 0.09 * Math.sin(v * Math.PI) + Math.sin(u * Math.PI) * 0.07 * (1 - v); position.push(s * (v * half * (1 + v * 0.06) - sag * 0.4), high * (1 - v) - sag + 0.02, (u - 0.5) * long); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j; const b = a + m + 1; index.push(a, b, a + 1, b, b + 1, a + 1, a, a + 1, b, b, a + 1, b + 1); }   // both sides
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setIndex(index); const flat = g.toNonIndexed(); flat.computeVertexNormals();
    const p = flat.attributes.position; const uv = []; for (let i = 0; i < p.count; i++) uv.push(p.getZ(i) * 0.4, p.getY(i) * 0.4); flat.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return flat;
  };
  for (const s of [-1, 1]) kit.push('canvas', skin(s));
  const back = new THREE.Shape([[-half, 0], [half, 0], [0, high]].map((p) => new THREE.Vector2(...p))); kit.push('canvas', new THREE.ExtrudeGeometry(back, { depth: 0.02, bevelEnabled: false }), [0, 0, -long / 2]);
  for (const z of [-1, 1]) { kit.beam([0, 0, (z * long) / 2], [0, high + 0.16, (z * long) / 2], 0.06); kit.beam([0, high + 0.05, (z * long) / 2], [0, 0.02, z * (long / 2 + 1.05)], 0.018, 0.018, 'rope'); kit.beam([0, -0.05, z * (long / 2 + 1.02)], [0, 0.2, z * (long / 2 + 1.1)], 0.045); }
  for (const s of [-1, 1]) for (const z of [-0.95, 0, 0.95]) kit.beam([s * (half + 0.12), -0.05, z], [s * (half + 0.17), 0.16, z], 0.04);
}

export function nightCamp(kit) {
  kit.within(move(0.2, 0, -3.3), () => tent(kit));
  kit.within(move(1.15, 0, -1.35, 1.35), () => { // bedroll by the fire
    kit.box('canvas', [0.78, 0.09, 1.85], [0, 0.06, 0]); kit.box('cloth', [0.8, 0.04, 1.15], [0, 0.12, 0.3]); kit.push('canvas', new THREE.CylinderGeometry(0.13, 0.13, 0.62, 10).rotateZ(Math.PI / 2), [0, 0.16, -0.74]);
  });
  for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2; rock(kit, 0.13 + (i % 3) * 0.025, [Math.cos(a) * 0.62, 0.05, Math.sin(a) * 0.62]); }
  kit.push('soot', new THREE.CircleGeometry(0.6, 14).rotateX(-Math.PI / 2), [0, 0.03, 0]);
  brazier(kit, 0, -0.2, 0, { size: 0.62 });
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; kit.beam([Math.sin(a) * 0.72, 0, Math.cos(a) * 0.72], [Math.sin(a + 3.14) * 0.05, 1.5, Math.cos(a + 3.14) * 0.05], 0.045); }
  kit.beam([0, 1.44, 0], [0, 1.02, 0], 0.014, 0.014, 'iron');
  kit.push('iron', new THREE.LatheGeometry([[0, 0], [0.13, 0.02], [0.18, 0.12], [0.16, 0.22], [0.13, 0.26], [0.15, 0.28], [0, 0.26]].map((p) => new THREE.Vector2(...p)), 12), [0, 0.76, 0]);
  log(kit, 0.2, 1.7, [-1.75, 0.18, 0.25], 1.45); log(kit, 0.2, 1.5, [0.3, 0.18, 1.8], 0.15);
  kit.crate(2.25, 0, -2.2, 0.55, 0.4); kit.barrel(2.75, -2.9, 0.75);
  for (let i = 0; i < 7; i++) kit.push('timber', new THREE.CylinderGeometry(0.055, 0.065, 0.7, 7).rotateZ(Math.PI / 2), [-1.75 + (i % 4) * 0.02, 0.07 + Math.floor(i / 4) * 0.12, -1.55 + (i % 4) * 0.14 + (i > 3 ? 0.07 : 0)], [0, 0.1 * (i % 3), 0]);
  kit.beam([-1.5, 0, 1.75], [-1.5, 1.75, 1.75], 0.07); kit.beam([-1.55, 1.68, 1.75], [-1.05, 1.68, 1.75], 0.05); kit.lantern(-1.1, 1.36, 1.75);   // seen from the gate
}
