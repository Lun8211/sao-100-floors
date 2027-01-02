// world-patina.js — 世界座標風化與暖光池（floor-007）
// 接在既有材質後面，不另開材質：① 共用雜訊貼圖打破平鋪；② 牆根潮氣，只加在牆面；③ 燈下暖光池，全城燈火烘成一張 2D 光圖，不增加點光源。
// 手冊模板三用一盞固定座標的燈；這裡改讀光圖，燈再多每個像素也只多查一次貼圖。?patina=0 停用。
export const PATINA = Object.freeze({ x0: -210, z0: -260, w: 590, d: 460, nx: 256, nz: 200, radius: 5.2, cell: 3.2, damp: .3, grain: .16, warm: .55 });
/** 面向的明暗倍率：背光、側、受光、側；沿水平法線平滑過渡。 */
export const FACE_SHADE = Object.freeze([.64, .84, 1.06, .97]);
export function faceShade(nx, nz) { const t = ((Math.atan2(nx, -nz) / (Math.PI * 2) + 1) % 1) * 4, i = Math.floor(t) % 4, f = t - Math.floor(t); return FACE_SHADE[i] * (1 - f) + FACE_SHADE[(i + 1) % 4] * f; }

/** 可無縫平鋪的雜訊：R、G 為 64 與 128 格的平滑雜訊，B 為細顆粒。資料圖，必用 NoColorSpace。 */
export function makePatinaNoise(THREE, size = 256) {
  let s = 70071; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const field = (n) => { const g = Float32Array.from({ length: n * n }, rnd), k = n / size; return (x, y) => { const u = x * k, v = y * k, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), at = (m, o) => g[(o % n) * n + (m % n)]; return (at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) + (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q; }; };
  const a = field(64), b = field(128), data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = (y * size + x) * 4; data[i] = a(x, y) * 255; data[i + 1] = b(x, y) * 255; data[i + 2] = rnd() * 255; data[i + 3] = 255; }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export function createPatina(THREE, noise) {
  const P = PATINA, half = THREE.DataUtils.toHalfFloat, data = new Uint16Array(P.nx * P.nz * 4);
  const map = new THREE.DataTexture(data, P.nx, P.nz, THREE.RGBAFormat, THREE.HalfFloatType);
  map.magFilter = map.minFilter = THREE.LinearFilter; map.colorSpace = THREE.NoColorSpace; map.needsUpdate = true;
  const uniforms = { uPatNoise: { value: noise }, uPatMap: { value: map }, uDusk: { value: 0 } };
  const f = (v) => Number(v).toFixed(3), done = new WeakSet(), stats = { materials: 0, lamps: 0, ms: 0 };
  function apply(m) {
    if (!m?.isMeshStandardMaterial || m.transparent || m.userData.noPatina || done.has(m)) return false;
    done.add(m); stats.materials++;
    const prev = m.onBeforeCompile, own = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null, base = own ? null : prev.toString();
    m.onBeforeCompile = function (s, r) {
      prev.call(this, s, r); Object.assign(s.uniforms, uniforms);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uPatNoise, uPatMap; uniform float uDusk; vec4 patSite; vec3 patW;')
        .replace('#include <roughnessmap_fragment>', `
        patW = cameraPosition - vViewPosition * mat3(viewMatrix); // 由視空間還原世界座標：Mesh、InstancedMesh、BatchedMesh 同一式
        patSite = texture2D(uPatMap, vec2((patW.x - (${f(P.x0)})) / ${f(P.w)}, (patW.z - (${f(P.z0)})) / ${f(P.d)}));
        { float near = 1.0 - smoothstep(30.0, 120.0, length(vViewPosition)); vec2 q = vec2(patW.x + .47 * patW.z, patW.y + .37 * patW.z);
          vec3 fn = normalize(cross(dFdx(patW), dFdy(patW))); float wall = 1.0 - smoothstep(.35, .7, abs(fn.y)), up = patW.y - patSite.g;
          diffuseColor.rgb *= 1.0 + (texture2D(uPatNoise, q * .043).g - .5) * ${f(P.grain)} * near;
          diffuseColor.rgb *= mix(vec3(1.0), vec3(.70, .75, .74), wall * patSite.b * (1.0 - smoothstep(.05, 1.25 + texture2D(uPatNoise, q * .012).r, up)) * step(-1.5, up) * ${f(P.damp / .3)}); }
        diffuseColor.rgb = clamp(diffuseColor.rgb, vec3(.007, .008, .010), vec3(.80, .77, .71)); // 底色收在 #14161A 至 #EBE7DF，白牆受光不死白
        #include <roughnessmap_fragment>`)
        .replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * vec3(1.0, .50, .19) * patSite.r * uDusk * ${f(P.warm)} * exp(-.2 * max(patW.y - patSite.g - 2.0, 0.0)) * step(patSite.g - 4.0, patW.y);
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => (own ? own.call(m) : base) + '|f007-patina-v1'; m.needsUpdate = true; return true;
  }
  /** 收集發光體位置：同一格內的發光頂點併成一盞。 */
  function* bake(root, groundAt) {
    const t0 = performance.now(), cells = new Map(), v = new THREE.Vector3(), im = new THREE.Matrix4(), list = [];
    root.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh && !Array.isArray(o.material) && o.material?.emissive?.getHex() && o.material.isMeshStandardMaterial) list.push(o); });
    for (const o of list) {
      o.updateWorldMatrix(true, false); const p = o.geometry?.attributes?.position; if (!p) continue;
      const n = o.isInstancedMesh ? o.count : p.count, step = Math.max(1, Math.floor(n / 3000));
      for (let i = 0; i < n; i += step) { if (o.isInstancedMesh) { o.getMatrixAt(i, im); v.setFromMatrixPosition(im); } else v.fromBufferAttribute(p, i); v.applyMatrix4(o.matrixWorld);
        if (v.x < P.x0 || v.x > P.x0 + P.w || v.z < P.z0 || v.z > P.z0 + P.d || v.y < -3) continue;
        const key = Math.floor(v.x / P.cell) + '|' + Math.floor(v.z / P.cell), c = cells.get(key); if (!c) cells.set(key, { x: v.x, y: v.y, z: v.z }); else if (v.y < c.y) c.y = v.y; }
      yield;
    }
    const heat = new Float32Array(P.nx * P.nz), sx = P.w / P.nx, sz = P.d / P.nz;
    for (const c of cells.values()) { const up = c.y - groundAt(c.x, c.z); if (up < -1 || up > 11) continue; stats.lamps++;
      const k = .9 * Math.exp(-Math.max(0, up - 2.5) * .18), i0 = Math.floor((c.x - P.x0 - P.radius * 2) / sx), i1 = Math.ceil((c.x - P.x0 + P.radius * 2) / sx), j0 = Math.floor((c.z - P.z0 - P.radius * 2) / sz), j1 = Math.ceil((c.z - P.z0 + P.radius * 2) / sz);
      for (let j = Math.max(0, j0); j <= Math.min(P.nz - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(P.nx - 1, i1); i++) { const d = Math.hypot(P.x0 + (i + .5) * sx - c.x, P.z0 + (j + .5) * sz - c.z); heat[j * P.nx + i] += k * Math.exp(-d * d / (P.radius * P.radius * .5)); } }
    yield;
    for (let j = 0; j < P.nz; j++) { for (let i = 0; i < P.nx; i++) { const q = (j * P.nx + i) * 4, h = heat[j * P.nx + i]; data[q] = half(h / (1 + h * 1.6)); const y = groundAt(P.x0 + (i + .5) * sx, P.z0 + (j + .5) * sz), ok = y > -60 && y < 300; data[q + 1] = half(ok ? y : 0); data[q + 2] = half(ok ? 1 : 0); data[q + 3] = half(1); } if (j % 4 === 3) yield; }
    map.needsUpdate = true; stats.ms = Math.round(performance.now() - t0);
  }
  return { uniforms, stats, apply, applyAll(root) { root.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) apply(m); }); },
    /** 首幀後利用空檔分段烘，每段不超過 slice 毫秒。 */
    start(root, groundAt, slice = 5) { const job = bake(root, groundAt), run = () => { const t = performance.now(); let r; do r = job.next(); while (!r.done && performance.now() - t < slice); if (!r.done) setTimeout(run, 24); }; setTimeout(run, 0); } };
}
