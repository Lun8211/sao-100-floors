// 第 61 层：夕暮沙滩的天然岩拱（2026-12-24 第三次重做）
//   自己雕的形状（地点的概念从哪里来写在 floors/floor-061/rumors/）：一整座又大又厚的深棕色海蚀岩横在沙滩上，洞又低又宽、只占一小块，左边一路连到沙丘里，右脚泡在海里；沙滩从洞底下穿过去，走得过去
//   形状＝先在电脑上雕好（十来块切面石接起来、挖洞、石块前后错开、裂缝、浪掏的凹槽、掉下来的大石头），存成 textures/arch.bin；
//   三份：近（0.42 米一格）、中（0.95 米，260 米外）、远（2.4 米，900 米外）。每个点存：朝向、看得到天空几成、凹缝多深、是不是棱、离沙地多高
//   石头用真的岩面照片（texkit.js 的 face，CC0）三个方向贴，颜色照原作调成深棕，加泡水的黑线和藤壶、低处积沙、顶上一点干草
import * as THREE from 'three';
import { NZ_U, NZ_GLSL } from './noise.js';
import { TK_GLSL } from './texkit.js';
import { loadGround } from './groundbin.js';

let BIN = null; export const ARCH_READY = loadGround([new URL('./textures/arch.bin', import.meta.url).href]).then((d) => { BIN = d; if (!d) console.warn('岩拱的形状档没载到，这次没有岩拱'); });

