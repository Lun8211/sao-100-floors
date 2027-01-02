// labcloud.js — 第 61 层 迷宮塔顶的一圈云（2026-12-27）：塔伸进云里，看不到顶
//   · 六朵云的形状是从天上那张真的天空照片剪下来的（以前是算出来的一圈小鼓包，像戴帽子），先算好「右、上、左、背后、下面来的光各照亮几成」（bake/cloud_photo.py → textures/lc_cloud.webp），网页里照太阳、月亮的方向混起来：白天右边亮、黄昏逆光时边上一圈发亮、夜里照月光
//   · 每朵是一片面向镜头的板子，在原地慢慢飘；大小差很多，顺着风往一边拖出去一条尾巴。分两次画：塔后面的先画、塔、塔前面的后画，所以塔真的在云中间
//   · 晚上不放云；从很高的地方往下看（大地图）云会自己淡掉，不挡住岛；湖面倒影不画
import * as THREE from 'three';
import { AX, TW } from './labplan.js';

const { cos, sin, PI, max, exp } = Math, TAU = PI * 2;
const dice = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const WALL = 149;   // 塔顶那一截外墙离中心几米

const VS = /* glsl */`
#include <fog_pars_vertex>
attribute vec4 iA, iB; uniform vec4 uTW; uniform vec3 uSunD; uniform float uT, uPass, uHigh; varying vec2 vQ, vUvA; varying vec4 vS; varying vec3 vP; varying float vD, vF;   // vF＝离塔 2600 米外几成（从转移门广场看是 1）；iA＝绕到几度、离中心几米、多高、半宽；iB＝哪一朵（0～5）、左右反过来、多浓、来回飘几弧度
void main() {
  float a = iA.x + sin(uT * 0.021 + iA.x * 5.0) * iB.w; vec3 c = vec3(uTW.x + cos(a) * iA.y, iA.z + 2.5 * sin(uT * 0.05 + iA.x * 7.0), uTW.y + sin(a) * iA.y), V = cameraPosition - c; float d = length(V); V /= max(d, 1e-3);
  vec3 R = normalize(cross(vec3(0.0, 1.0, 0.0), abs(V.y) > 0.999 ? vec3(1.0, 0.0, 0.0) : V)), U = cross(V, R); vec2 q = position.xy; float back = step(dot(c.xz - uTW.xy, cameraPosition.xz - uTW.xy), 0.0);
  vF = smoothstep(2600.0, 3700.0, distance(cameraPosition.xz, uTW.xy)); c.y -= vF * (4.0 + 20.0 * fract(iA.x * 3.7)); vP = c + R * (q.x * iA.w) + U * (q.y * iA.w * 0.5); vQ = q; vec2 t = vec2(q.x * iB.y, -q.y) * 0.5 + 0.5; vUvA = (vec2(mod(iB.x, 2.0), floor(iB.x * 0.5)) + clamp(t, 0.004, 0.996)) * vec2(0.5, 1.0 / 6.0);
  float k = iB.z * smoothstep(14.0, 80.0, d) * (1.0 - uHigh); vS = vec4(dot(uSunD, R) * iB.y, dot(uSunD, U), dot(uSunD, V), k);
  vD = dot(c.xz - uTW.xy, normalize(cameraPosition.xz - uTW.xy)); vec4 mvPosition = viewMatrix * vec4(vP, 1.0), p = projectionMatrix * mvPosition; if (uPass < 0.5) { vec4 p2 = projectionMatrix * (mvPosition + vec4(0.0, 0.0, min(80.0, 0.35 * d), 0.0)); p.z = p2.z / p2.w * p.w; }   // 塔前面的：比深浅的时候当作近 80 米（板子是斜的，下半截会插进塔里）
  gl_Position = abs(back - uPass) < 0.5 && k > 0.004 ? p : vec4(2.0, 2.0, 2.0, 1.0);
#include <fog_vertex>
}`;
const FS = /* glsl */`
#include <fog_pars_fragment>
uniform sampler2D tC; uniform vec4 uTW; uniform vec3 uSunC, uSkyC, uGndC; uniform vec2 uLit; uniform float uRim, uDu; uniform vec3 uSunD; uniform float uPass; varying vec2 vQ, vUvA; varying vec4 vS; varying vec3 vP; varying float vD, vF;
void main() {
  vec4 a = texture2D(tC, vUvA), b = texture2D(tC, vUvA + vec2(0.0, 0.5)); float al = max(0.0, b.b - 0.03) * 1.031 * vS.w;   /* 减掉一点点：压图留在云外面的细边不要 */ if (uPass < 0.5) { vec2 cd = normalize(cameraPosition.xz - uTW.xy); float x = dot(vP.xz - uTW.xy, vec2(-cd.y, cd.x)); al *= smoothstep(-16.0, 34.0, vD + 80.0 - sqrt(max(uTW.z * uTW.z - x * x, 0.0))); }   // 塔身比这朵云还靠近镜头的地方慢慢淡掉，不会有一条切口
  if (al < 0.004) discard; vec3 s = vS.xyz, w = s * s; float li = w.x * (s.x > 0.0 ? a.r : a.b) + w.y * (s.y > 0.0 ? a.g : b.g) + w.z * (s.z > 0.0 ? mix(0.60, 0.94, a.g) : b.r);
  float rim = pow(max(-s.z, 0.0), 6.0) * (1.0 - smoothstep(0.25, 0.95, b.b)) * uRim;   // 逆光：薄的边上透出太阳
  vec3 c = uSunC * (li * uLit.x + rim) + uSkyC * (0.62 * a.g + 0.30 * b.g) * uLit.y + uGndC * 0.10 * b.g; gl_FragColor = vec4(c, al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
#ifdef USE_FOG
  if (vF > 0.0) {   // 从很远看：不要边上那圈亮线，形状糊软一点、照太阳那边亮另一边暗，颜色用那边的天色调（跟天上的云同一种光）；2600 米以内不动
    vec4 fa = texture2D(tC, vUvA, 1.6), fb = texture2D(tC, vUvA + vec2(0.0, 0.5), 1.6); vec2 sd = normalize(uSunD.xz), cd = normalize(cameraPosition.xz - uTW.xy); vec2 rt = vec2(cd.y, -cd.x); rt *= sign(dot(rt, sd) + 1e-4);
    float gx = dot(vP.xz - uTW.xy, rt) / 260.0, lf = (s.x > 0.0 ? fa.r : fa.b) * 0.60 + fa.g * 0.40; lf = smoothstep(mix(0.12, 0.26, uDu), mix(0.85, 0.98, uDu), lf * mix(mix(0.80, 0.55, uDu), 1.20, smoothstep(-1.1, 0.9, gx)));
    vec3 lo = fogColor * mix(vec3(0.86, 0.78, 0.74), vec3(0.17, 0.25, 0.62), uDu), hi = mix(vec3(0.96, 0.98, 1.0), fogColor * vec3(1.15, 1.02, 0.90), uDu);
    float sa = smoothstep(0.12, 0.95, min(fb.b, b.b * 1.6)); gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(lo, hi, lf), vF); gl_FragColor.a = mix(gl_FragColor.a, al / max(b.b, 0.02) * sa * 0.92, vF);
  }
#endif
  gl_FragColor.rgb *= gl_FragColor.a;
}`;

