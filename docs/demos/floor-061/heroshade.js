// heroshade.js — 主角在地上的真影子（2026-12-25）
//   以前主角脚下只有一圈淡淡的圆影，旁边的路人却有长长的影子，看起来像浮着。太阳的影子图很大、只在需要时重画，会动的人画不进去 →
//   · 每一帧从太阳那边看过来，把主角（头发、大衣、剑都算）画成一张小小的剪影，再照太阳方向铺在地上；手脚怎么动影子就怎么动
//   · 离脚越远边越糊（真的影子就是这样）；已经在房子影子里的地方不会再叠一层；脚底另外压一点暗，像真的踩着
//   · 地毯贴着台阶、斜坡走；太阳很低的时候影子很长，画到 5 米慢慢淡掉
import * as THREE from 'three';

// 剪影用的省面编号表（2026-12-28）：点、骨架都照用原来那份，只是把同一根骨头上、很近的点并成同一点，挤成一条线的、重叠的三角形拿掉
//   剪影一格 5 毫米、铺到地上还会糊开，差一两公分看不出来。并多大一格由小往大试，到剩 `LOWN` 片以下为止
const LOWN = 9000, LOW = new WeakMap(), LOWP = [];
function lowOf(m) {
  const g = m.geometry; if (LOW.has(g)) return LOW.get(g); const p = g.attributes.position, n0 = (g.index ? g.index.count : p.count) / 3; if (n0 < LOWN) { LOW.set(g, null); return null; }
  const t0 = performance.now(), N = p.count, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, P = new Float32Array(N * 3), bone = new Uint16Array(N), v = new THREE.Vector3(), bx = new THREE.Box3();
  for (let i = 0; i < N; i++) { v.fromBufferAttribute(p, i); bx.expandByPoint(v); v.toArray(P, i * 3); if (si) { let w = -1; for (let k = 0; k < 4; k++) { const q = sw.getComponent(i, k); if (q > w) { w = q; bone[i] = si.getComponent(i, k); } } } }
  const H = Math.max(bx.max.x - bx.min.x, bx.max.y - bx.min.y, bx.max.z - bx.min.z), at = new Uint32Array(N); let I = null;
  const ix = g.index ? g.index.array : null, S = new Float32Array(N * 3), C = new Uint16Array(N), D = new Float32Array(N), Q = new Uint32Array(N);
  for (let c = H * 0.0075; c < H * 0.03; c *= 1.3) {
    const id = new Map(); let M = 0; S.fill(0); C.fill(0); D.fill(1e9);
    for (let i = 0; i < N; i++) { const o = i * 3, k = ((Math.round((P[o] - bx.min.x) / c) * 256 + Math.round((P[o + 1] - bx.min.y) / c)) * 256 + Math.round((P[o + 2] - bx.min.z) / c)) * 1024 + bone[i]; let q = id.get(k); if (q === undefined) id.set(k, (q = M++)); S[q * 3] += P[o]; S[q * 3 + 1] += P[o + 1]; S[q * 3 + 2] += P[o + 2]; C[q]++; at[i] = q; }
    for (let i = 0; i < N; i++) { const q = at[i], n = C[q], o = i * 3, x = P[o] - S[q * 3] / n, y = P[o + 1] - S[q * 3 + 1] / n, z = P[o + 2] - S[q * 3 + 2] / n, d = x * x + y * y + z * z; if (d < D[q]) { D[q] = d; Q[q] = i; } }   // 每一格用最靠中间的那个点代表
    const seen = new Set(); I = []; for (let t = 0; t < n0 * 3; t += 3) { let a = at[ix ? ix[t] : t], b = at[ix ? ix[t + 1] : t + 1], d = at[ix ? ix[t + 2] : t + 2], s; if (a === b || b === d || a === d) continue; if (a > b) { s = a; a = b; b = s; } if (b > d) { s = b; b = d; d = s; } if (a > b) { s = a; a = b; b = s; } const k = (a * M + b) * M + d; if (seen.has(k)) continue; seen.add(k); I.push(Q[a], Q[b], Q[d]); }
    if (I.length / 3 <= LOWN) break;
  }
  const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(N > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1)); o.boundingSphere = g.boundingSphere; o.boundingBox = g.boundingBox; if (Array.isArray(m.material)) o.addGroup(0, Infinity, 0);
  LOW.set(g, o); LOWP.push([Math.round(n0), Math.round(I.length / 3), +(performance.now() - t0).toFixed(1)]); return o;
}

