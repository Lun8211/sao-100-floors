// hparc.js — 出场最后：头顶的红色菱形、名字，和绕在王右边的一圈弯弯血量（2026-12-27）
//   照原作的演法：菱形掉到头顶 → 名字一个字一个字打出来 → 一圈空的玻璃血条从王背后绕到前面 → 从最下面那条开始一条一条灌满绿色 → 停一下 → 拉直、缩小、飞到画面上面，变成平常的血条
//   全部自己用公式画（英文字母也是自己一笔一笔定的线），没有用原作的图或字体；画在最后面，不受雾、景深、调色影响，不挡深度
//   用法：const HA = buildHpArc({ renderer, name, lang, tick })；HA.play({ head: [x, y, z] 头顶, c: [x, y, z] 血条绕着哪里转（高度算中间）, low: 直着拿的手机放哪 })；每格 HA.step(dt)；画完整张画面以后 HA.draw(cam)；HA.fly()＝飞走；HA.off()
//   tick(第几条)＝那一条灌满的时候叫（放声音；0＝最下面那条）；tick('mark')＝菱形掉下来；tick('ring')＝玻璃绕出来；tick('fly')＝飞走；HA.on＝正在放；HA.landed＝快飞到了，可以换上平常的血条
import * as THREE from 'three';
const { min, max, PI } = Math, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), ss = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
// 一圈的尺寸（公尺）：P 一条隔多高、B 一条多高、G 每往上一条往右让多少、K 左边斜切多斜、W 边框多宽、CUT 中间切口以后少掉几成高
const P = 3.00, B = 2.40, CUT = 0.22, G = 1.85, K = 0.58, W = 0.25, Y0 = 1.1;
const T0 = { mark: 0, name: 0.22, ring: 0.42, fill: 0.92, gap: 0.14, one: 1.95 };   // 每一步从第几秒开始；gap＝一条隔多久、one＝一条灌多久
// 字母：一笔一笔的点（x 往右、y 往上；小写高 1、大写高 1.5）。末尾那个数字＝这个字多宽
const ABC = {
  R: [[0, 0, 0, 1.5, 0.6, 1.5, 0.6, 0.78, 0, 0.78], [0.3, 0.78, 0.6, 0.48, 0.6, 0], 0.6], S: [[0.58, 1.5, 0, 1.5, 0, 0.8, 0.58, 0.8, 0.58, 0, 0, 0], 0.58], L: [[0, 1.5, 0, 0, 0.52, 0], 0.52], i: [[0, 0, 0, 1], [0, 1.28, 0, 1.45], 0.02], l: [[0, 1.5, 0, 0, 0.2, 0], 0.2], r: [[0, 0, 0, 1, 0.38, 1], 0.38],
  p: [[0, -0.45, 0, 1, 0.55, 1, 0.55, 0, 0, 0], 0.55], e: [[0.55, 0, 0, 0, 0, 1, 0.55, 1, 0.55, 0.5, 0, 0.5], 0.55], w: [[0, 1, 0, 0, 0.8, 0, 0.8, 1], [0.4, 0, 0.4, 0.78], 0.8], n: [[0, 0, 0, 1, 0.55, 1, 0.55, 0], 0.55], g: [[0.55, 0, 0, 0, 0, 1, 0.55, 1, 0.55, -0.45, 0, -0.45], 0.55],
  t: [[0, 1.42, 0, 0, 0.36, 0], [0, 1, 0.36, 1], 0.36], h: [[0, 0, 0, 1.5], [0, 1, 0.55, 1, 0.55, 0], 0.55], a: [[0, 1, 0.55, 1, 0.55, 0, 0, 0, 0, 0.54, 0.55, 0.54], 0.55], k: [[0, 0, 0, 1.5], [0.5, 1, 0.5, 0.74, 0.26, 0.5, 0, 0.5], [0.26, 0.5, 0.5, 0.26, 0.5, 0], 0.5], d: [[0.55, 1.5, 0.55, 0, 0, 0, 0, 1, 0.55, 1], 0.55],
};

