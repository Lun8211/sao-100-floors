/**
 * SAO 100 Floors — Floor 001 Unified Single-Shell Application (`main.js`)
 *
 * Mounts ONE shared `AdaptiveRenderer`, ONE `QualityManager`, ONE `SaoAudioCore`,
 * ONE `InputManager`, and ONE compiled `floor-001.json` spec across both
 * `#town` (Town of Beginnings & Emerald Plains) and `#boss` (Illfang Boss Rotunda).
 *
 * Key guarantees:
 * - Zero page reloads between Town ↔ Boss (`<100ms` deterministic `dispose()` → `mount()`)
 * - Browser / mobile Back button hash routing (`#town` ↔ `#boss`)
 * - 0% background CPU/GPU/audio burn on `document.hidden`
 * - 3D rendering paused underneath opaque Link Start 2D hyper-tunnel + double-click lock
 * - Hitstop `{ skipRender: true }` honored to skip redundant GPU frames
 * - Zero-thrashing dirty-checked HUD (0 DOM mutations on idle frames, cached refs)
 * - Compositor-only `translate3d` Boss lock-on reticle (0 layout thrashing)
 */

import { QualityManager, isValidQualityTier } from './core/quality.js';
import { AdaptiveRenderer } from './core/bloom.js';
import { SaoAudioCore } from './core/audio-core.js';
import { InputManager } from './core/input.js';
import {
  getWeaponSpec,
  getSavedWeaponId,
  saveWeaponId,
  isValidWeaponId
} from './core/weapons.js';
import { createTownScene } from './scenes/town-scene.js';
import { createBossScene } from './scenes/boss-scene.js';

/** @typedef {import('./core/types.js').FloorSpec} FloorSpec */
/** @typedef {import('./core/types.js').QualityTier} QualityTier */
/** @typedef {import('./core/types.js').SceneId} SceneId */
/** @typedef {import('./core/types.js').WeaponId} WeaponId */

/** @type {FloorSpec} */
const FALLBACK_FLOOR_SPEC = {
  schemaVersion: 1,
  floor: 1,
  zoneId: 'floor-001-town-and-plains',
  zoneName: '起點之鎮與翡翠草原',
  zoneNameEn: 'Floor 1: Town of Beginnings & Emerald Plains',
  diameterKm: 10.0,
  recommendedLevel: '1-10',
  physics: {
    gravity: 9.81,
    airDensity: 1.224,
    atmosphericPressureKpa: 101.2,
    friction: { cobble: 0.74, grass: 0.62 }
  },
  climate: {
    windDirection: 'S-SW',
    windSpeedRange: [1.8, 5.4],
    dayTempC: 22.0,
    nightTempC: 13.5,
    humidity: 55
  },
  lighting: {
    ceilingHeightM: 420,
    noonKelvin: 5700,
    sunsetKelvin: 2800
  },
  playerDefaults: {
    level: 4,
    maxHp: 701,
    staminaMax: 100,
    healingCrystals: 3,
    showcaseScaling: {
      enabledByDefault: false,
      showcaseMaxHp: 1000
    }
  },
  boss: {
    id: 'boss-floor-001',
    name: '狗頭人領主・伊爾方',
    title: 'Illfang the Kobold Lord',
    arenaRadius: 22.5,
    hpBars: 4,
    totalHp: 4000,
    phase2Threshold: 0.25,
    recommendedRaidSize: 42,
    lastAttackBonus: '午夜大衣（Coat of Midnight）',
    guardrails: {
      minTelegraphSec: 0.8,
      mandatorySwitchWindow: true
    },
    phases: [
      {
        id: 1,
        name: '骨斧＋圓盾形態',
        weapon: 'bone_axe',
        telegraphSec: 0.92,
        damage: 175,
        moveSpeed: 4.3,
        reach: 4.5,
        recoverSec: 1.05
      },
      {
        id: 2,
        name: '野太刀突變形態',
        weapon: 'nodachi',
        telegraphSec: 0.82,
        damage: 230,
        moveSpeed: 6.2,
        reach: 5.2,
        recoverSec: 0.65
      }
    ]
  },
  audio: {
    townBpm: 98,
    plainsBpm: 118,
    labyrinthBpm: 72,
    bossBpm: 140
  },
  compass: {
    townZone: 'south',
    labyrinthZone: 'north'
  }
};

/**
 * Fetch compiled `floor-001.json` once at boot with seamless offline fallback.
 * @returns {Promise<FloorSpec>}
 */
async function loadFloorSpec() {
  try {
    const res = await fetch('../../data/floors/floor-001.json', { cache: 'no-cache' });
    if (!res.ok) return FALLBACK_FLOOR_SPEC;
    const data = await res.json();
    if (data && typeof data === 'object' && data.boss && data.physics) {
      return /** @type {FloorSpec} */ (data);
    }
  } catch {
    // Offline file:// or unavailable static server — use embedded canonical spec.
  }
  return FALLBACK_FLOOR_SPEC;
}

/**
 * Parse `#town` / `#boss` route from URL hash.
 * @returns {SceneId}
 */
