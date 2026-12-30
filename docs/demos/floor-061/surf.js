// surf.js — 第 61 层 断崖脚的浪花（2026-12-29，从 conrock.js 搬出来：针葉島、无名小岛一起用）
//   碎碎的蕾丝，一涨一退；用一般的受光材质，黄昏、夜里自己会跟着暗。uT＝现在几秒
import * as THREE from 'three';
const made = new Map();
export function surfMat(uT) {
  if (made.has(uT)) return made.get(uT);
  const FM = new THREE.MeshLambertMaterial({ color: '#EEF4F4', transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }); FM.name = '断崖脚的浪花';
    FM.onBeforeCompile = (sh) => { sh.uniforms.uFT = uT; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aU; varying float vU; varying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = aU; vQ = position.xz;').replace('#include <project_vertex>', '#include <project_vertex>\nmvPosition.xyz *= 1.0 - min(0.5, 0.7 / max(1.0, length(mvPosition.xyz))); gl_Position = projectionMatrix * mvPosition;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vU; varying vec2 vQ; uniform float uFT;
float fH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float fN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fH(i), fH(i + vec2(1.0, 0.0)), f.x), mix(fH(i + vec2(0.0, 1.0)), fH(i + 1.0), f.x), f.y); }
float fC(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0; for (int k = 0; k < 9; k++) { vec2 g = vec2(float(k % 3) - 1.0, float(k / 3) - 1.0), o = vec2(fH(i + g), fH(i + g + 37.0)); float d = length(g + 0.15 + 0.7 * o - f); if (d < a) { b = a; a = d; } else b = min(b, d); } return b - a; }   // 泡泡跟泡泡中间的边`).replace('#include <color_fragment>', `#include <color_fragment>
{ float ph = 5.0 * fN(vQ * 0.09) + 1.6 * fN(vQ * 0.33), sw = 0.5 + 0.5 * sin(uFT * 0.95 + ph), n = fN(vQ * 0.8 + vec2(uFT * 0.10, -uFT * 0.07)), e = 0.22 + 0.62 * sw + 0.4 * (n - 0.5), c = 1.0 - smoothstep(e * 0.35, e, vU); vec2 q = vQ + 0.35 * vec2(fN(vQ * 1.7 + uFT * 0.2), fN(vQ * 1.7 + 9.0 - uFT * 0.17));
  float l1 = 1.0 - smoothstep(0.02, 0.10 + 0.34 * c, fC(q * 1.9)), l2 = 1.0 - smoothstep(0.02, 0.12 + 0.3 * c, fC(q * 5.3 + 3.0)), a = c * max(l1 * 0.95, l2 * 0.75) + c * c * smoothstep(0.45, 0.8, n) * 0.6 + 0.30 * (1.0 - smoothstep(0.0, 0.9, vU)) * l1; diffuseColor.a *= clamp(a, 0.0, 0.92) * (1.0 - smoothstep(0.75, 1.0, vU)); diffuseColor.rgb *= 0.82 + 0.2 * l2; if (diffuseColor.a < 0.01) discard; }`); };
  made.set(uT, FM); return FM;
}
