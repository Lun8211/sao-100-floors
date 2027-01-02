import * as THREE from 'three';
import { skylight, LAMP_GLSL } from './world-skylight.js';
import { loadTextureArray } from './disc/tex-array.js';
import { readBytesNow } from './disc/files.js';

/**
 * Ground and prop materials of the core disc: turf, earth, cobbles, flagstones, heath, bark, timber and rubble in one
 * texture array (rgb = albedo, a = height; second array = normal xy). The images are the ones the outer disc uses,
 * so the ground reads the same on both sides of the seam.
 */
const LAYERS = ['grass_turf', 'grass_dry', 'dirt_path', 'cobble_rough', 'flagstone', 'heath', 'bark', 'wood_weathered', 'rubble_wall', 'cliff_pale', 'seaweed_mud'];
export const GROUND = { turf: 0, dry: 1, earth: 2, cobble: 3, flag: 4, heath: 5, bark: 6, wood: 7, rubble: 8, cliff: 9, mire: 10 };
const STAND_IN = [[78, 84, 58], [112, 100, 66], [96, 86, 74], [92, 84, 72], [104, 98, 88], [70, 66, 52], [74, 66, 56], [92, 80, 66], [110, 104, 94], [126, 118, 108], [64, 58, 46]];

/**
 * Small strips with one 256 px tile per layer (albedo; normal xy + height). Requested as soon as this module is read,
 * ahead of some 90 MB of models, so a player who enters at once stands on cobbles and not on flat colour.
 */
