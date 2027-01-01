/**
 * 第 47 層 — 野外擴充（2026-12-30）：真的擴大土地
 * 硬邊界：半徑 190m 花牆環（InstancedMesh 2 draw calls）＋玩家 clamp（movement）。
 * 新區：南「晨露草原」、東「東花田」、西「西花田」——花叢/草簇/岩石/花樹
 * 全走 kernel.put 批次合併（象限合批，不逐件 draw call；47 draw calls 已超標）。
 * 採集點：4 種素材節點（InstancedMesh），採集入素材庫存、定時重生。
 * 素材全程序化，無外部資產。
 */
import { GATHER } from '../config/trade-config.js';

let kernel;
export const WILD_BOUNDARY_R = 190;
export const WILD_ZONES = [
  { id: 'south', name: '晨露草原', x: 0, z: 122, r: 46, gather: 'dew',
    cols: [0x9fe0ff, 0xffffff, 0xffc4dc] },
  { id: 'east', name: '東花田', x: 112, z: -28, r: 42, gather: 'crystal',
    cols: [0xffd23e, 0xe86a5e, 0xff8fb8] },
  { id: 'west', name: '西花田', x: -112, z: -28, r: 42, gather: 'fiber',
    cols: [0x9a7fc9, 0x6f9fd8, 0xffffff] },
];
const nodes = []; // {kind,x,z,y,readyAt,mesh,index}
let nodeMeshes = {};

/* 確定性偽隨機（同種子同佈局，截圖/驗收可重現） */
function rng(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }

function buildBoundary() {
  const T = kernel.THREE, R = WILD_BOUNDARY_R, N = 420;
  const hedge = new T.InstancedMesh(kernel.hedgeGeo ? kernel.hedgeGeo()
    : new T.SphereGeometry(1, 10, 8),
    new T.MeshStandardMaterial({ roughness: .9, color: 0xffffff }), N);
  const blooms = new T.InstancedMesh(new T.SphereGeometry(.34, 8, 6),
    new T.MeshStandardMaterial({ roughness: .6, emissiveIntensity: .25 }), N * 2);
  const cols = [0x5d7d46, 0x6a8a52, 0x4a6a3e], bcols = [0xff8fb8, 0xffffff, 0xffd23e, 0x9a7fc9];
  const rand = rng(470190);
  for (let i = 0; i < N; i++) {
    const a = i / N * Math.PI * 2, x = Math.cos(a) * R, z = -10 + Math.sin(a) * R;
    const y = kernel.groundH(x, z), s = .9 + rand() * .5;
    hedge.setMatrixAt(i, kernel.M(x, y + 1.5 * s, z, a, 0, 0, 2.1 * s, 1.9 * s * (0.9 + rand() * .4), 1.7 * s));
    hedge.setColorAt(i, new T.Color(cols[i % 3]));
    for (let k = 0; k < 2; k++) {
      const ba = a + (rand() - .5) * .02, br = R - 1.2 - rand();
      blooms.setMatrixAt(i * 2 + k, kernel.M(Math.cos(ba) * br,
        kernel.groundH(Math.cos(ba) * br, -10 + Math.sin(ba) * br) + 1.6 + rand() * 1.4, -10 + Math.sin(ba) * br));
      const c = new T.Color(bcols[(i + k) % 4]);
      blooms.setColorAt(i * 2 + k, c);
    }
  }
  hedge.castShadow = true; hedge.frustumCulled = false; blooms.frustumCulled = false;
  hedge.name = 'wild-boundary-hedge'; blooms.name = 'wild-boundary-blooms';
  kernel.scene.add(hedge, blooms);
}

function buildZone(zone, seed) {
  const rand = rng(seed);
  // 花叢：球簇＋花點，走 put 批次（solid 材質、頂點色）
  for (let i = 0; i < 150; i++) {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * zone.r;
    const x = zone.x + Math.cos(a) * d, z = zone.z + Math.sin(a) * d;
    if (Math.hypot(x, z + 10) > WILD_BOUNDARY_R - 6) continue;
    const y = kernel.groundH(x, z), s = .7 + rand() * 1.1;
    kernel.put('solid', kernel.SPH(.55, 8, 6), kernel.M(x, y + .32 * s, z, rand() * 3, 0, 0, s, s * .62, s),
      [0x6a9a52, 0x7d9a5e, 0x5d8a4e][i % 3]);
    for (let k = 0; k < 3; k++)
      kernel.put('solid', kernel.SPH(.16, 7, 5),
        kernel.M(x + (rand() - .5) * .9 * s, y + (.55 + rand() * .3) * s, z + (rand() - .5) * .9 * s),
        zone.cols[(i + k) % 3]);
  }
  // 岩石與花樹（樹幹＋雙層樹冠，倒角感靠球簇堆疊）
  for (let i = 0; i < 16; i++) {
    const a = rand() * Math.PI * 2, d = 8 + rand() * (zone.r - 10);
    const x = zone.x + Math.cos(a) * d, z = zone.z + Math.sin(a) * d, y = kernel.groundH(x, z);
    if (i % 2) { const s = .8 + rand() * 1.6;
      kernel.put('solid', kernel.SPH(.8, 7, 5), kernel.M(x, y + .3 * s, z, rand() * 3, 0, .2, s, s * .66, s * .85), 0x9a948c);
      kernel.colCircle?.(x, z, .8 * s);
    } else {
      kernel.put('beam', kernel.CYL(.22, .34, 3.4, 8), kernel.M(x, y + 1.7, z, 0, 0, (rand() - .5) * .14), 0x6a4c2c);
      kernel.put('solid', kernel.SPH(1.9, 10, 8), kernel.M(x, y + 4.3, z, 0, 0, 0, 1, .82, 1), 0x7d9a5e);
      kernel.put('solid', kernel.SPH(1.35, 9, 7), kernel.M(x + .9, y + 5.1, z + .4), zone.cols[i % 3]);
      kernel.put('solid', kernel.SPH(1.1, 9, 7), kernel.M(x - 1.0, y + 4.9, z - .3), 0xffc4dc);
      kernel.colCircle?.(x, z, .45);
    }
  }
  // 區名路標（前景框景＋導引）
  const sx = zone.x * .72, sz = zone.z * .72, sy = kernel.groundH(sx, sz);
  const ry = Math.atan2(-sx, -sz);
  kernel.put('beam', kernel.CYL(.09, .12, 3.2, 8), kernel.M(sx, sy + 1.6, sz), 0x6a4c2c);
  kernel.put('wood', kernel.BOX(2.4, .55, .08), kernel.MM(kernel.M(sx, sy + 2.7, sz, ry), kernel.M(0, 0, 0)), 0x8a6844);
  if (kernel.addSign) kernel.addSign(sx + Math.sin(ry) * .08, sy + 2.7, sz + Math.cos(ry) * .08,
    ry, 2.3, .52, zone.name, 'WILD');
}

