// pzwater.js — 第 61 层 转移门广场：四座喷泉的落水（2026-12-29）
//   一座喷泉三层水：花苞尖上喷出来、像一把小伞落进上盘；上盘满出来落进下盘；下盘满出来落进水池。最底下溅起一圈小水珠
//   水怎么画：每一滴离开盘边以后照真的重量往下掉，所以「掉了几秒 − 现在几点」不变的地方就是同一滴水 → 花纹照这个数字取，水就会自己往下流、越掉越快、越拉越长；
//     刚离开盘边是一片薄薄的水，掉下去慢慢裂成一条条、再碎成一颗颗（门槛照掉了几成提高）
//   远了一个像素装好几条水 → 花纹慢慢换成平均的浓淡，不会闪。四座合成一张网格，一次画完；水面（倒影、水波、池底）在 pzfloor.js 里画
import * as THREE from 'three';
import { GRAND, PZ } from './plazaplan.js';

const { PI, sin, cos, sqrt, floor, min, max, hypot } = Math, TAU = PI * 2, G = 9.8, F0 = GRAND.pool.f / Math.SQRT2;
// 每一层：[从中心几米离开, 多高离开, 掉到多高, 往外几米一秒, 往上几米一秒, 绕一圈几格, 往下几格, 一圈几条水]
export const FALL = [[0.05, 5.10, 4.03, 0.88, 2.5, 32, 10, 40], [1.13, 4.07, 2.55, 0.36, 0, 40, 5, 84], [2.16, 2.61, 0.03, 0.34, 0, 56, 6, 150]];
export const LAND = (() => { const [r, y, e, v] = FALL[2]; return r + v * sqrt(2 * (y - e) / G); })();   // 最下面那一圈水落在离喷泉中心几米（地面着色器的水波、白沫照它）

