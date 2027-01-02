// The short white flash of a struck body. It is added after the light, so it also shows on bodies whose colour comes from an emissive
// picture, and it keeps whatever the materials already do in their shaders (outline light, see-through). No extra draw.
import { cloneMaterial, patchMaterial } from '../anime/patch-material.js';

const list = material => Array.isArray(material) ? material : [material];

/**
 * root: the model. pick(material): which of its materials flash; by default those with light (they have `emissive`).
 * own: true gives this model materials of its own, needed when several models share theirs, or all of them would flash.
 * Make it at the first hit or, to avoid a pause then, while loading.
 */
export function createHitFlash(root, {own = false, pick = m => 'emissive' in m} = {}) {
  const amount = {value:0}, swapped = new Map(), materials = new Set();
  const flash = shader => {
    shader.uniforms.hitFlash = amount;
    shader.fragmentShader = 'uniform float hitFlash;\n'+shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight = mix(outgoingLight,vec3(1.),hitFlash);\n#include <opaque_fragment>');
  };
  const take = material => {
    if (!material || !pick(material)) return material;
    if (!swapped.has(material)) {
      const mine = own ? cloneMaterial(material) : material;
      patchMaterial(mine,'hit-flash',flash);
      swapped.set(material,mine);
      materials.add(mine);
    }
    return swapped.get(material);
  };
  root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    const next = list(o.material).map(take);
    o.material = Array.isArray(o.material) ? next : next[0];
  });
  return {
    materials:[...materials],
    /** 0 as painted, 1 white. */
    set(value) { amount.value = Math.min(1,Math.max(0,value)); },
    get value() { return amount.value; },
    /** Frees the copies made with `own`. The model goes with them. */
    dispose() { if (own) for (const m of materials) m.dispose?.(); materials.clear(); }
  };
}
