// lairsun.js — 窗户和天花板的光真的照进来（2026-12-27）
//   每一道光都从外面往房间里「拍一张照」：这条光线碰到的第一样石头在多远、半路穿过什么颜色的玻璃。石头、水、雾、王、人上色的时候拿来问一次，就知道自己照不照得到、照到什么颜色
//     → 窗花和彩玻璃的颜色印在水面、墙、柱子上；树枝和窗格把光柱切成一条一条；东西碎了重拍那一小块，光马上跟着变
//   三道光拼在同一张图（省一个贴图格）：一格四个数＝颜色 565（两个）＋远近（两个），所以只能一点一点问、不能让显卡自己混 → 每次故意偏一点点，拼图那一层会把好几格平均掉，边边就是软的
//   用法：const S = buildSun({ renderer })；S.set([网格…])＝谁会挡光；S.draw()＝全部重拍；S.redo(盒子)＝只重拍那一小块（东西碎掉的时候）、每格 S.step()；S.U＝给着色器的；着色器里用 lairSun（lair.js）
import * as THREE from 'three';
import { SUNS, unit } from './roomcfg.js';
import { HALL_SURF } from './hallmat.js';
import { GLASS_GLSL, TINT_GLSL } from './hallglass.js';
import { LEAF_TEX } from './leaftex.js';

export const NS = SUNS.length;
// 着色器里：wlAt(第几道, 位置, 往旁边偏几格, 离表面几米以内不算, 多带颜色)＝这一点收到的颜色（0＝被挡住）
export const SUN_GLSL = /* glsl */`
#define NSUN ${NS}
uniform highp sampler2D tSun, tSunC; uniform vec4 uSM[NSUN * 3], uSI; uniform vec3 uSK[NSUN], uSC[NSUN];   // uSM＝每道光三行：图上横的、直的、离多远；uSI＝1÷整张图宽、高、远近最多几米、一格几米；uSK＝往哪边照、uSC＝颜色×多亮
${TINT_GLSL}
vec3 wlAt(int k, vec3 P, vec2 jit, float bias, float tk) {
  vec4 p = vec4(P, 1.0); vec2 u = vec2(dot(uSM[k * 3], p), dot(uSM[k * 3 + 1], p)); if (u.x <= 0.003 || u.x >= 0.997 || u.y <= 0.003 || u.y >= 0.997) return vec3(0.0); u.x = (u.x + float(k)) / float(NSUN);
  vec4 q = floor(textureLod(tSun, u + jit * uSI.xy, 0.0) * 255.0 + 0.5); if (dot(uSM[k * 3 + 2], p) - bias > (q.b * 256.0 + q.a) / 65535.0 * uSI.z) return vec3(0.0); float g = q.r * 256.0 + q.g; vec3 c = vec3(floor(g / 2048.0) / 31.0, mod(floor(g / 32.0), 64.0) / 63.0, mod(g, 32.0) / 31.0); return wlTint(c * c, tk); }   // 存的是开根号，暗的颜色才分得细
// 四点平均（石头、水面用）：r＝0～1 的乱数，把四点转一个角度；wide＝几格宽
vec3 wlTap(vec2 u, float z, float tk) { vec4 q = floor(textureLod(tSun, u, 0.0) * 255.0 + 0.5); if (z > (q.b * 256.0 + q.a) / 65535.0 * uSI.z) return vec3(0.0); float g = q.r * 256.0 + q.g; vec3 c = vec3(floor(g / 2048.0) / 31.0, mod(floor(g / 32.0), 64.0) / 63.0, mod(g, 32.0) / 31.0); return wlTint(c * c, tk); }
bool wlDark(vec2 u, float z) { vec4 q = floor(textureLod(tSunC, u, 0.0) * 255.0 + 0.5); return z > (q.b * 256.0 + q.a) / 65535.0 * uSI.z; }   // 这附近一整块都照不到
vec3 wlSoft(int k, vec3 P, float r, float wide, float bias) {
  vec4 p = vec4(P, 1.0); vec2 u = vec2(dot(uSM[k * 3], p), dot(uSM[k * 3 + 1], p)); if (u.x <= 0.003 || u.x >= 0.997 || u.y <= 0.003 || u.y >= 0.997) return vec3(0.0); u.x = (u.x + float(k)) / float(NSUN); float z = dot(uSM[k * 3 + 2], p) - bias; if (wlDark(u, z)) return vec3(0.0);
#ifdef WLBI
  { vec2 h9 = uSI.xy * clamp(wide * 0.5, 1.0, 3.0), g9 = u / h9, c9 = floor(g9) + 0.5, f9 = g9 - c9, wa = 0.5 * (0.5 - f9) * (0.5 - f9), wb = 0.75 - f9 * f9, wc = 0.5 * (0.5 + f9) * (0.5 + f9); vec3 o9 = vec3(0.0); for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) o9 += wlTap((c9 + vec2(float(x) - 1.0, float(y) - 1.0)) * h9, z, 0.72) * ((x == 0 ? wa.x : x == 1 ? wb.x : wc.x) * (y == 0 ? wa.y : y == 1 ? wb.y : wc.y)); return o9; }
#else
  float a = r * 6.2832; vec2 c = vec2(cos(a), sin(a)) * wide * uSI.xy, s = vec2(-sin(a), cos(a)) * wide * uSI.xy; vec3 a0 = wlTap(u + c, z, 0.72) + wlTap(u - c * 0.86, z, 0.72); if (a0.r + a0.g + a0.b <= 0.0) return vec3(0.0);   // 对角两点都照不到＝在暗处，后面两点不用查（大部分地方省一半）
  return (a0 + wlTap(u + s * 0.62, z, 0.72) + wlTap(u - s * 0.36, z, 0.72)) * 0.25;
#endif
}
`;

