// kingbar.js — 打王时画面上面那条血（2026-12-27 层主挑的样子：跟出场那圈弯弯血条同一套玻璃、「血空了 要看得到空血的格子」、「改成一格 后面写x7」）
//   一条满格＝全部血的七分之一：打光一条 → 整条碎成玻璃掉下来、后面的数字少一、下一条从左边灌满。颜色看全部的血：剩一半变黄（王也在这时候蜕变）、最后一条变红还会一闪一闪
//   刚扣掉的血先留一段浅色，停手以后才往回收。碎片是透明玻璃：中间透、边上亮
//   跟弯弯那圈一样画在画布最后面（一次画完，不多开一张画布）；网页上的 #king .hp 只是一块空位：在哪、多宽、什么时候淡掉，都照网页的样式
//   用法：const BAR = buildKingBar({ renderer, N, root: #king, box: #king .hp }); BAR.set(剩几成 0～1, 直接换好)；每格 BAR.step(dt, 要不要出现, 是不是弯弯那圈刚飞到)；画完整张画面以后 BAR.draw()；BAR.ndc＝那条在画面哪里（弯弯那圈要飞过去）
import * as THREE from 'three';
const { min, max, sin, cos, exp, ceil, floor, random, abs } = Math, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), rr = (a, b) => a + (b - a) * random();
const L = 330, K = 0.58, MOST = 150;   // L＝半条多长（自己的尺，画的时候再乘成像素）、K＝两头斜多少、MOST＝碎片最多几片

// 方方的数字：跟出场名字同一套线（x 往右、y 往上，一格高 1.5）
const DIG = { x: [[0, 0.18, 0.56, 0.86], [0, 0.86, 0.56, 0.18], 0.56], 0: [[0.17, 0, 0, 0.22, 0, 1.28, 0.17, 1.5, 0.45, 1.5, 0.62, 1.28, 0.62, 0.22, 0.45, 0, 0.17, 0], 0.62], 1: [[0, 1.18, 0.30, 1.5, 0.30, 0], 0.30], 2: [[0, 1.5, 0.62, 1.5, 0.62, 0.80, 0, 0.80, 0, 0, 0.62, 0], 0.62], 3: [[0, 1.5, 0.62, 1.5, 0.62, 0, 0, 0], [0.12, 0.78, 0.62, 0.78], 0.62], 4: [[0.10, 1.5, 0, 0.52, 0.72, 0.52], [0.52, 1.02, 0.52, 0], 0.72], 5: [[0.62, 1.5, 0, 1.5, 0, 0.84, 0.62, 0.84, 0.62, 0, 0, 0], 0.62], 6: [[0.62, 1.5, 0, 1.5, 0, 0, 0.62, 0, 0.62, 0.82, 0, 0.82], 0.62], 7: [[0, 1.5, 0.64, 1.5, 0.26, 0], 0.64], 8: [[0, 0, 0, 1.5, 0.62, 1.5, 0.62, 0, 0, 0], [0, 0.80, 0.62, 0.80], 0.62], 9: [[0.62, 0.70, 0, 0.70, 0, 1.5, 0.62, 1.5, 0.62, 0, 0, 0], 0.62] };
const numSvg = (t) => { let X = 0.2, d = ''; for (const ch of t) { const q = DIG[ch]; for (const l of q.slice(0, -1)) for (let i = 0; i < l.length; i += 2) d += (i ? 'L' : 'M') + (X + l[i]).toFixed(2) + ' ' + (1.7 - l[i + 1]).toFixed(2); X += q.at(-1) + 0.36; } const w = (X - 0.16).toFixed(2); return `<svg viewBox="0 0 ${w} 1.9" style="aspect-ratio:${w}/1.9" fill="none" stroke-linejoin="miter"><path d="${d}" stroke="rgba(4,12,16,.82)" stroke-width=".48"/><path d="${d}" stroke="#F4FCFF" stroke-width=".20"/></svg>`; };

