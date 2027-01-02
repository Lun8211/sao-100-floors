// heromat.js — 有纪精细版的材质：皮肤、头发、眼睛、布料、剑，都是在 three.js 的物理材质上改（2026-12-30）
import * as THREE from 'three';
export const U = { time: { value: 0 }, wind: { value: 1 }, uFold: { value: 0.3 } };

// 光打在表面上那一段：皮肤让红光多渗一点，头发改成顺着发丝的两道亮光
const direct = () => {
  let s = THREE.ShaderChunk.lights_physical_pars_fragment;
  const swap = (a, b) => { if (!s.includes(a)) throw new Error('three.js 版本不合，找不到：' + a.slice(0, 40)); s = s.replace(a, b); };
  swap('vec3 irradiance = dotNL * directLight.color;', `vec3 irradiance = dotNL * directLight.color;
  float rawNL = dot( geometryNormal, directLight.direction );
  vec3 soft = saturate( ( rawNL + gWrap ) / ( 1.0 + gWrap ) );
  vec3 irrSoft = soft * soft * ( 3.0 - 2.0 * soft ) * directLight.color;
  irrSoft = mix( soft * directLight.color, irrSoft, 0.35 );
  irrSoft += directLight.color * gThin * saturate( - rawNL * 0.8 + 0.2 ) * vec3( 0.85, 0.20, 0.13 );`);
  swap('reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;', `
  #ifdef IS_HAIR
    vec3 hv = normalize( directLight.direction + geometryViewDir );
    vec3 t1 = normalize( gFlow + geometryNormal * ( 0.06 + gJit * 0.16 ) ), t2 = normalize( gFlow - geometryNormal * ( 0.10 - gJit * 0.20 ) );
    float a1 = dot( t1, hv ), a2 = dot( t2, hv );
    float k1 = pow( max( 1.0 - a1 * a1, 0.0 ), 90.0 ), k2 = pow( max( 1.0 - a2 * a2, 0.0 ), 22.0 );
    float vis = smoothstep( -0.15, 0.45, rawNL );
    float back = pow( saturate( dot( - directLight.direction, geometryViewDir ) ), 5.0 );
    float lm = dot( directLight.color, vec3( 0.2126, 0.7152, 0.0722 ) ), warm = saturate( ( directLight.color.r / max( directLight.color.b, 1e-3 ) - 1.6 ) / 2.4 );      // warm：0＝白天、晚上，1＝夕阳那种橘
    vec3 lc = mix( directLight.color, vec3( lm ), warm * 0.75 ), hs = lc * gAO * ( vis * ( k1 * vec3( 0.066, 0.057, 0.080 ) * ( 1.0 - 0.72 * warm ) + k2 * ( 0.35 + 0.65 * gJit ) * material.diffuseColor * ( 0.62 - 0.30 * warm ) ) + back * material.diffuseColor * 0.35 );
    reflectedLight.directSpecular += hs;
  #else
    reflectedLight.directSpecular += irradiance * specularBRDF * material.multiScatteringCompensation;
  #endif`);
  swap('reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );', 'reflectedLight.directDiffuse += irrSoft * diffuseBRDF * ( 1.0 - F );');
  return s;
};

const NOISE = `
float h11( float p ){ p = fract( p * 0.1031 ); p *= p + 33.33; return fract( p * ( p + p ) ); }
float h21( vec2 p ){ vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float n11( float x ){ float i = floor( x ), f = fract( x ); return mix( h11( i ), h11( i + 1.0 ), f * f * ( 3.0 - 2.0 * f ) ); }
float n21( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + 1.0 ), f.x ), f.y ); }`;

