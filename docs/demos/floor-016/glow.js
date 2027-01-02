// 夜燈：整層的燈一次烘進一張俯視小圖（亮度、方向、高度），每個表面只多讀一次貼圖就有燈光，燈的數量不受限。
// 烘圖時用建物的牆做遮擋，光不會穿牆。近處要有動態閃爍或反光的火，仍由少數幾盞真的點光源負責。
// ai_assisted: true，human_reviewed: false。
import * as THREE from 'three';

const U = v => ({ value: v }), REACH = 9, PEAK = 6, LOW = 4.4, WARM = new THREE.Color(0xffb878);
const blank = new THREE.DataTexture(new Uint8Array([0, 128, 128, 0]), 1, 1); blank.needsUpdate = true;
const u = { uGT: U(blank), uGR: U(new THREE.Vector4(0, 0, 1, 1)), uGC: U(new THREE.Color(0, 0, 0)) };
const MAIN = `#include <lights_fragment_end>
  if (uGC.r > .001) { vec3 gW = inverseTransformDirection(geometryNormal, viewMatrix), gP = cameraPosition + (vec4(-vViewPosition, 0.) * viewMatrix).xyz; vec4 gq = texture2D(uGT, (gP.xz + gW.xz * .55 - uGR.xy) * uGR.zw);
    if (gq.r > .006) { vec3 gD = vec3((gq.g - .502) * ${(REACH * 2).toFixed(1)}, gq.a * 14. - 2. - gP.y, (gq.b - .502) * ${(REACH * 2).toFixed(1)}); float dh = dot(gD.xz, gD.xz), d2 = dh + gD.y * gD.y; gD *= inversesqrt(d2 + 1e-4); float gn = dot(gW, gD);
      vec3 gI = uGC * (gq.r * gq.r * ${PEAK.toFixed(1)} * min((dh + ${LOW.toFixed(1)}) / (d2 + .35), 4.)); vec3 gL = gI * clamp(gn * .85 + .15, 0., 1.) * BRDF_Lambert(material.diffuseColor); reflectedLight.directDiffuse += gL / (1. + .8 * max(0., dot(gL, vec3(.3, .59, .11)) - .3)); // 淺色的東西緊貼著燈也不會過曝
      if (gn > 0.) reflectedLight.directSpecular += gI * gn * BRDF_GGX((viewMatrix * vec4(gD, 0.)).xyz, geometryViewDir, geometryNormal, material); } }`;

/** 讓一種標準材質吃得到夜燈圖。會保留它原本的 onBeforeCompile。fill 為 true 只給人物：環境光去掉大半的偏色，站在樹蔭下的臉才不會發青；入夜後從鏡頭方向補一點冷光，背光時仍看得清楚；深色衣服多補，淺色皮膚少補。最後把亮部壓下來：白衣與臉靠近燈火時不會糊成一片白 */
const FILL = `{ vec3 gB = reflectedLight.indirectDiffuse, gA = gB / max(material.diffuseColor, vec3(.02)); float gm = dot(gA, vec3(.3, .55, .15)), gd = 1. - .6 * min(uGC.r, 1.); reflectedLight.indirectDiffuse = mix(gB, gm * vec3(1.16, 1.02, .9) * material.diffuseColor, .72 * gd) * (1. + .22 * gd); }
  if (uGC.r > .001) reflectedLight.directDiffuse += vec3(.95, .94, .98) * uGC.r * 2.8 / (1. + dot(vViewPosition, vViewPosition) * .012) * (.25 + .75 * max(0., dot(geometryNormal, geometryViewDir))) * (1. - .8 * dot(material.diffuseColor, vec3(.3, .59, .11))) * BRDF_Lambert(material.diffuseColor);
  { float gl = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(.3, .59, .11)), gs = 1. / (1. + min(uGC.r, 1.) * 1.3 * max(0., gl - .2)); reflectedLight.directDiffuse *= gs; reflectedLight.indirectDiffuse *= gs; }`;
/** 枝葉與草：入夜後天光變暗、偏冷，靠近燈火的那一側才暖起來 */
const DUSK = `#include <lights_fragment_end>
  { vec3 gN = mix(vec3(1.), vec3(.4, .5, .66), min(uGC.r, 1.)); reflectedLight.indirectDiffuse *= gN; reflectedLight.directDiffuse *= gN; }`;
