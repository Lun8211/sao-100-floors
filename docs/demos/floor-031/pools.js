/**
 * Standing water of Floor 31. In lasting rain the joints between the stones fill first, then puddles grow in the hollows; afterwards they dry slowly.
 * The order (wet, joints, puddles) and the look of water (smooth, darker below, level surface) follow the ideas of S. Lagarde,
 * "Water drop 2b: Dynamic rain and its effects"; the code is our own. Where water can stand comes from waterBeds() of walk-ground.js.
 * It is drawn by the materials of the ground themselves: no extra meshes or draw calls.
 */
import * as THREE from 'three';

const FILL = 80;           // seconds of rain until the puddles are full
const DRY = 150;           // seconds until they are gone
const GROUND = {           // material or mesh name -> how much of the water soaks away
  cobble: 0, limestone: 0.04, stone_dark: 0, teleport_gate_paving: 0.04, teleport_gate_carved: 0.04, buildings_stone: 0.02, buildings_plaster: 0.06,
  mud_ground: 0.04, dirt: 0.04, arena_sand: 0.17, sand: 0.17, grass_land: 0.2, forest_litter: 0.2,
};

const PARS = /* glsl */`
uniform sampler2D poolBed; uniform vec4 poolArea; uniform float poolRise; uniform float poolRain; uniform float poolTime; uniform float poolSoak;
float poolSpot(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float poolLump(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(poolSpot(i), poolSpot(i + vec2(1.0, 0.0)), f.x), mix(poolSpot(i + vec2(0.0, 1.0)), poolSpot(i + 1.0), f.x), f.y); }
// Slope of the rings of falling drops: one drop at a time in each square, somewhere new every time.
vec2 poolRings(vec2 p, float shift) {
  vec2 cell = floor(p); float t = poolTime * 1.1 + poolSpot(cell + shift) * 7.0; float turn = floor(t); t -= turn;
  vec2 way = fract(p) - 0.3 - 0.4 * vec2(poolSpot(cell + turn * 1.7 + shift), poolSpot(cell.yx + turn * 2.3 + shift)); float d = length(way);
  float ring = d - t * 0.3;
  return way / max(d, 1e-3) * sin(ring * 70.0) * smoothstep(0.075, 0.0, abs(ring)) * (1.0 - t);
}
`;
const WATER = /* glsl */`
float poolDeep = 0.0; float poolWall = 0.0;
if (poolRise > 0.0) {
  mat3 poolBack = transpose(mat3(viewMatrix)); vec3 poolAt = cameraPosition - poolBack * vViewPosition;
  vec2 poolUv = (poolAt.xz - poolArea.xy) * poolArea.zw; vec2 poolStep = poolArea.zw * 0.36;
  float bed = (textureLod(poolBed, poolUv, 0.0).r * 2.0 + textureLod(poolBed, poolUv + poolStep, 0.0).r + textureLod(poolBed, poolUv - poolStep, 0.0).r + textureLod(poolBed, poolUv + vec2(poolStep.x, -poolStep.y), 0.0).r + textureLod(poolBed, poolUv + vec2(-poolStep.x, poolStep.y), 0.0).r) / 6.0;
  if (bed > 0.05 && (poolBack * nonPerturbedNormal).y > 0.96) {
    float far = length(vViewPosition);
    float lie = 0.62 * poolLump(poolAt.xz * 0.36) + 0.28 * poolLump(poolAt.xz * 1.1 + 5.0) + 0.1 * poolLump(poolAt.xz * 3.7);
    float joint = smoothstep(0.02, 0.3, 1.0 - dot(normal, nonPerturbedNormal));   // the edges of stones lie lower than their tops
    float level = poolRise * smoothstep(0.05, 0.42, bed);
    float puddle = level * 0.48 - poolSoak + (bed - 0.5) * 0.5 - lie + joint * 0.05;
    float seam = joint * smoothstep(0.05, 0.4, level - poolSoak) * 0.55 * (1.0 - smoothstep(12.0, 30.0, far));
    poolDeep = max(smoothstep(-0.035, 0.05, puddle), seam);
    if (poolDeep > 0.003) {
      vec2 slope = 0.012 * (vec2(poolLump(poolAt.xz * 2.3 + poolTime * 0.5), poolLump(poolAt.zx * 2.3 - poolTime * 0.4)) - 0.5);
      if (far < 16.0 && poolRain > 0.01) slope += (poolRings(poolAt.xz * 1.9, 0.0) + poolRings(poolAt.xz * 2.7 + 0.37, 11.0)) * 0.3 * poolRain * (1.0 - smoothstep(7.0, 16.0, far));
      vec3 still = normalize(vec3(slope.x, 1.0, slope.y));
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.46, 0.5), poolDeep);
      roughnessFactor = mix(roughnessFactor, 0.045, poolDeep); metalnessFactor *= 1.0 - poolDeep;
      normal = normalize(mix(normal, mat3(viewMatrix) * still, poolDeep));
      // Does the mirrored ray meet a wall? Then the water shows dark stone there and not the sky.
      vec3 ray = reflect(normalize(poolAt - cameraPosition), still); ray.y = max(ray.y, 0.01);
      float go = 0.4;
      for (int i = 0; i < POOL_STEPS; i++) {
        vec3 q = poolAt + ray * go; float top = textureLod(poolBed, (q.xz - poolArea.xy) * poolArea.zw, 0.0).g * 102.0 - 30.0;
        poolWall = max(poolWall, smoothstep(-0.2 - go * 0.09, 0.2 + go * 0.09, top - q.y) * (1.0 - smoothstep(16.0, 34.0, go))); go = go * POOL_STRIDE + 0.12;
      }
    }
  }
}
`;
const MIRROR = /* glsl */`
reflectedLight.indirectSpecular *= mix(1.0, mix(1.7, 0.45, poolWall) * (1.0 + 2.2 * saturate(dot(normal, normalize(vViewPosition)))), poolDeep);   // clearer from above than in nature
`;

