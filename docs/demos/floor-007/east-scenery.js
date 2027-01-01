// east-scenery.js — 東部平原的畫面：地面、河水、道路、石橋、植被。
// 高度全部取自 world-height.js 的同一張網格：畫面、走路、擺放三者同源，物件不浮空也不埋地。
// 植被照水分與坡度長：河岸濕生樹、坡上乾生橄欖、海邊棕櫚與矮松；果園與麥田只在城外平地。
import { EAST_ROADS, RIVER, RIVER_HALF, BRIDGE_CLEAR, LECTIO_CORE, SEA_Y, eastRoadInfo, riverInfo, shoreDistance } from './east-plain.js';
import { LECTIO_WINDMILLS } from './lectio-plain.js';
import { OUTSKIRT_BUILDINGS } from './lectio-outskirts.js';
import { siteClear, terraceRows, QUAY, PAVILION, ESTATE_PADS, coveInside, inCove } from './map-sites.js';
import { addGroundDetail } from './ground-detail.js';
import { inMega } from './mega-data.js';
import { groundTint, fieldAt, FIELDS } from './ground-tint.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
function mulberry(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** 植被擺放（純資料）：回傳各物種座標與樹幹碰撞。 */
export function eastPlants(world, { eco = false } = {}) {
  const rng = mulberry(20261232), out = { olive: [], river: [], cypress: [], palm: [], pine: [], bush: [], tuft: [], rock: [] };
  const h = world.surfaceAt, cityR = (x, z) => Math.hypot(x - LECTIO_CORE.x, z - LECTIO_CORE.z);
  const slope = (x, z) => Math.hypot(h(x + 1.2, z) - h(x - 1.2, z), h(x, z + 1.2) - h(x, z - 1.2)) / 2.4;
  const hill = (x, z) => Math.hypot((x - 300) / 92, (z - 60) / 76);
  const free = (x, z, road = 5) => !inMega(x, z, 4) && ESTATE_PADS.every((p) => Math.abs(x - p[0]) > p[2] + 2.5 || Math.abs(z - p[1]) > p[3] + 4) && x > 118 && x < 436 && z > -292 && eastRoadInfo(x, z).d > road && cityR(x, z) > 55 && hill(x, z) > 1.04
    && Math.hypot(x - 128, z + 118) > 26 && !LECTIO_WINDMILLS.some((m) => Math.hypot(x - m.x, z - m.z) < 7)
    && !OUTSKIRT_BUILDINGS.some((b) => Math.hypot(x - b.x, z - b.z) < b.w * .5 + 4) && Math.hypot(x - PAVILION.x, z - PAVILION.z) > 9 && !(Math.abs(x - QUAY.x) < 17 && z > 82);
  const put = (list, x, z, s, extra) => list.push({ x, z, y: h(x, z), s, r: rng() * 6.28, k: rng(), ...extra });
  const scatter = (list, n, test, size) => { for (let i = 0, g = 0; i < n && g < n * 40; g++) {
    const x = 118 + rng() * 318, z = -290 + rng() * 420, p = test(x, z); if (!(p > 0) || rng() > p) continue; put(list, x, z, size(rng)); i++; } };
  const q = eco ? .5 : 1;
  // 果園：行距 6m、株距 5.4m，順田區轉角
  for (const [cx, cz, hw, hd, a, kind] of FIELDS) if (kind === 'olive') for (let u = -hw + 3; u <= hw - 3; u += 6) for (let v = -hd + 3; v <= hd - 3; v += 5.4) {
    const x = cx + u * Math.cos(a) - v * Math.sin(a) + (rng() - .5) * .9, z = cz + u * Math.sin(a) + v * Math.cos(a) + (rng() - .5) * .9;
    if (free(x, z, 5) && riverInfo(x, z).d > 12) put(out.olive, x, z, .85 + rng() * .35); }
  scatter(out.olive, 120 * q, (x, z) => { const s = shoreDistance(x, z); return free(x, z) && !fieldAt(x, z) && riverInfo(x, z).d > 18 && s > 40 && slope(x, z) < .35 ? .25 + .5 * smoothstep(-150, -270, z) : 0; }, (r) => .8 + r() * .6);
  scatter(out.river, 130 * q, (x, z) => { const d = riverInfo(x, z).d; return free(x, z, 6.5) && d > 9.5 && d < 19 && shoreDistance(x, z) > 24 ? 1 : 0; }, (r) => .8 + r() * .7);
  scatter(out.pine, 60 * q, (x, z) => { const s = shoreDistance(x, z); return free(x, z, 6) && s > 22 && s < 70 && riverInfo(x, z).d > 15 && slope(x, z) < .5 ? .8 : 0; }, (r) => .85 + r() * .5);
  scatter(out.palm, 34 * q, (x, z) => { const s = shoreDistance(x, z); return free(x, z, 6) && s > 9 && s < 20 && riverInfo(x, z).d > 12 && slope(x, z) < .4 ? .9 : 0; }, (r) => .85 + r() * .4);
  scatter(out.bush, 420 * q, (x, z) => { const s = shoreDistance(x, z); return free(x, z, 4.6) && !fieldAt(x, z) && s > 14 && riverInfo(x, z).d > 8.6 ? .35 + .5 * clamp01(1.6 * Math.sin(x * .05) * Math.sin(z * .043)) : 0; }, (r) => .5 + r() * .8);
  scatter(out.tuft, 1500 * q, (x, z) => { const d = eastRoadInfo(x, z).d, rv = riverInfo(x, z).d; return free(x, z, 3.7) && rv > 6.6 && shoreDistance(x, z) > 10 ? (d < 14 ? 1 : rv < 16 ? .9 : .16) : 0; }, (r) => .6 + r() * .8);
  scatter(out.rock, 130 * q, (x, z) => { const rv = riverInfo(x, z).d, s = shoreDistance(x, z); return free(x, z, 5) && ((rv > 4.2 && rv < 10) || (s > -3 && s < 9 && rng() < .5)) ? 1 : 0; }, (r) => .35 + r() * .85);
  // 走廊梯田：橄欖種在石牆後的平台上，行列跟著等高線
  for (const p of terraceRows(h, (x, z) => !free(x, z, 5.5)).olives) if (free(p.x, p.z, 5)) put(out.olive, p.x, p.z, .72 + rng() * .3);
  // 商隊大道：棕櫚成對夾道，路口、橋頭與涼亭前留空
  { const r = EAST_ROADS.find((q) => q.id === 'caravan').pts; let acc = 0; for (let i = 1; i < r.length; i++) { const [ax, az] = r[i - 1], [x, z] = r[i], l = Math.hypot(x - ax, z - az) || 1; if ((acc += l) < 11 || Math.hypot(x, z) < 104 || riverInfo(x, z).d < 16) continue; acc = 0; for (const s of [-1, 1]) { const px = x - (z - az) / l * s * 5.2, pz = z + (x - ax) / l * s * 5.2; if (eastRoadInfo(px, pz).d > 4.4 && Math.hypot(px - PAVILION.x, pz - PAVILION.z) > 7) put(out.palm, px, pz, 1 + rng() * .25); } } }
  // 夾道絲柏：進西門、南門前的最後 60m，像開場鏡頭一樣把視線收到城門
  for (const road of EAST_ROADS) { if (['caravan', 'saddle', 'fairwest', 'boulder'].includes(road.id)) continue; let acc = 0; for (let i = 1; i < road.pts.length; i++) {
    const [ax, az] = road.pts[i - 1], [bx, bz] = road.pts[i], l = Math.hypot(bx - ax, bz - az) || 1; acc += l;
    const near = cityR(bx, bz) < 104, gap = near ? 7.5 : 34; if (acc < gap || cityR(bx, bz) < 55 || riverInfo(bx, bz).d < 15 || bz < -285 || Math.hypot(bx, bz) < 120) continue; acc = 0;
    for (const s of near ? [-1, 1] : [i % 2 ? 1 : -1]) { const x = bx - (bz - az) / l * s * 4.9, z = bz + (bx - ax) / l * s * 4.9; if (eastRoadInfo(x, z).d > 4.2 && siteClear(x, z)) put(out.cypress, x, z, .95 + rng() * .3); } } }
  out.trunks = [...out.olive, ...out.river, ...out.pine, ...out.palm, ...out.cypress].map((p) => ({ x: p.x, z: p.z, r: .38 * p.s }));
  return out;
}

export function buildEastLand(THREE, scene, world, { eco = false } = {}) {
  const group = new THREE.Group(); group.name = 'east-land'; scene.add(group);
  const { xs, zs, at } = world.sheets.plain, nx = xs.length, nz = zs.length;
  // ── 地面 ──
  {
    const P = new Float32Array(nx * nz * 3), K = new Float32Array(nx * nz * 3), I = [], c = new THREE.Color(), tint = groundTint(THREE);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const o = (j * nx + i) * 3, y = at(i, j); P[o] = xs[i]; P[o + 1] = y; P[o + 2] = zs[j];
      tint(c, xs[i], zs[j], y); K[o] = c.r; K[o + 1] = c.g; K[o + 2] = c.b;
    }
    // 三角形切法須與 world-height.js sheet().sample 一致
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + nx; I.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(K, 3)); g.setIndex(I); g.computeVertexNormals(); world.rimNormals?.(g, 'plain');
    const m = new THREE.Mesh(g, addGroundDetail(THREE, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96 }))); m.receiveShadow = true; m.name = 'east-ground'; group.add(m);
  }
  const uniforms = { uT: { value: 0 } };
  // ── 河水：沿河道往下游流，淺處透出河床並起白沫 ──
  {
    const P = [], A = [], I = [], cross = [-1.5, -1.12, -.8, -.4, 0, .4, .8, 1.12, 1.5]; let dist = 0;
    RIVER.forEach(([x, z, y], i) => {
      const a = RIVER[Math.max(0, i - 1)], b = RIVER[Math.min(RIVER.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l;
      if (i) dist += Math.hypot(x - RIVER[i - 1][0], z - RIVER[i - 1][1]);
      const grade = i ? clamp01((RIVER[i - 1][2] - y) / Math.max(.5, Math.hypot(x - RIVER[i - 1][0], z - RIVER[i - 1][1])) * 14) : 0, mouth = smoothstep(-14, 6, shoreDistance(x, z));
      for (const k of cross) { const px = x - tz * k * RIVER_HALF, pz = z + tx * k * RIVER_HALF; P.push(px, y + .015, pz); A.push(k * RIVER_HALF, dist, y - world.surfaceAt(px, pz), grade + (mouth < 1 ? 10 * (1 - mouth) : 0)); }
      if (i) for (let j = 0; j < cross.length - 1; j++) { const p = (i - 1) * cross.length + j, q = p + cross.length; I.push(p, p + 1, q, p + 1, q + 1, q); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aRiver', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I); g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .14, metalness: .02, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    mat.onBeforeCompile = (s) => { s.uniforms.uT = uniforms.uT;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aRiver;\nvarying vec4 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = aRiver;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uT; varying vec4 vR;
        float rH(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
        float rN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rH(i), rH(i + vec2(1, 0)), f.x), mix(rH(i + vec2(0, 1)), rH(i + 1.0), f.x), f.y); }
        float rFlow(vec2 q) { return rN(vec2(q.x * 1.5, (q.y - uT * 1.35) * 0.36)) * 0.55 + rN(vec2(q.x * 3.9 + 4.0, (q.y - uT * 1.9) * 0.95)) * 0.45; }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        float fl = rFlow(vR.xy), dp = max(vR.z, 0.0), ab = 1.0 - exp(-dp * 2.1);
        diffuseColor.rgb = mix(vec3(0.33, 0.50, 0.38), vec3(0.035, 0.21, 0.235), ab) * (0.82 + 0.36 * fl);
        float riff = smoothstep(0.66, 0.86, fl) * clamp(vR.w, 0.0, 1.0) * 0.38, edge = (1.0 - smoothstep(0.02, 0.20, dp)) * smoothstep(0.42, 0.72, fl);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.90, 0.95, 0.92), clamp(riff + edge * 0.7, 0.0, 1.0));
        diffuseColor.a = mix(0.42, 0.93, ab) * smoothstep(-0.01, 0.05, vR.z) * (1.0 - clamp((vR.w - 1.0) / 9.0, 0.0, 1.0));`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float e = 0.22, d0 = rFlow(vR.xy); vec3 wn = normalize(vec3((d0 - rFlow(vR.xy + vec2(e, 0.0))) * 0.55, 1.0, (d0 - rFlow(vR.xy + vec2(0.0, e))) * 0.55)); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`); };
    const m = new THREE.Mesh(g, mat); m.name = 'river'; m.receiveShadow = true; m.renderOrder = 1; group.add(m);
  }
  // ── 道路：夯土路肩＋石板路面，沿路面高度鋪 ──
  {
    const strip = (width, lift, hex) => { const P = [], U = [], I = []; for (const r of EAST_ROADS) { let prev = -1, d = 0; r.pts.forEach(([x, z, y], i) => {
      if (Math.hypot(x, z) < 92) return; const a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(r.pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l;
      if (i) d += Math.hypot(x - r.pts[i - 1][0], z - r.pts[i - 1][1]); const base = P.length / 3;
      const wd = Math.min(width, r.width - .4); for (const k of [-.5, 0, .5]) { const px = x - tz * k * wd, pz = z + tx * k * wd; P.push(px, Math.max(y + lift, (riverInfo(x, z).d < BRIDGE_CLEAR + 2 ? -99 : world.surfaceAt(px, pz)) + lift * .6), pz); U.push(k * wd, d); }
      if (prev >= 0) for (const j of [0, 1]) I.push(prev + j, prev + j + 1, base + j, prev + j + 1, base + j + 1, base + j); prev = base; }); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aRoad', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
      const m = new THREE.MeshStandardMaterial({ color: hex, roughness: .95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
      m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aRoad;\nvarying vec2 vRoad; varying vec3 vRp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = aRoad; vRp = position;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRoad; varying vec3 vRp;\nfloat rdH(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }').replace('#include <color_fragment>', `#include <color_fragment>
          { float row = floor(vRoad.y / 0.7), u = vRoad.x / 0.95 + mod(row, 2.0) * 0.5; vec2 f = vec2(fract(u), fract(vRoad.y / 0.7)); float near = 1.0 - smoothstep(12.0, 48.0, distance(cameraPosition, vRp));
            float joint = min(min(f.x, 1.0 - f.x) * 0.95, min(f.y, 1.0 - f.y) * 0.7), tone = rdH(vec2(floor(u), row));
            diffuseColor.rgb *= 1.0 + ((tone - 0.5) * 0.2 - 0.22 * (1.0 - smoothstep(0.015, 0.06, joint))) * near;
            diffuseColor.rgb *= 1.0 - 0.10 * exp(-pow((abs(vRoad.x) - 0.85) / 0.28, 2.0)); }`); }; // 兩道車轍
      const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.name = 'east-road'; group.add(mesh); };
    strip(6, .05, 0xd9d3c4); // 冷白石板，同萊克西奧街面
  }
  const box = [], stone = [0xd8d3c6, 0xcbc5b7, 0xe0dbcf];
  // ── 石拱橋：三孔，橋墩落在河床，橋面同道路高 ──
  for (const r of EAST_ROADS) {
    let b = null; for (let i = 1; i < r.pts.length - 1; i++) { const [x, z, y] = r.pts[i], d = riverInfo(x, z).d; if (d < 1e8 && (!b || d < b.d)) b = { x, z, y, d, i }; }
    if (!b || b.d > 3) continue;
    const L = 2 * BRIDGE_CLEAR + 5, w = 6.6, water = riverInfo(b.x, b.z).y, p = r.pts[b.i - 1], q = r.pts[b.i + 1], ang = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
    const foot = water - 1.7 - b.y, sh = new THREE.Shape(); sh.moveTo(-L / 2, -.02); sh.lineTo(L / 2, -.02); sh.lineTo(L / 2, foot); sh.lineTo(-L / 2, foot); sh.closePath();
    for (const [cx, hw] of [[-7.4, 2.7], [0, 3.6], [7.4, 2.7]]) { // 拱券：起拱線在水面上一點
      const crown = cx ? -.95 : -.72, spring = Math.min(water - b.y + .35, crown - .8), hole = new THREE.Path(); hole.moveTo(cx - hw, foot + .01); hole.lineTo(cx + hw, foot + .01); hole.lineTo(cx + hw, spring);
      hole.absellipse(cx, spring, hw, crown - spring, 0, Math.PI, false); hole.lineTo(cx - hw, foot + .01); sh.holes.push(hole); }
    const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false, curveSegments: eco ? 8 : 14 }); g.translate(0, 0, -w / 2);
    const m = new THREE.Mesh(g, addGroundDetail(THREE, new THREE.MeshStandardMaterial({ color: 0xd6d0c1, roughness: .92 }), { key: 'bridge' })); m.position.set(b.x, b.y, b.z); m.rotation.y = ang; m.castShadow = m.receiveShadow = true; m.name = 'bridge-' + r.id; group.add(m);
    const loc = (u, y, v) => [b.x + u * Math.cos(ang) + v * Math.sin(ang), b.y + y, b.z - u * Math.sin(ang) + v * Math.cos(ang)];
    // 欄杆沿真實路心放，路微彎也不會切進路面
    let acc = 0; for (let i = 1; i < r.pts.length; i++) { const [ax, az, ay] = r.pts[i - 1], [x, z, y] = r.pts[i], l = Math.hypot(x - ax, z - az) || 1; if (Math.hypot((x + ax) / 2 - b.x, (z + az) / 2 - b.z) > L / 2) continue;
      for (const s of [-1, 1]) { const mx = (x + ax) / 2 - (z - az) / l * s * 2.95, mz = (z + az) / 2 + (x - ax) / l * s * 2.95, my = (y + ay) / 2, ry = Math.atan2(-(z - az), x - ax); box.push({ p: [mx, my + .42, mz], ry, s: [l + .3, .9, .42], c: stone[i % 3] }, { p: [mx, my + .93, mz], ry, s: [l + .3, .16, .58], c: 0xebe7df }); } acc += l; }
    for (const u of [-3.65 - 1.05, 3.65 + 1.05]) for (const v of [-1, 1]) box.push({ p: loc(u, (foot + -1) / 2, v * (w / 2 + .45)), ry: ang + Math.PI / 4, s: [1.05, -foot - 1, 1.05], c: 0xc3bdae }); // 分水尖：迎水面破流
    for (const u of [-L / 2 + .4, L / 2 - .4]) for (const v of [-1, 1]) box.push({ p: loc(u, .8, v * 3.1), ry: ang, s: [.9, 1.9, .9], c: 0xe0dbcf });
  }
  // ── 植被 ──
  const plants = eastPlants(world, { eco }), dummy = new THREE.Object3D(), col = new THREE.Color();
  const im = (geo, material, items, shadow = true) => { if (!items.length) return null; const m = new THREE.InstancedMesh(geo, material, items.length);
    items.forEach((it, i) => { dummy.position.set(...it.p); dummy.rotation.order = 'YXZ'; dummy.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0); dummy.scale.set(...it.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, col.set(it.c ?? 0xffffff)); if (it.v) m.setColorAt(i, col.multiplyScalar(it.v)); });
    m.castShadow = shadow; m.receiveShadow = true; group.add(m); return m; };
  const leaf = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .92 });
  leaf.onBeforeCompile = (s) => { s.uniforms.uT = uniforms.uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec2 o = vec2(instanceMatrix[3].x, instanceMatrix[3].z); float sway = sin(uT * 1.25 + o.x * 0.09 + o.y * 0.06) * 0.6 + sin(uT * 2.7 + o.x * 0.31) * 0.25; transformed.xz += sway * 0.055 * (position.y + 0.8); }\nvLeaf = position + instanceMatrix[3].xyz * 0.37;`).replace('uniform float uT;', 'uniform float uT;\nvarying vec3 vLeaf;');
    // 樹冠：球面法線讓受光連續，葉簇只改明度；間接光加強，背光面不會變成黑塊
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLeaf;').replace('#include <color_fragment>', `#include <color_fragment>
      { float a = sin(vLeaf.x * 7.0 + sin(vLeaf.y * 5.0)) * sin(vLeaf.y * 8.0 + 1.3) * sin(vLeaf.z * 7.5 + sin(vLeaf.x * 4.0)); diffuseColor.rgb *= 1.0 + 0.24 * smoothstep(-0.25, 0.45, a) - 0.12; }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= 1.7;'); }; // 風由西南往東北推過整片，不是各搖各的
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b5540, roughness: 1 });
  const trunks = [], crowns = [], cones = [], blades = [], rocks = [], fronds = [];
  for (const p of plants.olive) { trunks.push({ p: [p.x, p.y + .75 * p.s, p.z], ry: p.r, rz: (p.k - .5) * .3, s: [.2 * p.s, 1.9 * p.s, .2 * p.s] });
    const c = [0x7d8f5c, 0x8b9b68, 0x6f8352][Math.floor(p.k * 3)]; for (const [a, r, y, s] of [[0, 0, 2.15, 1.25], [1, .8, 1.95, .85], [2.4, .75, 2.3, .8]]) crowns.push({ p: [p.x + Math.cos(p.r + a * 2) * r * p.s, p.y + y * p.s, p.z + Math.sin(p.r + a * 2) * r * p.s], ry: p.r + a, s: [s * p.s, s * .72 * p.s, s * p.s], c, v: .9 + .2 * ((p.k * 7 + a) % 1) }); }
  for (const p of plants.river) { const tall = p.k > .45; trunks.push({ p: [p.x, p.y + 1.6 * p.s, p.z], s: [.2 * p.s, 3.6 * p.s, .2 * p.s] }); // 白楊直、柳樹垂
    if (tall) for (const [y, s] of [[3.1, 1.05], [4.9, .92], [6.4, .6]]) crowns.push({ p: [p.x, p.y + y * p.s, p.z], ry: p.r + y, s: [s * p.s, 1.35 * s * p.s, s * p.s], c: [0x6f9a4b, 0x7fa856][y > 4 ? 1 : 0] });
    else for (const [a, r, y, s] of [[0, 0, 3.7, 1.7], [2, 1.2, 3, 1.15], [4.2, 1.2, 3.1, 1.2]]) crowns.push({ p: [p.x + Math.cos(p.r + a) * r * p.s, p.y + y * p.s, p.z + Math.sin(p.r + a) * r * p.s], ry: a, s: [s * p.s, s * .85 * p.s, s * p.s], c: 0x6c9549 }); }
  for (const p of plants.pine) { trunks.push({ p: [p.x, p.y + 2.1 * p.s, p.z], rz: (p.k - .5) * .22, s: [.19 * p.s, 4.6 * p.s, .19 * p.s] }); for (const [a, r, y, s] of [[0, 0, 4.7, 2.1], [2, 1.2, 4.4, 1.3], [4, 1.3, 4.5, 1.25]]) crowns.push({ p: [p.x + Math.cos(p.r + a) * r * p.s, p.y + y * p.s, p.z + Math.sin(p.r + a) * r * p.s], ry: a, s: [s * p.s, s * .38 * p.s, s * p.s], c: 0x4f7448 }); } // 傘松
  for (const p of plants.cypress) cones.push({ p: [p.x, p.y + 3.9 * p.s, p.z], ry: p.r, s: [.62 * p.s, 7.4 * p.s, .62 * p.s], c: [0x5a7a50, 0x66875a][p.k > .5 ? 1 : 0] });
  for (const p of plants.palm) { trunks.push({ p: [p.x, p.y + 2.6 * p.s, p.z], rz: (p.k - .5) * .24, s: [.17 * p.s, 5.4 * p.s, .17 * p.s] }); for (let i = 0; i < 8; i++) fronds.push({ p: [p.x + (p.k - .5) * -1.3 * p.s, p.y + 5.2 * p.s, p.z], ry: p.r + i * .785, rx: .5 + (i % 2) * .22, s: [p.s, p.s, p.s], c: [0x6f9a4b, 0x7fa856][i % 2] }); }
  for (const p of plants.bush) crowns.push({ p: [p.x, p.y + .3 * p.s, p.z], ry: p.r, s: [.95 * p.s, .58 * p.s, .95 * p.s], c: p.k > .88 ? 0xb98aa8 : [0x7f9455, 0x6b8549, 0x94a263][Math.floor(p.k * 3)] }); // 少量薰衣草紫
  for (const p of plants.tuft) blades.push({ p: [p.x, p.y + .2 * p.s, p.z], ry: p.r, s: [.8 * p.s, .62 * p.s, .8 * p.s], c: riverInfo(p.x, p.z).d < 14 ? 0x86a552 : [0xb3ae68, 0x9fae62, 0xc6b873][Math.floor(p.k * 3)] });
  for (const p of plants.rock) rocks.push({ p: [p.x, p.y + .12 * p.s, p.z], ry: p.r, rz: p.k * .6, s: [p.s, p.s * .6, p.s * .8], c: [0xc9c3b4, 0xb7b0a1, 0xd6d0c2][Math.floor(p.k * 3)] });
  im(new THREE.CylinderGeometry(.7, 1, 1, eco ? 5 : 6), trunkMat, trunks);
  { const g = new THREE.IcosahedronGeometry(1, eco ? 0 : 2), p = g.attributes.position; g.computeVertexNormals(); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + .13 * Math.sin(x * 5 + y * 3) * Math.sin(z * 5.5 + 1) + .07 * Math.sin(y * 9 + x * 4); g.attributes.normal.setXYZ(i, x, y, z); p.setXYZ(i, x * n, y * n, z * n); } im(g, leaf, crowns); } // 葉團起伏，法線維持球面
  im(new THREE.LatheGeometry([[0, -.5], [.5, -.48], [.85, -.36], [1, -.2], [.88, .04], [.58, .28], [.26, .43], [0, .5]].map(([r, y]) => new THREE.Vector2(r, y)), eco ? 5 : 8), leaf, cones); // 紡錘形絲柏
  im(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95, flatShading: true }), rocks);
  { const b = new THREE.BufferGeometry(), v = []; for (let i = 0; i < 6; i++) { const a = i * 1.047, c = Math.cos(a), s = Math.sin(a); v.push(c * .1 - s * .06, -.3, s * .1 + c * .06, c * .1 + s * .06, -.3, s * .1 - c * .06, c * .42, .55 + (i % 2) * .3, s * .42); }
    b.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); b.computeVertexNormals(); const m = leaf.clone(); m.side = THREE.DoubleSide; m.onBeforeCompile = leaf.onBeforeCompile; im(b, m, blades, false);
    const f = new THREE.BufferGeometry(), w = []; for (let i = 0; i < 4; i++) { const z0 = i * .72, z1 = z0 + .72, y0 = .3 * z0 - .17 * z0 * z0, y1 = .3 * z1 - .17 * z1 * z1, a = .34 * (1 - i / 4.6), e = i === 3 ? 0 : .34 * (1 - (i + 1) / 4.6); w.push(-a, y0, z0, a, y0, z0, e, y1, z1, -a, y0, z0, e, y1, z1, -e, y1, z1); }
    f.setAttribute('position', new THREE.Float32BufferAttribute(w, 3)); f.computeVertexNormals(); const fm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85, side: THREE.DoubleSide }); im(f, fm, fronds); }
  im(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .92 }), box);
  group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  return { group, plants, update(t) { uniforms.uT.value = t; } };
}