const LOW = 256;
const lowStrips = Promise.all(['a', 'n'].map(async (k) => {
  const bytes = await readBytesNow(new URL(`./textures/ground_lo_${k}.webp`, import.meta.url));
  return createImageBitmap(new Blob([bytes]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
})).catch(() => null);

function lowArrays(bitmaps) {
  const n = LAYERS.length, height = LOW * n, canvas = new OffscreenCanvas(LOW, height), ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.globalCompositeOperation = 'copy';
  const [a, m] = bitmaps.map((b) => { ctx.drawImage(b, 0, 0); b.close(); return new Uint8Array(ctx.getImageData(0, 0, LOW, height).data.buffer); });
  for (let i = 0; i < a.length; i += 4) a[i + 3] = m[i + 2];
  return [[a, THREE.SRGBColorSpace], [m, THREE.NoColorSpace]].map(([data, colorSpace]) => {
    const t = new THREE.DataArrayTexture(data, LOW, LOW, n);
    t.generateMipmaps = true;
    return finish(t, colorSpace);
  });
}

function finish(t, colorSpace, anisotropy = 4) {
  t.colorSpace = colorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
}

function flatArray(pixel, colorSpace) {
  const n = LAYERS.length, d = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) d.set(pixel(i), i * 4);
  const t = new THREE.DataArrayTexture(d, 1, 1, n);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.colorSpace = colorSpace;
  t.needsUpdate = true;
  return t;
}

/**
 * Decodes and block-compresses all layers via the shared texture-array cache, so the 11 ground layers
 * are decoded and BC3/BC5-encoded once and reused directly by the outer disc.
 */
async function loadLayers(renderer, base) {
  const tx = await loadTextureArray({ renderer, base, names: LAYERS, size: 512, anisotropy: 8, threads: 2 });
  return [tx.albedo, tx.normal];
}

/** Uniforms are shared by reference: every material that uses them switches when the images arrive. */
export function createGround() {
  const uniforms = {
    uGroundA: { value: flatArray((i) => [...STAND_IN[i], 230], THREE.SRGBColorSpace) },
    uGroundN: { value: flatArray(() => [128, 128, 0, 255], THREE.NoColorSpace) }
  };
  let full = false;
  const use = ([albedo, normal]) => {
    uniforms.uGroundA.value.dispose();
    uniforms.uGroundN.value.dispose();
    uniforms.uGroundA.value = albedo;
    uniforms.uGroundN.value = normal;
  };
  const start = async (renderer) => {
    lowStrips.then((bitmaps) => { if (bitmaps && !full) use(lowArrays(bitmaps)); }).catch(() => {});
    try {
      const arrays = await loadLayers(renderer, new URL('./textures/disc/', import.meta.url).href);
      full = true;
      use(arrays);
      return true;
    } catch (e) {
      console.warn('[Floor015] ground textures unavailable, using flat colours:', e?.message || e);
      return false;
    }
  };
  return {
    uniforms,
    ready: Promise.resolve(false),
    load(renderer) { this.ready = start(renderer); return this.ready; }
  };
}

/** Sampling helpers. `gTile` mixes two rotated scales so a tile never shows as a grid across a field. */
export const GROUND_GLSL = /* glsl */ `
  precision highp sampler2DArray;
  uniform sampler2DArray uGroundA, uGroundN;
  vec4 gTile( float layer, vec2 p, out vec2 n ) {
    vec2 q = mat2( 0.788, -0.616, 0.616, 0.788 ) * p * 0.37 + 0.31;
    vec4 a = texture( uGroundA, vec3( p, layer ) );
    float far = dot( texture( uGroundA, vec3( q, layer ) ).rgb, vec3( 0.3333 ) );
    n = texture( uGroundN, vec3( p, layer ) ).xy * 2.0 - 1.0;
    float own = dot( a.rgb, vec3( 0.3333 ) );
    a.rgb *= mix( 1.0, clamp( far / max( own, 0.02 ), 0.6, 1.5 ), 0.34 );
    a.rgb *= 0.72 + 0.56 * a.a;
    return a;
  }
  float gHash( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
  float gNoise( vec2 p ) {
    vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( gHash( i ), gHash( i + vec2( 1, 0 ) ), f.x ), mix( gHash( i + vec2( 0, 1 ) ), gHash( i + vec2( 1, 1 ) ), f.x ), f.y );
  }
  /** Swept town paving: field cobbles with clean joints, the same setts as the main streets. rgb + height, n = normal xz. */
  vec4 gPaving( vec2 w, out vec2 n ) {
    vec4 c = gTile( 3.0, w / 3.1, n );
    float l = dot( c.rgb, vec3( 0.3333 ) ), joint = 1.0 - smoothstep( 0.06, 0.24, l );
    c.rgb = mix( vec3( l ), c.rgb, 0.62 ) * vec3( 0.92, 0.89, 0.85 ) * ( 1.0 + 0.45 * joint );
    c.rgb *= 0.95 + 0.10 * gNoise( w * 0.05 + 11.0 );
    return c;
  }
  vec3 gBend( vec3 nrm, vec2 n, float k ) { return normalize( nrm + ( viewMatrix * vec4( n.x * k, 0.0, n.y * k, 0.0 ) ).xyz ); }
`;

/** Paved decks. World-space mapping on the top faces; `extra(shader)` lets a deck add its own light pools. */
export function createPavingMaterial(ground, { key = 'paving', extra = null } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.0 });
  m.customProgramCacheKey = () => `f015-${key}-6`;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, ground.uniforms, skylight);
    sh.vertexShader = `varying vec3 vPlazaSite; varying vec3 vPlazaUp;\n${sh.vertexShader.replace('#include <project_vertex>',
      `#include <project_vertex>
      vPlazaSite = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vPlazaUp = mat3( modelMatrix ) * normal;`)}`;
    sh.fragmentShader = `varying vec3 vPlazaSite; varying vec3 vPlazaUp;\n${sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${GROUND_GLSL}${LAMP_GLSL}`)
      .replace('#include <opaque_fragment>', 'outgoingLight += lampAt( vPlazaSite ) * diffuseColor.rgb * step( 0.5, vPlazaUp.y );\n#include <opaque_fragment>')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 paveN; vec4 pave = gPaving( vPlazaUp.y > 0.5 ? vPlazaSite.xz : vec2( vPlazaSite.x + vPlazaSite.z, vPlazaSite.y ), paveN );
        diffuseColor.rgb = pave.rgb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( 0.96, 0.74, pave.a );')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = gBend( normal, paveN, 0.95 * step( 0.5, vPlazaUp.y ) * ( 1.0 - smoothstep( 30.0, 110.0, length( vViewPosition ) ) ) );`)}`;
    extra?.(sh);
  };
  return m;
}

