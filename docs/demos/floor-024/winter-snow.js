// A thin cover of snow on every upward-facing surface, as a mask in the shader of the scene's own materials. No DOM here.
// The materials are patched a few at a time and only once snow is wanted, so a clear day never pays for it; the amount is one shared uniform.
import * as T from 'three';
import { patchMaterial } from '../../shared/anime/patch-material.js';

const colour = new T.Color(0xeaf1ff);

export function createSnowCover(scene, {perFrame = 5, rescan = 180} = {}) {
  const amount = {value:0}, done = new WeakSet(), queue = [];
  let frames = 0, level = 0;
  const key = {value:colour};

  // Keeps the shader changes and the key each material has: the walls of the town and a plain stone must not share one program.
  function patch(material) {
    patchMaterial(material,'snow',shader => {
      shader.uniforms.uSnow = amount;
      shader.uniforms.uSnowColour = key;
      shader.fragmentShader = 'uniform float uSnow;\nuniform vec3 uSnowColour;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\n  float snowUp = smoothstep(.72,.9,inverseTransformDirection(normal,viewMatrix).y);\n  diffuseColor.rgb = mix(diffuseColor.rgb,uSnowColour,uSnow*snowUp*.8);');
    });
  }

  function scan() {
    scene.traverse(o => {
      if (!o.isMesh || o.isSkinnedMesh || o.userData.noSnow) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m || done.has(m)) continue;
        done.add(m);
        if (m.isMeshStandardMaterial && !m.transparent && !m.userData.noSnow) queue.push(m);
      }
    });
  }

  return {
    amount,
    get waiting() { return queue.length; },
    // Patches everything that is in the scene now, before its first picture: the program is then built once, not again when snow is first wanted.
    prepare() { scan(); while (queue.length) patch(queue.shift()); },
    // `want` is 0..1: how much snow the weather asks for right now.
    update(want, dt) {
      level += (want-level)*(1-Math.exp(-dt*.6));
      if (Math.abs(level-want) < .003) level = want;
      amount.value = level;
      if (want <= 0 && level <= 0) return;
      if (frames++ % rescan === 0) scan();
      for (let i = 0; i < perFrame && queue.length; i++) patch(queue.shift());
    },
  };
}
