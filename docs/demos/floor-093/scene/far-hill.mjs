// 從別張地圖看到的櫻花山：用同一份地形畫成遠景。夜色裡的岩坡、積霜與一片片櫻林，不吃霧。
import * as THREE from 'three';
import { hill, PEAK } from './mountain-map.mjs';
import { NOISE, uN2 } from '../core/noise.mjs';
import { smooth, hash } from '../core/math.mjs';

// 岩、霜、櫻林、遠方的霧
const NIGHT = ['vec3(.022, .036, .062)', 'vec3(.125, .175, .285)', 'vec3(.235, .185, .33)', 'vec3(.05, .07, .12)'],
  DAWN = ['vec3(.075, .06, .062)', 'vec3(.3, .24, .22)', 'vec3(.16, .11, .115)', 'vec3(.25, .2, .19)'],
  // uMood：x 天亮了多少，y 天色收暗了多少（和 cloud-sea.mjs 相同）
  // 給南側缺口的斷崖用（south-terrace.mjs），顏色和遠山同一套
  COLORS = ['rock', 'snow', 'groves', 'haze']
    .map((n, i) => `vec3 ${n} = mix(${NIGHT[i]}, ${DAWN[i]}, uMood.x) * (1. - .88 * uMood.y);`)
    .join(' ');
export { COLORS as HILL };
const uT = { value: 0 };

// 夜色裡的岩坡：積霜、一片片櫻林，越遠越融進霧裡。眠櫻庭外圍的地面也用它
export const hillMaterial = uMood =>
  new THREE.ShaderMaterial({
    uniforms: { uT, uN2, uMood },
    vertexShader:
      'varying vec3 vW, vN; void main(){ vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader:
      NOISE +
      `varying vec3 vN; uniform vec2 uMood; void main(){ ${COLORS} vec3 n = normalize(vN), v = normalize(cameraPosition - vW); vec2 p = vW.xz; float far = length(cameraPosition - vW), a = n2(p * .045), b = n2(p * .16 + 9.), c = n2(p * .5);
        float frost = smoothstep(.38, .72, a * .5 + b * .35 + c * .15) * smoothstep(.55, .95, n.y), grove = smoothstep(.52, .66, n2(p * .028 + 4.) * .6 + n2(p * .22) * .4) * smoothstep(3., 14., vW.y) * smoothstep(78., 50., vW.y);
        vec3 k = mix(rock * (.7 + .8 * b), snow, frost * .8); k = mix(k, groves * (.55 + .9 * c), grove * .8); k *= .72 + .28 * n.z + .2 * n.x;
        gl_FragColor = vec4(mix(k, haze, smoothstep(60., 620., far) * .75), 1.); }`,
  });

// foot：山腳從哪裡開始升起，回傳 0～1。並木道就在山腳旁邊，不壓低的話，山會從路旁直接冒出來
// north：地圖的原點在樓層中心往北幾公尺；眠櫻庭以自己的中央為原點，要傳 480
export function createFarHill({
  dawn = false,
  n = 64,
  foot = () => 1,
  north = 0,
  uMood = { value: new THREE.Vector2(dawn ? 1 : 0, 0) },
} = {}) {
  const R = PEAK.r * 1.12,
    g = new THREE.PlaneGeometry(R * 2, R * 2, n, n).rotateX(-Math.PI / 2).translate(PEAK.x, 0, PEAK.z),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      y = hill(x, z) * foot(x, z);
    p.setY(i, y - 2 + (hash(i, 3) - 0.5) * 5 * smooth((y / 85) * 3));
  }
  // 只留露出地面的部分。平的裙邊原本一路伸到並木道底下，把裂谷的西半邊蓋成一片黑
  const old = g.index.array,
    keep = [];
  for (let i = 0; i < old.length; i += 3) {
    const t = [old[i], old[i + 1], old[i + 2]];
    if (t.some(k => p.getY(k) > 0)) keep.push(...t);
  }
  g.setIndex(keep);
  g.computeVertexNormals();
  g.translate(0, 0, north);
  const o = new THREE.Mesh(g, hillMaterial(uMood));
  o.name = 'far-hill';
  return o;
}
