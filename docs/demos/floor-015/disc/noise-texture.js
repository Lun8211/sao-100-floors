// 值雜訊的查表：一次貼圖讀取取代四次雜湊運算。房屋與岩壁的材質每個像素要用幾十次，這是最大宗的運算。
// ai_assisted: true · human_reviewed: true
import * as THREE from 'three';
const N = 256; let tex = null;
function build() {
  let s = 20877; const d = new Uint8Array(N * N); for (let i = 0; i < d.length; i++) { s = (s * 48271) % 2147483647; d[i] = s >> 9 & 255; }
  const t = new THREE.DataTexture(d, N, N, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
/** 全層共用一張；three.js 會在離場後依需要重新上傳 */
export const noiseUniform = { get value() { return tex ??= build(); }, set value(v) { tex = v; } };
export const NOISE_GLSL = /* glsl */`uniform sampler2D uNoiseT;
float valueNoise(vec2 p) { vec2 f = fract(p); return textureLod(uNoiseT, (floor(p) + f * f * (3.0 - 2.0 * f) + 0.5) / ${N.toFixed(1)}, 0.0).r; }
`;
