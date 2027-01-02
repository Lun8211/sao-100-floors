// dof.js — 电影镜头：对焦的东西清楚，前景和背景变朦胧，后面的灯变成一颗颗直直的椭圆光斑（2026-12-26；虚幻引擎叫 Cine Camera）
//   只有出场影片、招式連播、最后一击的时候开；平常走路、打王不开（会看不清楚王要做什么）
//   怎么做：每个点多远，拼图（tsr.js）本来就知道 → ① 缩成四分之一大小，算每个点该糊多大 ② 近的东西糊的时候会盖到旁边，所以每一小块先找最近最糊的 ③ 每个点照黄金角绕着自己取几十下，只收「糊得到我这里」的那些 → 跟真的镜头一样，亮点会摊成一颗光斑，不会糊成一团 ④ 跟清楚的那张合起来（只合 1080p：拖影本来就只看 1080p；最后合成时照透明度跟 4K 的清楚版混，省一整张 4K 图）
//   水花、光带、烟这些特效是半透明的，「多远」那张图里只有它们后面的墙 → 会跟着墙一起被糊掉。所以画特效的前后各记一张小的，多出来的地方＝有特效，就不糊
//   次序：拼图 → 这里 → 高速拖影 → 最后合成（以前放在拖影后面，镜头一动就整个被拖影盖掉）
//   对焦的地方慢慢拉过去（跟焦师转镜头一样），换镜头那一刻直接跳过去
//   用法：const D = buildDof({ renderer })；D.at(该对焦几米, 这一格几秒, 换镜头了吗)；画特效前 D.before(图)、画完 D.after(图)；D.run(拼好的大图, T.mv, 视角, 上下黑边, 小图偏了多少) → 回传 1080p 的图：rgb＝合好的（拖影拿去用）、a＝这里糊几成（最后合成用）；没开就回 null
import * as THREE from 'three';
import { TSR_PX } from './tsr.js';

