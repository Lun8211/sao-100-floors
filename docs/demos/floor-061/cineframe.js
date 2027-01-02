// cineframe.js — 出场影片的上下黑边：从上下慢慢滑进来，王、碎玻璃、水花盖在黑边上面＝破框构图（2026-12-27）
//   黑边是夹在画面中间的一张黑纸：远的东西被它挡住，王、飞到前面的碎玻璃、溅起来的水盖在它上面 → 看起来像冲出荧幕
//   怎么知道哪些要盖在黑边上面：照深度图算回这个点在房间哪里，在王旁边那颗大球里、又高过水面的，就是王；大钟那一整圈也不挡；碎玻璃（rosefly.js）自己照远近决定；水花是后画的，本来就在上面
//   用法：const CF = buildCineFrame({ renderer, K, AI, near })；每格 CF.step(几秒, 影片现在的样子或 null, 对焦几米)；CF.mesh 放进「最后才画」那批（最先画）；画那批以前 CF.draw(画到哪, 镜头, 场景那张, 偏多少)；细节层画完 CF.mask(画到哪, 镜头, 场景那张)；CF.wire(拼图用的网格)；手机不用这支
import * as THREE from 'three';
const { min, max, exp, sin, cos } = Math, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, k) => a + (b - a) * k, ss = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); }, V4 = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w);

// 离黑边多远（单位＝画面高；小于 0＝看得到画面的那一块里面）。uF＝中间那块的中心（0～1）、cos、sin；uH＝半高；uFS＝画布宽、高、1/宽、1/高；uFJ＝拼图故意偏的那一点点；uFD＝碎玻璃多近才盖在黑边上面、开了没、一点点余地
export const FRAME_GLSL = /* glsl */`uniform vec4 uF, uFS, uCk; uniform float uH; uniform vec3 uFD; uniform vec2 uFJ;
float frame9(vec2 q) { vec2 p = (q - uF.xy) * vec2(uFS.x * uFS.w, 1.0); return abs(p.y * uF.z - p.x * uF.w) - uH; }
vec2 here9() { return (gl_FragCoord.xy - uFJ) * uFS.zw; }
// 从镜头看过去，这个点是不是在大钟那一圈里面（连挡在大钟前面的树枝一起算）；最外面那圈齿照真的形状。uCk＝大钟中心、外圈半径
bool clock9(vec3 P) { vec3 D = P - cameraPosition; if (D.z > -1.0) return false; vec2 c = cameraPosition.xy + D.xy * ((uCk.z - cameraPosition.z) / D.z) - uCk.xy; float r = length(c); return r < uCk.w || (r < uCk.w + 9.0 && abs(P.z - uCk.z) < 11.0); }
`;
// 这个点要不要盖在黑边上面：大钟那一圈；王旁边 uPop.w 米以内、高过 uPx.x 米；或离镜头 uPx.y 米以内（石灯、飞过镜头的花瓣）
const POP9 = 'uniform vec4 uPop; uniform vec2 uPx; uniform mat4 uI; bool pop9(vec2 s, float z) { vec4 h = uI * vec4(s * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); vec3 P = h.xyz / h.w; return clock9(P) || (P.y > uPx.x && (distance(P, uPop.xyz) < uPop.w || distance(P, cameraPosition) < uPx.y)); }';
const VS = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
const FS = /* glsl */`uniform highp sampler2D tDp; uniform vec2 uDz;
${FRAME_GLSL}
${POP9}
void main() { float a = clamp(0.5 + frame9(here9()) * uFS.y, 0.0, 1.0); if (a < 0.003 || pop9(gl_FragCoord.xy * uFS.zw, texelFetch(tDp, ivec2(gl_FragCoord.xy * uDz), 0).r)) discard; gl_FragColor = vec4(0.0, 0.0, 0.0, a); }`;

