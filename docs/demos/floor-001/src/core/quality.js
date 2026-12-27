/**
 * 3-tier adaptive GPU quality system (`ultra`, `high`, `performance`)
 * with automatic hardware heuristics and runtime switching.
 */

/** @typedef {import('./types.js').QualityTier} QualityTier */
/** @typedef {import('./types.js').QualityConfig} QualityConfig */

export const QUALITY_STORAGE_KEY = 'sao_f001_quality';

/** @type {readonly QualityTier[]} */
export const QUALITY_TIER_ORDER = Object.freeze(['performance', 'high', 'ultra']);

/** @type {Readonly<Record<QualityTier, Readonly<QualityConfig>>>} */
export const QUALITY_TIERS = Object.freeze({
  ultra: Object.freeze({
    tier: 'ultra',
    label: 'Ultra',
    dprCap: 1.5,
    bloomMode: 'kawase',
    bloomScale: 0.5,
    msaaSamples: 4,
    staticShadowSize: 2048,
    dynamicShadowSize: 512,
    grassBlades: 75000,
    grassLodDist: 65,
    useContactShadowOnly: false
  }),
  high: Object.freeze({
    tier: 'high',
    label: 'High',
    dprCap: 1.5,
    bloomMode: 'kawase',
    bloomScale: 0.25,
    msaaSamples: 4,
    staticShadowSize: 1024,
    dynamicShadowSize: 512,
    grassBlades: 75000,
    grassLodDist: 45,
    useContactShadowOnly: false
  }),
  performance: Object.freeze({
    tier: 'performance',
    label: 'Performance',
    dprCap: 1.0,
    bloomMode: 'direct',
    bloomScale: 0,
    msaaSamples: 0,
    staticShadowSize: 1024,
    dynamicShadowSize: 0,
    grassBlades: 24000,
    grassLodDist: 32,
    useContactShadowOnly: true
  })
});

/**
 * Validate whether a string is a valid quality tier.
 * @param {string | null | undefined} value
 * @returns {value is QualityTier}
 */
export function isValidQualityTier(value) {
  return value === 'ultra' || value === 'high' || value === 'performance';
}

/**
 * Return a mutable copy of a quality tier's configuration.
 * @param {QualityTier | string | null | undefined} tier
 * @returns {QualityConfig}
 */
export function getQualityConfig(tier) {
  const key = isValidQualityTier(tier) ? tier : 'high';
  return { ...QUALITY_TIERS[key] };
}

/**
 * Read saved quality preference from localStorage (if any).
 * @returns {QualityTier | null}
 */
export function getSavedQualityTier() {
  try {
    const raw = localStorage.getItem(QUALITY_STORAGE_KEY);
    if (isValidQualityTier(raw)) return raw;
  } catch {
    // Ignore storage access restrictions (private mode / sandboxed iframe).
  }
  return null;
}

/**
 * Persist user-selected quality tier to localStorage.
 * @param {QualityTier} tier
 * @returns {QualityTier}
 */
export function saveQualityTier(tier) {
  const canonical = isValidQualityTier(tier) ? tier : 'high';
  try {
    localStorage.setItem(QUALITY_STORAGE_KEY, canonical);
  } catch {
    // Ignore storage quota / security errors.
  }
  return canonical;
}

/**
 * Detect default GPU quality tier from saved preference, device hardware, and optional GL context.
 * Defaults to `'high'` on capable desktops and `'performance'` on mobile/low-end hardware.
 *
 * @param {WebGLRenderingContext | WebGL2RenderingContext | null} [gl]
 * @returns {QualityTier}
 */
export function detectDefaultTier(gl = null) {
  const saved = getSavedQualityTier();
  if (saved) return saved;

  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'high';
  }

  const ua = navigator.userAgent || '';
  const isMobileUa = /Android|iPhone|iPad|iPod|Mobile|webOS|BlackBerry/i.test(ua);
  const coarsePointer = typeof window.matchMedia === 'function'
    && window.matchMedia('(pointer: coarse)').matches;
  const smallViewport = (window.innerWidth || 1280) < 820;

  /** @type {number | undefined} */
  const deviceMem = /** @type {any} */ (navigator).deviceMemory;
  const cores = navigator.hardwareConcurrency || 8;
  const reducedMotion = typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (isMobileUa || (coarsePointer && smallViewport) || reducedMotion) {
    return 'performance';
  }
  if ((typeof deviceMem === 'number' && deviceMem <= 4) || cores <= 4) {
    return 'performance';
  }

  if (gl) {
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const rendererStr = dbg
        ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
        : String(gl.getParameter(gl.RENDERER) || '');
      if (/SwiftShader|llvmpipe|Software|Mali-4|Mali-T|Adreno \(TM\) [345]/i.test(rendererStr)) {
        return 'performance';
      }
    } catch {
      // Ignore WebGL debug info restrictions.
    }
  }

  return 'high';
}

/**
 * Stateful quality controller supporting runtime switching and listener subscriptions.
 */
export class QualityManager {
  /**
   * @param {QualityTier} [initialTier]
   */
  constructor(initialTier) {
    /** @type {QualityTier} */
    this._tier = isValidQualityTier(initialTier) ? initialTier : detectDefaultTier();
    /** @type {Set<(cfg: QualityConfig) => void>} */
    this._listeners = new Set();
  }

  /** @returns {QualityTier} */
  getTier() {
    return this._tier;
  }

  /** @returns {QualityConfig} */
  getConfig() {
    return getQualityConfig(this._tier);
  }

  /**
   * Switch tier at runtime, optionally persisting the choice.
   * @param {QualityTier} tier
   * @param {{ persist?: boolean }} [options]
   * @returns {QualityConfig}
   */
  setTier(tier, options = { persist: true }) {
    const next = isValidQualityTier(tier) ? tier : 'high';
    if (options.persist !== false) {
      saveQualityTier(next);
    }
    if (next === this._tier) {
      return this.getConfig();
    }
    this._tier = next;
    const cfg = this.getConfig();
    for (const fn of this._listeners) {
      fn(cfg);
    }
    return cfg;
  }

  /**
   * Subscribe to runtime quality tier changes. Returns an unsubscribe function.
   * @param {(cfg: QualityConfig) => void} listener
   * @returns {() => void}
   */
  subscribe(listener) {
    this._listeners.add(listener);
    return () => {
      this._listeners.delete(listener);
    };
  }

  dispose() {
    this._listeners.clear();
  }
}
