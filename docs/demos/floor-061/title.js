// title.js — 招式的名字（連播的时候右下角）（2026-12-26）
//   ① 一道弯弯的星刃从左划到右 ② 星屑从四周飞过来，一个字一个字聚成形（边缘在烧，慢慢清楚） ③ 字是白的、外面一圈这一招的颜色（不做渐变），里面有小星星，一道流光扫过去；下面一条细线和英文小字 ④ 最后从左到右碎成星屑往右上飘走
//   画法：字先画在小画布上（清楚的、稍微糊的、很糊的三层），变成一张贴图；一片四方形＋一把星屑，盖在最后的画面上，不经过景深和雾
//   用法：const TL = buildTitle({ renderer, lo })；TL.show('trail')；每格 TL.step(几秒) 再 TL.draw()；TL.off()
import { floorFetch } from './files.js';
import * as THREE from 'three';

const ZH = '"Noto Serif TC", "Source Han Serif TC", "Noto Serif SC", "Source Han Serif SC", "Songti TC", "PMingLiU", serif', EN = '"Cinzel", "Trajan Pro", "Palatino Linotype", "Book Antiqua", Georgia, serif', DUR = 3.9, OUT = 0.95;
// 字体：莫大毛筆（层主 2026-12-26 从五款里选的；Bakudai，姚君諭作，SIL 开放授权 1.1，可以商用；只留用得到的几十个字、照授权换了名字，mkfont.py 做的，授权文字在 fonts/title_a.OFL.txt）
//   s 放大几倍、g 字距、w 加粗多少、z 每个字的大小起伏；载不到就用电脑里的思源宋体
const BRUSH = { f: 'F61TitleA', u: './fonts/title_a.woff', s: 1.37, g: 1.10, w: 0.010, z: [1.14, 0.97, 1.03, 1.09] }, PLAIN = { f: '', s: 1.0, g: 1.16, w: 0, z: null };
// 每一招：英文名、光晕的颜色（一招一个颜色，不做渐变：2026-12-26）
const LOOK = {
  trail: ['Stardust Scar', '#7FB0FF'], cross: ['Crossing Talons', '#FF86C4'], cluster: ['Palm of Stars', '#FFCB70'],
  rings: ['Threefold Halo', '#FFA47C'], press: ['Tidal Crush', '#A97CFF'], warp: ['Mirrorlake Shift', '#6FDFFF'], beam: ['Astral Ray', '#D28CFF'],
  morph: ['Rose-Window Rebirth', '#FFC86A'], slam: ['Twin-Claw Slam', '#8FE8BE'], bite: ['Lunging Bite', '#FFB98A'], gust: ['Wing Gust', '#A8F0FF'], skim: ['Lake Skim', '#7FD8FF'],
};

