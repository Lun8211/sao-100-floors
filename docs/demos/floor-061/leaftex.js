// leaftex.js — 叶子的形状先画成一张小图（2026-12-27 变快用）
//   forest.js 的 leafCut 每一点要算二十几次；开房间时用同一段算式画一次，之后每一点查一下就好，剪出来的形状一样
//   下半张＝叶枝（v 0～1）、上半张＝蕨的羽叶（v 2～3）。存的是「离叶子边多远」×2.5＋0.5
import * as THREE from 'three';
import { FOREST_GLSL } from './forest.js';

const CUT = FOREST_GLSL.slice(0, FOREST_GLSL.indexOf('vec2 barkH('));
export const LEAF_TEX = /* glsl */`uniform sampler2D tLeaf;
float leafCut(vec2 u) { return (texture2D(tLeaf, vec2(clamp(u.x, 0.004, 0.996), u.y > 1.5 ? 0.5 + clamp(u.y - 2.0, 0.008, 0.992) * 0.5 : clamp(u.y, 0.008, 0.992) * 0.5)).r - 0.5) * 0.4; }
`;
// 森林的料子程式，但叶子形状改成查图
export const FOREST_FAST = LEAF_TEX + FOREST_GLSL.replace('float leafCut(vec2 u) {', 'float leafCut0(vec2 u) {');

export function leafTexture(R) {
  const rt = new THREE.WebGLRenderTarget(256, 512, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: true, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }); rt.texture.name = '葉子形狀';
  const m = new THREE.ShaderMaterial({ name: '畫葉子形狀', vertexShader: 'varying vec2 v; void main() { v = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'varying vec2 v; ' + CUT + 'void main() { vec2 u = v.y < 0.5 ? vec2(v.x, v.y * 2.0) : vec2(v.x, 2.0 + (v.y - 0.5) * 2.0); gl_FragColor = vec4(clamp(leafCut(u) * 2.5 + 0.5, 0.0, 1.0)); }', depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
  const tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), m), S = new THREE.Scene(), C = new THREE.Camera(); tri.frustumCulled = false; S.add(tri);
  const draw = () => { const r0 = R.getRenderTarget(); R.setRenderTarget(rt); R.render(S, C); R.setRenderTarget(r0); }; draw(); m.dispose(); tri.geometry.dispose();
  return rt.texture;
}
