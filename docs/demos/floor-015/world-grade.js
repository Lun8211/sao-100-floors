// ai_assisted: true · human_reviewed: true
import * as THREE from 'three';

/**
 * Film grade and valley air for floor 015: a dark-fantasy look (muted stone and timber, warm key light against
 * cold shade, mist lying on the water). Everything hooks into three.js shader chunks, so every built-in material and
 * every ShaderMaterial that includes the fog/tone-mapping chunks gets the same picture at no extra draw call.
 */

// Plain objects on purpose: UniformsUtils.clone() copies them by reference, so one write reaches every material.
const fogSunDir = { x: 0, y: 1, z: 0 };
const fogSunCol = { x: 0, y: 0, z: 0 };
const fogMist = { x: 0, y: 0, z: 9 }; // density at the base, base height (m), falloff height (m)

const MOODS = {
  afternoon: { glow: [0.24, 0.175, 0.10], mist: 0.0016, height: 10 },
  dawn: { glow: [0.26, 0.15, 0.06], mist: 0.0046, height: 12 },
  dusk: { glow: [0.42, 0.17, 0.03], mist: 0.0036, height: 11 },
  night: { glow: [0.02, 0.03, 0.05], mist: 0.0030, height: 11 },
  warning: { glow: [0.24, 0.03, 0.03], mist: 0.0040, height: 12 }
};

/**
 * One film curve for the whole floor: the direct picture runs it inside three's tone mapping, the post pipeline runs
 * it after bloom. A steep toe-to-shoulder curve (after Uchimura 2017) keeps sunlit stone bright and shade deep.
 */
export const FILM = /* glsl */ `
vec3 f015Curve( vec3 x, float w ) {
	vec3 w0 = 1.0 - smoothstep( 0.0, 0.22, x );
	vec3 w2 = step( mix(0.52, 0.40, w), x );
	vec3 toe = 0.22 * pow( max( x, 0.0 ) / 0.22, vec3( mix(1.28, 1.16, w) ) );
	vec3 lin = 0.22 + ( x - 0.22 );
	// A longer shoulder preserves canvas weave and white salt under direct sun.
	vec3 high = max( x - mix(0.52, 0.40, w), 0.0 );
	vec3 sho = mix(1.0 - 0.48 * exp(-high / 0.48), 0.40 + 0.60 * high / (high + 0.60), w);
	return toe * w0 + lin * ( 1.0 - w0 - w2 ) + sho * w2;
}
vec3 f015Film( vec3 c, float w ) {
	c = max( c, vec3( 0.0 ) );
	// Curve the brightest channel and the channels one by one, then mix: hues stay clean, lights still burn to white.
	float peak = max( max( c.r, c.g ), max( c.b, 1e-4 ) );
	vec3 film = mix( f015Curve( c, w ), c * ( f015Curve( vec3( peak ), w ).r / peak ), 0.42 );
	float l = dot( film, vec3( 0.2126, 0.7152, 0.0722 ) );
	film = max( mix( vec3( l ), film, mix(1.07, 1.025, w) ), vec3( 0.0 ) );
	// Blue air in the shade, gold in the light.
	return clamp( film * mix( mix(vec3(0.94,0.99,1.09),vec3(0.95,1.0,1.065),w), mix(vec3(1.025,1.005,0.965),vec3(1.018,1.003,0.98),w), smoothstep( 0.06, 0.48, l ) ), 0.0, 1.0 );
}`;

/**
 * The second directional light carries no light of its own: its shadow map covers the whole town at a coarse grain and
 * takes over where the sharp map around the player ends.
 */