export function buildTitle({ renderer, name, lo = false, base = import.meta.url }) {   // TL.ready 好了字体才载完
  const { min, max, random, round, ceil } = Math, F = lo ? 104 : 184, NP = lo ? 700 : 2400, D = document, SC = new THREE.Scene(), cam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1), size = new THREE.Vector2(), bag = new Map(); let T = 99, cur = null, FT = PLAIN;
  const ready = (async () => { try { const ff = new FontFace(BRUSH.f, await (await floorFetch(new URL(BRUSH.u, base).href)).arrayBuffer()); await ff.load(); D.fonts.add(ff); FT = BRUSH; } catch { console.warn('招式名字的字体载不到，先用电脑里的'); } })();
  const U = { uT: { value: 99 }, uO: { value: new THREE.Vector4(0, 0, 1, 1) }, uS: { value: new THREE.Vector4(1, 1, 4, 1.16) }, uR: { value: new THREE.Vector2(1, 1) }, uC: { value: new THREE.Color() }, tT: { value: null } };   // uO＝字的中心在荧幕哪里、一个字多大（像素）、一个星屑多大；uS＝贴图多宽多高（几个字）、几个字、字距

  // 一个名字 → 一张贴图（红＝清楚的字、绿＝糊一点、蓝＝很糊）＋一把站在笔画上的点
  function make(m) {
    const key = FT.f + m; if (bag.has(key)) return bag.get(key); const GAP = FT.g, zh = [...name[m]], [en, co] = LOOK[m] || LOOK.trail, n = zh.length, tw = n * GAP + 2.0, th = 2.7, W = ceil(tw * F), H = ceil(th * F), cv = (blur) => {
      const c = D.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; const off = blur ? W * 2 : 0; if (blur) { g.shadowColor = '#fff'; g.shadowBlur = blur * F; g.shadowOffsetX = off; }
      zh.forEach((q, i) => { const k = FT.z ? (i === n - 1 ? FT.z[3] : FT.z[i]) : 1, x = (1.0 + (i + 0.5) * GAP) * F - off, y = (1.08 + (FT.z ? [0.01, -0.035, 0.03, 0.0][i] : 0)) * F; g.font = FT.f ? `${F * FT.s * k}px "${FT.f}", ${ZH}` : `900 ${F}px ${ZH}`; g.fillText(q, x, y); if (FT.w) { g.strokeStyle = '#fff'; g.lineJoin = 'round'; g.lineWidth = FT.w * F; g.strokeText(q, x, y); } }); const s = 0.215 * F, L = [...en.toUpperCase()]; g.font = `600 ${s}px ${EN}`; const w = L.map((q) => g.measureText(q).width + s * 0.34), all = w.reduce((a, b) => a + b, 0) - s * 0.34; let x = (1.0 + n * GAP) * F - 0.06 * F - all; L.forEach((q, i) => { g.fillText(q, x + w[i] / 2 - s * 0.17 - off, 2.10 * F); x += w[i]; });   // 英文靠右对齐
      return g.getImageData(0, 0, W, H).data; }, A = cv(0), B = cv(0.10), C = cv(0.62), out = new Uint8Array(W * H * 4); for (let i = 0; i < W * H; i++) { out[i * 4] = A[i * 4 + 3]; out[i * 4 + 1] = min(255, B[i * 4 + 3] * 1.25); out[i * 4 + 2] = min(255, C[i * 4 + 3] * 1.9); out[i * 4 + 3] = 255; }
    const flip = new Uint8Array(out.length); for (let y = 0; y < H; y++) flip.set(out.subarray(y * W * 4, (y + 1) * W * 4), (H - 1 - y) * W * 4); const t = new THREE.DataTexture(flip, W, H); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    const P = new Float32Array(NP * 3), R = new Float32Array(NP * 4); for (let i = 0, k = 0; i < NP && k < NP * 60; k++) { const x = (random() * W) | 0, y = (random() * 1.75 * F) | 0; if (A[(y * W + x) * 4 + 3] < 128) continue; P[i * 3] = x / F - tw / 2; P[i * 3 + 1] = th / 2 - y / F; P[i * 3 + 2] = 0; for (let j = 0; j < 4; j++) R[i * 4 + j] = random(); i++; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aR', new THREE.BufferAttribute(R, 4)); const o = { t, g, n, tw, th, co, gap: GAP }; bag.set(key, o); return o;
  }

  const LIB = /* glsl */`
uniform float uT; uniform vec4 uO, uS; uniform vec2 uR; uniform vec3 uC; uniform sampler2D tT;
const float DUR = ${DUR.toFixed(2)}, OUT = ${OUT.toFixed(2)}, FT = ${F}.0;
float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + 1.0), f.x), f.y); }
float born(float x) { return 0.20 + floor(clamp((x + uS.z * uS.w * 0.5) / uS.w, 0.0, uS.z - 0.01)) * 0.115; }   // 这个位置的字几秒开始出来（左边先）
`, mix1 = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false /* 颜色自己调好了；不写的话，外面编过的到房间里会被认成另一支、当场重编 */, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: U, vertexShader: LIB + /* glsl */`
varying vec2 vP; void main() { vP = position.xy * vec2(uS.x + 3.0, 4.6); vec2 s = (uO.xy + vP * uO.z) / uR; gl_Position = vec4(s * 2.0 - 1.0, 0.0, 1.0); }`, fragmentShader: LIB + /* glsl */`
varying vec2 vP;
void main() {
  vec2 p = vP; float T = uT, hw = uS.z * uS.w * 0.5, lod = max(0.0, log2(fwidth(vP.y) * FT)), gone = clamp((T - DUR + OUT) / OUT, 0.0, 1.0), live = smoothstep(0.0, 0.20, T) * (1.0 - smoothstep(0.55, 1.0, gone)); vec3 col = vec3(0.0); float al = 0.0;
  // 垫在后面的一片暗：字才看得清楚
  al = 0.50 * live * exp(-pow(p.x / (hw + 0.7), 2.0) * 1.1 - pow((p.y + 0.12) / 1.15, 2.0) * 1.3);
  // 星刃：从左划到右，中间宽两头尖，里面一丝丝的光；划完慢慢淡，留一点在字后面
  { float L = hw + 1.25, s = (p.x + L) / (2.0 * L), hd = 1.0 - pow(1.0 - clamp(T / 0.30, 0.0, 1.0), 2.5); if (s > 0.0 && s < 1.0) { float tp = pow(sin(3.14159 * s), 0.85), yc = 0.30 - 0.62 * s + 0.85 * (s - 0.5) * (s - 0.5), w = 0.78 * tp + 0.004, d = (p.y - yc) / w, on = smoothstep(hd * 1.12 + 0.02, hd * 1.12 - 0.05, s), ag = max(0.0, T - s * 0.26), fd = (exp(-ag * 2.8) + 0.24 * live) * (1.0 - gone);
      float a = vn(vec2(s * 5.0 - T * 0.7, d * 6.0)), b = vn(vec2(s * 14.0 - T * 1.6, d * 17.0 + 7.0)), st = smoothstep(0.36, 0.78, a * 0.55 + b * 0.45), ed = d < 0.0 ? exp(d * 2.6) : exp(-d * 6.0); col += uC * (st * ed * smoothstep(1.0, 0.55, abs(d)) * 1.15 * fd * on);
      float u = abs(p.y - yc), px = fwidth(p.y), cw = max(0.016 * tp * (0.4 + 1.6 * exp(-ag * 7.0)), px * 0.8); col += (vec3(1.0, 0.96, 1.0) * exp(-u * u / (cw * cw)) * 1.7 + uC * exp(-u * 9.0) * 0.7) * (on * exp(-ag * 5.0) * tp); }
    float hx = (hd * 1.10 * 2.0 - 1.0) * L, hs = (hx + L) / (2.0 * L), hy = 0.30 - 0.62 * hs + 0.85 * (hs - 0.5) * (hs - 0.5); vec2 q = p - vec2(hx, hy); float fl = smoothstep(0.0, 0.05, T) * smoothstep(0.46, 0.24, T); if (fl > 0.0) col += vec3(1.0, 0.95, 1.0) * (fl * (exp(-abs(q.y) * 34.0 - abs(q.x) * 1.3) * 1.5 + exp(-length(q) * 9.0) * 1.2)); }
  // 字
  if (abs(p.x) < uS.x * 0.5 && abs(p.y) < uS.y * 0.5) {
    float ci = floor(clamp((p.x + hw) / uS.w, 0.0, uS.z - 0.01)), cx = (ci + 0.5) * uS.w - hw, ta = T - 0.20 - ci * 0.115, k = clamp(ta / 0.62, 0.0, 1.0), ez = 1.0 - pow(1.0 - k, 3.0), top = step(-0.55, p.y);
    vec2 q = p; if (top > 0.5) { q.x = cx + (p.x - cx) / mix(1.16, 1.0, ez); q.y = p.y / mix(1.16, 1.0, ez); } vec4 t = textureLod(tT, q / uS.xy + 0.5, lod); vec2 r1p = mat2(0.8, 0.6, -0.6, 0.8) * p, r2p = mat2(0.28, 0.96, -0.96, 0.28) * p; float hx = (p.x + hw) / (2.0 * hw), n = vn(r1p * 5.0 + 3.0) * 0.46 + vn(r2p * 11.0) * 0.30 + vn(r1p * 26.0 + 9.0) * 0.16 + vn(r2p * 58.0) * 0.08;   // 转个角度再叠四层：看不出一格一格
    float xs = clamp((p.x + hw) / uS.w - 0.5, 0.0, uS.z - 1.0), gv = smoothstep(0.10, 0.62, T - 0.20 - xs * 0.115) * (1.0 - smoothstep(0.0, 0.55, T - DUR + OUT - xs * 0.07));   // 光晕：顺着左右慢慢亮，不跟着破洞
    float th = k * 1.15 - 0.05, rv = smoothstep(n - 0.05, n + 0.05, th), bn = smoothstep(0.20, 0.0, abs(n - th)) * step(0.001, k) * step(k, 0.999), to = clamp((T - DUR + OUT - ci * 0.07) / 0.62, 0.0, 1.0), er = to * 1.15 - 0.05, ko = 1.0 - smoothstep(n - 0.05, n + 0.05, er), be = smoothstep(0.18, 0.0, abs(n - er)) * step(0.001, to) * step(to, 0.999), vis = rv * ko; vec3 hc = uC;
    if (top > 0.5) {
      float g = mix(t.g, t.r, ez), core = smoothstep(0.62, 1.0, t.g), sh = 0.86 + 0.22 * clamp(p.y * 0.9 + 0.35, 0.0, 1.0); vec3 fill = mix(hc * 1.05, vec3(1.0, 0.99, 0.975), 0.62 + 0.38 * core) * sh;
      vec2 sg = p * 9.0, ig = floor(sg), fg = fract(sg) - 0.5; float r1 = h1(ig + 5.0), tw = pow(0.5 + 0.5 * sin(T * (3.0 + 5.0 * r1) + r1 * 40.0), 3.0) * step(0.72, h1(ig + 11.0)); fill += vec3(1.0) * (exp(-dot(fg, fg) * 34.0) * tw * 0.9);
      float sw = exp(-pow((p.x + p.y * 0.42 - mix(-hw - 1.0, hw + 1.4, (T - 1.00) / 0.62)) / 0.17, 2.0)); col = mix(col, fill, g * vis * 0.985); al = max(al, g * vis); col += (hc * 0.5 + vec3(0.5)) * (sw * (t.r * 0.9 + t.g * 0.25) * vis);
      col += hc * (t.g * (1.0 - t.r) * 0.62 * vis * (1.0 + 1.3 * exp(-max(ta - 0.45, 0.0) * 4.0) * step(0.4, ta)) + t.b * 0.42 * gv * (1.0 + 1.1 * exp(-pow((T - 0.72 - xs * 0.115) / 0.22, 2.0)))) + mix(hc, vec3(1.0, 0.95, 0.9), 0.55) * (max(t.r, t.g * 0.6) * (bn * 1.5 + be * 1.3)); }
    else { float s2 = clamp((T - 0.62 - (1.0 - hx) * 0.45) / 0.35, 0.0, 1.0) * ko; col += mix(vec3(0.96, 0.95, 1.0), hc, 0.25) * (t.r * 0.92 * s2) + hc * (t.g * 0.18 * s2); al = max(al, t.r * 0.9 * s2); }
  }
  // 底下一条细线：从右边往左画出来，右端一颗小菱形
  { float y = p.y + 0.47, x0 = hw - 0.02, k = 1.0 - pow(1.0 - clamp((T - 0.42) / 0.55, 0.0, 1.0), 3.0), len = (2.0 * hw + 0.5) * k * (1.0 - smoothstep(0.0, 0.8, gone)), d = x0 - p.x, w = max(0.0075, fwidth(p.y) * 0.75), li = exp(-y * y / (w * w)) * step(0.0, d) * smoothstep(len, len * 0.35, d); col += mix(uC, vec3(1.0), 0.45) * li * 0.9; vec2 q = vec2(p.x - x0 - 0.10, y); float dm = abs(q.x) + abs(q.y); col += mix(uC, vec3(1.0), 0.6) * (smoothstep(0.060, 0.050, dm) + exp(-dm * 16.0) * 0.5) * k * (1.0 - gone); }
  gl_FragColor = vec4(col, clamp(al, 0.0, 1.0));
}`, ...mix1 }));
  const dust = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: U, vertexShader: LIB + /* glsl */`
attribute vec4 aR; varying vec4 vC;
vec2 curl(vec2 p, float t) { return vec2(vn(p * 1.6 + vec2(0.0, t)) - 0.5, vn(p * 1.6 + vec2(17.0, -t)) - 0.5) * 2.0; }
void main() {
  vec2 h = position.xy, p = h; float ta = uT - born(h.x) + 0.20 - aR.x * 0.22, k = clamp(ta / 0.62, 0.0, 1.0), e = 1.0 - pow(1.0 - k, 2.6), to = uT - DUR + OUT - floor(clamp((h.x + uS.z * uS.w * 0.5) / uS.w, 0.0, uS.z - 0.01)) * 0.07 - aR.x * 0.40, a = 0.0;
  if (to > 0.0) { float u = to / (0.55 + 0.75 * aR.w); p += (vec2(0.75 + 1.9 * aR.y, 0.22 + 1.05 * aR.z) * u * (0.4 + 0.6 * u)) + curl(h + aR.xy * 3.0, uT * 0.8) * u * 0.55; a = smoothstep(0.0, 0.06, u) * pow(max(0.0, 1.0 - u), 1.3) * 0.95; }   // 散开：往右上飘
  else if (k < 1.0) { float g = (aR.y - 0.5) * 2.4; vec2 far = vec2(-1.3 - 2.0 * aR.z, 0.0) + vec2(cos(g), sin(g)) * (0.5 + 1.5 * aR.w) * vec2(-1.0, 1.0); p += (far + curl(h * 0.7 + aR.zw * 4.0, uT) * 0.9) * (1.0 - e); a = smoothstep(0.0, 0.18, k) * (1.0 - smoothstep(0.80, 1.0, k)); }   // 聚过来
  else if (aR.w > 0.86) { float u = fract(uT * (0.30 + 0.35 * aR.y) + aR.x); p += vec2((aR.z - 0.5) * 0.35, 0.06 + 0.42 * aR.y) * u; a = smoothstep(0.0, 0.2, u) * (1.0 - u) * 0.75; }   // 停着的时候：零星几颗往上飘
  vec2 s = (uO.xy + p * uO.z) / uR; vC = vec4(mix(uC, vec3(1.0), 0.30 + 0.45 * aR.z), a); gl_PointSize = a > 0.0 ? uO.w * (1.6 + 4.2 * aR.w * aR.w * aR.w) * (0.7 + 0.6 * sin(uT * 9.0 + aR.x * 50.0) * 0.5) : 0.0; gl_Position = a > 0.0 ? vec4(s * 2.0 - 1.0, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`, fragmentShader: /* glsl */`varying vec4 vC; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard; gl_FragColor = vec4(vC.rgb * (vC.a * (exp(-d * 5.0) * 1.2 + exp(-d * 22.0) * 0.8)), 0.0); }`, ...mix1 }));
  quad.frustumCulled = dust.frustumCulled = false; quad.renderOrder = 1; dust.renderOrder = 2; SC.add(quad, dust);
  return {
    DUR, make, ready, get on() { return T < DUR; }, get t() { return T; }, scene: SC,
    show(m) { if (!name[m]) return; cur = make(m); T = 0; U.tT.value = cur.t; dust.geometry = cur.g; U.uS.value.set(cur.tw, cur.th, cur.n, cur.gap); U.uC.value.setStyle(cur.co, THREE.LinearSRGBColorSpace); },
    step(dt) { if (T < DUR) T += dt; },
    off() { if (T < DUR - OUT) T = DUR - OUT; },   // 提早收：照样碎成星屑
    cut() { T = 99; },
    draw(up = 0) {   // up＝下面留多少（电影黑边那么高，0～1）
      if (T >= DUR || !cur) return; renderer.getDrawingBufferSize(size); const w = size.x, h = size.y, f = min(h * 0.082, w * 0.105), r0 = renderer.getRenderTarget(), ac = renderer.autoClear; U.uT.value = T; U.uR.value.set(w, h); U.uO.value.set(w - max(0.045 * w, 0.4 * f) - cur.n * cur.gap * f / 2, h * (up + 0.055) + 1.45 * f, f, max(1.0, h / 1080)); renderer.autoClear = false; renderer.setRenderTarget(null); renderer.render(SC, cam); renderer.setRenderTarget(r0); renderer.autoClear = ac; },
    free() { for (const o of bag.values()) { o.t.dispose(); o.g.dispose(); } bag.clear(); },
  };
}
