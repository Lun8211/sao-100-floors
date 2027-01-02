import { T, sin, cos, matte, random } from './kit.js';
import { alongGrain } from './bark.js';
// 板根沿地表外伸，基部隆起，末梢分叉。幹枝共用帶凹槽的漸細圓截面。
function buttress(seed) {
  const g = new T.CylinderGeometry(0.074, 0.47, 1, 10, 15, true),
    p = g.attributes.position;
  for (let j = 0; j < p.count; j++) {
    const t = p.getY(j) + 0.5,
      x = p.getX(j),
      z = p.getZ(j),
      rib = 1 + 0.087 * cos(2 * t + 7 * Math.atan2(x, z));
    p.setXYZ(
      j,
      x * rib + 0.41 * sin(6 * t + seed) * t + 0.17 * sin(4 * t),
      2.37 * (1 - t) ** 3 + 0.06 + 0.043 * sin(t * 11 + seed) + z * rib * (1.11 + 3 * (1 - t) ** 3),
      6 * t,
    );
  }
  g.computeVertexNormals();
  return alongGrain(g, 1, 0.45);
}
const roots = [0, 1, 2, 3].map(buttress),
  // 直線漸縮的枝幹只需首尾兩圈，保留八邊輪廓、端蓋與 UV。
  shaft = new T.CylinderGeometry(0.31, 1, 1, 8, 1);
export function limb(b, m, color, p, q, r) {
  const a = new T.Vector3(...p),
    v = new T.Vector3(...q).sub(a),
    h = v.length();
  const { x, y, z } = new T.Euler().setFromQuaternion(
    new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize()),
    'YXZ',
  );
  b.add(shaft, m, color, ...a.addScaledVector(v, h * 0.5).toArray(), r, h * 1.033, r, y, x, z);
}
// block 收到每一條根的形狀和位置，用來擋人。
export function spreadRoots(b, m, x, y, z, size, seed, block = null) {
  const add = (geo, mat, color, ...at) => {
    b.add(geo, mat, color, ...at);
    block?.(geo, ...at);
  };
  const rng = random(71 + seed);
  for (let j = 0; j < 11; j++) {
    const a = j * 2.4 + rng() * 0.38,
      d = size * (0.76 + 0.53 * rng());
    const px = x + sin(a) * size * 0.83,
      pz = z + cos(a) * size * 0.83;
    add(
      roots[j % 4],
      m,
      j % 3 ? 0x896345 : 0x706034,
      px,
      y - 0.16 * size,
      pz,
      size,
      size * (0.81 + rng() * 0.66),
      d,
      a,
      0.026 * rng(),
    );
    if (j % 2)
      add(
        roots[(j + 2) % 4],
        m,
        0x726639,
        px + sin(a) * d * 2.5,
        y - 0.03 * size,
        pz + cos(a) * d * 2.5,
        size * 0.46,
        size * 0.174,
        d * 0.57,
        a + 0.54,
      );
  }
}
// 一條葉軸上錯生兩列羽片。共用索引幾何，避免逐片建立物件。
function pinnae(seed) {
  const pos = [],
    idx = [],
    col = [];
  function vertex(x, y, z, c) {
    pos.push(x, y, z);
    col.push(0.59 * c, c, 0.25 * c);
    return pos.length / 3 - 1;
  }
  const center = (t) => 0.075 + 0.7 * sin(t * 2.28 + seed * 0.07) * (0.96 - 0.14 * t);
  for (let k = 0; k <= 16; k++) {
    const t = k / 16,
      x = 0.05 * sin(t * 5 + seed),
      y = center(t);
    const n = vertex(x - 0.009, y, t, 0.56);
    vertex(x + 0.009, y, t, 0.59);
    if (k) idx.push(n - 2, n, n - 1, n - 1, n, n + 1);
    if (!k) continue;
    for (let side of [-1, 1]) {
      const a = t + 0.016 * side,
        w = (0.021 + 0.148 * sin(Math.pow(t, 0.76) * 3.1)) * (1 + 0.11 * sin(24 * t + seed));
      const f = 0.24 + 0.49 * t + 0.098 * sin(k + seed);
      const u = vertex(x, y, a, f * 0.56);
      vertex(x + side * w * 0.53, y + 0.018, a + 0.007, f * 0.94);
      vertex(x + side * w * 0.48, y + 0.04, a + 0.04, f * 1.14);
      vertex(x + side * w * 0.46, y + 0.02, a + 0.081, f * 0.76);
      vertex(x + side * w, y - 0.035 + 0.037 * sin(t * 9 + seed), a + 0.108, f * 1.2);
      idx.push(u, u + 1, u + 2, u, u + 2, u + 3, u + 1, u + 4, u + 2, u + 2, u + 4, u + 3);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const fronds = [0, 1, 2].map(pinnae);
const fernLeaf = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.65 });
fernLeaf.onBeforeCompile = (s) => {
  s.fragmentShader = s.fragmentShader.replace(
    '#include <opaque_fragment>',
    `
 float scatter=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
 outgoingLight+=diffuseColor.rgb*(.078+.32*scatter)*vec3(1.46,1.,.4);
 #include <opaque_fragment>`,
  );
};
export function fern(b, x, y, z, size, seed) {
  for (let k = 0; k < 8; k++) {
    const a = seed + k * 2.4,
      s = size * (0.84 + 0.24 * sin(k + seed));
    b.add(
      fronds[k % 3],
      fernLeaf,
      [0xacc756, 0x638033, 0xcfd674, 0x6baa44][k % 4],
      x,
      y - 0.038,
      z,
      s,
      s * (1 + 0.28 * cos(k)),
      s,
      a,
      0.21 * sin(k + seed),
      0.28 * cos(a),
    );
  }
}