const NEAR_SHADOW = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]';
const FAR_SHADOW = /* glsl */ `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
	float f015FarSun(float nearLight) {
		vec3 n = abs( vDirectionalShadowCoord[ 0 ].xyz / vDirectionalShadowCoord[ 0 ].w - 0.5 );
		float w = smoothstep( 0.42, 0.49, max( n.x, n.y ) );
		if ( w <= 0.0 ) return nearLight;
		vec3 p = vDirectionalShadowCoord[ 1 ].xyz / vDirectionalShadowCoord[ 1 ].w;
		vec2 e = abs( p.xy - 0.5 );
		w *= ( 1.0 - smoothstep( 0.46, 0.5, max( e.x, e.y ) ) ) * directionalLightShadows[ 0 ].shadowIntensity;
		if ( w <= 0.0 || p.z > 1.0 || p.z < 0.0 ) return nearLight;
		p.z += directionalLightShadows[ 1 ].shadowBias;
		vec2 d0 = 2.4 / directionalLightShadows[ 1 ].shadowMapSize;
		// Most of the town is wholly lit or wholly shaded: ask 4 corners first and do rotated Vogel-disk PCF only on penumbra.
		float hit = texture2DCompare( directionalShadowMap[ 1 ], p.xy + d0, p.z )
			+ texture2DCompare( directionalShadowMap[ 1 ], p.xy - d0, p.z )
			+ texture2DCompare( directionalShadowMap[ 1 ], p.xy + vec2( d0.x, - d0.y ), p.z )
			+ texture2DCompare( directionalShadowMap[ 1 ], p.xy + vec2( - d0.x, d0.y ), p.z );
		if ( hit < 0.25 ) return nearLight * (1.0 - w);
		if ( hit > 3.75 ) return mix(nearLight, 1.0, w);
		// 5-tap rotated Vogel-disk PCF (9 taps total on penumbra vs 41 previously).
		float phi = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.2831853;
		float s = hit;
		for ( int i = 0; i < 5; i ++ ) {
			float r = sqrt( ( float( i ) + 0.5 ) / 5.0 );
			float a = float( i ) * 2.3999632 + phi;
			s += texture2DCompare( directionalShadowMap[ 1 ], p.xy + vec2( cos( a ), sin( a ) ) * r * d0, p.z );
		}
		return mix( nearLight, s / 9.0, w );
	}
#endif`;

let installed = false;

