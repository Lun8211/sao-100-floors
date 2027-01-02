// 特效層：圖集粒子（一次繪製）、筆絲刀光、地面預警、後製（光暈、折射震波、調色）。
// 圖集由 assets/bake-vfx.py 模擬產生：flow = 翻捲塵團 32 格＋冠狀水花 32 格；marks = 刀光筆絲、爆閃、飛濺環、雲霧。
import * as THREE from 'three';

const R = Math.random, TAU = Math.PI * 2, rr = (a, b) => a + R() * (b - a);
// 粒子種類；數字與著色器一致
const K = { smoke: 0, crown: 1, flash: 2, ring: 3, mist: 4, drop: 5, spark: 6, shock: 7, ripple: 8, chip: 9, streak: 10 };
const MAX = { high: 900, medium: 600, low: 260 };

const VERT = /* glsl */`
attribute vec4 iPos; attribute vec4 iVel; attribute vec4 iCol; attribute vec4 iDat; attribute vec2 iAux;
varying vec2 vUv; varying vec4 vCol; varying vec4 vDat; varying vec3 vW; varying float vGround, vFog; uniform float uFog;
void main() {
  float kind = floor(iDat.x + .5), size = iPos.w; vec2 q = position.xy; vUv = q + .5; vCol = iCol; vDat = iDat; vGround = iAux.x;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), p = iPos.xyz;
  float c = cos(iVel.w), s = sin(iVel.w); vec2 r = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  if (kind == 3. || kind == 8. || kind == 10. || (kind == 7. && iAux.y > .5)) p += vec3(r.x, 0., r.y) * size;                 // 平貼水面或地面
  else if (kind == 1.) p += normalize(vec3(right.x, 0., right.z)) * q.x * size + vec3(0., 1., 0.) * (q.y + .44) * size * iAux.y; // 直立水花，底部貼水面
  else if (kind == 5. || kind == 6.) {                                                                                       // 沿速度拉長
    vec3 cam = normalize(cameraPosition - p), d = iVel.xyz; float l = length(d); d = l > .01 ? d / l : up; vec3 sd = normalize(cross(d, cam));
    p += sd * q.x * size + d * q.y * size * (1. + l * iAux.y); }
  else p += (right * r.x + up * r.y) * size;
  vW = p; vec4 mv = viewMatrix * vec4(p, 1.); float f = uFog * mv.z; vFog = 1. - exp(-f * f); gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */`
