// petal.js — 王身上飞出来的花瓣、彩玻璃片、金叶（2026-12-27）
//   每一片是真的有形状的薄片，跟王的外壳用同一支着色器（kingskin.js），所以窗光、影子、倒影、雾全部一样，也不用另外编译；一片＝一根骨头，位置在这里算好、每一格传给显卡
//   电脑 640 片、手机 200 片（一片 8～12 个三角形）；没有东西在飞的时候整个不画
//   用法：const PT = buildPetals({ lair, U, uKT, palette, lo })；
//     PT.emit(几片, 'petal'|'glass'|'gold', (i) => ({ p: [x,y,z], v: [vx,vy,vz], s: 几倍大, life: 几秒, wait: 晚几秒 }))
//     PT.wind＝{ c: [x,y,z] 中心, spin: 绕着转多快（一秒几弧度）, lift: 往上托多快, pull: 往中心拉多快, out: 往外推多快 }
//     PT.hole(x, y, z, k)＝黑洞把它们吸走（k＝多强，0＝没有）；PT.step(几秒, 现在几秒)；PT.off()
import * as THREE from 'three';
import { KIND } from './hallkit.js';
import { skinVS, skinFS, swayGL } from './kingskin.js';
const { PI, sin, cos, min, max, hypot, random, sqrt, exp, floor } = Math, TAU = PI * 2, rr = (a, b) => a + (b - a) * random();

