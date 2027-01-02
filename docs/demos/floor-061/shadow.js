// shadow.js — 王的真影子（2026-12-26；虚幻引擎叫 Virtual Shadow Maps）
//   以前王的影子只是五颗看不见的球，圆圆糊糊的。现在每一格从「太阳」「穹顶的洞口」「放招最亮那盏灯」各看王一眼，把看到的画成一张图：哪里被挡住、挡住的东西离灯多远
//   房间的石头、水、雾、王自己上色时都来查这三张（lair.js 的 kingSun、kingSky、kingLamp）；王平常站的地方最亮的是洞口的天光，所以翅膀、尾巴的影子会落在牠自己背上、腿上：
//   ① 影子有腿、有爪、有尾巴的形状 ② 离挡住的东西越远，边边越糊（真的影子就是这样）③ 翅膀像彩色玻璃：不是全黑，光穿过去会带着翅膀的颜色 ④ 雾里的光柱会被王切断
//   灯很近（举在头上、含在嘴里），所以从灯看出去不能用普通镜头（最多看不到半圈）：把方向压成一个圆盘，转身 130 度都看得到
//   存的是「挡掉几成」（清成 0＝什么都没挡）；第四格＝挡住的东西多远 × 挡掉几成，糊开以后除回来就是「平均多远」
//   画的是面少的那份王（5 万＋2 万个三角形），影子看不出来
//   用法：const SH = buildShadow({ renderer, U: lair.U, K: 王, size })；每格画图之前 SH.draw()；SH.on＝false 就用旧的球；SH.list()＝事先画一次用；SH.free()
import * as THREE from 'three';

