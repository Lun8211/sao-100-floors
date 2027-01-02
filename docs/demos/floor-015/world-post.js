// ai_assisted: true · human_reviewed: true
/**
 * SAO 100 Floors — Floor 015 light and film pipeline
 *   Pass 1: the world into a linear half-float target (MSAA where the driver allows it) + depth
 *   Pass 2: quarter size: highlights for the bloom (RGB, with mipmaps) and sunlit air marched through the shadow maps (A)
 *   Pass 3: half size: occlusion (A) and one bounce of light (RGB) with a visibility bitmask, then a 4x4 clean-up
 *           (Therrien, Levesque, Gilet 2023, "Screen Space Indirect Lighting with Visibility Bitmask")
 *   Pass 4: light shafts, two-scale bloom, the floor's film curve (world-grade.js), sRGB, mood, vignette
 *
 * Strictly native Three.js r170 + WebGL 2 + raw GLSL (no EffectComposer, no second scene pass).
 */

import * as THREE from 'three';
import { skylight } from './world-skylight.js';
import { FILM } from './world-grade.js';

export const BLOOM_LAYER = 1;

export function createFloor15PostPipeline(renderer, scene, camera) {
  if (!renderer.capabilities.isWebGL2) return null;

  const supportsFloatRt = !!(
    renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float')
  );
  const rtType = supportsFloatRt ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const makeSurface = (samples) => {
    const t = new THREE.WebGLRenderTarget(2, 2, { type: rtType, samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    t.depthTexture = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType);
    return t;
  };
  const complete = (t) => {
    const gl = renderer.getContext(), prev = renderer.getRenderTarget();
    renderer.setRenderTarget(t);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    renderer.setRenderTarget(prev);
    return ok;
  };
  // Some drivers refuse multisampling together with a depth texture: ask once, before anything is built on it.
  let surface = makeSurface(4);
  if (!complete(surface)) { surface.depthTexture.dispose(); surface.dispose(); surface = makeSurface(0); }

  let broken = false;
  let needsFboCheck = true;

  const light = new THREE.WebGLRenderTarget(2, 2, {
    type: rtType,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter
  });

  const halfTarget = () => new THREE.WebGLRenderTarget(2, 2, { type: rtType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const rawBounce = halfTarget(), bounce = halfTarget(), halfTexel = { value: new THREE.Vector2(1 / 640, 1 / 360) };

  const texel = { value: new THREE.Vector2(1 / 1280, 1 / 720) };
  const stretch = { value: new THREE.Vector2(1, 1) };
  const frustum = { value: new THREE.Vector2(camera.near, camera.far) };
  // The sun's two shadow maps: sharp around the player, coarse over the town. Marching them gives real shafts of light.
  const air = { near: { value: null }, far: { value: null }, nearM: { value: new THREE.Matrix4() }, farM: { value: new THREE.Matrix4() },
    toWorld: { value: new THREE.Matrix4() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Vector3() } };
  const aim = new THREE.Vector3();
  let sun, farSun;
  function lightAir() {
    if (!sun?.parent) [sun, farSun] = scene.children.filter((n) => n.isDirectionalLight && n.castShadow);
    const col = air.sunCol.value.set(0, 0, 0), a = sun?.shadow.map?.texture, b = farSun?.shadow.map?.texture;
    air.near.value = a || b || null; air.far.value = b || a || null;
    // Depth reconstruction also drives tide occlusion and local lights without shadows.
    air.toWorld.value.copy(camera.matrixWorld);
    uSunView.value.w = 0;
    if (!sun?.visible || !a || !sun.shadow.intensity) return;
    air.nearM.value.copy(sun.shadow.matrix); air.farM.value.copy((b ? farSun : sun).shadow.matrix);
    air.sunDir.value.copy(sun.position).sub(aim.copy(sun.target.position)).normalize();
    aim.copy(air.sunDir.value).transformDirection(camera.matrixWorldInverse); uSunView.value.set(aim.x, aim.y, aim.z, 1);
    col.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(sun.intensity * THREE.MathUtils.smoothstep(air.sunDir.value.y, 0.0, 0.12));
  }
  const walkers = { walk: { value: null }, walkM: { value: new THREE.Matrix4() }, uWalk: { value: 0 } };
  const uWaterline = { value: 0 };
  const uDusk = { value: 0.0 }, uExposure = { value: 1 }, uShaft = { value: 0.05 }, uBounce = { value: 0.85 }, uSunView = { value: new THREE.Vector4() };
  const uMoodTint = { value: new THREE.Vector3(1.0, 1.0, 1.0) };
  const uLamps = { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, uLampAir = { value: 0 }, uNight = { value: 0 };
  const uAirLift = { value: new THREE.Vector3(0.004, 0.007, 0.014) };
  const uBloomStrength = { value: 0.30 };
  const uVignette = { value: 0.26 };
  const uDangerPulse = { value: 0.0 };

  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.PlaneGeometry(2, 2);
  const vertexShader = /* glsl */ `
    varying vec2 coord;
    void main() {
      coord = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `;

  function makePass(fragmentShader, uniforms) {
    const mat = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(quad, mat);
    mesh.frustumCulled = false;
    const passScene = new THREE.Scene();
    passScene.add(mesh);
    return { passScene, mat };
  }

  // Pass 2: highlights for the bloom, and the light the sun leaves in the air between the eye and the wall
  const bloomPassObj = makePass(
    /* glsl */ `
      #include <packing>
      varying vec2 coord;
      uniform float uEvening; uniform sampler2D picture, depth, near, far;
      uniform mat4 nearM, farM, toWorld;
      uniform vec3 sunDir, sunCol;
      uniform vec2 texel, frustum, stretch;
      float lit(vec3 p) {
        vec3 q = (nearM * vec4(p, 1.0)).xyz;
        vec2 e = abs(q.xy - 0.5);
        if (max(e.x, e.y) < 0.49) return step(q.z - 0.0008, unpackRGBAToDepth(texture2D(near, q.xy)));
        q = (farM * vec4(p, 1.0)).xyz; e = abs(q.xy - 0.5);
        if (max(e.x, e.y) < 0.49) return step(q.z - 0.0012, unpackRGBAToDepth(texture2D(far, q.xy)));
        return 1.0;
      }
      float sunlitAir() {
        if (sunCol.r + sunCol.g <= 0.0) return 0.0;
        float d = texture2D(depth, coord).r;
        float z = frustum.x * frustum.y / (frustum.y + d * (frustum.x - frustum.y));
        vec3 eye = toWorld[3].xyz, ray = mat3(toWorld) * vec3((coord - 0.5) * stretch, -1.0);
        float unit = length(ray), reach = min(z * unit, 190.0); ray /= unit;
        float c = dot(ray, sunDir);
        // Forward scattering: a wide haze plus a tight glow around the sun.
        float phase = 0.05 + 0.30 * pow(max(0.0, 0.5 + 0.5 * c), 4.0) + 0.95 * pow(max(0.0, c), 40.0);
        float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float sum = 0.0, before = 0.0;
        for (int i = 0; i < 20; i++) {
          float k = (float(i) + jitter) / 20.0, t = reach * k * k * 0.75 + reach * k * 0.25;
          sum += lit(eye + ray * t) * (t - before) * exp(-t * 0.0065);
          before = t;
        }
        return sum * phase;
      }
      void main() {
        vec3 acc = vec3(0.0);
        for (int i = 0; i < 4; i++) {
          vec2 p = vec2(float(i - (i / 2) * 2), float(i / 2)) * 2.0 - 1.0;
          vec3 c = min(max(texture2D(picture, coord + texel * p).rgb, vec3(0.0)), vec3(12.0));
          float lum = max(max(c.r, c.g), c.b);
          acc += c / (1.0 + c * 0.16) * smoothstep(mix(0.62,0.84,uEvening), mix(1.7,2.2,uEvening), lum);
        }
        gl_FragColor = vec4(acc * 0.25, min(sunlitAir() * 0.01, 4.0));
      }
    `,
    { picture: { value: surface.texture }, depth: { value: surface.depthTexture }, texel, frustum, stretch, ...air, uEvening: skylight.uEvening }
  );

  const VIEW = /* glsl */ `
      varying vec2 coord;
      uniform vec2 texel, halfTexel, stretch, frustum;
      uniform sampler2D depth;
      // A half-size pixel looks at the corner between four full-size ones. Rounding used to pick the upper row on one line and
      // the lower on the next, which drew faint straight lines across flat ground: always take the same one, at its own centre.
      vec2 centre(vec2 uv) { return (floor(uv / texel + 0.25) + 0.5) * texel; }
      float zAt(vec2 uv) { uv = centre(uv); return frustum.x * frustum.y / (frustum.y + texture2D(depth, uv).r * (frustum.x - frustum.y)); }
      vec3 eye(vec2 uv) { uv = centre(uv); return vec3((uv - 0.5) * stretch, -1.0) * zAt(uv); }
  `;
  const bouncePassObj = makePass(
    /* glsl */ `
      ${VIEW}
      uniform sampler2D picture;
      vec3 slope(vec3 p, vec2 delta) {
        vec3 a = eye(coord + delta) - p, b = p - eye(coord - delta);
        return abs(a.z) < abs(b.z) ? a : b;
      }
      float count(uint v) { v = v - ((v >> 1u) & 0x55555555u); v = (v & 0x33333333u) + ((v >> 2u) & 0x33333333u); return float((((v + (v >> 4u)) & 0x0F0F0F0Fu) * 0x01010101u) >> 24u); }
      void main() {
        float z = zAt(coord);
        if (z > 420.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
        vec3 p = eye(coord), n = normalize(cross(slope(p, vec2(texel.x, 0.0)), slope(p, vec2(0.0, texel.y)))), v = normalize(-p);
        p += n * z * 0.0012;
        ivec2 cell = ivec2(gl_FragCoord.xy) & 3; int id = cell.x + cell.y * 4;
        // 16 directions and 16 step offsets in a 4x4 tile: the clean-up pass averages exactly one tile.
        float order = float((id * 7 + cell.y * 3) & 15), shift = (float((id * 11 + 5) & 15) + 0.5) / 16.0;
        float reach = clamp(z * 0.22, 1.0, 16.0), thick = 0.22 + reach * 0.10; vec3 light = vec3(0.0); float open = 0.0;
        for (int s = 0; s < 2; s++) {
          float turn = (order / 16.0 + float(s) * 0.5) * 3.14159265; vec2 dir = vec2(cos(turn), sin(turn));
          vec3 plane = normalize(cross(vec3(dir, 0.0), v)), flatN = n - plane * dot(n, plane); float len = length(flatN);
          float tilt = -sign(dot(flatN, cross(v, plane))) * acos(clamp(dot(flatN / max(len, 1e-4), v), -1.0, 1.0));
          uint hidden = 0u;
          for (int side = 0; side < 2; side++) {
            float sgn = side == 0 ? 1.0 : -1.0;
            for (int i = 0; i < 7; i++) {
              float k = (float(i) + shift) / 7.0; k = k * k + 0.012;
              vec2 uv = coord + dir * sgn * max(k * reach / z / stretch, texel * (1.5 + float(i)));
              if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
              vec3 d = eye(uv) - p; float dist = length(d); vec3 l = d / max(dist, 1e-4);
              if (dist > reach * 2.0) continue;
              vec2 h = acos(clamp(vec2(dot(l, v), dot(normalize(d - v * thick), v)), -1.0, 1.0));
              h = clamp((-sgn * h - tilt + 1.5707963) / 3.14159265, 0.0, 1.0); if (sgn > 0.0) h = h.yx;
              uint a = uint(h.x * 32.0), w = uint(ceil((h.y - h.x) * 32.0)); if (w == 0u || a > 31u) continue;
              uint bits = (w > 31u ? 0xFFFFFFFFu : ((1u << w) - 1u)) << a, fresh = bits & ~hidden; hidden |= bits;
              float facing = dot(n, l);
              if (fresh != 0u && facing > 0.0) light += min(max(texture2D(picture, uv).rgb, vec3(0.0)), vec3(2.5)) * facing * count(fresh) / 32.0;
            }
          }
          open += 1.0 - count(hidden) / 32.0;
        }
        float fade = 1.0 - smoothstep(240.0, 420.0, z);
        gl_FragColor = vec4(light * 0.5 * fade, mix(1.0, pow(clamp(open * 0.5 * 1.12, 0.0, 1.0), 1.35), fade));
      }
    `,
    { picture: { value: surface.texture }, depth: { value: surface.depthTexture }, texel, halfTexel, frustum, stretch }
  );
  const cleanDir = { value: new THREE.Vector2(1 / 640, 0) };
  const cleanPassObj = makePass(
    /* glsl */ `
      ${VIEW}
      uniform sampler2D raw;
      uniform vec2 uDir;
      void main() {
        float z = zAt(coord); vec4 sum = texture2D(raw, coord) * 0.05; float w = 0.05;
        for (int i = 0; i < 4; i++) {
          vec2 uv = coord + (float(i) - 1.5 + 0.001) * uDir;
          float g = exp(-abs(zAt(uv) - z) / (0.012 * z + 0.03)); sum += texture2D(raw, uv) * g; w += g;
        }
        gl_FragColor = sum / w;
      }
    `,
    { raw: { value: rawBounce.texture }, uDir: cleanDir, depth: { value: surface.depthTexture }, texel, halfTexel, frustum, stretch }
  );

  // Pass 4: light around each point, shafts, bloom and the film curve
  const compositePassObj = makePass(
    /* glsl */ `
      varying vec2 coord;
      uniform sampler2D picture, depth, light, bounce;
      uniform vec2 texel, halfTexel, stretch, frustum;
      uniform vec4 uLamps[6]; uniform float uLampAir, uNight;
      uniform float uBounce; uniform vec4 uSunView; uniform sampler2D near, walk; uniform mat4 nearM, toWorld, walkM; uniform float uWalk;
      #include <packing>
      uniform float dusk, uWaterline, uEvening;
      uniform vec3 uMoodTint, uAirLift;
      uniform float uBloomStrength, uVignette, uDangerPulse, uExposure, uShaft;
      uniform vec3 sunCol;
      ${FILM}

      vec2 centre(vec2 uv) { return (floor(uv / texel + 0.25) + 0.5) * texel; }
      float zAt(vec2 uv) {
        float d = texture2D(depth, centre(uv)).r;
        return frustum.x * frustum.y / (frustum.y + d * (frustum.x - frustum.y));
      }

      vec3 eye(vec2 uv) {
        return vec3((uv - 0.5) * stretch, -1.0) * zAt(uv);
      }

      // The half-size light is spread over the full picture, but never across an edge in depth.
      vec4 around(float z, vec2 slope) {
        vec2 q = coord / halfTexel - 0.5, i = floor(q), f = q - i; vec4 sum = vec4(0.0), best = vec4(0.0, 0.0, 0.0, 1.0); float w = 0.0, nearest = 1e9, lo = 1.0;
        for (int k = 0; k < 4; k++) {
          vec2 o = vec2(float(k - (k / 2) * 2), float(k / 2)), uv = (i + o + 0.5) * halfTexel, b = mix(1.0 - f, f, o);
          float zu = zAt(uv), far = abs(zu - z), g = (b.x * b.y + 0.02) * exp(-far / (0.02 * z + 0.02)); vec4 v = texture2D(bounce, uv);
          // A sample down in a crack knows the shade of the crack, not of the slate or block beside it.
          bool sunk = zu - z - dot(slope, floor(uv / texel) - floor(coord / texel)) > 0.006 + 0.0006 * z; if (sunk) g *= 0.06;
          sum += v * g; w += g; if (far < nearest) { nearest = far; best = v; } if (!sunk && far < 0.12 + 0.02 * z) lo = min(lo, v.a);
        }
        // Thin things may have no half-size sample of their own: take the one closest in depth, never an invented value.
        // Where two faces meet, one half-size sample often has no usable normal and reports open sky: a bright line along every
        // door and arch. The darkest neighbour on the same spot is the honest one.
        sum = (sum + best * 0.02) / (w + 0.02); sum.a = mix(sum.a, min(sum.a, lo), 0.75); return sum;
      }

      // Contact shadow: a short walk through the depth picture towards the sun closes the gap that the shadow map's bias
      // leaves under feet, benches, sills and doors. Only where the map says the sun arrives.
      float touching(vec3 p, float facing, float fine) { // fine 0: only people and beasts, no blade against blade
        float z = -p.z; if (uSunView.w <= 0.0 || z > 60.0 || facing <= 0.0) return 1.0;
        vec3 q = (nearM * toWorld * vec4(p, 1.0)).xyz;
        float lit = 1.0; // the map's own shade already took the sun away here
        if (max(abs(q.x - 0.5), abs(q.y - 0.5)) < 0.49) {
          lit = 0.0; vec2 cell = 1.0 / vec2(textureSize(near, 0));
          for (int i = 0; i < 4; i++) lit += 0.25 * (1.0 - smoothstep(0.0003, 0.0009, q.z - unpackRGBAToDepth(texture2D(near, q.xy + (vec2(float(i / 2), float(i - i / 2 * 2)) * 2.0 - 1.0) * cell))));
        }
        if (lit <= 0.0) return 1.0;
        float len = 0.28 + z * 0.018, jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), hit = 0.0;
        if (fine > 0.0) for (int i = 0; i < 12; i++) {
          float k = (float(i) + 0.35 + jitter * 0.65) / 12.0; vec3 s = p + uSunView.xyz * len * k; if (s.z > -0.1) break;
          vec2 uv = s.xy / (-s.z) / stretch + 0.5; if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
          float gap = -s.z - zAt(uv), least = 0.012 + z * 0.0035;
          if (gap > least && gap < 0.10 + len * 0.7) { hit = max(hit, (1.0 - k * 0.55) * smoothstep(least, least * 2.2, gap)); if (hit > 0.5) break; }
        }
        // People and beasts: their own small map, 4-tap rotated-grid PCF (works for 512 or 1024).
        float body = 0.0;
        if (uWalk > 0.0) {
          q = (walkM * toWorld * vec4(p, 1.0)).xyz;
          if (max(abs(q.x - 0.5), abs(q.y - 0.5)) < 0.49) {
            vec2 wTexel = 1.45 / vec2(textureSize(walk, 0));
            float ang = jitter * 6.2831853, ca = cos(ang), sa = sin(ang), b = q.z - 0.0006;
            mat2 rot = mat2(ca, -sa, sa, ca);
            body = 0.25 * (
              step(unpackRGBAToDepth(texture2D(walk, q.xy + rot * vec2(-0.62, -0.26) * wTexel)), b) +
              step(unpackRGBAToDepth(texture2D(walk, q.xy + rot * vec2( 0.26, -0.62) * wTexel)), b) +
              step(unpackRGBAToDepth(texture2D(walk, q.xy + rot * vec2( 0.62,  0.26) * wTexel)), b) +
              step(unpackRGBAToDepth(texture2D(walk, q.xy + rot * vec2(-0.26,  0.62) * wTexel)), b)
            );
          }
        }
        return 1.0 - max(hit * fine * (1.0 - smoothstep(40.0, 60.0, z)), body * uWalk) * lit * mix(0.86,0.76,uEvening) * facing;
      }

      void main() {
        vec4 seen = texture2D(picture, coord); vec3 c = max(seen.rgb, vec3(0.0));
        float turf = clamp(2.0 - 2.0 * seen.a, 0.0, 1.0); // grass and the ground under it (disc/blades.js)
        float d0 = texture2D(depth, centre(coord)).r;
        bool sky_ = d0 > 0.99999;
        float z0 = frustum.x * frustum.y / (frustum.y + d0 * (frustum.x - frustum.y));
        vec3 here = vec3((coord - 0.5) * stretch, -1.0) * z0;

        // Tight glow around the light, then a wide one from the mipmaps that fills the lens.
        vec4 halo = texture2D(light, coord) * 2.0;
        vec3 wide = vec3(0.0);
        for (int j = 0; j < 10; j++) {
          float a = float(j) * 2.39996;
          vec2 dir = vec2(cos(a), sin(a)) * texel;
          halo += texture2D(light, coord + dir * (3.0 + float(j) * 1.3));
          wide += textureLod(light, coord + dir * (14.0 + float(j) * 11.0), 3.2).rgb;
        }
        halo /= 12.0;

        if (!sky_) {
          // Soft HDR firefly clamp before shading/AO (replaces separate full-res firefly pass when MSAA is active).
          float cPeak = max(c.r, max(c.g, c.b));
          if (cPeak > 14.0) c *= (14.0 + log2(1.0 + cPeak - 14.0)) / cPeak;
          // Corners of a surface that turns its edge to the camera are left out: one depth sample cannot tell its two sides apart.
          vec3 rx = eye(coord + vec2(texel.x, 0.0)) - here, lx = here - eye(coord - vec2(texel.x, 0.0)), uy = eye(coord + vec2(0.0, texel.y)) - here, dy = here - eye(coord - vec2(0.0, texel.y));
          float crease = max(abs(rx.z - lx.z), abs(uy.z - dy.z)) / (0.004 * -here.z + 0.004);
          vec3 face = normalize(cross(abs(rx.z) < abs(lx.z) ? rx : lx, abs(uy.z) < abs(dy.z) ? uy : dy));
          float touch = turf > 0.5 ? touching(here, 1.0, 0.0) : mix(touching(here, smoothstep(0.02, 0.22, dot(face, uSunView.xyz)), 1.0), 1.0, smoothstep(1.0, 3.0, crease)); c *= mix(vec3(1.0), mix(vec3(0.80, 0.95, 1.18), vec3(1.0), 0.3) * touch, 1.0 - smoothstep(0.6, 1.0, touch));
          vec4 near_ = around(z0, -vec2(abs(rx.z) < abs(lx.z) ? rx.z : lx.z, abs(uy.z) < abs(dy.z) ? uy.z : dy.z));
          // Occlusion belongs to the sky's light: sunlit surfaces keep most of their brightness.
          float peak = max(c.r, max(c.g, c.b)), ao = mix(pow(clamp(near_.a, 0.0, 1.0), mix(3.2,2.8,uEvening)), 1.0, 0.40 * smoothstep(0.14, 0.60, peak));
          // Its reach grows with distance; over several metres the materials already know their own shade, so far hollows keep some light.
          ao = mix(mix(0.14 * uEvening, 0.34, smoothstep(8.0, 40.0, -here.z)), 1.0, ao);
          // Blade by blade, the half-size shade only makes black specks that jump with every step.
          ao = mix(ao, max(ao, 0.90), turf);
          // Under water the depth picture shows the sea bed, so its shade must not be drawn on the surface.
          float dry = smoothstep(-0.35, 0.35, (toWorld * vec4(here, 1.0)).y - uWaterline); ao = mix(1.0, ao, dry); near_.rgb *= dry;
          c = c * ao + near_.rgb * c / (peak + 0.10) * uBounce;
        } else {
          // The sky around the sun keeps its drawing: its brightest part is folded back before the film curve.
          float over = max(0.0, max(c.r, max(c.g, c.b)) - 0.55); c /= 1.0 + 0.62 * over; vec3 v = normalize(here); float s = max(dot(v, uSunView.xyz), 0.0);
          // Clouds have a lit side: compare each point with the picture a little nearer to the sun.
          vec2 toSun = uSunView.xy / max(0.2, abs(uSunView.z)) - v.xy / -v.z * sign(-uSunView.z); toSun = normalize(toSun * sign(-uSunView.z) + 1e-4);
          vec3 L3 = vec3(0.3, 0.5, 0.2); float here_ = dot(c, L3), ahead = 0.0; for (int i = 1; i < 5; i++) { vec2 q = coord + toSun * texel * float(i * i) * 2.6; ahead += 0.25 * (texture2D(depth, q).r > 0.99999 ? dot(min(texture2D(picture, q).rgb, vec3(3.0)), L3) : here_); } // only sky is compared with sky: a gap between dark leaves is no cloud edge
          float white = smoothstep(0.50, 0.92, min(c.r, c.b) / max(0.01, max(c.r, max(c.g, c.b)))), form = clamp((here_ - ahead / (1.0 + 0.62 * max(0.0, ahead - 0.55))) * 2.6, -0.26, 0.46);
          c *= mix(vec3(1.0), form > 0.0 ? 1.0 + form * vec3(1.0, 0.90, 0.72) : 1.0 + form * vec3(1.0, 0.85, 0.62), white * step(v.y, 0.95)); c = c * (1.0 - 0.54 * smoothstep(0.84, 0.985, s)) + vec3(1.0, 0.86, 0.62) * (smoothstep(0.99965, 0.99988, s) * 5.0 + 1.3 * exp(-(1.0 - s) * 1500.0)) * step(0.05, uSunView.w);
        }
        // Damp evening air around a lantern: light scattered along the eye ray, solved exactly for each of the six nearest lamps.
        if (uLampAir > 0.0) {
          float reach = length(here); vec3 dir = mat3(toWorld) * (here / reach); float glow = 0.0;
          for (int i = 0; i < 6; i++) { if (uLamps[i].w <= 0.0) continue; vec3 v = uLamps[i].xyz - toWorld[3].xyz; float b = dot(v, dir), side = sqrt(max(dot(v, v) - b * b, 0.03));
            glow += uLamps[i].w * (atan((reach - b) / side) + atan(b / side)) / side * exp(-side * 0.72) / (1.0 + 0.64 * max(0.0, 3.0 - b)); }
          c += vec3(1.0, 0.50, 0.17) * glow * uLampAir;
        }
        c += sunCol * vec3(1.0, 0.90, 0.74) * halo.a * uShaft;
        c += (halo.rgb * mix(0.42,0.33,uEvening) + wide * mix(0.036,0.022,uEvening)) * (uBloomStrength + mix(0.16,0.055,uEvening) * dusk);

        // A clear day is exposed for the sunlit walls: streets in the shade stay a good stop darker. The sky keeps its own blue.
        float day_ = (1.0 - smoothstep(0.0, 0.4, dusk)) * (1.0 - uNight);
        float night_ = uNight, l_ = dot(c, mix(vec3(0.3,0.55,0.15),vec3(0.2126,0.7152,0.0722),uEvening));
        if (sky_) { c = mix(c, mix(vec3(l_), c, 0.75) * vec3(0.36, 0.41, 0.50), night_); }
        else {
          vec3 daylight = c * mix(vec3(1.0), mix(vec3(0.82,0.74,0.65), vec3(0.76,0.74,0.71), smoothstep(0.05,0.40,l_)), day_);
          daylight = mix(daylight, vec3(0.44,0.49,0.56), day_ * 0.38 * (1.0 - exp(-max(-here.z - 35.0, 0.0) * 0.0022)));
          if (uEvening > 0.0) {
          float key = smoothstep(0.035, 0.36, l_);
          vec3 shade = mix(vec3(0.74,0.86,0.99), vec3(0.72,0.75,0.76), key);
          vec3 twilight = mix(vec3(0.79,0.91,1.12), vec3(0.81,0.81,0.82), key);
          c *= mix(mix(twilight, shade, day_), vec3(1.0), night_);
          // A cool evening horizon separates distant masonry from the lit market.
          float distanceHaze = smoothstep(42.0, 270.0, -here.z);
          c = mix(c, vec3(0.19, 0.22, 0.32), 0.19 * distanceHaze * dusk * (1.0 - night_));
          float air = day_ * (1.0 - exp(-max(-here.z - 55.0, 0.0) * 0.0018));
          c = mix(c, vec3(0.28, 0.40, 0.56), 0.33 * air);
          float warm = smoothstep(0.012, 0.14, l_) * smoothstep(1.05, 1.75, c.r / max(c.b, 0.005));
          c *= mix(vec3(1.0), mix(vec3(0.45,0.54,0.69), vec3(0.66,0.56,0.44), warm), night_);
          }
          c = mix(daylight, c, uEvening);
        }
        // Encode once, after the linear film curve. Keep the same sRGB toe as direct rendering.
        vec3 film = f015Film(c * uExposure, uEvening);
        c = mix(pow(film, vec3(0.45455)), sRGBTransferOETF(vec4(film, 1.0)).rgb, uEvening);

        // Cool air-blue shadow lift + mood white-balance + subtle optical lens vignette
        c += uAirLift * (1.0 - c) * (1.0 - 0.52 * dusk);
        c *= uMoodTint;
        c = mix(c, c * c * (3.0 - 2.0 * c), mix(0.24,0.17,uEvening) * smoothstep(0.02, 0.45, dot(c, vec3(0.3, 0.55, 0.15)))); // the deep shade keeps its drawing
        vec2 r = coord - 0.5;
        float r2 = dot(r, r);
        c *= (1.0 + uVignette * 0.095) - uVignette * r2;

        // SAO Critical HP (<20%) pulsing crimson heartbeat peripheral vignette
        if (uDangerPulse > 0.001) {
          float edge = smoothstep(0.10, 0.46, r2);
          c = mix(c, vec3(0.76, 0.06, 0.12), edge * uDangerPulse * 0.62);
        }

        gl_FragColor = vec4(clamp(c, 0.0, 1.0), sky_ ? 0.0 : 1.0);
      }
    `,
    {
      picture: { value: surface.texture },
      depth: { value: surface.depthTexture },
      light: { value: light.texture },
      bounce: { value: rawBounce.texture }, halfTexel, uBounce, uSunView, near: air.near, nearM: air.nearM, toWorld: air.toWorld, ...walkers,
      frustum,
      dusk: uDusk, uWaterline, uEvening: skylight.uEvening,
      texel,
      stretch,
      uMoodTint,
      uAirLift,
      uBloomStrength,
      uVignette,
      uDangerPulse,
      uExposure,
      uShaft,
      uLamps, uLampAir, uNight,
      sunCol: air.sunCol
    }
  );

  // Last pass: soften the stairs along edges in the finished picture (the shade is worked out per pixel, so multisampling alone
  // cannot), and sharpen what is not an edge.
  const flat = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const edgePassObj = makePass(
    /* glsl */ `
      varying vec2 coord; uniform sampler2D picture; uniform vec2 texel;
      float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
      void main() {
        vec4 mid = texture2D(picture, coord); vec3 m = mid.rgb;
        vec3 n = texture2D(picture, coord + vec2(0.0, texel.y)).rgb, s = texture2D(picture, coord - vec2(0.0, texel.y)).rgb, e = texture2D(picture, coord + vec2(texel.x, 0.0)).rgb, w = texture2D(picture, coord - vec2(texel.x, 0.0)).rgb;
        float ne = lum(texture2D(picture, coord + texel).rgb), sw = lum(texture2D(picture, coord - texel).rgb), nw = lum(texture2D(picture, coord + vec2(-texel.x, texel.y)).rgb), se = lum(texture2D(picture, coord + vec2(texel.x, -texel.y)).rgb);
        // A single pixel brighter than all eight around it is a stray sample, not a thing. The sky (alpha 0) keeps its stars.
        { float top = max(max(max(lum(n), lum(s)), max(lum(e), lum(w))), max(max(ne, sw), max(nw, se))) + 0.03, l0 = lum(m); float solid = texture2D(picture, coord + vec2(0.0, texel.y)).a + texture2D(picture, coord - vec2(0.0, texel.y)).a + texture2D(picture, coord + vec2(texel.x, 0.0)).a + texture2D(picture, coord - vec2(texel.x, 0.0)).a;
          if (mid.a > 0.5 && l0 > top) m *= top / l0; else if (mid.a < 0.5 && solid > 2.5) m = mix(m, 0.25 * (n + s + e + w), 0.65); // a pinhole of sky in a crown
          // The same for a lone dark speck, which is most often one uncovered sample in grass or leaves.
          float low = min(min(min(lum(n), lum(s)), min(lum(e), lum(w))), min(min(ne, sw), min(nw, se))) - 0.04; if (l0 < low) m = mix(m, 0.25 * (n + s + e + w), 0.8); }
        float lm = lum(m), ln = lum(n), ls = lum(s), le = lum(e), lw = lum(w), hi = max(lm, max(max(ln, ls), max(le, lw))), lo = min(lm, min(min(ln, ls), min(le, lw))), span = hi - lo;
        vec2 run = vec2((sw + 2.0 * ls + se) - (nw + 2.0 * ln + ne), (ne + 2.0 * le + se) - (nw + 2.0 * lw + sw));
        // A long straight step has one clear direction; leaves, gravel and mortar do not and stay crisp.
        float clear = length(run) / (4.0 * span + 1e-3), edge = smoothstep(0.045, 0.13, span) * smoothstep(0.50, 0.80, clear);
        { vec3 g4 = n + s + e + w + m; edge *= 1.0 - 0.8 * smoothstep(1.04, 1.22, g4.g / max(1e-3, max(g4.r, g4.b))); } // leaves keep their points
        vec2 along = run / max(1e-4, max(abs(run.x), abs(run.y))) * texel;
        vec3 near_ = 0.5 * (texture2D(picture, coord + along * 0.5).rgb + texture2D(picture, coord - along * 0.5).rgb), wide = 0.5 * near_ + 0.25 * (texture2D(picture, coord + along * 1.6).rgb + texture2D(picture, coord - along * 1.6).rgb);
        float lw_ = lum(wide); vec3 soft = lw_ < lo || lw_ > hi ? near_ : wide;
        vec3 crisp = clamp(m + (m - 0.25 * (n + s + e + w)) * 0.42 * (1.0 - smoothstep(0.10, 0.45, span)), min(m, min(min(n, s), min(e, w))) - 0.03, max(m, max(max(n, s), max(e, w))) + 0.03);
        gl_FragColor = vec4(mix(crisp, soft, edge), 1.0);
      }
    `, { picture: { value: flat.texture }, texel });

  const drawSize = new THREE.Vector2();

  function syncTargets() {
    renderer.getDrawingBufferSize(drawSize);
    const w = Math.max(2, Math.floor(drawSize.x));
    const h = Math.max(2, Math.floor(drawSize.y));
    const useEdge = surface.samples < 2;
    if (surface.width !== w || surface.height !== h || (useEdge && (flat.width !== w || flat.height !== h))) {
      surface.setSize(w, h);
      if (useEdge) flat.setSize(w, h);
      light.setSize(Math.max(2, Math.ceil(w / 4)), Math.max(2, Math.ceil(h / 4)));
      const hw = Math.max(2, Math.ceil(w / 2)), hh = Math.max(2, Math.ceil(h / 2)); rawBounce.setSize(hw, hh); bounce.setSize(hw, hh); halfTexel.value.set(1 / hw, 1 / hh);
      texel.value.set(1 / w, 1 / h);
      needsFboCheck = true;
    }
    const p0 = camera.projectionMatrix.elements[0] || 1;
    const p5 = camera.projectionMatrix.elements[5] || 1;
    stretch.value.set(2 / p0, 2 / p5);
    frustum.value.set(camera.near, camera.far);
  }

  return {
    uDusk,
    uShaft,
    /** The lamps next to the camera (vec4: place, strength), how bright the air around them glows, and how dark the sky is (0-1). */
    setLamps(list, air = 0, dark = uNight.value) { list.forEach((v, i) => uLamps.value[i]?.copy(v)); uLampAir.value = air; uNight.value = dark; },
    uBloomStrength,
    uBounce,
    uDangerPulse,
    /** Edge smoothing of the first pass. Drivers that refused it at the start stay without. */
    setSamples(n) {
      if (surface.samples && surface.samples !== n) { surface.samples = n; surface.dispose(); }
    },
    setWaterline(y) { uWaterline.value = y; },
    setDangerPulse(v = 0) {
      uDangerPulse.value = Math.max(0, Math.min(1, v));
    },
    setMood(mood = 'afternoon') {
      uNight.value = mood === 'night' ? 1 : 0;
      if (mood === 'dusk') {
        uDusk.value = 1.0;
        uMoodTint.value.set(1.018, 0.991, 0.985);
        uAirLift.value.set(0.010, 0.007, 0.022);
        uBloomStrength.value = 0.34;
        uVignette.value = 0.38;
      } else if (mood === 'dawn') {
        uDusk.value = 0.42;
        uMoodTint.value.set(1.012, 1.0, 1.015);
        uAirLift.value.set(0.010, 0.009, 0.020);
        uBloomStrength.value = 0.32;
        uVignette.value = 0.26;
      } else if (mood === 'night') {
        uDusk.value = 1.0;
        uMoodTint.value.set(1.0, 1.0, 1.0);
        uAirLift.value.set(0.004, 0.006, 0.012);
        uBloomStrength.value = 0.42;
        uVignette.value = 0.46;
      } else if (mood === 'warning') {
        uDusk.value = 0.72;
        uMoodTint.value.set(1.055, 0.925, 0.915);
        uAirLift.value.set(0.032, 0.010, 0.018);
        uBloomStrength.value = 0.34;
        uVignette.value = 0.44;
      } else {
        uDusk.value = 0.0;
        uMoodTint.value.set(1.0, 1.0, 1.0);
        uAirLift.value.set(0.004, 0.007, 0.014);
        uBloomStrength.value = 0.30;
        uVignette.value = 0.26;
      }
    },
    target: surface, // the scene is drawn here, so its shaders are built against this target
    setSize() {
      syncTargets();
    },
    isBroken() {
      return broken;
    },
    /** Shadows of everyone who moves (world-walkers.js) */
    setWalkers(w) { walkers.walk.value = w.map.value; walkers.walkM.value.copy(w.matrix.value); walkers.uWalk.value = w.on.value; },
    render() {
      if (broken) {
        const callsBefore = renderer.info.render.calls;
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        return renderer.info.render.calls - callsBefore;
      }
      try {
        syncTargets();
        const prevTone = renderer.toneMapping;
        renderer.toneMapping = THREE.NoToneMapping;

        const callsBeforeMain = renderer.info.render.calls;
        renderer.setRenderTarget(surface);
        if (needsFboCheck) {
          needsFboCheck = false;
          const gl = renderer.getContext?.();
          if (gl && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
            broken = true;
            renderer.toneMapping = prevTone;
            renderer.setRenderTarget(null);
            renderer.render(scene, camera);
            return renderer.info.render.calls - callsBeforeMain;
          }
        }
        renderer.render(scene, camera);
        const mainDrawCalls = renderer.info.render.calls - callsBeforeMain;

        lightAir();
        uExposure.value = renderer.toneMappingExposure;
        renderer.setRenderTarget(light);
        renderer.render(bloomPassObj.passScene, orthoCam);
        renderer.setRenderTarget(rawBounce);
        renderer.render(bouncePassObj.passScene, orthoCam);
        // Separable 4+4 bilateral clean-up (16 taps vs 34): rawBounce -> bounce (H) -> rawBounce (V).
        cleanPassObj.mat.uniforms.raw.value = rawBounce.texture;
        cleanDir.value.set(halfTexel.value.x, 0);
        renderer.setRenderTarget(bounce);
        renderer.render(cleanPassObj.passScene, orthoCam);
        cleanPassObj.mat.uniforms.raw.value = bounce.texture;
        cleanDir.value.set(0, halfTexel.value.y);
        renderer.setRenderTarget(rawBounce);
        renderer.render(cleanPassObj.passScene, orthoCam);

        if (surface.samples >= 2) {
          renderer.setRenderTarget(null);
          renderer.render(compositePassObj.passScene, orthoCam);
        } else {
          renderer.setRenderTarget(flat);
          renderer.render(compositePassObj.passScene, orthoCam);
          renderer.setRenderTarget(null);
          renderer.render(edgePassObj.passScene, orthoCam);
        }

        renderer.toneMapping = prevTone;
        return mainDrawCalls;
      } catch {
        broken = true;
        try {
          renderer.setRenderTarget(null);
          renderer.render(scene, camera);
        } catch {}
        return 0;
      }
    },
    dispose() {
      surface.depthTexture?.dispose();
      surface.dispose();
      light.dispose(); flat.dispose(); edgePassObj.mat.dispose(); rawBounce.dispose(); bounce.dispose();
      quad.dispose();
      bloomPassObj.mat.dispose(); bouncePassObj.mat.dispose(); cleanPassObj.mat.dispose();
      compositePassObj.mat.dispose();
    }
  };
}
