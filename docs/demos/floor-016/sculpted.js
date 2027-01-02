// 雕塑模型的載入、材質與脊椎彎曲。第 16、33 層共用同一份。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { lampLit } from './glow.js';

/** 讀入 GLB，回傳 {部位名稱: 幾何}；座標還原成公尺，頂點色保留 8 位元 */
export async function loadParts(url) {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url), out = {}, v = new THREE.Vector3(); scene.updateMatrixWorld(true);
  scene.traverse(o => { if (!o.isMesh) return; const p = o.geometry.attributes.position, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).toArray(a, i * 3); o.geometry.setAttribute('position', new THREE.BufferAttribute(a, 3)); o.geometry.computeBoundingSphere(); o.geometry.computeBoundingBox(); o.geometry.userData.shared = true; out[o.name] = o.geometry; });
  for (const n in out) if (out[n + '_lo']) out[n].userData.lo = out[n + '_lo'], out[n + '_lo'].userData.hi = out[n];
  return out;
}

/** 微表面高度圖：scale 鱗片、pore 毛孔與刮痕、chitin 甲殼凹點 */
const micro = {};
export function microBump(kind) {
  if (micro[kind]) return micro[kind]; const N = 256, h = new Float32Array(N * N), put = (cx, cy, r, f) => { for (let y = -r | 0; y <= r; y++) for (let x = -r | 0; x <= r; x++) { const d = Math.hypot(x, y) / r; if (d < 1) { const i = ((cy + y + N * 4 | 0) % N) * N + ((cx + x + N * 4 | 0) % N); h[i] = f(d, h[i]); } } };
  let s = 7; const R = () => (s = s * 16807 % 2147483647) / 2147483647;
  if (kind === 'scale') for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) put(x * 16 + (y % 2) * 8 + R() * 3, y * 16 + R() * 3, 10.5 + R() * 1.5, (d, o) => Math.max(o, 1 - d ** 3));
  else { h.fill(.6); for (let i = 0; i < 1500; i++) { const k = kind === 'chitin' ? 1 : -1, a = R() * .3; put(R() * N, R() * N, 2 + R() * (kind === 'chitin' ? 4 : 6), (d, o) => o - k * a * (1 - d * d)); } }
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N); h.forEach((v, i) => { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = Math.max(0, Math.min(1, v)) * 255; im.data[i * 4 + 3] = 255; }); g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return micro[kind] = t;
}

const BONES = 31, BEND = `uniform vec4 uP[${BONES}]; uniform vec4 uS; // uS: 起點 z、每節長度、翻滾、呼吸
void bend(inout vec3 p, inout vec3 n) { float f = (uS.x - p.z) / uS.y, i = clamp(floor(f), 0., ${BONES - 2}.), t = f - i; vec4 q = mix(uP[int(i)], uP[int(i) + 1], t); float c = cos(uS.z), s = sin(uS.z); mat2 r = mat2(c, s, -s, c); vec2 l = r * (p.xy - vec2(0., .5)), m = r * n.xy; float ca = cos(q.w), sa = sin(q.w); l *= 1. + uS.w; p = vec3(q.x + l.x * ca, q.y + .5 + l.y, q.z - l.x * sa); n = vec3(m.x * ca + n.z * sa, m.y, n.z * ca - m.x * sa); }`;
/** 頂點色材質：RGB 為 sRGB 顏色，A 為粗糙度。metal 只作用在光滑處，鏽蝕與皮革保持非金屬 */
export function sculptMat({ micro: kind = 'pore', bump = .012, rep = 3, metal = 0, wet = 0, tint = 0xffffff, spine = null, ...o } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: tint, vertexColors: true, roughness: 1, metalness: 1, ...o }), u = { tMicro: { value: microBump(kind) }, uMic: { value: new THREE.Vector4(rep, bump, metal, wet) }, ...spine };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vObj, vObjN;\n${spine ? BEND : ''}`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\nvObj = position; vObjN = normal;\n${spine ? 'vec3 bentP = position; bend(bentP, objectNormal);' : ''}`).replace('#include <begin_vertex>', spine ? 'vec3 transformed = bentP;' : '#include <begin_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj, vObjN; uniform sampler2D tMicro; uniform vec4 uMic; float microH;')
      .replace('#include <color_fragment>', `vec4 vc = clamp(vColor, 0., 1.); // MSAA 邊緣像素的內插值會外推成負數，直接取次方會得到 NaN
        vec3 w3 = abs(vObjN) + 1e-3; w3 *= w3; w3 *= w3; w3 /= w3.x + w3.y + w3.z; vec3 q3 = vObj * uMic.x;
        microH = texture2D(tMicro, q3.zy).r * w3.x + texture2D(tMicro, q3.xz).r * w3.y + texture2D(tMicro, q3.xy).r * w3.z; microH = mix(microH, .72, smoothstep(.5, .66, min(vc.r, min(vc.g, vc.b * 1.12))) * .85); diffuseColor.rgb *= pow(vc.rgb, vec3(2.2)) * mix(.72, 1.12, microH);
        { float pl = smoothstep(.957, .966, vc.a), nn = length(vObj.xz) > .085 ? 19. : 6.; vec2 g = vec2(atan(vObj.x, vObj.z) * nn / 6.2832, vObj.y / .053), w = fwidth(g) + .02, f = abs(fract(g) - .5); if (w.x > .6) w.x = .02; vec2 band = 1. - smoothstep(vec2(.17) - w, vec2(.17) + w, f), line = 1. - smoothstep(vec2(.03) - w * .5, vec2(.03) + w * .5, abs(f - .36)); diffuseColor.rgb *= mix(vec3(1.), mix(vec3(1.), vec3(.3, .32, .36), band.x * .55 + band.y * .55), pl); diffuseColor.rgb += pl * max(line.x, line.y) * vec3(.16, .12, .06); } // 格紋布`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(min(vc.a, .92) + (.5 - microH) * .18 - uMic.w, .08, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = uMic.z * (1. - smoothstep(.45, .66, vc.a));')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (!(dot(normal, normal) > .5)) normal = normalize(vViewPosition);
        { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); float fade = clamp(1.6 - length(vViewPosition) * .03, 0., 1.); vec2 dh = vec2(dFdx(microH), dFdy(microH)) * uMic.y * fade; vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection; vec3 bn = abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2); float bl = length(bn); if (bl > 0.) normal = bn / bl; }`);
  };
  m.customProgramCacheKey = () => 'sculpt' + (spine ? 1 : 0); return lampLit(m, true);
}
/** 可彎曲的軀幹：31 節脊椎以 uniform 傳入，陰影用同一套變形 */
export function spineMesh(geo, matOptions) {
  const uP = { value: Array.from({ length: BONES }, () => new THREE.Vector4()) }, uS = { value: new THREE.Vector4(1.5, .18, 0, 0) }, mat = sculptMat({ ...matOptions, spine: { uP, uS } }), mesh = new THREE.Mesh(geo, mat), depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = s => { Object.assign(s.uniforms, { uP, uS }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BEND}`).replace('#include <begin_vertex>', 'vec3 transformed = position, dn = vec3(0., 1., 0.); bend(transformed, dn);'); }; depth.customProgramCacheKey = () => 'sculptDepth';
  mesh.customDepthMaterial = depth; mesh.castShadow = true; mesh.frustumCulled = false; return { mesh, P: uP.value, S: uS.value };
}

