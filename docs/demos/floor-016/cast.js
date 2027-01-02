// 居民的蒙皮合批：一層樓的人共用一份網格、三張圖集與一張骨頭貼圖，不管場上幾個人都只要一次繪製（陰影、倒影各一次）。第 16、33 層共用同一份。
// 模型由 assets/cast.glb 提供：每人近、中、遠三種面數共用頂點；骨頭的靜止位置寫在場景的 extras。動作由 folk.js 每幀寫進來。
// ai_assisted: true，human_reviewed: false。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Batch } from './batch.js';
import { lampLit } from './glow.js';

const ROOM = 16, FACES = 6; // 同時在場人數上限；表情圖集每列格數
/** 每個頂點最多跟著四根骨頭走。骨頭矩陣存成三列（每列一個像素），第幾排由合批編號決定，同一個人可以同時出現兩次 */
const SKIN = `attribute vec4 aBone, aWeight; uniform highp sampler2D tBone; flat varying float vFace; vec4 bR0, bR1, bR2;
void skinRows() { bR0 = bR1 = bR2 = vec4(0.); int s = int(getIndirectIndex(gl_DrawID)); for (int i = 0; i < 4; i++) { float w = aWeight[i]; if (w <= 0.) continue; int x = int(aBone[i] + .5) * 3; bR0 += w * texelFetch(tBone, ivec2(x, s), 0); bR1 += w * texelFetch(tBone, ivec2(x + 1, s), 0); bR2 += w * texelFetch(tBone, ivec2(x + 2, s), 0); } vFace = texelFetch(tBone, ivec2(textureSize(tBone, 0).x - 1, s), 0).x; }`;
const inject = (s, tBone) => {
  s.uniforms.tBone = tBone; s.vertexShader = s.vertexShader.replace('#include <batching_pars_vertex>', `#include <batching_pars_vertex>\n${SKIN}`).replace('#include <skinbase_vertex>', 'skinRows();')
    .replace('#include <skinnormal_vertex>', 'objectNormal = vec3(dot(bR0.xyz, objectNormal), dot(bR1.xyz, objectNormal), dot(bR2.xyz, objectNormal));').replace('#include <skinning_vertex>', '{ vec4 q = vec4(transformed, 1.); transformed = vec3(dot(bR0, q), dot(bR1, q), dot(bR2, q)); }');
};
/** 三張圖集：map 為身體與衣服；法線圖的 B 存粗糙度與金屬（0–.5 金屬、.5–1 非金屬，交界最粗糙）；face 為每人四格表情 */
function castMaterial(map, pack, face, tBone) {
  for (const t of [map, pack, face]) { t.anisotropy = 4; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; } face.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map, normalMap: pack, roughness: 1, metalness: 1, side: THREE.DoubleSide, envMapIntensity: .9 }), tFace = { value: face };
  m.onBeforeCompile = s => {
    inject(s, tBone); s.uniforms.tFace = tFace;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tFace; flat varying float vFace; float onFace, foldV;')
      .replace('#include <map_fragment>', `onFace = step(2., vMapUv.x); { vec2 q = clamp(vMapUv - vec2(4., 0.), .006, .994); vec3 f = texture2D(tFace, (vec2(mod(vFace, ${FACES}.), floor(vFace / ${FACES}.)) + q) / ${FACES}.).rgb; diffuseColor.rgb *= mix(texture2D(map, vMapUv).rgb, f, onFace); }`)
      .replace('#include <roughnessmap_fragment>', 'vec3 packN = texture2D(normalMap, vNormalMapUv).rgb; foldV = packN.b; float roughnessFactor = mix(clamp(foldV < .5 ? foldV * 2. : 2. - foldV * 2., .14, 1.), .6, onFace);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = (1. - smoothstep(.46, .54, foldV)) * (1. - onFace);')
      .replace('#include <normal_fragment_maps>', 'if (!(dot(normal, normal) > .5)) normal = normalize(vViewPosition); { vec2 n2 = (packN.rg * 2. - 1.) * (1. - onFace); normal = normalize(tbn * vec3(n2, sqrt(max(.05, 1. - dot(n2, n2))))); if (!(dot(normal, normal) > .5)) normal = normalize(vViewPosition); }');
  };
  m.customProgramCacheKey = () => 'cast'; m.userData.shared = true; return lampLit(m, true);
}

