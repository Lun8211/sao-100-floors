// wave.js — 湖面真的会起波纹（2026-12-25）
//   整片湖切成 1024×1024 小格（手机 512），每一格记四件事：水面多高、往上还是往下动多快、这里是不是水、刚刚被搅得多厉害；每一帧在显卡上照波动方程算一次
//   所以波纹会一圈一圈往外跑、互相穿过去、碰到桥墩和石台会弹回来。脚踩下去、水滴、整只砸进湖里，都只是「在哪里推一下」
//   用法：const W = buildWave({ renderer, lo, map, obstacles })；W.push(x, z, 半径, 浪多高, 一秒晃几下, 晃多久)；W.sway(…)＝这一帧轻轻晃一下；每帧 W.step(dt, 现在几秒)；水面拿 W.U；离开房间 W.free()
import * as THREE from 'three'; import { BOX_GLSL } from './roomcfg.js';

export function buildWave({ renderer: r, lo = false, map, obstacles = [] }) {
  const { min, max, exp, cos, ceil, PI } = Math, N = lo ? 512 : 1024, S = 268, DX = S / N, M = 72, SPEED = 4.6;   // SPEED＝平常的波纹一秒跑几米；大浪跑得快（boom）
  const F = (x) => { const s = String(+x.toFixed(6)); return /[.e]/.test(s) ? s : s + '.0'; }, V = (v) => ({ value: v }), scene = new THREE.Scene(), cam = new THREE.Camera(), tri = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), full = new THREE.Mesh(tri, null); full.frustumCulled = false;
  const mat = (name, fs, u, o = {}) => { const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'precision highp float; precision highp int; precision highp sampler2D;' + String.fromCharCode(10) + fs, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, ...o }); m.name = name; return m; };
  const uT = V(null), uK = V(new THREE.Vector4());
  // 一开始：哪里是水（地板图说的）
  const mI = mat('水波 开始', `uniform sampler2D t; ${BOX_GLSL} void main() { vec2 x = (gl_FragCoord.xy / ${F(N)} - 0.5) * ${F(S)}; gl_FragColor = vec4(0.0, 0.0, step(textureLod(t, rUV(x), 0.0).a, 0.24) * step(length(x), 131.0), 0.0); }`, { t: V(map) });
  // 往前算一小步：每一格看四周八格，比四周低就往上、比四周高就往下；碰到不是水的格子当作墙，波会弹回来
  const mS = mat('水波 算', `uniform sampler2D t; uniform vec4 k;
void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 o = texelFetch(t, p, 0); if (o.b < 0.5) { gl_FragColor = vec4(0.0); return; } vec2 s = vec2(0.0);
#define Q(X, Y, W) { vec4 q = texelFetch(t, p + ivec2(X, Y), 0); s += (q.b > 0.5 ? q.rg : o.rg) * W; }
  Q(1, 0, 4.0) Q(-1, 0, 4.0) Q(0, 1, 4.0) Q(0, -1, 4.0) Q(1, 1, 1.0) Q(-1, 1, 1.0) Q(1, -1, 1.0) Q(-1, -1, 1.0) s = (s - 20.0 * o.rg) / 6.0;
  float ed = length((vec2(p) + 0.5) / ${F(N)} - 0.5) * ${F(S)}, so = 5.0 * smoothstep(114.0, 130.0, ed), v = (o.g + k.x * (k.y * s.x + 1.6 * s.y)) * exp(-(k.z + so + 1.5 * smoothstep(0.25, 1.6, abs(o.r))) * k.x), h = clamp((o.r + v * k.x) * exp(-(0.06 + so * 0.7 + 0.8 * smoothstep(0.25, 1.6, abs(o.r))) * k.x), -2.5, 4.0); gl_FragColor = vec4(h, v, 1.0, max(o.a * exp(-k.w * (1.0 + 0.35 * o.a) * k.x), min(abs(v) * 0.8, 9.0))); }`, { t: uT, k: uK });
  // 做成水面要用的：往哪边斜、多高、被搅得多厉害
  const mN = mat('水波 斜面', `uniform sampler2D t; void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 o = texelFetch(t, p, 0); if (o.b < 0.5) { gl_FragColor = vec4(0.0); return; } vec2 g = vec2(0.0);
#define Q(X, Y, W) { vec4 q = texelFetch(t, p + ivec2(X, Y), 0); g += vec2(X, Y) * ((q.b > 0.5 ? q.r : o.r) * W); }
  Q(1, 0, 2.0) Q(-1, 0, 2.0) Q(0, 1, 2.0) Q(0, -1, 2.0) Q(1, 1, 1.0) Q(-1, 1, 1.0) Q(1, -1, 1.0) Q(-1, -1, 1.0) gl_FragColor = vec4(g / ${F(8 * DX)}, o.r, o.a); }`, { t: uT });
  // 推一下：中间往下、旁边往上（加起来水没有变多变少）
  const inst = (n) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); a.setUsage(THREE.DynamicDrawUsage); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iS', a); g.setAttribute('iT', b); g.instanceCount = 0; return [g, a, b]; };
  const [pg, pa, pb] = inst(M), mP = mat('水波 推', 'varying vec2 q; varying vec4 c; void main() { float d = dot(q, q), g = exp(-d), k = (1.0 - d) * g; if (c.w > 0.5) { float x = (sqrt(d) - 1.45) * 2.3, f = exp(-x * x); gl_FragColor = vec4(c.y * f, c.x * c.y * f * x, 0.0, c.z * f); } else gl_FragColor = vec4(c.y * k, c.x * k, 0.0, c.z * g); }', {}, { vertexShader: `attribute vec4 iS; attribute vec3 iT; varying vec2 q; varying vec4 c; void main() { q = position.xy * 2.5; c = vec4(iS.w, iT); gl_Position = vec4((iS.xy + q * iS.z) * ${F(2 / S)}, 0.0, 1.0); }`, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor }), splat = new THREE.Mesh(pg, mP); splat.frustumCulled = false;
  // 桥墩、倒柱、大石头：在水里挖掉（波碰到会弹）
  const [og, oa] = inst(obstacles.length), mO = mat('水波 石头', 'varying vec2 q; void main() { if (dot(q, q) > 1.0) discard; gl_FragColor = vec4(0.0); }', {}, { vertexShader: `attribute vec4 iS; varying vec2 q; void main() { q = position.xy; gl_Position = vec4((iS.xy + q * iS.z) * ${F(2 / S)}, 0.0, 1.0); }` }), stone = new THREE.Mesh(og, mO); stone.frustumCulled = false; { let n = 0; for (const [x, z, a] of obstacles) if (a > 0.9) oa.array.set([x, z, a, 0], n++ * 4); og.instanceCount = n; }

  let A = null, B = null, C = null, src = [], now = [], c = SPEED, quiet = 99; const U = { tWv: V(null), uWv: V(new THREE.Vector4(1 / S, DX, SPEED, 0)) };
  const rt = (o) => new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, ...o }), draw = (m, to, o = full) => { if (o === full) full.material = m; scene.children = [o]; r.setRenderTarget(to); r.render(scene, cam); };
  function open() { A = rt(); B = rt(); C = rt({ minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: lo ? 2 : 8 }); draw(mI, A); if (og.instanceCount) draw(mO, A, stone); quiet = 0; }
  const put = (n, x, z, a, v, h, f, ring = 0) => { pa.array.set([x, z, a, v], n * 4); pb.array.set([h, f, ring], n * 3); }; let wall = [];
  return {
    U, N, S, peek: () => C,
    // 在 (x, z) 推一下：rad 多大一块、h 浪多高（米）、hz 一秒上下晃几次（晃越慢圈跟圈隔越远）、sec 晃多久才停、foam 顺便搅起多少白沫
    push(x, z, rad, h, hz = 1.2, sec = 0.9, foam = 0) { if (src.length < 56) src.push([x, z, rad, h, hz * PI * 2, 3 / sec, 0, foam]); },
    // 这一帧轻轻晃（站在水里的脚）：每帧叫一次
    sway(x, z, rad, h, hz, ph) { if (now.length < 22) now.push([x, z, rad, h, hz * PI * 2, ph]); },
    // 整只砸进来：一整圈 h 米高的水墙，从 1.45×rad 那一圈往外冲；大浪跑得快（v＝一秒几米），慢慢降回平常的速度
    slam(x, z, rad, h, v = 30, foam = 8) { c = v; wall.push([x, z, rad, h, foam]); },
    step(dt, t) {
      if (dt <= 0 && A) return; const r0 = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; if (!A) open(); let n = 0; dt = min(dt, 0.05); for (const [x, z, a, h, f] of wall) put(n++, x, z, a, c * 4.6 / a, h, f, 1); wall = [];
      for (const s of src) { const [x, z, a, h, w, k] = s, q = s[6]; if (n < M) put(n++, x, z, a, -h * w * w * cos(w * q) * exp(-k * q) * dt, 0, q ? 0 : s[7]); s[6] += dt; } src = src.filter((s) => s[6] * s[5] < 4.2); for (const [x, z, a, h, w, ph] of now) if (n < M) put(n++, x, z, a, h * w * w * cos(w * t + ph) * dt, 0, 0); now = [];
      quiet = n ? 0 : quiet + dt; c += (SPEED - c) * (1 - exp(-dt / 1.7)); U.uWv.value.z = c;
      if (quiet < 40) { if (n) { pg.instanceCount = n; pa.needsUpdate = pb.needsUpdate = true; draw(mP, A, splat); } const m = max(1, ceil(c * dt / DX / 0.62)), h = dt / m; uK.value.set(h, (c / DX) ** 2, 0.30, 0.62); for (let i = 0; i < m; i++) { uT.value = A.texture; draw(mS, B); [A, B] = [B, A]; } uT.value = A.texture; draw(mN, C); }
      U.tWv.value = C.texture; U.uWv.value.w = 1; r.setRenderTarget(r0); r.autoClear = ac;
    },
    calm() { src = []; now = []; wall = []; c = SPEED; if (A) { const r0 = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; draw(mI, A); if (og.instanceCount) draw(mO, A, stone); uT.value = A.texture; draw(mN, C); r.setRenderTarget(r0); r.autoClear = ac; } },
    mats: () => { const g = new THREE.Group(); for (const m of [mI, mS, mN]) g.add(new THREE.Mesh(tri, m)); g.add(new THREE.Mesh(pg, mP), new THREE.Mesh(og, mO)); return g; },
    free() { for (const q of [A, B, C]) if (q) q.dispose(); A = B = C = null; src = []; now = []; U.uWv.value.w = 0; U.tWv.value = null; },
  };
}
