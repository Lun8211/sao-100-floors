// 圓盤水面：峽灣與海灣（隨潮位升降）、河流與瀑布（沿河床的帶狀網格）。
// ai_assisted: true · human_reviewed: false
import * as THREE from 'three';
import { field, fieldHeight, FIELD_N as N, CELL, DISC_R, CORE_R } from './field.js';
import { FIELD_GLSL } from './terrain.js';
import { applyAir } from './air.js';
import { createCataracts, isFall } from './cataract.js';
/** 可平鋪的海浪法線＋高度：整數週期的方向波疊加 */
export function waveTexture(S = 256, seed = 7) {
  let s = seed; const R = () => (s = (s * 48271) % 2147483647) / 2147483647, W = []; for (let i = 0; i < 44; i++) { const k = 2 + 26 * R() ** 1.6, a = (R() - 0.5) * 2.3; W.push([Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), R() * 6.283, 1 / k ** 1.15]); }
  const h = new Float32Array(S * S), T = Math.PI * 2 / S; for (const [kx, ky, p, A] of W) for (let j = 0, q = 0; j < S; j++) for (let i = 0; i < S; i++, q++) { const v = Math.sin((kx * i + ky * j) * T + p); h[q] += A * (v > 0 ? v * v : v * 0.6); }
  const d = new Uint8Array(S * S * 4); let lo = 1e9, hi = -1e9; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let j = 0, q = 0; j < S; j++) for (let i = 0; i < S; i++, q++) { const x = (h[j * S + (i + 1) % S] - h[j * S + (i + S - 1) % S]) * 2.2, y = (h[((j + 1) % S) * S + i] - h[((j + S - 1) % S) * S + i]) * 2.2, l = 1 / Math.hypot(x, y, 1); d[q * 4] = (-x * l * 0.5 + 0.5) * 255; d[q * 4 + 1] = (-y * l * 0.5 + 0.5) * 255; d[q * 4 + 2] = (h[q] - lo) / (hi - lo) * 255; d[q * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
function coarseHeight() { const M = 512, k = 4, N = 2048, d = new Uint16Array(M * M), H = field.H; for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { let m = -99; for (let b = 1; b < k; b += 2) for (let a = 1; a < k; a += 2) m = Math.max(m, H[(j * k + b) * N + i * k + a]); d[j * M + i] = THREE.DataUtils.toHalfFloat(m); } const t = new THREE.DataTexture(d, M, M, THREE.RedFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
export class DiscWater {
  constructor(kitU, tex) {
    this.u = { uWv: { value: waveTexture() }, uHc: { value: coarseHeight() }, uH: { value: tex.ht }, uNt: { value: tex.nt }, uCt: { value: tex.ct }, uTide: kitU.uTide, uTime: kitU.uTime, uDeep: { value: new THREE.Color(0.010, 0.036, 0.040) }, uShal: { value: new THREE.Color(0.060, 0.112, 0.100) }, uCliffRef: { value: new THREE.Color(0.16, 0.15, 0.135) }, uSkyK: { value: 1.7 }, uFoamK: { value: 1 } };
    this.group = new THREE.Group(); this.group.name = 'disc-water'; const R = [0]; for (let i = 0, r = 6; r < 8700; i++) { R.push(r); r *= 1.16; } R.push(8700); const A = 72, p = [], ix = []; R.forEach((r) => { for (let a = 0; a < A; a++) p.push(Math.cos(a / A * 6.28318) * r, 0, Math.sin(a / A * 6.28318) * r); }); for (let i = 0; i < R.length - 1; i++) for (let a = 0; a < A; a++) { const q = i * A + a, w = i * A + (a + 1) % A; ix.push(q, w, q + A, w, w + A, q + A); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(ix);
    this.sea = new THREE.Mesh(g, this.material(false)); this.sea.frustumCulled = false; this.sea.renderOrder = 2.5; this.sea.receiveShadow = true; this.group.add(this.sea); this.rivers();
  }
  material(river) {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.09, metalness: 0, transparent: true, depthWrite: false }); m.name = river ? 'disc-river' : 'disc-sea';
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u); applyAir(s, 'vP');
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vP; ${river ? 'attribute vec4 aFlow; varying vec4 vFlow;' : 'uniform float uTide; uniform highp sampler2D uH;'}`)
        .replace('#include <project_vertex>', river
          ? `vFlow = aFlow; vP = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>`
          : /* glsl */`vP = (modelMatrix * vec4(transformed, 1.0)).xyz;
            float _wr = length(vP.xz);
            if (_wr > ${DISC_R.toFixed(1)}) { vP.xz *= ${DISC_R.toFixed(1)} / _wr; _wr = ${DISC_R.toFixed(1)}; }
            ivec2 _hi = ivec2(clamp((vP.xz + ${DISC_R.toFixed(1)}) / ${CELL.toFixed(8)}, 0.0, ${(N - 1).toFixed(1)}));
            float _hMin = min(texelFetch(uH, _hi, 0).r,
              min(min(texelFetch(uH, min(_hi + ivec2(6, 0), ivec2(${N - 1})), 0).r, texelFetch(uH, max(_hi - ivec2(6, 0), ivec2(0)), 0).r),
                  min(texelFetch(uH, min(_hi + ivec2(0, 6), ivec2(${N - 1})), 0).r, texelFetch(uH, max(_hi - ivec2(0, 6), ivec2(0)), 0).r)));
            float _drySink = 30.0 * smoothstep(uTide + 3.0, uTide + 8.0, _hMin);
            float _coreSink = 40.0 * (1.0 - smoothstep(${(CORE_R - 120).toFixed(1)}, ${(CORE_R - 102).toFixed(1)}, _wr));
            vP.y = uTide - max(_drySink, _coreSink);
            transformed = vP - modelMatrix[3].xyz;
            #include <project_vertex>`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
        varying vec3 vP; ${river ? 'varying vec4 vFlow;' : ''} uniform sampler2D uWv, uHc; uniform float uTide, uTime, uFoamK, uSkyK; uniform vec3 uDeep, uShal, uCliffRef; ${FIELD_GLSL}
        vec3 wN; float wF, wR, wD; float hc(vec2 w) { return texture(uHc, discUv(w)).r; }`)
        .replace('#include <map_fragment>', river ? /* glsl */`{
          float st = clamp(vFlow.z, 0.0, 1.0); vec2 f = vec2(vFlow.x * 0.22, vFlow.y * 0.10 - uTime * mix(0.22, 0.75, st)); vec4 a = texture(uWv, f * vec2(1.0, mix(1.0, 0.25, st))), b = texture(uWv, f * 2.3 + 0.37); vec2 q = (a.rg + b.rg - 1.0) * 0.75; wN = normalize(vec3(q.x, 1.0, q.y)); float e = 1.0 - abs(vFlow.x) ; float edge = smoothstep(0.0, 0.35, e);
          wF = clamp(smoothstep(0.35, 0.9, st + (a.b + b.b - 1.0) * 0.8) + (1.0 - smoothstep(0.0, 0.45, e)) * smoothstep(0.45, 0.75, a.b) * 0.8 + smoothstep(0.72, 0.9, a.b) * 0.35, 0.0, 1.0); vec3 c = mix(uShal, uDeep, smoothstep(0.2, 1.0, e) * 0.7);
          gFall = smoothstep(0.35, 0.9, st);
          diffuseColor = vec4(mix(c, mix(vec3(0.80, 0.84, 0.85), vec3(0.46, 0.51, 0.52), gFall), wF * mix(1.0, 0.25 + 0.75 * smoothstep(0.35, 0.65, a.b * 0.6 + b.b * 0.4), gFall)), mix(0.72, 0.95, max(wF, st)) * edge * vFlow.w); wR = mix(0.12, 0.7, max(wF, gFall * 0.6)); }` : /* glsl */`{
          vec2 w = vP.xz; float r2 = dot(w, w); if (r2 < ${((CORE_R - 96) ** 2).toFixed(1)} || r2 > ${((DISC_R - 1) ** 2).toFixed(1)}) discard; float dist = distance(cameraPosition, vP), H = discH(w); wD = uTide - H; if (wD < -0.05) discard;
          vec2 q = (texture(uWv, w * 0.061 + vec2(uTime * 0.018, uTime * 0.009)).rg - 0.5) * 0.9 + (texture(uWv, w.yx * 0.023 - vec2(uTime * 0.008, -uTime * 0.011)).rg - 0.5) * 1.1; q += (texture(uWv, w * 0.27 + uTime * 0.05).rg - 0.5) * 0.8 * (1.0 - smoothstep(20.0, 160.0, dist)); vec4 big = texture(uWv, w * 0.0043 + uTime * 0.0012); q += (big.rg - 0.5) * 0.5; float calm = smoothstep(0.0, 1.2, wD); q *= mix(0.25, 1.0, calm) * mix(1.0, 0.35, smoothstep(500.0, 3500.0, dist)); wN = normalize(vec3(q.x * 0.55, 1.0, q.y * 0.55));
          vec3 c = mix(uShal, uDeep, 1.0 - exp(-wD * 0.42)); c *= 0.85 + 0.3 * big.b;
          float n = texture(uWv, w * 0.047 + uTime * 0.012).b, n1 = texture(uWv, w * 0.19 - uTime * 0.02).b; float band = sin(wD * 5.2 - uTime * 1.1 + n * 7.0) * 0.5 + 0.5; float shore = (1.0 - smoothstep(0.0, 1.1, wD)) * smoothstep(0.30, 0.75, band * 0.5 + n1 * 0.6);
          float cl = 0.0; for (int i = 0; i < 4; i++) { float a = float(i) * 1.5708 + 0.4; cl = max(cl, smoothstep(1.0, 9.0, hc(w + vec2(cos(a), sin(a)) * 9.0) - uTide)); } cl *= smoothstep(0.60, 0.92, n * 0.55 + n1 * 0.55); float cap = smoothstep(0.62, 0.86, texture(uWv, vec2(dot(w, vec2(0.021, 0.013)), dot(w, vec2(-0.052, 0.083))) - uTime * 0.015).b * 0.5 + big.b * 0.45) * calm * (1.0 - smoothstep(60.0, 420.0, dist)) * 0.09; wF = clamp((shore * 0.85 + cl * 0.55 + cap) * uFoamK, 0.0, 0.92) * (1.0 - smoothstep(900.0, 2600.0, dist) * 0.6);
          diffuseColor = vec4(mix(c, vec3(0.78, 0.82, 0.83), wF), clamp(max(1.0 - exp(-max(wD, 0.0) * 1.9), wF) , 0.0, 1.0)); wR = mix(0.10 + 0.14 * smoothstep(100.0, 2500.0, dist), 0.65, wF);
          // 反射向量沿高度場前進，遇到山崖時以岩色遮住天空反射
          vec3 V = normalize(vP - cameraPosition), Rv = reflect(V, normalize(vec3(wN.x * 0.22, 1.0, wN.z * 0.22))); float occ = 0.0, stp = 9.0; vec3 pp = vP; for (int i = 0; i < 7; i++) { pp += Rv * stp; stp *= 1.75; occ = max(occ, smoothstep(-12.0, 34.0, hc(pp.xz) - pp.y) * (1.0 - 0.13 * float(i))); } gOcc = occ * (1.0 - wF); gIn = smoothstep(${(CORE_R - 94).toFixed(1)}, ${(CORE_R - 12).toFixed(1)}, sqrt(r2) + (big.b - 0.5) * 46.0 * (1.0 - smoothstep(${(CORE_R - 20).toFixed(1)}, ${(CORE_R - 6).toFixed(1)}, sqrt(r2)))); if (r2 > ${((CORE_R - 6) ** 2).toFixed(1)}) gIn = 1.0; }`) // 往核心灣內延伸約 90 公尺淡入，與核心水面自然相接 // 越遠的山崖倒影越淡
        // 水面只映天空：環境貼圖低仰角是實景草丘，取樣時整段跳過，海面才不會泛黃綠
        .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace('reflectVec = inverseTransformDirection( reflectVec, viewMatrix );', 'reflectVec = inverseTransformDirection( reflectVec, viewMatrix ); reflectVec.y = 0.34 + 0.66 * abs( reflectVec.y ); reflectVec = normalize( reflectVec );').replace('return envMapColor.rgb * envMapIntensity;', 'return envMapColor.rgb * envMapIntensity / ( 1.0 + max( envMapColor.r, max( envMapColor.g, envMapColor.b ) ) * uSkyK );'))
        .replace('vec3 wN;', 'float gOcc = 0.0, gIn = 1.0, gFall = 0.0; vec3 wN;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = wR;').replace('#include <normal_fragment_maps>', river ? 'normal = normalize(normal + (viewMatrix * vec4(wN.x, 0.0, wN.z, 0.0)).xyz * 0.6);' : 'normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n{ float fr = 0.03 + 0.97 * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 5.0); vec3 rc = uCliffRef * (irradiance + 0.35); reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, rc * fr * 0.55, gOcc * 0.88); reflectedLight.directSpecular *= (1.0 - gOcc * 0.8) * (1.0 - gFall * 0.95); reflectedLight.indirectSpecular *= 1.0 - gFall * 0.9; fr *= 1.0 - gFall; diffuseColor.a = max(diffuseColor.a, fr * ${river ? 'diffuseColor.a' : 'smoothstep(0.0, 0.25, wD)'}); diffuseColor.a *= gIn; }`);
    };
    m.customProgramCacheKey = () => `f015-disc-water11-${river ? 1 : 0}`; return m;
  }
  rivers() {
    const P = [], F = [], I = []; this.falls = [];
    for (const r of Object.values(field.meta.rivers)) {
      const c = []; for (let i = 0; i < r.p.length - 1; i++) { const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 3)); for (let k = 0; k < n; k++) { const t = k / n; c.push([ax + (bx - ax) * t, az + (bz - az) * t, r.w[i] + (r.w[i + 1] - r.w[i]) * t]); } }
      let y = 1e9, s = 0, base = P.length / 3, cnt = 0; const steep = []; const ys = c.map(([x, z]) => (y = Math.min(y, fieldHeight(x, z) + 0.55)));
      for (let i = 0; i < c.length; i++) {
        const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, st = (ys[Math.max(0, i - 1)] - ys[Math.min(c.length - 1, i + 1)]) / l; if (ys[i] < 0.4) break; if (i) s += Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1], ys[i] - ys[i - 1]);
        const w = c[i][2] * 1.12, k = Math.min(1, Math.max(0, (st - 0.10) * 1.6)), o = Math.min(3.2, Math.max(0, st - 0.4) * 2.4); for (const q of [-1, -0.5, 0, 0.5, 1]) { P.push(c[i][0] + nx * w * q + dx / l * o, ys[i] + (k > 0.5 ? 0.35 * (1 - q * q) : 0), c[i][1] + nz * w * q + dz / l * o); F.push(q, s, k, 1); }
