// blur.js — 高速拖影（2026-12-26；虚幻引擎叫 Motion Blur）：甩尾、挥爪、振翅的时候，照电影机的快门拉出一条残影
//   每个点上一格在哪，拼图（tsr.js）本来就算好了（王的每一段骨头、翅膀、人、镜头都有）→ 这里只做三步：
//   ① 切成一小块一小块（16 点见方），找出每一块里跑最快的是往哪、多快 ② 看看隔壁八块，快的东西会扫到隔壁 ③ 只有「附近有东西在跑」的地方才沿着那个方向取十一点混起来；没动的地方一个点都不碰，还是原本那么利
//   东西自己在动的，拖满；镜头转动造成的只拖一点点（全拖会晕），放影片时才拖多一点
//   用法：const B = buildBlur({ renderer })；B.run(拼好的大图, T.mv（拼图算的「上一格在哪」）, 镜头, 上一格的镜头矩阵, 这一格几秒, 放影片吗) → 回传一张图（颜色已经乘好 a：a＝要盖掉几成），没有东西在跑就回 null
import * as THREE from 'three';
import { TSR_PX } from './tsr.js';

const V = (v = null) => ({ value: v }), T = 16, MAX = 46;   // 一块几个点；最多拖几个点（小图的点）
export function buildBlur({ renderer: r }) {
  const tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), null), S = new THREE.Scene(), C = new THREE.Camera(); tri.frustumCulled = false; S.add(tri);
  const pass = (name, fs, u) => { const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 v; void main() { v = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'varying vec2 v;\n' + fs, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending }); m.name = name; return m; };
  const U = { tM: V(), uS: V(new THREE.Vector4()), uK: V(new THREE.Vector4(1, 0.3, 0, 0)), uA: V(new THREE.Matrix4()), uB: V(new THREE.Matrix4()), uE: V(new THREE.Vector3()) };   // uK：自己动的拖几成、镜头动的拖几成、第几格；uE＝镜头在哪
  const VEL = /* glsl */`uniform highp sampler2D tM; uniform vec4 uS, uK; uniform mat4 uA, uB; uniform vec3 uE;
// 这一点一格跑多少（小图的几个点），z＝多远
vec3 vel(ivec2 c) {
  vec4 m = texelFetch(tM, clamp(c, ivec2(0), ivec2(uS.xy) - 1), 0); if (m.w < 0.05) return vec3(0.0, 0.0, abs(m.z)); vec2 u = (vec2(c) + 0.5) * uS.zw, a = m.xy, k = a;
  if (m.z < 0.0) { vec4 h = uA * vec4(u * 2.0 - 1.0, 0.5, 1.0); vec3 d = h.xyz / h.w - uE, f = vec3(uA * vec4(0.0, 0.0, 0.5, 1.0)) / (uA * vec4(0.0, 0.0, 0.5, 1.0)).w - uE; d *= -m.z / max(dot(d, normalize(f)), 1e-4); vec4 q = uB * vec4(uE + d, 1.0); k = q.xy / max(q.w, 1e-3) * 0.5 + 0.5 - u; }   // 自己在动的：把镜头造成的那份拆开
  vec2 s = -((a - k) * uK.x + k * uK.y) * uS.xy; float l = length(s); return vec3(s * min(1.0, ${MAX}.0 / max(l, 1e-3)), abs(m.z)); }
`;
  const mX = pass('拖影 每一塊最快的（橫）', VEL + `void main() { ivec2 c = ivec2(int(gl_FragCoord.x) * ${T}, int(gl_FragCoord.y)); vec2 b = vec2(0.0); float l = 0.0; for (int i = 0; i < ${T}; i++) { vec2 q = vel(c + ivec2(i, 0)).xy; float d = dot(q, q); if (d > l) { l = d; b = q; } } gl_FragColor = vec4(b, 0.0, 1.0); }`, U);
  const mY = pass('拖影 每一塊最快的（直）', `uniform sampler2D t; void main() { ivec2 c = ivec2(int(gl_FragCoord.x), int(gl_FragCoord.y) * ${T}), e = textureSize(t, 0) - 1; vec2 b = vec2(0.0); float l = 0.0; for (int i = 0; i < ${T}; i++) { vec2 q = texelFetch(t, min(c + ivec2(0, i), e), 0).xy; float d = dot(q, q); if (d > l) { l = d; b = q; } } gl_FragColor = vec4(b, 0.0, 1.0); }`, { t: V() });
  const mN = pass('拖影 隔壁的也看', 'uniform sampler2D t; void main() { ivec2 c = ivec2(gl_FragCoord.xy), e = textureSize(t, 0) - 1; vec2 b = texelFetch(t, c, 0).xy; float l = dot(b, b); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 q = texelFetch(t, clamp(c + ivec2(x, y), ivec2(0), e), 0).xy; float d = dot(q, q); if (d <= l) continue; if (x == 0 || y == 0 || dot(normalize(q), vec2(-float(x), -float(y))) > 0.2) { l = d; b = q; } } gl_FragColor = vec4(b, 0.0, 1.0); }', { t: V() });
  const mG = pass('拖影 沿著跑的方向混', VEL + TSR_PX + /* glsl */`
uniform sampler2D tC, tN;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy); float n0 = ign(gl_FragCoord.xy + 5.588238 * uK.z), n1 = ign(gl_FragCoord.yx + 17.3 + 5.588238 * uK.z); vec2 vn = texelFetch(tN, ivec2((gl_FragCoord.xy + (vec2(n1, n0) - 0.5) * 8.0) / ${T}.0), 0).xy; float L = length(vn); if (L < 1.0) { gl_FragColor = vec4(0.0); return; }
  vec3 k = vel(c); float lc = length(k.xy), W = 0.0; vec3 o = vec3(0.0); const float N = 11.0; float mv = smoothstep(0.6, 2.2, lc);   // mv＝这个点自己在动
  for (float i = 0.0; i < N; i += 1.0) {
    float t = (i + n0) / N - 0.5; vec2 p = gl_FragCoord.xy + vn * t; ivec2 q = ivec2(p); if (q == c) continue; vec3 s = vel(q); float d = abs(t) * L, ls = length(s.xy), z = 0.15 + 0.025 * k.z, fg = clamp(1.0 + (k.z - s.z) / z, 0.0, 1.0), bg = clamp(1.0 + (s.z - k.z) / z, 0.0, 1.0);
    // 前面的东西扫过来盖住我 ＋ 我自己在跑、露出后面的 ＋ 两边一起跑
    float w = fg * clamp(1.0 - 2.0 * d / max(ls, 0.01) + 0.6, 0.0, 1.0) * step(0.8, ls) + bg * clamp(1.0 - 2.0 * d / max(lc, 0.01) + 0.6, 0.0, 1.0) * mv; w = min(w, 1.0); o += min(unT(textureLod(tC, p * uS.zw, 0.0).rgb), vec3(24.0)) * w; W += w; }
  float w0 = mix(max(N - W, 0.0), N * 0.05, mv), A = W / max(W + w0, 1e-3); gl_FragColor = vec4(o / max(W + w0, 1e-3), A);
}`, { ...U, tC: V(), tN: V() });
  const NF = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }, run = (m, to) => { tri.material = m; r.setRenderTarget(to); r.render(S, C); };
  let a = null, b = null, c = null, o = null, n = 0; const A4 = new THREE.Matrix4();
  return {
    k: 1,   // 拖多长（1＝平常快门开 1/64 秒、放影片 1/48 秒，跟电影一样）
    run(big, mv, cam, P0, PV, dt, film) {   // P0＝没有偏一点点的投影；PV＝上一格的「世界 → 画面」
      if (!mv || !(dt > 0)) return null; const w = mv.width, h = mv.height, tw = Math.ceil(w / T), th = Math.ceil(h / T), r0 = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false;
      if (!a) { a = new THREE.WebGLRenderTarget(tw, h, NF); b = new THREE.WebGLRenderTarget(tw, th, NF); c = new THREE.WebGLRenderTarget(tw, th, NF); o = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }); } if (o.width !== w || o.height !== h) { a.setSize(tw, h); b.setSize(tw, th); c.setSize(tw, th); o.setSize(w, h); }
      const s = this.k * Math.min(1.5, Math.max(0.35, 1 / (film ? 48 : 64) / dt)); U.tM.value = mv.texture; U.uS.value.set(w, h, 1 / w, 1 / h); U.uK.value.set(s, s * (film ? 0.7 : 0.22), n = (n + 1) % 64, 0); U.uA.value.multiplyMatrices(cam.matrixWorld, A4.copy(P0).invert()); U.uB.value.copy(PV); U.uE.value.setFromMatrixPosition(cam.matrixWorld);
      run(mX, a); mY.uniforms.t.value = a.texture; run(mY, b); mN.uniforms.t.value = b.texture; run(mN, c); mG.uniforms.tN.value = c.texture; mG.uniforms.tC.value = big.texture; run(mG, o); r.setRenderTarget(r0); r.autoClear = ac; return o;
    },
    mats: () => { const g = new THREE.Group(); for (const m of [mX, mY, mN, mG]) g.add(new THREE.Mesh(tri.geometry, m)); return g; },
    free() { for (const q of [a, b, c, o]) if (q) q.dispose(); a = b = c = o = null; },
  };
}