/** 眼球：虹膜紋理與豎瞳（或蛙的橫瞳），兩眼合成一個網格。eyes: [[位置, 半徑, 朝向], …] */
const irises = {};
export function eyePair(eyes, { iris = '#d8b53a', rim = '#7a4a10', flat = false, glow = .4 } = {}) {
  const key = iris + flat; if (!irises[key]) { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#1a140a'; g.fillRect(0, 0, 256, 128); const r = g.createRadialGradient(64, 64, 2, 64, 64, 34); r.addColorStop(0, iris); r.addColorStop(.7, iris); r.addColorStop(.92, rim); r.addColorStop(1, '#0c0804'); g.fillStyle = r; g.beginPath(); g.arc(64, 64, 36, 0, 7); g.fill(); g.strokeStyle = rim; g.globalAlpha = .55; for (let i = 0; i < 70; i++) { const a = i * .0898; g.beginPath(); g.moveTo(64 + Math.cos(a) * 9, 64 + Math.sin(a) * 9); g.lineTo(64 + Math.cos(a) * (20 + i * 7 % 13), 64 + Math.sin(a) * (20 + i * 7 % 13)); g.stroke(); } g.globalAlpha = 1; g.fillStyle = '#050302'; g.beginPath(); g.ellipse(64, 64, flat ? 23 : 5, flat ? 8 : 27, 0, 0, 7); g.fill(); irises[key] = new THREE.CanvasTexture(c); irises[key].colorSpace = THREE.SRGBColorSpace; }
  const pos = [], nor = [], uv = [], idx = [], m = new THREE.Matrix4(), v = new THREE.Vector3(), z = new THREE.Vector3();
  for (const [p, r, d] of eyes) { const s = new THREE.SphereGeometry(r, 20, 14); m.lookAt(z.set(...d), v.set(0, 0, 0), THREE.Object3D.DEFAULT_UP).setPosition(...p); s.applyMatrix4(m); const o = pos.length / 3; pos.push(...s.attributes.position.array); nor.push(...s.attributes.normal.array); uv.push(...s.attributes.uv.array); idx.push(...Array.from(s.index.array, i => i + o)); s.dispose(); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: irises[key], emissiveMap: irises[key], emissive: 0xffffff, emissiveIntensity: glow, roughness: .06 }));
}
const Y = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
/** 把長度 geo.userData.len 的肢段（+Y 為遠端）擺在 a→b */
export function limb(m, a, b) { dir.subVectors(b, a); const l = dir.length() || .001; m.position.addVectors(a, b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(Y, dir.divideScalar(l)); m.scale.y = l / m.userData.len; }
/** 遠處或低畫質改用低面數版本 */
export function setDetail(c, far) { if (c.far === far) return; c.far = far; c.group.traverse(o => { const u = o.isMesh && o.geometry.userData, g = u && (far ? u.lo : u.hi); if (g) o.geometry = g; }); }
/** 釋放個體專屬的幾何與材質；共用的雕塑幾何保留 */
export function disposeCreature(g) { const seen = new Set(); g.traverse(o => { if (!o.isMesh) return; if (!o.geometry.userData.shared) o.geometry.dispose(); for (const m of [o.material, o.customDepthMaterial]) if (m && !m.userData.shared && !seen.has(m)) { seen.add(m); m.dispose(); } if (o.isInstancedMesh) o.dispose(); }); }
