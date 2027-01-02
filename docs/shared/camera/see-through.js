// Things between the camera and the hero dissolve into a fine screen pattern. Pixels are discarded, not blended:
// no extra pass, no sorting, no per-frame allocation. Shadow materials are separate and stay whole.
// No three.js import: the uniform is a plain {x,y,z} (three reads .x/.y/.z) and markThin takes BufferAttribute.

export const DEFAULTS = {
  heroLift: 1,      // aim at chest height above the feet
  nearGone: 1,      // fully gone within this many metres of the camera
  nearWhole: 1.7,   // whole from here on
  tubeBase: 0.3,    // free tube radius at the camera
  tubeGrow: 0.45,   // extra radius at the hero
  tubeSoft: 0.25,   // tube edge softness (fraction of radius)
  squashY: 0.6,     // tube is taller than wide
  alongEnd: 0.93,   // stop the tube just before the hero
  fadeIn: 0.15,     // seconds to turn the effect on
  fadeOut: 0.35,    // seconds to turn it off
  second: false,    // also clear the way to a second target (a boss): the free tube widens toward it, and whatever stands nearer to the
                    // camera than the hero goes. Only while a target is given. Costs a few more shader operations
  secondBase: 0.3,  // its radius at the camera
  secondGrow: 4,    // extra radius at the target
  secondSoft: 0.3,
  secondFront: 1.2, // whole again from this share of the way to the hero's depth on, gone below 0.85 of it
  above: null,      // only parts at least this high over the hero's feet dissolve (keeps the floor of a merged room); null: all
  step: 0.4,        // for geometry marked 'step' (a platform): only what rises this much over the hero's feet dissolves
  stepEnd: 0.985,   // and the tube goes closer to him: he may stand right against its side
};

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// How much of a point stays visible (0 gone, 1 whole). Same formula as the shader, for tests and CPU-side checks.
// `step`: the point belongs to geometry marked 'step'.
export function keptAt(camera, hero, point, o = DEFAULTS, strength = 1, step = false) {
  if (step && point.y <= hero.y - o.heroLift + o.step) return 1;
  if (o.above != null && point.y <= hero.y - o.heroLift + o.above) return 1;
  const wx = hero.x - camera.x, wy = hero.y - camera.y, wz = hero.z - camera.z;
  const ox = point.x - camera.x, oy = point.y - camera.y, oz = point.z - camera.z;
  const along = (ox * wx + oy * wy + oz * wz) / (wx * wx + wy * wy + wz * wz || 1);
  const bx = ox - wx * along, by = (oy - wy * along) * o.squashY, bz = oz - wz * along;
  let kept = smooth(o.nearGone, o.nearWhole, Math.hypot(ox, oy, oz));
  if (along > 0 && along < (step ? o.stepEnd : o.alongEnd)) {
    const tube = o.tubeBase + o.tubeGrow * along;
    kept = Math.min(kept, smooth(tube * (1 - o.tubeSoft), tube * (1 + o.tubeSoft), Math.hypot(bx, by, bz)));
  }
  return 1 - (1 - kept) * strength;
}

// Ease the effect strength toward on (1) or off (0). Pure, frame-rate independent.
export function easeStrength(current, on, dt, o = DEFAULTS) {
  const span = on ? o.fadeIn : o.fadeOut;
  const step = span > 0 ? dt / span : 1;
  return on ? Math.min(1, current + step) : Math.max(0, current - step);
}

// For people who walk about: a whole figure thins out as it comes close to the camera, instead of a hole in a body. Metres.
export const FIGURE = { tall: 1.8, gone: 0.9, whole: 1.9 };

// How much of a figure standing at `root` (its feet) stays visible. Same formula as the shader.
export function figureKept(camera, root, o = FIGURE, strength = 1) {
  const up = Math.max(0, camera.y - root.y - o.tall, root.y - camera.y);
  return 1 - (1 - smooth(o.gone, o.whole, Math.hypot(camera.x - root.x, up, camera.z - root.z))) * strength;
}