// 中文四个字：一格 10×10，也是一笔一笔的点（跟英文同一种方方的线，才像一套）；没画过的字就用系统的字
const HAN = {
  漣: [[0.2, 9.5, 1.5, 8.5], [0, 6.7, 1.3, 5.7], [0.2, 0.4, 1.6, 3.6], [2.9, 9.6, 3.6, 8.5], [2.5, 6.6, 3.7, 6.6, 3.7, 2.3, 2.4, 0.9], [3.7, 2.3, 5.0, 0.4, 10, 0.4], [4.9, 9.0, 9.7, 9.0], [5.5, 7.6, 9.1, 7.6, 9.1, 4.3, 5.5, 4.3, 5.5, 7.6], [5.5, 5.95, 9.1, 5.95], [4.8, 2.9, 9.9, 2.9], [7.3, 10, 7.3, 1.5]],
  漪: [[0.2, 9.5, 1.5, 8.5], [0, 6.7, 1.3, 5.7], [0.2, 0.4, 1.6, 3.6], [4.3, 9.8, 2.4, 7.9], [2.6, 9.6, 3.9, 7.4, 3.9, 0.2, 2.9, 0.2], [3.9, 5.4, 2.2, 3.3], [5.0, 8.5, 9.9, 8.5], [7.45, 10, 7.45, 8.5, 5.2, 6.7], [7.45, 8.5, 9.7, 6.7], [4.8, 5.6, 10, 5.6], [5.5, 4.2, 7.8, 4.2, 7.8, 1.6, 5.5, 1.6, 5.5, 4.2], [9.2, 5.6, 9.2, 0.2, 8.0, 0.2]],
  蜻: [[0.4, 7.7, 3.9, 7.7, 3.9, 4.6, 0.4, 4.6, 0.4, 7.7], [2.15, 9.8, 2.15, 1.1], [0, 1.1, 3.6, 1.1], [3.2, 2.7, 4.1, 0.4], [5.2, 9.1, 9.7, 9.1], [5.6, 7.75, 9.3, 7.75], [4.9, 6.4, 10, 6.4], [7.45, 10, 7.45, 6.4], [5.6, 0, 5.6, 5.0, 9.3, 5.0, 9.3, 0.1, 8.3, 0.1], [5.6, 3.5, 9.3, 3.5], [5.6, 2.0, 9.3, 2.0]],
  王: [[0.9, 9.1, 9.1, 9.1], [1.5, 5.0, 8.5, 5.0], [0.2, 0.7, 9.8, 0.7], [5, 9.1, 5, 0.7]],
};