export const BAR_CSS = `
#king .hp { position: relative; width: min(38rem, 72vw); height: 1.36rem; margin: .55rem auto 0; }
#king .x7 { position: absolute; left: calc(100% + .5rem); top: 50%; height: 2.05rem; margin-top: -1.06rem; } #king .x7 svg { display: block; height: 100%; transform-origin: 20% 60%; } #king .x7.pop svg { animation: kbPop .55s cubic-bezier(.16, .9, .3, 1); } @keyframes kbPop { 0% { transform: scale(1.75); } 100% { transform: none; } } #king .x7.end { opacity: .45; }`;

const FRAG = /* glsl */`uniform vec4 uH, uF; uniform vec3 uS; uniform float uT, uA; varying vec2 vP;
// uH＝这一条剩几成、浅色那段到几成、刚被打的闪、玻璃出现到几成；uF＝全部的血剩几成（决定颜色）、快没了几成、刚碎掉那一下多亮、（空）；uS＝一格尺几个像素、条多高、线加粗几倍；uA＝整条多浓
const float L = ${L}.0;
float sm(float d) { return clamp(0.5 - d * uS.x, 0.0, 1.0); }   // 边缘一个像素的抗锯齿
void put(inout vec4 o, vec3 q, float k) { o = vec4(mix(o.rgb, q, k), o.a + k * (1.0 - o.a)); }
vec3 tone(float h, float u) { float y = smoothstep(0.52, 0.46, h), r = smoothstep(0.158, 0.143, h); return mix(mix(mix(vec3(0.16, 0.60, 0.18), vec3(0.78, 0.52, 0.06), y), vec3(0.66, 0.06, 0.05), r), mix(mix(vec3(0.60, 0.97, 0.36), vec3(1.0, 0.88, 0.30), y), vec3(1.0, 0.36, 0.26), r), u); }
void main() { vec4 o = vec4(0.0); vec3 add = vec3(0.0); float BH = uS.y, k9 = uS.z, y = vP.y + BH * 0.5, x = vP.x + L - vP.y * ${K}, xe = 2.0 * L, sx = xe * 0.33, cut = BH * 0.22, up = cut * clamp((x - sx) / 6.0, 0.0, 1.0), sl = step(sx, x) * step(x, sx + 6.0) * cut / 6.0;
  float d = max(max((up - y) / sqrt(1.0 + sl * sl), y - BH), max(-x * 0.866, (x - xe) * 0.866)), fr = uH.w * 1.35 * xe, vis = smoothstep(-8.0, 8.0, fr - x), hx = uH.x * xe, gx = uH.y * xe;
  if (d < 13.0 && vis > 0.0) { put(o, vec3(0.004, 0.010, 0.016), 0.46 * smoothstep(12.0, -2.0, d) * vis);
    float dc = d + 3.3 * k9, body = sm(d), cell = sm(dc), u = clamp((y - up) / (BH - up), 0.0, 1.0), fil = sm(dc + 1.5 * k9), st = fract(x / (xe / 7.0)), lit = 1.0 - smoothstep(-0.7, 0.7, x - hx), hot = (1.0 - smoothstep(-5.0, 5.0, x - gx)) * (1.0 - lit), sw = exp(-abs(x - mod(uT * 260.0, xe * 2.2)) * 0.022);
    put(o, vec3(0.045, 0.075, 0.090), body * 0.78 * vis);
    // 空的玻璃：上半有反光、斜斜几道亮、边上一圈细亮线——血空了也看得到
    vec3 eg = mix(vec3(0.175, 0.245, 0.270), vec3(0.460, 0.580, 0.610), smoothstep(0.25, 0.95, u)) + 0.10 * smoothstep(0.10, 0.0, abs(st - 0.30 - 0.05 * u)) + 0.06 * smoothstep(0.05, 0.0, abs(st - 0.44 - 0.05 * u)) + 0.10 * smoothstep(0.16, 0.0, u) + 0.10 * sw; put(o, eg, cell * 0.80 * vis);
    put(o, mix(vec3(0.72, 0.88, 0.93), vec3(0.96, 1.0, 1.0), u), sm(abs(dc + 0.80 * k9) - 0.62 * k9) * 0.95 * vis);
    // 有血的地方
    vec3 g = tone(uF.x, smoothstep(0.06, 0.82, u)); g = mix(g, mix(g, vec3(1.0), 0.62), 0.75 * smoothstep(0.70, 0.88, u)); g += g * sw * 0.55 + vec3(0.6, 0.7, 0.5) * exp(-max(hx - x, 0.0) * 0.10) * (0.35 + 1.2 * uH.z); g *= mix(1.0, 0.74 + 0.46 * (0.5 + 0.5 * sin(uT * 7.0)), uF.y);
    put(o, mix(vec3(1.0, 0.98, 0.90), vec3(1.0, 0.80, 0.46), 0.35 * (1.0 - u)), fil * hot * vis * 0.95); put(o, g, fil * lit * vis * 0.97); add += g * fil * lit * 0.06 * vis;
    put(o, vec3(0.94, 0.99, 1.0), sm(abs(d) - 0.55 * k9) * 0.92 * vis); put(o, vec3(0.80, 0.92, 0.96), sm(abs(d + 1.7 * k9) - 0.9 * k9) * 0.20 * vis);
    add += vec3(0.8, 0.95, 1.0) * exp(-abs(fr - x) * 0.05) * body * step(0.001, uH.w) * step(uH.w, 0.86) * 0.9; }
  add += mix(vec3(0.9, 1.0, 0.85), tone(uF.x, 1.0), 0.3) * uF.z * (0.42 * smoothstep(0.0, -3.0, d) + 0.34 * exp(-max(d, 0.0) * 0.10));
  // 光晕：亮的那一段往外散一圈
  float X = (vP.x + L) / (xe * max(uH.x, 1e-3)), e = X < 0.0 ? -X : max(0.0, X - 1.0) * uH.x; add += mix(tone(uF.x, 0.7), vec3(1.0, 0.25, 0.15), uF.y * 0.7) * min(1.0, uH.w * 1.2) * step(1e-4, uH.x) * exp(-abs(vP.y) * 0.070) * exp(-e * 14.0) * (0.10 + 0.16 * uH.z + 0.08 * uF.y);
  o.rgb += add * (1.0 - 0.35 * o.rgb); o *= uA; if (max(o.a, max(o.r, max(o.g, o.b))) < 0.003) discard; gl_FragColor = o; }`;