export function installFloor15Grade() {
  if (installed) return;
  installed = true;
  const chunk = THREE.ShaderChunk;
  const near = chunk.lights_fragment_begin.indexOf(NEAR_SHADOW), shade = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  if (near >= 0) {
    const line = chunk.lights_fragment_begin.indexOf('\n', near), at = chunk.lights_fragment_begin.indexOf(shade, line);
    // Blend visibility, never multiply two maps of the same occluder at the split.
    const source = chunk.lights_fragment_begin;
    const nearLine = source.slice(near, line);
    const visibility = nearLine.slice(nearLine.indexOf('*=') + 2).trim();
    chunk.lights_fragment_begin = source.slice(0, near)
      + `#if UNROLLED_LOOP_INDEX == 0 && NUM_DIR_LIGHT_SHADOWS > 1
        float f015NearLight = ${visibility}
        if ( receiveShadow ) directLight.color *= f015FarSun(f015NearLight);
        #else
        ${nearLine}
        #endif`
      + chunk.lights_fragment_begin.slice(line, at)
      + `\n\t\t#if UNROLLED_LOOP_INDEX == 0 || NUM_DIR_LIGHT_SHADOWS < 2\n\t\t${shade}\n\t\t#endif`
      + chunk.lights_fragment_begin.slice(at + shade.length);
    chunk.shadowmap_pars_fragment += FAR_SHADOW;
  }
  // 塔鐘入夜時天光可能趨近零：漫反射保留很低的方向性下限，日間由天光、環境貼圖與地面反彈光決定暗部。
  chunk.lights_fragment_begin += /* glsl */`
#if defined( RE_IndirectDiffuse )
  vec3 fjordNormal = geometryNormal * mat3(viewMatrix);
  float skyShare = 0.5 + 0.5 * fjordNormal.y;
  irradiance = max(irradiance, mix(vec3(0.13, 0.115, 0.105), vec3(0.20, 0.27, 0.38), skyShare));
  // Blue light from the open sky, warm light thrown back by sunlit ground.
  irradiance *= mix(vec3(1.10,1.0,.92),vec3(.86,.97,1.12),skyShare);
  #if NUM_DIR_LIGHTS > 0
    irradiance += directionalLights[0].color * vec3(.085,.070,.052) * (1. - skyShare) * (1.35 - abs(fjordNormal.y)) * max(0., (directionalLights[0].direction * mat3(viewMatrix)).y + .2);
  #endif
#endif
`;
  const pars = chunk.tonemapping_pars_fragment;
  if (pars.includes('vec3 AgXToneMapping( vec3 color )')) {
    chunk.tonemapping_pars_fragment = pars.replace('vec3 AgXToneMapping( vec3 color )', `${FILM}\nvec3 AgXToneMapping( vec3 color ) { return f015Film( color * toneMappingExposure, clamp((1.9-toneMappingExposure)/0.22,0.0,1.0) ); }\nvec3 agxOriginal( vec3 color )`);
  }

  chunk.fog_pars_vertex = '#ifdef USE_FOG\n\tvarying float vFogDepth;\n\tvarying vec3 vFogView;\n#endif';
  chunk.fog_vertex = '#ifdef USE_FOG\n\tvFogDepth = - mvPosition.z;\n\tvFogView = mvPosition.xyz;\n#endif';
  chunk.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	varying vec3 vFogView;
	uniform vec3 fogSunDir;
	uniform vec3 fogSunCol;
	uniform vec3 fogMist;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`;
  chunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	vec3 fogRay = vFogView * mat3( viewMatrix ); // row vector times view rotation = back to world space
	float fogLen = max( length( fogRay ), 0.001 );
	if ( fogMist.x > 0.0 ) {
		// Height mist integrated along the ray: thick over the water, gone at the cliff tops.
		float fogK = fogRay.y / fogMist.z;
		// Integrate from the lower endpoint to keep long downward rays finite.
		float drop = abs(fogK);
		float fogRun = drop > .001 ? (1. - exp(-drop)) / drop : 1.;
		float fogAmt = fogMist.x * min( fogLen, 900.0 ) * exp( - max( cameraPosition.y + min(0.,fogRay.y) - fogMist.y, 0.0 ) / fogMist.z ) * fogRun;
		fogFactor = 1.0 - ( 1.0 - fogFactor ) * exp( - min( fogAmt, 1.35 ) );
	}
	float fogGlow = max( dot( fogRay / fogLen, fogSunDir ), 0.0 );
	// Layer the cliffs without veiling the nearby player.
	float air = (1. - exp(-.00155 * max(0.,fogLen - 12.))) * smoothstep(12.,65.,fogLen);
	float shaft = fogGlow*fogGlow; shaft *= shaft; shaft *= shaft;
	fogFactor += (1.-fogFactor) * air * (.20+.30*shaft);
	fogGlow = .78*fogGlow*fogGlow*fogGlow + 1.32*shaft*shaft;
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor + fogSunCol * fogGlow, fogFactor );
#endif`;

  const shared = { fogSunDir: { value: fogSunDir }, fogSunCol: { value: fogSunCol }, fogMist: { value: fogMist } };
  Object.assign(THREE.UniformsLib.fog, shared);
  for (const lib of Object.values(THREE.ShaderLib)) {
    if (lib.uniforms?.fogColor) for (const k in shared) lib.uniforms[k] = { value: shared[k].value };
  }
}

export function setGradeMood(mood) {
  const m = MOODS[mood] || MOODS.afternoon;
  [fogSunCol.x, fogSunCol.y, fogSunCol.z] = m.glow;
  fogMist.x = m.mist;
  fogMist.z = m.height;
}

export function updateGrade(sunDir, waterY) {
  fogSunDir.x = sunDir.x; fogSunDir.y = sunDir.y; fogSunDir.z = sunDir.z;
  fogMist.y = waterY;
}