// 没有玻璃的洞（天花板破洞、窗被打碎）：光当成 0.30，比穿过彩玻璃的亮一点；再亮的话窗一破整个画面就白掉。这里先换成存进图里的写法（开根号、565）
const OPEN = (() => { const v = Math.sqrt(0.30), g = Math.round(v * 31) * 2048 + Math.round(v * 63) * 32 + Math.round(v * 31); return [Math.floor(g / 256) / 255, (g % 256) / 255]; })();
const VS = /* glsl */`attribute vec4 aK; varying vec4 vK; varying vec2 vU; varying float vZ; uniform vec4 uZ; void main() { vK = aK * 255.0; vU = uv; vZ = dot(uZ, vec4(position, 1.0)); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const FS = /* glsl */`varying vec4 vK; varying vec2 vU; varying float vZ;
#ifdef GLASS
${HALL_SURF}
${GLASS_GLSL}
void main() { if (vK.x < 135.0 || vK.x > 150.0) discard; vec3 c = sqrt(clamp(glassC(vU, vK.y / 255.0, max(length(dFdx(vU)), length(dFdy(vU)))), 0.0, 1.0)); float g = floor(c.r * 31.0 + 0.5) * 2048.0 + floor(c.g * 63.0 + 0.5) * 32.0 + floor(c.b * 31.0 + 0.5); gl_FragColor = vec4(floor(g / 256.0) / 255.0, mod(g, 256.0) / 255.0, 0.0, 0.0); }
#else
${LEAF_TEX}
void main() { if ((vK.x > 135.0 && vK.x < 150.0) || (vK.x > 195.0 && vK.x < 212.0)) discard; if (vK.x > 230.5 && vK.x < 234.5 && vK.y < 248.5 && leafCut(vU) > 0.0) discard;   // 玻璃、火苗不挡光；叶子照形状剪
  float q = floor(clamp(vZ, 0.0, 1.0) * 65535.0 + 0.5); gl_FragColor = vec4(${OPEN[0].toFixed(6)}, ${OPEN[1].toFixed(6)}, floor(q / 256.0) / 255.0, mod(q, 256.0) / 255.0); }
