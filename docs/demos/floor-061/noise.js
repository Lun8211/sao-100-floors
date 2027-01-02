// 乱数花纹的小图（2026-12-24）
//   地面、修道院、铺路、草地的着色器里到处要「这一格的乱数」。以前每次都现场算 sin、fract，一支着色器里叫一百多次，
//   编译器要全部摊开：地面那支单独就要编 5 秒，修道院 3.6 秒 → 现在开机时用同一个算式画一张 289×289 的小图，之后全部查它（编译快一倍、画起来也省）
//   花纹跟以前一样：同一个算式（sin 点积）、同一个周期 289、同一个平滑公式
import * as THREE from 'three';

// 走动时画面只画几成（res.js）：照「一个像素几米」换精细度、换灯的地方都要乘它，不然一走动就整批换、一停又换回来。uPxK＝每边画几成（map.js 每帧更新）
export const PXK = { value: 1 }, PXK_GLSL = `
#ifndef PXK_D
#define PXK_D
uniform float uPxK;
#endif
`;
export const NZ_U = { uNz: { value: null }, uPxK: PXK };
// nzH(格子座标，整数)＝0～1 的乱数；nzN(p)＝平滑的花纹（四格混合，smoothstep）
export const NZ_GLSL = PXK_GLSL + `
#ifndef NZ_ON
#define NZ_ON
uniform highp sampler2D uNz;
float nzH(vec2 p) { return textureLod(uNz, (floor(p) + 0.5) * 0.00346020761, 0.0).r; }
float nzN(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return textureLod(uNz, (i + f + 0.5) * 0.00346020761, 0.0).r; }
#endif
`;

// 开机画一次（一定要在第一次用到之前叫）
export function bakeNoise(renderer) {
  const rt = new THREE.WebGLRenderTarget(289, 289, { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, stencilBuffer: false, generateMipmaps: false });
  if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) {   // 显卡不能画半精度小数：改用电脑算（花纹位置会不一样，样子一样）
    const D = new Uint16Array(289 * 289); for (let y = 0; y < 289; y++) for (let x = 0; x < 289; x++) { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; D[y * 289 + x] = THREE.DataUtils.toHalfFloat(v - Math.floor(v)); }
    const t = new THREE.DataTexture(D, 289, 289, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; NZ_U.uNz.value = t; return null;
  }
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'precision highp float; void main() { vec2 p = floor(gl_FragCoord.xy); gl_FragColor = vec4(fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453), 0.0, 0.0, 1.0); }' });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), s = new THREE.Scene(); q.frustumCulled = false; s.add(q);
  const old = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(s, new THREE.Camera()); renderer.setRenderTarget(old); m.dispose(); q.geometry.dispose();
  NZ_U.uNz.value = rt.texture; return rt;
}

// 小着色器先送去编（编译是显卡驱动的另外几条线在做，不卡画面）：list＝[[顶点, 片段, 其他设定], …]。回一个「用完了」的函式
//   画家（renderer）用「文字＋设定」认着色器，所以后面真的材质一建出来就直接拿到编好的那一支
//   bare: true＝真的那份三角面没有法线（three.js 会多写一行 HAS_NORMAL，差一行就是另一支、等于白编）
export function earlyCompile(renderer, list) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }), s = new THREE.Scene(), g = new THREE.PlaneGeometry(2, 2), gb = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)), M = [];
  for (const [vertexShader, fragmentShader, o] of list) { const { bare, ...p } = o || {}, m = new THREE.ShaderMaterial({ vertexShader, fragmentShader, depthTest: false, depthWrite: false, ...p }); M.push(m); s.add(new THREE.Mesh(bare ? gb : g, m)); }
  const old = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.compile(s, new THREE.Camera()); renderer.setRenderTarget(old);
  return () => { for (const m of M) m.dispose(); g.dispose(); gb.dispose(); rt.dispose(); M.length = 0; };
}

// 拍完就不会再画的图：多重取样用的四倍大画布放掉，只留拍好的那张（2026-12-24 手机内存；一张 1024² 的草皮要 32 MB）
export function dropMSAA(renderer, rt) {
  const gl = renderer.getContext(), p = renderer.properties.get(rt); if (!p || !p.__webglMultisampledFramebuffer) return;
  for (const b of p.__webglColorRenderbuffer || []) if (b) gl.deleteRenderbuffer(b); if (p.__webglDepthRenderbuffer) gl.deleteRenderbuffer(p.__webglDepthRenderbuffer);
}
// 传给显卡以后，程式这边那一份就不留了（只给「载好就不会再改」的图用）
export const slim = (t) => { t.onUpdate = () => { if (t.image && t.image.data) t.image.data = null; t.onUpdate = null; }; return t; };
