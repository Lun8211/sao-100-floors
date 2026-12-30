/**
 * The steel of the castle round Floor 31 (lore/world-charter.md, lore/STRATA_BIBLE.md).
 * Far away: the underside of the next floor and the pillars that carry it, 3.5 km off like the true rim of a floor 7 km wide. They are
 * painted on a box round the camera (createFarSteel), so they cannot be clipped and shift correctly as one walks. The sky and the clouds
 * behind them are the shared ones of the tower (sky.js).
 * Near by: the truss that holds the rock of this floor (one mesh, one draw call, not solid, no shadow) and the railings.
 * Units: metres; the grass is at y = -0.1.
 */
import * as THREE from 'three';
import { YARDS } from '../materials/mud-ground.js';
import { move } from './stonework.js';

/** The floor is 7 km wide (floors/floor-031/README.md). */
export const RIM = 3500;
/** The true height is 400 m (environment.yaml). That far away it would stand 6.5 degrees high and hide the underside, so it is stretched. */
export const CEILING = 900;
export const PILLARS = 10;
const LOOKOUT = Math.atan2(YARDS.lookout.z, YARDS.lookout.x);

const vertexShader = /* glsl */ `
  varying vec3 vWay;
  void main() {
    vWay = position;
    gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position.z = gl_Position.w * 0.999999; // behind everything
  }
`;
const fragmentShader = /* glsl */ `
  uniform vec3 sunWay; uniform vec3 sunGlow; uniform vec3 tone; uniform float haze; uniform float night;
  varying vec3 vWay;
  float spot(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  // Share of the pixel covered by a bar of width w round every whole t; it turns into a flat tone before it can flicker.
  float bars(float t, float w, float pixel) {
    float share = min(clamp((0.5 * w - (0.5 - abs(fract(t) - 0.5))) / pixel + 0.5, 0.0, 1.0), w / pixel);
    return mix(share, w, smoothstep(0.35, 0.9, pixel));
  }
  void main() {
    const float R = ${RIM.toFixed(1)}; const float H = ${CEILING.toFixed(1)}; const float N = ${PILLARS.toFixed(1)}; const float TURN = 6.2831853;
    vec3 way = normalize(vWay); vec3 eye = cameraPosition;
    float pixel = max(length(fwidth(way)), 0.0002);
    float flat_ = max(length(way.xz), 0.0001); vec2 d = way.xz / flat_; vec2 o = eye.xz; float up = min(eye.y, 300.0);
    float b = dot(o, d); float reach = -b + sqrt(max(b * b - dot(o, o) + R * R, 0.0));   // to the rim
    float y = up + way.y / flat_ * reach; float blur = pixel * reach;
    float low = 1.0 - smoothstep(0.3, 0.65, sunWay.y);            // 1 = the sun shines in from the side, through the gap
    float facing = dot(d, normalize(sunWay.xz + 0.0001)); float glow = low * pow(max(facing, 0.0), 3.0); float dim = 1.0 - 0.3 * low * smoothstep(0.35, -0.8, facing);
    vec3 stone = mix(tone, vec3(dot(tone, vec3(0.3, 0.55, 0.15))), 0.3);
    vec3 col = vec3(0.0); float cover = 0.0;
    // pillars: few, vast and smooth, pale with distance, broad where they meet the next floor
    float a = (atan(o.y + d.y * reach, o.x + d.x * reach) - ${LOOKOUT.toFixed(5)}) / TURN * N;
    float off = (fract(a) - 0.5) * TURN * R / N;
    float wide = 62.0 + 46.0 * pow(smoothstep(H - 170.0, H, y), 2.0);
    float side = clamp(off / wide, -1.0, 1.0); vec2 across = vec2(-d.y, d.x);
    float lit = dot(normalize(across * side - d * sqrt(1.0 - side * side)), normalize(sunWay.xz + 0.0001));
    float shaft = clamp((wide - abs(off)) / blur + 0.5, 0.0, 1.0) * step(y, H) * smoothstep(-60.0, 330.0, y) * (0.86 - 0.5 * haze);
    if (shaft > 0.0) { cover = shaft; col = (stone * (0.74 + 0.2 * lit) + sunGlow * 0.1 * max(lit, 0.0)) * (1.0 - 0.05 * bars(y / 225.0, 0.03, blur / 225.0)) + sunGlow * glow * 0.12; }
    // Underside of the next floor: a smooth lid of stone and steel, pale and solid towards the rim. Overhead the artificial sky on it takes over.
    float under = clamp((y - H) / blur + 0.5, 0.0, 1.0);
    if (under > 0.0) {
      float far = (H - up) / max(way.y, 0.02); float r = length(o + way.xz * far); float away = smoothstep(900.0, 3700.0, far);
      float along = pixel * far; float ring = max(bars((r - 180.0) / 830.0, 0.03, along / max(way.y, 0.1) / 830.0) * step(1400.0, r), smoothstep(R - 150.0, R - 110.0, r));
      vec3 plate = stone * (0.9 - 0.09 * ring * (1.0 - 0.6 * haze)) + sunGlow * glow * 0.3 * away;
      float lid = under * mix(0.08, 0.72, away) * (1.0 - 0.35 * night) * (1.0 - 0.6 * pow(max(dot(way, sunWay), 0.0), 300.0));   // the sun on it shines through
      col = mix(col, plate, under); cover = mix(cover, lid, under);
    }
    if (cover < 0.004) discard;
    col *= dim;
    gl_FragColor = vec4(col, cover);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb += (spot(gl_FragCoord.xy) - 0.5) / 255.0;
  }
`;

