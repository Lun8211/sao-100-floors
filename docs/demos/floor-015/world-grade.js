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
  afternoon: { glow: [0.30, 0.205, 0.095], mist: 0.0034, height: 10 },
  dawn: { glow: [0.26, 0.15, 0.06], mist: 0.0046, height: 12 },
  dusk: { glow: [0.42, 0.17, 0.03], mist: 0.0036, height: 11 },
  warning: { glow: [0.24, 0.03, 0.03], mist: 0.0040, height: 12 }
};

const LOOK_HOOK = 'color = AgXOutsetMatrix * color;';
const LOOK = /* glsl */ `
	// contrast around mid grey
	color = clamp( color, 0.0, 1.0 );
	color = mix(
		0.42 * pow( color / 0.42, vec3( 1.24 ) ),
		1.0 - 0.58 * pow( ( 1.0 - color ) / 0.58, vec3( 1.26 ) ),
		step( 0.42, color )
	);
	// bleach: strong hues lose the most, stone and skin keep theirs; greens go towards olive
	float gradeL = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
	float gradeS = max( color.r, max( color.g, color.b ) ) - min( color.r, min( color.g, color.b ) );
	float gradeGreen = clamp( ( color.g - max( color.r, color.b ) ) * 6.0, 0.0, 1.0 );
	color = mix( vec3( gradeL ), color, mix( 0.90, 0.70, smoothstep( 0.10, 0.50, gradeS ) ) );
	color = mix( color, gradeL * vec3( 1.04, 1.02, 0.80 ), gradeGreen * 0.62 );
	// cold shade, warm light
	color *= mix( vec3( 0.95, 0.995, 1.045 ), vec3( 1.02, 1.0, 0.965 ), smoothstep( 0.16, 0.66, gradeL ) );
	${LOOK_HOOK}`;

let installed = false;

export function installFloor15Grade() {
  if (installed) return;
  installed = true;
  const chunk = THREE.ShaderChunk;
  if (chunk.tonemapping_pars_fragment.includes(LOOK_HOOK)) {
    chunk.tonemapping_pars_fragment = chunk.tonemapping_pars_fragment.replace(LOOK_HOOK, LOOK);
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
		float fogRun = abs( fogK ) > 0.001 ? ( 1.0 - exp( - fogK ) ) / fogK : 1.0;
		float fogAmt = fogMist.x * min( fogLen, 900.0 ) * exp( - max( cameraPosition.y - fogMist.y, 0.0 ) / fogMist.z ) * fogRun;
		fogFactor = 1.0 - ( 1.0 - fogFactor ) * exp( - min( fogAmt, 1.35 ) );
	}
	float fogGlow = max( dot( fogRay / fogLen, fogSunDir ), 0.0 );
	fogGlow = fogGlow * fogGlow * fogGlow;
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