#endif`;

export function buildSun({ renderer: R, leaf = null, tile = 2048, box = [[-345, -1, -378], [345, 466, 162]] }) {
  const rt = new THREE.WebGLRenderTarget(tile * NS, tile, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, stencilBuffer: false }), cams = [], V = (x) => ({ value: x }), far = 1700, gl = R.getContext(), M4 = new THREE.Matrix4(), v = new THREE.Vector3(); rt.texture.name = '窗光圖';
  const NC = tile / 16, rc = new THREE.WebGLRenderTarget(NC * NS, NC, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false, stencilBuffer: false }); rc.texture.name = '窗光小圖'; const U = { tSunC: V(rc.texture), tSun: V(rt.texture), uSM: V(Array.from({ length: NS * 3 }, () => new THREE.Vector4())), uSI: V(new THREE.Vector4(1 / (tile * NS), 1 / tile, far, 0)), uSK: V(SUNS.map((s) => new THREE.Vector3(...unit(s.dir)))), uSC: V(SUNS.map(() => new THREE.Vector3())) };
  const corners = []; for (let i = 0; i < 8; i++) corners.push([box[i & 1][0], box[(i >> 1) & 1][1], box[i >> 2][2]]);
  SUNS.forEach((s, k) => {   // 每道光一台平行的镜头：站在外面、朝着光走的方向看，刚好装得下整间房
    const d = U.uSK.value[k], cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, far - 1); cam.up.set(0, Math.abs(d.y) > 0.92 ? 0 : 1, Math.abs(d.y) > 0.92 ? -1 : 0); cam.position.set(0, 0, 0); cam.lookAt(d.x, d.y, d.z); cam.updateMatrixWorld(true); const b = new THREE.Box3(); for (const c of corners) b.expandByPoint(v.set(...c).applyMatrix4(cam.matrixWorldInverse)); const cx = (b.min.x + b.max.x) / 2, cy = (b.min.y + b.max.y) / 2;
    cam.position.set(cx, cy, b.max.z + 320).applyMatrix4(cam.matrixWorld); const hx = (b.max.x - b.min.x) / 2 + 2, hy = (b.max.y - b.min.y) / 2 + 2; Object.assign(cam, { left: -hx, right: hx, top: hy, bottom: -hy }); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); cams.push(cam);
    const e = M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, w = cam.matrixWorldInverse.elements, m = U.uSM.value; m[k * 3].set(e[0], e[4], e[8], e[12] + 1).multiplyScalar(0.5); m[k * 3 + 1].set(e[1], e[5], e[9], e[13] + 1).multiplyScalar(0.5); m[k * 3 + 2].set(-w[2], -w[6], -w[10], -w[14]); U.uSI.value.w = Math.max(U.uSI.value.w, 2 * Math.max(hx, hy) / tile); });
  const SMV = U.uSM.value; U.uSM.value = new Float32Array(SMV.flatMap((q) => q.toArray()));   // 建好就不再变：给着色器的存成摊平的，这里自己算用 SMV
  const mk = (name, defines, o = {}) => new THREE.ShaderMaterial({ name, uniforms: { uZ: V(new THREE.Vector4()), tStA: V(null), tStN: V(null), tLeaf: V(leaf) }, defines, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide, fog: false, toneMapped: false, blending: THREE.NoBlending, ...o });
  // 小图：每一格＝大图 16×16 格（四边各多看 7 格）里最远照到多远
  const cS = new THREE.Scene(), cC = new THREE.Camera(), cM = new THREE.ShaderMaterial({ name: '窗光小圖', uniforms: { tS: V(rt.texture) }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `uniform highp sampler2D tS; void main() { ivec2 c = ivec2(gl_FragCoord.xy), o = ivec2((c.x / ${NC}) * ${tile}, 0), b = ivec2(c.x % ${NC}, c.y) * 16; float m = 0.0; for (int y = -7; y < 23; y++) for (int x = -7; x < 23; x++) { ivec2 q = b + ivec2(x, y); if (q.x < 0 || q.y < 0 || q.x >= ${tile} || q.y >= ${tile}) continue; vec2 v = floor(texelFetch(tS, o + q, 0).ba * 255.0 + 0.5); m = max(m, v.x * 256.0 + v.y); } gl_FragColor = vec4(0.0, 0.0, floor(m / 256.0) / 255.0, mod(m, 256.0) / 255.0); }`, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, fog: false }), cT = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), cM); cT.frustumCulled = false; cS.add(cT);
  const small = (k, c) => { const x0 = Math.max(0, Math.floor((c[0] - 7) / 16)), y0 = Math.max(0, Math.floor((c[1] - 7) / 16)), x1 = Math.min(NC, Math.ceil((c[0] + c[2] + 7) / 16)), y1 = Math.min(NC, Math.ceil((c[1] + c[3] + 7) / 16)); rc.viewport.set(0, 0, NC * NS, NC); rc.scissor.set(k * NC + x0, y0, x1 - x0, y1 - y0); rc.scissorTest = true; R.setRenderTarget(rc); R.render(cS, cC); rc.scissorTest = false; };
  const solid = mk('窗光 石頭', {}), glass = mk('窗光 玻璃', { GLASS: '' }, { depthWrite: false }), S = new THREE.Scene(), cc = new THREE.Color(), buf = R.state.buffers.color; S.name = '窗光'; S.matrixWorldAutoUpdate = false; const open = new THREE.Color().setRGB(OPEN[0], OPEN[1], 1, THREE.LinearSRGBColorSpace), sub = new THREE.OrthographicCamera(); let list = [], shots = 0;
  // 只看第 k 道光的图上那一小块的镜头
  const part = (k, c) => { const a = cams[k]; sub.matrixWorld.copy(a.matrixWorld); sub.matrixWorldInverse.copy(a.matrixWorldInverse); sub.matrixWorldAutoUpdate = sub.matrixAutoUpdate = false; const w = (a.right - a.left) / tile, h = (a.top - a.bottom) / tile; Object.assign(sub, { left: a.left + c[0] * w, right: a.left + (c[0] + c[2]) * w, bottom: a.bottom + c[1] * h, top: a.bottom + (c[1] + c[3]) * h, near: a.near, far: a.far }); sub.updateProjectionMatrix(); return sub; };
  // 拍这一小块要送几个三角形（石头一遍、玻璃一遍）：照同一套挑格子的办法先数，不画
  const cost = (k, c) => { const cam = part(k, c); let n = 0; for (const q of [solid, glass]) for (const o of list) { if (o.on && !o.on()) continue; o.material = q; if (!o.isBatchedMesh) { n += o.geometry.index ? o.geometry.index.count : 0; continue; } o.onBeforeRender(R, S, cam, o.geometry, q, null); for (let i = 0; i < o._multiDrawCount; i++) n += o._multiDrawCounts[i]; } return n / 3; };
  // cut＝只重拍图上这一块 [左, 下, 宽, 高]（格）
  function shoot(k, cut = null) {
    const x0 = k * tile, c = cut || [0, 0, tile, tile]; let cam = cams[k]; rt.viewport.set(x0 + c[0], c[1], c[2], c[3]); rt.scissor.set(x0 + c[0], c[1], c[2], c[3]); rt.scissorTest = true;
    if (cut) cam = part(k, c);   // 只看这一小块：看不到的格子就不会画
    R.setRenderTarget(rt); R.setClearColor(open, 1); R.clear();   // 没有东西挡＝最远、直射
    const m = SMV[k * 3 + 2]; for (const q of [solid, glass]) { q.uniforms.uZ.value.copy(m).multiplyScalar(1 / far); q.uniformsNeedUpdate = true; for (const o of list) { o.material = q; if (o.on) o.visible = o.on(); } if (q === glass) { gl.colorMask(true, true, false, false); buf.setLocked(true); } R.render(S, cam); if (q === glass) { buf.setLocked(false); gl.colorMask(true, true, true, true); } } small(k, c); shots++;
  }
  const guard = (fn) => { const r0 = R.getRenderTarget(), ac = R.autoClear, al = R.getClearAlpha(), sm = R.shadowMap.autoUpdate; R.getClearColor(cc); R.autoClear = false; R.shadowMap.autoUpdate = false; S.children = list; fn(); rt.scissorTest = false; rt.viewport.set(0, 0, tile * NS, tile); R.setClearColor(cc, al); R.setRenderTarget(r0); R.autoClear = ac; R.shadowMap.autoUpdate = sm; };
  let todo = [], spent = 0, MOST = 4.5e4, top = MOST; const p4 = new THREE.Vector4();   // spent＝真的画出来的这一格里，窗光图已经送了几个三角形（bossroom.js 每画一格叫 fresh 归零）   // 等着重拍的：同一道光、叠在一起的并成一块
  function add(k, x0, y0, x1, y1) { for (let i = 0; i < todo.length; i++) { const [q, c] = todo[i], ax = Math.max(x0, c[0]), ay = Math.max(y0, c[1]), bx = Math.min(x1, c[0] + c[2]), by = Math.min(y1, c[1] + c[3]); if (q !== k || bx <= ax || by <= ay || (bx - ax) * (by - ay) < 0.3 * Math.min((x1 - x0) * (y1 - y0), c[2] * c[3])) continue; todo.splice(i, 1); return add(k, Math.min(x0, c[0]), Math.min(y0, c[1]), Math.max(x1, c[0] + c[2]), Math.max(y1, c[1] + c[3])); } todo.push([k, [x0, y0, x1 - x0, y1 - y0]]); }
  // 某一点现在照到哪一道窗光、什么颜色（人物的灯用）。事先把整间房「离地一米多、每 1.3 米一格」照到的光画成一张小图、抄回来放着，走到哪查到哪；回传三道光各自的颜色（已经乘上那道光多亮）
  //   （以前走到哪问到哪：每问一次，主程式都要停下来等显卡那边把手上的事做完，玩家看到的就是每 0.2 秒小顿一下。2026-12-28）
  //   窗户破了、光变了：等该重拍的都拍完，再重算一次（最快四秒一次）
  const FW = 256, FB = [-168, 168, -168, 176], FY = 1.25, asks = SUNS.map((_, k) => ({ k, c: new THREE.Vector3() })), fT = new THREE.WebGLRenderTarget(FW * NS, FW, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false, stencilBuffer: false }), fS = new THREE.Scene(); fT.texture.name = '窗光地圖'; let gone = false, pb = null, sy = null, t9 = -1e9, wt9 = 0, seen = -1, F9 = null;
  const fM = new THREE.ShaderMaterial({ name: '窗光地圖', uniforms: { tS: V(rt.texture), uM: V(SMV) }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `uniform highp sampler2D tS; uniform vec4 uM[${NS * 3}];
void main() { ivec2 c = ivec2(gl_FragCoord.xy); int k = c.x / ${FW}; vec4 P = vec4(mix(${FB[0].toFixed(1)}, ${FB[1].toFixed(1)}, (float(c.x % ${FW}) + 0.5) / ${FW}.0), ${FY}, mix(${FB[2].toFixed(1)}, ${FB[3].toFixed(1)}, (float(c.y) + 0.5) / ${FW}.0), 1.0);
  ivec2 o = ivec2(floor(vec2(dot(uM[k * 3], P), dot(uM[k * 3 + 1], P)) * ${tile}.0)) - 3; float z = (dot(uM[k * 3 + 2], P) - 1.2) / ${far.toFixed(1)} * 65535.0; vec3 s = vec3(0.0);
  if (o.x > 0 && o.y > 0 && o.x < ${tile - 8} && o.y < ${tile - 8}) for (int y = 0; y < 7; y++) for (int x = 0; x < 7; x++) { vec4 q = floor(texelFetch(tS, ivec2(k * ${tile}, 0) + o + ivec2(x, y), 0) * 255.0 + 0.5); if (z > q.b * 256.0 + q.a) continue; float g = q.r * 256.0 + q.g; vec3 v = vec3(floor(g / 2048.0) / 31.0, mod(floor(g / 32.0), 64.0) / 63.0, mod(g, 32.0) / 31.0); s += v * v; }
  gl_FragColor = vec4(sqrt(s / 49.0), 1.0); }`, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, fog: false }), fQ = new THREE.Mesh(cT.geometry, fM); fQ.frustumCulled = false; fS.add(fQ);
  function field() {
    if (sy) { if (++wt9 < 3 || (gl.getSyncParameter(sy, gl.SYNC_STATUS) !== gl.SIGNALED && wt9 < 240)) return; gl.deleteSync(sy); sy = null; F9 ||= new Uint8Array(FW * NS * FW * 4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pb); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, F9); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(pb); pb = null; return; }
    if (!shots || seen === shots || todo.length) return; const t = performance.now(); if (t - t9 < 4000) return; t9 = t; seen = shots;
    const r0 = R.getRenderTarget(), ac = R.autoClear; R.autoClear = false; R.setRenderTarget(fT); R.render(fS, cC); pb = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pb); gl.bufferData(gl.PIXEL_PACK_BUFFER, FW * NS * FW * 4, gl.STREAM_READ);   /* 每次开新的：重复用同一块，浏览器会丢掉先抄好的那份，拿的时候又要停下来等 */
    gl.readPixels(0, 0, FW * NS, FW, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); R.setRenderTarget(r0); R.autoClear = ac; sy = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); wt9 = 0;
  }
  function ask(P) {
    if (gone) return asks; field(); if (!F9) return asks;
    for (const q of asks) { const d = U.uSK.value[q.k], h = Math.abs(d.y) > 0.05 ? (FY - P.y) / d.y : 0;   // 站得比较高或低：沿着那道光滑到小图的高度去查
      const u = Math.min(FW - 1.001, Math.max(0, (P.x + d.x * h - FB[0]) / (FB[1] - FB[0]) * FW - 0.5)), v = Math.min(FW - 1.001, Math.max(0, (P.z + d.z * h - FB[2]) / (FB[3] - FB[2]) * FW - 0.5)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; let r = 0, g = 0, l = 0;
      for (let e = 0; e < 4; e++) { const w = (e & 1 ? a : 1 - a) * (e & 2 ? b : 1 - b) / 65025, o = ((j + (e >> 1)) * FW * NS + q.k * FW + i + (e & 1)) * 4; r += F9[o] ** 2 * w; g += F9[o + 1] ** 2 * w; l += F9[o + 2] ** 2 * w; }
      const t0 = Math.sqrt(r * 0.3 + g * 0.5 + l * 0.2) * 0.85, C = U.uSC.value[q.k]; q.c.set((t0 * 0.4 + r * 1.14) * C.x, (t0 * 0.4 + g * 1.14) * C.y, (t0 * 0.4 + l * 1.14) * C.z); } return asks;
  }
  return {
    ask, U, rt, cams, tile, get shots() { return shots; }, get busy() { return todo.length; }, mats: () => { const g = new THREE.Group(); g.add(new THREE.Mesh(cT.geometry, cM), new THREE.Mesh(cT.geometry, fM)); for (const m of [solid, glass]) g.add(Object.assign(new THREE.Mesh(list[0] ? list[0].geometry : new THREE.BufferGeometry(), m), list[0] && list[0].isBatchedMesh ? { isBatchedMesh: true, _multiDrawInstances: null, _colorsTexture: null, _matricesTexture: null, _indirectTexture: null, _multiDrawStarts: new Int32Array([0]), _multiDrawCounts: new Int32Array([3]), _multiDrawCount: 1 } : {})); return g; },
    // 谁会挡光：[{ geometry, pick(网格) }]——直接拿房间那一整块；pick＝看不到的格子、碎掉的格子不画（cells.js）
    set(L) { list = L.map((m) => { const q = new THREE.Mesh(m.geometry, solid); q.name = '窗光用的 ' + (m.name || ''); q.frustumCulled = false; q.matrixAutoUpdate = false; if (m.pick) m.pick(q); q.on = m.on || null; return q; }); },
    more(m) { const q = new THREE.Mesh(m.geometry, solid); q.name = '窗光用的 ' + (m.name || ''); q.frustumCulled = false; q.matrixAutoUpdate = false; if (m.pick) m.pick(q); q.on = m.on || null; list.push(q); },   // 多一份要拍的（窗框上剩的碎玻璃：hallbreak.js）
    draw() { todo = []; guard(() => { for (let k = 0; k < NS; k++) shoot(k); }); },
    // 这个盒子 [x0, y0, z0, x1, y1, z1] 里的东西变了：排队，一格只重拍一道光的一小块
    redo(b) { const m = SMV, lim = (x) => Math.min(tile, Math.max(0, x)); for (let k = 0; k < NS; k++) { let x0 = 9, y0 = 9, x1 = -9, y1 = -9; for (let i = 0; i < 8; i++) { p4.set(b[(i & 1) * 3], b[((i >> 1) & 1) * 3 + 1], b[(i >> 2) * 3 + 2], 1); const x = m[k * 3].dot(p4), y = m[k * 3 + 1].dot(p4); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } x0 = lim(Math.floor(x0 * tile) - 2); y0 = lim(Math.floor(y0 * tile) - 2); x1 = lim(Math.ceil(x1 * tile) + 2); y1 = lim(Math.ceil(y1 * tile) + 2); if (x1 > x0 && y1 > y0) add(k, x0, y0, x1, y1); } },
    step() {   // 一块最多 45 万格（约 670×670）、4 万 5 千个三角形（2026-12-28：有的小块里装着整排柱子，一格会多出十几万）：再大就照长的那边切一半，另一半留到下一格
      if (!todo.length || spent > top * 0.8) return false; let n = 0, [k, c] = todo.shift(); while (c[2] * c[3] > 4.5e5 || (n = cost(k, c)) + spent > top && c[2] * c[3] > 6000) { const [x, y, w, h] = c, a = Math.ceil((w > h ? w : h) / 2); if (w > h) { c = [x, y, a, h]; todo.unshift([k, [x + a, y, w - a, h]]); } else { c = [x, y, w, a]; todo.unshift([k, [x, y + a, w, h - a]]); } }
      spent += n; guard(() => shoot(k, c)); return true; }, fresh(n = -1, cap = 2.2e5, lim = 1.02e6) { spent = 0; top = n < 0 ? MOST : Math.max(MOST, Math.min(cap, lim - n)); } /* n＝上一格画面一共几个三角形：这一格剩多少额度就拍多少，窗户碎了地上才会马上跟着变 */, ease(v) { MOST = v ? 2.2e4 : 4.5e4; } /* 整格太重的时候一格少拍一点，多等几格 */,
    free() { gone = true; if (sy) gl.deleteSync(sy); if (pb) gl.deleteBuffer(pb); sy = pb = null; rt.dispose(); rc.dispose(); fT.dispose(); cM.dispose(); fM.dispose(); solid.dispose(); glass.dispose(); },
  };
}