/**
 * The far steel: { mesh, update(camera, lighting, haze) }; `lighting` as in AincradSky. One draw call over the shared sky and its
 * stars and before the smoke and mist. The lookout faces the gap between two pillars.
 */
export function createFarSteel() {
  const uniforms = { sunWay: { value: new THREE.Vector3(0, 1, 0) }, sunGlow: { value: new THREE.Color() }, tone: { value: new THREE.Color() }, haze: { value: 0 }, night: { value: 0 } };
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, side: THREE.BackSide, transparent: true, depthWrite: false }));
  mesh.name = 'far_steel'; mesh.frustumCulled = false; mesh.renderOrder = -50;   // the shared sky ends at -80
  return {
    mesh,
    update(camera, { keyDir, keyColor, keyIntensity, fogColor, night }, haze) {
      uniforms.sunWay.value.copy(keyDir); uniforms.sunGlow.value.copy(keyColor).multiplyScalar(keyIntensity * 0.12);
      uniforms.tone.value.copy(fogColor); uniforms.haze.value = haze; uniforms.night.value = night;
    },
  };
}

/** Steel plates with seams, rivets and streaks of rust; one tile is 8 m. */
function plates() {
  const size = 256; const canvas = document.createElement('canvas'); canvas.width = canvas.height = size; const c = canvas.getContext('2d');
  let seed = 31107; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  c.fillStyle = '#8d9499'; c.fillRect(0, 0, size, size);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const v = 128 + rnd() * 40; c.fillStyle = `rgba(${v},${v + 4},${v + 8},0.7)`; c.fillRect(i * 128, j * 128, 128, 128); }
  for (let i = 0; i < 70; i++) { const x = rnd() * size; const y = Math.floor(rnd() * 2) * 128 + 4; const long = 20 + rnd() * 90; const g = c.createLinearGradient(0, y, 0, y + long); g.addColorStop(0, `rgba(96,62,40,${0.12 + rnd() * 0.3})`); g.addColorStop(1, 'rgba(96,62,40,0)'); c.fillStyle = g; c.fillRect(x, y, 1 + rnd() * 5, long); }
  c.fillStyle = '#3a3f44'; for (const at of [0, 128]) { c.fillRect(at, 0, 3, size); c.fillRect(0, at, size, 3); }
  for (const at of [0, 128]) for (let k = 8; k < size; k += 16) for (const off of [10, 121]) for (const [x, y] of [[at + off, k], [k, at + off]]) { c.fillStyle = '#4b5157'; c.beginPath(); c.arc(x + 1, y + 1, 3.2, 0, 7); c.fill(); c.fillStyle = '#c3c9cd'; c.beginPath(); c.arc(x, y, 2.4, 0, 7); c.fill(); }
  const map = new THREE.CanvasTexture(canvas); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; return map;
}