const COLOR = {
  skin: `
  { float mk = 1.0; gSkin = mk; gWrap = vec3( 0.42, 0.17, 0.10 );
    float ear = smoothstep( 0.070, 0.095, abs( vObj.x ) ) * smoothstep( 1.34, 1.37, vObj.y ); gThin = ear * 0.55;
    vec3 c = diffuseColor.rgb; c = mix( c, vec3( 0.93, 0.60, 0.44 ), smoothstep( 0.55, 0.40, c.g ) * smoothstep( 0.55, 0.75, c.r ) * 0.65 * ( 1.0 - ear ) ); float cheek = exp( - pow( ( abs( vObj.x ) - 0.043 ) / 0.017, 2.0 ) - pow( ( vObj.y - 1.374 ) / 0.011, 2.0 ) ) * step( 0.03, vObj.z );
    float nose = exp( - pow( vObj.x / 0.007, 2.0 ) - pow( ( vObj.y - 1.369 ) / 0.008, 2.0 ) ) * step( 0.07, vObj.z );
    c *= mix( vec3( 1.0 ), vec3( 1.0, 0.72, 0.72 ), cheek * 0.72 + nose * 0.10 );
    float lip = exp( - pow( vObj.x / 0.012, 2.0 ) - pow( ( vObj.y - 1.3445 ) / 0.0032, 2.0 ) ) * step( 0.07, vObj.z );
    c = mix( c, vec3( 0.72, 0.27, 0.26 ), lip * 0.16 ); gLip = lip * 0.6; gAO = mix( gAO, max( gAO, 0.86 ), smoothstep( 0.05, 0.075, vObj.z ) * step( vObj.y, 1.40 ) * step( 1.325, vObj.y ) );
    c *= 0.985 + 0.03 * n21( vObj.xy * 900.0 ); diffuseColor.rgb = c; }`,
  body: `
  { float mk = smoothstep( 0.45, 0.7, texture2D( surf, vMapUv ).r ); gSkin = mk; gEye = step( 0.43, vMapUv.x ) * step( vMapUv.x, 0.672 ) * step( 0.29, vMapUv.y ) * step( vMapUv.y, 0.41 ); gWrap = mix( vec3( 0.12 ), vec3( 0.42, 0.17, 0.10 ), mk );
    vec3 c = diffuseColor.rgb; gGold = ( 1.0 - mk ) * ( 1.0 - gEye ) * ( 1.0 - step( 1.33, vObj.y ) * step( vObj.y, 1.43 ) ) * smoothstep( 0.24, 0.42, c.r ) * smoothstep( 0.10, 0.22, c.g ) * smoothstep( 0.30, 0.12, c.b / max( c.r, 0.01 ) );
    diffuseColor.rgb = mix( c, vec3( 0.95, 0.62, 0.17 ), gGold * 0.7 ); gAO = mix( gAO, 1.0, gEye ); gGlow = c * gEye * 0.10; gLeather = ( 1.0 - mk ) * ( 1.0 - gGold ) * max( smoothstep( 0.185, 0.170, vObj.y ), step( abs( vObj.y - 0.932 ), 0.031 ) * smoothstep( 0.30, 0.45, c.r ) ); }`,
  hair: `
  { gWrap = vec3( 0.20, 0.17, 0.21 ); gFlow = normalize( vFlow ); float t = 1.0 - vXu.y, id = 1.0 - vXa.y;
    #ifdef IS_STRAND
      gJit = fract( id * 7.31 ); float tone = 0.80 + 0.36 * id;
    #else
      float s = vXu.x, w = fwidth( s ); float fine = mix( n11( s * 150.0 + id * 91.0 ), 0.5, smoothstep( 0.004, 0.010, w ) ), mid = n11( s * 34.0 + id * 53.0 );
      gJit = fine * 0.6 + mid * 0.4; float tone = 0.70 + 0.46 * gJit;
    #endif
    vec3 deep = vec3( 0.036, 0.013, 0.078 ), lite = vec3( 0.108, 0.044, 0.200 );
    diffuseColor.rgb = mix( deep, lite, saturate( 0.30 + 0.42 * smoothstep( 0.05, 0.95, t ) ) ) * tone; }`,
  eye: `
  { vec2 c0 = vMapUv.x < 0.552 ? vec2( 0.4965, 0.3465 ) : vec2( 0.6078, 0.3465 ), rr = vec2( 0.0352, 0.0505 );
    vec2 q = ( vMapUv - c0 ) / rr; float r = length( q ); vec3 dx = dFdx( - vViewPosition ), dy = dFdy( - vViewPosition ); vec2 ux = dFdx( vMapUv ), uy = dFdy( vMapUv );
    float det = ux.x * uy.y - ux.y * uy.x; vec3 Tu = ( dx * uy.y - dy * ux.y ) / ( abs( det ) < 1e-12 ? 1e-12 : det ), Tv = ( dy * ux.x - dx * uy.x ) / ( abs( det ) < 1e-12 ? 1e-12 : det );
    vec3 V = normalize( vViewPosition ); vec2 off = vec2( dot( V, Tu ) / max( dot( Tu, Tu ), 1e-9 ), dot( V, Tv ) / max( dot( Tv, Tv ), 1e-9 ) );
    float inside = 1.0 - smoothstep( 0.80, 1.0, r ); vec2 uv2 = vMapUv - clamp( off * 0.0022, vec2( -0.007 ), vec2( 0.007 ) ) * inside;
    vec3 c = texture2D( map, uv2 ).rgb; q = ( uv2 - c0 ) / rr; r = length( q ); float an = atan( q.y, q.x );
    float iris = 1.0 - smoothstep( 0.90, 1.0, r ), white = smoothstep( 0.55, 0.85, min( c.g, c.b ) ) * iris;
    float fib = n11( an * 22.0 + 40.0 ) * 0.6 + n11( an * 61.0 + 9.0 ) * 0.4; float ring = smoothstep( 0.25, 0.5, r ) * ( 1.0 - white );
    c *= mix( 1.0, 0.72 + 0.62 * fib, iris * ring ); c += vec3( 0.55, 0.05, 0.07 ) * iris * ring * smoothstep( -0.1, 0.9, q.y ) * ( 1.0 - r * 0.5 ) * 0.55;
    c *= mix( 1.0, 0.45, smoothstep( 0.80, 0.97, r ) * iris );
    float lid = smoothstep( 0.012, 0.030, vMapUv.y - 0.286 ); c *= mix( vec3( 0.50, 0.45, 0.55 ), vec3( 1.0 ), lid );
    diffuseColor.rgb = c; gGlow = c * iris * 0.16; gWrap = vec3( 0.35 ); }`,
  line: `{ gWrap = vec3( 0.2 ); }`,
};
const NORMAL = {
  skin: `{ vec2 p = vObj.xy * 2600.0; float f = 1.0 - smoothstep( 0.3, 1.0, fwidth( p.x ) + fwidth( p.y ) ); normal = normalize( normal + ( vec3( n21( p ), n21( p + 37.0 ), 0.5 ) - 0.5 ) * 0.10 * f ); }`,
  body: `{ vec2 p = vec2( vObj.x + vObj.z * 0.8, vObj.y ) * 6600.0; float f = ( 1.0 - gEye ) * ( 1.0 - smoothstep( 0.5, 1.6, max( fwidth( p.x ), fwidth( p.y ) ) ) ) * ( 1.0 - gSkin ) * ( 1.0 - gGold ) * ( 1.0 - gLeather );
    vec2 g = vec2( cos( p.x ) * step( 0.0, sin( p.y * 0.5 ) ), cos( p.y ) * step( sin( p.y * 0.5 ), 0.0 ) ); normal = normalize( normal + vec3( g, 0.0 ) * 0.16 * f );
    float fold = n21( vObj.xy * vec2( 34.0, 60.0 ) + vObj.z * 20.0 ) - n21( vObj.xy * vec2( 34.0, 60.0 ) + vObj.z * 20.0 + 0.35 ); normal = normalize( normal + vec3( fold, fold * 0.7, 0.0 ) * 0.22 * ( 1.0 - gEye ) * ( 1.0 - gSkin ) * ( 1.0 - gGold ) ); }`,
  hair: `
    normal = normalize( vNormal );
    #ifndef IS_STRAND
    { vec3 sd = normalize( cross( gFlow, normal ) ); float s = vXu.x, id = 1.0 - vXa.y, e = 0.012; float g = n11( ( s + e ) * 34.0 + id * 53.0 ) - n11( ( s - e ) * 34.0 + id * 53.0 ); normal = normalize( normal + sd * g * 0.55 ); }
    #endif`,
  eye: '', line: '',
};

