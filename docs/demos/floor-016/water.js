// 沼澤水面。四件事疊在一起：
//   1. 平面倒影：每格以鏡像鏡頭、低面數版本重畫一次場景（合批後只多約二十次繪製），樹牆、燈火與船都有真的倒影。
//   2. 混濁：用上一格的深度算出視線穿過多少水，木樁、鱷魚、船底會隨深度慢慢隱沒，貼水處有一圈水痕。
//   3. 漣漪：主角周圍 56 公尺是一張 320 格的波動方程模擬，涉水、划槳、浮標、鱷魚都往裡面丟水花，船尾會自然拉出 V 字浪。
//   4. 浮萍、雨點與岸邊。流暢畫質不畫倒影，改用天光與樹影的近似。
// ai_assisted: true，human_reviewed: false。
import * as THREE from 'three';
import { stats } from './batch.js';
import { noise } from './surface.js';

const U = v => ({ value: v }), SPAN = 56, GRID = 320, DROPS = 14;
const FULL = 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';

/** 細碎的水紋法線：八組不同方向的波疊起來，可無縫拼接 */
function rippleNormal() {
  const N = 256, H = new Float32Array(N * N), T = Math.PI * 2 / N, waves = [[3, 2, .9], [-2, 5, .7], [6, -3, .5], [7, 8, .32], [-11, 6, .24], [13, -9, .18], [5, 17, .14], [-19, -4, .1], [23, 15, .07], [-14, 27, .06]], D = new Uint8Array(N * N * 4);
  const sx = waves.map(([a]) => Float32Array.from({ length: N }, (_, x) => x * a * T)), sy = waves.map(([, b]) => Float32Array.from({ length: N }, (_, y) => y * b * T)); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let h = 0; for (let i = 0; i < waves.length; i++) h += Math.sin(sx[i][x] + sy[i][y] + i * 1.7) * waves[i][2]; H[y * N + x] = h; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N], dz = H[(y + 1) % N * N + x] - H[(y + N - 1) % N * N + x], i = (y * N + x) * 4, l = Math.hypot(dx, dz, 1); D[i] = 128 - dx / l * 127; D[i + 1] = 128 - dz / l * 127; D[i + 2] = 128 + 127 / l; D[i + 3] = 255; }
  const t = new THREE.DataTexture(D, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

export function createWater(renderer, scene, land, { size = 760 } = {}) {
  const half = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
  // ── 漣漪模擬：R 目前高度、G 前一步高度 ──
  let simA = new THREE.WebGLRenderTarget(GRID, GRID, { type: THREE.HalfFloatType, depthBuffer: false }), simB = simA.clone(), acc = 0; const org = new THREE.Vector2(), last = new THREE.Vector2(), queue = [], cell = SPAN / GRID;
  const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); quad.frustumCulled = false; const cam2 = new THREE.Camera();
  const simM = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: FULL, uniforms: { a: U(null), sh: U(new THREE.Vector2()), org: U(org), dr: U(Array.from({ length: DROPS }, () => new THREE.Vector4())) }, fragmentShader: `
    varying vec2 vUv; uniform sampler2D a; uniform vec2 sh, org; uniform vec4 dr[${DROPS}];
    void main(){ vec2 p = vUv + sh; const float e = ${(1 / GRID).toFixed(8)}; vec2 c = texture2D(a, p).rg; float n = texture2D(a, p + vec2(e, 0.)).r + texture2D(a, p - vec2(e, 0.)).r + texture2D(a, p + vec2(0., e)).r + texture2D(a, p - vec2(0., e)).r;
      float h = (2. * c.r - c.g + (n - 4. * c.r) * .16) * .988; h = mix(h, n * .25, .012); vec2 w = org + (vUv - .5) * ${SPAN.toFixed(1)};
      for (int i = 0; i < ${DROPS}; i++) { vec2 d = w - dr[i].xy; float k = dot(d, d) / (dr[i].z * dr[i].z); if (k < 4.) h += dr[i].w * exp(-k * 1.6) * (1. - k * .7); }
      vec2 b = min(vUv, 1. - vUv); h *= smoothstep(0., .04, min(b.x, b.y)); float inside = step(0., p.x) * step(p.x, 1.) * step(0., p.y) * step(p.y, 1.); gl_FragColor = vec4(clamp(h, -.4, .4) * inside, clamp(c.r, -.4, .4) * inside, 0., 1.); }` });
  // ── 上一格的線性深度（半解析度）──
  const deep = half({ format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), deepM = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: FULL, uniforms: { d: U(null), nf: U(new THREE.Vector2()) }, fragmentShader: 'varying vec2 vUv; uniform sampler2D d; uniform vec2 nf; void main(){ float z = texture2D(d, vUv).r * 2. - 1.; gl_FragColor = vec4(2. * nf.x * nf.y / (nf.y + nf.x - z * (nf.y - nf.x))); }' });
  // ── 倒影 ──
  const mir = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 }), mcam = new THREE.PerspectiveCamera(), mMat = new THREE.Matrix4(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q4 = new THREE.Vector4(), hide = [], swaps = [];

  const u = { uLand: U(land.t), uNoise: U(noise()), uRip: U(rippleNormal()), uT: U(0), uRain: U(0), uDeep: U(new THREE.Color(0x24321f)), uShal: U(new THREE.Color(0x5c5530)), uScum: U(new THREE.Color(0x66803a)), uMir: U(mir.texture), uMirM: U(mMat), uDz: U(deep.texture), uDzM: U(new THREE.Matrix4()), uSim: U(simA.texture), uOrg: U(new THREE.Vector3(0, 0, 1 / SPAN)), uSky: U(new THREE.Color(.5, .56, .55)), uTree: U(new THREE.Color(.05, .07, .04)), uOn: U(new THREE.Vector3(0, 0, 0)), uCalm: U(1), uGlint: U(6) }; // uOn：x 倒影、y 深度、z 漣漪；uGlint：日月反光的上限
  const m = new THREE.MeshStandardMaterial({ roughness: .07, metalness: 0, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); m.userData.u = u;
  m.onBeforeCompile = q => {
    Object.assign(q.uniforms, u); q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.)).xyz;');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWp; uniform sampler2D uLand, uNoise, uRip, uMir, uDz, uSim; uniform mat4 uMirM, uDzM; uniform float uT, uRain, uCalm, uGlint; uniform vec3 uDeep, uShal, uScum, uSky, uTree, uOrg, uOn; float wScum, wThick, wEdge, wDist; vec2 wn; ${land.glsl}
      vec2 rn(vec2 p){ return texture2D(uRip, p).xy * 2. - 1.; }
      vec2 h22(vec2 p){ vec3 a = fract(p.xyx * vec3(.1031, .1030, .0973)); a += dot(a, a.yzx + 33.33); return fract((a.xx + a.yz) * a.zy); }
      vec2 drops(vec2 p, float s){ vec2 c = floor(p), f = fract(p) - .5, h = h22(c + s); float k = fract(uT * (.8 + h.x * .4) + h.y); vec2 h2 = h22(c + s + floor(uT * (.8 + h.x * .4) + h.y) * 7.3), o = f - (h2 - .5) * .5; float d = length(o), r = k * .42; return o / (d + .01) * sin((d - r) * 46.) * exp(-pow(abs(d - r) * 14., 2.)) * (1. - k); }
      /* 浮萍：一片片小圓葉，兩層錯開；c 為覆蓋率 */
      float weed(vec2 p, float c, out float tone){ float best = 0.; tone = 0.; for (int k = 0; k < 2; k++) { vec2 q = p * (k == 0 ? 17. : 23.) + float(k) * 9.7, i = floor(q), f = fract(q); for (int y = 0; y <= 1; y++) for (int x = 0; x <= 1; x++) { vec2 g = vec2(x, y) - step(f, vec2(.5)), h = h22(i + g); if (h.x * .92 > c) continue; vec2 o = f - g - .5 - (h - .5) * .5; float d = length(o), v = smoothstep(.5, .4, d); if (v > best) { best = v; tone = h.y + (d - .3) * .5; } } } return best; }`)
      .replace('#include <color_fragment>', `
      vec2 w = vWp.xz; vec3 toC = cameraPosition - vWp; wDist = length(toC); vec3 vd = toC / wDist; float bed = max(0., -landAt(w).r), n1 = texture2D(uNoise, w * .021 + uT * .0011).g, n2 = texture2D(uNoise, w * .13 - uT * .003).g, n3 = texture2D(uNoise, w * .57 + uT * vec2(.004, -.003)).g;
      /* 視線在水裡走了多遠：有上一格深度就用真的，沒有就用水深推估。鏡頭剛跳過的那一格，水面可能落在舊鏡頭背後（p.w 為負），不能用 */
      wThick = bed / max(.16, vd.y); wEdge = bed; if (uOn.y > .5) { vec4 p = uDzM * vec4(vWp, 1.); vec2 s = p.xy / p.w; if (p.w > .1 && abs(s.x) < .998 && abs(s.y) < .998) { float z = texture2D(uDz, s * .5 + .5).r - p.w; if (z > -.35) { z = max(0., z) * wDist / p.w; wThick = min(wThick, z); wEdge = min(bed, z * max(.2, vd.y)); } } }
      /* 細紋：近處有漣漪，遠處收斂成鏡面，免得閃爍 */
      float wf = 1. / (1. + wDist * .03); wn = (rn(w * .019 + uT * vec2(.006, .004)) * .6 + rn(w.yx * .053 - uT * vec2(.009, .006)) * .42 + rn(w * .147 + uT * vec2(-.014, .017)) * .24) * (.05 + .05 * smoothstep(.45, .7, n1) + uRain * .09) * wf * uCalm;
      vec2 sv = (w - uOrg.xy) * uOrg.z; if (uOn.z > .5 && max(abs(sv.x), abs(sv.y)) < .49) { const float e = ${(1 / GRID).toFixed(8)}; vec2 c = sv + .5; wn -= vec2(texture2D(uSim, c + vec2(e, 0.)).r - texture2D(uSim, c - vec2(e, 0.)).r, texture2D(uSim, c + vec2(0., e)).r - texture2D(uSim, c - vec2(0., e)).r) * ${(1 / (2 * cell)).toFixed(4)}; }
      if (uRain > .01) wn += (drops(w * 1.5, 1.) + drops(w * 2.6 + 5., 7.)) * .42 * uRain * smoothstep(30., 6., wDist);
      /* 浮萍聚在背風、水淺的地方，也會貼著木樁邊緣 */
      float cov = smoothstep(.52, .7, n1 + (n2 - .5) * .34 + (n3 - .5) * .12) * smoothstep(3.4, 1.3, bed) * smoothstep(.03, .22, bed); cov = max(cov, smoothstep(.16, .03, wEdge) * smoothstep(.02, .06, bed) * smoothstep(.42, .6, n2) * .75); cov *= 1. - min(1., length(wn) * 1.1) * .55; float tone = .5, near = smoothstep(26., 9., wDist); wScum = smoothstep(.12, .5, cov) * .94; if (near > 0. && cov > .02) { float t2, g = weed(w, cov * 1.05, t2); wScum = mix(wScum, g, near); tone = mix(tone, t2, near); }
      vec3 murk = mix(uShal, uDeep, 1. - exp(-min(wThick, bed * 1.6 + .4) * .95)); diffuseColor = vec4(mix(murk, uScum * (.62 + tone * .62) * mix(vec3(1.), vec3(1.25, 1.06, .6), smoothstep(.55, .8, n2)), wScum), 1.);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .72, wScum);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wn.x * (1. - wScum * .5), 1., wn.y * (1. - wScum * .5), 0.)).xyz);')
      .replace('#include <opaque_fragment>', `
      { vec3 N = normalize(vec3(wn.x, 1., wn.y)), rv = reflect(-vd, N); rv.y = abs(rv.y); float fr = .025 + .975 * pow(1. - max(0., dot(N, vd)), 5.); fr = clamp(fr * 1.12 + .02, 0., 1.) * (1. - wScum * .92);
        /* 沒有倒影圖時的近似：低仰角是樹牆，高處才是天光 */
        float az = atan(rv.x, rv.z), tl = texture2D(uNoise, vec2(az * .95, .37)).g * .5 + texture2D(uNoise, vec2(az * 3.7, .61)).g * .3 + texture2D(uNoise, vec2(az * 11., .13)).g * .2; vec3 refl = mix(uTree, uSky, smoothstep(-.04, .16, rv.y - .05 - tl * .62));
        if (uOn.x > .5) { vec4 p = uMirM * vec4(vWp, 1.); vec2 s = p.xy / p.w + wn * vec2(.26, .5) * (.18 + 1. / (1. + wDist * .12)); vec2 b = min(s, 1. - s); vec3 r = min(vec3(60.), max(vec3(0.), texture2D(uMir, clamp(s, .002, .998)).rgb)); refl = mix(refl, r, smoothstep(-.03, .02, min(b.x, b.y))); }
        float T = exp(-wThick * 1.35), a = max(1. - T, wScum); a = mix(0., a, smoothstep(0., .02, wEdge + wScum)); vec3 lit = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + diffuseColor.rgb * uSky * (.42 - .2 * wScum)) * a * (1. - fr); /* 最後一項：光在濁水裡來回散射，屋子底下也不會死黑 */
        float rim = smoothstep(.05, .012, wEdge) * (1. - wScum) * .5; vec3 spec = min(reflectedLight.directSpecular, vec3(uGlint)) * (1. - wScum * .8), own = lit + spec; float al = 1. - (1. - a) * (1. - fr);
        #ifdef USE_FOG
          #ifdef FOG_EXP2
            float ff = 1. - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
          #else
            float ff = smoothstep(fogNear, fogFar, vFogDepth);
          #endif
          own = mix(own, fogColor * a * (1. - fr), ff); refl = mix(refl, fogColor, ff * (1. - .75 * uOn.x));
        #endif
        gl_FragColor = vec4(own + refl * (fr + rim * .35), al); }`).replace('#include <fog_fragment>', '');
  }; m.customProgramCacheKey = () => 'swampwater';
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(size, 48).rotateX(-Math.PI / 2), m); mesh.receiveShadow = true; mesh.renderOrder = 1; mesh.name = 'water'; mesh.frustumCulled = false; scene.add(mesh);

  const pass = (mat, to) => { const was = renderer.getRenderTarget(); quad.material = mat; renderer.setRenderTarget(to); renderer.render(quad, cam2); renderer.setRenderTarget(was); };
  const api = { mesh, u, mat: m, scale: .5, on: true,
    /** 丟一個水花：r 為半徑（公尺），k 為向上的位移（公尺），負的是往下壓 */
    drop(x, z, r = .3, k = .03) { if (Math.abs(x - org.x) < SPAN / 2 && Math.abs(z - org.y) < SPAN / 2) { if (queue.length > 60) queue.shift(); queue.push([x, z, Math.max(r, cell * 1.3), k]); } },
    /** 登記倒影裡要換成低面數的模型，或根本不必畫的東西 */
    swap(hi, lo) { swaps.push([hi, lo]); }, skip(o) { hide.push(o); },
    setQuality(q) { api.on = q !== 'low'; api.scale = q === 'high' ? .5 : .36; u.uOn.value.x = api.on ? 1 : 0; if (!api.on) u.uOn.value.y = 0; },
    update(dt, t, focus, { rain = 0, lighting, night = 0, calm = 1 } = {}) {
      u.uT.value = t; u.uRain.value = rain; u.uCalm.value = calm; u.uGlint.value = 6 - 4.9 * night; if (lighting) { u.uSky.value.copy(lighting.sky); u.uTree.value.copy(lighting.tree); }
      acc = Math.min(acc + dt, 1 / 20); const sx = Math.round(focus.x / cell) * cell, sz = Math.round(focus.z / cell) * cell; let moved = false;
      while (acc >= 1 / 60) { acc -= 1 / 60; const D = simM.uniforms.dr.value; for (let i = 0; i < DROPS; i++) { const d = queue.shift(); if (d) D[i].set(...d); else D[i].set(0, 0, 1, 0); }
        if (!moved) { simM.uniforms.sh.value.set((sx - org.x) / SPAN, (sz - org.y) / SPAN); org.set(sx, sz); moved = true; } else simM.uniforms.sh.value.set(0, 0); simM.uniforms.a.value = simA.texture; pass(simM, simB); [simA, simB] = [simB, simA]; }
      u.uSim.value = simA.texture; u.uOrg.value.set(org.x, org.y, 1 / SPAN); u.uOn.value.z = 1;
    },
    /** 畫倒影：在主畫面之前呼叫 */
    mirror(camera) {
      if (!api.on || camera.position.y < .05) { u.uOn.value.x = 0; return; } u.uOn.value.x = 1; const S = renderer.getDrawingBufferSize(last), w = Math.max(2, Math.round(S.x * api.scale)), h = Math.max(2, Math.round(S.y * api.scale)); if (mir.width !== w || mir.height !== h) mir.setSize(w, h);
      camera.updateMatrixWorld(); const e = camera.matrixWorld.elements; mcam.fov = camera.fov; mcam.aspect = camera.aspect; mcam.near = camera.near; mcam.far = camera.far; mcam.position.set(e[12], -e[13], e[14]); const f = new THREE.Vector3(-e[8], e[9], -e[10]), up = new THREE.Vector3(e[4], -e[5], e[6]); mcam.up.copy(up); mcam.lookAt(f.add(mcam.position)); mcam.updateMatrixWorld(); mcam.projectionMatrix.copy(camera.projectionMatrix);
      mMat.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(mcam.projectionMatrix).multiply(mcam.matrixWorldInverse);
      // 斜近平面：把水面以下的東西切掉
      plane.set(new THREE.Vector3(0, 1, 0), .02).applyMatrix4(mcam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const P = mcam.projectionMatrix.elements; q4.set((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); clip.multiplyScalar(2 / clip.dot(q4)); P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1; P[14] = clip.w; mcam.projectionMatrixInverse.copy(mcam.projectionMatrix).invert();
      const was = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, need = renderer.shadowMap.needsUpdate, lod = stats.lod, seen = []; mesh.visible = false; for (const o of hide) { seen.push(o.visible); o.visible = false; } for (const [a, b] of swaps) { for (const o of a) { o.userData.mk = o.layers.mask; o.layers.mask = 0; } for (const o of b) { o.userData.mk = o.layers.mask; o.layers.mask = 1; } }
      stats.lod = .2; stats.mirror = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false; renderer.setRenderTarget(mir); renderer.clear(); renderer.render(scene, mcam); renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = auto; renderer.shadowMap.needsUpdate = need; stats.lod = lod; stats.mirror = false;
      mesh.visible = true; hide.forEach((o, i) => { o.visible = seen[i]; }); for (const [a, b] of swaps) for (const o of [...a, ...b]) o.layers.mask = o.userData.mk;
    },
    /** 主畫面畫完後收下深度，給下一格用 */
    grab(depthTexture, camera) { if (!api.on) { u.uOn.value.y = 0; return; } const S = renderer.getDrawingBufferSize(last), w = Math.max(2, S.x >> 1), h = Math.max(2, S.y >> 1); if (deep.width !== w || deep.height !== h) deep.setSize(w, h); deepM.uniforms.d.value = depthTexture; deepM.uniforms.nf.value.set(camera.near, camera.far); pass(deepM, deep); u.uDzM.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); u.uOn.value.y = 1; },
    dispose() { for (const t of [simA, simB, deep, mir]) t.dispose(); for (const x of [simM, deepM, m, mesh.geometry, quad.geometry]) x.dispose(); u.uRip.value.dispose(); },
  }; return api;
}