export function buildPetals({ lair, U, uniforms, lo = false }) {
  const NUM = lo ? { petal: 140, glass: 50, gold: 10 } : { petal: 400, glass: 200, gold: 40 }, N = NUM.petal + NUM.glass + NUM.gold, ROW = {}; { let a = 0; for (const k in NUM) { ROW[k] = [a, a + NUM[k]]; a += NUM[k]; } }
  // ───── 形状 ─────
  const P = [], Q = [], UV = [], K = [], T = [], W = [], I = []; let sd = 7; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  const vert = (p, n, uv, kind, tone, row, sway) => { P.push(...p); Q.push(...n); UV.push(...uv); K.push(kind, tone, 128, 0); T.push(row); W.push(row, 0, sway, 0); return P.length / 3 - 1; };
  for (let i = 0; i < N; i++) {
    const kind = i < ROW.petal[1] ? 'petal' : i < ROW.glass[1] ? 'glass' : 'gold';
    if (kind === 'glass') {   // 玻璃片：五、六边形，边歪歪的；每片从翅膀不同的地方来，颜色才不一样
      const m = 5 + floor(rnd() * 2), u0 = 2 + rnd() * 24, v0 = rnd() * 5, c = vert([0, 0, 0], [0, 0, 1], [u0, v0], KIND.pane, 60 + rnd() * 140, i, 0), r0 = 0.34 + rnd() * 0.30, a0 = rnd() * TAU, ring = [];
      for (let j = 0; j < m; j++) { const a = a0 + (j + 0.5 * (rnd() - 0.5)) / m * TAU, r = r0 * (0.7 + 0.5 * rnd()), x = cos(a) * r, y = sin(a) * r * 1.25; ring.push(vert([x, y, 0.02 * rnd()], [0, 0, 1], [u0 + x, v0 + y], KIND.pane, K[c * 4 + 1], i, 0)); } for (let j = 0; j < m; j++) I.push(c, ring[j], ring[(j + 1) % m]);
    } else {   // 花瓣：中间宽、两头窄、往里弯；金叶小一点
      const L = kind === 'gold' ? 0.36 + 0.2 * rnd() : 0.75 + 0.65 * rnd(), w0 = L * (0.24 + 0.16 * rnd()), cup = 0.30 + 0.35 * rnd(), t0 = kind === 'gold' ? 0 : rnd() < 0.62 ? 225 - rnd() * 30 : 60 + rnd() * 90, nv = 3, G = [], u0 = rnd() * 9, v0 = rnd() * 9;
      for (let j = 0; j <= nv; j++) for (let k = 0; k <= 2; k++) { const v = j / nv, u = k - 1, w = w0 * sin(PI * (0.10 + 0.86 * v)) ** 0.8, x = u * w, y = (v - 0.5) * L, z = cup * (u * u * w * 0.8 - (v - 0.5) ** 2 * L * 0.9), nx = -cup * 1.6 * u, ny = cup * 1.8 * (v - 0.5), l = hypot(nx, ny, 1); G.push(vert([x, y, z], [nx / l, ny / l, 1 / l], [u0 + x, v0 + y], kind === 'gold' ? KIND.gold : KIND.petal, kind === 'gold' ? 200 : max(0, min(255, t0 + (v - 0.5) * 60)), i, kind === 'gold' ? 0 : 0.05 + 0.05 * v)); }
      for (let j = 0; j < nv; j++) for (let k = 0; k < 2; k++) { const a = G[j * 3 + k], b = G[j * 3 + k + 1], c = G[j * 3 + k + 4], d = G[j * 3 + k + 3]; I.push(a, b, c, a, c, d); }
    }
  }
  const n = P.length / 3, g = new THREE.BufferGeometry(), at = (k, a, m, nz = false) => g.setAttribute(k, new THREE.BufferAttribute(a, m, nz)), N8 = new Int8Array(n * 4); for (let v = 0; v < n; v++) for (let c = 0; c < 3; c++) N8[v * 4 + c] = Math.round(max(-1, min(1, Q[v * 3 + c])) * 127);
  at('position', Float32Array.from(P), 3); at('normal', N8, 4, true); at('uv', Float32Array.from(UV), 2); at('aL', new Uint16Array(n * 2), 2, true); at('aK', Uint8Array.from(K.map((x) => Math.round(x))), 4, true); { const q = Float32Array.from(P); for (let v = 1; v < q.length; v += 3) q[v] += 160; at('aQ', q, 3); } at('aT', Float32Array.from(T), 1); at('aW', Float32Array.from(W), 4);
  // 一批一批画：编号照「哪一片」排，正在飞的都换到前面来，只画那么多
  g.setIndex(new THREE.BufferAttribute(n > 65535 ? Uint32Array.from(I) : Uint16Array.from(I), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  const tex = () => { const a = new Float32Array(N * 12), t = new THREE.DataTexture(a, 3, N, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return [a, t]; }, [BM, tBM] = tex(), [BN, tBN] = tex(), uKT = { value: new THREE.Vector2() };
  const V4 = (...a) => ({ value: new THREE.Vector4(...a) }), mesh = lair.cutMesh(g, skinVS, { ...uniforms, tBM: { value: tBM }, uKT, uLit: V4(0, 0, 0, 0), uFx: V4(0, 0, 32, 0), uMo: V4(0, 0, 0, 0), uSkin: V4(1, 1.6, 0.30, 0), uKX: V4(0, 0, 0, 0), uKG: V4(0, 0, 0, 0), uKY: U.uKY, uKS: V4(0, 0, 0, 0), uKF: U.uKF }); mesh.name = '王的花瓣'; { const m = mesh.material; m.fragmentShader = skinFS(m.fragmentShader); m.needsUpdate = true; } mesh.visible = false; mesh.frustumCulled = false;
  // 拼图（tsr.js）要知道上一格在哪
  let flow = null; const wire = (host) => { if (!host || !host.isMesh) return; const m = new THREE.ShaderMaterial({ uniforms: { tBM: { value: tBM }, tBN: { value: tBN }, uKT }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
    vertexShader: `attribute float aT; uniform highp sampler2D tBM, tBN; uniform mat4 uB; varying vec4 vA, vB; vec4 at(highp sampler2D t, vec4 p) { int i = int(aT + 0.5); return vec4(dot(texelFetch(t, ivec2(0, i), 0), p), dot(texelFetch(t, ivec2(1, i), 0), p), dot(texelFetch(t, ivec2(2, i), 0), p), 1.0); }
void main() { vA = projectionMatrix * viewMatrix * at(tBM, vec4(position, 1.0)); vB = uB * at(tBN, vec4(position, 1.0)); gl_Position = vA; }`,
    fragmentShader: `uniform highp sampler2D tD; uniform vec2 uN, uJ; uniform vec4 uS; varying vec4 vA, vB;
void main() { float z = texelFetch(tD, ivec2(gl_FragCoord.xy), 0).r, d = 2.0 * uN.x * uN.y / (uN.y + uN.x - (z * 2.0 - 1.0) * (uN.y - uN.x)); if (vA.w > d * 1.004 + 0.02) discard; gl_FragColor = vec4(vB.xy / max(vB.w, 1e-3) * 0.5 + 0.5 - (gl_FragCoord.xy - uJ) * uS.zw, vA.w * 0.996, max(vB.w, 1e-3)); }` }); m.name = '拼圖 花瓣上一格在哪'; const o = new THREE.Mesh(g, m); o.name = m.name; o.frustumCulled = false; o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; o.visible = false; host.add(o); flow = () => { const u = host.material.uniforms; for (const q of ['tD', 'uN', 'uB', 'uJ', 'uS']) if (u[q]) m.uniforms[q] = u[q]; o.visible = mesh.visible && Boolean(u.tD && u.uB && u.uS); }; };
  // ───── 每一片现在在哪 ─────
  const S = Array.from({ length: N }, () => ({ on: false, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, ax: 0, ay: 1, az: 0, a: 0, w: 0, s: 1, t: 0, life: 1, ph: 0, wet: false })), next = {}; for (const k in ROW) next[k] = ROW[k][0];
  const wind = { c: [0, 6, 0], spin: 0, lift: 0, pull: 0, out: 0 }, H = [0, 0, 0, 0]; let live = 0, last = 0;
  const put = (i, q) => { const o = i * 12, e = lair.eye, k = q.on && q.t > 0 ? q.s * min(1, q.t * 5) * min(1, max(0, (q.life - q.t) * 1.6)) * (e ? min(1, max(0, (hypot(q.x - e.x, q.y - e.y, q.z - e.z) - 5) / 7)) : 1) : 0;   /* 离镜头太近的缩小：不挡视线 */ if (k <= 0) { for (let j = 0; j < 12; j++) BM[o + j] = 0; BM[o + 7] = -50; return; } const c = cos(q.a), s = sin(q.a), t = 1 - c, { ax: x, ay: y, az: z } = q; BM[o] = (t * x * x + c) * k; BM[o + 1] = (t * x * y - s * z) * k; BM[o + 2] = (t * x * z + s * y) * k; BM[o + 3] = q.x; BM[o + 4] = (t * x * y + s * z) * k; BM[o + 5] = (t * y * y + c) * k; BM[o + 6] = (t * y * z - s * x) * k; BM[o + 7] = q.y; BM[o + 8] = (t * x * z - s * y) * k; BM[o + 9] = (t * y * z + s * x) * k; BM[o + 10] = (t * z * z + c) * k; BM[o + 11] = q.z; };
  S.forEach((q, i) => put(i, q)); BN.set(BM);
  return {
    mesh, wind, N, tris: I.length / 3, wire, get live() { return live; },
    emit(m, kind, fn) { if (lo) m = Math.ceil(m * 0.35); const [a, b] = ROW[kind]; for (let i = 0; i < m; i++) { const r = fn(i); if (!r) continue; let j = next[kind]; for (let c = 0; c < 24 && S[j].on; c++) j = j + 1 >= b ? a : j + 1; next[kind] = j + 1 >= b ? a : j + 1; const q = S[j], l = r.v || [0, 0, 0], u = rr(-1, 1), w = rr(0, TAU), e = sqrt(1 - u * u); Object.assign(q, { on: true, x: r.p[0], y: r.p[1], z: r.p[2], vx: l[0], vy: l[1], vz: l[2], ax: e * cos(w), ay: u, az: e * sin(w), a: rr(0, TAU), w: rr(-1, 1) * (kind === 'glass' ? 7 : 4.5), s: r.s || 1, t: -(r.wait || 0), life: r.life || 3, ph: rr(0, TAU), wet: false, k: kind }); } mesh.visible = true; live = max(live, 1); },
    // 一阵风：往 yaw 吹、一秒几米；只吹得到 c 旁边 r 米里的
    blow(yaw, v, c, r) { for (const q of S) if (q.on && hypot(q.x - c[0], q.z - c[2]) < r) { const k = v * rr(0.6, 1.1); q.vx += sin(yaw) * k; q.vz += cos(yaw) * k; q.vy += v * rr(0.05, 0.28); q.wet = false; q.y = max(q.y, 0.45); } },
    hole(x, y, z, k) { H[0] = x; H[1] = y; H[2] = z; H[3] = k; },
    step(dt, t) {
      if (flow) flow(); if (!live) { if (mesh.visible) { mesh.visible = false; if (flow) flow(); } last = t; return; } uKT.value.set(t, last); last = t; BN.set(BM); tBN.needsUpdate = true; let n9 = 0; const { c, spin, lift, pull, out } = wind;
      for (let i = 0; i < N; i++) { const q = S[i]; if (!q.on) continue; q.t += dt; if (q.t >= q.life) { q.on = false; put(i, q); continue; } n9++; if (q.t <= 0) continue;
        const gl = q.k === 'glass', dx = q.x - c[0], dy = q.y - c[1], dz = q.z - c[2], d = hypot(dx, dz) || 1, d3 = hypot(dx, dy, dz) || 1, fl = q.t * 2.3 + q.ph;
        // 气往哪边流：绕着中心转、往上托、往里拉或往外推，再加自己飘来飘去
        const near = 1 / (1 + (d / 26) ** 2), wx = (-dz / d) * spin * min(d, 24) * near + (dx / d3) * (out - pull) * near + 1.3 * sin(fl), wz = (dx / d) * spin * min(d, 24) * near + (dz / d3) * (out - pull) * near + 1.3 * cos(fl * 0.83), wy = lift * near - (gl ? 5.5 : 1.7) + 0.6 * sin(fl * 1.7), k = 1 - exp(-dt * (gl ? 0.9 : 1.9));
        q.vx += (wx - q.vx) * k; q.vz += (wz - q.vz) * k; q.vy += (wy - q.vy) * k; if (H[3] > 0) { const hx = H[0] - q.x, hy = H[1] - q.y, hz = H[2] - q.z, l = hypot(hx, hy, hz) || 1, f = H[3] * 260 / (6 + l) * dt; q.vx += (hx / l) * f * 3 - (hz / l) * f * 1.6; q.vy += (hy / l) * f * 3; q.vz += (hz / l) * f * 3 + (hx / l) * f * 1.6; if (l < 3.5) { q.on = false; put(i, q); continue; } }
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.a += q.w * dt * (q.wet ? 0 : 1);
        if (q.y < 0.10 && H[3] <= 0) { if (!q.wet) { q.wet = true; q.ax = cos(q.ph); q.ay = 0; q.az = sin(q.ph); q.a = PI / 2 + rr(-0.16, 0.16); if (gl) q.life = min(q.life, q.t + 1.0); } q.y = gl ? 0.10 - 0.25 * max(0, q.t + 1 - q.life) : 0.10 + 0.03 * sin(t * 1.4 + q.ph); q.vy = 0; q.vx *= 1 - min(1, dt * 1.6); q.vz *= 1 - min(1, dt * 1.6); } else if (q.y > 0.4) q.wet = false;
        put(i, q); }
      live = n9; tBM.needsUpdate = true; if (!n9) { mesh.visible = false; if (flow) flow(); }
    },
    off() { for (const [i, q] of S.entries()) { q.on = false; put(i, q); } H[3] = 0; Object.assign(wind, { spin: 0, lift: 0, pull: 0, out: 0 }); live = 0; mesh.visible = false; tBM.needsUpdate = true; if (flow) flow(); },
  };
}
export const _sway = swayGL;
