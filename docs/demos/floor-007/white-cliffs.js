// white-cliffs.js — 西南岸白堊崖（多佛白崖式）：白面、水平燧石暗帶、崖頂綠草帽、崖腳碎石灘。
// 座標與高度的單一來源在本檔：map-sites.js 的 siteLand() 引用 cliffLand()，畫面與走路讀同一組數。
// 崖線西起主島西南角、東止鹽田西側，避開南灣港灣與古堡；西溪出口處留一缺口（懸谷），溪水在此入海。
// 效能：崖面／草帽／碎石灘合併成一張頂點色幾何（1 draw），落石 instanced（1 draw），共 2 draw calls。
// 燈塔、步道、觀景台、海蝕柱、潮池在 cliff-walk.js。

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

/** 崖頂邊線（西→東）：[x, z, 崖頂高]。x 東、z 南、公尺。缺口在西溪出口（x≈-110），崖高在此降到 10m。 */
export const WHITE_CLIFFS = {
  line: [[-176, 96, 16], [-156, 112, 23], [-132, 122, 28], [-110, 124, 14], [-92, 114, 25], [-82, 102, 18]],
  faceRun: 5,        // 崖面水平落差距離：頂高在 5m 內落到海平面，陡階規則擋下攀爬
  plateauRun: 58,    // 崖頂草原往北緩降回原地形的距離（可走上崖頂的坡）
  shoreY: -0.15, // 崖腳濕碎石灘（高於海面 SEA_Y=-0.38）
  seabedY: -3.4,     // 崖外海床高
  lighthouse: { x: -150, z: 104 }, // 崖頂燈塔（崖線北側 9m，站在草帽上）
};

/** 點到崖線的最近位置：回傳 { s, top, t }，s>0 為海側（南）、s<0 為崖頂側（北），top 為該處崖頂高。 */
export function cliffInfo(x, z) {
  const L = WHITE_CLIFFS.line;
  let best = null;
  for (let i = 1; i < L.length; i++) {
    const [ax, az, ah] = L[i - 1], [bx, bz, bh] = L[i];
    const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
    const u = clamp01(((x - ax) * dx + (z - az) * dz) / len2);
    const px = ax + dx * u, pz = az + dz * u, len = Math.sqrt(len2);
    const nx = -dz / len, nz = dx / len; // 海側法線（南）
    const s = (x - px) * nx + (z - pz) * nz;
    const d2 = (x - px) ** 2 + (z - pz) ** 2;
    if (!best || d2 < best.d2) best = { d2, s, top: lerp(ah, bh, u), t: (i - 1 + u) / (L.length - 1), px, pz, nx, nz };
  }
  return best;
}

/** 崖體高度剖面（不含與原地形的混合）：崖頂草原緩降、崖面陡落、碎石灘入海。 */
export function cliffProfile(s, top) {
  const C = WHITE_CLIFFS;
  if (s <= 0) return lerp(top, 2.5, smoothstep(4, C.plateauRun - 2, -s)); // 草原往北緩降回平地
  if (s < C.faceRun) return lerp(top, C.shoreY, smoothstep(0, C.faceRun, s));
  return lerp(C.shoreY, C.seabedY, smoothstep(C.faceRun, C.faceRun + 17, s));
}

/**
 * 把白崖疊進地形高度（siteLand 呼叫）：崖頂側只抬高不壓低原有丘陵，
 * 海側只壓低成碎石灘與海床；兩端與遠處漸入原地形，不留直切邊。
 */
export function cliffLand(x, z, h) {
  if (x < -196 || x > -58 || z < 34 || z > 158) return h;
  const { s, top, t } = cliffInfo(x, z);
  const endFade = smoothstep(0, 0.1, t) * smoothstep(1, 0.9, t);
  if (endFade <= 0) return h;
  const reach = s <= 0 ? 1 : 1 - smoothstep(20, 30, s); // 北側剖面本身降回平地，不另加漸入帶
  const w = endFade * reach;
  if (w <= 0) return h;
  const target = cliffProfile(s, top);
  // 崖腳先留一道可涉水的碎石淺灘（約 8m），再併入原海床：落水處是淺灘，不會一步踩進深海
  const shaped = s < 0 ? Math.max(h, target) : s < WHITE_CLIFFS.faceRun ? target : lerp(target, Math.min(h, target), smoothstep(9, 21, s - WHITE_CLIFFS.faceRun));
  return lerp(h, shaped, w);
}

/** 白崖一帶的可走範圍：崖頂草原、沖溝與崖腳碎石灘（崖面由陡階規則擋下，深水由水深擋下）。 */
export function onCliffTop(x, z) {
  if (x < -182 || x > -74 || z < 50 || z > 150) return false;
  const { s, t } = cliffInfo(x, z); return t > .02 && s > -72 && s < 26;
}