const BACK = ' if ( ! gl_FrontFacing && vObj.y < 1.0 && vObj.y > 0.30 ) { if ( vMapUv.y < 0.13 ) discard; diffuseColor.rgb *= 0.30; }\n';      // 里布从外面看不画（不会透出外布来）；裙子背面深一点
export function make(kind, tex, surf, strand, lite = false) {
  const P = { map: tex, side: THREE.DoubleSide, roughness: 0.6, metalness: 0 };
  if (kind === 'skin') Object.assign(P, { roughness: 0.46, specularIntensity: 0.55 });
  if (kind === 'body') Object.assign(P, { roughness: 0.72, sheen: lite ? 0 : 1, sheenRoughness: 0.42, sheenColor: new THREE.Color(0.20, 0.13, 0.32) });
  if (kind === 'hair') Object.assign(P, { roughness: 0.5, specularIntensity: 0.45 });
  if (kind === 'eye') Object.assign(P, { roughness: 0.5, specularIntensity: 0.3, clearcoat: 0.55, clearcoatRoughness: 0.03 });
  const m = new THREE.MeshPhysicalMaterial(P), base = kind; m.name = 'yuuki_' + kind + (strand ? '_strand' : '') + (lite ? '_lite' : '');
  m.defines = { ...m.defines, ...(kind === 'hair' ? { IS_HAIR: '' } : {}), ...(strand ? { IS_STRAND: '' } : {}) };
  m.customProgramCacheKey = () => m.name;
  m.onBeforeCompile = (s) => {
    s.uniforms.surf = { value: surf }; s.uniforms.uTime = U.time; s.uniforms.uWind = U.wind; s.uniforms.uFold = U.uFold;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 xu; attribute vec2 xa; attribute vec3 flow; attribute vec2 fd; uniform float uTime, uWind, uFold;
      // 裙子的褶子：a＝绕身体的角度；fd.y＝这一点有多像裙子下摆
      float foldAt( float a ) { return 0.5 + 0.30 * sin( a * 8.0 + 1.4 * sin( a * 2.0 + 0.7 ) ) + 0.20 * sin( a * 13.0 + 2.0 + 0.8 * sin( a * 3.0 ) ); } varying vec2 vXu, vXa; varying vec3 vFlow, vObj;`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
      if ( fd.y > 0.0 ) transformed.y = max( transformed.y, 0.012 );   // 裙子不低过地板（铺在地上时才不会破一个洞）`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      float fw = fd.y * uFold * 0.030; if ( fw > 0.0 ) { vec3 fo = vec3( sin( fd.x ), 0.0, - cos( fd.x ) ), ft = vec3( cos( fd.x ), 0.0, sin( fd.x ) ); float k = ( foldAt( fd.x + 0.02 ) - foldAt( fd.x - 0.02 ) ) / ( 0.04 * max( 0.10, length( position.xz ) ) ); objectNormal = normalize( objectNormal - ft * k * fw * sign( dot( objectNormal, fo ) ) ); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      if ( fw > 0.0 ) transformed += vec3( sin( fd.x ), 0.0, - cos( fd.x ) ) * foldAt( fd.x ) * fw;
      vXu = xu; vXa = xa; vObj = position; vec3 fl = vec3( flow.x, flow.z, - flow.y );
      #ifdef USE_SKINNING
      fl = mat3( skinMatrix ) * fl;
      #endif
      vFlow = mat3( viewMatrix ) * fl;
`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D surf; varying vec2 vXu, vXa; varying vec3 vFlow, vObj; vec3 gWrap = vec3( 0.0 ), gFlow = vec3( 0, 1, 0 ), gGlow = vec3( 0.0 ); float gThin = 0.0, gJit = 0.5, gAO = 1.0, gSkin = 0.0, gGold = 0.0, gLip = 0.0, gLeather = 0.0, gEye = 0.0;` + NOISE)
      .replace('#include <lights_physical_pars_fragment>', direct())
      .replace('#include <map_fragment>', '#include <map_fragment>\n gAO = vXa.x;' + (kind === 'body' ? BACK : '') + COLOR[base])
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix( mix( mix( roughnessFactor, 0.46, gSkin ), 0.30, gGold ), 0.28, gLip * 0.8 ); roughnessFactor = mix( roughnessFactor, 0.40, gLeather );')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = gGold * 0.62;\n #ifndef USE_ENVMAP\n metalnessFactor *= 0.3;\n #endif\n')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + NORMAL[base])
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      { vec3 a = pow( vec3( max( gAO, 0.02 ) ), mix( vec3( 1.25 ), vec3( 0.62, 1.05, 1.15 ), gSkin ) ); reflectedLight.indirectDiffuse *= a; reflectedLight.indirectSpecular *= a * a; reflectedLight.directDiffuse *= mix( vec3( 1.0 ), a, 0.45 ); }`)
      .replace('#include <opaque_fragment>', `if ( ! ( dot( outgoingLight, vec3( 1.0 ) ) < 1e4 ) ) outgoingLight = diffuseColor.rgb * 0.2;      // 偶尔算出不是数字的点
      #ifdef IS_HAIR
      outgoingLight = min( outgoingLight, vec3( 0.62, 0.55, 0.78 ) );
      #else
      outgoingLight = min( outgoingLight, vec3( 2.2 ) );
      #endif
      #include <opaque_fragment>`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += gGlow;');
  };
  return m;
}

