// canal-bridge.js — 中央廣場外圍水道內環與跨渠橋（放射 6＋南主橋；北軸由賭場高架橋跨越）。
// 幾何參數單一真相源 ALLEYS.canal（terrain.js）：水面/渠壁/橋面/碰撞/地圖共用，不手寫第二套。
import { ALLEYS } from './terrain.js';
import { createWaterMaterial } from '../../shared/water/water-material.js'; // S35 共用水面
import { fillDepth } from '../../shared/water/water-core.js';

export const CANAL = ALLEYS.canal;
const TAU = Math.PI * 2;
/** 橋口角度（rad，atan2(z,x)）：6 放射道＋南軸 90°；北軸高架橋不設地面橋口。 */
export const CANAL_BRIDGES = [
  ...ALLEYS.spokesDeg.map((deg) => ({ deg, halfW: CANAL.spokeBridgeHalfW })),
  { deg: 90, halfW: CANAL.southBridgeHalfW },
];
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; };
/** 橋面拱高：兩端接岸 y=bankY，中高 deckPeakY；r 超出渠帶向兩岸各延 1.2m 緩接鋪面。 */
export function canalDeckY(r) {
  const { r0, r1, bankY, deckPeakY } = CANAL;
  if (r < r0 - 1.2 || r > r1 + 1.2) return null;
  const t = Math.min(1, Math.max(0, (r - r0) / (r1 - r0)));
  return bankY + (deckPeakY - bankY) * Math.sin(Math.PI * t);
}
/** 點是否在橋面範圍（回傳橋面高，否則 null）。pad 收縮可用寬（欄杆效應）。 */
export function canalBridgeDeckAt(x, z, pad = 0) {
  const r = Math.hypot(x, z);
  if (r < CANAL.r0 - 1.2 || r > CANAL.r1 + 1.2) return null;
  const a = Math.atan2(z, x);
  for (const b of CANAL_BRIDGES) {
    const d = angDiff(a, b.deg * Math.PI / 180);
    const t = r * Math.sin(d); // 切向距橋心線；cos>0 限同側（對向 sin≈0 不算在橋上）
    if (Math.cos(d) > 0 && Math.abs(t) < b.halfW - pad) return canalDeckY(r);
  }
  return null;
}
/** 水道環帶是否擋路：渠帶內且不在橋面（北軸高架橋上由呼叫端另行豁免）。 */
export function canalBlocked(x, z, pad = 0) {
  const r = Math.hypot(x, z);
  if (r <= CANAL.r0 - pad || r >= CANAL.r1 + pad) return false;
  return canalBridgeDeckAt(x, z, pad) === null;
}