export function plazaWater(ctx) {
  const P = [], A = [], B = [], I = [], C = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  C.forEach(([sx, sz], k) => {
    FALL.forEach(([r0, y0, y1, vo, vu, nu, nv, n], j) => {
      const T = (vu + sqrt(vu * vu + 2 * G * (y0 - y1))) / G, b = P.length / 3;
      for (let i = 0; i <= nu; i++) for (let q = 0; q <= nv; q++) { const a = (i / nu) * TAU, t = (q / nv) * T, r = r0 + vo * t; P.push(sx * F0 + cos(a) * r, y0 + vu * t - G / 2 * t * t, sz * F0 + sin(a) * r); A.push(i / nu, t, t / T, n); B.push(cos(a), sin(a), j, k * 0.37 + j * 0.21); }
      for (let i = 0; i < nu; i++) for (let q = 0; q < nv; q++) { const p = b + i * (nv + 1) + q, w = p + nv + 1; I.push(p, w, p + 1, p + 1, w, w + 1); }
    });
    // 溅起来的水珠：每一颗是一个小方块，自己跳起来、落回去（着色器里算）
    for (let i = 0; i < 44; i++) { const h = (s) => { const x = sin((i + k * 57) * 127.1 + s * 311.7) * 43758.5453; return x - floor(x); }, a = h(1) * TAU, b = P.length / 3; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { P.push(sx * F0 + cos(a) * LAND, 0.03, sz * F0 + sin(a) * LAND); A.push(u, v, h(2), h(3)); B.push(cos(a), sin(a), 9, h(4)); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 4)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 4)); g.setIndex(I); g.computeBoundingSphere();
  const col = () => ({ value: new THREE.Color() }), U = { uT: { value: 0 }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uSunC: col(), uSkyC: col(), uGndC: col(), uN: { value: 0 }, uD: { value: 0 }, uF: { value: 1 } };
  const m = new THREE.ShaderMaterial({ name: '廣場噴泉', uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...U }, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
    vertexShader: /* glsl */`
attribute vec4 aA, aB; varying vec4 vA, vB; varying vec3 vP; uniform float uT;
#include <fog_pars_vertex>
void main() { vA = aA; vB = aB; vec3 p = position; vec4 w;
  if (aB.z > 8.5) {   // 水珠：t＝这一跳走到几成
    float L = 0.22 + 0.24 * aB.w, s = uT / L + aA.z * 7.0, t = fract(s) * L, n = floor(s), h = fract(sin(n * 12.99 + aA.w * 78.2) * 43758.5), an = (h - 0.5) * 0.5; vec2 d = vec2(aB.x * cos(an) - aB.y * sin(an), aB.x * sin(an) + aB.y * cos(an));
    p.xz += (d - aB.xy) * ${LAND.toFixed(3)} + d * ((h - 0.42) * 1.5 * t); p.y += 4.9 * t * (L - t); vA.w = 1.0; w = modelViewMatrix * vec4(p, 1.0); w.xy += aA.xy * (0.007 + 0.011 * fract(h * 9.7)) * vec2(1.0, 1.35); }
  else w = modelViewMatrix * vec4(p, 1.0);
  vP = (modelMatrix * vec4(p, 1.0)).xyz; vec4 mvPosition = w; gl_Position = projectionMatrix * w;
#include <fog_vertex>
}`,
    fragmentShader: /* glsl */`
varying vec4 vA, vB; varying vec3 vP; uniform float uT, uN, uD, uF; uniform vec3 uSunD, uSunC, uSkyC, uGndC;
#include <fog_pars_fragment>
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float nz(vec2 p, float N) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); float a = mod(i.x, N), b = mod(i.x + 1.0, N); return mix(mix(h2(vec2(a, i.y)), h2(vec2(b, i.y)), f.x), mix(h2(vec2(a, i.y + 1.0)), h2(vec2(b, i.y + 1.0)), f.x), f.y); }   // 横的绕一圈接得起来
void main() {
  vec3 V = normalize(cameraPosition - vP); float back = max(-dot(V, uSunD), 0.0), al, br = 1.0, gl = 0.0;
  if (vB.z > 8.5) { al = 0.75 * smoothstep(1.0, 0.35, length(vA.xy)); br = 1.25; }
  else {
    float N = vA.w, s = vA.z, ph = vA.y - uT + vB.w * 31.0, fa = fwidth(vA.x) * N, ft = fwidth(vA.y), k0 = 1.0 - smoothstep(0.35, 1.1, max(fa, ft * 6.0)), k1 = 1.0 - smoothstep(0.35, 1.1, max(fa * 3.0, ft * 17.0)), k2 = 1.0 - smoothstep(0.35, 1.1, max(fa * 7.0, ft * 40.0));
    float a = vA.x + 0.0035 * sin(ph * 5.0 + vA.x * 44.0) * s, st = nz(vec2(a * N, ph * 0.7), N), d = 0.50 * mix(0.5, st + (st - 0.5) * 0.55 * (1.0 - k1), k0) + 0.30 * mix(0.5, nz(vec2(a * N * 3.0, ph * 6.0 + 7.0), N * 3.0), k1) + 0.20 * mix(0.5, nz(vec2(a * N * 7.0, ph * 19.0 + 3.0), N * 7.0), k2);
    float lo = mix(0.24, 0.53, smoothstep(0.0, 0.85, s)), sf = mix(0.34, 0.13, k1); al = smoothstep(lo, lo + sf, d); al *= mix(0.22, 0.74, smoothstep(lo, 0.80, d)) * mix(0.72, 1.0, smoothstep(0.0, 0.35, s)); al = mix(mix(0.27, 0.17, s), al, max(k0 * 0.9, k1)); if (vB.z < 0.5) al *= 0.85;   /* 远了：一条条看不清，直接用平均的浓淡（照近的量出来的） */   // 薄的地方看得到后面，厚的那几条才白
    vec3 n = normalize(vec3(vB.x, 0.25, vB.y)); float e = abs(dot(n, V)); al = min(0.92, al * mix(1.50, 0.90, e)) * smoothstep(0.0, 0.05, s + 0.02);   // 从侧面看水比较厚
    gl = smoothstep(0.62, 0.84, d) * k1; br = 0.72 + 0.62 * d;
  }
  vec3 c = mix(vec3(0.80, 0.93, 1.0), vec3(1.0, 0.84, 0.70), uD * 0.85) * br * (mix(uGndC, uSkyC, 0.72) * 1.05 + uSunC * (1.0 - 0.62 * uD) * (0.17 + 0.16 * max(uSunD.y, 0.0) + 0.55 * pow(back, 5.0) + gl * 0.40));   // 黄昏的太阳很强，照全亮会像发光
  float y = vP.y - ${PZ.y.toFixed(3)}; c += vec3(0.34, 0.80, 1.0) * uN * uN * (1.0 - uD) * br * (0.13 * exp(-y * 0.75) + 0.012);   // 夜里：水底的青光从下面照上来
  gl_FragColor = vec4(c, al * uF);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}` });
  const o = new THREE.Mesh(g, m); o.name = 'plaza-water'; o.position.set(PZ.x, PZ.y, PZ.z); o.updateMatrixWorld(true); o.matrixAutoUpdate = false; o.renderOrder = 4; o.userData.noMirror = true; ctx.scene.add(o);
  const hemi = ctx.scene.children.find((q) => q.isHemisphereLight), sun = ctx.sun, v = new THREE.Vector3();
  return { mesh: o, U, update(t, w, dk, cam) {
    const d = cam ? hypot(cam.position.x - PZ.x, cam.position.y - PZ.y, cam.position.z - PZ.z) * min(1, 1.732 / cam.projectionMatrix.elements[5]) : 0; o.visible = d < 300; if (!o.visible) return;   // 300 米外一条水不到半个像素
    U.uT.value = t % 3600; U.uN.value = w; U.uD.value = dk; U.uF.value = 1 - min(1, max(0, (d - 220) / 80)); if (sun) { U.uSunD.value.copy(v.copy(sun.position).sub(sun.target.position).normalize()); U.uSunC.value.copy(sun.color).multiplyScalar(sun.intensity / PI); } if (hemi) { U.uSkyC.value.copy(hemi.color).multiplyScalar(hemi.intensity / PI); U.uGndC.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity / PI); } } };
}