export function buildKingBar({ renderer: r, N = 7, root, box }) {
  const S = new THREE.Scene(), cv = r.domElement, cs = getComputedStyle(root), lab = document.createElement('span'), at = new THREE.Vector4(-0.3, 0.80, 0.3, 0.90); lab.className = 'x7'; box.appendChild(lab); S.name = '王的血條';
  const U = { uH: { value: new THREE.Vector4(1, 1, 0, 0) }, uF: { value: new THREE.Vector4(1, 0, 0, 0) }, uS: { value: new THREE.Vector3(1, 24, 1) }, uT: { value: 0 }, uA: { value: 0 }, uC: { value: new THREE.Vector4(0, 0, 1, 1) } };   // uC＝条的中心在画布哪里（像素，左下角算起）、画布多宽多高
  const mix1 = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }, add = (n, g, m, k) => { const o = new THREE.Mesh(g, m); m.name = o.name = n; o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = k; S.add(o); return o; };
  add('王的血條', new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: U, ...mix1, vertexShader: /* glsl */`uniform vec4 uC; uniform vec3 uS; varying vec2 vP; void main() { vP = position.xy * vec2(${L + 62}.0, uS.y * 0.5 + 48.0); gl_Position = vec4((uC.xy + vP * uS.x) / uC.zw * 2.0 - 1.0, 0.0, 1.0); }`, fragmentShader: FRAG }), 1);
  // 碎玻璃：每一片一个小方块，JS 算位置（a＝x、y、转多少、多大；b＝翻面、几成、（空）；c＝颜色）
  const G = new THREE.InstancedBufferGeometry(), A = ['aA', 'aB'].map((n) => { const q = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); q.setUsage(THREE.DynamicDrawUsage); G.setAttribute(n, q); return q; }); { const p = new THREE.PlaneGeometry(2, 2); G.setAttribute('position', p.attributes.position); G.setIndex(p.index); } G.instanceCount = 0;
  const bitsM = add('王的血條・碎片', G, new THREE.ShaderMaterial({ uniforms: U, ...mix1, side: THREE.DoubleSide, vertexShader: /* glsl */`attribute vec4 aA, aB; uniform vec4 uC; uniform vec3 uS; varying vec2 vU, vM; varying vec3 vC; void main() { float s = sin(aA.z), t = cos(aA.z), w = cos(aB.x); vec2 p = vec2(position.x * w, position.y) * aA.w; p = vec2(p.x * t - p.y * s, p.x * s + p.y * t); vU = position.xy; vM = vec2(w, aB.y); vC = vec3(floor(aB.z / 256.0) / 255.0, mod(aB.z, 256.0) / 255.0, aB.w); gl_Position = vec4((uC.xy + (aA.xy + p) * uS.x) / uC.zw * 2.0 - 1.0, 0.0, 1.0); }`,
    fragmentShader: /* glsl */`uniform float uA; varying vec2 vU, vM; varying vec3 vC; void main() { vec2 p = vU; float d = max(max(p.y * 0.9 - 0.55 + p.x * 0.5, -p.y - 0.62), -p.x * 0.95 + p.y * 0.38 - 0.55), e = fwidth(d) + 1e-4, g = smoothstep(0.16, 0.0, abs(d + 0.08)), a = smoothstep(e, -e, d) * vM.y * min(1.0, 0.26 + 0.74 * g + 0.45 * smoothstep(0.80, 1.0, abs(vM.x))) * uA; if (a < 0.004) discard; gl_FragColor = vec4(vC * (0.70 + 0.55 * g) * a, a * 0.75); }` }), 2);
  let hp = 1, nb = N, gh = 1, hold = 0, since = 0, fl = 0, bf = 0, low = 0, rf = 1, ap = 0, t = 0, op = 0, near = 0, tick = 0, live = false, bits = [];
  const left = (h) => { const b = ceil(h * N - 1e-6); return [b, b > 0 ? h * N - (b - 1) : 0]; }, hue = () => (hp > 0.5 ? [0.62, 1, 0.55] : hp > 0.15 ? [1, 0.88, 0.40] : [1, 0.45, 0.36]), CLEAR = [0.88, 0.98, 1];
  const label = (b) => { if (b === lab.n) return; const pop = lab.n !== undefined && b < lab.n; lab.n = b; lab.innerHTML = numSvg('x' + b); lab.classList.toggle('end', b <= 0); lab.classList.remove('pop'); if (pop) { void lab.offsetWidth; lab.classList.add('pop'); } }; label(N);
  const bit = (x, y, o) => { if (bits.length < MOST && op > 0.05) bits.push({ x, y, vx: rr(-1, 1) * o.v, vy: rr(0.1, 1) * o.u, r: rr(0, 6.28), w: rr(-7, 7), f: rr(0, 6.28), g: rr(-9, 9), s: rr(...o.s), t: 0, l: rr(...o.l), c: o.c }); };
  // 网页上那块空位在哪、现在多浓（样式会让它淡进淡出、搬位置）：在动的时候每格看，平常六格看一次
  function look() { const o = +cs.opacity || 0, b = box.getBoundingClientRect(), c = cv.getBoundingClientRect(); if (!b.width || !c.width) { op = 0; return; } const k = cv.width / c.width, w = b.width * k, h = b.height * k, x = (b.left - c.left + b.width / 2) * k, y = cv.height - (b.top - c.top + b.height / 2) * k, s = max(0.1, (w - h * K) / (2 * L)); if (abs(o - op) > 1e-3 || abs(x - U.uC.value.x) + abs(y - U.uC.value.y) > 0.2) near = 0.4; op = o; U.uC.value.set(x, y, cv.width, cv.height); U.uS.value.set(s, h / s, max(1, 1.15 / s)); at.set((x - w / 2) / cv.width * 2 - 1, (y - h / 2) / cv.height * 2 - 1, (x + w / 2) / cv.width * 2 - 1, (y + h / 2) / cv.height * 2 - 1); }
  return {
    scene: S, U, get ndc() { return at; }, get hp() { return hp; }, get left() { return nb; }, get bits() { return bits.length; },
    set(k, clean = false) {
      k = clamp(k); if (clean || k > hp + 1e-6) { hp = k; const [b, f] = left(k); nb = b; gh = f; rf = 1; hold = since = fl = bf = 0; label(b); return; } if (k > hp - 1e-9) return;   // 补满、重来：直接换好
      const [b0, f0] = left(hp), [b1, f1] = left(k), d = (hp - k) * N, y9 = U.uS.value.y * 0.4; hp = k; if (gh - f0 < 0.004) since = 0; if (since < 1.2) hold = 0.42; fl = max(fl, min(1, 0.22 + d * 5));
      if (b1 < b0) { nb = b1; bf = 1; since = 0; const c = hue(); for (let i = 0; i < 34; i++) bit(rr(-L, L), rr(-y9, y9), { s: [5, 13], c: CLEAR, v: 110, u: 190, l: [0.9, 1.8] }); for (let i = 0; i < 26; i++) bit(-L + 2 * L * max(f0, 0.12) * random(), rr(-y9, y9), { s: [5, 13], c, v: 130, u: 210, l: [0.9, 1.8] }); rf = b1 > 0 ? 0 : 1; gh = b1 > 0 ? 1 : 0; ap = b1 > 0 ? 0 : 1; label(b1); }
      else for (let i = min(18, 1 + d * 60 + random()); i >= 1; i--) bit(-L + 2 * L * (f1 + (f0 - f1) * random()), rr(-y9, y9), { s: [3, 7], c: CLEAR, v: 130, u: 150, l: [0.4, 0.9] });
    },
    step(dt, on, land = false) {
      t += dt; since += dt; hold -= dt; if (on !== live) { live = on; near = 1.6; if (on) ap = land ? 1 : 0; } near -= dt; if (near > 0 || (tick = (tick + 1) % 6) === 0) look();
      ap = min(1, ap + dt / (rf < 1 ? 0.42 : 1.0)); rf = min(1, rf + dt / 0.42); const [b, f] = left(hp), k = 1 - (1 - rf) ** 3, h = f * k;
      if (rf < 1) gh = max(h, min(gh, k)); else if (hold < 0 && gh > f) { const g0 = gh; gh = max(f, gh - dt * (0.35 + (gh - f) * 3.2)); for (let n = (g0 - gh) * 60 + random(); n >= 1; n--) bit(-L + 2 * L * (gh + (g0 - gh) * random()), rr(-9, 9), { s: [3, 7], c: CLEAR, v: 26, u: 10, l: [0.6, 1.2] }); }
      fl *= exp(-dt * 5.5); bf *= exp(-dt * 3.6); low += ((b === 1 ? 1 : 0) - low) * min(1, dt * 5); U.uH.value.set(h, max(h, gh), fl, ap); U.uF.value.set(hp, low, bf, 0); U.uT.value = t % 3600; U.uA.value = op;
      if (bits.length) { let n = 0; for (const q of bits) { q.t += dt; if (q.t >= q.l) continue; q.vy -= 420 * dt; q.vx *= 1 - min(0.5, 0.8 * dt); q.x += q.vx * dt; q.y += q.vy * dt; q.r += q.w * dt; q.f += q.g * dt; bits[n++] = q; } bits.length = n; }
    },
    draw() {
      if (op < 0.004) return; if (cv.width !== U.uC.value.z || cv.height !== U.uC.value.w) look(); const n = bits.length;   /* 画布刚换大小：马上重量位置 */ bitsM.visible = n > 0; G.instanceCount = n; if (n) { const a = A[0].array, b = A[1].array; bits.forEach((q, i) => { const j = i * 4, k = q.t / q.l; a[j] = q.x; a[j + 1] = q.y; a[j + 2] = q.r; a[j + 3] = q.s; b[j] = q.f; b[j + 1] = 1 - k * k * k; b[j + 2] = floor(q.c[0] * 255) * 256 + floor(q.c[1] * 255); b[j + 3] = q.c[2]; }); for (const q of A) { q.clearUpdateRanges(); q.addUpdateRange(0, n * 4); q.needsUpdate = true; } }
      const r0 = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; r.setRenderTarget(null); r.render(S, CAM); r.setRenderTarget(r0); r.autoClear = ac;
    },
  };
}
const CAM = new THREE.Camera();   // 位置都自己算好了，镜头只是凑数