steep.push(st > 0.3); cnt++;
      }
      // 連續陡降（中間容許兩格小平台）合成同一道瀑布；整段不夠陡的是急流，留給河面自己畫
      for (let i = 0; i < cnt; i++) if (steep[i]) {
        let e = i; for (let k = i; k < cnt && k <= e + 3; k++) if (steep[k]) e = k;
        const a = Math.max(0, i - 1), b = Math.min(cnt - 1, e + 1);
        if (isFall(ys[a] - ys[b], Math.hypot(c[b][0] - c[a][0], c[b][1] - c[a][1]))) this.falls.push({ x: c[a][0], z: c[a][1], y0: ys[a], x1: c[b][0], z1: c[b][1], y1: ys[b], w: c[a][2], i0: base + a * 5, i1: base + b * 5 });
        i = e;
      }
      for (let i = 0; i < cnt - 1; i++) for (let k = 0; k < 4; k++) { const a = base + i * 5 + k; I.push(a, a + 1, a + 5, a + 1, a + 6, a + 5); }
    }
    for (const f of this.falls) for (let i = f.i0 + 5; i < f.i1; i++) F[i * 4 + 3] = 0; // 落水段改由 cataract.js 畫
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(F, 4)); g.setIndex(I); g.computeVertexNormals(); const nr = g.attributes.normal; let up = 0; for (let i = 0; i < nr.count; i++) up += nr.getY(i); if (up < 0) { for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } g.setIndex(I); g.computeVertexNormals(); }
    const m = this.material(true); m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; this.river = new THREE.Mesh(g, m); this.river.renderOrder = 1; this.river.receiveShadow = true; this.group.add(this.river); this.cataracts = createCataracts(this.falls, this.u); this.group.add(this.cataracts);
  }
  update(camera) { const p = camera.position; this.sea.position.set(Math.round(p.x / 8) * 8, 0, Math.round(p.z / 8) * 8); }
}
