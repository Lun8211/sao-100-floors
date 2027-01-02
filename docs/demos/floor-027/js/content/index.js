/**
 * Floor 27 content entry point.
 *
 *   import { initFloor27Content, updateFloor27Content, i18n } from "./js/content/index.js";
 *   const content = await initFloor27Content({ THREE, scene, camera, player, loadModel, ... });
 *   // each frame:
 *   updateFloor27Content(dt, { player, running, night });
 *
 * All ctx fields are optional; without THREE/scene the modules run headless
 * (logic + state only), which keeps integration and tests simple.
 */

import i18n, { t, getLang, setLang, toggleLang, onLangChange, STRINGS } from "./i18n.js";
import { BreathSystem, createBreathSystem, PHASES, PHASE_IDS, DEFAULT_ZONES, SOURCE_COLORS } from "./breath-system.js";
import { NpcQuestSystem, createNpcQuestSystem, NPC_DEFS, QUEST_DEFS, RUMOR_KEYS } from "./npcs-quests.js";
import { CombatSystem, createCombatSystem, MONSTER_SPECIES, FLOOR27_ALLOWED_MONSTER_MODELS, FLOOR24_EXCLUSIVE_MODELS, isFloor27ModelAllowed, createTelegraph, coversArea } from "./combat.js";
import { PantongBoss, createPantongBoss, BOSS_SKILLS, PARTY_COLORS, PARTY_COLOR_HEX } from "./boss-pantong.js";
import { readPosition } from "./breath-system.js";

export { i18n, t, getLang, setLang, toggleLang, onLangChange, STRINGS };
export { BreathSystem, createBreathSystem, PHASES, PHASE_IDS, DEFAULT_ZONES };
export { NpcQuestSystem, createNpcQuestSystem, NPC_DEFS, QUEST_DEFS };
export { CombatSystem, createCombatSystem, MONSTER_SPECIES, FLOOR27_ALLOWED_MONSTER_MODELS, FLOOR24_EXCLUSIVE_MODELS, isFloor27ModelAllowed, createTelegraph, coversArea };
export { PantongBoss, createPantongBoss, BOSS_SKILLS, PARTY_COLORS, PARTY_COLOR_HEX };

let current = null;

export class Floor27Content {
  constructor(ctx = {}) {
    this.ctx = ctx || {};
    this.events = [];
    this.time = 0;
    this.playerSpawn = this.ctx.playerSpawn || { x: 0, y: 0, z: 70 };
    if (this.ctx.lang) setLang(this.ctx.lang);

    const inner = Object.assign({}, this.ctx);
    const userOnEvent = this.ctx.onEvent;
    inner.onEvent = (type, detail) => {
      this.events.push(Object.assign({ type }, detail));
      if (this.events.length > 200) this.events.shift();
      if (typeof userOnEvent === "function") { try { userOnEvent(type, detail); } catch (e) { console.error("[floor027] onEvent listener failed", type, e); } }
    };
    this.inner = inner;

    this.breath = new BreathSystem(inner);
    this.combat = new CombatSystem(inner, this.breath, {
      getPlayer: () => this.playerRef,
      getFacing: () => this.facing,
      onKill: (species) => this.quests.notify("kill", { species }),
      onPlayerDown: () => this._respawn(),
    });
    this.quests = new NpcQuestSystem(inner, this.breath, {
      getPlayer: () => this.playerRef,
      combat: this.combat,
      startBoss: () => this.startBossFight(),
      spawnAggro: (zone) => this.combat.spawnAggro(zone),
    });
    this.boss = new PantongBoss(inner, this.breath, this.combat, {
      getPlayer: () => this.playerRef,
      getBranch: () => this.quests.quests.main.branch,
      isAirborne: () => !!this.airborne,
      spawnGuardians: () => this.combat.onDisturbance(),
      onDefeated: () => { this.quests.onBossDefeated(); },
      onShadowEnd: () => { this.quests.onShadowWitnessed(); },
      onWipe: () => this._respawn(),
    });
    this.playerRef = this.ctx.player || null;
    this.facing = null;
    this.airborne = false;
    this.lastHud = null;
  }

  async init() {
    await this.quests.init();
    await this.combat.init();
    await this.boss.init();
    if (this.ctx.savedContent) this.load(this.ctx.savedContent);
    return this;
  }

  _respawn() {
    this.combat.revivePlayer();
    const p = this.playerRef;
    if (p) {
      const pos = p.position || p;
      if (pos && typeof pos === "object") { pos.x = this.playerSpawn.x; pos.z = this.playerSpawn.z; if ("y" in pos) pos.y = this.playerSpawn.y || 0; }
    }
    this.breath.heat = 0;
    this.breath.vibration = 0;
  }

