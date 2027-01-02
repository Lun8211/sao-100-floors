// ai_assisted: true · human_reviewed: true
/**
 * SAO 100 Floors — Floor 015 skylight map
 * The town seen from straight above, once per long walk: height of the topmost surface, and whether the sun reaches it.
 * Its mipmaps answer two questions anywhere in the open for a handful of texture reads:
 *   how much sky does this point see (alleys, arches and wall feet darken by degrees), and
 *   how much sunlit ground lies in front of it (warm light thrown back into the shade).
 */
import * as THREE from 'three';

const SIZE = 1024, HIGH = 420, DEPTH = 520;
export const skylight = { uEvening: { value: 0 }, uSkyH: { value: null }, uSkyBox: { value: new THREE.Vector4(0, 0, 1, 0) }, uSkySun: { value: new THREE.Vector2() }, uTownLamp: { value: 0 } }; // uTownLamp: how strongly the lanterns light ground and people

/** `skyOpen`: x = share of the sky seen (0–1), y = share of sunlit ground in front, z = height above the ground in front (m) */
export const SKYLIGHT_GLSL = /* glsl */`
uniform sampler2D uSkyH; uniform vec4 uSkyBox; uniform vec2 uSkySun; uniform float uTownLamp, uEvening; float skyLamp = 0.0, skyWall = 0.0;
float lampCurve(float s) { return s * s / mix(0.7 + 0.5 * s, 0.60 + 0.84 * s, uEvening); }
vec3 skyOpen(vec3 p, vec3 n) {
  vec2 uv = (p.xz - uSkyBox.xy) / uSkyBox.z + 0.5, e = abs(uv - 0.5);
  float on = uSkyBox.w * (1.0 - smoothstep(0.44, 0.49, max(e.x, e.y))); if (on <= 0.0) return vec3(1.0, 0.5, 9.0);
  float open = 1.0, cell = uSkyBox.z / ${SIZE.toFixed(1)}, lit = 0.0;
  for (int i = 0; i < 3; i++) {
    float l = 1.2 + float(i) * 2.0, r = cell * exp2(l); vec2 q = textureLod(uSkyH, uv + n.xz * (r * 0.9 + 0.6) / uSkyBox.z, l).rg;
    float rise = clamp((q.x - p.y - 0.35) / (r * 1.25), 0.0, 2.0); open *= 1.0 - 0.85 * rise / (1.0 + 0.85 * rise);
    lit += q.y * (i == 0 ? 0.20 : 0.40);
  }
  vec4 at = textureLod(uSkyH, uv + n.xz * 1.6 / uSkyBox.z, 0.0); float ground = at.r;
  // Measured from the lanterns themselves: the paving of the town casts no shadow, so the map knows no ground under a street.
  float over = p.y - at.a / max(at.b, 1e-4), under = max(-over - 4.5, 0.0) * 0.35; skyLamp = at.b * exp(-max(over - 0.4, 0.0) * 0.45) / (1.0 + under * under) * on;
  // Walls that look towards the sun stand on the far side of this point; if the ground at their feet is lit, so are they.
  float wallK = 1.0 - smoothstep(70.0, 115.0, distance(cameraPosition, p));
  if (wallK > 0.0) for (int i = 0; i < 2; i++) {
    float r = i == 0 ? 4.0 : 14.0; vec2 w = textureLod(uSkyH, uv - uSkySun * r / uSkyBox.z, i == 0 ? 0.8 : 2.0).rg;
    skyWall += clamp((w.x - p.y) / (r * 0.8), 0.0, 1.0) * w.y * (0.75 + 0.25 * dot(n.xz, -uSkySun)) * 0.68 * on * wallK;
  }
  return mix(vec3(1.0, 0.5, 9.0), vec3(open, lit, p.y - ground), on);
}
// Lantern light at the point last given to skyOpen, for everything that is not built from the kit.
vec3 lampPool() { return vec3(1.0, 0.56, 0.24) * (uTownLamp * lampCurve(skyLamp)); }`;

/** The same lantern light for grounds that do not use `skyOpen`: one texture read at the world position `p`. */
export const LAMP_GLSL = /* glsl */`
uniform sampler2D uSkyH; uniform vec4 uSkyBox; uniform float uTownLamp, uEvening;
float lampCurve(float s) { return s * s / mix(0.7 + 0.5 * s, 0.60 + 0.84 * s, uEvening); }
vec3 lampAt(vec3 p) {
  vec2 uv = (p.xz - uSkyBox.xy) / uSkyBox.z + 0.5, e = abs(uv - 0.5);
  float on = uSkyBox.w * (1.0 - smoothstep(0.44, 0.49, max(e.x, e.y))); if (on * uTownLamp <= 0.0) return vec3(0.0);
  vec4 at = textureLod(uSkyH, uv, 0.0); float over = p.y - at.a / max(at.b, 1e-4), under = max(-over - 4.5, 0.0) * 0.35;
  float l = at.b * exp(-max(over - 0.4, 0.0) * 0.45) / (1.0 + under * under) * on;
  return vec3(0.65, 0.364, 0.156) * (uTownLamp * lampCurve(l));
}`;

