/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 探索物件（擴充 2026-12-15）
 * 職責：隱藏寶箱、觀景點、收集品（水晶碎片／軍徽／冰晶，InstancedMesh）、
 *       探索光柱（InstancedMesh）。狀態與結算在 systems/expansion.js，
 *       本檔只建模型與登記座標（kernel.xProps）。
 * 依賴：std/MAT/scene/makeTex/solid
 */

let kernel;

export const CHESTS = [
  { id: "vault",    name: "兵營密室寶箱", x: 37.3,  y: 0.14,  z: -33.8, ry: 0,        col: 6400, heal: 2, ingot: 1 },
  { id: "tower",    name: "瞭望塔寶箱",   x: -41.7, y: 10.34, z: 26.2,  ry: -0.6,     col: 3500, heal: 1 },
  { id: "bath",     name: "浴場後巷寶箱", x: -36,   y: 0,     z: -17.9, ry: 0.3,      col: 2200,  heal: 1 },
  { id: "snow",     name: "水晶柱群寶箱", x: -77.5, y: 0,     z: 4.5,   ry: 1.1,      col: 4400, heal: 2 },
  { id: "canyon",   name: "峽谷路邊寶箱", x: 86,    y: 0,     z: 11.5,  ry: -1.2,     col: 5500, heal: 1 },
];

export const VIEWPOINTS = [
  { id: "tower",  name: "瞭望塔頂",     x: -43.6, y: 10.34, z: 26.6,  desc: "鋼鐵之城與雪原盡收眼底，探索點已標記到地圖。" },
  { id: "wall",   name: "西牆巡邏道",   x: -48,   y: 6.6,   z: -14,   desc: "水晶柱群在冷光裡發亮，白龍巢穴就在西山深處。" },
  { id: "hq",     name: "血盟總部前",   x: 0,     y: 0,     z: -14.5, desc: "銀槍與玫瑰窗。樓上帕尼的神聖龍聯合，正盯著這裡。" },
  { id: "nest",   name: "白龍巢穴邊緣", x: -81,   y: 0,     z: -9,    desc: "反水晶力場嗡嗡作響。白天採錠，夜裡……自己保重。" },
  { id: "canyon", name: "峽谷大道",     x: 68,    y: 0,     z: 4,     desc: "乾燥揚塵，迷宮塔立在裂谷盡頭。東邊是另一個世界。" },
  { id: "pond",   name: "釣魚池棧道",   x: -20.7, y: 0.42,  z: -13,   desc: "錦鯉在水面下慢慢游。格朗札姆難得的安靜角落。" },
];

export const COLLECTIBLES = {
  crystal: [
    ["c1", 4, 1.7, 10], ["c2", -23, 1.5, -18.6], ["c3", -10.8, 1.8, 30.5],
    ["c4", 41, 2.3, 25.5], ["c5", 29, 1.9, -13], ["c6", -48, 8.3, -18],
    ["c7", -44.6, 11.7, 26.2], ["c8", -36.5, 2.1, -10], ["c9", -70, 2.1, 19.5],
    ["c10", 56, 1.9, 0.5], ["c11", 39.5, 1.9, -24], ["c12", -30.6, 2.7, 17.4],
  ].map(a => ({ id: a[0], x: a[1], y: a[2], z: a[3] })),
  badge: [
    ["b1", 6.8, 2.7, -17.8], ["b2", -14, 6.3, -7], ["b3", 37, 2.0, 12.4],
    ["b4", 48, 8.4, -14], ["b5", 26, 6.3, 11.5], ["b6", -18.6, 5.7, -13],
    ["b7", -68, 2.3, 27], ["b8", 34.6, 1.9, -33.9],
  ].map(a => ({ id: a[0], x: a[1], y: a[2], z: a[3] })),
  ice: [
    ["i1", -58, 1.3, 24], ["i2", -62, 1.3, 31], ["i3", -68, 1.3, 34],
    ["i4", -74, 1.3, 31], ["i5", -78, 1.3, 25], ["i6", -75, 1.3, 20.5],
    ["i7", -68, 1.3, 19.5], ["i8", -61, 1.3, 20.5], ["i9", -64, 1.3, 27],
    ["i10", -72, 1.3, 27],
  ].map(a => ({ id: a[0], x: a[1], y: a[2], z: a[3] })),
};