export function createPools({ phone = false } = {}) {
  const none = new THREE.DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true;
  const uniforms = { poolBed: { value: none }, poolArea: { value: new THREE.Vector4(0, 0, 1, 1) }, poolRise: { value: 0 }, poolRain: { value: 0 }, poolTime: { value: 0 } };
  const done = new Set(); let rise = 0; let ready = false;
  return {
    /** Teach the ground materials below `root` to hold water. Before the first frame, so that nothing has to be compiled twice. */
    prepare(root) {
      root.traverse((object) => {
        for (const material of [object.material].flat()) {
          const soak = GROUND[material?.name] ?? GROUND[object.name];
          if (soak === undefined || !material.isMeshStandardMaterial || done.has(material)) continue;
          done.add(material);
          const before = material.onBeforeCompile; const key = material.customProgramCacheKey();
          material.onBeforeCompile = function compile(shader, renderer) {
            before.call(this, shader, renderer); Object.assign(shader.uniforms, uniforms, { poolSoak: { value: soak } });
            shader.fragmentShader = `#define POOL_STEPS ${phone ? '5\n#define POOL_STRIDE 1.9' : '16\n#define POOL_STRIDE 1.22'}\n${shader.fragmentShader}`
              .replace('void main() {', `${PARS}\nvoid main() {`)
              .replace('#include <lights_physical_fragment>', `${WATER}\n#include <lights_physical_fragment>`)
              .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${MIRROR}`);
          };
          material.customProgramCacheKey = () => `${key}|pools`;
          material.needsUpdate = true;
        }
      });
    },
    /** `beds`: waterBeds() of walk-ground.js. */
    setBeds({ x0, z0, nx, nz, cell, data }) {
      if (ready) return;
      const texture = new THREE.DataTexture(data, nx, nz, THREE.RGFormat); texture.magFilter = texture.minFilter = THREE.LinearFilter; texture.unpackAlignment = 1; texture.needsUpdate = true;
      uniforms.poolBed.value = texture; uniforms.poolArea.value.set(x0, z0, 1 / (nx * cell), 1 / (nz * cell)); ready = true;
    },
    /** Rooms share these materials and stay dry; the next update() brings the water back. */
    hide() { uniforms.poolRise.value = 0; },
    /** raining: is it raining on the town; rings: 0 to 1, how much of it falls now. */
    update(dt, raining, rings, calm = false) {
      rise = THREE.MathUtils.clamp(rise + (raining ? dt / FILL : -dt / DRY), 0, 1);
      uniforms.poolRise.value = ready ? rise : 0; uniforms.poolRain.value = rings; uniforms.poolTime.value = (uniforms.poolTime.value + dt * (calm ? 0.3 : 1)) % 3600;
    },
    /** For tests and pictures: jump to a level, 0 to 1. */
    setRise(to) { rise = to; },
    state: () => ({ rise, ready, materials: done.size }),
    dispose() { none.dispose(); uniforms.poolBed.value.dispose(); done.clear(); },
  };
}