/** 碰撞查詢（8m 分格）：OBB 與圓體一起查，數量多也不拖慢。 */
export function collisionGrid(boxes = [], circles = []) {
  const cells = new Map(), CELL = 8;
  const add = (o, r) => { for (let i = Math.floor((o.x - r) / CELL); i <= (o.x + r) / CELL; i++) for (let j = Math.floor((o.z - r) / CELL); j <= (o.z + r) / CELL; j++) { const k = i * 4096 + j, l = cells.get(k); if (l) l.push(o); else cells.set(k, [o]); } };
  for (const b of boxes) add(b, Math.hypot(b.hw, b.hd) + 1); for (const c of circles) add(c, c.r + 1);
  return (x, z, pad = 0) => (cells.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) || []).some((b) => {
    const dx = x - b.x, dz = z - b.z; if (b.r !== undefined) return Math.hypot(dx, dz) < b.r + pad;
    const c = Math.cos(b.ry || 0), s = Math.sin(b.ry || 0); return Math.abs(dx * c - dz * s) < b.hw + pad && Math.abs(dx * s + dz * c) < b.hd + pad; });
}

/** 海面 shader 用的有號水深貼圖：128＝水線，往上變深（開根號編碼，近岸精度最高）。 */
export function bakeSeaDepth(THREE, world, { x0, z0, w, d, step = 4, quayR = 99 }) {
  const nx = Math.round(w / step), nz = Math.round(d / step), data = new Uint8Array(nx * nz * 4);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + (i + .5) * w / nx, z = z0 + (j + .5) * d / nz, r = Math.hypot(x, z);
    let dep = SEA_Y - world.heightAt(x, z);
    if (r < quayR + 14 && coveInside(x, z) < -6 && !(inCove(x, z) && Math.abs(x) < 33)) dep = Math.min(dep, (r - quayR) * .16); // 主城環港步道是石岸：從岸壁起算
    const o = (j * nx + i) * 4; data[o] = Math.round(128 + 127 * Math.sign(dep) * Math.sqrt(clamp01(Math.abs(dep) / 9))); data[o + 3] = 255;
  }
  const t = new THREE.DataTexture(data, nx, nz, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