export function buildCineFrame({ renderer: r, K, AI, near }) {
  const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), F = V4(0.5, 0.5, 1, 0), F0 = F.clone(), H = { value: 0.51 }, H0 = { value: 0.51 }, pop = V4();
  const CU = { uF: { value: F }, uH: H, uFS: { value: V4(1, 1, 1, 1) }, uFD: { value: new THREE.Vector3(60, 0, 0) }, uFJ: { value: new THREE.Vector2() }, uCk: { value: V4(0, 258, -343, 163) } }, U = { ...CU, tDp: near.tDp, uI: { value: new THREE.Matrix4() }, uPop: { value: pop }, uFo: { value: 0 }, uPx: { value: new THREE.Vector2(0.9, 0) }, uDz: { value: new THREE.Vector2(1, 1) } };
  const pre = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
  const mesh = new THREE.Mesh(tri, new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: FS, ...pre })); mesh.name = '電影黑邊'; mesh.frustumCulled = false; mesh.renderOrder = -100; mesh.visible = false; mesh.matrixAutoUpdate = false;
  // 细节层（真正 4K 的那一张）也要照黑边擦掉：同一支程式，连「有几成」一起擦
  const MU = { ...U, uFS: { value: V4(1, 1, 1, 1) }, uFJ: { value: new THREE.Vector2() }, uDz: { value: new THREE.Vector2(1, 1) } }, MS = new THREE.Scene(), mk = new THREE.Mesh(tri, new THREE.ShaderMaterial({ uniforms: MU, vertexShader: VS, fragmentShader: FS, ...pre, blendDstAlpha: THREE.OneMinusSrcAlphaFactor })); mk.name = '電影黑邊 擦細節層'; mk.frustumCulled = false; MS.name = '擦細節層'; MS.add(mk);
  const va = new THREE.Vector3(); let T = 0, on = false, seen = false, out = 0, shot = -1, h9 = 0.5;
  const film = (f, dt) => {   // f：i 第几镜、a 这一镜几秒了、t 整段几秒了、b 离大圆窗炸开几秒、h 砸下来几秒了（还没砸＝0）、ro 离大吼几秒
    let y = 0.5, rot = 0, D = 60, py = 0.9, pz = 0, bar = 0.085; const jolt = (q, a, s, v) => (q > 0 ? a * exp(-q * s) * sin(q * v) : 0);
    if (f.i === 0) { pz = 24; py = 0.30; }   // 第 1 镜：近的石灯站在黑边前面，黑边从它后面滑进来
    if (f.i === 2) { const b = f.b; bar = 0.130 + 0.012 * ss(0.2, 1.2, b); D = 98; for (const c of [-1.62, -0.94, -0.62, -0.36]) if (b > c && b < 0) y += 0.006 * exp(-(b - c) * 13) * sin((b - c) * 70); if (b > 0) { rot = jolt(b, 0.022, 4, 31); y += jolt(b, 0.014, 5, 37); bar -= 0.075 * exp(-b * 6); } }   // 第 3 镜：黑边收紧一点 → 窗炸开那一下被震开又弹回来，玻璃飞到黑边上 → 王张开翅膀，角、爪子和飘带伸出黑边
    if (f.i === 3) D = 70;   // 俯冲：王冲出来，黑边被撑开
    if (f.h > 0 && f.i < 6) { rot += jolt(f.h, 0.020, 4.5, 41); y += jolt(f.h, 0.014, 4.5, 53); }
    if (f.i === 5) D = 140;
    if (f.i === 6) { bar = 0.120; pz = 17; }   // 脸：角、花、触角和飞过镜头的花瓣都在黑边外面
    if (f.i === 7) { const q = f.ro; D = 78; bar = q < 0 ? 0.085 + 0.055 * ss(-0.98, -0.12, q) : 0.085 + 0.055 * exp(-q * 9); if (q > 0) { rot += jolt(q, 0.016, 5, 45); y += jolt(q, 0.012, 5, 40); } }   // 吼之前黑边慢慢收紧（吸一口气），一吼就被震开
    // 黑边自己慢慢走到该有的厚度，不会突然变；开头那一秒从画面外滑进来
    const w = 0.5 - bar * ss(0, 1.0, f.t); h9 = f.t < 1 ? w : h9 + (w - h9) * (1 - exp(-dt * (f.i === 2 && f.b > 0 && f.b < 0.5 ? 40 : f.i === 7 && f.ro > 0 ? 30 : 7)));
    F.set(0.5, y, cos(rot), sin(rot)); H.value = h9; CU.uFD.value.set(D, 1, 0.004);
    const up = K.root.visible && !AI.S.gone; if (up) K.B[0].getWorldPosition(va); pop.set(va.x, va.y, va.z, up ? 62 : 0); U.uPx.value.set(py, pz); CU.uCk.value.w = f.i === 3 || f.i === 6 ? -99 : 163;   // 俯冲和脸那两镜：背景的大钟是糊的，不伸出来
  };
  return {
    U: CU, mesh, get on() { return on; }, list: (cam, rt) => [[MS, cam, rt]],   // list＝开门以前要先编好的
    step(dt, f, fo = 0) { T += dt; U.uFo.value = fo; F0.copy(F); H0.value = H.value;
      if (f) { seen = true; out = 0; if (shot < 0) h9 = 0.5; shot = f.i; film(f, dt); }
      else if (seen) { out += dt; F.set(0.5, 0.5, 1, 0); H.value = mix(h9, 0.504, ss(0, 0.8, out)); if (out > 0.8) { pop.w = 0; seen = false; CU.uFD.value.y = 0; shot = -1; } }   // 演完：黑边往上下滑出去
      on = seen; mesh.visible = on; },
    off() { seen = on = mesh.visible = false; CU.uFD.value.y = 0; shot = -1; },
    draw(to, cam, src, jit) { if (!on) return; CU.uFS.value.set(to.width, to.height, 1 / to.width, 1 / to.height); if (jit) CU.uFJ.value.copy(jit); else CU.uFJ.value.set(0, 0); U.uI.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); },
    mask(to, cam, src) { if (!on) return; MU.uFS.value.set(to.width, to.height, 1 / to.width, 1 / to.height); MU.uDz.value.set(src.width / to.width, src.height / to.height); const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(to); r.render(MS, cam); r.autoClear = ac; },
    // 拼图要知道黑边这个点上一格在画面哪里（黑边会滑、会抖；不然会照后面的东西去找，边会糊成两条）
    wire(host) { if (!host || !host.isMesh) return; const m = new THREE.ShaderMaterial({ uniforms: { ...CU, uPop: U.uPop, uI: U.uI, uFo: U.uFo, uF0: { value: F0 }, uH0: H0, uPx: U.uPx }, vertexShader: VS, fragmentShader: `uniform highp sampler2D tD; uniform vec2 uN; uniform float uFo;   // uFo＝镜头对焦几米（有景深的时候黑边当成刚好在焦点上，边才不会糊；0＝没开）
${FRAME_GLSL}
${POP9}
uniform vec4 uF0; uniform float uH0; vec2 was9(vec2 q) { vec2 s = vec2(uFS.x * uFS.w, 1.0), p = (q - uF.xy) * s; p = vec2(p.x * uF.z + p.y * uF.w, p.y * uF.z - p.x * uF.w); p.y *= uH0 / uH; return uF0.xy + vec2(p.x * uF0.z - p.y * uF0.w, p.x * uF0.w + p.y * uF0.z) / s; }
void main() { vec2 q = here9(); if (frame9(q) < -0.003) discard; float z = texelFetch(tD, ivec2(gl_FragCoord.xy), 0).r; if (pop9(gl_FragCoord.xy * uFS.zw, z)) discard; z = 2.0 * uN.x * uN.y / (uN.y + uN.x - (z * 2.0 - 1.0) * (uN.y - uN.x)) * 0.995; gl_FragColor = vec4(was9(q) - q, uFo > 0.0 ? min(z, uFo) : z, 0.01); }`, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending }); m.name = '拼圖 電影黑邊'; const o = new THREE.Mesh(tri, m); o.name = m.name; o.frustumCulled = false; o.renderOrder = -50; o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; o.visible = false; o.onBeforeRender = () => { }; host.add(o); const u = host.material.uniforms; this.flow = () => { for (const k of ['tD', 'uN']) if (u[k]) m.uniforms[k] = u[k]; o.visible = on && Boolean(u.tD); }; },
    flow() { },
  };
}