uniform sampler2D uFlow, uMarks; uniform vec3 uSun, uAmb, uFogC; varying vec2 vUv; varying vec4 vCol; varying vec4 vDat; varying vec3 vW; varying float vGround, vFog;
vec4 cell(float f, vec2 uv) { f = clamp(f, 0., 63.); vec2 c = vec2(mod(f, 8.), 7. - floor(f / 8.)); return texture2D(uFlow, (c + clamp(uv, .004, .996)) / 8.); }
vec4 flip(float base, float t, vec2 uv) { float f = t * 31.; return mix(cell(base + floor(f), uv), cell(base + min(31., floor(f) + 1.), uv), fract(f)); }
vec3 mark(vec2 c, vec2 uv) { return texture2D(uMarks, (c + clamp(uv, .004, .996)) * .5).rgb; }
void main() {
  float kind = floor(vDat.x + .5), t = vDat.y, add = vDat.z, seed = vDat.w, a = 0., soft = 1.; vec2 uv = vUv, p = vUv * 2. - 1.; float d = length(p); vec3 col = vCol.rgb, lit = uAmb + uSun * .75;
  if (seed > .5 && kind < 5.) uv.x = 1. - uv.x;
  if (kind == 0.) { vec4 m = flip(0., t, uv); a = m.r; col *= uAmb * (.55 + .6 * m.g) + uSun * pow(m.g, 1.5) * 1.35; soft = smoothstep(0., .7, vW.y - vGround); }
  else if (kind == 1.) { vec4 m = flip(32., t, uv); a = m.r; col = col * (uAmb * (.95 + m.g * .7) + uSun * (.25 + m.g)) + (uAmb + uSun) * m.b * .9; }
  else if (kind == 2.) { vec3 m = mark(vec2(1., 1.), uv); a = m.r; col = mix(col, vec3(1.), smoothstep(.55, 1., m.r)) * 2.4; }
  else if (kind == 3.) { float k = mix(1.5, 1., t); vec3 m = mark(vec2(0.), (uv - .5) * k + .5); a = smoothstep(t * .75, t * .75 + .35, m.r) * step(d * k, 1.); col *= lit * (.75 + m.b * .5); }
  else if (kind == 4.) { vec3 m = mark(vec2(1., 0.), uv + (texture2D(uMarks, uv * .4 + t * .07 + seed).g - .5) * .16); a = m.r * smoothstep(1., .35, d); col *= uAmb + uSun * (.3 + m.b * .5); soft = smoothstep(0., 1.4, vW.y - vGround); }
  else if (kind == 5.) { a = smoothstep(1., .6, d); float h = smoothstep(.55, .05, length(p - vec2(-.25, .35))); col = col * lit * (.55 + .45 * p.y) + (uAmb + uSun) * h * .8; a *= .55 + h * .45; }
  else if (kind == 6.) { float w = smoothstep(1., 0., abs(p.x)); a = w * w * smoothstep(-1., .7, p.y) * smoothstep(1., .75, p.y); col = mix(col, vec3(1.), w * .5) * 2.6; }
  else if (kind == 7.) { float r = .25 + .7 * (1. - pow(1. - t, 2.6)), n = texture2D(uMarks, uv * .5 + seed).g; a = exp(-pow(abs((d - r - (n - .5) * .16) / mix(.07, .018, t)), 2.)) * smoothstep(.3, .62, n + .12); a += .12 * smoothstep(r - .3, r, d) * step(d, r) * n; col *= 1.5; }
  else if (kind == 8.) { float r = .1 + .85 * t, w = .035; a = exp(-pow(abs((d - r) / w), 2.)) + .55 * exp(-pow(abs((d - r * .72) / w), 2.)) + .3 * exp(-pow(abs((d - r * .46) / w), 2.)); a *= .75 + .25 * sin(atan(p.y, p.x) * 3. + seed * 9.); col *= lit; }
  else if (kind == 9.) { float e = max(abs(p.x) * 1.9 + abs(p.y) * .35 * seed, abs(p.y) + p.x * .3 * seed); a = smoothstep(.95, .8, e); col *= lit * (.6 + .5 * step(0., p.x + p.y * .4)); }
  else { vec3 m = mark(vec2(0., 1.), vec2(uv.x, uv.y)); a = m.r * smoothstep(1., .3, abs(p.x)) * smoothstep(1., .2, abs(p.y)); col *= lit; }
  a = clamp(a, 0., 1.) * vCol.a * soft; if (a < .003) discard;
  col = mix(col, uFogC, vFog * (1. - add)); a *= 1. - vFog * add;
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1. - add)); // 預乘：add=1 為加亮，add=0 為一般遮蓋
}`;

const ARC_V = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const ARC_F = /* glsl */`uniform sampler2D uMarks; uniform float uT, uSeed; uniform vec3 uCol; varying vec2 vUv;
void main() {
  float head = min(1., uT * 2.6), tail = clamp((uT - .16) * 1.35, 0., 1.), u = vUv.x, v = vUv.y; if (u > head) discard;
  float along = smoothstep(tail - .02, tail + .42, u), front = smoothstep(head, head - .05, u);
  float n = texture2D(uMarks, vec2(u * .3 + uSeed, v * .3)).g, f = texture2D(uMarks, vec2(clamp(u * .4 + .04 - uT * .03, .005, .495), .505 + clamp(v, .01, .99) * .485)).r;
  float shape = smoothstep(0., .5, v) * smoothstep(1., .955, v), edge = smoothstep(.8, .95, v) * smoothstep(1., .965, v);
  float a = (shape * f * 1.5 + edge * 1.3) * along * front; a *= smoothstep(uT * 1.1 - .28, uT * 1.1 + .1, n + along * .22);
  vec3 c = mix(uCol, vec3(1.), clamp(edge * .9 + f * .35, 0., 1.)) * (1.1 + edge * 1.8); a = clamp(a, 0., 1.);
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * .35);
}`;

const MARK_F = /* glsl */`uniform sampler2D uMarks; uniform float uK, uArc, uTime, uR; varying vec2 vUv;
void main() {
  vec2 p = vUv * 2. - 1.; float d = length(p), a = atan(p.x, -p.y), h = uArc * .5; if (d > 1. || abs(a) > h) discard; // -y 為正前方
  float side = uArc > 6. ? 9. : (h - abs(a)) * d, px = .09 / uR, rim = smoothstep(1. - px * 2., 1. - px, d) + smoothstep(px * 1.6, px * .6, side);
  float n = texture2D(uMarks, p * uR * .045 + uTime * .03).g, fill = smoothstep(uK + .01, uK - .02, d), front = exp(-pow(abs((d - uK) / (px * 2.)), 2.)) * step(d, uK + px * 4.);
  float hatch = smoothstep(.55, .75, sin((p.x + p.y) * uR * 5.) * .5 + .5);
  float o = .13 + fill * (.24 + n * .2) + hatch * .08 + clamp(rim, 0., 1.) * .8 + front * .75; vec3 c = mix(vec3(.85, .12, .03), vec3(1., .62, .22), clamp(front + rim * .35, 0., 1.)) * (1. + front);
  gl_FragColor = vec4(c, clamp(o, 0., .95));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createVfx(scene, { quality = 'medium', reduce = () => false } = {}) {
  const load = (n) => { const t = new THREE.TextureLoader().load(new URL(`./assets/${n}.webp`, import.meta.url).href); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const flow = load('flow'), marks = load('marks'); flow.generateMipmaps = false; flow.minFilter = THREE.LinearFilter;
  const N = MAX.high, geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1)), attr = {};
  for (const [k, n] of [['iPos', 4], ['iVel', 4], ['iCol', 4], ['iDat', 4], ['iAux', 2]]) { attr[k] = new THREE.InstancedBufferAttribute(new Float32Array(N * n), n).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, attr[k]); }
  const U = { uFlow: { value: flow }, uMarks: { value: marks }, uSun: { value: new THREE.Color(1, 1, 1) }, uAmb: { value: new THREE.Color(.5, .5, .5) }, uFogC: { value: new THREE.Color() }, uFog: { value: 0 } };
  const blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, ...blend })); mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false; scene.add(mesh);
  let cap = MAX[quality]; const live = [], pool = [], arcs = [], waves = [], tint = new THREE.Color();
  const v3 = new THREE.Vector3();

  /** 新增一顆粒子。grow 為終點尺寸倍率，g 為重力，drag 為空氣阻力，in 為淡入比例。 */
  function add(kind, x, y, z, o) {
    if (live.length >= cap) { if (kind !== K.crown && kind !== K.flash) return null; pool.push(live.shift()); }
    const p = pool.pop() || {}; tint.set(o.color ?? 0xffffff);
    Object.assign(p, { kind, x, y, z, vx: 0, vy: 0, vz: 0, t: 0, life: .5, size: 1, grow: 1, g: 0, drag: 0, rot: 0, spin: 0, alpha: 1, add: 0, seed: R(), ground: -99, aux: 0, in: .06, hold: .4, delay: 0, land: null }, o, { r: tint.r, gg: tint.g, b: tint.b }); live.push(p); return p;
  }
  function update(dt, cam) {
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i]; if (p.delay > 0) { p.delay -= dt; continue; } p.t += dt; const e = Math.exp(-p.drag * dt); p.vx *= e; p.vz *= e; p.vy = p.vy * e - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      if (p.land && p.y < p.ground && p.vy < 0) { const f = p.land; p.land = null; p.t = p.life; f(p); }
      if (p.t >= p.life) { live[i] = live[live.length - 1]; live.pop(); pool.push(p); }
    }
    const draw = live.filter(p => p.delay <= 0); for (const p of draw) p.d = p.kind === K.ring || p.kind === K.ripple ? 1e6 : (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2; draw.sort((a, b) => b.d - a.d);
    const { iPos: A, iVel: B, iCol: C, iDat: D, iAux: E } = attr; draw.forEach((p, i) => {
      const k = p.t / p.life, s = p.size * (1 + (p.grow - 1) * (1 - (1 - k) ** 2)), a = p.alpha * Math.min(1, k / p.in) * (k < p.hold ? 1 : 1 - (k - p.hold) / (1 - p.hold));
      A.setXYZW(i, p.x, p.y, p.z, s); B.setXYZW(i, p.vx, p.vy, p.vz, p.rot); C.setXYZW(i, p.r, p.gg, p.b, a); D.setXYZW(i, p.kind, k, p.add, p.seed); E.setXY(i, p.ground, p.aux);
    });
    for (const a of Object.values(attr)) { a.clearUpdateRanges(); a.addUpdateRange(0, draw.length * a.itemSize); a.needsUpdate = true; } geo.instanceCount = draw.length; mesh.visible = draw.length > 0;
    for (let i = arcs.length - 1; i >= 0; i--) { const a = arcs[i]; a.t += dt; const k = a.t / a.life; a.m.material.uniforms.uT.value = k; if (k >= 1) { scene.remove(a.m); a.m.geometry.dispose(); a.m.material.dispose(); arcs.splice(i, 1); } }
    updateRibbon(dt);
    for (let i = waves.length - 1; i >= 0; i--) if ((waves[i].t += dt) >= waves[i].life) waves.splice(i, 1);
  }
  /** 每幀跟上場景光線，夜裡的水花與塵土才不會自己發亮 */
  function light(sun, hemi, ambient, fog) { const s = Math.min(1.15, sun.intensity * .3); U.uSun.value.copy(sun.color).multiplyScalar(s); U.uAmb.value.copy(hemi.color).multiplyScalar(Math.min(.62, .12 + hemi.intensity * .13 + ambient * .035)); if (fog) { U.uFogC.value.copy(fog.color); U.uFog.value = fog.density || 0; } }

  // 劍身殘影的光帶：控制點之間以 Catmull-Rom 補間，低幀率也不會折角
  const SUB = 4, RMAX = 14 * SUB, rgeo = new THREE.BufferGeometry(), rpos = new THREE.BufferAttribute(new Float32Array(RMAX * 6), 3).setUsage(THREE.DynamicDrawUsage), ruv = new THREE.BufferAttribute(new Float32Array(RMAX * 4), 2).setUsage(THREE.DynamicDrawUsage);
  rgeo.setIndex(Array.from({ length: RMAX - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]).flat()).setAttribute('position', rpos).setAttribute('uv', ruv);
  const ribbon = { now: [], on: 0, mat: new THREE.ShaderMaterial({ uniforms: { uMarks: { value: marks }, uCol: { value: new THREE.Color(0xffffff) }, uK: { value: 1 } }, vertexShader: ARC_V, fragmentShader: /* glsl */`uniform sampler2D uMarks; uniform vec3 uCol; uniform float uK; varying vec2 vUv;
void main() { float age = clamp(vUv.x, 0., 1.), v = vUv.y, n = texture2D(uMarks, vec2(age * .5 + .02, .505 + clamp(v, .01, .99) * .485)).r, edge = smoothstep(.78, .96, v) * smoothstep(1., .97, v), a = (smoothstep(.1, .85, v) * (.25 + n * .5) + edge * .9) * pow(1. - age, 1.7) * smoothstep(0., .04, age) * uK * .62;
  gl_FragColor = vec4(mix(uCol, vec3(1.), edge * .7) * (1. + edge * 1.4), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  a = clamp(a, 0., 1.); gl_FragColor = vec4(gl_FragColor.rgb * a, a * .25); }`, ...blend }) };
  const rmesh = new THREE.Mesh(rgeo, ribbon.mat); rmesh.frustumCulled = false; rmesh.renderOrder = 7; rmesh.visible = false; scene.add(rmesh); const LIFE = .19, cr = (a, b, c, d, t, k) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
  function updateRibbon(dt) {
    const c = ribbon.now; if (ribbon.on) ribbon.on--; for (const p of c) p.t += dt; while (c.length && c[c.length - 1].t > LIFE) c.pop(); const n = c.length; rmesh.visible = n > 1; if (n < 2) return; let w = 0;
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < SUB; s++) { const t = s / SUB, P0 = c[Math.max(0, i - 1)], P1 = c[i], P2 = c[i + 1], P3 = c[Math.min(n - 1, i + 2)]; for (const q of ['a', 'b']) { rpos.setXYZ(w, cr(P0[q], P1[q], P2[q], P3[q], t, 'x'), cr(P0[q], P1[q], P2[q], P3[q], t, 'y'), cr(P0[q], P1[q], P2[q], P3[q], t, 'z')); ruv.setXY(w++, (P1.t + (P2.t - P1.t) * t) / LIFE, q === 'a' ? 0 : 1); } }
    rgeo.setDrawRange(0, Math.max(0, (w / 2 - 1) * 6)); rpos.needsUpdate = ruv.needsUpdate = true;
  }
  const WATER = 0xd9e8df, some = n => Math.max(1, Math.round(n * (cap / MAX.high) ** .6));
  const api = {
    K, add, update, light, arcs, get count() { return live.length; }, waves,
    setQuality(q) { cap = MAX[q]; }, clear() { while (live.length) pool.push(live.pop()); waves.length = 0; },
    shock(x, y, z, r = 3, s = 1, life = .42) { if (!reduce()) { waves.push({ p: new THREE.Vector3(x, y, z), r, s, t: 0, life }); if (waves.length > 3) waves.shift(); } },
    ripple(x, z, r = 1, a = .5) { add(K.ripple, x, .035, z, { life: .9 + r * .35, size: r * .5, grow: 4, alpha: a, color: 0xe4efe6, in: .05, hold: .1 }); },
    /** 水花：水冠、飛濺環、漣漪、會落回水面再起漣漪的水珠、水霧。k 約為半徑（公尺） */
    splash(x, z, k = 1, y = .03, tall = 1) {
      add(K.crown, x, y - .06 * k, z, { life: .52 + k * .17, size: k * 2.9, grow: 1.12, color: WATER, alpha: .96, aux: tall, in: .01, hold: .8 });
      if (k > .7) add(K.crown, x + rr(-.4, .4) * k, y - .1 * k, z + rr(-.4, .4) * k, { life: .62 + k * .2, size: k * 2.1, grow: 1.2, color: WATER, alpha: .85, aux: tall * 1.35, in: .01, hold: .8, delay: .05, seed: R() });
      add(K.ring, x, y + .015, z, { life: .75 + k * .28, size: k * 1.7, grow: 2.3, color: WATER, alpha: .85, rot: R() * TAU, hold: .15 }); api.ripple(x, z, k * 1.5, .55);
      for (let i = some(6 + k * 13); i--;) { const a = R() * TAU, s = rr(.6, 2.2) * (.6 + k * .5); add(K.drop, x + Math.cos(a) * k * .25, y + .1, z + Math.sin(a) * k * .25, { vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rr(2.6, 5) * (.55 + k * .3) * tall, g: 11, life: 1.6, size: rr(.022, .06) * (.8 + k * .3), aux: .16, color: WATER, ground: y, hold: .9, land: i % 3 === 0 ? q => api.ripple(q.x, q.z, .28, .4) : () => {} }); }
      if (k > .55) for (let i = some(1 + k * 1.6); i--;) add(K.mist, x + rr(-.5, .5) * k, y + k * rr(.4, 1), z + rr(-.5, .5) * k, { vy: rr(.3, 1), vx: rr(-.6, .6), vz: rr(-.6, .6), drag: 1.4, life: rr(.8, 1.5), size: k * rr(1.4, 2.2), grow: 1.7, color: 0xdfeae4, alpha: .3, rot: R() * TAU, spin: rr(-.3, .3), ground: y, in: .15, hold: .2 });
    },
    /** 尾波：推開的泡沫、漣漪與少量水珠，給涉水、游動與水下潛行用 */
    wake(x, z, k = .5) { add(K.ring, x, .04, z, { life: .8 + k * .3, size: k * 1.1, grow: 2.4, color: WATER, alpha: .6, rot: R() * TAU, hold: .1 }); api.ripple(x, z, k * 1.7, .45); for (let i = some(3 + k * 4); i--;) { const a = R() * TAU, s = rr(.5, 1.5); add(K.drop, x + Math.cos(a) * k * .3, .06, z + Math.sin(a) * k * .3, { vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rr(1.2, 2.6), g: 11, life: .7, size: rr(.02, .045), aux: .16, color: WATER, hold: .9 }); } },
    /** 塵土或沙：翻捲塵團貼地外擴，夾帶碎粒。k 約為半徑 */
    dust(x, y, z, k = 1, color = 0xc79d68, up = 1) {
      for (let i = some(3 + k * 2.6); i--;) { const a = R() * TAU, s = rr(.7, 2) * (.5 + k * .5); add(K.smoke, x + Math.cos(a) * k * .3, y + k * rr(.2, .5), z + Math.sin(a) * k * .3, { vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rr(.3, 1.3) * up * (.5 + k * .4), drag: 2.4, life: rr(.75, 1.25) + k * .22, size: k * rr(1, 1.7), grow: 1.5, color, alpha: rr(.5, .82), rot: rr(-.7, .7), spin: rr(-.5, .5), ground: y - .1, in: .04, hold: .35 }); }
      add(K.mist, x, y + k * .5, z, { life: 1.3 + k * .3, size: k * 2.6, grow: 1.8, color, alpha: .4, ground: y - .1, rot: R() * TAU, in: .12, hold: .15 }); if (k > .45) api.chips(x, y + .15, z, 4 + k * 6, color, k * .8);
    },
    chips(x, y, z, n, color, k = 1) { for (let i = some(n); i--;) { const a = R() * TAU, s = rr(1, 3.6) * (.5 + k * .5); add(K.chip, x, y, z, { vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rr(1.8, 5) * (.6 + k * .3), g: 13, life: rr(.5, .95), size: rr(.04, .12) * (.7 + k * .4), rot: R() * TAU, spin: rr(-14, 14), color, hold: .75 }); } },
    /** 命中：爆閃、擴散環、火花、血霧與液滴、折射震波，四層同時出 */
    hit(x, y, z, { heavy = false, dir = null, blood = 0x7a1d14, spark = 0xffc27a, dust = 0 } = {}) {
      const k = heavy ? 1.45 : 1, calm = reduce() ? .4 : 1; add(K.flash, x, y, z, { life: heavy ? .13 : .09, size: k * 1.7, grow: 1.25, color: spark, add: 1, alpha: calm, rot: R() * TAU, in: .01, hold: .3 });
      if (heavy) add(K.shock, x, y, z, { life: .24, size: 4.2, color: 0xbfe6ff, add: 1, alpha: .22 * calm, in: .01, hold: .1 });
      for (let i = some(heavy ? 26 : 15); i--;) { v3.set(R() - .5, R() - .25, R() - .5).normalize(); if (dir) v3.addScaledVector(dir, .9).normalize(); v3.multiplyScalar(rr(5, 13) * (heavy ? 1.2 : 1)); add(K.spark, x, y, z, { vx: v3.x, vy: v3.y, vz: v3.z, g: 12, drag: 3.2, life: rr(.12, .34), size: rr(.03, .06), aux: 1.5, color: spark, add: 1, in: .01, hold: .5 }); }
      if (blood) { for (let i = some(heavy ? 20 : 11); i--;) { v3.set(R() - .5, R() * .9, R() - .5).normalize(); if (dir) v3.addScaledVector(dir, .8).normalize(); v3.multiplyScalar(rr(1.6, 5.4)); add(K.drop, x, y, z, { vx: v3.x, vy: v3.y + 1, vz: v3.z, g: 12, life: rr(.35, .75), size: rr(.03, .08) * k, aux: .22, color: blood, in: .01, hold: .75 }); }
        for (let i = heavy ? 3 : 2; i--;) add(K.smoke, x, y, z, { vx: rr(-1, 1) + (dir?.x || 0) * 2, vy: rr(-.2, .9), vz: rr(-1, 1) + (dir?.z || 0) * 2, drag: 4, life: rr(.32, .55), size: k * rr(.5, .85), grow: 1.6, color: blood, alpha: .62, rot: R() * TAU, spin: rr(-2, 2), in: .02, hold: .2 }); }
      if (dust) api.dust(x, y - .5, z, .4 * k, dust); if (heavy) api.shock(x, y, z, 2.6, .8, .32);
    },
    /** 彈反：金色火花往四面八方噴 */
    parry(x, y, z) { const c = reduce() ? .4 : 1; add(K.flash, x, y, z, { life: .2, size: 2.7, grow: 1.4, color: 0xffd98a, add: 1, alpha: c, rot: R(), in: .01 }); for (const d of [0, .06]) add(K.shock, x, y, z, { life: .34, size: 3.4, color: 0xffe0a0, add: 1, alpha: .6 * c, delay: d, in: .01, hold: .1 }); for (let i = some(44); i--;) { v3.set(R() - .5, R() - .3, R() - .5).normalize().multiplyScalar(rr(4, 14)); add(K.spark, x, y, z, { vx: v3.x, vy: v3.y, vz: v3.z, g: 14, drag: 2.6, life: rr(.2, .6), size: rr(.03, .06), aux: 1.4, color: 0xffc35a, add: 1, in: .01, hold: .5 }); } api.shock(x, y, z, 3.4, 1.1, .4); },
    /** 重擊落地：地面震波 */
    slam(x, y, z, r = 4) { add(K.shock, x, y + .08, z, { life: .45, size: r * 2.4, color: 0xfff4e2, add: .8, alpha: .13, aux: 1, in: .01, hold: .1 }); api.shock(x, y + .6, z, r * 1.6, 1.3, .55); },
    /** 刀光：筆絲沿刀路掃出，從尾端溶解 */
    arc(pos, yaw, { heavy = false, combo = 0, color = null, steep = false } = {}) {
      const r = heavy ? 3.1 : 2.3, w = heavy ? 1.75 : 1.05, sweep = heavy ? 4.4 : 2.9, n = 44, ps = [], uv = [], ix = [];
      for (let i = 0; i <= n; i++) { const u = i / n, a = (u - .5) * sweep, th = w * (.25 + .75 * Math.sin(Math.min(1, u * 1.12) * Math.PI) ** .7); for (const v of [0, 1]) { const q = r - th * (1 - v); ps.push(Math.sin(a) * q, (1 - v) * -.06, Math.cos(a) * q); uv.push(u, v); } if (i < n) { const b = i * 2; ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } }
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(ps, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uMarks: { value: marks }, uT: { value: 0 }, uSeed: { value: R() }, uCol: { value: new THREE.Color(color ?? (heavy ? 0x49b4ff : 0xbfe0ee)) } }, vertexShader: ARC_V, fragmentShader: ARC_F, ...blend }));
      m.rotation.order = 'YXZ'; m.position.set(pos.x, pos.y + (heavy ? 1.05 : 1.2), pos.z); m.rotation.set(heavy ? -.42 : -.34, yaw, heavy ? -.2 : steep ? 1.5 : [.62, -.68, 1.15, -.25][combo % 4]); if (combo % 2) m.scale.x = -1; m.renderOrder = 7; m.frustumCulled = false; scene.add(m); arcs.push({ m, t: 0, life: heavy ? .46 : .3 });
    },
    /** 突刺：一道收束的光錐加上沿線火花 */
    pierce(pos, yaw, color = 0xcfe8f2) { const sx = Math.sin(yaw), cz = Math.cos(yaw), y = pos.y + 1.15; for (let i = some(20); i--;) { const t = R(), a = R() * TAU, q = .28 * (1 - t); add(K.spark, pos.x + sx * (1 + t * 2.6) + Math.cos(a) * q, y + Math.sin(a) * q, pos.z + cz * (1 + t * 2.6) + Math.cos(a) * q, { vx: sx * rr(9, 17), vz: cz * rr(9, 17), vy: rr(-.4, .4), drag: 5, life: rr(.12, .26), size: rr(.04, .1), aux: 1.6, color, add: 1, in: .01, hold: .4 }); } add(K.shock, pos.x + sx * 3, y, pos.z + cz * 3, { life: .22, size: 1.9, color, add: 1, alpha: .45, in: .01, hold: .1 }); api.shock(pos.x + sx * 3, y, pos.z + cz * 3, 1.8, .6, .28); },
    /** 劍技蓄光：光點往劍身收攏 */
    charge(at, yaw, color) { const p = at(); for (let i = some(22); i--;) { const a = R() * TAU, r = rr(.7, 1.5), h = rr(.4, 2), l = rr(.16, .28); add(K.spark, p.x + Math.sin(a) * r, p.y + h, p.z + Math.cos(a) * r, { vx: -Math.sin(a) * r / l, vz: -Math.cos(a) * r / l, vy: (1.2 - h) / l, life: l, size: rr(.03, .055), aux: .5, color, add: 1, in: .2, hold: .8 }); } },
    /** 盾牌格擋 */
    guard(x, y, z) { add(K.flash, x, y, z, { life: .1, size: 1.1, color: 0xfff0cf, add: 1, rot: R(), in: .01 }); for (let i = some(12); i--;) { v3.set(R() - .5, R() - .2, R() - .5).normalize().multiplyScalar(rr(3, 8)); add(K.spark, x, y, z, { vx: v3.x, vy: v3.y, vz: v3.z, g: 13, drag: 3, life: rr(.12, .3), size: .035, aux: 1.3, color: 0xffd9a0, add: 1, in: .01 }); } },
    /** 劍身殘影：每幀記下劍根與劍尖的實際位置，連成光帶 */
    blade(base, tip, color, k = 1) { const c = ribbon.now; if (!ribbon.on) c.length = 0; ribbon.on = 2; c.unshift({ a: base.clone(), b: tip.clone(), t: 0 }); if (c.length > 14) c.pop(); ribbon.mat.uniforms.uCol.value.set(color); ribbon.mat.uniforms.uK.value = k; },
    /** 地面預警：填滿即判定。形狀與判定範圍一致 */
    marker(r, arc) { const seg = Math.min(26, Math.ceil(r * 3)), m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2, seg, seg).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { uMarks: { value: marks }, uK: { value: 0 }, uArc: { value: arc }, uTime: { value: R() * 9 }, uR: { value: r } }, vertexShader: ARC_V, fragmentShader: MARK_F, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 })); m.renderOrder = 3; scene.add(m); return m; },
    /** 常駐霧氣或沙塵。每次呼叫丟一團 */
    drift(x, y, z, size, color, { alpha = .2, life = 5, wind = [.5, 0], ground = y - size * .35, rise = .05 } = {}) { return add(K.mist, x, y, z, { vx: wind[0] * rr(.7, 1.3), vz: wind[1] * rr(.7, 1.3), vy: rise, life, size, grow: 1.35, color, alpha, ground, rot: R() * TAU, spin: rr(-.05, .05), in: .3, hold: .5 }); },
  };
  return api;
}

