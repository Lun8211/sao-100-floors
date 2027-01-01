// cliff-walk.js — 西南白崖的人造設施與海蝕地形：崖頂步道、護欄、觀景台、燈塔、海蝕柱、海蝕門、潮池。
// 地形高度在 white-cliffs.js／map-sites.js；這裡只擺東西，落點一律讀 world.surfaceAt。
// 風格沿用南歐：白灰泥塔身、赤陶瓦、鈷藍門、木欄杆。步道避開崖緣 7 m，護欄在崖緣內 2.4 m。
import { createStyleKit } from './style-kit.js';
import { WHITE_CLIFFS, cliffInfo } from './white-cliffs.js';
import { CLIFF_DECKS, CLIFF_BRIDGE, CLIFF_STAIR, brookInfo } from './map-sites.js';

const TAU = Math.PI * 2, LH = WHITE_CLIFFS.lighthouse, HOUSE = { x: LH.x - 5.4, z: LH.z - .6, w: 5.2, d: 4.4 };
/** 步道控制點 [x, z]：崖頂線（過溪、上坡、觀景台、燈塔、西端）與沖溝線（沿溪到海灘）、東觀景台支線。 */
export const CLIFF_PATHS = [
  { id: 'top', name_zh: '白崖步道', name_en: 'White Cliff Walk', pts: [[-90, 40], [-96, 50], [-103, 57], [-114.6, 57], [-121, 65], [-127, 76], [-134.5, 88], [-140, 98], [-141.6, 107], [-147, 108.8], [-153, 109]] },
  { id: 'chine', name_zh: '沖溝小徑', name_en: 'Chine Path', pts: [[-101, 58], [-101.5, 68], [-102, 80], [-104.2, 94], [-105.4, 108], [-105.6, 119], [-106.2, 126]] },
  { id: 'east', name_zh: '東觀景台支線', name_en: 'East Lookout Spur', pts: [[-104.6, 118], [-102, 112], [-101, 107.6], [-99.6, 106.2], [-91, 106.2]] },
];
/** 護欄節點：崖緣內 2.4 m，沖溝兩側留開口。 */
export const CLIFF_RAIL = (() => {
  const L = WHITE_CLIFFS.line, out = []; let run = [];
  for (let i = 1; i < L.length; i++) { const [ax, az] = L[i - 1], [bx, bz] = L[i], len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 3), nx = -(bz - az) / len, nz = (bx - ax) / len;
    for (let k = i === 1 ? 0 : 1; k <= n; k++) { const x = ax + (bx - ax) * k / n - nx * 2.4, z = az + (bz - az) * k / n - nz * 2.4, t = cliffInfo(x, z).t; if (t > .13 && t < .87 && brookInfo(x, z).d > 21) run.push([x, z]); else if (run.length) { out.push(run); run = []; } } }
  if (run.length) out.push(run); return out.filter((r) => r.length > 2);
})();
export const SEA_STACKS = [ // [x, z, 半徑, 高]：由岸往外一座比一座矮，讀得出是同一道崖被海切開
  [-161, 126, 4.6, 14], [-169, 131, 3.2, 8.4], [-126, 139, 3.6, 10.5], [-82, 124, 3.4, 9.2], [-75.5, 128, 2.1, 5]];
export const TIDE_POOLS = [[-119, 129.6, 1.5], [-122.6, 130.8, 1.05], [-126.4, 129.8, 1.3], [-116.4, 131.6, .8], [-98.6, 126.6, 1.25], [-95.8, 127.6, .85]];
export const CLIFF_BOXES = [{ x: HOUSE.x, z: HOUSE.z, hw: HOUSE.w / 2 + .2, hd: HOUSE.d / 2 + .2, ry: 0 },
  ...CLIFF_RAIL.flatMap((r) => r.slice(1).map((b, i) => { const a = r[i]; return { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, hw: Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, hd: .12, ry: Math.atan2(-(b[1] - a[1]), b[0] - a[0]) }; }))];
export const CLIFF_CIRCLES = [{ x: LH.x, z: LH.z, r: 2.2 }, ...SEA_STACKS.map(([x, z, r]) => ({ x, z, r }))];