/** 讀入一層樓的居民。回傳 { mesh 加進場景, bones 骨頭名稱對編號, people, add(id, 節點) } */
export async function loadCast(url) {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url), { bones, people } = scene.userData, N = bones.length, W = N * 3 + 1, data = new Float32Array(W * ROOM * 4), tex = new THREE.DataTexture(data, W, ROOM, THREE.RGBAFormat, THREE.FloatType), tBone = { value: tex }, v = new THREE.Vector3(), geos = {}; tex.needsUpdate = true; scene.updateMatrixWorld(true); let look = null;
  people.forEach(({ id }) => {
    const parts = []; scene.getObjectByName(id).traverse(o => { if (o.isMesh) parts.push(o); }); look = parts[0].material; const a = parts[0].geometry.attributes, n = a.position.count, g = new THREE.BufferGeometry(), P = new Float32Array(n * 3), O = new Int8Array(n * 4), U = new Float32Array(n * 2), B = new Uint8Array(n * 4), S = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(parts[0].matrixWorld).toArray(P, i * 3); O[i * 4] = a.normal.getX(i) * 127; O[i * 4 + 1] = a.normal.getY(i) * 127; O[i * 4 + 2] = a.normal.getZ(i) * 127; U[i * 2] = a.uv.getX(i) + (a._face.getX(i) > .5 ? 4 : 0); U[i * 2 + 1] = a.uv.getY(i); for (let c = 0; c < 4; c++) { B[i * 4 + c] = a.skinIndex.getComponent(i, c); S[i * 4 + c] = a.skinWeight.getComponent(i, c) * 255 + .5; } }
    for (const [k, t, s, q] of [['position', P, 3], ['normal', O, 4, 1], ['uv', U, 2], ['aBone', B, 4], ['aWeight', S, 4, 1]]) g.setAttribute(k, new THREE.BufferAttribute(t, s, !!q)); const ix = parts.map(o => o.geometry.index); g.setIndex(ix.flatMap(q => Array.from(q.array))); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .98, 0), 1.12); geos[id] = { g, n: ix.map(q => q.count) };
  });
  const mat = castMaterial(look.map, look.normalMap, look.emissiveMap, tBone), depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = s => inject(s, tBone); depth.customProgramCacheKey = () => 'castDepth';
  const mesh = new Batch(mat, Object.values(geos).map(q => q.g), ROOM); mesh.name = 'cast'; mesh.customDepthMaterial = depth;
  // 三種面數共用同一段頂點，只是索引的起點不同：登記成同一份幾何的三個片段
  for (const q of Object.values(geos)) { const r = mesh._geometryInfo[mesh.ids.get(q.g)]; let at = r.start; q.lod = q.n.map(count => { const key = {}; mesh.ids.set(key, mesh._geometryInfo.length); mesh._geometryInfo.push({ ...r, start: at, count }); mesh._geometryCount++; at += count; return key; }); q.g.dispose(); }
  const index = Object.fromEntries(bones.map((b, i) => [b, i]));
  return { mesh, bones: index, count: N, people,
    add(id, node) {
      const i = people.findIndex(p => p.id === id), [hi, mid, lo] = geos[id].lod, it = mesh.put({ hi, mid, lo, shade: lo, near: 20, max: 95, node }), row = it.slot * W * 4, rest = people[i].rest.map(q => new THREE.Vector3(...q));
      return { rest, w: people[i].w, slot: it.slot,
        /** 骨頭 b 現在的方向與關節位置（人物座標） */
        put(b, q, p) { const o = row + b * 12, r = rest[b], x = q.x, y = q.y, z = q.z, w = q.w, a = 1 - 2 * (y * y + z * z), c = 2 * (x * y - z * w), d = 2 * (x * z + y * w), e = 2 * (x * y + z * w), f = 1 - 2 * (x * x + z * z), g = 2 * (y * z - x * w), h = 2 * (x * z - y * w), k = 2 * (y * z + x * w), l = 1 - 2 * (x * x + y * y); data[o] = a; data[o + 1] = c; data[o + 2] = d; data[o + 3] = p.x - a * r.x - c * r.y - d * r.z; data[o + 4] = e; data[o + 5] = f; data[o + 6] = g; data[o + 7] = p.y - e * r.x - f * r.y - g * r.z; data[o + 8] = h; data[o + 9] = k; data[o + 10] = l; data[o + 11] = p.z - h * r.x - k * r.y - l * r.z; },
        face(st) { data[row + N * 12] = i * 4 + st; }, done() { tex.needsUpdate = true; }, remove() { mesh.drop(it); } };
    } };
}