export class Skylight {
  constructor(renderer) {
    this.renderer = renderer; this.stage = 0;
    this.light = new THREE.DirectionalLight(); this.light.castShadow = true;
    const s = this.light.shadow; s.mapSize.set(SIZE, SIZE); s.bias = 0; s.normalBias = 0; s.camera.userData.far = true; this.light.target.updateMatrixWorld();
    this.map = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    this.u = { top: { value: null }, sun: { value: null }, sunM: { value: new THREE.Matrix4() }, topM: { value: new THREE.Matrix4() }, back: { value: new THREE.Matrix4() }, box: { value: new THREE.Vector3() }, on: { value: 1 } };
    this.scene = new THREE.Scene(); this.eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.u,
      vertexShader: 'varying vec2 c; void main() { c = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */`#include <packing>
        varying vec2 c; uniform sampler2D top, sun; uniform mat4 topM, back, sunM; uniform vec3 box; uniform float on;
        void main() {
          // Stored by world x and z, whatever way the light's own axes run.
          vec2 t = (topM * vec4(box.x + (c.x - 0.5) * box.z, 0.0, box.y + (c.y - 0.5) * box.z, 1.0)).xy;
          vec4 w = back * vec4(t, unpackRGBAToDepth(texture2D(top, t)), 1.0); vec3 p = w.xyz / w.w; p.y += 0.4;
          vec3 q = (sunM * vec4(p, 1.0)).xyz; float lit = 1.0; vec2 e = abs(q.xy - 0.5);
          if (max(e.x, e.y) < 0.49) lit = step(q.z - 0.002, unpackRGBAToDepth(texture2D(sun, q.xy)));
          gl_FragColor = vec4(p.y - 0.4, lit * on, 0.0, 0.0);
        }` })); this.quad.frustumCulled = false; this.scene.add(this.quad);
    // Every lantern leaves a soft pool in the third channel: hundreds of lamps for one texture read.
    this.pools = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: `attribute float tall; varying float k, h; void main() { k = position.z; h = tall; gl_Position = vec4(position.xy, 0.0, 1.0); gl_PointSize = ${(22 * SIZE / 860).toFixed(1)}; }`,
      uniforms: { uEvening: skylight.uEvening }, fragmentShader: 'uniform float uEvening; varying float k, h; void main() { float d = length(gl_PointCoord - 0.5) * 2.0, e = max(0.0, 1.0 - d * d); float w = k * e * e / (1.0 + mix(9.0, 12.0, uEvening) * d * d); gl_FragColor = vec4(0.0, 0.0, w, w * h); }' })); this.pools.frustumCulled = false; this.pools.renderOrder = 1; this.scene.add(this.pools);
  }
  /** Ask for a new map around a point; the work is spread over the next frames. */
  request(x, z, half, lamps = []) {
    this.x = x; this.z = z; this.half = half; this.stage = 1; const at = [], tall = [];
    for (const [a, y, b, k] of lamps) if (Math.abs(a - x) < half && Math.abs(b - z) < half) tall.push(y), at.push((a - x) / half, (b - z) / half, Math.min(1.4, k || 1));
    this.pools.geometry.dispose(); this.pools.geometry = new THREE.BufferGeometry(); this.pools.geometry.setAttribute('position', new THREE.Float32BufferAttribute(at.length ? at : [9, 9, 0], 3)); this.pools.geometry.setAttribute('tall', new THREE.Float32BufferAttribute(tall.length ? tall : [0], 1));
  }
  update(scene, camera, farSun, sunUp) {
    if (!this.stage) return;
    const r = this.renderer, L = this.light, cam = L.shadow.camera;
    if (this.stage === 1) {
      L.position.set(this.x, HIGH, this.z); L.target.position.set(this.x, HIGH - 1, this.z + 1e-4); L.updateMatrixWorld(); L.target.updateMatrixWorld();
      Object.assign(cam, { left: -this.half, right: this.half, top: this.half, bottom: -this.half, near: 1, far: DEPTH }); cam.updateProjectionMatrix();
      // The shadow renderer only works while a frame is being drawn: run it from inside a throw-away one.
      const m = r.shadowMap, keep = m.needsUpdate, old = r.getRenderTarget(); L.shadow.needsUpdate = true;
      this.quad.onBeforeRender = () => { this.quad.onBeforeRender = () => {}; m.needsUpdate = true; m.render([L], scene, camera); m.needsUpdate = keep; };
      r.setRenderTarget(this.map); r.render(this.scene, this.eye); r.setRenderTarget(old);
      this.stage = 2; return;
    }
    if (!farSun.shadow.map || farSun.shadow.needsUpdate) return;
    this.u.top.value = L.shadow.map.texture; this.u.sun.value = farSun.shadow.map.texture; this.u.sunM.value.copy(farSun.shadow.matrix); this.u.topM.value.copy(L.shadow.matrix); this.u.back.value.copy(L.shadow.matrix).invert(); this.u.box.value.set(this.x, this.z, this.half * 2); this.u.on.value = sunUp;
    const old = r.getRenderTarget(), tone = r.toneMapping; r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(this.map); r.render(this.scene, this.eye); r.setRenderTarget(old); r.toneMapping = tone;
    skylight.uSkyH.value = this.map.texture; skylight.uSkyBox.value.set(this.x, this.z, this.half * 2, 1); skylight.uSkySun.value.set(farSun.position.x - farSun.target.position.x, farSun.position.z - farSun.target.position.z).normalize(); this.stage = 0;
  }
  dispose() { this.light.shadow.dispose(); this.map.dispose(); this.pools.geometry.dispose(); this.pools.material.dispose(); this.quad.geometry.dispose(); this.quad.material.dispose(); skylight.uSkyH.value = null; skylight.uSkyBox.value.w = 0; }
}