function parseRouteFromHash() {
  const raw = (window.location.hash || '').replace(/^#/, '').trim().toLowerCase();
  return raw === 'boss' || raw.startsWith('boss') ? 'boss' : 'town';
}

/**
 * Format seconds as `MM:SS`.
 * @param {number} sec
 * @returns {string}
 */
function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Format integer with thousands separator.
 * @param {number} n
 * @returns {string}
 */
function fmtNum(n) {
  return Math.max(0, Math.ceil(n)).toLocaleString('en-US');
}

/**
 * Cache ALL DOM references ONCE at boot (zero `getElementById` / `querySelectorAll` per frame).
 */
function collectDomRefs() {
  const byId = (id) => document.getElementById(id);
  const bossPipsEl = byId('boss-pips');
  return {
    viewport: /** @type {HTMLCanvasElement} */ (byId('viewport')),
    tunnelCanvas: /** @type {HTMLCanvasElement} */ (byId('link-tunnel')),
    webglBanner: byId('webgl-banner'),
    dangerVignette: byId('vignette-danger'),

    // Top-right utilities
    todBtns: Array.from(document.querySelectorAll('.tod-btn')),
    qualityBtns: Array.from(document.querySelectorAll('.quality-btn')),
    hudTimer: byId('hud-timer'),
    btnMute: byId('btn-mute'),
    muteLabel: byId('mute-label'),
    audioWaves: byId('audio-waves'),
    btnGoBoss: byId('btn-go-boss'),
    btnGoTown: byId('btn-go-town'),

    // Town shell
    townHud: byId('town-hud'),
    titleOverlay: byId('title-overlay'),
    btnLinkStart: byId('btn-link-start'),
    btnTitleBoss: byId('btn-title-boss'),
    zonePill: byId('zone-pill'),
    zoneLabel: byId('zone-label'),
    coordsText: byId('coords-text'),
    hudWeapon: byId('hud-weapon'),
    zoneBanner: byId('zone-banner'),
    zbTitle: byId('zb-title'),
    zbSub: byId('zb-sub'),
    interactPrompt: byId('interact-prompt'),
    vistaBtns: Array.from(document.querySelectorAll('.vista-btn')),

    // Town NPC modal
    npcModal: byId('npc-modal'),
    npcName: byId('npc-name'),
    npcRole: byId('npc-role'),
    npcText: byId('npc-text'),
    npcWeapons: byId('npc-weapons'),
    npcWeaponBtns: Array.from(document.querySelectorAll('.wep-pick')),
    npcGoBoss: byId('npc-go-boss'),
    btnCloseNpc: byId('btn-close-npc'),

    // Boss shell
    lockReticle: byId('lock-reticle'),
    damageLayer: byId('damage-layer'),
    bossHud: byId('boss-hud'),
    playerHpText: byId('player-hp-text'),
    playerHpGhost: byId('player-hp-ghost'),
    playerHpFill: byId('player-hp-fill'),
    crystalGems: [byId('gem-0'), byId('gem-1'), byId('gem-2')],
    hudCrystals: byId('hud-crystals'),
    hudSwitch: byId('hud-switch'),
    switchFill: byId('switch-fill'),
    hudLock: byId('hud-lock'),
    bossNameZh: byId('boss-name-zh'),
    bossNameEn: byId('boss-name-en'),
    bossPhaseTag: byId('boss-phase-tag'),
    bossHpGhost: byId('boss-hp-ghost'),
    bossHpFill: byId('boss-hp-fill'),
    bossPipSegs: bossPipsEl ? Array.from(bossPipsEl.querySelectorAll('.bar-seg')) : [],
    bossBarsLabel: byId('boss-bars-label'),
    bossHpText: byId('boss-hp-text'),
    cinematicBanner: byId('cinematic-banner'),
    bannerTitle: byId('banner-title'),
    bannerSub: byId('banner-sub'),
    calloutToast: byId('callout-toast'),

    // Touch Boss action buttons
    touchSkill: byId('touch-skill'),
    touchParry: byId('touch-parry'),
    touchDodge: byId('touch-dodge'),
    touchSwitch: byId('touch-switch'),
    touchHeal: byId('touch-heal'),

    // Boss modals
    bossMenuOverlay: byId('boss-menu-overlay'),
    bossWeaponBtns: Array.from(document.querySelectorAll('.weapon-btn')),
    bossModeBtns: Array.from(document.querySelectorAll('.mode-btn')),
    chkShowcaseHp: /** @type {HTMLInputElement | null} */ (byId('chk-showcase-hp')),
    hpPresetNote: byId('hp-preset-note'),
    btnBossStart: byId('btn-boss-start'),
    victoryOverlay: byId('victory-overlay'),
    vicRewardTitle: byId('vic-reward-title'),
    vicRank: byId('vic-rank'),
    vicTime: byId('vic-time'),
    vicParries: byId('vic-parries'),
    vicSwitches: byId('vic-switches'),
    btnReplayWin: byId('btn-replay-win'),
    btnWinTown: byId('btn-win-town'),
    defeatOverlay: byId('defeat-overlay'),
    defeatDesc: byId('defeat-desc'),
    btnReplayLose: byId('btn-replay-lose'),
    btnLoseTown: byId('btn-lose-town')
  };
}

async function boot() {
  const dom = collectDomRefs();
  if (!dom.viewport) return;

  const floorSpec = await loadFloorSpec();

  /** @param {string | null} msg */
  function setWebglBanner(msg) {
    if (!dom.webglBanner) return;
    if (msg) {
      dom.webglBanner.textContent = msg;
      dom.webglBanner.hidden = false;
    } else {
      dom.webglBanner.hidden = true;
    }
  }

  // Hydrate Boss labels & canonical HP defaults directly from compiled `floor-001.json`
  const canonMaxHp = floorSpec.playerDefaults?.maxHp || 701;
  const showcaseMaxHp = floorSpec.playerDefaults?.showcaseScaling?.showcaseMaxHp || 1000;
  const bossTotalHp = floorSpec.boss?.totalHp || 4000;
  const bossHpBars = floorSpec.boss?.hpBars || 4;
  if (dom.bossNameZh && floorSpec.boss?.name) dom.bossNameZh.textContent = floorSpec.boss.name;
  if (dom.bossNameEn && floorSpec.boss?.title) dom.bossNameEn.textContent = floorSpec.boss.title;
  if (dom.playerHpText) dom.playerHpText.textContent = `${fmtNum(canonMaxHp)} / ${fmtNum(canonMaxHp)}`;
  if (dom.bossHpText) dom.bossHpText.textContent = `${fmtNum(bossTotalHp)} / ${fmtNum(bossTotalHp)}`;
  if (dom.hpPresetNote) dom.hpPresetNote.textContent = `CANON LV.0${floorSpec.playerDefaults?.level || 4} · ${canonMaxHp} HP`;
  if (dom.vicRewardTitle && floorSpec.boss?.lastAttackBonus) {
    dom.vicRewardTitle.textContent = `LAST ATTACK BONUS · ${floorSpec.boss.lastAttackBonus}`;
  }

  // Shared core singletons
  /** @type {AdaptiveRenderer} */
  let adaptiveRenderer;
  try {
    adaptiveRenderer = new AdaptiveRenderer({
      canvas: dom.viewport,
      onContextLost: () => {
        setWebglBanner('WebGL 渲染內容暫時中斷，正在等待 GPU 恢復（不會遺失進度）…');
        stopLoop();
      },
      onContextRestored: () => {
        setWebglBanner(null);
        adaptiveRenderer.resize(window.innerWidth, window.innerHeight);
        if (activeScene && typeof activeScene.onQualityChange === 'function') {
          activeScene.onQualityChange(qualityManager.getConfig());
        }
        if (activeScene && typeof activeScene.resize === 'function') {
          activeScene.resize(window.innerWidth, window.innerHeight);
        }
        startLoop();
      }
    });
  } catch (err) {
    setWebglBanner(
      `此瀏覽器環境無法初始化 WebGL2（${err instanceof Error ? err.message : String(err)}）。請啟用硬體加速後重新整理。`
    );
    return;
  }

  const qualityManager = new QualityManager(adaptiveRenderer.getTier());
  const audio = new SaoAudioCore(floorSpec.audio);
  const input = new InputManager();
  input.attach(dom.viewport, {
    onEscape: () => {
      if (npcModalOpen) {
        closeNpcModal();
      }
    }
  });

  // Persistent app state
  /** @type {WeaponId} */
  let currentWeaponId = getSavedWeaponId();
  let muted = false;
  let ironmanMode = false;
  let showcaseHpEnabled = Boolean(floorSpec.playerDefaults?.showcaseScaling?.enabledByDefault);
  let townEntered = false;
  let npcModalOpen = false;
  let pageHidden = document.hidden;

  // Tunnel animation state (with double-click guard + 3D pause)
  let tunnelRunning = false;
  let tunnelRafId = 0;

  // Active scene & RAF loop state
  /** @type {any} */
  let activeScene = null;
  /** @type {SceneId | null} */
  let activeSceneId = null;
  let isTransitioning = false;
  let rafId = 0;
  let lastFrameMs = performance.now();
  let elapsedSec = 0;

  // Timers for banners/toasts
  /** @type {ReturnType<typeof setTimeout> | null} */
  let zoneBannerTimer = null;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let bossBannerTimer = null;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let calloutTimer = null;

  // Dirty-checking cache — guarantees 0 DOM writes on idle frames!
  const hudCache = {
    coordsText: '',
    zone: '',
    prompt: '',
    timerText: '',
    playerHpPct: '',
    playerHpTier: '',
    playerHpText: '',
    dangerActive: false,
    crystals: -1,
    switchText: '',
    switchReady: true,
    switchPct: '',
    lockOn: true,
    bossBarsLeft: bossHpBars,
    bossBarPct: '',
    bossPhase: 1,
    bossHpText: '',
    reticleVisible: false,
    reticleStagger: false,
    reticleX: NaN,
    reticleY: NaN
  };

  function resetBossHudCache() {
    hudCache.timerText = '';
    hudCache.playerHpPct = '';
    hudCache.playerHpTier = '';
    hudCache.playerHpText = '';
    hudCache.dangerActive = false;
    hudCache.crystals = -1;
    hudCache.switchText = '';
    hudCache.switchReady = true;
    hudCache.switchPct = '';
    hudCache.lockOn = true;
    hudCache.bossBarsLeft = bossHpBars;
    hudCache.bossBarPct = '';
    hudCache.bossPhase = 1;
    hudCache.bossHpText = '';
    hudCache.reticleVisible = false;
    hudCache.reticleStagger = false;
    hudCache.reticleX = NaN;
    hudCache.reticleY = NaN;
    if (dom.playerHpGhost) dom.playerHpGhost.style.width = '100%';
    if (dom.bossHpGhost) dom.bossHpGhost.style.width = '100%';
    if (dom.dangerVignette) dom.dangerVignette.classList.remove('active');
    if (dom.lockReticle) {
      dom.lockReticle.classList.remove('visible', 'stagger');
    }
    if (dom.damageLayer) {
      dom.damageLayer.textContent = '';
    }
  }

  function resetTownHudCache() {
    hudCache.coordsText = '';
    hudCache.zone = '';
    hudCache.prompt = '';
    if (dom.interactPrompt) dom.interactPrompt.classList.remove('show');
  }

  /* ========================================================================
   * QUALITY TIER SYNC
   * ======================================================================== */
  /** @param {QualityTier} tier */
  function syncQualityButtons(tier) {
    for (let i = 0; i < dom.qualityBtns.length; i++) {
      const btn = dom.qualityBtns[i];
      btn.classList.toggle('active', btn.getAttribute('data-quality') === tier);
    }
  }

  /** @param {QualityTier} tier */
  function setQuality(tier) {
    if (!isValidQualityTier(tier)) return qualityManager.getConfig();
    const cfg = qualityManager.setTier(tier, { persist: true });
    adaptiveRenderer.setTier(cfg.tier);
    syncQualityButtons(cfg.tier);
    if (activeScene && typeof activeScene.onQualityChange === 'function') {
      activeScene.onQualityChange(cfg);
    }
    return cfg;
  }

  syncQualityButtons(qualityManager.getTier());

  /* ========================================================================
   * WEAPON SYNC (SHARED ACROSS TOWN BLACKSMITH & BOSS LOADOUT)
   * ======================================================================== */
  /** @param {string} id */
  function applyWeapon(id) {
    const nextId = saveWeaponId(isValidWeaponId(id) ? id : 'sword');
    currentWeaponId = nextId;
    const spec = getWeaponSpec(nextId);

    if (dom.hudWeapon) {
      dom.hudWeapon.textContent = `EQUIPPED · ${spec.name}`;
    }
    for (let i = 0; i < dom.npcWeaponBtns.length; i++) {
      const btn = dom.npcWeaponBtns[i];
      btn.classList.toggle('selected', btn.getAttribute('data-wep') === nextId);
    }
    for (let i = 0; i < dom.bossWeaponBtns.length; i++) {
      const btn = dom.bossWeaponBtns[i];
      btn.classList.toggle('selected', btn.getAttribute('data-weapon') === nextId);
    }
    if (activeScene && typeof activeScene.setWeapon === 'function') {
      activeScene.setWeapon(nextId);
    }
  }

  applyWeapon(currentWeaponId);

  /* ========================================================================
   * TOWN HUD HELPERS (DIRTY-CHECKED)
   * ======================================================================== */
  /**
   * @param {string} title
   * @param {string} sub
   */
  function showZoneBanner(title, sub) {
    if (!dom.zoneBanner || !dom.zbTitle || !dom.zbSub) return;
    dom.zbTitle.textContent = title;
    dom.zbSub.textContent = sub;
    dom.zoneBanner.classList.add('show');
    if (zoneBannerTimer !== null) clearTimeout(zoneBannerTimer);
    zoneBannerTimer = setTimeout(() => {
      if (dom.zoneBanner) dom.zoneBanner.classList.remove('show');
    }, 3200);
  }

  /** @param {string | null | undefined} text */
  function setInteractPrompt(text) {
    const next = text || '';
    if (next === hudCache.prompt) return;
    hudCache.prompt = next;
    if (!dom.interactPrompt) return;
    if (next) {
      dom.interactPrompt.textContent = next;
      dom.interactPrompt.classList.add('show');
    } else {
      dom.interactPrompt.classList.remove('show');
    }
  }

  /** @param {any} npc */
  function openNpcModal(npc) {
    if (!npc || !dom.npcModal) return;
    if (dom.npcName) dom.npcName.textContent = npc.name || '';
    if (dom.npcRole) dom.npcRole.textContent = npc.role || '';
    if (dom.npcText) dom.npcText.textContent = npc.dialog || npc.text || '';
    const isSmith = Boolean(npc.isBlacksmith);
    if (dom.npcWeapons) dom.npcWeapons.hidden = !isSmith;
    if (dom.npcGoBoss) dom.npcGoBoss.hidden = !isSmith;
    applyWeapon(currentWeaponId);
    npcModalOpen = true;
    input.setModalLocked(true);
    dom.npcModal.classList.add('open');
  }

  function closeNpcModal() {
    if (!npcModalOpen) return;
    npcModalOpen = false;
    if (dom.npcModal) dom.npcModal.classList.remove('open');
    input.setModalLocked(false);
  }

  /* ========================================================================
   * LINK START 2D HYPER-TUNNEL (PAUSES 3D UNDERNEATH + DOUBLE-CLICK GUARD)
   * ======================================================================== */
  function cancelHyperTunnel() {
    if (!tunnelRunning) return;
    tunnelRunning = false;
    if (tunnelRafId) {
      cancelAnimationFrame(tunnelRafId);
      tunnelRafId = 0;
    }
    if (dom.tunnelCanvas) {
      dom.tunnelCanvas.classList.remove('active');
    }
  }

  /** @param {() => void} onDone */
  function runHyperTunnel(onDone) {
    if (tunnelRunning) return;
    const canvas = dom.tunnelCanvas;
    if (!canvas) {
      onDone();
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      onDone();
      return;
    }

    tunnelRunning = true;
    audio.init();
    audio.playLinkStart();

    if (dom.titleOverlay) dom.titleOverlay.classList.add('hidden');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    canvas.classList.add('active');

    const colors = ['#38bdf8', '#34e0a1', '#facc15', '#f472b6', '#a78bfa', '#ffffff'];
    const rings = Array.from({ length: 42 }, (_, i) => ({
      z: 0.1 + (i / 42) * 3.2,
      rot: Math.random() * Math.PI * 2,
      sides: 6 + (i % 3) * 2,
      col: colors[i % colors.length]
    }));

    const start = performance.now();
    const dur = 1280;

    function frame(now) {
      if (!tunnelRunning) return;
      const p = Math.min(1, (now - start) / dur);
      const w = canvas.width;
      const h = canvas.height;
      const cx = w * 0.5;
      const cy = h * 0.5;

      ctx.fillStyle = p > 0.78
        ? `rgba(240, 250, 255, ${(p - 0.78) / 0.22})`
        : 'rgba(6, 10, 18, 0.34)';
      ctx.fillRect(0, 0, w, h);

      if (p < 0.86) {
        for (let i = 0; i < rings.length; i++) {
          const r = rings[i];
          r.z -= 0.068 + p * 0.055;
          if (r.z < 0.08) r.z += 3.2;
          const rad = (Math.min(w, h) * 0.42) / r.z;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(r.rot + p * 2.4);
          ctx.strokeStyle = r.col;
          ctx.lineWidth = Math.max(1.2, 4.5 / r.z);
          ctx.globalAlpha = Math.min(1, (1 - r.z / 3.4) * 1.1);
          ctx.beginPath();
          for (let s = 0; s <= r.sides; s++) {
            const a = (s / r.sides) * Math.PI * 2;
            const x = Math.cos(a) * rad;
            const y = Math.sin(a) * rad;
            if (s === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
          ctx.restore();
        }

        ctx.save();
        ctx.globalAlpha = Math.sin(Math.min(1, p / 0.82) * Math.PI);
        ctx.fillStyle = '#ffffff';
        ctx.font = '600 34px "Cormorant Garamond", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.fillText('L I N K   S T A R T', cx, cy + 12);
        ctx.restore();
      }

      if (p < 1) {
        tunnelRafId = requestAnimationFrame(frame);
      } else {
        tunnelRunning = false;
        tunnelRafId = 0;
        canvas.classList.remove('active');
        audio.playTeleportArrive();
        lastFrameMs = performance.now();
        onDone();
      }
    }

    tunnelRafId = requestAnimationFrame(frame);
  }

  /* ========================================================================
   * BOSS HUD HELPERS (DIRTY-CHECKED, ZERO IDLE DOM MUTATIONS)
   * ======================================================================== */
  /**
   * @param {string} title
   * @param {string} sub
   */
  function showBossBanner(title, sub) {
    if (!dom.cinematicBanner || !dom.bannerTitle || !dom.bannerSub) return;
    dom.bannerTitle.textContent = title;
    dom.bannerSub.textContent = sub;
    dom.cinematicBanner.classList.add('show');
    if (bossBannerTimer !== null) clearTimeout(bossBannerTimer);
    bossBannerTimer = setTimeout(() => {
      if (dom.cinematicBanner) dom.cinematicBanner.classList.remove('show');
    }, 3400);
  }

  /**
   * @param {string} text
   * @param {string} [colorCss]
   */
  function showBossToast(text, colorCss = '#f4f0e7') {
    if (!dom.calloutToast || !text) return;
    dom.calloutToast.textContent = text;
    dom.calloutToast.style.color = colorCss;
    dom.calloutToast.classList.add('show');
    if (calloutTimer !== null) clearTimeout(calloutTimer);
    calloutTimer = setTimeout(() => {
      if (dom.calloutToast) dom.calloutToast.classList.remove('show');
    }, 1450);
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {number} dmg
   * @param {string} [style]
   */
  function spawnBossDamage(x, y, dmg, style = 'normal') {
    if (!dom.damageLayer) return;
    if (dom.damageLayer.childElementCount >= 18) {
      dom.damageLayer.firstElementChild?.remove();
    }
    const el = document.createElement('div');
    el.className = `dmg-pop ${style}`;
    el.textContent = style === 'break' ? `${dmg} BREAK` : (style === 'hurt' ? `-${dmg}` : `${dmg}`);
    el.style.setProperty('--dx', `${x.toFixed(1)}px`);
    el.style.setProperty('--dy', `${y.toFixed(1)}px`);
    dom.damageLayer.appendChild(el);
    setTimeout(() => el.remove(), 860);
  }

  /**
   * Dirty-checked Boss HUD snapshot sync (0 DOM writes when unchanged).
   * @param {any} snap
   */
  function applyBossHudSnapshot(snap) {
    if (!snap || activeSceneId !== 'boss') return;

    const pHp = typeof snap.playerHp === 'number' ? snap.playerHp : (snap.player?.hp ?? canonMaxHp);
    const pMax = typeof snap.playerHpMax === 'number' ? snap.playerHpMax : (snap.player?.hpMax ?? canonMaxHp);
    const crystals = typeof snap.crystals === 'number' ? snap.crystals : (snap.player?.crystals ?? 3);
    const swCd = typeof snap.switchCooldown === 'number' ? snap.switchCooldown : (snap.player?.switchCooldown ?? 0);
    const bHp = typeof snap.bossHp === 'number' ? snap.bossHp : (snap.boss?.hp ?? bossTotalHp);
    const bMax = typeof snap.bossHpMax === 'number' ? snap.bossHpMax : (snap.boss?.hpMax ?? bossTotalHp);
    const bPhase = typeof snap.bossPhase === 'number' ? snap.bossPhase : (snap.boss?.phase ?? 1);
    const lockOn = typeof snap.lockOn === 'boolean' ? snap.lockOn : hudCache.lockOn;
    const sec = typeof snap.elapsedSec === 'number' ? snap.elapsedSec : 0;

    // 1. Timer
    const nextTimer = fmtTime(sec);
    if (nextTimer !== hudCache.timerText) {
      hudCache.timerText = nextTimer;
      if (dom.hudTimer) dom.hudTimer.textContent = nextTimer;
    }

    // 2. Player HP Bar
    const pPctNum = pMax > 0 ? Math.max(0, Math.min(100, (pHp / pMax) * 100)) : 0;
    const pPctStr = `${pPctNum.toFixed(1)}%`;
    if (pPctStr !== hudCache.playerHpPct) {
      hudCache.playerHpPct = pPctStr;
      if (dom.playerHpFill) dom.playerHpFill.style.width = pPctStr;
      if (dom.playerHpGhost) dom.playerHpGhost.style.width = pPctStr;
    }

    const pTier = pPctNum < 20 ? 'red' : (pPctNum < 50 ? 'amber' : 'green');
    if (pTier !== hudCache.playerHpTier) {
      hudCache.playerHpTier = pTier;
      if (dom.playerHpFill) {
        dom.playerHpFill.classList.toggle('amber', pTier === 'amber');
        dom.playerHpFill.classList.toggle('red', pTier === 'red');
      }
    }

    const danger = pHp > 0 && pPctNum < 20;
    if (danger !== hudCache.dangerActive) {
      hudCache.dangerActive = danger;
      if (dom.dangerVignette) dom.dangerVignette.classList.toggle('active', danger);
    }

    const pText = `${fmtNum(pHp)} / ${fmtNum(pMax)}`;
    if (pText !== hudCache.playerHpText) {
      hudCache.playerHpText = pText;
      if (dom.playerHpText) dom.playerHpText.textContent = pText;
    }

    // 3. Crystals
    if (crystals !== hudCache.crystals) {
      hudCache.crystals = crystals;
      for (let i = 0; i < dom.crystalGems.length; i++) {
        const g = dom.crystalGems[i];
        if (!g) continue;
        g.classList.toggle('on', i < crystals);
        g.classList.toggle('off', i >= crystals);
      }
      if (dom.hudCrystals) dom.hudCrystals.textContent = `×${crystals}`;
    }

    // 4. Switch readiness
    const swReady = swCd <= 0.05;
    const swText = swReady ? 'Q SWITCH' : `SWITCH ${swCd.toFixed(1)}s`;
    const swPct = swReady ? '100%' : `${Math.max(0, Math.min(100, (1 - swCd / 10) * 100)).toFixed(0)}%`;
    if (swText !== hudCache.switchText) {
      hudCache.switchText = swText;
      if (dom.hudSwitch) dom.hudSwitch.textContent = swText;
    }
    if (swReady !== hudCache.switchReady) {
      hudCache.switchReady = swReady;
      if (dom.hudSwitch) {
        dom.hudSwitch.classList.toggle('ready', swReady);
        dom.hudSwitch.classList.toggle('cd', !swReady);
      }
    }
    if (swPct !== hudCache.switchPct) {
      hudCache.switchPct = swPct;
      if (dom.switchFill) dom.switchFill.style.width = swPct;
    }

    // 5. Lock-on indicator
    if (lockOn !== hudCache.lockOn) {
      hudCache.lockOn = lockOn;
      if (dom.hudLock) {
        dom.hudLock.textContent = lockOn ? 'LOCK ON' : 'LOCK OFF';
        dom.hudLock.style.opacity = lockOn ? '0.92' : '0.38';
      }
    }

    // 6. Boss 4-bar SAO gauge
    const barSize = bMax / bossHpBars;
    const barsLeft = typeof snap.bossBarsLeft === 'number'
      ? snap.bossBarsLeft
      : (bHp <= 0 ? 0 : Math.ceil(bHp / barSize));
    const curBarHp = bHp <= 0 ? 0 : ((bHp - 1) % barSize) + 1;
    const barPctStr = bHp <= 0 ? '0.0%' : `${((curBarHp / barSize) * 100).toFixed(1)}%`;

    if (barsLeft !== hudCache.bossBarsLeft || bPhase !== hudCache.bossPhase) {
      const barDropped = barsLeft < hudCache.bossBarsLeft;
      hudCache.bossBarsLeft = barsLeft;
      if (barDropped && dom.bossHpGhost) {
        dom.bossHpGhost.style.transition = 'none';
        dom.bossHpGhost.style.width = '100%';
        void dom.bossHpGhost.offsetWidth;
        dom.bossHpGhost.style.transition = '';
      }
      for (let i = 0; i < dom.bossPipSegs.length; i++) {
        const seg = dom.bossPipSegs[i];
        seg.classList.toggle('lit', i < barsLeft && bPhase === 1);
        seg.classList.toggle('ruby', i < barsLeft && bPhase >= 2);
      }
      if (dom.bossBarsLabel) dom.bossBarsLabel.textContent = `BARS ×${barsLeft}`;
    }

    if (barPctStr !== hudCache.bossBarPct) {
      hudCache.bossBarPct = barPctStr;
      if (dom.bossHpFill) dom.bossHpFill.style.width = barPctStr;
      if (dom.bossHpGhost) dom.bossHpGhost.style.width = barPctStr;
    }

    if (bPhase !== hudCache.bossPhase) {
      hudCache.bossPhase = bPhase;
      if (dom.bossHpFill) dom.bossHpFill.classList.toggle('p2', bPhase >= 2);
      if (dom.bossPhaseTag) {
        dom.bossPhaseTag.textContent = bPhase >= 2 ? 'PHASE II · 野太刀解放' : 'PHASE I · 骨斧圓盾';
        dom.bossPhaseTag.classList.toggle('p2', bPhase >= 2);
      }
    }

    const bText = `${fmtNum(bHp)} / ${fmtNum(bMax)}`;
    if (bText !== hudCache.bossHpText) {
      hudCache.bossHpText = bText;
      if (dom.bossHpText) dom.bossHpText.textContent = bText;
    }
  }

  /**
   * Compositor-only `translate3d` reticle updater (dirty-checked).
   * @param {number | { x: number, y: number, visible: boolean, stagger?: boolean }} xOrObj
   * @param {number} [yArg]
   * @param {boolean} [visArg]
   * @param {boolean} [staggerArg]
   */
  function applyBossReticle(xOrObj, yArg, visArg, staggerArg) {
    if (!dom.lockReticle || activeSceneId !== 'boss') return;
    let x = 0;
    let y = 0;
    let visible = false;
    let stagger = false;
    if (typeof xOrObj === 'object' && xOrObj !== null) {
      x = xOrObj.x || 0;
      y = xOrObj.y || 0;
      visible = Boolean(xOrObj.visible);
      stagger = Boolean(xOrObj.stagger);
    } else {
      x = Number(xOrObj) || 0;
      y = Number(yArg) || 0;
      visible = Boolean(visArg);
      stagger = Boolean(staggerArg);
    }

    if (visible !== hudCache.reticleVisible) {
      hudCache.reticleVisible = visible;
      dom.lockReticle.classList.toggle('visible', visible);
    }
    if (stagger !== hudCache.reticleStagger) {
      hudCache.reticleStagger = stagger;
      dom.lockReticle.classList.toggle('stagger', stagger);
    }
    if (visible) {
      const rx = Math.round(x * 2) * 0.5;
      const ry = Math.round(y * 2) * 0.5;
      if (rx !== hudCache.reticleX || ry !== hudCache.reticleY) {
        hudCache.reticleX = rx;
        hudCache.reticleY = ry;
        dom.lockReticle.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
      }
    }
  }

  /* ========================================================================
   * SCENE CALLBACK BUNDLES
   * ======================================================================== */
  const townCallbacks = {
    /**
     * @param {number | { x: number, z: number, zone?: string }} xOrObj
     * @param {number} [zArg]
     * @param {string} [zoneArg]
     */
    onCoords(xOrObj, zArg, zoneArg) {
      let x = 0;
      let z = 0;
      let zone = hudCache.zone || 'town';
      if (typeof xOrObj === 'object' && xOrObj !== null) {
        x = xOrObj.x || 0;
        z = xOrObj.z || 0;
        if (xOrObj.zone) zone = xOrObj.zone;
      } else {
        x = Number(xOrObj) || 0;
        z = Number(zArg) || 0;
        if (zoneArg) zone = zoneArg;
      }
      const nextCoords = `X ${x.toFixed(1)} · Z ${z.toFixed(1)}`;
      if (nextCoords !== hudCache.coordsText) {
        hudCache.coordsText = nextCoords;
        if (dom.coordsText) dom.coordsText.textContent = nextCoords;
      }
      if (zone !== hudCache.zone) {
        hudCache.zone = zone;
        const isPlains = zone === 'plains';
        if (dom.zonePill) dom.zonePill.classList.toggle('plains', isPlains);
        if (dom.zoneLabel) {
          dom.zoneLabel.textContent = isPlains ? 'FIELD · 翡翠草原' : 'SAFE AREA · 起點之鎮';
        }
      }
    },
    onPrompt(text) {
      setInteractPrompt(text);
    },
    onGatePrompt(text) {
      setInteractPrompt(text);
    },
    onNpcDialog(npc) {
      openNpcModal(npc);
    },
    onZoneBanner(title, sub) {
      showZoneBanner(title, sub);
    }
  };

  const bossCallbacks = {
    onHud(snapshot) {
      applyBossHudSnapshot(snapshot);
    },
    onReticle(xOrObj, y, visible, stagger) {
      applyBossReticle(xOrObj, y, visible, stagger);
    },
    onToast(text, colorCss) {
      showBossToast(text, colorCss);
    },
    onCallout(text, colorCss) {
      showBossToast(text, colorCss);
    },
    onPhase2(title, sub) {
      showBossBanner(
        title || 'PHASE II · NODACHI AWAKENED',
        sub || '伊爾方拋棄骨斧圓盾，拔出野太刀！'
      );
    },
    onBanner(title, sub) {
      showBossBanner(title, sub);
    },
    onDamage(x, y, dmg, style) {
      spawnBossDamage(x, y, dmg, style);
    },
    onVictory(stats = {}) {
      if (dom.dangerVignette) dom.dangerVignette.classList.remove('active');
      if (dom.lockReticle) dom.lockReticle.classList.remove('visible');
      hudCache.dangerActive = false;
      hudCache.reticleVisible = false;
      input.setModalLocked(true);
      if (dom.vicTime) dom.vicTime.textContent = fmtTime(stats.timeSec || 0);
      if (dom.vicParries) dom.vicParries.textContent = String(stats.parries ?? 0);
      if (dom.vicSwitches) dom.vicSwitches.textContent = String(stats.switches ?? 0);
      if (dom.vicRank) dom.vicRank.textContent = stats.rank || 'S';
      if (dom.victoryOverlay) dom.victoryOverlay.classList.remove('hidden');
    },
    onDefeat(isIronman) {
      const iron = typeof isIronman === 'boolean' ? isIronman : ironmanMode;
      if (dom.dangerVignette) dom.dangerVignette.classList.remove('active');
      if (dom.lockReticle) dom.lockReticle.classList.remove('visible');
      hudCache.dangerActive = false;
      hudCache.reticleVisible = false;
      input.setModalLocked(true);
      if (dom.defeatDesc) {
        dom.defeatDesc.textContent = iron
          ? '【鐵人一命模式】你的名字已在黑鐵宮生命之碑劃上橫線，角色碎裂為多邊形消散。是否開啟新輪迴再次挑戰第 1 層守層 Boss？'
          : '虛擬體已在月光石室中碎裂為多邊形。善用右鍵精準彈反（1.75x 破防硬直）與 Q 鍵呼叫細劍隊友 Switch! 承接仇恨，再次挑戰伊爾方。';
      }
      if (dom.defeatOverlay) dom.defeatOverlay.classList.remove('hidden');
    }
  };

  /* ========================================================================
   * SINGLE-SHELL SCENE MANAGER & HASH ROUTING (`#town` ↔ `#boss`)
   * ======================================================================== */
  /**
   * @param {SceneId} targetId
   * @param {{ updateHash?: boolean, autoStart?: boolean }} [opts]
   */
  function navigate(targetId, opts = {}) {
    const nextId = targetId === 'boss' ? 'boss' : 'town';
    if (isTransitioning) return;
    if (activeSceneId === nextId && activeScene) {
      if (nextId === 'boss' && opts.autoStart) startBossFight();
      return;
    }

    isTransitioning = true;
    try {
      cancelHyperTunnel();
      closeNpcModal();
      input.setModalLocked(false);
      input.clearKeys();

      // Deterministically dispose outgoing scene & silence previous audio BEFORE allocating incoming scene
      if (activeScene) {
        if (typeof activeScene.dispose === 'function') {
          activeScene.dispose();
        }
        activeScene = null;
      }
      audio.enterMode('silent');

      activeSceneId = nextId;
      document.body.dataset.scene = nextId;

      if (opts.updateHash !== false) {
        const expectedHash = `#${nextId}`;
        if (window.location.hash !== expectedHash) {
          window.location.hash = expectedHash;
        }
      }

      const callbacks = nextId === 'boss' ? bossCallbacks : townCallbacks;
      const ctx = {
        canvas: dom.viewport,
        adaptiveRenderer,
        renderer: adaptiveRenderer.renderer,
        quality: qualityManager.getConfig(),
        qualityManager,
        audio,
        input,
        floorSpec,
        getWeaponId: () => currentWeaponId,
        setWeaponId: (id) => applyWeapon(id),
        navigate: (dest, navOpts) => navigate(dest, navOpts),
        navigateTo: (dest, navOpts) => navigate(dest, navOpts),
        callbacks,
        hud: callbacks
      };

      if (nextId === 'town') {
        resetTownHudCache();
        if (dom.bossHud) dom.bossHud.classList.remove('visible');
        if (dom.bossMenuOverlay) dom.bossMenuOverlay.classList.add('hidden');
        if (dom.victoryOverlay) dom.victoryOverlay.classList.add('hidden');
        if (dom.defeatOverlay) dom.defeatOverlay.classList.add('hidden');
        if (dom.hudTimer) dom.hudTimer.hidden = true;

        activeScene = createTownScene(ctx);
        activeScene.mount({ weaponId: currentWeaponId, mode: townEntered ? 'explore' : 'title' });

        if (townEntered) {
          if (dom.titleOverlay) dom.titleOverlay.classList.add('hidden');
          if (dom.townHud) dom.townHud.classList.add('visible');
        } else {
          if (dom.titleOverlay) dom.titleOverlay.classList.remove('hidden');
          if (dom.townHud) dom.townHud.classList.remove('visible');
        }
      } else {
        resetBossHudCache();
        if (dom.townHud) dom.townHud.classList.remove('visible');
        if (dom.titleOverlay) dom.titleOverlay.classList.add('hidden');
        if (dom.victoryOverlay) dom.victoryOverlay.classList.add('hidden');
        if (dom.defeatOverlay) dom.defeatOverlay.classList.add('hidden');
        if (dom.bossHud) dom.bossHud.classList.remove('visible');
        if (dom.hudTimer) dom.hudTimer.hidden = true;

        activeScene = createBossScene(ctx);
        activeScene.mount({ weaponId: currentWeaponId, showcaseHp: showcaseHpEnabled });
        if (typeof activeScene.setShowcaseHp === 'function') {
          activeScene.setShowcaseHp(showcaseHpEnabled);
        }
        if (typeof activeScene.setIronman === 'function') {
          activeScene.setIronman(ironmanMode);
        }

        if (opts.autoStart) {
          startBossFight();
        } else {
          if (dom.bossMenuOverlay) dom.bossMenuOverlay.classList.remove('hidden');
          input.setModalLocked(true);
        }
      }

      if (activeScene && activeScene.bloomParams) {
        adaptiveRenderer.setBloomParams(activeScene.bloomParams);
      }
      adaptiveRenderer.resize(window.innerWidth, window.innerHeight);
      if (activeScene && typeof activeScene.resize === 'function') {
        activeScene.resize(window.innerWidth, window.innerHeight);
      }
      lastFrameMs = performance.now();
    } finally {
      isTransitioning = false;
    }
  }

  function startBossFight() {
    if (activeSceneId !== 'boss' || !activeScene) return;
    resetBossHudCache();
    if (dom.bossMenuOverlay) dom.bossMenuOverlay.classList.add('hidden');
    if (dom.victoryOverlay) dom.victoryOverlay.classList.add('hidden');
    if (dom.defeatOverlay) dom.defeatOverlay.classList.add('hidden');
    if (dom.bossHud) dom.bossHud.classList.add('visible');
    if (dom.hudTimer) dom.hudTimer.hidden = false;
    input.setModalLocked(false);
    if (typeof activeScene.setShowcaseHp === 'function') {
      activeScene.setShowcaseHp(showcaseHpEnabled);
    }
    if (typeof activeScene.setIronman === 'function') {
      activeScene.setIronman(ironmanMode);
    }
    if (typeof activeScene.startFight === 'function') {
      activeScene.startFight();
    }
  }

  /* ========================================================================
   * MAIN RAF LOOP (VISIBILITY + TUNNEL + HITSTOP AWARE)
   * ======================================================================== */
  function tick(now) {
    rafId = 0;
    if (pageHidden || adaptiveRenderer.contextLost) return;

    rafId = requestAnimationFrame(tick);

    // Pause 3D rendering underneath opaque Link Start hyper-tunnel
    if (tunnelRunning || !activeScene) {
      lastFrameMs = now;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.0001, (now - lastFrameMs) * 0.001));
    lastFrameMs = now;
    elapsedSec += dt;

    const result = activeScene.update(dt, elapsedSec);
    if (result && result.skipRender) {
      return;
    }

    adaptiveRenderer.render(activeScene.scene, activeScene.camera, activeScene.bloomParams);
  }

  function startLoop() {
    if (rafId || pageHidden || adaptiveRenderer.contextLost) return;
    lastFrameMs = performance.now();
    rafId = requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  /* ========================================================================
   * DOM EVENT WIRING
   * ======================================================================== */
  // Visibility pause (0% background CPU/GPU/audio)
  document.addEventListener('visibilitychange', () => {
    pageHidden = document.hidden;
    audio.setPageHidden(pageHidden);
    if (pageHidden) {
      input.clearKeys();
      stopLoop();
    } else {
      startLoop();
    }
  });

  // Resize handler
  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    adaptiveRenderer.resize(w, h);
    if (activeScene && typeof activeScene.resize === 'function') {
      activeScene.resize(w, h);
    }
  });

  // Browser Back/Forward hash routing (`#town` ↔ `#boss`)
  window.addEventListener('hashchange', () => {
    const nextRoute = parseRouteFromHash();
    if (nextRoute !== activeSceneId) {
      navigate(nextRoute, { updateHash: false });
    }
  });

  // Quality tier segmented switcher
  for (let i = 0; i < dom.qualityBtns.length; i++) {
    const btn = dom.qualityBtns[i];
    btn.addEventListener('click', () => {
      const q = btn.getAttribute('data-quality');
      if (isValidQualityTier(q)) setQuality(q);
    });
  }

  // Audio mute toggle
  if (dom.btnMute) {
    dom.btnMute.addEventListener('click', () => {
      muted = !muted;
      if (!muted) audio.init();
      audio.setMuted(muted);
      if (dom.muteLabel) dom.muteLabel.textContent = muted ? 'MUTED' : 'AUDIO ON';
      if (dom.audioWaves) dom.audioWaves.style.opacity = muted ? '0.18' : '1';
    });
  }

  // Scene routing buttons
  if (dom.btnGoBoss) dom.btnGoBoss.addEventListener('click', () => navigate('boss'));
  if (dom.btnTitleBoss) dom.btnTitleBoss.addEventListener('click', () => navigate('boss'));
  if (dom.btnGoTown) dom.btnGoTown.addEventListener('click', () => navigate('town'));
  if (dom.btnWinTown) dom.btnWinTown.addEventListener('click', () => navigate('town'));
  if (dom.btnLoseTown) dom.btnLoseTown.addEventListener('click', () => navigate('town'));

  // Town Link Start button (hyper-tunnel with double-click lock)
  if (dom.btnLinkStart) {
    dom.btnLinkStart.addEventListener('click', () => {
      if (tunnelRunning || activeSceneId !== 'town') return;
      runHyperTunnel(() => {
        townEntered = true;
        if (activeSceneId !== 'town' || !activeScene) return;
        if (typeof activeScene.setMode === 'function') activeScene.setMode('explore');
        if (dom.townHud) dom.townHud.classList.add('visible');
      });
    });
  }

  // Town Time-of-Day buttons
  for (let i = 0; i < dom.todBtns.length; i++) {
    const btn = dom.todBtns[i];
    btn.addEventListener('click', () => {
      for (let j = 0; j < dom.todBtns.length; j++) {
        dom.todBtns[j].classList.remove('active');
      }
      btn.classList.add('active');
      const preset = btn.getAttribute('data-tod') || 'afternoon';
      if (activeSceneId === 'town' && activeScene && typeof activeScene.setTimeOfDay === 'function') {
        activeScene.setTimeOfDay(preset);
      }
    });
  }

  // Town Vista teleport buttons
  for (let i = 0; i < dom.vistaBtns.length; i++) {
    const btn = dom.vistaBtns[i];
    btn.addEventListener('click', () => {
      const spot = btn.getAttribute('data-spot');
      if (!spot) return;
      if (activeSceneId === 'town' && activeScene && typeof activeScene.setVista === 'function') {
        activeScene.setVista(spot);
      }
    });
  }

  // Town Interact button & NPC modal
  if (dom.interactPrompt) {
    dom.interactPrompt.addEventListener('click', () => {
      if (activeSceneId === 'town' && activeScene && typeof activeScene.interactNearestNpc === 'function') {
        activeScene.interactNearestNpc();
      }
    });
  }
  if (dom.btnCloseNpc) dom.btnCloseNpc.addEventListener('click', closeNpcModal);
  if (dom.npcModal) {
    dom.npcModal.addEventListener('click', (e) => {
      if (e.target === dom.npcModal) closeNpcModal();
    });
  }
  if (dom.npcGoBoss) {
    dom.npcGoBoss.addEventListener('click', () => {
      closeNpcModal();
      navigate('boss');
    });
  }
  for (let i = 0; i < dom.npcWeaponBtns.length; i++) {
    const btn = dom.npcWeaponBtns[i];
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-wep');
      if (key) applyWeapon(key);
    });
  }

  // Boss Loadout weapons, Ironman mode, Showcase HP toggle, Start/Replay
  for (let i = 0; i < dom.bossWeaponBtns.length; i++) {
    const btn = dom.bossWeaponBtns[i];
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-weapon');
      if (key) applyWeapon(key);
    });
  }
  for (let i = 0; i < dom.bossModeBtns.length; i++) {
    const btn = dom.bossModeBtns[i];
    btn.addEventListener('click', () => {
      for (let j = 0; j < dom.bossModeBtns.length; j++) {
        dom.bossModeBtns[j].classList.remove('selected');
      }
      btn.classList.add('selected');
      ironmanMode = btn.getAttribute('data-ironman') === 'true';
      if (activeSceneId === 'boss' && activeScene && typeof activeScene.setIronman === 'function') {
        activeScene.setIronman(ironmanMode);
      }
    });
  }
  if (dom.chkShowcaseHp) {
    dom.chkShowcaseHp.checked = showcaseHpEnabled;
    dom.chkShowcaseHp.addEventListener('change', () => {
      showcaseHpEnabled = Boolean(dom.chkShowcaseHp && dom.chkShowcaseHp.checked);
      if (dom.hpPresetNote) {
        dom.hpPresetNote.textContent = showcaseHpEnabled
          ? `SHOWCASE PRESET · ${showcaseMaxHp.toLocaleString('en-US')} HP`
          : `CANON LV.0${floorSpec.playerDefaults?.level || 4} · ${canonMaxHp} HP`;
      }
      if (activeSceneId === 'boss' && activeScene && typeof activeScene.setShowcaseHp === 'function') {
        activeScene.setShowcaseHp(showcaseHpEnabled);
      }
    });
  }
  if (dom.btnBossStart) dom.btnBossStart.addEventListener('click', startBossFight);
  if (dom.btnReplayWin) dom.btnReplayWin.addEventListener('click', startBossFight);
  if (dom.btnReplayLose) dom.btnReplayLose.addEventListener('click', startBossFight);

  // Touch-friendly Boss action bar
  if (dom.touchSkill) {
    dom.touchSkill.addEventListener('click', () => {
      if (activeSceneId === 'boss' && activeScene && typeof activeScene.triggerSkill === 'function') {
        activeScene.triggerSkill();
      }
    });
  }
  if (dom.touchParry) {
    dom.touchParry.addEventListener('click', () => {
      if (activeSceneId === 'boss' && activeScene && typeof activeScene.triggerParry === 'function') {
        activeScene.triggerParry();
      }
    });
  }
  if (dom.touchDodge) {
    dom.touchDodge.addEventListener('click', () => {
      if (activeSceneId === 'boss' && activeScene && typeof activeScene.triggerDodge === 'function') {
        activeScene.triggerDodge();
      }
    });
  }
  if (dom.touchSwitch) {
    dom.touchSwitch.addEventListener('click', () => {
      if (activeSceneId === 'boss' && activeScene && typeof activeScene.triggerSwitch === 'function') {
        activeScene.triggerSwitch();
      }
    });
  }
  if (dom.touchHeal) {
    dom.touchHeal.addEventListener('click', () => {
      if (activeSceneId === 'boss' && activeScene && typeof activeScene.triggerHeal === 'function') {
        activeScene.triggerHeal();
      }
    });
  }

  // Expose clean automation & verification hook
  /** @type {any} */ (window).__saoApp = {
    navigate: (sceneId, opts) => navigate(sceneId, opts),
    getActiveScene: () => activeScene,
    setQuality: (tier) => setQuality(tier),
    getQuality: () => qualityManager.getTier()
  };

  // Mount initial scene from URL hash (`#town` default or `#boss`)
  navigate(parseRouteFromHash(), { updateHash: false });
  startLoop();
}

boot();
