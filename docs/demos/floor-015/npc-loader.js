// 本層居民的載入快取：同一個 GLB 只下載、解碼一次，貼圖共用；骨架、幾何與材質每位各有一份，改其中一位不會動到別人。
// 只在本層生效，綁骨仍用全塔共用的 rig-loader.js，該檔不需要為本層修改。
// ai_assisted: true · human_reviewed: false
import * as THREE from 'three';
import { ROLE_TUNE, buildAutoSkinnedHumanoid, detectNativeHumanBones, getSmartGltfLoader, loadModelFromUrl } from '../../shared/models/rig-loader.js';

const sources = new Map();

function loadSource(url) {
  let source = sources.get(url);
  if (!source) {
    source = getSmartGltfLoader().loadAsync(url).then((gltf) => {
      const model = gltf.scene;
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      model.traverse((o) => {
        // disc/core-swap.js 看到這個標記就不會釋放貼圖，其他居民可能還在用
        for (const m of o.isMesh ? [o.material].flat() : []) for (const v of Object.values(m ?? {})) if (v?.isTexture) v.userData._sharedRigTemplate = true;
      });
      return { model, box, size: box.getSize(new THREE.Vector3()), center: box.getCenter(new THREE.Vector3()), skinned: detectNativeHumanBones(model).hasNativeSkin };
    }).catch(() => { sources.delete(url); return null; });
    sources.set(url, source);
  }
  return source;
}

/** 用法同 loadModelFromUrl；載入失敗回傳 null。自帶骨架或不需綁骨的模型直接交給共用載入器 */
export async function loadNpcModel(url, options = {}) {
  const { targetHeight, role, enableAutoRig = true, frustumCulled = true } = options;
  if (!enableAutoRig || !ROLE_TUNE[role]?.autoRig || !targetHeight) return loadModelFromUrl(url, options);
  const source = await loadSource(url);
  if (!source) return null;
  if (source.skinned) return loadModelFromUrl(url, options);
  const rig = buildAutoSkinnedHumanoid(source.model, source.box, source.size, source.center, targetHeight, role, { frustumCulled });
  return { ...rig, model: rig.group, hasSkin: true, isProceduralRig: true };
}
