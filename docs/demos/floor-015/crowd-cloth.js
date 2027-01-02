// ai_assisted: true · human_reviewed: true
/**
 * SAO 100 Floors — Floor 015 how the passers-by of Brinehold are dressed
 * The shared crowd paints a whole body in two colours. Here every garment keeps the colour group it was painted in, the
 * dyes only turn its hue; cloth gets folds, a weave close by and street dust at the hem, and everybody stands in the same
 * skylight as the houses. `castWalk` lets the baked walk throw a shadow.
 */
import * as THREE from 'three';
import { walkShader } from '../../shared/town-life/index.js';
import { SKYLIGHT_GLSL, skylight } from './world-skylight.js';

export function dressCrowd(s) {
  Object.assign(s.uniforms, skylight);
  s.vertexShader = 'varying vec3 vTw; varying float vTy;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvTw = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vTy = transformed.y;');
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vTw; varying float vTy; float tCloth = 1.0, tLum = 0.0, tRough = 0.86;\n${SKYLIGHT_GLSL}`)
    .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      {
        vec3 c = sampledDiffuseColor.rgb; float l = dot(c, vec3(0.299, 0.587, 0.114)), mx = max(c.r, max(c.g, c.b)), sat = (mx - min(c.r, min(c.g, c.b))) / max(mx, 0.001);
        float warm = smoothstep(0.0, 0.03, c.r - c.g) * step(c.b, c.g) * smoothstep(0.30, 0.45, sat), skin = warm * smoothstep(0.24, 0.36, l) * (1.0 - smoothstep(0.74, 0.86, sat));
        float pale = smoothstep(0.24, 0.42, l) * (1.0 - smoothstep(0.24, 0.42, sat)), line = 1.0 - smoothstep(0.008, 0.03, l);
        vec3 dye = vDark / max(dot(vDark, vec3(0.299, 0.587, 0.114)), 0.02), linen = vLight / max(dot(vLight, vec3(0.299, 0.587, 0.114)), 0.02);
        vec3 k = mix(c, dye * l * 0.92, (1.0 - warm) * (1.0 - pale) * (1.0 - line) * (1.0 - vHead) * 0.85); // coloured cloth: another dye, the same folds
        k = mix(k, linen * l * l * 0.60, pale * (1.0 - 0.8 * vHead));                       // linen: deeper folds, never pure white
        k = mix(k, vHair * clamp(l / 0.09, 0.45, 2.2), vHead * warm * (1.0 - smoothstep(0.045, 0.085, l)));
        k = mix(k, mix(vec3(l), c, 0.72) * 0.72, warm * (1.0 - skin) * smoothstep(0.10, 0.20, l)); // bright red and yellow: faded by sun and salt
        k = mix(k, mix(vec3(l), c, 0.86) * vec3(0.93, 0.86, 0.82), skin);
        tCloth = (1.0 - skin) * (1.0 - vHead); tLum = dot(texture2D(map, vMapUv, 1.5).rgb, vec3(0.299, 0.587, 0.114)); tRough = mix(0.90, 0.56, max(skin, warm * (1.0 - smoothstep(0.08, 0.16, l))));
        float d = distance(vTw, cameraPosition), near_ = 1.0 - smoothstep(3.0, 11.0, d);
        vec2 w = vMapUv * 760.0; k *= 1.0 + tCloth * near_ * 0.13 * sin(w.x + w.y) * cos(w.x * 0.5 - w.y);
        k *= 1.0 + tCloth * 0.16 * (sin(vMapUv.x * 61.0 + sin(vMapUv.y * 47.0) * 2.0) * sin(vMapUv.y * 53.0 + vMapUv.x * 19.0)); // worn and washed unevenly
        k = mix(k, vec3(0.115, 0.092, 0.068) * (0.6 + l), smoothstep(0.50, 0.03, vTy) * 0.55); // dust of the street
        diffuseColor.rgb = k;
      }`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tRough;')
    .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
      { // the painted folds stand out from the cloth
        float h = sqrt(tLum) * 0.020 * tCloth; vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), r1 = cross(q1, normal), r2 = cross(normal, q0); float dt_ = dot(q0, r1);
        normal = normalize(abs(dt_) * normal - sign(dt_) * (clamp(dFdx(h), -0.0025, 0.0025) * r1 + clamp(dFdy(h), -0.0025, 0.0025) * r2)); }`)
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{ float o = mix(0.30, 1.0, skyOpen(vTw, vec3(0.0, 1.0, 0.0)).x); reflectedLight.indirectDiffuse *= o; reflectedLight.indirectSpecular *= o; reflectedLight.indirectDiffuse += diffuseColor.rgb * lampPool() * 0.8; }');
}

/** Gives a crowd mesh a depth material that walks like the body does. */
export function castWalk(mesh, frames) {
  const probe = { uniforms: {}, vertexShader: '', fragmentShader: '' }; mesh.material.onBeforeCompile(probe);
  const m = mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = walkShader(probe.uniforms.vat.value, frames); m.customProgramCacheKey = () => 'f015-town-crowd-depth-1';
}