const FULL = /* glsl */`varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
/** 無效值（NaN）與極端亮點先擋下，避免單一壞像素被光暈放大。
 *  後製：四階降採樣光暈、最多三道折射震波、輕度調色與暗角。低畫質不啟用。 */
export function createPost(renderer, { warm = [1, 1, 1], shade = [1, 1, 1], bloom = .5, contrast = 1.05, saturation = 1, water = false } = {}) {
  const rt = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, ...o }), main = rt({ samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }), aoA = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }), aoB = aoA.clone(), down = [0, 1, 2, 3].map(() => rt({ depthBuffer: false })), up = [0, 1, 2].map(() => rt({ depthBuffer: false }));
  const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); quad.frustumCulled = false; const cam = new THREE.Camera();
  const mat = (f, u) => new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false }), tx = () => ({ value: null }), px = () => ({ value: new THREE.Vector2() });
  const dm = mat(`uniform sampler2D a; uniform vec2 p; uniform float first; varying vec2 vUv; vec3 ok(vec3 c){ return vec3(c.r > 0. ? min(c.r, 64.) : 0., c.g > 0. ? min(c.g, 64.) : 0., c.b > 0. ? min(c.b, 64.) : 0.); } vec3 s(vec2 o){ return min(ok(texture2D(a, vUv + o * p).rgb), vec3(9.)); } void main(){ vec3 c = s(vec2(0.))*.25 + (s(vec2(1.))+s(vec2(-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.)))*.125 + (s(vec2(2.,0.))+s(vec2(-2.,0.))+s(vec2(0.,2.))+s(vec2(0.,-2.)))*.0625; if(first>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.95,2.1,l); } gl_FragColor=vec4(c,1.); }`, { a: tx(), p: px(), first: { value: 0 } });
  const um = mat(`uniform sampler2D a, b; uniform vec2 p; varying vec2 vUv; void main(){ vec3 c=vec3(0.); for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) c+=texture2D(a,vUv+vec2(x,y)*p).rgb*(x==0?2.:1.)*(y==0?2.:1.); gl_FragColor=vec4(c/16.*.8+texture2D(b,vUv).rgb,1.); }`, { a: tx(), b: tx(), p: px() });
  // 環境光遮蔽：由深度還原位置與法線，半解析度取樣後做保邊模糊；只在精細與均衡畫質啟用
  const Z = 'uniform sampler2D d; uniform vec2 nf, tanF; varying vec2 vUv; float lin(vec2 u){ float z = texture2D(d, u).r * 2. - 1.; return 2. * nf.x * nf.y / (nf.y + nf.x - z * (nf.y - nf.x)); } vec3 pos(vec2 u){ float z = lin(u); return vec3((u * 2. - 1.) * tanF * z, -z); }';
  const am = mat(`${Z} uniform vec2 p; uniform vec4 wy; float ign(vec2 q){ return fract(52.9829189 * fract(dot(q, vec2(.06711056, .00583715)))); }
    void main(){ vec3 P = pos(vUv); float z = -P.z; if (z > 60. || (wy.w > 0. && dot(wy, vec4(P, 1.)) < -.03)) { gl_FragColor = vec4(1.); return; } /* 水面以下的東西已經被水色蓋住，不再加遮蔽 */
      vec3 r = pos(vUv + vec2(p.x, 0.)) - P, l = P - pos(vUv - vec2(p.x, 0.)), u = pos(vUv + vec2(0., p.y)) - P, w = P - pos(vUv - vec2(0., p.y)); vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(w.z) ? u : w));
      float R = .85, rad = clamp(R / (z * tanF.y) * .5, .004, .16), a0 = ign(gl_FragCoord.xy) * 6.283, o = 0.; for (int i = 0; i < 11; i++) { float k = (float(i) + .5) / 11., a = a0 + float(i) * 2.39996; vec2 q = vUv + vec2(cos(a) * tanF.y / tanF.x, sin(a)) * rad * sqrt(k); vec3 v = pos(q) - P; float L = length(v) + 1e-4; o += max(0., dot(v / L, N) - .12) * smoothstep(R * 1.7, R * .3, L); }
      float ao = clamp(1. - o / 11. * 2.7, 0., 1.); gl_FragColor = vec4(mix(ao, 1., smoothstep(32., 58., z))); }`, { d: tx(), nf: px(), tanF: px(), p: px(), wy: { value: new THREE.Vector4() } });
  const bm = mat(`${Z} uniform sampler2D a; uniform vec2 dir; void main(){ float z = lin(vUv), s = 0., w = 0.; for (int i = -3; i <= 3; i++) { vec2 q = vUv + dir * float(i); float g = exp(-float(i * i) * .16) * exp(-abs(lin(q) - z) * 3.5 / (1. + z * .06)); s += texture2D(a, q).r * g; w += g; } gl_FragColor = vec4(s / max(w, 1e-4)); }`, { a: tx(), d: tx(), nf: px(), tanF: px(), dir: px() });
  const fm = mat(`uniform sampler2D ao; uniform float aoK; uniform sampler2D a, b; uniform vec4 w[3]; uniform float ws[3]; uniform float asp, bl, con, sat; uniform vec3 warm, shade; varying vec2 vUv; vec3 ok(vec3 c){ return vec3(c.r > 0. ? min(c.r, 64.) : 0., c.g > 0. ? min(c.g, 64.) : 0., c.b > 0. ? min(c.b, 64.) : 0.); }
    void main(){ vec2 uv=vUv, off=vec2(0.); float tint=0.; for(int i=0;i<3;i++){ if(ws[i]<=0.) continue; vec2 d=(vUv-w[i].xy)*vec2(asp,1.); float l=length(d)+1e-5, q=(l-w[i].z)/w[i].w, r=exp(-q*q*3.); off+=d/l*r*ws[i]*vec2(1./asp,1.); tint+=r*ws[i]; }
    vec3 c=ok(vec3(texture2D(a,uv-off*1.12).r,texture2D(a,uv-off).g,texture2D(a,uv-off*.88).b)); { float o = mix(1., texture2D(ao, uv - off).r, aoK), lum = dot(c, vec3(.2126, .7152, .0722)); o = mix(o, 1., smoothstep(.7, 1.6, lum)); c *= mix(vec3(o), vec3(1.), vec3(.02, .06, .05) * (1. - o)); } c += texture2D(b,uv-off).rgb*bl; c+=tint*.35; float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,sat); c*=mix(shade,warm,smoothstep(.02,.8,l)); vec2 v=vUv-.5; c*=1.-dot(v,v)*.42; gl_FragColor=vec4(max(c,0.),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb=clamp((gl_FragColor.rgb-.5)*con+.5,0.,1.); }`, { ao: tx(), aoK: { value: .85 }, a: tx(), b: tx(), w: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, ws: { value: [0, 0, 0] }, asp: { value: 1 }, bl: { value: bloom }, con: { value: contrast }, sat: { value: saturation }, warm: { value: new THREE.Vector3(...warm) }, shade: { value: new THREE.Vector3(...shade) } });
  const size = new THREE.Vector2(), q = new THREE.Vector3(), pass = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(quad, cam); };
  function fit() { renderer.getDrawingBufferSize(size); if (main.width === size.x && main.height === size.y) return; main.setSize(size.x, size.y); down.forEach((t, i) => t.setSize(Math.max(2, size.x >> (i + 1)), Math.max(2, size.y >> (i + 1)))); up.forEach((t, i) => t.setSize(down[i].width, down[i].height)); for (const t of [aoA, aoB]) t.setSize(Math.max(2, size.x >> 1), Math.max(2, size.y >> 1)); }
  return {
    /** 主畫面的深度圖：水面拿去算混濁 */
    get depth() { return main.depthTexture; },
    render(scene, camera, waves = []) {
      fit(); const shadow = renderer.shadowMap.autoUpdate; renderer.setRenderTarget(main); renderer.render(scene, camera); renderer.shadowMap.autoUpdate = false;
      let src = main; down.forEach((t, i) => { dm.uniforms.a.value = src.texture; dm.uniforms.p.value.set(1 / src.width, 1 / src.height); dm.uniforms.first.value = i ? 0 : 1; pass(dm, t); src = t; });
      for (let i = 2; i >= 0; i--) { um.uniforms.a.value = src.texture; um.uniforms.b.value = down[i].texture; um.uniforms.p.value.set(1 / src.width, 1 / src.height); pass(um, up[i]); src = up[i]; }
      { const pm = camera.projectionMatrix.elements; for (const m of [am, bm]) { m.uniforms.d.value = main.depthTexture; m.uniforms.nf.value.set(camera.near, camera.far); m.uniforms.tanF.value.set(1 / pm[0], 1 / pm[5]); } am.uniforms.p.value.set(1 / main.width, 1 / main.height); { const e = camera.matrixWorld.elements; am.uniforms.wy.value.set(e[1], e[5], e[9], water ? e[13] : 0); } pass(am, aoA); bm.uniforms.a.value = aoA.texture; bm.uniforms.dir.value.set(1 / aoA.width, 0); pass(bm, aoB); bm.uniforms.a.value = aoB.texture; bm.uniforms.dir.value.set(0, 1 / aoA.height); pass(bm, aoA); }
      const f = fm.uniforms; f.ao.value = aoA.texture; f.a.value = main.texture; f.b.value = src.texture; f.asp.value = camera.aspect; const focal = camera.projectionMatrix.elements[5] * .5;
      for (let i = 0; i < 3; i++) { const o = waves[i]; f.ws.value[i] = 0; if (!o) continue; q.copy(o.p).applyMatrix4(camera.matrixWorldInverse); const z = -q.z; if (z < .5) continue; const k = o.t / o.life, r = o.r * (1 - (1 - k) ** 2.4) * focal / z; q.copy(o.p).project(camera); f.w.value[i].set(q.x * .5 + .5, q.y * .5 + .5, r, Math.max(.012, r * .28)); f.ws.value[i] = o.s * (1 - k) * Math.min(.028, .16 / z); }
      pass(fm, null); renderer.shadowMap.autoUpdate = shadow;
    },
  };
}
