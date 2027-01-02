// doorway.js — 迷宮區的大门一推开，从外面就看得到守层王的大殿（2026-12-26）
//   怎么做：大殿是另一个场景。门开着的时候，照「外面的镜头离外面大门多远、朝哪」在大殿门口放一颗一模一样的镜头，把大殿真的画出来（倒影、雾、调色都是大殿自己那套 lens.js），
//   贴在门洞里的一层壳上（照荧幕的位置取图，不是贴在墙上的照片）→ 人往前走、转头，里面跟着正确地动；走进去那一刻，看到的就是同一个画面
//   只画门洞在荧幕上的那一块（图的大小有上限）；没在推门的时候壳是藏着的，一点都不花时间
//   两边一比一（一米就是一米）：外面的门小一圈（11／13），所以看不到大殿自己那扇门的门框
//   壳＝贴着门洞里面那条黑通道的内侧：门扇在壳的前面，照样挡得住；透明度写 64＝告诉外面的后期（map.js 的 uDoor）「这一块调好颜色了」
//   漏出来的冷光：地上一片（照门缝多宽算，越开越大）、门洞两侧和门板朝里那一面（bronze.js 的 leak）。不加新的灯——灯的数量一变，整座城的着色器都要重编
import * as THREE from 'three';
const { min, max, PI, cos, sin, sqrt } = Math, GS = 11, RI = 0.4275 * GS, CY = (1.107 - 0.066) * GS, TOP = CY + RI;   // 外面的门放大几倍、门洞半宽、拱从多高开始弯、门洞最高（bronze.js 的 GATE）
export const HALL = { END: -8.2, BACK: -8.9, SUN: { day: 1, dusk: 0.55, night: 0.6 }, STEP: { day: [0.300, 0.255, 0.190], dusk: [0.200, 0.120, 0.080], night: [0.060, 0.048, 0.085] }, LAMP: { day: 0.16, dusk: 0.30, night: 0.55 }, LEAK: { day: 0.20, dusk: 0.17, night: 0.11 } };   // END＝走到门后几米就换成大殿（门板有四米半长，要整个退到镜头后面才换，不然会看到门板忽然不见）、SUN＝外面的天光照进门里的地上几成、STEP＝门外石板现在看起来多亮（门里第一步要接得上）、BACK＝壳有多深；LAMP＝漏到地上的光有多亮、LEAK＝照到门板上的（推门的时候里面的灯还没亮，只有高窗的光，所以都很淡：2026-12-26）