/** 建水道：水面/渠底/白大理石渠壁＋金邊/岸緣低欄（橋口斷開）/7 座地面橋。mat 讀 index 材質表。 */
export function buildCanal(THREE, mat, scene, { eco = false } = {}) {
  const g = new THREE.Group(); g.name = 'canal-ring'; scene.add(g);
  const { r0, r1, waterY, bedY } = CANAL;
  const flat = (geo, material, y, name) => {
    const m = new THREE.Mesh(geo, material);
    m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; m.name = name; g.add(m); return m;
  };
  // S35 共用水面：環帶網格＋水深屬性（岸邊 0→渠心 waterY-bedY），泡沫/波紋/天色反射由共用 shader；失敗降級本層 mat.water。
  let water = null;
  try {
    const geo = new THREE.RingGeometry(r0, r1, eco ? 96 : 192, 4).rotateX(-Math.PI / 2);
    geo.setAttribute('depth', new THREE.BufferAttribute(fillDepth(geo.attributes.position.array, waterY,
      (x, z) => waterY - Math.sin(Math.PI * Math.min(1, Math.max(0, (Math.hypot(x, z) - r0) / (r1 - r0)))) * (waterY - bedY)), 1));
    water = createWaterMaterial(THREE, { preset: 'grotto', phone: eco, depthFull: waterY - bedY, foamDepth: .06, waveScale: .35, waveHeight: 0, alpha: [.78, .94] });
    const m = new THREE.Mesh(geo, water.material); m.position.y = waterY; m.name = 'canal-water'; g.add(m);
  } catch { flat(new THREE.RingGeometry(r0, r1, 128), mat.water, waterY, 'canal-water'); }
  flat(new THREE.RingGeometry(r0 - .2, r1 + .2, 128),
    new THREE.MeshStandardMaterial({ color: 0x2e4a4a, roughness: .95 }), bedY, 'canal-bed');
  // 渠壁：內外岸各一圈直壁（白大理石），頂緣金邊線；橋口處金邊/低欄斷開。
  for (const r of [r0, r1]) {
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, .85, 128, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: .55, side: THREE.DoubleSide }));
    wall.position.y = -.18; wall.receiveShadow = true; wall.name = 'canal-wall'; g.add(wall);
  }
  const bridgeAngles = [...CANAL_BRIDGES.map((b) => ({ a: b.deg * Math.PI / 180, half: Math.atan2(b.halfW + .3, (r0 + r1) / 2) })),
    { a: -Math.PI / 2, half: Math.atan2(3.8, (r0 + r1) / 2) }]; // 北軸高架橋下亦斷欄（橋墩/視線）
  const arcs = [];
  { const sorted = bridgeAngles.map((b) => ({ ...b, a: ((b.a % TAU) + TAU) % TAU })).sort((p, q) => p.a - q.a);
    for (let i = 0; i < sorted.length; i++) {
      const cur = sorted[i], next = sorted[(i + 1) % sorted.length];
      const start = cur.a + cur.half, end = next.a - next.half + (i === sorted.length - 1 ? TAU : 0);
      if (end > start) arcs.push([start, end - start]);
    } }
  const dummy = new THREE.Object3D();
  const postPts = [];
  for (const r of [r0 - .25, r1 + .25]) {
    for (const [start, len] of arcs) {
      const trim = new THREE.Mesh(new THREE.TorusGeometry(r, .055, 6, Math.max(8, Math.round(len * 24)), len), mat.gold);
      trim.rotation.x = Math.PI / 2; trim.rotation.z = -start; trim.position.y = .17; trim.name = 'canal-gold-trim'; g.add(trim);
      const rail = new THREE.Mesh(new THREE.TorusGeometry(r, .05, 6, Math.max(8, Math.round(len * 24)), len), mat.white);
      rail.rotation.x = Math.PI / 2; rail.rotation.z = -start; rail.position.y = .78; rail.name = 'canal-rail'; g.add(rail);
      const n = Math.max(2, Math.floor(len * r / (eco ? 3.4 : 2.2)));
      for (let i = 0; i <= n; i++) { const a = start + len * i / n; postPts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    }
  }
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(.07, .09, .62, 7), mat.white, postPts.length);
  postPts.forEach(([x, z], i) => { dummy.position.set(x, .45, z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); posts.setMatrixAt(i, dummy.matrix); });
  posts.castShadow = true; posts.name = 'canal-rail-posts'; g.add(posts);
  // 地面橋 7 座：分段拱面（踏面高讀 canalDeckY，與碰撞/地面高度同一真相源）＋金邊＋欄柱。
  const deckSegs = [], trimSegs = [], railPosts = [];
  const SEG = 7;
  for (const b of CANAL_BRIDGES) {
    const a = b.deg * Math.PI / 180, ux = Math.cos(a), uz = Math.sin(a), tx = -uz, tz = ux;
    for (let i = 0; i < SEG; i++) {
      const ra = r0 - 1 + (r1 - r0 + 2) * i / SEG, rb = r0 - 1 + (r1 - r0 + 2) * (i + 1) / SEG;
      const rm = (ra + rb) / 2, ya = canalDeckY(ra), yb = canalDeckY(rb);
      deckSegs.push({ x: ux * rm, z: uz * rm, y: (ya + yb) / 2 - .14, len: rb - ra + .06, w: b.halfW * 2, a, pitch: Math.atan2(yb - ya, rb - ra) });
      for (const s of [-1, 1]) trimSegs.push({ x: ux * rm + tx * s * (b.halfW - .08), z: uz * rm + tz * s * (b.halfW - .08), y: (ya + yb) / 2 + .02, len: rb - ra + .06, a, pitch: Math.atan2(yb - ya, rb - ra) });
    }
    for (let i = 0; i <= 4; i++) {
      const r = r0 - .6 + (r1 - r0 + 1.2) * i / 4, y = canalDeckY(r);
      for (const s of [-1, 1]) railPosts.push([ux * r + tx * s * (b.halfW - .12), y + .32, uz * r + tz * s * (b.halfW - .12)]);
    }
  }
  const deckIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .28, 1), mat.white, deckSegs.length);
  deckSegs.forEach((d, i) => { dummy.position.set(d.x, d.y, d.z); dummy.rotation.order = 'YXZ'; dummy.rotation.set(-d.pitch, -d.a + Math.PI / 2, 0); dummy.scale.set(d.w, 1, d.len); dummy.updateMatrix(); deckIM.setMatrixAt(i, dummy.matrix); });
  deckIM.castShadow = deckIM.receiveShadow = true; deckIM.name = 'canal-bridge-decks'; g.add(deckIM);
  const trimIM = new THREE.InstancedMesh(new THREE.BoxGeometry(.14, .05, 1), mat.gold, trimSegs.length);
  trimSegs.forEach((d, i) => { dummy.position.set(d.x, d.y, d.z); dummy.rotation.order = 'YXZ'; dummy.rotation.set(-d.pitch, -d.a + Math.PI / 2, 0); dummy.scale.set(1, 1, d.len); dummy.updateMatrix(); trimIM.setMatrixAt(i, dummy.matrix); });
  trimIM.name = 'canal-bridge-trim'; g.add(trimIM);
  const bpIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(.06, .08, .64, 7), mat.white, railPosts.length);
  railPosts.forEach(([x, y, z], i) => { dummy.position.set(x, y, z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); bpIM.setMatrixAt(i, dummy.matrix); });
  bpIM.castShadow = true; bpIM.name = 'canal-bridge-posts'; g.add(bpIM);
  return { group: g, bridges: CANAL_BRIDGES.length, update: (dt, env) => water?.update(dt, env) };
}
