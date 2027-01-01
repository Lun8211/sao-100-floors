// lectio-outskirts.js — 萊克西奧城外兩區：北門商務區（商會、旅社）與南倉儲區（長倉、貨場）。
// 位置沿北路與縱貫路排，退縮與間距固定；高度讀真實地面，石腳補足坡差。資料純函式，碰撞與畫面共用。
import { EAST_ROADS, eastRoadInfo, riverInfo } from './east-plain.js';
import { PALE, instanceKit, mulberry } from './map-landmarks.js';
import { ROCOCO } from './lectio-rococo.js'; // 與城內同一套粉彩

function alongRoad(id, slots) {
  const pts = EAST_ROADS.find((r) => r.id === id).pts, out = [];
  for (const [dist, side, off, w, d, floors, kind] of slots) {
    let acc = 0; for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az); if (acc + l < dist) { acc += l; continue; }
      const tx = (bx - ax) / l, tz = (bz - az) / l, x = ax + tx * (dist - acc) - tz * side * off, z = az + tz * (dist - acc) + tx * side * off; out.push({ x, z, ry: Math.atan2(tz * side, -tx * side), w, d, floors, kind, h: kind === 'store' ? 4.2 : floors * 3 + .4 }); break; } }
  return out;
}
// [離起點距離, 路側, 離路心, 寬, 深, 樓層, 種類]
export const NORTH_QUARTER = alongRoad('north', [[13, 1, 10.5, 9, 7, 2, 'guild'], [13, -1, 10.5, 8, 7, 2, 'tile'], [25, 1, 11, 10, 7.6, 3, 'dome'], [25, -1, 10.5, 9, 7, 2, 'flat'], [37.5, 1, 10.5, 9, 7, 2, 'tile'], [37.5, -1, 11, 10, 7.6, 2, 'guild'],
  [50, 1, 10.5, 8, 7, 1, 'flat'], [50, -1, 10.5, 9, 7, 2, 'tile'], [24, 1, 22.5, 9, 7, 1, 'tile'], [37, -1, 23, 9, 7, 1, 'flat']]);
export const SOUTH_STORES = alongRoad('south', [[36, 1, 12.5, 15, 8, 1, 'store'], [36, -1, 12.5, 14, 8, 1, 'store'], [54, 1, 12.5, 15, 8, 1, 'store'], [54, -1, 13.5, 13, 8, 1, 'store'], [72, 1, 12.5, 14, 8, 1, 'store'], [90, -1, 12.5, 14, 8, 1, 'store']]);
export const OUTSKIRT_BUILDINGS = [...NORTH_QUARTER, ...SOUTH_STORES].filter((b) => eastRoadInfo(b.x, b.z).d > b.d / 2 + 4 && riverInfo(b.x, b.z).d > 16);
export const OUTSKIRT_COLLIDERS = OUTSKIRT_BUILDINGS.map((b) => ({ x: b.x, z: b.z, hw: b.w / 2 + .15, hd: b.d / 2 + .15, ry: b.ry }));