// 外面最后会再做一次 ACES 色调映射：先倒着算回去，出来才会跟大殿里看到的一样
const M3 = (...a) => new THREE.Matrix3().set(...a).invert(), A_IN = M3(0.59719, 0.35458, 0.04823, 0.07600, 0.90834, 0.01566, 0.02840, 0.13383, 0.83777), A_OUT = M3(1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602);
const VS = /* glsl */`varying vec3 vL, vW; void main() { vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const NOISE = /* glsl */`float hs(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); } float vn(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1.0, 0.0)), f.x), mix(hs(i + vec2(0.0, 1.0)), hs(i + 1.0), f.x), f.y); }`;
const SHELL = /* glsl */`
varying vec3 vL, vW; uniform sampler2D tP; uniform mat4 uVP; uniform vec4 uS; uniform vec4 uF; uniform vec3 uG; uniform mat3 uAI, uAO;   // uS＝冷雾多浓、几秒了、外面的曝光、透明度写多少
${NOISE}
void main() {
  vec3 d = normalize(vW - cameraPosition); vec4 q = uVP * vec4(cameraPosition + d * 70.0, 1.0); vec3 o = texture2D(tP, clamp(q.xy / max(q.w, 1e-3) * 0.5 + 0.5, 0.001, 0.999)).rgb;
  if (uS.x > 0.001) {   // 里面还没准备好：一团慢慢翻的冷雾，中间透着光；准备好了就从中间散开
    vec2 p = vL.xy * 0.16 + d.xy * 1.3; float t = uS.y, n = vn(p * 1.3 + vec2(t * 0.10, -t * 0.16)) * 0.5 + vn(p * 2.9 + vec2(-t * 0.17, -t * 0.22)) * 0.3 + vn(p * 6.1 + vec2(t * 0.2, -t * 0.3)) * 0.2, r = length((vL.xy - vec2(0.0, 3.2)) * vec2(0.19, 0.11));
    vec3 f = mix(vec3(0.030, 0.052, 0.066), vec3(0.42, 0.55, 0.60), exp(-r * r * 1.5) * (0.35 + 0.95 * n)); float k = smoothstep(0.0, 1.0, uS.x * 1.7 - 0.7 * (1.0 - min(1.0, r * 0.9)) * (1.4 - n)); o = mix(o, f, clamp(k, 0.0, 1.0)); }
  o = clamp(o, 0.0, 1.0); o = mix(o / 12.92, pow((o + 0.055) / 1.055, vec3(2.4)), step(0.04045, o)); if (vL.y < 0.01) {   // 外面的天光斜斜照进门里几步路：门槛才不会是一条死线。石板的花纹用自己的亮暗当底（o 很暗，只取纹路），边缘被门框的影子切成斜的、柔的
      float z = -vL.z, x = vL.x + z * 0.35, tx = 0.72 + 0.34 * vn(vL.xz * 1.7) + 0.22 * vn(vL.xz * 6.3), sd = smoothstep(4.9 + z * 0.10, 4.1 - z * 0.42, abs(x)), fl = exp(-z * 0.62) * sd; vec3 od = o / (1.0 + 14.0 * max(o.r, max(o.g, o.b))); o += (od * 5.0 + sqrt(od) * 0.22) * uF.rgb * (uF.w * exp(vL.z * 0.62)) + uG.rgb * tx * (uF.w * fl * mix(1.0, 0.55, smoothstep(0.0, 0.9, z)));
      float s = smoothstep(0.62, 0.55, z); if (s > 0.0) { float j = smoothstep(0.012, 0.030, abs(fract(vL.x / 1.35 + 0.5) - 0.5) * 1.35), lip = smoothstep(0.0, 0.10, z) * smoothstep(0.62, 0.50, z); o = mix(o, uG.rgb * uF.w * (0.50 + 0.30 * vn(vL.xz * vec2(3.0, 9.0))) * (0.35 + 0.65 * lip) * mix(0.35, 1.0, j) + o * 0.25, s); } }   // 门槛：一条长石条，两边磨圆、几块接起来
  o /= max(1.0, max(o.r, max(o.g, o.b)) / 0.98); vec3 y = clamp(uAO * o, 0.0, 0.985), A = 0.983729 * y - 1.0, B = 0.4329510 * y - 0.0245786, C = 0.238081 * y + 0.000090537; gl_FragColor = vec4(uAI * ((-B - sqrt(max(B * B - 4.0 * A * C, 0.0))) / (2.0 * A)) * (0.6 / uS.z), uS.w);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// 地上那片光：门里是一大片亮的东西，地上每一点能从门缝看到多宽，就有多亮（边缘自然是柔的，离门越远越散）
const SPILL = /* glsl */`
varying vec3 vL, vW; uniform vec3 uC; uniform vec4 uG;   // uG＝门缝半宽、几秒了
${NOISE}
void main() {
  float z = max(vL.z, 0.02), lo = max(vL.x + (-uG.x - vL.x) * (z + 11.0) / z, -5.5), hi = min(vL.x + (uG.x - vL.x) * (z + 11.0) / z, 5.5), e = max(0.0, hi - lo) / 11.0;
  e *= mix(0.45, 1.0, smoothstep(0.0, 2.6, z)) / (1.0 + z * z * 0.05) * smoothstep(10.5, 5.0, z) * (0.86 + 0.28 * vn(vL.xz * 0.55 + vec2(uG.y * 0.16, -uG.y * 0.11)));
  gl_FragColor = vec4(uC * e, 1.0);
}`;

export function buildDoorway({ renderer, scene, R, lens, cam, lo = false, lair, door, compile }) {   // lair＝LAIR 那包尺寸、door＝(v) 告诉外面的后期门开着、compile＝map.js 的背景编译
  let G = null, on = false, out = null, n = 0, t = 0; const M = new THREE.Matrix4(), T = new THREE.Matrix4(), P = new THREE.Matrix4(), C = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Vector4(), Z = new THREE.Vector3(1, 1, 1), size = new THREE.Vector2(), box = new THREE.Vector4(0, 0, 1, 1), root = new THREE.Group(); root.name = 'gate-look'; root.visible = false;
  const pass = (name, fs, u, o = {}) => { const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: fs, ...o }); m.name = name; return m; };
  const mS = pass('門裡看進去', SHELL, { tP: { value: null }, uVP: { value: new THREE.Matrix4() }, uS: { value: new THREE.Vector4(1, 0, 1, 64) }, uF: { value: new THREE.Vector4(1, 1, 1, 0) }, uG: { value: new THREE.Vector3(0, 0, 0) }, uAI: { value: A_IN }, uAO: { value: A_OUT } }, { side: THREE.DoubleSide, blending: THREE.NoBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  const mL = pass('門裡漏出來的光', SPILL, { uC: { value: new THREE.Color(0, 0, 0) }, uG: { value: new THREE.Vector4() } }, { transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  // 壳：门洞的形状往里拉长，后面封起来
  const shell = (() => { const m = RI + 0.42, L = [[m, 0], ...Array.from({ length: 25 }, (_, i) => [cos(i / 24 * PI) * m, CY + sin(i / 24 * PI) * m]), [-m, 0]], p = [], quad = (a, b, z0, z1) => { p.push(a[0], a[1], z0, b[0], b[1], z0, b[0], b[1], z1, a[0], a[1], z0, b[0], b[1], z1, a[0], a[1], z1); }; for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length]; quad(a, b, 0, HALL.BACK); p.push(0, 4, HALL.BACK, a[0], a[1], HALL.BACK, b[0], b[1], HALL.BACK); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return new THREE.Mesh(g, mS); })();
  // 光落在哪些面上：三级台阶（map.js 的 buildLabBase）的踏面、立面，和下面的平台。门在柱子外 10.3 米、台阶从 10 米开始
  const spill = (() => { const p = [], W = 9.5, X = [[4.1 - 0.3, 0], [5.05 - 0.3, -0.4], [6.0 - 0.3, -0.8], [11, -1.2]]; let z0 = 0; for (const [z1, y] of X) { p.push(-W, y, z0, -W, y, z1, W, y, z1, -W, y, z0, W, y, z1, W, y, z0); if (y > -1.2) p.push(-W, y, z1, -W, y - 0.4, z1, W, y - 0.4, z1, -W, y, z1, W, y - 0.4, z1, W, y, z1); z0 = z1; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return new THREE.Mesh(g, mL); })();
  shell.name = '門裡看進去'; spill.name = '門裡漏出來的光'; shell.renderOrder = -30; spill.renderOrder = 1; for (const m of [shell, spill]) m.frustumCulled = false; root.add(shell, spill);
  const hue = new THREE.Color(0.62, 0.86, 1.0), ang = (k) => 1.30 * (1 - (1 - k) ** 3);
  const api = {
    get on() { return on; }, get mat() { return M; }, get rect() { return box; }, get gate() { return G; }, mist: 1, shell,
    // 外面那扇门载好了才摆得上去；ready＝现在能不能用
    fit(g) { if (!g || !g.root || !g.leaf) return false; if (G === g) return true; G = g; T.makeRotationY(g.root.rotation.y).setPosition(g.root.position); root.position.copy(g.root.position); root.rotation.copy(g.root.rotation); root.updateMatrixWorld(true); if (!root.parent) scene.add(root); M.makeTranslation(0, lair.STONE, lair.LEAF).multiply(T.invert()); V.set(0, 4.5, -4.2).applyMatrix4(root.matrixWorld); g.leak.p.value.copy(V); g.leak.d.value.set(0, 0, 1, 0).applyMatrix4(root.matrixWorld); g.leak.d.value.w = -g.leak.d.value.dot(Q.set(root.position.x, root.position.y, root.position.z, 0)); return true; },
    // 外面的位置 → 大殿里的位置（x, z）；back＝倒过来
    to(x, y, z) { V.set(x, y, z).applyMatrix4(M); return V; }, back(x, y, z) { V.set(x, y - lair.STONE, z - lair.LEAF).applyMatrix4(root.matrixWorld); return V; }, get yaw() { return G ? G.root.rotation.y : 0; },
    // 背景里先编好、先偷偷画一次（照外面那一套设定）
    warm: (camera) => { const v = root.visible; root.visible = true; const p = compile(root, camera, scene); root.visible = v; return p; }, parts: [shell, spill],
    start() { if (on || !G) return; on = true; n = 0; t = 0; const post = door(true); mS.uniforms.uS.value.w = post ? 64 : 1; renderer.getDrawingBufferSize(size); const a = size.x / max(1, size.y), k = sqrt((lo ? 0.32e6 : 1.75e6) / a), w = min(size.x, Math.round(k * a)), h = min(size.y, Math.round(k)); if (!out) { out = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }); out.texture.name = '門裡看進去'; } out.setSize(w, h); mS.uniforms.tP.value = out.texture; root.visible = true; },
    stop() { if (!on) return; on = false; root.visible = false; door(false); lens.part.value.set(0, 0, 1, 1); if (out) out.dispose(); out = null; mS.uniforms.tP.value = null; if (G) G.leak.c.value.setRGB(0, 0, 0); },
    // 每一格（外面的镜头已经摆好、外面还没画）：k＝门开几成、time＝白天黄昏夜晚、draw(图, 宽, 高)＝用大殿的镜头画一张、see＝里面准备好了没
    //   go＝人走过门槛几成了（天光那一片慢慢收掉，跟大殿里看到的接上）
    step(dt, k, camera, time, see, draw, go = 0) {
      t += dt; const u = mS.uniforms.uS.value, a = ang(k), gap = RI * (1 - cos(a)) + 0.05 * k, m = 1 - this.mist; mS.uniforms.uF.value.set(...(time === 'night' ? [0.72, 0.86, 1.0] : [1.0, 0.92, 0.82]), (HALL.SUN[time] ?? 1) * (1 - go)); mS.uniforms.uG.value.set(...(HALL.STEP[time] || HALL.STEP.day)); u.x = this.mist; u.y = t; u.z = renderer.toneMappingExposure || 1; const g = min(1, gap / 2.2); mL.uniforms.uG.value.set(gap, t, 0, 0); mL.uniforms.uC.value.copy(hue).multiplyScalar(HALL.LAMP[time] ?? 1); G.leak.c.value.copy(hue).multiplyScalar((HALL.LEAK[time] ?? 1) * g);
      if (!see || (lo && n++ % 2 && m > 0.99)) return;   // 手机：两格画一次，中间那一格照视线方向去同一张图上取
      // 门洞在荧幕上的哪一块（有一角跑到镜头后面＝整个荧幕都算）
      camera.updateMatrixWorld(); let x0 = 1, x1 = -1, y0 = 1, y1 = -1, near = 1e9; P.copy(camera.projectionMatrix); C.multiplyMatrices(camera.matrixWorldInverse, root.matrixWorld); for (const x of [-RI, RI]) for (const y of [0, TOP]) { Q.set(x, y, 0, 1).applyMatrix4(C); near = min(near, -Q.z); Q.applyMatrix4(P); if (Q.w < 0.3) { near = 0; continue; } const X = Q.x / Q.w, Y = Q.y / Q.w; x0 = min(x0, X); x1 = max(x1, X); y0 = min(y0, Y); y1 = max(y1, Y); }
      const e = lo ? 0.10 : 0.015; if (near < 0.35) { x0 = y0 = -1; x1 = y1 = 1; near = 0.1; } else { x0 = max(-1, x0 - e); x1 = min(1, x1 + e); y0 = max(-1, y0 - e); y1 = min(1, y1 + e); } if (x1 - x0 < 0.01 || y1 - y0 < 0.01) return;
      // 大殿那颗镜头：同样的位置和方向；门以外的东西不画（近平面推到门口）
      cam.near = max(0.1, near * 0.98); cam.matrixWorld.multiplyMatrices(M, camera.matrixWorld).decompose(cam.position, cam.quaternion, Z); cam.scale.set(1, 1, 1); cam.fov = camera.fov; cam.aspect = camera.aspect; cam.layers.mask = camera.layers.mask; cam.updateMatrixWorld(true);
      const E = P.elements, f = cam.far, z = cam.near; E[2] = E[6] = 0; E[10] = -(f + z) / (f - z); E[11] = -1; E[14] = -2 * f * z / (f - z); const sx = 2 / (x1 - x0), sy = 2 / (y1 - y0); C.set(sx, 0, 0, -(x1 + x0) / (x1 - x0), 0, sy, 0, -(y1 + y0) / (y1 - y0), 0, 0, 1, 0, 0, 0, 0, 1); cam.projectionMatrix.multiplyMatrices(C, P); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      box.set((x0 + 1) / 2, (y0 + 1) / 2, (x1 - x0) / 2, (y1 - y0) / 2); lens.part.value.copy(box); mS.uniforms.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(M); draw(out, out.width, out.height);
    },
  };
  return api;
}