  // ------------------------------------------------------------- frame
  update(dt, state = {}) {
    dt = Math.max(0, Math.min(0.25, Number(dt) || 0));
    this.time += dt;
    if (state.player) this.playerRef = state.player;
    else if (!this.playerRef && this.ctx.player) this.playerRef = this.ctx.player;
    if (typeof state.facing === "number") this.facing = state.facing;
    if (typeof state.airborne === "boolean") this.airborne = state.airborne;
    if (state.lang) setLang(state.lang);

    const paused = !!(state.paused || state.dialogueOpen && state.freezeOnDialogue);
    const bossActive = this.boss.active || ["dying", "shatter", "settlement", "shadow"].includes(this.boss.state);
    const bstate = Object.assign({}, state, {
      player: this.playerRef || state.player,
      paused,
      bossActive,
      inBossRoom: bossActive ? true : undefined,
      timeScale: this.boss.active ? this.boss.timeScale : 1,
    });
    const bevents = this.breath.update(dt, bstate);
    for (const e of bevents) {
      if (e.type === "disturbance") {
        if (!bossActive) this.combat.onDisturbance();
        this.quests.notify("disturbance", e);
      }
      if (e.type === "scaldDamage") this.combat.hurtPlayer(e.damage, { species: "heat", uid: "heat" });
    }
    if (paused) {
      // Keep NPC AnimationMixers running during dialogue so Talk animations play cleanly
      // while combat, breath meters, and quest timers stay paused.
      const animDt = state.animDt != null ? Math.max(0, Math.min(0.1, Number(state.animDt) || 0)) : (state.dialogueOpen ? dt : 0);
      if (state.dialogueOpen && animDt > 0 && typeof this.quests.updateAnimations === "function") {
        this.quests.updateAnimations(animDt, this.playerRef || state.player);
      }
      return this.getHudState();
    }
    const sdt = dt * (this.boss.active ? this.boss.timeScale : 1);
    this.quests.update(sdt, state);
    this.combat.update(sdt, Object.assign({}, state, { bossActive }));
    this.boss.update(dt, state);

    // auto-start boss when the player walks onto the terrace after the corridor is cleared
    if (this.ctx.autoStartBoss !== false && !bossActive && this.boss.state !== "done") {
      const M = this.quests.quests.main;
      const pos = readPosition(this.playerRef);
      if (M.branch && M.data.corridorVent && M.status !== "complete" && pos && this.breath.zoneId === "arena") this.startBossFight();
    }
    return this.getHudState();
  }

  // ------------------------------------------------------------- actions
  interact(targetId) { return this.quests.interact(targetId); }
  choose(optionId) { return this.quests.choose(optionId); }
  closeDialogue() { return this.quests.closeDialogue(); }

  _bossFighting() { return this.boss.active && !["intro"].includes(this.boss.state) && this.boss.hp > 0; }

  playerAttack(opts) { return this._bossFighting() || (this.boss.active && this.boss.state !== "intro") ? this.boss.playerAttack(opts) : this.combat.playerAttack(opts); }
  playerSkill(opts) { return this.boss.active ? this.boss.playerSkill(opts) : this.combat.playerSkill(opts); }
  playerDodge() { return this.combat.playerDodge(); }
  playerParry() { return this.boss.active ? this.boss.playerParry() : this.combat.playerParry(); }
  triggerSwitch() { return this.boss.triggerSwitch(); }
  operateValve(i) { return this.boss.operateValve(i); }

  startBossFight(opts = {}) {
    if (this.boss.state === "done") return false;
    const branch = opts.branch || this.quests.quests.main.branch || null;
    return this.boss.start(Object.assign({}, opts, { branch }));
  }

  setLanguage(lang) { return setLang(lang); }
  toggleLanguage() { return toggleLang(); }
  setNight(v) { this.breath.setNight(v); }
  setGear(g) { this.breath.setGear(g); }
  addVibration(amount, source, who) { return this.breath.addVibration(amount, source, who); }

  // ------------------------------------------------------------- state
  getBreathState() { return this.breath.getState(); }
  getQuestState() { return this.quests.getState(); }
  getCombatState() { return this.combat.getState(); }
  getBossState() { return this.boss.getState(); }

