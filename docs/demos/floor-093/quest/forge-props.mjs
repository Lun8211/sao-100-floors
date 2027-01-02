// 第 3 章在鍛造區用到的小東西：爐邊那條小孩尺寸的毯子、暖管的風門、鐵砧上燒紅的鎖環、夾它的火鉗、揹在背上的礦簍。
import * as THREE from 'three';
import { fuse } from '../core/fuse.mjs';
import { limb, V } from '../core/build.mjs';
import { sin, cos, PI, mix, lehmer } from '../core/math.mjs';

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, ...o });
const add = (g, geometry, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const o = new THREE.Mesh(geometry, m);
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  g.add(o);
  return o;
};

/* ---------- 毯子：鋪在爐邊的地上，鋪得很平 ---------- */
// 小孩的尺寸。十二年沒有人蓋過；布蘭特睡在旁邊，不睡在上面（npcs/npc-blacksmith.md、npc-gardener.md）
export const BED = { w: 1.14, d: 0.76 };
export function buildBlanket() {
  const c = document.createElement('canvas'),
    g = c.getContext('2d'),
    rnd = lehmer(93);
  c.width = c.height = 128;
  g.fillStyle = '#968874';
  g.fillRect(0, 0, 128, 128);
  // 兩個方向的格紋：深的一道、淺的兩道。洗到褪色了
  for (const [at, wide, color] of [
    [16, 28, 'rgba(92, 50, 46, .6)'],
    [68, 8, 'rgba(52, 46, 52, .5)'],
    [92, 8, 'rgba(52, 46, 52, .5)'],
  ]) {
    g.fillStyle = color;
    g.fillRect(at, 0, wide, 128);
    g.fillRect(0, at, 128, wide);
  }
  // 粗羊毛的織紋
  for (let y = 0; y < 128; y += 2)
    for (let x = (y / 2) % 2; x < 128; x += 2) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(40, 28, 24, .16)' : 'rgba(255, 240, 220, .1)';
      g.fillRect(x, y, 1, 2);
    }
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const P = [],
    U = [],
    K = [],
    I = [],
    thick = 0.042,
    soft = 0.062, // 邊緣多寬慢慢鼓起來
    // 由邊緣往裡：先圓圓地鼓起來，中間是平的
    cuts = L => {
      const a = [0, 0.004, 0.014, 0.034, soft],
        n = Math.round(L / 0.06);
      return [
        ...a.map(x => x - L / 2),
        ...Array.from({ length: n - 1 }, (_, i) => mix(soft, L - soft, (i + 1) / n) - L / 2),
        ...a.map(x => L / 2 - x).reverse(),
      ];
    },
    puff = (x, L) => Math.sqrt(1 - (1 - Math.min(1, (L / 2 - Math.abs(x)) / soft)) ** 2),
    X = cuts(BED.w),
    Z = cuts(BED.d);
  for (const z of Z)
    for (const x of X) {
      const h = Math.min(puff(x, BED.w), puff(z, BED.d));
      P.push(x, 0.002 + thick * h + 0.0034 * h * (sin(x * 19 + z * 7) + sin(z * 23 - x * 5 + 2)), z);
      U.push(x * 2.4 + 0.24, z * 2.4 + 0.24);
      // 貼地的邊暗，看得出厚度；面上積了一點煤灰
      const s = mix(0.16, 1, h ** 2) * (0.9 + 0.1 * sin(x * 5.3 + 1) * sin(z * 6.1 + 2));
      K.push(s, s, s);
    }
  for (let j = 0; j < Z.length - 1; j++)
    for (let i = 0; i < X.length - 1; i++) {
      const q = j * X.length + i;
      I.push(q, q + X.length, q + 1, q + 1, q + X.length, q + X.length + 1);
    }
  // 兩頭的流蘇：一小束一小束，平平地貼在地上
  for (const s of [-1, 1])
    for (let i = 0; i < 30; i++) {
      const z = mix(-0.36, 0.36, i / 29) + (rnd() - 0.5) * 0.006,
        L = 0.062 + rnd() * 0.02,
        t = (rnd() - 0.5) * 0.03,
        q = P.length / 3,
        x = (s * BED.w) / 2;
      P.push(
        x - s * 0.02,
        0.026,
        z - 0.0075,
        x - s * 0.02,
        0.026,
        z + 0.0075,
        x + s * L,
        0.005,
        z + t + 0.006,
        x + s * L,
        0.005,
        z + t - 0.006,
      );
      for (let k = 0; k < 4; k++) (U.push(0.97, 0.03), K.push(...Array(3).fill(k < 2 ? 0.72 : 0.9)));
      I.push(...(s > 0 ? [q, q + 1, q + 2, q, q + 2, q + 3] : [q, q + 2, q + 1, q, q + 3, q + 2]));
    }
  const wool = mat('#ffffff', { map, roughness: 1, vertexColors: true }),
    cover = new THREE.BufferGeometry();
  cover.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  cover.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  cover.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
  cover.setIndex(I);
  cover.computeVertexNormals();
  const root = new THREE.Group();
  add(root, cover, wool);
  root.name = 'quest-blanket';
  return { root, dispose: () => (map.dispose(), wool.dispose()) };
}