const glsl = n => (Number.isInteger(n) ? n.toFixed(1) : String(n));

export function createSeeThrough(options = {}) {
  const o = { ...DEFAULTS, ...options };
  const sightHero = { value: { x: 0, y: -1000, z: 0 } }, sightStrength = { value: 1 };
  const sightFoe = { value: { x: 0, y: -1000, z: 0 } }, sightFoeStrength = { value: 0 };
  const other = o.second ? `
  if (vThin > .5 && sightFoeStrength > 0.) {
    vec3 way = sightFoe-cameraPosition, off = vSight-cameraPosition;
    float along = dot(off,way)/max(dot(way,way),1e-6), tube = ${glsl(o.secondBase)}+${glsl(o.secondGrow)}*along;
    vec3 near = sightHero-cameraPosition;
    float kept = smoothstep(${glsl(o.secondFront * 0.85)},${glsl(o.secondFront)},dot(off,near)/max(dot(near,near),1e-6));
    if (along > 0. && along < .9) kept = min(kept,smoothstep(tube*${glsl(1 - o.secondSoft)},tube*${glsl(1 + o.secondSoft)},length(off-way*along)));
    kept = 1.-(1.-kept)*sightFoeStrength;
    if (kept < fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))*.996+.004) discard;
  }` : '';
  const place = `
  #include <fog_vertex>
  vec4 sightAt = vec4(transformed,1.);
  #ifdef USE_BATCHING
    sightAt = batchingMatrix*sightAt;
  #endif
  #ifdef USE_INSTANCING
    sightAt = instanceMatrix*sightAt;
  #endif
  vSight = (modelMatrix*sightAt).xyz;`;
  const dissolve = marked => `
  #include <clipping_planes_fragment>
  if (vThin > .5 && sightStrength > 0.${o.above == null ? '' : ` && vSight.y > sightHero.y+(${glsl(o.above - o.heroLift)})`}${marked ? ` && (vThin < 1.5 || vSight.y > sightHero.y+(${glsl(o.step - o.heroLift)}))` : ''}) {
    vec3 way = sightHero-cameraPosition, off = vSight-cameraPosition;
    float along = dot(off,way)/max(dot(way,way),1e-6);
    vec3 beside = off-way*along;
    beside.y *= ${glsl(o.squashY)};
    float tube = ${glsl(o.tubeBase)}+${glsl(o.tubeGrow)}*along;
    float kept = smoothstep(${glsl(o.nearGone)},${glsl(o.nearWhole)},length(off));
    if (along > 0. && along < ${marked ? `(vThin > 1.5 ? ${glsl(o.stepEnd)} : ${glsl(o.alongEnd)})` : glsl(o.alongEnd)}) kept = min(kept,smoothstep(tube*${glsl(1 - o.tubeSoft)},tube*${glsl(1 + o.tubeSoft)},length(beside)));
    kept = 1.-(1.-kept)*sightStrength;
    // Threshold spans [.004,1): fully kept pixels never drop, fully gone ones always do.
    if (kept < fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))*.996+.004) discard;
  }${other}`;
  const tag = `see-through ${JSON.stringify(o)}`;

  // Opt in one material. With marked=true only vertices whose `thin` attribute is set dissolve (see markThin).
  function patch(material, marked = false) {
    const before = material.onBeforeCompile, key = material.customProgramCacheKey;
    // three's own key is the text of onBeforeCompile, which is about to be replaced: keep the old text, or two materials
    // with different hooks would share one program.
    const own = key && !Object.hasOwn(material, 'customProgramCacheKey') ? key.call(material) : null;
    material.onBeforeCompile = (shader, renderer) => {
      if (before) before.call(material, shader, renderer);
      shader.uniforms.sightHero = sightHero;
      shader.uniforms.sightStrength = sightStrength;
      if (o.second) { shader.uniforms.sightFoe = sightFoe; shader.uniforms.sightFoeStrength = sightFoeStrength; }
      shader.vertexShader = `${marked ? 'attribute float thin;\n' : ''}varying vec3 vSight; varying float vThin;\n`
        + shader.vertexShader.replace('#include <fog_vertex>', `${place}\nvThin = ${marked ? 'thin' : '1.'};`);
      shader.fragmentShader = `${o.second ? 'uniform vec3 sightFoe; uniform float sightFoeStrength; ' : ''}uniform vec3 sightHero; uniform float sightStrength; varying vec3 vSight; varying float vThin;\n`
        + shader.fragmentShader.replace('#include <clipping_planes_fragment>', dissolve(marked));
    };
    material.customProgramCacheKey = () => `${tag} ${marked} ${own ?? (key ? key.call(material) : '')}`;
    material.needsUpdate = true;
    return material;
  }

  // Opt in the material of a walking figure (skinned or instanced), whose own origin lies at its feet.
  function patchFigure(material, f = FIGURE) {
    const before = material.onBeforeCompile, key = material.customProgramCacheKey;
    const own = key && !Object.hasOwn(material, 'customProgramCacheKey') ? key.call(material) : null;
    material.onBeforeCompile = (shader, renderer) => {
      if (before) before.call(material, shader, renderer);
      shader.uniforms.sightStrength = sightStrength;
      shader.vertexShader = 'uniform float sightStrength;\nvarying float vFigure;\n' + shader.vertexShader.replace('#include <fog_vertex>', `
  #include <fog_vertex>
  vec4 figureRoot = vec4(0.,0.,0.,1.);
  #ifdef USE_INSTANCING
    figureRoot = instanceMatrix*figureRoot;
  #endif
  vec3 figureGap = cameraPosition-(modelMatrix*figureRoot).xyz;
  figureGap.y = max(0.,max(figureGap.y-${glsl(f.tall)},-figureGap.y));
  vFigure = 1.-(1.-smoothstep(${glsl(f.gone)},${glsl(f.whole)},length(figureGap)))*sightStrength;`);
      shader.fragmentShader = 'varying float vFigure;\n' + shader.fragmentShader.replace('#include <clipping_planes_fragment>', `
  #include <clipping_planes_fragment>
  if (vFigure < fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))*.996+.004) discard;`);
    };
    material.customProgramCacheKey = () => `see-through figure ${JSON.stringify(f)} ${own ?? (key ? key.call(material) : '')}`;
    material.needsUpdate = true;
    return material;
  }

  // Each frame: hero feet position; `on` false (cutscene, menu) fades the effect out. foe: point to keep in sight as well, or null.
  function update(hero, dt = 0, on = true, foe = null) {
    if (foe) { sightFoe.value.x = foe.x; sightFoe.value.y = foe.y; sightFoe.value.z = foe.z; }
    sightFoeStrength.value = easeStrength(sightFoeStrength.value, on && !!foe, dt, o);
    sightHero.value.x = hero.x; sightHero.value.y = hero.y + o.heroLift; sightHero.value.z = hero.z;
    sightStrength.value = easeStrength(sightStrength.value, on, dt, o);
  }

  return { patch, patchFigure, update, options: o, uniforms: { sightHero, sightStrength, sightFoe, sightFoeStrength },
    kept: (camera, point, step = false) => keptAt(camera, sightHero.value, point, o, sightStrength.value, step) };
}

// For merged or batched meshes: mark a whole geometry so `patch(material, true)` can share one material:
// true dissolves, false stays, 'step' is ground he may stand on or beside, of which only what rises over his feet dissolves.
export function markThin(geometry, thin, BufferAttribute) {
  const n = geometry.attributes.position.count;
  geometry.setAttribute('thin', new BufferAttribute(new Uint8Array(n).fill(thin === 'step' ? 2 : thin ? 1 : 0), 1));
}
