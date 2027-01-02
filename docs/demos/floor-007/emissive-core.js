// emissive-core.js — 發光物件分層（body／core／frame）
// 規格：調亮只動 core，body/frame 不洗白；日夜只切 core 參數表。
// 合批單位＝層×材質：同層同材質靜態件用單一 InstancedMesh，不逐件 draw。
// core 不投射陰影。隔離檢視：?coreLayer=body|core|frame（預設 all）；
// 亮度掃描：?coreLevel=low|mid|high 覆寫 core 強度；rollback：?coreLayering=0 退回單層。

export const CORE_LAYERS = ['body', 'core', 'frame'];
export const layerName = (prefix, layer) => `${prefix}_${layer}`;
export const layerNamesFor = (prefix) => CORE_LAYERS.map((l) => layerName(prefix, l));

// core 參數獨立存：日夜切換只改這張表，body/frame 參數不動。
// 數值沿用既有天空時間的水晶強度（morning/noon 0、golden .7、night 1.35）：夜裡是溫光寶石，不做霓虹。
export const CORE_INTENSITY_BY_SKY = { morning: 0, noon: 0, golden: 0.7, night: 1.35 };
export const CORE_LEVELS = { low: 0.6, mid: 1.4, high: 2.4 };

export const CRYSTAL_RING = { count: 16, radius: 13.2, y: 9.6, prefix: 'crystal_ring' };
export const crystalInstanceName = (i, layer) =>
  layerName(`crystal_${String(i).padStart(2, '0')}`, layer);

// 三層材質參數（純資料，測試可直接驗；createCrystalMaterials 才綁 THREE）。
export const CRYSTAL_MATERIAL_PARAMS = {
  body: { color: 0x8a6a4a, emissive: 0x000000, emissiveIntensity: 0, roughness: 0.85, metalness: 0.05 },
  core: { color: 0xffd166, emissive: 0xff9f1c, emissiveIntensity: 0, roughness: 0.3, metalness: 0 },
  frame: { color: 0x6b4f1d, emissive: 0x000000, emissiveIntensity: 0, roughness: 0.38, metalness: 0.72 },
};

export function parseCoreFlags(search = '') {
  const q = new URLSearchParams(search);
  const layer = q.get('coreLayer');
  const level = q.get('coreLevel');
  return {
    layering: q.get('coreLayering') !== '0',
    isolate: CORE_LAYERS.includes(layer) ? layer : null,
    level: level in CORE_LEVELS ? CORE_LEVELS[level] : null,
  };
}

// 賭場水晶燈環：第一個套用對象。16 顆 × 三層，合批為 3 個 InstancedMesh。
// body＝石質燈座（受光、emissive 0）；core＝八面體發光芯（不投陰影）；
// frame＝金屬環框（給芯邊界）。回傳 layers 供合批排除／LOD，update(t) 驅動 core/frame 自轉，body 燈座固定不轉。
export function buildCrystalRing(THREE, parent, flags = parseCoreFlags()) {
  const { count, radius, y, prefix } = CRYSTAL_RING;
  const materials = {};
  for (const layer of CORE_LAYERS) {
    materials[layer] = new THREE.MeshStandardMaterial({ ...CRYSTAL_MATERIAL_PARAMS[layer] });
    materials[layer].name = layerName(prefix, layer);
  }
  const geometries = {
    body: new THREE.CylinderGeometry(0.18, 0.32, 0.4, 6),
    core: new THREE.OctahedronGeometry(0.45),
    frame: new THREE.TorusGeometry(0.52, 0.045, 8, 24),
  };
  const yOffset = { body: -0.62, core: 0, frame: 0 };
  const layers = {};
  for (const layer of CORE_LAYERS) {
    const im = new THREE.InstancedMesh(geometries[layer], materials[layer], count);
    im.name = layerName(prefix, layer);
    im.castShadow = layer !== 'core';
    im.receiveShadow = layer === 'body';
    im.visible = !flags.isolate || flags.isolate === layer;
    parent.add(im);
    layers[layer] = im;
  }
  const dummy = new THREE.Object3D();
  const place = (t) => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const x = Math.cos(a) * radius, z = Math.sin(a) * radius;
      for (const layer of CORE_LAYERS) {
        dummy.position.set(x, y + yOffset[layer], z);
        dummy.rotation.order = 'YXZ'; // frame 環保持水平，繞 Y 自轉不翻滾
        dummy.rotation.set(layer === 'frame' ? Math.PI / 2 : 0, layer === 'body' ? 0 : t * 0.8 + i, 0); // body 燈座固定不轉，core/frame 自轉
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        layers[layer].setMatrixAt(i, dummy.matrix);
      }
    }
    for (const layer of CORE_LAYERS) layers[layer].instanceMatrix.needsUpdate = true;
  };
  place(0);
  let skyIntensity = 0;
  const applyIntensity = () => {
    materials.core.emissiveIntensity = flags.level ?? skyIntensity;
  };
  return {
    layers,
    materials,
    // 合批排除／距離 LOD 用：三層 InstancedMesh（非逐件 mesh）。
    crystalLights: CORE_LAYERS.map((l) => layers[l]),
    update: place,
    setSkyTime(key) {
      skyIntensity = CORE_INTENSITY_BY_SKY[key] ?? 0;
      applyIntensity();
    },
    setCoreIntensity(v) { skyIntensity = v; applyIntensity(); },
    stats: {
      instances: count,
      meshes: CORE_LAYERS.length,
      shadowCasters: CORE_LAYERS.filter((l) => l !== 'core').length,
      casterInstances: count * 2,
    },
  };
}

// rollback（?coreLayering=0）：退回分層前單層八面體，同一 core 材質、單一 InstancedMesh。
export function buildCrystalRingLegacy(THREE, parent) {
  const { count, radius, y, prefix } = CRYSTAL_RING;
  const material = new THREE.MeshStandardMaterial({ ...CRYSTAL_MATERIAL_PARAMS.core });
  material.name = layerName(prefix, 'core');
  const im = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.45), material, count);
  im.name = layerName(prefix, 'core');
  im.castShadow = true; im.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const place = (t) => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * radius, y, Math.sin(a) * radius);
      dummy.rotation.set(0, t * 0.8 + i, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
  };
  place(0);
  parent.add(im);
  return {
    layers: { core: im },
    materials: { core: material },
    crystalLights: [im],
    update: place,
    setSkyTime(key) { material.emissiveIntensity = CORE_INTENSITY_BY_SKY[key] ?? 0; },
    setCoreIntensity(v) { material.emissiveIntensity = v; },
    stats: { instances: count, meshes: 1, shadowCasters: 1, casterInstances: count },
  };
}