/* ---------- 風門：管子上的一片鐵門，三道葉片，縫裡透出一線火光 ---------- */
// 面向 +z，中心在原點
export function buildVent({ env }) {
  const root = new THREE.Group(),
    steel = mat('#4a4d55', { metalness: 0.55, roughness: 0.62, envMap: env, envMapIntensity: 0.6 }),
    fresh = mat('#8a8d95', { metalness: 0.6, roughness: 0.5, envMap: env, envMapIntensity: 0.6 }), // 剛換過：比旁邊亮
    glow = new THREE.MeshBasicMaterial({ color: '#ff8a42' });
  add(root, new THREE.BoxGeometry(0.66, 0.78, 0.06), steel, 0, 0, 0);
  add(root, new THREE.BoxGeometry(0.5, 0.6, 0.03), fresh, 0, 0, 0.04);
  for (let i = -1; i <= 1; i++) {
    add(root, new THREE.BoxGeometry(0.42, 0.012, 0.012), glow, 0, i * 0.17 - 0.052, 0.056);
    add(root, new THREE.BoxGeometry(0.44, 0.12, 0.014), fresh, 0, i * 0.17 + 0.012, 0.074, 0.34);
  }
  for (const x of [-0.28, 0.28])
    for (const y of [-0.33, 0, 0.33]) add(root, new THREE.SphereGeometry(0.018, 7, 5), fresh, x, y, 0.036);
  // 旁邊的手輪
  add(root, new THREE.TorusGeometry(0.085, 0.012, 6, 16), steel, 0.44, 0.02, 0.09);
  add(root, new THREE.CylinderGeometry(0.014, 0.014, 0.12, 7), steel, 0.44, 0.02, 0.04, PI / 2);
  for (const a of [0, PI / 2]) add(root, new THREE.BoxGeometry(0.16, 0.014, 0.012), steel, 0.44, 0.02, 0.09, 0, 0, a);
  fuse(root);
  root.name = 'quest-vent';
  return { root, glow, dispose: () => (steel.dispose(), fresh.dispose(), glow.dispose()) };
}

/* ---------- 鎖環：heat 0（黑）～1（紅透） ---------- */
export function buildLink({ env }) {
  const m = mat('#4c4f57', { metalness: 0.7, roughness: 0.55, envMap: env, emissive: '#ff4a14', emissiveIntensity: 0 }),
    path = new THREE.CatmullRomCurve3(
      Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * PI * 2;
        return V(cos(a) * 0.062, sin(a) * 0.062 + Math.sign(sin(a)) * 0.062, 0);
      }),
      true,
    ),
    mesh = new THREE.Mesh(new THREE.TubeGeometry(path, 40, 0.0175, 8, true), m);
  mesh.name = 'quest-link';
  return {
    mesh,
    set heat(k) {
      // 暗紅 → 橘紅，不要亮到發白
      m.emissive.setRGB(1, 0.035 + 0.1 * k * k, 0.008);
      m.emissiveIntensity = 1.35 * k * k;
      m.color.setRGB(0.07 + 0.12 * k, 0.07, 0.075);
    },
    dispose: () => (mesh.geometry.dispose(), m.dispose()),
  };
}
// 火鉗：握的地方在原點，往 +y 伸出去夾著東西。TONGS 是握的地方到鉗口幾公尺
export const TONGS = 0.5;
export function buildTongs({ env }) {
  const root = new THREE.Group(),
    m = mat('#3d434d', { metalness: 0.75, roughness: 0.5, envMap: env });
  for (const s of [-1, 1])
    add(
      root,
      limb(
        [V(s * 0.017, -0.19, 0), V(s * 0.0105, 0, 0), V(0, 0.26, 0), V(s * -0.034, 0.37, 0), V(s * -0.014, TONGS + 0.02, 0)],
        0.0092,
        0.0082,
        16,
        6,
        3,
      ),
      m,
    );
  add(root, new THREE.CylinderGeometry(0.014, 0.014, 0.032, 8), m, 0, 0.26, 0, PI / 2);
  fuse(root);
  root.name = 'quest-tongs';
  return { root, dispose: () => m.dispose() };
}