export function buildLabCloud(ctx) {
  const { scene, camera, sun, lo, half } = ctx, hemi = scene.children.find((o) => o.isHemisphereLight) || { color: new THREE.Color(1, 1, 1), groundColor: new THREE.Color(0.4, 0.4, 0.4), intensity: 1 }, col = () => ({ value: new THREE.Color() });
  const U = { tC: { value: null }, uTW: { value: new THREE.Vector4(TW.x, TW.z, WALL, 0) }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uSunC: col(), uSkyC: col(), uGndC: col(), uT: { value: 0 }, uHigh: { value: 0 }, uLit: { value: new THREE.Vector2(1.25, 1) }, uRim: { value: 1.6 }, uDu: { value: 0 } };
  const rnd = dice(6127), A = [], B = [], D = PI / 180, put = (deg, r, y, w, id, k, sway = 0.05) => { A.push(AX.a + deg * D, r, y, w); B.push(id, rnd() < 0.5 ? -1 : 1, k, sway * (0.6 + 0.8 * rnd())); }, j = (v) => v * (rnd() - 0.5), few = lo || half;
  // deg＝从大门方向算几度（正的＝北边，站在码头看塔是左手边）；w＝半宽几米
  for (let i = 0; i < 6; i++) put(i * 60 + 25 + j(26), 55 + 45 * rnd(), 446 + j(16), 128 + 52 * rnd(), [1, 2, 0, 1, 2, 4][i], 1, 0.03);   // 盖住塔顶（从高一点的地方看也看不到顶）
  for (const [d, r, y, w, id] of [[-10, 168, 420, 158, 2], [32, 174, 428, 122, 0], [70, 164, 420, 96, 0], [112, 168, 428, 132, 4], [150, 170, 424, 104, 2], [-172, 165, 430, 140, 1], [-132, 170, 422, 112, 0], [-92, 178, 426, 158, 1], [-48, 176, 424, 138, 4]]) put(d + j(8), r, y + j(8), w, id, 1, 0.04);   // 塔顶外面那一圈：大的大、小的小
  for (const [d, r, y, w, id, k] of [[-74, 232, 412, 118, 2, 0.95], [-86, 292, 420, 96, 0, 0.9], [-70, 330, 404, 70, 4, 0.8], [-96, 372, 416, 62, 3, 0.7], [-82, 428, 408, 44, 0, 0.55]]) put(d, r, y, w, id, k, 0.02);   // 顺着风往南拖出去的尾巴，越远越小越薄
  if (!few) for (const [d, r, y, w, id, k] of [[-28, 188, 388, 74, 3, 0.72], [18, 184, 396, 60, 3, 0.62], [58, 204, 384, 46, 0, 0.7], [96, 236, 398, 58, 4, 0.6], [128, 190, 378, 62, 3, 0.65], [-112, 200, 382, 70, 3, 0.7], [-150, 196, 392, 54, 0, 0.66], [172, 186, 386, 66, 3, 0.66], [-62, 214, 372, 40, 5, 0.6], [44, 262, 412, 36, 5, 0.5]]) put(d, r, y, w, id, k, 0.07);   // 低一点的碎云、薄云
  // 先画远的、再画近的才叠得对：照离塔中心的远近排不出来（会转），所以靠「前后两次」加上每片边上都很软，看不出先后
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.instanceCount = A.length / 4; { const n = A.length / 4, C = new THREE.Vector3(), q = new THREE.Vector3(), at = (i) => q.set(TW.x + cos(A[i * 4]) * A[i * 4 + 1], A[i * 4 + 2], TW.z + sin(A[i * 4]) * A[i * 4 + 1]); let R = 0; for (let i = 0; i < n; i++) C.addScaledVector(at(i), 1 / n); for (let i = 0; i < n; i++) R = max(R, at(i).distanceTo(C) + A[i * 4 + 3] * 1.12 + B[i * 4 + 3] * A[i * 4 + 1] + 3); g.boundingSphere = new THREE.Sphere(C, R); }   // 整圈云多大：照每一朵真的在哪、多大、会飘多远算（以前写死 300 米，尾巴飘到 470 米：塔中心一转出画面，还看得到的云就整圈不见）
  const mk = (pass, order) => { const mt = new THREE.ShaderMaterial({ uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...U, uPass: { value: pass } }, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, premultipliedAlpha: true, fog: true }); mt.name = pass ? '塔顶的云（塔后面）' : '塔顶的云（塔前面）'; const o = new THREE.Mesh(g, mt); o.name = mt.name; o.renderOrder = order; o.matrixAutoUpdate = false; o.userData.noMirror = true; o.visible = false; scene.add(o); return o; };
  const M = [mk(1, -2), mk(0, 7)];
  { const t = new THREE.TextureLoader().load(new URL('./textures/lc_cloud.webp', import.meta.url).href, () => { U.tC.value = t; }); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; }   // flipY 一定要叫完 load 马上设：later.js 载图时就把上下翻好了，载完才改来不及（浓淡会读到光照那半张，云变成一堆泡泡）
  const v = new THREE.Vector3(), ss = (a, b, x) => { const t = Math.min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  return {
    get info() { return { 几朵: g.instanceCount, 好了: !!U.tC.value }; },
    update(dt, t, d) {
      const c0 = sun.color, day = ss(-0.10, 0.12, (c0.r - c0.b) / max(c0.r, c0.g, c0.b, 1e-3)), h = max(ss(470, 640, camera.position.y), 1 - day), on = !!U.tC.value && h < 0.99 && d < 9000; for (const o of M) o.visible = on; if (!on) return; U.uHigh.value = h; U.uT.value = t % 36000;
      v.copy(sun.position).sub(sun.target.position).normalize(); U.uSunD.value.copy(v); { const c = sun.color, l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, k = 0.85 * ss(0.12, 0.42, v.y) * ss(0.25, 0.6, sun.intensity / PI); U.uSunC.value.setRGB(c.r + (l * 1.0 - c.r) * k, c.g + (l * 0.99 - c.g) * k, c.b + (l * 0.965 - c.b) * k).multiplyScalar(sun.intensity / PI); const q = (1 - ss(0.12, 0.34, v.y)) * ss(0.25, 0.6, sun.intensity / PI); U.uLit.value.set((1.25 + 0.22 * k) * (1 - 0.70 * q), (1 + 0.12 * k) * (1 - 0.35 * q)); U.uRim.value = 1.6 * (1 - 0.62 * q); U.uDu.value = q; }  /* 白天的云是白的：太阳的暖色只留一点（天上的云也是）；黄昏太阳很低、逆着光：整朵压暗，只留边上一圈亮；夜晚照旧 */ U.uSkyC.value.copy(hemi.color).multiplyScalar(hemi.intensity / PI); U.uGndC.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity / PI);
    },
  };
}