export function buildHeroShade({ renderer, scene, root, sun, shadeK, half = false }) {
  const N = half ? 256 : 512, BOX = 1.3, SU = 18, SV = 8, WID = 2.5, NV = (SU + 1) * (SV + 1), LMAX = 5;
  const rt = new THREE.WebGLRenderTarget(N, N, { format: THREE.RedFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); rt.texture.name = 'heroShade';
  const cam = new THREE.OrthographicCamera(-BOX, BOX, BOX, -BOX, 0.1, 12); cam.layers.set(1);
  const S = new THREE.Scene(); S.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, fog: false, toneMapped: false }); S.children = [root];   // 只画主角（借用，不搬家）
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(NV * 3), fa = new Float32Array(NV), gy = new Float32Array(NV), id = []; geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('aF', new THREE.BufferAttribute(fa, 1).setUsage(THREE.DynamicDrawUsage));
  for (let i = 0; i < SU; i++) for (let j = 0; j < SV; j++) { const a = i * (SV + 1) + j, b = a + SV + 1; id.push(a, a + 1, b, b, a + 1, b + 1); } geo.setIndex(id);
  const U = { tS: { value: rt.texture }, uVP: { value: new THREE.Matrix4() }, uAt: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(1, 0, 0) }, uSK: { value: 0 }, uFw: { value: new THREE.Vector2(0, 1) }, uF1: { value: new THREE.Vector4() }, uF2: { value: new THREE.Vector4() }, uAll: { value: 1 } };
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide, fog: false, lights: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...U },
    vertexShader: /* glsl */`
      #include <common>
      #include <shadowmap_pars_vertex>
      attribute float aF; uniform mat4 uVP; varying vec3 vW; varying vec2 vS; varying float vF;
      void main() {
        vec3 transformed = position, objectNormal = vec3(0.0, 1.0, 0.0);
        #include <defaultnormal_vertex>
        vec4 worldPosition = vec4(position, 1.0); vW = position; vF = aF; vS = (uVP * worldPosition).xy * 0.5 + 0.5; vec4 mv = viewMatrix * worldPosition; gl_Position = projectionMatrix * mv;
        { float L = length(mv.xyz), b = min(0.06 + L * 0.0034, 0.3 * L); vec4 k = projectionMatrix * vec4(mv.xyz * (1.0 - b / L), 1.0); gl_Position.z = k.z / k.w * gl_Position.w; }
        ${THREE.ShaderChunk.shadowmap_vertex.split('shadowNormalBias').join('shadowNormalBias * 0.12')}
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <packing>
      #include <bsdfs>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      uniform sampler2D tS; uniform vec3 uAt, uDir; uniform vec2 uFw; uniform vec4 uF1, uF2; uniform float uSK, uAll; varying vec3 vW; varying vec2 vS; varying float vF;
      float foot(vec4 f) { vec2 d = vW.xz - f.xz, q = vec2(d.x * uFw.y - d.y * uFw.x, dot(d, uFw) - 0.055) * vec2(10.5, 6.2); return exp(-dot(q, q)) * smoothstep(0.30, 0.09, f.w); }
      void main() {
        vec2 o = vW.xz - uAt.xz; float d = max(0.0, dot(o, uDir.xy)), rd = (0.007 + 0.021 * min(d, 4.0)) / ${(2 * BOX).toFixed(2)}, lod = log2(max(1.0, rd * ${N.toFixed(1)} * 0.75)), s = 0.0;
        for (int i = 0; i < 10; i++) { float a = float(i) * 2.39996, r = sqrt((float(i) + 0.5) / 10.0); s += textureLod(tS, vS + vec2(cos(a), sin(a)) * r * rd, lod).r; } s *= 0.1; vec2 b = min(vS, 1.0 - vS); s *= step(0.0, min(b.x, b.y));
        float k = uSK * s * getShadowMask() * (1.0 - smoothstep(uDir.z * 0.55, uDir.z, d)), ao = 1.0 - (1.0 - 0.62 * max(foot(uF1), foot(uF2))) * (1.0 - 0.26 * exp(-dot(o, o) / 0.13)), al = (1.0 - (1.0 - k) * (1.0 - ao)) * vF * uAll;
        gl_FragColor = vec4(vec3(0.0016, 0.0022, 0.0040) * al, al);
      }` });
  const rug = new THREE.Mesh(geo, mat); rug.name = 'heroShade'; rug.frustumCulled = false; rug.receiveShadow = true; rug.layers.set(1); rug.renderOrder = 7; rug.visible = false; scene.add(rug);

  const L = new THREE.Vector3(), c = new THREE.Vector3(), cc = new THREE.Color(), v = new THREE.Vector3(); let lx = 1e9, lz = 0, ly = 0, ldx = 9, ldz = 9, k0 = -1, n = 0, ms = 0; const thin = [];
  // H＝现在的主角（bones 里要有 FootL、FootR）；y＝脚底多高
  function update({ x, y, z, heading, foot, groundAt, dt = 0.016, moving = true }) {
    const t0 = performance.now(); L.copy(sun.position).sub(sun.target.position).normalize(); const h = Math.hypot(L.x, L.z) || 1e-4, dx = -L.x / h, dz = -L.z / h, len = Math.min(LMAX, (2.05 * h) / Math.max(L.y, 0.05) + 0.45), want = shadeK(); k0 = k0 < 0 ? want : k0 + (want - k0) * Math.min(1, dt * 3);
    U.uSK.value = k0; U.uDir.value.set(dx, dz, len); U.uAt.value.set(x, y, z); U.uFw.value.set(Math.sin(heading), Math.cos(heading));
    for (const [b, u] of [[foot[0], U.uF1.value], [foot[1], U.uF2.value]]) if (b) { v.setFromMatrixPosition(b.matrixWorld); u.set(v.x, v.y, v.z, v.y - y); }
    // 地毯：人走动 3 厘米以上、太阳转了才重新量地面
    if (Math.hypot(x - lx, z - lz) > 0.03 || Math.abs(y - ly) > 0.02 || Math.abs(dx - ldx) + Math.abs(dz - ldz) > 0.01) {
      lx = x; lz = z; ly = y; ldx = dx; ldz = dz; for (let i = 0, q = 0; i <= SU; i++) { const u = i / SU, a = -0.75 + (len + 0.75) * u * (0.55 + 0.45 * u); for (let j = 0; j <= SV; j++, q++) { const s = (j / SV - 0.5) * WID, px = x + dx * a - dz * s, pz = z + dz * a + dx * s, g = groundAt(px, pz), off = Math.abs(g - y) > 0.6 + a * 0.6; pos[q * 3] = px; pos[q * 3 + 1] = gy[q] = off ? y : g; pos[q * 3 + 2] = pz; fa[q] = off || j === 0 || j === SV || i === 0 ? 0 : 1; } }
      // 台阶：格子比一级台阶还宽，中间会被台阶的角盖住 → 一高一低的地方取旁边最高的（平的斜坡不动，脚边 40 厘米也不动）
      const W1 = SV + 1; for (let i = 3, q; i < SU; i++) for (let j = 1; j < SV; j++) { q = i * W1 + j; const a = gy[q], b = gy[q - W1], d = gy[q + W1], e = gy[q - 1], f = gy[q + 1]; if (Math.abs(b + d - 2 * a) > 0.05 || Math.abs(e + f - 2 * a) > 0.05) pos[q * 3 + 1] = Math.min(a + 0.35, Math.max(a, b, d, e, f)); }
      geo.attributes.position.needsUpdate = geo.attributes.aF.needsUpdate = true;
    }
    if (moving || n++ % 3 === 0) {   // 站着不动时三帧画一次剪影就够
      c.set(x, y + 0.86, z); cam.position.copy(c).addScaledVector(L, 6); cam.up.set(0, 1, 0); cam.lookAt(c); cam.updateMatrixWorld(); U.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      const rt0 = renderer.getRenderTarget(), a0 = renderer.getClearAlpha(), sn = renderer.shadowMap.needsUpdate; renderer.getClearColor(cc); renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(rt); renderer.clear(); thin.length = 0; root.traverseVisible((m) => { if (!m.isMesh) return; if (!LOW.has(m.geometry)) { LOW.set(m.geometry, null); const q = m.geometry; setTimeout(() => { LOW.delete(q); lowOf(m); }, 60); } const g = LOW.get(m.geometry); if (g) { thin.push(m, m.geometry); m.geometry = g; } }); try { renderer.render(S, cam); } finally { for (let i = 0; i < thin.length; i += 2) thin[i].geometry = thin[i + 1]; } renderer.setRenderTarget(rt0); renderer.setClearColor(cc, a0); renderer.shadowMap.needsUpdate = sn;
    }
    rug.visible = true; ms = performance.now() - t0;
  }
  // 要换上另一份人物以前：剪影的省面表、画剪影的程式先备好，一格做一块（2026-12-30；不先备，换上去那一格会卡 0.3 秒）
  async function warm(o, next, pin) {
    const L1 = []; o.traverse((m) => { if (m.isMesh) L1.push(m); });
    for (const m of L1) { await next(); lowOf(m); const a = m.material, kids = m.children, rt0 = renderer.getRenderTarget(); let p; m.children = []; m.material = S.overrideMaterial; try { renderer.setRenderTarget(rt); p = renderer.compileAsync(m, cam, S); } finally { m.material = a; m.children = kids; renderer.setRenderTarget(rt0); } await p; if (pin) { await next(); pin(S.overrideMaterial); } }
  }
  return { update, warm, hide() { rug.visible = false; }, rug, rt, U, probe: () => ({ low: LOWP, on: rug.visible, k: +U.uSK.value.toFixed(3), len: +U.uDir.value.z.toFixed(2), ms: +ms.toFixed(2) }) };
}