export function buildRockArch({ TK, ARCH }) {
  const none = { obj: new THREE.Object3D(), mat: null, tris: [0, 0, 0], hit: () => false, time() {} }; if (!BIN) return none;
  const geo = (k) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(BIN[k + '_p'], 3)); g.setAttribute('normal', new THREE.BufferAttribute(BIN[k + '_n'], 3)); g.setAttribute('aA', new THREE.BufferAttribute(BIN[k + '_a'], 4)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(BIN[k + '_i'].buffer, BIN[k + '_i'].byteOffset, BIN[k + '_i'].length), 1)); return g;
  };
  const night = { value: 1 }, time = (name) => { night.value = name === 'night' ? 1.55 : name === 'dusk' ? 1.12 : 1; };   // 夜里只有月光：石头亮一点，才看得出一条条棱
  const mat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.94 }); mat.name = 'rockarch';
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, NZ_U, TK.uni('face')); sh.uniforms.uRaN = night;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aA; varying vec4 vA; varying vec3 vP, vNw;').replace('#include <project_vertex>', '#include <project_vertex>\nvA = aA; vP = (modelMatrix * vec4(transformed, 1.0)).xyz; vNw = mat3(modelMatrix) * objectNormal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vA; varying vec3 vP, vNw;
${TK.decl('face')}${NZ_GLSL}${TK_GLSL}
// 真石头照片三个方向各贴一次，照朝向混：T＝一张铺几米；回比平均亮几成，b＝凹凸往哪边歪
vec3 raTri(vec3 P, vec3 dX, vec3 dY, vec3 w, float T, float o, out vec3 b) {
  const vec3 M = vec3(0.4426, 0.2507, 0.1259); vec3 c = vec3(0.0); b = vec3(0.0);
  if (w.x > 0.02) { c += w.x * tkTexG(u_faceD, u_faceN, P.zy + o, dX.zy, dY.zy, T, M); b += w.x * vec3(0.0, tkN.y, tkN.x); }
  if (w.y > 0.02) { c += w.y * tkTexG(u_faceD, u_faceN, P.xz + o * 1.7, dX.xz, dY.xz, T, M); b += w.y * vec3(tkN.x, 0.0, tkN.y); }
  if (w.z > 0.02) { c += w.z * tkTexG(u_faceD, u_faceN, P.xy + o * 2.3, dX.xy, dY.xy, T, M); b += w.z * vec3(tkN.x, tkN.y, 0.0); }
  return c;
}
uniform float uRaN; vec3 raB = vec3(0.0); float raR = 0.94, raO = 1.0, raD = 1.0;`).replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 N = normalize(vNw), dX = dFdx(vP), dY = dFdy(vP), bn; float px = max(length(dX), length(dY))${NZ_GLSL.includes('uPxK') ? ' * uPxK' : ''}, ao, gp, sky = clamp(vA.x, 0.0, 1.0), cav = clamp(vA.y, 0.0, 1.0), edg = clamp(vA.z, 0.0, 1.0), hg = vA.w;
  float n0 = nzN(vP.xz * 0.045 + vP.y * vec2(0.03, 0.05) + 7.0), n1 = nzN(vP.xz * 0.31 + vP.y * vec2(0.27, 0.22)), n2 = nzN(vP.xz * 1.7 + vP.y * vec2(1.3, 1.1));
  // 石头本身：大片（6.8 米一张）看得到裂缝和剥落的边，近看再叠一层细的（1.9 米一张）
  vec3 w = pow(abs(N), vec3(5.0)), b1, b2; w /= w.x + w.y + w.z; vec3 Q = vP + vec3(0.5, 0.35, 0.5) * (vec3(n1, n0, nzN(vP.zx * 0.27 + vP.y * vec2(0.21, 0.25) + 19.0)) - 0.5); vec3 t1 = raTri(Q, dX, dY, w, 6.8, 0.0, b1), t2 = vec3(1.0); b2 = vec3(0.0); float nr = 1.0 - smoothstep(0.012, 0.05, px); if (nr > 0.0) { t2 = raTri(Q, dX, dY, w, 1.9, 3.1, b2); }
  float r1 = dot(t1, vec3(0.34, 0.4, 0.26)), r2 = mix(1.0, dot(t2, vec3(0.34, 0.4, 0.26)), 0.62 * nr), rr = pow(mix(mix(1.0, r1, 0.55), r1, nr), 1.2) * r2; ao = clamp(1.35 * r1 - 0.2, 0.0, 1.0); gp = 1.0 - r1; bn = b1 * 1.15 + b2 * 0.8 * nr;
  // 深棕色的海蚀岩：一大片一大片深浅不一样，有的偏咖啡、有的偏土黄、几片铁锈红；一层一层的颜色斜斜地带过去（很淡）
  float bd = nzN(vec2(vP.y * 0.62 + vP.x * 0.1 - vP.z * 0.07, 3.7)), st = nzN(vec2(dot(vP.xz, vec2(0.62, 0.53)), vP.y * 0.05 + 9.0));
  vec3 c = mix(vec3(0.112, 0.066, 0.040), vec3(0.268, 0.176, 0.108), clamp(0.18 + 0.55 * n0 + 0.4 * (n1 - 0.5) + 0.22 * (bd - 0.5), 0.0, 1.0)); c = mix(c, vec3(0.232, 0.112, 0.056), 0.62 * smoothstep(0.54, 0.74, nzN(vP.xz * 0.11 + vP.y * vec2(0.09, 0.13) + 41.0) * 0.65 + n1 * 0.35));
  c *= rr * mix(vec3(1.0), t1 / max(r1, 0.05), 0.3); c *= 1.0 - 0.44 * smoothstep(0.46, 0.8, st) * (1.0 - abs(N.y));   // 雨水流下来的暗痕
  c *= mix(1.0, 1.42, smoothstep(0.3, 0.85, edg) * (0.45 + 0.55 * n2)); c *= mix(0.36, 1.0, smoothstep(0.12, 0.85, cav));   // 棱磨得淡、缝里发黑
  // 高处朝天的地方：盐霜、海鸟留下的一点灰白；再高、平的地方长一点干草
  float up = smoothstep(0.55, 0.85, N.y + 0.25 * (n2 - 0.5)); c = mix(c, vec3(0.36, 0.31, 0.24) * (0.6 + 0.6 * n2) * r1, 0.4 * up * smoothstep(8.0, 19.0, vP.y));
  float tk = up * smoothstep(16.0, 22.0, vP.y) * smoothstep(0.46, 0.64, n1 * 0.55 + n0 * 0.45); if (tk > 0.01) { float g1 = nzN(vP.xz * vec2(23.0, 5.0)), g2 = nzN(vP.zx * vec2(19.0, 6.0) + 9.0); c = mix(c, mix(vec3(0.13, 0.115, 0.04), vec3(0.33, 0.27, 0.11), g1 * 0.6 + g2 * 0.4) * (0.6 + 0.6 * n2), tk); bn = mix(bn, vec3(g1 - 0.5, 0.0, g2 - 0.5) * 0.9 * nr, tk); }
  // 低处：平的地方积一层被风吹上来的沙；石头脚边贴着沙的一小截有沙粒、比较暗（沙挡住天光）
  vec3 sand = vec3(0.50, 0.375, 0.225) * (0.78 + 0.34 * n2); float fs = smoothstep(0.35, 0.8, vP.y); c = mix(c, sand, smoothstep(0.62, 0.9, N.y + 0.3 * (n2 - 0.5)) * (1.0 - smoothstep(0.8, 3.6, hg)) * 0.82 * fs); c *= mix(0.62, 1.0, smoothstep(-0.05, 0.9, hg)); c = mix(c, sand * 0.8, (1.0 - smoothstep(0.0, 0.05 + 0.16 * n2 * n1, hg)) * 0.85 * fs);
  // 泡水线：最下面黑绿的水苔，往上湿的一截会反光，再贴一圈藤壶
  float al = 1.0 - smoothstep(0.1 + 0.4 * n1, 0.35 + 0.7 * n1, vP.y), wt = 1.0 - smoothstep(0.7 + 0.9 * n1, 1.15 + 1.2 * n1, vP.y), f2 = 1.0 - smoothstep(0.02, 0.07, px), bz = smoothstep(0.4, 0.7, vP.y) * (1.0 - smoothstep(1.2, 2.1, vP.y)) * smoothstep(0.54, 0.7, nzN(vP.xz * 7.0 + vP.y * vec2(5.0, 6.3)) * 0.6 + n1 * 0.4) * f2 * smoothstep(2.6, 0.6, vP.y - hg);
  c *= mix(vec3(1.0), vec3(0.46, 0.44, 0.44), wt * 0.92); c = mix(c, vec3(0.4, 0.37, 0.31) * (0.55 + 0.8 * nzN(vP.xz * 27.0 + vP.y * 23.0)), bz * 0.62); c = mix(c, vec3(0.03, 0.04, 0.018) * (0.6 + 1.1 * n2), al * 0.88);
  diffuseColor.rgb = c; raB = bn * (1.0 - 0.6 * al); diffuseColor.rgb *= uRaN; raR = mix(mix(0.95, 0.98, tk), 0.3 + 0.2 * n2, wt * (1.0 - 0.4 * al)); raO = mix(1.0, ao, 0.7) * mix(0.26, 1.08, sky); raD = mix(0.55, 1.0, smoothstep(0.0, 0.7, ao));
}`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = raR;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + mat3(viewMatrix) * raB * 1.0);')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= raO; reflectedLight.indirectSpecular *= raO; reflectedLight.directDiffuse *= raD;');
    mat.userData.ok = sh.fragmentShader.includes('raTri(Q, dX') && sh.fragmentShader.includes('* raB * 1.0') && sh.vertexShader.includes('vA = aA;');   // 检查用
  };
  mat.customProgramCacheKey = () => 'rockarch5';
  const L = new THREE.LOD(); L.name = 'rockarch'; const tris = []; for (const [k, d] of [['n', 0], ['m', 260], ['f', 900]]) { const g = geo(k), m = new THREE.Mesh(g, mat); m.name = 'rockarch'; m.castShadow = m.receiveShadow = true; tris.push(g.index.count / 3); L.addLevel(m, d, 0.04); }
  L.position.set(ARCH.x, 0, ARCH.z); L.rotation.y = -ARCH.yaw;
  // 走路会不会撞到石头：1 米一格的小图（离地 0.3～2.1 米那一截有没有石头）
  const [sx, sz, sw, sh] = BIN.meta.solid, S = BIN.solid, c = Math.cos(ARCH.yaw), s = Math.sin(ARCH.yaw), at = (i, j) => i >= 0 && j >= 0 && i < sw && j < sh && S[j * sw + i] === 1;
  const hit = (x, z, r = 0.35) => { const dx = x - ARCH.x, dz = z - ARCH.z, u = dx * c + dz * s - sx, v = -dx * s + dz * c - sz; if (u < -2 || v < -2 || u > sw + 1 || v > sh + 1) return false; for (let i = Math.floor(u); i <= Math.floor(u) + 1; i++) for (let j = Math.floor(v); j <= Math.floor(v) + 1; j++) if (at(i, j) && Math.hypot(u - i, v - j) < 0.72 + r * 0.5) return true; return false; };
  return { obj: L, mat, tris, hit, time };
}