export function buildOutskirts(THREE, scene, world, { mat = {} } = {}) {
  const group = new THREE.Group(); group.name = 'lectio-outskirts'; scene.add(group);
  const K = instanceKit(THREE, group), rng = mulberry(20261234), pick = (a) => a[Math.floor(rng() * a.length)], TILE = ROCOCO.roof, SHUT = ROCOCO.door;
  const glow = [];
  for (const b0 of OUTSKIRT_BUILDINGS) {
    const corners = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => world.surfaceAt(b0.x + sx * b0.w / 2 * Math.cos(b0.ry) + sz * b0.d / 2 * Math.sin(b0.ry), b0.z - sx * b0.w / 2 * Math.sin(b0.ry) + sz * b0.d / 2 * Math.cos(b0.ry))));
    const low = Math.min(...corners), b = { ...b0, y: Math.max(...corners) + .12 }, foot = b.y - low + .8, wall = pick(ROCOCO.walls), H = b.h, ry = b.ry;
    K.add('box', K.at(b, 0, .25 - foot / 2, 0), [b.w + .3, foot + .5, b.d + .3], 0xe4dccf, ry); K.add('box', K.at(b, 0, H / 2, 0), [b.w, H, b.d], wall, ry); K.add('box', K.at(b, 0, H + .05, 0), [b.w + .4, .26, b.d + .5], ROCOCO.pearl, ry);
    if (b.kind === 'store') { // 長倉：低坡瓦頂、拱門、裝卸台
      K.add('prism', K.at(b, 0, H + .16, 0), [b.w + .7, 2, b.d + 1], pick(TILE), ry); for (let i = 0; i < 3; i++) { const ox = (i - 1) * b.w * .31; K.add('box', K.at(b, ox, 1.35, b.d / 2 + .04), [2.3, 2.7, .1], pick([0x7a6248, 0x6b5640]), ry); K.add('box', K.at(b, ox, 2.85, b.d / 2 + .08), [2.8, .34, .22], 0xe4dccf, ry); }
      for (let i = 0; i < 4; i++) K.add('box', K.at(b, -b.w / 2 + (i + .5) * b.w / 4, 2, -b.d / 2 - .22), [.7, 4, .5], 0xe4dccf, ry); // 扶壁
      K.add('box', K.at(b, 0, .1, b.d / 2 + 1), [b.w * .9, .5, 1.9], ROCOCO.pearl, ry); for (let i = 0; i < 7; i++) { const s = .7 + rng() * .4; K.add(rng() < .4 ? 'cyl' : 'box', K.at(b, (rng() - .5) * b.w * .8, .36 + s * .45, b.d / 2 + .7 + rng() * .8), rng() < .4 ? [.4, .9, .4] : [s, s * .8, s], pick([0x9c8262, 0x8a7152, 0xb39a76]), ry + rng()); }
      continue; }
    if (b.kind === 'tile' || b.kind === 'guild') K.add('prism', K.at(b, 0, H + .16, 0), [b.w + .5, 1.6, b.d + .8], pick(TILE), ry); else for (const [ox, oz, w, d] of [[0, b.d / 2 - .1, b.w, .22], [0, -b.d / 2 + .1, b.w, .22], [b.w / 2 - .1, 0, .22, b.d], [-b.w / 2 + .1, 0, .22, b.d]]) K.add('box', K.at(b, ox, H + .46, oz), [w, .62, d], wall, ry);
    if (b.kind === 'dome') { K.add('cyl', K.at(b, 0, H + .7, 0), [2.6, 1.2, 2.6], wall, ry); K.add('ball', K.at(b, 0, H + 1.25, 0), [2.5, 2.2, 2.5], ROCOCO.roof[1], ry); K.add('cyl', K.at(b, 0, H + 3.7, 0), [.06, 1, .06], ROCOCO.rose, ry); }
    for (let f = 1; f < b.floors; f++) K.add('box', K.at(b, 0, f * 3 + .05, 0), [b.w + .12, .16, b.d + .16], ROCOCO.pearl, ry);
    const n = Math.round(b.w / 2.4), sh = pick(SHUT), door = Math.floor(n / 2);
    for (const side of [1, -1]) for (let f = 0; f < b.floors; f++) for (let i = 0; i < n; i++) { const ox = ((i + .5) / n - .5) * b.w * .92, oz = side * (b.d / 2 + .03), r = ry + (side < 0 ? Math.PI : 0); if (side > 0 && f === 0 && i === door) { K.add('box', K.at(b, ox, 1.15, oz), [1.25, 2.3, .1], sh, ry); K.add('box', K.at(b, ox, .02, oz + .6), [2, .26, 1.1], ROCOCO.pearl, ry); continue; }
      glow.push({ p: K.at(b, ox, f * 3 + 1.75, oz + side * .02), ry: r }); for (const s of [-1, 1]) K.add('box', K.at(b, ox + s * .62, f * 3 + 1.75, oz), [.38, 1.24, .08], sh, ry); }
    if (b.kind === 'guild') { for (let i = 0; i <= 3; i++) K.add('cyl', K.at(b, -b.w / 2 + .5 + i * (b.w - 1) / 3, 1.35, b.d / 2 + 2.1), [.17, 2.7, .17], PALE.white, ry); K.add('box', K.at(b, 0, 2.82, b.d / 2 + 1.15), [b.w, .24, 2.5], ROCOCO.pearl, ry); K.add('box', K.at(b, 0, .0, b.d / 2 + 1.2), [b.w, .24, 2.6], 0xe4dccf, ry); } // 商會柱廊
    else K.add('box', K.at(b, 0, 2.65, b.d / 2 + .85), [b.w * .6, .08, 1.7], pick(ROCOCO.deep), ry, .22);
  }
  const g = new THREE.InstancedMesh(new THREE.PlaneGeometry(.82, 1.18), mat.windowGlow || new THREE.MeshStandardMaterial({ color: 0x9fd3e2 }), glow.length), dummy = new THREE.Object3D();
  glow.forEach((w, i) => { dummy.position.set(...w.p); dummy.rotation.set(0, w.ry, 0); dummy.updateMatrix(); g.setMatrixAt(i, dummy.matrix); }); g.name = 'outskirt-windows'; group.add(g);
  K.flush({ bake: true }); group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  return { group };
}