  getHudState() {
    const b = this.breath.getState();
    const q = this.quests.getState();
    const c = this.combat.getState();
    const bo = this.boss.getState();
    const active = Object.values(q.quests).filter((x) => x.status === "active");
    const main = q.quests.main;
    const tracked = main.status !== "complete" ? main : (active[0] || null);
    const warnings = [];
    if (b.vibration >= 100) warnings.push(t("meter.disturbance"));
    else if (b.vibration >= 70) warnings.push(t("meter.aggro"));
    else if (b.vibration >= b.bellThreshold) warnings.push(t("meter.bellWarn", { threshold: b.bellThreshold }));
    if (b.heat >= 100) warnings.push(t("meter.scald"));
    else if (b.heat >= 60) warnings.push(t("meter.heatSlow"));
    const hud = {
      lang: getLang(),
      breath: b,
      meters: {
        vibration: { value: b.vibration, max: 100, label: b.vibrationLabel, threshold: b.bellThreshold, breakdown: b.vibrationBreakdown, latestContributor: b.latestContributor },
        heat: { value: b.heat, max: 100, label: b.heatLabel },
      },
      warnings,
      zone: { id: b.zone, name: b.zoneName, safe: b.safeZone },
      quests: q.quests,
      trackedObjective: tracked ? { quest: tracked.id, title: tracked.title, objective: tracked.objective } : null,
      dialogue: q.dialogue,
      prompt: q.prompt,
      flags: q.flags,
      sceneState: q.sceneState,
      player: c.player,
      boss: bo.active || bo.state !== "idle" ? bo : null,
      switchPrompt: bo.switchWindow && bo.switchWindow.open ? bo.switchWindow : null,
      settlement: bo.settlement && ["settlement", "shadow", "done"].includes(bo.state) ? bo.settlement : null,
      ending: { state: bo.state, shadow: bo.state === "shadow", dragonBodySpawned: false },
      wallet: q.wallet,
    };
    this.lastHud = hud;
    return hud;
  }

  drainEvents() { const e = this.events.slice(); this.events.length = 0; return e; }

  save() {
    return { quests: this.quests.serialize(), lang: getLang(), breathTime: this.breath.time };
  }

  load(data) {
    if (!data) return;
    if (data.quests) this.quests.restore(data.quests);
    if (data.lang) setLang(data.lang);
    if (typeof data.breathTime === "number") this.breath.time = data.breathTime;
    const q = this.quests;
    if (q.flags.flag_f027_vigil_handover || q.quests.main.status === "complete") {
      const main = q.quests.main;
      // Older saves can record the boss clear without any quest reward data.
      // Restore completion without granting a reward that was not recorded.
      if (main.status !== "complete") {
        main.status = "complete";
        main.step = "S4_handover";
      }
      q.flags.flag_f027_vigil_handover = true;
      this.breath.setFlag("flag_f027_vigil_handover", true);
      q.sceneState.bossGateOpen = true;
      q.sceneState.upperStairsVisible = true;
      q.sceneState.ronbaruRole ??= "frontline_supply_and_vigil";
      this.boss.state = "done";
      this.boss.active = false;
      this.boss.hp = 0;
      if (this.boss.boss) this.boss.boss.visible = false;
      q._applySceneVisuals();
    }
  }

  dispose() {
    this.quests.dispose();
    this.combat.dispose();
    this.boss.dispose();
    if (current === this) current = null;
  }
}

/**
 * Initialise all Floor 27 content systems.
 * @param {object} ctx optional integration hooks:
 *   THREE, scene, camera, player ({position:{x,y,z}} or {x,z}),
 *   loadModel(id, path) | modelLoader, audio/sfx, hud/ui,
 *   zones, zoneAt(x,z), terrainHeight(x,z), onEvent(type, detail), events,
 *   onSceneStateChange(sceneState, change), onAtmosphere(a), onFloatingText, onPlayerDamage,
 *   createGroundWarn (shared S43), lang, breathPeriod, bossHp, npcPositions, objectPositions,
 *   monsterSpawns, night, savedContent, reducedMotion, autoStartBoss.
 * @returns {Promise<Floor27Content>}
 */
export async function initFloor27Content(ctx = {}) {
  const c = new Floor27Content(ctx);
  await c.init();
  current = c;
  return c;
}

/**
 * Advance content by dt seconds. Uses the controller returned by init unless
 * state.content is provided.
 */
export function updateFloor27Content(dt, state = {}) {
  const c = (state && state.content) || current;
  if (!c) return null;
  return c.update(dt, state || {});
}

export function getFloor27Content() { return current; }

export default { initFloor27Content, updateFloor27Content, i18n };