/** Hand-built props without UVs: brown parts get timber grain, the rest rubble stone, both shaded by the vertex colour. */
export function createPropMaterial(ground) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.0 });
  m.customProgramCacheKey = () => 'f015-prop-2';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, ground.uniforms);
    sh.vertexShader = `varying vec3 vPropP; varying vec3 vPropN;\n${sh.vertexShader.replace('#include <project_vertex>',
      `#include <project_vertex>
      { vec4 pp = vec4( transformed, 1.0 ); vec3 pn = normal;
      #ifdef USE_INSTANCING
        pp = instanceMatrix * pp; pn = mat3( instanceMatrix ) * pn;
      #endif
      vPropP = ( modelMatrix * pp ).xyz; vPropN = mat3( modelMatrix ) * pn; }`)}`;
    sh.fragmentShader = `varying vec3 vPropP; varying vec3 vPropN;\n${sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${GROUND_GLSL}`)
      .replace('#include <color_fragment>', `
        vec3 pw = pow( abs( normalize( vPropN ) ), vec3( 4.0 ) ); pw /= pw.x + pw.y + pw.z;
        float timber = smoothstep( 1.35, 1.75, vColor.r / max( vColor.b, 0.004 ) );
        float pl = timber > 0.5 ? 7.0 : 8.0, ps = timber > 0.5 ? 0.55 : 0.62;
        vec4 pt = texture( uGroundA, vec3( vPropP.yz * ps, pl ) ) * pw.x + texture( uGroundA, vec3( vPropP.xz * ps, pl ) ) * pw.y + texture( uGroundA, vec3( vPropP.yx * ps, pl ) ) * pw.z;
        float pk = dot( vColor.rgb, vec3( 0.30, 0.59, 0.11 ) );
        // the photographed timber already carries the brown, so the vertex colour only sets how dark the part is
        vec3 tone = mix( vec3( 1.04, 1.0, 0.93 ) * pk, mix( vec3( pk ), vColor.rgb, 0.22 ), timber );
        diffuseColor.rgb = tone * pt.rgb / ( timber > 0.5 ? 0.200 : 0.235 );`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( pt.a, 0.55, 0.98 );')}`;
  };
  return m;
}

/**
 * Models from other floors keep their maps, but terracotta, signal blue and spring green are pulled toward slate,
 * weathered stone and moss so that every settlement shares one palette.
 */
export function ageForeign(material) {
  if (!material || material.isShaderMaterial || material.userData.f15Aged) return;
  material.userData.f15Aged = true;
  const prev = material.onBeforeCompile, prevKey = material.customProgramCacheKey.call(material);
  material.customProgramCacheKey = () => `f015-aged-1|${prevKey}`;
  material.onBeforeCompile = (sh, renderer) => {
    prev?.call(material, sh, renderer);
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec3 c = diffuseColor.rgb;
        float l = dot( c, vec3( 0.30, 0.59, 0.11 ) );
        c = mix( c, vec3( l ) * vec3( 0.80, 0.78, 0.77 ), 0.88 * smoothstep( 2.7, 4.2, c.r / max( c.g, 0.008 ) ) );
        c = mix( c, vec3( l ) * vec3( 0.96, 0.98, 1.0 ), 0.80 * smoothstep( 1.08, 1.6, c.b / max( c.r, 0.008 ) ) );
        c = mix( c, vec3( l ) * vec3( 0.98, 0.92, 0.52 ), 0.72 * smoothstep( 1.35, 2.1, c.g / max( c.r, 0.008 ) ) );
        diffuseColor.rgb = mix( vec3( dot( c, vec3( 0.30, 0.59, 0.11 ) ) ), c, 0.86 ) * vec3( 0.95, 0.93, 0.89 );
      }`);
  };
}

/**
 * Landmarks shared with other floors are clean cream stone under pink tiles. Here they stand in salt wind: pale stone is
 * brought down to grey, warm tiles go to dark slate, and rain has left upright streaks. `amount` 0..1.
 */
export function weatherLandmark(material, amount = 1) {
  if (!material || material.isShaderMaterial || material.userData.f15Weathered) return;
  material.userData.f15Weathered = true;
  const prev = material.onBeforeCompile, prevKey = material.customProgramCacheKey.call(material);
  material.customProgramCacheKey = () => `f015-landmark-1|${prevKey}`;
  material.onBeforeCompile = (sh, renderer) => {
    prev?.call(material, sh, renderer);
    sh.uniforms.uWeather = { value: amount };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
      uniform float uWeather;
      float wHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
      float wNoise( vec2 p ) {
        vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
        return mix( mix( wHash( i ), wHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( wHash( i + vec2( 0.0, 1.0 ) ), wHash( i + 1.0 ), f.x ), f.y );
      }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec3 c = diffuseColor.rgb, wp = transpose( mat3( viewMatrix ) ) * -vViewPosition + cameraPosition;
        float l = dot( c, vec3( 0.30, 0.59, 0.11 ) );
        float across = wp.x + wp.z * 0.8;
        float streak = 0.6 * wNoise( vec2( across * 2.3, wp.y * 0.16 ) ) + 0.4 * wNoise( vec2( across * 6.1, wp.y * 0.42 ) );
        float blotch = wNoise( wp.xz * 0.55 + wp.y * 0.38 );
        float tile = smoothstep( 1.35, 1.9, c.r / max( c.g, 0.01 ) );
        vec3 d = c * mix( 1.0, 0.44, smoothstep( 0.10, 0.62, l ) );
        d = mix( vec3( dot( d, vec3( 0.30, 0.59, 0.11 ) ) ), d, 0.42 ) * vec3( 0.97, 1.0, 1.02 );
        d = mix( d, vec3( l ) * vec3( 0.54, 0.545, 0.56 ), tile * 0.80 );
        d *= mix( 0.62, 1.08, smoothstep( 0.22, 0.72, streak ) ) * mix( 0.80, 1.05, blotch );
        diffuseColor.rgb = mix( c, d, uWeather );
      }`);
  };
}

