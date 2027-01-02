// 有屋頂的地方：墓室、礦坑與鹽窟。雨滴落不進去，裡面的石板也不會被雨打濕。
// 每顆雨滴與每塊地板各自判斷，所以站在洞裡往外看，外面照樣在下雨。
// ai_assisted: true · human_reviewed: false
/** 鹽窟岩頂的範圍（世界座標；由 scene_cave 模型俯視量得，岩頂完整無洞，頂面高約 70 公尺以上）：x0,z0,x1,z1 與可遮雨的最高點 */
export const CAVE_ROOF = { r: [556, -2338, 641, -2249], y: 22, top: 66 };
const NEAR = 160;

/** 由擺設清單找出所有遮蔽處。props.json 的 r 是模型座標 x0,z0,x1,z1。 */
export function listShelters({ names, inst }, props) {
  const out = inst.flatMap((e) => { const r = props[names[e[0]]]?.r; return r ? [{ x: e[1], y: e[2], z: e[3], c: Math.cos(e[4]), s: Math.sin(e[4]), r, h: 5.5 }] : []; });
  const [x0, z0, x1, z1] = CAVE_ROOF.r, x = (x0 + x1) / 2, z = (z0 + z1) / 2;
  out.push({ x, y: CAVE_ROOF.y, z, c: 1, s: 0, r: [x0 - x, z0 - z, x1 - x, z1 - z], h: CAVE_ROOF.top - CAVE_ROOF.y });
  return out;
}
export function roofed(h, p) {
  const dx = p.x - h.x, dz = p.z - h.z, u = dx * h.c - dz * h.s, v = dx * h.s + dz * h.c, y = p.y - h.y;
  return u > h.r[0] && u < h.r[2] && v > h.r[1] && v < h.r[3] && y > -4 && y < h.h;
}
export function nearestShelter(list, p) {
  let best = null, d = NEAR; for (const h of list) { const k = Math.hypot(h.x - p.x, h.z - p.z); if (k < d) { d = k; best = h; } } return best;
}

export const shelterUniforms = { uRoofAt: { value: [0, -1e4, 0, 0] }, uRoofBox: { value: [0, 0, 0, 0] }, uRoofDir: { value: [1, 0] } };
/** 把最近的一處遮蔽交給著色器；附近沒有時高度為 0，等於全部露天 */
export function aimShelter(h) {
  const U = shelterUniforms; if (!h) { U.uRoofAt.value = [0, -1e4, 0, 0]; return; }
  U.uRoofAt.value = [h.x, h.y, h.z, h.h]; U.uRoofBox.value = h.r; U.uRoofDir.value = [h.c, h.s];
}
/** roofed(p)：0 露天、1 有屋頂；邊緣半公尺內漸變 */
export const SHELTER_GLSL = /* glsl */`
uniform vec4 uRoofAt, uRoofBox; uniform vec2 uRoofDir;
float roofed(vec3 p) {
  vec3 d = p - uRoofAt.xyz; if (uRoofAt.w <= 0. || d.y < -4. || d.y > uRoofAt.w) return 0.;
  vec2 q = vec2(d.x*uRoofDir.x - d.z*uRoofDir.y, d.x*uRoofDir.y + d.z*uRoofDir.x);
  vec2 e = min(q - uRoofBox.xy, uRoofBox.zw - q); return smoothstep(0., .5, min(e.x, e.y));
}
`;

/** 替近景雨滴的著色器加上遮蔽判斷。共用模組不動，只在本層的材質上加一段；鏡頭水珠畫在螢幕上，不處理。 */
export function keepRainOut(group) {
  let n = 0;
  group?.traverse((o) => {
    const m = o.material; if (!m?.isShaderMaterial || m.userData.f015Roof || !m.vertexShader.includes('projectionMatrix')) return;
    const main = /void\s+main\s*\(\s*\)/; if (!main.test(m.vertexShader) || !main.test(m.fragmentShader)) return;
    m.userData.f015Roof = true; Object.assign(m.uniforms, shelterUniforms);
    m.vertexShader = `varying highp vec3 vRoofP;\n${m.vertexShader.replace(main, 'void weatherMain()')}
void main() { weatherMain(); vec4 q = inverse(projectionMatrix) * gl_Position; vRoofP = (inverse(viewMatrix) * vec4(q.xyz / q.w, 1.)).xyz; }`;
    m.fragmentShader = `varying highp vec3 vRoofP;\n${SHELTER_GLSL}\n${m.fragmentShader.replace(main, 'void weatherMain()')}
void main() { if (roofed(vRoofP) > .5) discard; weatherMain(); }`;
    m.needsUpdate = true; n++;
  });
  return n;
}
