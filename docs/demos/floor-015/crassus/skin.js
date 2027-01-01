// ai_assisted: true · human_reviewed: true
// The surface of Crassus: one material for shell, salt, bronze and timber.
// Every vertex carries four numbers in COLOR_0: open sky (AO), edge wear, what it is made of, and a tint (claw tips, seams).
import * as THREE from 'three';

/** A tileable detail map: normal in RG, height in B, speckle in A. Made once on load, so nothing has to be downloaded. */
export function detailMap(size = 512, seed = 7) {
  const rand = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7 + seed) * 43758.5453; return v - Math.floor(v); };
  const noise = (u, v, n, s) => {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, fx = a * a * (3 - 2 * a), fy = b * b * (3 - 2 * b), w = (k) => ((k % n) + n) % n;
    const p = rand(w(i), w(j), s), q = rand(w(i + 1), w(j), s), r = rand(w(i), w(j + 1), s), t = rand(w(i + 1), w(j + 1), s);
    return p + (q - p) * fx + (r - p) * fy + (p - q - r + t) * fx * fy;
  };
  const cell = (u, v, n, s) => { // nearest pit
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), w = (k) => ((k % n) + n) % n; let best = 9;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const dx = i + a + rand(w(i + a), w(j + b), s) - x, dy = j + b + rand(w(i + a), w(j + b), s + 3) - y; best = Math.min(best, Math.hypot(dx, dy)); }
    return best;
  };
  const h = new Float32Array(size * size), data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, pits = Math.min(1, cell(u, v, 26, 1) * 1.7), fine = Math.min(1, cell(u, v, 70, 2) * 1.6);
    const crack = Math.abs(noise(u, v, 9, 5) + noise(u, v, 21, 6) * 0.5 - 0.75);
    h[y * size + x] = pits * 0.42 + fine * 0.2 + noise(u, v, 40, 4) * 0.2 + noise(u, v, 130, 9) * 0.1 - Math.max(0, 0.05 - crack) * 6;
  }
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const nx = (at(x - 1, y) - at(x + 1, y)) * 2.6, ny = (at(x, y - 1) - at(x, y + 1)) * 2.6, l = Math.hypot(nx, ny, 1), k = (y * size + x) * 4;
    data[k] = (nx / l * 0.5 + 0.5) * 255; data[k + 1] = (ny / l * 0.5 + 0.5) * 255; data[k + 2] = Math.max(0, Math.min(1, at(x, y) + 0.15)) * 255; data[k + 3] = rand(x >> 1, y >> 1, 12) * 255;
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/** Triplanar lookup shared with the hall: `three(p, n)` answers the detail texel and `bump(p, n, k)` a bent normal. */
export const TRIPLANAR = /* glsl */`
  uniform sampler2D uDetail;
  vec3 triW(vec3 n){ vec3 w = pow(abs(n), vec3(5.)); return w / (w.x + w.y + w.z); }
  vec4 tri(vec3 p, vec3 w){ return texture2D(uDetail, p.zy) * w.x + texture2D(uDetail, p.xz) * w.y + texture2D(uDetail, p.xy) * w.z; }
  vec3 triBump(vec3 p, vec3 n, vec3 w, float k){
    vec2 a = texture2D(uDetail, p.zy).xy * 2. - 1., b = texture2D(uDetail, p.xz).xy * 2. - 1., c = texture2D(uDetail, p.xy).xy * 2. - 1.;
    return normalize(n + k * (vec3(0., a.y, a.x) * w.x + vec3(b.x, 0., b.y) * w.y + vec3(c.x, c.y, 0.) * w.z)); }
  float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
  float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;

export function crassusSkin(detail) {
  const u = {
    uDetail: { value: detail }, uTime: { value: 0 }, uWater: { value: 0.2 },
    uMoult: { value: 0 },   // 0 the old shell, 1 the black body that comes out of it
    uRage: { value: 0 },    // light in the seams
    uFlash: { value: 0 },   // just been hit
    uWeak: { value: 0 },    // the belly is open
    uGone: { value: 0 },    // breaking into polygons
    uHero: { value: new THREE.Vector3() },
    uClear: { value: 0 }    // metres from the eye to the hero: what comes nearer than that must not hide him
  };
  const make = (part) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 });
    m.name = 'crassus-' + part;
    m.customProgramCacheKey = () => 'crassus-' + part;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = 'attribute vec4 color; varying vec4 vC; varying vec3 vRest, vRestN, vAt;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vC = color; vRest = position; vRestN = normal; vAt = (modelMatrix * vec4(position, 1.)).xyz;`);
      s.fragmentShader = `varying vec4 vC; varying vec3 vRest, vRestN, vAt; uniform float uTime, uWater, uMoult, uRage, uFlash, uWeak, uGone, uClear; uniform vec3 uHero;\n${TRIPLANAR}\nvec3 glowLight;\n` + s.fragmentShader
        .replace('#include <color_fragment>', /* glsl */`
          vec3 rn = normalize(vRestN), tw = triW(rn);
          vec4 d1 = tri(vRest * .42, tw), d2 = tri(vRest * 1.55 + .37, tw);
          float ao = vC.r, edge = smoothstep(.62, .2, vC.g), pit = smoothstep(.55, .95, vC.g), kind = vC.b, tint = vC.a;
          float big = n3(vRest * .55 + 3.), mid = n3(vRest * 1.9 + 9.), up = rn.y;
          if (uClear > 0.) { vec3 v = vAt - cameraPosition; float d = length(v), off = length(cross(v, (uHero - cameraPosition) / uClear)), thin = max(.85 * smoothstep(uClear - .5, uClear - 3., d) * smoothstep(3.4, 1.8, off), smoothstep(5., 2.5, d)); if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) < thin) discard; }
          if (uGone > 0.) { float cut = h31(floor(vAt * 2.6)); if (cut < uGone) discard; }
          float isSalt = 1. - smoothstep(.08, .16, abs(kind - .33)), isMetal = 1. - smoothstep(.08, .16, abs(kind - .66)), isWood = smoothstep(.86, .95, kind);
          // chitin: iron black in the hollows, oxblood on the swells, bone where it has rubbed
          vec3 hide = mix(vec3(.022, .026, .028), vec3(.15, .045, .026), smoothstep(.3, .7, big * .6 + mid * .4));
          hide = mix(hide, vec3(.2, .13, .07), smoothstep(.45, .85, d1.b * .6 + mid * .5) * .6);
          hide *= .55 + .8 * d2.b;
          hide = mix(hide, vec3(.42, .35, .26), edge * (.35 + .6 * d2.b) * .75);
          hide = mix(hide, vec3(.02, .045, .038), pit * .7 * smoothstep(-.2, .5, up));                  // weed and slime settle in the cracks
          float crust = smoothstep(.72, .92, d1.b * .5 + mid * .6 + up * .2 - .1) * (1. - uMoult); hide = mix(hide, vec3(.5, .49, .45), crust * .55);
          ${part === 'limb' ? 'hide = mix(hide, vec3(.022, .02, .022) + edge * vec3(.3, .24, .17) * .6, smoothstep(.15, .8, tint) * .85);' : ''}
          vec3 fresh = mix(vec3(.006, .011, .017), vec3(.02, .05, .066), smoothstep(.25, .8, big)); fresh = mix(fresh, vec3(.17, .25, .28), edge * .4); fresh *= .7 + .6 * d2.b;
          ${part === 'limb' ? 'fresh = mix(fresh, vec3(.45, .42, .36) * (.4 + .6 * d2.b), smoothstep(.5, .95, tint) * .8);' : ''}
          hide = mix(hide, fresh, uMoult);
          float barn = smoothstep(.94, .99, tint) * ${part === 'shell' ? '1.' : '0.'}; hide = mix(hide, vec3(.4, .37, .31) * (.5 + .7 * d2.b), barn);
          float rough = mix(.78 - .2 * d2.b, .9, max(crust, barn)), metal = 0.;
          rough = mix(rough, .2 + .22 * d2.b, uMoult);
          vec3 halite = mix(vec3(.3, .31, .3), vec3(.58, .54, .46), smoothstep(.2, .8, mid)) * (.7 + .4 * d2.b) * mix(.45, 1., ao);
          hide = mix(hide, halite, isSalt); rough = mix(rough, .42 + .3 * d2.b, isSalt);
          float green = smoothstep(.35, .7, d1.b * .5 + mid * .5 + pit * .3 - edge * .5);
          hide = mix(hide, mix(vec3(.42, .24, .1), vec3(.085, .21, .18), green) * (.6 + .6 * d2.b), isMetal); rough = mix(rough, mix(.34, .8, green), isMetal); metal = mix(0., .95 - .75 * green, isMetal);
          float grain = sin((vRest.x * 1.3 + vRest.z) * 34. + 6. * n3(vRest * vec3(5., .8, 5.))) * .5 + .5;
          hide = mix(hide, mix(vec3(.03, .024, .02), vec3(.13, .095, .065), grain * .7 + .3 * d2.b), isWood);
          // wet from below, with a line of weed at the water's edge
          float wet = max(smoothstep(uWater + 1.9, uWater + .1, vAt.y), .12 + .45 * smoothstep(.5, .72, big)); hide *= mix(1., .62, wet); rough = mix(rough, rough * .42 + .05, wet * (1. - .5 * isSalt));
          diffuseColor.rgb = hide;
          // light in the seams: embers of the old shell, cold fire in the new body
          float seam = ${part === 'core' ? 'smoothstep(.25, .85, tint) * (.45 + .55 * smoothstep(.45, .7, n3(vRest * 3.2)))' : 'smoothstep(.8, 1., vC.g) * smoothstep(.5, .75, n3(vRest * 1.7 + 5.)) * (1. - isSalt) * (1. - isMetal) * .6'};
          float beat = .72 + .28 * sin(uTime * 3.1 + vRest.z * 1.3);
          glowLight = mix(vec3(1.5, .34, .07), vec3(.12, .95, 1.25), uMoult) * seam * beat * (uRage * 1.9 + uMoult * .55 ${part === 'core' ? '+ uWeak * 1.6' : ''});
          glowLight += vec3(1., .82, .6) * uFlash * (.12 + .3 * pow(1. - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.));
        `)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough, .08, 1.);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
        .replace('#include <normal_fragment_maps>', /* glsl */`
          { float fine = 1. - smoothstep(18., 55., length(vViewPosition)); vec3 b = triBump(vRest * .42, rn, tw, .55 * (1. - isSalt * .8)); b = triBump(vRest * 1.55 + .37, b, tw, .6 * fine);
            normal = normalize(normal + mat3(viewMatrix) * mat3(modelTurn) * (b - rn)); }`)
        .replace('#include <aomap_fragment>', /* glsl */`
          { float a = mix(.12, 1., ao); reflectedLight.indirectDiffuse *= a; reflectedLight.indirectSpecular *= a * a * (1. + isSalt * .4); reflectedLight.directDiffuse *= mix(.55, 1., ao);
            reflectedLight.directDiffuse += isSalt * halite * vec3(.05, .07, .085) * (1. - ao * .5); }`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glowLight;');
      s.vertexShader = 'varying mat3 modelTurn;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nmodelTurn = mat3(normalize(modelMatrix[0].xyz), normalize(modelMatrix[1].xyz), normalize(modelMatrix[2].xyz));');
      s.fragmentShader = 'varying mat3 modelTurn;\n' + s.fragmentShader;
    };
    return m;
  };
  return { uniforms: u, core: make('core'), shell: make('shell'), limb: make('limb') };
}
