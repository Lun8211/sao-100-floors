// 腳邊的草皮：一根根彎曲的草葉，不用透明貼圖，俯視時不會看到卡片邊緣和黑洞。
// 一叢共用一份形狀；uv 放每根草葉的根部位置，踩壓時才能各倒各的。
// aV＝(葉面朝向, 高度 0～1, 半寬)：寬度在著色器裡才展開，遠處不會細到比一個像素還窄而閃爍。
// ai_assisted: true · human_reviewed: true
import * as THREE from 'three';
/** 畫面的透明度頻道記下「這是草皮」：後製的接觸陰影只有半解析度，逐根草葉去算會在草縫灑出跳動的黑點 */
export const TURF_MARK = (amount) => `#include <opaque_fragment>\ngl_FragColor.a = 1.0 - 0.5 * clamp(${amount}, 0.0, 1.0);`;
/** 草葉展開後的水平位移：每根至少約 2.5 個像素寬；px 是一公尺外一個像素的大小 */
export const BLADE_GLSL = /* glsl */`
vec2 bladeSide(vec3 a, float dist) { const float px = 0.00105; return vec2(-sin(a.x), cos(a.x)) * sign(a.z) * max(abs(a.z), step(1e-5, abs(a.z)) * 1.25 * px * dist); }
float bladeHue(float a) { return fract(a * 7.13); }
`;
/** @param {number} count 一叢幾根 @param {number} radius 一叢的半徑（公尺） */
export function bladeClump(count, radius) {
  const p = [], n = [], uv = [], av = [], ix = [];
  let sd = 4211; const R = () => (sd = (sd * 48271) % 2147483647) / 2147483647;
  for (let k = 0; k < count; k++) {
    const a = k * 2.39996 + (R() - 0.5) * 0.7, r = radius * Math.sqrt((k + 0.5) / count) * (0.86 + 0.28 * R()), x = Math.cos(a) * r, z = Math.sin(a) * r;
    const b = R() * Math.PI * 2, dx = Math.cos(b), dz = Math.sin(b), h = 0.66 + 0.34 * R(), lean = 0.10 + 0.20 * R(), w = 0.017 + 0.009 * R(), base = p.length / 3;
    const put = (t, half) => { const d = lean * Math.pow(t, 1.8); p.push(x + dx * d, h * t * (1 - 0.18 * t * lean), z + dz * d); n.push(0, 1, 0); uv.push(x, z); av.push(b, t, half); };
    put(0, -w); put(0, w); put(0.52, -w * 0.82); put(0.52, w * 0.82); put(1, 0);
    ix.push(base, base + 1, base + 3, base, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aV', new THREE.Float32BufferAttribute(av, 3)); g.setIndex(ix); return g;
}
