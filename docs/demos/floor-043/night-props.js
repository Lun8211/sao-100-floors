// 巡夜衛兵的提燈，和灰袍人影的斗篷。
import { T, Batch, group, iron, metal, round, sin, cos } from './kit.js';
import { brass } from './artisan.js';

const warm = new T.MeshBasicMaterial({ color: 0xffd48a }),
  halo = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    vertexShader: 'varying vec2 at;void main(){at=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 at;void main(){float k=max(0.,1.-length(at));gl_FragColor=vec4(vec3(1.,.66,.3)*k*k*.42,1.);}',
  });
// 四方提燈，掛在右手底下。燈火照在腳邊一小圈。
export function lantern(root, made) {
  made.updatePose?.({ time: 0 });
  Object.assign(made.bones.rightArm.rotation, { x: -0.42, z: -0.12 });
  made.bones.rightForeArm.rotation.x = -0.95;
  root.updateMatrixWorld(true);
  const hand = made.rightHandBone?.getWorldPosition(new T.Vector3()) ?? new T.Vector3(-0.3, 1.05, 0.34),
    at = group(root, 0, hand.x, hand.y - 0.03, hand.z + 0.02),
    b = new Batch();
  b.beam(metal, iron, [-0.05, -0.09, 0], [0, 0, 0], 0.009);
  b.beam(metal, iron, [0.05, -0.09, 0], [0, 0, 0], 0.009);
  for (const y of [-0.1, -0.3]) b.b(metal, brass, 0, y, 0, 0.14, 0.02, 0.14);
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.b(metal, iron, x * 0.06, -0.2, z * 0.06, 0.012, 0.2, 0.012);
  b.add(round, metal, brass, 0, -0.075, 0, 0.035, 0.04, 0.035);
  b.finish(at, false);
  const flame = new T.Mesh(new T.CylinderGeometry(0.035, 0.045, 0.15, 10), warm);
  flame.position.y = -0.2;
  at.add(flame);
  // 光圈不是身體的一部分，不必配影子。
  const pool = new T.Mesh(new T.PlaneGeometry(5.4, 5.4).rotateX(-Math.PI / 2), halo);
  pool.position.set(0, 0.035, 0.5);
  pool.userData.live = true;
  pool.renderOrder = 2;
  root.add(pool);
}
// 衣服染成灰的，外面再罩一件拖到小腿的斗篷。
export function robe(root, made) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const dye = (m) => {
      const c = m.clone();
      c.color?.setHex(0x6d6c70).multiplyScalar(0.75);
      return c;
    };
    o.material = Array.isArray(o.material) ? o.material.map(dye) : dye(o.material);
  });
  const cloth = new T.MeshStandardMaterial({ color: 0x5b5a60, roughness: 0.96, side: T.DoubleSide }),
    // 前面開一道縫，下襬不齊。
    n = 28,
    rows = [[1.52, 0.1], [1.45, 0.23], [1.2, 0.32], [0.8, 0.41], [0.34, 0.45]],
    pos = [],
    idx = [];
  rows.forEach(([y, r], j) => {
    for (let k = 0; k <= n; k++) {
      const a = 0.32 + (k / n) * (2 * Math.PI - 0.64),
        fold = j > 1 ? 0.022 * (j - 1) * sin(a * 9) : 0;
      pos.push((r + fold) * sin(a) * 1.08, y + (j === 4 ? 0.035 * sin(a * 5 + 1) : 0), (r + fold) * cos(a) - 0.02);
    }
  });
  for (let j = 0; j < rows.length - 1; j++) for (let k = 0; k < n; k++) {
    const a = j * (n + 1) + k,
      b = a + n + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  root.add(new T.Mesh(g, cloth));
  // 兜帽：蓋住頭頂和後腦，臉留在陰影裡。
  const hood = new T.Mesh(new T.SphereGeometry(0.185, 18, 12, 0.62, 2 * Math.PI - 1.24, 0, 2.2).rotateY(Math.PI / 2), cloth);
  hood.scale.set(0.96, 1.16, 1.08);
  hood.position.set(0, 1.62, 0);
  root.add(hood);
}