export function buildCliffWalk(THREE, scene, world, { eco = false } = {}) {
  const group = new THREE.Group(); group.name = 'cliff-walk'; scene.add(group);
  const S = (o) => new THREE.MeshStandardMaterial(o), h = world.surfaceAt;
  const M = { stucco: S({ color: 0xffffff, roughness: .9 }), stone: S({ color: 0xffffff, roughness: .95 }), wood: S({ color: 0xffffff, roughness: .85 }), tile: S({ color: 0xffffff, roughness: .85 }), iron: S({ color: 0xffffff, roughness: .5, metalness: .5 }), glass: S({ color: 0xffffff, roughness: .2 }), lamp: S({ color: 0xfff0cc, emissive: 0xffc56b, emissiveIntensity: 1.4 }), pool: S({ color: 0x3f9aa0, roughness: .08, metalness: .1 }) };
  const K = createStyleKit(THREE, group, M, { eco }), O = { x: 0, y: 0, z: 0, ry: 0 }, WOOD = 0x8a6f52, WHITE = 0xf5f0e4, STONE = 0xd9d1bf, TERRA = 0xb9694a, BLUE = 0x23509c;
  let seed = 771231; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // ── 步道：踩實的白堊土，兩側淡出到草地 ──
  { const P = [], C = [], I = [], c = [.90, .85, .73];
    for (const path of CLIFF_PATHS) { const curve = new THREE.CatmullRomCurve3(path.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'), n = Math.round(curve.getLength() / (eco ? 1.6 : 1)); let prev = -1;
      for (let i = 0; i <= n; i++) { const p = curve.getPointAt(i / n), t = curve.getTangentAt(i / n), wob = .16 * Math.sin(i * .7) + .1 * Math.sin(i * 1.9), end = Math.min(1, i / 3, (n - i) / 3), base = P.length / 3, onBridge = Math.abs(p.x - CLIFF_BRIDGE.x) < CLIFF_BRIDGE.hw && Math.abs(p.z - CLIFF_BRIDGE.z) < 2 || p.x > CLIFF_STAIR.x0 && Math.abs(p.z - CLIFF_STAIR.z) < 1;
        if (onBridge) { prev = -1; continue; }
        [[-1.35 - wob, 0], [-.8, .9], [0, 1], [.8, .9], [1.35 + wob * .6, 0]].forEach(([k, a]) => { const x = p.x - t.z * k, z = p.z + t.x * k, sh = .93 + .1 * R(); P.push(x, h(x, z) + .055, z); C.push(c[0] * sh, c[1] * sh, c[2] * sh, a * end * .92); });
        if (prev >= 0) for (let j = 0; j < 4; j++) I.push(prev + j, prev + j + 1, base + j, prev + j + 1, base + j + 1, base + j); prev = base; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.receiveShadow = true; m.name = 'cliff-path'; group.add(m); }

  // ── 護欄：木柱＋兩道橫木，柱腳落在草帽上 ──
  for (const run of CLIFF_RAIL) run.forEach(([x, z], i) => { const y = h(x, z); K.put('box', 'wood', O, [x, y + .48, z], [.16, 1.16, .16], WOOD, R() * .2); K.put('pyr', 'wood', O, [x, y + 1.06, z], [.2, .12, .2], WOOD);
    if (!i) return; const [ax, az] = run[i - 1], ay = h(ax, az), len = Math.hypot(x - ax, z - az), ry = Math.atan2(-(z - az), x - ax), tilt = Math.atan2(y - ay, len); for (const q of [.5, .94]) K.put('box', 'wood', O, [(x + ax) / 2, (y + ay) / 2 + q, (z + az) / 2], [Math.hypot(len, y - ay), .1, .07], WOOD, ry, 0, tilt); });

  // ── 跨溪平橋：石墩木面 ──
  { const B = CLIFF_BRIDGE; for (const s of [-1, 1]) K.put('box', 'stone', O, [B.x + s * (B.hw - .5), B.y - .7, B.z], [1, 1.2, 2.9], STONE); K.put('box', 'stone', O, [B.x, B.y - .75, B.z], [.8, 1.2, 2.6], STONE); const n = Math.round(B.hw * 2 / .34); for (let i = 0; i < n; i++) K.put('box', 'wood', O, [B.x - B.hw + (i + .5) * B.hw * 2 / n, B.y - .06, B.z], [.3, .12, B.half * 2 + .1], i % 3 ? WOOD : 0x9a7f60); for (const s of [-1, 1]) { K.put('box', 'wood', O, [B.x, B.y + .85, B.z + s * 1.28], [B.hw * 2, .09, .09], WOOD); for (let i = 0; i < 5; i++) K.put('box', 'wood', O, [B.x - B.hw + .2 + i * (B.hw * 2 - .4) / 4, B.y + .4, B.z + s * 1.28], [.12, 1, .12], WOOD); } }

  // ── 東觀景台石階：石塊一階一階嵌進溝壁，外側一道木扶手 ──
  { const T = CLIFF_STAIR, n = Math.round((T.y1 - T.y0) / .24), L = T.x1 - T.x0; for (let i = 0; i < n; i++) { const x = T.x0 + (i + .5) * L / n, y = T.y0 + (T.y1 - T.y0) * (i + 1) / n - .06; K.put('box', 'stone', O, [x, y - .8, T.z], [L / n + .02, 1.6, T.half * 2], i % 2 ? STONE : 0xe6dfce); }
    for (const s of [-1, 1]) { for (let i = 0; i <= 5; i++) { const t = i / 5; K.put('box', 'wood', O, [T.x0 + L * t, T.y0 + (T.y1 - T.y0) * t + .45, T.z + s * T.half], [.12, 1.1, .12], WOOD); } K.put('box', 'wood', O, [T.x0 + L / 2, (T.y0 + T.y1) / 2 + .95, T.z + s * T.half], [Math.hypot(L, T.y1 - T.y0), .09, .08], WOOD, 0, 0, Math.atan2(T.y1 - T.y0, L)); } }

  // ── 觀景台：半圓石台、矮牆、石凳、黃銅望遠鏡、葡萄棚 ──
  for (const D of CLIFF_DECKS) { const { s, nx, nz } = cliffInfo(D.x, D.z), face = Math.atan2(nx, nz), b = { x: D.x, y: D.y, z: D.z, ry: face }, P = (sh, m, off, size, c, ...r) => K.put(sh, m, b, off, size, c, ...r); void s;
    P('drum', 'stone', [0, -1.6, 0], [D.r + .12, 1.52, D.r + .12], STONE); P('drum', 'stucco', [0, -.09, 0], [D.r, .09, D.r], 0xe9e2d2);
    const n = 13; for (let i = 0; i < n; i++) { const a = (i / (n - 1) - .5) * Math.PI * 1.06, x = Math.sin(a) * (D.r - .22), z = Math.cos(a) * (D.r - .22); P('box', 'stucco', [x, .42, z], [D.r * .29, .84, .34], WHITE, a); P('box', 'stone', [x, .88, z], [D.r * .3, .1, .46], STONE, a); if (i % 4 === 0) P('ball', 'stone', [x, 1.1, z], [.2, .2, .2], STONE); }
    P('cyl', 'iron', [0, 0, D.r - 1], [.06, 1.1, .06], 0x4a4338); P('cyl', 'iron', [0, 1.12, D.r - 1.35], [.1, .95, .1], 0xc9a05a, 0, Math.PI / 2 - .08); // 望遠鏡
    for (const q of [-1, 1]) P('box', 'stone', [q * D.r * .55, .24, D.r * .35], [1.7, .46, .5], STONE, -q * .5);
    for (const q of [-1, 1]) for (const z of [-D.r * .55, -.1]) P('column', 'stucco', [q * D.r * .5, 0, z], [.34, 2.5, .34], WHITE); for (let i = 0; i < 6; i++) P('box', 'wood', [0, 2.62, -D.r * .58 + i * D.r * .11], [D.r * 1.25, .1, .12], WOOD); for (const q of [-1, 1]) P('box', 'wood', [q * D.r * .5, 2.5, -D.r * .3], [.14, .14, D.r * .72], WOOD);
    for (let i = 0; i < (eco ? 5 : 11); i++) P('leaf', 'stone', [(R() - .5) * D.r * 1.1, 2.72 + R() * .12, -D.r * (.05 + R() * .5)], [.5, .16, .42], [0x5f7f45, 0x6f9050, 0x8a5a86][i % 3], R() * 3); }

  // ── 燈塔：收分塔身、兩道鈷藍環、鐵廊、燈室；守燈人小屋 ──
  { const y = h(LH.x, LH.z), b = { x: LH.x, y, z: LH.z, ry: 0 }, P = (sh, m, off, size, c, ...r) => K.put(sh, m, b, off, size, c, ...r);
    P('drum', 'stone', [0, -.8, 0], [2.7, 1.2, 2.7], STONE); P('taper', 'stucco', [0, .4, 0], [1.82, 12.4, 1.82], WHITE); for (const [q, r] of [[4.2, 1.88], [8.4, 1.74]]) P('drum', 'stucco', [0, q, 0], [r, .7, r], BLUE);
    P('lancet', 'wood', [0, .4, 1.95], [1.1, 2.2, 1], BLUE); P('ogive', 'stone', [0, 1.5, 1.9], [.72, .95, .3], STONE); for (const [q, a] of [[3, .4], [6.4, 2.2], [10, -.8], [6.4, -2.4]]) P('lancet', 'glass', [Math.sin(a) * 1.84, q, Math.cos(a) * 1.84], [.46, 1.1, 1], 0x3d5866, a);
    P('cone', 'stucco', [0, 12.9, 0], [2.3, -1.1, 2.3], WHITE); P('drum', 'stone', [0, 12.85, 0], [2.35, .22, 2.35], STONE); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; P('box', 'iron', [Math.sin(a) * 2.2, 13.55, Math.cos(a) * 2.2], [.06, 1, .06], 0x3a3f44); } for (const q of [13.55, 14.05]) P('ring', 'iron', [0, q, 0], [2.2, .8, 2.2], 0x3a3f44);
    P('drum', 'stucco', [0, 13, 0], [1.22, .6, 1.22], WHITE); P('drum', 'lamp', [0, 13.6, 0], [.86, 1.5, .86]); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; P('box', 'iron', [Math.sin(a) * 1.1, 14.4, Math.cos(a) * 1.1], [.08, 1.7, .08], 0x3a3f44); } P('drum', 'iron', [0, 15.2, 0], [1.34, .16, 1.34], 0x3a3f44); P('dome', 'tile', [0, 15.34, 0], [1.28, 1, 1.28], TERRA); P('ball', 'iron', [0, 16.5, 0], [.18, .26, .18], 0xc9a05a);
    const q = { x: HOUSE.x, y: h(HOUSE.x, HOUSE.z), z: HOUSE.z, ry: 0 }, H = (sh, m, off, size, c, ...r) => K.put(sh, m, q, off, size, c, ...r), { w, d } = HOUSE;
    H('box', 'stucco', [0, 1.3, 0], [w, 3.4, d], WHITE); H('box', 'stone', [0, -.1, 0], [w + .3, 1, d + .3], STONE); H('prism', 'tile', [0, 2.95, 0], [w + .7, 1.5, d + .8], TERRA); for (const s of [-1, 1]) H('gable', 'stucco', [s * (w / 2 - .1), 2.9, 0], [d, 1.4, .24], WHITE, Math.PI / 2); H('box', 'stucco', [-1.5, 4.1, -.6], [.6, 1.5, .6], WHITE); H('box', 'tile', [-1.5, 4.9, -.6], [.76, .14, .76], TERRA);
    H('box', 'wood', [.5, 1.2, d / 2 + .04], [1, 2.1, .1], BLUE); for (const x of [-1.5, 1.95]) { H('box', 'glass', [x, 1.6, d / 2 + .03], [.8, .9, .06], 0x3d5866); for (const s of [-1, 1]) H('box', 'wood', [x + s * .58, 1.6, d / 2 + .07], [.34, 1, .06], BLUE); H('box', 'stone', [x, 1.05, d / 2 + .12], [1.1, .12, .3], STONE); }
    H('box', 'stone', [2.1, .25, d / 2 + 1], [1.5, .44, .5], STONE); for (const x of [-2.2, 1.35]) { H('urn', 'tile', [x, .3, d / 2 + .7], [.7, .8, .7], TERRA); H('leaf', 'stone', [x, 1.25, d / 2 + .7], [.42, .36, .42], 0x6f9050); } }

  // ── 白堊海蝕柱與海蝕門：一張合併幾何，燧石暗帶與崖面同高 ──
  { const P = [], C = [], I = [], c = new THREE.Color(), J = (a, b) => Math.sin(a * 12.9898 + b * 78.233) * .5, chalk = [0xf6f2e4, 0xece5d2, 0xf1ecdc], N = eco ? 9 : 13;
    const ring = (cx, cy, cz, r, hex, tilt, id) => { const base = P.length / 3; for (let i = 0; i < N; i++) { const a = i / N * TAU, q = r * (1 + J(i * 3 + id, id) * .22); if (tilt) P.push(cx + Math.cos(a) * q * tilt[0], cy + Math.sin(a) * q, cz + Math.cos(a) * q * tilt[1]); else P.push(cx + Math.cos(a) * q, cy + J(i, id) * .18, cz + Math.sin(a) * q); c.setHex(hex).multiplyScalar(.95 + .1 * J(i, id * 2)); C.push(c.r, c.g, c.b); } return base; };
    const join = (a, b) => { for (let i = 0; i < N; i++) { const j = (i + 1) % N; I.push(a + i, b + i, a + j, a + j, b + i, b + j); } };
    SEA_STACKS.forEach(([x, z, r, top], k) => { const y0 = Math.min(-1, h(x, z)) - 1.5, n = 9; let prev = -1; for (let i = 0; i <= n; i++) { const t = i / n, y = y0 + (top - y0) * t, notch = Math.abs(y - .3) < 1 ? .84 : 1, flint = i === 4 || i === 6, b = ring(x + J(k, i) * .3, y, z + J(i, k) * .3, r * (1.12 - .3 * t) * notch * (flint ? .97 : 1), flint ? 0x5a5248 : i === n ? 0x86a562 : chalk[i % 3], null, k * 17 + i); if (prev >= 0) join(prev, b); prev = b; }
      const m = P.length / 3; P.push(x, top + .35, z); c.setHex(0x7fa35c); C.push(c.r, c.g, c.b); for (let i = 0; i < N; i++) I.push(prev + i, m, prev + (i + 1) % N); });
    // 海蝕門：從崖腳跨到外側礁柱
    { const a = [-147, 116.5], b = [-154, 133], hgt = 10.5, n = eco ? 10 : 16, dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); let prev = -1; for (let i = 0; i <= n; i++) { const t = i / n, q = Math.PI * t, k = .5 - .5 * Math.cos(q), y = -2.6 + Math.sin(q) ** .8 * hgt, rr = 2.7 - .7 * Math.sin(q) + (i === n ? 1 : 0), dirY = Math.cos(q), nrm = [dx / L * Math.sin(q + Math.PI / 2 - Math.PI / 2 * 0) , dz / L]; void nrm; void dirY;
        const base = P.length / 3; for (let j = 0; j < N; j++) { const w = j / N * TAU, qq = rr * (1 + J(j * 3 + i, i + 40) * .2), out = Math.cos(w) * qq, side = Math.sin(w) * qq, px = a[0] + dx * k + dx / L * out * -Math.cos(q) - dz / L * side, pz = a[1] + dz * k + dz / L * out * -Math.cos(q) + dx / L * side, py = y + out * Math.sin(q); P.push(px, py, pz); c.setHex(Math.abs(py - 3.4) < .5 ? 0x5a5248 : py > hgt - 1.6 && Math.sin(w) ** 2 < .8 && out > 0 ? 0x86a562 : chalk[(i + j) % 3]); C.push(c.r, c.g, c.b); }
        if (prev >= 0) for (let j = 0; j < N; j++) { const jj = (j + 1) % N; I.push(prev + j, prev + jj, base + j, prev + jj, base + jj, base + j); } prev = base; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, flatShading: true, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; m.name = 'sea-stacks'; group.add(m); }

  // ── 潮池：石圈、淺水、海葵與海星色點；崖腳碎石 ──
  for (const [x, z, r] of TIDE_POOLS) { const y = Math.max(-.3, h(x, z)); K.put('drum', 'pool', O, [x, y - .05, z], [r, .12, r * .8]); const n = Math.round(r * 9); for (let i = 0; i < n; i++) { const a = i / n * TAU + R() * .3, q = r * (1 + R() * .25), s = .16 + R() * .3; K.put('leaf', 'stone', O, [x + Math.cos(a) * q, y + s * .2, z + Math.sin(a) * q * .85], [s, s * .7, s], [0xe4dcc8, 0xcfc4a8, 0x8f8a78][i % 3], R() * 3); } for (let i = 0; i < 4; i++) K.put('leaf', 'stone', O, [x + (R() - .5) * r, y + .08, z + (R() - .5) * r * .7], [.12, .04, .12], [0xd9694a, 0xe6a23c, 0x9c5a8a][i % 3], R() * 3); }
  for (let i = 0; i < (eco ? 90 : 240); i++) { const x = -168 + R() * 88, z = 112 + R() * 26, y = h(x, z), { s } = cliffInfo(x, z); if (s < 4.6 || s > 17 || y < -1 || brookInfo(x, z).d < 3) continue; const q = .1 + R() ** 2 * .42; K.put('leaf', 'stone', O, [x, y + q * .25, z], [q * 1.3, q * .7, q], [0xeee8d8, 0xdcd3bd, 0xb9b09a, 0x6b645a][Math.floor(R() * 4)], R() * 6); }
  K.flush({ reach: 110, bake: true, noShadow: ['leaf', 'pyr', 'lancet', 'ring', 'ball'] });
  return { group, materials: M };
}
