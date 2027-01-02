// 迷路森林的一區：地形、巨樹、樹冠、林下植被與地標。幾何全部程式產生，換區時只重填位置，不重建資源。
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mulberry32 } from './warp.js';

export const HALF = 24; // 一區 48 公尺見方
export const EXIT = 31; // 走到這條線就進入下一區
export const STEP = 0.45; // 這個高度以內的障礙直接跨過去
export const GAP = 4.2; // 出口半寬
// 老傑夫的攤位（只在入口）。solids：[左右, 前後, 半徑, 高]，以櫃台中心為準
export const STALL = {
  x: -7.4,
  z: 10.5,
  ry: 0.85,
  solids: [
    [-1.05, 0, 0.42, 1.05],
    [-0.35, 0, 0.42, 1.05],
    [0.35, 0, 0.42, 1.05],
    [1.05, 0, 0.42, 1.05],
    [0.1, -0.95, 0.4, 1.8],
    [-1.6, 0.8, 0.2, 2.4],
    [1.6, 0.75, 0.12, 2.4],
    [-1.6, -1.6, 0.12, 2.8],
    [1.6, -1.6, 0.12, 2.8],
    [2.55, -0.7, 0.45, 2.4],
    [3.2, -0.55, 0.45, 2.4],
    [3.8, -0.35, 0.45, 2.4],
  ],
};
const PBR = new URL('../floor-001/textures/pbr/', import.meta.url).href;
const WINTER = new URL('../../shared/winter-christmas-pack/props/', import.meta.url).href;
const TAU = Math.PI * 2;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;

export const LANDMARKS = ['倒木', '石環', '蕈圈', '水潭', '空心樹樁', '根拱門'];

// ---------- 可拼接的雜訊與貼圖 ----------
function tileNoise(seed, period) {
  const r = mulberry32(seed),
    g = Float32Array.from({ length: period * period }, r);
  return (x, y) => {
    const xi = Math.floor(x),
      yi = Math.floor(y),
      fx = x - xi,
      fy = y - yi;
    const u = fx * fx * (3 - 2 * fx),
      v = fy * fy * (3 - 2 * fy);
    const at = (a, b) => g[(((b % period) + period) % period) * period + (((a % period) + period) % period)];
    return mix(mix(at(xi, yi), at(xi + 1, yi), u), mix(at(xi, yi + 1), at(xi + 1, yi + 1), u), v);
  };
}
function fbm(seed, base, octaves) {
  const layers = Array.from({ length: octaves }, (_, i) => tileNoise(seed + i * 17, base << i));
  return (u, v) => {
    let s = 0,
      a = 0.5,
      n = 0;
    layers.forEach((f, i) => {
      const k = base << i;
      s += f(u * k, v * k) * a;
      n += a;
      a *= 0.5;
    });
    return s / n;
  };
}
function textureSet(size, height, color, bump, aniso) {
  const h = new Float32Array(size * size),
    rgb = new Uint8Array(size * size * 4),
    nor = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = height(x / size, y / size);
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4,
        c = color(at(x, y), x / size, y / size);
      rgb.set([c[0], c[1], c[2], 255], i);
      const dx = (at(x - 1, y) - at(x + 1, y)) * bump,
        dy = (at(x, y - 1) - at(x, y + 1)) * bump,
        l = Math.hypot(dx, dy, 1);
      nor.set([((dx / l) * 0.5 + 0.5) * 255, ((dy / l) * 0.5 + 0.5) * 255, ((1 / l) * 0.5 + 0.5) * 255, 255], i);
    }
  const make = (data, srgb) => {
    const t = new THREE.DataTexture(data, size, size);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = aniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { map: make(rgb, true), normalMap: make(nor, false) };
}
function canvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function leaf(g, x, y, len, wide, ang, fill) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(wide, len * 0.45, 0, len);
  g.quadraticCurveTo(-wide, len * 0.45, 0, 0);
  g.fill();
  g.restore();
}
const canopyTexture = () =>
  canvasTexture(1024, (g, S) => {
    const r = mulberry32(77);
    g.lineCap = 'round';
    for (let b = 0; b < 15; b++) {
      // 從中心散出的小枝，葉子沿枝生長
      let x = S / 2,
        y = S / 2,
        a = (b / 15) * TAU + r() * 0.3;
      const len = S * (0.3 + r() * 0.15);
      for (let k = 0; k < 26; k++) {
        const nx = x + (Math.cos(a) * len) / 26,
          ny = y + (Math.sin(a) * len) / 26;
        a += (r() - 0.5) * 0.22;
        g.strokeStyle = '#3a3324';
        g.lineWidth = 7 * (1 - k / 28);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(nx, ny);
        g.stroke();
        x = nx;
        y = ny;
        for (let q = 0; q < 6; q++)
          leaf(
            g,
            x + (r() - 0.5) * 34,
            y + (r() - 0.5) * 34,
            34 + r() * 34,
            11 + r() * 9,
            r() * TAU,
            `hsl(${82 + r() * 34} ${26 + r() * 20}% ${19 + r() * 21}%)`,
          );
      }
    }
  });