const N = 1024, { max, min, asin, tan, sin, cos, hypot } = Math;
export function buildShadow({ renderer: r, U, K, size }) {
  const v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4()), C = new THREE.Camera(), S = [new THREE.Scene(), new THREE.Scene(), new THREE.Scene()], RT = [null, null, null], P = v4(3), V = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]; S.forEach((s, i) => { s.name = '影子：' + ['太陽', '放招的燈', '洞口的天光'][i]; s.matrixWorldAutoUpdate = false; });
  // 世界里的一点 → 图上哪里（太阳：平平地投过去；灯：压成圆盘）
  const AT = [/* glsl */`uniform vec4 uS0[4]; varying float vD, vZ; vec4 shAt(vec3 w) { vec4 p = vec4(w, 1.0); vD = dot(uS0[2], p); vZ = 1.0; return vec4(dot(uS0[0], p) * 2.0 - 1.0, dot(uS0[1], p) * 2.0 - 1.0, clamp(vD / 400.0, 0.0, 1.0) * 2.0 - 1.0, 1.0); }`,
    /* glsl */`uniform vec4 uS1[4]; varying float vD, vZ; vec4 shAt(vec3 w) { vec3 d = w - vec3(uS1[0].w, uS1[1].w, uS1[2].w); vD = length(d); vec3 q = vec3(dot(uS1[0].xyz, d), dot(uS1[1].xyz, d), dot(uS1[2].xyz, d)) / max(vD, 1e-3); vZ = q.z; return vec4(q.xy / max(1.0 + q.z, 0.02) * uS1[3].z * 2.0, clamp(vD / 400.0, 0.0, 1.0) * 2.0 - 1.0, 1.0); }`];
  AT[2] = AT[0].split('uS0').join('uS2'); const NEAR = ['', 'if (vD < uS1[3].w || vZ < -0.80) discard;', ''], near = ['', 'uniform vec4 uS1[4];', ''];   // 贴在灯旁边的不算（灯本来就握在爪子里、含在嘴里）；在灯正背后的也不算
  const mat = (name, i, vs, fs, u, o) => { const m = new THREE.ShaderMaterial({ name, uniforms: { uS0: U.uS0, uS1: U.uS1, uS2: U.uS2, ...u }, vertexShader: vs, fragmentShader: near[i] + ' varying float vD, vZ;\n' + fs, side: THREE.DoubleSide, toneMapped: false, fog: false, lights: false, ...o }); return m; };
  const solid = (i) => mat('王的影子（身體）', i, '#include <common>\n#include <skinning_pars_vertex>\n' + AT[i] + /* glsl */`
void main() {
  #include <skinbase_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  gl_Position = shAt((modelMatrix * vec4(transformed, 1.0)).xyz); }`, `void main() { ${NEAR[i]} gl_FragColor = vec4(1.0, 1.0, 1.0, vD); }`, {}, { blending: THREE.NoBlending });
  // 翅膀：破洞照样是洞；薄膜透过来的光带颜色，翅脉几乎不透
  const glass = (i) => mat('王的影子（翅膀）', i, '#include <common>\n' + K.wingGL.replace('varying vec4 vW; varying vec3 vP, vN;', 'varying vec4 vW; varying vec3 vP;') + AT[i] + /* glsl */`
void main() { int id = int(aW.w + 0.5); float hd = floor(aW.w * 0.5 + 0.01), sd = mod(aW.w + 0.01, 2.0) < 0.5 ? 1.0 : -1.0; vec3 p = wAt(aW.x, aW.y, aW.z, id, hd); p.x *= sd;
  vec4 q = modelMatrix * uWm * vec4(position + p, 1.0); { float k = q.y - 0.30; if (k < 0.9) q.y = 0.30 + 0.9 * exp((k - 0.9) / 0.9); } vP = q.xyz; vW = vec4(aW.xyz, hd); gl_Position = shAt(vP); }`, /* glsl */`varying vec4 vW; varying vec3 vP; uniform sampler2D tV; uniform vec3 uWg[10]; uniform vec2 uWx;
${K.wingCut[0]}
${K.wingCut[2]}
void main() { ${NEAR[i]} ${K.wingCut[1]}
  float fib = smoothstep(0.38, 0.92, x.g), rt = smoothstep(0.62, 0.02, u + 0.2 * (x.g - 0.5)), vn = clamp(v * 1.05 + 0.35 * rt * fib, 0.0, 1.0); vec3 G = wG(u * 1.10 - 0.03 + 0.22 * (w - 0.35) * out1 + 0.08 * (n1 - 0.5) + 0.06 * (x.b - 0.5));
  G /= max(max(G.r, max(G.g, G.b)), 0.05); vec3 b = 1.0 - mix(vec3(1.0), G * G, 0.90) * (0.78 * (1.0 - 0.92 * vn) * (1.0 - 0.75 * smoothstep(0.60, 0.70, rot))); gl_FragColor = vec4(b, dot(b, vec3(0.3333)) * vD); }`, { uWp: K.W.uWp, uWq: K.W.uWq, uWm: K.W.uWm, uWg: K.W.uWg, uWx: K.W.uWx, tV: K.W.tV },
    { depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
  const thin = K.levels(), pair = [];   // 每一样：原本那个、影子用的面少的形状
  S.forEach((s, i) => {
    const M = solid(i); for (const [m, , g] of thin) { const o = new THREE.SkinnedMesh(g, M); o.bind(m.skeleton, m.bindMatrix); o.frustumCulled = false; o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; o.renderOrder = 1; s.add(o); pair.push([o, m]); }
    if (K.wing) { const o = new THREE.Mesh(K.wing.geometry, glass(i)); o.frustumCulled = false; o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; o.renderOrder = 0; s.add(o); pair.push([o, K.wing]); }
  });
  const rt = (i) => (RT[i] ||= Object.assign(new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), {})), cc = new THREE.Color(); let on = true, tick = 0;
  // 王离中心最远的骨头多远（尾巴甩直的时候很长）
  const reach = (c) => { let d = 0; for (const b of K.B) { const e = b.matrixWorld.elements; d = max(d, hypot(e[12] - c.x, e[13] - c.y, e[14] - c.z)); } return max(d + 1.6 * size, K.skin ? K.skin.reach : K.wing && K.wing.visible ? 10.4 * size : 0); };
  function paint(i) {
    const r0 = r.getRenderTarget(), al = r.getClearAlpha(), ac = r.autoClear; r.getClearColor(cc); r.setClearColor(0x000000, 0); r.autoClear = false;
    for (const [o, m] of pair) if (o.parent === S[i]) { o.visible = m.visible; o.matrixWorld.copy(m.matrixWorld); if (o.isSkinnedMesh) { o.bindMatrix.copy(m.bindMatrix); o.bindMatrixInverse.copy(m.bindMatrixInverse); } }
    r.setRenderTarget(rt(i)); r.clear(); r.render(S[i], C); r.setRenderTarget(r0); r.setClearColor(cc, al); r.autoClear = ac; U['tS' + i].value = RT[i].texture;
  }
  return {
    get on() { return on; }, set on(v) { on = v; }, soft: 0.010, big: 0.10, hole: 0.5,   // soft＝太阳看起来多大（影子边多软）；big＝放招灯多大（光照到多远的几成）；hole＝洞口算几成大
    draw(known = false) {   // known＝每根骨头在哪已经算好了
      const A = U.uS0.value, B = U.uS1.value, D = U.uS2.value, gone = K.U.uKX.value.x; if (!on || !K.root.visible || gone > 0.98) { A[3].x = B[3].x = D[3].x = 0; return; }
      if (!known) K.root.updateWorldMatrix(true, true); const c = V[0].setFromMatrixPosition(K.B[0].matrixWorld), R = reach(c), [, X, Y, Z] = V, k = 1 - gone; tick++;
      const lamp = U.uGI.value.x > 0 && U.uGL.value[0].w > 0, sun = U.uLT.value.y > 0.01, H = U.uLH.value;
      const flat = (M, i, soft) => { X.set(0, Math.abs(Z.y) > 0.9 ? 0 : 1, Math.abs(Z.y) > 0.9 ? 1 : 0).cross(Z).normalize(); Y.crossVectors(Z, X); const h = 0.5 / R; M[0].set(X.x * h, X.y * h, X.z * h, 0.5 - c.dot(X) * h); M[1].set(Y.x * h, Y.y * h, Y.z * h, 0.5 - c.dot(Y) * h); M[2].set(Z.x, Z.y, Z.z, 200 - c.dot(Z)); M[3].set(k, soft * N * h, 0, 0); paint(i); };
      const q9 = lamp && B[3].x > 0 ? tick % 4 : -1;   // 灯亮着：0、2 画灯，1 画太阳，3 画洞口
      if (!sun) A[3].x = 0; else if ((q9 < 0 ? tick % 2 : q9 === 1) || A[3].x <= 0) { Z.copy(U.uLK.value).normalize(); flat(A, 0, this.soft); }   // 太阳、洞口轮流更新（一格一张），放招的灯每一格都更新
      if ((q9 < 0 ? tick % 2 === 0 : q9 === 3) || D[3].x <= 0) { Z.set(c.x - H.x, c.y - H.y, c.z - H.z); const l = Z.length(); Z.multiplyScalar(1 / l); flat(D, 2, H.w / l * this.hole); }
      if (lamp && q9 > 0 && q9 % 2) { /* 这一格不画灯的影子，沿用上一格的 */ } else if (lamp) {
        const g = U.uGL.value[0]; Z.set(c.x - g.x, c.y - g.y, c.z - g.z); const d = max(Z.length(), 0.01); Z.multiplyScalar(1 / d); X.set(Math.abs(Z.y) > 0.9 ? 1 : 0, Math.abs(Z.y) > 0.9 ? 0 : 1, 0).cross(Z).normalize(); Y.crossVectors(Z, X); const th = d > R * 1.12 ? min(2.3, asin(R / d) * 1.05) : 2.3, kk = 0.5 / tan(th / 2);
        A.length && B[0].set(X.x, X.y, X.z, g.x); B[1].set(Y.x, Y.y, Y.z, g.y); B[2].set(Z.x, Z.y, Z.z, g.z); B[3].set(k, this.big * g.w * kk * 0.5 * N, kk, min(2.2, 0.10 * g.w)); paint(1);
      } else B[3].x = 0;
    },
    // 新外壳（kingskin.js）：实心的一份、彩玻璃一份（光穿过去带颜色）。head＝顶点着色器前面、at＝怎么算位置；fh、fb＝玻璃的颜色怎么来（没给＝实心）
    wear(o0, g, u, head, at, fh = '', fb = '') { S.forEach((s, i) => { const o = new THREE.Mesh(g, mat(fb ? '王的影子（彩玻璃）' : '王的影子（外殼）', i, head + AT[i] + 'void main() { ' + at + ' }', fh + `void main() { ${NEAR[i]} ` + (fb ? fb + ' gl_FragColor = vec4(b, dot(b, vec3(0.3333)) * vD); }' : 'gl_FragColor = vec4(1.0, 1.0, 1.0, vD); }'), u, fb ? { depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor } : { blending: THREE.NoBlending })); o.frustumCulled = false; o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; o.renderOrder = fb ? 0 : 1; s.add(o); pair.push([o, o0]); }); },
    list: () => S.map((s, i) => [s, C, rt(i)]),
    probe: () => ({ 太阳: +U.uS0.value[3].x.toFixed(2), 灯: +U.uS1.value[3].x.toFixed(2), 洞口: +U.uS2.value[3].x.toFixed(2) }),
    free() { for (const i of [0, 1, 2]) { if (RT[i]) RT[i].dispose(); RT[i] = null; U['tS' + i].value = null; U['uS' + i].value[3].x = 0; } },
  };
}
