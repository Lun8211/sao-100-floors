// bladefx.js — 打王时人这边的特效：剑划过去的光带、砍中的火花、王身上红色的刀痕、地上的警示圈、碎成一片片的光（2026-12-26）
//   两个网格、两次叫画：光带一条（跟着剑尖走过的路）、小片一批（每一片是哪一种由 kind 决定）。都是加亮的，画在房间的主画面里
//   位置＝真的米、时间＝真的秒
import * as THREE from 'three';
const { min, max, sin, cos, random, hypot, ceil, PI } = Math, TAU = PI * 2, rr = (a, b) => a + (b - a) * random();

export function buildBladeFx({ scene, lo = false }) {
  const NT = lo ? 120 : 260, NP = lo ? 300 : 960, U = { uT: { value: 0 }, uPx: { value: 1 } }; let now = 0;

  // ───────── 剑光带 ─────────
  const A = (g, n, a, k) => { const q = new THREE.BufferAttribute(a, k); q.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, q); return q; }, BS = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const add = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide, toneMapped: false, fog: false };
  const TM = new THREE.ShaderMaterial({ name: '剑光带', uniforms: U, ...add,
    vertexShader: `attribute vec4 aA; attribute vec3 aC; varying vec4 vA; varying vec3 vC; void main() { vA = aA; vC = aC; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    // aA＝[剑身上哪里（0 根 1 尖）, 几秒划过, 多久消失, 这一刀划到哪里（0 开头 1 结尾，-1 断开）]
    fragmentShader: `varying vec4 vA; varying vec3 vC; uniform float uT; void main() {
      if (vA.w < -0.01) discard; float t = (uT - vA.y) / max(vA.z, 0.01); if (t > 1.0) discard; float k = 1.0 - t, e = vA.x;
      float edge = smoothstep(0.62, 0.985, e) * smoothstep(1.0, 0.985, e), body = pow(max(e, 0.0), 2.2) * 0.34, cut = smoothstep(0.0, 0.06, vA.w); float hot = edge * k * k;
      float thin = smoothstep(t * 0.75, t * 0.75 + 0.22, e);   // 越旧越窄，最后只剩剑尖那一条
      vec3 c = vC * (body * k * k * thin + 0.95 * edge * k) + vec3(1.0) * hot * 0.55; gl_FragColor = vec4(c * cut, 0.0); }` });
  // 一人一条（三个人一起上场：同一条的话，两个人的剑光会连在一起）
  const mkTrail = () => {
  //   每一段：剑刃根部、剑尖、几秒的时候划过、多久消失、颜色
  const tp = new Float32Array(NT * 2 * 3), ta = new Float32Array(NT * 2 * 4), tc = new Float32Array(NT * 2 * 3), idx = new Uint16Array((NT - 1) * 6); for (let i = 0; i < NT - 1; i++) idx.set([i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2], i * 6); let head = 0;
  const tg = new THREE.BufferGeometry(), aP = A(tg, 'position', tp, 3), aA = A(tg, 'aA', ta, 4), aC = A(tg, 'aC', tc, 3); tg.setIndex(new THREE.BufferAttribute(idx, 1)); tg.boundingSphere = BS;
  const trail = new THREE.Mesh(tg, TM); trail.frustumCulled = false; trail.layers.set(1); trail.renderOrder = 30; trail.name = '剑光带'; scene.add(trail);
  const node = (b, q, t, life, w, c) => { const i = head * 2; tp.set([b.x, b.y, b.z, q.x, q.y, q.z], i * 3); ta.set([0, t, life, w, 1, t, life, w], i * 4); tc.set([c[0], c[1], c[2], c[0], c[1], c[2]], i * 3); head = (head + 1) % NT; for (const a of [aP, aA, aC]) a.needsUpdate = true; if (head === 0) { ta[3] = ta[7] = -1; } };
  let run = 0;   // 这一刀划了几段（头尾要淡）
  // 新的一刀：先断开，免得跟上一刀连成一片
  function cutTrail() { const z = { x: 0, y: -50, z: 0 }; node(z, z, -9, 0.01, -1, [0, 0, 0]); run = 0; }
  // list＝fightpose 的 ARC：[[根, 尖, 几秒前], …]（世界座标）
  function ribbon(list, color, life = 0.20) { for (const [b, q, ago] of list) { if (head >= NT - 1) { const z = { x: 0, y: -50, z: 0 }, last = [aP, tp]; void last; node(z, z, -9, 0.01, -1, [0, 0, 0]); cutSeam(b, q, color, life, ago); } run++; node(b, q, now - ago, life, min(1, run / 10), color); } }
  const cutSeam = (b, q, color, life, ago) => { node({ x: b.x, y: b.y, z: b.z }, { x: q.x, y: q.y, z: q.z }, now - ago, life, min(1, run / 10), color); };

  let until = -9; return { tg, trail, cutTrail, ribbon(list, color, life = 0.20) { until = now + life + 0.05; ribbon(list, color, life); }, tick() { trail.visible = now < until; }, clear() { for (let i = 0; i < NT * 2; i++) ta[i * 4 + 3] = -1; aA.needsUpdate = true; head = run = 0; until = -9; } }; };
  const TRS = [mkTrail(), mkTrail(), mkTrail()];

  // ───────── 小片 ─────────
  //   kind：0 火花（顺着飞的方向拉长）、1 闪一下的星光、2 刀痕（顺着一条线）、3 地上的警示圈、4 往上飘的光点、5 碎片（三角形）、6 地上扩散的光圈
  const q0 = new THREE.PlaneGeometry(2, 2), pg = new THREE.InstancedBufferGeometry(); pg.setAttribute('position', q0.attributes.position); pg.setIndex(q0.index); pg.instanceCount = NP; pg.boundingSphere = BS; const I = (n, k) => { const a = new Float32Array(NP * k), q = new THREE.InstancedBufferAttribute(a, k); q.setUsage(THREE.DynamicDrawUsage); pg.setAttribute(n, q); return [a, q]; };
  const [pP, qP] = I('iP', 4), [pV, qV] = I('iV', 4), [pS, qS] = I('iS', 4), [pC, qC] = I('iC', 4); let hp = 0; for (let i = 0; i < NP; i++) pP[i * 4 + 3] = -99;   // iP＝位置、几秒开始；iV＝速度（或线的方向）、哪一种；iS＝长、宽、多久、转；iC＝颜色、重力
  const PM = new THREE.ShaderMaterial({ name: '剑的火花', uniforms: U, ...add,
    vertexShader: `attribute vec4 iP, iV, iS, iC; uniform float uT; varying vec2 vQ; varying vec4 vC; varying float vK, vT, vR; void main() {
      float t = uT - iP.w, k = t / max(iS.z, 0.01), kind = iV.w; vQ = position.xy; vK = kind; vT = k; vC = iC; vR = iS.w; if (t < 0.0 || k >= 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
      vec3 p = iP.xyz, vel = iV.xyz; vec3 rt = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
      if (kind < 0.5 || (kind > 3.5 && kind < 5.5)) { float d = kind < 0.5 ? 3.2 : 1.4, e = (1.0 - exp(-d * t)) / d; p += vel * e; p.y -= 0.5 * iC.w * t * t; vel = vel * exp(-d * t); vel.y -= iC.w * t; }
      vec3 w; if (kind < 0.5 || (kind > 1.5 && kind < 2.5) || kind > 6.5) { vec3 ax = kind < 0.5 ? normalize(vel + vec3(1e-4)) : normalize(iV.xyz), toC = normalize(cameraPosition - p), sd = normalize(cross(ax, toC) + vec3(1e-5)); float L = kind < 0.5 ? iS.x * (0.35 + 0.12 * length(vel)) * (1.0 - k * 0.6) : kind > 6.5 ? iS.x : iS.x * (0.55 + 0.45 * min(1.0, k * 9.0)); w = p + ax * position.x * L + sd * position.y * iS.y * (kind < 0.5 ? 1.0 - k : kind > 6.5 ? 1.0 : 1.0 - 0.55 * k); }
      else if (kind > 2.5 && kind < 3.5 || kind > 5.5) { float g = kind > 5.5 ? mix(0.15, 1.0, 1.0 - pow(1.0 - k, 2.4)) : 1.0; w = p + vec3(position.x, 0.0, -position.y) * iS.x * g; }
      else { float a = iS.w + (kind > 4.5 ? t * (3.0 + 4.0 * fract(iS.w * 7.3)) : 0.0), c = cos(a), s = sin(a), z = kind < 1.5 ? 0.45 + 0.55 * (1.0 - pow(1.0 - min(1.0, k * 5.0), 2.0)) : kind > 4.5 ? 1.0 : 1.0 - 0.5 * k; vec2 o = mat2(c, s, -s, c) * position.xy * vec2(iS.x, iS.y) * z; if (kind > 4.5) o.x *= cos(t * (2.0 + 5.0 * fract(iS.w * 3.1)) + iS.w); w = p + rt * o.x + up * o.y; }
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `varying vec2 vQ; varying vec4 vC; varying float vK, vT, vR; void main() {
      vec2 q = vQ; float a = 0.0, h = 0.0, r = length(q), f = 1.0 - vT;
      if (vK < 0.5) { a = pow(max(0.0, 1.0 - abs(q.y)), 2.0) * smoothstep(-1.0, 0.55, q.x) * smoothstep(1.0, 0.85, q.x) * f * smoothstep(0.02, 0.16, vT); h = a * a * 0.6; }
      else if (vK < 1.5) { float s = 0.018 / (abs(q.x) + 0.018) * pow(max(0.0, 1.0 - abs(q.y)), 2.5) + 0.018 / (abs(q.y) + 0.018) * pow(max(0.0, 1.0 - abs(q.x)), 2.5); a = (s * 0.55 + pow(max(0.0, 1.0 - r), 3.0)) * f * f * smoothstep(1.0, 0.70, max(abs(q.x), abs(q.y))); h = a * a * 0.45; }
      else if (vK < 2.5) { float w = 1.0 - q.x * q.x, d = abs(q.y) / max(0.02, w); a = smoothstep(1.0, 0.2, d) * smoothstep(0.0, 0.25, w) * f; h = smoothstep(0.42, 0.0, d) * f * f; }
      else if (vK < 3.5) { if (r > 1.0) discard; float e = smoothstep(0.90, 0.955, r) * smoothstep(1.0, 0.975, r), g = vT, i = smoothstep(g, g - 0.03, r) * (0.10 + 0.30 * smoothstep(g - 0.35, g, r)), an = atan(q.y, q.x), tk = step(0.5, fract(an * 3.8197 + vT * 1.5)) * smoothstep(0.80, 0.83, r) * smoothstep(0.88, 0.85, r); float bl = 0.75 + 0.25 * sin(vT * vT * 60.0); a = (e * 0.9 + i + tk * 0.35) * smoothstep(0.0, 0.08, vT) * smoothstep(1.0, 0.94, vT) * bl; h = 0.0; }
      else if (vK < 4.5) { a = pow(max(0.0, 1.0 - r), 2.2) * smoothstep(0.0, 0.15, vT) * f; h = a * a * 0.5; }
      else if (vK < 5.5) { float d = max(-q.y * 0.9 - 0.42, max(q.x * 0.87 + q.y * 0.5, -q.x * 0.87 + q.y * 0.5) - 0.42); if (d > 0.0) discard; a = (0.22 + 0.95 * smoothstep(-0.11, 0.0, d)) * f * smoothstep(0.0, 0.05, vT); h = 0.35 * smoothstep(-0.05, 0.0, d) * f; }
      else if (vK > 6.5) { float d = abs(q.y), w = smoothstep(1.0, 0.80, abs(q.x)); a = (pow(max(0.0, 1.0 - d), 3.0) * 0.55 + smoothstep(0.26, 0.05, d) * 0.6) * w; h = smoothstep(0.20, 0.0, d) * w * 0.9; }
      else { if (r > 1.0) discard; float e = smoothstep(0.55, 0.96, r) * smoothstep(1.0, 0.96, r); a = e * f * f * 0.42; h = a * 0.16; }
      if (a < 0.002) discard; gl_FragColor = vec4(vC.rgb * a + vec3(1.0, 0.98, 0.94) * h * max(vC.r, max(vC.g, vC.b)) * 0.8, 0.0); }` });
  const bits = new THREE.Mesh(pg, PM); bits.frustumCulled = false; bits.layers.set(1); bits.renderOrder = 31; bits.name = '剑的火花'; scene.add(bits);
  const put = (kind, x, y, z, vx, vy, vz, len, wid, life, rot, c, g = 0, wait = 0) => { const i = hp * 4; pP.set([x, y, z, now + wait], i); pV.set([vx, vy, vz, kind], i); pS.set([len, wid, life, rot], i); pC.set([c[0], c[1], c[2], g], i); hp = (hp + 1) % NP; for (const q of [qP, qV, qS, qC]) q.needsUpdate = true; };

  const api = {
    U, cutTrail: (w = 0) => TRS[w].cutTrail(), ribbon: (list, color, life, w = 0) => TRS[w].ribbon(list, color, life), trail: TRS[0].trail, bits, mats: [TM, PM],   // w＝第几个人
    // 长光针：中心、方向、半长、半宽、几秒
    lance(x, y, z, dx, dy, dz, len, wid, sec, c) { const L = hypot(dx, dy, dz) || 1; put(2, x, y, z, dx / L, dy / L, dz / L, len, wid, sec, 0, c); },
    // 整把剑亮着：每一格补一条很短命的光（住两格多，慢的电脑也不会一闪一闪）
    sheath(x, y, z, dx, dy, dz, len, wid, c, dt) { put(7, x, y, z, dx, dy, dz, len, wid, max(0.03, dt * 1.02), 0, c); },
    // 光点往一个地方聚
    gather(x, y, z, r, c, sec) { const a = rr(0, TAU), e = rr(-1, 1), q = Math.sqrt(1 - e * e), X = cos(a) * q * r, Y = e * r, Z = sin(a) * q * r, k = 1.4 / (1 - Math.exp(-1.4 * sec)); put(4, x + X, y + Y, z + Z, -X * k, -Y * k, -Z * k, rr(0.03, 0.07), rr(0.03, 0.07), sec, 0, c); },
    // 刺中：顺着剑的方向炸开一把火花
    burst(x, y, z, dx, dy, dz, c, k = 1) { put(1, x, y, z, 0, 0, 0, 0.85 * k, 0.85 * k, 0.22, 0.4, c.map((v) => v * 0.5 + 0.1)); for (let i = 0; i < (lo ? 10 : 26); i++) { const s = rr(5, 17) * k * 0.7; put(0, x, y, z, dx * s + rr(-5, 5) * k, dy * s + rr(-3, 6) * k, dz * s + rr(-5, 5) * k, rr(0.12, 0.26), rr(0.018, 0.04), rr(0.25, 0.6), 0, (i % 4 ? c : [2.4, 2.0, 1.5]).map((v) => v * 0.75), 6); } },
    // 砍中：p＝哪里、d＝剑往哪里挥（世界方向）、col＝剑光的颜色、k＝多重（1 普通、2 很重）
    hit(p, d, col, k = 1) {
      const n = ceil((lo ? 7 : 15) * (0.6 + 0.6 * k)), L = hypot(d.x, d.y, d.z) || 1, ux = d.x / L, uy = d.y / L, uz = d.z / L; put(1, p.x, p.y, p.z, 0, 0, 0, 0.50 + 0.36 * k, 0.50 + 0.36 * k, 0.15 + 0.05 * k, rr(0, 0.6), col.map((v) => v * 0.42 + 0.16));
      for (let i = 0; i < n; i++) { const s = rr(4, 13) * (0.7 + 0.35 * k); put(0, p.x + rr(-0.1, 0.1), p.y + rr(-0.1, 0.1), p.z + rr(-0.1, 0.1), ux * s * rr(0.2, 1) + rr(-4, 4), uy * s * rr(0.2, 1) + rr(-1, 5), uz * s * rr(0.2, 1) + rr(-4, 4), rr(0.10, 0.22), rr(0.016, 0.034), rr(0.22, 0.55), 0, i % 3 ? [2.3, 1.0, 0.30] : col.map((v) => v * 1.1 + 0.2), 9); }
      // 王身上的刀痕：红色发亮的一条（SAO 里受伤就是这样，不流血）
      const m = 0.9 + 0.55 * k; put(2, p.x, p.y, p.z, ux, uy, uz, m, 0.075 + 0.025 * k, 0.75, 0, [2.0, 0.13, 0.18]); put(2, p.x, p.y, p.z, ux + rr(-0.3, 0.3), uy + rr(-0.3, 0.3), uz + rr(-0.3, 0.3), m * 0.55, 0.045, 0.6, 0, [1.5, 0.09, 0.14]);
      for (let i = 0; i < (lo ? 2 : 5); i++) put(5, p.x, p.y, p.z, rr(-2, 2), rr(0.5, 3.4), rr(-2, 2), rr(0.05, 0.12), rr(0.05, 0.12), rr(0.4, 0.9), rr(0, 6), [1.7, 0.18, 0.26], 1.5); },
    // 人被打到：红色的碎片＋一圈闪光
    hurt(p, k = 1) { put(1, p.x, p.y, p.z, 0, 0, 0, 0.35 + k * 0.3, 0.35 + k * 0.3, 0.18, 0.3, [2.0, 0.30, 0.32]); for (let i = 0; i < (lo ? 8 : 18); i++) put(i % 2 ? 5 : 0, p.x, p.y + rr(-0.3, 0.3), p.z, rr(-4, 4), rr(0, 5), rr(-4, 4), rr(0.05, 0.13), rr(0.03, 0.10), rr(0.35, 0.9), rr(0, 6), [3.0, 0.30, 0.42], 5); },
    // 地上的警示圈：sec 秒后会打到
    warn(x, z, r, sec, y = 0.06, c = [1.7, 0.42, 0.16]) { put(3, x, y, z, 0, 0, 0, r, r, sec, 0, c); },
    ring(x, y, z, r, sec, c) { put(6, x, y, z, 0, 0, 0, r, r, sec, 0, c); },
    glow(x, y, z, r, sec, c) { put(1, x, y, z, 0, 0, 0, r, r, sec, rr(0, 1), c); },
    // 往上飘的光点（回血、剑技聚气）
    motes(x, y, z, r, n, c, sec = 0.9, up = 1.6) { for (let i = 0; i < (lo ? n * 0.5 : n); i++) { const a = rr(0, TAU), d = r * Math.sqrt(random()); put(4, x + cos(a) * d, y + rr(0, 0.9), z + sin(a) * d, rr(-0.2, 0.2), rr(0.4, 1) * up, rr(-0.2, 0.2), rr(0.03, 0.08), rr(0.03, 0.08), sec * rr(0.6, 1.2), 0, c, 0, rr(0, 0.15)); } },
    // 碎成一片片的光（SAO 里没血的样子）：n 片，从 r 那么大的一团往外、往上飞
    // 王整只碎开：彩色玻璃片从身体（六成）和翅膀（四成）往外飞，飞得远、飘得久；越高的地方越晚裂
    fling(x, y, z, yaw) { const C9 = [[0.7, 1.7, 3.0], [1.6, 1.0, 2.9], [2.9, 0.9, 1.5], [2.8, 1.9, 0.7], [0.7, 2.4, 1.5]], cy = cos(yaw), sy = sin(yaw); for (let i = 0; i < (lo ? 130 : 400); i++) {
      const w = random() < 0.42, u = w ? (random() < 0.5 ? -1 : 1) * rr(8, 36) : rr(-7, 7), v = w ? rr(-6, 6) : rr(-14, 16), dx = cy * u + sy * v, dz = cy * v - sy * u, dy = w ? rr(1, 12) : rr(0, 24), a = Math.atan2(dz, dx) + rr(-0.7, 0.7), sp = rr(9, 44) * (random() < 0.25 ? 1.35 : 1), s = rr(0.35, 1.15) * (random() < 0.14 ? 1.9 : 1);
      put(5, x + dx, y + dy, z + dz, cos(a) * sp, rr(2, 27), sin(a) * sp, s, s * rr(0.7, 1.1), rr(2.0, 3.8), rr(0, 6), C9[Math.floor(random() * 5)].map((q) => q * rr(0.7, 1.35)), 0.9, dy / 24 * 0.8 + rr(0, 0.25)); } },
    shatter(x, y, z, r, h, n, c, big = 0.16) { for (let i = 0; i < (lo ? n * 0.5 : n); i++) { const a = rr(0, TAU), d = r * Math.sqrt(random()), s = big * rr(0.35, 1.25); put(5, x + cos(a) * d, y + h * random(), z + sin(a) * d, cos(a) * rr(0.3, 2.2) * (1 + r * 0.25), rr(0.4, 3.2) * (1 + r * 0.12), sin(a) * rr(0.3, 2.2) * (1 + r * 0.25), s, s, rr(0.9, 2.0), rr(0, 6), c.map((v) => v * rr(0.6, 1.3)), -0.5, rr(0, 0.18)); } },
    step(dt) { now += dt; U.uT.value = now; for (const q of TRS) q.tick(); }, get now() { return now; },
    clear() { for (let i = 0; i < NP; i++) pP[i * 4 + 3] = -99; qP.needsUpdate = true; for (const q of TRS) q.clear(); },
    dispose() { scene.remove(bits); for (const q of TRS) { scene.remove(q.trail); q.tg.dispose(); } pg.dispose(); TM.dispose(); PM.dispose(); },
  };
  return api;
}