const FRAG = (N) => /* glsl */`uniform vec4 uT; uniform vec2 uF[12]; uniform vec2 uL; varying vec2 vU; vec4 o;
void over(vec3 c, float a) { o = vec4(c * a, a) + o * (1.0 - a); }
void main() { o = vec4(0.0); float T = uT.x, L = uL.x, st = L * 0.33, fr = smoothstep(0.30, 1.0, vU.x / L) * (1.0 - uT.y); vec3 white = vec3(0.95, 0.99, 1.0);
  float sweep = exp(-abs(vU.x - mod(T * 34.0 - 30.0, L * 1.9)) * 0.42);
  for (int i = 0; i < ${N}; i++) { float r = float(i), x0 = 0.7 + r * ${G.toFixed(2)}, y = vU.y - (${Y0.toFixed(2)} + r * ${P.toFixed(2)}), x = vU.x - x0 - y * ${K.toFixed(2)}, xe = L - 1.2 - x0;
    // 外形：左边斜切；过了 st 下缘往上缩一截、变细；尾巴斜着收
    float sx = st - x0 + r * 0.5, up = ${(B * CUT).toFixed(3)} * clamp((x - sx) / 0.55, 0.0, 1.0), sl = step(sx, x) * step(x, sx + 0.55) * ${(B * CUT / 0.55).toFixed(3)}, d = max(max((up - y) / sqrt(1.0 + sl * sl), y - ${B.toFixed(2)}), max(-x * 0.873, (x - xe) * 0.8)), fd = fwidth(d);
    if (y < -1.0 || y > ${(B + 1).toFixed(2)}) continue;
    float un = clamp((T - ${T0.ring.toFixed(2)} - 0.035 * r) / 0.55, 0.0, 1.0), e9 = 1.0 - pow(1.0 - un, 3.0), vis = L * (1.0 - e9), see = smoothstep(vis - 0.3, vis + 0.3, vU.x) * step(0.001, un), aa = fd * 0.9 + 1e-4 + fr * 0.012;
    // 玻璃：外圈一条细线、亮一点的边框、里面一条更亮的线、磨砂的底
    float body = smoothstep(aa, -aa, d), inn = smoothstep(aa, -aa, d + ${W.toFixed(2)}); over(mix(vec3(0.34, 0.42, 0.45), vec3(0.09, 0.14, 0.16), inn), body * mix(0.50, 0.60, inn) * see);
    // 血：绿色从左边灌到右边
    float f = uF[i].x, wd = uF[i].y * xe, hd = f * (xe + wd) - wd * 0.5, u = clamp((y - up) / (${B.toFixed(2)} - up), 0.0, 1.0), df = max(d + ${(W + 0.13).toFixed(2)}, x - hd - wd * 0.5), full = smoothstep(aa, -aa, d + ${(W + 0.13).toFixed(2)}) * (1.0 - smoothstep(hd - wd * 0.5 - aa, hd + wd * 0.5 + aa, x)) * step(0.0001, f);
    vec3 g = mix(vec3(0.20, 0.66, 0.20), vec3(0.60, 0.95, 0.36), smoothstep(0.08, 0.80, u)); g = mix(g, vec3(0.86, 1.0, 0.72), clamp(0.55 * exp(-max(x, 0.0) * 0.30) + 0.50 * smoothstep(0.70, 0.86, u), 0.0, 1.0)); g += vec3(0.55, 0.60, 0.40) * sweep * 0.55 + vec3(0.6, 0.8, 0.5) * smoothstep(5.0, 0.0, hd + wd * 0.5 - x) * smoothstep(0.0, 0.06, uF[i].y);
    o.rgb += vec3(0.22, 0.95, 0.30) * exp(-max(df, 0.0) * 1.7) * 0.30 * smoothstep(0.0, 0.02, f) * see; over(g, full * 0.96 * see);
    // 线：远的那头红绿蓝慢慢错开，再加一圈蓝光
    float k = 0.115 * fr, w0 = 0.020 + 0.30 * fd; vec3 q = vec3(d + k, d, d - k), l0 = 1.0 - smoothstep(vec3(w0), vec3(w0 + aa * 1.3), abs(q)), l1 = 1.0 - smoothstep(vec3(w0 * 1.25), vec3(w0 * 1.25 + aa * 1.3), abs(q + ${W.toFixed(2)})), ln = clamp(l0 * 0.72 + l1, 0.0, 1.0) * see;
    o = vec4(o.rgb * (1.0 - ln * 0.9) + white * ln, max(o.a, max(ln.r, max(ln.g, ln.b)))); o.rgb += vec3(0.10, 0.30, 1.0) * exp(-abs(d - 0.12) * 3.6) * fr * 0.34 * see + white * exp(-abs(vU.x - vis) * 1.1) * smoothstep(0.25, -0.1, d) * step(0.001, un) * step(un, 0.999) * 0.9;
  }
  float bk = gl_FrontFacing ? 1.0 : mix(0.62, 1.0, uT.y); o.rgb *= bk; o *= uT.z; if (max(o.a, max(o.r, max(o.g, o.b))) < 0.003) discard; gl_FragColor = o; }`;

