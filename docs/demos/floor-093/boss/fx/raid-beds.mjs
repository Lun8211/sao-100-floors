// 攻略組的人睡著時，從地上拱起來的樹根與花。人多，所以比玩家那一隊的（nest.mjs）簡單，全部一次畫完。平常最多十二個人，戰敗時全隊都睡著。
import * as THREE from 'three';
import { V, flower, limb, merge } from '../../core/build.mjs';
import { PI, cos, lehmer, max, min, mix, sin, smooth } from '../../core/math.mjs';
import { CFG } from '../rules/config.mjs';

const MOST = 48;
function shape() {
  const rnd = lehmer(911),
    rr = (a, b) => a + rnd() * (b - a),
    parts = [],
    bloom = (p, size, n) => {
      const d = V(p.x, 0.4, p.z).normalize(),
        g = flower(size);
      g.applyMatrix4(new THREE.Matrix4().compose(p.clone().addScaledVector(d, 0.05), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d), V(1, 1, 1)));
      parts.push({ g, c: ['#f3c2cf', '#efb6c6', '#f6d3dc'][n % 3] });
    };
  // 粗的六道從地面拱上來，在頭頂交纏；細的兩道橫著繞，把它們綁在一起
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + rr(-0.2, 0.2),
      turn = (i % 2 ? 1 : -1) * rr(0.7, 1.25),
      top = rr(1, 1.16),
      pts = [0, 0.1, 0.3, 0.55, 0.8, 1].map(k => {
        const r = mix(0.74, 0.1, smooth(k) ** 1.4) + 0.05 * sin(k * 9 + i),
          b = a + turn * k;
        return V(sin(b) * r, -0.06 + top * sin(k * PI * 0.52), cos(b) * r);
      });
    parts.push({ g: limb(pts, i % 3 ? 0.05 : 0.068, 0.018, 9, 5, i), c: ['#4b3a37', '#3b312b', '#5d4640'][i % 3] });
    for (const k of [1, 3, 4]) bloom(pts[k], rr(0.055, 0.085), i + k);
  }
  for (let i = 0; i < 2; i++) {
    const a = i * 2.4,
      pts = Array.from({ length: 7 }, (_, k) => {
        const b = a + (i ? -1 : 1) * k * 0.62,
          r = 0.7 - i * 0.1;
        return V(sin(b) * r, 0.26 + i * 0.26 + 0.07 * sin(k * 1.4), cos(b) * r);
      });
    parts.push({ g: limb(pts, 0.024, 0.01, 10, 4, i + 7), c: '#5d4640' });
    bloom(pts[5], 0.06, i);
  }
  return merge(parts);
}
export function createBeds({ root }) {
  const material = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, emissive: '#2a3f3e', emissiveIntensity: 0.4,
    }),
    mesh = new THREE.InstancedMesh(shape(), material, MOST),
    m4 = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    at = new THREE.Vector3(),
    size = new THREE.Vector3(),
    UP = new THREE.Vector3(0, 1, 0);
  mesh.name = 'raid-beds';
  mesh.count = 0;
  mesh.frustumCulled = false;
  root.add(mesh);
  return {
    update(dt, people, g) {
      let n = 0;
      for (const p of people) {
        // 醒來之後樹根縮回去
        p.nest = min(1, max(0, (p.nest ?? 0) + (p.down ? dt / 0.8 : -dt / 0.5)));
        if (p.nest <= 0.01 || n >= MOST) continue;
        const r = g.raid?.men[p.m.i],
          // 有人在割：一點一點矮下去
          left = r?.by && r.cut > 0 ? 1 - 0.45 * min(1, r.cut / CFG.raid.rescue.cut) : 1,
          k = smooth(p.nest);
        at.set(p.m.x, -1.3 * p.sink * p.sink, p.m.z);
        q.setFromAxisAngle(UP, p.m.i * 1.3);
        size.set(mix(1.3, 1, k), max(0.01, k * left), mix(1.3, 1, k));
        mesh.setMatrixAt(n++, m4.compose(at, q, size));
      }
      mesh.count = n;
      if (n) mesh.instanceMatrix.needsUpdate = true;
    },
    clear() {
      mesh.count = 0;
    },
    dispose() {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
