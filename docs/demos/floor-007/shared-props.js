// shared-props.js — 延後載入已實查存在的共用 .glb（相對路徑零複製）
// 授權：repo 雙授權，程式 MIT、創作資產 CC BY-SA 4.0（見 repo LICENSE）；本檔自寫。
// docs/shared/models/manifest.json 實查（2026-12-15，schema 1.1）：
//   prop_guild_quest_board 1999 KB / 95000 tris / target 2.8m / floors_usable 001-100 / CC BY-SA 4.0
//   prop_labyrinth_iron_chest_closed 1808 KB / 94998 tris / target 0.95m / floors_usable 001-100 / CC BY-SA 4.0
//   npc_intel_ranger 2379 KB / 147534 tris / target 1.72m / floors_usable 001-100 / CC BY-SA 4.0
// 三件合計約 6.2 MB、337532 tris，效能負擔不輕：預設只載公告牆一件（約 2.0 MB／95000 tris）
// 先試截圖對照風格與幀率，寶箱與灰帽以 ?sharedGlb=all opt-in，?sharedGlb=none 全關；
// eco 跳過、idle 延後逐件載入、失敗 warn 降級，
// 手機幀率未實機（provisional）。位置與朝向 provisional 待實機截圖對位。
// 共用模型只用 floors_usable 含 001-100 者；火龍維持 boss-aghyellr.js 程序化實作（維護者 PR #337 裁決）。
// 快取在 env-model-loader 的 _rawCache（單次下載＋clone）；本檔不重複快取，避免骨骼模型 clone 失真。
// 香料攤用市集推車（鐵匠攤語意不符）；迷宮塔程序化版已在正確位置，不再疊共用塔模型
const ENV = [
  { id: 'spiceStall', file: 'env_market_cart.glb', opts: { targetHeight: 3.2, sinkY: 0.04, preset: 'prop' }, pos: [18, 0.04, 24], rotY: -0.8 },
];
export const SHARED_GLB = Object.freeze([
  Object.freeze({ id: 'questBoard', file: '../../shared/models/props/prop_guild_quest_board.glb', targetHeight: 2.8, sizeKb: 1999, triangles: 95000, floorsUsable: '001-100', license: 'CC BY-SA 4.0', parent: 'scene', pos: [12, 0, 32], rotY: -0.4 }),
  Object.freeze({ id: 'chamberChest', file: '../../shared/models/props/prop_labyrinth_iron_chest_closed.glb', targetHeight: 0.95, sizeKb: 1808, triangles: 94998, floorsUsable: '001-100', license: 'CC BY-SA 4.0', parent: 'chamber', pos: [-4.2, -4.5, 4.7], rotY: 0.3 }),
  Object.freeze({ id: 'greyHat', file: '../../shared/models/npcs/npc_intel_ranger.glb', targetHeight: 1.72, sizeKb: 2379, triangles: 147534, floorsUsable: '001-100', license: 'CC BY-SA 4.0', parent: 'scene', pos: [8, 0, 26], rotY: -0.6 }),
]);
export function sharedGlbPlan(eco = false, mode = 'board') {
  if (eco || mode === 'none') return [];
  if (mode === 'all') return [...SHARED_GLB];
  return SHARED_GLB.filter((x) => x.id === 'questBoard');
}
export function scaleForHeight(nativeHeight, targetHeight) {
  if (!(nativeHeight > 0) || !(targetHeight > 0)) throw new RangeError('height must be > 0');
  return targetHeight / nativeHeight;
}
export function initSharedProps(scene, { eco = false, lite = false, getChamber = null, sharedGlb = 'board', onModel } = {}) {
  const loaded = {};
  let ally = null, allyTimer = 0;
  if (eco) return { loaded, triggerSwitchAlly: () => false };
  // timeout 必填：同共用天空，每幀算圖時無 timeout 的 idle 回呼可能永遠不跑。
  const defer = window.requestIdleCallback
    ? (fn) => requestIdleCallback(fn, { timeout: 4000 })
    : (fn) => setTimeout(fn, 600);
  defer(async () => {
    try {
      const { loadEnvGlb } = await import('../floor-001/env-model-loader.js');
      for (const item of lite ? [] : ENV) { // lite（手機幾何檔）：每件約 10 萬面，不載
        try {
          const res = await loadEnvGlb(item.file, item.opts);
          if (!res?.group) continue;
          res.group.position.set(...item.pos);
          res.group.rotation.y = item.rotY;
          scene.add(res.group);
          onModel?.(res.group);
          loaded[item.id] = res.group;
        } catch (err) { console.warn('[floor-007] shared-prop 載入失敗', item.id, err); }
      }
    } catch (err) { console.warn('[floor-007] env-model-loader 載入失敗，共用模型缺席', err); }
    try {
      const { loadSmartGlb } = await import('../floor-001/glb-rig-loader.js');
      const res = await loadSmartGlb('ally_rapier_fencer.glb', { targetHeight: 1.64, role: 'ally' });
      if (res?.group) { res.group.visible = false; scene.add(res.group); ally = res; loaded.switchAlly = res.group; }
    } catch (err) { console.warn('[floor-007] Switch 隊友模型載入失敗，維持文字呈現', err); }
    // 共用庫（預設公告牆；?sharedGlb=all 加密室寶箱與灰帽）：逐件延後載入，任一失敗 warn 並保留程序化呈現。
    try {
      const [{ getSmartGltfLoader }, THREE] = await Promise.all([
        import('../floor-001/glb-rig-loader.js'), import('three'),
      ]);
      for (const item of sharedGlbPlan(eco || lite, sharedGlb)) {
        try {
          const gltf = await getSmartGltfLoader().loadAsync(item.file);
          const group = gltf?.scene;
          if (!group) throw new Error('loader returned empty scene');
          const box = new THREE.Box3().setFromObject(group);
          const nativeHeight = box.max.y - box.min.y;
          group.scale.setScalar(scaleForHeight(nativeHeight, item.targetHeight));
          const scaled = new THREE.Box3().setFromObject(group);
          group.position.set(item.pos[0], item.pos[1] - scaled.min.y, item.pos[2]);
          group.rotation.y = item.rotY;
          group.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
          const parent = item.parent === 'chamber' ? getChamber?.() : scene;
          if (!parent) throw new Error('chamber parent unavailable');
          parent.add(group);
          if (parent === scene) onModel?.(group);
          loaded[item.id] = group;
        } catch (err) { console.warn('[floor-007] shared glb 載入失敗，保留程序化呈現', item.id, err); }
      }
    } catch (err) { console.warn('[floor-007] shared glb loader 載入失敗，共用模型缺席', err); }
  });
  return {
    loaded,
    triggerSwitchAlly(playerPos, bossPos) {
      if (!ally?.group) return false;
      // playerPos 為玩家眼睛座標（explore.pos，地面+1.7m）；隊友模型原點在腳底，須扣眼高才不懸空。
      ally.group.position.set(playerPos.x + 2.2, playerPos.y - 1.7, playerPos.z - 1.5);
      ally.group.lookAt(bossPos.x, ally.group.position.y, bossPos.z);
      ally.group.visible = true;
      clearTimeout(allyTimer);
      allyTimer = setTimeout(() => { ally.group.visible = false; }, 3500);
      return true;
    },
  };
}
