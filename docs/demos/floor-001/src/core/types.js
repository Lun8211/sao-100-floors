/**
 * Shared JSDoc type definitions for the Floor 001 single-shell WebGL2 engine.
 * Zero runtime overhead — consumed by `tsc --noEmit` (`checkJs: true`) and Wave 2 scene authors.
 */

/**
 * @typedef {'ultra' | 'high' | 'performance'} QualityTier
 */

/**
 * @typedef {'kawase' | 'direct'} BloomMode
 */

/**
 * @typedef {'sword' | 'rapier' | 'curved'} WeaponId
 */

/**
 * @typedef {'town' | 'boss'} SceneId
 */

/**
 * @typedef {'town' | 'boss' | 'silent'} AudioMode
 */

/**
 * @typedef {Object} QualityConfig
 * @property {QualityTier} tier
 * @property {string} label
 * @property {number} dprCap
 * @property {BloomMode} bloomMode
 * @property {number} bloomScale
 * @property {number} msaaSamples
 * @property {number} staticShadowSize
 * @property {number} dynamicShadowSize
 * @property {number} grassBlades
 * @property {number} grassLodDist
 * @property {boolean} useContactShadowOnly
 */

/**
 * @typedef {Object} BloomParams
 * @property {number} [threshold]
 * @property {number} [strength]
 * @property {number} [radius]
 */

/**
 * @typedef {Object} WeaponSpec
 * @property {WeaponId} id
 * @property {string} name
 * @property {string} en
 * @property {number} lightDmg
 * @property {number} skillDmg
 * @property {string} skillName
 * @property {number} trailHex
 * @property {string} trailCss
 * @property {number} recovery
 * @property {number} range
 * @property {number} bladeLen
 * @property {number} bladeCol
 * @property {number} width
 * @property {string} desc
 */

/**
 * @typedef {Object} FloorPhysicsSpec
 * @property {number} gravity
 * @property {number} airDensity
 * @property {number} [atmosphericPressureKpa]
 * @property {{ cobble: number, grass: number }} friction
 */

/**
 * @typedef {Object} FloorClimateSpec
 * @property {string} windDirection
 * @property {[number, number]} windSpeedRange
 * @property {number} dayTempC
 * @property {number} nightTempC
 * @property {number} humidity
 */

/**
 * @typedef {Object} FloorLightingSpec
 * @property {number} ceilingHeightM
 * @property {number} noonKelvin
 * @property {number} sunsetKelvin
 */

/**
 * @typedef {Object} FloorPlayerDefaults
 * @property {number} level
 * @property {number} maxHp
 * @property {number} staminaMax
 * @property {number} [healingCrystals]
 * @property {string} [hpFormula]
 * @property {{ enabledByDefault: boolean, showcaseMaxHp: number, note?: string }} [showcaseScaling]
 */

/**
 * @typedef {Object} FloorBossPhaseSpec
 * @property {number} id
 * @property {string} [name]
 * @property {string} weapon
 * @property {number} telegraphSec
 * @property {number} damage
 * @property {number} [moveSpeed]
 * @property {number} [reach]
 * @property {number} [recoverSec]
 */

/**
 * @typedef {Object} FloorBossSpec
 * @property {string} [id]
 * @property {string} name
 * @property {string} title
 * @property {number} arenaRadius
 * @property {number} hpBars
 * @property {number} totalHp
 * @property {number} phase2Threshold
 * @property {number} [recommendedRaidSize]
 * @property {string} [lastAttackBonus]
 * @property {{ minTelegraphSec: number, mandatorySwitchWindow?: boolean }} guardrails
 * @property {FloorBossPhaseSpec[]} phases
 */

/**
 * @typedef {Object} FloorAudioSpec
 * @property {number} townBpm
 * @property {number} plainsBpm
 * @property {number} [labyrinthBpm]
 * @property {number} bossBpm
 */

/**
 * @typedef {Object} FloorCompassSpec
 * @property {string} townZone
 * @property {string} labyrinthZone
 * @property {string} [note]
 */

/**
 * @typedef {Object} FloorSpec
 * @property {number} [schemaVersion]
 * @property {number} floor
 * @property {string} zoneId
 * @property {string} zoneName
 * @property {string} [zoneNameEn]
 * @property {number} [diameterKm]
 * @property {string} [recommendedLevel]
 * @property {FloorPhysicsSpec} physics
 * @property {FloorClimateSpec} climate
 * @property {FloorLightingSpec} lighting
 * @property {FloorPlayerDefaults} playerDefaults
 * @property {FloorBossSpec} boss
 * @property {FloorAudioSpec} audio
 * @property {FloorCompassSpec} compass
 */

/**
 * @typedef {Object} HudSnapshot
 * @property {SceneId} scene
 * @property {string} [zone]
 * @property {number} [x]
 * @property {number} [z]
 * @property {WeaponId} [weaponId]
 * @property {string | null} [interactPrompt]
 * @property {number} [playerHp]
 * @property {number} [playerHpMax]
 * @property {number} [crystals]
 * @property {number} [switchCooldown]
 * @property {number} [bossHp]
 * @property {number} [bossHpMax]
 * @property {number} [bossPhase]
 * @property {string} [bossState]
 * @property {number} [bossBarsLeft]
 * @property {number} [elapsedSec]
 * @property {boolean} [lockOn]
 * @property {number} [reticleX]
 * @property {number} [reticleY]
 * @property {boolean} [reticleVisible]
 * @property {boolean} [reticleStagger]
 * @property {QualityTier} [qualityTier]
 * @property {boolean} [muted]
 */

/**
 * @typedef {Object} SceneContext
 * @property {HTMLCanvasElement} canvas
 * @property {import('./bloom.js').AdaptiveRenderer} renderer
 * @property {import('./audio-core.js').SaoAudioCore} audio
 * @property {import('./input.js').InputManager} input
 * @property {FloorSpec} floorSpec
 * @property {QualityConfig} quality
 * @property {() => WeaponId} getWeaponId
 * @property {(id: WeaponId) => void} setWeaponId
 * @property {(scene: SceneId, opts?: Record<string, any>) => void} navigateTo
 * @property {Record<string, any>} hud
 */

/**
 * @typedef {Object} DemoScene
 * @property {SceneId} id
 * @property {(ctx: SceneContext) => (void | Promise<void>)} mount
 * @property {(dt: number, elapsed: number) => void} update
 * @property {() => void} render
 * @property {(width: number, height: number) => void} resize
 * @property {(cfg: QualityConfig) => void} [onQualityChange]
 * @property {(weaponId: WeaponId) => void} [onWeaponChange]
 * @property {(hidden: boolean) => void} [onVisibilityChange]
 * @property {() => void} dispose
 */

export {};
