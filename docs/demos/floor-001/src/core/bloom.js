/**
 * Adaptive WebGL2 Renderer with True Hardware MSAA + Custom 3-Pass 1/4-Res Dual-Kawase Bloom.
 * Zero JSM EffectComposer/UnrealBloomPass dependencies (~4-8 MB VRAM vs 65-260 MB).
 * In 'direct' mode (Performance tier): 0 offscreen FBOs, 1 direct render pass.
 */

import * as THREE from 'three';
import { getQualityConfig, detectDefaultTier } from './quality.js';

/** @typedef {import('./types.js').QualityTier} QualityTier */
/** @typedef {import('./types.js').QualityConfig} QualityConfig */
/** @typedef {import('./types.js').BloomParams} BloomParams */

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Pass 1: 4-tap box downsample + soft-knee HDR threshold + firefly clamp
const THRESHOLD_DOWNSAMPLE_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tScene;
  uniform vec2 uTexelSize;
  uniform float uThreshold;
  varying vec2 vUv;

  vec3 saoSoftThreshold(vec3 col, float thr) {
    col = min(col, vec3(8.0));
    float br = max(col.r, max(col.g, col.b));
    float knee = thr * 0.35 + 1e-4;
    float soft = br - thr + knee;
    soft = clamp(soft, 0.0, 2.0 * knee);
    soft = soft * soft / (4.0 * knee + 1e-5);
    float contrib = max(soft, br - thr) / max(br, 1e-4);
    return col * max(contrib, 0.0);
  }

  void main() {
    vec2 o = uTexelSize;
    vec3 c0 = saoSoftThreshold(texture2D(tScene, vUv + vec2(-o.x, -o.y)).rgb, uThreshold);
    vec3 c1 = saoSoftThreshold(texture2D(tScene, vUv + vec2( o.x, -o.y)).rgb, uThreshold);
    vec3 c2 = saoSoftThreshold(texture2D(tScene, vUv + vec2(-o.x,  o.y)).rgb, uThreshold);
    vec3 c3 = saoSoftThreshold(texture2D(tScene, vUv + vec2( o.x,  o.y)).rgb, uThreshold);
    gl_FragColor = vec4((c0 + c1 + c2 + c3) * 0.25, 1.0);
  }
`;

// Pass 2: Dual-Kawase 5-tap downsample
const KAWASE_DOWN_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tInput;
  uniform vec2 uHalfPixel;
  varying vec2 vUv;

  void main() {
    vec3 sum = texture2D(tInput, vUv).rgb * 4.0;
    sum += texture2D(tInput, vUv - uHalfPixel).rgb;
    sum += texture2D(tInput, vUv + uHalfPixel).rgb;
    sum += texture2D(tInput, vUv + vec2(uHalfPixel.x, -uHalfPixel.y)).rgb;
    sum += texture2D(tInput, vUv - vec2(uHalfPixel.x, -uHalfPixel.y)).rgb;
    gl_FragColor = vec4(sum * 0.125, 1.0);
  }
`;

// Pass 3: Dual-Kawase 8-tap tent upsample
const KAWASE_UP_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tInput;
  uniform vec2 uHalfPixel;
  uniform float uRadius;
  varying vec2 vUv;

  void main() {
    vec2 o = uHalfPixel * uRadius;
    vec3 sum = vec3(0.0);
    sum += texture2D(tInput, vUv + vec2(-o.x * 2.0, 0.0)).rgb;
    sum += texture2D(tInput, vUv + vec2( o.x * 2.0, 0.0)).rgb;
    sum += texture2D(tInput, vUv + vec2(0.0, -o.y * 2.0)).rgb;
    sum += texture2D(tInput, vUv + vec2(0.0,  o.y * 2.0)).rgb;
    sum += texture2D(tInput, vUv + vec2(-o.x, -o.y)).rgb * 2.0;
    sum += texture2D(tInput, vUv + vec2( o.x, -o.y)).rgb * 2.0;
    sum += texture2D(tInput, vUv + vec2(-o.x,  o.y)).rgb * 2.0;
    sum += texture2D(tInput, vUv + vec2( o.x,  o.y)).rgb * 2.0;
    gl_FragColor = vec4(sum / 12.0, 1.0);
  }