// 剑：颜色用模型自己带的，亮的地方当金属，剑刃有一点冷光
export function steel() {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.78, roughness: 0.30, clearcoat: 0.35, clearcoatRoughness: 0.18, side: THREE.DoubleSide }); m.name = 'steel'; m.customProgramCacheKey = () => 'steel';
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;' + NOISE)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float lum = dot( diffuseColor.rgb, vec3( 0.33 ) ), wrap = smoothstep( 0.05, 0.02, lum ); diffuseColor.a = 1.0; diffuseColor.rgb = mix( diffuseColor.rgb * 1.25 + vec3( 0.012, 0.009, 0.022 ), diffuseColor.rgb * 1.6, wrap );`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix( 0.34 + 0.14 * n21( vec2( vO.x * 900.0, vO.y * 40.0 ) ), 0.62, wrap );')
      .replace('#include <opaque_fragment>', 'outgoingLight = min( outgoingLight, vec3( 0.86, 0.82, 0.95 ) );\n#include <opaque_fragment>')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix( metalnessFactor, 0.05, wrap );\n #ifndef USE_ENVMAP\n metalnessFactor *= 0.25; diffuseColor.rgb = diffuseColor.rgb * 1.25 + 0.008;\n #else\n metalnessFactor *= 0.5; diffuseColor.rgb = diffuseColor.rgb * 1.1 + 0.004;\n #endif\n');
  };
  return m;
}

