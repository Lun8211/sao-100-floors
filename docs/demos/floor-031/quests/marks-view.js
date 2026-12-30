/**
 * What one sees of quests/goals.js in the world: a gilt "!" or "?" over a head, and a small gilt stone while its owner walks. ai_assisted: true
 * Our own shapes: cut like a crystal, dark behind so that they stand out against sky and wall. One draw call each, no lights. Units: metres, seconds.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const LIGHT = new THREE.Vector3(-0.45, 0.75, 0.6).normalize(); const GOLD = [new THREE.Color('#8a4b0c'), new THREE.Color('#ffc23d'), new THREE.Color('#fff3c4')]; const DARK = new THREE.Color('#1d1408');
/** Facets of gold from their own direction, so that no lamp is needed. */
function gild(geometry) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry; g.computeVertexNormals(); const normal = g.attributes.normal; const colour = new Float32Array(normal.count * 3); const n = new THREE.Vector3(); const c = new THREE.Color();
  for (let i = 0; i < normal.count; i++) { const k = 0.5 + 0.5 * n.fromBufferAttribute(normal, i).dot(LIGHT); if (k < 0.62) c.lerpColors(GOLD[0], GOLD[1], k / 0.62); else c.lerpColors(GOLD[1], GOLD[2], (k - 0.62) / 0.38); c.toArray(colour, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(colour, 3)); g.deleteAttribute('uv'); g.deleteAttribute('normal'); return g;
}
/** The same shape a little larger, flat and dark, behind it. */
function behind(geometry) {
  const g = (geometry.index ? geometry.toNonIndexed() : geometry.clone()); g.computeVertexNormals(); const p = g.attributes.position; const smooth = new Map(); const n = new THREE.Vector3(); const key = (i) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
  for (let i = 0; i < p.count; i++) { n.fromBufferAttribute(g.attributes.normal, i); const k = key(i); if (!smooth.has(k)) smooth.set(k, new THREE.Vector3()); smooth.get(k).add(n); }
  for (let i = 0; i < p.count; i++) { n.copy(smooth.get(key(i))); n.z = 0; if (n.length() > 1e-3) n.normalize(); p.setXYZ(i, p.getX(i) + n.x * 0.035, p.getY(i) + n.y * 0.035, p.getZ(i) * 0.1 - 0.14); }
  const colour = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) DARK.toArray(colour, i * 3); g.setAttribute('color', new THREE.BufferAttribute(colour, 3)); g.deleteAttribute('uv'); g.deleteAttribute('normal'); return g;
}
const dot = () => new THREE.OctahedronGeometry(0.095).translate(0, 0.1, 0);
const SHAPES = {
  '!': () => [new THREE.LatheGeometry([[0, 0.28], [0.055, 0.31], [0.135, 0.84], [0.085, 0.95], [0, 1.02]].map((q) => new THREE.Vector2(...q)), 6), dot()],
  '?': () => {
    const line = new THREE.CatmullRomCurve3([[-0.2, 0.74], [-0.15, 0.9], [0.01, 0.97], [0.18, 0.89], [0.21, 0.73], [0.12, 0.6], [0.02, 0.5], [0, 0.31]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
    const tube = new THREE.TubeGeometry(line, 14, 0.072, 5); const caps = [[-0.2, 0.74], [0, 0.31]].map(([x, y]) => new THREE.OctahedronGeometry(0.074).translate(x, y, 0)); return [tube, ...caps, dot()];
  },
};
SHAPES.stone = () => [new THREE.OctahedronGeometry(0.2, 0).scale(0.8, 1.35, 0.6).translate(0, 0.3, 0)];   // "come along": small, and nothing to read while it moves
const draw = (sign) => mergeGeometries(SHAPES[sign]().flatMap((part) => [behind(part), gild(part)]));

const HIGH = 2.02;             // over the feet of a person
const SIZE = 0.44;             // metres tall; further away they keep the size they have at NEAR metres, up to MOST times as large
const NEAR = 9; const MOST = 4; const SEEN = 75;
export function createMarks(most = 4) {
  const group = new THREE.Group(); group.name = 'floor31_quest_marks';
  const shapes = { '!': draw('!'), '?': draw('?'), stone: draw('stone') }; const material = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false });
  const meshes = Array.from({ length: most }, () => { const m = new THREE.Mesh(shapes['!'], material); m.visible = false; m.renderOrder = 3; group.add(m); return m; });
  let time = 0; const gait = new Float32Array(most);   // 0 = its owner stands, 1 = walks
  return {
    group,
    /** `list`: [{ sign, head: { x, y, z }, walks }] of this place; over one who walks the mark neither floats nor turns, so that it seems fixed to him; `still`: the player wants little motion. */
    update(dt, list, camera, still = false) {
      if (!still) time += dt;
      meshes.forEach((mesh, i) => {
        const one = list[i]; if (!one) { mesh.visible = false; gait[i] = 0; return; }
        gait[i] = THREE.MathUtils.clamp(gait[i] + (one.walks ? dt : -dt) * 3.5, 0, 1); const rest = 1 - gait[i];
        const { head } = one; const far = Math.hypot(head.x - camera.position.x, head.y + HIGH - camera.position.y, head.z - camera.position.z); mesh.visible = far < SEEN; if (!mesh.visible) return;
        const size = SIZE * Math.min(MOST, Math.max(1, far / NEAR)); mesh.geometry = shapes[gait[i] > 0.5 ? 'stone' : one.sign]; mesh.scale.setScalar(size * Math.max(0.15, Math.abs(2 * gait[i] - 1)));   // one shrinks, the other grows
        mesh.position.set(head.x, head.y + HIGH + Math.sin(time * 2.2 + i) * 0.035 * rest, head.z);
        mesh.rotation.y = Math.atan2(camera.position.x - head.x, camera.position.z - head.z) + Math.sin(time * 1.1 + i * 2) * 0.3 * rest;
      });
    },
  };
}
