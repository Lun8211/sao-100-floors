/**
 * One person of the crowd (villagers.js) with a skeleton of their own, so that they can walk and act. ai_assisted: true
 * `gone.value`: 0 = there, 1 = left out of the picture, for whoever stands before the camera (needs `coat` or `lit`; `coat.value` is that colour).
 * `coat`: a colour for the red (or, of the merchant, the blue-green) of the clothes; skin and leather keep theirs. With it, or with `lit`, `fill.value` is light of their own, for a close picture in the dark.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildAutoSkinnedHumanoid } from '../../floor-001/glb-rig-loader.js';
import { bindArms } from './arms.js';

function dye(material, coat, fill, gone) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCoat = coat; shader.uniforms.uFill = fill; shader.uniforms.uGone = gone;
    shader.fragmentShader = `uniform vec3 uCoat; uniform float uFill, uGone;\n${shader.fragmentShader}`.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uGone > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;').replace('#include <map_fragment>', !coat.dyes ? '#include <map_fragment>' : `#include <map_fragment>
      { float red = diffuseColor.r; float rest = max(diffuseColor.g, diffuseColor.b);   // crimson: hardly any green or blue in it
        diffuseColor.rgb = mix(diffuseColor.rgb, uCoat * red * 3.0 + rest * 0.35, smoothstep(0.62, 0.8, (red - rest) / max(red, 0.004)));
        diffuseColor.rgb = mix(diffuseColor.rgb, uCoat * rest * 2.2 + red * 0.35, smoothstep(0.45, 0.65, (rest - red) / max(rest, 0.004)) * step(0.35, min(diffuseColor.g, diffuseColor.b) / max(rest, 0.004))); }`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uFill;');
  };
  material.customProgramCacheKey = () => `floor31-coat-${!!coat.dyes}`;
}

// Soft round shadow under whoever walks. The shadow map of the town is not redrawn for them: a shadow in it would stay behind.
export function createFootShadow() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d'); const fade = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  fade.addColorStop(0, 'rgba(0,0,0,.62)'); fade.addColorStop(0.55, 'rgba(0,0,0,.34)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fade; ctx.fillRect(0, 0, 64, 64);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  mesh.name = 'foot_shadow'; mesh.renderOrder = 1; mesh.position.y = 0.035;
  return mesh;
}

export async function createWalker(kind, { tall = 1.72, coat, lit = false } = {}) {
  const { scene: file } = await new GLTFLoader().loadAsync(new URL(`../models/villagers/${kind}.glb`, import.meta.url).href);
  const near = file.getObjectByName('near'); const model = new THREE.Group(); model.add(near); model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const rig = buildAutoSkinnedHumanoid(model, box, box.getSize(new THREE.Vector3()), box.getCenter(new THREE.Vector3()), tall, 'npc', { frustumCulled: false });
  bindArms(rig, kind, tall);
  rig.fill = { value: 0 }; rig.gone = { value: 0 }; rig.coat = { value: new THREE.Color(coat ?? 0xffffff), dyes: !!coat };
  rig.group.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; if (coat || lit) for (const m of [o.material].flat()) dye(m, rig.coat, rig.fill, rig.gone); } });
  rig.group.add(createFootShadow());
  return rig;
}
