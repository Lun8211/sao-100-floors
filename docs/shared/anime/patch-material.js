// Adds one more shader change to a material without losing what is there. three.js draws two materials with one program when their
// keys are equal, and its own key is the text of onBeforeCompile. Two traps follow:
//   - a new onBeforeCompile that does not call the old one drops the old change (an outline light that is gone after the first hit);
//   - values read from outside the function (a scale, another hook) are not in its text, so different materials get the same program,
//     and the one compiled first wins.
// patchMaterial keeps the old hook and puts both into the key. No import: works with any three.js.

/** The key the material has now. Its own function is asked each time, three's default is read once, before the hook changes. */
function keyOf(material) {
  const key = material.customProgramCacheKey;
  if (key && Object.hasOwn(material, 'customProgramCacheKey')) return () => key.call(material);
  const text = key ? key.call(material) : String(material.onBeforeCompile ?? '');
  return () => text;
}

/**
 * tag: names this change; put every value into it that alters the shader text, e.g. `tiles ${scale}`.
 * change(shader, renderer): runs after what the material had before.
 */
export function patchMaterial(material, tag, change) {
  const before = material.onBeforeCompile, key = keyOf(material);
  material.onBeforeCompile = (shader, renderer) => { before?.call(material, shader, renderer); change(shader, renderer); };
  material.customProgramCacheKey = () => `${key()}|${tag}`;
  material.needsUpdate = true;
  return material;
}

/** material.clone() leaves both hooks behind. This copy keeps them. */
export function cloneMaterial(material) {
  const copy = material.clone();
  for (const name of ['onBeforeCompile', 'customProgramCacheKey']) if (Object.hasOwn(material, name)) copy[name] = material[name];
  return copy;
}
