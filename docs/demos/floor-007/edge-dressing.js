// edge-dressing.js — 地形接合處的實物細節：岸線、山腳與崖腳、城區鋪面邊、草原與田界、路肩。
// 上色在 joint-ground.js，這裡補立體的東西：卵石、漂流木、海草線、沙丘草、崩積石、灌木、鋪面縫草、野花、里程石。
// 位置由地形量測決定（水線高度、往上坡的落差、離鋪面距離），不寫死座標；種子固定，每次同一結果。
// 效能：96 m 一格分塊，每格合併成最多兩張網格，只畫鏡頭附近的格子、不投影。
import { eastRoadInfo, riverInfo, shoreDistance, LECTIO_CORE, SEA_Y } from './east-plain.js';
import { siteClear, brookInfo, inCove, coveInside, coastDeckAt, pierDeckAt } from './map-sites.js';
import { inMega } from './mega-data.js';
import { fieldAt } from './ground-tint.js';
import { wander } from './joint-ground.js';
import { hillRoadInfo, HILL_COLLIDERS, HILL_TOWN, city2StairInfo, city2RampInfo } from './second-city.js';
import { LEISURE_BOXES } from './leisure-data.js';
import { CLIFF_PATHS } from './cliff-walk.js';

const CELL = 96, SOFT = new Set(['tuft', 'bloom', 'weed']);
/** 純資料：每件 { k 種類, x, y, z, s 尺寸, r 轉角, c 顏色 }。 */
export function planEdges(world, opt) { const it = planSteps(world, opt); let r; do r = it.next(); while (!r.done); return r.value; }
/** 分批版：每量 60 點讓一次，選單期由 bootQueue 依預算推進，不卡首屏。 */
export function* planSteps(world, { eco = false } = {}) {
  let seed = 20261231; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, pick = (a) => a[Math.floor(R() * a.length)];
  const h = world.surfaceAt, out = [], q = eco ? 1 : 2.2, count = { shore: 0, foot: 0, city: 0, meadow: 0, road: 0 };
  const put = (zone, k, x, z, s, c, y = h(x, z)) => { out.push({ k, x, y, z, s, r: R() * 6.283, c }); count[zone]++; };
  const STONE = [0xd8cfba, 0xbdb4a0, 0xa39b8a, 0xe6dfce], ROCK = [0xb4ac99, 0x9c9584, 0xc6bea9], GRASS = [0x8fa35a, 0x7d9a50, 0xa9ad6a], DUNE = [0xb9b67c, 0xa3a868], SHRUB = [0x6f8f4c, 0x5f7f45, 0x86985a], BLOOM = [0xd9694a, 0xe6c84f, 0xb58ac0, 0xf2efe2];
  const taken = (x, z) => inMega(x, z, 1) || coastDeckAt(x, z) !== null || pierDeckAt(x, z) !== null || LEISURE_BOXES.some((b) => Math.hypot(x - b.x, z - b.z) < Math.hypot(b.hw, b.hd) + .5) || CLIFF_PATHS.some((p) => p.pts.some((a, i) => { if (!i) return false; const b = p.pts[i - 1], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < 1.8; }))
    || x > 186 && z > -52 && (hillRoadInfo(x, z).d < 3.6 || city2StairInfo(x - HILL_TOWN.dx, z - HILL_TOWN.dz) || city2RampInfo(x - HILL_TOWN.dx, z - HILL_TOWN.dz) || HILL_COLLIDERS.some((b) => Math.hypot(x - b.x, z - b.z) < (b.r ?? Math.hypot(b.hw, b.hd)) + .4));
  const roadD = (x, z) => eastRoadInfo(x, z).d;
  // ── 岸線：水線卵石 → 海草與漂流木 → 沙丘草，三帶依高度分，不依距離 ──
  for (let i = 0; i < 5200 * q; i++) { if (i % 60 === 59) yield; const west = i % 4 === 0, x = west ? -176 + R() * 130 : 60 + R() * 372, z = west ? 60 + R() * 90 : 62 + R() * 142; if (!west && Math.abs(shoreDistance(x, z)) > 22) continue; const y = h(x, z); if (y < -1 || y > 2.6 || Math.hypot(x, z) < 99 || roadD(x, z) < 3.4 || riverInfo(x, z).d < 6 || brookInfo(x, z).d < 2.6 || taken(x, z) || !siteClear(x, z)) continue;
    const a = y - SEA_Y; if (a < .3) { if (R() < .75) put('shore', 'stone', x, z, .1 + R() ** 2 * .42, pick(STONE), y); } else if (a < .75) { if (R() < .16) put('shore', 'log', x, z, .5 + R() * .7, pick([0xb3a183, 0x9a8a70]), y); else if (R() < .5) put('shore', 'weed', x, z, .3 + R() * .4, pick([0x5b5a35, 0x6e6a3e]), y); } else if (a > 1.05 && wander(x, z) > .42) put('shore', 'tuft', x, z, .7 + R() * .8, pick(DUNE), y); }
  for (let i = 0; i < 260 * q; i++) { if (i % 60 === 59) yield; const x = -31 + R() * 62, z = 78 + R() * 8, w = coveInside(x, z); if (!inCove(x, z) || w < -1.6 || w > .7 || taken(x, z)) continue; put('shore', R() < .8 ? 'stone' : 'weed', x, z, .07 + R() ** 2 * .2, pick(STONE)); } // 南灣沙灘的水線
  // ── 山腳／崖腳：量往上坡 6 m 的落差；越靠近越大塊，外圈是灌木 ──
  for (let i = 0; i < 9000 * q; i++) { if (i % 60 === 59) yield; const x = -176 + R() * 600, z = -150 + R() * 330; if (Math.hypot(x, z) > 432) continue; const y = h(x, z); if (y < -.2 || y > 14) continue; let up = 0, near = 0, flat = 0; for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283, d6 = h(x + Math.cos(a) * 6, z + Math.sin(a) * 6) - y, d2 = h(x + Math.cos(a) * 2, z + Math.sin(a) * 2) - y; up = Math.max(up, d6); near = Math.max(near, d2); flat = Math.max(flat, -d6); }
    if (up < 2.6 || near > 1.35 || up > 40 || roadD(x, z) < 3.8 || brookInfo(x, z).d < 3 || riverInfo(x, z).d < 7 || taken(x, z) || (Math.hypot(x, z) > 100 && !siteClear(x, z))) continue; const f = Math.min(1, up / 7);
    if (R() < .58 * f + .12) { put('foot', 'stone', x, z, .16 + R() ** 2.4 * (.5 + 1.1 * f), pick(ROCK), y); if (R() < .4) put('foot', 'stone', x + R() - .5, z + R() - .5, .12 + R() * .16, pick(ROCK)); } else put('foot', R() < .55 ? 'shrub' : 'tuft', x, z, .45 + R() * .6, pick(R() < .6 ? SHRUB : GRASS), y); void flat; }
  // ── 城區鋪面邊：沃爾普塔 r98–110、萊克西奧城牆外；縫草、散石、低灌木由密到疏 ──
  for (const [cx, cz, r0, r1, n] of [[0, 0, 97.6, 110, 1500], [LECTIO_CORE.x, LECTIO_CORE.z, 50.2, 60, 900]]) for (let i = 0; i < n * q; i++) { if (i % 60 === 59) yield; const a = R() * 6.283, t = R() ** 1.5, r = r0 + (r1 - r0) * t, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (roadD(x, z) < 3.6 || brookInfo(x, z).d < 3 || taken(x, z) || (cx === 0 && (z > 58 || !siteClear(x, z)))) continue; const y = h(x, z); if (cx ? Math.abs(y - LECTIO_CORE.y) > 2.5 : y > 6 || y < -.4) continue; if (Math.max(h(x + 1.6, z), h(x - 1.6, z), h(x, z + 1.6), h(x, z - 1.6)) - y > 1) continue; // 陡壁上不擺
    const k = R(); if (t < .2) put('city', k < .55 ? 'tuft' : 'stone', x, z, k < .55 ? .3 + R() * .3 : .09 + R() * .14, k < .55 ? pick(GRASS) : pick(STONE), y); else put('city', k < .5 ? 'tuft' : k < .8 ? 'shrub' : k < .9 ? 'bloom' : 'stone', x, z, .35 + R() * .5, k < .5 ? pick(GRASS) : k < .8 ? pick(SHRUB) : k < .9 ? pick(BLOOM) : pick(STONE), y); }
  // ── 草原／平地：田界長草與野花、河岸過渡草；沿雜訊帶成片，不均勻撒 ──
  for (let i = 0; i < 5200 * q; i++) { if (i % 60 === 59) yield; const x = 112 + R() * 312, z = -280 + R() * 340, f = fieldAt(x, z), rv = riverInfo(x, z).d, edge = f && f.inset < 1.1, drift = wander(x, z) > .62; if (!(edge || rv > 7 && rv < 14 || drift && R() < .5) || (f && !edge) || Math.hypot(x, z) > 430 || Math.hypot(x - LECTIO_CORE.x, z - LECTIO_CORE.z) < 58 || roadD(x, z) < 3.7 || !siteClear(x, z) || taken(x, z)) continue; const y = h(x, z); if (y < .3 || y > 13) continue; const k = R(); put('meadow', k < .66 ? 'tuft' : k < .88 ? 'bloom' : 'shrub', x, z, .5 + R() * .6, k < .66 ? pick(GRASS) : k < .88 ? pick(BLOOM) : pick(SHRUB), y); }
  // ── 路肩：路緣散石、草叢 ──
  for (let i = 0; i < 9000 * q; i++) { if (i % 60 === 59) yield; const x = -130 + R() * 400, z = -330 + R() * 420, d = roadD(x, z); if (d < 3.1 || d > 5.4 || Math.hypot(x, z) < 101 || riverInfo(x, z).d < 12 || brookInfo(x, z).d < 3 || taken(x, z)) continue; const k = R(); put('road', k < .35 ? 'stone' : 'tuft', x, z, k < .35 ? .1 + R() * .2 : .35 + R() * .4, k < .35 ? pick(STONE) : pick(GRASS)); }
  return { items: out, count };
}