export function buildHpArc({ renderer: r, name, lang = 'zh', tick = () => { } }) {
  const N = name.bars, S = new THREE.Scene(), HY = Y0 * 2 + (N - 1) * P + B; let tex = null, TW = 1;
  const U = { uT: { value: new THREE.Vector4(0, 0, 0, 0) }, uF: { value: Array.from({ length: 12 }, () => new THREE.Vector2()) }, uC: { value: new THREE.Vector3() }, uA: { value: new THREE.Vector4(0.06, 0, 0.3, 1) }, uL: { value: new THREE.Vector2(60, HY) }, uH: { value: new THREE.Vector4(-0.2, 0.82, 0.2, 0.9) }, uQ: { value: new THREE.Vector4(0, 30, 0, 1) }, tT: { value: null }, uW: { value: new THREE.Vector3(1, 1, 0) } };   // uT：开始几秒、飞走几成、多浓；uA：右边翘多少、（空）、前后斜多少、放大几倍；uL：几公尺长、几公尺高；uH：飞到画面哪一块；uQ：头顶在哪、放大几倍；uW：字多宽多高、打到第几成
  const mix1 = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }, add = (n, g, m, ord) => { const o = new THREE.Mesh(g, m); m.name = o.name = n; o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = ord; S.add(o); return o; };
  // ── 一圈血条（先画远的那一头，近的盖在上面）
  const g = new THREE.PlaneGeometry(1, 1, 160, 1); g.translate(0.5, 0.5, 0); { const a = g.index.array, b = new Uint16Array(a.length); for (let i = 0; i < a.length; i += 6) b.set(a.subarray(i, i + 6), a.length - 6 - i); g.setIndex(new THREE.BufferAttribute(b, 1)); }
  // 从上面看的走向：左边那头几乎平平的，越往右弯得越快，最后卷到后面去（aP＝每一格在哪：往右几公尺、往镜头几公尺）
  const NX = 160, aP = new THREE.BufferAttribute(new Float32Array((NX + 1) * 4), 2), bend = (L, f0, F, e) => { let X = 0, Z = 0; for (let i = 0; i <= NX; i++) { aP.setXY(i, X, Z); aP.setXY(i + NX + 1, X, Z); for (let j = 0; j < 8; j++) { const a = f0 + F * ((i + (j + 0.5) / 8) / NX) ** e, d = L / NX / 8; X += Math.cos(a) * d; Z -= Math.sin(a) * d; } } aP.needsUpdate = true; U.uL.value.x = L; }; g.setAttribute('aP', aP);
  // 绕着王走：王在圆心，血条从右前方绕过右边、到右后方；a 左右、b 前后（公尺）、从正前方转 t0 度开始、到 t1 度；翅膀很宽，所以是椭圆
  const loop = (a, b, t0, t1, k, keep = 1) => { const M = 1200, X = [], Z = [], S = [0]; for (let i = 0; i <= M; i++) { const t = (t0 + (t1 - t0) * i / M) * Math.PI / 180; X.push(a / k * Math.sin(t)); Z.push(b / k * Math.cos(t)); if (i) S.push(S[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1])); } const L = S[M] * keep;   /* keep＝从后面那头剪短 */ let j = 1; for (let i = 0; i <= NX; i++) { const s = L * i / NX; while (j < M && S[j] < s) j++; const q = clamp((s - S[j - 1]) / (S[j] - S[j - 1])), x = X[j - 1] + (X[j] - X[j - 1]) * q, z = Z[j - 1] + (Z[j] - Z[j - 1]) * q; aP.setXY(i, x, z); aP.setXY(i + NX + 1, x, z); } aP.needsUpdate = true; U.uL.value.x = L; };
  const ring = new THREE.ShaderMaterial({ uniforms: U, ...mix1, vertexShader: /* glsl */`attribute vec2 aP; uniform vec4 uT, uA, uH, uQ; uniform vec3 uC; uniform vec2 uL; varying vec2 vU;
void main() { vU = position.xy * uL; float k = 1.0 - exp(-max(uT.x - ${T0.ring.toFixed(2)}, 0.0) * 4.2), y = (vU.y - uL.y * 0.5) * uA.w + 0.12 * sin(uT.x * 1.7), z = aP.y * uA.w, a = (1.0 - k) * -0.75 + 0.008 * sin(uT.x * 1.3), ca = cos(a), sa = sin(a);
  vec3 q = vec3(aP.x * uA.w, y * cos(uA.z) - z * sin(uA.z) + aP.x * uA.w * uA.x, y * sin(uA.z) + z * cos(uA.z)) + uC; q.xz -= uQ.xz; q.xz = vec2(q.x * ca + q.z * sa, q.z * ca - q.x * sa) + uQ.xz; vec4 P = projectionMatrix * viewMatrix * vec4(q, 1.0);
  float m = uT.y * uT.y * (3.0 - 2.0 * uT.y), w = mix(P.w, 1.0, m); vec2 n = mix(P.xy / P.w, mix(uH.xy, uH.zw, position.xy), m); gl_Position = vec4(n * w, 0.0, w); }`, fragmentShader: FRAG(N) });
  add('弧形血條', g, ring, 2);
  // ── 名字：正对着镜头
  const write = () => { if (tex) return tex; const c = document.createElement('canvas'), x = c.getContext('2d'), s = 118, sp = 0.30, LW = 0.185, pad = 70, zh = lang !== 'en' && name.zh ? [...name.zh] : null, text = name.sub ? `${name.en} ${name.sub}` : name.en, wid = (t) => [...t].reduce((w, ch) => w + (ch === ' ' ? 0.62 : ABC[ch].at(-1) + sp + LW), -sp - LW);
    const CW = 2.17 * s, CG = 0.75 * s, w1 = zh ? zh.length * CW + (zh.length - 1) * CG : 0, w0 = wid(text) * s, w = max(w0, w1), base = pad + 1.5 * s, y1 = zh ? base + 0.98 * s + CW : base, x1 = pad + (w - w1) / 2, x2 = pad + (w - w0) / 2;   // 英文在上面、中文在下面，都放中间（一格 s ≈ 1.65 公尺）
    c.width = Math.ceil(w + pad * 2); c.height = Math.ceil(zh ? y1 + pad : base + 0.55 * s + pad); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.lineJoin = 'round'; x.lineCap = 'butt';
    const line = (l, f) => { x.beginPath(); for (let i = 0; i < l.length; i += 2) x[i ? 'lineTo' : 'moveTo'](...f(l[i], l[i + 1])); x.stroke(); };
    const ink = (col, big, fat) => { x.strokeStyle = x.fillStyle = col; let X = x2 + LW * s * 0.5; x.lineWidth = (LW + fat) * s; for (const ch of text) { if (ch === ' ') { X += 0.62 * s; continue; } const q = ABC[ch]; for (const l of q.slice(0, -1)) line(l, (a, b) => [X + a * s, base - b * s]); X += (q.at(-1) + sp + LW) * s; }
      if (zh) { x.lineWidth = (0.158 + big) * s; zh.forEach((ch, k) => { const x0 = x1 + k * (CW + CG), u = CW / 10; if (HAN[ch]) for (const l of HAN[ch]) line(l, (a, b) => [x0 + a * u, y1 - b * u]); else { x.font = `700 ${Math.round(CW * 1.05)}px "PingFang TC", "Microsoft JhengHei", "Noto Sans TC", sans-serif`; x.textAlign = 'center'; x.fillText(ch, x0 + CW / 2, y1 - CW * 0.06); } }); } };
    // 红＝字、绿＝外面深色的一圈、蓝＝柔光
    x.globalCompositeOperation = 'lighter'; x.filter = 'blur(30px)'; ink('#00f', 0.22, 0.24); x.filter = 'blur(8px)'; ink('#0f0', 0.30, 0.34); x.filter = 'none'; ink('#f00', 0, 0);
    tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 4; tex.minFilter = THREE.LinearMipmapLinearFilter; U.tT.value = tex; TW = c.width / c.height; return tex; };
  add('王的名字', new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: U, ...mix1, vertexShader: /* glsl */`uniform vec4 uQ, uT; uniform vec3 uW; varying vec2 vU; void main() { vU = uv; vec4 q = viewMatrix * vec4(uQ.xyz, 1.0); q.xy += vec2(position.x * uW.x, (position.y + 0.5) * uW.y + uT.y * 4.0) * uQ.w; gl_Position = projectionMatrix * q; }`,
    fragmentShader: /* glsl */`uniform sampler2D tT; uniform vec4 uT; uniform vec3 uW; varying vec2 vU; void main() { vec3 t = texture2D(tT, vU).rgb; float k = uW.z * 1.06 - vU.x, see = smoothstep(0.0, 0.012, k), hot = exp(-max(k, 0.0) * 26.0) * see * step(uW.z, 0.999), ink = smoothstep(0.10, 0.62, t.r), a = max(ink, clamp(t.g * 0.95, 0.0, 0.72)) * see; vec3 c = mix(vec3(0.02, 0.05, 0.06), mix(vec3(0.80, 0.86, 0.90), vec3(1.0), smoothstep(0.30, 0.70, vU.y)), ink); vec4 o = vec4(c * a + vec3(0.55, 0.78, 0.85) * (t.b * 0.22 * see) + vec3(1.0) * (t.r * hot * 0.8 + t.b * hot * 0.9), a); o *= uT.z * (1.0 - smoothstep(0.0, 0.5, uT.y)); if (max(o.a, o.b) < 0.003) discard; gl_FragColor = o; }` }), 4);
  // ── 红色菱形：一颗真的会折光的红宝石（上面短、下面长的六角锥，每条棱都磨过一刀）。每一点都算光怎么进去、在里面弹几次、从哪出来；红绿蓝折的角度不一样，边上才会有彩色的火光
  const RUBY = /* glsl */`uniform vec4 uT, uQ; uniform float uS; varying vec3 vW; varying vec2 vU; varying vec3 vC;
const float R = 0.40, UP = 0.64, DN = 1.0;
vec4 pl(int i) { float k = float(i - (i / 6) * 6) * 1.0471976, c, s; int g = i / 6; if (g > 2) k += 0.5235988; c = sin(k); s = cos(k); vec2 n; float d;   // 五组面：上面六片、下面六片、腰上六片、上面的棱、下面的棱
  if (g == 0) { n = normalize(vec2(UP, R)); d = n.x * R; } else if (g == 1) { n = normalize(vec2(DN, -R)); d = n.x * R; } else if (g == 2) { n = vec2(1.0, 0.0); d = 0.378; } else if (g == 3) { n = normalize(vec2(UP, R / 0.8660254)); d = n.x * R / 0.8660254 - 0.017; } else { n = normalize(vec2(DN, -R / 0.8660254)); d = n.x * R / 0.8660254 - 0.017; } return vec4(n.x * c, n.y, n.x * s, d); }
// 从里面往外：走多远碰到哪一面
float outr(vec3 p, vec3 v, out vec3 n) { float t = 1e3; n = vec3(0.0, 1.0, 0.0); for (int i = 0; i < 30; i++) { vec4 q = pl(i); float a = dot(q.xyz, v); if (a > 1e-4) { float k = (q.w - dot(q.xyz, p)) / a; if (k < t) { t = k; n = q.xyz; } } } return max(t, 0.0); }
// 四周：背后的大圆彩窗、两边一格格的高窗、头顶的天光、脚下的湖
vec3 env(vec3 d) { float up = d.y; vec3 c = mix(vec3(0.05, 0.05, 0.10), vec3(0.20, 0.15, 0.10), smoothstep(-0.5, 0.6, up)); float w = dot(d, normalize(vec3(0.0, 0.34, -1.0))); c += vec3(1.5, 1.5, 2.1) * smoothstep(0.90, 0.97, w) + vec3(0.9, 0.35, 0.9) * smoothstep(0.86, 0.90, w) * smoothstep(0.94, 0.91, w);
  float side = smoothstep(0.55, 0.85, abs(d.x)); c += vec3(3.4, 2.9, 2.2) * side * smoothstep(0.55, 0.75, sin(d.z * 9.0 + 1.0)) * smoothstep(-0.25, 0.15, up) * smoothstep(0.85, 0.5, up); c += vec3(3.8, 3.5, 3.1) * smoothstep(0.80, 0.93, dot(d, normalize(vec3(-0.45, 0.75, 0.55)))); c += vec3(2.2, 2.3, 2.6) * smoothstep(0.90, 0.97, dot(d, normalize(vec3(0.65, 0.35, 0.70)))); return c + vec3(0.12, 0.35, 0.50) * smoothstep(-0.2, -0.9, up); }
vec3 inside(vec3 p, vec3 v, float ior) { vec3 n, tr = vec3(1.0), sum = vec3(0.0); for (int b = 0; b < 5; b++) { float t = outr(p, v, n); p += v * t; tr *= exp(-t * mix(vec3(0.10, 3.3, 2.9), vec3(0.05, 1.3, 1.2), smoothstep(0.1, -0.95, p.y))); vec3 o = refract(v, -n, ior); float c = max(dot(v, n), 0.0), f = dot(o, o) < 0.01 ? 1.0 : 0.04 + 0.96 * pow(1.0 - c, 5.0); if (f < 0.999) sum += tr * (1.0 - f) * env(o); tr *= f; v = reflect(v, n); p -= n * 1e-3; if (max(tr.r, tr.g) < 0.02) break; } return sum + tr * vec3(0.30, 0.03, 0.03); }
void main() { float a = uT.x * 0.9 + 0.35, ca = cos(a), sa = sin(a); mat3 M = mat3(ca, 0.0, sa, 0.0, 1.0, 0.0, -sa, 0.0, ca); vec3 ro = M * (cameraPosition - vC) / uS, wd = normalize(vW - cameraPosition), rd = M * wd, nn = vec3(0.0); float t0 = -1e3, t2 = -1e3, t1 = 1e3; for (int i = 0; i < 30; i++) { vec4 q = pl(i); float b = dot(q.xyz, rd), k = (q.w - dot(q.xyz, ro)) / b; if (b < 0.0) { if (k > t0) { t2 = t0; t0 = k; nn = q.xyz; } else if (k > t2) t2 = k; } else t1 = min(t1, k); }
  float ch = t1 - t0, vis = uT.z * (1.0 - smoothstep(0.0, 0.5, uT.y)) * smoothstep(0.0, 0.10, uT.x), px = fwidth(vU.y), cov = smoothstep(0.0, max(px * 3.0, 0.012), ch); vec4 o = vec4(0.0);
  float land = exp(-pow((uT.x - 0.20) * 7.0, 2.0)); vec2 q = vU * vec2(1.0, 0.62) + vec2(0.0, 0.10); o.rgb = vec3(1.0, 0.13, 0.10) * (exp(-dot(q, q) * 7.5) * (0.30 + 0.9 * land));   // 外面一圈红光；落定那一下亮一亮
  if (ch > 0.0) { vec3 p = ro + rd * t0, V = -rd, vr = refract(rd, nn, 1.0 / 1.70), N = transpose(M) * nn, r0 = reflect(wd, N); float fr = 0.07 + 0.93 * pow(1.0 - max(dot(V, nn), 0.0), 5.0); vec3 c = vec3(inside(p, vr, 1.70).r, inside(p, refract(rd, nn, 1.0 / 1.735), 1.735).g, inside(p, refract(rd, nn, 1.0 / 1.77), 1.77).b);
    c = c * 1.15 + vec3(0.50, 0.018, 0.022) + vec3(1.0, 0.62, 0.58) * pow(smoothstep(0.25, -1.0, p.y), 2.2) * 0.62;   // 自己也发一点光；越往下面的尖越淡、越亮（跟原作一样）
    c += env(r0) * fr * 1.1; float eg = 1.0 - smoothstep(0.004, 0.018 + px * 1.5, t0 - t2); c += vec3(1.0, 0.72, 0.68) * eg * (0.35 + 0.55 * smoothstep(-0.2, 0.8, N.y + 0.4));   // 磨过的棱：一条亮线
    c = c / (1.0 + 0.32 * max(c.r, max(c.g, c.b))); c = pow(max(c, 0.0), vec3(0.4545)) * 1.04; o = vec4(mix(o.rgb, c, cov), cov); }
  // 闪一下的十字星光
  float tw = pow(max(0.0, sin(uT.x * 2.6 - 0.4)), 24.0) + land * 0.8; vec2 g = vU - vec2(-0.135, 0.20); o.rgb += vec3(1.0, 0.90, 0.88) * tw * (exp(-abs(g.x) * 90.0) * exp(-abs(g.y) * 7.0) + exp(-abs(g.y) * 90.0) * exp(-abs(g.x) * 9.0) + exp(-dot(g, g) * 260.0)); o *= vis; if (max(o.a, max(o.r, o.g)) < 0.004) discard; gl_FragColor = o; }`;
  add('頭頂的菱形', new THREE.PlaneGeometry(2, 3), new THREE.ShaderMaterial({ uniforms: { ...U, uS: U.uS = { value: 4.6 } }, ...mix1, vertexShader: /* glsl */`uniform vec4 uQ, uT; uniform vec3 uW; uniform float uS; varying vec3 vW, vC; varying vec2 vU; void main() { float t = uT.x - ${T0.mark.toFixed(2)}, dr = t < 0.0 ? 1.0 : exp(-t * 9.0) * cos(t * 17.0); vU = position.xy; vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vC = uQ.xyz + u * ((uW.y + uS - 0.6) * uQ.w) + vec3(0.0, (dr * 6.0 + 0.22 * sin(uT.x * 2.2) + uT.y * 6.0) * uQ.w, 0.0); vW = vC + (r * position.x + u * position.y) * uS * uQ.w; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`, fragmentShader: RUBY.replace('cameraPosition - vC) / uS', 'cameraPosition - vC) / (uS * uQ.w)') }), 5);
  let on = false, t = 0, out = 1e9, n = 0; const said = new Set(), once = (k) => { if (!said.has(k)) { said.add(k); tick(k); } };
  return {
    scene: S, U, get on() { return on; }, get t() { return t; }, get landed() { return on && t > out + 0.44; }, prime: write, FULL: T0.fill + (N - 1) * T0.gap + T0.one,
    play({ head = [0, 28, 8], c = [9, 13, 24], low = c } = {}) { write(); on = true; t = 0; n = 0; out = 1e9; said.clear(); const tall = r.domElement.width < r.domElement.height * 1.05; U.uC.value.set(...(tall ? low : c)); U.uQ.value.set(...head, tall ? 0.52 : 1); if (tall) { U.uA.value.set(0.06, 0, 0.36, 0.42); bend(54, -0.16, 2.95, 2.3); } else { U.uA.value.set(0.03, 0, 0.20, 1.28); loop(50, 26, 9, 146, 1.28, 0.8); } const h = tex.image.height * 0.0140; U.uW.value.set(h * TW, h, 0); for (const v of U.uF.value) v.set(0, 0); U.uT.value.set(0, 0, 1, 0); },
    step(dt) { if (!on) return; t += dt; once('mark'); if (t > T0.ring) once('ring'); U.uW.value.z = clamp((t - T0.name) / 0.46); for (let i = 0; i < N; i++) { const k = clamp((t - T0.fill - i * T0.gap) / T0.one); U.uF.value[i].set(0.5 - 0.5 * Math.cos(Math.PI * k), k > 0 && k < 1 ? 0.10 * Math.sin(Math.PI * k) : 0); /* 慢慢起步、中间最快、慢慢停；七条一条接一条，连成一片往右流 */ if (k > 0.40 && n === i) { n++; tick(i); } }
      const q = clamp((t - out) / 0.62); if (q > 0) once('fly'); U.uT.value.set(t, q, 1 - ss(0.70, 1.0, q), 0); if (q >= 1) on = false; },
    draw(cam, q) { if (!on) return;   /* q＝平常那条血在画面哪里（左下、右上），要飞到那里去 */ const r0 = r.getRenderTarget(), ac = r.autoClear, asp = r.domElement.width / max(1, r.domElement.height), w = min(0.36, 0.72 / max(asp, 0.6)); if (q) U.uH.value.copy(q); else U.uH.value.set(-w, 0.80, w, 0.90); r.autoClear = false; r.setRenderTarget(null); r.render(S, cam); r.setRenderTarget(r0); r.autoClear = ac; },
    fly() { if (on && out > 1e8) out = t; },   // 拉直、飞到画面上面
    off() { on = false; },
  };
}