/* ---------- 礦簍：藤編的深簍，兩條背帶。裡面的礦石採到才看得見 ---------- */
// 原點在靠背那一面的中央，開口朝 +y
export function buildBasket({ env }) {
  // 藤編的紋路：橫的篾一上一下穿過直的
  const c = document.createElement('canvas'),
    q = c.getContext('2d');
  c.width = c.height = 64;
  q.fillStyle = '#2e2419';
  q.fillRect(0, 0, 64, 64);
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++) {
      const over = (i + j) % 2;
      q.fillStyle = over ? '#8b7354' : '#6d5840';
      if (over) q.fillRect(i * 16 - 1, j * 16 + 2, 18, 12);
      else q.fillRect(i * 16 + 4, j * 16 - 1, 8, 18);
    }
  const weave = new THREE.CanvasTexture(c);
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
  weave.colorSpace = THREE.SRGBColorSpace;
  const root = new THREE.Group(),
    cane = mat('#c9bba6', { map: weave }),
    dark = mat('#3f3225'),
    ore = mat('#39404d', { metalness: 0.45, roughness: 0.42, envMap: env, emissive: '#2c7f8c', emissiveIntensity: 0.32 }),
    rnd = lehmer(77),
    N = 26,
    P = [],
    UV = [],
    I = [];
  // 簍身：底小口大，橫向一上一下的編紋
  const ROWS = 11;
  for (let j = 0; j <= ROWS; j++)
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * PI * 2,
        v = j / ROWS,
        r = 0.125 + 0.052 * v + ((i + j) % 2 ? 0.0055 : -0.0035);
      P.push(cos(a) * r * 1.06, -0.19 + 0.38 * v, -0.165 + sin(a) * r * 0.86);
      UV.push((i / N) * 7, v * 3);
    }
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i,
        d = a + N + 1;
      I.push(a, d, a + 1, a + 1, d, d + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  cane.side = THREE.DoubleSide;
  add(root, g, cane);
  add(root, new THREE.CircleGeometry(0.13, 18).scale(1.06, 0.86, 1), dark, 0, -0.186, -0.165, -PI / 2);
  for (const [y, r] of [
    [0.19, 0.178],
    [-0.185, 0.127],
  ])
    add(root, new THREE.TorusGeometry(r, 0.0105, 6, 26).scale(1.06, 0.86, 1), dark, 0, y, -0.165, PI / 2);
  for (const s of [-1, 1])
    add(
      root,
      limb(
        [
          V(s * 0.09, 0.15, -0.02),
          V(s * 0.105, 0.2, 0.09),
          V(s * 0.115, 0.1, 0.2),
          V(s * 0.12, -0.08, 0.14),
          V(s * 0.1, -0.14, -0.02),
        ],
        0.0135,
        0.0125,
        16,
        5,
        9,
      ),
      dark,
    );
  fuse(root);
  const lumps = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * PI * 2 * 2.4,
      r = i < 3 ? 0.035 : 0.095,
      o = add(
        root,
        new THREE.IcosahedronGeometry(0.045 + rnd() * 0.022, 0),
        ore,
        cos(a) * r,
        0.15 + rnd() * 0.05 + (i < 3 ? 0.035 : 0),
        -0.165 + sin(a) * r * 0.8,
        rnd() * 3,
        rnd() * 3,
      );
    o.visible = false;
    return o;
  });
  root.name = 'quest-basket';
  // n：採到幾塊（0～3），一塊礦脈敲下來是三顆
  root.fill = n => lumps.forEach((o, i) => (o.visible = i < n * 3));
  return { root, dispose: () => (weave.dispose(), cane.dispose(), dark.dispose(), ore.dispose()) };
}