/**
 * Box-built masonry (piers, plinths, columns, the forge vault): rubble stone projected in world space, so a tall face
 * keeps its course height and no stone is stretched. The material keeps its own maps for whoever samples them.
 */
export function dressMasonry(material, ground) {
  const prev = material.onBeforeCompile, prevKey = material.customProgramCacheKey.call(material);
  material.normalScale.set(0, 0);
  material.customProgramCacheKey = () => `f015-masonry-2|${prevKey}`;
  material.onBeforeCompile = (sh, renderer) => {
    prev?.call(material, sh, renderer);
    sh.uniforms.uGroundA = ground.uniforms.uGroundA;
    sh.vertexShader = `varying vec3 vMasP; varying vec3 vMasN;\n${sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
      { vec4 mp = vec4( transformed, 1.0 ); vec3 mn = normal;
      #ifdef USE_INSTANCING
        mp = instanceMatrix * mp; mn = mat3( instanceMatrix ) * mn;
      #endif
      vMasP = ( modelMatrix * mp ).xyz; vMasN = mat3( modelMatrix ) * mn; }`)}`;
    sh.fragmentShader = `precision highp sampler2DArray;\nuniform sampler2DArray uGroundA; varying vec3 vMasP; varying vec3 vMasN; float masH = 0.0;\n${sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec3 w = pow( abs( normalize( vMasN ) ), vec3( 5.0 ) ); w /= w.x + w.y + w.z;
        vec3 q = vMasP * 0.19;
        vec4 s = texture( uGroundA, vec3( q.zy, 8.0 ) ) * w.x + texture( uGroundA, vec3( q.xz, 8.0 ) ) * w.y + texture( uGroundA, vec3( q.xy, 8.0 ) ) * w.z;
        float broad = dot( texture( uGroundA, vec3( q.zy * 0.23, 8.0 ) ).rgb * w.x + texture( uGroundA, vec3( q.xz * 0.23, 8.0 ) ).rgb * w.y + texture( uGroundA, vec3( q.xy * 0.23, 8.0 ) ).rgb * w.z, vec3( 0.333 ) );
        masH = dot( s.rgb, vec3( 0.333 ) );
        diffuseColor.rgb = diffuse * s.rgb * vec3( 0.66, 0.65, 0.64 ) * clamp( 0.45 + broad * 2.4, 0.6, 1.3 );
      }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        float mf = 1.0 - smoothstep( 14.0, 55.0, length( vViewPosition ) );
        if ( mf > 0.01 ) {
          vec3 mx = dFdx( -vViewPosition ), my = dFdy( -vViewPosition ), m1 = cross( my, normal ), m2 = cross( normal, mx );
          float md = dot( mx, m1 );
          normal = normalize( abs( md ) * normal - sign( md ) * ( dFdx( masH ) * m1 + dFdy( masH ) * m2 ) * 0.22 * mf );
        }
      }`)}`;
  };
}
