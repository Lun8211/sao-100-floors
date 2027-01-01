// 山路兩側的繩欄：黑鋼短樁、兩道垂下來的粗繩，樁腳積著雪。立在走得到的邊界外（mountain-map.mjs 的 fenceLine），說明為什麼走不出去。
// 整條路三百多根，切成一段一段：不在畫面裡、離人太遠的整段不畫。
import * as THREE from 'three';
import { merge, instances } from '../core/build.mjs';
import { hash, hypot } from '../core/math.mjs';

const PIECE = 24, // 一段幾根樁
  FAR = 95; // 離人幾公尺以外不畫：樁只有十幾公分粗，再遠連一個像素都不到

// lines：每一條是一串 [x, z]；ground(x, z)：那裡的地面多高。回傳 update(p)，每格叫一次
export function ropeFence({ lines, ground, mats, env, put, low = false }) {
  const post = merge([
      { g: new THREE.CylinderGeometry(0.052, 0.075, 1.12, 5, 1, true).translate(0, 0.5, 0), c: '#2b3140' },
      { g: new THREE.ConeGeometry(0.085, 0.13, 5).translate(0, 1.12, 0), c: '#4d5870' },
      ...(low ? [] : [0.5, 0.9]).map(y => ({ g: new THREE.CylinderGeometry(0.075, 0.075, 0.045, 6).translate(0, y, 0), c: '#5b667e' })),
      { g: new THREE.ConeGeometry(0.3, 0.2, 7, 1, true).translate(0, 0.07, 0), c: '#aebcd2' },
    ]),
    // 一段繩子：長 1、中間往下垂，擺的時候照兩根樁的距離拉長
    rope = new THREE.CylinderGeometry(0.021, 0.021, 1, low ? 3 : 5, low ? 4 : 7, true).rotateZ(Math.PI / 2),
    v = rope.attributes.position,
    [X, Y, Z] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
    // 擋在鏡頭和主角中間時會透掉
    steel = mats.seeThrough(mats.std('#ffffff', { vertexColors: true, roughness: 0.72, envMap: env, envMapIntensity: 0.5 })),
    hemp = mats.seeThrough(mats.std('#8a7a63', { roughness: 1 })),
    parts = [];
  for (let i = 0; i < v.count; i++) v.setY(i, v.getY(i) - 0.11 * (1 - (2 * v.getX(i)) ** 2));
  rope.computeVertexNormals();
  const at = lines.map(line => line.map(([x, z], i) => [x, ground(x, z) - 0.04 + 0.05 * (hash(i, 3) - 0.5), z]));
  for (let from = 0; at.some(l => from < l.length); from += PIECE) {
    const posts = [],
      ropes = [];
    for (const line of at)
      for (let i = from; i < Math.min(line.length, from + PIECE); i++) {
        const [x, y, z] = line[i],
          b = line[i + 1];
        posts.push(
          new THREE.Matrix4()
            .makeRotationFromEuler(new THREE.Euler((hash(i, 1) - 0.5) * 0.14, hash(i, 5) * 6, (hash(i, 2) - 0.5) * 0.14))
            .setPosition(x, y, z),
        );
        if (!b || hypot(b[0] - x, b[2] - z) > 5) continue;
        for (const h of [0.52, 0.92]) {
          X.set(b[0] - x, b[1] - y, b[2] - z);
          Z.set(X.z, 0, -X.x).normalize();
          Y.copy(Z).cross(X).normalize();
          if (Y.y < 0) Y.negate();
          ropes.push(new THREE.Matrix4().makeBasis(X, Y, Z).setPosition((x + b[0]) / 2, (y + b[1]) / 2 + h, (z + b[2]) / 2));
        }
      }
    parts.push([put(instances(post, steel, posts, 'rope-posts')), put(instances(rope, hemp, ropes, 'ropes'))]);
  }
  return {
    parts,
    update(p) {
      for (const [a, b] of parts) {
        const { center: c, radius: r } = a.boundingSphere;
        a.visible = b.visible = hypot(c.x - p.x, c.z - p.z) < r + FAR;
      }
    },
  };
}