const fernTexture = () =>
  canvasTexture(512, (g, S) => {
    const r = mulberry32(5);
    g.strokeStyle = '#4c5a2c';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(S / 2, S);
    g.lineTo(S / 2, 12);
    g.stroke();
    for (let k = 0; k < 40; k++) {
      const t = k / 40,
        y = S - 20 - t * (S - 46),
        l = Math.sin(Math.PI * (0.14 + t * 0.84)) * S * 0.44;
      for (const side of [-1, 1])
        leaf(
          g,
          S / 2,
          y,
          l,
          10,
          side * (-Math.PI / 2 - 0.42),
          `hsl(${88 + r() * 16} ${30 + r() * 14}% ${23 + r() * 14}%)`,
        );
    }
  });

// ---------- 幾何 ----------
export function tube(points, radii, seg = 8, uvScale = 0.35) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))),
    rings = points.length * 5;
  const g = new THREE.TubeGeometry(curve, rings, 1, seg, false),
    pos = g.attributes.position,
    uv = g.attributes.uv,
    c = new THREE.Vector3(),
    len = curve.getLength();
  for (let i = 0; i <= rings; i++) {
    curve.getPointAt(i / rings, c);
    const f = (i / rings) * (radii.length - 1),
      k = Math.min(radii.length - 2, Math.floor(f)),
      rad = mix(radii[k], radii[k + 1], f - k);
    for (let j = 0; j <= seg; j++) {
      const n = i * (seg + 1) + j;
      pos.setXYZ(n, c.x + (pos.getX(n) - c.x) * rad, c.y + (pos.getY(n) - c.y) * rad, c.z + (pos.getZ(n) - c.z) * rad);
      uv.setXY(n, (j / seg) * 1.0, (i / rings) * len * uvScale);
    }
  }
  g.computeVertexNormals();
  return g;
}
function paintMoss(g, amount, seed) {
  // 近地面與朝上的樹皮長苔
  const n = tileNoise(seed, 32),
    p = g.attributes.position,
    nor = g.attributes.normal,
    col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i),
      k = clamp01(
        amount *
          (Math.exp(-Math.max(0, y) / 2.6) * 1.15 + Math.max(0, nor.getY(i)) * 0.6) *
          (0.35 + n(p.getX(i) * 1.7 + 9, y * 1.1 + p.getZ(i) * 1.7) * 1.2),
      );
    col.set([mix(1, 0.62, k), mix(1, 0.98, k), mix(1, 0.4, k)], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
function trunkGeometry(seed, radius, height) {
  const r = mulberry32(seed),
    seg = 36,
    rings = 30,
    pos = [],
    uv = [],
    idx = [],
    roots = 5 + Math.floor(r() * 3),
    phase = r() * TAU,
    lean = r() * TAU,
    bend = 0.5 + r() * 1.3;
  for (let i = 0; i <= rings; i++) {
    const t = i / rings,
      y = height * t * t * 0.75 + height * t * 0.25 - 0.5,
      up = Math.max(0, y);
    const cx = Math.cos(lean) * bend * Math.sin((up / height) * 2.4),
      cz = Math.sin(lean) * bend * Math.sin((up / height) * 2.4);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU,
        flare = Math.exp(-up / 1.5),
        ridge = Math.pow(Math.abs(Math.cos((a * roots) / 2 + phase)), 2.2);
      const rad =
        radius *
        (mix(1, 0.52, up / height) +
          flare * (0.25 + ridge * 1.15) +
          Math.sin(a * 9 + phase) * 0.025 +
          Math.sin(a * 4 + y * 0.35) * 0.05);
      pos.push(cx + Math.cos(a) * rad, y, cz + Math.sin(a) * rad);
      uv.push((j / seg) * Math.round(radius * 3), y * 0.22);
    }
  }
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j,
        b = a + seg + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const parts = [g];
  for (let k = 0; k < roots; k++) {
    // 沿板根往外爬的地表根
    let a = (-phase * 2) / roots + (k * TAU) / roots,
      x = Math.cos(a) * radius * 1.7,
      z = Math.sin(a) * radius * 1.7;
    const pts = [
      [x * 0.6, 0.75, z * 0.6],
      [x, 0.28, z],
    ];
    for (let q = 0; q < 4; q++) {
      a += (r() - 0.5) * 1.1;
      x += Math.cos(a) * radius * 0.95;
      z += Math.sin(a) * radius * 0.95;
      pts.push([x, 0.17 - q * 0.09 + r() * 0.08, z]);
    }
    parts.push(tube(pts, [radius * 0.36, radius * 0.27, radius * 0.18, radius * 0.12, radius * 0.07, 0.03]));
  }
  for (let k = 0; k < 6; k++) {
    // 高處的主枝，撐住樹冠
    const a = r() * TAU,
      y = height * (0.38 + r() * 0.42),
      l = 4.5 + r() * 4.5;
    parts.push(
      tube(
        [
          [Math.cos(a) * radius * 0.3, y, Math.sin(a) * radius * 0.3],
          [Math.cos(a) * l * 0.5, y + 0.9, Math.sin(a) * l * 0.5],
          [Math.cos(a + 0.3) * l, y + 2.6, Math.sin(a + 0.3) * l],
        ],
        [radius * 0.3, radius * 0.17, 0.05],
        7,
      ),
    );
  }
  const out = paintMoss(mergeGeometries(parts), 1, seed + 3);
  out.userData = { roots, phase };
  return out;
}
// 沒有路的那一側：互相纏住的樹根，高過跳躍高度，一看就知道過不去。
function rootWallGeometry(seed) {
  const r = mulberry32(seed),
    parts = [];
  for (let k = 0; k < 7; k++) {
    const y = 0.1 + k * 0.42,
      w = 0.34 - k * 0.022,
      p = r() * TAU,
      pts = [];
    for (let q = 0; q <= 6; q++)
      pts.push([-4.1 + (q * 8.2) / 6, y + Math.sin(q * 1.9 + p) * 0.34, Math.sin(q * 1.4 + p * 2) * 0.42]);
    parts.push(tube(pts, [w * 0.7, w, w * 0.85, w, w * 0.6], 8));
  }
  for (let k = 0; k < 6; k++) {
    const x = -3.3 + k * 1.3 + r() * 0.5,
      l = (r() - 0.5) * 2.2;
    parts.push(
      tube(
        [
          [x, -0.4, 0.5 - r()],
          [x + l * 0.3, 1.1, 0.35],
          [x + l * 0.8, 2.2, -0.2],
          [x + l, 3 + r() * 0.5, 0.1],
        ],
        [0.36, 0.25, 0.2, 0.06],
        7,
      ),
    );
  }
  return paintMoss(mergeGeometries(parts), 1, seed);
}
function rockGeometry(seed, sx = 1, sy = 1, sz = 1, detail = 3) {
  const raw = new THREE.IcosahedronGeometry(1, detail * 3);
  raw.deleteAttribute('uv');
  raw.deleteAttribute('normal');
  const g = mergeVertices(raw, 1e-4),
    p = g.attributes.position,
    n = tileNoise(seed, 16),
    uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
  g.setAttribute('uv', uv);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      k =
        0.66 +
        (n(x * 1.7 + z * 0.9 + 5, y * 1.7 - z * 0.8 + 5) * 0.7 + n(x * 4 - y + 9, z * 4 + y * 2 + 9) * 0.18) * 0.72;
    p.setXYZ(i, x * k * sx, y * k * sy, z * k * sz);
    uv.setXY(i, (x * sx + z * sz) * 0.012, (y * sy + z * 0.5) * 0.012);
  }
  g.computeVertexNormals();
  return paintMoss(g, 0.8, seed);
}
function mushroomGeometry() {
  const cap = new THREE.SphereGeometry(0.5, 18, 8, 0, TAU, 0, Math.PI * 0.52),
    stem = tube(
      [
        [0, -0.1, 0],
        [0.04, 0.35, 0.02],
        [0, 0.78, 0],
      ],
      [0.15, 0.09, 0.08],
      9,
    );
  cap.scale(1, 0.6, 1);
  cap.translate(0, 0.72, 0);
  const paint = (g, c) =>
    g.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => c).flat(), 3),
    );
  paint(cap, [0.62, 0.34, 0.2]);
  paint(stem, [0.86, 0.8, 0.66]);
  return mergeGeometries([cap, stem]);
}
function fernGeometry() {
  const parts = [];
  for (let k = 0; k < 8; k++) {
    const g = new THREE.PlaneGeometry(0.42, 1.25, 1, 5),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) + 0.625) / 1.25;
      p.setXYZ(i, p.getX(i), Math.sin(t * 2.05) * 0.62, 0.08 + t * 0.98);
    }
    g.rotateY((k / 8) * TAU + (k % 2) * 0.3);
    g.scale(1, 0.8 + (k % 3) * 0.18, 1);
    parts.push(g);
  }
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * 0.3, 1, n.getZ(i) * 0.3); // 葉片受光柔和
  return g;
}