// ── 畫面 ──────────────────────────────────────────────────────────────
// 沿崖線取樣成帶：草帽（綠）→ 崖面（白，兩條燧石暗帶）→ 碎石灘（灰白）。
// 崖面帶貼在高度剖面海側 0.35m 外，蓋住地形網格的陡坡色，不與地形 z-fight。
const ROWS = [ // [s 偏移, 高度比例(1=崖頂,0=崖腳), 顏色]
  [-1.4, 0.995, 0x7a9c56], [-0.2, 1.0, 0x7fa35c],   // 草帽（崖頂草地本身由 joint-ground.js 上色）
  [1.1, 0.97, 0xf6f2e4], [1.9, 0.8, 0xf1ecdc], [2.7, 0.66, 0xece5d2],
  [3.05, 0.62, 0x4c463e], [3.3, 0.58, 0xf3eee0],                        // 燧石帶一
  [4.1, 0.4, 0xe9e1cc], [4.7, 0.3, 0xe4dbc4],
  [5.0, 0.26, 0x514a40], [5.25, 0.22, 0xefe9d8],                        // 燧石帶二
  [5.9, 0.06, 0xe6dec9], [7.2, 0.0, 0xd9d0b8],                         // 崖腳
  [10, -0.02, 0xcfc4a8], [15, -0.06, 0xbfb294],                         // 碎石灘入水
];

function sampleLine(step) {
  const L = WHITE_CLIFFS.line, out = [];
  for (let i = 1; i < L.length; i++) {
    const [ax, az, ah] = L[i - 1], [bx, bz, bh] = L[i];
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.round(len / step));
    for (let j = i === 1 ? 0 : 1; j <= n; j++) {
      const u = j / n, dx = (bx - ax) / len, dz = (bz - az) / len;
      out.push({ x: lerp(ax, bx, u), z: lerp(az, bz, u), top: lerp(ah, bh, u), nx: -dz, nz: dx });
    }
  }
  return out;
}

const jitter = (i, k) => Math.sin(i * 12.9898 + k * 78.233) * 0.5; // 確定性抖動，崖面不像切紙

export function buildWhiteCliffs(THREE, scene, { eco = false, cap = () => Infinity } = {}) {
  const group = new THREE.Group(); group.name = 'white-cliffs'; scene.add(group);
  const pts = sampleLine(eco ? 6 : 3.5);
  const pos = [], col = [], idx = [], cut = [], c = new THREE.Color();
  pts.forEach((p, i) => {
    const t = i / (pts.length - 1), fade = smoothstep(0, 0.1, t) * smoothstep(1, 0.9, t);
    ROWS.forEach(([s, f, hex], r) => {
      const face = s > 0 && s < 7.2;
      const j = face ? jitter(i, r) * 0.9 : jitter(i, r) * 0.25;
      const rawY = f >= 1 ? cliffProfile(s, p.top) + 0.06
        : lerp(WHITE_CLIFFS.shoreY, p.top, f) + (face ? jitter(r, i) * 0.35 : 0);
      const y = WHITE_CLIFFS.shoreY + (rawY - WHITE_CLIFFS.shoreY) * fade; cut.push(cap(p.x + p.nx * s, p.z + p.nz * s) < y - .3); // 沖溝切過處不鋪崖面，讓給地形
      pos.push(p.x + p.nx * (s + j), y, p.z + p.nz * (s + j));
      c.setHex(hex).multiplyScalar(0.94 + 0.1 * Math.abs(jitter(i * 3, r)));
      col.push(c.r, c.g, c.b);
    });
  });
  const R = ROWS.length;
  for (let i = 1; i < pts.length; i++) for (let r = 1; r < R; r++) {
    const a = (i - 1) * R + r - 1, b = i * R + r - 1;
    if (!cut[a] && !cut[b] && !cut[a + 1] && !cut[b + 1]) idx.push(a, a + 1, b, b, a + 1, b + 1); // 法線朝海（南）
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  const cliff = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
  cliff.castShadow = cliff.receiveShadow = true; cliff.name = 'white-cliff-face';
  group.add(cliff);

  // 崖腳落石：白堊塊散在碎石灘（instanced，1 draw）
  const n = eco ? 36 : 72;
  const rocks = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), n);
  const d = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const p = pts[Math.floor(Math.abs(jitter(i, 7)) * 2 * pts.length) % pts.length];
    const s = 5.5 + Math.abs(jitter(i, 11)) * 9, k = 0.5 + Math.abs(jitter(i, 13)) * 1.6;
    d.position.set(p.x + p.nx * s, WHITE_CLIFFS.shoreY + k * 0.25, p.z + p.nz * s);
    d.rotation.set(jitter(i, 17) * 3, jitter(i, 19) * 6, jitter(i, 23) * 3);
    d.scale.set(k, k * 0.75, k); d.updateMatrix();
    rocks.setMatrixAt(i, d.matrix);
    rocks.setColorAt(i, c.setHex([0xf1ecdc, 0xe2d9c2, 0xd2c7ab][i % 3]));
  }
  rocks.castShadow = rocks.receiveShadow = true; rocks.name = 'white-cliff-fallen-blocks';
  group.add(rocks);
  return group;
}