`;

// Pass 4: Composite HDR scene + Kawase bloom + ACES Filmic tone mapping + sRGB encode
const COMPOSITE_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tScene;
  uniform sampler2D tBloom;
  uniform float uStrength;
  uniform float uExposure;
  varying vec2 vUv;

  // Stephen Hill / Three.js RRT+ODT ACESFilmic fit (prefixed to avoid Three.js GLSL builtins)
  vec3 saoRRTAndODTFit(vec3 v) {
    vec3 a = v * (v + 0.0245786) - 0.000090537;
    vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
    return a / b;
  }

  vec3 saoAcesFilmic(vec3 color) {
    const mat3 SAO_ACES_INPUT_MAT = mat3(
      0.59719, 0.07600, 0.02840,
      0.35458, 0.90834, 0.13383,
      0.04823, 0.01566, 0.83777
    );
    const mat3 SAO_ACES_OUTPUT_MAT = mat3(
       1.60475, -0.10208, -0.00327,
      -0.53108,  1.10813, -0.07276,
      -0.07367, -0.00605,  1.07602
    );
    color = SAO_ACES_INPUT_MAT * color;
    color = saoRRTAndODTFit(color);
    color = SAO_ACES_OUTPUT_MAT * color;
    return clamp(color, 0.0, 1.0);
  }

  vec3 saoLinearToSrgb(vec3 c) {
    vec3 lo = c * 12.92;
    vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
    return mix(lo, hi, step(vec3(0.0031308), c));
  }

  void main() {
    vec3 sceneCol = texture2D(tScene, vUv).rgb;
    vec3 bloomCol = texture2D(tBloom, vUv).rgb;
    vec3 hdr = (sceneCol + bloomCol * uStrength) * uExposure;
    // Match Three.js ACESFilmicToneMapping exposure factor (0.6 pre-scale)
    vec3 mapped = saoAcesFilmic(hdr * 0.6);
    gl_FragColor = vec4(saoLinearToSrgb(mapped), 1.0);
  }
`;

/**
 * Create a single fullscreen triangle covering NDC [-1, 1] with zero diagonal overdraw.
 * @returns {THREE.BufferGeometry}
 */
function createFullscreenTriangleGeo() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
  );
  return geo;
}