export function buildEdges(THREE, scene, world, { eco = false, queue = null } = {}) {
  const group = new THREE.Group(); group.name = 'edge-dressing'; scene.add(group);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96, flatShading: true }), blade = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  const tri = (list, up = true) => { const g = new THREE.BufferGeometry(), n = list.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => (up ? [0, 1, 0] : [0, .7, .7])).flat(), 3)); return g; }; // 草葉法線朝上：受光與地面一致，不會一片黑一片白
  const blades = (n, w, hh, lean) => { const v = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283, c = Math.cos(a), s = Math.sin(a), H = hh * (.75 + .25 * ((i * 7) % 3) / 2); v.push(c * .05 - s * w, 0, s * .05 + c * w, c * .05 + s * w, 0, s * .05 - c * w, c * lean, H, s * lean); } return v; };
  const geo = { stone: new THREE.DodecahedronGeometry(1, 0).scale(1, .62, .84), log: new THREE.CylinderGeometry(.09, .13, 2.2, 6).rotateZ(Math.PI / 2).translate(0, .06, 0).toNonIndexed(), weed: tri(blades(5, .16, .07, .7)), tuft: tri(blades(eco ? 5 : 7, .055, .62, .3)), shrub: new THREE.IcosahedronGeometry(1, 0).scale(.8, .56, .74).translate(0, .3, 0), bloom: tri([...blades(4, .035, .42, .16), ...[[.16, .1], [-.13, .15], [.02, -.17]].flatMap(([x, z]) => [x - .07, .44, z, x + .07, .44, z + .02, x, .5, z + .08])]) };
  const api = { group, count: null, total: 0, update() {} };
  const run = function* () { const plan = yield* planSteps(world, { eco });
  const cells = new Map(), D = new THREE.Object3D(), c = new THREE.Color(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const it of plan.items) { const id = Math.floor(it.x / CELL) + ',' + Math.floor(it.z / CELL); let g = cells.get(id); if (!g) cells.set(id, g = {}); (g[it.k] ??= []).push(it); }
  const nodes = []; for (const [id, kinds] of cells) { yield; const node = new THREE.Group(), [i, j] = id.split(',').map(Number); node.visible = false; group.add(node); nodes.push({ node, x: (i + .5) * CELL, z: (j + .5) * CELL });
    for (const soft of [false, true]) { const ks = Object.keys(kinds).filter((k) => SOFT.has(k) === soft), nv = ks.reduce((n, k) => n + geo[k].attributes.position.count * kinds[k].length, 0); if (!nv) continue; const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), K = new Float32Array(nv * 3); let o = 0; // 一格最多兩張網格：硬物一張、草葉一張
      for (const k of ks) { const g = geo[k], gp = g.attributes.position, gn = g.attributes.normal; for (const it of kinds[k]) { D.position.set(it.x, it.y + (k === 'stone' ? it.s * .18 : -.02), it.z); D.rotation.set(k === 'stone' ? it.r * .3 : 0, it.r, 0); D.scale.setScalar(it.s); D.updateMatrix(); c.setHex(it.c); nm.getNormalMatrix(D.matrix); for (let i = 0; i < gp.count; i++, o += 3) { v.fromBufferAttribute(gp, i).applyMatrix4(D.matrix); P[o] = v.x; P[o + 1] = v.y; P[o + 2] = v.z; v.fromBufferAttribute(gn, i).applyMatrix3(nm).normalize(); N[o] = v.x; N[o + 1] = v.y; N[o + 2] = v.z; K[o] = c.r; K[o + 1] = c.g; K[o + 2] = c.b; } } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(K, 3)); const m = new THREE.Mesh(g, soft ? blade : mat); m.receiveShadow = true; m.name = soft ? 'edge-blades' : 'edge-solids'; m.userData.noMerge = true; node.add(m); } }
  const reach = eco ? 62 : 105; let k = 0;
  api.count = plan.count; api.total = plan.items.length; api.update = (camera, force = false) => { if (!force && k++ % 12) return; const p = camera.position; for (const n of nodes) { const d = Math.hypot(Math.max(0, Math.abs(p.x - n.x) - CELL / 2), Math.max(0, Math.abs(p.z - n.z) - CELL / 2)); n.node.visible = Math.hypot(d, Math.max(0, p.y - 20) * .8) < reach; } }; };
  if (queue) queue.push(run); else for (const _ of run()) void _;
  return api;
}