export function lampLit(m, fill = false) {
  if (m.userData.lampLit || !m.isMeshStandardMaterial) return m; m.userData.lampLit = true; const was = m.onBeforeCompile, own = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null, k0 = was.toString();
  m.onBeforeCompile = function (s, r) { was.call(this, s, r); Object.assign(s.uniforms, u); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGT; uniform vec4 uGR; uniform vec3 uGC;').replace('#include <lights_fragment_end>', fill === 'leaf' ? MAIN.replace('#include <lights_fragment_end>', DUSK) : MAIN + (fill ? FILL : '')); };
  m.customProgramCacheKey = function () { return (own ? own.call(this) : k0) + (fill === 'leaf' ? '|glowl' : fill ? '|glowf' : '|glow'); }; m.needsUpdate = true; return m;
}

/** 烘圖。lamps 為 [x, y, z, 種類, 強度]；walls 為擋光的方塊 {x, z, hx, hz, ry} */
export function bakeGlow(lamps, { x0, z0, x1, z1, cell = .75, walls = [] }) {
  const w = Math.ceil((x1 - x0) / cell), h = Math.ceil((z1 - z0) / cell), S = new Float32Array(w * h * 4), big = walls.filter(b => Math.max(b.hx, b.hz) >= 2).map(b => ({ ...b, c: Math.cos(b.ry || 0), n: Math.sin(b.ry || 0), R: Math.hypot(b.hx, b.hz) }));
  const own = (b, x, z) => [(x - b.x) * b.c - (z - b.z) * b.n, (x - b.x) * b.n + (z - b.z) * b.c]; // 換到牆自己的座標：房子可以是斜的
  const cut = (ax, az, bx, bz, b) => { const [px, pz] = own(b, ax, az), [qx, qz] = own(b, bx, bz); let t0 = 0, t1 = 1; for (const [o, d, e] of [[px, qx - px, b.hx], [pz, qz - pz, b.hz]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(o) > e) return false; continue; } let p = (-e - o) / d, q = (e - o) / d; if (p > q) [p, q] = [q, p]; t0 = Math.max(t0, p); t1 = Math.min(t1, q); } return t0 < t1; };
  for (const [lx, ly, lz, , k = 1] of lamps) {
    const near = big.filter(b => { if (Math.hypot(b.x - lx, b.z - lz) > b.R + REACH) return false; const [u, v] = own(b, lx, lz); return !(Math.abs(u) < b.hx && Math.abs(v) < b.hz); }), i0 = Math.max(0, Math.floor((lx - REACH - x0) / cell)), i1 = Math.min(w - 1, Math.ceil((lx + REACH - x0) / cell)), j0 = Math.max(0, Math.floor((lz - REACH - z0) / cell)), j1 = Math.min(h - 1, Math.ceil((lz + REACH - z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const px = x0 + (i + .5) * cell, pz = z0 + (j + .5) * cell, dx = lx - px, dz = lz - pz, dh = dx * dx + dz * dz; if (dh > REACH * REACH || near.some(b => cut(lx, lz, px, pz, b))) continue; const f = 1 - (dh / (REACH * REACH)) ** 2, I = 17 * k * f * f / (dh + LOW), o = (j * w + i) * 4; S[o] += I; S[o + 1] += I * dx; S[o + 2] += I * dz; S[o + 3] += I * ly; }
  }
  const D = new Uint8Array(w * h * 4); for (let o = 0; o < S.length; o += 4) { const I = S[o]; D[o] = Math.min(255, Math.sqrt(I / PEAK) * 255); D[o + 1] = I ? (S[o + 1] / I / (REACH * 2) + .502) * 255 : 128; D[o + 2] = I ? (S[o + 2] / I / (REACH * 2) + .502) * 255 : 128; D[o + 3] = I ? (S[o + 3] / I + 2) / 14 * 255 : 82; }
  const t = new THREE.DataTexture(D, w, h); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; const g = { t, rect: new THREE.Vector4(x0, z0, 1 / (w * cell), 1 / (h * cell)) }; useGlow(g); return g;
}
/** 換一張夜燈圖（換到另一塊地時） */
export function useGlow(g) { u.uGT.value = g.t; u.uGR.value.copy(g.rect); }
/** 每格更新亮度：k 為入夜程度，t 用來讓火光微微晃動 */
export function glowLevel(k, t = 0) { u.uGC.value.copy(WARM).multiplyScalar(k * (1 + Math.sin(t * 9.1) * .02 + Math.sin(t * 5.3 + 1) * .03)); }
/** 天空的環境光要好幾秒才算得出來。先給一張同尺寸的漸層頂著，材質就不必因為環境光後來才出現而整批重新編譯。
 *  手機檔的天空不算環境光：改給一張固定的白天漸層並回傳，亮度由呼叫端跟著天色調，金屬與濕面才不會死黑 */
export function firstEnv(renderer, scene, sky) {
  const size = sky.quality?.envSize; if (scene.environment) return null; const l = sky.lighting, a = l.hemiSky.clone().multiplyScalar(l.hemiIntensity * .5), b = l.hemiGround.clone().multiplyScalar(l.hemiIntensity * .4); if (!size) { a.setRGB(.36, .44, .41); b.setRGB(.075, .08, .095); }
  const g = new THREE.SphereGeometry(5, 12, 8), y = g.attributes.position, c = new Float32Array(y.count * 3), k = new THREE.Color(), m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, toneMapped: false }), s = new THREE.Scene(); for (let i = 0; i < y.count; i++) k.lerpColors(b, a, THREE.MathUtils.smoothstep(y.getY(i), -1.5, 1.5)).toArray(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); s.add(new THREE.Mesh(g, m));
  const cube = new THREE.WebGLCubeRenderTarget(size || 16, { type: THREE.HalfFloatType, generateMipmaps: false }); new THREE.CubeCamera(.1, 20, cube).update(renderer, s); scene.environment = new THREE.PMREMGenerator(renderer).fromCubemap(cube.texture).texture; cube.dispose(); g.dispose(); m.dispose(); return size ? null : scene.environment;
}