const V = (v = null) => ({ value: v }), MAX = 13;   // 最多糊几个点（四分之一大小的点，4K 上＝52 个点）
// 一个点离镜头 z 米，该糊多大（四分之一大小的点；负数＝比对焦的近）。uF：对焦几米、前后几米都算清楚、背景无限远时糊多大、几成
const COC = `uniform vec4 uF; float coc(float z) { float d = z - uF.x; return clamp(sign(d) * max(abs(d) - uF.y, 0.0) / max(z, 0.5) * uF.z * uF.w, -${MAX}.0, ${MAX}.0); }`;
export function buildDof({ renderer: r }) {
  const tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), null), S = new THREE.Scene(), C = new THREE.Camera(); tri.frustumCulled = false; S.add(tri);
  const pass = (name, fs, u) => { const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 v; void main() { v = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'varying vec2 v;\n' + fs, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending }); m.name = name; return m; };
  const U = { uF: V(new THREE.Vector4(40, 5, 8, 0)), tM: V(), uP: V(new THREE.Vector4()), tK: V(), uB: V(0) };
  // 哪里有特效：画之前、画之后各缩一张小的来比
  const mP = pass('電影鏡頭 特效前', 'uniform sampler2D t; void main() { gl_FragColor = vec4(textureLod(t, v, 0.0).rgb, 1.0); }', { t: V() });
  const mK = pass('電影鏡頭 哪裡有特效', 'uniform sampler2D t, q; void main() { vec3 a = textureLod(t, v, 0.0).rgb, b = textureLod(q, v, 0.0).rgb, d = abs(a - b); float m = max(d.r, max(d.g, d.b)), l = max(b.r, max(b.g, b.b)); gl_FragColor = vec4(smoothstep(0.05, 0.50, m / (0.05 + 0.7 * l)), 0.0, 0.0, 1.0); }', { t: V(), q: V() });
  // ① 颜色还原成真的亮度、缩小；a＝该糊多大（四个里挑离镜头最近的，近的东西边边才糊得出去）。黑边盖住的地方没画，取最靠边那一排
  const mA = pass('電影鏡頭 縮小', COC + TSR_PX + /* glsl */`uniform highp sampler2D tM; uniform sampler2D tC, tK; uniform vec4 uP; uniform float uB;
void main() { vec3 c = vec3(0.0); float z = 1e4; vec2 u = vec2(v.x, clamp(v.y, uB + uP.w * 2.0, 1.0 - uB - uP.w * 2.0)); for (int i = 0; i < 4; i++) { vec2 o = (vec2(i & 1, i >> 1) - 0.5) * uP.zw; vec3 q = unT(textureLod(tC, u + o, 0.0).rgb); c += min(q, vec3(20.0)); z = min(z, abs(textureLod(tM, u + o, 0.0).b)); } gl_FragColor = vec4(c * 0.25, coc(z) * (1.0 - textureLod(tK, u, 0.0).r)); }`, { ...U, tC: V() });
  // ② 每 8 点见方：里面「比对焦近」的最糊多大，连隔壁也看
  const mT = pass('電影鏡頭 近的最糊多大', 'uniform sampler2D t; void main() { ivec2 c = ivec2(gl_FragCoord.xy) * 8, e = textureSize(t, 0) - 1; float m = 0.0; for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) m = max(m, -texelFetch(t, min(c + ivec2(x, y) * 2 + 1, e), 0).a); gl_FragColor = vec4(m, 0.0, 0.0, 1.0); }', { t: V() });
  const mN = pass('電影鏡頭 隔壁也看', 'uniform sampler2D t; void main() { ivec2 c = ivec2(gl_FragCoord.xy), e = textureSize(t, 0) - 1; float m = 0.0; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) m = max(m, texelFetch(t, clamp(c + ivec2(x, y), ivec2(0), e), 0).r); gl_FragColor = vec4(m, 0.0, 0.0, 1.0); }', { t: V() });
  // ③ 绕着自己取：远的只收跟我一样糊的、近的会盖过来。x 压扁一点、y 拉长一点＝宽银幕镜头的光斑
  const mG = pass('電影鏡頭 光斑', /* glsl */`uniform sampler2D t, tN; uniform vec4 uP;
void main() {
  ivec2 k = ivec2(gl_FragCoord.xy); vec4 c = texelFetch(t, k, 0); float near = texelFetch(tN, k / 8, 0).r, own = abs(c.a), R = max(own, near); if (R < 0.6) { gl_FragColor = vec4(c.rgb, 0.0); return; }
  float a = 0.3927 * float((((k.x ^ k.y) & 1) << 3) | ((k.y & 1) << 2) | ((((k.x ^ k.y) >> 1) & 1) << 1) | ((k.y >> 1) & 1)), st = max(0.8, R * R / 56.0), rad = st, n = 1.0, cov = 0.0, w = 1.0; vec3 s = c.rgb; mat2 g = mat2(-0.73736888, 0.67549029, -0.67549029, -0.73736888); vec2 d = vec2(cos(a), sin(a));
  for (int i = 0; i < 40; i++) { if (rad > R) break; vec2 q = v + d * rad * vec2(0.80, 1.12) * uP.xy; vec4 e = textureLod(t, q, 0.0); float z = abs(e.a); if (e.a > c.a) z = min(z, own * 2.0);   // 后面的东西不会糊到我前面来
    float m = smoothstep(rad - 0.75, rad + 0.75, z); s += mix(s / w, e.rgb, m); w += 1.0; n += 1.0; cov += e.a < -0.5 ? m : 0.0; rad += st / rad; d = g * d; }
  gl_FragColor = vec4(s / w, c.a < -0.6 ? 1.0 : clamp(cov / n * 2.2, 0.0, 1.0)); }`, { t: V(), tN: V(), uP: U.uP });
  // 上面每 4×4 点有十六种转法 → 把 4×4 平均，刚好全部抵消（不会有布纹、麻点）；糊得很少的地方只抹 2×2。结果往右上偏半个点，④ 会偏回来
  const mB = pass('電影鏡頭 抹平', 'uniform sampler2D t, tA, tN; uniform vec4 uP; void main() { ivec2 k = ivec2(gl_FragCoord.xy); vec2 o = gl_FragCoord.xy + 0.5; float R = max(abs(texelFetch(tA, k, 0).a), texelFetch(tN, k / 8, 0).r); vec4 a = textureLod(t, o * uP.xy, 0.0), s = vec4(0.0); for (int i = 0; i < 4; i++) s += 0.25 * textureLod(t, (o + vec2(i & 1, i >> 1) * 2.0 - 1.0) * uP.xy, 0.0); gl_FragColor = mix(a, s, smoothstep(0.8, 2.6, R)); }', { t: V(), tA: V(), tN: V(), uP: U.uP });
  // ④ 合起来：「多远」那张图是小的、每一格还偏半个点（拼图要的），先偏回来、四个点之间慢慢过渡，剪影才不会一格一格
  const mC = pass('電影鏡頭 合起來', COC + TSR_PX + /* glsl */`uniform highp sampler2D tM; uniform sampler2D tC, tO, tK; uniform vec2 uJ; uniform vec4 uP;
float cz(ivec2 i) { return abs(coc(abs(texelFetch(tM, clamp(i, ivec2(0), textureSize(tM, 0) - 1), 0).b))); }
void main() { vec4 s = textureLod(tC, v, 0.0), b = textureLod(tO, v - 0.5 * uP.xy, 0.0); vec2 q = v * vec2(textureSize(tM, 0)) + uJ - 0.5; ivec2 i = ivec2(floor(q)); vec2 f = q - vec2(i); float z = mix(mix(cz(i), cz(i + ivec2(1, 0)), f.x), mix(cz(i + ivec2(0, 1)), cz(i + 1), f.x), f.y);
  float k = max(b.a, smoothstep(0.25, 1.1, z * (1.0 - textureLod(tK, v, 0.0).r))); vec3 c = mix(unT(s.rgb), b.rgb, k); gl_FragColor = vec4(c / (1.0 + max(c.r, max(c.g, c.b))), k); }`, { uF: U.uF, uP: U.uP, tM: U.tM, tK: U.tK, tC: V(), tO: V(), uJ: V(new THREE.Vector2()) });
  const HF = { type: THREE.HalfFloatType, depthBuffer: false }, NF = { ...HF, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }, RT = (w, h, o = HF) => new THREE.WebGLRenderTarget(w, h, o), go = (m, to) => { tri.material = m; r.setRenderTarget(to); r.render(S, C); };
  const none = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); none.needsUpdate = true;
  let a = null, b = null, n = null, o = null, s = null, p = null, q = null, f = null, want = 0, k = 0, fx = false; const F = U.uF.value, keep = (fn) => { const r0 = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; fn(); r.setRenderTarget(r0); r.autoClear = ac; }, fit = (t, w, h, br = 0) => { if (t.width !== w || t.height !== h) t.setSize(w, h); t.scissorTest = br > 0; t.scissor.set(0, Math.max(0, Math.floor(t.height * br) - 2), t.width, Math.ceil(t.height * (1 - 2 * br)) + 4); };   // br＝上下黑边：盖住的地方不用算
  return {
    U, get on() { return k > 0.004; },
    open: 1,   // 光圈：背景糊多大（1＝平常）
    // far＝该对焦几米（null＝不开）；near＝前后几米都要清楚；cut＝换镜头了
    at(far, dt, cut = false, near = 5) { want = far > 0 ? 1 : 0; if (want) { if (cut || k < 0.01) { F.x = far; F.y = near; } else { const e = 1 - Math.exp(-dt * 5.5); F.x += (far - F.x) * e; F.y += (near - F.y) * e; } } k += (want - k) * (cut ? 1 : 1 - Math.exp(-dt * 5)); if (!want && k < 0.01) k = 0; },
    before(pic) { fx = false; if (k <= 0.004) return; const w = Math.max(2, pic.width >> 1), h = Math.max(2, pic.height >> 1); if (!p) { p = RT(w, h); q = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }); } fit(p, w, h); fit(q, w, h); mP.uniforms.t.value = pic.texture; keep(() => go(mP, p)); fx = true; },
    after(pic) { if (!fx) return; mK.uniforms.t.value = pic.texture; mK.uniforms.q.value = p.texture; keep(() => go(mK, q)); },
    run(big, mv, fov, bars = 0, jit = null) {
      if (!(k > 0.004) || !mv) { F.w = 0; return null; } const w = Math.max(2, big.width >> 2), h = Math.max(2, big.height >> 2), tw = Math.ceil(w / 8), th = Math.ceil(h / 8);
      if (!a) { a = RT(w, h); o = RT(w, h); s = RT(w, h); b = RT(tw, th, NF); n = RT(tw, th, NF); } fit(a, w, h, bars); fit(o, w, h, bars); fit(s, w, h, bars); fit(b, tw, th); fit(n, tw, th); if (!f) f = RT(mv.width, mv.height); fit(f, mv.width, mv.height, bars);
      F.z = this.open * h / 540 * 11 * Math.min(2.2, Math.tan(0.436) / Math.tan(fov * Math.PI / 360)); F.w = k; U.tM.value = mv.texture; U.tK.value = fx ? q.texture : none; U.uB.value = bars; U.uP.value.set(1 / w, 1 / h, 1 / big.width * 2, 1 / big.height * 2);   // 视角越窄（望远镜头）背景越糊
      if (jit) mC.uniforms.uJ.value.copy(jit); else mC.uniforms.uJ.value.set(0, 0);
      keep(() => { mA.uniforms.tC.value = big.texture; go(mA, a); mT.uniforms.t.value = a.texture; go(mT, b); mN.uniforms.t.value = b.texture; go(mN, n); mG.uniforms.t.value = a.texture; mG.uniforms.tN.value = n.texture; go(mG, o); mB.uniforms.t.value = o.texture; mB.uniforms.tA.value = a.texture; mB.uniforms.tN.value = n.texture; go(mB, s); mC.uniforms.tC.value = big.texture; mC.uniforms.tO.value = s.texture; go(mC, f); }); return f;
    },
    mats: () => { const g = new THREE.Group(); for (const m of [mP, mK, mA, mT, mN, mG, mB, mC]) g.add(new THREE.Mesh(tri.geometry, m)); return g; },
    free() { for (const x of [a, b, n, o, s, p, q, f]) if (x) x.dispose(); a = b = n = o = s = p = q = f = null; k = want = 0; F.w = 0; fx = false; },
  };
}