/** Collects quads and square bars. */
function collector() {
  const position = []; const normal = []; const uv = []; const index = []; const n = new THREE.Vector3(); const e = new THREE.Vector3();
  const quad = (a, b, c, d, scale = 8) => { // counter-clockwise from the outside
    n.subVectors(b, a).cross(e.subVectors(d, a)).normalize(); const k = position.length / 3; const w = a.distanceTo(b) / scale; const h = a.distanceTo(d) / scale;
    for (const p of [a, b, c, d]) { position.push(p.x, p.y, p.z); normal.push(n.x, n.y, n.z); }
    uv.push(0, 0, w, 0, w, h, 0, h); index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  const up = new THREE.Vector3(0, 1, 0);
  /** Bar from a to b: four sides, no ends. */
  const bar = (a, b, w, h) => {
    const along = b.clone().sub(a).normalize(); const side = along.clone().cross(up).normalize().multiplyScalar(w / 2); const top = side.clone().cross(along).normalize().multiplyScalar(h / 2);
    const at = (p, s, t) => p.clone().addScaledVector(side, s).addScaledVector(top, t); const ring = [[1, -1], [1, 1], [-1, 1], [-1, -1]];
    ring.forEach(([s, t], i) => { const [s2, t2] = ring[(i + 1) % 4]; quad(at(a, s, t), at(b, s, t), at(b, s2, t2), at(a, s2, t2)); });
  };
  const geometry = () => {
    const g = new THREE.BufferGeometry(); const set = (name, list, size) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    set('position', position, 3); set('normal', normal, 3); set('uv', uv, 2); g.setIndex(index); return g;
  };
  return { bar, geometry };
}

const at = (a, r, y) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);

/** Two rings with struts between them, half sunk in the cliff, so that the steel shows where the rock has broken away. */
function truss({ bar }) {
  const n = 80; const [high, low] = [[345.5, -14], [344, -31]]; const p = ([r, y], k) => at((k / n) * Math.PI * 2, r, y);
  for (let k = 0; k < n; k++) { bar(p(high, k), p(high, k + 1), 1.5, 2.4); bar(p(low, k), p(low, k + 1), 1.5, 2); bar(k % 2 ? p(high, k) : p(low, k), k % 2 ? p(low, k + 1) : p(high, k + 1), 0.9, 1); }
}

/** The truss; the scene owns it. */
export function createSteelRim() {
  const parts = collector(); truss(parts);
  const mesh = new THREE.Mesh(parts.geometry(), new THREE.MeshStandardMaterial({ map: plates(), color: 0x7f8890, roughness: 0.62, metalness: 0.35 }));
  mesh.name = 'steel_rim'; return mesh;
}

// ---------- railings, drawn with the builder of building-kit.js ----------

/** Riveted steel railing from a to b ([x, y, z]). */
export function steelRail(kit, a, b, { height = 1.15, gap = 1.9, posts = true } = {}) {
  const A = new THREE.Vector3(...a); const B = new THREE.Vector3(...b); const n = Math.max(1, Math.round(A.distanceTo(B) / gap)); const up = (p, y) => [p.x, p.y + y, p.z]; const yaw = Math.atan2(B.x - A.x, B.z - A.z);
  kit.beam(up(A, height), up(B, height), 0.13, 0.15, 'steel'); for (const y of kit.detail ? [0.3, 0.58, 0.86] : [0.45, 0.8]) kit.beam(up(A, y), up(B, y), 0.05, 0.07, 'iron');
  if (!posts) return;
  for (let i = 0; i <= n; i++) {
    const p = A.clone().lerp(B, i / n); kit.box('iron', [0.16, height, 0.22], up(p, height / 2), [0, yaw, 0]); kit.box('iron', [0.34, 0.07, 0.42], up(p, 0.035), [0, yaw, 0]);
    if (kit.detail) for (const y of [0.3, 0.58, 0.86]) for (const s of [-1, 1]) kit.box('steel', [0.05, 0.05, 0.05], [p.x + Math.cos(yaw) * s * 0.1, p.y + y, p.z - Math.sin(yaw) * s * 0.1], [0, yaw, 0]);
  }
}

/** What is left of the old railing at the edge of the wood: x along the edge, +z over the drop. */
function brokenRail(kit) {
  steelRail(kit, [-5, 0, 0], [-1.2, 0, 0]); kit.beam([-1.2, 1.15, 0], [0.7, 0.35, 0.5], 0.13, 0.15, 'steel'); kit.beam([-1.2, 0.58, 0], [0.2, 0.2, 0.25], 0.05, 0.07, 'iron');
  kit.box('iron', [0.16, 1.1, 0.22], [1.5, 0.42, 0.25], [0.5, 0, 0.35]); steelRail(kit, [3, 0, 0], [5, 0, 0], { gap: 2 });
}

/** [name, draw(kit), matrix, centre, distance of the detailed version], as outskirtWorks(). `rim(a)` = distance of the edge in that direction. */
export function rimRailings(rim) {
  return [0.18, 0.31, 0.44, 0.54, 0.77, -0.1, -0.34].map((off) => {
    const a = off; const r = rim(a) - 2.4; const p = at(a, r, -0.12);
    return ['edge-rail', brokenRail, move(p.x, p.y, p.z, Math.PI / 2 - a), p.clone().setY(1), 40, 'field'];
  });
}