// ---------- 森林 ----------
export async function createForest(renderer, scene, { patch } = {}) {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()),
    group = new THREE.Group();
  scene.add(group);
  const sway = { time: { value: 0 }, force: { value: 1 } };
  const windy = (m, amount) => {
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = sway.time;
      s.uniforms.uForce = sway.force;
      s.vertexShader =
        'uniform float uTime; uniform float uForce;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 wo = instanceMatrix[3].xyz; float wh = ${amount.toFixed(3)} * uForce * (uv.y + .15);
          transformed.x += sin(uTime * 1.3 + wo.x * .7 + wo.z * .4) * wh; transformed.z += cos(uTime * 1.07 + wo.z * .8) * wh;
        #endif`,
        );
    };
    m.customProgramCacheKey = () => `f035-wind-${amount}`;
    return m;
  };
  const barkCrack = tileNoise(12, 16),
    barkFine = fbm(31, 8, 4),
    warpN = fbm(8, 4, 3);
  const bark = textureSet(
    512,
    (u, v) => {
      const c = Math.abs(barkCrack((u + (warpN(u, v) - 0.5) * 0.16) * 16, v * 4) * 2 - 1);
      return Math.pow(c, 0.55) * 0.72 + barkFine(u, v) * 0.28;
    },
    (h, u, v) => {
      const k = 0.4 + h * 0.85,
        t = barkFine(v, u);
      return [mix(88, 112, t) * k, mix(74, 92, t) * k, mix(58, 70, t) * k];
    },
    5,
    aniso,
  );
  const soilA = fbm(91, 6, 5),
    soilB = fbm(47, 24, 3);
  const soil = textureSet(
    512,
    (u, v) => soilA(u, v) * 0.55 + Math.pow(soilB(u, v), 2) * 0.6,
    (h, u, v) => {
      const k = 0.52 + h * 0.75,
        t = soilB(v, u);
      return [mix(206, 236, t) * k, mix(212, 224, t) * k, mix(186, 206, t) * k];
    },
    5,
    aniso,
  );
  soil.map.repeat.set(58, 58);
  soil.normalMap.repeat.set(58, 58);
  const tl = new THREE.TextureLoader(),
    load = (n, srgb) => {
      const t = tl.load(PBR + n);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = aniso;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };

  const M = {
    bark: new THREE.MeshStandardMaterial({ ...bark, vertexColors: true, roughness: 0.94, side: THREE.DoubleSide }),
    soil: new THREE.MeshStandardMaterial({ ...soil, vertexColors: true, roughness: 0.97 }),
    snow: new THREE.MeshStandardMaterial({
      vertexColors: true,
      normalMap: soil.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      color: '#dfe6ec',
      roughness: 0.82,
    }),
    leaf: windy(
      new THREE.MeshStandardMaterial({ map: canopyTexture(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.8 }),
      0.16,
    ),
    fern: windy(
      new THREE.MeshStandardMaterial({ map: fernTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 }),
      0.05,
    ),
    rock: new THREE.MeshStandardMaterial({
      map: soil.map,
      normalMap: soil.normalMap,
      vertexColors: true,
      roughness: 0.95,
      color: '#8f918a',
    }),
    oak: new THREE.MeshStandardMaterial({
      map: load('oak_wood_diff.webp', true),
      normalMap: load('oak_wood_nor.webp'),
      roughness: 0.85,
      color: '#a3b48c',
    }),
    shroom: new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.6,
      emissive: '#5fae8f',
      emissiveIntensity: 0,
    }),
    glow: new THREE.MeshStandardMaterial({
      color: '#4c6b4d',
      roughness: 0.9,
      emissive: '#57b894',
      emissiveIntensity: 0,
    }),
    water: new THREE.MeshStandardMaterial({
      color: '#16201c',
      roughness: 0.06,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88,
    }),
    lamp: new THREE.MeshStandardMaterial({ color: '#e8b36a', emissive: '#ff9d3c', emissiveIntensity: 2.2 }),
  };
  if (patch) for (const k of ['leaf', 'fern']) patch(M[k]);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(150, 150, 110, 110).rotateX(-Math.PI / 2), M.soil);
  ground.receiveShadow = true;
  ground.geometry.setAttribute(
    'color',
    new THREE.BufferAttribute(new Float32Array(ground.geometry.attributes.position.count * 3), 3),
  );
  group.add(ground);
  // 遠景樹林：擋住天幕外緣，森林裡看不到地平線。
  const farTex = canvasTexture(1024, (g, S) => {
    const r = mulberry32(21);
    g.fillStyle = '#1a1e16';
    g.fillRect(0, S * 0.3, S, S * 0.7);
    for (let k = 0; k < 70; k++) {
      const x = r() * S,
        w = 12 + r() * 26,
        c = 34 + r() * 26;
      g.fillStyle = `rgb(${c * 1.1},${c},${c * 0.82})`;
      for (const o of [-S, 0, S]) {
        g.beginPath();
        g.moveTo(x + o - w * 0.9, S);
        g.lineTo(x + o - w * 0.4, S * 0.7);
        g.lineTo(x + o - w * 0.3, 60);
        g.lineTo(x + o + w * 0.3, 60);
        g.lineTo(x + o + w * 0.4, S * 0.7);
        g.lineTo(x + o + w * 0.9, S);
        g.fill();
      }
    }
    g.fillStyle = '#23291b';
    g.fillRect(0, S * 0.8, S, S * 0.2);
    for (let k = 0; k < 2600; k++) {
      const y = r() * r() * S * 0.62,
        x = r() * S,
        c = `hsl(${86 + r() * 26} 24% ${13 + r() * 13}%)`;
      for (const o of [-S, 0, S]) leaf(g, x + o, y, 34 + r() * 40, 22, r() * TAU, c);
    }
  });
  farTex.wrapS = THREE.RepeatWrapping;
  farTex.repeat.set(9, 1);
  const farWall = new THREE.Mesh(
    new THREE.CylinderGeometry(70, 70, 46, 48, 1, true),
    new THREE.MeshStandardMaterial({ map: farTex, alphaTest: 0.4, side: THREE.BackSide, roughness: 1 }),
  );
  farWall.position.y = 21.5;
  group.add(farWall);
  const inst = (g, m, n, cast = true, receive = true) => {
    const o = new THREE.InstancedMesh(g, m, n);
    o.castShadow = cast;
    o.receiveShadow = receive;
    o.frustumCulled = false;
    o.count = 0;
    group.add(o);
    return o;
  };
  const TRUNK_R = [1.0, 1.25, 1.5, 0.85];
  const trunks = TRUNK_R.map((rad, i) => inst(trunkGeometry(i * 13 + 2, rad, 31 + i * 1.6), M.bark, 60));
  const walls = inst(rootWallGeometry(77), M.bark, 44);
  const card = new THREE.PlaneGeometry(1, 1),
    leaves = inst(card, M.leaf, 1500),
    ferns = inst(fernGeometry(), M.fern, 420, false);
  const rocks = [0, 1, 2].map((i) => inst(rockGeometry(i * 7 + 4, 1, 0.7, 1.2), M.rock, 24));
  const shrooms = inst(mushroomGeometry(), M.shroom, 90),
    glow = inst(new THREE.SphereGeometry(1, 8, 5), M.glow, 160, false);
  const special = new THREE.Group();
  group.add(special);

  const gltf = new GLTFLoader(),
    winter = {};
  await Promise.all(
    ['alpine_pine_old', 'snowbank_a', 'snowbank_b', 'snowbank_c', 'snowbank_d'].map(async (n) => {
      winter[n] = (await gltf.loadAsync(`${WINTER}f090_${n}.glb`)).scene;
      winter[n].traverse((o) => {
        if (o.isMesh) {
          o.castShadow = o.receiveShadow = true;
          o.material.envMapIntensity = 0.9;
        }
      });
    }),
  );

  const area = { index: -1, seed: 0, colliders: [], height: () => 0, landmark: '' },
    dummy = new THREE.Object3D(),
    tint = new THREE.Color();
  const put = (mesh, x, y, z, s, ry = 0, rx = 0, rz = 0, color) => {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz, 'YXZ');
    Array.isArray(s) ? dummy.scale.set(...s) : dummy.scale.setScalar(s);
    dummy.updateMatrix();
    mesh.setMatrixAt(mesh.count, dummy.matrix);
    mesh.setColorAt(mesh.count, color || tint.set('#ffffff'));
    mesh.count++;
  };
  const own = (geometry, material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    m.userData.own = true;
    special.add(m);
    return m;
  };

  // open：四個方向有沒有出口；shuffle：換位次數，讓外圍樹影跟著改變。
  function build({ index, seed, landmark, open, shuffle = 0, kind = '', snow = false }) {
    const r = mulberry32(seed * 977 + 13),
      edge = mulberry32(seed * 977 + 13 + shuffle * 7919),
      n = tileNoise(seed + 40, 64);
    for (const o of [...special.children]) {
      if (o.userData.own) o.geometry.dispose();
      special.remove(o);
    }
    for (const m of [...trunks, walls, leaves, ferns, ...rocks, shrooms, glow]) m.count = 0;
    const colliders = [],
      bendX = (r() - 0.5) * 7,
      bendZ = (r() - 0.5) * 7;
    const calm = (x, z) => 1 - smooth(20, 28, Math.max(Math.abs(x), Math.abs(z)));
    const pathAt = (x, z) => {
      // 0 是小徑中央，1 以上是林地
      const c = calm(x, z),
        wob = (t) => Math.sin(t * 0.17 + bendX) * 2.4 * c;
      let d = Infinity;
      if ((open.N && z < 3) || (open.S && z > -3))
        d = Math.min(d, Math.abs(x - wob(z)) + Math.max(0, open.N ? -99 : -z - 3));
      if ((open.E && x > -3) || (open.W && x < 3)) d = Math.min(d, Math.abs(z - Math.sin(x * 0.17 + bendZ) * 2.4 * c));
      return d / 2.1;
    };
    const pond = kind ? '' : landmark === '水潭';
    const stall = kind === 'entrance',
      level = 0.05;
    const height = (x, z) => {
      const c = calm(x, z),
        p = smooth(0.5, 2.6, pathAt(x, z));
      let h =
        ((n(x * 0.11 + 30, z * 0.11 + 30) - 0.5) * 1.5 + (n(x * 0.4 + 9, z * 0.4 + 9) - 0.5) * 0.28) *
        c *
        (0.25 + p * 0.75);
      if (pond) h -= (1 - smooth(3.5, 7.5, Math.hypot(x - 1, z + 1))) * 0.75;
      if (stall) h = mix(level, h, smooth(3.2, 6, Math.hypot(x - STALL.x, z - STALL.z))); // 攤位底下整平
      if (kind === 'goal') h += (1 - smooth(4, 13, Math.hypot(x, z + 6))) * 0.9;
      return h;
    };
    const pos = ground.geometry.attributes.position,
      col = ground.geometry.attributes.color,
      moss = new THREE.Color(),
      dirt = new THREE.Color('#5b4a36'),
      leafy = new THREE.Color('#66643a'),
      green = new THREE.Color('#44562c');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i),
        k = n(x * 0.23 + 20, z * 0.23 + 20);
      pos.setY(i, height(x, z));
      moss
        .copy(leafy)
        .lerp(green, smooth(0.25, 0.7, k))
        .lerp(dirt, 1 - smooth(0.55, 1.5, pathAt(x, z) + (k - 0.5) * 0.7));
      if (snow) moss.setScalar(1 - 0.88 * smooth(29, 46, Math.max(Math.abs(x), Math.abs(z))));
      col.setXYZ(i, moss.r, moss.g, moss.b);
    }
    pos.needsUpdate = col.needsUpdate = true;
    ground.geometry.computeVertexNormals();
    ground.geometry.computeBoundingSphere();
    ground.material = snow ? M.snow : M.soil;

    const spots = [],
      far = (x, z, d) => spots.every((q) => (q[0] - x) ** 2 + (q[1] - z) ** 2 > (d + q[2]) ** 2);
    const tree = (x, z, rnd, solid = true) => {
      const v = Math.floor(rnd() * 4),
        s = 0.85 + rnd() * 0.5,
        y = height(x, z) - 0.12,
        ry = rnd() * TAU;
      put(trunks[v], x, y, z, s, ry, 0, 0, tint.setHSL(0.09, 0.08, 0.78 + rnd() * 0.2));
      spots.push([x, z, TRUNK_R[v] * s * 1.7]);
      if (solid)
        colliders.push({
          x,
          z,
          r: TRUNK_R[v] * s * 1.2,
          h: 30,
          trunk: { R: TRUNK_R[v] * s, s, ry, y, ...trunks[v].geometry.userData },
        });
      for (let k = 0; k < 15; k++) {
        const a = rnd() * TAU,
          d = 1.5 + rnd() * 7.5,
          cy = y + 13 + rnd() * 15 - d * 0.25,
          size = 5 + rnd() * 4.5;
        put(
          leaves,
          x + Math.cos(a) * d,
          cy,
          z + Math.sin(a) * d,
          size,
          rnd() * TAU,
          (rnd() - 0.5) * 2.4,
          rnd() * 0.6,
          tint.setHSL(0.24 + rnd() * 0.05, 0.2, snow ? 0.72 : 0.6 + rnd() * 0.3),
        );
      }
    };
    // 外圍：貼著邊界密排，只留開著的出口；再往外一圈當遠景。
    const sides = [
      ['N', 0, -1],
      ['E', 1, 0],
      ['S', 0, 1],
      ['W', -1, 0],
    ];
    for (const [d, sx, sz] of sides)
      if (!open[d])
        for (let t = -28; t <= 28; t += 7)
          put(
            walls,
            sx ? sx * (HALF + 0.3) : t,
            height(sx ? sx * HALF : t, sz ? sz * HALF : t) - 0.1,
            sz ? sz * (HALF + 0.3) : t,
            [1, 0.95 + edge() * 0.2, 1],
            (sx ? Math.PI / 2 : 0) + (edge() < 0.5 ? Math.PI : 0),
          );
    for (const [d, sx, sz] of sides)
      for (let t = -26; t <= 26.1; t += open[d] ? 5.2 : 4.3) {
        const j = t + (edge() - 0.5) * (open[d] ? 0.8 : 1.5);
        if (open[d] && Math.abs(j) < GAP + 1.9) continue;
        const out = HALF + 1.4 + edge() * 1.6;
        tree(sx ? sx * out : j, sz ? sz * out : j, edge);
      }
    for (const [d, sx, sz] of sides)
      if (open[d])
        for (const side of [-1, 1])
          for (const out of [30.5, 36.5]) {
            const w = side * (GAP + 2.7 + edge() * 1.6);
            tree(sx ? sx * out : w, sz ? sz * out : w, edge);
          }
    for (let k = 0; k < 26; k++) {
      const a = edge() * TAU,
        d = 37 + edge() * 24,
        x = Math.cos(a) * d,
        z = Math.sin(a) * d;
      if (Math.min(Math.abs(x), Math.abs(z)) > 5 && far(x, z, 2)) tree(x, z, edge, false);
    }

    if (stall) {
      const c = Math.cos(STALL.ry),
        s = Math.sin(STALL.ry);
      for (const [a, b, q, h] of STALL.solids)
        colliders.push({ x: STALL.x + a * c + b * s, z: STALL.z - a * s + b * c, r: q, h });
      spots.push([STALL.x, STALL.z, 4.6]);
    }
    const clear = kind === 'goal' ? 15 : 7.5,
      light = [];
    area.lamps = light;
    if (kind === 'goal') {
      const t = winter.alpine_pine_old.clone();
      t.scale.set(44, 46, 44);
      t.position.set(0, height(0, -6) - 0.6, -6);
      t.rotation.set(0.05, 0.6, -0.09);
      special.add(t);
      colliders.push({ x: 0, z: -6, r: 2.6, h: 40 });
      spots.push([0, -6, 6]);
      if (snow)
        for (let k = 0; k < 12; k++) {
          const a = r() * TAU,
            d = 9 + r() * 12,
            x = Math.cos(a) * d,
            z = Math.sin(a) * d;
          if (pathAt(x, z) < 1.8) continue;
          const b = winter['snowbank_' + 'abcd'[k % 4]].clone();
          b.position.set(x, height(x, z) - 0.05, z);
          b.rotation.y = r() * TAU;
          b.scale.setScalar(0.8 + r() * 0.6);
          special.add(b);
        }
    } else if (kind === 'entrance') {
      const g = height(3.6, 17);
      own(new THREE.BoxGeometry(0.2, 2.7, 0.2), M.oak, 3.6, g + 1.2, 17);
      const board = own(new THREE.BoxGeometry(1.9, 0.5, 0.09), M.oak, 3.6, g + 2.1, 17.13);
      board.rotation.z = 0.04;
      for (const x of [-GAP + 0.6, GAP - 0.6]) {
        const y = height(x, 22);
        own(new THREE.CylinderGeometry(0.17, 0.24, 4.6, 9), M.oak, x, y + 2, 22);
        own(new THREE.OctahedronGeometry(0.2, 1), M.lamp, x * 0.86, y + 3.3, 21.8);
        light.push([x * 0.86, y + 3.2, 21.6]);
        colliders.push({ x, z: 22, r: 0.35, h: 4 });
      }
      own(
        tube(
          [
            [-GAP - 0.4, 4.1, 22],
            [0, 4.8, 22],
            [GAP + 0.4, 4.1, 22],
          ],
          [0.17, 0.2, 0.17],
        ),
        M.oak,
      );
      colliders.push({ x: 3.6, z: 17, r: 0.35, h: 2.5 });
    } else if (landmark === '倒木') {
      const a = r() * Math.PI,
        g = trunkGeometry(seed + 90, 0.95, 17);
      g.rotateZ(Math.PI / 2 - 0.03);
      g.rotateY(a);
      const cx = 6 * Math.cos(-a),
        cz = 6 * Math.sin(-a) + 6;
      const log = own(g, M.bark, cx, 0, cz);
      // 倒木是彎的：逐圈取樹幹真正的中心與頂端當碰撞，看得到的木頭才會擋路。
      const p = g.attributes.position,
        rings = [];
      let last = null,
        tall = -Infinity;
      for (let ring = 2; ring <= 30; ring++) {
        let x = 0,
          z = 0,
          top = -Infinity,
          bottom = Infinity;
        for (let q = 0; q < 36; q++) {
          const v = ring * 37 + q;
          x += p.getX(v) / 36;
          z += p.getZ(v) / 36;
          top = Math.max(top, p.getY(v));
          bottom = Math.min(bottom, p.getY(v));
        }
        if (last && ring < 30 && Math.hypot(x - last[0], z - last[1]) < 0.8) continue;
        last = [x, z];
        const rad = Math.min(1.7, (top - bottom) / 2),
          wx = cx + x,
          wz = cz + z;
        rings.push({ x: wx, z: wz, r: rad * 0.95, h: 0, top: top - 0.06 });
        spots.push([wx, wz, 1.3]);
        if (ring > 9) tall = Math.max(tall, top - height(wx, wz));
      }
      log.position.y = 1.7 - tall; // 樹幹最高處離地 1.7 公尺，任何一根都跳得過
      for (const c of rings) {
        c.top += log.position.y;
        colliders.push(c);
      }
    } else if (landmark === '石環') {
      const c = 7 + Math.floor(r() * 3);
      for (let k = 0; k < c; k++) {
        const a = (k / c) * TAU + 0.35,
          h = 1.5 + r() * 1.6,
          x = Math.cos(a) * 6.2,
          z = Math.sin(a) * 6.2,
          m = own(rockGeometry(seed + k, 0.62, h, 0.42, 4), M.rock, x, height(x, z) + h * 0.55, z);
        m.rotation.set((r() - 0.5) * 0.25, -a, (r() - 0.5) * 0.3);
        colliders.push({ x, z, r: 0.75, h: 3 });
        spots.push([x, z, 1]);
      }
    } else if (landmark === '蕈圈') {
      for (let k = 0; k < 26; k++) {
        const a = (k / 26) * TAU,
          d = 5 + (r() - 0.5) * 1.1;
        put(
          shrooms,
          Math.cos(a) * d,
          height(Math.cos(a) * d, Math.sin(a) * d) - 0.03,
          Math.sin(a) * d,
          0.5 + r() * 1.3,
          r() * TAU,
          (r() - 0.5) * 0.3,
        );
      }
    } else if (landmark === '水潭') {
      const w = own(new THREE.CircleGeometry(7.4, 48).rotateX(-Math.PI / 2), M.water, 1, height(1, -1) + 0.5, -1);
      w.castShadow = false;
    } else if (landmark === '空心樹樁') {
      const pts = [
          [2.5, -0.4],
          [2.15, 0.5],
          [1.95, 1.7],
          [1.9, 2.5],
          [1.55, 2.6],
          [1.45, 1.6],
          [1.4, 0.1],
          [0, 0.05],
        ].map((p) => new THREE.Vector2(...p)),
        g = new THREE.LatheGeometry(pts, 40),
        p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const a = Math.atan2(p.getZ(i), p.getX(i)),
          k = 1 + Math.sin(a * 7) * 0.05 + Math.max(0, 1 - p.getY(i)) * 0.16 * Math.abs(Math.cos(a * 3));
        p.setXYZ(
          i,
          p.getX(i) * k,
          p.getY(i) > 2.2 ? p.getY(i) + Math.sin(a * 5) * 0.28 + Math.sin(a * 11) * 0.12 : p.getY(i),
          p.getZ(i) * k,
        );
      }
      g.computeVertexNormals();
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 1.4);
      own(paintMoss(g, 0.9, seed), M.bark, 4.6, height(4.6, 4.6), 4.6);
      colliders.push({ x: 4.6, z: 4.6, r: 2.5, h: 2.7 });
      spots.push([4.6, 4.6, 3]);
    } else if (landmark === '根拱門') {
      for (const [w, h, z, k] of [
        [3.4, 4.6, 0, 0.55],
        [3.9, 3.7, 0.9, 0.36],
        [3, 5.2, -0.7, 0.3],
      ])
        own(
          paintMoss(
            tube(
              [
                [-w - 1.6, -0.5, z - 1],
                [-w, 1.6, z],
                [-w * 0.55, h * 0.9, z + 0.5],
                [w * 0.2, h, z - 0.2],
                [w * 0.8, h * 0.72, z],
                [w, 1.2, z + 0.4],
                [w + 1.7, -0.5, z + 1.2],
              ],
              [k * 0.6, k, k * 0.8, k * 0.75, k * 0.85, k, k * 0.5],
              11,
            ),
            0.9,
            seed,
          ),
          M.bark,
          0,
          0,
          -7,
        );
      for (const x of [-3.7, 3.7]) {
        colliders.push({ x, z: -7, r: 0.9, h: 2 });
        spots.push([x, -7, 1.4]);
      }
    }
    // 林間巨樹、岩石與植被，都避開小徑與地標。
    for (let k = 0, made = 0; k < 90 && made < (kind === 'goal' ? 3 : 8); k++) {
      const x = (r() - 0.5) * 40,
        z = (r() - 0.5) * 40;
      if (pathAt(x, z) > 2.3 && Math.hypot(x, z) > clear && far(x, z, 2.6)) {
        tree(x, z, r);
        made++;
      }
    }
    for (let k = 0; k < 34; k++) {
      const x = (r() - 0.5) * 50,
        z = (r() - 0.5) * 50,
        s = 0.25 + r() * r() * 1.1;
      if (pathAt(x, z) < 1.7 || !far(x, z, s)) continue;
      put(rocks[k % 3], x, height(x, z) + s * 0.12, z, s, r() * TAU);
      if (s > 0.6) colliders.push({ x, z, r: s, h: s * 0.82 });
    }
    const grown = stall ? spots.filter((q) => q[0] !== STALL.x) : spots;
    if (!snow) {
      for (let k = 0; k < 640; k++) {
        const x = (r() - 0.5) * 66,
          z = (r() - 0.5) * 66,
          p = pathAt(x, z);
        if (
          p < 1.25 ||
          n(x * 0.2 + 3, z * 0.2 + 3) < 0.36 ||
          (pond && Math.hypot(x - 1, z + 1) < 6.6) ||
          (stall && Math.hypot(x - STALL.x, z - STALL.z) < 4.4)
        )
          continue;
        put(
          ferns,
          x,
          height(x, z) - 0.04,
          z,
          0.55 + r() * 0.85,
          r() * TAU,
          0,
          0,
          tint.setHSL(0.25 + r() * 0.05, 0.25, 0.6 + r() * 0.35),
        );
      }
      for (let k = 0; k < 150; k++) {
        const q = grown[Math.floor(r() * grown.length)],
          a = r() * TAU,
          d = q[2] * (0.95 + r() * 0.6),
          x = q[0] + Math.cos(a) * d,
          z = q[1] + Math.sin(a) * d;
        put(glow, x, height(x, z), z, [0.05 + r() * 0.13, 0.035, 0.05 + r() * 0.13], r() * TAU);
      }
      for (let k = 0; k < 46; k++) {
        const q = grown[Math.floor(r() * grown.length)],
          a = r() * TAU,
          d = q[2] * (1 + r() * 0.35),
          x = q[0] + Math.cos(a) * d,
          z = q[1] + Math.sin(a) * d;
        if (pathAt(x, z) > 1.1) put(shrooms, x, height(x, z) - 0.02, z, 0.12 + r() * 0.25, r() * TAU);
      }
    }
    for (const m of [...trunks, walls, leaves, ferns, ...rocks, shrooms, glow]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    for (const c of colliders) c.top ??= height(c.x, c.z) + c.h;
    Object.assign(area, { index, seed, colliders, height, landmark, open, stall });
  }

  // 樹幹連同板根的真實形狀：某個方向、某個高度的半徑，和 trunkGeometry 用同一條公式。
  const swell = (t, dx, dz) =>
    0.25 + 1.15 * Math.pow(Math.abs(Math.cos(((Math.atan2(dz, dx) + t.ry) * t.roots) / 2 + t.phase)), 2.2);
  const girth = (t, dx, dz, y) => t.R * (1 + Math.exp(-Math.max(0, y - t.y) / t.s / 1.5) * swell(t, dx, dz));
  // 腳下能站的高度：地面、板根，或低於 STEP 的障礙物頂端（石頭、倒木可以踩上去）。
  function support(p) {
    let y = area.height(p.x, p.z);
    for (const c of area.colliders) {
      const dx = p.x - c.x,
        dz = p.z - c.z,
        d = Math.hypot(dx, dz);
      let top = c.top;
      if (c.trunk) {
        const t = c.trunk;
        if (d > t.R * 2.4 || d < t.R * 1.02) continue;
        const f = (d / t.R - 1) / swell(t, dx, dz);
        if (f >= 1) continue;
        top = t.y - Math.log(f) * 1.5 * t.s;
      } else if (d >= c.r + 0.1) continue;
      if (top > y && top <= p.y + STEP) y = top;
    }
    return y;
  }
  // 碰撞與四面邊界；回傳有沒有走出這一區。有路的那一側，樹與樹之間的空隙都能走。
  function resolve(p, radius = 0.38) {
    for (let pass = 0; pass < 3; pass++)
      for (const c of area.colliders) {
        if (c.top <= p.y + STEP) continue;
        const dx = p.x - c.x,
          dz = p.z - c.z,
          d = Math.hypot(dx, dz);
        if (d > c.r * 2.1 + radius || d < 1e-4) continue;
        const need = c.trunk ? girth(c.trunk, dx, dz, p.y + STEP) + radius * 0.6 : c.r + radius;
        if (d < need) {
          p.x = c.x + (dx / d) * need;
          p.z = c.z + (dz / d) * need;
        }
      }
    const o = area.open,
      lim = HALF - 0.8;
    if (!o.N) p.z = Math.max(-lim, p.z);
    if (!o.S) p.z = Math.min(lim, p.z);
    if (!o.W) p.x = Math.max(-lim, p.x);
    if (!o.E) p.x = Math.min(lim, p.x);
    if (p.z < -EXIT) return 'N';
    if (p.z > EXIT) return 'S';
    if (p.x > EXIT) return 'E';
    if (p.x < -EXIT) return 'W';
    return '';
  }
  function update(dt, { night, shake }) {
    sway.time.value += dt * (1 + shake * 5);
    sway.force.value += (1 + shake * 3.5 - sway.force.value) * Math.min(1, dt * 6);
    M.glow.emissiveIntensity = night * 0.9;
    M.shroom.emissiveIntensity = night * 0.5;
  }
  return { group, area, build, resolve, support, update, materials: M };
}
