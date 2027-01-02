// 主角站在兩棟房子中間或南門樓裡時，鏡頭留在他身後，擋在中間的牆只在他周圍開一個洞（共用模組 S35）。
// 會變透的 shader 比較慢，所以每種材質另備一份，只在需要時換上。
import { createSeeThrough } from '../../shared/camera/see-through.js';

export function createGapWalls() {
  const sight = createSeeThrough({ tubeBase: .5, tubeGrow: .7, fadeIn: .2, fadeOut: .3 });
  const twins = new Map(), walls = [];
  let open = false;
  function twinOf(solid) {
    if (!twins.has(solid)) {
      const clear = solid.clone();
      clear.onBeforeCompile = solid.onBeforeCompile;   // clone() 不會帶走這兩個
      clear.customProgramCacheKey = solid.customProgramCacheKey;
      twins.set(solid, sight.patch(clear));
    }
    return twins.get(solid);
  }
  function wear(list, on) {
    for (const { mesh, solid, clear } of list) mesh.material = on ? clear : solid;
  }
  return {
    // compile(root) 會在換上變透材質的狀態下呼叫一次，讓 shader 先在背景編好。
    add(root, compile) {
      const list = [];
      root.traverse(mesh => {
        if (mesh.isMesh && mesh.material.isMeshStandardMaterial) list.push({ mesh, solid: mesh.material, clear: twinOf(mesh.material) });
      });
      wear(list, true);
      const compiled = compile(root);
      wear(list, open);
      walls.push(...list);
      return compiled;
    },
    update(hero, dt, on) {
      if (on && !open) {
        // 顏色和燈光亮度會隨時間改變，換上前先對齊。
        for (const [solid, clear] of twins) { clear.color.copy(solid.color); clear.emissiveIntensity = solid.emissiveIntensity; clear.envMapIntensity = solid.envMapIntensity; }
        wear(walls, open = true);
      }
      sight.update(hero, dt, on);
      if (!on && open && sight.uniforms.sightStrength.value === 0) wear(walls, open = false);
    },
  };
}
