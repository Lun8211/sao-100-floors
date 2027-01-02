// hallfire.js — 大殿里几千盏灯火：蜡烛、大火盆、星灯（2026-12-27）
//   一盏一片朝着镜头的光，全部一次叫画；远到比一个画素还小的，就画成一个画素大、照比例变淡，才不会一闪一闪
//   灯照「第几拍」一对一对亮（uLL.x）；亮起来那一下会窜高一点。那一件东西碎了（out）火就灭，冒一缕烟
//   用法：const FI = buildFire({ lamps: G.lamps, mesh, lo })；FI.out('烛墙-3')；FI.all()＝全部复原
import * as THREE from 'three';

const KIND = { candle: 0, fire: 1, star: 2, halo: 3 };   // halo＝雾里柔柔的一圈光（大吊灯用），不画火苗、不照东西
const VS = /* glsl */`attribute vec4 iP, iK; varying vec2 vU; varying vec4 vC; uniform float uPx; uniform vec4 uLT, uWB; uniform vec2 uLL;
void main() { float k = iK.y, r = iK.z, T = uLT.x, a = uLL.x - iK.x, on = smoothstep(0.0, 0.9, a) * uWB.w; if (on <= 0.001 || iP.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vU = vec2(0.0); vC = vec4(0.0); return; }
  float fl = 0.86 + 0.10 * sin(T * (9.0 + 5.0 * r) + r * 90.0) + 0.07 * sin(T * (17.0 + 9.0 * r) + r * 40.0), jump = 1.0 + 0.9 * exp(-max(a - 0.5, 0.0) * 2.6) * step(0.5, a), s = iP.w * (k > 1.5 ? 1.15 : k > 0.5 ? 2.3 : 0.44) * (k > 1.5 ? 1.0 : fl) * jump; vec3 c = iP.xyz + vec3(k > 1.5 ? 0.0 : sin(T * (1.7 + r) + r * 20.0) * 0.05 * s, k > 1.5 ? 0.0 : s * 0.46, 0.0); vec4 mv = viewMatrix * vec4(c, 1.0); float d = max(0.3, -mv.z), px = s * uPx * projectionMatrix[1][1] / d, g = max(1.0, 1.35 / px); mv.xy += position.xy * s * g; mv.z += min(s * 0.5, d * 0.3); vU = position.xy;
  vC = vec4(k > 2.5 ? vec3(1.0, 0.56, 0.22) : k > 1.5 ? vec3(1.0, 0.90, 0.70) : vec3(1.0, 0.50, 0.17), k) ; vC.rgb *= on * fl * (k > 1.5 ? 0.85 : 1.0) * exp(-d * 0.0022) / (g * g); gl_Position = projectionMatrix * mv; }`;
const FS = (OUT) => /* glsl */`varying vec2 vU; varying vec4 vC; uniform vec4 uLT;
void main() { float r = length(vU); if (r > 1.0) discard; vec3 c;
  if (vC.a > 2.5) { float h = 1.0 - r; c = vC.rgb * h * h * (0.10 + 0.22 * h * h); }
  else if (vC.a > 1.5) { float x = abs(vU.x), y = abs(vU.y); c = vC.rgb * (pow(max(0.0, 1.0 - r), 7.0) * 7.0 + pow(max(0.0, 1.0 - r), 2.5) * 0.16 + 0.35 * exp(-x * 26.0) * pow(max(0.0, 1.0 - y), 3.0) + 0.35 * exp(-y * 26.0) * pow(max(0.0, 1.0 - x), 3.0)); }
  else { vec2 q = vec2(vU.x * 2.1, vU.y + 0.42); float w = 0.62 * sqrt(max(0.0, 1.0 - q.y * 0.72)) * smoothstep(-0.45, 0.10, q.y), e = smoothstep(w, w * 0.25, abs(q.x)) * smoothstep(1.32, 0.35, q.y) * step(-0.45, q.y); vec3 core = mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.86, 0.52), smoothstep(0.25, 0.95, e)); core = mix(core, vec3(0.20, 0.35, 1.0), smoothstep(0.02, -0.30, q.y) * 0.5); c = core * e * 3.0 * dot(vC.rgb, vec3(0.6)) + vC.rgb * pow(max(0.0, 1.0 - r), 2.6) * 0.13; }
  gl_FragColor = vec4(c, 1.0); ${OUT} }`;

export function buildFire({ lamps, mesh, OUT, lo = false, px }) {
  const n = lamps.length, P = new Float32Array(n * 4), K = new Float32Array(n * 4), own = new Map(); lamps.forEach(([x, y, z, s, kind, beat, thing], i) => { P.set([x, y, z, s], i * 4); K.set([beat, KIND[kind] || 0, (i * 0.61803) % 1, 0], i * 4); if (thing) { if (!own.has(thing)) own.set(thing, []); own.get(thing).push(i); } });
  const g = new THREE.InstancedBufferGeometry(), aP = new THREE.InstancedBufferAttribute(P, 4); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iP', aP); g.setAttribute('iK', new THREE.InstancedBufferAttribute(K, 4)); g.instanceCount = n; void lo;
  const m = mesh(g, VS, FS(OUT), { uPx: px }, { name: 'lair-fire', order: 5, mat: { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending } }), P0 = P.slice();
  return { mesh: m, tris: n * 2, out(t) { for (const i of own.get(t) || []) P[i * 4 + 3] = 0; aP.needsUpdate = true; return (own.get(t) || []).map((i) => [P0[i * 4], P0[i * 4 + 1], P0[i * 4 + 2], P0[i * 4 + 3], K[i * 4 + 1]]); }, all() { P.set(P0); aP.needsUpdate = true; } };
}