function buildGatherNodes() {
  const T = kernel.THREE;
  const spots = [];
  WILD_ZONES.forEach((zone, zi) => {
    const rand = rng(991 + zi * 77);
    for (let i = 0; i < 7; i++) {
      const a = rand() * Math.PI * 2, d = 6 + rand() * (zone.r - 12);
      spots.push({ kind: zone.gather, x: zone.x + Math.cos(a) * d, z: zone.z + Math.sin(a) * d });
    }
    for (let i = 0; i < 3; i++) { // 每區另有花瓣採集
      const a = rand() * Math.PI * 2, d = 6 + rand() * (zone.r - 12);
      spots.push({ kind: 'petal', x: zone.x + Math.cos(a) * d, z: zone.z + Math.sin(a) * d });
    }
  });
  const byKind = {};
  spots.forEach(s => (byKind[s.kind] = byKind[s.kind] || []).push(s));
  const kindStyle = { dew: [0x6fd4e8, .3], petal: [0xe86a5e, .34], crystal: [0xffd23e, .3], fiber: [0x5d7d46, .36] };
  for (const [kind, list] of Object.entries(byKind)) {
    const [colHex, r] = kindStyle[kind];
    const mesh = new T.InstancedMesh(new T.IcosahedronGeometry(r, 1),
      new T.MeshStandardMaterial({ color: colHex, roughness: .35, emissive: colHex, emissiveIntensity: .45 }), list.length);
    mesh.frustumCulled = false; mesh.name = 'gather-' + kind;
    list.forEach((s, i) => {
      const y = kernel.groundH(s.x, s.z);
      nodes.push({ kind, x: s.x, z: s.z, y, readyAt: 0, mesh, index: i });
      mesh.setMatrixAt(i, kernel.M(s.x, y + .65, s.z));
    });
    nodeMeshes[kind] = mesh; kernel.scene.add(mesh);
  }
}
function setNodeScale(n, s) {
  n.mesh.setMatrixAt(n.index, kernel.M(n.x, n.y + .65, n.z, 0, 0, 0, s, s, s));
  n.mesh.instanceMatrix.needsUpdate = true;
}
let elapsed = 0;
function updateWild(dt) {
  elapsed += dt;
  for (const n of nodes) if (n.readyAt && elapsed >= n.readyAt) { n.readyAt = 0; setNodeScale(n, 1);
    kernel.burst?.(n.x, n.y + .8, n.z, 10, 0xa8e8b8, 1.2, .8, -.5, 1); }
}
function wildInteract(cand) {
  for (const n of nodes) if (!n.readyAt)
    cand(n.x, n.z, 2.3, GATHER[n.kind].label, () => {
      n.readyAt = elapsed + GATHER[n.kind].respawn; setNodeScale(n, .001);
      kernel.trade?.addMaterial(GATHER[n.kind].material, 1 + (Math.random() < .35 ? 1 : 0) + (kernel.trade?.gatherBonus?.() || 0)); /* 種子包額外收穫 */
      kernel.burst?.(n.x, n.y + .9, n.z, 20, 0xffc4dc, 1.8, 1.0, -.8, 1.3);
      kernel.Snd?.ui();
    }, n.y);
}

export function register(context) {
  kernel = context;
  kernel.WILD_BOUNDARY_R = WILD_BOUNDARY_R;
  kernel.WILD_ZONES = WILD_ZONES;
  kernel.updateWild = updateWild;
  kernel.wildInteract = wildInteract;
  kernel.gatherNodes = nodes;
}
export async function init(context) {
  kernel = context;
  buildBoundary();
  WILD_ZONES.forEach((z, i) => buildZone(z, 4700 + i * 131));
  buildGatherNodes();
  kernel._mark?.('wild-expansion');
}
