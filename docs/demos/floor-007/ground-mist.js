// ground-mist.js — 霧分層（floor-007）：原本的線性距離霧之外，再加一層貼地薄霧。低處有霧、屋頂與山脊露出來，遠近層次就分得開。
// 做法：改 three 的共用霧片段，所有吃 scene.fog 的材質一起生效；不加 draw call。必須在任何材質編譯前呼叫。?mist=0 停用。
export const MIST = Object.freeze({ start: 55, end: 240, density: .42, height: 9 }); // 公尺；density 為貼地處最多蓋掉幾成；height 為霧濃度降到 1/e 的高度
/** 林間霧：Tribula 與樹宮預留帶一帶較近就起霧，濃淡成團。 */
export const FOREST_MIST = Object.freeze({ x: -88, z: -132, r: 78, density: .46 });
/** 貼地霧濃度（與 shader 同式，測試用）。 */
export function mistAt(dist, y) { const t = Math.min(1, Math.max(0, (dist - MIST.start) / (MIST.end - MIST.start))); return t * t * (3 - 2 * t) * MIST.density * Math.exp(-Math.max(0, y) / MIST.height); }

export function installGroundMist(THREE, { enabled = true } = {}) {
  const C = THREE.ShaderChunk; if (!enabled || C.fog_vertex.includes('vMistP')) return false;
  const f = (v) => Number(v).toFixed(3), wrap = (key, from, to) => { if (!C[key].includes(from)) return false; C[key] = C[key].replace(from, to); return true; };
  if (![['fog_pars_vertex', 'varying float vFogDepth;'], ['fog_vertex', 'vFogDepth = - mvPosition.z;'], ['fog_pars_fragment', 'varying float vFogDepth;'], ['fog_fragment', 'gl_FragColor.rgb = mix(']].every(([k, s]) => C[k].includes(s))) return false; // three 改版就整組不套，不留半套
  wrap('fog_pars_vertex', 'varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying vec3 vMistP;');
  wrap('fog_vertex', 'vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z;\n\tvMistP = cameraPosition + mvPosition.xyz * mat3( viewMatrix );'); // 視空間轉回世界座標
  wrap('fog_pars_fragment', 'varying float vFogDepth;', 'varying float vFogDepth;\n\tvarying vec3 vMistP;');
  wrap('fog_fragment', 'gl_FragColor.rgb = mix(', `float mistFar = smoothstep( ${f(MIST.start)}, ${f(MIST.end)}, vFogDepth ) * ${f(MIST.density)};\n\tfloat mistWood = ( 1.0 - smoothstep( ${f(FOREST_MIST.r * .45)}, ${f(FOREST_MIST.r)}, distance( vMistP.xz, vec2( ${f(FOREST_MIST.x)}, ${f(FOREST_MIST.z)} ) ) ) ) * smoothstep( 14.0, 70.0, vFogDepth ) * ${f(FOREST_MIST.density)};\n\tfloat mistClump = .78 + .22 * sin( vMistP.x * .083 + sin( vMistP.z * .061 ) * 2.1 ) * sin( vMistP.z * .097 + vMistP.y * .31 );\n\tfogFactor = max( fogFactor, max( mistFar, mistWood * mistClump ) * exp( - max( vMistP.y, 0.0 ) / ${f(MIST.height)} ) );\n\tgl_FragColor.rgb = mix(`);
  return true;
}