// 贴图和发流：模型载好以后叫一次。q＝几何，回传这块用哪种材质
const T = new THREE.TextureLoader(), tex = (u, srgb) => { const t = T.load(u); t.flipY = false; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }; let map = null, surf = null;
export function dress(mesh, lite) {
  map = map || tex(new URL('./textures/yuuki_color.webp', import.meta.url).href, true); surf = surf || tex(new URL('./textures/yuuki_surface.webp', import.meta.url).href);
  const q = mesh.geometry, n = mesh.material.name.toLowerCase(), c = q.attributes.position.count, zero = (k) => new THREE.BufferAttribute(new Float32Array(c * k), k), C = q.attributes.color, a = new Float32Array(c * 3);
  for (let i = 0; i < c; i++) if (C) { a[i * 3] = C.getX(i) * 2 - 1; a[i * 3 + 1] = C.getY(i) * 2 - 1; a[i * 3 + 2] = C.getZ(i) * 2 - 1; } else a[i * 3 + 2] = -1;
  if (!q.attributes.xa) { q.setAttribute('xu', q.attributes.uv1 || zero(2)); q.setAttribute('xa', q.attributes.uv2 || zero(2)); q.setAttribute('flow', new THREE.BufferAttribute(a, 3)); for (const k of ['uv1', 'uv2', 'color']) q.deleteAttribute(k); }
  if (!q.attributes.fd) { const f = new Float32Array(c * 2), S = q.attributes.skinIndex, W = q.attributes.skinWeight, P = q.attributes.position, bs = mesh.skeleton ? mesh.skeleton.bones.map((b) => /^Skirt/.test(b.name)) : []; if (S && W) for (let i = 0; i < c; i++) { let w = 0; for (let j = 0; j < 4; j++) if (bs[S.getComponent(i, j)]) w += W.getComponent(i, j); if (w > 0.01) { const t = Math.min(1, Math.max(0, (0.84 - P.getY(i)) / 0.40)); f[i * 2] = Math.atan2(P.getX(i), -P.getZ(i) - 0.01); f[i * 2 + 1] = w * t * t * (3 - 2 * t); } } q.setAttribute('fd', new THREE.BufferAttribute(f, 2)); }
  mesh.material = make(n === 'strand' || n === 'inner' ? 'hair' : n === 'base' ? 'body' : n, map, surf, n === 'strand', lite); mesh.userData.kind = n; if (n === 'strand' || n === 'eye' || n === 'line') mesh.userData.noShadow = true;
}
export const bladeMat = () => steel();   // 不能用 clone()：onBeforeCompile 不会跟过去，剑就变成普通金属
