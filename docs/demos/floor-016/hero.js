// 主角：骨架與動作沿用 docs/shared/avatar，只換上本層自己的模型 assets/hero.glb。劍掛在左腰，收劍時右手真的把劍送回劍鞘。第 16、33 層共用同一份。
// ai_assisted: true，human_reviewed: false。
import * as THREE from 'three';
import { loadKiritoAvatar } from '../../shared/avatar/kirito-rig.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), SWORD = { id: 'hero_sword', targetLength: .98, sheathColor: 0x4a2e1e, trimColor: 0xb07250 }, AT = v3(.195, .965, .085), DOWN = v3(.2, -.86, -.46).normalize();
/** 甲片的底色偏藍，在戶外又反射天空，會像上了藍漆。只把「偏藍的金屬」拉回銀色，銅邊、布料與護目鏡的藍綠鏡片不動；反射進來的藍天和綠林也收掉大半顏色 */
function silver(m) {
  if (!m.isMeshStandardMaterial || m.userData.silver) return; m.userData.silver = true; const old = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (q, r) => { old?.call(m, q, r); q.fragmentShader = q.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  float plate = smoothstep(.08, .4, metalnessFactor) * smoothstep(-.02, .05, diffuseColor.b - diffuseColor.r) * (1. - smoothstep(.02, .1, diffuseColor.g - max(diffuseColor.r, diffuseColor.b * .8)) * step(diffuseColor.r, diffuseColor.g * .6));\n  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3, .5, .2))) * vec3(1.16, 1.02, .84), plate);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, vec3(dot(reflectedLight.indirectSpecular, vec3(.3, .5, .2))) * vec3(1.05, 1., .94), plate * .8);'); }; m.customProgramCacheKey = () => (key?.() || '') + 'silver';
}
/** 載入主角並把劍鞘從背上移到左腰。模型讀不到時，共用載入器會自己退回預設主角，劍也留在背上 */
export async function loadHero(url) {
  const a = await loadKiritoAvatar({ form: 'relaxed', playerUrl: url, weaponPreset: SWORD, offhandPreset: null }), body = a.group.children[0]; let sk = null; a.group.traverse(o => { if (o.isSkinnedMesh) { sk ||= o.skeleton; [o.material].flat().forEach(silver); } });
  const i = sk ? sk.bones.findIndex(b => b.name === 'Pelvis') : -1, s = a.group.getObjectByName('KiritoBackSocketR'); if (i < 0 || !s) return a; body.position.x = body.position.z = 0; // 斗篷會把外框往後拉，中心要改以骨盆為準
  const hip = a.hip = new THREE.Group(); new THREE.Matrix4().compose(AT, new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), DOWN), v3(1, 1, 1)).premultiply(sk.boneInverses[i]).decompose(hip.position, hip.quaternion, hip.scale); sk.bones[i].add(hip); hip.add(s); s.position.set(0, 0, 0); s.quaternion.identity(); return a;
}
/** 收劍：右手帶著劍伸到左腰，劍入鞘以後手才放開。每幀呼叫 update(dt, 想不想收)；want 變成 false 就中斷 */
export function createSheath(avatar, reach) {
  const p = v3(), f = v3(), t = v3(), q = new THREE.Quaternion(), pole = v3(-.9, -.5, .1); let k = 0;
  return { get busy() { return k > 0; }, update(dt, want) {
    if (!want || !avatar.hip || !reach.ok) { if (want) avatar.setForm('relaxed'); if (k > 0) { k = 0; reach.free(-1); } return; }
    k += dt; avatar.hip.updateWorldMatrix(true, false); avatar.hip.getWorldPosition(p); avatar.group.getWorldQuaternion(q); t.copy(DOWN).applyQuaternion(q); f.set(.62, .1, .5).applyQuaternion(q); p.addScaledVector(t, -.13).addScaledVector(f, -.03); reach.to(-1, p, f, t, pole, .9);
    if (k > .42) { avatar.setForm('relaxed', { animate: false }); reach.free(-1); k = 0; }
  } };
}