export class AdaptiveRenderer {
  /**
   * @param {Object} options
   * @param {HTMLCanvasElement} options.canvas
   * @param {QualityTier} [options.tier]
   * @param {() => void} [options.onContextLost]
   * @param {() => void} [options.onContextRestored]
   */
  constructor({ canvas, tier, onContextLost, onContextRestored }) {
    this.canvas = canvas;
    this._onContextLostCb = onContextLost || null;
    this._onContextRestoredCb = onContextRestored || null;
    this.contextLost = false;
    this._disposed = false;

    this._width = Math.max(1, canvas.clientWidth || window.innerWidth || 1280);
    this._height = Math.max(1, canvas.clientHeight || window.innerHeight || 720);
    this._exposure = 1.15;

    /** @type {Required<BloomParams>} */
    this._bloomParams = {
      threshold: 0.82,
      strength: 0.36,
      radius: 1.35
    };

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        powerPreference: 'high-performance',
        stencil: false
      });
    } catch (err) {
      throw new Error(`WebGL2 initialization failed: ${err instanceof Error ? err.message : String(err)}`);
    }

    const gl = this.renderer.getContext();
    const resolvedTier = tier || detectDefaultTier(gl);
    /** @type {QualityConfig} */
    this._config = getQualityConfig(resolvedTier);

    this._isWebGL2 = this.renderer.capabilities.isWebGL2;
    this._supportsHalfFloatRT = this._isWebGL2 && (
      this.renderer.extensions.has('EXT_color_buffer_half_float') ||
      this.renderer.extensions.has('EXT_color_buffer_float')
    );

    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this._exposure;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Expose globally for automated verification & telemetry
    if (typeof window !== 'undefined') {
      /** @type {any} */ (window).__saoRenderer = this.renderer;
      /** @type {any} */ (window).__saoAdaptiveRenderer = this;
    }

    // Shared fullscreen pass infrastructure (allocated lazily only when Kawase bloom is active)
    /** @type {THREE.OrthographicCamera | null} */
    this._postCam = null;
    /** @type {THREE.Scene | null} */
    this._postScene = null;
    /** @type {THREE.BufferGeometry | null} */
    this._fsGeo = null;
    /** @type {THREE.Mesh | null} */
    this._fsMesh = null;
    /** @type {THREE.ShaderMaterial | null} */
    this._matThreshold = null;
    /** @type {THREE.ShaderMaterial | null} */
    this._matDown = null;
    /** @type {THREE.ShaderMaterial | null} */
    this._matUp = null;
    /** @type {THREE.ShaderMaterial | null} */
    this._matComposite = null;

    /** @type {THREE.WebGLRenderTarget | null} */
    this._sceneRT = null;
    /** @type {THREE.WebGLRenderTarget | null} */
    this._bloomA = null;
    /** @type {THREE.WebGLRenderTarget | null} */
    this._bloomB = null;

    this._handleContextLost = (e) => {
      e.preventDefault();
      this.contextLost = true;
      if (this._onContextLostCb) this._onContextLostCb();
    };
    this._handleContextRestored = () => {
      this.contextLost = false;
      this._rebuildTargets();
      this.markShadowDirty();
      if (this._onContextRestoredCb) this._onContextRestoredCb();
    };
    canvas.addEventListener('webglcontextlost', this._handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this._handleContextRestored, false);

    this._applyTierConfig();
  }

  /** @returns {QualityTier} */
  getTier() {
    return this._config.tier;
  }

  /** @returns {QualityConfig} */
  getQualityConfig() {
    return { ...this._config };
  }

  /** @returns {boolean} */
  isKawaseActive() {
    return this._config.bloomMode === 'kawase' && this._supportsHalfFloatRT;
  }

  /**
   * Switch quality tier at runtime, allocating or releasing offscreen FBOs cleanly.
   * @param {QualityTier} tier
   * @returns {QualityConfig}
   */
  setTier(tier) {
    this._config = getQualityConfig(tier);
    this._applyTierConfig();
    return this.getQualityConfig();
  }

  /**
   * Update ACES exposure (applied identically in both Direct and Kawase composite modes).
   * @param {number} value
   */
  setToneMappingExposure(value) {
    this._exposure = value;
    this.renderer.toneMappingExposure = value;
    if (this._matComposite) {
      this._matComposite.uniforms.uExposure.value = value;
    }
  }

  /**
   * Update default bloom parameters.
   * @param {BloomParams} params
   */
  setBloomParams(params) {
    if (!params) return;
    if (typeof params.threshold === 'number') this._bloomParams.threshold = params.threshold;
    if (typeof params.strength === 'number') this._bloomParams.strength = params.strength;
    if (typeof params.radius === 'number') this._bloomParams.radius = params.radius;
  }

  /**
   * Request a static shadow-map bake on the next frame.
   */
  markShadowDirty() {
    this.renderer.shadowMap.needsUpdate = true;
  }

  /**
   * Toggle continuous per-frame shadow updates vs. on-demand baked shadows.
   * @param {boolean} enabled
   */
  setShadowAutoUpdate(enabled) {
    this.renderer.shadowMap.autoUpdate = !!enabled;
    if (enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  /**
   * Resize the renderer and any active Kawase bloom targets.
   * @param {number} width
   * @param {number} height
   */
  resize(width, height) {
    this._width = Math.max(1, Math.floor(width));
    this._height = Math.max(1, Math.floor(height));
    const dpr = Math.min(window.devicePixelRatio || 1, this._config.dprCap);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this._width, this._height, false);
    this._rebuildTargets();
  }

  _applyTierConfig() {
    const dpr = Math.min(window.devicePixelRatio || 1, this._config.dprCap);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this._width, this._height, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this._exposure;

    if (this.isKawaseActive()) {
      this._ensurePostPipeline();
      this._rebuildTargets();
    } else {
      this._disposeTargets();
    }
    this.markShadowDirty();
  }

  _ensurePostPipeline() {
    if (this._postScene) return;
    this._postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this._postScene = new THREE.Scene();
    this._fsGeo = createFullscreenTriangleGeo();

    this._matThreshold = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: THRESHOLD_DOWNSAMPLE_FRAG,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        tScene: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
        uThreshold: { value: this._bloomParams.threshold }
      }
    });

    this._matDown = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: KAWASE_DOWN_FRAG,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        tInput: { value: null },
        uHalfPixel: { value: new THREE.Vector2(1 / 320, 1 / 180) }
      }
    });

    this._matUp = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: KAWASE_UP_FRAG,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        tInput: { value: null },
        uHalfPixel: { value: new THREE.Vector2(1 / 160, 1 / 90) },
        uRadius: { value: this._bloomParams.radius }
      }
    });

    this._matComposite = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COMPOSITE_FRAG,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        tScene: { value: null },
        tBloom: { value: null },
        uStrength: { value: this._bloomParams.strength },
        uExposure: { value: this._exposure }
      }
    });

    this._fsMesh = new THREE.Mesh(this._fsGeo, this._matComposite);
    this._fsMesh.frustumCulled = false;
    this._postScene.add(this._fsMesh);
  }

  _disposeTargets() {
    if (this._sceneRT) {
      this._sceneRT.dispose();
      this._sceneRT = null;
    }
    if (this._bloomA) {
      this._bloomA.dispose();
      this._bloomA = null;
    }
    if (this._bloomB) {
      this._bloomB.dispose();
      this._bloomB = null;
    }
  }

  _rebuildTargets() {
    this._disposeTargets();
    if (!this.isKawaseActive()) return;

    const dpr = this.renderer.getPixelRatio();
    const rw = Math.max(2, Math.floor(this._width * dpr));
    const rh = Math.max(2, Math.floor(this._height * dpr));

    const maxSamples = this.renderer.capabilities.maxSamples || 0;
    const samples = Math.min(this._config.msaaSamples, maxSamples);

    this._sceneRT = new THREE.WebGLRenderTarget(rw, rh, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
      samples
    });

    const scale = this._config.bloomScale > 0 ? this._config.bloomScale : 0.25;
    const bw = Math.max(2, Math.floor(rw * scale));
    const bh = Math.max(2, Math.floor(rh * scale));
    const bw2 = Math.max(2, Math.floor(bw * 0.5));
    const bh2 = Math.max(2, Math.floor(bh * 0.5));

    this._bloomA = new THREE.WebGLRenderTarget(bw, bh, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false
    });

    this._bloomB = new THREE.WebGLRenderTarget(bw2, bh2, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false
    });
  }

  /**
   * Render a Three.js scene with either Direct 1-pass rendering or MSAA + 3-pass Dual-Kawase Bloom.
   *
   * @param {THREE.Scene} scene
   * @param {THREE.Camera} camera
   * @param {BloomParams} [bloomParams]
   */
  render(scene, camera, bloomParams) {
    if (this._disposed || this.contextLost) return;

    if (!this.isKawaseActive() || !this._sceneRT || !this._bloomA || !this._bloomB) {
      this.renderer.setRenderTarget(null);
      this.renderer.render(scene, camera);
      return;
    }

    const threshold = typeof bloomParams?.threshold === 'number'
      ? bloomParams.threshold
      : this._bloomParams.threshold;
    const strength = typeof bloomParams?.strength === 'number'
      ? bloomParams.strength
      : this._bloomParams.strength;
    const radius = typeof bloomParams?.radius === 'number'
      ? bloomParams.radius
      : this._bloomParams.radius;

    // 1. Render scene into hardware MSAA HalfFloat target (linear HDR output)
    this.renderer.setRenderTarget(this._sceneRT);
    this.renderer.render(scene, camera);

    // 2. Threshold + 1/4-res (or 1/2-res on Ultra) downsample into bloomA
    this._matThreshold.uniforms.tScene.value = this._sceneRT.texture;
    this._matThreshold.uniforms.uTexelSize.value.set(
      1.0 / this._sceneRT.width,
      1.0 / this._sceneRT.height
    );
    this._matThreshold.uniforms.uThreshold.value = threshold;
    this._fsMesh.material = this._matThreshold;
    this.renderer.setRenderTarget(this._bloomA);
    this.renderer.render(this._postScene, this._postCam);

    // 3. Dual-Kawase downsample (bloomA -> bloomB)
    this._matDown.uniforms.tInput.value = this._bloomA.texture;
    this._matDown.uniforms.uHalfPixel.value.set(
      0.5 / this._bloomA.width,
      0.5 / this._bloomA.height
    );
    this._fsMesh.material = this._matDown;
    this.renderer.setRenderTarget(this._bloomB);
    this.renderer.render(this._postScene, this._postCam);

    // 4. Dual-Kawase upsample (bloomB -> bloomA)
    this._matUp.uniforms.tInput.value = this._bloomB.texture;
    this._matUp.uniforms.uHalfPixel.value.set(
      0.5 / this._bloomB.width,
      0.5 / this._bloomB.height
    );
    this._matUp.uniforms.uRadius.value = radius;
    this._fsMesh.material = this._matUp;
    this.renderer.setRenderTarget(this._bloomA);
    this.renderer.render(this._postScene, this._postCam);

    // 5. Final ACES Filmic composite to screen
    this._matComposite.uniforms.tScene.value = this._sceneRT.texture;
    this._matComposite.uniforms.tBloom.value = this._bloomA.texture;
    this._matComposite.uniforms.uStrength.value = strength;
    this._matComposite.uniforms.uExposure.value = this._exposure;
    this._fsMesh.material = this._matComposite;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this._postScene, this._postCam);
  }

  /**
   * Snapshot renderer GPU memory & draw-call counters.
   */
  getStats() {
    return {
      memory: { ...this.renderer.info.memory },
      render: { ...this.renderer.info.render },
      tier: this._config.tier,
      kawaseActive: this.isKawaseActive()
    };
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;

    this.canvas.removeEventListener('webglcontextlost', this._handleContextLost, false);
    this.canvas.removeEventListener('webglcontextrestored', this._handleContextRestored, false);

    this._disposeTargets();
    if (this._fsGeo) this._fsGeo.dispose();
    if (this._matThreshold) this._matThreshold.dispose();
    if (this._matDown) this._matDown.dispose();
    if (this._matUp) this._matUp.dispose();
    if (this._matComposite) this._matComposite.dispose();
    this._fsGeo = null;
    this._matThreshold = null;
    this._matDown = null;
    this._matUp = null;
    this._matComposite = null;
    this._postScene = null;
    this._postCam = null;
    this._fsMesh = null;

    this.renderer.dispose();
  }
}