function buildChest(def) {
  const g = new kernel.THREE.Group();
  g.position.set(def.x, def.y, def.z); g.rotation.y = def.ry;
  const base = new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(1.15, 0.62, 0.8), kernel.MAT.wood);
  base.position.y = 0.31; base.castShadow = true; base.receiveShadow = true; g.add(base);
  [-0.38, 0.38].forEach(xo => {
    const band = new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(0.14, 0.66, 0.84), kernel.MAT.darkSteel);
    band.position.set(xo, 0.32, 0); g.add(band);
  });
  const glow = new kernel.THREE.Mesh(new kernel.THREE.PlaneGeometry(0.95, 0.6),
    new kernel.THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0, side: kernel.THREE.DoubleSide }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.64; g.add(glow);
  const lidPivot = new kernel.THREE.Group(); lidPivot.position.set(0, 0.62, -0.4); g.add(lidPivot);
  const lid = new kernel.THREE.Mesh(new kernel.THREE.CylinderGeometry(0.42, 0.42, 1.15, 12, 1, false, 0, Math.PI), kernel.MAT.darkWood);
  lid.rotation.z = Math.PI / 2; lid.rotation.y = Math.PI / 2; lid.position.set(0, 0, 0.4);
  lid.castShadow = true; lidPivot.add(lid);
  const lock = new kernel.THREE.Mesh(new kernel.THREE.BoxGeometry(0.22, 0.3, 0.1), kernel.MAT.brass);
  lock.position.set(0, 0.52, 0.44); g.add(lock);
  const gem = new kernel.THREE.Mesh(new kernel.THREE.OctahedronGeometry(0.11, 0), kernel.MAT.crystal);
  gem.position.set(0, 0.52, 0.52); g.add(gem);
  kernel.scene.add(g);
  kernel.solid(def.x, def.z, 1.25, 0.95, def.y, def.y + 1.0);
  return { ...def, g, lidPivot, glow, opened: false, openT: 0 };
}

function badgeTexture() {
  return kernel.makeTex(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128);
    g.fillStyle = "#e9e4da"; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill();
    g.strokeStyle = "#b08a3e"; g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.stroke();
    g.fillStyle = "#a51f1c"; g.fillRect(54, 24, 20, 80); g.fillRect(32, 46, 64, 20);
  }, false);
}

export function register(context) {
  kernel = context;
  kernel.xProps = kernel.xProps || {};
}

export async function init(context) {
  kernel = context;
  const THREE = kernel.THREE;
  const chests = CHESTS.map(buildChest);

  // collectibles: one InstancedMesh per kind (draw-call friendly)
  const mkInstanced = (geo, mat, list) => {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;
    kernel.scene.add(im);
    return im;
  };
  const crystalGeo = new THREE.OctahedronGeometry(0.34, 0); crystalGeo.scale(1, 1.65, 1);
  const crystalMat = kernel.std({ color: 0x9fd4e8, emissive: 0x2a7ca8, emissiveIntensity: 1.15, roughness: .1, metalness: .15, transparent: true, opacity: .95 });
  const badgeGeo = new THREE.CircleGeometry(0.36, 24);
  const badgeMat = new THREE.MeshBasicMaterial({ map: badgeTexture(), transparent: true, side: THREE.DoubleSide });
  const iceGeo = new THREE.OctahedronGeometry(0.42, 0); iceGeo.scale(1, 1.8, 1);
  const iceMat = kernel.std({ color: 0xcfeefc, emissive: 0x3a9cc8, emissiveIntensity: 1.3, roughness: .08, transparent: true, opacity: .96 });

  const collectibles = {
    crystal: { list: COLLECTIBLES.crystal, mesh: mkInstanced(crystalGeo, crystalMat, COLLECTIBLES.crystal), label: "水晶碎片" },
    badge: { list: COLLECTIBLES.badge, mesh: mkInstanced(badgeGeo, badgeMat, COLLECTIBLES.badge), label: "血盟軍徽" },
    ice: { list: COLLECTIBLES.ice, mesh: mkInstanced(iceGeo, iceMat, COLLECTIBLES.ice), label: "冰晶" },
  };

  // light pillars at viewpoints + chests
  const pillarSpots = [
    ...VIEWPOINTS.map(v => ({ x: v.x, y: v.y, z: v.z, kind: "view", id: v.id })),
    ...CHESTS.map(c => ({ x: c.x, y: c.y, z: c.z, kind: "chest", id: c.id })),
  ];
  const pillarGeo = new THREE.CylinderGeometry(0.34, 0.55, 15, 12, 1, true);
  pillarGeo.translate(0, 7.5, 0);
  const pillarMat = new THREE.MeshBasicMaterial({
    color: 0x9fd4f0, transparent: true, opacity: 0.16, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const pillars = new THREE.InstancedMesh(pillarGeo, pillarMat, pillarSpots.length);
  pillars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  pillars.frustumCulled = false;
  kernel.scene.add(pillars);

  kernel.xProps.chests = chests;
  kernel.xProps.viewpoints = VIEWPOINTS;
  kernel.xProps.collectibles = collectibles;
  kernel.xProps.pillars = { mesh: pillars, spots: pillarSpots, mat: pillarMat };
}
